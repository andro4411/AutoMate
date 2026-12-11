/* Condition evaluation observes only an active user-started workflow. */
(() => {
 'use strict';
 function pageProbe(condition,baseline){
  const now=Date.now();
  const hash=value=>{let n=2166136261;for(const c of String(value)){n^=c.codePointAt(0);n=Math.imul(n,16777619);}return (n>>>0).toString(36);};
  const clean=value=>String(value??'').replace(/\s+/gu,' ').trim();
  const parent=node=>node.parentElement||node.getRootNode?.()?.host||null;
  function query(selector){
   const parts=[];let part='',quote='',escaped=false,depth=0,comment=false;
   for(let i=0;i<selector.length;i++){
    const c=selector[i];
    if(comment){part+=c;if(c==='*'&&selector[i+1]==='/'){part+='/';i++;comment=false;}continue;}
    if(escaped){part+=c;escaped=false;continue;}
    if(c==='\\'){part+=c;escaped=true;continue;}
    if(quote){part+=c;if(c===quote)quote='';continue;}
    if(c==='"'||c==="'"){part+=c;quote=c;continue;}
    if(c==='/'&&selector[i+1]==='*'){part+='/*';i++;comment=true;continue;}
    if(c==='['||c==='(')depth++;if(c===']'||c===')')depth--;
    if(!depth&&selector.slice(i,i+3)==='>>>'){parts.push(part.trim());part='';i+=2;continue;}
    part+=c;
   }
   parts.push(part.trim());if(parts.some(p=>!p))throw new Error('invalid-selector');
   let roots=[document],matches=[];
   for(let i=0;i<parts.length;i++){
    document.querySelector(parts[i]);
    matches=[...new Set(roots.flatMap(root=>[...root.querySelectorAll(parts[i])]))];
    if(i<parts.length-1)roots=matches.map(el=>el.shadowRoot).filter(Boolean);
   }
   return matches;
  }
  function visible(el){
   if(!el?.isConnected)return false;
   for(let n=el;n;n=parent(n)){
    const s=getComputedStyle(n);
    if(n.hidden||s.display==='none'||['hidden','collapse'].includes(s.visibility)||Number(s.opacity)===0)return false;
   }
   const r=el.getBoundingClientRect();return r.width>0&&r.height>0;
  }
  function disabled(el){
   for(let n=el;n;n=parent(n))if(n.matches?.(':disabled')||n.hasAttribute('inert')||n.getAttribute('aria-disabled')==='true')return true;
   return false;
  }
  function sensitive(el){
   for(let n=el;n;n=parent(n)){
    const ac=n.getAttribute?.('autocomplete')||'';
    const identity=[n.id,n.getAttribute?.('name'),n.getAttribute?.('aria-label')].join(' ');
    if(n.hasAttribute?.('data-private')||n.hasAttribute?.('data-sensitive')||n.localName==='input'&&['password','file'].includes(n.type)||/(?:^|\s)(?:cc-[^\s]+|one-time-code|current-password|new-password)(?:\s|$)/i.test(ac)||/(?:password|passwd|passcode|onetimecode|verificationcode|card.?number|credit.?card|card.?security|card.?verification|(?:^|[^a-z])(?:otp|cvv|cvc|auth.?token)(?:$|[^a-z]))/i.test(identity))return true;
   }
   return false;
  }
  function wildcard(value,pattern){
   let i=0,j=0,star=-1,last=0;
   while(i<value.length){if(j<pattern.length&&(pattern[j]==='?'||pattern[j]===value[i])){i++;j++;}
    else if(pattern[j]==='*'){star=j++;last=i;}
    else if(star>=0){j=star+1;i=++last;}else return false;}
   while(pattern[j]==='*')j++;return j===pattern.length;
  }
  function textOf(el){return ['input','textarea'].includes(el.localName)?String(el.value??''):clean(el.innerText??el.textContent??'');}
  function structural(root){
   const nodes=[root,...root.querySelectorAll('*')].slice(0,1500);let signature='';
   for(const n of nodes){
    if(sensitive(n)||['script','style','input','textarea','select','option'].includes(n.localName))continue;
    signature+=n.localName+'|'+n.children.length+'|'+(n.getAttribute('class')||'')+'|'+(n.getAttribute('hidden')??'-')+'|'+(n.getAttribute('aria-disabled')||'')+'|'+(n.getAttribute('style')||'')+';';
    for(const t of n.childNodes)if(t.nodeType===3)signature+=hash(t.textContent||'');
   }
   return hash(signature);
  }
  const output=(passed,code,reason,b,extra={})=>({passed:!!passed,code,reason,baseline:b,...extra});
  function evaluate(c,b){
   if(!c||typeof c.type!=='string')return output(false,'INVALID_CONDITION','The verification condition is invalid.',b,{fatal:true});
   if(c.type==='all'||c.type==='any'){
    if(!Array.isArray(c.conditions)||!c.conditions.length)return output(false,'INVALID_CONDITION','The condition group is empty.',b,{fatal:true});
    const results=c.conditions.map((child,i)=>evaluate(child,b?.children?.[i]));
    const passed=c.type==='all'?results.every(r=>r.passed):results.some(r=>r.passed);
    const fail=results.find(r=>r.fatal)||results.find(r=>!r.passed);
    return output(passed,passed?'VERIFIED':fail?.code||'CONDITION_PENDING',passed?(c.type==='all'?'All conditions are satisfied.':'At least one condition is satisfied.'):fail?.reason||'Waiting for conditions.',{children:results.map(r=>r.baseline)},{fatal:!passed&&results.some(r=>r.fatal),results:results.map(({baseline,...r})=>r)});
   }
   try{
    const target=typeof c.target==='string'?c.target.trim():'';
    const matches=target?query(target):[];
    const single=matches.length===1?matches[0]:null;
    const expected=c.expected;
    let passed=false,code='CONDITION_PENDING',reason='Waiting for the configured condition.',next=b;
    switch(c.type){
     case 'exists':passed=matches.length>0;reason=passed?'The target exists.':'The target has not appeared.';break;
     case 'notExists':passed=!matches.length;reason=passed?'The target is absent.':'The target is still present.';break;
     case 'visible':passed=matches.some(visible);reason=passed?'The target is visible.':'The target is not yet visible.';break;
     case 'hidden':passed=!matches.some(visible);reason=passed?'The target is hidden or absent.':'The target is still visible.';break;
     case 'enabled':passed=matches.some(el=>!disabled(el));reason=passed?'The target is enabled.':'The target is absent or disabled.';break;
     case 'disabled':passed=!!matches.length&&matches.every(disabled);reason=passed?'The target is disabled.':'The target is absent or still enabled.';break;
     case 'textMatches':case 'textContains':case 'textChanged':case 'attributeMatches':{
      if(!single)return output(false,matches.length?'AMBIGUOUS_CONDITION':'TARGET_MISSING',matches.length?'The verification selector matches multiple elements.':'The verification target could not be found.',b);
      if(sensitive(single))return output(false,'SENSITIVE_TARGET','Sensitive fields cannot be inspected by this verification.',b,{fatal:true});
      if(c.type==='attributeMatches'){
       if(!/^[A-Za-z_][\w:.-]{0,79}$/.test(c.attribute||'')||/^on/i.test(c.attribute)||/(?:password|token|secret|authorization)/i.test(c.attribute))return output(false,'INVALID_ATTRIBUTE','The verification attribute is unavailable.',b,{fatal:true});
       const value=c.attribute==='value'&&'value' in single?String(single.value):single.getAttribute(c.attribute);
       passed=value===String(expected);reason=passed?'The expected attribute value matches.':'The expected attribute value does not match.';
      }else{
       const value=textOf(single);
       if(c.type==='textChanged'){
        const signature=hash(value);next=b?.signature?b:{signature};passed=!!b?.signature&&signature!==b.signature;
        reason=passed?'The target text changed.':'The target text has not changed.';
       }else{passed=c.type==='textMatches'?clean(value)===clean(expected):clean(value).includes(clean(expected));reason=passed?'The expected text matches.':'The expected text does not match.';}
      }
      break;
     }
     case 'urlChanged':{const signature=hash(location.href);next=b?.signature?b:{signature};passed=!!b?.signature&&signature!==b.signature;reason=passed?'The page URL changed.':'The page URL has not changed.';break;}
     case 'urlMatches':passed=typeof expected==='string'&&expected.length<=2048&&wildcard(location.href,expected);reason=passed?'The page URL matches the pattern.':'The page URL does not match the pattern.';break;
     case 'countChanged':next=Number.isInteger(b?.count)?b:{count:matches.length};passed=Number.isInteger(b?.count)&&matches.length!==b.count;reason=passed?'The target element count changed.':'The target element count has not changed.';break;
     case 'scrollThreshold':{
      if(target&&!single)return output(false,matches.length?'AMBIGUOUS_CONDITION':'TARGET_MISSING','The scroll verification requires one target.',b);
      const value=single?(c.attribute==='x'?single.scrollLeft:single.scrollTop):(c.attribute==='x'?window.scrollX:window.scrollY);
      const limit=Number(expected)||0;passed=c.operator==='lte'?value<=limit:c.operator==='eq'?Math.abs(value-limit)<=1:value>=limit;
      reason=passed?'The scroll threshold was reached.':'The scroll threshold has not been reached.';break;
     }
     case 'domStable':{
      if(target&&!single)return output(false,matches.length?'AMBIGUOUS_CONDITION':'TARGET_MISSING','The stable-DOM condition requires one target.',b);
      const root=single||document.body||document.documentElement;
      if(!root||sensitive(root))return output(false,'SENSITIVE_TARGET','This page section cannot be inspected.',b,{fatal:true});
      const signature=structural(root),duration=Math.max(100,Math.min(600000,Number(expected)||500));
      next=b?.signature===signature?b:{signature,stableSince:now};passed=now-next.stableSince>=duration;
      reason=passed?'The page section has remained stable.':'Waiting for the page section to remain stable.';break;
     }
     default:return output(false,'INVALID_CONDITION','This verification type is not supported.',b,{fatal:true});
    }
    return output(passed,passed?'VERIFIED':code,reason,next);
   }catch(_){return output(false,'INVALID_SELECTOR','The verification selector is invalid or unavailable.',b,{fatal:true});}
  }
  return evaluate(condition,baseline);
 }
 function create({cdp}){
  if(typeof cdp!=='function')throw new Error('A tab-targeted debugger transport is required.');
  return {async evaluate(tabId,raw,baseline){
   let condition;
   try{condition=AutoTabWorkflowSchema.normalizeCondition(raw);}catch(_){return {passed:false,code:'INVALID_CONDITION',reason:'The verification condition is invalid.',baseline,fatal:true};}
   try{
    const response=await cdp(tabId,'Runtime.evaluate',{expression:'('+pageProbe.toString()+')('+JSON.stringify(condition)+','+JSON.stringify(baseline??null)+')',returnByValue:true});
    const result=response?.result?.value;
    return result&&typeof result.passed==='boolean'?result:{passed:false,code:'PAGE_UNAVAILABLE',reason:'The page is loading or unavailable.',baseline};
   }catch(_){return {passed:false,code:'PAGE_UNAVAILABLE',reason:'The page is loading or unavailable.',baseline};}
  }};
 }
 globalThis.AutoTabConditions={pageProbe,create};
})();

/* Explainable, local element recovery. Suggestions never dispatch input. */
(() => {
  'use strict';

  function sanitizeFingerprint(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.redacted) return null;
    const clean=(value,max=80)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim()
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[redacted]')
      .replace(/\b(?:eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?|[A-Za-z0-9_-]{40,}|\d{12,})\b/g,'[redacted]')
      .replace(/\b(?:bearer\s+\S+|(?:token|secret|password|api[_-]?key)\s*[:=]\s*\S+)/gi,'[redacted]').slice(0,max):'';
    const stable=value=>{const input=typeof value==='string'?value:'';const result=clean(input);return result.includes('[redacted]')?'':result;};
    let origin='';
    try { const u=new URL(raw.origin);if(/^https?:$/.test(u.protocol))origin=u.origin.slice(0,200); } catch (_) {}
    const selector=typeof raw.selector==='string'&&!/\[\s*(?:value|srcdoc)\s*=/i.test(raw.selector)&&!clean(raw.selector,1100).includes('[redacted]')?raw.selector.slice(0,1000):'';
    const number=(value,min=0,max=10000000)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value))):0;
    const parent=raw.parent&&typeof raw.parent==='object'?raw.parent:{};
    const attributes=raw.attributes&&typeof raw.attributes==='object'?raw.attributes:{};
    const position=raw.position&&typeof raw.position==='object'?raw.position:{};
    const bounds=raw.bounds&&typeof raw.bounds==='object'?raw.bounds:{};
    return {version:1,origin,selector,tag:clean(raw.tag,24).toLowerCase(),id:stable(raw.id),
      testId:stable(raw.testId),testAttribute:['data-testid','data-test','data-cy'].includes(raw.testAttribute)?raw.testAttribute:'',
      role:clean(raw.role,30),name:clean(raw.name),
      attributes:Object.fromEntries(['type','name','title'].map(key=>[key,stable(attributes[key])]).filter(([,value])=>value)),
      parent:{tag:clean(parent.tag,24),id:stable(parent.id),testId:stable(parent.testId),role:clean(parent.role,30)},
      position:{index:number(position.index,0,100000),siblings:number(position.siblings,0,100000)},
      bounds:{x:number(bounds.x,-10000000),y:number(bounds.y,-10000000),width:number(bounds.width),height:number(bounds.height)},
      sensitiveAction:raw.sensitiveAction===true};
  }

  // Keep all dependencies inside: this function executes both in injected scripts
  // and as a serialized CDP expression in the selected tab.
  function pageProbe(request, directElement=null) {
    const clean=(value,max=80)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim()
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[redacted]')
      .replace(/\b(?:eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?|[A-Za-z0-9_-]{40,}|\d{12,})\b/g,'[redacted]')
      .replace(/\b(?:bearer\s+\S+|(?:token|secret|password|api[_-]?key)\s*[:=]\s*\S+)/gi,'[redacted]').slice(0,max);
    const stable=value=>{const result=clean(value);return result.includes('[redacted]')?'':result;};
    const parentOf=el=>el?.parentElement||el?.getRootNode?.()?.host||null;
    const normalize=value=>clean(value,200).normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
    function sensitive(el) {
      for(let node=el;node instanceof Element;node=parentOf(node)){
        if(node.hasAttribute('data-private')||node.hasAttribute('data-sensitive')||node.matches('[data-autotabclicker-recorder],[data-autotabclicker-recovery-preview]'))return true;
        if(node.localName==='input'&&['password','file','hidden'].includes(node.type))return true;
        if(/(?:^|\s)(?:cc-[^\s]+|one-time-code|current-password|new-password)(?:\s|$)/i.test(node.getAttribute('autocomplete')||''))return true;
        if(['input','textarea'].includes(node.localName)){
          const identity=[node.id,node.getAttribute('name'),node.getAttribute('aria-label'),...[...(node.labels||[])].map(label=>label.textContent||'')].join(' ').replace(/[^a-z0-9]/gi,'');
          if(/password|passwd|passcode|onetimecode|verificationcode|cardnumber|creditcard|cardsecuritycode|cardverification|cardexpiry|cardexpiration|ccnumber|ccexp|otp|cvv|cvc|authtoken|accesstoken|refreshtoken|apikey|clientsecret/i.test(identity))return true;
        }
      }
      return false;
    }
    function roleOf(el) {
      const role=el.getAttribute('role');if(role)return clean(role,30);
      if(el.matches('button,input[type="button"],input[type="submit"],input[type="reset"]'))return 'button';
      if(el.matches('a[href]'))return 'link';
      if(el.localName==='select')return 'combobox';
      if(el.localName==='input'&&['checkbox','radio'].includes(el.type))return el.type;
      if(el.matches('input,textarea,[contenteditable="true"]'))return 'textbox';
      return '';
    }
    function visibleText(el) {
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let text='',node,seen=0;
      while((node=walker.nextNode())&&seen++<100&&text.length<200){
        const owner=node.parentElement;
        if(!owner||owner.closest('[aria-hidden="true"],[hidden],script,style,template'))continue;
        const style=getComputedStyle(owner);if(style.display==='none'||style.visibility!=='visible'||Number(style.opacity)===0)continue;
        text+=' '+node.data;
      }
      return clean(text);
    }
    function nameOf(el) {
      const labelled=el.getAttribute('aria-labelledby');
      if(labelled){
        const root=el.getRootNode();
        const text=labelled.trim().split(/\s+/).slice(0,5).map(id=>{
          const label=root.getElementById?.(id)||document.getElementById(id);return label&&!sensitive(label)?visibleText(label):'';
        }).join(' ');
        if(text.trim())return clean(text);
      }
      const aria=el.getAttribute('aria-label');if(aria)return clean(aria);
      if(el.localName==='input'&&['button','submit','reset'].includes(el.type))return clean(el.getAttribute('value')||el.getAttribute('title')||'');
      if(el.matches('input,textarea,select')){
        return clean([...(el.labels||[])].slice(0,3).map(label=>visibleText(label)).join(' ')||el.getAttribute('title')||'');
      }
      if(el.matches('button,a[href],[role="button"],[role="link"],summary'))return visibleText(el);
      return clean(el.getAttribute('title')||'');
    }
    const safeIdentifier=value=>typeof value==='string'&&value.length<=80&&stable(value)===value;
    function selectorInRoot(el,root) {
      const unique=selector=>{try{return root.querySelectorAll(selector).length===1&&root.querySelector(selector)===el;}catch(_){return false;}};
      if(safeIdentifier(el.id)){const value='#'+CSS.escape(el.id);if(unique(value))return value;}
      for(const attr of ['data-testid','data-test','data-cy']){
        const value=el.getAttribute(attr);if(!safeIdentifier(value))continue;
        const selector=CSS.escape(el.localName)+'['+attr+'="'+CSS.escape(value)+'"]';if(unique(selector))return selector;
      }
      const parts=[];
      for(let node=el;node instanceof Element;node=node.parentElement){
        if(safeIdentifier(node.id)){
          const id='#'+CSS.escape(node.id);if(root.querySelectorAll(id).length===1){parts.unshift(id);break;}
        }
        let index=1;for(let prev=node.previousElementSibling;prev;prev=prev.previousElementSibling)if(prev.localName===node.localName)index++;
        parts.unshift(CSS.escape(node.localName)+':nth-of-type('+index+')');
      }
      const selector=parts.join(' > ');return unique(selector)?selector:'';
    }
    function cssPath(el) {
      const parts=[];
      for(let node=el;node;){const root=node.getRootNode();const selector=selectorInRoot(node,root);if(!selector)return '';parts.unshift(selector);node=root instanceof ShadowRoot?root.host:null;}
      const selector=parts.join(' >>> ');return selector.length<=1000?selector:'';
    }
    function queryAllPath(value) {
      const parts=[];let part='',quote='',escaped=false,depth=0;
      for(let i=0;i<value.length;i++){
        const c=value[i];
        if(escaped){part+=c;escaped=false;continue;}
        if(c==='\\'){part+=c;escaped=true;continue;}
        if(quote){part+=c;if(c===quote)quote='';continue;}
        if(c==='"'||c==="'"){quote=c;part+=c;continue;}
        if(c==='['||c==='(')depth++;if(c===']'||c===')')depth--;
        if(!depth&&value.slice(i,i+3)==='>>>'){parts.push(part.trim());part='';i+=2;continue;}
        part+=c;
      }
      parts.push(part.trim());if(parts.some(p=>!p))return [];
      let roots=[document],matches=[];
      for(let i=0;i<parts.length;i++){
        document.querySelector(parts[i]);
        matches=[...new Set(roots.flatMap(root=>[...root.querySelectorAll(parts[i])]))];
        if(i<parts.length-1)roots=matches.map(el=>el.shadowRoot).filter(Boolean);
      }
      return matches;
    }
    function fingerprint(el, suppliedSelector='') {
      if(!(el instanceof Element)||sensitive(el))return null;
      const parent=parentOf(el),rect=el.getBoundingClientRect();
      let testId='',testAttribute='';
      for(const attr of ['data-testid','data-test','data-cy']){const value=el.getAttribute(attr);if(value&&safeIdentifier(value)){testId=value;testAttribute=attr;break;}}
      let parentTest='';for(const attr of ['data-testid','data-test','data-cy']){const value=parent?.getAttribute(attr);if(value&&safeIdentifier(value)){parentTest=value;break;}}
      const name=nameOf(el);
      const context=normalize([name,el.getAttribute('type'),el.id].join(' '));
      const sensitiveAction=/(?:^|\s)(?:delete|remove|purchase|buy|pay|payment|checkout|submit|send|transfer|unsubscribe|cancel subscription|close account|reset account|confirm order)(?:\s|$)/i.test(context);
      const selector=suppliedSelector&&suppliedSelector.length<=1000&&!clean(suppliedSelector,1100).includes('[redacted]')&&!/\[\s*value\s*=/i.test(suppliedSelector)?suppliedSelector:cssPath(el);
      const attrs={};for(const attr of ['type','name','title']){const value=stable(el.getAttribute(attr)||'');if(value)attrs[attr]=value;}
      const siblings=el.parentElement?[...el.parentElement.children]:[el];
      return {version:1,origin:location.origin,selector,tag:el.localName,id:stable(el.id),testId,testAttribute,
        role:roleOf(el),name,attributes:attrs,parent:{tag:parent?.localName||'',id:stable(parent?.id||''),testId:parentTest,role:parent?roleOf(parent):''},
        position:{index:siblings.indexOf(el),siblings:siblings.length},
        bounds:{x:Math.round(rect.x),y:Math.round(rect.y),width:Math.round(rect.width),height:Math.round(rect.height)},sensitiveAction};
    }
    function eligibility(el) {
      if(!el.isConnected||sensitive(el))return false;
      for(let node=el;node instanceof Element;node=parentOf(node)){
        const style=getComputedStyle(node);
        if(node.hidden||node.hasAttribute('inert')||node.getAttribute('aria-hidden')==='true'||node.getAttribute('aria-disabled')==='true'||
          style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||Number(style.opacity)===0||style.pointerEvents==='none')return false;
      }
      if(el.matches(':disabled'))return false;
      const r=el.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;
      const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
      if(right<=left||bottom<=top)return true; // Preview may explicitly scroll it into view.
      const x=(left+right)/2,y=(top+bottom)/2;
      let hit=document.elementFromPoint(x,y);
      while(hit?.shadowRoot){const deeper=hit.shadowRoot.elementFromPoint(x,y);if(!deeper||deeper===hit)break;hit=deeper;}
      while(hit&&hit!==el)hit=parentOf(hit);
      return hit===el;
    }
    function similarity(original,current) {
      let score=0;const reasons=[];
      const add=(points,reason)=>{score+=points;reasons.push(reason);};
      if(original.testId&&current.testId===original.testId)add(30,'Same stable test attribute');
      else if(original.id&&current.id===original.id)add(30,'Same stable element ID');
      const a=normalize(original.name),b=normalize(current.name);
      if(a&&a===b)add(25,'Same accessible label');
      else if(a&&b){
        const families=[['continue','next','next step','proceed','go next'],['previous','back','go back'],['save','save changes','apply changes'],['search','find']];
        if(families.some(family=>family.includes(a)&&family.includes(b)))add(18,'Related control label');
        else{
          const wordsA=new Set(a.split(' ')),wordsB=new Set(b.split(' '));
          const overlap=[...wordsA].filter(word=>word.length>2&&wordsB.has(word)).length;
          if(overlap)add(Math.min(18,Math.round(18*overlap/Math.max(wordsA.size,wordsB.size))),'Similar label words');
        }
      }
      if(original.tag&&original.tag===current.tag)add(10,'Same element type');
      if(original.role&&original.role===current.role)add(10,'Same accessible role');
      const parentA=original.parent||{},parentB=current.parent||{};
      if((parentA.testId&&parentA.testId===parentB.testId)||(parentA.id&&parentA.id===parentB.id))add(12,'Same stable container');
      else if(parentA.tag&&parentA.tag===parentB.tag)add(3,'Similar container type');
      const attrsA=original.attributes||{},attrsB=current.attributes||{};
      const attrMatches=['type','name','title'].filter(key=>attrsA[key]&&attrsA[key]===attrsB[key]).length;
      if(attrMatches)add(Math.min(5,attrMatches*2),'Matching stable attributes');
      const positionA=original.position||{},positionB=current.position||{};
      if(Number.isFinite(positionA.index)&&positionA.index===positionB.index)add(5,'Same relative DOM position');
      const boundsA=original.bounds||{},boundsB=current.bounds||{};
      if(Number.isFinite(boundsA.x)&&Math.hypot(boundsA.x-boundsB.x,boundsA.y-boundsB.y)<120)add(3,'Nearby original position');
      return {score:Math.min(100,score),reasons};
    }
    function candidates(original) {
      if(!original||original.version!==1)return {candidates:[],ambiguous:false,code:'NO_FINGERPRINT',reason:'No saved element fingerprint is available. Pick the target again.'};
      if(original.origin!==location.origin)return {candidates:[],ambiguous:false,code:'ORIGIN_CHANGED',reason:'This page has a different origin. Select a target on this page explicitly.'};
      const roots=[document];let visited=0;
      for(let i=0;i<roots.length&&i<128;i++)for(const node of roots[i].querySelectorAll('*')){
        if(++visited>50000)break;if(node.shadowRoot)roots.push(node.shadowRoot);
      }
      const selectors='button,a[href],input:not([type="hidden"]),textarea,select,summary,[role="button"],[role="link"],[contenteditable="true"]';
      const results=[],seen=new Set();
      for(const root of roots)for(const el of root.querySelectorAll(selectors)){
        if(results.length>1000)break;if(!eligibility(el))continue;
        const next=fingerprint(el);if(!next?.selector||seen.has(next.selector))continue;
        const match=similarity(original,next);if(match.score<45)continue;
        seen.add(next.selector);
        let hash=2166136261;for(const c of next.selector)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
        results.push({id:'candidate-'+hash.toString(36),selector:next.selector,score:match.score,confidence:match.score,
          reasons:match.reasons,label:next.name||next.tag,fingerprint:next,sensitiveAction:next.sensitiveAction});
      }
      results.sort((a,b)=>b.score-a.score||a.selector.localeCompare(b.selector));
      const best=results.slice(0,5),ambiguous=best.length>1&&best[0].score-best[1].score<8;
      return {candidates:best,ambiguous,code:best.length?(ambiguous?'AMBIGUOUS_CANDIDATES':'CANDIDATES_FOUND'):'NO_RELIABLE_CANDIDATE',
        reason:best.length?(ambiguous?'Several similar elements were found. Review each target before choosing.':'A possible replacement was found. Review it before using it.'):'No sufficiently similar visible, enabled element was found. Pick a target manually.'};
    }
    function clearPreview() {
      window.__autoTabRecoveryPreview?.cleanup?.();
      return {ok:true};
    }
    function preview(selector) {
      clearPreview();
      const matches=queryAllPath(selector);
      if(matches.length!==1)return {ok:false,code:'PREVIEW_UNAVAILABLE',reason:'The proposed element is missing or no longer unique.'};
      const el=matches[0];if(!eligibility(el))return {ok:false,code:'PREVIEW_BLOCKED',reason:'The proposed element is hidden, disabled, covered or sensitive.'};
      el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const host=document.createElement('div');host.id='autotabclicker-recovery-preview';host.setAttribute('data-autotabclicker-recovery-preview','');
      Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'2147483646',pointerEvents:'none'});
      const shadow=host.attachShadow({mode:'open'}),box=document.createElement('div'),label=document.createElement('div');
      Object.assign(box.style,{position:'fixed',border:'3px solid #1764e8',borderRadius:'6px',background:'rgba(23,100,232,.10)',boxSizing:'border-box'});
      Object.assign(label.style,{position:'fixed',padding:'7px 10px',borderRadius:'6px',background:'#10213a',color:'#fff',font:'600 12px system-ui,sans-serif',maxWidth:'min(360px,calc(100vw - 16px))'});
      label.textContent='Suggested target · '+(nameOf(el)||el.localName)+' · Esc to dismiss';
      shadow.append(box,label);document.documentElement.append(host);
      function update(){
        if(!el.isConnected){cleanup();return;}
        const r=el.getBoundingClientRect();Object.assign(box.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
        Object.assign(label.style,{left:Math.max(8,Math.min(r.left,innerWidth-360))+'px',top:Math.max(8,r.top-36)+'px'});
      }
      function key(e){if(e.key==='Escape'){e.preventDefault();cleanup();}}
      function cleanup(){clearTimeout(timer);host.remove();document.removeEventListener('scroll',update,true);window.removeEventListener('resize',update);window.removeEventListener('pagehide',cleanup);document.removeEventListener('keydown',key,true);if(window.__autoTabRecoveryPreview?.cleanup===cleanup)delete window.__autoTabRecoveryPreview;}
      const timer=setTimeout(cleanup,6000);window.__autoTabRecoveryPreview={cleanup};
      document.addEventListener('scroll',update,{capture:true,passive:true});window.addEventListener('resize',update);window.addEventListener('pagehide',cleanup,{once:true});document.addEventListener('keydown',key,true);update();
      return {ok:true,expiresMs:6000};
    }
    try {
      switch(request?.action){
        case 'capture':{
          const matches=directElement?[directElement]:queryAllPath(String(request.selector||''));
          if(matches.length!==1)return {ok:false,fingerprint:null,code:'TARGET_UNAVAILABLE'};
          const result=fingerprint(matches[0],String(request.selector||''));
          return {ok:!!result,fingerprint:result,code:result?'FINGERPRINT_CAPTURED':'SENSITIVE_TARGET'};
        }
        case 'suggest':return candidates(request.fingerprint);
        case 'preview':return preview(String(request.selector||''));
        case 'clearPreview':return clearPreview();
        default:return {ok:false,code:'UNKNOWN_RECOVERY_OPERATION'};
      }
    } catch (_) { return {ok:false,code:'RECOVERY_UNAVAILABLE',reason:'The element information is unavailable or its selector is invalid.',fingerprint:null,candidates:[],ambiguous:false}; }
  }

  function create({cdp}) {
    async function request(tabId,payload) {
      const result=await cdp(tabId,'Runtime.evaluate',{expression:'('+pageProbe.toString()+')('+JSON.stringify(payload)+')',returnByValue:true});
      return result?.result?.value||{ok:false,code:'RECOVERY_UNAVAILABLE',reason:'The page did not return element information.',candidates:[],ambiguous:false};
    }
    return {
      async capture(tabId,selector){const result=await request(tabId,{action:'capture',selector});return sanitizeFingerprint(result.fingerprint);},
      async suggest(tabId,fingerprint){return request(tabId,{action:'suggest',fingerprint:sanitizeFingerprint(fingerprint)});},
      async preview(tabId,selector){return request(tabId,{action:'preview',selector});},
      async clearPreview(tabId){try{return await request(tabId,{action:'clearPreview'});}catch(_){return {ok:false,code:'PREVIEW_UNAVAILABLE'};}}
    };
  }
  globalThis.AutoTabRecovery={create,pageProbe,sanitizeFingerprint,
    collect:(element,selector='')=>pageProbe({action:'capture',selector},element).fingerprint||null};
})();

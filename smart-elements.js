/* Local, deterministic smart targets. No remote service or persistent page observer. */
(() => {
  'use strict';

  function normalize(raw) {
    const value=raw && typeof raw==='object' ? raw : {};
    const integer=(input,fallback,min,max)=>{
      const n=typeof input==='number'||typeof input==='string'?Number(input):NaN;
      return Number.isFinite(n)?Math.max(min,Math.min(max,Math.round(n))):fallback;
    };
    return {
      by:value.by==='selector'?'selector':'text',
      text:typeof value.text==='string'?value.text.slice(0,200):'Continue',
      match:value.match==='contains'?'contains':'exact',
      timeoutMs:integer(value.timeoutMs,10000,100,600000),
      pollMs:integer(value.pollMs,200,100,1000)
    };
  }

  // This function is serialized into the target page. Keep every dependency inside it.
  function probe(rule) {
    const fail=(code,reason,extra={})=>({found:false,code,reason,...extra});
    const clean=value=>String(value??'').normalize('NFKC').replace(/\s+/gu,' ').trim().toLocaleLowerCase();
    const composedParent=node=>node.parentElement||node.getRootNode()?.host||null;
    const unique=nodes=>[...new Set(nodes)];
    const text=clean(rule?.text);
    const selector=typeof rule?.selector==='string'?rule.selector.trim():'';
    const by=rule?.by==='selector'?'selector':'text';
    if(by==='text'&&!text)return fail('invalid-rule','Enter the text of the button to wait for.',{fatal:true});
    if(by==='selector'&&!selector)return fail('invalid-rule','Enter a CSS selector to wait for.',{fatal:true});

    // Custom shadow separators are recognized outside CSS strings, escapes and brackets.
    function selectorParts(value) {
      const parts=[];let start=0,quote='',square=0,round=0,escaped=false,comment=false;
      for(let i=0;i<value.length;i++){
        const c=value[i];
        if(comment){if(c==='*'&&value[i+1]==='/'){comment=false;i++;}continue;}
        if(escaped){escaped=false;continue;}
        if(c==='\\'){escaped=true;continue;}
        if(quote){if(c===quote)quote='';continue;}
        if(c==='"'||c==="'"){quote=c;continue;}
        if(c==='/'&&value[i+1]==='*'){comment=true;i++;continue;}
        if(c==='[')square++;else if(c===']')square--;
        else if(c==='(')round++;else if(c===')')round--;
        if(!square&&!round&&value.slice(i,i+3)==='>>>'){
          parts.push(value.slice(start,i).trim());start=i+3;i+=2;
        }
      }
      parts.push(value.slice(start).trim());
      if(parts.some(part=>!part))throw new Error('Each shadow-root selector must be nonempty.');
      return parts;
    }
    function queryPath(value) {
      const parts=selectorParts(value);let roots=[document],matches=[];
      for(let i=0;i<parts.length;i++){
        // Validate syntax even when an earlier host does not exist yet.
        document.querySelector(parts[i]);
        matches=unique(roots.flatMap(root=>[...root.querySelectorAll(parts[i])]));
        if(i<parts.length-1)roots=matches.map(el=>el.shadowRoot).filter(Boolean);
      }
      return matches;
    }
    function rootsWithOpenShadows() {
      const roots=[document];let examined=0;
      for(let i=0;i<roots.length&&i<256;i++){
        for(const node of roots[i].querySelectorAll('*')){
          if(++examined>100000)return roots;
          if(node.shadowRoot)roots.push(node.shadowRoot);
        }
      }
      return roots;
    }
    function accessibleName(el) {
      const labelled=el.getAttribute('aria-labelledby');
      if(labelled){
        const root=el.getRootNode();
        const name=labelled.trim().split(/\s+/).map(id=>{
          const label=root.getElementById?.(id)||document.getElementById(id);
          return label?.textContent||'';
        }).join(' ');
        if(clean(name))return name;
      }
      const aria=el.getAttribute('aria-label');
      if(aria?.trim())return aria;
      if(el.localName==='input')return el.value||el.getAttribute('alt')||
        (el.type==='submit'?'Submit':el.type==='reset'?'Reset':'');
      // Hidden descendants must not make a blank visible control match a label.
      const visible=typeof el.innerText==='string'?el.innerText:'';
      return clean(visible)?visible:el.getAttribute('title')||'';
    }
    function stateOf(el) {
      const r=el.getBoundingClientRect();
      if(!el.isConnected||r.width<=0||r.height<=0)return 'hidden';
      if(el.matches(':disabled'))return 'disabled';
      for(let node=el;node;node=composedParent(node)){
        const style=getComputedStyle(node);
        if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||Number(style.opacity)===0)return 'hidden';
        if(node.hasAttribute('inert')||node.getAttribute('aria-disabled')==='true')return 'disabled';
        if(node.getAttribute('aria-hidden')==='true')return 'hidden';
      }
      return 'eligible';
    }
    function visibleRect(el) {
      const r=el.getBoundingClientRect();
      const result={left:Math.max(0,r.left),top:Math.max(0,r.top),right:Math.min(innerWidth,r.right),bottom:Math.min(innerHeight,r.bottom)};
      for(let parent=composedParent(el);parent;parent=composedParent(parent)){
        const style=getComputedStyle(parent),rect=parent.getBoundingClientRect();
        if(/^(auto|scroll|hidden|clip)$/.test(style.overflowX)){
          result.left=Math.max(result.left,rect.left+parent.clientLeft);
          result.right=Math.min(result.right,rect.right);
        }
        if(/^(auto|scroll|hidden|clip)$/.test(style.overflowY)){
          result.top=Math.max(result.top,rect.top+parent.clientTop);
          result.bottom=Math.min(result.bottom,rect.bottom);
        }
      }
      return result;
    }
    function hitsTarget(el,x,y) {
      let hit=document.elementFromPoint(x,y);
      while(hit?.shadowRoot){
        const inner=hit.shadowRoot.elementFromPoint(x,y);
        if(!inner||inner===hit)break;
        hit=inner;
      }
      for(let node=hit;node;node=composedParent(node))if(node===el)return true;
      return false;
    }

    let candidates;
    try {
      candidates=by==='selector'?queryPath(selector):rootsWithOpenShadows().flatMap(root=>
        [...root.querySelectorAll('button,a[href],input[type="button"],input[type="submit"],input[type="reset"],input[type="image"],[role="button"],[role="link"]')]
          .filter(el=>{const name=clean(accessibleName(el));return rule.match==='contains'?name.includes(text):name===text;}));
    }catch(error){return fail('invalid-selector','Invalid CSS selector: '+String(error.message),{fatal:true});}
    candidates=unique(candidates);
    if(!candidates.length)return fail('not-found',by==='selector'?'Waiting for the selected element.':'Waiting for “'+String(rule.text).slice(0,200)+'”.');
    const states=candidates.map(el=>({el,state:stateOf(el)}));
    const available=states.filter(item=>item.state==='eligible');
    if(!available.length){
      const disabled=states.some(item=>item.state==='disabled');
      return fail(disabled?'disabled':'hidden',disabled?'Waiting for the matching element to become enabled.':'Waiting for the matching element to become visible.');
    }
    if(available.length>1)return fail('ambiguous','Found '+available.length+' matching elements. Use a more specific text or CSS selector.',{matches:available.length});
    const el=available[0].el;
    let rect=visibleRect(el);
    if(rect.right<=rect.left||rect.bottom<=rect.top){
      el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
      rect=visibleRect(el);
    }
    if(rect.right<=rect.left||rect.bottom<=rect.top)return fail('outside-viewport','Waiting for the matching element to become reachable.');
    const center={x:(rect.left+rect.right)/2,y:(rect.top+rect.bottom)/2};
    const points=[center,
      {x:rect.left+(rect.right-rect.left)*.2,y:center.y},
      {x:rect.right-(rect.right-rect.left)*.2,y:center.y},
      {x:center.x,y:rect.top+(rect.bottom-rect.top)*.2},
      {x:center.x,y:rect.bottom-(rect.bottom-rect.top)*.2}];
    for(const point of points)if(hitsTarget(el,point.x,point.y))return {found:true,...point,label:String(accessibleName(el)||el.localName).slice(0,200)};
    return fail('covered','Waiting for the matching element to be uncovered.');
  }

  globalThis.AutoTabSmart=Object.freeze({normalize,probe});
})();

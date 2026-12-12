/* Runs only after an explicit Pick action. No permanent content script. */
(() => {
  'use strict';
  const request=window.__autoTabClickerPickerRequest;
  const requestId=typeof request==='string'?request:request?.requestId;
  const pointMode=request?.target==='point';
  if(typeof requestId!=='string'||!requestId)return;
  delete window.__autoTabClickerPickerRequest;
  if (typeof window.__tabPilotCancelPicker==='function') window.__tabPilotCancelPicker();
  let hovered=null,finished=false,lastPoint=null;
  window.__autoTabClickerActivePickerRequest=requestId;
  const shield=pointMode?document.createElement('div'):null;
  if(shield){shield.setAttribute('data-autotabclicker-point-picker','');Object.assign(shield.style,{position:'fixed',inset:'0',zIndex:'2147483645',cursor:'crosshair',background:'transparent',touchAction:'none'});}
  const badge=document.createElement('div');
  badge.textContent=pointMode?'AutoTabClicker · Click the exact position to record · Esc to cancel':'AutoTabClicker · Click an element to select · Esc to cancel';
  badge.setAttribute('role','status');
  Object.assign(badge.style,{
    position:'fixed',top:'12px',left:'50%',transform:'translateX(-50%)',
    zIndex:'2147483647',padding:'12px 18px',borderRadius:'12px',
    background:'#10213a',color:'#ffffff',font:'600 13px system-ui,sans-serif',
    boxShadow:'0 6px 24px #0005',pointerEvents:'none',maxWidth:'calc(100vw - 32px)',
    boxSizing:'border-box',textAlign:'center',lineHeight:'1.5'
  });
  const highlight=document.createElement('div');
  Object.assign(highlight.style,{
    position:'fixed',zIndex:'2147483646',pointerEvents:'none',border:'2px solid #ffea00',
    background:'rgba(255,234,0,.10)',borderRadius:'5px',boxSizing:'border-box',display:'none',
    boxShadow:'0 0 0 1.5px #111,0 0 0 3px #fff,0 2px 9px #000'
  });
  const pointMarker=pointMode?document.createElement('div'):null;
  if(pointMarker){
    pointMarker.setAttribute('aria-hidden','true');
    Object.assign(pointMarker.style,{
      position:'fixed',left:'0',top:'0',width:'11.5px',height:'11.5px',
      transform:'translate(-50%,-50%)',borderRadius:'50%',
      border:'1.25px solid #ffea00',background:'rgba(255,23,68,.24)',
      boxShadow:'0 0 0 .75px #111, 0 0 0 1.5px #fff, 0 1px 4px #000',
      pointerEvents:'none',zIndex:'2147483647',display:'none',boxSizing:'border-box'
    });
    const center=document.createElement('span');
    Object.assign(center.style,{
      position:'absolute',left:'50%',top:'50%',width:'2.5px',height:'2.5px',
      transform:'translate(-50%,-50%)',borderRadius:'50%',
      background:'#ff1744',border:'0.5px solid #fff',
      boxShadow:'0 0 0 0.5px #111'
    });
    pointMarker.append(center);
  }
  if(shield)document.documentElement.append(shield);
  document.documentElement.append(highlight,badge);
  if(pointMarker)document.documentElement.append(pointMarker);
  function updateHighlight(){
    if(pointMode){
      if(lastPoint){
        pointMarker.style.left=lastPoint.x+'px';
        pointMarker.style.top=lastPoint.y+'px';
        pointMarker.style.display='block';
      }
      return;
    }
    if(!hovered?.isConnected){highlight.style.display='none';return;}
    const r=hovered.getBoundingClientRect();
    Object.assign(highlight.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',display:'block'});
  }
  function keepTargetMarker(spec){
    try{
      window.__autoMateTargetMarkerV1?.cleanup?.();
      document.querySelectorAll('[data-automate-target-marker]').forEach(marker=>marker.remove());
      delete window.__autoMateTargetMarkerV1;
      const ring=document.createElement('div');
      const center=document.createElement('span');
      ring.setAttribute('data-automate-target-marker','');
      ring.setAttribute('aria-hidden','true');
      ring.style.cssText='position:fixed!important;left:0!important;top:0!important;width:11.5px!important;height:11.5px!important;box-sizing:border-box!important;border:1.25px solid #ff1744!important;border-radius:50%!important;background:rgba(255,23,68,.22)!important;box-shadow:0 0 0 .75px #111,0 0 0 1.5px #fff,0 1px 4px #000!important;transform:translate(-50%,-50%)!important;pointer-events:none!important;touch-action:none!important;z-index:2147483647!important;display:block!important;';
      center.style.cssText='position:absolute!important;left:50%!important;top:50%!important;width:2.5px!important;height:2.5px!important;box-sizing:border-box!important;transform:translate(-50%,-50%)!important;border-radius:50%!important;background:#ff1744!important;border:.5px solid #fff!important;box-shadow:0 0 0 .5px #111!important;';
      const handle=document.createElement('span');
      handle.setAttribute('data-automate-marker-handle','');
      handle.style.cssText='position:absolute!important;right:-7px!important;top:-7px!important;width:12px!important;height:12px!important;border-radius:50%!important;background:radial-gradient(circle,#ffea00 0 2px,transparent 2.5px)!important;border:0!important;box-shadow:none!important;pointer-events:auto!important;cursor:grab!important;touch-action:none!important;';
      ring.append(center,handle);document.documentElement.append(ring);
      let current={...spec},observer=null,resizeObserver=null;
      ring.dataset.automateDragBound='1';
      let dragPointer=null,dragged=false;
      ring.addEventListener('pointerdown',event=>{
        if(!event.isTrusted||event.button!==0||!event.target?.closest?.('[data-automate-marker-handle]'))return;
        dragPointer=event.pointerId;dragged=false;if(event.target?.style)event.target.style.cursor='grabbing';
        try{event.target?.setPointerCapture(event.pointerId);}catch(_){}
        event.preventDefault();event.stopPropagation();
      });
      ring.addEventListener('pointermove',event=>{
        if(dragPointer!==event.pointerId)return;
        dragged=true;current={...current,target:'point',x:Math.round(event.clientX),y:Math.round(event.clientY),selector:''};
        ring.style.left=current.x+'px';ring.style.top=current.y+'px';event.preventDefault();event.stopPropagation();
      });
      const finishDrag=event=>{
        if(dragPointer!==event.pointerId)return;
        dragPointer=null;if(event.target?.style)event.target.style.cursor='grab';
        if(dragged){
          const payload={type:'TARGET_MARKER_MOVE',x:current.x,y:current.y,width:innerWidth,height:innerHeight,sequenceStepId:typeof request?.sequenceStepId==='string'?request.sequenceStepId:null};
          try{chrome.runtime.sendMessage(payload,()=>void chrome.runtime.lastError);}catch(_){}
        }
        event.preventDefault();event.stopPropagation();
      };
      ring.addEventListener('pointerup',finishDrag);
      ring.addEventListener('pointercancel',finishDrag);

      const resolveElement=()=>{
        try{
          const parts=String(current.selector||'').split(/\\s*>>>\\s*/);
          let root=document,el=null;
          for(let i=0;i<parts.length;i++){
            el=root.querySelector(parts[i]);
            if(!el)return null;
            if(i<parts.length-1){root=el.shadowRoot;if(!root)return null;}
          }
          return el;
        }catch(_){return null;}
      };
      const update=()=>{
        let x=current.x,y=current.y;
        if(current.target==='element'){
          const el=resolveElement();
          if(!el?.isConnected){ring.style.display='none';return;}
          const r=el.getBoundingClientRect();
          if(!r.width||!r.height){ring.style.display='none';return;}
          x=r.left+r.width/2;y=r.top+r.height/2;
        }
        if(!Number.isFinite(x)||!Number.isFinite(y)){ring.style.display='none';return;}
        ring.style.left=x+'px';ring.style.top=y+'px';ring.style.display='block';
      };
      const setStatus=status=>{
        const color=status==='running'?'#00c853':'#ff1744';
        ring.style.setProperty('border-color',color,'important');center.style.setProperty('background',color,'important');
      };
      const cleanup=()=>{
        observer?.disconnect();resizeObserver?.disconnect();
        document.removeEventListener('scroll',update,true);
        window.removeEventListener('resize',update);
        ring.remove();
        if(window.__autoMateTargetMarkerV1?.cleanup===cleanup)delete window.__autoMateTargetMarkerV1;
      };
      observer=new MutationObserver(records=>{if(records.some(record=>record.target!==ring&&!ring.contains(record.target)))update();});
      observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true});
      document.addEventListener('scroll',update,true);window.addEventListener('resize',update);
      window.__autoMateTargetMarkerV1={setStatus,update,cleanup,updateSpec(next){current={...next};update();}};
      setStatus('stopped');update();
    }catch(_){}
  }
  function cleanup(){
    if(finished)return;finished=true;
    highlight.remove();badge.remove();pointMarker?.remove();shield?.remove();
    document.removeEventListener('mousemove',move,true);
    document.removeEventListener('pointermove',move,true);
    document.removeEventListener(pointMode?'pointerup':'click',choose,true);
    document.removeEventListener('auxclick',choose,true);
    for(const type of blockedEvents)window.removeEventListener(type,blockPointer,true);
    document.removeEventListener('keydown',cancelKey,true);
    document.removeEventListener('scroll',updateHighlight,true);
    window.removeEventListener('resize',updateHighlight);
    window.removeEventListener('pagehide',pageHide);
    clearTimeout(expiry);
    if(window.__tabPilotCancelPicker===cancelPicker)delete window.__tabPilotCancelPicker;
    if(window.__autoTabClickerActivePickerRequest===requestId)delete window.__autoTabClickerActivePickerRequest;
  }
  function send(info){
    try {const result=chrome.runtime.sendMessage({type:'PICK_RESULT',requestId,...info});result?.catch?.(()=>{});}catch(_){}
  }
  function targetOf(e){const node=e.composedPath?.()[0]||e.target;return node instanceof Element?node:null;}
  function move(e){
    if(pointMode){lastPoint={x:e.clientX,y:e.clientY};badge.textContent='AutoTabClicker · X '+Math.round(e.clientX)+' · Y '+Math.round(e.clientY)+' · Click to record · Esc to cancel';updateHighlight();return;}
    const el=targetOf(e);if(!el || el===badge || el===highlight)return;
    hovered=el;updateHighlight();
  }
  function selectorInRoot(el,root){
    const unique=selector=>{try{return root.querySelectorAll(selector).length===1 && root.querySelector(selector)===el;}catch(_){return false;}};
    if(el.id){const selector='#'+CSS.escape(el.id);if(unique(selector))return selector;}
    for(const attr of ['data-testid','data-test','data-cy']){
      const value=el.getAttribute(attr);
      if(value){const selector=CSS.escape(el.localName)+'['+attr+'="'+CSS.escape(value)+'"]';if(unique(selector))return selector;}
    }
    const parts=[];
    let node=el;
    while(node instanceof Element){
      if(node.id){const id='#'+CSS.escape(node.id);if(root.querySelectorAll(id).length===1){parts.unshift(id);break;}}
      let n=1,prev=node;
      while((prev=prev.previousElementSibling))if(prev.localName===node.localName)n++;
      parts.unshift(CSS.escape(node.localName)+':nth-of-type('+n+')');
      node=node.parentElement;
    }
    const selector=parts.join(' > ');
    if(!unique(selector))throw new Error('This element cannot be uniquely selected. Try another element.');
    return selector;
  }
  function cssPath(el){
    const segments=[];
    for(let node=el;node;){
      const root=node.getRootNode();
      segments.unshift(selectorInRoot(node,root));
      node=root instanceof ShadowRoot?root.host:null;
    }
    // >>> traverses open shadow roots. Each segment remains a valid CSS selector.
    return segments.join(' >>> ');
  }
  function choose(e){
    if(!e.isTrusted)return;
    if(pointMode){
      if(e.button!==0)return;
      e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
      const pointViewport={width:innerWidth,height:innerHeight},x=Math.round(e.clientX),y=Math.round(e.clientY);
      if(x<0||y<0||x>=pointViewport.width||y>=pointViewport.height)return;
      keepTargetMarker({target:'point',x,y,selector:''});
      cleanup();send({x,y,pointViewport});return;
    }
    const el=targetOf(e);if(!el || el===badge || el===highlight)return;
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    if(el.localName==='canvas'){badge.textContent='Canvas clicks need an exact position. Press Esc, then choose Record position or Record points.';return;}
    let selector;
    try {selector=cssPath(el);if(selector.length>1000)throw new Error('This selector is too long. Try a parent element.');}
    catch(err){badge.textContent=err.message+' · Esc to cancel';return;}
    const r=el.getBoundingClientRect();
    const label=el.localName+(el.id?'#'+el.id:'')+(el.classList?.length?'.'+[...el.classList].slice(0,2).join('.'):'');
    const fingerprint=globalThis.AutoTabRecovery?.collect?.(el,selector)||null;
    const x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
    keepTargetMarker({target:'element',x,y,selector});
    cleanup();send({selector,label,fingerprint,x,y});
  }
  function cancelKey(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancelPicker();}}
  function cancelPicker(){cleanup();send({cancel:true});}
  function pageHide(){cleanup();send({cancel:true});}
  const blockedEvents=pointMode?['pointerdown','mousedown','mouseup','contextmenu']:[];
  function blockPointer(e){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}
  const expiry=setTimeout(cancelPicker,300000);
  window.__tabPilotCancelPicker=cancelPicker;
  document.addEventListener('mousemove',move,true);
  document.addEventListener('pointermove',move,true);
  document.addEventListener(pointMode?'pointerup':'click',choose,true);
  if(pointMode)document.addEventListener('auxclick',choose,true);
  for(const type of blockedEvents)window.addEventListener(type,blockPointer,true);
  document.addEventListener('keydown',cancelKey,true);
  document.addEventListener('scroll',updateHighlight,true);
  window.addEventListener('resize',updateHighlight);
  window.addEventListener('pagehide',pageHide,{once:true});
})();

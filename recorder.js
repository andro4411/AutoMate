/* On-demand, local action recording. No permanent content script or network endpoint. */
(() => {
  'use strict';
  const request=window.__autoTabClickerRecorderRequest;
  delete window.__autoTabClickerRecorderRequest;
  if(!request || typeof request.recordingId!=='string' || !request.recordingId)return;
  if(window.__autoTabClickerRecorder?.finish)void window.__autoTabClickerRecorder.finish();
  const recordingId=request.recordingId;
  const captureMode=request.captureMode==='coordinates'?'coordinates':'elements';
  const MAX_TEXT=10000;
  let finished=false,stopping=false,counter=0,skipped=0,stepCount=Number(request.stepCount)||0;
  let collectedPoints=0,lastPoint=null;
  let textTimer=null,scrollTimer=null,sendQueue=Promise.resolve(),scrollArmedUntil=0,transportFailed=false;
  const sensitiveElements=new WeakSet(),pendingTexts=new Map(),pendingScrolls=new Map(),ledger=new Map();
  const history=new WeakMap();
  const host=document.createElement('div');
  host.id='autotabclicker-recording-overlay';
  host.setAttribute('data-autotabclicker-recorder','');
  Object.assign(host.style,{position:'fixed',zIndex:'2147483647',top:'12px',right:'12px',maxWidth:'calc(100vw - 24px)',pointerEvents:'auto'});
  const shadow=host.attachShadow({mode:'open'});
  const style=document.createElement('style');
  style.textContent=':host{all:initial;font:13px system-ui,sans-serif;color:#eff5ff}*{box-sizing:border-box}.panel{display:flex;align-items:center;gap:10px;max-width:440px;padding:12px;background:#10213a;border:1px solid #3b577d;border-radius:12px;box-shadow:0 8px 30px #0004}.dot{width:9px;height:9px;background:#ff6579;border-radius:50%;flex:none}.copy{display:flex;flex-direction:column;gap:3px;min-width:0}.title{font-size:13px;font-weight:700}.detail{font-size:11px;line-height:1.45;color:#bfcee3}.move{width:24px;height:32px;flex:none;padding:0;border:1px solid #6b87aa;border-radius:6px;background:transparent;color:#e9f2ff;font:18px system-ui,sans-serif;cursor:grab;touch-action:none}.move:active{cursor:grabbing}.stop{border:1px solid #aac5eb;border-radius:8px;padding:9px 12px;background:#e9f2ff;color:#15345f;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.stop:hover{background:white}.stop:focus-visible,.move:focus-visible{outline:3px solid #80b6ff;outline-offset:3px}.stop:disabled{opacity:.6;cursor:wait}@media(max-width:450px){.panel{gap:7px;padding:9px}.title{font-size:12px}.stop{padding:8px}.detail{max-width:160px}}';
  const panel=document.createElement('div');panel.className='panel';
  const dot=document.createElement('span');dot.className='dot';dot.setAttribute('aria-hidden','true');
  const copy=document.createElement('div');copy.className='copy';
  const title=document.createElement('strong');title.className='title';title.textContent=captureMode==='coordinates'?'AutoTabClicker · Record points':'AutoTabClicker · Recording';
  const detail=document.createElement('span');detail.className='detail';detail.setAttribute('role','status');detail.setAttribute('aria-live','polite');
  const button=document.createElement('button');button.type='button';button.className='stop';button.textContent='Stop recording';
  const moveButton=document.createElement('button');moveButton.type='button';moveButton.className='move';moveButton.textContent='⠿';
  moveButton.setAttribute('aria-label','Move recording controls');moveButton.title='Drag to move, or focus and use arrow keys';
  let dragging=null;
  function position(x,y){
    const rect=host.getBoundingClientRect();
    host.style.right='auto';host.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';
    host.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';
  }
  moveButton.addEventListener('pointerdown',e=>{
    if(!e.isTrusted)return;e.preventDefault();const rect=host.getBoundingClientRect();
    dragging={x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};moveButton.setPointerCapture(e.pointerId);
  });
  moveButton.addEventListener('pointermove',e=>{if(dragging)position(dragging.left+e.clientX-dragging.x,dragging.top+e.clientY-dragging.y);});
  moveButton.addEventListener('pointerup',()=>{dragging=null;});
  moveButton.addEventListener('pointercancel',()=>{dragging=null;});
  moveButton.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];
    if(!delta)return;e.preventDefault();const rect=host.getBoundingClientRect();position(rect.left+delta[0],rect.top+delta[1]);
  });
  copy.append(title,detail);panel.append(moveButton,dot,copy,button);shadow.append(style,panel);document.documentElement.append(host);
  // A transparent selection surface prevents game/canvas/iframe handlers from
  // receiving the user's collection clicks. It never changes page layout.
  const pointSurface=captureMode==='coordinates'?document.createElement('div'):null;
  if(pointSurface){
    pointSurface.setAttribute('data-autotabclicker-point-surface','');pointSurface.setAttribute('aria-hidden','true');
    Object.assign(pointSurface.style,{position:'fixed',inset:'0',zIndex:'2147483646',background:'transparent',cursor:'crosshair',touchAction:'none'});
    for(const name of ['wheel','touchmove'])pointSurface.addEventListener(name,e=>{if(e.isTrusted){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}},{passive:false});
    document.documentElement.append(pointSurface);
  }

  function refresh(message=''){
    const text=message || (captureMode==='coordinates'?'Click to add point '+(collectedPoints+1)+' · '+stepCount+' / 40 steps · Esc to stop'+(lastPoint?' · X '+lastPoint.x+' · Y '+lastPoint.y:'')+(skipped?' · '+skipped+' skipped':''):`${stepCount} / 40 steps · Password and payment fields skipped${skipped?' · '+skipped+' skipped':''}`);
    if(detail.textContent!==text)detail.textContent=text;
  }
  refresh();
  const parentOf=node=>node?.parentElement || (node?.getRootNode?.() instanceof ShadowRoot?node.getRootNode().host:null);
  const sensitiveAuto=value=>/(?:^|\s)(?:cc-[^\s]+|one-time-code|current-password|new-password)(?:\s|$)/i.test(value||'');
  // Visibility toggles often leave a password input as type=text. Preserve
  // protection for conventional secret-field identities as well as its type.
  const sensitiveIdentity=value=>/(?:password|passwd|passcode|onetimecode|verificationcode|cardnumber|creditcard|cardsecuritycode|cardverification|cardexpiry|cardexpiration|ccnumber|ccexp|otp|cvv|cvc)/i.test(String(value||'').replace(/[^a-z0-9]/gi,''));
  function directlySensitive(el){
    return el instanceof Element && (sensitiveElements.has(el) ||
      (el.localName==='input' && ['password','file'].includes(el.type)) ||
      sensitiveAuto(el.getAttribute('autocomplete')) ||
      (['input','textarea'].includes(el.localName) && sensitiveIdentity([
        el.getAttribute('name')||'',el.id||'',el.getAttribute('aria-label')||'',
        ...[...(el.labels||[])].map(label=>label.textContent||'')].join(' '))) ||
      el.hasAttribute('data-private') || el.hasAttribute('data-sensitive'));
  }
  function isSensitive(el){
    for(let node=el;node instanceof Element;node=parentOf(node))if(directlySensitive(node)){sensitiveElements.add(node);sensitiveElements.add(el);return true;}
    return false;
  }
  let observer;
  const observerOptions={subtree:true,childList:true,attributes:true,attributeOldValue:true,
    attributeFilter:['type','autocomplete','name','id','aria-label','data-private','data-sensitive']};
  function markSensitive(root){
    if(root instanceof ShadowRoot)observer?.observe(root,observerOptions);
    if(root instanceof Element && directlySensitive(root))sensitiveElements.add(root);
    for(const node of root.querySelectorAll?.('*')||[]){
      if(directlySensitive(node))sensitiveElements.add(node);
      if(node.shadowRoot)markSensitive(node.shadowRoot);
    }
  }
  observer=new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='attributes'){
        const node=record.target;
        if((record.attributeName==='type' && /^(password|file)$/i.test(record.oldValue||'')) ||
          (record.attributeName==='autocomplete' && sensitiveAuto(record.oldValue)) ||
          (['name','id','aria-label'].includes(record.attributeName) && sensitiveIdentity(record.oldValue)) || directlySensitive(node)){
          sensitiveElements.add(node);pendingTexts.delete(node);
          for(const [id,item] of ledger)if(item.source===node && !item.sent)ledger.delete(id);
        }
      }else for(const node of record.addedNodes)if(node instanceof Element)markSensitive(node);
    }
  });
  observer.observe(document.documentElement,observerOptions);
  markSensitive(document);
  function ownEvent(e){return e.composedPath?.().includes(host) || e.target===host;}
  function pointTarget(e){
    if(!pointSurface)return eventTarget(e);
    pointSurface.style.pointerEvents='none';
    try{return document.elementFromPoint(e.clientX,e.clientY);}
    finally{pointSurface.style.pointerEvents='auto';}
  }
  function eventTarget(e){const node=e.composedPath?.()[0]||e.target;return node instanceof Element?node:null;}
  function editable(el){
    for(let node=el;node instanceof Element;node=parentOf(node)){
      if(node.localName==='textarea')return node;
      if(node.localName==='input' && ['text','search','url','tel','email','number','password'].includes(node.type))return node;
      if(node.isContentEditable && node.getAttribute('contenteditable')!=='false'){
        let root=node;
        while(root.parentElement?.isContentEditable)root=root.parentElement;
        return root;
      }
    }
    return null;
  }
  function actionable(el){
    for(let node=el;node instanceof Element;node=parentOf(node)){
      if(node.matches('button,a[href],input,textarea,select,[role="button"],[contenteditable]:not([contenteditable="false"])'))return node;
      if(node.localName==='label' && node.control)return node.control;
    }
    return el;
  }
  function selectorInRoot(el,root){
    const unique=selector=>{try{return root.querySelectorAll(selector).length===1 && root.querySelector(selector)===el;}catch(_){return false;}};
    if(el.id){const value='#'+CSS.escape(el.id);if(unique(value))return value;}
    for(const attr of ['data-testid','data-test','data-cy','name']){
      const value=el.getAttribute(attr);
      if(value){const selector=CSS.escape(el.localName)+'['+attr+'="'+CSS.escape(value)+'"]';if(unique(selector))return selector;}
    }
    const parts=[];
    for(let node=el;node instanceof Element;node=node.parentElement){
      if(node.id){const id='#'+CSS.escape(node.id);if(root.querySelectorAll(id).length===1){parts.unshift(id);break;}}
      let index=1;for(let prev=node.previousElementSibling;prev;prev=prev.previousElementSibling)if(prev.localName===node.localName)index++;
      parts.unshift(CSS.escape(node.localName)+':nth-of-type('+index+')');
    }
    const value=parts.join(' > ');
    if(!unique(value))throw new Error('Element cannot be uniquely selected');
    return value;
  }
  function cssPath(el){
    const parts=[];
    for(let node=el;node;){const root=node.getRootNode();parts.unshift(selectorInRoot(node,root));node=root instanceof ShadowRoot?root.host:null;}
    const value=parts.join(' >>> ');
    if(value.length>1000)throw new Error('Element selector is too long');
    return value;
  }
  function skippedField(){skipped++;refresh();}
  function descriptor(action,at=Date.now(),source=null){
    if(source && ['click','text'].includes(action.type)&&action.click?.target!=='point'){
      const fingerprint=globalThis.AutoTabRecovery?.collect?.(source,action.click?.selector||'')||null;
      if(fingerprint){action.fingerprint=fingerprint;action.click.fingerprint=fingerprint;}
    }
    return {action,at,eventId:recordingId+':'+(++counter),source,sent:false};
  }
  function publicItem(item){return {action:item.action,at:item.at,eventId:item.eventId};}
  function cleanUp(){
    clearTimeout(textTimer);clearTimeout(scrollTimer);clearTimeout(expiry);
    observer.disconnect();host.remove();pointSurface?.remove();
    for(const [name,fn] of listeners)document.removeEventListener(name,fn,true);
    window.removeEventListener('pagehide',pageHide);
    if(window.__autoTabClickerRecorder===api)delete window.__autoTabClickerRecorder;
  }
  function queue(items){
    for(const item of items){
      ledger.set(item.eventId,item);
      sendQueue=sendQueue.then(async()=>{
        if(finished || transportFailed || !ledger.has(item.eventId))return;
        if(item.source && isSensitive(item.source)){ledger.delete(item.eventId);skippedField();return;}
        item.sent=true;
        try{
          const result=await chrome.runtime.sendMessage({type:'RECORD_EVENT',recordingId,...publicItem(item)});
          if(result?.ok===false){transportFailed=true;refresh(result.error||'Recording could not save this action. Stop and reopen the extension.');return;}
          ledger.delete(item.eventId);
          const recording=result?.recording||result?.summary||result;
          if(Number.isFinite(recording?.stepCount))stepCount=recording.stepCount;
          else if(Number.isFinite(result?.stepCount))stepCount=result.stepCount;
          refresh();
          if(recording?.active===false){finished=true;cleanUp();}
        }catch(_){transportFailed=true;refresh('Connection interrupted. Stop recording to preserve pending actions.');}
      });
    }
    return sendQueue;
  }
  function buildPending(){
    clearTimeout(textTimer);clearTimeout(scrollTimer);textTimer=scrollTimer=null;
    const items=[];
    for(const [el,pending] of pendingTexts){
      if(!el.isConnected || isSensitive(el)){skippedField();continue;}
      try{
        const text=el.isContentEditable?el.innerText:el.value;
        if(typeof text!=='string' || text.length>MAX_TEXT){skippedField();continue;}
        const selector=cssPath(el);
        if(history.get(el)===text)continue;
        history.set(el,text);
        items.push(descriptor({type:'text',text,replace:true,count:1,afterMs:0,spacingMs:100,
          click:{target:'element',selector,pickedTabId:null,label:el.localName+(el.id?'#'+el.id:'')}},pending.at,el));
      }catch(_){skippedField();}
    }
    for(const [key,pending] of pendingScrolls){
      try{
        const el=pending.element;
        if(el && (!el.isConnected || isSensitive(el)))continue;
        const x=Math.round(el?el.scrollLeft:window.scrollX),y=Math.round(el?el.scrollTop:window.scrollY);
        const selector=el?cssPath(el):'';
        items.push(descriptor({type:'scroll',scroll:{x,y,selector},count:1,afterMs:0,spacingMs:100},pending.at,el));
      }catch(_){skippedField();}
    }
    pendingTexts.clear();pendingScrolls.clear();
    return items.sort((a,b)=>a.at-b.at);
  }
  function flush(){if(finished)return sendQueue;return queue(buildPending());}
  function recordClick(e){
    if(finished||stopping||!e.isTrusted||ownEvent(e))return;
    if(![0,1,2].includes(e.button))return;
    if(captureMode==='coordinates'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}
    const source=captureMode==='coordinates'?pointTarget(e):eventTarget(e);
    const el=actionable(source);if(!el)return;
    if(isSensitive(el)){pendingTexts.delete(el);skippedField();return;}
    const items=buildPending();
    try{
      const point=captureMode==='coordinates'||source?.localName==='canvas';
      const button=e.button===1?'middle':e.button===2?'right':'left';
      let click;
      if(point){
        const x=Math.round(e.clientX),y=Math.round(e.clientY),width=Math.round(innerWidth),height=Math.round(innerHeight);
        if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=width||y>=height)throw new Error('Mouse point is outside this page.');
        click={target:'point',selector:'',button,pickedTabId:null,x,y,pointViewport:{width,height},label:'X '+x+' · Y '+y};
        if(captureMode==='coordinates'){lastPoint={x,y};collectedPoints++;}
      }else click={target:'element',selector:cssPath(el),button,pickedTabId:null,label:el.localName+(el.id?'#'+el.id:'')};
      items.push(descriptor({type:'click',count:1,afterMs:0,spacingMs:100,click},Date.now(),el));
    }
    catch(_){skippedField();}
    queue(items);scrollArmedUntil=Date.now()+1200;
  }
  function beforeInput(e){if(e.isTrusted&&!ownEvent(e)){const el=editable(eventTarget(e));if(el&&isSensitive(el)){pendingTexts.delete(el);sensitiveElements.add(el);}}}
  function recordInput(e){
    if(captureMode==='coordinates'||finished||stopping||!e.isTrusted||ownEvent(e))return;
    const el=editable(eventTarget(e));if(!el)return;
    if(isSensitive(el)){pendingTexts.delete(el);skippedField();return;}
    pendingTexts.set(el,{at:Date.now()});clearTimeout(textTimer);textTimer=setTimeout(()=>{textTimer=null;void flush();},350);
  }
  const supportedCode=code=>/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2]))$/.test(code)||
    ['Space','Enter','Escape','Tab','Backspace','Delete','Insert','Home','End','PageUp','PageDown','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Semicolon','Equal','Comma','Minus','Period','Slash','Backquote','BracketLeft','BracketRight','Backslash','Quote'].includes(code);
  function recordKey(e){
    if(captureMode==='coordinates'){
      if(!finished&&!stopping&&e.isTrusted&&e.key==='Escape'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();void stop();}
      else if(!finished&&!stopping&&e.isTrusted&&!ownEvent(e)){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}
      return;
    }
    if(finished||stopping||!e.isTrusted||e.repeat||ownEvent(e)||['Control','Alt','Shift','Meta'].includes(e.key))return;
    const target=eventTarget(e),field=editable(target);
    if(target&&isSensitive(target)){pendingTexts.delete(field);return;}
    if(e.metaKey || e.getModifierState?.('AltGraph') || ((e.ctrlKey||e.metaKey)&&['c','v','x'].includes(e.key.toLowerCase())))return;
    if(field && !e.ctrlKey && !e.altKey &&
      (e.key.length===1 || ['Backspace','Delete'].includes(e.key) || (e.key==='Enter'&&(field.localName==='textarea'||field.isContentEditable))))return;
    if(!supportedCode(e.code))return;
    const items=buildPending();items.push(descriptor({type:'key',key:e.key,code:e.code,
      modifiers:{ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey},count:1,afterMs:0,spacingMs:100},Date.now(),target));queue(items);
    if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))scrollArmedUntil=Date.now()+1200;
  }
  function armScroll(e){if(captureMode!=='coordinates'&&e.isTrusted&&!ownEvent(e))scrollArmedUntil=Date.now()+1200;}
  function recordScroll(e){
    if(captureMode==='coordinates'||finished||stopping||!e.isTrusted||ownEvent(e)||Date.now()>scrollArmedUntil)return;
    const node=e.target;
    const element=node instanceof Element && node!==document.documentElement && node!==document.body && node!==document.scrollingElement?node:null;
    if(element&&isSensitive(element))return;
    pendingScrolls.set(element||window,{element,at:Date.now()});clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{scrollTimer=null;void flush();},250);
  }
  function finish(){
    if(finished)return {actions:[],skipped};
    const pending=buildPending();
    finished=true;cleanUp();
    const actions=[...ledger.values(),...pending].filter(item=>!item.source||!isSensitive(item.source)).sort((a,b)=>a.at-b.at).map(publicItem);
    ledger.clear();
    return {actions,skipped};
  }
  async function stop(){
    if(finished||stopping)return;
    stopping=true;button.disabled=true;button.textContent='Saving…';
    try{
      await flush();
      if(finished)return;
      const result=await chrome.runtime.sendMessage({type:'RECORD_STOP',recordingId});
      if(result?.ok===false)throw new Error(result.error||'Recording could not be saved');
      if(!finished){finished=true;cleanUp();}
    }catch(e){stopping=false;button.disabled=false;button.textContent='Retry stop';refresh(e.message||'Could not stop recording. Reopen the extension.');}
  }
  function pageHide(){
    // Initiate one bounded flush before document teardown. A queued microtask
    // would be cancelled by finish(), so send the pending batch immediately.
    // Navigation can still cancel delivery; acknowledged actions stay saved.
    const pending=finish();
    try{
      const result=chrome.runtime.sendMessage({type:'RECORD_STOP',recordingId,
        actions:pending.actions,reason:'Page navigated or closed.'});
      result?.catch?.(()=>{});
    }catch(_){}
  }
  function consumePointSelection(e){
    if(captureMode==='coordinates'&&!finished&&!stopping&&e.isTrusted&&!ownEvent(e)){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}
  }
  const listeners=[['click',recordClick],['auxclick',recordClick],['beforeinput',beforeInput],['input',recordInput],['keydown',recordKey],['wheel',armScroll],['touchmove',armScroll],['pointerdown',armScroll],['scroll',recordScroll]];
  if(captureMode==='coordinates')for(const name of ['pointerdown','pointerup','mousedown','mouseup','contextmenu'])listeners.push([name,consumePointSelection]);
  for(const [name,fn] of listeners)document.addEventListener(name,fn,{capture:true,passive:name==='wheel'||name==='touchmove'||name==='scroll'});
  window.addEventListener('pagehide',pageHide,{once:true});
  button.addEventListener('click',()=>void stop());
  const expiry=setTimeout(()=>void stop(),30*60*1000);
  const api={recordingId,finish,stop};
  window.__autoTabClickerRecorder=api;
})();

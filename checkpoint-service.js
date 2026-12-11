/* Workflow checkpoint capture. No focus changes, uploads or implicit consent. */
(() => {
  'use strict';
  function pagePrivacyProbe(){
    try{
      if(!/^https?:$/.test(location.protocol))return {allowed:false,reason:'This page cannot be captured by workflow checkpoints.'};
      if(/[?&](?:password|passwd|token|access_token|refresh_token|secret|api_key|auth|session|code)=/i.test(location.search))return {allowed:false,reason:'The page address contains potentially sensitive authentication information.'};
      if(/(?:^|\/)(?:inbox|messages?|chats?|mail|checkout|payments?|password|signin|login)(?:\/|$)/i.test(location.pathname))return {allowed:false,reason:'This page appears to contain private messages, authentication or payment information.'};
      const roots=[document];let examined=0;
      for(let i=0;i<roots.length&&i<128;i++){
        for(const host of roots[i].querySelectorAll('*')){
          if(++examined>50000)return {allowed:false,reason:'The page is too large to complete privacy checks safely.'};
          if(host.shadowRoot)roots.push(host.shadowRoot);
        }
        for(const el of roots[i].querySelectorAll('input,textarea,iframe,frame,[contenteditable],[data-private],[data-sensitive],[aria-label]')){
          const r=el.getBoundingClientRect(),style=getComputedStyle(el);
          if(!r.width||!r.height||r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth||style.display==='none'||style.visibility==='hidden')continue;
          if(el.localName==='iframe'||el.localName==='frame')return {allowed:false,reason:'A visible embedded frame cannot be checked for private content. No screenshot was collected.'};
          const autocomplete=el.getAttribute('autocomplete')||'';
          const name=(el.getAttribute('name')||'')+' '+(el.id||'')+' '+(el.getAttribute('aria-label')||'');
          if(el.hasAttribute('data-private')||el.hasAttribute('data-sensitive')||el.type==='password'||
            /(?:^|\s)(?:cc-[^\s]+|one-time-code|current-password|new-password)(?:\s|$)/i.test(autocomplete)||
            /(?:password|passwd|passcode|credit.?card|card.?number|card.?security|payment|private.?message|verification.?code|one.?time.?code|auth(?:entication|orization)?.?token|access.?token|api.?key|secret|(?:^|[^a-z])(?:otp|cvv|cvc)(?:$|[^a-z]))/i.test(name))
            return {allowed:false,reason:'A visible sensitive field or private-content marker blocks checkpoint capture.'};
        }
      }
      if(roots.length>=128)return {allowed:false,reason:'The page has too many embedded content roots to complete privacy checks safely.'};
      return {allowed:true};
    }catch(_){return {allowed:false,reason:'Page privacy checks were unavailable; no screenshot was collected.'};}
  }
  const create=({cdp,store})=>{
    let counter=0;
    const id=()=>typeof globalThis.crypto?.randomUUID==='function'?'checkpoint:'+crypto.randomUUID():'checkpoint:'+Date.now().toString(36)+':'+(++counter);
    async function capture(request={}){
      const record={id:id(),runId:String(request.runId||'').slice(0,160),stepId:String(request.stepId||'').slice(0,160),
        tabId:Number.isInteger(request.tabId)?request.tabId:null,workflowName:String(request.workflowName||'').slice(0,120),
        phase:['before','after','onFailure','manual'].includes(request.phase)?request.phase:'manual',createdAt:Date.now()};
      const outcome=(status,reason,code)=>({...record,status,reason,code});
      let policy;
      try{policy=await store.getSettings();}catch(_){return outcome('unavailable','Checkpoint settings could not be read. No image was collected.','SETTINGS_UNAVAILABLE');}
      if(policy.screenshotsEnabled!==true||request.optIn!==true)return outcome('disabled','Screenshots require both the global privacy setting and this workflow’s explicit opt-in.','CONSENT_REQUIRED');
      if(record.tabId===null||!record.runId)return outcome('unavailable','Select a running workflow and its target tab before capturing.','INVALID_TARGET');
      let privacy;
      try{
        const result=await cdp(record.tabId,'Runtime.evaluate',{expression:'('+pagePrivacyProbe.toString()+')()',returnByValue:true});
        privacy=result?.result?.value;
      }catch(_){return outcome('unavailable','The target page could not be inspected. No image was collected.','PRIVACY_CHECK_UNAVAILABLE');}
      if(privacy?.allowed!==true)return outcome('blocked-sensitive',privacy?.reason||'Privacy checks blocked this capture.','SENSITIVE_PAGE');
      let result;
      try{result=await cdp(record.tabId,'Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});}
      catch(_){return outcome('unavailable','The browser could not capture this tab. Its focus was not changed.','CAPTURE_UNAVAILABLE');}
      if(typeof result?.data!=='string'||!result.data||result.data.length>28*1024*1024||!/^[A-Za-z0-9+/]*={0,2}$/.test(result.data))return outcome('unavailable','The browser returned no usable checkpoint image.','INVALID_CAPTURE');
      let blob;
      try{
        const decoded=atob(result.data),bytes=new Uint8Array(decoded.length);
        for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
        if(bytes.length<8||![137,80,78,71,13,10,26,10].every((value,index)=>bytes[index]===value))return outcome('unavailable','The browser returned an invalid checkpoint image.','INVALID_CAPTURE');
        blob=new Blob([bytes],{type:'image/png'});
      }catch(_){return outcome('unavailable','Image processing is unavailable in this browser context.','IMAGE_UNAVAILABLE');}
      try{return {...await store.putCheckpoint({...record,blob}),code:'CAPTURED'};}
      catch(_){return outcome('storage-error','The screenshot could not be retained locally. Check storage limits or delete older history.','CHECKPOINT_STORAGE_FAILED');}
    }
    async function get(checkpointId){
      let checkpoint;
      try{checkpoint=await store.getCheckpoint(checkpointId);}catch(_){return {checkpoint:{id:checkpointId,status:'unavailable',reason:'Local checkpoint storage is unavailable.'}};}
      if(!checkpoint?.blob)return {checkpoint:{id:checkpointId,status:'unavailable',reason:'This checkpoint was deleted, expired or could not be captured.'}};
      try{
        const bytes=new Uint8Array(await checkpoint.blob.arrayBuffer());let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        const {blob,...metadata}=checkpoint;
        return {checkpoint:metadata,dataUrl:'data:'+blob.type+';base64,'+btoa(binary)};
      }catch(_){return {checkpoint:{id:checkpointId,status:'unavailable',reason:'The local checkpoint could not be decoded.'}};}
    }
    return {capture,get,delete:checkpointId=>store.deleteCheckpoint(checkpointId)};
  };
  globalThis.AutoTabCheckpoints={create,pagePrivacyProbe};
})();

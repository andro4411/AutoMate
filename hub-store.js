/* Local Automation Hub persistence. Images stay in IndexedDB as Blobs. */
(() => {
  'use strict';
  const PREFIX='automationHub:';
  const DB_NAME='autotabclicker-hub-v1';
  const DEFAULTS={screenshotsEnabled:false,maxRuns:30,maxAgeDays:7,maxBytes:50*1024*1024};
  const limits={maxRuns:[1,100],maxAgeDays:[1,90],maxBytes:[1024*1024,200*1024*1024]};
  const copy=value=>typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
  function failure(code,message){const error=new Error(message);error.code=code;return error;}
  function settings(raw){
    const value=raw&&typeof raw==='object'?raw:{};
    const result={screenshotsEnabled:value.screenshotsEnabled===true};
    for(const [key,[min,max]] of Object.entries(limits)){
      const number=typeof value[key]==='number'||typeof value[key]==='string'?Number(value[key]):NaN;
      result[key]=Number.isFinite(number)?Math.max(min,Math.min(max,Math.round(number))):DEFAULTS[key];
    }
    return result;
  }
  function text(raw,max=400){
    return String(raw??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email]')
      .replace(/\b(?:Bearer\s+)[A-Za-z0-9._~+\/-]+/gi,'Bearer [redacted]')
      .replace(/\b(?:sk-|ghp_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]{12,}\b/g,'[redacted]')
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,'[redacted]')
      .replace(/((?:[?&]|\b)(?:token|access_token|refresh_token|authorization|password|secret|api_key|auth|session)=)[^&#\s]+/gi,'$1[redacted]')
      .replace(/(\[\s*(?:value|data-(?:token|secret|auth|password))\s*[*^$|~]?=\s*)(["'])[^"']*\2/gi,'$1"[redacted]"')
      .replace(/\b\d{12,19}\b/g,'[number]').slice(0,max);
  }
  const privateKey=/^(?:text|value|expected|baseline|baselines|password|passwd|passcode|token|accessToken|refreshToken|authorization|cookie|cookies|headers|requestBody|responseBody|html|innerHTML|formValues|config|dataUrl|base64|blob)$/i;
  function diagnostic(value,depth=0,key=''){
    if(depth>9)return '[details omitted]';
    if(value==null||typeof value==='boolean')return value;
    if(typeof value==='number')return Number.isFinite(value)?value:0;
    if(typeof value==='string'){
      if(/^(?:id|runId|workflowId|stepId|candidateId|checkpointId)$/.test(key)&&validId(value))return value;
      if(/^(?:url|pageUrl|originalUrl|tabUrl)$/i.test(key))return text(value.split(/[?#]/,1)[0],500);
      return text(value,1000);
    }
    if(Array.isArray(value))return value.slice(-1000).map(item=>diagnostic(item,depth+1));
    if(typeof value!=='object')return undefined;
    const result={};
    for(const [name,item] of Object.entries(value).slice(0,80)){
      if(privateKey.test(name)||['__proto__','prototype','constructor'].includes(name))continue;
      const clean=diagnostic(item,depth+1,name);if(clean!==undefined)result[name]=clean;
    }
    return result;
  }
  const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(value);
  function requireId(id){if(!validId(id))throw failure('INVALID_ID','Choose a valid saved item.');return id;}
  function normalizedRun(raw){
    if(!raw||typeof raw!=='object')throw failure('INVALID_RUN','The run record is invalid.');
    requireId(raw.id||raw.runId);
    const run=diagnostic(raw);
    run.id=raw.id||raw.runId;
    run.updatedAt=Date.now();
    if(!Number.isFinite(run.startedAt))run.startedAt=Date.now();
    if(Array.isArray(raw.steps)&&raw.steps.length>1000)run.timelineTruncated=true;
    if(JSON.stringify(run).length>512*1024){
      for(const key of ['steps','timeline','events'])if(Array.isArray(run[key]))run[key]=run[key].slice(-100);
      run.timelineTruncated=true;
    }
    if(JSON.stringify(run).length>512*1024)throw failure('RUN_TOO_LARGE','This diagnostic record exceeds the local size limit.');
    return run;
  }
  const summary=run=>{
    const result={};
    for(const key of ['id','runId','workflowId','workflowName','name','tabId','tabTitle','startedAt','endedAt','updatedAt','duration','durationMs','status','state','stepCount','passed','failed','successfulSteps','failedSteps','passedSteps','unverified','skipped','stopReason','errorSummary','interrupted','timelineTruncated','storage'])
      if(run[key]!==undefined)result[key]=run[key];
    if(Array.isArray(run.steps)){
      result.stepCount=run.stepCount??run.steps.length;
      result.passed=run.steps.filter(step=>step.status==='PASSED').length;
      result.failed=run.steps.filter(step=>step.status==='FAILED').length;
      result.unverified=run.steps.filter(step=>step.status==='UNVERIFIED').length;
      result.skipped=run.steps.filter(step=>step.status==='SKIPPED').length;
    }
    result.checkpointCount=Array.isArray(run.checkpoints)?run.checkpoints.filter(item=>item.status==='captured').length:0;
    result.checkpointAttempts=Array.isArray(run.checkpoints)?run.checkpoints.length:0;
    return result;
  };
  function create(options={}){
    const chrome=options.chrome||globalThis.chrome;
    if(!chrome?.storage?.local)throw failure('STORAGE_UNAVAILABLE','Browser-local extension storage is unavailable.');
    let idb;
    try{idb=Object.prototype.hasOwnProperty.call(options,'indexedDB')?options.indexedDB:globalThis.indexedDB;}catch(_){idb=null;}
    let databasePromise=null,queue=Promise.resolve(),ready=null;
    const serial=fn=>{const job=queue.catch(()=>{}).then(fn);queue=job;return job;};
    const get=async(key,fallback)=>{const data=await chrome.storage.local.get(PREFIX+key);return data[PREFIX+key]??fallback;};
    const set=(key,value)=>chrome.storage.local.set({[PREFIX+key]:value});
    function database(){
      if(databasePromise)return databasePromise;
      databasePromise=new Promise((resolve,reject)=>{
        if(!idb?.open){reject(failure('IDB_UNAVAILABLE','Local image storage is unavailable in this browser context.'));return;}
        let settled=false,request,timer;
        const finish=(error,db)=>{
          if(settled){if(db)db.close();return;}settled=true;clearTimeout(timer);
          if(error)reject(error);else{db.onversionchange=()=>db.close();resolve(db);}
        };
        try{request=idb.open(DB_NAME,1);}catch(_){finish(failure('IDB_UNAVAILABLE','Local image storage could not be opened.'));return;}
        timer=setTimeout(()=>finish(failure('IDB_BLOCKED','Local image storage is blocked by another browser context.')),5000);
        request.onupgradeneeded=()=>{
          const db=request.result;
          if(!db.objectStoreNames.contains('checkpoints'))db.createObjectStore('checkpoints',{keyPath:'id'});
          if(!db.objectStoreNames.contains('runs'))db.createObjectStore('runs',{keyPath:'id'});
        };
        request.onerror=()=>finish(failure('IDB_UNAVAILABLE','Local image storage could not be opened.'));
        request.onblocked=()=>finish(failure('IDB_BLOCKED','Local image storage is blocked by another browser context.'));
        request.onsuccess=()=>finish(null,request.result);
      });
      // Metadata may still be usable when image storage is unavailable.
      void databasePromise.catch(()=>{});return databasePromise;
    }
    async function transaction(storeName,mode,operation){
      const db=await database();
      return new Promise((resolve,reject)=>{
        let tx,value;
        try{tx=db.transaction(storeName,mode);operation(tx.objectStore(storeName),result=>{value=result;});}
        catch(_){reject(failure('IDB_WRITE_FAILED','Local diagnostic storage could not complete the operation.'));return;}
        tx.oncomplete=()=>resolve(value);
        tx.onerror=tx.onabort=()=>reject(failure('IDB_WRITE_FAILED','Local diagnostic storage could not complete the operation.'));
      });
    }
    const dbGet=(store,id)=>transaction(store,'readonly',(object,setResult)=>{const r=object.get(id);r.onsuccess=()=>setResult(r.result||null);});
    const dbPut=(store,value)=>transaction(store,'readwrite',object=>object.put(value));
    const dbDelete=(store,id)=>transaction(store,'readwrite',object=>object.delete(id));
    const dbClear=store=>transaction(store,'readwrite',object=>object.clear());
    async function init(){
      if(!ready)ready=serial(async()=>{
        const current=settings(await get('settings',{}));await set('settings',current);
        let imageStorage=true;try{await database();}catch(_){imageStorage=false;}
        await cleanupInternal();
        return {imageStorage,settings:current};
      });
      return ready;
    }
    async function removeCheckpointInternal(id,records=null){
      const checkpoints=records||await get('checkpoints',[]);
      const existing=checkpoints.find(item=>item.id===id);
      if(existing)await dbDelete('checkpoints',id).catch(error=>{if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;});
      return checkpoints.filter(item=>item.id!==id);
    }
    async function removeRunInternal(id){
      await dbDelete('runs',id).catch(error=>{if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;});
      await chrome.storage.local.remove(PREFIX+'run:'+id);
      const checkpoints=await get('checkpoints',[]);
      for(const image of checkpoints.filter(item=>item.runId===id))await dbDelete('checkpoints',image.id).catch(error=>{if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;});
      await set('checkpoints',checkpoints.filter(item=>item.runId!==id));
      await set('runs',(await get('runs',[])).filter(run=>run.id!==id));
    }
    async function cleanupInternal(){
      const policy=settings(await get('settings',{})),cutoff=Date.now()-policy.maxAgeDays*86400000;
      const originalImageCount=(await get('checkpoints',[])).length;
      const runs=await get('runs',[]),ordered=[...runs].sort((a,b)=>(b.startedAt||0)-(a.startedAt||0));
      const kept=new Set(ordered.filter(run=>(run.startedAt||0)>=cutoff).slice(0,policy.maxRuns).map(run=>run.id));
      const removed=runs.filter(run=>!kept.has(run.id));
      for(const run of removed)await removeRunInternal(run.id);
      let images=await get('checkpoints',[]),removedImages=0;
      const invalid=images.filter(image=>(image.createdAt||0)<cutoff||!kept.has(image.runId));
      for(const image of invalid){images=await removeCheckpointInternal(image.id,images);removedImages++;}
      let bytes=images.reduce((sum,image)=>sum+(image.bytes||0),0);
      for(const image of [...images].sort((a,b)=>(a.createdAt||0)-(b.createdAt||0))){
        if(bytes<=policy.maxBytes&&images.length<=1500)break;
        images=await removeCheckpointInternal(image.id,images);bytes-=image.bytes||0;removedImages++;
      }
      await set('checkpoints',images);
      return {deletedRuns:removed.length,deletedCheckpoints:Math.max(0,originalImageCount-images.length),retainedBytes:Math.max(0,bytes)};
    }
    async function list(name){await init();await queue.catch(()=>{});const value=await get(name,[]);return Array.isArray(value)?copy(value):[];}
    const listWorkflows=()=>list('workflows'),listTemplates=()=>list('templates'),listRuns=()=>list('runs');
    async function saveWorkflow(raw){return serial(async()=>{
      const workflow=globalThis.AutoTabWorkflowSchema?.normalizeWorkflow?AutoTabWorkflowSchema.normalizeWorkflow(raw,{strict:true}):copy(raw);
      requireId(workflow.id);
      if(typeof workflow.name!=='string'||!workflow.name.trim()||!workflow.config||typeof workflow.config!=='object')throw failure('INVALID_WORKFLOW','The workflow is incomplete.');
      if(JSON.stringify(workflow).length>512*1024)throw failure('WORKFLOW_TOO_LARGE','The workflow exceeds the local size limit.');
      const entries=await get('workflows',[]),index=entries.findIndex(item=>item.id===workflow.id);
      workflow.updatedAt=Date.now();workflow.createdAt=Number.isFinite(workflow.createdAt)?workflow.createdAt:Date.now();
      if(index<0){if(entries.length>=100)throw failure('WORKFLOW_LIMIT','Delete an old workflow before saving another.');entries.push(workflow);}else entries[index]=workflow;
      await set('workflows',entries);return copy(workflow);
    });}
    async function deleteWorkflow(id){requireId(id);return serial(async()=>{await set('workflows',(await get('workflows',[])).filter(item=>item.id!==id));return {deleted:true,id};});}
    async function saveTemplate(raw){return serial(async()=>{
      const template=globalThis.AutoTabWorkflowSchema?.normalizeTemplate?AutoTabWorkflowSchema.normalizeTemplate(raw,{strict:true}):copy(raw);requireId(template.id);
      if(template.readOnly===true||String(template.id).startsWith('builtin:'))throw failure('READ_ONLY','Built-in templates cannot be changed. Save an editable copy.');
      if(typeof template.name!=='string'||!template.name.trim()||!template.config||typeof template.config!=='object')throw failure('INVALID_TEMPLATE','The template is incomplete.');
      if(JSON.stringify(template).length>512*1024)throw failure('TEMPLATE_TOO_LARGE','The template exceeds the local size limit.');
      const entries=await get('templates',[]),index=entries.findIndex(item=>item.id===template.id);
      template.updatedAt=Date.now();template.createdAt=Number.isFinite(template.createdAt)?template.createdAt:Date.now();
      if(index<0){if(entries.length>=100)throw failure('TEMPLATE_LIMIT','Delete an old template before saving another.');entries.push(template);}else entries[index]=template;
      await set('templates',entries);return copy(template);
    });}
    async function deleteTemplate(id){requireId(id);return serial(async()=>{await set('templates',(await get('templates',[])).filter(item=>item.id!==id));return {deleted:true,id};});}
    async function saveRun(raw){return serial(async()=>{
      const run=normalizedRun(raw);
      try{await dbPut('runs',run);run.storage='indexeddb';}
      catch(error){
        if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;
        run.storage='local-metadata';await set('run:'+run.id,run);
      }
      const entries=await get('runs',[]),index=entries.findIndex(item=>item.id===run.id);
      if(index<0)entries.push(summary(run));else entries[index]=summary(run);
      await set('runs',entries);
      await cleanupInternal();return copy(run);
    });}
    async function getRun(id){requireId(id);await init();await queue.catch(()=>{});
      try{const run=await dbGet('runs',id);if(run)return copy(run);}catch(error){if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;}
      return copy(await get('run:'+id,null));
    }
    async function deleteRun(id){requireId(id);return serial(async()=>{await removeRunInternal(id);return {deleted:true,id};});}
    async function clearHistory(){return serial(async()=>{
      const all=await chrome.storage.local.get(null);
      const keys=Object.keys(all).filter(key=>key.startsWith(PREFIX+'run:'));
      if(keys.length)await chrome.storage.local.remove(keys);
      for(const store of ['runs','checkpoints'])await dbClear(store).catch(error=>{if(error.code!=='IDB_UNAVAILABLE'&&error.code!=='IDB_BLOCKED')throw error;});
      await chrome.storage.local.set({[PREFIX+'runs']:[],[PREFIX+'checkpoints']:[]});
      return {deleted:true};
    });}
    async function getSettings(){await init();await queue.catch(()=>{});return settings(await get('settings',{}));}
    async function saveSettings(raw){return serial(async()=>{
      const next=settings({...await get('settings',{}),...(raw&&typeof raw==='object'?raw:{})});
      await set('settings',next);await cleanupInternal();return copy(next);
    });}
    async function putCheckpoint(raw){return serial(async()=>{
      const blob=raw?.blob;
      if(!blob||typeof blob.arrayBuffer!=='function'||!Number.isFinite(blob.size)||blob.size<1||!/^image\/(?:png|jpeg|webp)$/.test(blob.type||''))throw failure('INVALID_IMAGE','The checkpoint image is invalid.');
      const policy=settings(await get('settings',{}));
      if(blob.size>Math.min(policy.maxBytes,20*1024*1024))throw failure('IMAGE_TOO_LARGE','This screenshot exceeds the configured local storage limit.');
      requireId(raw.id);requireId(raw.runId);
      const record={id:raw.id,runId:raw.runId,stepId:validId(raw.stepId)?raw.stepId:'',tabId:Number.isInteger(raw.tabId)?raw.tabId:null,
        workflowName:text(raw.workflowName,120),phase:['before','after','onFailure','manual'].includes(raw.phase)?raw.phase:'manual',
        createdAt:Number.isFinite(raw.createdAt)?raw.createdAt:Date.now(),status:'captured',bytes:blob.size,mimeType:blob.type};
      await dbPut('checkpoints',{...record,blob});
      const entries=(await get('checkpoints',[])).filter(item=>item.id!==record.id);entries.push(record);
      try{await set('checkpoints',entries);await cleanupInternal();}
      catch(error){await dbDelete('checkpoints',record.id).catch(()=>{});throw error;}
      const retained=await get('checkpoints',[]);
      if(!retained.some(item=>item.id===record.id))throw failure('RETENTION_REMOVED','Retention settings removed the screenshot immediately.');
      return copy(record);
    });}
    async function getCheckpoint(id){requireId(id);await init();await queue.catch(()=>{});return dbGet('checkpoints',id);}
    async function deleteCheckpoint(id){requireId(id);return serial(async()=>{await set('checkpoints',await removeCheckpointInternal(id));return {deleted:true,id};});}
    async function cleanup(){return serial(cleanupInternal);}
    async function clearAll(){await clearHistory();return serial(async()=>{
      const all=await chrome.storage.local.get(null),keys=Object.keys(all).filter(key=>key.startsWith(PREFIX));
      if(keys.length)await chrome.storage.local.remove(keys);await set('settings',copy(DEFAULTS));return {deleted:true};
    });}
    return {init,listWorkflows,saveWorkflow,deleteWorkflow,listTemplates,saveTemplate,deleteTemplate,listRuns,getRun,saveRun,deleteRun,clearHistory,getSettings,saveSettings,putCheckpoint,getCheckpoint,deleteCheckpoint,cleanup,clearAll};
  }
  globalThis.AutoTabHubStore={create,defaults:copy(DEFAULTS),normalizeSettings:settings,safeDiagnostic:diagnostic,databaseName:DB_NAME};
})();

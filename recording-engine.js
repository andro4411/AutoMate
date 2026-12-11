/* Local recorder state. Imported by the MV3 worker; no network service. */
(() => {
  'use strict';
  const MAX_STEPS=40, MAX_DURATION=30*60*1000, MAX_TEXT=40000;
  globalThis.AutoTabRecording={create({chrome,readTabConfig,saveTabConfig,normalizeSequenceStep,isBusy,preparePointCapture,releasePointCapture}){
    const states=new Map(),queues=new Map();
    const key=id=>'actionRecording:'+id;
    const serial=(id,fn)=>{
      const job=(queues.get(id)||Promise.resolve()).catch(()=>{}).then(fn);
      queues.set(id,job);
      void job.finally(()=>{if(queues.get(id)===job)queues.delete(id);}).catch(()=>{});
      return job;
    };
    async function load(id){
      if(states.has(id))return states.get(id);
      const data=(await chrome.storage.session.get(key(id)))[key(id)];
      if(!data || typeof data.recordingId!=='string' || !Number.isFinite(data.startedAt))return null;
      data.eventIds=Array.isArray(data.eventIds)?data.eventIds.slice(-100):[];
      data.captureMode=data.captureMode==='coordinates'?'coordinates':'elements';
      states.set(id,data);
      // An owned capture lease is not silently resumed by a replacement worker.
      // Preserve its bounded pending batch before releasing its old attachment.
      if(data.active&&data.captureLease&&typeof releasePointCapture==='function'){
        const pending=await cleanup(id);
        for(const item of Array.isArray(pending.actions)?pending.actions.slice(0,40):[]){
          if(!data.active)break;
          try{await append(data,item);}catch(_){break;}
        }
        data.active=false;data.updatedAt=Date.now();data.reason='Recording interrupted by an extension restart. Saved steps were kept.';
        await releaseCapture(data);await persist(data);
      }
      return data;
    }
    const summary=state=>state?{active:!!state.active,captureMode:state.captureMode==='coordinates'?'coordinates':'elements',recordingId:state.recordingId,stepCount:state.stepCount||0,
      recordedCount:state.recordedCount||0,startedAt:state.startedAt,updatedAt:state.updatedAt,
      reason:state.reason||'',skipped:state.skipped||0}:{active:false,stepCount:0,recordedCount:0,updatedAt:0,reason:''};
    const persist=state=>chrome.storage.session.set({[key(state.tabId)]:state});
    async function cleanup(id){
      try{
        const results=await chrome.scripting.executeScript({target:{tabId:id},
          func:()=>window.__autoTabClickerRecorder?.finish?.()||{actions:[],skipped:0}});
        return results?.find(item=>item.frameId===0)?.result||{actions:[],skipped:0};
      }catch(_){return {actions:[],skipped:0};}
    }
    async function releaseCapture(state){
      if(!state?.captureLease||typeof releasePointCapture!=='function')return;
      const lease=state.captureLease;
      try{await releasePointCapture(lease);state.captureLease=null;}
      catch(_){state.reason=state.reason||'Recording stopped, but its debugger connection could not be closed. Reopen the extension before starting again.';}
    }
    function validPoint(raw){
      const point=raw?.click,viewport=point?.pointViewport;
      return point?.target==='point'&&Number.isFinite(point.x)&&Number.isFinite(point.y)&&point.x>=0&&point.y>=0&&
        point.x<=99999&&point.y<=99999&&viewport&&Number.isInteger(viewport.width)&&Number.isInteger(viewport.height)&&
        viewport.width>=1&&viewport.width<=100000&&viewport.height>=1&&viewport.height<=100000&&point.x<viewport.width&&point.y<viewport.height;
    }
    async function result(state,id){return {ok:true,recording:summary(state),saved:await readTabConfig(id)};}
    async function append(state,item){
      if(!state.active)return;
      if(Date.now()-state.startedAt>=MAX_DURATION){state.active=false;state.reason='Recording stopped at the 30-minute limit.';await persist(state);return;}
      const raw=item?.action,eventId=item?.eventId;
      if(!raw||!['click','key','text','scroll'].includes(raw.type))throw new Error('Unsupported recorded action.');
      if(state.captureMode==='coordinates'&&(raw.type!=='click'||raw.click?.target!=='point'))throw new Error('Point recording accepts mouse coordinates only.');
      if(raw.type==='click'&&raw.click?.target==='point'&&!validPoint(raw))throw new Error('Recorded mouse coordinates or viewport are invalid. Record the point again.');
      if(typeof eventId!=='string'||eventId.length>160||!eventId.startsWith(state.recordingId+':'))throw new Error('Invalid recorded event identifier.');
      if(!/^[1-9]\d{0,8}$/.test(eventId.slice(state.recordingId.length+1)))throw new Error('Invalid recorded event identifier.');
      if(state.eventIds.includes(eventId))return;
      if(raw.type==='text' && (typeof raw.text!=='string'||raw.text.length>10000))throw new Error('Recorded text exceeds the 10,000-character limit.');
      const textSize=raw.type==='text'?raw.text.length:0;
      if((state.textChars||0)+textSize>MAX_TEXT){state.active=false;state.reason='Recording stopped at the text-size limit.';await persist(state);return;}
      const config=await readTabConfig(state.tabId);
      const steps=config.sequence.steps;
      const timestamp=Number.isFinite(item.at)?Math.max(state.startedAt,Math.min(Date.now(),item.at)):Date.now();
      const id='r'+eventId.replaceAll(':','_');
      // A worker can stop between config and metadata writes. Stable event-derived
      // IDs let a restarted worker acknowledge the already-saved action once.
      if(steps.some(step=>step.id===id)){
        state.eventIds.push(eventId);state.lastEventAt=timestamp;state.updatedAt=Date.now();
        state.stepCount=steps.length;state.recordedCount=(state.recordedCount||0)+1;state.textChars=(state.textChars||0)+textSize;
        if(steps.length>=MAX_STEPS){state.active=false;state.reason='Recording stopped at the 40-step limit.';}
        await persist(state);return;
      }
      const gap=state.lastEventAt?Math.max(0,timestamp-state.lastEventAt):0;
      const needWait=gap>=500;
      if(steps.length+(needWait?2:1)>MAX_STEPS){state.active=false;state.reason='Recording stopped at the 40-step limit. Earlier actions were saved.';await persist(state);return;}
      const action=normalizeSequenceStep({...raw,id,count:1,afterMs:0,spacingMs:100},steps.length);
      if((action.type==='text'||action.type==='click'&&action.click.target!=='point')&&!action.click.selector.trim())throw new Error('Recorded element needs a selector.');
      // Recorded profiles are reusable; the point's viewport guard remains.
      action.click.pickedTabId=null;
      if(action.type==='click'&&action.click.target==='point'){
        action.click.selector='';action.click.label='X '+action.click.x+' · Y '+action.click.y;
        action.click.pointViewport={width:raw.click.pointViewport.width,height:raw.click.pointViewport.height};
        action.fingerprint=null;action.click.fingerprint=null;
      }
      if(needWait)steps.push(normalizeSequenceStep({id:id+'w',type:'wait',waitMs:Math.min(600000,gap)},steps.length));
      steps.push(action);config.mode='sequence';
      await saveTabConfig(state.tabId,config);
      state.eventIds.push(eventId);state.eventIds=state.eventIds.slice(-100);
      state.lastEventAt=timestamp;state.updatedAt=Date.now();state.textChars=(state.textChars||0)+textSize;
      state.stepCount=steps.length;state.recordedCount=(state.recordedCount||0)+1;
      if(steps.length>=MAX_STEPS){state.active=false;state.reason='Recording stopped at the 40-step limit.';}
      await persist(state);
    }
    async function stopInternal(id,reason='Recording saved.',actions=[]){
      const state=await load(id);
      if(!state?.active){
        if(state?.captureLease){await releaseCapture(state);await persist(state);}
        return result(state,id);
      }
      let failure=null,cleaned=false;
      try{
        for(const item of actions.slice(0,40)){if(!state.active)break;await append(state,item);}
        const pending=await cleanup(id);cleaned=true;
        for(const item of Array.isArray(pending.actions)?pending.actions.slice(0,40):[]){if(!state.active)break;await append(state,item);}
        state.skipped=Math.max(state.skipped||0,Number(pending.skipped)||0);
      }catch(error){failure=error;}
      finally{
        if(!cleaned)await cleanup(id);
        state.active=false;state.updatedAt=Date.now();
        state.reason=failure?'Recording stopped. Some pending actions could not be saved; earlier steps were kept.':state.reason||reason;
        await releaseCapture(state);
        try{await persist(state);}catch(error){failure=failure||error;}
      }
      if(failure)throw failure;
      return result(state,id);
    }
    async function start(id,options={}){return serial(id,async()=>{
      if(!Number.isInteger(id))throw new Error('Choose a website tab before recording.');
      if((await load(id))?.active)throw new Error('This tab is already recording.');
      if(isBusy(id))throw new Error('Stop automation or element picking before recording.');
      const picker=(await chrome.storage.session.get('pendingPicker')).pendingPicker;
      if(picker?.tabId===id&&Date.now()-picker.at<300000)throw new Error('Finish or cancel element picking before recording.');
      const tab=await chrome.tabs.get(id);
      if(!/^https?:\/\//i.test(tab.url||''))throw new Error('Recording requires a normal HTTP(S) webpage.');
      const previous=await readTabConfig(id),config=structuredClone(previous);
      if(config.sequence.steps.length>=MAX_STEPS)throw new Error('The sequence already has 40 steps. Remove steps before recording.');
      const captureMode=options?.captureMode==='coordinates'?'coordinates':'elements';
      if(captureMode==='coordinates'&&(typeof preparePointCapture!=='function'||typeof releasePointCapture!=='function'))throw new Error('Coordinate recording is unavailable. Reload the extension and try again.');
      const now=Date.now(),state={tabId:id,active:true,captureMode,captureLease:null,recordingId:crypto.randomUUID(),startedAt:now,updatedAt:now,
        stepCount:config.sequence.steps.length,recordedCount:0,lastEventAt:0,eventIds:[],textChars:0,reason:'',skipped:0};
      config.mode='sequence';
      try{
        // Both production modes prepare: normal recording may encounter canvas.
        if(typeof preparePointCapture==='function'){
          if(typeof releasePointCapture!=='function')throw new Error('Recording cleanup is unavailable. Reload the extension and try again.');
          state.captureLease=await preparePointCapture(id);
        }
        states.set(id,state);
        await saveTabConfig(id,config);await persist(state);
        await chrome.scripting.executeScript({target:{tabId:id},func:request=>{window.__autoTabClickerRecorderRequest=request;},
          args:[{recordingId:state.recordingId,stepCount:state.stepCount,captureMode,pointViewport:state.captureLease?.pointViewport||null}]});
        await chrome.scripting.executeScript({target:{tabId:id},files:['element-recovery.js','recorder.js']});
        const current=await chrome.tabs.get(id);
        if(current.url!==tab.url)throw new Error('The tab navigated while recording was starting. Try again.');
        return result(state,id);
      }catch(e){
        await cleanup(id);state.active=false;state.reason='Recording could not start.';state.updatedAt=Date.now();states.set(id,state);
        await releaseCapture(state);await persist(state).catch(()=>{});await saveTabConfig(id,previous).catch(()=>{});throw e;
      }
    });}
    async function event(payload,sender){
      const id=sender?.tab?.id;
      if(!Number.isInteger(id)||sender.frameId!==0||sender.id!==chrome.runtime.id)throw new Error('Invalid recording sender.');
      return serial(id,async()=>{
        const state=await load(id);
        if(!state||payload.recordingId!==state.recordingId)throw new Error('Recording session is unavailable or expired.');
        if(!state.active)return result(state,id);
        try{await append(state,payload);}
        finally{if(!state.active){await cleanup(id);await releaseCapture(state);await persist(state);}}
        return result(state,id);
      });
    }
    const stop=(id,reason,actions=[])=>serial(id,()=>stopInternal(id,reason,Array.isArray(actions)?actions:[]));
    async function status(id){
      if(!Number.isInteger(id))return summary(null);
      return serial(id,async()=>{
        const state=await load(id);
        if(state?.active&&Date.now()-state.startedAt>=MAX_DURATION)await stopInternal(id,'Recording stopped at the 30-minute limit.');
        return summary(state);
      });
    }
    async function stopAll(reason='Recording stopped.'){
      const saved=await chrome.storage.session.get(null);
      const ids=new Set([...states.keys(),...Object.keys(saved).filter(k=>k.startsWith('actionRecording:')).map(k=>Number(k.slice(16))).filter(Number.isInteger)]);
      for(const id of ids)await stop(id,reason);
    }
    return {start,stop,event,status,stopAll,isActive:id=>!!states.get(id)?.active};
  }};
})();

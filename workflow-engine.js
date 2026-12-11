/* Watchdog orchestration. Physical input remains in the existing per-tab engine. */
(() => {
  'use strict';
  const terminal=new Set(['COMPLETED','FAILED','CANCELLED','INTERRUPTED']);
  const finalStep=new Set(['PASSED','FAILED','SKIPPED','CANCELLED','UNVERIFIED']);
  const copy=value=>JSON.parse(JSON.stringify(value));
  const clean=value=>globalThis.AutoTabWorkflowSchema?.safeDiagnostic?.(value)??String(value??'').slice(0,300);
  function remapTargetConditions(step,from,to){
    const changes=[];
    if(!from)return changes;
    const walk=(node,scope,path)=>{
      if(!node||typeof node!=='object')return;
      if(node.target===from){changes.push({scope,path,type:node.type});node.target=to;}
      if(Array.isArray(node.conditions))node.conditions.forEach((child,index)=>walk(child,scope,[...path,'conditions',index]));
    };
    for(const scope of ['preconditions','postconditions'])(step[scope]||[]).forEach((node,index)=>walk(node,scope,[index]));
    return changes;
  }
  function restoreTargetConditions(step,changes,from,to){
    for(const change of changes||[]){
      if(!['preconditions','postconditions'].includes(change.scope)||!Array.isArray(change.path)||change.path.length>8)continue;
      let node=step[change.scope];
      for(const key of change.path){if(key!=='conditions'&&(!Number.isInteger(key)||key<0||key>40)){node=null;break;}node=node?.[key];}
      if(node?.target===from&&node.type===change.type)node.target=to;
    }
  }
  function create({store,conditions,recovery,checkpoints,isAlive,executeStep,stop,saveTabConfig,pauseCore,resumeCore}){
    const live=new Map();
    const now=()=>Date.now();
    const event=(run,type,message,stepId=null)=>{
      run.events.push({type,message:clean(message),stepId,at:now()});
      if(run.events.length>200)run.events.splice(0,run.events.length-200);
    };
    function recount(run){
      run.successfulSteps=run.steps.filter(s=>s.status==='PASSED').length;
      run.failedSteps=run.steps.filter(s=>s.status==='FAILED').length;
      run.unverifiedSteps=run.steps.filter(s=>s.status==='UNVERIFIED').length;
      run.duration=Math.max(0,(run.endedAt||now())-run.startedAt);
      run.updatedAt=now();
    }
    async function persist(s){
      const run=s.workflowRun;if(!run)return;
      recount(run);await store.saveRun(copy(run));
    }
    function wake(ws){
      if(ws.timer){clearTimeout(ws.timer);ws.timer=null;}
      const resolve=ws.wake;ws.wake=null;resolve?.();
    }
    function sleep(s,ms){
      const ws=s.workflowState;
      if(!isAlive(s)||ws?.terminal)return Promise.resolve();
      return new Promise(resolve=>{ws.wake=resolve;ws.timer=setTimeout(()=>{ws.timer=null;ws.wake=null;resolve();},Math.max(0,ms));});
    }
    async function gate(s){
      const ws=s.workflowState;
      while(isAlive(s)&&!ws.terminal&&ws.paused&&!ws.failurePending){
        await new Promise(resolve=>{ws.resume=resolve;});
      }
      return isAlive(s)&&!ws.terminal;
    }
    function signal(ws,value){
      ws.paused=false;ws.decision=value;
      const decide=ws.decide;ws.decide=null;decide?.(value);
      const resume=ws.resume;ws.resume=null;resume?.();wake(ws);
    }
    async function baseline(s,list){
      const values=[];
      for(const condition of list){
        if(!isAlive(s))break;
        const result=await conditions.evaluate(s.tabId,condition,null);
        values.push(result.baseline??null);
      }
      return values;
    }
    async function waitConditions(s,list,step,initial,phase){
      if(!list.length)return [];
      const ws=s.workflowState,entry=ws.entry;
      const deadline=now()+Math.max(100,Math.min(600000,step.timeoutMs||10000));
      const bases=initial||await baseline(s,list);
      let latest=[];
      while(await gate(s)){
        entry.status='WAITING';s.workflowRun.status='WAITING';s.waitingFor=phase==='pre'?'Preconditions':'Expected outcome';
        latest=[];
        for(let i=0;i<list.length;i++){
          let result;
          try{result=await conditions.evaluate(s.tabId,list[i],bases[i]);}
          catch(error){
            if(!ws.navigationObserved)throw error;
            result={passed:false,code:'NAVIGATION_WAIT',reason:'Waiting for the navigated document to become available.',baseline:bases[i]};
          }
          bases[i]=result.baseline??bases[i];
          latest.push({passed:!!result.passed,code:result.code||'CONDITION',reason:clean(result.reason||''),type:list[i].type});
          if(result.fatal)throw Object.assign(new Error('A verification condition is invalid. Review its target and settings.'),{code:result.code||'CONDITION_INVALID',verification:latest});
        }
        if(ws.paused){if(!await gate(s))break;continue;}
        entry.verification[phase]=latest;await persist(s);
        if(latest.every(result=>result.passed)){s.waitingFor='';entry.status='RUNNING';s.workflowRun.status='RUNNING';return latest;}
        if(now()>=deadline)throw Object.assign(new Error(phase==='pre'?'The step prerequisites did not become ready before the timeout.':'The action was dispatched, but its expected outcome was not verified before the timeout.'),{code:'VERIFICATION_TIMEOUT',verification:latest});
        await sleep(s,Math.min(step.pollMs||250,Math.max(1,deadline-now())));
      }
      throw Object.assign(new Error('Workflow was cancelled.'),{code:'CANCELLED'});
    }
    async function capture(s,step,phase){
      const run=s.workflowRun;
      const checkpoint=await checkpoints.capture({tabId:s.tabId,runId:run.id,stepId:step?.id||null,phase,
        workflowName:run.workflowName,optIn:s.config.workflow?.screenshotsOptIn===true});
      if(s.workflowState?.entry){s.workflowState.entry.screenshots.push(checkpoint);if(s.workflowState.entry.screenshots.length>50)s.workflowState.entry.screenshots.shift();}
      run.checkpoints.push(checkpoint);if(run.checkpoints.length>200)run.checkpoints.shift();
      await persist(s);return checkpoint;
    }
    async function persistConfiguration(s){
      await saveTabConfig(s.tabId,s.config);
      const workflow=(await store.listWorkflows()).find(w=>w.id===s.config.workflow?.id);
      if(workflow)await store.saveWorkflow({...workflow,config:s.config,updatedAt:now()});
    }
    function restoreTemporary(ws,step,original){
      if(original&&ws.temporaryOriginal===original){
        restoreTargetConditions(step,ws.temporaryConditionTargets,step.click.selector,original.selector);
        step.click=original;ws.temporaryOriginal=null;ws.temporaryConditionTargets=null;
      }
    }
    function classify(error){
      const message=String(error?.message||error||'This step could not complete.');
      const missing=/not found|missing|could not locate|outside the viewport|covered|unavailable selector|smart detection timed out/i.test(message);
      const code=error?.code||(missing?'TARGET_NOT_FOUND':/disabled|read.only/i.test(message)?'TARGET_DISABLED':'ACTION_FAILED');
      return {code,message:clean(message),suggestion:missing?'Review the suggested replacement or pick the target again before retrying.':'Review the step, expected result and page state before retrying.'};
    }
    function sensitive(step){
      const fp=step.fingerprint||step.click?.fingerprint||{};
      const label=[step.name,fp.name,fp.accessibleName,fp.text,step.click?.label,step.click?.selector].filter(Boolean).join(' ');
      return !!step.sensitiveAction||fp.sensitiveAction===true||/\b(?:delete|remove|erase|purchase|payment|pay|buy|checkout|subscribe|submit|transfer|withdraw|account|password)\b/i.test(label);
    }
    async function suggestions(s,step,entry){
      const fp=step.fingerprint||step.click?.fingerprint;
      if(!fp||!['click','text'].includes(step.type))return;
      try{
        const proposal=await recovery.suggest(s.tabId,fp);
        entry.recovery={...proposal,decisions:entry.recovery?.decisions||[],originalTarget:fp};
        if(proposal.candidates?.length)event(s.workflowRun,'RECOVERY_AVAILABLE','Possible replacement elements need your review.',step.id);
      }catch(_){entry.recovery={candidates:[],reason:'Replacement suggestions are unavailable for this page.',decisions:[]};}
    }
    async function finish(s,status,reason=''){
      const ws=s.workflowState,run=s.workflowRun;
      if(!run||ws.terminal)return;
      ws.terminal=true;ws.paused=false;run.status=status;run.stopReason=clean(reason);run.endedAt=now();
      s.waitingFor='';
      if(ws.core){const entry=run.steps[0];entry.executions=s.count;entry.duration=now()-run.startedAt;
        entry.status=status==='COMPLETED'?(s.coreVerified?'PASSED':'UNVERIFIED'):status==='FAILED'?'FAILED':s.count>0?'UNVERIFIED':'CANCELLED';
        if(status==='FAILED')entry.error={code:'CORE_ACTION_FAILED',message:clean(reason),suggestion:'Review the target and page state before starting a new run.'};}
      if(status!=='COMPLETED')for(const entry of run.steps)if(!finalStep.has(entry.status))entry.status='CANCELLED';
      signal(ws,'cancel');live.delete(run.id);
      event(run,status,reason||'Workflow finished.');
      try{await recovery.clearPreview(s.tabId);}catch(_){}
      try{await persist(s);}catch(_){run.storageWarning='The last diagnostic update could not be saved.';}
    }
    async function run(s){
      const steps=s.config.sequence.steps;
      const id=crypto.randomUUID();
      const run={id,runId:id,workflowId:s.config.workflow?.id||null,workflowName:clean(s.config.workflow?.name||'Sequence'),
        tabId:s.tabId,status:'RUNNING',startedAt:now(),updatedAt:now(),endedAt:null,duration:0,stepCount:steps.length,
        successfulSteps:0,failedSteps:0,unverifiedSteps:0,cycles:0,stopReason:'',errorSummary:'',
        steps:steps.map((step,index)=>({id:step.id,index,name:clean(step.name||({click:'Click target',key:'Press key',text:'Enter text',scroll:'Scroll',wait:'Wait',condition:'Wait for condition',checkpoint:'Capture checkpoint'}[step.type]||'Action')),
          type:step.type,status:step.enabled===false?'SKIPPED':'PENDING',duration:0,retryCount:0,error:null,
          verification:{pre:[],post:[]},screenshots:[],executions:0})),events:[],recoveryHistory:[],checkpoints:[]};
      s.workflowRun=run;s.runId=id;s.workflowState={paused:false,failurePending:false,terminal:false,entry:null,currentStep:null,
        decide:null,resume:null,wake:null,timer:null,decision:null,dispatched:false};live.set(id,s);
      event(run,'STARTED','Workflow started by the user.');
      try{
        await persist(s);
        while(await gate(s)){
          for(let index=0;index<steps.length;index++){
            if(!await gate(s))return;
            const step=steps[index],entry=run.steps[index],ws=s.workflowState;
            s.seqStepIndex=index;s.seqStepProgress=0;ws.entry=entry;ws.currentStep=step;ws.failurePending=false;
            if(step.enabled===false){entry.status='SKIPPED';continue;}
            entry.retryCount=0;
            let completed=false;
            while(!completed&&await gate(s)){
              const began=now(),temporaryForAttempt=ws.temporaryOriginal;
              entry.status='RUNNING';entry.error=null;run.status='RUNNING';ws.dispatched=false;
              ws.decision=null;s.waitingFor='';
              try{
                await persist(s);
                if(step.click?.selector&&!step.fingerprint&&!step.click.fingerprint&&['click','text'].includes(step.type)){
                  try{
                    const fp=await recovery.capture(s.tabId,step.click.selector);
                    if(fp){step.fingerprint=fp;step.click.fingerprint=fp;await persistConfiguration(s);}
                  }catch(_){}
                }
                if(step.checkpoint==='before'||step.checkpoint==='both')await capture(s,step,'before');
                const watchdog=s.config.workflow?.watchdogEnabled!==false;
                const pre=watchdog?(step.preconditions||[]):[],post=watchdog?(step.postconditions||[]):[];
                await waitConditions(s,pre,step,null,'pre');
                const afterBaseline=post.length?await baseline(s,post):[];
                if(!await gate(s))return;
                if(step.type==='condition'){
                  if(!step.condition)throw Object.assign(new Error('Choose a condition for this waiting step.'),{code:'CONDITION_MISSING'});
                  await waitConditions(s,[step.condition],step,null,'post');entry.status='PASSED';
                }else if(step.type==='checkpoint'){
                  const checkpoint=await capture(s,step,'manual');
                  if(checkpoint.status!=='captured')throw Object.assign(new Error(checkpoint.reason||'Checkpoint capture is unavailable or not enabled.'),{code:'CHECKPOINT_UNAVAILABLE'});
                  entry.status='PASSED';
                }else{
                  ws.dispatched=true;await executeStep(s,step);entry.executions++;
                  if(!await gate(s))return;
                  await waitConditions(s,post,step,afterBaseline,'post');
                  entry.status=post.length?'PASSED':'UNVERIFIED';
                }
                if(step.type==='condition'&&post.length)await waitConditions(s,post,step,afterBaseline,'post');
                if(step.checkpoint==='after'||step.checkpoint==='both')await capture(s,step,'after');
                restoreTemporary(ws,step,temporaryForAttempt);
                entry.duration+=now()-began;event(run,entry.status,entry.status==='UNVERIFIED'?'Action executed; no outcome verification was configured.':'Configured verification succeeded.',step.id);
                const latestDecision=[...run.recoveryHistory].reverse().find(d=>d.stepId===step.id&&d.outcome==='APPROVED');
                if(latestDecision){latestDecision.outcome=entry.status;latestDecision.completedAt=now();}
                completed=true;ws.failurePending=false;
                if(step.afterMs>0){await sleep(s,step.afterMs);if(!await gate(s))return;}
                await persist(s);
              }catch(error){
                restoreTemporary(ws,step,temporaryForAttempt);
                if(!isAlive(s)||ws.terminal)return;
                if(error?.code==='CANCELLED')return;
                entry.duration+=now()-began;entry.status='FAILED';entry.error=classify(error);run.errorSummary=entry.error.message;
                if(entry.error.code==='TARGET_NOT_FOUND'||entry.error.code==='TARGET_DISABLED')ws.dispatched=false;
                event(run,'FAILED',entry.error.message,step.id);
                const latestDecision=[...run.recoveryHistory].reverse().find(d=>d.stepId===step.id&&d.outcome==='APPROVED');
                if(latestDecision){latestDecision.outcome='FAILED';latestDecision.completedAt=now();}
                if(step.checkpoint==='onFailure')await capture(s,step,'onFailure');
                await suggestions(s,step,entry);
                const canAutoRetry=!sensitive(step)&&(!ws.dispatched||step.allowRetry===true)&&entry.retryCount<(step.retryCount||0);
                if(step.onFailure==='retry'&&canAutoRetry){
                  entry.retryCount++;event(run,'RETRY','Retrying an eligible step within its configured limit.',step.id);
                  await persist(s);await sleep(s,step.retryDelayMs||500);continue;
                }
                if(step.onFailure==='skip'){entry.status='SKIPPED';event(run,'SKIPPED','Skipped according to the step failure policy.',step.id);completed=true;await persist(s);continue;}
                if(step.onFailure==='stop'){
                  await finish(s,'FAILED',entry.error.message);await stop(s.tabId,entry.error.message);return;
                }
                ws.failurePending=true;ws.paused=true;run.status='PAUSED';
                event(run,'NEEDS_REVIEW',step.onFailure==='retry'?'Retry limit or safety policy requires your review.':'Workflow paused for your review.',step.id);
                await persist(s);
                const decision=await new Promise(resolve=>{ws.decide=resolve;if(ws.decision&&!ws.paused){const value=ws.decision;ws.decide=null;resolve(value);}});
                if(!isAlive(s)||ws.terminal||decision==='cancel')return;
                ws.failurePending=false;
                if(decision==='skip'){entry.status='SKIPPED';event(run,'SKIPPED','Skipped by the user.',step.id);completed=true;await persist(s);}
                else{entry.retryCount++;event(run,'RETRY','Retry requested explicitly by the user.',step.id);}
              }finally{
                restoreTemporary(ws,step,temporaryForAttempt);
              }
            }
          }
          if(!isAlive(s))return;
          s.seqCycles++;run.cycles=s.seqCycles;
          const q=s.config.sequence;
          if(q.repeat==='once'||(q.repeat==='fixed'&&s.seqCycles>=q.cycles)){
            await finish(s,'COMPLETED','Workflow completed.');await stop(s.tabId,'','completed');return;
          }
          await sleep(s,q.gapMs);
        }
      }catch(error){
        if(isAlive(s)){await finish(s,'FAILED','Workflow diagnostics could not be maintained: '+clean(error.message));await stop(s.tabId,'Workflow stopped because its diagnostics could not be saved.');}
      }
    }
    async function control(s,action,options={}){
      const ws=s?.workflowState,run=s?.workflowRun;
      if(!ws||!run||ws.terminal||!isAlive(s))throw new Error('This workflow is no longer running. Interrupted runs require a new user-initiated run.');
      if(options.runId&&options.runId!==run.id)throw new Error('The workflow run has changed. Refresh its details.');
      const entry=ws.entry,step=ws.currentStep;
      if(action==='stop'){await stop(s.tabId);return run;}
      if(action==='pause'){
        if(ws.paused)return run;
        ws.paused=true;run.status='PAUSED';
        if(entry&&!finalStep.has(entry.status)){ws.priorStatus=entry.status;entry.status='PAUSED';}
        event(run,'PAUSED','Paused by the user.',step?.id);wake(ws);if(ws.core)await pauseCore(s);await persist(s);return run;
      }
      if(action==='resume'){
        if(ws.failurePending){
          if(ws.decision!=='retry')throw new Error('Review this failed step and choose Retry, Skip or an approved replacement before continuing.');
          signal(ws,'retry');
        }else{ws.paused=false;run.status='RUNNING';if(entry?.status==='PAUSED')entry.status=ws.priorStatus||'RUNNING';signal(ws,'resume');}
        event(run,'RESUMED','Resumed by the user.',step?.id);if(ws.core)await resumeCore(s);await persist(s);return run;
      }
      if(action==='retry'||action==='skip'){
        if(!ws.failurePending)throw new Error('Only a paused failed step can be retried or skipped.');
        if(action==='retry'&&(ws.dispatched||sensitive(step))&&options.confirmed!==true)throw new Error('Confirm that repeating this action is intended before retrying it.');
        signal(ws,action);run.status='RUNNING';await persist(s);return run;
      }
      if(action==='ignore'){
        if(entry?.recovery){entry.recovery.ignored=true;const candidate=entry.recovery.candidates.find(c=>c.id===options.candidateId)||entry.recovery.candidates[0];
          const decision={action:'ignore',stepId:step.id,at:now(),confidence:candidate?.score??null,originalSelector:step.click?.selector||'',originalFingerprint:step.fingerprint||step.click?.fingerprint||null,selector:candidate?.selector||'',suggestedTarget:candidate?.label||'',outcome:'REJECTED'};
          run.recoveryHistory.push(decision);entry.recovery.decisions.push(decision);event(run,'RECOVERY_REJECTED','Replacement suggestion ignored by the user.',step.id);}
        await recovery.clearPreview(s.tabId);await persist(s);return run;
      }
      if(action==='revert'){
        const decision=[...run.recoveryHistory].reverse().find(d=>d.action==='replace'&&!d.reverted&&(!options.stepId||d.stepId===options.stepId));
        const originalStep=s.config.sequence.steps.find(item=>item.id===decision?.stepId);
        if(!decision||!originalStep?.click)throw new Error('There is no accepted replacement to restore.');
        if(originalStep.click.selector!==decision.selector)throw new Error('The target was edited after this replacement. Review it manually before restoring.');
        restoreTargetConditions(originalStep,decision.conditionTargets,decision.selector,decision.originalSelector);
        originalStep.click.selector=decision.originalSelector;originalStep.click.target=decision.originalTarget||'element';
        originalStep.fingerprint=decision.originalFingerprint||null;originalStep.click.fingerprint=decision.originalFingerprint||null;
        decision.reverted=true;decision.revertedAt=now();await persistConfiguration(s);await recovery.clearPreview(s.tabId);
        event(run,'RECOVERY_REVERTED','Restored the original target.',originalStep.id);await persist(s);return run;
      }
      if(['preview','tryOnce','replace'].includes(action)){
        const candidates=entry?.recovery?.candidates||[];
        const candidate=candidates.find(c=>c.id===options.candidateId);
        if(!candidate)throw new Error('Select a currently proposed replacement.');
        if(action==='preview')return {...await recovery.preview(s.tabId,candidate.selector),run};
        if(!ws.failurePending||!step?.click)throw new Error('Pause the failed target step before approving a replacement.');
        if((action==='tryOnce'||candidate.sensitiveAction||candidate.fingerprint?.sensitiveAction||sensitive(step))&&options.confirmed!==true)throw new Error('Confirm that this real action on the proposed target is intended before continuing.');
        const fresh=await recovery.capture(s.tabId,candidate.selector),proposed=candidate.fingerprint;
        if(!fresh||!proposed||['origin','tag','name','testId'].some(key=>(fresh[key]||'')!==(proposed[key]||'')))throw new Error('The suggested element changed or is no longer available. Refresh the suggestions or pick it again.');
        const decision={action,stepId:step.id,at:now(),confidence:candidate.score,originalSelector:step.click.selector,
          originalTarget:step.click.target,originalFingerprint:step.fingerprint||step.click.fingerprint||null,
          suggestedTarget:candidate.label||'Suggested element',selector:candidate.selector,reasons:candidate.reasons||[],outcome:'APPROVED'};
        run.recoveryHistory.push(decision);if(run.recoveryHistory.length>80)run.recoveryHistory.shift();
        entry.recovery.decisions.push(decision);
        const conditionTargets=remapTargetConditions(step,step.click.selector,candidate.selector);
        decision.conditionTargets=conditionTargets;
        if(action==='tryOnce'){ws.temporaryOriginal=copy(step.click);ws.temporaryConditionTargets=conditionTargets;}
        step.click={...step.click,target:'element',selector:candidate.selector,pickedTabId:null,fingerprint:candidate.fingerprint||null};
        if(action==='replace'){step.fingerprint=candidate.fingerprint||null;await persistConfiguration(s);ws.decision='retry';}
        else{signal(ws,'retry');run.status='RUNNING';}
        event(run,'RECOVERY_APPROVED',action==='replace'?'Replacement saved. Resume to retry this step.':'Trying the proposed target once with user approval.',step.id);
        await recovery.clearPreview(s.tabId);await persist(s);return run;
      }
      throw new Error('Unsupported workflow control.');
    }
    async function interrupt(s,reason='Workflow interrupted.',status='CANCELLED'){
      if(s.workflowState&&!s.workflowState.terminal)await finish(s,status,reason);
    }
    async function init(){
      for(const summary of await store.listRuns()){
        if(['RUNNING','WAITING','PAUSED'].includes(summary.status)){
          const run=await store.getRun(summary.id)||summary;
          run.status='INTERRUPTED';run.endedAt=now();run.duration=Math.max(0,run.endedAt-run.startedAt);
          run.stopReason='The extension worker or browser restarted. The interrupted workflow was not restarted automatically.';
          for(const entry of run.steps||[])if(!finalStep.has(entry.status))entry.status='CANCELLED';
          await store.saveRun(run);
        }
      }
    }
    async function beginCore(s){
      const id=crypto.randomUUID(),at=now(),stepId='core-'+s.config.mode;
      const entry={id:stepId,index:0,name:({click:'Repeated clicks',key:'Scheduled keyboard input',scroll:'Auto scroll',refresh:'Auto refresh'})[s.config.mode],type:s.config.mode,
        status:'RUNNING',duration:0,retryCount:0,error:null,verification:{pre:[],post:[]},screenshots:[],executions:0};
      const run={id,runId:id,workflowId:s.config.workflow?.id||null,workflowName:clean(s.config.workflow?.name||'Automation'),tabId:s.tabId,status:'RUNNING',startedAt:at,updatedAt:at,
        endedAt:null,duration:0,stepCount:1,successfulSteps:0,failedSteps:0,unverifiedSteps:0,cycles:0,stopReason:'',errorSummary:'',steps:[entry],events:[],recoveryHistory:[],checkpoints:[]};
      s.workflowRun=run;s.runId=id;s.workflowState={core:true,paused:false,terminal:false,entry,currentStep:{id:stepId,type:s.config.mode},timer:null,wake:null};
      live.set(id,s);event(run,'STARTED','Automation started by the user using the existing tab input engine.');await persist(s);return run;
    }
    return {run,beginCore,control,interrupt,init,capture,snapshot:s=>{if(s.workflowState?.core){s.workflowRun.steps[0].executions=s.count;recount(s.workflowRun);}return s.workflowRun?copy(s.workflowRun):null;}};
  }
  globalThis.AutoTabWorkflowEngine={create,restoreTargetConditions};
})();

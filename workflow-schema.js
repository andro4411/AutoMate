/* Versioned local workflow data. Shared by the worker and Automation Hub. */
(() => {
 'use strict';
 const VERSION=1;
 const conditionTypes=['exists','notExists','visible','hidden','enabled','disabled','textMatches','textContains','textChanged','attributeMatches','urlChanged','urlMatches','countChanged','scrollThreshold','domStable','all','any'];
 const stepTypes=['click','key','wait','text','scroll','condition','checkpoint'];
 const categories=['Getting Started','Clicking','Keyboard Automation','Smart Elements','Website Testing','Multi-Tab','Scrolling','Advanced Workflows'];
 const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
 const obj=v=>v && typeof v==='object' && !Array.isArray(v)?v:{};
 const str=(v,n=200,f='')=>typeof v==='string'?v.slice(0,n):f;
 const int=(v,f,min,max)=>{const n=typeof v==='number'||typeof v==='string'?Number(v):NaN;return Number.isFinite(n)?Math.max(min,Math.min(max,Math.round(n))):f;};
 const choose=(v,a,f)=>a.includes(v)?v:f;
 const id=(v,f)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v)?v:f;
 const uid=p=>p+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)).replaceAll('-','');
 function rejectUnknown(value,allowed,label,strict){if(strict)for(const k of Object.keys(value))if(!allowed.includes(k))throw new Error('Unsupported '+label+' field: '+k);}
 function lengths(value,limits,label,strict){if(strict)for(const [key,max] of Object.entries(limits))if(value[key]!=null&&(typeof value[key]!=='string'||value[key].length>max))throw new Error('Invalid or oversized '+label+' '+key+'.');}
 function ranges(value,limits,label,strict){if(strict)for(const [key,bounds] of Object.entries(limits))if(value[key]!=null&&(typeof value[key]!=='number'||!Number.isFinite(value[key])||value[key]<bounds[0]||value[key]>bounds[1]))throw new Error('Invalid or out-of-range '+label+' '+key+'.');}
 function enums(value,limits,label,strict){if(strict)for(const [key,allowed] of Object.entries(limits))if(value[key]!=null&&!allowed.includes(value[key]))throw new Error('Unsupported '+label+' '+key+'.');}
 function bools(value,keys,label,strict){if(strict)for(const key of keys)if(value[key]!=null&&typeof value[key]!=='boolean')throw new Error('Invalid '+label+' '+key+'.');}
 function inspect(value){
  let nodes=0;
  const walk=(v,depth)=>{
   if(++nodes>15000||depth>20)throw new Error('The imported document is too complex.');
   if(v===null||typeof v==='string'||typeof v==='boolean')return;
   if(typeof v==='number'){if(!Number.isFinite(v))throw new Error('Imported numbers must be finite.');return;}
   if(typeof v!=='object')throw new Error('Imported data must contain JSON values only.');
   if(Array.isArray(v)){if(v.length>1000)throw new Error('Imported array is too large.');v.forEach(x=>walk(x,depth+1));return;}
   for(const k of Object.keys(v)){
    if(['__proto__','prototype','constructor','script','scripts','javascript','eval','executeScript','remoteCode','srcdoc'].includes(k)||/^on[a-z]+$/i.test(k)&&!['onFailure'].includes(k))throw new Error('Executable or unsafe imported field: '+k);
    walk(v[k],depth+1);
   }
  };
  walk(value,0);
  if(JSON.stringify(value).length>262144)throw new Error('The imported document exceeds 256 KB.');
 }
 function redact(v,n=120){return str(v,n).replace(/https?:\/\/[^\s]+/gi,m=>{try{const u=new URL(m);return u.origin+u.pathname;}catch(_){return '[URL]';}}).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]').replace(/\b(?:bearer\s+\S+|(?:token|secret|password|api[_-]?key)\s*[:=]\s*\S+)/gi,'[redacted]').replace(/\b[A-Za-z0-9_\-]{32,}\b/g,'[redacted]').replace(/\b\d{8,}\b/g,'[number]');}
 function normalizeFingerprint(raw){
  if(!raw||typeof raw!=='object'||raw.sensitive===true||raw.redacted===true)return null;
  const v=obj(raw),p=obj(v.parent),pos=obj(v.position),b=obj(v.bounds),a=obj(v.attributes);let origin='';
  try{const u=new URL(v.origin);if(/^https?:$/.test(u.protocol))origin=u.origin.slice(0,200);}catch(_){}
  return {version:1,origin,selector:typeof v.selector==='string'&&!/\[\s*(?:value|srcdoc)\s*=/i.test(v.selector)&&!redact(v.selector,1100).includes('[redacted]')?v.selector.slice(0,1000):'',tag:str(v.tag,30).toLowerCase(),id:redact(v.id,80),testId:redact(v.testId,80),testAttribute:choose(v.testAttribute,['data-testid','data-test','data-cy'],'data-testid'),role:str(v.role,40),name:redact(v.name,80),attributes:{type:str(a.type,30),name:redact(a.name,80),title:redact(a.title,80)},parent:{tag:str(p.tag,30),id:redact(p.id,80),testId:redact(p.testId,80),role:str(p.role,40)},position:{index:int(pos.index,0,0,100000),siblings:int(pos.siblings,0,0,100000)},bounds:{x:int(b.x,0,-10000000,10000000),y:int(b.y,0,-10000000,10000000),width:int(b.width,0,0,10000000),height:int(b.height,0,0,10000000)},sensitiveAction:v.sensitiveAction===true};
 }
 function normalizeCondition(raw,{strict=false,depth=0}={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('A verification condition must be an object.');
  if(depth>3)throw new Error('Conditions may be nested at most three levels.');
  const v=obj(raw);
  rejectUnknown(v,['type','target','expected','attribute','operator','conditions','timeoutMs','pollMs'], 'condition',strict);
  if(!conditionTypes.includes(v.type))throw new Error('Unknown verification condition.');
  lengths(v,{target:1000,attribute:80},'condition',strict);ranges(v,{timeoutMs:[100,600000],pollMs:[100,5000]},'condition',strict);
  if(strict&&v.operator!=null&&!['gte','lte','eq'].includes(v.operator))throw new Error('Unknown condition operator.');
  if(typeof v.expected==='string'&&v.expected.length>(v.type==='urlMatches'?2048:10000))throw new Error('The expected condition value is too long.');
  if(v.type==='all'||v.type==='any'){
   if(!Array.isArray(v.conditions)||!v.conditions.length||v.conditions.length>10)throw new Error('A condition group requires 1–10 conditions.');
   return {type:v.type,conditions:v.conditions.map(c=>normalizeCondition(c,{strict,depth:depth+1})),...(v.timeoutMs!=null?{timeoutMs:int(v.timeoutMs,10000,100,600000)}:{}),...(v.pollMs!=null?{pollMs:int(v.pollMs,250,100,5000)}:{})};
  }
  const target=str(v.target,1000),attribute=str(v.attribute,80);
  if(!['urlChanged','urlMatches','scrollThreshold','domStable'].includes(v.type)&&!target.trim())throw new Error('This condition requires a target selector.');
  if(v.type==='attributeMatches'&&(!/^[A-Za-z_][\w:.-]{0,79}$/.test(attribute)||/^on/i.test(attribute)||/(?:password|token|secret|authorization)/i.test(attribute)))throw new Error('Choose a supported, non-sensitive attribute.');
  if(['textMatches','textContains','attributeMatches','urlMatches'].includes(v.type)&&typeof v.expected!=='string')throw new Error('This condition requires an expected text value.');
  if(v.type==='urlMatches'&&(!v.expected.trim()||v.expected.length>2048))throw new Error('Enter a bounded URL pattern.');
  if(['scrollThreshold','domStable'].includes(v.type)&&v.expected!=null&&(!Number.isFinite(Number(v.expected))||Number(v.expected)<0))throw new Error('This condition requires a non-negative threshold.');
  return {type:v.type,target,attribute,operator:choose(v.operator,['gte','lte','eq'],'gte'),expected:typeof v.expected==='number'?int(v.expected,0,-10000000,10000000):typeof v.expected==='boolean'?v.expected:str(v.expected,v.type==='urlMatches'?2048:10000),...(v.timeoutMs!=null?{timeoutMs:int(v.timeoutMs,10000,100,600000)}:{}),...(v.pollMs!=null?{pollMs:int(v.pollMs,250,100,5000)}:{})};
 }
 function conditions(raw,strict=false){if(raw==null)return [];if(!Array.isArray(raw)||raw.length>10)throw new Error('Use at most ten conditions per phase.');return raw.map(c=>normalizeCondition(c,{strict}));}
 function normalizeStepExtras(raw){
  const v=obj(raw);
  return {name:str(v.name,100),preconditions:conditions(v.preconditions),postconditions:conditions(v.postconditions),condition:v.condition?normalizeCondition(v.condition):null,timeoutMs:int(v.timeoutMs,10000,100,600000),pollMs:int(v.pollMs,250,100,5000),retryCount:int(v.retryCount,0,0,5),retryDelayMs:int(v.retryDelayMs,500,100,30000),onFailure:choose(v.onFailure,['pause','stop','retry','skip','intervene'],'pause'),allowRetry:v.allowRetry===true,sensitiveAction:v.sensitiveAction===true,checkpoint:choose(v.checkpoint,['none','before','after','onFailure','both'],'none'),fingerprint:normalizeFingerprint(v.fingerprint)};
 }
 const stepKeys=['id','type','enabled','name','key','code','modifiers','count','spacingMs','afterMs','waitMs','text','replace','scroll','click','preconditions','postconditions','condition','timeoutMs','pollMs','retryCount','retryDelayMs','onFailure','allowRetry','sensitiveAction','checkpoint','fingerprint'];
 function interval(raw,f={h:0,m:0,s:0,ms:300},strict=false){const v=obj(raw);rejectUnknown(v,['h','m','s','ms'],'interval',strict);ranges(v,{h:[0,23],m:[0,59],s:[0,59],ms:[0,999]},'interval',strict);return {h:int(v.h,f.h,0,23),m:int(v.m,f.m,0,59),s:int(v.s,f.s,0,59),ms:int(v.ms,f.ms,0,999)};}
 function modifiers(raw,strict=false){const v=obj(raw);rejectUnknown(v,['ctrl','alt','shift'],'modifiers',strict);return {ctrl:!!v.ctrl,alt:!!v.alt,shift:!!v.shift};}
 function normalizePointViewport(raw,{strict=false}={}){
  if(raw==null)return null;
  if(typeof raw!=='object'||Array.isArray(raw)){
   if(strict)throw new Error('Recorded point viewport must be an object.');
   return null;
  }
  rejectUnknown(raw,['width','height'],'recorded point viewport',strict);
  if(!['width','height'].every(key=>own(raw,key)&&Number.isInteger(raw[key])&&raw[key]>=1&&raw[key]<=100000)){
   if(strict)throw new Error('Recorded point viewport dimensions must be whole numbers between 1 and 100000.');
   return null;
  }
  return {width:raw.width,height:raw.height};
 }
 function click(raw,strict=false,sequence=false){
  const v=obj(raw),s=obj(v.smart);rejectUnknown(v,['button','target','x','y','selector','pickedTabId','label','smart','fingerprint','pointViewport'],'click',strict);rejectUnknown(s,['by','text','match','timeoutMs','pollMs'],'smart target',strict);
  lengths(v,{selector:1000,label:100},'click',strict);ranges(v,{x:[0,99999],y:[0,99999]},'click',strict);lengths(s,{text:200},'smart target',strict);ranges(s,{timeoutMs:[100,600000],pollMs:[100,1000]},'smart target',strict);
  enums(v,{button:['left','middle','right']},'click',strict);enums(s,{by:['text','selector'],match:['exact','contains']},'smart target',strict);
  if(strict&&v.target!=null&&!(sequence?['point','element','smart']:['cursor','point','element','smart']).includes(v.target))throw new Error('Unknown click target.');
  return {button:choose(v.button,['left','middle','right'],'left'),target:choose(v.target,sequence?['point','element','smart']:['cursor','point','element','smart'],sequence?'point':'cursor'),x:int(v.x,300,0,99999),y:int(v.y,260,0,99999),selector:str(v.selector,1000),pickedTabId:Number.isInteger(v.pickedTabId)?v.pickedTabId:null,label:str(v.label,100),smart:{by:s.by==='selector'?'selector':'text',text:str(s.text,200,'Continue'),match:s.match==='contains'?'contains':'exact',timeoutMs:int(s.timeoutMs,10000,100,600000),pollMs:int(s.pollMs,200,100,1000)},fingerprint:normalizeFingerprint(v.fingerprint),pointViewport:normalizePointViewport(v.pointViewport,{strict})};
 }
 function normalizeStep(raw,index=0,{strict=false}={}){
  const v=obj(raw),s=obj(v.scroll);rejectUnknown(v,stepKeys,'step',strict);rejectUnknown(s,['x','y','selector'],'scroll step',strict);
  if(strict&&(!stepTypes.includes(v.type)||typeof v.type!=='string'))throw new Error('Unknown workflow step type.');
  if(strict&&v.onFailure!=null&&!['pause','stop','retry','skip','intervene'].includes(v.onFailure))throw new Error('Unknown failure behavior.');
  if(strict&&v.checkpoint!=null&&!['none','before','after','onFailure','both'].includes(v.checkpoint))throw new Error('Unknown checkpoint mode.');
  lengths(v,{name:100,key:24,code:30,text:10000},'step',strict);ranges(v,{count:[1,1000],spacingMs:[100,600000],afterMs:[0,600000],waitMs:[100,3600000],timeoutMs:[100,600000],pollMs:[100,5000],retryCount:[0,5],retryDelayMs:[100,30000]},'step',strict);lengths(s,{selector:1000},'scroll step',strict);ranges(s,{x:[0,10000000],y:[0,10000000]},'scroll step',strict);
  bools(v,['enabled','replace','allowRetry','sensitiveAction'],'step',strict);
  const extras=normalizeStepExtras(v);
  if(strict){extras.preconditions=conditions(v.preconditions,true);extras.postconditions=conditions(v.postconditions,true);if(v.condition)extras.condition=normalizeCondition(v.condition,{strict:true});}
  const out={id:id(v.id,'step'+index),type:choose(v.type,stepTypes,'key'),enabled:v.enabled!==false,key:str(v.key,24,'c'),code:str(v.code,30,'KeyC'),modifiers:modifiers(v.modifiers,strict),count:int(v.count,1,1,1000),spacingMs:int(v.spacingMs,300,100,600000),afterMs:int(v.afterMs,300,0,600000),waitMs:int(v.waitMs,1000,100,3600000),text:str(v.text,10000),replace:v.replace!==false,scroll:{x:int(s.x,0,0,10000000),y:int(s.y,0,0,10000000),selector:str(s.selector,1000)},click:click(v.click,strict,true),...extras};
  if(strict&&out.type==='condition'&&!out.condition)throw new Error('A condition step requires a condition.');
  if(strict&&out.type==='text'&&typeof v.text!=='string')throw new Error('Text steps require text.');
  if(strict&&out.type==='key'&&!/^(Key[A-Z]|Digit\d|Numpad\d|F(?:[1-9]|1[0-2])|Space|Enter|Escape|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Semicolon|Equal|Comma|Minus|Period|Slash|Backquote|BracketLeft|BracketRight|Backslash|Quote)$/.test(out.code))throw new Error('Unsupported recorded key code.');
  return out;
 }
 function normalizeConfig(raw,{strict=false}={}){
  const v=obj(raw),seq=obj(v.sequence),scroll=obj(v.scroll),refresh=obj(v.refresh),workflow=obj(v.workflow);
  rejectUnknown(v,['mode','key','code','modifiers','action','interval','repeat','count','secondary','tertiary','click','sequence','scroll','refresh','workflow'],'configuration',strict);
  rejectUnknown(seq,['steps','repeat','cycles','gapMs'],'sequence',strict);
  rejectUnknown(scroll,['direction','steps','target','intervalMs','random','minMs','maxMs','delayMs','stop','cycles','smoothRandom','smoothSpeed','durationMs','stopCondition'],'scroll settings',strict);
  rejectUnknown(refresh,['intervalMs','random','minMs','maxMs','repeat','count'],'refresh settings',strict);
  if(strict&&v.refresh!=null&&(typeof v.refresh!=='object'||Array.isArray(v.refresh)))throw new Error('Refresh settings must be an object.');
  ranges(refresh,{intervalMs:[1000,86400000],minMs:[1000,86400000],maxMs:[1000,86400000],count:[1,1000000]},'refresh settings',strict);
  bools(refresh,['random'],'refresh settings',strict);enums(refresh,{repeat:['fixed','until']},'refresh settings',strict);
  if(strict&&refresh.count!=null&&!Number.isInteger(refresh.count))throw new Error('Refresh count must be a whole number.');
  if(strict&&refresh.minMs!=null&&refresh.maxMs!=null&&refresh.minMs>refresh.maxMs)throw new Error('Refresh minimum interval cannot exceed its maximum.');
  const refreshMin=int(refresh.minMs,10000,1000,86400000),refreshMax=int(refresh.maxMs,30000,1000,86400000);
  rejectUnknown(workflow,['id','name','watchdogEnabled','screenshotsOptIn','templateId','tabIds'],'workflow settings',strict);
  lengths(v,{key:24,code:30},'configuration',strict);ranges(v,{count:[1,10000000]},'configuration',strict);ranges(seq,{cycles:[1,100000],gapMs:[100,3600000]},'sequence',strict);
  enums(v,{action:['tap','hold'],repeat:['fixed','until']},'configuration',strict);enums(seq,{repeat:['once','fixed','until']},'sequence',strict);enums(scroll,{direction:['up','down','left','right'],target:['cursor','center'],stop:['never','fixed'],smoothSpeed:['relaxed','balanced','active']},'scroll settings',strict);bools(scroll,['random','smoothRandom'],'scroll settings',strict);bools(workflow,['watchdogEnabled','screenshotsOptIn'],'workflow settings',strict);
  if(strict&&!['click','key','sequence','scroll','refresh'].includes(v.mode))throw new Error('Unknown automation mode.');
  if(strict&&seq.steps!=null&&(!Array.isArray(seq.steps)||seq.steps.length>40))throw new Error('A workflow may contain at most40 steps.');
  if(strict&&workflow.tabIds!=null&&(!Array.isArray(workflow.tabIds)||workflow.tabIds.length>10||workflow.tabIds.some(id=>!Number.isSafeInteger(id)||id<1)))throw new Error('Choose up to ten positive tab IDs.');
  const selectedTabIds=[...new Set((Array.isArray(workflow.tabIds)?workflow.tabIds:[]).filter(id=>Number.isSafeInteger(id)&&id>0))].slice(0,10);
  const seen=new Set();
  const steps=(Array.isArray(seq.steps)?seq.steps.slice(0,40):[]).map((s,i)=>{const step=normalizeStep(s,i,{strict});const base=step.id;let n=1;while(seen.has(step.id))step.id=base.slice(0,72)+'-'+(++n);seen.add(step.id);return step;});
  function extra(raw,key,code,m){const x=obj(raw);rejectUnknown(x,['enabled','count','key','code','interval'],'priority key',strict);return {enabled:!!x.enabled,count:int(x.count,key==='d'?5:3,1,1000),key:str(x.key,24,key),code:str(x.code,30,code),interval:interval(x.interval,{h:0,m,s:0,ms:0},strict)};}
  return {mode:choose(v.mode,['click','key','sequence','scroll','refresh'],'key'),key:str(v.key,24,'c'),code:str(v.code,30,'KeyC'),modifiers:modifiers(v.modifiers,strict),action:v.action==='hold'?'hold':'tap',interval:interval(v.interval,undefined,strict),repeat:v.repeat==='fixed'?'fixed':'until',count:int(v.count,100,1,10000000),secondary:extra(v.secondary,'d','KeyD',1),tertiary:extra(v.tertiary,'x','KeyX',2),click:click(v.click,strict),sequence:{steps,repeat:choose(seq.repeat,['once','fixed','until'],'once'),cycles:int(seq.cycles,3,1,100000),gapMs:int(seq.gapMs,1000,100,3600000)},scroll:{direction:choose(scroll.direction,['up','down','left','right'],'down'),steps:int(scroll.steps,3,1,30),target:scroll.target==='cursor'?'cursor':'center',intervalMs:int(scroll.intervalMs,1000,100,3600000),random:!!scroll.random,minMs:int(scroll.minMs,700,100,3600000),maxMs:int(scroll.maxMs,1400,100,3600000),delayMs:int(scroll.delayMs,0,0,3600000),stop:scroll.stop==='fixed'?'fixed':'never',cycles:int(scroll.cycles,100,1,1000000),smoothRandom:!!scroll.smoothRandom,smoothSpeed:choose(scroll.smoothSpeed,['relaxed','balanced','active'],'balanced'),durationMs:int(scroll.durationMs,0,0,86400000),stopCondition:scroll.stopCondition?normalizeCondition(scroll.stopCondition,{strict}):null},refresh:{intervalMs:int(refresh.intervalMs,30000,1000,86400000),random:refresh.random===true,minMs:Math.min(refreshMin,refreshMax),maxMs:Math.max(refreshMin,refreshMax),repeat:refresh.repeat==='fixed'?'fixed':'until',count:int(refresh.count,10,1,1000000)},workflow:{id:id(workflow.id,''),name:str(workflow.name,100),watchdogEnabled:workflow.watchdogEnabled!==false,screenshotsOptIn:workflow.screenshotsOptIn===true,templateId:str(workflow.templateId,80),tabIds:selectedTabIds}};
 }
 function normalizeWorkflow(raw,{strict=false}={}){
  const v=obj(raw);if(strict)inspect(v);rejectUnknown(v,['schemaVersion','id','name','description','createdAt','updatedAt','config'],'workflow',strict);
  if(strict&&v.schemaVersion!==VERSION)throw new Error('Unsupported workflow schema version.');
  if(strict&&(!v.config||typeof v.config!=='object'))throw new Error('A workflow needs a configuration.');
  const name=str(v.name,100,'Untitled workflow').trim()||'Untitled workflow',workflowId=id(v.id,uid('wf'));
  const config=normalizeConfig(v.config,{strict});config.workflow.id=workflowId;config.workflow.name=name;
  return {schemaVersion:VERSION,id:workflowId,name,description:str(v.description,1000),createdAt:int(v.createdAt,Date.now(),0,Number.MAX_SAFE_INTEGER),updatedAt:int(v.updatedAt,Date.now(),0,Number.MAX_SAFE_INTEGER),config};
 }
 function normalizeTemplate(raw,{strict=false}={}){
  const v=obj(raw);if(strict)inspect(v);rejectUnknown(v,['id','name','description','category','complexity','config','createdAt','updatedAt','schemaVersion'],'template',strict);
  if(strict&&(!v.name||typeof v.name!=='string'||!v.config))throw new Error('A template needs a name and configuration.');
  if(strict&&v.schemaVersion!=null&&v.schemaVersion!==VERSION)throw new Error('Unsupported template schema version.');
  if(strict&&v.category!=null&&!categories.includes(v.category))throw new Error('Unknown template category.');
  return {schemaVersion:VERSION,id:id(v.id,uid('tpl')),name:str(v.name,100,'My template').trim()||'My template',description:str(v.description,1000),category:choose(v.category,categories,'Advanced Workflows'),complexity:choose(v.complexity,['Easy','Intermediate','Advanced'],'Intermediate'),config:normalizeConfig(v.config,{strict}),createdAt:int(v.createdAt,Date.now(),0,Number.MAX_SAFE_INTEGER),updatedAt:int(v.updatedAt,Date.now(),0,Number.MAX_SAFE_INTEGER)};
 }
 function validateImport(raw){
  const v=typeof raw==='string'?(raw.length<=262144?JSON.parse(raw):(()=>{throw new Error('The imported document exceeds256 KB.');})()):raw;
  inspect(v);rejectUnknown(obj(v),['schemaVersion','kind','template'],'import',true);
  if(v?.schemaVersion!==VERSION||v.kind!=='autotabclicker-template')throw new Error('Unsupported template document.');
  const template=normalizeTemplate(v.template,{strict:true});template.id=uid('tpl');return template;
 }
 function exportTemplate(raw){const t=normalizeTemplate(raw);return {schemaVersion:VERSION,kind:'autotabclicker-template',template:t};}
 function normalizeSettings(raw){const v=obj(raw);return {screenshotsEnabled:v.screenshotsEnabled===true,maxRuns:int(v.maxRuns,30,1,100),maxAgeDays:int(v.maxAgeDays,7,1,90),maxBytes:int(v.maxBytes,52428800,1048576,209715200)};}
 function safeDiagnostic(value){
  const banned=/^(?:text|value|expected|password|token|secret|authorization|cookie|html|innerHTML|outerHTML|config|baselines?|blob|dataUrl|data|screenshotData|input|formValues)$/i;
  const walk=(v,depth)=>{if(depth>8)return '[limited]';if(typeof v==='string')return redact(v,1000);if(typeof v==='number')return Number.isFinite(v)?v:null;if(v===null||typeof v==='boolean')return v;if(Array.isArray(v))return v.slice(0,200).map(x=>walk(x,depth+1));if(typeof v!=='object')return null;const out={};for(const [k,x] of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k)||banned.test(k))continue;out[k]=/^(?:id|runId|workflowId|stepId|candidateId|checkpointId)$/.test(k)&&typeof x==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(x)?x:walk(x,depth+1);}return out;};
  return walk(value,0);
 }
 globalThis.AutoTabWorkflowSchema={VERSION,conditionTypes,stepTypes,categories,normalizeWorkflow,normalizeConfig,normalizeStep,normalizeStepExtras,normalizeCondition,normalizeFingerprint,normalizePointViewport,normalizeSettings,normalizeTemplate,validateImport,exportTemplate,safeDiagnostic};
})();

'use strict';
(() => {
const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=value=>structuredClone(value);
const schema=globalThis.AutoTabWorkflowSchema;
const state={view:'overview',data:{workflows:[],templates:[],runs:[],active:[],settings:{},tabs:[]},draft:null,dirty:false,detail:'builder',selectedRun:null,selectedStep:null,category:'All',templateSearch:'',templateSource:'all',workflowSearch:'',historySearch:'',editingTemplate:null,templateKind:'workflow',multiTabIds:[],busy:false,loading:false,dialog:null,images:new Map(),runDetails:new Map(),polling:false};
let noticeTimer,theme='light';
const tabId=()=>{const id=Number($('#targetTab').value);if(!Number.isInteger(id)||id<1)throw new Error('Choose a target tab. Open AutoTabClicker on that webpage first, then open Automation Hub.');return id;};
const readTabId=()=>{try{return tabId();}catch(_){return null;}};
const uid=prefix=>prefix+'-'+crypto.randomUUID();
const idOf=run=>run?.id||run?.runId||'';
const stepList=run=>run?.steps||run?.timeline||[];
const phase=run=>String(run?.status||run?.state||'PENDING').toUpperCase();
const activeRun=()=>state.data.active.map(item=>item.workflowRun||item.run).find(run=>run&&idOf(run)===state.selectedRun)||state.runDetails.get(state.selectedRun)||state.data.runs.find(run=>idOf(run)===state.selectedRun)||null;
const date=value=>value?new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Never';
const duration=value=>{const ms=Number(value)||0;return ms<1000?Math.round(ms)+' ms':ms<60000?(ms/1000).toFixed(1)+' s':Math.floor(ms/60000)+'m '+Math.floor(ms%60000/1000)+'s';};
const status=value=>`<span class="status status-${escape(String(value||'PENDING').toLowerCase())}">${escape(value||'PENDING')}</span>`;
const button=(text,action,id='',className='',extra='')=>`<button type="button" class="${escape(className)}" data-action="${escape(action)}" ${id?`data-id="${escape(id)}"`:''} ${extra}>${text}</button>`;
const label=(text,control,hint='')=>`<label>${text}${control}${hint?`<small>${hint}</small>`:''}</label>`;
const input=(name,value='',type='text',extra='')=>`<input type="${type}" name="${escape(name)}" value="${escape(value)}" ${extra}>`;
const checkbox=(name,checked,text,hint='')=>`<label class="check-label"><input type="checkbox" name="${escape(name)}" ${checked?'checked':''}><span>${text}${hint?`<small style="display:block">${hint}</small>`:''}</span></label>`;
const choices=(name,value,options,extra='')=>`<select name="${escape(name)}" ${extra}>${options.map(option=>{const item=typeof option==='string'?{value:option,label:option}:option;return `<option value="${escape(item.value)}" ${String(item.value)===String(value)?'selected':''}>${escape(item.label)}</option>`;}).join('')}</select>`;
const empty=(title,copy,action='templates',actionText='Browse templates')=>`<div class="empty-state"><h2>${escape(title)}</h2><p>${escape(copy)}</p>${action?button(actionText,'navigate',action,'primary'):''}</div>`;
const heading=(eyebrow,title,copy,actions='')=>`<div class="page-heading"><div><span class="eyebrow">${escape(eyebrow)}</span><h1>${escape(title)}</h1><p>${escape(copy)}</p></div><div class="heading-actions">${actions}</div></div>`;
const conditionLabels={exists:'Element exists',notExists:'Element does not exist',visible:'Element is visible',hidden:'Element is hidden',enabled:'Element is enabled',disabled:'Element is disabled',textMatches:'Text matches',textContains:'Text contains',textChanged:'Text changes',attributeMatches:'Attribute matches',urlChanged:'URL changes',urlMatches:'URL matches pattern',countChanged:'Element count changes',scrollThreshold:'Scroll reaches position',domStable:'DOM becomes stable'};
const capabilityLabels={clicker:'Auto Clicker',keyPresser:'Key Presser',sequenceBuilder:'Sequence Builder',actionRecorder:'Action Recorder',smartElements:'Smart Element Detection',autoScroll:'Auto Scroll',autoRefresh:'Auto Refresh',smartWatchdog:'Smart Watchdog',selfHealing:'Target recovery',visualDebugger:'Visual debugger',screenshotCheckpoints:'Screenshot checkpoints',workflowTemplates:'Workflow templates',runHistory:'Run history',advancedTemplates:'Advanced templates',extendedHistory:'Extended run history'};
const capabilityName=name=>capabilityLabels[name]||String(name).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
const actionLabels={click:'Click',key:'Key press',text:'Enter text',scroll:'Scroll',wait:'Wait duration',condition:'Wait for condition',checkpoint:'Screenshot checkpoint'};
async function request(type,payload={}){
 const result=await chrome.runtime.sendMessage({type,...payload});
 if(!result||result.ok===false)throw new Error(result?.error||'The extension did not respond. Reload the extension and reopen Automation Hub.');
 return result;
}
function announce(message,error=false){
 clearTimeout(noticeTimer);$('#hubNoticeText').textContent=message;$('#hubNotice').hidden=false;$('#hubNotice').classList.toggle('error',error);
 if(!error)noticeTimer=setTimeout(()=>{$('#hubNotice').hidden=true;},6500);
}
function dialogError(message){const el=$('#dialogError');if(el){el.textContent=message;el.hidden=false;}else announce(message,true);}
function openDialog(title,content,eyebrow='AUTOMATION HUB'){
 $('#dialogTitle').textContent=title;$('#dialogEyebrow').textContent=eyebrow;$('#dialogBody').innerHTML=`<p id="dialogError" class="dialog-error" role="alert" hidden></p>${content}`;
 if(!$('#hubDialog').open)$('#hubDialog').showModal();
 const first=$('#dialogBody input:not([type=hidden]),#dialogBody select,#dialogBody textarea,#dialogBody button');first?.focus();
}
function closeDialog(){state.dialog=null;$('#hubDialog').close();}
async function confirmAction(title,message,actionText='Confirm',danger=false){
 return new Promise(resolve=>{
  state.dialog={kind:'confirm',resolve};openDialog(title,`<p>${escape(message)}</p><div class="dialog-actions"><button type="button" data-action="confirm-cancel">Cancel</button><button type="button" class="${danger?'danger':'primary'}" data-action="confirm-accept">${escape(actionText)}</button></div>`);
 });
}
function applyTheme(value,persist=false){
 theme=value==='dark'?'dark':'light';document.documentElement.dataset.theme=theme;
 $('#hubTheme').setAttribute('aria-label',theme==='dark'?'Switch to light theme':'Switch to dark theme');
 if(persist)void chrome.storage.local.set({uiTheme:theme}).catch(error=>announce('Could not save theme: '+error.message,true));
}
function availableTemplates(){
 const builtins=globalThis.AutoTabTemplates?.builtins||[];
 const merged=new Map(builtins.map(item=>[item.id,{...item,readOnly:true}]));
 for(const item of state.data.templates||[])merged.set(item.id,{...merged.get(item.id),...item,readOnly:item.readOnly??merged.get(item.id)?.readOnly??false});
 return [...merged.values()];
}
function updateTargetChoices(){
 const select=$('#grantedTabs'),current=select.value;
 select.replaceChildren(new Option('Available tabs…',''));
 const tabs=new Map();
 for(const item of state.data.tabs||[]){const id=item.id??item.tabId;if(Number.isInteger(id))tabs.set(id,item);}
 for(const item of state.data.active||[]){const id=item.tabId;if(Number.isInteger(id)&&!tabs.has(id))tabs.set(id,item);}
 for(const [id,item] of tabs)select.add(new Option('#'+id+' · '+(item.title||item.tabTitle||'User-selected tab'),String(id)));
 select.value=tabs.has(readTabId())?String(readTabId()):tabs.has(Number(current))?current:'';
}
function normalizeHubData(result){
 return {...result,workflows:Array.isArray(result.workflows)?result.workflows:[],templates:Array.isArray(result.templates)?result.templates:[],runs:Array.isArray(result.runs)?result.runs:[],active:Array.isArray(result.active)?result.active:[],settings:result.settings||{},tabs:Array.isArray(result.tabs)?result.tabs:[]};
}
async function refresh({silent=false,renderNow=true}={}){
 if(state.loading)return;
 state.loading=true;
 try{
  const result=await request('HUB_GET',{...(readTabId()?{tabId:readTabId()}: {})});
  state.data=normalizeHubData(result);updateTargetChoices();
  if(state.selectedRun&&!state.data.active.some(item=>idOf(item.workflowRun||item.run)===state.selectedRun)){
   try{const detail=await request('HISTORY_GET',{id:state.selectedRun});if(detail.run){state.runDetails.set(state.selectedRun,detail.run);while(state.runDetails.size>5)state.runDetails.delete(state.runDetails.keys().next().value);}}catch(_){}
  }
  if(renderNow)render();
 }catch(error){if(!silent)announce(error.message,true);if(!silent&&!state.data.workflows.length)render();}
 finally{state.loading=false;$('#hubMain').setAttribute('aria-busy','false');}
}
function navigate(view){
 if(state.dirty&&state.view==='workflow'&&view!=='workflow'){
  void confirmAction('Leave unsaved changes?','Your edits have not been saved. Leave this workflow?','Leave').then(ok=>{if(ok){state.dirty=false;navigate(view);}});return;
 }
 state.view=view;state.selectedStep=null;history.replaceState(null,'','#'+(view==='workflow'?'workflows':view==='run'?'history':view));render();$('#hubMain').focus({preventScroll:true});
}
function focusKey(){const el=document.activeElement;if(!el||!$('#hubMain').contains(el))return null;return el.id?{id:el.id}:el.dataset.action?{action:el.dataset.action,idValue:el.dataset.id,step:el.dataset.step}:null;}
function restoreFocus(key){if(!key)return;const el=key.id?document.getElementById(key.id):$$('#hubMain [data-action]').find(item=>item.dataset.action===key.action&&item.dataset.id===key.idValue&&item.dataset.step===key.step);el?.focus({preventScroll:true});}
function render(){
 const key=focusKey();
 const view=state.view==='workflow'?'workflows':state.view==='run'?'history':state.view;
 $$('#hubNav [data-view]').forEach(item=>{item.classList.toggle('active',item.dataset.view===view);if(item.dataset.view===view)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});
 $('#pageCrumb').textContent=({overview:'Overview',workflows:'Workflows',templates:'Templates',history:'Run History',settings:'Settings'})[view]||'Workspace';
 const html=state.view==='overview'?renderOverview():state.view==='workflows'?renderWorkflows():state.view==='templates'?renderTemplates():state.view==='history'?renderHistory():state.view==='settings'?renderSettings():state.view==='workflow'?renderWorkflow():renderRun();
 $('#hubMain').innerHTML=html;restoreFocus(key);
}
function runRows(runs,limit=5){return runs.slice(0,limit).map(run=>`<div class="list-row"><div class="list-copy"><strong>${escape(run.workflowName||'Workflow run')}</strong><small>Tab #${escape(run.tabId??'—')} · ${date(run.startedAt)}</small></div><div class="list-right">${status(phase(run))}${button('Details','history-open',idOf(run),'small-button')}</div></div>`).join('');}
function renderOverview(){
 const active=state.data.active||[],runs=state.data.runs||[];
 const passed=runs.reduce((sum,run)=>sum+Number(run.successfulSteps||stepList(run).filter(step=>phase(step)==='PASSED').length),0);
 const failed=runs.reduce((sum,run)=>sum+Number(run.failedSteps||stepList(run).filter(step=>phase(step)==='FAILED').length),0);
 const paused=active.filter(item=>phase(item.workflowRun||item.run||item)==='PAUSED'||item.paused).length;
 const metrics=[['Active automations',active.length,'Independent browser tabs'],['Verified steps',passed,'Passed verification criteria'],['Failed steps',failed,'From retained run history'],['Paused workflows',paused,'Waiting for your decision']];
 const recentErrors=runs.filter(run=>run.errorSummary||run.stopReason&&['FAILED','INTERRUPTED'].includes(phase(run))).slice(0,4);
 return heading('YOUR WORKSPACE','Automation, with confidence.','Build repeatable tasks, verify their outcomes and understand what happened.',button('Browse templates','navigate','templates','primary')+button('New workflow','workflow-new'))+
 `<div class="metrics">${metrics.map(([title,value,note])=>`<section class="metric-card"><div class="metric-label">${title}</div><div class="metric-number">${value}</div><div class="metric-note">${note}</div></section>`).join('')}</div>`+
 (!state.data.workflows.length?`<section class="welcome-card"><span class="eyebrow">START WITH A TEMPLATE</span><h2>Your next workflow starts here.</h2><p>Choose a ready-made flow, set the target and expected result, then save it. Nothing runs until you choose Run.</p><div class="button-row">${button('Click and Verify','template-use','click-and-verify','primary')}${button('Import this tab’s sequence','workflow-from-tab')}</div></section>`:'')+
 `<div class="overview-columns"><section class="panel"><div class="panel-heading"><h2>Recent runs</h2>${button('View history','navigate','history','quiet small-button')}</div>${runs.length?`<div class="list">${runRows(runs)}</div>`:'<div class="empty-state small"><h3>No runs yet</h3><p>Run a saved workflow to see verified results and diagnostics here.</p></div>'}</section><div class="settings-stack"><section class="panel"><div class="panel-heading"><h2>Active tabs</h2></div>${active.length?`<div class="list">${active.map(item=>{const run=item.workflowRun||item.run;return `<div class="list-row"><div class="list-copy"><strong>${escape(run?.workflowName||item.tabTitle||'Tab #'+item.tabId)}</strong><small>Tab #${escape(item.tabId)} · ${escape(item.config?.mode||'workflow')}</small></div><div class="list-right">${status(run?phase(run):item.running?'RUNNING':'PAUSED')}${run?button('View','history-open',idOf(run),'small-button'):button('Stop','tab-stop',String(item.tabId),'small-button danger')}</div></div>`;}).join('')}</div>`:'<p class="zero-margin">No active automation. Your browser stays idle until you start a task.</p>'}</section><section class="panel"><h2>Recent errors</h2>${recentErrors.length?recentErrors.map(run=>`<div class="detail-section"><strong>${escape(run.workflowName||'Workflow')}</strong><p>${escape(run.errorSummary||run.stopReason)}</p>${button('Review run','history-open',idOf(run),'small-button')}</div>`).join(''):'<p class="zero-margin">No errors in retained history.</p>'}</section></div></div>`;
}
function renderWorkflows(){
 const needle=state.workflowSearch.trim().toLowerCase();
 const workflows=state.data.workflows.filter(item=>(item.name+' '+(item.description||'')).toLowerCase().includes(needle));
 return heading('WORKFLOWS','Your saved workflows','Keep targets, verification and recovery rules together.',button('Import this tab’s setup','workflow-from-tab')+button('New workflow','workflow-new','','primary'))+
 `<div class="toolbar"><input type="search" id="workflowSearch" placeholder="Search workflows…" aria-label="Search workflows" value="${escape(state.workflowSearch)}"><small>${workflows.length} workflow${workflows.length===1?'':'s'}</small></div>`+
 (workflows.length?`<div class="cards">${workflows.map(workflow=>{
 const config=workflow.config||{},recent=state.data.runs.find(run=>run.workflowId===workflow.id),running=state.data.active.find(item=>(item.workflowRun||item.run)?.workflowId===workflow.id);
 return `<article class="workflow-card"><span class="eyebrow">${escape(config.mode==='sequence'?'WORKFLOW':String(config.mode||'TASK').toUpperCase())}</span><h2>${escape(workflow.name)}</h2><p>${escape(workflow.description||'A local browser automation workflow.')}</p><div class="workflow-meta"><span>${config.mode==='sequence'?(config.sequence?.steps?.length||0)+' steps':'1 task'}</span><span>Watchdog ${config.workflow?.watchdogEnabled===false?'off':'on'}</span></div><div class="workflow-meta"><span>Last run ${date(recent?.startedAt)}</span>${status(running?phase(running.workflowRun||running.run):recent?phase(recent):'PENDING')}</div><div class="button-row">${button('Open','workflow-open',workflow.id,'primary small-button')}${button('Run','workflow-run',workflow.id,'small-button')}${button('Duplicate','workflow-duplicate',workflow.id,'small-button')}${button('Template','workflow-template',workflow.id,'small-button')}${button('Delete','workflow-delete',workflow.id,'quiet small-button')}</div></article>`;
 }).join('')}</div>`:empty(needle?'No matching workflows':'Create your first workflow',needle?'Try another name or clear your search.':'Start with a template or import the selected tab’s existing sequence.'));
}
function renderTemplates(){
 const categories=state.data.categories?.length?state.data.categories:globalThis.AutoTabTemplates?.categories||[];
 const needle=state.templateSearch.trim().toLowerCase();
 const templates=availableTemplates().filter(item=>(state.category==='All'||item.category===state.category)&&(state.templateSource==='all'||state.templateSource==='built-in'&&item.readOnly||state.templateSource==='custom'&&!item.readOnly)&&(item.name+' '+item.description).toLowerCase().includes(needle));
 return heading('TEMPLATE LIBRARY','A head start for every workflow','Configure a proven structure, preview the result and make it your own.',button('Import JSON','template-import'))+
 `<div class="toolbar"><input type="search" id="templateSearch" value="${escape(state.templateSearch)}" placeholder="Search templates…" aria-label="Search templates"><select id="templateSource" aria-label="Template source"><option value="all" ${state.templateSource==='all'?'selected':''}>All templates</option><option value="built-in" ${state.templateSource==='built-in'?'selected':''}>Built-in templates</option><option value="custom" ${state.templateSource==='custom'?'selected':''}>My Templates</option></select><small>${templates.length} available</small></div><div class="filter-pills" role="group" aria-label="Template category">${['All',...categories].map(category=>`<button type="button" class="filter-pill ${state.category===category?'active':''}" data-action="template-category" data-id="${escape(category)}" aria-pressed="${state.category===category}">${escape(category)}</button>`).join('')}</div>`+
 (templates.length?`<div class="cards">${templates.map((item,index)=>`<article class="template-card"><div class="template-meta"><span>${escape(item.category||'My Templates')}</span><span>${item.readOnly?'BUILT-IN':'MY TEMPLATE'}</span></div><span class="template-icon" aria-hidden="true">${({Clicking:'◎','Keyboard Automation':'⌨︎','Smart Elements':'⌖','Website Testing':'✓',Scrolling:'↕','Multi-Tab':'▣','Advanced Workflows':'☷','Getting Started':'◇'})[item.category]||'▦'}</span><h2>${escape(item.name)}</h2><p>${escape(item.description||'Reusable browser automation.')}</p><div class="template-meta"><span>Setup: ${escape(item.complexity||'Simple')}</span></div><div class="capability-note">Requires: ${escape((item.capabilities||['Browser tab access']).map(capabilityName).join(', '))}</div><div class="button-row">${button('Use Template','template-use',item.id,'primary small-button')}${button('Preview','template-preview',item.id,'small-button')}${!item.readOnly?button('Edit','template-edit',item.id,'quiet small-button')+button('Duplicate','template-duplicate',item.id,'quiet small-button')+button('Export','template-export',item.id,'quiet small-button')+button('Delete','template-delete',item.id,'quiet small-button'):''}</div></article>`).join('')}</div>`:empty('No matching templates','Try a different category, source or search term.','', ''));
}
function renderHistory(){
 const needle=state.historySearch.toLowerCase();
 const runs=state.data.runs.filter(run=>(run.workflowName+' '+phase(run)+' '+(run.errorSummary||'')).toLowerCase().includes(needle));
 return heading('RUN HISTORY','Every run, explained.','Review outcomes and checkpoints retained locally in this browser.',button('Delete all history','history-clear','','danger'))+
 `<div class="toolbar"><input type="search" id="historySearch" aria-label="Search run history" placeholder="Search workflow, status or error…" value="${escape(state.historySearch)}"><small>${runs.length} retained runs</small></div>`+
 (runs.length?`<div class="panel table-wrap"><table class="data-table"><thead><tr><th scope="col">Workflow</th><th scope="col">Started</th><th scope="col">Status</th><th scope="col">Verified / failed</th><th scope="col">Duration</th><th scope="col">Actions</th></tr></thead><tbody>${runs.map(run=>`<tr><td><strong>${escape(run.workflowName||'Workflow run')}</strong><small>Tab #${escape(run.tabId??'—')} · ${Number(run.stepCount||stepList(run).length)} steps</small></td><td>${date(run.startedAt)}</td><td>${status(phase(run))}</td><td>${Number(run.successfulSteps||0)} / ${Number(run.failedSteps||0)}</td><td>${duration(run.duration??run.durationMs??((run.endedAt||Date.now())-run.startedAt))}</td><td><div class="button-row">${button('Inspect','history-open',idOf(run),'small-button')}${button('Export','diagnostics-export',idOf(run),'quiet small-button')}${button('Delete','history-delete',idOf(run),'quiet small-button')}</div></td></tr>`).join('')}</tbody></table></div>`:empty('No retained runs','Saved workflow runs will appear here with their real step outcomes.'));
}
function renderSettings(){
 const settings=state.data.settings||{};
 const capabilities=state.data.capabilities||globalThis.AutoTabCapabilities?.list?.()||[];
 const names=Array.isArray(capabilities)?capabilities.map(item=>typeof item==='string'?item:item.name||item.id||item.key):Object.keys(capabilities);
 return heading('PREFERENCES','Your data. Your controls.','Screenshots are off by default. Choose retention limits that fit your work.')+
 `<form id="hubSettingsForm"><div class="settings-grid"><div class="settings-stack"><section class="panel"><h2>Screenshot checkpoints</h2><p>Optional screenshots help inspect automation outcomes. They stay in local IndexedDB storage.</p>${checkbox('screenshotsEnabled',!!settings.screenshotsEnabled,'Enable screenshot capability', 'Individual workflows must also opt in before any capture.')}<div class="privacy-note">Screenshots can include visible page content and personal information. Use checkpoints only on appropriate test pages. Recognized password and payment pages are blocked; this cannot identify every sensitive page.</div></section><section class="panel"><h2>Appearance</h2><p>Shared with the extension popup and Help Center.</p><div class="button-row">${button('Light','theme','light',theme==='light'?'primary':'')}${button('Dark','theme','dark',theme==='dark'?'primary':'')}</div></section></div><div class="settings-stack"><section class="panel"><h2>Local retention</h2><p>Old diagnostics and their images are removed according to these limits.</p><div class="form-grid">${label('Maximum retained runs',input('maxRuns',settings.maxRuns??30,'number','min="1" max="100" required'))}${label('Maximum age (days)',input('maxAgeDays',settings.maxAgeDays??7,'number','min="1" max="90" required'))}${label('Storage limit (MB)',input('maxMB',Math.round((settings.maxBytes??52428800)/1048576),'number','min="1" max="200" required'))}</div><div class="button-row spaced"><button type="submit" id="saveHubSettings" class="primary">Save settings</button></div></section><section class="panel danger-zone"><h2>Delete diagnostic history</h2><p>Remove run records and screenshots. Saved workflows and templates are kept.</p>${button('Delete all history and screenshots','history-clear','','danger')}</section></div></div></form><section class="panel spaced"><h2>Development capabilities</h2><p>All capabilities are available in this release. Existing free features remain free.</p><div class="capability-list">${names.filter(Boolean).map(name=>`<span>${escape(capabilityName(name))}</span>`).join('')||'<span>Core automation</span><span>Smart Watchdog</span><span>Workflow templates</span><span>Local diagnostics</span>'}</div></section>`;
}
function newWorkflow(config=null,name='Untitled workflow'){
 const id=uid('workflow'),now=Date.now();
 const base=config||{mode:'sequence',sequence:{steps:[],repeat:'once',cycles:1,gapMs:1000}};
 const raw={schemaVersion:1,id,name,description:'',createdAt:now,updatedAt:now,config:{...base,workflow:{...base.workflow,id,name,watchdogEnabled:base.workflow?.watchdogEnabled!==false,screenshotsOptIn:!!base.workflow?.screenshotsOptIn}}};
 return schema?schema.normalizeWorkflow(raw):raw;
}
function openWorkflow(id){
 const workflow=state.data.workflows.find(item=>item.id===id);if(!workflow)throw new Error('This workflow is no longer available. Refresh the workspace.');
 state.draft=clone(workflow);state.dirty=false;state.editingTemplate=null;state.templateKind=workflow.config?.workflow?.templateId==='recorder-to-workflow'?'recorder':'workflow';state.multiTabIds=workflow.config?.workflow?.tabIds||[];state.view='workflow';state.detail='builder';
 const run=state.data.active.map(item=>item.workflowRun||item.run).find(item=>item?.workflowId===id)||state.data.runs.find(item=>item.workflowId===id);state.selectedRun=idOf(run)||null;render();
}
function renderWorkflow(){
 const workflow=state.draft;if(!workflow)return empty('Workflow unavailable','Return to your saved workflows.','workflows','View workflows');
 const config=workflow.config||{},run=activeRun();
 const actions=`<button type="button" id="workflowSave" class="primary">${state.editingTemplate?'Save template':'Save workflow'}</button><button type="button" id="workflowRun" ${state.dirty||state.editingTemplate?'disabled':''}>${state.templateKind==='recorder'?'Start recorder':state.multiTabIds.length>1?'Run in selected tabs':'Run in selected tab'}</button>`;
 const tabs=['builder','watchdog','screenshots','diagnostics'];
 return `<button type="button" class="back-button" data-action="navigate" data-id="${state.editingTemplate?'templates':'workflows'}">← ${state.editingTemplate?'Template library':'All workflows'}</button>`+heading(state.editingTemplate?'MY TEMPLATE':'WORKFLOW',workflow.name||'Untitled workflow',state.editingTemplate?'Edit this reusable template. Nothing runs when you save.':state.dirty?'You have unsaved changes. Save before running.':workflow.description||'Build, verify and inspect a task in its selected tab.',actions)+
 `<div class="detail-tabs" role="tablist" aria-label="Workflow views">${tabs.map(item=>`<button type="button" role="tab" data-detail="${item}" aria-selected="${state.detail===item}" class="detail-tab ${state.detail===item?'active':''}">${item[0].toUpperCase()+item.slice(1)}</button>`).join('')}</div>`+
 (state.detail==='builder'?renderBuilder(workflow):state.detail==='watchdog'?renderDebugger(run):state.detail==='screenshots'?renderScreenshots(run):renderDiagnostics(run));
}
function renderBuilder(workflow){
 const config=workflow.config||{},meta=config.workflow||{},sequence=config.sequence||{steps:[]};
 return `<div class="builder-layout"><div class="builder-main"><section class="panel"><div class="form-grid">${label('Workflow name',input('workflow.name',workflow.name,'text','id="workflowName" maxlength="80" required'))}${label('Automation mode',choices('config.mode',config.mode,['sequence','click','key','scroll','refresh'].map(value=>({value,label:{sequence:'Workflow sequence',click:'Auto Clicker',key:'Key Presser',scroll:'Auto Scroll',refresh:'Auto Refresh'}[value]}))))}<label class="wide">Description<textarea name="workflow.description" maxlength="500" rows="2">${escape(workflow.description)}</textarea></label></div></section>`+
 (config.mode==='sequence'?`<div class="step-list" aria-label="Workflow steps">${sequence.steps.map((step,index)=>renderStep(step,index)).join('')}</div><section class="add-step-row"><h3>Add a step</h3><div class="button-row">${Object.entries(actionLabels).map(([type,title])=>button('+ '+escape(title),'step-add',type,'small-button')).join('')}</div><p class="hint">Actions without postconditions are recorded as Unverified. Add a condition to verify the outcome.</p></section>`:renderCoreConfig(config))+
 `</div><aside class="builder-sidebar"><section class="panel"><h2>Smart Watchdog</h2><p>Verify outcomes and pause when a step needs attention.</p><div class="check-group">${checkbox('config.workflow.watchdogEnabled',meta.watchdogEnabled!==false,'Enable Smart Watchdog','Dispatched input alone does not prove success.')}${checkbox('config.workflow.screenshotsOptIn',!!meta.screenshotsOptIn,'Allow screenshot checkpoints','Visible page content is captured only when global screenshot capability is enabled.')}</div>${!state.data.settings.screenshotsEnabled?'<p class="hint">Screenshot capability is currently off in Hub Settings.</p>':''}<p class="privacy-note">Checkpoints are local. Avoid personal, account, payment and private-message pages.</p></section>${config.mode==='sequence'?`<section class="panel"><h2>Repeat settings</h2><div class="check-group">${label('Repeat',choices('config.sequence.repeat',sequence.repeat||'once',[{value:'once',label:'Once'},{value:'fixed',label:'Fixed cycles'},{value:'until',label:'Until stopped'}]))}${label('Cycles',input('config.sequence.cycles',sequence.cycles||1,'number','min="1" max="100000"'))}${label('Between cycles (ms)',input('config.sequence.gapMs',sequence.gapMs||1000,'number','min="10" max="3600000"'))}</div></section>`:''}<section class="panel"><h3>Existing automation</h3><p>Bring the selected tab’s Clicker, Key Presser, Scroll, Refresh or recorded sequence into this builder.</p>${button('Import selected tab setup','workflow-from-tab','','small-button')}<div class="divider"></div><h3>Reusable template</h3><p>Keep this configuration as a template for future workflows.</p>${button('Save as Template','draft-template','','small-button')}</section></aside></div>`;
}
function pointViewportHint(click){
 if(click?.target!=='point'||!click.pointViewport)return '';
 const size=click.pointViewport;
 return `<p class="hint wide point-viewport-hint">Recorded for a ${escape(size.width)} × ${escape(size.height)} page viewport. Record the point again after resizing or zooming.</p>`;
}
function renderCoreConfig(config){
 const mode=config.mode;
 if(mode==='refresh'){
  const refresh=config.refresh||{},random=refresh.random===true;
  const seconds=(name,value)=>input('config.refresh.'+name,value/1000,'number','min="0.01" max="86400" step="0.01" data-value-scale="1000"');
  return `<section class="panel spaced"><h2>Auto Refresh configuration</h2><p>Reload the selected tab at a fixed or random interval. The first refresh waits for the chosen interval.</p><div class="check-group spaced">${checkbox('config.refresh.random',random,'Random interval')}</div><div class="form-grid spaced">${random?label('Minimum interval (seconds)',seconds('minMs',refresh.minMs??10000))+label('Maximum interval (seconds)',seconds('maxMs',refresh.maxMs??30000)):label('Refresh every (seconds)',seconds('intervalMs',refresh.intervalMs??30000))}${label('Repeat',choices('config.refresh.repeat',refresh.repeat||'until',[{value:'until',label:'Until stopped'},{value:'fixed',label:'Fixed refresh count'}]))}${refresh.repeat==='fixed'?label('Number of refreshes',input('config.refresh.count',refresh.count??10,'number','min="1" max="1000000" step="1"')):''}</div><p class="hint spaced">All timing intervals, including Auto Refresh, can be set as low as 10 ms. Auto Refresh is displayed in seconds. Refreshing may discard unsaved page changes. The refresh count does not verify the contents returned by the website.</p></section>`;
 }

 const common=`<div class="form-grid">${label('Repeat count',input('config.count',config.count||100,'number','min="1" max="10000000"'))}${label('Repeat',choices('config.repeat',config.repeat||'until',[{value:'until',label:'Until stopped'},{value:'fixed',label:'Fixed count'}]))}${label('Hours',input('config.interval.h',config.interval?.h||0,'number','min="0" max="23"'))}${label('Minutes',input('config.interval.m',config.interval?.m||0,'number','min="0" max="59"'))}${label('Seconds',input('config.interval.s',config.interval?.s||0,'number','min="0" max="59"'))}${label('Milliseconds',input('config.interval.ms',config.interval?.ms??300,'number','min="0" max="999"'))}</div>`;
 if(mode==='click')return `<section class="panel spaced"><h2>Click configuration</h2><div class="form-grid">${label('Target',choices('config.click.target',config.click?.target||'element',[{value:'element',label:'CSS selector'},{value:'smart',label:'Smart detection'},{value:'point',label:'Fixed coordinates'},{value:'cursor',label:'Follow cursor'}]))}${config.click?.target==='point'?'':label('CSS selector',input('config.click.selector',config.click?.selector||'','text','maxlength="1000"'))}${label('X coordinate',input('config.click.x',config.click?.x||0,'number','min="0"'))}${label('Y coordinate',input('config.click.y',config.click?.y||0,'number','min="0"'))}</div>${pointViewportHint(config.click)}<div class="divider"></div>${common}</section>`;
 if(mode==='key')return `<section class="panel spaced"><h2>Key configuration</h2><div class="form-grid">${label('Key',input('config.key',config.key||'c','text','maxlength="24"'))}${label('Physical key code',input('config.code',config.code||'KeyC','text','maxlength="30"'))}${label('Action',choices('config.action',config.action||'tap',[{value:'tap',label:'Tap'},{value:'hold',label:'Hold down'}]))}</div><div class="divider"></div>${common}<div class="divider"></div><div class="check-group">${checkbox('config.secondary.enabled',!!config.secondary?.enabled,'Enable second priority key')}${label('Second key',input('config.secondary.key',config.secondary?.key||'d'))}${label('Second key code',input('config.secondary.code',config.secondary?.code||'KeyD'))}${label('Second interval seconds',input('config.secondary.interval.s',config.secondary?.interval?.s||0,'number','min="0" max="59"'))}${label('Second press count',input('config.secondary.count',config.secondary?.count||5,'number','min="1" max="1000"'))}</div></section>`;
 const scroll=config.scroll||{};
 return `<section class="panel spaced"><h2>Scroll configuration</h2><div class="form-grid">${label('Direction',choices('config.scroll.direction',scroll.direction||'down',['down','up','left','right']))}${label('Wheel steps',input('config.scroll.steps',scroll.steps||3,'number','min="1" max="30"'))}${label('Interval (ms)',input('config.scroll.intervalMs',scroll.intervalMs||1000,'number','min="10" max="3600000"'))}${label('Stop condition',choices('config.scroll.stop',scroll.stop||'never',[{value:'never',label:'Until stopped'},{value:'fixed',label:'Fixed scroll count'}]))}${label('Scroll count',input('config.scroll.cycles',scroll.cycles||100,'number','min="1" max="1000000"'))}</div><div class="check-group spaced">${checkbox('config.scroll.smoothRandom',!!scroll.smoothRandom,'Smooth random movement')}</div></section>`;
}
function stepAttr(index){return `data-step="${index}"`;}
function stepInput(index,path,value,type='text',extra=''){return `<input ${stepAttr(index)} data-step-field="${escape(path)}" type="${type}" value="${escape(value)}" ${extra}>`;}
function stepSelect(index,path,value,options){return `<select ${stepAttr(index)} data-step-field="${escape(path)}">${options.map(option=>{const item=typeof option==='string'?{value:option,label:option}:option;return `<option value="${escape(item.value)}" ${String(value)===String(item.value)?'selected':''}>${escape(item.label)}</option>`;}).join('')}</select>`;}
function stepCheck(index,path,value,text){return `<label class="check-label"><input type="checkbox" ${stepAttr(index)} data-step-field="${escape(path)}" ${value?'checked':''}><span>${text}</span></label>`;}
function conditionGroup(step,scope){
 const raw=scope==='condition'?(step.condition?[step.condition]:[]):step[scope]||[];
 if(raw.length===1&&['all','any'].includes(raw[0].type))return {mode:raw[0].type,items:raw[0].conditions||[]};
 return {mode:'all',items:raw};
}
function renderConditions(step,index,scope,title){
 const group=conditionGroup(step,scope);
 return `<section class="condition-section"><div class="condition-head"><h4>${title}</h4><select ${stepAttr(index)} data-condition-group="${scope}" aria-label="${title} combination"><option value="all" ${group.mode==='all'?'selected':''}>All conditions (AND)</option><option value="any" ${group.mode==='any'?'selected':''}>Any condition (OR)</option></select></div>${group.items.map((condition,ci)=>{
 const compound=['all','any'].includes(condition.type);
 const noTarget=['urlChanged','urlMatches'].includes(condition.type);
 const needsExpected=['textMatches','textContains','attributeMatches','urlMatches','scrollThreshold','domStable'].includes(condition.type);
 const attrs=`data-step="${index}" data-scope="${scope}" data-condition="${ci}"`;
 return `<div class="condition-row">${button('×','condition-remove',scope,'condition-remove',`${attrs} aria-label="Remove ${title.toLowerCase()} ${ci+1}"`)}${compound?`<p class="hint">Nested ${escape(condition.type.toUpperCase())} group. Edit it in Advanced condition JSON below.</p>`:`<div class="form-grid"><label>Condition<select ${attrs} data-condition-field="type">${Object.entries(conditionLabels).map(([value,text])=>`<option value="${value}" ${condition.type===value?'selected':''}>${text}</option>`).join('')}</select></label>${!noTarget?`<label>Target CSS selector<input ${attrs} data-condition-field="target" value="${escape(condition.target||'')}" maxlength="1000" placeholder="#confirmation"></label>`:''}${needsExpected?`<label>${condition.type==='domStable'?'Stable duration (ms)':condition.type==='scrollThreshold'?'Position (px)':condition.type==='urlMatches'?'URL glob pattern':'Expected value'}<input ${attrs} data-condition-field="expected" value="${escape(condition.expected??(condition.type==='domStable'?500:''))}" maxlength="1000" ${['scrollThreshold','domStable'].includes(condition.type)?'type="number" min="0"':'type="text"'}></label>`:''}${condition.type==='attributeMatches'?`<label>Attribute name<input ${attrs} data-condition-field="attribute" value="${escape(condition.attribute||'')}" maxlength="80" placeholder="aria-expanded"></label>`:''}${condition.type==='scrollThreshold'?`<label>Comparison<select ${attrs} data-condition-field="operator"><option value="gte" ${condition.operator==='gte'?'selected':''}>At least</option><option value="lte" ${condition.operator==='lte'?'selected':''}>At most</option><option value="eq" ${condition.operator==='eq'?'selected':''}>Exactly</option></select></label>`:''}</div>`}</div>`;
 }).join('')}<div class="button-row spaced">${button('+ Add condition','condition-add',scope,'small-button',stepAttr(index))}</div><details><summary class="details-summary">Advanced condition JSON</summary><textarea class="code-editor" ${stepAttr(index)} data-condition-json="${scope}" aria-label="${title} JSON">${escape(JSON.stringify(scope==='condition'?step.condition||null:step[scope]||[],null,2))}</textarea><p class="hint">Only supported condition types are accepted. Arbitrary scripts are never executed.</p></details></section>`;
}
function renderStep(step,index){
 const type=step.type,click=step.click||{},smart=click.smart||{};
 let fields=`<div class="form-grid">${label('Action',stepSelect(index,'type',type,Object.entries(actionLabels).map(([value,text])=>({value,label:text}))))}`;
 if(type==='click')fields+=label('Target method',stepSelect(index,'click.target',click.target||'element',[{value:'element',label:'CSS selector'},{value:'smart',label:'Smart detect'},{value:'point',label:'Fixed coordinates'}]))+
 (click.target==='point'?label('X',stepInput(index,'click.x',click.x||0,'number','min="0"'))+label('Y',stepInput(index,'click.y',click.y||0,'number','min="0"')):click.target==='smart'?label('Find by',stepSelect(index,'click.smart.by',smart.by||'text',[{value:'text',label:'Button text'},{value:'selector',label:'CSS selector'}]))+(smart.by==='selector'?label('CSS selector',stepInput(index,'click.selector',click.selector||'','text','maxlength="1000"')):label('Button text',stepInput(index,'click.smart.text',smart.text||'Continue','text','maxlength="200"'))+label('Text match',stepSelect(index,'click.smart.match',smart.match||'exact',[{value:'exact',label:'Exact'},{value:'contains',label:'Contains'}])))+label('Detection timeout (ms)',stepInput(index,'click.smart.timeoutMs',smart.timeoutMs||10000,'number','min="10" max="600000"')):label('Target CSS selector',stepInput(index,'click.selector',click.selector||'','text','maxlength="1000" placeholder="#continue"')))+label('Mouse button',stepSelect(index,'click.button',click.button||'left',['left','middle','right']));
 if(type==='key')fields+=label('Key',stepInput(index,'key',step.key||'c','text','maxlength="24"'))+label('Physical code',stepInput(index,'code',step.code||'KeyC','text','maxlength="30"'))+`<div class="wide button-row">${stepCheck(index,'modifiers.ctrl',step.modifiers?.ctrl,'Ctrl')}${stepCheck(index,'modifiers.alt',step.modifiers?.alt,'Alt')}${stepCheck(index,'modifiers.shift',step.modifiers?.shift,'Shift')}</div>`;
 if(type==='text')fields+=label('Target CSS selector (empty = focused field)',stepInput(index,'click.selector',click.selector||'','text','maxlength="1000"'))+`<label class="wide">Text to enter<textarea ${stepAttr(index)} data-step-field="text" maxlength="10000" rows="3">${escape(step.text||'')}</textarea><small>Use explicitly supplied, non-sensitive test data.</small></label><div class="wide">${stepCheck(index,'replace',step.replace!==false,'Replace existing field text')}</div>`;
 if(type==='scroll')fields+=label('Container CSS selector (empty = page)',stepInput(index,'scroll.selector',step.scroll?.selector||'','text','maxlength="1000"'))+label('X position (px)',stepInput(index,'scroll.x',step.scroll?.x||0,'number','min="0" max="10000000"'))+label('Y position (px)',stepInput(index,'scroll.y',step.scroll?.y||0,'number','min="0" max="10000000"'));
 if(type==='wait')fields+=label('Wait duration (ms)',stepInput(index,'waitMs',step.waitMs||1000,'number','min="10" max="3600000"'));
 if(type==='checkpoint')fields+=`<p class="hint wide">Capture the selected tab only when this workflow and global screenshot settings both allow it. Sensitive-page checks still apply.</p>`;
 if(type==='click')fields+=pointViewportHint(click);
 fields+='</div>';
 return `<article class="step-card" data-step-card="${index}"><div class="step-header"><span class="step-index">${index+1}</span><label><span class="sr-only">Step ${index+1} name</span>${stepInput(index,'name',step.name||actionLabels[type]||'Step','text','maxlength="100" aria-label="Step '+(index+1)+' name"')}</label>${stepCheck(index,'enabled',step.enabled!==false,'Enabled')}${button('↑','step-up','','',`${stepAttr(index)} aria-label="Move step ${index+1} up" ${index===0?'disabled':''}`)}${button('↓','step-down','','',`${stepAttr(index)} aria-label="Move step ${index+1} down" ${index===state.draft.config.sequence.steps.length-1?'disabled':''}`)}${button('×','step-remove','','',`${stepAttr(index)} aria-label="Remove step ${index+1}"`)}</div>${fields}${type==='condition'?renderConditions(step,index,'condition','Wait until'):''}${renderConditions(step,index,'preconditions','Before action')}${renderConditions(step,index,'postconditions','Expected result')}<details class="step-options"><summary>Timeout, recovery and checkpoints</summary><div class="form-grid">${label('Verification timeout (ms)',stepInput(index,'timeoutMs',step.timeoutMs??10000,'number','min="10" max="600000"'))}${label('Check every (ms)',stepInput(index,'pollMs',step.pollMs??250,'number','min="10" max="5000"'))}${label('On failure',stepSelect(index,'onFailure',step.onFailure||'pause',[{value:'pause',label:'Pause workflow'},{value:'stop',label:'Stop workflow'},{value:'retry',label:'Retry eligible step'},{value:'skip',label:'Skip step'},{value:'intervene',label:'Request intervention'}]))}${label('Retry limit',stepInput(index,'retryCount',step.retryCount||0,'number','min="0" max="10"'))}${label('Retry delay (ms)',stepInput(index,'retryDelayMs',step.retryDelayMs??500,'number','min="10" max="60000"'))}${label('Checkpoint',stepSelect(index,'checkpoint',step.checkpoint||'none',['none','before','after','onFailure','both'].map(value=>({value,label:{none:'None',before:'Before step',after:'After step',onFailure:'On failure',both:'Before and after'}[value]}))))}${label('Delay after action (ms)',stepInput(index,'afterMs',step.afterMs??300,'number','min="0" max="600000"'))}${label('Action repeat count',stepInput(index,'count',step.count||1,'number','min="1" max="1000"'))}</div><div class="check-group spaced">${stepCheck(index,'sensitiveAction',!!step.sensitiveAction,'This action can change sensitive account, payment or other important data')}${stepCheck(index,'allowRetry',!!step.allowRetry,'This step is safe to retry automatically after an uncertain result')}</div><p class="hint">Sensitive actions are never automatically retried. Pause is the default when the outcome is uncertain.</p></details></article>`;
}
function renderRun(){
 const run=activeRun();
 return `<button type="button" class="back-button" data-action="navigate" data-id="history">← Run history</button>`+heading('RUN DETAILS',run?.workflowName||'Workflow run','Inspect verification, timing, recovery decisions and local checkpoints.',button('Export report','diagnostics-export',state.selectedRun||'')+button('Delete run','history-delete',state.selectedRun||'','danger'))+renderDebugger(run);
}
function controls(run){
 if(!run)return '';
 const active=state.data.active.find(item=>idOf(item.workflowRun||item.run)===idOf(run)),live=!!active,paused=phase(run)==='PAUSED';
 const currentStep=stepList(run)[active?.state?.seqStepIndex];
 const canReview=live&&paused&&(active.config?.mode||active.state?.mode)==='sequence'&&phase(currentStep)==='FAILED';
 return `<div class="run-controls">${button('Pause','run-control','pause','',`data-control="pause" ${!live||paused?'disabled':''}`)}${button('Resume','run-control','resume','primary',`data-control="resume" ${!live||!paused?'disabled':''}`)}${button('Stop','run-control','stop','danger',`data-control="stop" ${!live?'disabled':''}`)}${button('Retry step','run-control','retry','',`data-control="retry" ${!canReview?'disabled':''}`)}${button('Skip step','run-control','skip','',`data-control="skip" ${!canReview?'disabled':''}`)}${button('Manual checkpoint','manual-checkpoint',idOf(run),'',`${!live?'disabled':''}`)}</div>`;
}
function selectedRunStep(run){const list=stepList(run);return list.find(item=>item.id===state.selectedStep)||list.find(item=>['RUNNING','WAITING','PAUSED','FAILED'].includes(phase(item)))||list[0]||null;}
function renderDebugger(run){
 if(!run)return empty('No run selected','Save and run this workflow to inspect its execution timeline.','', '');
 const steps=stepList(run),selected=selectedRunStep(run);state.selectedStep=selected?.id||null;
 const error=selected?.error;const recovery=selected?.recovery||run.recovery;
 return `<div class="run-summary">${status(phase(run))}<small>Tab #${escape(run.tabId)} · Started ${date(run.startedAt)} · ${duration(run.duration??run.durationMs??((run.endedAt||Date.now())-run.startedAt))}</small></div>${controls(run)}${run.stopReason?`<p class="hint">${escape(run.stopReason)}</p>`:''}<div class="diagnostics-grid"><section class="panel"><div class="panel-heading"><h2>Execution timeline</h2><small>${steps.length} steps</small></div><div class="timeline">${steps.map((item,index)=>`<button type="button" class="timeline-step ${item.id===selected?.id?'active':''}" data-action="timeline-select" data-id="${escape(item.id)}"><span class="step-index">${index+1}</span><span class="timeline-copy"><strong>${escape(item.name||actionLabels[item.type]||'Step '+(index+1))}</strong>${status(phase(item))}<small style="display:block;margin-top:6px">${duration(item.duration??item.durationMs)} · ${Number(item.retryCount||0)} retries</small></span></button>`).join('')||'<p>No step details were retained for this run.</p>'}</div></section><section class="panel"><h2>${escape(selected?.name||'Step details')}</h2>${error?`<div class="error-card"><strong>${escape(typeof error==='string'?error:error.message||error.reason||'The step could not be completed.')}</strong>${error.suggestion?`<p>${escape(error.suggestion)}</p>`:''}</div>`:''}${selected?`<dl class="data-list"><dt>Status</dt><dd>${status(phase(selected))}</dd><dt>Action</dt><dd>${escape(actionLabels[selected.type]||selected.type)}</dd><dt>Duration</dt><dd>${duration(selected.duration??selected.durationMs)}</dd><dt>Retries</dt><dd>${Number(selected.retryCount||0)}</dd><dt>Outcome</dt><dd>${phase(selected)==='PASSED'?'Configured verification succeeded.':phase(selected)==='UNVERIFIED'?'Input was dispatched; no successful outcome was verified.':phase(selected)==='SKIPPED'?'This step was skipped explicitly or by its configured policy.':'See the verification results below.'}</dd></dl><div class="detail-section"><h3>Verification</h3>${renderVerification(selected.verification)}</div>${selected.error?.code?`<div class="detail-section"><h3>Diagnostic code</h3><code>${escape(selected.error.code)}</code></div>`:''}`:'<p>No step has been selected.</p>'}</section><aside class="diagnostics-side"><section class="panel"><h2>Recovery suggestions</h2>${renderRecovery(run,selected,recovery)}</section><section class="panel"><div class="panel-heading"><h2>Checkpoints</h2>${button('View all','show-screenshots',idOf(run),'small-button')}</div>${renderCheckpointList(run,selected)}</section></aside></div>`;
}
function renderVerification(verification){
 const entries=Array.isArray(verification)?verification:[...(verification?.pre||[]).map(item=>({...item,stage:'Before'})),...(verification?.post||[]).map(item=>({...item,stage:'After'})),...(verification?.condition?[verification.condition]:[])];
 if(!entries.length)return '<p class="hint">No verification result recorded. An executed action is not automatically a verified success.</p>';
 return `<ul class="verification-list">${entries.map(item=>`<li>${status(item.passed===true?'PASSED':item.passed===false?'FAILED':item.status||'WAITING')} ${escape(item.stage||'Condition')} · ${escape(item.reason||item.message||item.code||'Condition evaluated')}</li>`).join('')}</ul>`;
}
function renderRecovery(run,step,recovery){
 const candidates=recovery?.candidates||[];
 if(!candidates.length)return `<p>${escape(recovery?.reason||'When a target changes, a compatible saved fingerprint can suggest replacements. No replacement is clicked or saved automatically.')}</p>${recovery?.decisions?.length?renderRecoveryDecisions(recovery.decisions):''}`;
 const live=state.data.active.some(item=>idOf(item.workflowRun||item.run)===idOf(run));
 const canRevert=(run.recoveryHistory||[]).some(item=>item.action==='replace'&&!item.reverted);
 return `<p>${escape(recovery.reason||'The original target is unavailable. Review these proposals before continuing.')}</p>${recovery.ambiguous?'<div class="step-warning">Several candidates are plausible. Scores are similarity estimates, not verified outcomes.</div>':''}${candidates.map((candidate,index)=>{const id=candidate.id||candidate.candidateId||String(index);return `<article class="candidate"><div class="candidate-heading"><strong>${escape(candidate.name||candidate.label||candidate.fingerprint?.name||candidate.selector||'Suggested element')}</strong><span class="candidate-score">${Math.round(Number(candidate.score??candidate.confidence)||0)}%</span></div><ul>${(candidate.reasons||[]).map(reason=>`<li>${escape(reason)}</li>`).join('')}</ul><div class="button-row">${button('Highlight','recovery-preview',id,'small-button',`${!live?'disabled':''}`)}${button('Try Once','recovery-try',id,'small-button',`${!live?'disabled':''}`)}${button('Replace Target','recovery-replace',id,'primary small-button',`${!live?'disabled':''}`)}</div></article>`;}).join('')}<div class="button-row spaced">${button('Ignore suggestion','recovery-ignore','','small-button',`${!live?'disabled':''}`)}${button('Restore original target','recovery-revert','','small-button',`${!canRevert?'disabled':''}`)}</div>${renderRecoveryDecisions(recovery.decisions||run.recoveryHistory||[])}`;
}
function renderRecoveryDecisions(decisions){return decisions.length?`<div class="detail-section"><h3>Recovery history</h3><ol class="recovery-history">${decisions.slice(-8).map(item=>`<li>${date(item.timestamp||item.at)} · ${escape(item.decision||item.action||'Decision')} · ${escape(item.outcome||'Recorded')}</li>`).join('')}</ol></div>`:'';}
function checkpointsOf(run){
 const all=[...(run?.checkpoints||[]),...stepList(run).flatMap(step=>step.screenshots||step.checkpoints||[])];
 const map=new Map();for(const item of all){if(typeof item==='string')map.set(item,{id:item,status:'available'});else if(item?.id)map.set(item.id,item);}
 return [...map.values()];
}
function renderCheckpointList(run,step){
 const checkpoints=checkpointsOf(run).filter(item=>!step||!item.stepId||item.stepId===step.id).slice(-3);
 return checkpoints.length?checkpoints.map(item=>`<div class="detail-section"><h3>${escape(item.phase||'Checkpoint')}</h3>${status(item.status||'available')}<p>${date(item.createdAt||item.timestamp)}</p><div class="button-row">${button('View','checkpoint-view',item.id,'small-button')}${button('Delete','checkpoint-delete',item.id,'quiet small-button')}</div></div>`).join(''):'<p class="zero-margin">No checkpoint for this step. Capture must be enabled explicitly.</p>';
}
function renderScreenshots(run){
 if(!run)return empty('No run selected','Run the workflow to see its checkpoint statuses.','', '');
 const checkpoints=checkpointsOf(run),available=checkpoints.filter(item=>['captured','available'].includes(item.status));
 return `<section class="panel" style="margin-bottom:20px"><div class="panel-heading"><h2>Screenshot checkpoints</h2><div class="button-row">${button('Compare images','checkpoint-compare',idOf(run),'',`${available.length<2?'disabled':''}`)}${button('Manual checkpoint','manual-checkpoint',idOf(run),'',`${!state.data.active.some(item=>idOf(item.workflowRun||item.run)===idOf(run))?'disabled':''}`)}</div></div><p class="zero-margin">Images stay in this browser. Visual changes alone are not proof that a step succeeded.</p></section>${checkpoints.length?`<div class="screenshots-grid">${checkpoints.map(item=>`<article class="checkpoint-card"><h3>${escape(item.phase||'Checkpoint')}</h3>${status(item.status||'available')}<p>Step ${escape(item.stepId||'—')}<br>${date(item.createdAt||item.timestamp)}${item.reason?'<br>'+escape(item.reason):''}</p><div class="button-row">${button('View image','checkpoint-view',item.id,'small-button')}${button('Delete','checkpoint-delete',item.id,'quiet small-button')}</div></article>`).join('')}</div>`:empty('No screenshots retained','Enable screenshot capability in Settings and opt in for the workflow, then choose checkpoint phases on its steps.','settings','Screenshot settings')}`;
}
function renderDiagnostics(run){
 if(!run)return empty('No diagnostic report yet','Run this workflow to collect timing, outcomes and diagnostic details.','', '');
 return `<div class="panel"><div class="panel-heading"><h2>Diagnostic report</h2>${button('Export JSON','diagnostics-export',idOf(run),'primary')}</div><p>Reports contain execution metadata and explanations. Recorded field contents and screenshots are not embedded in the report.</p><dl class="data-list"><dt>Run ID</dt><dd class="mono">${escape(idOf(run))}</dd><dt>Workflow</dt><dd>${escape(run.workflowName)}</dd><dt>Tab</dt><dd>#${escape(run.tabId)}</dd><dt>Started</dt><dd>${date(run.startedAt)}</dd><dt>Finished</dt><dd>${run.endedAt?date(run.endedAt):'Not finished'}</dd><dt>Reason</dt><dd>${escape(run.stopReason||run.errorSummary||'—')}</dd></dl><div class="detail-section"><h3>Recovery decisions</h3>${renderRecoveryDecisions(run.recoveryHistory||[])||'<p>No target replacements were recorded.</p>'}</div></div>`;
}
function setPath(object,path,value){
 const keys=path.split('.');if(keys.some(key=>['__proto__','prototype','constructor'].includes(key)))throw new Error('Invalid field path.');let node=object;
 keys.slice(0,-1).forEach(key=>{if(!node[key]||typeof node[key]!=='object')node[key]={};node=node[key];});node[keys.at(-1)]=value;
}
function formValue(el){if(el.type==='checkbox')return el.checked;if(el.type==='number')return el.dataset.valueScale==='1000'?Math.round(Number(el.value)*1000):Number(el.value);return el.value;}
function markDirty(){state.dirty=true;const run=$('#workflowRun');if(run)run.disabled=true;}
function invalidatePointCapture(click,el){
 click.pointViewport=null;click.pickedTabId=null;click.fingerprint=null;
 if(click.target==='point')click.label='';
 (el.closest('.step-card')||el.closest('.panel'))?.querySelectorAll('.point-viewport-hint').forEach(hint=>hint.remove());
}
function updateDraftField(el){
 if(!state.draft)return;
 const name=el.name;
 if(name?.startsWith('workflow.'))setPath(state.draft,name.slice(9),formValue(el));
 else if(name?.startsWith('config.')){
  setPath(state.draft,name,formValue(el));
  if(['config.click.x','config.click.y','config.click.target','config.click.selector'].includes(name)){
   invalidatePointCapture(state.draft.config.click,el);
  }
 }
 else if(el.dataset.stepField){
  const step=state.draft.config.sequence.steps[Number(el.dataset.step)];
  setPath(step,el.dataset.stepField,formValue(el));
  if(['click.x','click.y','click.target','click.selector'].includes(el.dataset.stepField)){
   invalidatePointCapture(step.click,el);step.fingerprint=null;
  }
 }
 else return;
 markDirty();
}
function storeConditionGroup(step,scope,mode,items){
 if(scope==='condition')step.condition=items.length===1&&mode==='all'?items[0]:items.length?{type:mode,conditions:items}:null;
 else step[scope]=mode==='any'&&items.length?[{type:'any',conditions:items}]:items;
}
function updateCondition(el){
 const step=state.draft.config.sequence.steps[Number(el.dataset.step)];if(!step)return;
 const scope=el.dataset.scope||el.dataset.conditionGroup||el.dataset.conditionJson;
 const group=conditionGroup(step,scope);
 if(el.dataset.conditionJson){
  const parsed=JSON.parse(el.value);
  if(scope==='condition')step.condition=parsed===null?null:schema.normalizeCondition(parsed,{strict:true});
  else {if(!Array.isArray(parsed))throw new Error('Enter a JSON array of supported conditions.');step[scope]=parsed.map(item=>schema.normalizeCondition(item,{strict:true}));}
 }else if(el.dataset.conditionGroup)storeConditionGroup(step,scope,el.value,group.items);
 else {const item=group.items[Number(el.dataset.condition)];if(!item)return;let value=formValue(el);if(el.dataset.conditionField==='expected'&&['scrollThreshold','domStable'].includes(item.type))value=Number(value);item[el.dataset.conditionField]=value;storeConditionGroup(step,scope,group.mode,group.items);}
 markDirty();
}
async function saveDraft(){
 if(!state.draft)return;
 state.draft.updatedAt=Date.now();state.draft.config.workflow={...state.draft.config.workflow,id:state.draft.id,name:state.draft.name};
 if(state.editingTemplate){
  const previous=availableTemplates().find(item=>item.id===state.editingTemplate)||{};
  const template={...previous,id:state.editingTemplate,name:state.draft.name,description:state.draft.description,config:state.draft.config,category:previous.category||'Advanced Workflows',complexity:previous.complexity||'Custom'};
  await request('TEMPLATE_SAVE',{template:schema.normalizeTemplate(template)});state.dirty=false;await refresh();announce('Template saved. It will not run until used as a workflow.');return;
 }
 const result=await request('WORKFLOW_SAVE',{workflow:state.draft});
 state.draft=clone(result.workflow||state.draft);state.dirty=false;await refresh();announce('Workflow saved. Choose Run when you are ready.');
}
async function openRun(id){
 if(!id)throw new Error('Choose a run first.');
 const result=await request('HISTORY_GET',{id});
 if(result.run){state.runDetails.set(id,result.run);const existing=state.data.runs.findIndex(item=>idOf(item)===id);if(existing>=0)state.data.runs[existing]=result.run;else state.data.runs.unshift(result.run);}
 state.selectedRun=id;state.selectedStep=null;state.view='run';render();
}
async function runWorkflow(id){
 if(state.dirty&&state.draft?.id===id)throw new Error('Save your changes before starting a run.');
 const workflow=state.data.workflows.find(item=>item.id===id)||state.draft;
 if(!workflow)throw new Error('Workflow unavailable.');
 if(workflow.config?.workflow?.templateId==='recorder-to-workflow'&&!workflow.config.sequence.steps.length){
  const chosen=tabId();const result=await request('RECORD_START',{tabId:chosen});
  announce('Recording started in tab #'+chosen+'. Use the on-page Stop recording button, then import the tab’s sequence to review it.');
  if(result.recording?.active)openDialog('Recording is active',`<p>Interact with the selected webpage. Use its on-page recording bar to stop and save.</p><p>Return here after stopping to convert the captured sequence into a workflow.</p><div class="dialog-actions">${button('Import recorded sequence','recording-import','','primary')}${button('Stop recording','recording-stop','','danger')}</div>`,'ACTION RECORDER');
  return;
 }
 const ids=workflow.config?.workflow?.templateId==='multi-tab'&&workflow.config.workflow.tabIds?.length?workflow.config.workflow.tabIds:[tabId()];
 const confirmed=await confirmAction(ids.length>1?'Run in '+ids.length+' tabs?':'Run workflow?',`Start “${workflow.name}” in ${ids.map(value=>'tab #'+value).join(', ')}? Actions have real effects on the selected webpage${ids.length>1?'s':''}.`,'Run workflow');
 if(!confirmed)return;
 let last;
 for(const chosen of ids)last=await request('WORKFLOW_RUN',{id,tabId:chosen});
 const run=last.run||last.state?.workflowRun||last.workflowRun;
 state.selectedRun=idOf(run)||last.state?.runId||last.runId||null;state.selectedStep=null;
 await refresh({renderNow:false});
 if(!state.selectedRun){const current=state.data.active.find(item=>(item.workflowRun||item.run)?.workflowId===id);state.selectedRun=idOf(current?.workflowRun||current?.run)||idOf(state.data.runs.find(item=>item.workflowId===id))||null;}
 if(state.selectedRun){state.view='run';render();}else {render();announce('Automation started in '+ids.map(value=>'tab #'+value).join(', ')+'.');}
}
function openTemplatePreview(id){
 const item=availableTemplates().find(template=>template.id===id);if(!item)throw new Error('Template unavailable.');
 state.dialog={kind:'template-preview',id};
 openDialog(item.name,`<p>${escape(item.description)}</p><dl class="data-list"><dt>Category</dt><dd>${escape(item.category)}</dd><dt>Setup</dt><dd>${escape(item.complexity||'Simple')}</dd><dt>Capabilities</dt><dd>${escape((item.capabilities||[]).map(capabilityName).join(', ')||'Tab automation')}</dd></dl><div class="divider"></div><h3>Configuration</h3>${item.fields?.length?`<ol class="template-preview-list">${item.fields.map(field=>`<li>${escape(field.label||field.name)}${field.required?' · required':''}</li>`).join('')}</ol>`:`<p>This custom template creates an editable workflow copy.</p><ol class="template-preview-list">${(item.config?.sequence?.steps||[]).map(step=>`<li>${escape(step.name||actionLabels[step.type]||step.type)}</li>`).join('')}</ol>`}<p class="hint spaced">Preview does not execute actions. You will configure and save before running.</p><div class="dialog-actions">${button('Close','dialog-close')}${button('Use Template','template-use',item.id,'primary')}</div>`,'TEMPLATE PREVIEW');
}
function wizardField(field,values){
 const value=values[field.name]??field.defaultValue??'';const required=field.required?'required':'';
 const extras=[required,field.min!=null?`min="${escape(field.min)}"`:'',field.max!=null?`max="${escape(field.max)}"`:'',field.type==='number'?'step="1"':''].filter(Boolean).join(' ');
 if(field.type==='checkbox')return checkbox(field.name,!!value,escape(field.label||field.name),escape(field.hint||''));
 const control=field.type==='select'?choices(field.name,value,field.options||[],extras):field.type==='textarea'?`<textarea name="${escape(field.name)}" ${required} rows="3" maxlength="10000">${escape(value)}</textarea>`:input(field.name,value,field.type==='number'?'number':'text',extras+(field.type==='number'?'':' maxlength="1000"'));
 return label(escape(field.label||field.name),control,escape(field.hint||''));
}
function startTemplateWizard(id){
 const item=availableTemplates().find(template=>template.id===id);if(!item)throw new Error('Template unavailable.');
 if(!item.readOnly){
  state.draft=newWorkflow(clone(item.config),item.name);state.draft.description=item.description||'';state.dirty=true;state.editingTemplate=null;state.templateKind='workflow';state.multiTabIds=[];state.view='workflow';state.detail='builder';closeDialog();render();return;
 }
 const values={};for(const field of item.fields||[])values[field.name]=field.defaultValue??'';
 state.dialog={kind:'wizard',id,values,preview:null};renderWizard();
}
function renderWizard(){
 const model=state.dialog,item=availableTemplates().find(template=>template.id===model.id);if(!item)throw new Error('Template unavailable.');
 if(!model.preview){
  openDialog(item.name,`<div class="template-progress"><span class="active"></span><span></span><span></span></div><p class="dialog-step-label">1 · Configure your template</p><p>${escape(item.description)}</p><form id="templateWizard"><div class="form-grid">${(item.fields||[]).map(field=>`<div class="${field.type==='textarea'?'wide':''}">${wizardField(field,model.values)}</div>`).join('')}${label('Workflow name',input('workflowName',model.values.workflowName||item.name,'text','id="wizardWorkflowName" maxlength="80" required'))}${checkbox('watchdogEnabled',model.values.watchdogEnabled!==false,'Enable Smart Watchdog')}${checkbox('screenshotsOptIn',!!model.values.screenshotsOptIn,'Allow optional screenshot checkpoints')}</div><div class="privacy-note">Screenshots can contain visible page information. They require global screenshot capability in Settings as well as workflow consent. New templates are never executed automatically.</div><div class="dialog-actions"><button type="button" data-action="dialog-close">Cancel</button><button type="submit" class="primary" id="wizardPreview">Preview workflow</button></div></form>`,'USE TEMPLATE');
 }else{
  const config=model.preview.config,steps=config.sequence?.steps||[];
  openDialog(item.name,`<div class="template-progress"><span class="active"></span><span class="active"></span><span></span></div><p class="dialog-step-label">2 · Review before saving</p><h3>${escape(model.values.workflowName||item.name)}</h3><p>Mode: ${escape(config.mode)} · ${steps.length} configured steps · Watchdog ${model.values.watchdogEnabled===false?'off':'on'}</p>${model.preview.kind==='multi-tab'?`<p>Target tab IDs: ${escape((model.preview.tabIds||[]).join(', '))}. Each task runs independently.</p>`:model.preview.kind==='recorder'?'<p>This template uses the existing Action Recorder. Start recording explicitly after saving, then import the captured sequence.</p>':''}<ol class="template-preview-list">${steps.map(step=>`<li>${escape(step.name||actionLabels[step.type]||step.type)}${step.postconditions?.length?' · outcome verification':''}${step.type==='condition'?' · condition-based wait':''}</li>`).join('')||`<li>${escape(actionLabels[config.mode]||config.mode)} configuration</li>`}</ol><details class="spaced"><summary class="details-summary">Review configuration JSON</summary><pre class="preview-config">${escape(JSON.stringify(config,null,2))}</pre></details><p class="hint">Saving creates an editable workflow. It will not start an automation.</p><div class="dialog-actions"><button type="button" data-action="wizard-back">Back to configuration</button><button type="button" class="primary" id="wizardSave">Save workflow</button></div>`,'USE TEMPLATE');
 }
}
async function buildWizard(form){
 const model=state.dialog,item=availableTemplates().find(template=>template.id===model.id);const values={};
 for(const field of item.fields||[]){const el=form.elements.namedItem(field.name);values[field.name]=el?.type==='checkbox'?el.checked:field.type==='number'?Number(el.value):el?.value||'';}
 values.workflowName=form.elements.workflowName.value.trim();values.watchdogEnabled=form.elements.watchdogEnabled.checked;values.screenshotsOptIn=form.elements.screenshotsOptIn.checked;
 model.values=values;const result=await request('TEMPLATE_BUILD',{id:model.id,values});
 const built=result.config?result:result.result||result.build||result;
 if(!built.config)throw new Error('The template did not return a valid configuration.');
 built.config.workflow={...built.config.workflow,name:values.workflowName,watchdogEnabled:values.watchdogEnabled,screenshotsOptIn:values.screenshotsOptIn};
 model.preview=built;renderWizard();
}
async function saveWizard(){
 const model=state.dialog,item=availableTemplates().find(template=>template.id===model.id);
 const workflow=newWorkflow(model.preview.config,model.values.workflowName||item.name);workflow.description=item.description;
 const result=await request('WORKFLOW_SAVE',{workflow});state.draft=clone(result.workflow||workflow);state.dirty=false;state.editingTemplate=null;state.templateKind=model.preview.kind||'workflow';state.multiTabIds=model.preview.tabIds||[];state.view='workflow';state.detail='builder';state.selectedRun=null;closeDialog();await refresh();announce('Workflow created. Review it here, then choose Run in selected tab.');
}
function metadataDialog(title,initial,action,id=''){
 state.dialog={kind:'metadata',action,id};
 openDialog(title,`<form id="metadataForm"><div class="form-grid">${label('Name',input('name',initial.name||'','text','maxlength="80" required'))}<label class="wide">Description<textarea name="description" maxlength="500" rows="3">${escape(initial.description||'')}</textarea></label>${label('Category',choices('category',initial.category||'Advanced Workflows',globalThis.AutoTabTemplates?.categories||['Advanced Workflows']))}</div><div class="dialog-actions"><button type="button" data-action="dialog-close">Cancel</button><button type="submit" class="primary">Save</button></div></form>`);
}
async function saveMetadata(form){
 const model=state.dialog,name=form.elements.name.value.trim(),description=form.elements.description.value.trim(),category=form.elements.category.value;
 if(model.action==='workflow-template')await request('WORKFLOW_SAVE_AS_TEMPLATE',{id:model.id,name,description,category});
 else if(model.action==='draft-template'){
  await request('TEMPLATE_SAVE',{template:{id:uid('template'),name,description,category,complexity:'Custom',config:clone(state.draft.config)}});
 }else if(model.action==='template-duplicate'){
  const original=availableTemplates().find(item=>item.id===model.id);
  await request('TEMPLATE_SAVE',{template:{schemaVersion:1,id:uid('template'),name,description,category,complexity:original.complexity,config:clone(original.config)}});
 }
 closeDialog();await refresh();announce('Template saved in My Templates.');
}
function downloadJSON(value,name){
 const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name.replace(/[^a-zA-Z0-9_.-]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function controlRun(action,candidateId){
 const run=activeRun();if(!run)throw new Error('Choose a live workflow run first.');
 let confirmed=false;
 if(['tryOnce','replace','retry','skip','revert'].includes(action)){
  confirmed=await confirmAction(({tryOnce:'Try this replacement once?',replace:'Replace this target?',retry:'Retry this step?',skip:'Skip this step?',revert:'Restore original target?'})[action],({tryOnce:'The proposed element will receive a real action. Review the page and candidate before continuing.',replace:'Approve this proposed target. The workflow remains paused until you choose Resume. You can restore the original target later.',retry:'This may repeat an action that already reached the webpage. Continue only when repeating it is appropriate.',skip:'The selected step will be skipped. Its intended result may not have happened.',revert:'Restore the target captured before the approved replacement.'})[action],({tryOnce:'Try Once',replace:'Replace Target',retry:'Retry step',skip:'Skip step',revert:'Restore original'})[action]);
  if(!confirmed)return;
 }
 await request('WORKFLOW_CONTROL',{tabId:run.tabId,runId:idOf(run),action,...(candidateId?{candidateId}:{}),...(confirmed?{confirmed:true}:{})});await refresh();
}
async function getImage(id){
 if(state.images.has(id))return state.images.get(id);
 const result=await request('CHECKPOINT_GET',{id});const checkpoint=result.checkpoint||result;
 const dataUrl=result.dataUrl||checkpoint.dataUrl||result.image?.dataUrl;
 if(!dataUrl)throw new Error(checkpoint.reason||result.reason||'This checkpoint does not contain an available image.');
 const value={checkpoint,dataUrl};state.images.set(id,value);while(state.images.size>4)state.images.delete(state.images.keys().next().value);return value;
}
async function viewCheckpoint(id){
 const image=await getImage(id),item=image.checkpoint;
 state.dialog={kind:'checkpoint',id};
 openDialog('Checkpoint image',`<p>${escape(item.workflowName||activeRun()?.workflowName||'Workflow')} · ${escape(item.phase||'Checkpoint')} · Tab #${escape(item.tabId??'—')} · ${date(item.createdAt||item.timestamp)}</p><div class="compare-stage"><img src="${escape(image.dataUrl)}" alt="Local screenshot checkpoint"></div><p class="compare-note">A screenshot is diagnostic evidence, not proof that the configured outcome succeeded.</p><div class="dialog-actions">${button('Close','dialog-close')}${button('Delete screenshot','checkpoint-delete',id,'danger')}</div>`,'LOCAL CHECKPOINT');
}
async function compareCheckpoints(runId){
 const {run}=await request('HISTORY_GET',{id:runId});state.runDetails.set(runId,run);const items=checkpointsOf(run).filter(item=>['captured','available'].includes(String(item.status).toLowerCase()));
 if(items.length<2)throw new Error('Two available screenshot checkpoints are needed to compare images.');
 state.dialog={kind:'comparison',items,a:items[0].id,b:items[1].id,mode:'side-by-side'};
 openDialog('Compare checkpoints',`<div class="compare-controls"><label>Before<select id="compareA">${items.map(item=>`<option value="${escape(item.id)}">${escape(item.phase||'Checkpoint')} · ${date(item.createdAt)}</option>`).join('')}</select></label><label>After<select id="compareB">${items.map((item,index)=>`<option value="${escape(item.id)}" ${index===1?'selected':''}>${escape(item.phase||'Checkpoint')} · ${date(item.createdAt)}</option>`).join('')}</select></label><label>View<select id="compareMode"><option value="side-by-side">Side by side</option><option value="before">Before</option><option value="after">After</option><option value="overlay">Overlay</option><option value="difference">Visual difference</option></select></label></div><div id="compareStage" class="compare-stage"><p>Loading local images…</p></div><p class="compare-note">Pixel changes alone do not verify an action. Different viewport sizes are scaled to a shared comparison area.</p><div class="dialog-actions">${button('Close','dialog-close')}</div>`,'SCREENSHOT COMPARISON');
 await renderComparison();
}
async function renderComparison(){
 const model=state.dialog;if(model?.kind!=='comparison')return;
 model.a=$('#compareA').value;model.b=$('#compareB').value;model.mode=$('#compareMode').value;
 const [a,b]=await Promise.all([getImage(model.a),getImage(model.b)]);if(state.dialog!==model)return;
 const stage=$('#compareStage');
 if(model.mode==='before'||model.mode==='after')stage.innerHTML=`<img src="${escape((model.mode==='before'?a:b).dataUrl)}" alt="${model.mode==='before'?'Before':'After'} checkpoint">`;
 else if(model.mode==='side-by-side')stage.innerHTML=`<div class="comparison-pair"><figure><figcaption>Before</figcaption><img src="${escape(a.dataUrl)}" alt="Before checkpoint"></figure><figure><figcaption>After</figcaption><img src="${escape(b.dataUrl)}" alt="After checkpoint"></figure></div>`;
 else if(model.mode==='overlay')stage.innerHTML=`<div class="comparison-overlay"><img src="${escape(a.dataUrl)}" alt="Before checkpoint"><img src="${escape(b.dataUrl)}" alt="After checkpoint at 50 percent opacity" style="opacity:.5"></div>`;
 else{
  stage.innerHTML='<canvas id="differenceCanvas" aria-label="Computed visual difference between screenshots"></canvas>';
  const load=src=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Could not decode a local screenshot.'));image.src=src;});
  const [first,second]=await Promise.all([load(a.dataUrl),load(b.dataUrl)]);if(state.dialog!==model)return;
  const width=Math.min(1920,Math.max(first.naturalWidth,second.naturalWidth)),height=Math.min(1080,Math.max(first.naturalHeight,second.naturalHeight));
  const canvas=$('#differenceCanvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(first,0,0,width,height);const before=context.getImageData(0,0,width,height);context.clearRect(0,0,width,height);context.drawImage(second,0,0,width,height);const after=context.getImageData(0,0,width,height);
  for(let i=0;i<before.data.length;i+=4){before.data[i]=Math.min(255,Math.abs(before.data[i]-after.data[i])*3);before.data[i+1]=Math.min(255,Math.abs(before.data[i+1]-after.data[i+1])*3);before.data[i+2]=Math.min(255,Math.abs(before.data[i+2]-after.data[i+2])*3);before.data[i+3]=255;}
  context.putImageData(before,0,0);
 }
}
async function importTemplateText(text){
 if(text.length>262144)throw new Error('Template JSON is too large. Maximum size is 256 KiB.');
 let data;try{data=JSON.parse(text);}catch(_){throw new Error('The file does not contain valid JSON.');}
 await request('TEMPLATE_IMPORT',{data});closeDialog();await refresh();announce('Template imported. Review it before creating a workflow.');
}
async function handleAction(action,id,element){
 switch(action){
  case 'navigate':navigate(id);return;
  case 'dialog-close':closeDialog();return;
  case 'confirm-cancel':{const model=state.dialog;closeDialog();model?.resolve?.(false);return;}
  case 'confirm-accept':{const model=state.dialog;closeDialog();model?.resolve?.(true);return;}
  case 'theme':applyTheme(id,true);if(state.view==='settings')render();return;
  case 'workflow-new':state.draft=newWorkflow();state.dirty=true;state.editingTemplate=null;state.templateKind='workflow';state.multiTabIds=[];state.view='workflow';state.detail='builder';state.selectedRun=null;render();return;
  case 'workflow-open':openWorkflow(id);return;
  case 'workflow-run':await runWorkflow(id);return;
  case 'workflow-delete':if(await confirmAction('Delete workflow?','This removes the saved workflow. Its existing run history is retained.','Delete workflow',true)){await request('WORKFLOW_DELETE',{id});await refresh();announce('Workflow deleted.');}return;
  case 'workflow-duplicate':await request('WORKFLOW_DUPLICATE',{id});await refresh();announce('Editable workflow copy created.');return;
  case 'workflow-template':{const item=state.data.workflows.find(workflow=>workflow.id===id);metadataDialog('Save as Template',{...item,name:(item?.name||'Workflow')+' template'},'workflow-template',id);return;}
  case 'draft-template':metadataDialog('Save as Template',state.draft,'draft-template');return;
  case 'workflow-from-tab':{const chosen=tabId(),result=await request('WORKFLOW_FROM_TAB',{tabId:chosen,name:'Imported tab workflow'});const workflow=result.workflow;if(!workflow)throw new Error('The selected tab did not return a workflow.');state.draft=clone(workflow);state.dirty=false;state.editingTemplate=null;state.templateKind='workflow';state.multiTabIds=[];state.view='workflow';state.detail='builder';await refresh();announce('Selected tab configuration imported.');return;}
  case 'step-add':{const list=state.draft.config.sequence.steps;if(list.length>=40)throw new Error('A workflow supports up to 40 steps.');const raw={id:uid('step'),name:actionLabels[id],type:id,click:{target:'element',selector:'',smart:{by:'text',text:'Continue'}},condition:id==='condition'?{type:'visible',target:'#target'}:null,scroll:{x:0,y:600,selector:''},afterMs:300,waitMs:1000};list.push(schema.normalizeStep(raw,list.length));markDirty();render();return;}
  case 'step-up':case 'step-down':case 'step-remove':{const list=state.draft.config.sequence.steps,index=Number(element.dataset.step);if(action==='step-remove')list.splice(index,1);else{const next=index+(action==='step-up'?-1:1);if(next>=0&&next<list.length)[list[index],list[next]]=[list[next],list[index]];}markDirty();render();return;}
  case 'condition-add':case 'condition-remove':{const index=Number(element.dataset.step),step=state.draft.config.sequence.steps[index],scope=element.dataset.scope||id,group=conditionGroup(step,scope);if(action==='condition-add')group.items.push({type:'visible',target:'#expected-result',expected:'',attribute:'',operator:'gte'});else group.items.splice(Number(element.dataset.condition),1);storeConditionGroup(step,scope,group.mode,group.items);markDirty();render();return;}
  case 'template-category':state.category=id;render();return;
  case 'template-preview':openTemplatePreview(id);return;
  case 'template-use':startTemplateWizard(id);return;
  case 'wizard-back':state.dialog.preview=null;renderWizard();return;
  case 'template-edit':{const template=availableTemplates().find(item=>item.id===id);if(template?.readOnly)throw new Error('Built-in templates are read-only. Use Template to create a copy.');state.draft=newWorkflow(clone(template.config),template.name);state.draft.description=template.description||'';state.editingTemplate=id;state.dirty=false;state.view='workflow';state.detail='builder';state.selectedRun=null;render();return;}
  case 'template-duplicate':{const template=availableTemplates().find(item=>item.id===id);metadataDialog('Duplicate template',{...template,name:template.name+' copy'},'template-duplicate',id);return;}
  case 'template-delete':if(await confirmAction('Delete template?','This removes the custom template. Saved workflows remain.','Delete template',true)){await request('TEMPLATE_DELETE',{id});await refresh();announce('Template deleted.');}return;
  case 'template-export':{const result=await request('TEMPLATE_EXPORT',{id});downloadJSON(result.data||result.template,'AutoTabClicker-template-'+id+'.json');return;}
  case 'template-import':state.dialog={kind:'import'};openDialog('Import workflow template',`<p>Choose a JSON template exported from AutoTabClicker, or paste its contents. Imported templates cannot contain executable scripts.</p><div class="button-row">${button('Choose JSON file','import-file')}</div><textarea id="templateImportText" class="code-editor import-area spaced" aria-label="Template JSON" maxlength="262144" placeholder="Paste exported template JSON…"></textarea><div class="dialog-actions">${button('Cancel','dialog-close')}${button('Import template','import-paste','','primary')}</div>`,'LOCAL JSON IMPORT');return;
  case 'import-file':$('#templateImportFile').click();return;
  case 'import-paste':await importTemplateText($('#templateImportText').value);return;
  case 'history-open':await openRun(id);return;
  case 'history-delete':if(await confirmAction('Delete run?','The run timeline and its retained screenshots will be deleted.','Delete run',true)){await request('HISTORY_DELETE',{id});state.images.clear();state.runDetails.delete(id);if(state.selectedRun===id){state.selectedRun=null;state.view='history';}await refresh();announce('Run and associated screenshots deleted.');}return;
  case 'history-clear':if(await confirmAction('Delete diagnostic history?','All retained runs and screenshot checkpoints will be deleted from this browser. Saved workflows and templates are kept.','Delete all history',true)){await request('HISTORY_DELETE',{all:true});state.images.clear();state.runDetails.clear();state.selectedRun=null;await refresh();announce('Diagnostic history deleted.');}return;
  case 'diagnostics-export':{const result=await request('DIAGNOSTICS_EXPORT',{id});downloadJSON(result.report||result.data,'AutoTabClicker-run-'+id+'.json');return;}
  case 'timeline-select':state.selectedStep=id;render();return;
  case 'run-control':await controlRun(id);return;
  case 'recovery-preview':await controlRun('preview',id);announce('Proposed element highlighted temporarily in the selected tab. No action was executed.');return;
  case 'recovery-try':await controlRun('tryOnce',id);return;
  case 'recovery-replace':await controlRun('replace',id);return;
  case 'recovery-ignore':await controlRun('ignore');return;
  case 'recovery-revert':await controlRun('revert');return;
  case 'show-screenshots':state.selectedRun=id;state.view='workflow';state.detail='screenshots';if(!state.draft){state.view='run';state.dialog=null;await compareCheckpoints(id);return;}render();return;
  case 'checkpoint-view':await viewCheckpoint(id);return;
  case 'checkpoint-compare':await compareCheckpoints(id);return;
  case 'checkpoint-delete':if(await confirmAction('Delete checkpoint?','This removes the local image and its diagnostic record.','Delete checkpoint',true)){await request('CHECKPOINT_DELETE',{id});state.images.delete(id);await refresh();announce('Checkpoint deleted.');}return;
  case 'manual-checkpoint':{const run=activeRun();if(!run)throw new Error('Choose a live run.');const result=await request('CHECKPOINT_CAPTURE',{tabId:run.tabId,runId:idOf(run),stepId:state.selectedStep||undefined});await refresh();const shot=result.checkpoint||result;announce(shot.status==='captured'||shot.status==='available'?'Checkpoint captured locally.':shot.reason||'Capture status: '+shot.status,!!shot.reason);return;}
  case 'tab-stop':await request('STOP',{tabId:Number(id)});await refresh();announce('Tab automation stopped.');return;
  case 'recording-import':closeDialog();await handleAction('workflow-from-tab');return;
  case 'recording-stop':await request('RECORD_STOP',{tabId:tabId()});closeDialog();announce('Recording saved. Import the selected tab’s sequence to review it.');return;
  default:throw new Error('This action is not available.');
 }
}
async function guarded(fn){
 if(state.busy)return;state.busy=true;
 try{await fn();}catch(error){if($('#hubDialog').open)dialogError(error.message||String(error));else announce(error.message||String(error),true);}
 finally{state.busy=false;}
}
$('#hubNav').addEventListener('click',event=>{const button=event.target.closest('[data-view]');if(button)navigate(button.dataset.view);});
$('#hubMain').addEventListener('click',event=>{
 const detail=event.target.closest('[data-detail]');if(detail){state.detail=detail.dataset.detail;render();return;}
 if(event.target.closest('#workflowSave')){void guarded(saveDraft);return;}
 if(event.target.closest('#workflowRun')){void guarded(()=>runWorkflow(state.draft.id));return;}
 const button=event.target.closest('[data-action]');if(button&&!button.disabled)void guarded(()=>handleAction(button.dataset.action,button.dataset.id||'',button));
});
$('#dialogBody').addEventListener('click',event=>{
 if(event.target.closest('#wizardSave')){void guarded(saveWizard);return;}
 const button=event.target.closest('[data-action]');if(!button||button.disabled)return;
 // Resolve confirmation while its originating asynchronous action is awaiting it.
 if(['confirm-cancel','confirm-accept','dialog-close'].includes(button.dataset.action)){void handleAction(button.dataset.action,button.dataset.id||'',button);return;}
 void guarded(()=>handleAction(button.dataset.action,button.dataset.id||'',button));
});
$('#hubMain').addEventListener('input',event=>{
 const el=event.target;
 if(el.id==='templateSearch'){state.templateSearch=el.value;const start=el.selectionStart;render();const input=$('#templateSearch');input.focus();input.setSelectionRange(start,start);return;}
 if(el.id==='workflowSearch'){state.workflowSearch=el.value;const start=el.selectionStart;render();const input=$('#workflowSearch');input.focus();input.setSelectionRange(start,start);return;}
 if(el.id==='historySearch'){state.historySearch=el.value;const start=el.selectionStart;render();const input=$('#historySearch');input.focus();input.setSelectionRange(start,start);return;}
 if(el.matches('input:not([type=checkbox]),textarea')&&!el.dataset.conditionJson&&!el.dataset.conditionField){try{updateDraftField(el);}catch(error){announce(error.message,true);}}
});
$('#hubMain').addEventListener('change',event=>{
 const el=event.target;
 if(el.id==='templateSource'){state.templateSource=el.value;render();return;}
 if(el.dataset.conditionField||el.dataset.conditionGroup||el.dataset.conditionJson){try{updateCondition(el);render();}catch(error){announce('Condition not saved: '+error.message,true);}return;}
 if(el.name?.startsWith('config.')||el.name?.startsWith('workflow.')||el.dataset.stepField){try{updateDraftField(el);if(el.tagName==='SELECT'||el.type==='checkbox')render();}catch(error){announce(error.message,true);}}
});
$('#hubMain').addEventListener('submit',event=>{
 if(event.target.id!=='hubSettingsForm')return;event.preventDefault();const form=event.target;
 void guarded(async()=>{await request('HUB_SETTINGS_SAVE',{settings:{...state.data.settings,screenshotsEnabled:form.elements.screenshotsEnabled.checked,maxRuns:Number(form.elements.maxRuns.value),maxAgeDays:Number(form.elements.maxAgeDays.value),maxBytes:Number(form.elements.maxMB.value)*1048576}});await refresh();announce('Retention and screenshot settings saved.');});
});
$('#dialogBody').addEventListener('submit',event=>{
 event.preventDefault();if(event.target.id==='templateWizard')void guarded(()=>buildWizard(event.target));else if(event.target.id==='metadataForm')void guarded(()=>saveMetadata(event.target));
});
$('#dialogBody').addEventListener('change',event=>{if(['compareA','compareB','compareMode'].includes(event.target.id))void guarded(renderComparison);});
$('#closeDialog').addEventListener('click',()=>{const model=state.dialog;closeDialog();model?.resolve?.(false);});
$('#hubDialog').addEventListener('cancel',()=>{const model=state.dialog;state.dialog=null;model?.resolve?.(false);});
$('#dismissNotice').addEventListener('click',()=>{$('#hubNotice').hidden=true;});
$('#hubTheme').addEventListener('click',()=>applyTheme(theme==='dark'?'light':'dark',true));
$('#targetTab').addEventListener('change',()=>{void refresh({silent:true});});
$('#grantedTabs').addEventListener('change',()=>{if($('#grantedTabs').value){$('#targetTab').value=$('#grantedTabs').value;void refresh({silent:true});}});
$('#templateImportFile').addEventListener('change',event=>{
 const file=event.target.files[0];if(!file)return;event.target.value='';void guarded(async()=>{if(file.size>262144)throw new Error('Template file exceeds the 256 KiB limit.');await importTemplateText(await file.text());});
});
window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue='';}});
async function init(){
 try{
  const query=new URLSearchParams(location.search),chosen=Number(query.get('tabId'));if(Number.isInteger(chosen)&&chosen>0)$('#targetTab').value=chosen;
  const local=await chrome.storage.local.get('uiTheme');applyTheme(local.uiTheme||'light');
  chrome.storage.onChanged?.addListener((changes,area)=>{if(area==='local'&&changes.uiTheme)applyTheme(changes.uiTheme.newValue);});
  const hash=location.hash.slice(1);if(['overview','workflows','templates','history','settings'].includes(hash))state.view=hash;
  await refresh();
  const timer=setInterval(async()=>{
   if(state.polling||state.busy||$('#hubDialog').open||document.hidden)return;
   state.polling=true;
   try{const editing=document.activeElement?.matches('input,textarea,select');await refresh({silent:true,renderNow:!editing&&!(state.view==='workflow'&&state.detail==='builder')});}
   finally{state.polling=false;}
  },1500);
  window.addEventListener('unload',()=>clearInterval(timer),{once:true});
 }catch(error){announce(error.message||String(error),true);$('#hubMain').setAttribute('aria-busy','false');$('#hubMain').innerHTML=empty('Workspace could not open','Reload the extension and reopen Automation Hub. Existing automation settings remain in the browser.','', '');}
}
void init();
})();

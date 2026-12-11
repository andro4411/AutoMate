/* Built-in templates produce ordinary, editable AutoTabClicker configurations. */
(() => {
 'use strict';
 const categories=['Getting Started','Clicking','Keyboard Automation','Smart Elements','Website Testing','Multi-Tab','Scrolling','Advanced Workflows'];
 const field=(name,label,type='text',defaultValue='',extra={})=>({name,label,type,defaultValue,...extra});
 const selector=(name,label)=>field(name,label,'text','',{required:true,hint:'CSS selector on the page you choose'});
 const timeout=()=>field('timeoutMs','Maximum wait (ms)','number',10000,{min:100,max:600000,required:true});
 const failure=()=>field('onFailure','If verification fails','select','pause',{options:[{value:'pause',label:'Pause for review'},{value:'stop',label:'Stop workflow'},{value:'skip',label:'Skip this step'}]});
 const checkpoint=()=>field('screenshots','Enable optional screenshot checkpoints','checkbox',false,{hint:'Captures visible page content only with global screenshot consent enabled. Use a non-sensitive test page.'});
 const count=(name='count',label='Repeat count',value=10,max=1000000)=>field(name,label,'number',value,{min:1,max,required:true});
 const builtins=[
  {id:'repeated-click',name:'Repeated Click',description:'Repeat a selected element click with a fixed interval and bounded count.',category:'Clicking',complexity:'Easy',capabilities:['clicker'],fields:[selector('selector','Click target'),field('intervalMs','Interval (ms)','number',300,{min:100,max:3600000,required:true}),count(),field('untilStopped','Continue until stopped','checkbox',false)]},
  {id:'scheduled-keys',name:'Scheduled Key Presser',description:'Repeat a primary key while a second key runs on its own priority schedule.',category:'Keyboard Automation',complexity:'Intermediate',capabilities:['keyPresser'],fields:[field('primaryKey','Primary key','text','c',{required:true}),field('secondaryKey','Secondary priority key','text','d',{required:true}),field('intervalMs','Primary interval (ms)','number',300,{min:100,max:3600000,required:true}),field('secondaryEveryMs','Priority trigger interval (ms)','number',60000,{min:100,max:86399999,required:true}),count('secondaryCount','Presses per priority burst',5,1000),count('count','Primary repeat count',100)]},
  {id:'wait-for-element',name:'Wait for Element',description:'Wait until an element becomes visible, then continue to your next step.',category:'Getting Started',complexity:'Easy',capabilities:['smartWatchdog'],fields:[selector('selector','Element to wait for'),timeout(),failure()]},
  {id:'click-and-verify',name:'Click and Verify',description:'Click a chosen target and verify the expected page element before proceeding.',category:'Smart Elements',complexity:'Easy',capabilities:['smartWatchdog'],fields:[selector('selector','Click target'),selector('expectedSelector','Expected result element'),field('expectedText','Expected text (optional)','text',''),timeout(),failure(),checkpoint()]},
  {id:'website-test',name:'Multi-Step Website Test',description:'Navigate, wait for a section, verify a result and optionally capture a checkpoint.',category:'Website Testing',complexity:'Intermediate',capabilities:['smartWatchdog','screenshotCheckpoints'],fields:[selector('selector','Navigation button'),selector('sectionSelector','Section that should appear'),selector('expectedSelector','Final result element'),timeout(),failure(),checkpoint()]},
  {id:'auto-scroll',name:'Auto Scroll Workflow',description:'Use the existing scroll engine with a duration limit and optional stop element.',category:'Scrolling',complexity:'Easy',capabilities:['autoScroll'],fields:[field('direction','Direction','select','down',{options:['down','up','left','right'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))}),field('steps','Wheel steps','number',3,{min:1,max:30,required:true}),field('intervalMs','Interval (ms)','number',1000,{min:100,max:3600000,required:true}),field('durationMs','Maximum duration (ms)','number',30000,{min:100,max:86400000,required:true}),field('stopSelector','Stop when this element is visible (optional)','text','')]},
  {id:'multi-tab',name:'Multi-Tab Automation Setup',description:'Prepare identical independent click tasks for tab IDs you explicitly choose.',category:'Multi-Tab',complexity:'Intermediate',capabilities:['clicker'],fields:[field('tabIds','Selected tab IDs, separated by commas','text','',{required:true,hint:'Use only tabs you intend to automate. Each keeps independent state and Stop controls.'}),selector('selector','Click target on each chosen page'),field('intervalMs','Interval (ms)','number',500,{min:100,max:3600000,required:true}),count()]},
  {id:'form-test',name:'Website Form Test',description:'Enter explicitly supplied non-sensitive test data and verify the field; submit only with approval.',category:'Website Testing',complexity:'Advanced',capabilities:['smartWatchdog'],fields:[selector('fieldSelector','Non-sensitive test field'),field('testText','Test text','textarea','Sample test text',{required:true,hint:'Do not enter passwords, payment details, tokens or real private data.'}),field('submitSelector','Submit button (optional)','text',''),field('submitApproved','I approve adding a real Submit action','checkbox',false),field('expectedSelector','Expected result after submission (optional)','text',''),timeout(),failure()]},
  {id:'pagination',name:'Pagination Tester',description:'Click Next, verify that the content changed, and repeat within an explicit limit.',category:'Advanced Workflows',complexity:'Advanced',capabilities:['smartWatchdog'],fields:[selector('selector','Next button'),selector('contentSelector','Page content to compare'),count('cycles','Maximum pages',5,100),timeout(),checkpoint()]},
  {id:'recorder-to-workflow',name:'Recorder to Workflow',description:'Use the existing Action Recorder, then review and add verification to its editable sequence.',category:'Getting Started',complexity:'Easy',capabilities:['actionRecorder','smartWatchdog'],fields:[checkpoint()]}
 ].map(value=>({...value,readOnly:true}));
 const text=(v,max=1000)=>typeof v==='string'?v.slice(0,max).trim():'';
 const number=(v,f,min,max)=>{const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw new Error('Enter a number between '+min+' and '+max+'.');return Math.round(n);};
 function clock(ms){const n=Math.min(86399999,Math.max(0,ms));return {h:Math.floor(n/3600000),m:Math.floor(n/60000)%60,s:Math.floor(n/1000)%60,ms:n%1000};}
 function key(value){
  const v=text(value,24),alias={Space:' ',Esc:'Escape',Return:'Enter'};const k=alias[v]||v;
  let code;if(/^[a-z]$/i.test(k))code='Key'+k.toUpperCase();else if(/^\d$/.test(k))code='Digit'+k;else if(k===' ')code='Space';else if(/^(Enter|Escape|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|F(?:[1-9]|1[0-2]))$/.test(k))code=k;
  else throw new Error('Choose a letter, digit, Space, arrow, F-key or standard control key.');
  return {key:k,code};
 }
 const condition=(type,target,expected)=>({type,target,...(expected!==undefined?{expected}:{})});
 const step=(type,name,extra={})=>({id:'s'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2)).replaceAll('-',''),type,name,enabled:true,count:1,afterMs:0,spacingMs:100,onFailure:'pause',...extra});
 function build(templateId,raw={}){
  const template=builtins.find(t=>t.id===templateId);if(!template)throw new Error('This built-in template does not exist.');
  const values={...Object.fromEntries(template.fields.map(f=>[f.name,f.defaultValue])),...raw};
  for(const f of template.fields){
   if(f.required&&f.type!=='checkbox'&&(values[f.name]==null||String(values[f.name]).trim()===''))throw new Error('Configure '+f.label+'.');
   if(f.type==='number')values[f.name]=number(values[f.name],f.defaultValue,f.min??0,f.max??1000000);
   if(f.type==='select'&&!f.options.some(o=>o.value===values[f.name]))throw new Error('Choose a supported value for '+f.label+'.');
   if(f.type==='checkbox')values[f.name]=values[f.name]===true;
   if(['text','textarea'].includes(f.type)&&typeof values[f.name]!=='string')throw new Error('Enter text for '+f.label+'.');
  }
  let kind='workflow',tabIds;
  const timeoutMs=values.timeoutMs||10000,onFailure=values.onFailure||'pause';
  const common={timeoutMs,pollMs:250,onFailure};
  const config={mode:'sequence',sequence:{steps:[],repeat:'once',cycles:1,gapMs:1000},workflow:{id:'',name:template.name,templateId,watchdogEnabled:true,screenshotsOptIn:values.screenshots===true}};
  const target=text(values.selector),expected=text(values.expectedSelector);
  const clickStep=(name,selector,more={})=>step('click',name,{...common,click:{target:'element',selector,pickedTabId:null},preconditions:[condition('visible',selector),condition('enabled',selector)],...more});
  switch(templateId){
   case 'repeated-click':config.mode='click';config.click={target:'element',selector:target};config.interval=clock(values.intervalMs);config.repeat=values.untilStopped?'until':'fixed';config.count=values.count;break;
   case 'scheduled-keys':config.mode='key';Object.assign(config,key(values.primaryKey));config.interval=clock(values.intervalMs);config.repeat='fixed';config.count=values.count;config.secondary={...key(values.secondaryKey),enabled:true,count:values.secondaryCount,interval:clock(values.secondaryEveryMs)};break;
   case 'wait-for-element':config.sequence.steps=[step('condition','Wait for element',{...common,condition:condition('visible',target)})];break;
   case 'click-and-verify':config.sequence.steps=[clickStep('Click and verify',target,{postconditions:[values.expectedText?condition('textContains',expected,String(values.expectedText).slice(0,2048)):condition('visible',expected)],checkpoint:values.screenshots?'both':'none'})];break;
   case 'website-test':config.sequence.steps=[clickStep('Open page section',target,{postconditions:[condition('visible',text(values.sectionSelector))]}),step('condition','Verify expected result',{...common,condition:condition('visible',expected)})];if(values.screenshots)config.sequence.steps.push(step('checkpoint','Capture verified test page'));break;
   case 'auto-scroll':config.mode='scroll';config.scroll={direction:values.direction,steps:values.steps,intervalMs:values.intervalMs,target:'center',durationMs:values.durationMs,stopCondition:values.stopSelector?condition('visible',text(values.stopSelector)):null};break;
   case 'multi-tab':{
    tabIds=[...new Set(String(values.tabIds).split(/[\s,;]+/).filter(Boolean).map(v=>{if(!/^\d+$/.test(v))throw new Error('Enter numeric tab IDs separated by commas.');return Number(v);} ))];
    if(!tabIds.length||tabIds.length>10||tabIds.some(id=>!Number.isSafeInteger(id)||id<1))throw new Error('Choose between one and ten valid tab IDs.');
    kind='multi-tab';config.mode='click';config.click={target:'element',selector:target};config.interval=clock(values.intervalMs);config.repeat='fixed';config.count=values.count;break;
   }
   case 'form-test':{
    const fieldTarget=text(values.fieldSelector);if(/(?:password|passwd|token|secret|credit.?card|card.?number|cvv|cvc|one.?time|otp)/i.test(fieldTarget))throw new Error('Choose a non-sensitive test field.');
    const testText=String(values.testText).slice(0,10000);
    config.sequence.steps=[step('text','Fill and verify test field',{...common,text:testText,replace:true,click:{target:'element',selector:fieldTarget},preconditions:[condition('visible',fieldTarget),condition('enabled',fieldTarget)],postconditions:[condition('attributeMatches',fieldTarget,testText)].map(c=>({...c,attribute:'value'}))})];
    if(values.submitSelector){if(values.submitApproved!==true)throw new Error('Explicitly approve the real Submit action before including it.');config.sequence.steps.push(clickStep('Submit approved test form',text(values.submitSelector),{sensitiveAction:true,allowRetry:false,postconditions:expected?[condition('visible',expected)]:[]}));}
    break;
   }
   case 'pagination':config.sequence.repeat='fixed';config.sequence.cycles=values.cycles;config.sequence.gapMs=500;config.sequence.steps=[clickStep('Next page and verify content change',target,{onFailure:'stop',retryCount:0,postconditions:[condition('textChanged',text(values.contentSelector))],checkpoint:values.screenshots?'after':'none'})];break;
   case 'recorder-to-workflow':kind='recorder';break;
  }
  if(tabIds)config.workflow.tabIds=tabIds;
  return {kind,config:AutoTabWorkflowSchema.normalizeConfig(config),...(tabIds?{tabIds}:{})};
 }
 globalThis.AutoTabTemplates={categories,builtins,build,get:id=>builtins.find(t=>t.id===id)||null};
})();

/* AutoMate: independent MV3 automation sessions, one per browser tab. */
'use strict';
importScripts('geo-sync-engine.js','smart-elements.js','recording-engine.js','workflow-schema.js','workflow-conditions.js',
  'capabilities.js','workflow-templates.js','hub-store.js','checkpoint-service.js','element-recovery.js','workflow-engine.js');

const DEFAULTS = Object.freeze({
  mode: 'key', key: 'c', code: 'KeyC', modifiers: {ctrl:false, alt:false, shift:false},
  action: 'tap', interval: {h:0,m:0,s:0,ms:300},
  repeat: 'until', count: 100,
  secondary: {enabled:false,key:'d',code:'KeyD',count:5,interval:{h:0,m:1,s:0,ms:0}},
  tertiary: {enabled:false,key:'x',code:'KeyX',count:3,interval:{h:0,m:2,s:0,ms:0}},
  click: {button:'left', target:'cursor', x:300, y:260, selector:'', pickedTabId:null, label:''},
  sequence: {steps:[], repeat:'once', cycles:3, gapMs:1000},
  refresh: {intervalMs:30000,random:false,minMs:10000,maxMs:30000,repeat:'until',count:10},
  scroll: {direction:'down',steps:3,target:'center',intervalMs:1000,random:false,minMs:700,maxMs:1400,delayMs:0,stop:'never',cycles:100,smoothRandom:false,smoothSpeed:'balanced'}
});

// Each tab owns its debugger attachment, timers, input queue and run state.
const sessions = new Map();
const mobileDeviceDebuggerTabs = new Set();
const mobileDeviceProfileTabs = new Set();
const mobileProfileConfiguredTabs = new Set();
const geoLocationDebuggerTabs = new Set();
const geoLocationAppliedTabs = new Set();
const mobileProfileApplyJobs = new Map();
const GLOBAL_MOBILE_PROFILE_KEY='globalDesktopBrowserProfile';
const lastStates = new Map();
const startingTabs = new Set();
const startAttempts = new Map();
const pendingStops = new Map();
// Coordinate capture owns a separate, token-bound debugger lease. It never
// borrows or releases an active automation's debugger connection.
const pointCaptureLeases = new Map();
const stalePointReleaseJobs = new Map();
let pointStartupCleanup=Promise.resolve();
let pickerExpiryTimer=null;
const keyCapturePorts = new Set();
let keyCaptureGraceUntil=0;
// A live popup port suppresses browser-level Start shortcuts during key capture.
// Content scripts and other extensions cannot reserve this capture channel.
chrome.runtime.onConnect?.addListener(port=>{
  if(port?.name!=='automate-key-capture' || !chrome.runtime.id ||
    port.sender?.id!==chrome.runtime.id || port.sender?.tab ||
    typeof port.onDisconnect?.addListener!=='function')return;
  keyCapturePorts.add(port);
  port.onDisconnect.addListener(()=>{
    keyCapturePorts.delete(port);
    // Browser command delivery may trail the popup keydown which ended capture.
    keyCaptureGraceUntil=Date.now()+400;
  });
});
const isAlive = s => sessions.get(s.tabId) === s;
const configKey = tabId => `tabConfig:${tabId}`;
async function readTabConfig(tabId) {
  if (Number.isInteger(tabId)) {
    const key=configKey(tabId);
    const saved=await chrome.storage.session.get(key);
    if(saved[key])return normalize(saved[key]);
  }
  return templateConfig((await chrome.storage.local.get('config')).config);
}
async function saveTabConfig(tabId, raw) {
  if (!Number.isInteger(tabId)) throw new Error('Choose a browser tab first.');
  const config=normalize(raw);
  await chrome.storage.session.set({[configKey(tabId)]:config});
  return config;
}
let pendingPicker = null;

function safeInt(x, fallback, min, max) {
  const n = typeof x==='number' || typeof x==='string' ? Number(x) : NaN;
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
}
function normalizeSequenceStep(raw,index) {
  const v=raw && typeof raw==='object' ? raw : {};
  const type=['click','key','wait','text','scroll','condition','checkpoint'].includes(v.type) ? v.type : 'key';
  const click=v.click||{}; const mod=v.modifiers||{};
  const scroll=v.scroll||{};
  return {
    ...AutoTabWorkflowSchema.normalizeStepExtras(v),
    id:typeof v.id==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v.id) ? v.id : 'step'+index,
    type,
    enabled:v.enabled!==false,
    key:typeof v.key==='string' ? v.key.slice(0,24):'c',
    code:typeof v.code==='string' ? v.code.slice(0,30):'KeyC',
    modifiers:{ctrl:!!mod.ctrl,alt:!!mod.alt,shift:!!mod.shift},
    count:safeInt(v.count,1,1,1000),
    spacingMs:safeInt(v.spacingMs,300,10,600000),
    afterMs:safeInt(v.afterMs,300,0,600000),
    waitMs:safeInt(v.waitMs,1000,10,3600000),
    text:typeof v.text==='string'?v.text.slice(0,10000):'',
    replace:v.replace!==false,
    scroll:{x:safeInt(scroll.x,0,0,10000000),y:safeInt(scroll.y,0,0,10000000),selector:typeof scroll.selector==='string'?scroll.selector.slice(0,1000):''},
    click:{
      button:['left','middle','right'].includes(click.button)?click.button:'left',
      target:['element','smart'].includes(click.target)?click.target:'point',
      x:safeInt(click.x,300,0,99999),y:safeInt(click.y,260,0,99999),
      selector:typeof click.selector==='string'?click.selector.slice(0,1000):'',
      pickedTabId:Number.isInteger(click.pickedTabId)?click.pickedTabId:null,
      label:typeof click.label==='string'?click.label.slice(0,100):'',
      pointViewport:AutoTabWorkflowSchema.normalizePointViewport(click.pointViewport),
      smart:AutoTabSmart.normalize(click.smart),
      fingerprint:AutoTabRecovery.sanitizeFingerprint(click.fingerprint)
    }
  };
}
function normalizeSequenceSteps(raw) {
  const seen=new Set();
  return (Array.isArray(raw)?raw.slice(0,40):[]).map((item,index)=>{
    const step=normalizeSequenceStep(item,index);
    const base=step.id;let suffix=1;
    while(seen.has(step.id)){suffix++;step.id=base.slice(0,72)+'-'+suffix;}
    seen.add(step.id);return step;
  });
}
function normalize(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const int = v.interval || {};
  const click = v.click || {};
  const mod = v.modifiers || {};
  const seq=v.sequence && typeof v.sequence==='object' ? v.sequence : {};
  const scroll=v.scroll && typeof v.scroll==='object' ? v.scroll : {};
  const refresh=v.refresh && typeof v.refresh==='object' ? v.refresh : {};
  const secondary = v.secondary || {};
  const extraInterval = secondary.interval || {};
  const tertiary = v.tertiary || {};
  const thirdInterval = tertiary.interval || {};
  const key = typeof v.key === 'string' ? v.key.slice(0, 24) : DEFAULTS.key;
  const code = typeof v.code === 'string' ? v.code.slice(0, 30) : DEFAULTS.code;
  return {
    mode: ['click','key','sequence','scroll','refresh'].includes(v.mode) ? v.mode : 'key',
    key, code,
    modifiers: {ctrl:!!mod.ctrl, alt:!!mod.alt, shift:!!mod.shift},
    action: v.action === 'hold' ? 'hold' : 'tap',
    interval: {
      h:safeInt(int.h, 0, 0, 23), m:safeInt(int.m, 0, 0, 59),
      s:safeInt(int.s, 0, 0, 59), ms:safeInt(int.ms, 300, 0, 999)
    },
    repeat: v.repeat === 'fixed' ? 'fixed' : 'until',
    count:safeInt(v.count, 100, 1, 10000000),
    secondary: {
      enabled: !!secondary.enabled,
      count: safeInt(secondary.count,5,1,1000),
      key: typeof secondary.key === 'string' ? secondary.key.slice(0,24) : 'd',
      code: typeof secondary.code === 'string' ? secondary.code.slice(0,30) : 'KeyD',
      interval: {
        h:safeInt(extraInterval.h,0,0,23), m:safeInt(extraInterval.m,1,0,59),
        s:safeInt(extraInterval.s,0,0,59), ms:safeInt(extraInterval.ms,0,0,999)
      }
    },
    tertiary: {
      enabled: !!tertiary.enabled,
      count:safeInt(tertiary.count,3,1,1000),
      key:typeof tertiary.key==='string' ? tertiary.key.slice(0,24) : 'x',
      code:typeof tertiary.code==='string' ? tertiary.code.slice(0,30) : 'KeyX',
      interval:{
        h:safeInt(thirdInterval.h,0,0,23), m:safeInt(thirdInterval.m,2,0,59),
        s:safeInt(thirdInterval.s,0,0,59), ms:safeInt(thirdInterval.ms,0,0,999)
      }
    },
    click: {
      button: ['left','middle','right'].includes(click.button) ? click.button : 'left',
      target:['cursor','point','element','smart'].includes(click.target) ? click.target : 'cursor',
      x:safeInt(click.x, 300, 0, 99999), y:safeInt(click.y, 260, 0, 99999),
      selector:typeof click.selector === 'string' ? click.selector.slice(0, 1000) : '',
      pickedTabId:Number.isInteger(click.pickedTabId) ? click.pickedTabId : null,
      label:typeof click.label === 'string' ? click.label.slice(0, 100) : '',
      pointViewport:AutoTabWorkflowSchema.normalizePointViewport(click.pointViewport),
      smart:AutoTabSmart.normalize(click.smart),
      fingerprint:AutoTabRecovery.sanitizeFingerprint(click.fingerprint)
    },
    sequence:{
      steps:normalizeSequenceSteps(seq.steps),
      repeat:['once','fixed','until'].includes(seq.repeat)?seq.repeat:'once',
      cycles:safeInt(seq.cycles,3,1,100000),
      gapMs:safeInt(seq.gapMs,1000,10,3600000)
    },
    refresh:{
      intervalMs:safeInt(refresh.intervalMs,30000,10,86400000),
      random:refresh.random===true,
      minMs:Math.min(safeInt(refresh.minMs,10000,10,86400000),safeInt(refresh.maxMs,30000,10,86400000)),
      maxMs:Math.max(safeInt(refresh.minMs,10000,10,86400000),safeInt(refresh.maxMs,30000,10,86400000)),
      repeat:refresh.repeat==='fixed'?'fixed':'until',
      count:safeInt(refresh.count,10,1,1000000)
    },
    workflow:v.workflow&&typeof v.workflow==='object'?{
      id:typeof v.workflow.id==='string'?v.workflow.id.slice(0,100):'',
      name:typeof v.workflow.name==='string'?v.workflow.name.slice(0,100):'Sequence',
      templateId:typeof v.workflow.templateId==='string'?v.workflow.templateId.slice(0,100):'',
      tabIds:[...new Set((Array.isArray(v.workflow.tabIds)?v.workflow.tabIds:[]).filter(id=>Number.isSafeInteger(id)&&id>0))].slice(0,10),
      watchdogEnabled:v.workflow.watchdogEnabled!==false,screenshotsOptIn:v.workflow.screenshotsOptIn===true
    }:null,
    scroll:{
      direction:['up','down','left','right'].includes(scroll.direction)?scroll.direction:'down',
      steps:safeInt(scroll.steps,3,1,30),
      target:scroll.target==='cursor'?'cursor':'center',
      intervalMs:safeInt(scroll.intervalMs,1000,10,3600000),
      random:!!scroll.random,
      minMs:safeInt(scroll.minMs,700,10,3600000),
      maxMs:safeInt(scroll.maxMs,1400,10,3600000),
      delayMs:safeInt(scroll.delayMs,0,0,3600000),
      stop:scroll.stop==='fixed'?'fixed':'never',
      cycles:safeInt(scroll.cycles,100,1,1000000),
      smoothRandom:!!scroll.smoothRandom,
      smoothSpeed:['relaxed','balanced','active'].includes(scroll.smoothSpeed)?scroll.smoothSpeed:'balanced',
      durationMs:safeInt(scroll.durationMs,0,0,86400000),
      stopCondition:scroll.stopCondition?AutoTabWorkflowSchema.normalizeCondition(scroll.stopCondition):null
    }
  };
}
// Defaults are reusable templates; live tab configs retain their target binding.
function templateConfig(raw) {
  const c=normalize(raw);
  c.click.pickedTabId=null;
  for(const step of c.sequence.steps)step.click.pickedTabId=null;
  return c;
}
const actionRecorder=AutoTabRecording.create({chrome,readTabConfig,saveTabConfig,normalizeSequenceStep,
  preparePointCapture,releasePointCapture,
  isBusy:tabId=>sessions.has(tabId)||startingTabs.has(tabId)||pointCaptureLeases.has(tabId)||stalePointReleaseJobs.has(tabId)||pendingPicker?.tabId===tabId});
function validateSmartRule(click){
  const rule=AutoTabSmart.normalize(click.smart);
  if(rule.by==='selector'&&!click.selector.trim())throw new Error('Enter a CSS selector for smart detection.');
  if(rule.by==='text'&&!rule.text.trim())throw new Error('Enter the button text to detect.');
}
function intervalMs(c) { const i=c.interval; return ((i.h*60+i.m)*60+i.s)*1000+i.ms; }
function burstStatus(s,name) {
  const b=s?.priority?.[name];
  return {
    count:b?.total||0,busy:!!b?.busy,progress:b?.progress||0,
    bursts:b?.bursts||0,nextAt:b?.dueAt||null
  };
}
function getStatus(tabId) {
  const s=sessions.get(tabId);
  if (!s) return {...(lastStates.get(tabId)||{status:'ready',count:0,elapsed:0,error:'',seqStepIndex:-1,seqCycles:0,seqStepProgress:0}),running:false,tabId};
  const second=burstStatus(s,'secondary'),third=burstStatus(s,'tertiary');
  return {status:s.workflowRun?.status==='PAUSED'?'paused':'running',running:true,mode:s.config.mode,count:s.count,
    runId:s.runId||null,workflowRun:hubServices?.runner.snapshot(s)||s.workflowRun||null,
    secondaryCount:second.count,secondaryBusy:second.busy,
    secondaryProgress:second.progress,secondaryBursts:second.bursts,
    nextSecondaryAt:second.nextAt,
    tertiaryCount:third.count,tertiaryBusy:third.busy,
    tertiaryProgress:third.progress,tertiaryBursts:third.bursts,
    nextTertiaryAt:third.nextAt,
    seqStepIndex:s.seqStepIndex??-1,seqCycles:s.seqCycles||0,
    seqStepProgress:s.seqStepProgress||0,
    waitingFor:s.waitingFor||'',
    nextRefreshAt:s.nextRefreshAt??null,nextRunAt:s.nextRefreshAt??null,
    refreshIntervalMs:s.refreshIntervalMs??null,
    refreshWaitingForLoad:!!s.refreshLoad&&!s.refreshLoad.complete,
    elapsed:Date.now()-s.startedAt,error:'',tabId:s.tabId,
    tabTitle:s.tabTitle,url:s.url,config:s.config};
}
function cdp(tabId, method, params) { return chrome.debugger.sendCommand({tabId},method,params); }
// Keep only the tab running AutoMate in an active lifecycle state while its task runs.
async function setAutomationTabActive(tabId,enabled=true){
  const results=await Promise.allSettled([
    cdp(tabId,'Emulation.setFocusEmulationEnabled',{enabled:!!enabled}),
    enabled?cdp(tabId,'Page.setWebLifecycleState',{state:'active'}):Promise.resolve()
  ]);
  return results.every(result=>result.status==='fulfilled');
}
async function applyMobileDeviceToTab(tabId,p){
  const tab=await chrome.tabs.get(tabId);
  if(!/^https?:\/\//i.test(tab.url||''))return {applied:false,reason:'unsupported-url'};
  if(pointCaptureLeases.has(tabId)||stalePointReleaseJobs.has(tabId))return {applied:false,reason:'position-capture'};
  const browser=String(p.browser||''),version=String(p.version||''),platform=String(p.platform||''),type=String(p.type||'desktop');
  if(!['chrome','edge','firefox','safari','opera','brave','vivaldi'].includes(browser)||
    !/^\d{1,3}(?:\.\d{1,3}){0,2}$/.test(version)||
    !['windows','mac','linux','android','ios'].includes(platform)||
    !['desktop','mobile','tablet'].includes(type))throw new Error('Invalid device or browser profile.');
  if(type!=='desktop'&&(!Number.isFinite(Number(p.width))||!Number.isFinite(Number(p.height))||!Number.isFinite(Number(p.dpr))||Number(p.width)<320||Number(p.width)>1600||Number(p.height)<480||Number(p.height)>2400||Number(p.dpr)<1||Number(p.dpr)>4||typeof p.model!=='string'||!p.model))
    throw new Error('Invalid mobile device dimensions or model.');
  if((platform==='android'||platform==='ios')&&type==='desktop')throw new Error('Mobile operating systems require a phone or tablet profile.');
  if(type==='mobile'&&platform!=='android'&&platform!=='ios')throw new Error('Unsupported smartphone platform.');
  if(type==='tablet'&&platform!=='android'&&platform!=='ios')throw new Error('Unsupported tablet platform.');
  let attached=false;
  if(!sessions.has(tabId)&&!mobileDeviceDebuggerTabs.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)){
    try{await chrome.debugger.attach({tabId},'1.3');mobileDeviceDebuggerTabs.add(tabId);attached=true;}
    catch(attachError){try{await cdp(tabId,'Emulation.canEmulate',{});}catch(_){throw attachError;}}
  }
  const engineVersion=String(p.engineVersion||version);
  const isMobile=type!=='desktop';
  let ua='',navigatorPlatform='',metadata=null;
  if(platform==='android'){
    const mobileToken=type==='mobile'?' Mobile':'';
    ua='Mozilla/5.0 (Linux; Android '+String(p.osVersion||'16')+'; '+p.model+') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+engineVersion+'.0.0.0'+mobileToken+' Safari/537.36';
    navigatorPlatform='Linux armv8l';
    if(browser==='chrome'||browser==='edge'||browser==='opera'||browser==='brave'||browser==='vivaldi'){
      const brand=browser==='edge'?'Microsoft Edge':'Google Chrome';
      metadata={
        brands:[{brand:'Not_A Brand',version:'99'},{brand:'Chromium',version:engineVersion},{brand,version:engineVersion}],
        fullVersionList:[{brand:'Not_A Brand',version:'99.0.0.0'},{brand:'Chromium',version:engineVersion+'.0.0.0'},{brand,version:engineVersion+'.0.0.0'}],
        platform:'Android',platformVersion:String(p.osVersion||'16')+'.0.0',architecture:'arm',model:p.model,mobile:type==='mobile',bitness:'64',wow64:false
      };
    }
  }else if(platform==='ios'){
    const iosVersion=String(p.osVersion||'26.0').replace(/\./g,'_');
    const deviceToken=type==='tablet'?'iPad':'iPhone';
    ua='Mozilla/5.0 ('+deviceToken+'; CPU OS '+iosVersion+' like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/'+version+' Mobile/15E148 Safari/604.1';
    navigatorPlatform=type==='tablet'?'iPad':'iPhone';
  }else{
    const osToken=platform==='windows'?'Windows NT 10.0; Win64; x64':platform==='mac'?'Macintosh; Intel Mac OS X 10_15_7':'X11; Linux x86_64';
    if(browser==='firefox'){
      const rv=version.includes('.')?version:version+'.0';
      ua='Mozilla/5.0 ('+(platform==='windows'?'Windows NT 10.0; Win64; x64':platform==='mac'?'Macintosh; Intel Mac OS X 10.15':'X11; Linux x86_64')+'; rv:'+rv+') Gecko/20100101 Firefox/'+rv;
    }else if(browser==='safari'){
      ua='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/'+version+' Safari/605.1.15';
    }else{
      ua='Mozilla/5.0 ('+osToken+') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+engineVersion+'.0.0.0 Safari/537.36';
      if(browser==='edge')ua+=' Edg/'+version+'.0.0.0';
      if(browser==='opera')ua+=' OPR/'+version+'.0.0.0';
      if(browser==='vivaldi')ua+=' Vivaldi/'+version;
    }
    navigatorPlatform=platform==='windows'?'Win32':platform==='mac'?'MacIntel':'Linux x86_64';
    if(['chrome','edge','opera','brave','vivaldi'].includes(browser)){
      const brand=browser==='edge'?'Microsoft Edge':'Google Chrome';
      metadata={
        brands:[{brand:'Not_A Brand',version:'99'},{brand:'Chromium',version:engineVersion},{brand,version:engineVersion}],
        fullVersionList:[{brand:'Not_A Brand',version:'99.0.0.0'},{brand:'Chromium',version:engineVersion+'.0.0.0'},{brand,version:engineVersion+'.0.0.0'}],
        platform:platform==='windows'?'Windows':platform==='mac'?'macOS':'Linux',
        platformVersion:platform==='windows'?'10.0.0':platform==='mac'?'15.0.0':'0.0.0',
        architecture:'x86',model:'',mobile:false,bitness:'64',wow64:false
      };
    }
  }
  const language=typeof p.acceptLanguage==='string'&&p.acceptLanguage.length<=160?p.acceptLanguage:'en-US,en;q=0.9';
  if(p.countryCode!==undefined&&(typeof p.countryCode!=='string'||!/^[A-Z]{2}$/.test(p.countryCode)))throw new Error('Invalid country profile.');
  if(p.languageCode!==undefined&&(typeof p.languageCode!=='string'||!/^[a-z]{2,3}$/.test(p.languageCode)))throw new Error('Invalid language profile.');
  const cdpParams={userAgent:ua,platform:navigatorPlatform,acceptLanguage:language};
  if(metadata)cdpParams.userAgentMetadata=metadata;
  try{
    await cdp(tabId,'Emulation.setUserAgentOverride',cdpParams);
    const locale=typeof p.locale==='string'&&/^[a-z]{2,3}_[A-Z]{2}$/.test(p.locale)?p.locale:'en_US';
    const timezone=typeof p.timezone==='string'&&/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)+$/.test(p.timezone)?p.timezone:'UTC';
    await cdp(tabId,'Emulation.setLocaleOverride',{locale});
    await cdp(tabId,'Emulation.setTimezoneOverride',{timezoneId:timezone});
    if(p.geo&&Number.isFinite(Number(p.geo.latitude))&&Number.isFinite(Number(p.geo.longitude))&&Math.abs(Number(p.geo.latitude))<=90&&Math.abs(Number(p.geo.longitude))<=180){
      await cdp(tabId,'Emulation.setGeolocationOverride',{latitude:Number(p.geo.latitude),longitude:Number(p.geo.longitude),accuracy:Math.max(100,Math.min(10000,Number(p.geo.accuracy)||1200))});
    }else{await cdp(tabId,'Emulation.clearGeolocationOverride',{}).catch(()=>{});}
    if(isMobile){
      const width=Math.round(Number(p.width)),height=Math.round(Number(p.height)),dpr=Number(p.dpr);
      await cdp(tabId,'Emulation.setDeviceMetricsOverride',{
        width,height,deviceScaleFactor:dpr,mobile:true,screenWidth:width,screenHeight:height,
        positionX:0,positionY:0,screenOrientation:{type:'portraitPrimary',angle:0}
      });
      await cdp(tabId,'Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    }else{
      // Desktop profiles keep the real browser window size and do not emulate touch.
      await cdp(tabId,'Emulation.clearDeviceMetricsOverride',{}).catch(()=>{});
      await cdp(tabId,'Emulation.setTouchEmulationEnabled',{enabled:false});
    }
    mobileDeviceProfileTabs.add(tabId);mobileProfileConfiguredTabs.add(tabId);
    return {applied:true,deviceType:type};
  }catch(error){
    if(attached){mobileDeviceDebuggerTabs.delete(tabId);try{await chrome.debugger.detach({tabId});}catch(_){ }}
    throw new Error('Could not apply device profile: '+(error.message||String(error)));
  }
}
async function resetMobileDeviceForTab(tabId){
  if(pointCaptureLeases.has(tabId)||stalePointReleaseJobs.has(tabId))return {reset:false,reason:'position-capture'};
  await cdp(tabId,'Emulation.setUserAgentOverride',{userAgent:''}).catch(()=>{});
  await cdp(tabId,'Emulation.setLocaleOverride',{locale:''}).catch(()=>{});
  await cdp(tabId,'Emulation.setTimezoneOverride',{timezoneId:''}).catch(()=>{});
  await cdp(tabId,'Emulation.clearGeolocationOverride',{}).catch(()=>{});
  await cdp(tabId,'Emulation.clearDeviceMetricsOverride',{}).catch(()=>{});
  await cdp(tabId,'Emulation.setTouchEmulationEnabled',{enabled:false}).catch(()=>{});
  mobileDeviceProfileTabs.delete(tabId);mobileProfileConfiguredTabs.delete(tabId);
  const own=mobileDeviceDebuggerTabs.has(tabId);mobileDeviceDebuggerTabs.delete(tabId);
  if(!sessions.has(tabId)&&!pointCaptureLeases.has(tabId)){try{await chrome.debugger.detach({tabId});}catch(_){}}
  geoLocationDebuggerTabs.delete(tabId);
  await applySavedGeoLocation(tabId);
  return {reset:true,wasOwned:own};
}
async function applyGeoLocationToTab(tabId,location){
  const tab=await chrome.tabs.get(tabId);
  if(!/^https?:\/\//i.test(tab.url||''))return {applied:false,reason:'unsupported-url'};
  if(pointCaptureLeases.has(tabId)||stalePointReleaseJobs.has(tabId))return {applied:false,reason:'debugger-busy'};
  const latitude=Number(location?.latitude),longitude=Number(location?.longitude),accuracy=Math.max(1,Math.min(10000,Number(location?.accuracy)||30));
  if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw new Error('Invalid geolocation coordinates.');
  let alreadyAttached=sessions.has(tabId)||mobileDeviceDebuggerTabs.has(tabId)||mobileDeviceProfileTabs.has(tabId)||pointCaptureLeases.has(tabId);
  if(!alreadyAttached){
    const targets=await chrome.debugger.getTargets();
    alreadyAttached=targets.some(target=>target.tabId===tabId&&target.attached);
    if(alreadyAttached)mobileDeviceDebuggerTabs.add(tabId);
  }
  if(!alreadyAttached){
    await chrome.debugger.attach({tabId},'1.3');
    mobileDeviceDebuggerTabs.add(tabId);geoLocationDebuggerTabs.add(tabId);
  }
  await cdp(tabId,'Emulation.setGeolocationOverride',{latitude,longitude,accuracy});
  geoLocationAppliedTabs.add(tabId);
  return {applied:true};
}
async function clearGeoLocationFromTab(tabId){
  const known=geoLocationAppliedTabs.has(tabId)||geoLocationDebuggerTabs.has(tabId);
  const targets=known?[]:await chrome.debugger.getTargets().catch(()=>[]);
  const attached=known||targets.some(target=>target.tabId===tabId&&target.attached);
  if(!attached)return {cleared:false};
  await cdp(tabId,'Emulation.clearGeolocationOverride',{}).catch(()=>{});
  geoLocationAppliedTabs.delete(tabId);
  if(geoLocationDebuggerTabs.has(tabId)){
    geoLocationDebuggerTabs.delete(tabId);
    if(!sessions.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)&&!pointCaptureLeases.has(tabId)){
      mobileDeviceDebuggerTabs.delete(tabId);
      await chrome.debugger.detach({tabId}).catch(()=>{});
    }else if(mobileDeviceProfileTabs.has(tabId)){
      const profile=(await chrome.storage.local.get(GLOBAL_MOBILE_PROFILE_KEY))[GLOBAL_MOBILE_PROFILE_KEY];
      if(profile?.geo&&Number.isFinite(Number(profile.geo.latitude))&&Number.isFinite(Number(profile.geo.longitude)))
        await cdp(tabId,'Emulation.setGeolocationOverride',{latitude:Number(profile.geo.latitude),longitude:Number(profile.geo.longitude),accuracy:Math.max(100,Math.min(10000,Number(profile.geo.accuracy)||1200))}).catch(()=>{});
    }
  }else if(!sessions.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)&&!pointCaptureLeases.has(tabId)){
    mobileDeviceDebuggerTabs.delete(tabId);
    await chrome.debugger.detach({tabId}).catch(()=>{});
  }else{
    const profile=(await chrome.storage.local.get(GLOBAL_MOBILE_PROFILE_KEY))[GLOBAL_MOBILE_PROFILE_KEY];
    if(profile?.geo&&Number.isFinite(Number(profile.geo.latitude))&&Number.isFinite(Number(profile.geo.longitude)))
      await cdp(tabId,'Emulation.setGeolocationOverride',{latitude:Number(profile.geo.latitude),longitude:Number(profile.geo.longitude),accuracy:Math.max(100,Math.min(10000,Number(profile.geo.accuracy)||1200))}).catch(()=>{});
  }
  return {cleared:true};
}
async function applyGeoLocationToOpenTabs(location){
  const tabs=await chrome.tabs.query({});let applied=0,skipped=0,failed=0;
  for(const tab of tabs){if(!Number.isInteger(tab.id))continue;
    try{const result=await applyGeoLocationToTab(tab.id,location);if(result.applied)applied++;else skipped++;}
    catch(error){failed++;console.warn('AutoMate geolocation could not be applied to tab',tab.id,error.message);}
  }
  return {ok:true,applied,skipped,failed,total:tabs.length};
}
async function clearGeoLocationFromOpenTabs(){
  const tabs=await chrome.tabs.query({});let cleared=0,failed=0;
  for(const tab of tabs){if(!Number.isInteger(tab.id))continue;
    try{const result=await clearGeoLocationFromTab(tab.id);if(result.cleared)cleared++;}
    catch(_){failed++;}
  }
  return {ok:true,cleared,failed,total:tabs.length};
}
async function applySavedGeoLocation(tabId){
  const location=(await chrome.storage.local.get('geoSyncLocation')).geoSyncLocation;
  if(location?.enabled)try{await applyGeoLocationToTab(tabId,location);}catch(error){console.warn('AutoMate saved geolocation could not be applied:',error.message);}
}
async function applyGlobalMobileProfileToOpenTabs(profile){
  const tabs=await chrome.tabs.query({});
  let applied=0,skipped=0,failed=0;
  for(const tab of tabs){
    if(!Number.isInteger(tab.id))continue;
    try{const result=await applyMobileDeviceToTab(tab.id,profile);if(result.applied)applied++;else skipped++;}
    catch(_){failed++;}
  }
  return {applied,skipped,failed,total:tabs.length};
}
async function resetGlobalMobileProfileOnOpenTabs(){
  const tabs=await chrome.tabs.query({});
  let reset=0,skipped=0,failed=0;
  for(const tab of tabs){
    if(!Number.isInteger(tab.id))continue;
    try{const result=await resetMobileDeviceForTab(tab.id);if(result.reset)reset++;else skipped++;}
    catch(_){failed++;}
  }
  return {reset,skipped,failed,total:tabs.length};
}
async function applySavedGlobalMobileProfile(tabId){
  if(mobileProfileConfiguredTabs.has(tabId))return;
  const existing=mobileProfileApplyJobs.get(tabId);
  if(existing){await existing;return;}
  const job=(async()=>{
    const saved=(await chrome.storage.local.get(GLOBAL_MOBILE_PROFILE_KEY))[GLOBAL_MOBILE_PROFILE_KEY];
    if(saved?.browser&&saved?.version)await applyMobileDeviceToTab(tabId,saved);
  })().catch(()=>{}).finally(()=>mobileProfileApplyJobs.delete(tabId));
  mobileProfileApplyJobs.set(tabId,job);
  await job;
}
const pointCaptureKey=tabId=>'pointCapture:'+tabId;
async function readPointViewport(tabId){
  const result=await cdp(tabId,'Runtime.evaluate',{
    expression:'(() => ({width:innerWidth,height:innerHeight}))()',returnByValue:true});
  const viewport=AutoTabWorkflowSchema.normalizePointViewport(result?.result?.value);
  if(!viewport)throw new Error('Could not read this page’s coordinates. Open the extension on the page and record the position again.');
  return viewport;
}
async function waitForStablePointViewport(tabId,expected=null,check=()=>{}){
  const began=Date.now(),deadline=began+2200;
  let previous=null,stable=0;
  while(Date.now()<=deadline){
    check();
    const viewport=await readPointViewport(tabId);
    check();
    const matches=!expected||(Math.abs(viewport.width-expected.width)<=1&&Math.abs(viewport.height-expected.height)<=1);
    stable=previous&&viewport.width===previous.width&&viewport.height===previous.height?stable+1:0;
    previous=viewport;
    // Attach can add browser chrome and resize the page. Give it time before
    // accepting a point; never subtract a guessed native-banner height.
    if(matches&&stable>=3&&Date.now()-began>=500)return viewport;
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  throw new Error(expected?'The page size changed since this position was recorded. Keep the same window size and zoom, then record the position again.':'The page is still resizing. Wait for it to settle, then record the position again.');
}
function publicPointLease(lease){return {tabId:lease.tabId,token:lease.token,pointViewport:lease.pointViewport,attached:!!lease.attached};}
async function destroyPointLease(lease){
  if(lease.cleanupPromise)return lease.cleanupPromise;
  lease.releasing=true;
  lease.cleanupPromise=(async()=>{
    if(lease.timer!==null){clearTimeout(lease.timer);lease.timer=null;}
    if(lease.attached){lease.attached=false;try{await chrome.debugger.detach({tabId:lease.tabId});}catch(_){} }
    const saved=(await chrome.storage.session.get(pointCaptureKey(lease.tabId)))[pointCaptureKey(lease.tabId)];
    if(saved?.token===lease.token)await chrome.storage.session.remove(pointCaptureKey(lease.tabId));
    if(pointCaptureLeases.get(lease.tabId)===lease)pointCaptureLeases.delete(lease.tabId);
  })();
  return lease.cleanupPromise;
}
async function preparePointCapture(tabId){
  if(!Number.isInteger(tabId))throw new Error('Choose a webpage before recording a position.');
  if(sessions.has(tabId)||startingTabs.has(tabId)||pointCaptureLeases.has(tabId))throw new Error('Stop the current automation or recording before recording a position.');
  if(pendingStops.has(tabId))await pendingStops.get(tabId);
  const tab=await chrome.tabs.get(tabId);
  if(!/^https?:\/\//i.test(tab.url||''))throw new Error('Position recording requires a normal HTTP(S) webpage.');
  // A reloaded worker can retain metadata for its own old attachment. The
  // debugger API only permits detaching this extension's own attachment.
  const stale=(await chrome.storage.session.get(pointCaptureKey(tabId)))[pointCaptureKey(tabId)];
  if(stale?.token)await releasePointCapture(stale);
  if(sessions.has(tabId)||startingTabs.has(tabId)||pointCaptureLeases.has(tabId))throw new Error('This tab became busy. Stop it before recording a position.');
  const lease={tabId,token:crypto.randomUUID(),pointViewport:null,at:Date.now(),attached:false,prepared:false,cancelled:false,releasing:false,timer:null,cleanupPromise:null,ready:null};
  pointCaptureLeases.set(tabId,lease);
  lease.ready=(async()=>{
    await chrome.storage.session.set({[pointCaptureKey(tabId)]:publicPointLease(lease)});
    if(!mobileDeviceDebuggerTabs.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');lease.attached=true;}
    const check=()=>{if(lease.cancelled||pointCaptureLeases.get(tabId)!==lease)throw new Error('Position recording was cancelled.');};
    check();lease.pointViewport=await waitForStablePointViewport(tabId,null,check);check();
    const current=await chrome.tabs.get(tabId);check();
    if(current.url!==tab.url)throw new Error('The page navigated while preparing position recording. Start again on the current page.');
    await chrome.storage.session.set({[pointCaptureKey(tabId)]:publicPointLease(lease)});
    check();lease.prepared=true;
    lease.timer=setTimeout(()=>{
      void releasePointCapture(publicPointLease(lease)).finally(()=>actionRecorder.stop(tabId,'Position recording expired. Earlier steps were saved.')).catch(()=>{});
    },35*60*1000);
    return publicPointLease(lease);
  })();
  try{return await lease.ready;}
  catch(error){await destroyPointLease(lease).catch(()=>{});throw error;}
}
async function releasePointCapture(reference){
  if(!reference||!Number.isInteger(reference.tabId)||typeof reference.token!=='string')return;
  const lease=pointCaptureLeases.get(reference.tabId);
  if(lease){
    if(lease.token!==reference.token)return;
    lease.cancelled=true;
    try{await lease.ready;}catch(_){}
    await destroyPointLease(lease);return;
  }
  const pending=stalePointReleaseJobs.get(reference.tabId);
  if(pending){await pending.promise;return;}
  const task={token:reference.token,promise:null};
  task.promise=(async()=>{
    const key=pointCaptureKey(reference.tabId),saved=(await chrome.storage.session.get(key))[key];
    if(saved?.token!==reference.token||pointCaptureLeases.has(reference.tabId)||sessions.has(reference.tabId)||startingTabs.has(reference.tabId))return;
    if(saved.attached!==false){try{await chrome.debugger.detach({tabId:reference.tabId});}catch(_){}}
    const current=(await chrome.storage.session.get(key))[key];
    if(current?.token===reference.token&&!pointCaptureLeases.has(reference.tabId))await chrome.storage.session.remove(key);
  })();
  stalePointReleaseJobs.set(reference.tabId,task);
  try{await task.promise;}finally{if(stalePointReleaseJobs.get(reference.tabId)===task)stalePointReleaseJobs.delete(reference.tabId);}

}
async function cleanupStalePointCaptures(){
  const saved=await chrome.storage.session.get(null);
  for(const [key,lease] of Object.entries(saved)){
    if(!key.startsWith('pointCapture:')||pointCaptureLeases.has(lease?.tabId))continue;
    await releasePointCapture(lease);
    await actionRecorder.stop(lease.tabId,'Position recording ended because the extension restarted. Earlier steps were saved.');
  }
  const selected=saved.pendingPicker;
  if(selected&&pendingPicker?.requestId!==selected.requestId)await cancelPendingPicker(selected);
}
let hubServices=null,hubPromise=null;
function getHubServices(){
  if(hubServices)return Promise.resolve(hubServices);
  if(hubPromise)return hubPromise;
  hubPromise=(async()=>{
    const store=AutoTabHubStore.create({chrome,indexedDB:globalThis.indexedDB});
    await store.init();
    const conditions=AutoTabConditions.create({cdp}),recovery=AutoTabRecovery.create({cdp});
    const checkpoints=AutoTabCheckpoints.create({cdp,store});
    const runner=AutoTabWorkflowEngine.create({store,conditions,recovery,checkpoints,isAlive,
      executeStep:executeWorkflowAction,stop:stopAutomation,saveTabConfig,pauseCore:pauseCoreAutomation,resumeCore:resumeCoreAutomation});
    await runner.init();hubServices={store,conditions,recovery,checkpoints,runner};return hubServices;
  })().catch(error=>{hubPromise=null;throw error;});
  return hubPromise;
}

const aliases = {
  ' ':'Space',Spacebar:'Space',Esc:'Escape',Left:'ArrowLeft',Right:'ArrowRight',
  Up:'ArrowUp',Down:'ArrowDown',Del:'Delete',Return:'Enter'
};
const named = {
  Enter:[13,'Enter','Enter'],Tab:[9,'Tab','Tab'],Escape:[27,'Escape','Escape'],
  Space:[32,'Space',' '],Backspace:[8,'Backspace','Backspace'],Delete:[46,'Delete','Delete'],
  Insert:[45,'Insert','Insert'],Home:[36,'Home','Home'],End:[35,'End','End'],
  PageUp:[33,'PageUp','PageUp'],PageDown:[34,'PageDown','PageDown'],
  ArrowLeft:[37,'ArrowLeft','ArrowLeft'],ArrowUp:[38,'ArrowUp','ArrowUp'],
  ArrowRight:[39,'ArrowRight','ArrowRight'],ArrowDown:[40,'ArrowDown','ArrowDown']
};
const punct = {
  Semicolon:[186,';'],Equal:[187,'='],Comma:[188,','],Minus:[189,'-'],
  Period:[190,'.'],Slash:[191,'/'],Backquote:[192,'`'],BracketLeft:[219,'['],
  Backslash:[220,'\\'],BracketRight:[221,']'],Quote:[222,"'"]
};
function keyInfo(config) {
  let key = aliases[config.key] || config.key;
  let code = config.code;
  let vk;
  const printable=typeof key==='string' && [...key].length===1;
  if (/^Key[A-Z]$/.test(code)) {vk=code.charCodeAt(3);key=printable?key:code.slice(3).toLowerCase();}
  else if (/^Digit[0-9]$/.test(code)) {vk=code.charCodeAt(5);key=printable?key:code.slice(5);}
  else if (/^Numpad[0-9]$/.test(code)) {vk=96+Number(code.slice(6));key=code.slice(6);}
  else if (/^F([1-9]|1[0-2])$/.test(code)) {vk=111+Number(code.slice(1));key=code;}
  else if (named[key]) {[vk,code,key]=named[key];}
  else if (punct[code]) {vk=punct[code][0];key=printable?key:punct[code][1];}
  else throw new Error('Unsupported key. Choose a letter, number, arrow, F-key or standard control key.');
  if (code === 'Space') key=' ';
  if (config.modifiers.shift) {
    const shifted={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')',
      ';':':','=':'+', ',':'<','-':'_','.':'>','/':'?','`':'~','[':'{','\\':'|',']':'}',"'":'\"'};
    if (/^\p{L}$/u.test(key)) key=key.toUpperCase();
    else if (!/^Numpad/.test(code) && shifted[key]) key=shifted[key];
  }
  let text = '';
  if (!config.modifiers.ctrl && !config.modifiers.alt && key.length===1) text=key;
  if (key==='Enter' && !config.modifiers.ctrl && !config.modifiers.alt) text='\r';
  return {key,code,vk,text};
}
const mods = [
  {flag:'ctrl',bit:2, code:'ControlLeft',key:'Control',vk:17},
  {flag:'alt',bit:1,code:'AltLeft',key:'Alt',vk:18},
  {flag:'shift',bit:8,code:'ShiftLeft',key:'Shift',vk:16}
];
const eventParams = (k,type,bit,extra={}) => ({type,key:k.key,code:k.code,
  windowsVirtualKeyCode:k.vk,nativeVirtualKeyCode:k.vk,modifiers:bit,...extra});

async function down(s) {
  const tab=s.tabId, info=keyInfo(s.config);
  s.downKeys=[]; s.mainDown=false;
  let mask=0;
  for (const m of mods) {
    if (s.config.modifiers[m.flag]) {
      mask|=m.bit;
      s.modMask=mask;
      s.downKeys.push(m);
      await cdp(tab,'Input.dispatchKeyEvent',eventParams(m,'rawKeyDown',mask));
    }
  }
  s.mainDown=true;s.downInfo=info;s.modMask=mask;
  await cdp(tab,'Input.dispatchKeyEvent',eventParams(info,'keyDown',mask,info.text ? {text:info.text,unmodifiedText:info.text} : {}));
}
async function up(s) {
  if (!s.mainDown && !s.downKeys?.length) return;
  const tab=s.tabId;
  let mask=s.modMask||0;
  if (s.mainDown) {
    s.mainDown=false;
    try {await cdp(tab,'Input.dispatchKeyEvent',eventParams(s.downInfo,'keyUp',mask));} catch (_) {}
  }
  for (const m of [...(s.downKeys||[])].reverse()) {
    mask&=~m.bit;
    try {await cdp(tab,'Input.dispatchKeyEvent',eventParams(m,'keyUp',mask));} catch (_) {}
  }
  s.downKeys=[];s.modMask=0;
}
async function tapKey(s) {try {await down(s);} finally {await up(s);}}

// Only one key or mouse action can dispatch at a time. This prevents D from
// interleaving with C's keyDown/keyUp (or any held modifier keys).
function serializedAction(s, fn) {
  // Serialize only the inputs inside this tab. Other tab queues run concurrently.
  const job = s.inputQueue.then(async () => {
    if (!isAlive(s)||s.workflowState?.paused) return false;
    await fn();
    return true;
  });
  s.inputQueue = job.catch(() => {});
  return job;
}


async function waitForSmartElement(owner,click){
  const rule={...AutoTabSmart.normalize(click.smart),selector:click.selector};
  const deadline=Date.now()+rule.timeoutMs;
  owner.waitingFor=rule.by==='text'?rule.text:'selected element';
  let lastReason='No matching element yet.';
  try{
    while(isAlive(owner)){
      const result=await cdp(owner.tabId,'Runtime.evaluate',{
        expression:'('+AutoTabSmart.probe.toString()+')('+JSON.stringify(rule)+')',returnByValue:true});
      if(!isAlive(owner))return null;
      const value=result?.result?.value;
      if(value?.found && Number.isFinite(value.x)&&Number.isFinite(value.y))return {x:value.x,y:value.y};
      if(value?.fatal)throw new Error(value.reason||'Invalid smart detection rule.');
      lastReason=value?.reason||lastReason;
      const remaining=deadline-Date.now();
      if(remaining<=0)throw new Error('Smart detection timed out: '+lastReason);
      if(!await waitForBurst(owner,Math.min(rule.pollMs,remaining)))return null;
    }
    return null;
  }finally{owner.waitingFor='';}
}
async function resolvePoint(s,owner=null) {
  const c=s.config.click;
  if(c.target==='smart'){
    if(!owner)throw new Error('Smart detection requires an active automation session.');
    return waitForSmartElement(owner,c);
  }
  if (c.target==='cursor') {
    // CDP only targets this tab. Tracker uses mouse/pointer movement in that
    // tab's page (including embedded frames), never the system-wide pointer.
    const result = await cdp(s.tabId, 'Runtime.evaluate', {
      expression: '(() => { const p=window.__automateCursorV18?.last; return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? {x:p.x,y:p.y} : null; })()',
      returnByValue:true,
    });
    const point = result?.result?.value;
    return point && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
  }
  if(c.target==='point'){
    if(Number.isInteger(c.pickedTabId)&&c.pickedTabId!==s.tabId)throw new Error('This recorded position belongs to a different tab. Record it again in this tab.');
    let viewport=await readPointViewport(s.tabId);
    if(c.pointViewport&&(Math.abs(viewport.width-c.pointViewport.width)>1||Math.abs(viewport.height-c.pointViewport.height)>1)){
      viewport=await waitForStablePointViewport(s.tabId,c.pointViewport,()=>{
        if(owner&&!isAlive(owner))throw new Error('Position playback was stopped.');
      });
    }
    if(!Number.isFinite(c.x)||!Number.isFinite(c.y)||c.x<0||c.y<0||c.x>=viewport.width||c.y>=viewport.height)
      throw new Error('The recorded position is outside this page. Record the position again in the current window.');
    return {x:c.x,y:c.y};
  }
  if (!c.selector.trim()) throw new Error('Pick an element first or enter a CSS selector.');
  if (c.pickedTabId!==null && c.pickedTabId!==s.tabId) throw new Error('This element belongs to a different tab. Pick again.');
  const expression = `(() => { try {
    const parts=${JSON.stringify(c.selector)}.split(/\\s*>>>\\s*/);
    let root=document,el;
    for(let i=0;i<parts.length;i++){
      el=root.querySelector(parts[i]);
      if(!el){
        // A page may rebuild its DOM after an element was picked, invalidating
        // a positional CSS path. Recover only from one strong, non-sensitive match.
        const recovery=(function pageProbe(request, directElement=null) {
    const clean=(value,max=80)=>String(value??'').replace(/[\\u0000-\\u001f\\u007f]/g,' ').replace(/\\s+/g,' ').trim()
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi,'[redacted]')
      .replace(/\\b(?:eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)?|[A-Za-z0-9_-]{40,}|\\d{12,})\\b/g,'[redacted]')
      .replace(/\\b(?:bearer\\s+\\S+|(?:token|secret|password|api[_-]?key)\\s*[:=]\\s*\\S+)/gi,'[redacted]').slice(0,max);
    const stable=value=>{const result=clean(value);return result.includes('[redacted]')?'':result;};
    const parentOf=el=>el?.parentElement||el?.getRootNode?.()?.host||null;
    const normalize=value=>clean(value,200).normalize('NFKC').toLocaleLowerCase().replace(/[^\\p{L}\\p{N}\\s]/gu,' ').replace(/\\s+/g,' ').trim();
    function sensitive(el) {
      for(let node=el;node instanceof Element;node=parentOf(node)){
        if(node.hasAttribute('data-private')||node.hasAttribute('data-sensitive')||node.matches('[data-automate-recorder],[data-automate-recovery-preview]'))return true;
        if(node.localName==='input'&&['password','file','hidden'].includes(node.type))return true;
        if(/(?:^|\\s)(?:cc-[^\\s]+|one-time-code|current-password|new-password)(?:\\s|$)/i.test(node.getAttribute('autocomplete')||''))return true;
        if(['input','textarea'].includes(node.localName)){
          const identity=[node.id,node.getAttribute('name'),node.getAttribute('aria-label'),...[...(node.labels||[])].map(label=>label.textContent||'')].join(' ').replace(/[^a-z0-9]/gi,'');
          if(/password|passwd|passcode|onetimecode|verificationcode|cardnumber|creditcard|cardsecuritycode|cardverification|cardexpiry|cardexpiration|ccnumber|ccexp|otp|cvv|cvc|authtoken|accesstoken|refreshtoken|apikey|clientsecret/i.test(identity))return true;
        }
      }
      return false;
    }
    function roleOf(el) {
      const role=el.getAttribute('role');if(role)return clean(role,30);
      if(el.matches('button,input[type="button"],input[type="submit"],input[type="reset"]'))return 'button';
      if(el.matches('a[href]'))return 'link';
      if(el.localName==='select')return 'combobox';
      if(el.localName==='input'&&['checkbox','radio'].includes(el.type))return el.type;
      if(el.matches('input,textarea,[contenteditable="true"]'))return 'textbox';
      return '';
    }
    function visibleText(el) {
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let text='',node,seen=0;
      while((node=walker.nextNode())&&seen++<100&&text.length<200){
        const owner=node.parentElement;
        if(!owner||owner.closest('[aria-hidden="true"],[hidden],script,style,template'))continue;
        const style=getComputedStyle(owner);if(style.display==='none'||style.visibility!=='visible'||Number(style.opacity)===0)continue;
        text+=' '+node.data;
      }
      return clean(text);
    }
    function nameOf(el) {
      const labelled=el.getAttribute('aria-labelledby');
      if(labelled){
        const root=el.getRootNode();
        const text=labelled.trim().split(/\\s+/).slice(0,5).map(id=>{
          const label=root.getElementById?.(id)||document.getElementById(id);return label&&!sensitive(label)?visibleText(label):'';
        }).join(' ');
        if(text.trim())return clean(text);
      }
      const aria=el.getAttribute('aria-label');if(aria)return clean(aria);
      if(el.localName==='input'&&['button','submit','reset'].includes(el.type))return clean(el.getAttribute('value')||el.getAttribute('title')||'');
      if(el.matches('input,textarea,select')){
        return clean([...(el.labels||[])].slice(0,3).map(label=>visibleText(label)).join(' ')||el.getAttribute('title')||'');
      }
      if(el.matches('button,a[href],[role="button"],[role="link"],summary'))return visibleText(el);
      return clean(el.getAttribute('title')||'');
    }
    const safeIdentifier=value=>typeof value==='string'&&value.length<=80&&stable(value)===value;
    function selectorInRoot(el,root) {
      const unique=selector=>{try{return root.querySelectorAll(selector).length===1&&root.querySelector(selector)===el;}catch(_){return false;}};
      if(safeIdentifier(el.id)){const value='#'+CSS.escape(el.id);if(unique(value))return value;}
      for(const attr of ['data-testid','data-test','data-cy']){
        const value=el.getAttribute(attr);if(!safeIdentifier(value))continue;
        const selector=CSS.escape(el.localName)+'['+attr+'="'+CSS.escape(value)+'"]';if(unique(selector))return selector;
      }
      const parts=[];
      for(let node=el;node instanceof Element;node=node.parentElement){
        if(safeIdentifier(node.id)){
          const id='#'+CSS.escape(node.id);if(root.querySelectorAll(id).length===1){parts.unshift(id);break;}
        }
        let index=1;for(let prev=node.previousElementSibling;prev;prev=prev.previousElementSibling)if(prev.localName===node.localName)index++;
        parts.unshift(CSS.escape(node.localName)+':nth-of-type('+index+')');
      }
      const selector=parts.join(' > ');return unique(selector)?selector:'';
    }
    function cssPath(el) {
      const parts=[];
      for(let node=el;node;){const root=node.getRootNode();const selector=selectorInRoot(node,root);if(!selector)return '';parts.unshift(selector);node=root instanceof ShadowRoot?root.host:null;}
      const selector=parts.join(' >>> ');return selector.length<=1000?selector:'';
    }
    function queryAllPath(value) {
      const parts=[];let part='',quote='',escaped=false,depth=0;
      for(let i=0;i<value.length;i++){
        const c=value[i];
        if(escaped){part+=c;escaped=false;continue;}
        if(c==='\\\\'){part+=c;escaped=true;continue;}
        if(quote){part+=c;if(c===quote)quote='';continue;}
        if(c==='"'||c==="'"){quote=c;part+=c;continue;}
        if(c==='['||c==='(')depth++;if(c===']'||c===')')depth--;
        if(!depth&&value.slice(i,i+3)==='>>>'){parts.push(part.trim());part='';i+=2;continue;}
        part+=c;
      }
      parts.push(part.trim());if(parts.some(p=>!p))return [];
      let roots=[document],matches=[];
      for(let i=0;i<parts.length;i++){
        document.querySelector(parts[i]);
        matches=[...new Set(roots.flatMap(root=>[...root.querySelectorAll(parts[i])]))];
        if(i<parts.length-1)roots=matches.map(el=>el.shadowRoot).filter(Boolean);
      }
      return matches;
    }
    function fingerprint(el, suppliedSelector='') {
      if(!(el instanceof Element)||sensitive(el))return null;
      const parent=parentOf(el),rect=el.getBoundingClientRect();
      let testId='',testAttribute='';
      for(const attr of ['data-testid','data-test','data-cy']){const value=el.getAttribute(attr);if(value&&safeIdentifier(value)){testId=value;testAttribute=attr;break;}}
      let parentTest='';for(const attr of ['data-testid','data-test','data-cy']){const value=parent?.getAttribute(attr);if(value&&safeIdentifier(value)){parentTest=value;break;}}
      const name=nameOf(el);
      const context=normalize([name,el.getAttribute('type'),el.id].join(' '));
      const sensitiveAction=/(?:^|\\s)(?:delete|remove|purchase|buy|pay|payment|checkout|submit|send|transfer|unsubscribe|cancel subscription|close account|reset account|confirm order)(?:\\s|$)/i.test(context);
      const selector=suppliedSelector&&suppliedSelector.length<=1000&&!clean(suppliedSelector,1100).includes('[redacted]')&&!/\\[\\s*value\\s*=/i.test(suppliedSelector)?suppliedSelector:cssPath(el);
      const attrs={};for(const attr of ['type','name','title']){const value=stable(el.getAttribute(attr)||'');if(value)attrs[attr]=value;}
      const siblings=el.parentElement?[...el.parentElement.children]:[el];
      return {version:1,origin:location.origin,selector,tag:el.localName,id:stable(el.id),testId,testAttribute,
        role:roleOf(el),name,attributes:attrs,parent:{tag:parent?.localName||'',id:stable(parent?.id||''),testId:parentTest,role:parent?roleOf(parent):''},
        position:{index:siblings.indexOf(el),siblings:siblings.length},
        bounds:{x:Math.round(rect.x),y:Math.round(rect.y),width:Math.round(rect.width),height:Math.round(rect.height)},sensitiveAction};
    }
    function eligibility(el) {
      if(!el.isConnected||sensitive(el))return false;
      for(let node=el;node instanceof Element;node=parentOf(node)){
        const style=getComputedStyle(node);
        if(node.hidden||node.hasAttribute('inert')||node.getAttribute('aria-hidden')==='true'||node.getAttribute('aria-disabled')==='true'||
          style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||Number(style.opacity)===0||style.pointerEvents==='none')return false;
      }
      if(el.matches(':disabled'))return false;
      const r=el.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;
      const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
      if(right<=left||bottom<=top)return true; // Preview may explicitly scroll it into view.
      const x=(left+right)/2,y=(top+bottom)/2;
      let hit=document.elementFromPoint(x,y);
      while(hit?.shadowRoot){const deeper=hit.shadowRoot.elementFromPoint(x,y);if(!deeper||deeper===hit)break;hit=deeper;}
      while(hit&&hit!==el)hit=parentOf(hit);
      return hit===el;
    }
    function similarity(original,current) {
      let score=0;const reasons=[];
      const add=(points,reason)=>{score+=points;reasons.push(reason);};
      if(original.testId&&current.testId===original.testId)add(30,'Same stable test attribute');
      else if(original.id&&current.id===original.id)add(30,'Same stable element ID');
      const a=normalize(original.name),b=normalize(current.name);
      if(a&&a===b)add(25,'Same accessible label');
      else if(a&&b){
        const families=[['continue','next','next step','proceed','go next'],['previous','back','go back'],['save','save changes','apply changes'],['search','find']];
        if(families.some(family=>family.includes(a)&&family.includes(b)))add(18,'Related control label');
        else{
          const wordsA=new Set(a.split(' ')),wordsB=new Set(b.split(' '));
          const overlap=[...wordsA].filter(word=>word.length>2&&wordsB.has(word)).length;
          if(overlap)add(Math.min(18,Math.round(18*overlap/Math.max(wordsA.size,wordsB.size))),'Similar label words');
        }
      }
      if(original.tag&&original.tag===current.tag)add(10,'Same element type');
      if(original.role&&original.role===current.role)add(10,'Same accessible role');
      const parentA=original.parent||{},parentB=current.parent||{};
      if((parentA.testId&&parentA.testId===parentB.testId)||(parentA.id&&parentA.id===parentB.id))add(12,'Same stable container');
      else if(parentA.tag&&parentA.tag===parentB.tag)add(3,'Similar container type');
      const attrsA=original.attributes||{},attrsB=current.attributes||{};
      const attrMatches=['type','name','title'].filter(key=>attrsA[key]&&attrsA[key]===attrsB[key]).length;
      if(attrMatches)add(Math.min(5,attrMatches*2),'Matching stable attributes');
      const positionA=original.position||{},positionB=current.position||{};
      if(Number.isFinite(positionA.index)&&positionA.index===positionB.index)add(5,'Same relative DOM position');
      const boundsA=original.bounds||{},boundsB=current.bounds||{};
      if(Number.isFinite(boundsA.x)&&Math.hypot(boundsA.x-boundsB.x,boundsA.y-boundsB.y)<120)add(3,'Nearby original position');
      return {score:Math.min(100,score),reasons};
    }
    function candidates(original) {
      if(!original||original.version!==1)return {candidates:[],ambiguous:false,code:'NO_FINGERPRINT',reason:'No saved element fingerprint is available. Pick the target again.'};
      if(original.origin!==location.origin)return {candidates:[],ambiguous:false,code:'ORIGIN_CHANGED',reason:'This page has a different origin. Select a target on this page explicitly.'};
      const roots=[document];let visited=0;
      for(let i=0;i<roots.length&&i<128;i++)for(const node of roots[i].querySelectorAll('*')){
        if(++visited>50000)break;if(node.shadowRoot)roots.push(node.shadowRoot);
      }
      const selectors='button,a[href],input:not([type="hidden"]),textarea,select,summary,[role="button"],[role="link"],[contenteditable="true"]';
      const results=[],seen=new Set();
      for(const root of roots)for(const el of root.querySelectorAll(selectors)){
        if(results.length>1000)break;if(!eligibility(el))continue;
        const next=fingerprint(el);if(!next?.selector||seen.has(next.selector))continue;
        const match=similarity(original,next);if(match.score<45)continue;
        seen.add(next.selector);
        let hash=2166136261;for(const c of next.selector)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
        results.push({id:'candidate-'+hash.toString(36),selector:next.selector,score:match.score,confidence:match.score,
          reasons:match.reasons,label:next.name||next.tag,fingerprint:next,sensitiveAction:next.sensitiveAction});
      }
      results.sort((a,b)=>b.score-a.score||a.selector.localeCompare(b.selector));
      const best=results.slice(0,5),ambiguous=best.length>1&&best[0].score-best[1].score<8;
      return {candidates:best,ambiguous,code:best.length?(ambiguous?'AMBIGUOUS_CANDIDATES':'CANDIDATES_FOUND'):'NO_RELIABLE_CANDIDATE',
        reason:best.length?(ambiguous?'Several similar elements were found. Review each target before choosing.':'A possible replacement was found. Review it before using it.'):'No sufficiently similar visible, enabled element was found. Pick a target manually.'};
    }
    function clearPreview() {
      window.__autoTabRecoveryPreview?.cleanup?.();
      return {ok:true};
    }
    function preview(selector) {
      clearPreview();
      const matches=queryAllPath(selector);
      if(matches.length!==1)return {ok:false,code:'PREVIEW_UNAVAILABLE',reason:'The proposed element is missing or no longer unique.'};
      const el=matches[0];if(!eligibility(el))return {ok:false,code:'PREVIEW_BLOCKED',reason:'The proposed element is hidden, disabled, covered or sensitive.'};
      el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const host=document.createElement('div');host.id='automate-recovery-preview';host.setAttribute('data-automate-recovery-preview','');
      Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'2147483646',pointerEvents:'none'});
      const shadow=host.attachShadow({mode:'open'}),box=document.createElement('div'),label=document.createElement('div');
      Object.assign(box.style,{position:'fixed',border:'3px solid #1764e8',borderRadius:'6px',background:'rgba(23,100,232,.10)',boxSizing:'border-box'});
      Object.assign(label.style,{position:'fixed',padding:'7px 10px',borderRadius:'6px',background:'#10213a',color:'#fff',font:'600 12px system-ui,sans-serif',maxWidth:'min(360px,calc(100vw - 16px))'});
      label.textContent='Suggested target · '+(nameOf(el)||el.localName)+' · Esc to dismiss';
      shadow.append(box,label);document.documentElement.append(host);
      function update(){
        if(!el.isConnected){cleanup();return;}
        const r=el.getBoundingClientRect();Object.assign(box.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
        Object.assign(label.style,{left:Math.max(8,Math.min(r.left,innerWidth-360))+'px',top:Math.max(8,r.top-36)+'px'});
      }
      function key(e){if(e.key==='Escape'){e.preventDefault();cleanup();}}
      function cleanup(){clearTimeout(timer);host.remove();document.removeEventListener('scroll',update,true);window.removeEventListener('resize',update);window.removeEventListener('pagehide',cleanup);document.removeEventListener('keydown',key,true);if(window.__autoTabRecoveryPreview?.cleanup===cleanup)delete window.__autoTabRecoveryPreview;}
      const timer=setTimeout(cleanup,6000);window.__autoTabRecoveryPreview={cleanup};
      document.addEventListener('scroll',update,{capture:true,passive:true});window.addEventListener('resize',update);window.addEventListener('pagehide',cleanup,{once:true});document.addEventListener('keydown',key,true);update();
      return {ok:true,expiresMs:6000};
    }
    try {
      switch(request?.action){
        case 'capture':{
          const matches=directElement?[directElement]:queryAllPath(String(request.selector||''));
          if(matches.length!==1)return {ok:false,fingerprint:null,code:'TARGET_UNAVAILABLE'};
          const result=fingerprint(matches[0],String(request.selector||''));
          return {ok:!!result,fingerprint:result,code:result?'FINGERPRINT_CAPTURED':'SENSITIVE_TARGET'};
        }
        case 'suggest':return candidates(request.fingerprint);
        case 'preview':return preview(String(request.selector||''));
        case 'clearPreview':return clearPreview();
        default:return {ok:false,code:'UNKNOWN_RECOVERY_OPERATION'};
      }
    } catch (_) { return {ok:false,code:'RECOVERY_UNAVAILABLE',reason:'The element information is unavailable or its selector is invalid.',fingerprint:null,candidates:[],ambiguous:false}; }
  })({action:'suggest',fingerprint:${JSON.stringify(c.fingerprint)}});
        const candidates=recovery?.candidates||[];
        const candidate=candidates.length===1&&!recovery.ambiguous?candidates[0]:null;
        const bounds=candidate?.fingerprint?.bounds;
        if(candidate&&candidate.score>=85&&!candidate.sensitiveAction&&bounds&&bounds.width>0&&bounds.height>0){
          const x=Math.max(0,Math.min(innerWidth-1,bounds.x+bounds.width/2));
          const y=Math.max(0,Math.min(innerHeight-1,bounds.y+bounds.height/2));
          if(x<innerWidth&&y<innerHeight)return {x,y,recovered:true};
        }
        return {error:'Selected element not found. The page may have changed; pick the element again.'};
      }
      if(i<parts.length-1){root=el.shadowRoot;if(!root)return {error:'Selected shadow root is unavailable. Pick again.'};}
    }
    if(el.localName==='canvas')return {error:'Record an exact position for this canvas. Use Record position or Record points.'};
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    if(!r.width || !r.height || style.visibility==='hidden' || style.visibility==='collapse' || style.display==='none' || style.pointerEvents==='none')return {error:'Selected element is hidden or does not accept pointer input'};
    if(el.matches(':disabled'))return {error:'Selected element is disabled'};
    const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
    if(right<=left || bottom<=top)return {error:'Selected element is outside the viewport'};
    const x=(left+right)/2,y=(top+bottom)/2;
    let hit=document.elementFromPoint(x,y);
    while(hit?.shadowRoot){const child=hit.shadowRoot.elementFromPoint(x,y);if(!child || child===hit)break;hit=child;}
    while(hit && hit!==el)hit=hit.parentElement||hit.getRootNode()?.host;
    if(!hit)return {error:'Selected element is covered by another element. Uncover it or pick again.'};
    return {x,y};
  } catch(e) {return {error:'Invalid or unavailable selector: '+String(e.message)}} })()`;
  const result=await cdp(s.tabId,'Runtime.evaluate',{expression,returnByValue:true});
  const value=result?.result?.value;
  if(!value || value.error || !Number.isFinite(value.x) || !Number.isFinite(value.y))
    throw new Error(value?.error || 'Could not locate element in this tab.');
  return {x:value.x,y:value.y};
}
async function tapClick(s,owner=null) {
  const point=await resolvePoint(s,owner);
  if (!point || (owner&&!isAlive(owner))) return false;
  const {x,y}=point;
  const button=s.config.click.button;
  const flags={left:1,right:2,middle:4}[button];
  try {
    const activeSession=owner||s;if(activeSession&&Number.isInteger(activeSession.tabId))activeSession.lastClickDispatchedAt=Date.now();
    await cdp(s.tabId,'Input.dispatchMouseEvent',{type:'mousePressed',x,y,button,buttons:flags,clickCount:1});
  } finally {
    // Release even if a page navigates or the press command fails partway through.
    try {await cdp(s.tabId,'Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button,buttons:0,clickCount:1});} catch (_) {}
  }
  return true;
}

// This function is serialized into the target page. Keep all DOM helpers inside.
function sequencePageAction(request){
  try{
    function query(selector){
      if(!selector)return null;
      const parts=[];let part='',quote='',escaped=false,depth=0;
      for(let i=0;i<selector.length;i++){
        const c=selector[i];
        if(escaped){part+=c;escaped=false;continue;}
        if(c==='\\'){part+=c;escaped=true;continue;}
        if(quote){part+=c;if(c===quote)quote='';continue;}
        if(c==='"'||c==="'"){quote=c;part+=c;continue;}
        if(c==='['||c==='(')depth++;if(c===']'||c===')')depth--;
        if(!depth&&selector.slice(i,i+3)==='>>>'){parts.push(part.trim());part='';i+=2;continue;}
        part+=c;
      }
      parts.push(part.trim());let root=document,el;
      for(let i=0;i<parts.length;i++){
        const matches=root.querySelectorAll(parts[i]);
        if(matches.length!==1)throw new Error(matches.length?'The target selector matches more than one element.':'The target element is missing.');
        el=matches[0];if(i<parts.length-1){root=el.shadowRoot;if(!root)throw new Error('The target shadow root is unavailable.');}
      }
      return el;
    }
    if(request.type==='scroll'){
      const el=request.selector?query(request.selector):window;
      if(el!==window&&!(el instanceof Element))return {error:'The scroll target is unavailable.'};
      el.scrollTo({left:request.x,top:request.y,behavior:'instant'});
      return {ok:true};
    }
    let el=request.selector?query(request.selector):document.activeElement;
    while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement;
    if(!el)return {error:'Choose a text field before replaying a text step.'};
    let sensitive=false;
    for(let node=el;node;node=node.parentElement||node.getRootNode()?.host){
      const autocomplete=node.getAttribute('autocomplete')||'';
      const identity=[node.getAttribute('name')||'',node.id||'',node.getAttribute('aria-label')||'',
        ...[...(node.labels||[])].map(label=>label.textContent||'')].join(' ').replace(/[^a-z0-9]/gi,'');
      if(node.hasAttribute('data-private')||node.hasAttribute('data-sensitive')||
        /(?:^|\s)(?:cc-[^\s]+|one-time-code|current-password|new-password)(?:\s|$)/i.test(autocomplete)||
        (['input','textarea'].includes(node.localName)&&/(?:password|passwd|passcode|onetimecode|verificationcode|cardnumber|creditcard|cardsecuritycode|cardverification|cardexpiry|cardexpiration|ccnumber|ccexp|otp|cvv|cvc)/i.test(identity)))sensitive=true;
    }
    const input=el.localName==='input',textarea=el.localName==='textarea';
    if(sensitive||(input&&['password','file'].includes(el.type)))return {error:'Text replay is disabled for sensitive fields.'};
    if(!(textarea||(input&&['text','search','url','tel','email','number'].includes(el.type))||el.isContentEditable))return {error:'The text target is not an editable text field.'};
    if(el.matches(':disabled')||el.readOnly||el.closest('[inert]'))return {error:'The text target is disabled or read-only.'};
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});el.focus({preventScroll:true});
    let focused=document.activeElement;
    while(focused?.shadowRoot?.activeElement)focused=focused.shadowRoot.activeElement;
    if(focused!==el)return {error:'The text field could not receive focus.'};
    if(input||textarea){
      if(request.replace)el.select();
      else{try{el.setSelectionRange(el.value.length,el.value.length);}catch(_){}}
    }else{
      const range=document.createRange();range.selectNodeContents(el);
      if(!request.replace)range.collapse(false);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    }
    return {ok:true};
  }catch(_){return {error:'The sequence target is missing, ambiguous or has an invalid selector.'};}
}
async function replaySequencePageAction(owner,step){
  const request=step.type==='scroll'?{type:'scroll',...step.scroll}:{type:'text',selector:step.click.selector,replace:step.replace};
  const result=await cdp(owner.tabId,'Runtime.evaluate',{
    expression:'('+sequencePageAction.toString()+')('+JSON.stringify(request)+')',returnByValue:true});
  if(!isAlive(owner))return;
  const value=result?.result?.value;
  if(!value?.ok)throw new Error(value?.error||'The sequence page action could not run.');
  if(step.type==='text')await cdp(owner.tabId,'Input.insertText',{text:step.text});
}

// Auto Scroll: mouseWheel input via CDP, isolated to this exact tab.
// A wheel event's delta is a pixel distance, not a DOM scrollTop mutation.
// Many sites use wheel listeners (including nested panels) rather than document scroll.
function nextScrollInterval(c) {
  if (!c.random) return c.intervalMs;
  const lo=Math.min(c.minMs,c.maxMs),hi=Math.max(c.minMs,c.maxMs);
  return lo + Math.floor(Math.random()*(hi-lo+1));
}
async function scrollWheel(s) {
  const c=s.config.scroll;
  const result=await cdp(s.tabId,'Runtime.evaluate',{
    expression:'(() => ({width:Math.max(1,innerWidth),height:Math.max(1,innerHeight),pointer:window.__automateCursorV18?.last||null}))()',
    returnByValue:true
  });
  const v=result?.result?.value;
  if(!v || !Number.isFinite(v.width) || !Number.isFinite(v.height)) throw new Error('Could not read the current tab viewport.');
  const center={x:v.width/2,y:v.height/2};
  const point=c.target==='cursor' && v.pointer && Number.isFinite(v.pointer.x) && Number.isFinite(v.pointer.y) ? v.pointer : center;
  const x=Math.min(Math.max(1,point.x),Math.max(1,v.width-1));
  const y=Math.min(Math.max(1,point.y),Math.max(1,v.height-1));
  const value=120*c.steps;
  const deltaX=c.direction==='left'?-value:c.direction==='right'?value:0;
  const deltaY=c.direction==='up'?-value:c.direction==='down'?value:0;
  s.lastScrollDispatchedAt=Date.now();
  await cdp(s.tabId,'Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX,deltaY,modifiers:0,pointerType:'mouse'});
}
// A small series of CDP wheel inputs approximates smooth scrolling without injecting
// webpage automation code. Timer waits are cancellable; each tab remains isolated.
// Unlike requestAnimationFrame, this approach does not depend on foreground rendering.
const scrollRandomInt=(min,max)=>Math.floor(Math.random()*(max-min+1))+min;
const smoothProfiles={
  relaxed:{distance:[145,390],duration:[850,1400],pause:[1550,3500]},
  balanced:{distance:[210,620],duration:[550,1050],pause:[850,2500]},
  active:{distance:[320,850],duration:[400,740],pause:[480,1400]}
};
async function smoothScrollMetrics(s){
  const result=await cdp(s.tabId,'Runtime.evaluate',{
    expression:`(() => { const width=Math.max(innerWidth,1),height=Math.max(innerHeight,1),p=${s.config.scroll.target==='cursor'?'window.__automateCursorV18?.last':'null'}; const x=p&&Number.isFinite(p.x)?Math.min(Math.max(1,p.x),Math.max(1,width-1)):width/2; const y=p&&Number.isFinite(p.y)?Math.min(Math.max(1,p.y),Math.max(1,height-1)):height/2; let el=document.elementFromPoint(x,y); while(el?.shadowRoot){const child=el.shadowRoot.elementFromPoint(x,y);if(!child||child===el)break;el=child;} let scroller=null; for(let node=el;node;){const style=getComputedStyle(node);if(node.scrollHeight>node.clientHeight+2&&/(auto|scroll|overlay)/.test(style.overflowY)){scroller=node;break;}const root=node.getRootNode?.();node=node.parentElement||(root instanceof ShadowRoot?root.host:null);} const root=document.scrollingElement||document.documentElement,target=scroller||root; return {width,height,x,y,yPosition:target.scrollTop,max:Math.max(0,target.scrollHeight-target.clientHeight)}; })()`,
    returnByValue:true
  });
  const v=result?.result?.value;
  if(!v || !Number.isFinite(v.max) || !Number.isFinite(v.yPosition) || !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.width) || !Number.isFinite(v.height))
    throw new Error('Could not read page scroll bounds.');
  return v;
}
async function smoothRandomWheel(s){
  if(!isAlive(s))return false;
  const bounds=await smoothScrollMetrics(s);
  if(bounds.max<3)return false; // A short page has nowhere to move.
  if(s.smoothDirection!==1 && s.smoothDirection!==-1)s.smoothDirection=1;
  if(bounds.yPosition<=12)s.smoothDirection=1;
  else if(bounds.yPosition>=bounds.max-12)s.smoothDirection=-1;
  else if(s.smoothMoves>3 && Math.random()<0.075)s.smoothDirection*=-1;
  const style=smoothProfiles[s.config.scroll.smoothSpeed]||smoothProfiles.balanced;
  const distance=Math.min(scrollRandomInt(...style.distance),Math.max(2, s.smoothDirection===1?bounds.max-bounds.yPosition:bounds.yPosition));
  const direction=s.smoothDirection;
  const duration=scrollRandomInt(...style.duration);
  const slices=Math.max(8,Math.min(19,Math.round(duration/58)));
  const interval=Math.max(30,Math.round(duration/slices));
  const easing=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  let previous=0;
  for(let i=1;i<=slices;i++){
    if(!isAlive(s)||s.workflowState?.paused||s.navigationPending)return false;
    const current=easing(i/slices);
    const delta=direction*distance*(current-previous);
    previous=current;
    s.lastScrollDispatchedAt=Date.now();
    await cdp(s.tabId,'Input.dispatchMouseEvent',{
      type:'mouseWheel',x:bounds.x,y:bounds.y,
      deltaX:0,deltaY:delta,modifiers:0,pointerType:'mouse'
    });
    if(i<slices && !await waitForBurst(s,interval))return false;
  }
  s.smoothMoves=(s.smoothMoves||0)+1;
  return true;
}
async function runScroll(s,resuming=false) {
  const c=s.config.scroll;
  try {
    if(!resuming&&c.delayMs>0 && !await waitForBurst(s,c.delayMs))return;
    s.scrollStartedAt=s.scrollStartedAt||Date.now();
    const services=c.stopCondition?await getHubServices():null;
    while(isAlive(s)&&!s.workflowState?.paused) {
      if(c.durationMs&&Date.now()-s.scrollStartedAt>=c.durationMs){await stopAutomation(s.tabId,'','completed');return;}
      if(c.stopCondition){
        const result=await services.conditions.evaluate(s.tabId,c.stopCondition,s.scrollBaseline||null);
        s.scrollBaseline=result.baseline||s.scrollBaseline;
        if(result.fatal)throw new Error(result.reason||'Invalid scroll stop condition.');
        if(result.passed){s.coreVerified=true;if(s.workflowRun)s.workflowRun.steps[0].verification.post=[{passed:true,type:c.stopCondition.type,code:result.code,reason:AutoTabWorkflowSchema.safeDiagnostic(result.reason)}];await stopAutomation(s.tabId,'','completed');return;}
      }
      let actuallyScrolled=true;
      const fired=await serializedAction(s,async()=>{
        if(c.smoothRandom)actuallyScrolled=await smoothRandomWheel(s);
        else await scrollWheel(s);
      });
      if(!isAlive(s)||!fired)return;
      if(actuallyScrolled)s.count++;
      if(s.navigationPending||s.workflowState?.paused)return;
      if(c.stop==='fixed' && s.count>=c.cycles){await stopAutomation(s.tabId,'','completed');return;}
      const style=smoothProfiles[c.smoothSpeed]||smoothProfiles.balanced;
      let pause=c.smoothRandom ? (actuallyScrolled?scrollRandomInt(...style.pause):1800) : nextScrollInterval(c);
      if(c.durationMs)pause=Math.min(pause,Math.max(1,c.durationMs-(Date.now()-s.scrollStartedAt)));
      if(!await waitForBurst(s,pause))return;
    }
  }catch(e){if(isAlive(s))await stopAutomation(s.tabId,e.message||String(e));}
}
// Refresh is another per-tab core engine. It keeps its existing debugger
// attachment across its own reloads; no focus change or injected page loop is
// needed. A reload command acknowledgement counts as dispatch, not a verified
// website outcome. The next interval begins only once that reload completes.
function nextRefreshInterval(config){
  return config.random?Math.floor(Math.random()*(config.maxMs-config.minMs+1))+config.minMs:config.intervalMs;
}
function assertRefreshTarget(s,url){
  let origin='';
  try{const target=new URL(url);if(/^https?:$/.test(target.protocol))origin=target.origin;}catch(_){}
  if(!origin||origin!==s.refreshOrigin)throw new Error('Auto Refresher stopped because this tab left the selected website or page access was lost. Open the extension on the current page to start again.');
}
function resolveRefreshLoad(s,value){
  const load=s.refreshLoad;
  if(!load)return;
  if(load.timer!==null){clearTimeout(load.timer);load.timer=null;}
  const resolve=load.resolve;load.resolve=null;resolve?.(value);
}
async function waitForRefreshLoad(s,load){
  if(!isAlive(s)||s.workflowState?.paused)return false;
  if(load.complete)return true;
  if(Date.now()>=load.deadline)throw new Error('The page did not finish loading within 60 seconds. Auto Refresher stopped without sending another reload.');
  s.waitingFor='Page loading';
  const result=await new Promise(resolve=>{
    load.resolve=resolve;
    load.timer=setTimeout(()=>{load.timer=null;load.resolve=null;resolve('timeout');},Math.max(1,load.deadline-Date.now()));
  });
  if(result==='timeout')throw new Error('The page did not finish loading within 60 seconds. Auto Refresher stopped without sending another reload.');
  return result===true&&isAlive(s)&&!s.workflowState?.paused;
}
async function runRefresh(s){
  const config=s.config.refresh;
  try{
    while(isAlive(s)&&!s.workflowState?.paused){
      if(s.refreshLoad){
        const load=s.refreshLoad;
        if(!await waitForRefreshLoad(s,load))return;
        s.refreshLoad=null;
        if(config.repeat==='fixed'&&s.count>=config.count){await stopAutomation(s.tabId,'','completed');return;}
      }
      const delay=s.refreshRemainingMs??nextRefreshInterval(config);
      s.refreshRemainingMs=null;s.refreshIntervalMs=delay;s.nextRefreshAt=Date.now()+delay;s.waitingFor='Next refresh';
      if(!await waitForBurst(s,delay))return;
      s.nextRefreshAt=null;
      if(!isAlive(s)||s.workflowState?.paused)return;
      let load=null;
      const fired=await serializedAction(s,async()=>{
        const tab=await chrome.tabs.get(s.tabId);
        if(!isAlive(s)||s.workflowState?.paused)return;
        assertRefreshTarget(s,tab.url);
        load={complete:false,deadline:Date.now()+60000,resolve:null,timer:null};
        s.refreshLoad=load;s.waitingFor='Page loading';
        await cdp(s.tabId,'Page.reload',{});
        // Count an already accepted command even if Stop arrived while its
        // acknowledgement was pending. Stop waits this tab's input queue.
        s.count++;
      });
      if(!fired||!load||!isAlive(s)||s.workflowState?.paused)return;
    }
  }catch(error){if(isAlive(s))await stopAutomation(s.tabId,error.message||String(error));}
}
async function pauseCoreAutomation(s){
  s.pausedAt=Date.now();
  await updateClickTargetMarker(s.tabId,s.config?.click,'paused',false);
  if(s.config.mode==='refresh'){
    s.refreshRemainingMs=s.nextRefreshAt==null?null:Math.max(1,s.nextRefreshAt-Date.now());
    s.nextRefreshAt=null;resolveRefreshLoad(s,false);
  }
  if(s.timeoutId!==null){clearTimeout(s.timeoutId);s.timeoutId=null;}
  if(s.priorityTimeoutId!==null){clearTimeout(s.priorityTimeoutId);s.priorityTimeoutId=null;}
  cancelBurstDelay(s);await s.inputQueue;await up(s);
  for(const burst of Object.values(s.priority||{})){await up(burst.input);burst.busy=false;}
  s.priorityBusy=false;
}
async function resumeCoreAutomation(s){
  if(!isAlive(s))return;
  await updateClickTargetMarker(s.tabId,s.config?.click,'running',false);
  if(s.config.mode==='refresh'){
    if(s.refreshResuming)return;
    s.refreshResuming=true;
    try{
      if(s.coreTask)await s.coreTask;
      if(isAlive(s)&&!s.workflowState?.paused)s.coreTask=runRefresh(s);
    }finally{s.refreshResuming=false;}
    return;
  }
  if(s.coreTask)await s.coreTask;
  const pausedDuration=Math.max(0,Date.now()-(s.pausedAt||Date.now()));
  for(const burst of Object.values(s.priority||{}))burst.dueAt+=pausedDuration;
  if(s.scrollStartedAt)s.scrollStartedAt+=pausedDuration;
  if(s.config.mode==='scroll')s.coreTask=runScroll(s,true);
  else if(s.config.mode==='key'&&s.config.action==='hold')await serializedAction(s,()=>down(s));
  else{s.timeoutId=setTimeout(()=>pulse(s),0);schedulePriority(s);}
}

function cancelBurstDelay(s) {
  if (!s.burstDelay) return;
  const pending=s.burstDelay;
  s.burstDelay=null;
  clearTimeout(pending.id);
  pending.resolve(false);
}
function waitForBurst(s,ms) {
  if(!isAlive(s))return Promise.resolve(false);
  return new Promise(resolve=>{
    const pending={id:null,resolve};
    pending.id=setTimeout(()=>{
      if(s.burstDelay===pending)s.burstDelay=null;
      resolve(isAlive(s));
    },ms);
    s.burstDelay=pending;
  });
}
async function updateClickTargetMarker(tabId,click,status='stopped',create=false) {
  if(!click||!['point','element'].includes(click.target))return;
  try{
    await chrome.scripting.executeScript({
      target:{tabId},world:'MAIN',
      func:spec=>{
        let ring=document.querySelector('[data-automate-target-marker]');
        if(!ring&&!spec.create)return;
        if(!ring){
          ring=document.createElement('div');const center=document.createElement('span');
          ring.setAttribute('data-automate-target-marker','');ring.setAttribute('aria-hidden','true');
          ring.style.cssText='position:fixed!important;left:0!important;top:0!important;width:11.5px!important;height:11.5px!important;box-sizing:border-box!important;border:1.25px solid #ff1744!important;border-radius:50%!important;background:rgba(255,23,68,.22)!important;box-shadow:0 0 0 .75px #111,0 0 0 1.5px #fff,0 1px 4px #000!important;transform:translate(-50%,-50%)!important;pointer-events:none!important;touch-action:none!important;z-index:2147483647!important;display:block!important;';
          center.style.cssText='position:absolute!important;left:50%!important;top:50%!important;width:2.5px!important;height:2.5px!important;box-sizing:border-box!important;transform:translate(-50%,-50%)!important;border-radius:50%!important;background:#ff1744!important;border:.5px solid #fff!important;box-shadow:0 0 0 .5px #111!important;';
          const handle=document.createElement('span');handle.setAttribute('data-automate-marker-handle','');
          handle.style.cssText='position:absolute!important;right:-7px!important;top:-7px!important;width:12px!important;height:12px!important;border-radius:50%!important;background:radial-gradient(circle,#ffea00 0 2px,transparent 2.5px)!important;border:0!important;box-shadow:none!important;pointer-events:auto!important;cursor:grab!important;touch-action:none!important;';
          ring.append(center,handle);document.documentElement.append(ring);
        }
        ring.style.setProperty('pointer-events','none','important');
        let handle=ring.querySelector('[data-automate-marker-handle]');
        if(!handle){handle=document.createElement('span');handle.setAttribute('data-automate-marker-handle','');
          handle.style.cssText='position:absolute!important;right:-7px!important;top:-7px!important;width:12px!important;height:12px!important;border-radius:50%!important;background:radial-gradient(circle,#ffea00 0 2px,transparent 2.5px)!important;border:0!important;box-shadow:none!important;pointer-events:auto!important;cursor:grab!important;touch-action:none!important;';
          ring.append(handle);
        }
        if(spec.target==='element'){
          try{const parts=String(spec.selector||'').split(/\\s*>>>\\s*/);let root=document,el=null;
            for(let i=0;i<parts.length;i++){el=root.querySelector(parts[i]);if(!el)break;if(i<parts.length-1){root=el.shadowRoot;if(!root){el=null;break;}}}
            if(el){const r=el.getBoundingClientRect();spec.x=r.left+r.width/2;spec.y=r.top+r.height/2;}
          }catch(_){}
        }
        if(Number.isFinite(spec.x)&&Number.isFinite(spec.y)){ring.style.left=spec.x+'px';ring.style.top=spec.y+'px';}
        const color=spec.status==='running'?'#00c853':'#ff1744';
        ring.style.setProperty('border-color',color,'important');
        const center=ring.firstElementChild;if(center)center.style.setProperty('background',color,'important');
      },
      args:[{target:click.target,x:click.x,y:click.y,selector:click.selector||'',status,create}]
    });
    await chrome.scripting.executeScript({
      target:{tabId},world:'ISOLATED',
      func:()=>{
        const ring=document.querySelector('[data-automate-target-marker]');
        if(!ring||ring.dataset.automateDragBound==='1')return;
        ring.dataset.automateDragBound='1';
        let pointerId=null,moved=false,x=0,y=0;
        ring.addEventListener('pointerdown',event=>{
          if(!event.isTrusted||event.button!==0||!event.target?.closest?.('[data-automate-marker-handle]'))return;
          pointerId=event.pointerId;moved=false;if(event.target?.style)event.target.style.cursor='grabbing';
          try{event.target?.setPointerCapture(event.pointerId);}catch(_){}
          event.preventDefault();event.stopPropagation();
        });
        ring.addEventListener('pointermove',event=>{
          if(pointerId!==event.pointerId)return;
          moved=true;x=Math.round(event.clientX);y=Math.round(event.clientY);
          ring.style.left=x+'px';ring.style.top=y+'px';event.preventDefault();event.stopPropagation();
        });
        const finish=event=>{
          if(pointerId!==event.pointerId)return;
          pointerId=null;if(event.target?.style)event.target.style.cursor='grab';
          if(moved)chrome.runtime.sendMessage({type:'TARGET_MARKER_MOVE',x,y,width:innerWidth,height:innerHeight},()=>void chrome.runtime.lastError);
          event.preventDefault();event.stopPropagation();
        };
        ring.addEventListener('pointerup',finish);ring.addEventListener('pointercancel',finish);
      }
    });
  }catch(_){}
}
async function removeClickTargetMarker(tabId) {
  try {
    await chrome.scripting.executeScript({
      target:{tabId},world:'MAIN',
      func:()=>{
        window.__autoMateTargetMarkerV1?.cleanup?.();
        document.querySelectorAll('[data-automate-target-marker]').forEach(marker=>marker.remove());
        delete window.__autoMateTargetMarkerV1;
      }
    });
  } catch (_) {}
}
async function cleanupCursorTracker(tabId) {
  try {
    await chrome.scripting.executeScript({target:{tabId,allFrames:true},world:'MAIN',
      func:()=>window.__automateCursorV18?.cleanup?.()});
  } catch (_) {} // Navigation or a removed frame may have revoked page access.
}
async function injectCursorTracker(tabId) {
  await chrome.scripting.executeScript({target:{tabId},files:['cursor-tracker.js'],world:'MAIN'});
  try {
    await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:['cursor-tracker.js'],world:'MAIN'});
  } catch (_) { /* Top-frame tracking remains available when a child frame denies injection. */ }
}
async function stopAutomation(tabId,error='',reason='stopped') {
  const attempt=startAttempts.get(tabId);
  if(attempt)attempt.cancelled=true;
  const s=sessions.get(tabId);
  if (!s) {
    if (pendingStops.has(tabId)) await pendingStops.get(tabId);
    return getStatus(tabId);
  }
  // Remove this tab only, so timers and input from other tabs continue.
  sessions.delete(tabId);
  s.nextRefreshAt=null;resolveRefreshLoad(s,false);
  if(s.timeoutId!==null){clearTimeout(s.timeoutId);s.timeoutId=null;}
  if(s.priorityTimeoutId!==null){clearTimeout(s.priorityTimeoutId);s.priorityTimeoutId=null;}
  cancelBurstDelay(s);
  const closing=(async()=>{
    // Detaching while a reload is waiting on its network response can itself
    // block. An explicit Stop (or our load failure) may abort that reload first;
    // navigation interruptions leave the user's newly chosen page alone.
    if(s.config.mode==='refresh'&&s.refreshLoad&&!s.refreshLoad.complete&&reason!=='interrupted'){
      try{await cdp(tabId,'Page.stopLoading',{});}catch(_){}
    }
    await s.inputQueue;
    if(s.workflowRun&&hubServices)await hubServices.runner.interrupt(s,error|| (reason==='completed'?'Automation completed.':'Stopped by the user.'),reason==='completed'?'COMPLETED':reason==='interrupted'?'INTERRUPTED':error?'FAILED':'CANCELLED');
    const second=burstStatus(s,'secondary'),third=burstStatus(s,'tertiary');
    lastStates.set(tabId, {status:error?'error':reason,mode:s.config.mode,count:s.count,secondaryCount:second.count,
      secondaryBusy:false,secondaryProgress:second.progress,secondaryBursts:second.bursts,
      tertiaryCount:third.count,tertiaryBusy:false,tertiaryProgress:third.progress,tertiaryBursts:third.bursts,
      elapsed:Date.now()-s.startedAt,seqStepIndex:s.seqStepIndex,seqStepProgress:s.seqStepProgress,seqCycles:s.seqCycles,
      tabId:s.tabId,tabTitle:s.tabTitle,url:s.url,error,runId:s.runId||null,workflowRun:s.workflowRun||null});
    await up(s);
    for(const burst of Object.values(s.priority||{}))await up(burst.input);
    if(s.trackerInjected)await cleanupCursorTracker(tabId);
    await removeClickTargetMarker(tabId);
    // Restore the real focus state as soon as this tab's automation stops.
    await setAutomationTabActive(tabId,false).catch(()=>false);
    if(!mobileDeviceDebuggerTabs.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)){try{await chrome.debugger.detach({tabId});}catch(_){}}
  })();
  pendingStops.set(tabId,closing);
  try {await closing;} finally {if(pendingStops.get(tabId)===closing)pendingStops.delete(tabId);}
  return getStatus(tabId);
}
async function pulse(s) {
  if (!isAlive(s) || s.priorityBusy || s.workflowState?.paused) return;
  try {
    let dispatched=true;
    const executed = await serializedAction(s, async () => {
      if (s.config.mode==='click') dispatched=await tapClick(s,s);
      else await tapKey(s);
    });
    if (!isAlive(s) || !executed) return;
    if (!dispatched) {
      s.timeoutId=setTimeout(() => pulse(s), s.ms);
      return;
    }
    s.count++;
    if (s.config.repeat==='fixed' && s.count>=s.config.count) {
      await stopAutomation(s.tabId,'','completed'); return;
    }
    // A click that caused a page load is already counted. Wait for the new
    // document before scheduling the next repeated click.
    if(s.navigationPending)return;
    // Priority keys must finish before the first key gets scheduled again.
    if(!s.priorityBusy&&!s.workflowState?.paused)s.timeoutId=setTimeout(() => pulse(s), s.ms);
  } catch(e) {
    if(isAlive(s)) await stopAutomation(s.tabId,e.message || String(e));
  }
}
// Runs one step at a time, without mixing with the primary/secondary modes.
// Each wait can be cancelled immediately with Stop or tab navigation.
async function executeWorkflowAction(s,step){
  if(step.type==='wait'){
    if(!await waitForBurst(s,step.waitMs))return;
    if(isAlive(s)){s.count++;s.seqStepProgress=1;}return;
  }
  for(let n=0;n<step.count;n++){
    if(!isAlive(s))return;
    if(n>0&&!await waitForBurst(s,step.spacingMs))return;
    while(isAlive(s)&&s.workflowState?.paused)await new Promise(resolve=>setTimeout(resolve,50));
    if(!isAlive(s))return;
    const input={tabId:s.tabId,config:step.type==='key'?{key:step.key,code:step.code,modifiers:step.modifiers}:{click:step.click},mainDown:false,downKeys:[],modMask:0};
    let fired=false;
    while(isAlive(s)&&!fired){
      while(isAlive(s)&&s.workflowState?.paused)await new Promise(resolve=>setTimeout(resolve,50));
      fired=await serializedAction(s,()=>step.type==='key'?tapKey(input):step.type==='text'||step.type==='scroll'?replaySequencePageAction(s,step):tapClick(input,s));
    }
    if(!isAlive(s)||!fired)return;
    s.count++;s.seqStepProgress=n+1;
  }
}
async function runSequence(s) {
  if(s.config.workflow||s.config.sequence.steps.some(step=>['condition','checkpoint'].includes(step.type)||step.preconditions.length||step.postconditions.length)){
    const {runner}=await getHubServices();if(isAlive(s))return runner.run(s);return;
  }
  try {
    const q=s.config.sequence;
    while(isAlive(s)) {
      for(let index=0;index<q.steps.length;index++) {
        if(!isAlive(s))return;
        const step=q.steps[index];
        if(step.enabled===false)continue;
        s.seqStepIndex=index;s.seqStepProgress=0;
        if(step.type==='wait') {
          if(!await waitForBurst(s,step.waitMs))return;
          s.count++;s.seqStepProgress=1;
        }else {
          const times=step.count;
          for(let n=0;n<times;n++) {
            if(!isAlive(s))return;
            if(n>0 && !await waitForBurst(s,step.spacingMs))return;
            if(!isAlive(s))return;
            // Mouse/keyboard events explicitly use the original selected tab ID.
            const input={tabId:s.tabId,config:step.type==='key' ?
              {key:step.key,code:step.code,modifiers:step.modifiers} :
              {click:step.click},mainDown:false,downKeys:[],modMask:0};
            const fired=await serializedAction(s,()=>step.type==='key'?tapKey(input):
              step.type==='text'||step.type==='scroll'?replaySequencePageAction(s,step):tapClick(input,s));
            if(!isAlive(s) || !fired)return;
            s.count++;s.seqStepProgress=n+1;
          }
          if(step.afterMs>0 && !await waitForBurst(s,step.afterMs))return;
        }
      }
      if(!isAlive(s))return;
      s.seqCycles++;
      if(q.repeat==='once' || (q.repeat==='fixed' && s.seqCycles>=q.cycles)) {
        await stopAutomation(s.tabId,'','completed');return;
      }
      s.seqStepIndex=-1;
      if(!await waitForBurst(s,q.gapMs))return;
    }
  }catch(e){if(isAlive(s))await stopAutomation(s.tabId,e.message||String(e));}
}

// All priority keys have independent clocks, and one shared input queue per tab.
// If Second and Third are both due, dispatch Second -> Third and only then resume First.
function schedulePriority(s) {
  if (!isAlive(s) || s.priorityBusy || !s.priority || s.workflowState?.paused) return;
  if (s.priorityTimeoutId!==null) clearTimeout(s.priorityTimeoutId);
  const due=Math.min(...Object.values(s.priority).map(b=>b.dueAt));
  if(!Number.isFinite(due)) {s.priorityTimeoutId=null;return;}
  s.priorityTimeoutId=setTimeout(()=>void runPriority(s),Math.max(0,due-Date.now()));
}
async function runPriority(s) {
  if(!isAlive(s) || s.priorityBusy || s.workflowState?.paused) return;
  s.priorityTimeoutId=null;
  s.priorityBusy=true;
  if(s.timeoutId!==null){clearTimeout(s.timeoutId);s.timeoutId=null;}
  try {
    const handled=new Set(); // At most one burst per key per handover; keep First from starvation.
    while(isAlive(s)) {
      const now=Date.now();
      const due=Object.entries(s.priority).filter(([name,b])=>b.dueAt<=now && !handled.has(name))
        .sort((a,b)=>a[1].dueAt-b[1].dueAt || (a[0]==='secondary'?-1:1));
      if(!due.length)break;
      const [name,b]=due[0];
      handled.add(name);
      b.busy=true;b.progress=0;
      for(let i=0;i<b.config.count;i++) {
        if(i>0 && !await waitForBurst(s,s.ms))return;
        if(!isAlive(s))return;
        const executed=await serializedAction(s,()=>tapKey(b.input));
        if(!isAlive(s) || !executed)return;
        b.total++;b.progress++;
      }
      b.bursts++;b.busy=false;
      // Skip missed cycles. Do not queue repeated catch-up bursts.
      const elapsed=Math.max(1,Math.floor((Date.now()-b.dueAt)/b.ms)+1);
      b.dueAt+=elapsed*b.ms;
    }
  } catch(e) {
    if(isAlive(s))await stopAutomation(s.tabId,e.message||String(e));
  } finally {
    if(isAlive(s)&&!s.workflowState?.paused) {
      for(const b of Object.values(s.priority))b.busy=false;
      s.priorityBusy=false;
      // Give First one opportunity to run before another overdue priority cycle.
      // On overloaded schedules, priority cycles may be delayed instead of starving First.
      s.timeoutId=setTimeout(()=>pulse(s),0);
      schedulePriority(s);
    }
  }
}
async function startAutomation(tabId,raw) {
  if (!Number.isInteger(tabId)) throw new Error('Open a normal website tab, then try again.');
  await pointStartupCleanup;
  if (startingTabs.has(tabId)) throw new Error('This tab is already starting.');
  if(!pointCaptureLeases.has(tabId)){
    const stale=(await chrome.storage.session.get(pointCaptureKey(tabId)))[pointCaptureKey(tabId)];
    if(stale?.token)await releasePointCapture(stale);
  }
  if(startingTabs.has(tabId))throw new Error('This tab is already starting.');
  startingTabs.add(tabId);
  const attempt={cancelled:false};
  startAttempts.set(tabId,attempt);
  let attached=false,created=null,trackerInjected=false;
  const checkCancelled=()=>{if(attempt.cancelled)throw new Error('Start cancelled. Choose the tab and start again.');};
  try {
    if(pendingPicker?.tabId===tabId)throw new Error('Finish or cancel element picking before starting automation.');
    if(pointCaptureLeases.has(tabId)||stalePointReleaseJobs.has(tabId))throw new Error('Stop position recording before starting automation.');
    if((await actionRecorder.status(tabId)).active)throw new Error('Stop action recording before starting automation.');
    if (pendingStops.has(tabId)) await pendingStops.get(tabId);
    if (sessions.has(tabId)) throw new Error('This tab is already running. Stop it before starting again.');
    const tab=await chrome.tabs.get(tabId);
    checkCancelled();
    if(!/^https?:\/\//i.test(tab.url||'')) throw new Error('Chrome/Edge internal pages are not supported. Open an HTTP(S) site.');
    const c=normalize(raw);
    if(c.mode==='sequence') {
      if(!c.sequence.steps.some(step=>step.enabled!==false)) throw new Error('Enable at least one sequence step.');
      for(const step of c.sequence.steps) {
        if(step.enabled===false)continue;
        if(step.type==='key')keyInfo(step);
        if(step.type==='click' && step.click.target==='smart')validateSmartRule(step.click);
        if(step.type==='click' && step.click.target==='element') {
          if(!step.click.selector.trim())throw new Error('Choose a CSS selector for every element click.');
          if(step.click.pickedTabId!==null && step.click.pickedTabId!==tabId)
            throw new Error('A picked element belongs to another tab. Pick it again.');
        }
        if(step.type==='click'&&step.click.target==='point'&&Number.isInteger(step.click.pickedTabId)&&step.click.pickedTabId!==tabId)
          throw new Error('A recorded position belongs to a different tab. Record it again in this tab.');
      }
    }
    if(c.mode==='key') keyInfo(c);
    if(c.mode==='click' && c.click.target==='smart')validateSmartRule(c.click);
    if(c.mode==='key' && (c.secondary.enabled || c.tertiary.enabled)) {
      if(c.action==='hold') throw new Error('With priority keys choose Tap, not Hold down.');
      for(const [label,extra] of [['Second',c.secondary],['Third',c.tertiary]]) {
        if(!extra.enabled)continue;
        keyInfo({...extra,modifiers:{ctrl:false,alt:false,shift:false}});
        if(intervalMs(extra)<10)throw new Error(label+' key interval must be at least 10 milliseconds.');
      }
    }
    if(c.mode==='click' && c.click.target==='element' && !c.click.selector.trim()) throw new Error('Pick an element or enter a CSS selector.');
    if(c.mode==='click' && c.click.target==='element' && c.click.pickedTabId!==null && c.click.pickedTabId!==tabId)
      throw new Error('Selected element belongs to another tab. Pick again or use coordinates.');
    if(c.mode==='click'&&c.click.target==='point'&&Number.isInteger(c.click.pickedTabId)&&c.click.pickedTabId!==tabId)
      throw new Error('This recorded position belongs to a different tab. Record it again in this tab.');
    if(c.mode==='key' && c.action==='hold' && c.repeat==='fixed') c.repeat='until';
    const ms=intervalMs(c);
    if((c.mode==='click' || (c.mode==='key' && c.action!=='hold')) && ms<10) throw new Error('Minimum repeat interval is 10 milliseconds.');
    if((c.mode==='click' && c.click.target==='cursor') || (c.mode==='scroll' && c.scroll.target==='cursor')) {
      try {
        trackerInjected=true;
        // Try every frame for embedded games. A third-party frame may deny
        // injection even though the top-level page is permitted: fall back to
        // top-level tracking rather than blocking Follow cursor completely.
        await injectCursorTracker(tabId);
      } catch (e) {
        throw new Error('Follow cursor needs access to this page: '+(e.message||String(e)));
      }
    }
    checkCancelled();
    if(!mobileDeviceDebuggerTabs.has(tabId)&&!mobileDeviceProfileTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');attached=true;}
    checkCancelled();
    // Focus emulation and an active lifecycle state are scoped to this running tab.
    await setAutomationTabActive(tabId,true).catch(()=>false);
    checkCancelled();
    const recordedPoints=c.mode==='click'?[c.click]:c.mode==='sequence'?c.sequence.steps.filter(step=>step.enabled!==false&&step.type==='click').map(step=>step.click):[];
    if(recordedPoints.some(click=>click.target==='point'&&click.pointViewport)){
      await waitForStablePointViewport(tabId,c.mode==='click'?c.click.pointViewport:null,checkCancelled);
      checkCancelled();
    }
    const currentTab=await chrome.tabs.get(tabId);
    checkCancelled();
    if(currentTab.url!==tab.url)throw new Error('Tab navigated while starting. Start again on the current page.');
    const now=Date.now();
    const priority={};
    if(c.mode==='key')for(const name of ['secondary','tertiary']) {
      const entry=c[name];
      if(!entry.enabled)continue;
      const clock=intervalMs(entry);
      priority[name]={config:entry,ms:clock,dueAt:now+clock,total:0,progress:0,bursts:0,busy:false,
        input:{tabId,config:{key:entry.key,code:entry.code,
          modifiers:{ctrl:false,alt:false,shift:false}},mainDown:false,downKeys:[],modMask:0}};
    }
    const s={tabId,tabTitle:tab.title||'Untitled tab',url:tab.url||'',config:c,
      startedAt:now,count:0,burstDelay:null,priority,priorityBusy:false,trackerInjected,
      ms,mainDown:false,downKeys:[],modMask:0,timeoutId:null,priorityTimeoutId:null,inputQueue:Promise.resolve(),
      seqStepIndex:-1,seqStepProgress:0,seqCycles:0};
    if(c.mode==='refresh')s.refreshOrigin=new URL(tab.url).origin;
    created=s;
    sessions.set(tabId,s);
    lastStates.delete(tabId);
    await saveTabConfig(tabId,c);
    if(c.mode==='click')await updateClickTargetMarker(tabId,c.click,'running',true);
    checkCancelled();
    if(!isAlive(s))throw new Error('Start cancelled.');
    if(c.workflow&&c.mode!=='sequence'){await (await getHubServices()).runner.beginCore(s);checkCancelled();}
    if(c.mode==='refresh'){
      s.timeoutId=setTimeout(()=>{s.timeoutId=null;s.coreTask=runRefresh(s);},0);
    } else if(c.mode==='scroll') {
      s.timeoutId=setTimeout(()=>{s.timeoutId=null;s.coreTask=runScroll(s);},0);
    } else if(c.mode==='sequence') {
      if(c.workflow||c.sequence.steps.some(step=>['condition','checkpoint'].includes(step.type)||step.preconditions.length||step.postconditions.length)){
        const {runner}=await getHubServices();checkCancelled();if(!isAlive(s))throw new Error('Start cancelled.');s.sequenceTask=runner.run(s);
      }else s.timeoutId=setTimeout(()=>{s.timeoutId=null;void runSequence(s);},0);
    } else if(c.mode==='key' && c.action==='hold') {
      await serializedAction(s,async()=>{await down(s);if(isAlive(s))s.count=1;});
    } else {
      // Start on next task to avoid blocking popup response during input dispatch.
      s.timeoutId=setTimeout(() => pulse(s),0);
      if(Object.keys(priority).length) schedulePriority(s); // Each extra key has its own timer.
    }
    return getStatus(tabId);
  } catch(e) {
    if(created){
      if(isAlive(created))await stopAutomation(tabId,e.message||String(e));
      else if(pendingStops.has(tabId))await pendingStops.get(tabId);
    }else if(attached){try{await chrome.debugger.detach({tabId});}catch(_){}}
    if(trackerInjected)await cleanupCursorTracker(tabId);
    throw e;
  } finally {startingTabs.delete(tabId);startAttempts.delete(tabId);}
}

async function cancelPendingPicker(selected=null){
  selected=selected||pendingPicker||(await chrome.storage.session.get('pendingPicker')).pendingPicker;
  if(!selected)return;
  const current=pendingPicker?.requestId===selected.requestId;
  if(current){pendingPicker=null;if(pickerExpiryTimer!==null){clearTimeout(pickerExpiryTimer);pickerExpiryTimer=null;}}
  const saved=(await chrome.storage.session.get('pendingPicker')).pendingPicker;
  if(saved?.requestId===selected.requestId)await chrome.storage.session.remove('pendingPicker');
  try{
    await chrome.scripting.executeScript({target:{tabId:selected.tabId},func:requestId=>{
      if(!window.__automateActivePickerRequest||window.__automateActivePickerRequest===requestId)window.__tabPilotCancelPicker?.();
    },args:[selected.requestId]});
  }catch(_){}
  const lease=selected.captureLease||(selected.preparing&&pointCaptureLeases.has(selected.tabId)?publicPointLease(pointCaptureLeases.get(selected.tabId)):null);
  if(lease)await releasePointCapture(lease);
}
async function beginPicker(tabId,sequenceStepId=null,target='element') {
  await pointStartupCleanup;
  if((await actionRecorder.status(tabId)).active)throw new Error('Stop action recording before picking a position.');
  if(sessions.has(tabId)||startingTabs.has(tabId))throw new Error('Stop the automation before choosing a new target in this tab.');
  await removeClickTargetMarker(tabId);
  if(pendingPicker)await cancelPendingPicker(pendingPicker);
  if(pointCaptureLeases.has(tabId))throw new Error('Stop position recording before picking a new position.');
  const tab=await chrome.tabs.get(tabId);
  if(!/^https?:\/\//i.test(tab.url||''))throw new Error('Open a normal website page to choose a position.');
  const selected={tabId,at:Date.now(),requestId:crypto.randomUUID(),sequenceStepId:typeof sequenceStepId==='string'?sequenceStepId:null,target:target==='point'?'point':'element',preparing:target==='point',captureLease:null};
  pendingPicker=selected;
  const check=()=>{if(pendingPicker!==selected)throw new Error('Position selection was cancelled.');};
  try{
    await chrome.storage.session.set({pendingPicker:selected});check();
    if(selected.target==='point'){selected.captureLease=await preparePointCapture(tabId);selected.preparing=false;check();await chrome.storage.session.set({pendingPicker:selected});}
    check();
    await chrome.scripting.executeScript({target:{tabId},func:request=>{window.__automatePickerRequest=request;},args:[{requestId:selected.requestId,target:selected.target,sequenceStepId:selected.sequenceStepId}]});
    check();
    await chrome.scripting.executeScript({target:{tabId},files:['element-recovery.js','picker.js']});check();
    pickerExpiryTimer=setTimeout(()=>{void cancelPendingPicker(selected).catch(()=>{});},300000);
  }catch(error){
    await cancelPendingPicker(selected).catch(()=>{});
    throw new Error('Cannot record a position on this page: '+(error.message||String(error)));
  }
  return {ok:true};
}
async function picked(payload,sender) {
  const id=sender.tab?.id;
  const selected=pendingPicker||(await chrome.storage.session.get('pendingPicker')).pendingPicker;
  if(!selected||sender.id!==chrome.runtime.id||id!==selected.tabId||sender.frameId!==0||payload.requestId!==selected.requestId)return {ok:false};
  if(pendingPicker?.requestId===selected.requestId){pendingPicker=null;if(pickerExpiryTimer!==null){clearTimeout(pickerExpiryTimer);pickerExpiryTimer=null;}}
  const saved=(await chrome.storage.session.get('pendingPicker')).pendingPicker;
  if(saved?.requestId===selected.requestId)await chrome.storage.session.remove('pendingPicker');
  try{
    if(!Number.isFinite(selected.at)||Date.now()-selected.at>300000)throw new Error('Position selection expired. Record the position again.');
    if(payload.cancel)return {ok:true};
    const c=await readTabConfig(id);
    let target=c.click;
    if(selected.sequenceStepId){
      const step=c.sequence.steps.find(value=>value.id===selected.sequenceStepId);
      if(!step||!['click','text'].includes(step.type))throw new Error('The sequence target step was removed.');
      if(selected.target==='point'&&step.type!=='click')throw new Error('Choose an element for a text step.');
      c.mode='sequence';target=step.click;
    }else c.mode='click';
    if(selected.target==='point'){
      const viewport=AutoTabWorkflowSchema.normalizePointViewport(payload.pointViewport);
      const x=Number(payload.x),y=Number(payload.y);
      if(!viewport||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=viewport.width||y>=viewport.height)throw new Error('No valid page position was recorded. Try Record position again.');
      const actual=await readPointViewport(id);
      if(Math.abs(actual.width-viewport.width)>1||Math.abs(actual.height-viewport.height)>1)throw new Error('The page resized while recording. Record the position again.');
      target.target='point';target.x=Math.round(x);target.y=Math.round(y);target.selector='';target.fingerprint=null;target.pointViewport=viewport;
      target.label='X: '+target.x+', Y: '+target.y;target.pickedTabId=id;
      if(selected.sequenceStepId)c.sequence.steps.find(step=>step.id===selected.sequenceStepId).fingerprint=null;
    }else{
      const smart=target.target==='smart';target.target=smart?'smart':'element';
      if(smart)target.smart={...AutoTabSmart.normalize(target.smart),by:'selector'};
      target.selector=String(payload.selector||'').slice(0,1000);target.pickedTabId=id;target.pointViewport=null;
      target.fingerprint=AutoTabRecovery.sanitizeFingerprint(payload.fingerprint);
      if(selected.sequenceStepId)c.sequence.steps.find(step=>step.id===selected.sequenceStepId).fingerprint=target.fingerprint;
      target.label=String(payload.label||'Selected element').slice(0,100);
      target.x=safeInt(payload.x,300,0,99999);target.y=safeInt(payload.y,260,0,99999);
    }
    await saveTabConfig(id,c);return {ok:true};
  }finally{await cancelPendingPicker(selected);}
}

const HUB_MESSAGES=new Set(['HUB_GET','WORKFLOW_SAVE','WORKFLOW_DELETE','WORKFLOW_DUPLICATE','WORKFLOW_RUN','WORKFLOW_FROM_TAB','WORKFLOW_SAVE_AS_TEMPLATE','WORKFLOW_CONTROL','HISTORY_GET','HISTORY_DELETE','DIAGNOSTICS_EXPORT','CHECKPOINT_CAPTURE','CHECKPOINT_GET','CHECKPOINT_DELETE','HUB_SETTINGS_SAVE','TEMPLATE_SAVE','TEMPLATE_DELETE','TEMPLATE_BUILD','TEMPLATE_IMPORT','TEMPLATE_EXPORT']);
// Extension pages opened in a browser tab may include sender.tab. Validate the
// browser-supplied page URL so those pages remain distinct from page content.
const isExtensionUiSender=sender=>sender.id===chrome.runtime.id&&(!sender.tab||['hub.html','popup.html'].some(path=>String(sender.url||'').split(/[?#]/)[0]===chrome.runtime.getURL(path)));
const hubId=prefix=>prefix+crypto.randomUUID().replaceAll('-','');
async function requireWorkflow(store,id){const workflow=(await store.listWorkflows()).find(item=>item.id===id);if(!workflow)throw new Error('This saved workflow no longer exists.');return workflow;}
async function revertSavedRecovery(store,message){
  const run=await store.getRun(message.runId);if(!run)throw new Error('This run is no longer in local history.');
  const decision=[...(run.recoveryHistory||[])].reverse().find(item=>item.action==='replace'&&!item.reverted&&(!message.stepId||item.stepId===message.stepId));
  if(!decision)throw new Error('There is no accepted replacement to restore.');
  const workflow=await requireWorkflow(store,run.workflowId),step=workflow.config.sequence.steps.find(item=>item.id===decision.stepId);
  if(!step?.click||step.click.selector!==decision.selector)throw new Error('The saved target changed after this replacement. Review it manually before restoring.');
  AutoTabWorkflowEngine.restoreTargetConditions(step,decision.conditionTargets,decision.selector,decision.originalSelector);
  step.click={...step.click,selector:decision.originalSelector,target:decision.originalTarget||'element',fingerprint:decision.originalFingerprint||null};
  step.fingerprint=decision.originalFingerprint||null;
  await store.saveWorkflow(workflow);decision.reverted=true;decision.revertedAt=Date.now();
  run.events.push({type:'RECOVERY_REVERTED',message:'Original saved target restored by the user.',stepId:step.id,at:Date.now()});
  await store.saveRun(run);return run;
}
async function handleHubMessage(message){
  const {store,runner,checkpoints}=await getHubServices(),type=message.type,tabId=message.tabId;
  switch(type){
    case 'HUB_GET':{
      const [workflows,custom,runs,settings]=await Promise.all([store.listWorkflows(),store.listTemplates(),store.listRuns(),store.getSettings()]);
      const tabs=[];const ids=new Set([...sessions.keys(),...(Number.isInteger(tabId)?[tabId]:[])]);
      for(const id of ids)try{const tab=await chrome.tabs.get(id);if(/^https?:\/\//i.test(tab.url||''))tabs.push({id,title:tab.title||'Selected tab',url:(()=>{try{return new URL(tab.url).origin;}catch(_){return '';}})()});}catch(_){}
      return {ok:true,workflows,templates:[...AutoTabTemplates.builtins,...custom],runs,settings,active:[...sessions.values()].map(s=>({tabId:s.tabId,runId:s.runId,status:s.workflowRun?.status||'RUNNING',running:true,config:{mode:s.config.mode},workflowRun:s.workflowRun?runner.snapshot(s):null,state:getStatus(s.tabId)})),capabilities:AutoTabCapabilities.list(),categories:AutoTabTemplates.categories,tabs};
    }
    case 'WORKFLOW_SAVE':return {ok:true,workflow:await store.saveWorkflow(AutoTabWorkflowSchema.normalizeWorkflow(message.workflow,{strict:true}))};
    case 'WORKFLOW_DELETE':await store.deleteWorkflow(message.id);return {ok:true};
    case 'WORKFLOW_DUPLICATE':{
      const workflow=await requireWorkflow(store,message.id);workflow.id=hubId('wf');workflow.name=(workflow.name+' copy').slice(0,100);workflow.createdAt=Date.now();
      return {ok:true,workflow:await store.saveWorkflow(AutoTabWorkflowSchema.normalizeWorkflow(workflow))};
    }
    case 'WORKFLOW_RUN':{
      const workflow=await requireWorkflow(store,message.id),config=normalize(workflow.config);
      config.workflow={...config.workflow,id:workflow.id,name:workflow.name};
      return {ok:true,state:await startAutomation(tabId,config)};
    }
    case 'WORKFLOW_FROM_TAB':{
      const config=await readTabConfig(tabId);
      return {ok:true,workflow:await store.saveWorkflow(AutoTabWorkflowSchema.normalizeWorkflow({schemaVersion:1,id:hubId('wf'),name:typeof message.name==='string'?message.name:'Recorded workflow',config}))};
    }
    case 'WORKFLOW_SAVE_AS_TEMPLATE':{
      const workflow=await requireWorkflow(store,message.id);
      return {ok:true,template:await store.saveTemplate(AutoTabWorkflowSchema.normalizeTemplate({id:hubId('tpl'),name:message.name||workflow.name,description:typeof message.description==='string'?message.description:workflow.description,category:message.category||'Advanced Workflows',complexity:'Intermediate',config:workflow.config}))};
    }
    case 'WORKFLOW_CONTROL':{
      const session=Number.isInteger(tabId)?sessions.get(tabId):[...sessions.values()].find(s=>s.runId===message.runId);
      if(session&&message.runId&&session.runId!==message.runId&&message.action!=='revert')throw new Error('The workflow run has changed. Refresh its details.');
      if(message.action==='revert'&&(!session||session.runId!==message.runId))return {ok:true,run:await revertSavedRecovery(store,message)};
      if(!session||!session.workflowRun)throw new Error('This workflow is no longer active. Interrupted workflows require a new run.');
      const result=await runner.control(session,message.action,message);
      return {ok:true,...(result?.run?result:{run:result}),state:getStatus(session.tabId)};
    }
    case 'HISTORY_GET':{const run=await store.getRun(message.id);if(!run)throw new Error('This run is no longer in local history.');return {ok:true,run};}
    case 'HISTORY_DELETE':{
      if([...sessions.values()].some(s=>s.workflowRun&&(message.all||s.runId===message.id)))throw new Error('Stop active workflows before deleting their history.');
      if(message.all)await store.clearHistory();else await store.deleteRun(message.id);return {ok:true};
    }
    case 'DIAGNOSTICS_EXPORT':{const run=await store.getRun(message.id);if(!run)throw new Error('This run is no longer in local history.');return {ok:true,report:{schemaVersion:1,kind:'automate-diagnostics',exportedAt:Date.now(),run:AutoTabWorkflowSchema.safeDiagnostic(run)}};}
    case 'CHECKPOINT_CAPTURE':{
      const session=sessions.get(tabId);if(!session?.workflowRun||message.runId!==session.runId)throw new Error('Choose an active workflow run before capturing a checkpoint.');
      const currentStep=session.workflowState.currentStep;
      const step=message.stepId?(session.config.sequence.steps.find(item=>item.id===message.stepId)||(currentStep?.id===message.stepId?currentStep:null)):currentStep;
      if(message.stepId&&!step)throw new Error('This checkpoint step does not belong to the selected run.');
      return {ok:true,checkpoint:await runner.capture(session,step,'manual'),run:runner.snapshot(session)};
    }
    case 'CHECKPOINT_GET':return {ok:true,...await checkpoints.get(message.id)};
    case 'CHECKPOINT_DELETE':await checkpoints.delete(message.id);return {ok:true};
    case 'HUB_SETTINGS_SAVE':return {ok:true,settings:await store.saveSettings(AutoTabWorkflowSchema.normalizeSettings(message.settings))};
    case 'TEMPLATE_SAVE':{
      if(AutoTabTemplates.builtins.some(item=>item.id===message.template?.id))throw new Error('Built-in templates are read-only. Save an editable copy.');
      return {ok:true,template:await store.saveTemplate(AutoTabWorkflowSchema.normalizeTemplate(message.template,{strict:true}))};
    }
    case 'TEMPLATE_DELETE':if(AutoTabTemplates.builtins.some(item=>item.id===message.id))throw new Error('Built-in templates are read-only.');await store.deleteTemplate(message.id);return {ok:true};
    case 'TEMPLATE_BUILD':{
      if(AutoTabTemplates.builtins.some(item=>item.id===message.id))return {ok:true,...AutoTabTemplates.build(message.id,message.values)};
      const template=(await store.listTemplates()).find(item=>item.id===message.id);if(!template)throw new Error('This template no longer exists.');
      return {ok:true,kind:'workflow',config:normalize(template.config)};
    }
    case 'TEMPLATE_IMPORT':return {ok:true,template:await store.saveTemplate(AutoTabWorkflowSchema.validateImport(message.data))};
    case 'TEMPLATE_EXPORT':{const template=(await store.listTemplates()).find(item=>item.id===message.id);if(!template)throw new Error('Save an editable copy before exporting this built-in template.');return {ok:true,data:AutoTabWorkflowSchema.exportTemplate(template)};}
    default:throw new Error('Unknown Hub command.');
  }
}



chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  (async()=>{
    // Finish old owned capture cleanup before a new command enters recorder
    // queues or reserves startingTabs. Waiting inside recorder preparation
    // would deadlock against the cleanup's own recorder Stop.
    if(['START','PICK','RECORD_START','RECORD_STOP','STOP','HARD_RESET','WORKFLOW_RUN'].includes(message?.type))await pointStartupCleanup;
    const tabId=message?.tabId;
    if(HUB_MESSAGES.has(message?.type)){
      if(!isExtensionUiSender(sender))throw new Error('Open Automation Hub from the extension to use this command.');
      return handleHubMessage(message);
    }
    switch(message?.type){
      case 'GEO_SYNC_APPLY':
        if(!isExtensionUiSender(sender))throw new Error('Open Geo Sync from the AutoMate popup.');
        return AutoMateGeoSync.apply();
      case 'GEO_SYNC_COMMIT':
        if(!isExtensionUiSender(sender))throw new Error('Confirm a verified Geo Sync proxy from the AutoMate popup.');
        return AutoMateGeoSync.commitPrepared();
      case 'GEO_SYNC_CANCEL':
        if(!isExtensionUiSender(sender))throw new Error('Cancel a prepared Geo Sync proxy from the AutoMate popup.');
        return AutoMateGeoSync.cancelPrepared();
      case 'GEO_SYNC_RESTORE':
        if(!isExtensionUiSender(sender))throw new Error('Open Geo Sync from the AutoMate popup.');
        return AutoMateGeoSync.restore();
      case 'GEO_SYNC_RECOVER':
        if(!isExtensionUiSender(sender))throw new Error('Confirm Geo Sync recovery from the AutoMate popup.');
        return AutoMateGeoSync.recover();
      case 'GEO_SYNC_STATUS':
        if(!isExtensionUiSender(sender))throw new Error('Open Geo Sync from the AutoMate popup.');
        return AutoMateGeoSync.status();
      case 'GEO_LOCATION_UPDATE':{
        if(!isExtensionUiSender(sender))throw new Error('Update browser geolocation from the AutoMate popup.');
        const location=message.location;
        if(!location||typeof location!=='object'||typeof location.enabled!=='boolean')throw new Error('Invalid browser geolocation settings.');
        const latitude=Number(location.latitude),longitude=Number(location.longitude),accuracy=Number(location.accuracy);
        if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<1||accuracy>10000)throw new Error('Invalid geolocation coordinates or accuracy.');
        const saved={...location,latitude,longitude,accuracy};
        await chrome.storage.local.set({geoSyncLocation:saved});
        return saved.enabled?applyGeoLocationToOpenTabs(saved):clearGeoLocationFromOpenTabs();
      }
      case 'SET_DESKTOP_BROWSER_PROFILE':{
        if(!isExtensionUiSender(sender))throw new Error('Apply a device profile from the AutoMate popup.');
        const p=message.profile;
        if(!p||typeof p.id!=='string'||typeof p.name!=='string'||typeof p.browser!=='string'||typeof p.version!=='string'||typeof p.platform!=='string'||typeof p.type!=='string')throw new Error('Invalid device or browser profile.');
        await chrome.storage.local.remove('globalMobileDeviceProfile');
        await chrome.storage.local.set({[GLOBAL_MOBILE_PROFILE_KEY]:p});
        const result=await applyGlobalMobileProfileToOpenTabs(p);
        return {ok:true,profileName:p.name,...result};
      }
      case 'RESET_DESKTOP_BROWSER_PROFILE':{
        if(!isExtensionUiSender(sender))throw new Error('Reset a device profile from the AutoMate popup.');
        await chrome.storage.local.remove([GLOBAL_MOBILE_PROFILE_KEY,'globalMobileDeviceProfile']);
        const result=await resetGlobalMobileProfileOnOpenTabs();
        return {ok:true,...result};
      }
      case 'GET_STATE':{
        const recording=await actionRecorder.status(tabId);
        return {state:getStatus(tabId),saved:await readTabConfig(tabId),recording,
          otherRunning:[...sessions.keys()].filter(id=>id!==tabId).length};
      }
      case 'RECORD_START':{
        if(!isExtensionUiSender(sender))throw new Error('Start recording from the extension popup or Automation Hub.');
        return actionRecorder.start(tabId,{captureMode:message.captureMode});
      }
      case 'RECORD_EVENT':return actionRecorder.event(message,sender);
      case 'RECORD_STOP':{
        const fromUi=isExtensionUiSender(sender);
        const id=fromUi?tabId:sender.tab?.id;
        if(!fromUi&&sender.tab){
          const recording=await actionRecorder.status(id);
          if(sender.id!==chrome.runtime.id||sender.frameId!==0||message.recordingId!==recording.recordingId)throw new Error('Invalid recording sender or session.');
        }
        return actionRecorder.stop(id,typeof message.reason==='string'?message.reason.slice(0,160):'Recording saved.',sender.tab?message.actions:[]);
      }
      case 'START':return {state:await startAutomation(tabId,message.config)};
      case 'STOP':{
        if(pendingPicker?.tabId===tabId)await cancelPendingPicker(pendingPicker);
        const preparing=pointCaptureLeases.get(tabId);
        if(preparing&&!preparing.prepared)await releasePointCapture(publicPointLease(preparing));
        const recording=(await actionRecorder.status(tabId)).active?await actionRecorder.stop(tabId):null;
        const capture=pointCaptureLeases.get(tabId);
        if(capture)await releasePointCapture(publicPointLease(capture));
        return {state:await stopAutomation(tabId),...(recording||{})};
      }
      case 'HARD_RESET': {
        for(const attempt of startAttempts.values())attempt.cancelled=true;
        for (const id of [...sessions.keys()]) await stopAutomation(id);
        await resetGlobalMobileProfileOnOpenTabs();
        for(const id of [...mobileDeviceDebuggerTabs]){mobileDeviceDebuggerTabs.delete(id);try{await cdp(id,'Emulation.setUserAgentOverride',{userAgent:''});await cdp(id,'Emulation.clearDeviceMetricsOverride',{});await cdp(id,'Emulation.setTouchEmulationEnabled',{enabled:false});await chrome.debugger.detach({tabId:id});}catch(_){}}
        await cancelPendingPicker();
        for(const lease of pointCaptureLeases.values())lease.cancelled=true;
        await actionRecorder.stopAll('Recording ended by reset.');
        for(const lease of [...pointCaptureLeases.values()])await releasePointCapture(publicPointLease(lease));
        await Promise.all([...stalePointReleaseJobs.values()].map(task=>task.promise));
        lastStates.clear(); pendingPicker=null;
        await (await getHubServices()).store.clearAll();
        await chrome.storage.local.clear();
        await chrome.storage.session.clear();
        return {ok:true};
      }
      case 'PICK':return await beginPicker(tabId,message.sequenceStepId,message.target);
      case 'PICK_RESULT':return await picked(message,sender);
      case 'TARGET_MARKER_MOVE':{
        if(sender.id!==chrome.runtime.id||!sender.tab||sender.frameId!==0)throw new Error('Invalid target marker sender.');
        const id=sender.tab.id,x=safeInt(message.x,0,0,99999),y=safeInt(message.y,0,0,99999);
        const width=safeInt(message.width,1,1,99999),height=safeInt(message.height,1,1,99999);
        if(x>=width||y>=height)throw new Error('The new marker position is outside the page.');
        const c=await readTabConfig(id);
        let target=c.click;
        if(typeof message.sequenceStepId==='string'){
          const step=c.sequence.steps.find(item=>item.id===message.sequenceStepId&&item.type==='click');
          if(!step)throw new Error('The selected sequence click no longer exists.');
          target=step.click;
        }
        target.target='point';target.x=x;target.y=y;target.selector='';target.pickedTabId=id;
        target.pointViewport={width,height};target.label='X: '+x+', Y: '+y;target.fingerprint=null;
        if(!message.sequenceStepId)c.mode='click';
        await saveTabConfig(id,c);
        const session=sessions.get(id);
        if(session&&!message.sequenceStepId)session.config.click={...target};
        return {ok:true,x,y};
      }
      case 'SAVE_TAB':{
        if((await actionRecorder.status(tabId)).active)throw new Error('Stop recording before editing this sequence.');
        return {saved:await saveTabConfig(tabId,message.config),ok:true};
      }
      case 'SAVE': {
        if((await actionRecorder.status(tabId)).active)throw new Error('Stop recording before changing defaults.');
        const c=await saveTabConfig(tabId,message.config);
        // Explicit "Save as default" is a template for tabs not yet configured.
        await chrome.storage.local.set({config:templateConfig(c)});
        return {ok:true};
      }
      default:throw new Error('Unknown command.');
    }
  })().then(reply).catch(e=>reply({ok:false,error:e.message||String(e)}));
  return true;
});
chrome.tabs.onRemoved.addListener(id=>{
  void actionRecorder.stop(id,'Recording ended because the tab was closed.').finally(()=>chrome.storage.session.remove(configKey(id))).catch(()=>{});
  const attempt=startAttempts.get(id);if(attempt)attempt.cancelled=true;
  mobileDeviceProfileTabs.delete(id);mobileProfileConfiguredTabs.delete(id);mobileProfileApplyJobs.delete(id);geoLocationDebuggerTabs.delete(id);geoLocationAppliedTabs.delete(id);if(mobileDeviceDebuggerTabs.has(id)){mobileDeviceDebuggerTabs.delete(id);void chrome.debugger.detach({tabId:id}).catch(()=>{});}
  if(sessions.has(id))void stopAutomation(id,'Target tab was closed.').finally(()=>lastStates.delete(id));
  lastStates.delete(id);
  if(pendingPicker?.tabId===id)void cancelPendingPicker(pendingPicker).catch(()=>{});
  const capture=pointCaptureLeases.get(id);
  if(capture)void releasePointCapture(publicPointLease(capture)).catch(()=>{});
});
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if(change.status==='complete')void applySavedGlobalMobileProfile(id).then(()=>applySavedGeoLocation(id));
  else if(change.status==='loading'||change.url)void applySavedGlobalMobileProfile(id);
  // Navigation creates a new document; reapply active-tab emulation after it loads.
  if(change.status==='complete'&&sessions.has(id))void setAutomationTabActive(id,true).catch(()=>false);
  if(change.status==='loading')void actionRecorder.stop(id,'Navigation ended recording. Saved actions are available in Sequence.').catch(()=>{});
  if(change.status==='loading'){const attempt=startAttempts.get(id);if(attempt)attempt.cancelled=true;}
  if(change.status==='loading'){
    if(pendingPicker?.tabId===id)void cancelPendingPicker(pendingPicker).catch(()=>{});
    const capture=pointCaptureLeases.get(id);
    if(capture)void releasePointCapture(publicPointLease(capture)).catch(()=>{});
  }
  const refreshSession=sessions.get(id);
  if(refreshSession?.config.mode==='refresh'){
    const url=change.url||tab?.url;
    if(url){
      try{assertRefreshTarget(refreshSession,url);}
      catch(error){void stopAutomation(id,error.message,'interrupted');return;}
    }
    if(change.status==='loading'&&(!refreshSession.refreshLoad||refreshSession.refreshLoad.complete)){
      void stopAutomation(id,'Navigation interrupted Auto Refresher. Review the current page and start again.','interrupted');return;
    }
    if(change.status==='complete'&&refreshSession.refreshLoad){
      refreshSession.refreshLoad.complete=true;resolveRefreshLoad(refreshSession,true);
    }
    return;
  }
  const active=sessions.get(id);
  if(active&&change.status==='complete'&&active.navigationPending){
    active.navigationPending=false;active.lastClickDispatchedAt=0;active.lastScrollDispatchedAt=0;
    void (async()=>{
      if(!isAlive(active)||active.workflowState?.paused)return;
      if(active.trackerInjected&&((active.config.mode==='click'&&active.config.click.target==='cursor')||(active.config.mode==='scroll'&&active.config.scroll.target==='cursor'))){
        try{await injectCursorTracker(id);}catch(_){}
      }
      if(!isAlive(active)||active.workflowState?.paused)return;
      if(active.config.mode==='click'){
        if(active.timeoutId!==null)clearTimeout(active.timeoutId);
        active.timeoutId=setTimeout(()=>{if(isAlive(active))void pulse(active);},Math.max(100,active.ms));
      }else if(active.config.mode==='scroll'){
        const previous=active.coreTask;
        if(previous)try{await previous;}catch(_){}
        if(isAlive(active)&&!active.workflowState?.paused&&!active.navigationPending)active.coreTask=runScroll(active,true);
      }
    })();
  }
  if(sessions.has(id) && change.status==='loading'){
    const s=sessions.get(id),ws=s.workflowState,step=ws?.currentStep;
    if(s.config.mode==='scroll'&&Date.now()-(s.lastScrollDispatchedAt||0)<2500){
      s.navigationPending=true;
      if(s.timeoutId!==null){clearTimeout(s.timeoutId);s.timeoutId=null;}
      cancelBurstDelay(s);
      return;
    }
    if(s.config.mode==='click'&&Date.now()-(s.lastClickDispatchedAt||0)<3000){
      s.navigationPending=true;
      if(s.timeoutId!==null){clearTimeout(s.timeoutId);s.timeoutId=null;}
      return;
    }
    // An already dispatched action may navigate while its postcondition is being
    // checked. Keep verification only; never dispatch that action again here.
    const isUrlCondition=condition=>condition&&(condition.type==='urlChanged'||condition.type==='urlMatches'||['all','any'].includes(condition.type)&&condition.conditions?.some(isUrlCondition));
    const expected=ws&&!ws.core&&!ws.paused&&((ws.dispatched&&s.config.workflow?.watchdogEnabled!==false&&step?.postconditions?.length)||(step?.type==='condition'&&isUrlCondition(step.condition)));
    if(expected){ws.navigationObserved=true;s.waitingFor='Verifying navigation';}
    else void stopAutomation(id,'Navigation interrupted this automation. Review the page and start a new run.','interrupted');
  }
});
chrome.debugger.onDetach.addListener((source,reason)=>{
  mobileDeviceDebuggerTabs.delete(source.tabId);mobileDeviceProfileTabs.delete(source.tabId);mobileProfileConfiguredTabs.delete(source.tabId);
  const capture=pointCaptureLeases.get(source.tabId);
  if(capture&&!capture.releasing){
    capture.attached=false;
    if(pendingPicker?.tabId===source.tabId)void cancelPendingPicker(pendingPicker).catch(()=>{});
    void releasePointCapture(publicPointLease(capture)).catch(()=>{});
    void actionRecorder.stop(source.tabId,'Position recording ended because the debugger disconnected. Earlier steps were saved.').catch(()=>{});
  }
  const s=sessions.get(source.tabId);
  if(!s)return;
  // Chrome can detach this debugger independently without affecting other tabs.
  if(s.workflowRun&&hubServices)void hubServices.runner.interrupt(s,'Debugger disconnected ('+reason+').','INTERRUPTED');
  sessions.delete(s.tabId);
  s.nextRefreshAt=null;resolveRefreshLoad(s,false);
  if(s.timeoutId!==null)clearTimeout(s.timeoutId);
  if(s.priorityTimeoutId!==null)clearTimeout(s.priorityTimeoutId);
  cancelBurstDelay(s);
  if(s.trackerInjected)void cleanupCursorTracker(s.tabId);
  const second=burstStatus(s,'secondary'),third=burstStatus(s,'tertiary');
  lastStates.set(s.tabId,{status:'error',mode:s.config.mode,count:s.count,secondaryCount:second.count,
    secondaryBusy:false,secondaryProgress:second.progress,secondaryBursts:second.bursts,
    tertiaryCount:third.count,tertiaryBusy:false,tertiaryProgress:third.progress,tertiaryBursts:third.bursts,
    elapsed:Date.now()-s.startedAt,seqStepIndex:s.seqStepIndex,seqStepProgress:s.seqStepProgress,
    seqCycles:s.seqCycles,tabId:s.tabId,tabTitle:s.tabTitle,url:s.url,runId:s.runId||null,workflowRun:s.workflowRun||null,error:'Debugger disconnected ('+reason+').'});
});
chrome.commands.onCommand.addListener(async command=>{
  if(!['stop-automation','toggle-automation'].includes(command))return;
  await pointStartupCleanup;
  if(command==='toggle-automation' && (keyCapturePorts.size || Date.now()<keyCaptureGraceUntil))return;
  let tab;
  try{
    [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
    if(!tab?.id)return;
    if(pendingPicker?.tabId===tab.id){await cancelPendingPicker(pendingPicker);return;}
    const preparing=pointCaptureLeases.get(tab.id);
    if(preparing&&!preparing.prepared){await releasePointCapture(publicPointLease(preparing));return;}
    if((await actionRecorder.status(tab.id)).active){await actionRecorder.stop(tab.id);return;}
    if(pointCaptureLeases.has(tab.id)){await releasePointCapture(publicPointLease(pointCaptureLeases.get(tab.id)));return;}
    if(command==='stop-automation' || sessions.has(tab.id) || startingTabs.has(tab.id)){
      await stopAutomation(tab.id);
    } else {
      await startAutomation(tab.id,await readTabConfig(tab.id));
    }
  }catch(e){if(tab?.id)lastStates.set(tab.id,{status:'error',error:e.message,count:0,elapsed:0});}
});
// Restart cleanup never resumes a recording or automation command.
pointStartupCleanup=cleanupStalePointCaptures().catch(()=>{});

chrome.runtime.onStartup.addListener(async()=>{
  const saved=(await chrome.storage.local.get(GLOBAL_MOBILE_PROFILE_KEY))[GLOBAL_MOBILE_PROFILE_KEY];
  if(saved?.id)await applyGlobalMobileProfileToOpenTabs(saved);
});
chrome.runtime.onInstalled.addListener(async()=>{
  const saved=(await chrome.storage.local.get(GLOBAL_MOBILE_PROFILE_KEY))[GLOBAL_MOBILE_PROFILE_KEY];
  if(saved?.id)await applyGlobalMobileProfileToOpenTabs(saved);
});

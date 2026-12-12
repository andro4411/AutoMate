'use strict';
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
function setText(selector,value){const el=$(selector);const text=String(value);if(el.textContent!==text)el.textContent=text;}
let config=null, state=null, activeTab=null, busy=false, capturing=null, ticker=null, uiError='';
let seqRendered='',seqDraggingId=null,profiles=[],scrollPresets=[],otherRunning=0;
let recordingState=null;
const smartDefaults=()=>({by:'text',text:'Continue',match:'exact',timeoutMs:10000,pollMs:200});
const refreshDefaults=()=>({intervalMs:30000,random:false,minMs:10000,maxMs:30000,repeat:'until',count:10});
let intervalPresetCustom=false,lastPrimaryIntervalMs=null;
let customShortcuts=null, shortcutCapture=null;
let capturePort=null;
let initialized=false, polling=false, operationVersion=0, persistQueue=Promise.resolve();
const isEdge=/Edg\//.test(navigator.userAgent);
const modeBtns=[...document.querySelectorAll('[data-mode]')];
const THEME_KEY='uiTheme';
const COLLAPSE_KEY='popupCollapsed';
const SHORTCUTS_KEY='customShortcuts';
const makeDeviceProfiles=(platform,type,entries)=>entries.map(([id,name,model,width,height,dpr,osVersion])=>({id,name,model,platform,type,width,height,dpr,osVersion}));
const DEVICE_PROFILE_GROUPS=[
 {label:"Windows PCs",items:makeDeviceProfiles("windows","desktop",[
  ["win11","Windows 11 Desktop","","1365","768",1,"10.0"],["win11-workstation","Windows 11 Workstation","","1440","900",1,"10.0"],["win11-gaming","Windows 11 Gaming PC","","1920","1080",1,"10.0"],["win10","Windows 10 Desktop","","1365","768",1,"10.0"]
 ])},
 {label:"Apple Mac desktops",items:makeDeviceProfiles("mac","desktop",[
  ["mac-mini","Apple Mac mini","","1440","900",2,"15.0"],["imac","Apple iMac","","1470","956",2,"15.0"],["mac-studio","Apple Mac Studio","","1728","1117",2,"15.0"]
 ])},
 {label:"Linux desktops",items:makeDeviceProfiles("linux","desktop",[
  ["ubuntu","Ubuntu Desktop / Workstation","","1365","768",1,"0.0"],["fedora","Fedora Workstation","","1440","900",1,"0.0"],["debian","Debian Desktop","","1365","768",1,"0.0"],["arch","Arch Linux Desktop","","1440","900",1,"0.0"]
 ])},
 {label:"Samsung Galaxy S series",items:makeDeviceProfiles("android","mobile",[
  ["s26-ultra","Samsung Galaxy S26 Ultra","SM-S948B",384,854,3,"16"],["s26-plus","Samsung Galaxy S26+","SM-S946B",384,854,3,"16"],["s26","Samsung Galaxy S26","SM-S941B",384,854,3,"16"],
  ["s25-ultra","Samsung Galaxy S25 Ultra","SM-S938B",384,854,3,"16"],["s25-edge","Samsung Galaxy S25 Edge","SM-S937B",384,854,3,"16"],["s25-plus","Samsung Galaxy S25+","SM-S936B",384,854,3,"16"],["s25","Samsung Galaxy S25","SM-S931B",384,854,3,"16"],
  ["s24-ultra","Samsung Galaxy S24 Ultra","SM-S928B",384,854,3,"15"],["s24-plus","Samsung Galaxy S24+","SM-S926B",384,854,3,"15"],["s24","Samsung Galaxy S24","SM-S921B",384,854,3,"15"],["s24-fe","Samsung Galaxy S24 FE","SM-S721B",384,854,3,"15"],
  ["s23-ultra","Samsung Galaxy S23 Ultra","SM-S918B",384,854,3,"14"],["s23-plus","Samsung Galaxy S23+","SM-S916B",384,854,3,"14"],["s23","Samsung Galaxy S23","SM-S911B",384,854,3,"14"],["s23-fe","Samsung Galaxy S23 FE","SM-S711B",384,854,3,"14"],
  ["s22-ultra","Samsung Galaxy S22 Ultra","SM-S908B",384,854,3,"13"],["s22-plus","Samsung Galaxy S22+","SM-S906B",384,854,3,"13"],["s22","Samsung Galaxy S22","SM-S901B",384,854,3,"13"]
 ])},
 {label:"Samsung Galaxy Z series",items:makeDeviceProfiles("android","mobile",[
  ["z-fold7","Samsung Galaxy Z Fold7","SM-F966B",344,882,3,"16"],["z-flip7","Samsung Galaxy Z Flip7","SM-F766B",360,800,3,"16"],["z-flip7-fe","Samsung Galaxy Z Flip7 FE","SM-F761B",360,800,3,"16"],
  ["z-fold6","Samsung Galaxy Z Fold6","SM-F956B",344,882,3,"15"],["z-flip6","Samsung Galaxy Z Flip6","SM-F741B",360,800,3,"15"],["z-fold5","Samsung Galaxy Z Fold5","SM-F946B",344,882,3,"14"],["z-flip5","Samsung Galaxy Z Flip5","SM-F731B",360,800,3,"14"]
 ])},
 {label:"Samsung Galaxy A series",items:makeDeviceProfiles("android","mobile",[
  ["a56","Samsung Galaxy A56 5G","SM-A566B",384,854,2.75,"16"],["a55","Samsung Galaxy A55 5G","SM-A556B",384,854,2.75,"15"],["a54","Samsung Galaxy A54 5G","SM-A546B",384,854,2.75,"14"],
  ["a36","Samsung Galaxy A36 5G","SM-A366B",384,854,2.75,"16"],["a35","Samsung Galaxy A35 5G","SM-A356B",384,854,2.75,"15"],["a34","Samsung Galaxy A34 5G","SM-A346B",384,854,2.75,"14"],
  ["a26","Samsung Galaxy A26 5G","SM-A266B",384,854,2.75,"16"],["a25","Samsung Galaxy A25 5G","SM-A256B",384,854,2.75,"15"],["a24","Samsung Galaxy A24","SM-A245F",384,854,2.75,"14"],
  ["a16","Samsung Galaxy A16 5G","SM-A166B",384,854,2.75,"15"],["a15","Samsung Galaxy A15 5G","SM-A156B",384,854,2.75,"14"],["a06","Samsung Galaxy A06","SM-A065F",360,800,2,"14"]
 ])},
 {label:"Samsung Galaxy M series",items:makeDeviceProfiles("android","mobile",[
  ["m56","Samsung Galaxy M56 5G","SM-M566B",384,854,2.75,"16"],["m55","Samsung Galaxy M55 5G","SM-M556B",384,854,2.75,"15"],["m35","Samsung Galaxy M35 5G","SM-M356B",384,854,2.75,"14"],["m15","Samsung Galaxy M15 5G","SM-M156B",360,800,2.5,"14"]
 ])},
 {label:"Apple iPhone 17 series",items:makeDeviceProfiles("ios","mobile",[
  ["iphone17-pro-max","Apple iPhone 17 Pro Max","iPhone",440,956,3,"26.0"],["iphone17-pro","Apple iPhone 17 Pro","iPhone",402,874,3,"26.0"],["iphone17-air","Apple iPhone 17 Air","iPhone",402,874,3,"26.0"],["iphone17","Apple iPhone 17","iPhone",402,874,3,"26.0"]
 ])},
 {label:"Apple iPhone 16 series",items:makeDeviceProfiles("ios","mobile",[
  ["iphone16-pro-max","Apple iPhone 16 Pro Max","iPhone",440,956,3,"26.0"],["iphone16-pro","Apple iPhone 16 Pro","iPhone",402,874,3,"26.0"],["iphone16-plus","Apple iPhone 16 Plus","iPhone",430,932,3,"26.0"],["iphone16","Apple iPhone 16","iPhone",393,852,3,"26.0"],["iphone16e","Apple iPhone 16e","iPhone",390,844,3,"26.0"]
 ])},
 {label:"Apple iPhone 15 series",items:makeDeviceProfiles("ios","mobile",[
  ["iphone15-pro-max","Apple iPhone 15 Pro Max","iPhone",430,932,3,"26.0"],["iphone15-pro","Apple iPhone 15 Pro","iPhone",393,852,3,"26.0"],["iphone15-plus","Apple iPhone 15 Plus","iPhone",430,932,3,"26.0"],["iphone15","Apple iPhone 15","iPhone",393,852,3,"26.0"]
 ])},
 {label:"Apple iPhone 14 / 13 / 12",items:makeDeviceProfiles("ios","mobile",[
  ["iphone14-pro-max","Apple iPhone 14 Pro Max","iPhone",430,932,3,"26.0"],["iphone14-pro","Apple iPhone 14 Pro","iPhone",393,852,3,"26.0"],["iphone14-plus","Apple iPhone 14 Plus","iPhone",428,926,3,"26.0"],["iphone14","Apple iPhone 14","iPhone",390,844,3,"26.0"],
  ["iphone13-pro-max","Apple iPhone 13 Pro Max","iPhone",428,926,3,"26.0"],["iphone13-pro","Apple iPhone 13 Pro","iPhone",390,844,3,"26.0"],["iphone13","Apple iPhone 13","iPhone",390,844,3,"26.0"],["iphone13-mini","Apple iPhone 13 mini","iPhone",375,812,3,"26.0"],
  ["iphone12-pro-max","Apple iPhone 12 Pro Max","iPhone",428,926,3,"26.0"],["iphone12","Apple iPhone 12","iPhone",390,844,3,"26.0"]
 ])},
 {label:"Google Pixel",items:makeDeviceProfiles("android","mobile",[
  ["pixel10-pro-xl","Google Pixel 10 Pro XL","Pixel 10 Pro XL",448,998,3,"16"],["pixel10-pro","Google Pixel 10 Pro","Pixel 10 Pro",412,915,3,"16"],["pixel10","Google Pixel 10","Pixel 10",412,915,3,"16"],
  ["pixel9-pro-xl","Google Pixel 9 Pro XL","Pixel 9 Pro XL",448,998,3,"16"],["pixel9-pro","Google Pixel 9 Pro","Pixel 9 Pro",412,915,3,"16"],["pixel9","Google Pixel 9","Pixel 9",412,915,3,"16"],["pixel8-pro","Google Pixel 8 Pro","Pixel 8 Pro",412,915,3,"15"],["pixel8","Google Pixel 8","Pixel 8",412,915,3,"15"]
 ])},
 {label:"Xiaomi / Redmi",items:makeDeviceProfiles("android","mobile",[
  ["xiaomi15-ultra","Xiaomi 15 Ultra","25010PN30G",393,873,3,"16"],["xiaomi15","Xiaomi 15","25010PN30G",393,873,3,"16"],["xiaomi14t-pro","Xiaomi 14T Pro","2407FPN8EG",393,873,3,"15"],["xiaomi14","Xiaomi 14","23127PN0CG",393,873,3,"15"],
  ["redmi-note14-pro","Redmi Note 14 Pro 5G","24090RA29G",393,873,2.75,"15"],["redmi-note14","Redmi Note 14 5G","24094RAD4G",393,873,2.75,"15"]
 ])},
 {label:"OnePlus / Motorola / Honor / OPPO / vivo",items:makeDeviceProfiles("android","mobile",[
  ["oneplus13","OnePlus 13","CPH2653",412,915,3,"16"],["oneplus13r","OnePlus 13R","CPH2645",412,915,3,"16"],["oneplus12","OnePlus 12","CPH2581",412,915,3,"15"],
  ["motorola-edge60","Motorola Edge 60 Pro","XT2507",393,873,2.75,"16"],["motorola-razr60","Motorola Razr 60 Ultra","XT2551",393,873,3,"16"],
  ["honor-magic7","HONOR Magic7 Pro","PRA-AN00",412,915,3,"15"],["honor-400","HONOR 400 Pro","DNP-NX9",412,915,3,"16"],
  ["oppo-findx8","OPPO Find X8 Pro","CPH2659",412,915,3,"15"],["oppo-reno13","OPPO Reno13 Pro","CPH2697",393,873,2.75,"15"],
  ["vivo-x200","vivo X200 Pro","V2405A",412,915,3,"15"]
 ])},
 {label:"Apple iPad Pro",items:makeDeviceProfiles("ios","tablet",[
  ["ipad-pro-13","Apple iPad Pro 13-inch","iPad",1032,1376,2,"26.0"],["ipad-pro-11","Apple iPad Pro 11-inch","iPad",834,1210,2,"26.0"]
 ])},
 {label:"Apple iPad Air / mini / iPad",items:makeDeviceProfiles("ios","tablet",[
  ["ipad-air-13","Apple iPad Air 13-inch","iPad",1024,1366,2,"26.0"],["ipad-air-11","Apple iPad Air 11-inch","iPad",820,1180,2,"26.0"],["ipad-mini","Apple iPad mini","iPad",744,1133,2,"26.0"],["ipad-11","Apple iPad 11th generation","iPad",820,1180,2,"26.0"],["ipad-10","Apple iPad 10th generation","iPad",820,1180,2,"26.0"]
 ])},
 {label:"Samsung Galaxy Tab S series",items:makeDeviceProfiles("android","tablet",[
  ["tab-s11-ultra","Samsung Galaxy Tab S11 Ultra","SM-X936B",1280,1840,2,"16"],["tab-s11","Samsung Galaxy Tab S11","SM-X736B",800,1280,2,"16"],["tab-s10-ultra","Samsung Galaxy Tab S10 Ultra","SM-X926B",1280,1840,2,"15"],["tab-s10-plus","Samsung Galaxy Tab S10+","SM-X826B",800,1280,2,"15"],["tab-s10-fe","Samsung Galaxy Tab S10 FE","SM-X526B",800,1280,2,"15"],
  ["tab-s9-ultra","Samsung Galaxy Tab S9 Ultra","SM-X916B",1280,1840,2,"14"],["tab-s9-plus","Samsung Galaxy Tab S9+","SM-X816B",800,1280,2,"14"],["tab-s9","Samsung Galaxy Tab S9","SM-X716B",800,1280,2,"14"],["tab-s9-fe","Samsung Galaxy Tab S9 FE","SM-X516B",800,1280,2,"14"],
  ["tab-s8-ultra","Samsung Galaxy Tab S8 Ultra","SM-X906B",1280,1840,2,"13"],["tab-s8-plus","Samsung Galaxy Tab S8+","SM-X806B",800,1280,2,"13"],["tab-s8","Samsung Galaxy Tab S8","SM-X706B",800,1280,2,"13"]
 ])},
 {label:"Samsung Galaxy Tab A series",items:makeDeviceProfiles("android","tablet",[
  ["tab-a11-plus","Samsung Galaxy Tab A11+","SM-X236B",800,1280,2,"16"],["tab-a11","Samsung Galaxy Tab A11","SM-X136B",800,1280,2,"16"],["tab-a9-plus","Samsung Galaxy Tab A9+","SM-X216B",800,1280,2,"14"],["tab-a9","Samsung Galaxy Tab A9","SM-X116B",600,960,2,"14"]
 ])}
];
const DEVICE_PROFILES=DEVICE_PROFILE_GROUPS.flatMap(group=>group.items);

const DESKTOP_BROWSERS={
  chrome:{name:"Google Chrome",versions:[{value:"159",engineVersion:"159",label:"159 · Current Stable"},{value:"158",engineVersion:"158",label:"158 · Previous Stable"},{value:"157",engineVersion:"157",label:"157 · Older Stable"}]},
  edge:{name:"Microsoft Edge",versions:[{value:"159",engineVersion:"159",label:"159 · Current Stable"},{value:"158",engineVersion:"158",label:"158 · Previous Stable"},{value:"157",engineVersion:"157",label:"157 · Older Stable"}]},
  firefox:{name:"Mozilla Firefox",versions:[{value:"162",engineVersion:"162",label:"162 · Current Stable"},{value:"161",engineVersion:"161",label:"161 · Previous Stable"},{value:"160",engineVersion:"160",label:"160 · Older Stable"}]},
  safari:{name:"Apple Safari",versions:[{value:"27.2",engineVersion:"27.2",label:"27.2 · Current Stable"},{value:"27.1",engineVersion:"27.1",label:"27.1 · Previous Stable"},{value:"27.0",engineVersion:"27.0",label:"27.0 · Older Stable"}]},
  opera:{name:"Opera",versions:[{value:"142",engineVersion:"159",label:"142 · Current Stable"},{value:"141",engineVersion:"158",label:"141 · Previous Stable"},{value:"140",engineVersion:"157",label:"140 · Older Stable"}]},
  brave:{name:"Brave",versions:[{value:"1.101.63",engineVersion:"159",label:"1.101.63 · Current Stable"}]},
  vivaldi:{name:"Vivaldi",versions:[{value:"8.3",engineVersion:"156",label:"8.3 · Current Stable"}]}
};
const AGENT_LANGUAGES=[
 {id:"en-US",name:"English · United States",acceptLanguage:"en-US,en;q=0.9",locale:"en_US",timezone:"America/New_York",geo:{latitude:40.7128,longitude:-74.006,accuracy:1200}},
 {id:"en-GB",name:"English · United Kingdom",acceptLanguage:"en-GB,en;q=0.9",locale:"en_GB",timezone:"Europe/London",geo:{latitude:51.5072,longitude:-0.1276,accuracy:1200}},
 {id:"de-DE",name:"Deutsch · Deutschland",acceptLanguage:"de-DE,de;q=0.9,en;q=0.7",locale:"de_DE",timezone:"Europe/Berlin",geo:{latitude:52.52,longitude:13.405,accuracy:1200}},
 {id:"fr-FR",name:"Français · France",acceptLanguage:"fr-FR,fr;q=0.9,en;q=0.6",locale:"fr_FR",timezone:"Europe/Paris",geo:{latitude:48.8566,longitude:2.3522,accuracy:1200}},
 {id:"ru-RU",name:"Русский · Россия",acceptLanguage:"ru-RU,ru;q=0.9,en;q=0.5",locale:"ru_RU",timezone:"Europe/Moscow",geo:{latitude:55.7558,longitude:37.6173,accuracy:1200}},
 {id:"ka-GE",name:"ქართული · საქართველო",acceptLanguage:"ka-GE,ka;q=0.9,ru;q=0.5,en;q=0.4",locale:"ka_GE",timezone:"Asia/Tbilisi",geo:{latitude:41.7151,longitude:44.8271,accuracy:1200}},
 {id:"he-IL",name:"עברית · ישראל",acceptLanguage:"he-IL,he;q=0.9,en;q=0.6",locale:"he_IL",timezone:"Asia/Jerusalem",geo:{latitude:32.0853,longitude:34.7818,accuracy:1200}},
 {id:"uk-UA",name:"Українська · Україна",acceptLanguage:"uk-UA,uk;q=0.9,ru;q=0.5",locale:"uk_UA",timezone:"Europe/Kyiv",geo:{latitude:50.4501,longitude:30.5234,accuracy:1200}},
 {id:"es-ES",name:"Español · España",acceptLanguage:"es-ES,es;q=0.9,en;q=0.5",locale:"es_ES",timezone:"Europe/Madrid",geo:{latitude:40.4168,longitude:-3.7038,accuracy:1200}},
 {id:"es-MX",name:"Español · México",acceptLanguage:"es-MX,es;q=0.9,en;q=0.4",locale:"es_MX",timezone:"America/Mexico_City",geo:{latitude:19.4326,longitude:-99.1332,accuracy:1200}},
 {id:"ar-AE",name:"العربية · الإمارات",acceptLanguage:"ar-AE,ar;q=0.9,en;q=0.6",locale:"ar_AE",timezone:"Asia/Dubai",geo:{latitude:25.2048,longitude:55.2708,accuracy:1200}},
 {id:"tr-TR",name:"Türkçe · Türkiye",acceptLanguage:"tr-TR,tr;q=0.9,en;q=0.5",locale:"tr_TR",timezone:"Europe/Istanbul",geo:{latitude:41.0082,longitude:28.9784,accuracy:1200}},
 {id:"pl-PL",name:"Polski · Polska",acceptLanguage:"pl-PL,pl;q=0.9,en;q=0.5",locale:"pl_PL",timezone:"Europe/Warsaw",geo:{latitude:52.2297,longitude:21.0122,accuracy:1200}},
 {id:"it-IT",name:"Italiano · Italia",acceptLanguage:"it-IT,it;q=0.9,en;q=0.5",locale:"it_IT",timezone:"Europe/Rome",geo:{latitude:41.9028,longitude:12.4964,accuracy:1200}},
 {id:"pt-BR",name:"Português · Brasil",acceptLanguage:"pt-BR,pt;q=0.9,en;q=0.4",locale:"pt_BR",timezone:"America/Sao_Paulo",geo:{latitude:-23.5505,longitude:-46.6333,accuracy:1200}},
 {id:"ja-JP",name:"日本語 · 日本",acceptLanguage:"ja-JP,ja;q=0.9,en;q=0.4",locale:"ja_JP",timezone:"Asia/Tokyo",geo:{latitude:35.6762,longitude:139.6503,accuracy:1200}},
 {id:"ko-KR",name:"한국어 · 대한민국",acceptLanguage:"ko-KR,ko;q=0.9,en;q=0.4",locale:"ko_KR",timezone:"Asia/Seoul",geo:{latitude:37.5665,longitude:126.978,accuracy:1200}},
 {id:"zh-CN",name:"简体中文 · 中国",acceptLanguage:"zh-CN,zh;q=0.9,en;q=0.3",locale:"zh_CN",timezone:"Asia/Shanghai",geo:{latitude:31.2304,longitude:121.4737,accuracy:1200}}
];
const getAgentLanguage=id=>AGENT_LANGUAGES.find(item=>item.id===id)||AGENT_LANGUAGES[0];

const DEFAULT_SHORTCUTS={toggle:{ctrl:false,alt:true,shift:true,key:'A',code:'KeyA'},stop:{ctrl:false,alt:false,shift:false,key:'',code:''}};
let popupCollapsed=false;
function setCaptureGuard(active){
  if(!active){const port=capturePort;capturePort=null;try{port?.disconnect();}catch(_){}return;}
  if(capturePort||typeof chrome.runtime.connect!=='function')return;
  try{
    const port=chrome.runtime.connect({name:'autotabclicker-key-capture'});capturePort=port;
    port.onDisconnect.addListener(()=>{
      if(capturePort!==port)return;
      capturePort=null;shortcutCapture=null;stopRecord();updateShortcutUI();
      showRateNotice('Key recording was interrupted. Select Record key to try again.');
    });
  }catch(e){showRateNotice('Could not protect key recording: '+e.message);}
}
function setCollapsed(next,persist=true){
  if(next && document.documentElement.classList.contains('is-settings')) showSettings(false);
  popupCollapsed=!!next;
  document.documentElement.classList.toggle('is-collapsed',popupCollapsed);
  $('#collapsedPanel').hidden=!popupCollapsed;
  $('#collapseToggle').setAttribute('aria-expanded',String(!popupCollapsed));
  $('#collapseToggle').setAttribute('aria-label',popupCollapsed?'Expand extension':'Collapse extension');
  $('#collapseToggle').title=popupCollapsed?'Expand extension':'Collapse extension';
  $('#collapseIcon').style.transform=popupCollapsed?'rotate(180deg)':'rotate(0deg)';
  if(persist) void chrome.storage.local.set({[COLLAPSE_KEY]:popupCollapsed}).catch(()=>{});
}
function settingsIsOpen(){return document.documentElement.classList.contains('is-settings');}
function syncSettingsTheme(){
  const current=document.documentElement.dataset.theme||'light';
  document.querySelectorAll('[data-settings-theme]').forEach(btn=>{
    const selected=btn.dataset.settingsTheme===current;
    btn.classList.toggle('selected',selected);
    btn.setAttribute('aria-pressed',String(selected));
  });
}
function showSettings(show){
  stopRecord();
  if(show && popupCollapsed) setCollapsed(false);
  shortcutCapture=null;
  setCaptureGuard(false);
  document.documentElement.classList.toggle('is-settings',!!show);
  $('#settingsPage').hidden=!show;
  $('#settingsFooterBack').hidden=!show;
  $('#save').hidden=!!show;
  $('#settingsLink').classList.toggle('current-view',!!show);
  $('#resetConfirm').hidden=true;
  $('#hardReset').hidden=false;
  $('#settingsError').hidden=true;
  $('#shortcutFeedback').textContent='';
  syncSettingsTheme();
  updateShortcutUI();
  if(show) $('#settingsTitle').focus(); else $('#settingsLink').focus();
}
function activeOverlay(){return null;}
function cloneShortcuts(src){return JSON.parse(JSON.stringify(src||DEFAULT_SHORTCUTS));}
function shortcutLabel(sc){
  const parts=[];
  if(sc.ctrl) parts.push('Ctrl');
  if(sc.alt) parts.push('Alt');
  if(sc.shift) parts.push('Shift');
  const key=(sc.key||'').length===1 ? sc.key.toUpperCase() : keyLabel(sc.key||'').replace('ESC','Esc');
  if(key) parts.push(key);
  return parts.join('+') || 'Not set';
}
function updateShortcutUI(){
  if(!customShortcuts) customShortcuts=cloneShortcuts(DEFAULT_SHORTCUTS);
  const toggleLabel=shortcutLabel(customShortcuts.toggle);
  const stopLabel=shortcutLabel(customShortcuts.stop);
  const startKbd=document.querySelector('#toggle kbd');
  if(startKbd) startKbd.textContent=toggleLabel;
  const hotkeys=$$('.hotkeys kbd');
  if(hotkeys[0]) hotkeys[0].textContent=toggleLabel;
  if(hotkeys[1]) hotkeys[1].textContent=stopLabel;
  const btn1=$('#shortcutToggleRecord'); if(btn1) btn1.textContent=shortcutCapture==='toggle'?'Press keys…':toggleLabel;
  const btn2=$('#shortcutStopRecord'); if(btn2) btn2.textContent=shortcutCapture==='stop'?'Press keys…':stopLabel;
}
function shortcutMatches(sc,e){
  if(!sc || e.metaKey)return false;
  const key=((e.key||'').length===1?e.key.toUpperCase():e.key);
  const target=((sc.key||'').length===1?sc.key.toUpperCase():sc.key);
  return e.ctrlKey===!!sc.ctrl && e.altKey===!!sc.alt && e.shiftKey===!!sc.shift && key===target;
}
async function saveShortcuts(){
  try{await chrome.storage.local.set({[SHORTCUTS_KEY]:customShortcuts});updateShortcutUI();return true;}
  catch(e){$('#shortcutFeedback').textContent='Could not save shortcuts: '+e.message;return false;}
}
function isRunningHere(){return !!state?.running && activeTab?.id!=null && state.tabId===activeTab.id;}
function isRecordingHere(){return !!recordingState?.active;}
function isRunningElsewhere(){return otherRunning>0;}
async function applyTheme(theme,persist=true){
  const value=theme==='dark'?'dark':'light';
  document.documentElement.dataset.theme=value;
  const button=$('#themeToggle');
  if(button){
    button.title=value==='dark'?'Switch to light mode':'Switch to dark mode';
    button.setAttribute('aria-checked',String(value==='dark'));
  }
  syncSettingsTheme();
  if(persist) await chrome.storage.local.set({[THEME_KEY]:value}).catch(e=>showRateNotice('Could not save appearance: '+e.message));
}
const send=async message => {
  const result=await chrome.runtime.sendMessage(message);
  if(result && result.ok===false) throw new Error(result.error||'Operation failed');
  return result;
};
const cap=(n,min,max,fall=0)=>Number.isFinite(Number(n)) ? Math.max(min,Math.min(max,Math.round(Number(n)))) : fall;
function getInterval(){const i=config.interval;return (((i.h*60+i.m)*60)+i.s)*1000+i.ms;}
function getExtraInterval(name='secondary'){const i=config[name].interval;return (((i.h*60+i.m)*60)+i.s)*1000+i.ms;}
function countdown(ms){const s=Math.ceil(Math.max(0,ms)/1000);return String(Math.floor(s/3600)?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function durationLabel(ms){if(ms%60000===0)return ms/60000+' min';if(ms%1000===0)return ms/1000+' sec';return ms+' ms';}
function renderIntervalPresets(){
  const ms=getInterval();
  if(lastPrimaryIntervalMs!==null&&lastPrimaryIntervalMs!==ms)intervalPresetCustom=false;
  lastPrimaryIntervalMs=ms;
  const choice=intervalPresetCustom?'custom':[10,50,100,300,1000].includes(ms)?String(ms):'custom';
  document.querySelectorAll('[data-interval-preset]').forEach(button=>{
    const selected=button.dataset.intervalPreset===choice;
    button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));
    if(button.dataset.intervalPreset==='custom')button.setAttribute('aria-expanded',String(selected));
  });
  $('#customIntervalFields').hidden=choice!=='custom';
}
function renderRefresh(){
  const c=config.refresh||(config.refresh=refreshDefaults());
  $('#refreshInterval').value=c.intervalMs/1000;
  $('#refreshRandom').checked=!!c.random;
  $('#refreshFixedRow').hidden=!!c.random;
  $('#refreshRandomRange').hidden=!c.random;
  $('#refreshMin').value=c.minMs/1000;$('#refreshMax').value=c.maxMs/1000;
  $('#refreshRepeat').value=c.repeat;$('#refreshCount').value=c.count;
  $('#refreshCountRow').hidden=c.repeat!=='fixed';
  $('#refreshTimingHint').textContent=c.random?
    'The first reload starts after a random delay of '+durationLabel(c.minMs)+'–'+durationLabel(c.maxMs)+'.':
    'The first reload starts after '+durationLabel(c.intervalMs)+'.';
}

function keyLabel(k){return k===' '?'Space':k==='Escape'?'Esc':k==='ArrowLeft'?'←':k==='ArrowRight'?'→':k==='ArrowUp'?'↑':k==='ArrowDown'?'↓':k.toUpperCase().slice(0,12);}
function timeLabel(ms){const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);return (h?String(h).padStart(2,'0')+':':'')+String(m%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')+'.'+Math.floor((ms%1000)/100);}
function allControlsDisabled(disabled){
  for(const el of document.querySelectorAll('.settings button,.settings input,.settings select,.settings textarea,.tabs button,#save'))el.disabled=disabled;
  if(!disabled){
    const steps=$$('.seq-step');
    steps.forEach((step,i)=>{
      step.querySelector('[data-action="up"]').disabled=i===0;
      step.querySelector('[data-action="down"]').disabled=i===steps.length-1;
    });
  }
}
function render(){if(!config || !state)return;
  updateShortcutUI();
  document.documentElement.classList.toggle('mode-key',config.mode==='key');
  document.documentElement.classList.toggle('mode-sequence',config.mode==='sequence');
  modeBtns.forEach(b=>{
    const selected=b.dataset.mode===config.mode;
    b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;
  });
  const isSequence=config.mode==='sequence',isScroll=config.mode==='scroll',isRefresh=config.mode==='refresh';
  const matchesRefreshSession=(state.mode||state.config?.mode)==='refresh';
  const visibleStateError=isRefresh&&!matchesRefreshSession?'':state.error||'';
  const stateHasError=state.status==='error'&&(!isRefresh||matchesRefreshSession);
  $('#keyPane').hidden=config.mode!=='key';$('#clickPane').hidden=config.mode!=='click';
  $('#sequencePane').hidden=!isSequence;
  $('#scrollPane').hidden=!isScroll;
  $('#refreshPane').hidden=!isRefresh;
  document.querySelectorAll('.interval-field,.repeat-field,#helpText').forEach(e=>e.hidden=isSequence||isScroll||isRefresh);
  if(isScroll)renderScroll();
  if(isSequence)renderSequence();
  if(isRefresh)renderRefresh();
  renderIntervalPresets();
  $('#keyButton').textContent=keyLabel(config.key);
  for(const [name,prefix,card,fields,hint] of [
    ['secondary','extra','#extraCard','#extraFields','#extraHint'],
    ['tertiary','third','#thirdCard','#thirdFields','#thirdHint']]){
    const v=config[name];
    $(prefix==='extra'?'#extraEnabled':'#thirdEnabled').checked=!!v.enabled;
    $(fields).hidden=!v.enabled;
    $(card).classList.toggle('extra-active',v.enabled);
    $(prefix==='extra'?'#extraKeyButton':'#thirdKeyButton').textContent=keyLabel(v.key);
    $(prefix==='extra'?'#extraPressCount':'#thirdPressCount').value=v.count;
    for(const [suffix,part] of [['Hours','h'],['Minutes','m'],['Seconds','s'],['Milliseconds','ms']]){
      $('#'+prefix+suffix).value=v.interval[part];
    }
    const ms=getExtraInterval(name);
    $(hint).textContent=config.action==='hold' ? 'Use Tap to enable priority key bursts.' :
      ms<10?'Minimum priority interval is 10 ms.':
      'Every '+durationLabel(ms)+': pause First, press '+keyLabel(v.key)+' × '+v.count+
      ' (spacing '+durationLabel(getInterval())+'), then resume First.';
  }
  for(const [selector,isSelected] of [
    ['[data-mod]',b=>config.modifiers[b.dataset.mod]],
    ['#actions [data-action]',b=>b.dataset.action===config.action],
    ['[data-repeat]',b=>b.dataset.repeat===config.repeat],
    ['[data-target]',b=>b.dataset.target===config.click.target]]){
    document.querySelectorAll(selector).forEach(b=>{const selected=!!isSelected(b);b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
  }
  $('#clickPointRow').hidden=config.click.target!=='point';
  const smart=config.click.smart||smartDefaults(),isSmart=config.click.target==='smart';
  $('#smartFields').hidden=!isSmart;
  $('#smartBy').value=smart.by;$('#smartText').value=smart.text;
  $('#smartMatch').value=smart.match;$('#smartTimeout').value=smart.timeoutMs;
  $('#smartTextRow').hidden=smart.by==='selector';$('#smartMatchRow').hidden=smart.by==='selector';
  $('#clickSelectorRow').hidden=config.click.target!=='element'&&!(isSmart&&smart.by==='selector');
  $('#cursorHint').hidden=config.click.target!=='cursor';
  $('#count').hidden=config.repeat!=='fixed' || (config.mode==='key'&&config.action==='hold');
  $('#count').value=config.count;
  $('#hours').value=config.interval.h;$('#minutes').value=config.interval.m;
  $('#seconds').value=config.interval.s;$('#milliseconds').value=config.interval.ms;
  $('#x').value=config.click.x;$('#y').value=config.click.y;
  setText('#pointCaptureHint',config.click.pointViewport?'Recorded with the debugging bar ready. Record again after resizing or zooming.':'Record position prepares the debugging bar, then lets you click the exact spot on the webpage.');
  $('#selector').value=config.click.selector;$('#mouseButton').value=config.click.button;
  $('#pickedLabel').textContent=config.click.label ? 'Picked: '+config.click.label:'';
  const ms=getInterval();
  const isHold=config.mode==='key'&&config.action==='hold';
  $('#rateHint').textContent=isHold?'Key remains down until stopped':ms<10?'Minimum interval is 10 ms':'≈ '+(1000/ms).toFixed(ms<1000?1:2)+' '+(config.mode==='click'?'clicks':'presses')+' per second';
  $('#rateLabel').textContent=isSequence?'Step':isScroll||isRefresh?'Interval':'Rate';
  $('#rate').textContent=isRefresh?(isRunningHere()&&matchesRefreshSession&&state.refreshIntervalMs?durationLabel(state.refreshIntervalMs):config.refresh.random?durationLabel(config.refresh.minMs)+'–'+durationLabel(config.refresh.maxMs):durationLabel(config.refresh.intervalMs)):isScroll ? (config.scroll.smoothRandom?'Smooth · '+(config.scroll.smoothSpeed||'balanced'):(config.scroll.random?config.scroll.minMs+'–'+config.scroll.maxMs+' ms':config.scroll.intervalMs+' ms')) : isSequence ? (state.seqStepIndex>=0 ? (state.seqStepIndex+1)+' / '+config.sequence.steps.length:'—'):isHold?'—':ms ? (1000/ms).toFixed(ms<1000?1:2)+' / s':'—';
  $('#totalLabel').textContent=isRefresh?'refreshes':isScroll?'scrolls':isSequence?'actions':config.mode==='click'?'clicks':'presses';
  $('#helpText').textContent=config.mode==='key'?
    'Input stays in this tab. During priority bursts, the First key pauses; Second and Third run sequentially.':
    isSmart?'Waits for one visible, enabled matching element, then clicks its current position. Stop cancels waiting.':
    config.click.target==='cursor' ? 'Move the mouse over this tab to set the click position. On other tabs the last known point is retained.' :
    'Element targets follow their position on the page; fixed point uses viewport coordinates.';
  const runningHere=isRunningHere();
  const recordingHere=isRecordingHere();
  const recordingPoints=recordingHere&&recordingState.captureMode==='coordinates';
  const workflowRun=state.workflowRun;
  const workflowStatus=String(workflowRun?.status||workflowRun?.state||'').toUpperCase();
  const paused=runningHere&&(workflowStatus==='PAUSED'||String(state.status).toLowerCase()==='paused');
  const runningElse=isRunningElsewhere();
  $('#collapsedStatus').textContent=recordingHere?'Recording actions in this tab':paused?'Workflow paused · Review in Hub':runningHere&&isRefresh?(state.refreshWaitingForLoad?'Reloading this tab':state.nextRefreshAt?'Next refresh in '+countdown(state.nextRefreshAt-Date.now()):'Refreshing this tab'):runningHere?'Running in this tab':otherRunning>0 ? `Ready · ${otherRunning} other tab${otherRunning===1?'':'s'} active` : 'Ready in this tab';
  $('#collapsedDot').className='status-circle'+(runningHere?' running':'');
  $('#collapsedActionText').textContent=recordingHere?'Stop recording':runningHere?'Stop':'Start';
  $('#collapsedActionIcon').textContent=runningHere||recordingHere?'■':'▶︎';
  $('#collapsedAction').classList.toggle('is-running',runningHere||recordingHere);
  $('#collapsedAction').disabled=busy||!initialized;

  const target=activeTab;
  $('#tabLabel').textContent=target ? (target.title||target.url||'Untitled tab').slice(0,65):'Open a website tab';
  $('#tabId').textContent=target?.id!=null?'#'+target.id:'';
  const liveText=recordingHere?'Recording':paused?'Paused':runningHere?(isRefresh?(state.refreshWaitingForLoad?'Reloading':'Waiting'):(state.waitingFor?'Waiting for element':'Running')):uiError?'Error':isRefresh&&!matchesRefreshSession?'Ready':state.status==='error'?'Error':state.status==='completed'?'Completed':'Ready';
  setText('#statusText',liveText);
  $('#statusCircle').className='status-circle'+(runningHere||recordingHere?' running':uiError||stateHasError?' error':'');
  const brandLiveText=$('#brandLiveText'); if(brandLiveText) brandLiveText.textContent=liveText;
  const brandLiveDot=$('#brandLiveDot'); if(brandLiveDot) brandLiveDot.className='live-dot'+(runningHere?' running':runningElse?' elsewhere':state.status==='error'?' error':'');
  const scopeMode=$('#scopeMode'); if(scopeMode) scopeMode.textContent=otherRunning ? 'THIS TAB · '+otherRunning+' OTHER ACTIVE' : 'EXACT TAB ONLY';
  const scopeBanner=$('#runScopeBanner');
  if(scopeBanner){
    // Keep the Chrome/Edge popup compact: never add an extra vertical notice row.
    scopeBanner.hidden=true;
    scopeBanner.textContent='';
  }
  $('#total').textContent=Number(recordingHere?recordingState.recordedCount||0:isRefresh&&!matchesRefreshSession?0:state.count||0).toLocaleString('en-US');
  if(recordingHere)$('#totalLabel').textContent=recordingPoints?'captured points':'captured actions';
  $('#seqStats').hidden=!isSequence;
  $('#refreshStats').hidden=!isRefresh;
  $('#refreshCountdown').textContent=paused?'Paused':isRefresh&&runningHere?(state.refreshWaitingForLoad?'Loading…':state.nextRefreshAt?countdown(state.nextRefreshAt-Date.now()):'—'):'—';
  $('#refreshLimit').textContent=isRefresh&&config.refresh.repeat==='fixed'?(matchesRefreshSession?state.count||0:0)+' / '+config.refresh.count:'Until stopped';
  $('#seqCycle').textContent=String(state.seqCycles||0);
  const seqActiveStep=config.sequence.steps[state.seqStepIndex];
  $('#seqProgress').textContent=seqActiveStep ? (state.seqStepProgress||0)+' / '+(seqActiveStep.type==='wait'?1:seqActiveStep.count):'—';

  $('#extraStats').hidden=config.mode!=='key'||(!config.secondary.enabled&&!config.tertiary.enabled);
  for(const [name,keyId,totalId,nextId,statCount,statProgress,statBusy,nextAt] of [
    ['secondary','#extraStatsKey','#extraTotal','#extraNext','secondaryCount','secondaryProgress','secondaryBusy','nextSecondaryAt'],
    ['tertiary','#thirdStatsKey','#thirdTotal','#thirdNext','tertiaryCount','tertiaryProgress','tertiaryBusy','nextTertiaryAt']]){
    $('#'+keyId.slice(1)).textContent=keyLabel(config[name].key);
    $(totalId).textContent=Number(state[statCount]||0).toLocaleString('en-US');
    $(nextId).textContent=state[statBusy] ? 'Burst '+(state[statProgress]||0)+'/'+config[name].count :
      (state.running && state[nextAt]?countdown(state[nextAt]-Date.now()):'—');
  }
  $('#elapsed').textContent=timeLabel(Math.max(0,recordingHere?Date.now()-recordingState.startedAt:isRefresh&&!matchesRefreshSession?0:state.elapsed||0));
  const supportedTab=/^https?:\/\//i.test(activeTab?.url||'');
  const errorMessage=uiError||visibleStateError||(!supportedTab?'Open a website tab to use automation. Browser settings and store pages may restrict access.':'');
  $('#error').hidden=!errorMessage;setText('#error',errorMessage);
  $('#toggleText').textContent=recordingHere?'Stop recording':runningHere?'Stop':isRefresh?'Start refreshing':isSequence?'Start sequence':'Start';$('#toggleSymbol').textContent=runningHere||recordingHere?'■':'▶︎';
  $('#toggle').title=recordingHere?'Stop recording and save the captured sequence':'Start or stop this tab only';
  $('#toggle').classList.toggle('stop-mode',runningHere||recordingHere);
  allControlsDisabled(runningHere||recordingHere||busy);
  $('#extraEnabled').disabled=runningHere||recordingHere||busy;
  $('#thirdEnabled').disabled=runningHere||recordingHere||busy;
  const canStartSequence=!isSequence || config.sequence.steps.some(step=>step.enabled!==false);
  $('#toggle').disabled=busy || !initialized || (!runningHere&&!recordingHere && (!canStartSequence || !supportedTab));
  $('#collapsedAction').disabled=$('#toggle').disabled;
  const recorderUnavailable=busy||!initialized||runningHere||(!recordingHere&&(!supportedTab||config.sequence.steps.length>=40));
  $('#seqRecordActions').disabled=recorderUnavailable||recordingPoints;
  $('#seqRecordActions').classList.toggle('is-recording',recordingHere&&!recordingPoints);
  $('#seqRecordActions').setAttribute('aria-pressed',String(recordingHere&&!recordingPoints));
  $('#seqRecordPoints').disabled=recorderUnavailable||(recordingHere&&!recordingPoints);
  $('#seqRecordPoints').classList.toggle('is-recording',recordingPoints);
  $('#seqRecordPoints').setAttribute('aria-pressed',String(recordingPoints));
  const recordLabel=$('#seqRecordActionsText')||$('#seqRecordActions span:last-child');
  recordLabel.textContent=recordingHere&&!recordingPoints?'Stop recording':'Record Actions';
  setText('#seqRecordPointsText',recordingPoints?'Stop recording points':'Record points');
  $('#recordingBanner').hidden=!recordingHere;
  setText('#recordingStatus',recordingPoints?'Recording points · '+(recordingState.recordedCount||0)+' saved · Choose the next point':'Recording · '+(recordingState?.recordedCount||0)+' actions · '+(recordingState?.stepCount||0)+' / 40 steps');
  setText('#recordingHint',recordingPoints?'Click each required position on the webpage. Each click adds a step. Stop from this popup or the on-page bar; Esc also ends point recording.':'Stop from this popup or the on-page bar to save. Recognized sensitive fields are skipped.');
  const watchdogEnabled=!!config.workflow?.watchdogEnabled||!!workflowRun;
  $('#watchdogCard').hidden=!isSequence||!watchdogEnabled;
  const timeline=workflowRun?.steps||workflowRun?.timeline||[];
  const passed=Array.isArray(timeline)?timeline.filter(step=>step.status==='PASSED').length:0;
  const failed=Array.isArray(timeline)?timeline.filter(step=>step.status==='FAILED').length:0;
  const unverified=Array.isArray(timeline)?timeline.filter(step=>step.status==='UNVERIFIED').length:0;
  setText('#watchdogSummary',workflowRun?(paused?'Paused · ':workflowStatus?workflowStatus.toLowerCase()+' · ':'')+passed+' passed · '+failed+' failed · '+unverified+' unverified':'Enabled · Verification configured in Automation Hub');
  $('#watchdogHubButton').disabled=false;
  const prioritySummary=$('#priorityKeysSummary');
  if(prioritySummary){const enabled=Number(config.secondary.enabled)+Number(config.tertiary.enabled);prioritySummary.textContent=enabled?enabled+' enabled':'Optional · off';}
}
function persistConfig(){
  if(activeTab?.id==null)return persistQueue;
  const snapshot=structuredClone(config),tabId=activeTab.id;
  persistQueue=persistQueue.catch(()=>{}).then(()=>send({type:'SAVE_TAB',tabId,config:snapshot}));
  void persistQueue.catch(e=>showRateNotice('Could not save tab settings: '+e.message));
  return persistQueue;
}
function modify(fn){
  if(!initialized || busy || isRunningHere()||isRecordingHere())return;
  fn();uiError='';if(state.error)state={...state,status:'ready',error:''};render();void persistConfig();
}
function reportError(message){uiError=String(message);render();}
function updateCount(field,property,min,max){const el=$(field);el.addEventListener('change',()=>modify(()=>{config.interval[property]=cap(el.value,min,max,0);if((config.mode==='click'||(config.mode==='key'&&config.action!=='hold'))&&getInterval()<10)config.interval={h:0,m:0,s:0,ms:10};intervalPresetCustom=true;lastPrimaryIntervalMs=getInterval();}));}
function updateExtraCount(field,property,min,max,name='secondary'){const el=$(field);el.addEventListener('change',()=>modify(()=>{config[name].interval[property]=cap(el.value,min,max,0);if(config[name].enabled&&getExtraInterval(name)<10)config[name].interval={h:0,m:0,s:0,ms:10};}));}

function renderScroll(){
  const c=config.scroll;
  $('#scrollSmoothRandom').checked=!!c.smoothRandom;
  $('#scrollSmoothControls').hidden=!c.smoothRandom;
  $('#scrollSmoothSpeed').value=c.smoothSpeed||'balanced';
  document.querySelectorAll('.scroll-standard-only').forEach(el=>el.hidden=!!c.smoothRandom);
  document.querySelectorAll('[data-scroll-direction]').forEach(b=>{const selected=b.dataset.scrollDirection===c.direction;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
  for(const [id,value] of [['scrollSteps',c.steps],['scrollTarget',c.target],['scrollInterval',c.intervalMs],['scrollMin',c.minMs],['scrollMax',c.maxMs],['scrollDelay',c.delayMs],['scrollStop',c.stop],['scrollCycles',c.cycles]]) {
    const el=$('#'+id);if(el && el!==document.activeElement)el.value=value;
  }
  $('#scrollRandom').checked=c.random;
  $('#scrollRandomRange').hidden=!!c.smoothRandom||!c.random;
  $('#scrollCycles').hidden=c.stop!=='fixed';
  $('#scrollNote').textContent=c.smoothRandom ? 'Smooth Random runs in this tab, varies scroll distances, pauses naturally, and reverses vertically at page boundaries. Website input does not guarantee an active/online presence indicator.' : 'Scroll is locked to this tab. Direction, speed and stop condition are independent per tab.';
}
function renderScrollPresets(){
  const select=$('#scrollPresets'),value=select.value;
  select.replaceChildren(new Option('Select preset…',''));
  scrollPresets.forEach(p=>select.add(new Option(p.name,p.id)));
  select.value=scrollPresets.some(p=>p.id===value)?value:'';
}
// Sequence editor — static UI templates only; user-controlled strings are escaped.
const safeHtml=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sequenceFieldLabels={count:'Action repeat count',spacingMs:'Gap between actions in milliseconds',afterMs:'Delay after step in milliseconds',waitMs:'Wait duration in milliseconds',timeoutMs:'Condition timeout in milliseconds',pollMs:'Condition polling interval in milliseconds','click.x':'Click X coordinate','click.y':'Click Y coordinate','click.smart.timeoutMs':'Detection timeout in milliseconds','scroll.x':'Horizontal scroll position in pixels','scroll.y':'Vertical scroll position in pixels'};
const intInput=(field,value,min,max,cls='seq-short')=>`<input class="${cls}" type="number" min="${min}" max="${max}" value="${safeHtml(value)}" data-field="${field}" aria-label="${sequenceFieldLabels[field]||field}">`;
const makeStep=type=>({id:'s'+crypto.randomUUID().replaceAll('-',''),type:type==='smart'?'click':type,enabled:true,key:'c',code:'KeyC',
 modifiers:{ctrl:false,alt:false,shift:false},count:1,spacingMs:300,afterMs:300,waitMs:1000,
 text:'',replace:true,scroll:{x:0,y:600,selector:''},
 condition:type==='condition'?{type:'visible',target:'',expected:''}:null,timeoutMs:10000,pollMs:250,onFailure:'pause',retryCount:0,checkpoint:'none',
 click:{button:'left',target:type==='smart'?'smart':'point',x:300,y:260,selector:'',pickedTabId:null,label:'',pointViewport:null,smart:smartDefaults()}});
function smartSequenceFields(c){
  const v=c.smart||smartDefaults();
  return `<div class="seq-smart-fields seq-wide"><label>Find by<select data-field="click.smart.by" aria-label="Smart detection method"><option value="text" ${v.by==='text'?'selected':''}>Button text</option><option value="selector" ${v.by==='selector'?'selected':''}>CSS selector</option></select></label>`+
    (v.by==='selector'?`<label>CSS selector<input type="text" data-field="click.selector" value="${safeHtml(c.selector)}" maxlength="1000" placeholder="#continue" aria-label="Smart element CSS selector"></label>`:
    `<label>Button text<input type="text" data-field="click.smart.text" value="${safeHtml(v.text)}" maxlength="200" placeholder="Continue" aria-label="Smart button text"></label><label>Match<select data-field="click.smart.match" aria-label="Smart text match"><option value="exact" ${v.match==='exact'?'selected':''}>Exact text</option><option value="contains" ${v.match==='contains'?'selected':''}>Contains</option></select></label>`)+
    `<label>Timeout (ms)${intInput('click.smart.timeoutMs',v.timeoutMs,10,600000,'seq-mid')}</label></div>`;
}
const conditionLabels={exists:'Element exists',notExists:'Element does not exist',visible:'Element is visible',hidden:'Element is hidden',enabled:'Element is enabled',disabled:'Element is disabled',textMatches:'Text matches',textContains:'Text contains',textChanged:'Text changes',attributeMatches:'Attribute matches',urlChanged:'URL changes',urlMatches:'URL matches pattern',countChanged:'Element count changes',scrollThreshold:'Scroll reaches position',domStable:'DOM becomes stable'};
function conditionSequenceFields(step){
  const c=step.condition||{type:'visible',target:'',expected:''};
  if(c.type==='all'||c.type==='any')return '<p class="seq-wide seq-step-note">This wait combines several conditions. Edit the combination in Automation Hub.</p><button type="button" data-action="hub" class="outline-button">Edit conditions</button>';
  const choices=Object.entries(conditionLabels).map(([value,label])=>`<option value="${value}" ${c.type===value?'selected':''}>${label}</option>`).join('');
  const targetNeeded=!['urlChanged','urlMatches'].includes(c.type);
  const expectedNeeded=['textMatches','textContains','attributeMatches','urlMatches','scrollThreshold','domStable'].includes(c.type);
  return `<div class="seq-smart-fields seq-wide"><label>Wait until<select data-field="condition.type" aria-label="Wait condition">${choices}</select></label>`+
    (targetNeeded?`<label>CSS selector<input type="text" data-field="condition.target" value="${safeHtml(c.target||'')}" maxlength="1000" placeholder="${c.type==='domStable'||c.type==='scrollThreshold'?'Optional: whole page':'#expected-element'}" aria-label="Wait target CSS selector"></label>`:'')+
    (c.type==='attributeMatches'?`<label>Attribute<input type="text" data-field="condition.attribute" value="${safeHtml(c.attribute||'')}" maxlength="80" placeholder="aria-expanded" aria-label="Expected attribute"></label>`:'')+
    (expectedNeeded?`<label>${c.type==='domStable'?'Stable for (ms)':c.type==='scrollThreshold'?'Scroll Y (px)':'Expected value'}<input type="text" data-field="condition.expected" value="${safeHtml(c.expected??'')}" maxlength="500" aria-label="Expected condition value"></label>`:'')+
    `<label>Timeout (ms)${intInput('timeoutMs',step.timeoutMs||10000,10,600000,'seq-mid')}</label><label>Check every (ms)${intInput('pollMs',step.pollMs||250,10,5000,'seq-mid')}</label><label>On timeout<select data-field="onFailure" aria-label="On wait timeout">${[['pause','Pause workflow'],['stop','Stop workflow'],['skip','Skip step'],['retry','Retry with limit'],['intervene','Request review']].map(([value,label])=>`<option value="${value}" ${(step.onFailure||'pause')===value?'selected':''}>${label}</option>`).join('')}</select></label></div>`;
}
function sequenceFields(step){
  if(step.type==='condition')return conditionSequenceFields(step);
  if(step.type==='checkpoint')return '<p class="seq-step-note seq-wide">Capture a local screenshot when this step runs. Enable screenshot consent in Automation Hub first.</p><button type="button" data-action="hub" class="outline-button">Open checkpoint settings</button>';
  if(step.type==='wait')return `<label class="seq-label">Wait</label>${intInput('waitMs',step.waitMs,10,3600000,'seq-mid')}<span class="seq-label">ms</span>`;
  const repeat=`<span class="seq-label">Times</span>${intInput('count',step.count,1,1000)}<span class="seq-label">Gap</span>${intInput('spacingMs',step.spacingMs,10,600000)}<span class="seq-label">ms</span>`;
  const after=`<span class="seq-label">After</span>${intInput('afterMs',step.afterMs,0,600000)}<span class="seq-label">ms</span>`;
  if(step.type==='text')return `<label class="seq-wide seq-step-note">Target CSS selector (empty = focused field)<input type="text" class="seq-wide" data-field="click.selector" value="${safeHtml(step.click.selector)}" maxlength="1000" aria-label="Text target CSS selector" placeholder="#message or leave empty"></label><textarea class="seq-textarea seq-wide" data-field="text" maxlength="10000" aria-label="Text to enter" placeholder="Enter text to replay…">${safeHtml(step.text)}</textarea><label class="seq-mod"><input type="checkbox" data-field="replace" ${step.replace!==false?'checked':''}>Replace existing text</label><span class="seq-end"></span>${after}`;
  if(step.type==='scroll')return `<label class="seq-wide seq-step-note">Scroll container CSS selector (empty = page)<input type="text" class="seq-wide" data-field="scroll.selector" value="${safeHtml(step.scroll.selector)}" maxlength="1000" aria-label="Scroll container CSS selector" placeholder="Leave empty for the page"></label><span class="seq-label">X</span>${intInput('scroll.x',step.scroll.x,0,10000000,'seq-mid')}<span class="seq-label">Y</span>${intInput('scroll.y',step.scroll.y,0,10000000,'seq-mid')}<span class="seq-label">px</span><span class="seq-end"></span>${after}`;
  if(step.type==='key')return `<button type="button" class="seq-key-record" data-action="record" title="Record the key">⌨︎ ${safeHtml(keyLabel(step.key))}</button>${repeat}
    <label class="seq-mod"><input type="checkbox" data-field="ctrl" ${step.modifiers.ctrl?'checked':''}>Ctrl</label>
    <label class="seq-mod"><input type="checkbox" data-field="alt" ${step.modifiers.alt?'checked':''}>Alt</label>
    <label class="seq-mod"><input type="checkbox" data-field="shift" ${step.modifiers.shift?'checked':''}>Shift</label>
    <span class="seq-end"></span>${after}`;
  const c=step.click;
  const opts=['left','middle','right'].map(k=>`<option value="${k}" ${c.button===k?'selected':''}>${k[0].toUpperCase()+k.slice(1)}</option>`).join('');
  return `<select data-field="click.target" aria-label="Click target"><option value="point" ${c.target==='point'?'selected':''}>X / Y</option><option value="element" ${c.target==='element'?'selected':''}>Element</option><option value="smart" ${c.target==='smart'?'selected':''}>Smart detect</option></select>`+
   (c.target==='point'?`<span class="seq-label">X</span>${intInput('click.x',c.x,0,99999)}<span class="seq-label">Y</span>${intInput('click.y',c.y,0,99999)}<button type="button" class="seq-record-point" data-action="record-point" title="Record this step's mouse position on the webpage">Record position</button>`:
    c.target==='smart'?smartSequenceFields(c):
    `<input type="text" class="seq-long" data-field="click.selector" value="${safeHtml(c.selector)}" placeholder="CSS selector" aria-label="Element CSS selector"><button class="seq-pick" type="button" data-action="pick" title="Pick element on webpage">⌖ Pick</button>`)+
    `<select data-field="click.button" aria-label="Mouse button">${opts}</select>${repeat}<span class="seq-end"></span>${after}`+
    (c.target==='point'&&c.pointViewport?'<p class="seq-point-hint seq-wide">Recorded with the debugging bar ready. Record again after resizing or zooming.</p>':'');
}
function renderSequence(){
  const q=config.sequence;
  $('#seqCountBadge').textContent=q.steps.length+' step'+(q.steps.length===1?'':'s');
  $('#seqEmpty').hidden=q.steps.length>0;
  $('#seqRepeat').value=q.repeat;$('#seqCycles').hidden=q.repeat!=='fixed';
  $('#seqCycles').value=q.cycles;$('#seqGap').value=q.gapMs;
  const signature=JSON.stringify(q.steps);
  if(signature===seqRendered || seqDraggingId || $('#seqSteps').contains(document.activeElement))return;
  seqRendered=signature;
  const list=$('#seqSteps');const scroll=list.scrollTop;
  list.replaceChildren();
  q.steps.forEach((step,i)=>{
    const el=document.createElement('article');el.className='seq-step'+(step.enabled===false?' seq-step-disabled':'');el.draggable=true;
    el.dataset.id=step.id;el.setAttribute('role','listitem');
    const kind=step.type==='click'?(step.click.target==='smart'?'Smart click':'Mouse click'):({key:'Key press',wait:'Wait',text:'Enter text',scroll:'Scroll',condition:'Wait until',checkpoint:'Checkpoint'}[step.type]||'Action');
    const icon={click:'◎',key:'⌨︎',wait:'◷',text:'T',scroll:'↕',condition:'◷',checkpoint:'▣'}[step.type]||'•';
    el.innerHTML=`<div class="seq-step-head"><span class="seq-drag" title="Drag to reorder">⠿</span><span class="seq-step-number">${i+1}</span><span class="seq-kind-icon" aria-hidden="true">${icon}</span><span class="seq-kind">${kind}</span><span class="seq-head-spacer"></span>
      <button type="button" data-action="toggle" class="seq-toggle" aria-label="${step.enabled===false?'Enable':'Disable'} step" aria-pressed="${step.enabled!==false}" title="${step.enabled===false?'Enable this step':'Temporarily disable this step'}">${step.enabled===false?'○':'●'}</button><button type="button" data-action="up" aria-label="Move step up" title="Move up" ${i===0?'disabled':''}>↑</button><button type="button" data-action="down" aria-label="Move step down" title="Move down" ${i===q.steps.length-1?'disabled':''}>↓</button><button type="button" data-action="remove" aria-label="Remove step" title="Remove">×</button></div><div class="seq-fields">${sequenceFields(step)}</div>`+
      ((step.preconditions?.length||step.postconditions?.length)?'<div class="seq-verification-note">Watchdog checks configured · Review verification in Automation Hub</div>':'');
    list.append(el);
  });
  list.scrollTop=scroll;
}
function changeSeqField(step,field,value){
  const num=(v,min,max,fall)=>cap(v,min,max,fall);
  switch(field){
    case 'count':step.count=num(value,1,1000,1);break;
    case 'spacingMs':step.spacingMs=num(value,10,600000,300);break;
    case 'afterMs':step.afterMs=num(value,0,600000,300);break;
    case 'waitMs':step.waitMs=num(value,10,3600000,1000);break;
    case 'timeoutMs':step.timeoutMs=num(value,10,600000,10000);break;
    case 'pollMs':step.pollMs=num(value,10,5000,250);break;
    case 'onFailure':step.onFailure=['pause','stop','retry','skip','intervene'].includes(value)?value:'pause';break;
    case 'condition.type':step.condition={type:conditionLabels[value]?value:'visible',target:step.condition?.target||'',expected:['domStable','scrollThreshold'].includes(value)?500:'',attribute:'',operator:'gte'};break;
    case 'condition.target':step.condition.target=String(value).slice(0,1000);break;
    case 'condition.attribute':step.condition.attribute=String(value).slice(0,80);break;
    case 'condition.expected':step.condition.expected=['domStable','scrollThreshold'].includes(step.condition.type)?num(value,0,10000000,500):String(value).slice(0,500);break;
    case 'click.x':step.click.x=num(value,0,99999,300);clearRecordedPoint(step.click);step.fingerprint=null;break;
    case 'click.y':step.click.y=num(value,0,99999,260);clearRecordedPoint(step.click);step.fingerprint=null;break;
    case 'click.selector':step.click.selector=String(value).slice(0,1000);step.click.pickedTabId=null;step.click.label='';break;
    case 'click.target':step.click.target=['element','smart'].includes(value)?value:'point';break;
    case 'click.smart.by':step.click.smart.by=value==='selector'?'selector':'text';break;
    case 'click.smart.text':step.click.smart.text=String(value).slice(0,200);break;
    case 'click.smart.match':step.click.smart.match=value==='contains'?'contains':'exact';break;
    case 'click.smart.timeoutMs':step.click.smart.timeoutMs=num(value,10,600000,10000);break;
    case 'text':step.text=String(value).slice(0,10000);break;
    case 'replace':step.replace=!!value;break;
    case 'scroll.x':step.scroll.x=num(value,0,10000000,0);break;
    case 'scroll.y':step.scroll.y=num(value,0,10000000,0);break;
    case 'scroll.selector':step.scroll.selector=String(value).slice(0,1000);break;
    case 'click.button':if(['left','right','middle'].includes(value))step.click.button=value;break;
    case 'ctrl':case 'alt':case 'shift':step.modifiers[field]=!!value;break;
  }
}
$('#seqSteps').addEventListener('change',event=>{
  const el=event.target,card=el.closest('.seq-step');if(!card || !el.dataset.field)return;
  modify(()=>{const step=config.sequence.steps.find(v=>v.id===card.dataset.id);if(step)changeSeqField(step,el.dataset.field,el.type==='checkbox'?el.checked:el.value);});
  // Commit edited numbers/toggles immediately, without rebuilding on each keystroke.
  el.blur();render();
});
$('#seqSteps').addEventListener('click',async event=>{
  const button=event.target.closest('button[data-action]'),card=event.target.closest('.seq-step');
  if(button?.dataset.action==='hub'){await openAutomationHub();return;}
  if(!button||!card||busy||isRunningHere()||isRecordingHere())return;
  const a=button.dataset.action,id=card.dataset.id,q=config.sequence;
  const index=q.steps.findIndex(v=>v.id===id);if(index<0)return;
  if(a==='record'){record('sequence:'+id);return;}
  if(a==='record-point'){await recordPointPosition(id);return;}
  if(a==='pick'){
    if(!activeTab?.id)return reportError('Open a website tab first.');
    try{busy=true;render();await persistQueue.catch(()=>{});await send({type:'SAVE_TAB',tabId:activeTab.id,config});await send({type:'PICK',tabId:activeTab.id,sequenceStepId:id});window.close();}
    catch(e){busy=false;reportError(e.message);}return;
  }
  // Buttons keep keyboard focus after click. Blur before the edit so renderSequence
  // can rebuild the cards immediately (v1.3 left them visually unchanged).
  button.blur();
  modify(()=>{
    if(a==='remove')q.steps.splice(index,1);
    if(a==='toggle')q.steps[index].enabled=q.steps[index].enabled===false;
    if(a==='up' && index>0)[q.steps[index],q.steps[index-1]]=[q.steps[index-1],q.steps[index]];
    if(a==='down' && index<q.steps.length-1)[q.steps[index],q.steps[index+1]]=[q.steps[index+1],q.steps[index]];
  });
});
$('#seqSteps').addEventListener('dragstart',e=>{
  const card=e.target.closest('.seq-step');if(!card || isRunningHere()||isRecordingHere())return e.preventDefault();
  seqDraggingId=card.dataset.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',seqDraggingId);
  card.classList.add('is-dragging');
});
$('#seqSteps').addEventListener('dragover',e=>{if(!seqDraggingId)return;e.preventDefault();e.dataTransfer.dropEffect='move';e.target.closest('.seq-step')?.classList.add('drag-over');});
$('#seqSteps').addEventListener('dragleave',e=>{e.target.closest('.seq-step')?.classList.remove('drag-over');});
$('#seqSteps').addEventListener('drop',e=>{
  if(!seqDraggingId)return;e.preventDefault();
  const card=e.target.closest('.seq-step'),id=seqDraggingId;seqDraggingId=null;
  document.querySelectorAll('.seq-step').forEach(el=>el.classList.remove('drag-over','is-dragging'));
  if(!card || card.dataset.id===id)return;
  // An editor input may still be focused while a card is dragged.
  if($('#seqSteps').contains(document.activeElement))document.activeElement.blur();
  modify(()=>{const q=config.sequence.steps;const from=q.findIndex(v=>v.id===id),to=q.findIndex(v=>v.id===card.dataset.id);
    if(from<0||to<0)return;const [step]=q.splice(from,1);q.splice(to,0,step);
  });
});
$('#seqSteps').addEventListener('dragend',()=>{seqDraggingId=null;document.querySelectorAll('.seq-step').forEach(el=>el.classList.remove('drag-over','is-dragging'));render();});
for(const [selector,type] of [['#seqAddClick','click'],['#seqAddSmart','smart'],['#seqAddKey','key'],['#seqAddText','text'],['#seqAddScroll','scroll'],['#seqAddWait','wait'],['#seqAddCondition','condition']])
 $(selector).addEventListener('click',()=>modify(()=>{if(config.sequence.steps.length>=40){reportError('Maximum 40 steps per sequence.');return;}config.sequence.steps.push(makeStep(type));if(type==='condition')config.workflow={...(config.workflow||{}),id:config.workflow?.id||'tab-'+crypto.randomUUID(),name:config.workflow?.name||'Tab sequence',watchdogEnabled:true,screenshotsOptIn:config.workflow?.screenshotsOptIn===true};}));
$('#seqClear').addEventListener('click',()=>modify(()=>{config.sequence.steps=[];}));
$('#seqRepeat').addEventListener('change',()=>modify(()=>{config.sequence.repeat=$('#seqRepeat').value;}));
$('#seqCycles').addEventListener('change',()=>modify(()=>{config.sequence.cycles=cap($('#seqCycles').value,1,100000,3);}));
$('#seqGap').addEventListener('change',()=>modify(()=>{config.sequence.gapMs=cap($('#seqGap').value,10,3600000,1000);}));
function renderProfiles(){
  const select=$('#seqProfiles'),current=select.value;
  select.replaceChildren(new Option('Saved profiles…',''));
  profiles.forEach(p=>select.add(new Option(p.name,p.id)));
  select.value=profiles.some(p=>p.id===current)?current:'';
}
function validEntries(value,field){
  const seen=new Set();
  return Array.isArray(value)?value.filter(p=>{
    if(!p||typeof p!=='object'||typeof p.id!=='string'||!p.id||p.id.length>100||seen.has(p.id)||
      typeof p.name!=='string'||!p.name.trim()||p.name.length>100||!p[field]||typeof p[field]!=='object')return false;
    seen.add(p.id);return true;
  }).slice(0,20):[];
}
function validShortcuts(value){
  const defaults=cloneShortcuts(DEFAULT_SHORTCUTS);
  if(!value||typeof value!=='object')return defaults;
  const legacyStop=value.stop?.key==='X'&&value.stop?.alt===true&&value.stop?.shift===true&&!value.stop?.ctrl;
  const legacyDefault=legacyStop&&(
    (value.toggle?.key==='S'&&value.toggle?.alt===true&&value.toggle?.shift===true&&!value.toggle?.ctrl)||
    (value.toggle?.key==='A'&&value.toggle?.alt===true&&!value.toggle?.shift&&!value.toggle?.ctrl)
  );
  const oldDefaultToggle=value.toggle?.key==='A'&&value.toggle?.alt===true&&!value.toggle?.shift&&!value.toggle?.ctrl;
  const oldDefaultStopUnset=!value.stop?.key;
  if(legacyDefault||(oldDefaultToggle&&oldDefaultStopUnset))return defaults;
  for(const name of ['toggle','stop']){
    const s=value[name];
    if(s&&typeof s.key==='string'&&s.key.length>0&&s.key.length<=24&&typeof s.code==='string'&&
      (s.ctrl||s.alt||s.shift||/^F([1-9]|1[0-2])$/.test(s.key)))
      defaults[name]={key:s.key,code:s.code,ctrl:!!s.ctrl,alt:!!s.alt,shift:!!s.shift};
  }
  return shortcutLabel(defaults.toggle)===shortcutLabel(defaults.stop)?cloneShortcuts(DEFAULT_SHORTCUTS):defaults;
}
$('#seqSaveProfile').addEventListener('click',async()=>{
  if(busy||isRunningHere()||isRecordingHere())return;
  const name=$('#seqProfileName').value.trim();if(!name)return reportError('Enter a profile name before saving.');
  if(profiles.length>=20)return reportError('Maximum 20 saved profiles.');
  const entry={id:'p'+crypto.randomUUID().replaceAll('-',''),name:name.slice(0,40),sequence:structuredClone(config.sequence)};
  try{
    const next=[...profiles,entry];await chrome.storage.local.set({sequenceProfiles:next});profiles=next;
    renderProfiles();$('#seqProfiles').value=entry.id;$('#seqProfileName').value='';$('#saveHint').textContent='Profile saved';
  }catch(e){reportError('Could not save profile: '+e.message);}
});
async function loadSavedSettings(patch){
  if(busy||isRunningHere()||isRecordingHere())return;
  busy=true;render();
  try{
    await persistQueue.catch(()=>{});
    const result=await send({type:'SAVE_TAB',tabId:activeTab?.id,config:{...config,...patch}});
    config=result.saved;state={...state,status:'ready',error:''};uiError='';seqRendered='';
  }finally{busy=false;render();}
}
$('#seqLoadProfile').addEventListener('click',async()=>{
  const entry=profiles.find(p=>p.id===$('#seqProfiles').value);if(!entry)return reportError('Choose a profile first.');
  const sequence=structuredClone(entry.sequence);
  // An explicit profile load reuses selectors in this tab, never another tab's runtime binding.
  if(Array.isArray(sequence.steps))for(const step of sequence.steps)if(step?.click)step.click.pickedTabId=null;
  try{await loadSavedSettings({sequence});$('#saveHint').textContent='Profile loaded';}
  catch(e){reportError('Could not load profile: '+e.message);}
});
$('#seqDeleteProfile').addEventListener('click',async()=>{
  const id=$('#seqProfiles').value;if(!id)return;
  try{const next=profiles.filter(p=>p.id!==id);await chrome.storage.local.set({sequenceProfiles:next});profiles=next;renderProfiles();}
  catch(e){reportError('Could not delete profile: '+e.message);}
});

$('#collapseToggle').addEventListener('click',()=>setCollapsed(!popupCollapsed));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(settingsIsOpen()){
      e.preventDefault();e.stopImmediatePropagation();
      if(shortcutCapture){ shortcutCapture=null;setCaptureGuard(false);updateShortcutUI(); }
      else if(!$('#resetConfirm').hidden){$('#resetConfirm').hidden=true;$('#hardReset').hidden=false;}
      else showSettings(false);
    }
  }
},true);

const EDGE_ADDONS_EXTENSION_ID = 'idmaachffjnmcddngcphbnlghpgemnlm';
// Published store identities are distinct for Chrome and Edge.
const CHROME_WEB_STORE_EXTENSION_ID = 'hkkjjgafifklhcmijijaagnldfceeeei';
let rateNoticeTimer;
function showRateNotice(message){
  const el=$('#rateNotice');
  el.textContent=message;
  el.hidden=false;
  clearTimeout(rateNoticeTimer);
  rateNoticeTimer=setTimeout(()=>{el.hidden=true;},4500);
}
$('#collapsedAction').addEventListener('click',()=>$('#toggle').click());
// Auto Scroll controls are included for all users.
document.querySelectorAll('[data-scroll-direction]').forEach(b=>b.addEventListener('click',()=>modify(()=>{config.scroll.direction=b.dataset.scrollDirection;})));
for(const [id,key,min,max,defaultValue] of [['scrollSteps','steps',1,30,3],['scrollInterval','intervalMs',10,3600000,1000],['scrollMin','minMs',10,3600000,700],['scrollMax','maxMs',10,3600000,1400],['scrollDelay','delayMs',0,3600000,0],['scrollCycles','cycles',1,1000000,100]]) {
  $('#'+id).addEventListener('change',()=>modify(()=>{config.scroll[key]=cap($('#'+id).value,min,max,defaultValue);}));
}
$('#scrollTarget').addEventListener('change',()=>modify(()=>{config.scroll.target=$('#scrollTarget').value;}));
$('#scrollStop').addEventListener('change',()=>modify(()=>{config.scroll.stop=$('#scrollStop').value;}));
$('#scrollRandom').addEventListener('change',()=>modify(()=>{config.scroll.random=$('#scrollRandom').checked;}));
$('#scrollSmoothRandom').addEventListener('change',()=>modify(()=>{config.scroll.smoothRandom=$('#scrollSmoothRandom').checked;}));
$('#scrollSmoothSpeed').addEventListener('change',()=>modify(()=>{config.scroll.smoothSpeed=$('#scrollSmoothSpeed').value;}));
$('#scrollSave').addEventListener('click',async()=>{
  if(busy||isRunningHere()||isRecordingHere())return;
  const name=$('#scrollPresetName').value.trim();
  if(!name)return reportError('Enter an Auto Scroll preset name.');
  if(scrollPresets.length>=20)return reportError('Maximum 20 Auto Scroll presets.');
  const id='scroll_'+crypto.randomUUID();
  try{
    const next=[...scrollPresets,{id,name:name.slice(0,36),settings:structuredClone(config.scroll)}];
    await chrome.storage.local.set({scrollPresets:next});scrollPresets=next;
    renderScrollPresets();$('#scrollPresets').value=id;$('#scrollPresetName').value='';$('#saveHint').textContent='Scroll preset saved';
  }catch(e){reportError('Could not save preset: '+e.message);}
});
$('#scrollLoad').addEventListener('click',async()=>{
  const preset=scrollPresets.find(p=>p.id===$('#scrollPresets').value);
  if(!preset)return reportError('Choose an Auto Scroll preset to load.');
  try{await loadSavedSettings({scroll:structuredClone(preset.settings)});$('#saveHint').textContent='Scroll preset loaded';}
  catch(e){reportError('Could not load preset: '+e.message);}
});
$('#scrollDelete').addEventListener('click',async()=>{
  const id=$('#scrollPresets').value;
  if(!id)return;
  try{const next=scrollPresets.filter(p=>p.id!==id);await chrome.storage.local.set({scrollPresets:next});scrollPresets=next;renderScrollPresets();}
  catch(e){reportError('Could not delete preset: '+e.message);}
});
modeBtns.forEach(b=>{
  b.addEventListener('click',()=>{stopRecord();modify(()=>config.mode=b.dataset.mode);});
  b.addEventListener('keydown',event=>{
    const index=modeBtns.indexOf(b);
    const next=event.key==='Home'?0:event.key==='End'?modeBtns.length-1:
      event.key==='ArrowRight'?(index+1)%modeBtns.length:event.key==='ArrowLeft'?(index+modeBtns.length-1)%modeBtns.length:-1;
    if(next<0||busy||isRunningHere()||isRecordingHere())return;
    event.preventDefault();modeBtns[next].click();modeBtns[next].focus();
  });
});
$('#themeToggle')?.addEventListener('click',async()=>{
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
  await applyTheme(next);
});
document.querySelectorAll('[data-mod]').forEach(b=>b.addEventListener('click',()=>modify(()=>{const k=b.dataset.mod;config.modifiers[k]=!config.modifiers[k];})));
document.querySelectorAll('#actions [data-action]').forEach(b=>b.addEventListener('click',()=>modify(()=>{config.action=b.dataset.action;if(config.action==='hold')config.repeat='until';})));
document.querySelectorAll('[data-repeat]').forEach(b=>b.addEventListener('click',()=>modify(()=>{if(config.action==='hold'&&config.mode==='key'&&b.dataset.repeat==='fixed')return;config.repeat=b.dataset.repeat;})));
document.querySelectorAll('[data-target]').forEach(b=>b.addEventListener('click',()=>modify(()=>{
  if(b.dataset.target==='smart'&&config.click.target!=='smart'){config.repeat='fixed';config.count=1;}
  config.click.target=b.dataset.target;
})));
for(const [id,field] of [['smartBy','by'],['smartText','text'],['smartMatch','match'],['smartTimeout','timeoutMs']]){
  $('#'+id).addEventListener('change',()=>modify(()=>{
    const smart=config.click.smart||(config.click.smart=smartDefaults());
    smart[field]=field==='timeoutMs'?cap($('#'+id).value,10,600000,10000):field==='text'?$('#'+id).value.slice(0,200):$('#'+id).value;
  }));
}
updateCount('#hours','h',0,23);updateCount('#minutes','m',0,59);updateCount('#seconds','s',0,59);updateCount('#milliseconds','ms',0,999);
document.querySelectorAll('[data-interval-preset]').forEach(button=>button.addEventListener('click',()=>{
  if(!initialized||busy||isRunningHere()||isRecordingHere())return;
  if(button.dataset.intervalPreset==='custom'){
    intervalPresetCustom=true;render();$('#hours').focus();return;
  }
  modify(()=>{const ms=Number(button.dataset.intervalPreset);intervalPresetCustom=false;config.interval={h:0,m:0,s:Math.floor(ms/1000),ms:ms%1000};});
}));
for(const [id,key,fallback] of [['refreshInterval','intervalMs',30000],['refreshMin','minMs',10000],['refreshMax','maxMs',30000]]){
  $('#'+id).addEventListener('change',()=>modify(()=>{
    const c=config.refresh||(config.refresh=refreshDefaults());
    c[key]=cap(Number($('#'+id).value)*1000,10,86400000,fallback);
    if(c.minMs>c.maxMs){if(key==='minMs')c.maxMs=c.minMs;else if(key==='maxMs')c.minMs=c.maxMs;}
  }));
}
$('#refreshRandom').addEventListener('change',()=>modify(()=>{(config.refresh||(config.refresh=refreshDefaults())).random=$('#refreshRandom').checked;}));
$('#refreshRepeat').addEventListener('change',()=>modify(()=>{(config.refresh||(config.refresh=refreshDefaults())).repeat=$('#refreshRepeat').value;}));
$('#refreshCount').addEventListener('change',()=>modify(()=>{(config.refresh||(config.refresh=refreshDefaults())).count=cap($('#refreshCount').value,1,1000000,10);}));
updateExtraCount('#extraHours','h',0,23);updateExtraCount('#extraMinutes','m',0,59);updateExtraCount('#extraSeconds','s',0,59);updateExtraCount('#extraMilliseconds','ms',0,999);
updateExtraCount('#thirdHours','h',0,23,'tertiary');updateExtraCount('#thirdMinutes','m',0,59,'tertiary');updateExtraCount('#thirdSeconds','s',0,59,'tertiary');updateExtraCount('#thirdMilliseconds','ms',0,999,'tertiary');
$('#extraEnabled').addEventListener('change',e=>modify(()=>{config.secondary.enabled=e.target.checked;}));
$('#thirdEnabled').addEventListener('change',e=>modify(()=>{config.tertiary.enabled=e.target.checked;}));
$('#extraPressCount').addEventListener('change',()=>modify(()=>{config.secondary.count=cap($('#extraPressCount').value,1,1000,5);}));
$('#thirdPressCount').addEventListener('change',()=>modify(()=>{config.tertiary.count=cap($('#thirdPressCount').value,1,1000,3);}));

$('#count').addEventListener('change',()=>modify(()=>{config.count=cap($('#count').value,1,10000000,100);}));
function clearRecordedPoint(click){click.pointViewport=null;click.pickedTabId=null;click.selector='';click.fingerprint=null;click.label='';}
$('#x').addEventListener('change',()=>modify(()=>{config.click.x=cap($('#x').value,0,99999,300);clearRecordedPoint(config.click);}));
$('#y').addEventListener('change',()=>modify(()=>{config.click.y=cap($('#y').value,0,99999,260);clearRecordedPoint(config.click);}));
$('#mouseButton').addEventListener('change',()=>modify(()=>{config.click.button=$('#mouseButton').value;}));
$('#selector').addEventListener('change',()=>modify(()=>{config.click.selector=$('#selector').value.slice(0,1000);config.click.pickedTabId=null;config.click.label='';if(config.click.selector&&config.click.target!=='smart')config.click.target='element';}));
const supportedCode=code=>/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2]))$/.test(code) ||
  ['Space','Enter','Escape','Tab','Backspace','Delete','Insert','Home','End','PageUp','PageDown',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Semicolon','Equal','Comma','Minus','Period',
  'Slash','Backquote','BracketLeft','BracketRight','Backslash','Quote'].includes(code);
function record(which){
  if(!initialized||busy||isRunningHere()||isRecordingHere())return;
  shortcutCapture=null;
  if(capturing)stopRecord();
  capturing=which;
  setCaptureGuard(true);
  if(which.startsWith('sequence:')){
    const id=which.slice(9),card=[...document.querySelectorAll('.seq-step')].find(el=>el.dataset.id===id);
    const btn=card?.querySelector('[data-action="record"]');
    if(btn){btn.classList.add('recording');btn.textContent='Press a key…';}
    return;
  }
  const btn=$(which==='secondary'?'#extraRecord':which==='tertiary'?'#thirdRecord':'#record');
  const chip=$(which==='secondary'?'#extraKeyButton':which==='tertiary'?'#thirdKeyButton':'#keyButton');
  btn.classList.add('recording');btn.textContent='Press a key…';chip.classList.add('recording');
}
function stopRecord(){
  if(!capturing){if(!shortcutCapture)setCaptureGuard(false);return;}
  const which=capturing;capturing=null;
  if(!shortcutCapture)setCaptureGuard(false);
  if(which.startsWith('sequence:')){
    const id=which.slice(9),card=[...document.querySelectorAll('.seq-step')].find(el=>el.dataset.id===id);
    const btn=card?.querySelector('[data-action="record"]');
    if(btn){btn.classList.remove('recording');const step=config.sequence.steps.find(v=>v.id===id);btn.textContent='⌨︎ '+keyLabel(step?.key||'c');}
    return;
  }
  const btn=$(which==='secondary'?'#extraRecord':which==='tertiary'?'#thirdRecord':'#record');
  const chip=$(which==='secondary'?'#extraKeyButton':which==='tertiary'?'#thirdKeyButton':'#keyButton');
  btn.classList.remove('recording');chip.classList.remove('recording');
  btn.innerHTML='<span class="orange-dot"></span> Record key';
}
$('#record').addEventListener('click',()=>record('primary'));
$('#keyButton').addEventListener('click',()=>record('primary'));
$('#extraRecord').addEventListener('click',()=>record('secondary'));
$('#extraKeyButton').addEventListener('click',()=>record('secondary'));
$('#thirdRecord').addEventListener('click',()=>record('tertiary'));
$('#thirdKeyButton').addEventListener('click',()=>record('tertiary'));
document.addEventListener('keydown',e=>{
  if(shortcutCapture){
    e.preventDefault();e.stopImmediatePropagation();
    if(['Control','Alt','Shift','Meta'].includes(e.key)) return;
    if(e.metaKey){$('#shortcutFeedback').textContent='Use Ctrl, Alt or Shift for popup shortcuts.';return;}
    const key=(e.key||'').length===1?e.key.toUpperCase():e.key;
    if(!e.ctrlKey && !e.altKey && !e.shiftKey && !/^F([1-9]|1[0-2])$/.test(key)){
      $('#shortcutFeedback').textContent='Add Ctrl, Alt or Shift.';
      return;
    }
    const candidate={ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,key,code:e.code};
    const other=shortcutCapture==='toggle'?'stop':'toggle';
    if(shortcutMatches(customShortcuts[other],e)){$('#shortcutFeedback').textContent='Start and Stop need different shortcuts.';return;}
    const previous=cloneShortcuts(customShortcuts);
    customShortcuts[shortcutCapture]=candidate;
    shortcutCapture=null;
    setCaptureGuard(false);
    $('#shortcutFeedback').textContent='Shortcut saved';
    void saveShortcuts().then(saved=>{if(!saved){customShortcuts=previous;updateShortcutUI();}});
    return;
  }
  if(!capturing)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(['Control','Alt','Shift','Meta'].includes(e.key))return;
  if(e.key==='Escape'){stopRecord();render();return;}
  if(e.metaKey){showRateNotice('Command/Meta combinations are not supported. Use Ctrl, Alt or Shift.');return;}
  const which=capturing;
  if(!supportedCode(e.code)){
    if(which.startsWith('sequence:')){
      const card=[...document.querySelectorAll('.seq-step')].find(el=>el.dataset.id===which.slice(9));
      const btn=card?.querySelector('[data-action="record"]');if(btn)btn.textContent='Unsupported key';
    } else $(which==='secondary'?'#extraRecord':which==='tertiary'?'#thirdRecord':'#record').textContent='Unsupported — try again';
    return;
  }
  modify(()=>{
    if(which.startsWith('sequence:')){
      const step=config.sequence.steps.find(v=>v.id===which.slice(9));
      if(step){step.key=e.key;step.code=e.code;step.modifiers={ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey};}
    }else if(which==='secondary' || which==='tertiary'){
      config[which].key=e.key;config[which].code=e.code;
    }else{
      config.key=e.key;config.code=e.code;
      config.modifiers={ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey};
    }
  });
  stopRecord();render();
},true);
$('#pick').addEventListener('click',async()=>{
  if(!activeTab?.id)return reportError('Open a website first.');
  try{busy=true;render();await persistQueue.catch(()=>{});await send({type:'SAVE_TAB',tabId:activeTab.id,config});await send({type:'PICK',tabId:activeTab.id});window.close();}
  catch(e){busy=false;reportError(e.message);}
});
async function recordPointPosition(sequenceStepId=null){
  if(!initialized||busy||isRunningHere()||isRecordingHere())return;
  if(activeTab?.id==null)return reportError('Open a website tab first.');
  stopRecord();uiError='';operationVersion++;busy=true;render();
  try{
    await persistQueue;
    await send({type:'SAVE_TAB',tabId:activeTab.id,config});
    await send({type:'PICK',tabId:activeTab.id,target:'point',...(sequenceStepId?{sequenceStepId}:{})});
    window.close();
  }catch(e){busy=false;reportError(e.message);}
}
$('#recordPosition').addEventListener('click',()=>void recordPointPosition());
$('#recordCursorPosition').addEventListener('click',()=>void recordPointPosition());
$('#toggle').addEventListener('click',async()=>{
  if(busy||!initialized)return;
  if(isRecordingHere()){await toggleActionRecording();return;}
  stopRecord();uiError='';operationVersion++;busy=true;render();
  try {
    let result;
    if(isRunningHere())result=await send({type:'STOP',tabId:activeTab?.id});
    else{await persistQueue.catch(()=>{});result=await send({type:'START',tabId:activeTab?.id,config});}
    state=result.state;
    if(state.config)config=state.config;
  } catch(e){reportError(e.message);} finally{busy=false;render();}
});
async function toggleActionRecording(captureMode='elements'){
  if(busy||!initialized||isRunningHere())return;
  stopRecord();uiError='';busy=true;operationVersion++;render();
  try{
    const stopping=isRecordingHere();
    if(!stopping){
      await persistQueue.catch(()=>{});
      config.mode='sequence';
      await send({type:'SAVE_TAB',tabId:activeTab?.id,config});
    }
    const result=await send({type:stopping?'RECORD_STOP':'RECORD_START',tabId:activeTab?.id,...(!stopping?{captureMode}: {})});
    recordingState=result.recording||null;
    if(result.saved)config=result.saved;
    seqRendered='';
    if(stopping)$('#saveHint').textContent='Recorded sequence saved';
    else window.close();
  }catch(e){reportError(e.message);}
  finally{busy=false;render();}
}
$('#seqRecordActions').addEventListener('click',()=>void toggleActionRecording());
$('#seqRecordPoints').addEventListener('click',()=>void toggleActionRecording('coordinates'));
$('#save').addEventListener('click',async()=>{
  try{await persistQueue.catch(()=>{});await send({type:'SAVE',tabId:activeTab?.id,config});uiError='';render();$('#saveHint').textContent='Default saved';
    setTimeout(()=>{$('#saveHint').textContent='';},1800);
  }catch(e){reportError(e.message);}
});
$('#settingsLink').addEventListener('click',e=>{e.preventDefault();showSettings(!settingsIsOpen());});
async function openAutomationHub(){
  try{
    await persistQueue.catch(()=>{});
    const params=new URLSearchParams();if(activeTab?.id!=null)params.set('tabId',String(activeTab.id));
    const runId=state?.workflowRun?.id||state?.workflowRun?.runId;if(runId)params.set('runId',runId);
    await chrome.tabs.create({url:chrome.runtime.getURL('hub.html')+(params.size?'?'+params.toString():'')});
  }catch(e){reportError('Could not open Automation Hub: '+e.message);}
}
$('#hubLink').addEventListener('click',e=>{e.preventDefault();void openAutomationHub();});
$('#watchdogHubButton').addEventListener('click',()=>void openAutomationHub());
$('#settingsFooterBack').addEventListener('click',()=>showSettings(false));
$('#settingsClose').addEventListener('click',()=>showSettings(false));
$('#faqLink').addEventListener('click',e=>{e.preventDefault();chrome.tabs.create({url:chrome.runtime.getURL('faq.html')}).catch(err=>reportError(err.message||String(err)));});
$('#shortcutToggleRecord').addEventListener('click',()=>{stopRecord();shortcutCapture='toggle';setCaptureGuard(true);$('#shortcutFeedback').textContent='Press a combination, or Esc to cancel';updateShortcutUI();});
$('#shortcutStopRecord').addEventListener('click',()=>{stopRecord();shortcutCapture='stop';setCaptureGuard(true);$('#shortcutFeedback').textContent='Press a combination, or Esc to cancel';updateShortcutUI();});
$('#shortcutDefaults').addEventListener('click',async()=>{
  shortcutCapture=null;
  setCaptureGuard(false);
  customShortcuts=cloneShortcuts(DEFAULT_SHORTCUTS);
  if(await saveShortcuts())$('#shortcutFeedback').textContent='Defaults restored';
});
$('#manageGlobalShortcuts').addEventListener('click',()=>{
  chrome.tabs.create({url:(isEdge?'edge':'chrome')+'://extensions/shortcuts'}).catch(err=>{ $('#settingsError').textContent=err.message||String(err);$('#settingsError').hidden=false; });
});
for(const button of document.querySelectorAll('[data-settings-theme]')){
  button.addEventListener('click',()=>void applyTheme(button.dataset.settingsTheme));
}

function getDeviceProfile(id){return DEVICE_PROFILES.find(item=>item.id===id)||null;}
function renderDevicePicker(){
  const native=$('#desktopProfile'),menu=$('#devicePickerMenu'),trigger=$('#devicePickerTrigger');
  if(!native||!menu||!trigger)return;
  native.replaceChildren();menu.replaceChildren();
  for(const groupData of DEVICE_PROFILE_GROUPS){
    const group=document.createElement('optgroup');group.label=groupData.label;native.append(group);
    const heading=document.createElement('div');heading.className='device-picker-group';heading.textContent=groupData.label;menu.append(heading);
    for(const item of groupData.items){
      const option=document.createElement('option');option.value=item.id;option.textContent=item.name;group.append(option);
      const button=document.createElement('button');button.type='button';button.className='device-picker-option';button.setAttribute('role','option');button.dataset.value=item.id;button.textContent=item.name;
      button.addEventListener('click',()=>{native.value=item.id;window.updateDevicePicker?.();updateBrowserCompatibility();trigger.setAttribute('aria-expanded','false');menu.hidden=true;});
      menu.append(button);
    }
  }
  window.updateDevicePicker=()=>{
    const selected=native.selectedOptions[0];$('#devicePickerValue').textContent=selected?.textContent||'Windows 11 Desktop';
    menu.querySelectorAll('.device-picker-option').forEach(button=>{const active=button.dataset.value===native.value;button.classList.toggle('selected',active);button.setAttribute('aria-selected',String(active));});
  };
  trigger.addEventListener('click',()=>{const open=trigger.getAttribute('aria-expanded')==='true';trigger.setAttribute('aria-expanded',String(!open));menu.hidden=open;if(!open)menu.scrollTop=0;});
  document.addEventListener('click',e=>{if(!e.target.closest('#devicePicker')){trigger.setAttribute('aria-expanded','false');menu.hidden=true;}});
  window.updateDevicePicker();
}
function renderAgentLanguagePicker(){
  const menu=$('#agentLanguageMenu'),trigger=$('#agentLanguageTrigger'),value=$('#agentLanguageValue'),native=$('#agentLanguage');
  if(!menu||!trigger||!native)return;
  menu.replaceChildren();native.replaceChildren();
  for(const item of AGENT_LANGUAGES){
    const option=document.createElement('option');option.value=item.id;option.textContent=item.name;native.append(option);
    const button=document.createElement('button');button.type='button';button.className='device-picker-option';button.setAttribute('role','option');button.dataset.value=item.id;button.textContent=item.name;
    button.addEventListener('click',()=>{native.value=item.id;updateAgentLanguagePicker(item.id);trigger.setAttribute('aria-expanded','false');menu.hidden=true;});
    menu.append(button);
  }
  trigger.addEventListener('click',()=>{const open=trigger.getAttribute('aria-expanded')==='true';trigger.setAttribute('aria-expanded',String(!open));menu.hidden=open;if(!open)menu.scrollTop=0;});
  document.addEventListener('click',e=>{if(!e.target.closest('#agentLanguagePicker')){trigger.setAttribute('aria-expanded','false');menu.hidden=true;}});
}
function updateAgentLanguagePicker(id){
  const native=$('#agentLanguage'),value=$('#agentLanguageValue'),menu=$('#agentLanguageMenu');
  if(!native||!value||!menu)return;
  const selected=getAgentLanguage(id);native.value=selected.id;value.textContent=selected.name;
  menu.querySelectorAll('.device-picker-option').forEach(el=>{const active=el.dataset.value===native.value;el.classList.toggle('selected',active);el.setAttribute('aria-selected',String(active));});
}

function updateBrowserCompatibility(){
  const device=getDeviceProfile($('#desktopProfile')?.value);
  const mobile=!!device&&device.type!=='desktop';
  const browser=$('#browserProfile'),version=$('#browserVersion');
  $('#browserLabel').hidden=mobile;$('#browserVersionLabel').hidden=mobile;
  browser.hidden=mobile;version.hidden=mobile;
  browser.disabled=mobile;version.disabled=mobile;
  if(mobile)browser.value=device.platform==='ios'?'safari':'chrome';
  else{
    const safari=[...browser.options].find(option=>option.value==='safari');
    if(safari)safari.disabled=device?.platform!=='mac';
    if(safari?.disabled&&browser.value==='safari')browser.value='chrome';
  }
  renderBrowserVersions();
}
function renderBrowserVersions(selectedVersion=null){
  const browser=$('#browserProfile'),version=$('#browserVersion');
  if(!browser||!version)return;
  const definition=DESKTOP_BROWSERS[browser.value]||DESKTOP_BROWSERS.chrome;
  version.replaceChildren();
  for(const item of definition.versions){
    const option=document.createElement('option');option.value=item.value;option.textContent=item.label;option.dataset.engineVersion=item.engineVersion;version.append(option);
  }
  if(selectedVersion&&definition.versions.some(item=>item.value===selectedVersion))version.value=selectedVersion;
  if(!version.value)version.selectedIndex=0;
}
$('#browserProfile').addEventListener('change',()=>renderBrowserVersions());
async function refreshDeviceProfileUI(){
  const select=$('#desktopProfile'),feedback=$('#deviceFeedback');if(!select||!activeTab?.id)return;
  try{
    const saved=(await chrome.storage.local.get('globalDesktopBrowserProfile')).globalDesktopBrowserProfile;
    const deviceId=saved?.id||'win11';
    select.value=getDeviceProfile(deviceId)?deviceId:'win11';window.updateDevicePicker?.();
    $('#browserProfile').value=DESKTOP_BROWSERS[saved?.browser]?saved.browser:'chrome';
    updateBrowserCompatibility();renderBrowserVersions(saved?.version||null);updateAgentLanguagePicker(saved?.languageId||'en-US');
  }catch(e){feedback.textContent='Could not read saved device profile: '+e.message;}
}
$('#deviceApply').addEventListener('click',async()=>{
  const device=getDeviceProfile($('#desktopProfile').value),mobile=!!device&&device.type!=='desktop';
  const browser=mobile?(device.platform==='ios'?'safari':'chrome'):$('#browserProfile').value;
  const versionSelect=$('#browserVersion');
  const version=mobile?(browser==='safari'?'27.2':'159'):versionSelect.value;
  const selectedVersion=DESKTOP_BROWSERS[browser]?.versions.find(item=>item.value===version)||DESKTOP_BROWSERS[browser]?.versions[0];
  const feedback=$('#deviceFeedback'),button=$('#deviceApply');
  if(!activeTab?.id){feedback.textContent='No active browser tab was found.';return;}
  if(!device||!selectedVersion){feedback.textContent='Choose a valid device and browser profile.';return;}
  button.disabled=true;feedback.textContent='Applying device profile…';
  try{
    const agentLanguage=getAgentLanguage($('#agentLanguage')?.value||'en-US');
    const profile={...device,browser,version,engineVersion:selectedVersion.engineVersion,...agentLanguage,languageId:agentLanguage.id,name:device.name+' · '+(mobile?(browser==='safari'?'Safari':'Chrome'):DESKTOP_BROWSERS[browser].name+' '+version)+' · '+agentLanguage.id};
    const result=await send({type:'SET_DESKTOP_BROWSER_PROFILE',tabId:activeTab.id,profile});
    feedback.textContent=profile.name+' applied to '+(result.applied||0)+' open tabs. Reload already-open pages once; new tabs will use it automatically.';
  }catch(e){feedback.textContent='Could not apply profile: '+e.message;}
  finally{button.disabled=false;}
});
$('#deviceReset').addEventListener('click',async()=>{
  const feedback=$('#deviceFeedback'),button=$('#deviceReset');if(!activeTab?.id){feedback.textContent='No active browser tab was found.';return;}
  button.disabled=true;feedback.textContent='Restoring the default profile…';
  try{
    await send({type:'RESET_DESKTOP_BROWSER_PROFILE',tabId:activeTab.id});
    $('#desktopProfile').value='win11';$('#browserProfile').value='chrome';renderBrowserVersions();window.updateDevicePicker?.();updateBrowserCompatibility();updateAgentLanguagePicker('en-US');
    feedback.textContent='Default device profile restored. Reload the page.';
  }catch(e){feedback.textContent='Could not reset profile: '+e.message;}
  finally{button.disabled=false;}
});

$('#hardReset').addEventListener('click',()=>{
  $('#hardReset').hidden=true;
  $('#resetConfirm').hidden=false;
  $('#resetConfirmAction').focus();
});
$('#resetCancel').addEventListener('click',()=>{
  $('#resetConfirm').hidden=true;
  $('#hardReset').hidden=false;
  $('#hardReset').focus();
});
$('#resetConfirmAction').addEventListener('click',async()=>{
  const btn=$('#resetConfirmAction');btn.disabled=true;btn.textContent='Resetting…';
  try {
    await send({type:'HARD_RESET'});
    chrome.runtime.reload();
    window.close();
  }catch(e){
    btn.disabled=false;btn.textContent='Yes, reset';
    $('#settingsError').textContent='Hard reset failed: '+(e.message||String(e));
    $('#settingsError').hidden=false;
  }
});
document.addEventListener('keydown',e=>{
  if(capturing || shortcutCapture || activeOverlay() || settingsIsOpen()) return;
  if(!customShortcuts) return;
  if(shortcutMatches(customShortcuts.stop,e)){
    e.preventDefault();e.stopPropagation();
    if(isRecordingHere()&&!busy){void toggleActionRecording();return;}
    if(isRunningHere()&&!busy){
      operationVersion++;busy=true;render();
      void send({type:'STOP',tabId:activeTab?.id}).then(r=>{state=r.state;}).catch(err=>reportError(err.message)).finally(()=>{busy=false;render();});
    }
    return;
  }
  if(shortcutMatches(customShortcuts.toggle,e)){
    e.preventDefault();e.stopPropagation();
    $('#toggle').click();
  }
}, true);

$('#toggle').disabled=true;$('#collapsedAction').disabled=true;
document.body.setAttribute('aria-busy','true');
(async()=>{
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    activeTab=tab||null;
    const [result,local]=await Promise.all([
      send({type:'GET_STATE',tabId:activeTab?.id}),
      chrome.storage.local.get(['sequenceProfiles','scrollPresets',THEME_KEY,COLLAPSE_KEY,SHORTCUTS_KEY])
    ]);
    config=result.saved;state=result.state;otherRunning=result.otherRunning||0;recordingState=result.recording||null;
    if($('#priorityKeysDetails')&&(config.secondary.enabled||config.tertiary.enabled))$('#priorityKeysDetails').open=true;
    profiles=validEntries(local.sequenceProfiles,'sequence');
    scrollPresets=validEntries(local.scrollPresets,'settings');
    customShortcuts=validShortcuts(local[SHORTCUTS_KEY]);
    renderScrollPresets();
    await applyTheme(local[THEME_KEY]||'light', false);
    setCollapsed(local[COLLAPSE_KEY]||false, false);
    renderProfiles();
    renderDevicePicker();renderAgentLanguagePicker();await refreshDeviceProfileUI();
    updateShortcutUI();
    initialized=true;document.body.setAttribute('aria-busy','false');
    render();
    ticker=setInterval(async()=>{
      if(polling||busy)return;
      polling=true;const version=operationVersion;
      try {
        const result=await send({type:'GET_STATE',tabId:activeTab?.id});
        if(busy||version!==operationVersion)return;
        const previousRecording=recordingState;
        recordingState=result.recording||null;
        state=result.state;otherRunning=result.otherRunning||0;
        if(state.config)config=state.config;
        else if(previousRecording?.active||recordingState?.active||
          (recordingState?.recordingId&&recordingState.updatedAt!==previousRecording?.updatedAt))config=result.saved;
        if(previousRecording?.active&&!recordingState?.active){seqRendered='';$('#saveHint').textContent='Recorded sequence saved';showRateNotice(recordingState?.reason||'Recorded sequence saved. Review the steps before Start.');}
        if(!busy && !(document.activeElement?.matches('input, select, textarea') && !state.running&&!isRecordingHere())) render();
      }catch(e){reportError('Connection to the extension was interrupted. Reopen the popup. '+e.message);}
      finally{polling=false;}
    },1000);
  } catch(e) {
    console.error('AutoMate popup initialization:',e);
    config={scroll:{direction:'down',steps:3,target:'center',intervalMs:1000,random:false,minMs:700,maxMs:1400,delayMs:0,stop:'never',cycles:100,smoothRandom:false,smoothSpeed:'balanced'},sequence:{steps:[],repeat:'once',cycles:3,gapMs:1000},mode:'key',key:'c',code:'KeyC',modifiers:{ctrl:false,alt:false,shift:false},action:'tap',interval:{h:0,m:0,s:0,ms:300},repeat:'until',count:100,secondary:{enabled:false,key:'d',code:'KeyD',count:5,interval:{h:0,m:1,s:0,ms:0}},tertiary:{enabled:false,key:'x',code:'KeyX',count:3,interval:{h:0,m:2,s:0,ms:0}},click:{button:'left',target:'cursor',x:300,y:260,selector:'',pickedTabId:null,label:'',smart:smartDefaults()}};
    state={status:'error',error:e.message,count:0,elapsed:0};
    customShortcuts=cloneShortcuts(DEFAULT_SHORTCUTS);
    document.body.setAttribute('aria-busy','false');
    await applyTheme('light', false);
    updateShortcutUI();
    render();
  }
})();
window.addEventListener('unload',()=>{clearInterval(ticker);setCaptureGuard(false);});

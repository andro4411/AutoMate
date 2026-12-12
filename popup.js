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
// Country/capital coordinates from mledoze/countries; timezone zones from IANA tzdb zone.tab; language labels from umpirsky/language-list.
const COUNTRY_CATALOG=[{"code":"AF","name":"Afghanistan","region":"Asia","flag":"🇦🇫","lat":33,"lon":65,"timezone":"Asia/Kabul","languages":["prs","pus","tuk"]},{"code":"AX","name":"Åland Islands","region":"Europe","flag":"🇦🇽","lat":60.116667,"lon":19.9,"timezone":"Europe/Mariehamn","languages":["swe"]},{"code":"AL","name":"Albania","region":"Europe","flag":"🇦🇱","lat":41,"lon":20,"timezone":"Europe/Tirane","languages":["sqi"]},{"code":"DZ","name":"Algeria","region":"Africa","flag":"🇩🇿","lat":28,"lon":3,"timezone":"Africa/Algiers","languages":["ara"]},{"code":"AS","name":"American Samoa","region":"Oceania","flag":"🇦🇸","lat":-14.33333333,"lon":-170,"timezone":"Pacific/Pago_Pago","languages":["eng","smo"]},{"code":"AD","name":"Andorra","region":"Europe","flag":"🇦🇩","lat":42.5,"lon":1.5,"timezone":"Europe/Andorra","languages":["cat"]},{"code":"AO","name":"Angola","region":"Africa","flag":"🇦🇴","lat":-12.5,"lon":18.5,"timezone":"Africa/Luanda","languages":["por"]},{"code":"AI","name":"Anguilla","region":"Americas","flag":"🇦🇮","lat":18.25,"lon":-63.16666666,"timezone":"America/Anguilla","languages":["eng"]},{"code":"AQ","name":"Antarctica","region":"Antarctic","flag":"🇦🇶","lat":-90,"lon":0,"timezone":"Antarctica/Troll","languages":[]},{"code":"AG","name":"Antigua and Barbuda","region":"Americas","flag":"🇦🇬","lat":17.05,"lon":-61.8,"timezone":"America/Antigua","languages":["eng"]},{"code":"AR","name":"Argentina","region":"Americas","flag":"🇦🇷","lat":-34,"lon":-64,"timezone":"America/Argentina/San_Luis","languages":["grn","spa"]},{"code":"AM","name":"Armenia","region":"Asia","flag":"🇦🇲","lat":40,"lon":45,"timezone":"Asia/Yerevan","languages":["hye"]},{"code":"AW","name":"Aruba","region":"Americas","flag":"🇦🇼","lat":12.5,"lon":-69.96666666,"timezone":"America/Aruba","languages":["nld","pap"]},{"code":"AU","name":"Australia","region":"Oceania","flag":"🇦🇺","lat":-27,"lon":133,"timezone":"Australia/Eucla","languages":["eng"]},{"code":"AT","name":"Austria","region":"Europe","flag":"🇦🇹","lat":47.33333333,"lon":13.33333333,"timezone":"Europe/Vienna","languages":["bar"]},{"code":"AZ","name":"Azerbaijan","region":"Asia","flag":"🇦🇿","lat":40.5,"lon":47.5,"timezone":"Asia/Baku","languages":["aze","rus"]},{"code":"BS","name":"Bahamas","region":"Americas","flag":"🇧🇸","lat":24.25,"lon":-76,"timezone":"America/Nassau","languages":["eng"]},{"code":"BH","name":"Bahrain","region":"Asia","flag":"🇧🇭","lat":26,"lon":50.55,"timezone":"Asia/Bahrain","languages":["ara"]},{"code":"BD","name":"Bangladesh","region":"Asia","flag":"🇧🇩","lat":24,"lon":90,"timezone":"Asia/Dhaka","languages":["ben"]},{"code":"BB","name":"Barbados","region":"Americas","flag":"🇧🇧","lat":13.16666666,"lon":-59.53333333,"timezone":"America/Barbados","languages":["eng"]},{"code":"BY","name":"Belarus","region":"Europe","flag":"🇧🇾","lat":53,"lon":28,"timezone":"Europe/Minsk","languages":["bel","rus"]},{"code":"BE","name":"Belgium","region":"Europe","flag":"🇧🇪","lat":50.83333333,"lon":4,"timezone":"Europe/Brussels","languages":["deu","fra","nld"]},{"code":"BZ","name":"Belize","region":"Americas","flag":"🇧🇿","lat":17.25,"lon":-88.75,"timezone":"America/Belize","languages":["bjz","eng","spa"]},{"code":"BJ","name":"Benin","region":"Africa","flag":"🇧🇯","lat":9.5,"lon":2.25,"timezone":"Africa/Porto-Novo","languages":["fra"]},{"code":"BM","name":"Bermuda","region":"Americas","flag":"🇧🇲","lat":32.33333333,"lon":-64.75,"timezone":"Atlantic/Bermuda","languages":["eng"]},{"code":"BT","name":"Bhutan","region":"Asia","flag":"🇧🇹","lat":27.5,"lon":90.5,"timezone":"Asia/Thimphu","languages":["dzo"]},{"code":"BO","name":"Bolivia","region":"Americas","flag":"🇧🇴","lat":-17,"lon":-65,"timezone":"America/La_Paz","languages":["aym","grn","que","spa"]},{"code":"BA","name":"Bosnia and Herzegovina","region":"Europe","flag":"🇧🇦","lat":44,"lon":18,"timezone":"Europe/Sarajevo","languages":["bos","hrv","srp"]},{"code":"BW","name":"Botswana","region":"Africa","flag":"🇧🇼","lat":-22,"lon":24,"timezone":"Africa/Gaborone","languages":["eng","tsn"]},{"code":"BV","name":"Bouvet Island","region":"Antarctic","flag":"🇧🇻","lat":-54.43333333,"lon":3.4,"timezone":"UTC","languages":["nor"]},{"code":"BR","name":"Brazil","region":"Americas","flag":"🇧🇷","lat":-10,"lon":-55,"timezone":"America/Cuiaba","languages":["por"]},{"code":"IO","name":"British Indian Ocean Territory","region":"Africa","flag":"🇮🇴","lat":-6,"lon":71.5,"timezone":"Indian/Chagos","languages":["eng"]},{"code":"VG","name":"British Virgin Islands","region":"Americas","flag":"🇻🇬","lat":18.431383,"lon":-64.62305,"timezone":"America/Tortola","languages":["eng"]},{"code":"BN","name":"Brunei","region":"Asia","flag":"🇧🇳","lat":4.5,"lon":114.66666666,"timezone":"Asia/Brunei","languages":["msa"]},{"code":"BG","name":"Bulgaria","region":"Europe","flag":"🇧🇬","lat":43,"lon":25,"timezone":"Europe/Sofia","languages":["bul"]},{"code":"BF","name":"Burkina Faso","region":"Africa","flag":"🇧🇫","lat":13,"lon":-2,"timezone":"Africa/Ouagadougou","languages":["fra"]},{"code":"BI","name":"Burundi","region":"Africa","flag":"🇧🇮","lat":-3.5,"lon":30,"timezone":"Africa/Bujumbura","languages":["fra","run"]},{"code":"KH","name":"Cambodia","region":"Asia","flag":"🇰🇭","lat":13,"lon":105,"timezone":"Asia/Phnom_Penh","languages":["khm"]},{"code":"CM","name":"Cameroon","region":"Africa","flag":"🇨🇲","lat":6,"lon":12,"timezone":"Africa/Douala","languages":["eng","fra"]},{"code":"CA","name":"Canada","region":"Americas","flag":"🇨🇦","lat":60,"lon":-95,"timezone":"America/Rankin_Inlet","languages":["eng","fra"]},{"code":"CV","name":"Cape Verde","region":"Africa","flag":"🇨🇻","lat":16,"lon":-24,"timezone":"Atlantic/Cape_Verde","languages":["por"]},{"code":"BQ","name":"Caribbean Netherlands","region":"Americas","flag":"","lat":12.18,"lon":-68.25,"timezone":"America/Kralendijk","languages":["eng","nld","pap"]},{"code":"KY","name":"Cayman Islands","region":"Americas","flag":"🇰🇾","lat":19.5,"lon":-80.5,"timezone":"America/Cayman","languages":["eng"]},{"code":"CF","name":"Central African Republic","region":"Africa","flag":"🇨🇫","lat":7,"lon":21,"timezone":"Africa/Bangui","languages":["fra","sag"]},{"code":"TD","name":"Chad","region":"Africa","flag":"🇹🇩","lat":15,"lon":19,"timezone":"Africa/Ndjamena","languages":["ara","fra"]},{"code":"CL","name":"Chile","region":"Americas","flag":"🇨🇱","lat":-30,"lon":-71,"timezone":"America/Santiago","languages":["spa"]},{"code":"CN","name":"China","region":"Asia","flag":"🇨🇳","lat":35,"lon":105,"timezone":"Asia/Shanghai","languages":["zho"]},{"code":"CX","name":"Christmas Island","region":"Oceania","flag":"🇨🇽","lat":-10.5,"lon":105.66666666,"timezone":"Indian/Christmas","languages":["eng"]},{"code":"CC","name":"Cocos (Keeling) Islands","region":"Oceania","flag":"🇨🇨","lat":-12.5,"lon":96.83333333,"timezone":"Indian/Cocos","languages":["eng"]},{"code":"CO","name":"Colombia","region":"Americas","flag":"🇨🇴","lat":4,"lon":-72,"timezone":"America/Bogota","languages":["spa"]},{"code":"KM","name":"Comoros","region":"Africa","flag":"🇰🇲","lat":-12.16666666,"lon":44.25,"timezone":"Indian/Comoro","languages":["ara","fra","zdj"]},{"code":"CG","name":"Congo","region":"Africa","flag":"🇨🇬","lat":-1,"lon":15,"timezone":"Africa/Brazzaville","languages":["fra","kon","lin"]},{"code":"CK","name":"Cook Islands","region":"Oceania","flag":"🇨🇰","lat":-21.23333333,"lon":-159.76666666,"timezone":"Pacific/Rarotonga","languages":["eng","rar"]},{"code":"CR","name":"Costa Rica","region":"Americas","flag":"🇨🇷","lat":10,"lon":-84,"timezone":"America/Costa_Rica","languages":["spa"]},{"code":"HR","name":"Croatia","region":"Europe","flag":"🇭🇷","lat":45.16666666,"lon":15.5,"timezone":"Europe/Zagreb","languages":["hrv"]},{"code":"CU","name":"Cuba","region":"Americas","flag":"🇨🇺","lat":21.5,"lon":-80,"timezone":"America/Havana","languages":["spa"]},{"code":"CW","name":"Curaçao","region":"Americas","flag":"🇨🇼","lat":12.116667,"lon":-68.933333,"timezone":"America/Curacao","languages":["eng","nld","pap"]},{"code":"CY","name":"Cyprus","region":"Europe","flag":"🇨🇾","lat":35,"lon":33,"timezone":"Asia/Nicosia","languages":["ell","tur"]},{"code":"CZ","name":"Czechia","region":"Europe","flag":"🇨🇿","lat":49.75,"lon":15.5,"timezone":"Europe/Prague","languages":["ces","slk"]},{"code":"DK","name":"Denmark","region":"Europe","flag":"🇩🇰","lat":56,"lon":10,"timezone":"Europe/Copenhagen","languages":["dan"]},{"code":"DJ","name":"Djibouti","region":"Africa","flag":"🇩🇯","lat":11.5,"lon":43,"timezone":"Africa/Djibouti","languages":["ara","fra"]},{"code":"DM","name":"Dominica","region":"Americas","flag":"🇩🇲","lat":15.41666666,"lon":-61.33333333,"timezone":"America/Dominica","languages":["eng"]},{"code":"DO","name":"Dominican Republic","region":"Americas","flag":"🇩🇴","lat":19,"lon":-70.66666666,"timezone":"America/Santo_Domingo","languages":["spa"]},{"code":"CD","name":"DR Congo","region":"Africa","flag":"🇨🇩","lat":0,"lon":25,"timezone":"Africa/Kinshasa","languages":["fra","kon","lin","lua","swa"]},{"code":"EC","name":"Ecuador","region":"Americas","flag":"🇪🇨","lat":-2,"lon":-77.5,"timezone":"America/Guayaquil","languages":["spa"]},{"code":"EG","name":"Egypt","region":"Africa","flag":"🇪🇬","lat":27,"lon":30,"timezone":"Africa/Cairo","languages":["ara"]},{"code":"SV","name":"El Salvador","region":"Americas","flag":"🇸🇻","lat":13.83333333,"lon":-88.91666666,"timezone":"America/El_Salvador","languages":["spa"]},{"code":"GQ","name":"Equatorial Guinea","region":"Africa","flag":"🇬🇶","lat":2,"lon":10,"timezone":"Africa/Malabo","languages":["fra","por","spa"]},{"code":"ER","name":"Eritrea","region":"Africa","flag":"🇪🇷","lat":15,"lon":39,"timezone":"Africa/Asmara","languages":["ara","eng","tir"]},{"code":"EE","name":"Estonia","region":"Europe","flag":"🇪🇪","lat":59,"lon":26,"timezone":"Europe/Tallinn","languages":["est"]},{"code":"SZ","name":"Eswatini","region":"Africa","flag":"🇸🇿","lat":-26.5,"lon":31.5,"timezone":"Africa/Mbabane","languages":["eng","ssw"]},{"code":"ET","name":"Ethiopia","region":"Africa","flag":"🇪🇹","lat":8,"lon":38,"timezone":"Africa/Addis_Ababa","languages":["amh"]},{"code":"FK","name":"Falkland Islands","region":"Americas","flag":"🇫🇰","lat":-51.75,"lon":-59,"timezone":"Atlantic/Stanley","languages":["eng"]},{"code":"FO","name":"Faroe Islands","region":"Europe","flag":"🇫🇴","lat":62,"lon":-7,"timezone":"Atlantic/Faroe","languages":["dan","fao"]},{"code":"FJ","name":"Fiji","region":"Oceania","flag":"🇫🇯","lat":-18,"lon":175,"timezone":"Pacific/Fiji","languages":["eng","fij","hif"]},{"code":"FI","name":"Finland","region":"Europe","flag":"🇫🇮","lat":64,"lon":26,"timezone":"Europe/Helsinki","languages":["fin","swe"]},{"code":"FR","name":"France","region":"Europe","flag":"🇫🇷","lat":46,"lon":2,"timezone":"Europe/Paris","languages":["fra"]},{"code":"GF","name":"French Guiana","region":"Americas","flag":"🇬🇫","lat":4,"lon":-53,"timezone":"America/Cayenne","languages":["fra"]},{"code":"PF","name":"French Polynesia","region":"Oceania","flag":"🇵🇫","lat":-15,"lon":-140,"timezone":"Pacific/Marquesas","languages":["fra"]},{"code":"TF","name":"French Southern and Antarctic Lands","region":"Antarctic","flag":"🇹🇫","lat":-49.25,"lon":69.167,"timezone":"Indian/Kerguelen","languages":["fra"]},{"code":"GA","name":"Gabon","region":"Africa","flag":"🇬🇦","lat":-1,"lon":11.75,"timezone":"Africa/Libreville","languages":["fra"]},{"code":"GM","name":"Gambia","region":"Africa","flag":"🇬🇲","lat":13.46666666,"lon":-16.56666666,"timezone":"Africa/Banjul","languages":["eng"]},{"code":"GE","name":"Georgia","region":"Asia","flag":"🇬🇪","lat":42,"lon":43.5,"timezone":"Asia/Tbilisi","languages":["kat"]},{"code":"DE","name":"Germany","region":"Europe","flag":"🇩🇪","lat":51,"lon":9,"timezone":"Europe/Busingen","languages":["deu"]},{"code":"GH","name":"Ghana","region":"Africa","flag":"🇬🇭","lat":8,"lon":-2,"timezone":"Africa/Accra","languages":["eng"]},{"code":"GI","name":"Gibraltar","region":"Europe","flag":"🇬🇮","lat":36.13333333,"lon":-5.35,"timezone":"Europe/Gibraltar","languages":["eng"]},{"code":"GR","name":"Greece","region":"Europe","flag":"🇬🇷","lat":39,"lon":22,"timezone":"Europe/Athens","languages":["ell"]},{"code":"GL","name":"Greenland","region":"Americas","flag":"🇬🇱","lat":72,"lon":-40,"timezone":"America/Nuuk","languages":["kal"]},{"code":"GD","name":"Grenada","region":"Americas","flag":"🇬🇩","lat":12.11666666,"lon":-61.66666666,"timezone":"America/Grenada","languages":["eng"]},{"code":"GP","name":"Guadeloupe","region":"Americas","flag":"🇬🇵","lat":16.25,"lon":-61.583333,"timezone":"America/Guadeloupe","languages":["fra"]},{"code":"GU","name":"Guam","region":"Oceania","flag":"🇬🇺","lat":13.46666666,"lon":144.78333333,"timezone":"Pacific/Guam","languages":["cha","eng","spa"]},{"code":"GT","name":"Guatemala","region":"Americas","flag":"🇬🇹","lat":15.5,"lon":-90.25,"timezone":"America/Guatemala","languages":["spa"]},{"code":"GG","name":"Guernsey","region":"Europe","flag":"🇬🇬","lat":49.46666666,"lon":-2.58333333,"timezone":"Europe/Guernsey","languages":["eng","fra","nfr"]},{"code":"GN","name":"Guinea","region":"Africa","flag":"🇬🇳","lat":11,"lon":-10,"timezone":"Africa/Conakry","languages":["fra"]},{"code":"GW","name":"Guinea-Bissau","region":"Africa","flag":"🇬🇼","lat":12,"lon":-15,"timezone":"Africa/Bissau","languages":["por","pov"]},{"code":"GY","name":"Guyana","region":"Americas","flag":"🇬🇾","lat":5,"lon":-59,"timezone":"America/Guyana","languages":["eng"]},{"code":"HT","name":"Haiti","region":"Americas","flag":"🇭🇹","lat":19,"lon":-72.41666666,"timezone":"America/Port-au-Prince","languages":["fra","hat"]},{"code":"HM","name":"Heard Island and McDonald Islands","region":"Antarctic","flag":"🇭🇲","lat":-53.1,"lon":72.51666666,"timezone":"UTC","languages":["eng"]},{"code":"HN","name":"Honduras","region":"Americas","flag":"🇭🇳","lat":15,"lon":-86.5,"timezone":"America/Tegucigalpa","languages":["spa"]},{"code":"HK","name":"Hong Kong","region":"Asia","flag":"🇭🇰","lat":22.267,"lon":114.188,"timezone":"Asia/Hong_Kong","languages":["eng","zho"]},{"code":"HU","name":"Hungary","region":"Europe","flag":"🇭🇺","lat":47,"lon":20,"timezone":"Europe/Budapest","languages":["hun"]},{"code":"IS","name":"Iceland","region":"Europe","flag":"🇮🇸","lat":65,"lon":-18,"timezone":"Atlantic/Reykjavik","languages":["isl"]},{"code":"IN","name":"India","region":"Asia","flag":"🇮🇳","lat":20,"lon":77,"timezone":"Asia/Kolkata","languages":["eng","hin","tam"]},{"code":"ID","name":"Indonesia","region":"Asia","flag":"🇮🇩","lat":-5,"lon":120,"timezone":"Asia/Makassar","languages":["ind"]},{"code":"IR","name":"Iran","region":"Asia","flag":"🇮🇷","lat":32,"lon":53,"timezone":"Asia/Tehran","languages":["fas"]},{"code":"IQ","name":"Iraq","region":"Asia","flag":"🇮🇶","lat":33,"lon":44,"timezone":"Asia/Baghdad","languages":["ara","arc","ckb"]},{"code":"IE","name":"Ireland","region":"Europe","flag":"🇮🇪","lat":53,"lon":-8,"timezone":"Europe/Dublin","languages":["eng","gle"]},{"code":"IM","name":"Isle of Man","region":"Europe","flag":"🇮🇲","lat":54.25,"lon":-4.5,"timezone":"Europe/Isle_of_Man","languages":["eng","glv"]},{"code":"IL","name":"Israel","region":"Asia","flag":"🇮🇱","lat":31.47,"lon":35.13,"timezone":"Asia/Jerusalem","languages":["ara","heb"]},{"code":"IT","name":"Italy","region":"Europe","flag":"🇮🇹","lat":42.83333333,"lon":12.83333333,"timezone":"Europe/Rome","languages":["ita"]},{"code":"CI","name":"Ivory Coast","region":"Africa","flag":"🇨🇮","lat":8,"lon":-5,"timezone":"Africa/Abidjan","languages":["fra"]},{"code":"JM","name":"Jamaica","region":"Americas","flag":"🇯🇲","lat":18.25,"lon":-77.5,"timezone":"America/Jamaica","languages":["eng","jam"]},{"code":"JP","name":"Japan","region":"Asia","flag":"🇯🇵","lat":36,"lon":138,"timezone":"Asia/Tokyo","languages":["jpn"]},{"code":"JE","name":"Jersey","region":"Europe","flag":"🇯🇪","lat":49.25,"lon":-2.16666666,"timezone":"Europe/Jersey","languages":["eng","fra","nrf"]},{"code":"JO","name":"Jordan","region":"Asia","flag":"🇯🇴","lat":31,"lon":36,"timezone":"Asia/Amman","languages":["ara"]},{"code":"KZ","name":"Kazakhstan","region":"Asia","flag":"🇰🇿","lat":48,"lon":68,"timezone":"Asia/Qyzylorda","languages":["kaz","rus"]},{"code":"KE","name":"Kenya","region":"Africa","flag":"🇰🇪","lat":1,"lon":38,"timezone":"Africa/Nairobi","languages":["eng","swa"]},{"code":"KI","name":"Kiribati","region":"Oceania","flag":"🇰🇮","lat":1.41666666,"lon":173,"timezone":"Pacific/Tarawa","languages":["eng","gil"]},{"code":"XK","name":"Kosovo","region":"Europe","flag":"🇽🇰","lat":42.666667,"lon":21.166667,"timezone":"Europe/Belgrade","languages":["sqi","srp"]},{"code":"KW","name":"Kuwait","region":"Asia","flag":"🇰🇼","lat":29.5,"lon":45.75,"timezone":"Asia/Kuwait","languages":["ara"]},{"code":"KG","name":"Kyrgyzstan","region":"Asia","flag":"🇰🇬","lat":41,"lon":75,"timezone":"Asia/Bishkek","languages":["kir","rus"]},{"code":"LA","name":"Laos","region":"Asia","flag":"🇱🇦","lat":18,"lon":105,"timezone":"Asia/Vientiane","languages":["lao"]},{"code":"LV","name":"Latvia","region":"Europe","flag":"🇱🇻","lat":57,"lon":25,"timezone":"Europe/Riga","languages":["lav"]},{"code":"LB","name":"Lebanon","region":"Asia","flag":"🇱🇧","lat":33.83333333,"lon":35.83333333,"timezone":"Asia/Beirut","languages":["ara","fra"]},{"code":"LS","name":"Lesotho","region":"Africa","flag":"🇱🇸","lat":-29.5,"lon":28.5,"timezone":"Africa/Maseru","languages":["eng","sot"]},{"code":"LR","name":"Liberia","region":"Africa","flag":"🇱🇷","lat":6.5,"lon":-9.5,"timezone":"Africa/Monrovia","languages":["eng"]},{"code":"LY","name":"Libya","region":"Africa","flag":"🇱🇾","lat":25,"lon":17,"timezone":"Africa/Tripoli","languages":["ara"]},{"code":"LI","name":"Liechtenstein","region":"Europe","flag":"🇱🇮","lat":47.26666666,"lon":9.53333333,"timezone":"Europe/Vaduz","languages":["deu"]},{"code":"LT","name":"Lithuania","region":"Europe","flag":"🇱🇹","lat":56,"lon":24,"timezone":"Europe/Vilnius","languages":["lit"]},{"code":"LU","name":"Luxembourg","region":"Europe","flag":"🇱🇺","lat":49.75,"lon":6.16666666,"timezone":"Europe/Luxembourg","languages":["deu","fra","ltz"]},{"code":"MO","name":"Macau","region":"Asia","flag":"🇲🇴","lat":22.16666666,"lon":113.55,"timezone":"Asia/Macau","languages":["por","zho"]},{"code":"MG","name":"Madagascar","region":"Africa","flag":"🇲🇬","lat":-20,"lon":47,"timezone":"Indian/Antananarivo","languages":["fra","mlg"]},{"code":"MW","name":"Malawi","region":"Africa","flag":"🇲🇼","lat":-13.5,"lon":34,"timezone":"Africa/Blantyre","languages":["eng","nya"]},{"code":"MY","name":"Malaysia","region":"Asia","flag":"🇲🇾","lat":2.5,"lon":112.5,"timezone":"Asia/Kuching","languages":["eng","msa"]},{"code":"MV","name":"Maldives","region":"Asia","flag":"🇲🇻","lat":3.25,"lon":73,"timezone":"Indian/Maldives","languages":["div"]},{"code":"ML","name":"Mali","region":"Africa","flag":"🇲🇱","lat":17,"lon":-4,"timezone":"Africa/Bamako","languages":["fra"]},{"code":"MT","name":"Malta","region":"Europe","flag":"🇲🇹","lat":35.83333333,"lon":14.58333333,"timezone":"Europe/Malta","languages":["eng","mlt"]},{"code":"MH","name":"Marshall Islands","region":"Oceania","flag":"🇲🇭","lat":9,"lon":168,"timezone":"Pacific/Kwajalein","languages":["eng","mah"]},{"code":"MQ","name":"Martinique","region":"Americas","flag":"🇲🇶","lat":14.666667,"lon":-61,"timezone":"America/Martinique","languages":["fra"]},{"code":"MR","name":"Mauritania","region":"Africa","flag":"🇲🇷","lat":20,"lon":-12,"timezone":"Africa/Nouakchott","languages":["ara"]},{"code":"MU","name":"Mauritius","region":"Africa","flag":"🇲🇺","lat":-20.28333333,"lon":57.55,"timezone":"Indian/Mauritius","languages":["eng","fra","mfe"]},{"code":"YT","name":"Mayotte","region":"Africa","flag":"🇾🇹","lat":-12.83333333,"lon":45.16666666,"timezone":"Indian/Mayotte","languages":["fra"]},{"code":"MX","name":"Mexico","region":"Americas","flag":"🇲🇽","lat":23,"lon":-102,"timezone":"America/Monterrey","languages":["spa"]},{"code":"FM","name":"Micronesia","region":"Oceania","flag":"🇫🇲","lat":6.91666666,"lon":158.25,"timezone":"Pacific/Pohnpei","languages":["eng"]},{"code":"MD","name":"Moldova","region":"Europe","flag":"🇲🇩","lat":47,"lon":29,"timezone":"Europe/Chisinau","languages":["ron"]},{"code":"MC","name":"Monaco","region":"Europe","flag":"🇲🇨","lat":43.73333333,"lon":7.4,"timezone":"Europe/Monaco","languages":["fra"]},{"code":"MN","name":"Mongolia","region":"Asia","flag":"🇲🇳","lat":46,"lon":105,"timezone":"Asia/Ulaanbaatar","languages":["mon"]},{"code":"ME","name":"Montenegro","region":"Europe","flag":"🇲🇪","lat":42.5,"lon":19.3,"timezone":"Europe/Podgorica","languages":["cnr"]},{"code":"MS","name":"Montserrat","region":"Americas","flag":"🇲🇸","lat":16.75,"lon":-62.2,"timezone":"America/Montserrat","languages":["eng"]},{"code":"MA","name":"Morocco","region":"Africa","flag":"🇲🇦","lat":32,"lon":-5,"timezone":"Africa/Casablanca","languages":["ara","ber"]},{"code":"MZ","name":"Mozambique","region":"Africa","flag":"🇲🇿","lat":-18.25,"lon":35,"timezone":"Africa/Maputo","languages":["por"]},{"code":"MM","name":"Myanmar","region":"Asia","flag":"🇲🇲","lat":22,"lon":98,"timezone":"Asia/Yangon","languages":["mya"]},{"code":"NA","name":"Namibia","region":"Africa","flag":"🇳🇦","lat":-22,"lon":17,"timezone":"Africa/Windhoek","languages":["afr","deu","eng","her","hgm","kwn","loz","ndo","tsn"]},{"code":"NR","name":"Nauru","region":"Oceania","flag":"🇳🇷","lat":-0.53333333,"lon":166.91666666,"timezone":"Pacific/Nauru","languages":["eng","nau"]},{"code":"NP","name":"Nepal","region":"Asia","flag":"🇳🇵","lat":28,"lon":84,"timezone":"Asia/Kathmandu","languages":["nep"]},{"code":"NL","name":"Netherlands","region":"Europe","flag":"🇳🇱","lat":52.5,"lon":5.75,"timezone":"Europe/Amsterdam","languages":["nld"]},{"code":"NC","name":"New Caledonia","region":"Oceania","flag":"🇳🇨","lat":-21.5,"lon":165.5,"timezone":"Pacific/Noumea","languages":["fra"]},{"code":"NZ","name":"New Zealand","region":"Oceania","flag":"🇳🇿","lat":-41,"lon":174,"timezone":"Pacific/Auckland","languages":["eng","mri","nzs"]},{"code":"NI","name":"Nicaragua","region":"Americas","flag":"🇳🇮","lat":13,"lon":-85,"timezone":"America/Managua","languages":["spa"]},{"code":"NE","name":"Niger","region":"Africa","flag":"🇳🇪","lat":16,"lon":8,"timezone":"Africa/Niamey","languages":["fra"]},{"code":"NG","name":"Nigeria","region":"Africa","flag":"🇳🇬","lat":10,"lon":8,"timezone":"Africa/Lagos","languages":["eng"]},{"code":"NU","name":"Niue","region":"Oceania","flag":"🇳🇺","lat":-19.03333333,"lon":-169.86666666,"timezone":"Pacific/Niue","languages":["eng","niu"]},{"code":"NF","name":"Norfolk Island","region":"Oceania","flag":"🇳🇫","lat":-29.03333333,"lon":167.95,"timezone":"Pacific/Norfolk","languages":["eng","pih"]},{"code":"KP","name":"North Korea","region":"Asia","flag":"🇰🇵","lat":40,"lon":127,"timezone":"Asia/Pyongyang","languages":["kor"]},{"code":"MK","name":"North Macedonia","region":"Europe","flag":"🇲🇰","lat":41.83333333,"lon":22,"timezone":"Europe/Skopje","languages":["mkd"]},{"code":"MP","name":"Northern Mariana Islands","region":"Oceania","flag":"🇲🇵","lat":15.2,"lon":145.75,"timezone":"Pacific/Saipan","languages":["cal","cha","eng"]},{"code":"NO","name":"Norway","region":"Europe","flag":"🇳🇴","lat":62,"lon":10,"timezone":"Europe/Oslo","languages":["nno","nob","smi"]},{"code":"OM","name":"Oman","region":"Asia","flag":"🇴🇲","lat":21,"lon":57,"timezone":"Asia/Muscat","languages":["ara"]},{"code":"PK","name":"Pakistan","region":"Asia","flag":"🇵🇰","lat":30,"lon":70,"timezone":"Asia/Karachi","languages":["eng","urd"]},{"code":"PW","name":"Palau","region":"Oceania","flag":"🇵🇼","lat":7.5,"lon":134.5,"timezone":"Pacific/Palau","languages":["eng","pau"]},{"code":"PS","name":"Palestine","region":"Asia","flag":"🇵🇸","lat":31.9,"lon":35.2,"timezone":"Asia/Hebron","languages":["ara"]},{"code":"PA","name":"Panama","region":"Americas","flag":"🇵🇦","lat":9,"lon":-80,"timezone":"America/Panama","languages":["spa"]},{"code":"PG","name":"Papua New Guinea","region":"Oceania","flag":"🇵🇬","lat":-6,"lon":147,"timezone":"Pacific/Port_Moresby","languages":["eng","hmo","tpi"]},{"code":"PY","name":"Paraguay","region":"Americas","flag":"🇵🇾","lat":-23,"lon":-58,"timezone":"America/Asuncion","languages":["grn","spa"]},{"code":"PE","name":"Peru","region":"Americas","flag":"🇵🇪","lat":-10,"lon":-76,"timezone":"America/Lima","languages":["aym","que","spa"]},{"code":"PH","name":"Philippines","region":"Asia","flag":"🇵🇭","lat":13,"lon":122,"timezone":"Asia/Manila","languages":["eng","fil"]},{"code":"PN","name":"Pitcairn Islands","region":"Oceania","flag":"🇵🇳","lat":-25.06666666,"lon":-130.1,"timezone":"Pacific/Pitcairn","languages":["eng"]},{"code":"PL","name":"Poland","region":"Europe","flag":"🇵🇱","lat":52,"lon":20,"timezone":"Europe/Warsaw","languages":["pol"]},{"code":"PT","name":"Portugal","region":"Europe","flag":"🇵🇹","lat":39.5,"lon":-8,"timezone":"Europe/Lisbon","languages":["por"]},{"code":"PR","name":"Puerto Rico","region":"Americas","flag":"🇵🇷","lat":18.25,"lon":-66.5,"timezone":"America/Puerto_Rico","languages":["eng","spa"]},{"code":"QA","name":"Qatar","region":"Asia","flag":"🇶🇦","lat":25.5,"lon":51.25,"timezone":"Asia/Qatar","languages":["ara"]},{"code":"RE","name":"Réunion","region":"Africa","flag":"🇷🇪","lat":-21.15,"lon":55.5,"timezone":"Indian/Reunion","languages":["fra"]},{"code":"RO","name":"Romania","region":"Europe","flag":"🇷🇴","lat":46,"lon":25,"timezone":"Europe/Bucharest","languages":["ron"]},{"code":"RU","name":"Russia","region":"Europe","flag":"🇷🇺","lat":60,"lon":100,"timezone":"Asia/Krasnoyarsk","languages":["rus"]},{"code":"RW","name":"Rwanda","region":"Africa","flag":"🇷🇼","lat":-2,"lon":30,"timezone":"Africa/Kigali","languages":["eng","fra","kin"]},{"code":"BL","name":"Saint Barthélemy","region":"Americas","flag":"🇧🇱","lat":18.5,"lon":-63.41666666,"timezone":"America/St_Barthelemy","languages":["fra"]},{"code":"SH","name":"Saint Helena, Ascension and Tristan da Cunha","region":"Africa","flag":"🇸🇭","lat":-15.95,"lon":-5.72,"timezone":"Atlantic/St_Helena","languages":["eng"]},{"code":"KN","name":"Saint Kitts and Nevis","region":"Americas","flag":"🇰🇳","lat":17.33333333,"lon":-62.75,"timezone":"America/St_Kitts","languages":["eng"]},{"code":"LC","name":"Saint Lucia","region":"Americas","flag":"🇱🇨","lat":13.88333333,"lon":-60.96666666,"timezone":"America/St_Lucia","languages":["eng"]},{"code":"MF","name":"Saint Martin","region":"Americas","flag":"🇲🇫","lat":18.08333333,"lon":-63.95,"timezone":"America/Marigot","languages":["fra"]},{"code":"PM","name":"Saint Pierre and Miquelon","region":"Americas","flag":"🇵🇲","lat":46.83333333,"lon":-56.33333333,"timezone":"America/Miquelon","languages":["fra"]},{"code":"VC","name":"Saint Vincent and the Grenadines","region":"Americas","flag":"🇻🇨","lat":13.25,"lon":-61.2,"timezone":"America/St_Vincent","languages":["eng"]},{"code":"WS","name":"Samoa","region":"Oceania","flag":"🇼🇸","lat":-13.58333333,"lon":-172.33333333,"timezone":"Pacific/Apia","languages":["eng","smo"]},{"code":"SM","name":"San Marino","region":"Europe","flag":"🇸🇲","lat":43.76666666,"lon":12.41666666,"timezone":"Europe/San_Marino","languages":["ita"]},{"code":"ST","name":"São Tomé and Príncipe","region":"Africa","flag":"🇸🇹","lat":1,"lon":7,"timezone":"Africa/Sao_Tome","languages":["por"]},{"code":"SA","name":"Saudi Arabia","region":"Asia","flag":"🇸🇦","lat":25,"lon":45,"timezone":"Asia/Riyadh","languages":["ara"]},{"code":"SN","name":"Senegal","region":"Africa","flag":"🇸🇳","lat":14,"lon":-14,"timezone":"Africa/Dakar","languages":["fra"]},{"code":"RS","name":"Serbia","region":"Europe","flag":"🇷🇸","lat":44,"lon":21,"timezone":"Europe/Belgrade","languages":["srp"]},{"code":"SC","name":"Seychelles","region":"Africa","flag":"🇸🇨","lat":-4.58333333,"lon":55.66666666,"timezone":"Indian/Mahe","languages":["crs","eng","fra"]},{"code":"SL","name":"Sierra Leone","region":"Africa","flag":"🇸🇱","lat":8.5,"lon":-11.5,"timezone":"Africa/Freetown","languages":["eng"]},{"code":"SG","name":"Singapore","region":"Asia","flag":"🇸🇬","lat":1.36666666,"lon":103.8,"timezone":"Asia/Singapore","languages":["eng","msa","tam","zho"]},{"code":"SX","name":"Sint Maarten","region":"Americas","flag":"🇸🇽","lat":18.033333,"lon":-63.05,"timezone":"America/Lower_Princes","languages":["eng","fra","nld"]},{"code":"SK","name":"Slovakia","region":"Europe","flag":"🇸🇰","lat":48.66666666,"lon":19.5,"timezone":"Europe/Bratislava","languages":["slk"]},{"code":"SI","name":"Slovenia","region":"Europe","flag":"🇸🇮","lat":46.11666666,"lon":14.81666666,"timezone":"Europe/Ljubljana","languages":["slv"]},{"code":"SB","name":"Solomon Islands","region":"Oceania","flag":"🇸🇧","lat":-8,"lon":159,"timezone":"Pacific/Guadalcanal","languages":["eng"]},{"code":"SO","name":"Somalia","region":"Africa","flag":"🇸🇴","lat":10,"lon":49,"timezone":"Africa/Mogadishu","languages":["ara","som"]},{"code":"ZA","name":"South Africa","region":"Africa","flag":"🇿🇦","lat":-29,"lon":24,"timezone":"Africa/Johannesburg","languages":["afr","eng","nbl","nso","sot","ssw","tsn","tso","ven","xho","zul"]},{"code":"GS","name":"South Georgia","region":"Antarctic","flag":"🇬🇸","lat":-54.5,"lon":-37,"timezone":"Atlantic/South_Georgia","languages":["eng"]},{"code":"KR","name":"South Korea","region":"Asia","flag":"🇰🇷","lat":37,"lon":127.5,"timezone":"Asia/Seoul","languages":["kor"]},{"code":"SS","name":"South Sudan","region":"Africa","flag":"🇸🇸","lat":7,"lon":30,"timezone":"Africa/Juba","languages":["eng"]},{"code":"ES","name":"Spain","region":"Europe","flag":"🇪🇸","lat":40,"lon":-4,"timezone":"Europe/Madrid","languages":["spa"]},{"code":"LK","name":"Sri Lanka","region":"Asia","flag":"🇱🇰","lat":7,"lon":81,"timezone":"Asia/Colombo","languages":["sin","tam"]},{"code":"SD","name":"Sudan","region":"Africa","flag":"🇸🇩","lat":15,"lon":30,"timezone":"Africa/Khartoum","languages":["ara","eng"]},{"code":"SR","name":"Suriname","region":"Americas","flag":"🇸🇷","lat":4,"lon":-56,"timezone":"America/Paramaribo","languages":["nld"]},{"code":"SJ","name":"Svalbard and Jan Mayen","region":"Europe","flag":"🇸🇯","lat":78,"lon":20,"timezone":"Arctic/Longyearbyen","languages":["nor"]},{"code":"SE","name":"Sweden","region":"Europe","flag":"🇸🇪","lat":62,"lon":15,"timezone":"Europe/Stockholm","languages":["swe"]},{"code":"CH","name":"Switzerland","region":"Europe","flag":"🇨🇭","lat":47,"lon":8,"timezone":"Europe/Zurich","languages":["fra","gsw","ita","roh"]},{"code":"SY","name":"Syria","region":"Asia","flag":"🇸🇾","lat":35,"lon":38,"timezone":"Asia/Damascus","languages":["ara"]},{"code":"TW","name":"Taiwan","region":"Asia","flag":"🇹🇼","lat":23.5,"lon":121,"timezone":"Asia/Taipei","languages":["zho"]},{"code":"TJ","name":"Tajikistan","region":"Asia","flag":"🇹🇯","lat":39,"lon":71,"timezone":"Asia/Dushanbe","languages":["rus","tgk"]},{"code":"TZ","name":"Tanzania","region":"Africa","flag":"🇹🇿","lat":-6,"lon":35,"timezone":"Africa/Dar_es_Salaam","languages":["eng","swa"]},{"code":"TH","name":"Thailand","region":"Asia","flag":"🇹🇭","lat":15,"lon":100,"timezone":"Asia/Bangkok","languages":["tha"]},{"code":"TL","name":"Timor-Leste","region":"Asia","flag":"🇹🇱","lat":-8.83333333,"lon":125.91666666,"timezone":"Asia/Dili","languages":["por","tet"]},{"code":"TG","name":"Togo","region":"Africa","flag":"🇹🇬","lat":8,"lon":1.16666666,"timezone":"Africa/Lome","languages":["fra"]},{"code":"TK","name":"Tokelau","region":"Oceania","flag":"🇹🇰","lat":-9,"lon":-172,"timezone":"Pacific/Fakaofo","languages":["eng","smo","tkl"]},{"code":"TO","name":"Tonga","region":"Oceania","flag":"🇹🇴","lat":-20,"lon":-175,"timezone":"Pacific/Tongatapu","languages":["eng","ton"]},{"code":"TT","name":"Trinidad and Tobago","region":"Americas","flag":"🇹🇹","lat":11,"lon":-61,"timezone":"America/Port_of_Spain","languages":["eng"]},{"code":"TN","name":"Tunisia","region":"Africa","flag":"🇹🇳","lat":34,"lon":9,"timezone":"Africa/Tunis","languages":["ara"]},{"code":"TR","name":"Türkiye","region":"Asia","flag":"🇹🇷","lat":39,"lon":35,"timezone":"Europe/Istanbul","languages":["tur"]},{"code":"TM","name":"Turkmenistan","region":"Asia","flag":"🇹🇲","lat":40,"lon":60,"timezone":"Asia/Ashgabat","languages":["rus","tuk"]},{"code":"TC","name":"Turks and Caicos Islands","region":"Americas","flag":"🇹🇨","lat":21.75,"lon":-71.58333333,"timezone":"America/Grand_Turk","languages":["eng"]},{"code":"TV","name":"Tuvalu","region":"Oceania","flag":"🇹🇻","lat":-8,"lon":178,"timezone":"Pacific/Funafuti","languages":["eng","tvl"]},{"code":"UG","name":"Uganda","region":"Africa","flag":"🇺🇬","lat":1,"lon":32,"timezone":"Africa/Kampala","languages":["eng","swa"]},{"code":"UA","name":"Ukraine","region":"Europe","flag":"🇺🇦","lat":49,"lon":32,"timezone":"Europe/Kyiv","languages":["ukr"]},{"code":"AE","name":"United Arab Emirates","region":"Asia","flag":"🇦🇪","lat":24,"lon":54,"timezone":"Asia/Dubai","languages":["ara"]},{"code":"GB","name":"United Kingdom","region":"Europe","flag":"🇬🇧","lat":54,"lon":-2,"timezone":"Europe/London","languages":["eng"]},{"code":"US","name":"United States","region":"Americas","flag":"🇺🇸","lat":38,"lon":-97,"timezone":"America/Denver","languages":["eng"]},{"code":"UM","name":"United States Minor Outlying Islands","region":"Americas","flag":"🇺🇲","lat":19.3,"lon":166.633333,"timezone":"Pacific/Wake","languages":["eng"]},{"code":"VI","name":"United States Virgin Islands","region":"Americas","flag":"🇻🇮","lat":18.35,"lon":-64.933333,"timezone":"America/St_Thomas","languages":["eng"]},{"code":"UY","name":"Uruguay","region":"Americas","flag":"🇺🇾","lat":-33,"lon":-56,"timezone":"America/Montevideo","languages":["spa"]},{"code":"UZ","name":"Uzbekistan","region":"Asia","flag":"🇺🇿","lat":41,"lon":64,"timezone":"Asia/Samarkand","languages":["rus","uzb"]},{"code":"VU","name":"Vanuatu","region":"Oceania","flag":"🇻🇺","lat":-16,"lon":167,"timezone":"Pacific/Efate","languages":["bis","eng","fra"]},{"code":"VA","name":"Vatican City","region":"Europe","flag":"🇻🇦","lat":41.9,"lon":12.45,"timezone":"Europe/Vatican","languages":["ita","lat"]},{"code":"VE","name":"Venezuela","region":"Americas","flag":"🇻🇪","lat":8,"lon":-66,"timezone":"America/Caracas","languages":["spa"]},{"code":"VN","name":"Vietnam","region":"Asia","flag":"🇻🇳","lat":16.16666666,"lon":107.83333333,"timezone":"Asia/Ho_Chi_Minh","languages":["vie"]},{"code":"WF","name":"Wallis and Futuna","region":"Oceania","flag":"🇼🇫","lat":-13.3,"lon":-176.2,"timezone":"Pacific/Wallis","languages":["fra"]},{"code":"EH","name":"Western Sahara","region":"Africa","flag":"🇪🇭","lat":24.5,"lon":-13,"timezone":"Africa/El_Aaiun","languages":["ber","mey","spa"]},{"code":"YE","name":"Yemen","region":"Asia","flag":"🇾🇪","lat":15,"lon":48,"timezone":"Asia/Aden","languages":["ara"]},{"code":"ZM","name":"Zambia","region":"Africa","flag":"🇿🇲","lat":-15,"lon":30,"timezone":"Africa/Lusaka","languages":["eng"]},{"code":"ZW","name":"Zimbabwe","region":"Africa","flag":"🇿🇼","lat":-20,"lon":30,"timezone":"Africa/Harare","languages":["bwg","eng","kck","khi","ndc","nde","nya","sna","sot","toi","tsn","tso","ven","xho","zib"]}];
const LANGUAGE_CATALOG=[{"code":"ab","name":"Abkhazian"},{"code":"ace","name":"Achinese"},{"code":"ach","name":"Acoli"},{"code":"ada","name":"Adangme"},{"code":"ady","name":"Adyghe"},{"code":"aa","name":"Afar"},{"code":"afh","name":"Afrihili"},{"code":"af","name":"Afrikaans"},{"code":"agq","name":"Aghem"},{"code":"ain","name":"Ainu"},{"code":"ak","name":"Akan"},{"code":"akk","name":"Akkadian"},{"code":"bss","name":"Akoose"},{"code":"akz","name":"Alabama"},{"code":"sq","name":"Albanian"},{"code":"ale","name":"Aleut"},{"code":"arq","name":"Algerian Arabic"},{"code":"ase","name":"American Sign Language"},{"code":"am","name":"Amharic"},{"code":"egy","name":"Ancient Egyptian"},{"code":"grc","name":"Ancient Greek"},{"code":"anp","name":"Angika"},{"code":"njo","name":"Ao Naga"},{"code":"ar","name":"Arabic"},{"code":"an","name":"Aragonese"},{"code":"arc","name":"Aramaic"},{"code":"aro","name":"Araona"},{"code":"arp","name":"Arapaho"},{"code":"arw","name":"Arawak"},{"code":"hy","name":"Armenian"},{"code":"rup","name":"Aromanian"},{"code":"frp","name":"Arpitan"},{"code":"as","name":"Assamese"},{"code":"ast","name":"Asturian"},{"code":"asa","name":"Asu"},{"code":"cch","name":"Atsam"},{"code":"av","name":"Avaric"},{"code":"ae","name":"Avestan"},{"code":"awa","name":"Awadhi"},{"code":"ay","name":"Aymara"},{"code":"az","name":"Azerbaijani"},{"code":"bfq","name":"Badaga"},{"code":"ksf","name":"Bafia"},{"code":"bfd","name":"Bafut"},{"code":"bqi","name":"Bakhtiari"},{"code":"ban","name":"Balinese"},{"code":"bal","name":"Baluchi"},{"code":"bm","name":"Bambara"},{"code":"bax","name":"Bamun"},{"code":"bjn","name":"Banjar"},{"code":"bas","name":"Basaa"},{"code":"ba","name":"Bashkir"},{"code":"eu","name":"Basque"},{"code":"bbc","name":"Batak Toba"},{"code":"bar","name":"Bavarian"},{"code":"bej","name":"Beja"},{"code":"be","name":"Belarusian"},{"code":"bem","name":"Bemba"},{"code":"bez","name":"Bena"},{"code":"bn","name":"Bengali"},{"code":"bew","name":"Betawi"},{"code":"bho","name":"Bhojpuri"},{"code":"bik","name":"Bikol"},{"code":"bin","name":"Bini"},{"code":"bpy","name":"Bishnupriya"},{"code":"bi","name":"Bislama"},{"code":"byn","name":"Blin"},{"code":"zbl","name":"Blissymbols"},{"code":"brx","name":"Bodo"},{"code":"bs","name":"Bosnian"},{"code":"brh","name":"Brahui"},{"code":"bra","name":"Braj"},{"code":"br","name":"Breton"},{"code":"bug","name":"Buginese"},{"code":"bg","name":"Bulgarian"},{"code":"bum","name":"Bulu"},{"code":"bua","name":"Buriat"},{"code":"my","name":"Burmese"},{"code":"cad","name":"Caddo"},{"code":"frc","name":"Cajun French"},{"code":"yue","name":"Cantonese"},{"code":"cps","name":"Capiznon"},{"code":"car","name":"Carib"},{"code":"ca","name":"Catalan"},{"code":"cay","name":"Cayuga"},{"code":"ceb","name":"Cebuano"},{"code":"tzm","name":"Central Atlas Tamazight"},{"code":"dtp","name":"Central Dusun"},{"code":"ckb","name":"Central Kurdish"},{"code":"esu","name":"Central Yupik"},{"code":"shu","name":"Chadian Arabic"},{"code":"chg","name":"Chagatai"},{"code":"ch","name":"Chamorro"},{"code":"ce","name":"Chechen"},{"code":"chr","name":"Cherokee"},{"code":"chy","name":"Cheyenne"},{"code":"chb","name":"Chibcha"},{"code":"cgg","name":"Chiga"},{"code":"qug","name":"Chimborazo Highland Quichua"},{"code":"zh","name":"Chinese"},{"code":"chn","name":"Chinook Jargon"},{"code":"chp","name":"Chipewyan"},{"code":"cho","name":"Choctaw"},{"code":"cu","name":"Church Slavic"},{"code":"chk","name":"Chuukese"},{"code":"cv","name":"Chuvash"},{"code":"nwc","name":"Classical Newari"},{"code":"syc","name":"Classical Syriac"},{"code":"ksh","name":"Colognian"},{"code":"swb","name":"Comorian"},{"code":"swc","name":"Congo Swahili"},{"code":"cop","name":"Coptic"},{"code":"kw","name":"Cornish"},{"code":"co","name":"Corsican"},{"code":"cr","name":"Cree"},{"code":"mus","name":"Creek"},{"code":"crh","name":"Crimean Turkish"},{"code":"hr","name":"Croatian"},{"code":"cs","name":"Czech"},{"code":"dak","name":"Dakota"},{"code":"da","name":"Danish"},{"code":"dar","name":"Dargwa"},{"code":"dzg","name":"Dazaga"},{"code":"del","name":"Delaware"},{"code":"din","name":"Dinka"},{"code":"dv","name":"Divehi"},{"code":"doi","name":"Dogri"},{"code":"dgr","name":"Dogrib"},{"code":"dua","name":"Duala"},{"code":"nl","name":"Dutch"},{"code":"dyu","name":"Dyula"},{"code":"dz","name":"Dzongkha"},{"code":"frs","name":"Eastern Frisian"},{"code":"efi","name":"Efik"},{"code":"arz","name":"Egyptian Arabic"},{"code":"eka","name":"Ekajuk"},{"code":"elx","name":"Elamite"},{"code":"ebu","name":"Embu"},{"code":"egl","name":"Emilian"},{"code":"en","name":"English"},{"code":"myv","name":"Erzya"},{"code":"eo","name":"Esperanto"},{"code":"et","name":"Estonian"},{"code":"ee","name":"Ewe"},{"code":"ewo","name":"Ewondo"},{"code":"ext","name":"Extremaduran"},{"code":"fan","name":"Fang"},{"code":"fat","name":"Fanti"},{"code":"fo","name":"Faroese"},{"code":"hif","name":"Fiji Hindi"},{"code":"fj","name":"Fijian"},{"code":"fil","name":"Filipino"},{"code":"fi","name":"Finnish"},{"code":"fon","name":"Fon"},{"code":"gur","name":"Frafra"},{"code":"fr","name":"French"},{"code":"fur","name":"Friulian"},{"code":"ff","name":"Fulah"},{"code":"gaa","name":"Ga"},{"code":"gag","name":"Gagauz"},{"code":"gl","name":"Galician"},{"code":"gan","name":"Gan Chinese"},{"code":"lg","name":"Ganda"},{"code":"gay","name":"Gayo"},{"code":"gba","name":"Gbaya"},{"code":"gez","name":"Geez"},{"code":"ka","name":"Georgian"},{"code":"de","name":"German"},{"code":"aln","name":"Gheg Albanian"},{"code":"bbj","name":"Ghomala"},{"code":"glk","name":"Gilaki"},{"code":"gil","name":"Gilbertese"},{"code":"gom","name":"Goan Konkani"},{"code":"gon","name":"Gondi"},{"code":"gor","name":"Gorontalo"},{"code":"got","name":"Gothic"},{"code":"grb","name":"Grebo"},{"code":"el","name":"Greek"},{"code":"gn","name":"Guarani"},{"code":"gu","name":"Gujarati"},{"code":"guz","name":"Gusii"},{"code":"gwi","name":"Gwichʼin"},{"code":"hai","name":"Haida"},{"code":"ht","name":"Haitian"},{"code":"hak","name":"Hakka Chinese"},{"code":"ha","name":"Hausa"},{"code":"haw","name":"Hawaiian"},{"code":"he","name":"Hebrew"},{"code":"hz","name":"Herero"},{"code":"hil","name":"Hiligaynon"},{"code":"hi","name":"Hindi"},{"code":"ho","name":"Hiri Motu"},{"code":"hit","name":"Hittite"},{"code":"hmn","name":"Hmong"},{"code":"hu","name":"Hungarian"},{"code":"hup","name":"Hupa"},{"code":"iba","name":"Iban"},{"code":"ibb","name":"Ibibio"},{"code":"is","name":"Icelandic"},{"code":"io","name":"Ido"},{"code":"ig","name":"Igbo"},{"code":"ilo","name":"Iloko"},{"code":"smn","name":"Inari Sami"},{"code":"id","name":"Indonesian"},{"code":"izh","name":"Ingrian"},{"code":"inh","name":"Ingush"},{"code":"ia","name":"Interlingua"},{"code":"ie","name":"Interlingue"},{"code":"iu","name":"Inuktitut"},{"code":"ik","name":"Inupiaq"},{"code":"ga","name":"Irish"},{"code":"it","name":"Italian"},{"code":"jam","name":"Jamaican Creole English"},{"code":"ja","name":"Japanese"},{"code":"jv","name":"Javanese"},{"code":"kaj","name":"Jju"},{"code":"dyo","name":"Jola-Fonyi"},{"code":"jrb","name":"Judeo-Arabic"},{"code":"jpr","name":"Judeo-Persian"},{"code":"jut","name":"Jutish"},{"code":"kbd","name":"Kabardian"},{"code":"kea","name":"Kabuverdianu"},{"code":"kab","name":"Kabyle"},{"code":"kac","name":"Kachin"},{"code":"kgp","name":"Kaingang"},{"code":"kkj","name":"Kako"},{"code":"kl","name":"Kalaallisut"},{"code":"kln","name":"Kalenjin"},{"code":"xal","name":"Kalmyk"},{"code":"kam","name":"Kamba"},{"code":"kbl","name":"Kanembu"},{"code":"kn","name":"Kannada"},{"code":"kr","name":"Kanuri"},{"code":"kaa","name":"Kara-Kalpak"},{"code":"krc","name":"Karachay-Balkar"},{"code":"krl","name":"Karelian"},{"code":"ks","name":"Kashmiri"},{"code":"csb","name":"Kashubian"},{"code":"kaw","name":"Kawi"},{"code":"kk","name":"Kazakh"},{"code":"ken","name":"Kenyang"},{"code":"kha","name":"Khasi"},{"code":"km","name":"Khmer"},{"code":"kho","name":"Khotanese"},{"code":"khw","name":"Khowar"},{"code":"ki","name":"Kikuyu"},{"code":"kmb","name":"Kimbundu"},{"code":"krj","name":"Kinaray-a"},{"code":"rw","name":"Kinyarwanda"},{"code":"kiu","name":"Kirmanjki"},{"code":"tlh","name":"Klingon"},{"code":"bkm","name":"Kom"},{"code":"kv","name":"Komi"},{"code":"koi","name":"Komi-Permyak"},{"code":"kg","name":"Kongo"},{"code":"kok","name":"Konkani"},{"code":"ko","name":"Korean"},{"code":"kfo","name":"Koro"},{"code":"kos","name":"Kosraean"},{"code":"avk","name":"Kotava"},{"code":"khq","name":"Koyra Chiini"},{"code":"ses","name":"Koyraboro Senni"},{"code":"kpe","name":"Kpelle"},{"code":"kri","name":"Krio"},{"code":"kj","name":"Kuanyama"},{"code":"kum","name":"Kumyk"},{"code":"ku","name":"Kurdish"},{"code":"kru","name":"Kurukh"},{"code":"kut","name":"Kutenai"},{"code":"nmg","name":"Kwasio"},{"code":"ky","name":"Kyrgyz"},{"code":"quc","name":"Kʼicheʼ"},{"code":"lad","name":"Ladino"},{"code":"lah","name":"Lahnda"},{"code":"lkt","name":"Lakota"},{"code":"lam","name":"Lamba"},{"code":"lag","name":"Langi"},{"code":"lo","name":"Lao"},{"code":"ltg","name":"Latgalian"},{"code":"la","name":"Latin"},{"code":"lv","name":"Latvian"},{"code":"lzz","name":"Laz"},{"code":"lez","name":"Lezghian"},{"code":"lij","name":"Ligurian"},{"code":"li","name":"Limburgish"},{"code":"ln","name":"Lingala"},{"code":"lfn","name":"Lingua Franca Nova"},{"code":"lzh","name":"Literary Chinese"},{"code":"lt","name":"Lithuanian"},{"code":"liv","name":"Livonian"},{"code":"jbo","name":"Lojban"},{"code":"lmo","name":"Lombard"},{"code":"nds","name":"Low German"},{"code":"sli","name":"Lower Silesian"},{"code":"dsb","name":"Lower Sorbian"},{"code":"loz","name":"Lozi"},{"code":"lu","name":"Luba-Katanga"},{"code":"lua","name":"Luba-Lulua"},{"code":"lui","name":"Luiseno"},{"code":"smj","name":"Lule Sami"},{"code":"lun","name":"Lunda"},{"code":"luo","name":"Luo"},{"code":"lb","name":"Luxembourgish"},{"code":"luy","name":"Luyia"},{"code":"mde","name":"Maba"},{"code":"mk","name":"Macedonian"},{"code":"jmc","name":"Machame"},{"code":"mad","name":"Madurese"},{"code":"maf","name":"Mafa"},{"code":"mag","name":"Magahi"},{"code":"vmf","name":"Main-Franconian"},{"code":"mai","name":"Maithili"},{"code":"mak","name":"Makasar"},{"code":"mgh","name":"Makhuwa-Meetto"},{"code":"kde","name":"Makonde"},{"code":"mg","name":"Malagasy"},{"code":"ms","name":"Malay"},{"code":"ml","name":"Malayalam"},{"code":"mt","name":"Maltese"},{"code":"mnc","name":"Manchu"},{"code":"mdr","name":"Mandar"},{"code":"man","name":"Mandingo"},{"code":"mni","name":"Manipuri"},{"code":"gv","name":"Manx"},{"code":"mi","name":"Maori"},{"code":"arn","name":"Mapuche"},{"code":"mr","name":"Marathi"},{"code":"chm","name":"Mari"},{"code":"mh","name":"Marshallese"},{"code":"mwr","name":"Marwari"},{"code":"mas","name":"Masai"},{"code":"mzn","name":"Mazanderani"},{"code":"byv","name":"Medumba"},{"code":"men","name":"Mende"},{"code":"mwv","name":"Mentawai"},{"code":"mer","name":"Meru"},{"code":"mgo","name":"Metaʼ"},{"code":"mic","name":"Micmac"},{"code":"dum","name":"Middle Dutch"},{"code":"enm","name":"Middle English"},{"code":"frm","name":"Middle French"},{"code":"gmh","name":"Middle High German"},{"code":"mga","name":"Middle Irish"},{"code":"nan","name":"Min Nan Chinese"},{"code":"min","name":"Minangkabau"},{"code":"xmf","name":"Mingrelian"},{"code":"mwl","name":"Mirandese"},{"code":"lus","name":"Mizo"},{"code":"moh","name":"Mohawk"},{"code":"mdf","name":"Moksha"},{"code":"lol","name":"Mongo"},{"code":"mn","name":"Mongolian"},{"code":"mfe","name":"Morisyen"},{"code":"ary","name":"Moroccan Arabic"},{"code":"mos","name":"Mossi"},{"code":"mul","name":"Multiple Languages"},{"code":"mua","name":"Mundang"},{"code":"ttt","name":"Muslim Tat"},{"code":"mye","name":"Myene"},{"code":"naq","name":"Nama"},{"code":"na","name":"Nauru"},{"code":"nv","name":"Navajo"},{"code":"ng","name":"Ndonga"},{"code":"nap","name":"Neapolitan"},{"code":"ne","name":"Nepali"},{"code":"new","name":"Newari"},{"code":"sba","name":"Ngambay"},{"code":"nnh","name":"Ngiemboon"},{"code":"jgo","name":"Ngomba"},{"code":"yrl","name":"Nheengatu"},{"code":"nia","name":"Nias"},{"code":"niu","name":"Niuean"},{"code":"zxx","name":"No linguistic content"},{"code":"nog","name":"Nogai"},{"code":"nd","name":"North Ndebele"},{"code":"frr","name":"Northern Frisian"},{"code":"se","name":"Northern Sami"},{"code":"nso","name":"Northern Sotho"},{"code":"no","name":"Norwegian"},{"code":"nb","name":"Norwegian Bokmål"},{"code":"nn","name":"Norwegian Nynorsk"},{"code":"nov","name":"Novial"},{"code":"nus","name":"Nuer"},{"code":"nym","name":"Nyamwezi"},{"code":"ny","name":"Nyanja"},{"code":"nyn","name":"Nyankole"},{"code":"tog","name":"Nyasa Tonga"},{"code":"nyo","name":"Nyoro"},{"code":"nzi","name":"Nzima"},{"code":"nqo","name":"NʼKo"},{"code":"oc","name":"Occitan"},{"code":"oj","name":"Ojibwa"},{"code":"ang","name":"Old English"},{"code":"fro","name":"Old French"},{"code":"goh","name":"Old High German"},{"code":"sga","name":"Old Irish"},{"code":"non","name":"Old Norse"},{"code":"peo","name":"Old Persian"},{"code":"pro","name":"Old Provençal"},{"code":"or","name":"Oriya"},{"code":"om","name":"Oromo"},{"code":"osa","name":"Osage"},{"code":"os","name":"Ossetic"},{"code":"ota","name":"Ottoman Turkish"},{"code":"pal","name":"Pahlavi"},{"code":"pfl","name":"Palatine German"},{"code":"pau","name":"Palauan"},{"code":"pi","name":"Pali"},{"code":"pam","name":"Pampanga"},{"code":"pag","name":"Pangasinan"},{"code":"pap","name":"Papiamento"},{"code":"ps","name":"Pashto"},{"code":"pdc","name":"Pennsylvania German"},{"code":"fa","name":"Persian"},{"code":"phn","name":"Phoenician"},{"code":"pcd","name":"Picard"},{"code":"pms","name":"Piedmontese"},{"code":"pdt","name":"Plautdietsch"},{"code":"pon","name":"Pohnpeian"},{"code":"pl","name":"Polish"},{"code":"pnt","name":"Pontic"},{"code":"pt","name":"Portuguese"},{"code":"prg","name":"Prussian"},{"code":"pa","name":"Punjabi"},{"code":"qu","name":"Quechua"},{"code":"raj","name":"Rajasthani"},{"code":"rap","name":"Rapanui"},{"code":"rar","name":"Rarotongan"},{"code":"rif","name":"Riffian"},{"code":"rgn","name":"Romagnol"},{"code":"ro","name":"Romanian"},{"code":"rm","name":"Romansh"},{"code":"rom","name":"Romany"},{"code":"rof","name":"Rombo"},{"code":"rtm","name":"Rotuman"},{"code":"rug","name":"Roviana"},{"code":"rn","name":"Rundi"},{"code":"ru","name":"Russian"},{"code":"rue","name":"Rusyn"},{"code":"rwk","name":"Rwa"},{"code":"ssy","name":"Saho"},{"code":"sah","name":"Sakha"},{"code":"sam","name":"Samaritan Aramaic"},{"code":"saq","name":"Samburu"},{"code":"sm","name":"Samoan"},{"code":"sgs","name":"Samogitian"},{"code":"sad","name":"Sandawe"},{"code":"sg","name":"Sango"},{"code":"sbp","name":"Sangu"},{"code":"sa","name":"Sanskrit"},{"code":"sat","name":"Santali"},{"code":"sc","name":"Sardinian"},{"code":"sas","name":"Sasak"},{"code":"sdc","name":"Sassarese Sardinian"},{"code":"stq","name":"Saterland Frisian"},{"code":"saz","name":"Saurashtra"},{"code":"sco","name":"Scots"},{"code":"gd","name":"Scottish Gaelic"},{"code":"sly","name":"Selayar"},{"code":"sel","name":"Selkup"},{"code":"seh","name":"Sena"},{"code":"see","name":"Seneca"},{"code":"sr","name":"Serbian"},{"code":"sh","name":"Serbo-Croatian"},{"code":"srr","name":"Serer"},{"code":"sei","name":"Seri"},{"code":"ksb","name":"Shambala"},{"code":"shn","name":"Shan"},{"code":"sn","name":"Shona"},{"code":"ii","name":"Sichuan Yi"},{"code":"scn","name":"Sicilian"},{"code":"sid","name":"Sidamo"},{"code":"bla","name":"Siksika"},{"code":"szl","name":"Silesian"},{"code":"sd","name":"Sindhi"},{"code":"si","name":"Sinhala"},{"code":"sms","name":"Skolt Sami"},{"code":"den","name":"Slave"},{"code":"sk","name":"Slovak"},{"code":"sl","name":"Slovenian"},{"code":"xog","name":"Soga"},{"code":"sog","name":"Sogdien"},{"code":"so","name":"Somali"},{"code":"snk","name":"Soninke"},{"code":"azb","name":"South Azerbaijani"},{"code":"nr","name":"South Ndebele"},{"code":"alt","name":"Southern Altai"},{"code":"sma","name":"Southern Sami"},{"code":"st","name":"Southern Sotho"},{"code":"es","name":"Spanish"},{"code":"srn","name":"Sranan Tongo"},{"code":"zgh","name":"Standard Moroccan Tamazight"},{"code":"suk","name":"Sukuma"},{"code":"sux","name":"Sumerian"},{"code":"su","name":"Sundanese"},{"code":"sus","name":"Susu"},{"code":"sw","name":"Swahili"},{"code":"ss","name":"Swati"},{"code":"sv","name":"Swedish"},{"code":"gsw","name":"Swiss German"},{"code":"syr","name":"Syriac"},{"code":"shi","name":"Tachelhit"},{"code":"tl","name":"Tagalog"},{"code":"ty","name":"Tahitian"},{"code":"dav","name":"Taita"},{"code":"tg","name":"Tajik"},{"code":"tly","name":"Talysh"},{"code":"tmh","name":"Tamashek"},{"code":"ta","name":"Tamil"},{"code":"trv","name":"Taroko"},{"code":"twq","name":"Tasawaq"},{"code":"tt","name":"Tatar"},{"code":"te","name":"Telugu"},{"code":"ter","name":"Tereno"},{"code":"teo","name":"Teso"},{"code":"tet","name":"Tetum"},{"code":"th","name":"Thai"},{"code":"bo","name":"Tibetan"},{"code":"tig","name":"Tigre"},{"code":"ti","name":"Tigrinya"},{"code":"tem","name":"Timne"},{"code":"tiv","name":"Tiv"},{"code":"tli","name":"Tlingit"},{"code":"tpi","name":"Tok Pisin"},{"code":"tkl","name":"Tokelau"},{"code":"to","name":"Tongan"},{"code":"fit","name":"Tornedalen Finnish"},{"code":"tkr","name":"Tsakhur"},{"code":"tsd","name":"Tsakonian"},{"code":"tsi","name":"Tsimshian"},{"code":"ts","name":"Tsonga"},{"code":"tn","name":"Tswana"},{"code":"tcy","name":"Tulu"},{"code":"tum","name":"Tumbuka"},{"code":"aeb","name":"Tunisian Arabic"},{"code":"tr","name":"Turkish"},{"code":"tk","name":"Turkmen"},{"code":"tru","name":"Turoyo"},{"code":"tvl","name":"Tuvalu"},{"code":"tyv","name":"Tuvinian"},{"code":"tw","name":"Twi"},{"code":"kcg","name":"Tyap"},{"code":"udm","name":"Udmurt"},{"code":"uga","name":"Ugaritic"},{"code":"uk","name":"Ukrainian"},{"code":"umb","name":"Umbundu"},{"code":"und","name":"Unknown Language"},{"code":"hsb","name":"Upper Sorbian"},{"code":"ur","name":"Urdu"},{"code":"ug","name":"Uyghur"},{"code":"uz","name":"Uzbek"},{"code":"vai","name":"Vai"},{"code":"ve","name":"Venda"},{"code":"vec","name":"Venetian"},{"code":"vep","name":"Veps"},{"code":"vi","name":"Vietnamese"},{"code":"vo","name":"Volapük"},{"code":"vro","name":"Võro"},{"code":"vot","name":"Votic"},{"code":"vun","name":"Vunjo"},{"code":"wa","name":"Walloon"},{"code":"wae","name":"Walser"},{"code":"war","name":"Waray"},{"code":"wbp","name":"Warlpiri"},{"code":"was","name":"Washo"},{"code":"guc","name":"Wayuu"},{"code":"cy","name":"Welsh"},{"code":"vls","name":"West Flemish"},{"code":"fy","name":"Western Frisian"},{"code":"mrj","name":"Western Mari"},{"code":"wal","name":"Wolaytta"},{"code":"wo","name":"Wolof"},{"code":"wuu","name":"Wu Chinese"},{"code":"xh","name":"Xhosa"},{"code":"hsn","name":"Xiang Chinese"},{"code":"yav","name":"Yangben"},{"code":"yao","name":"Yao"},{"code":"yap","name":"Yapese"},{"code":"ybb","name":"Yemba"},{"code":"yi","name":"Yiddish"},{"code":"yo","name":"Yoruba"},{"code":"zap","name":"Zapotec"},{"code":"dje","name":"Zarma"},{"code":"zza","name":"Zaza"},{"code":"zea","name":"Zeelandic"},{"code":"zen","name":"Zenaga"},{"code":"za","name":"Zhuang"},{"code":"gbz","name":"Zoroastrian Dari"},{"code":"zu","name":"Zulu"},{"code":"zun","name":"Zuni"}];
const LOCALE_CATALOG=[{"id":"ab","locale":"ab","label":"Abkhazian (ab)","languageCode":"ab"},{"id":"ace","locale":"ace","label":"Achinese (ace)","languageCode":"ace"},{"id":"ach","locale":"ach","label":"Acoli (ach)","languageCode":"ach"},{"id":"ada","locale":"ada","label":"Adangme (ada)","languageCode":"ada"},{"id":"ady","locale":"ady","label":"Adyghe (ady)","languageCode":"ady"},{"id":"aa","locale":"aa","label":"Afar (aa)","languageCode":"aa"},{"id":"afh","locale":"afh","label":"Afrihili (afh)","languageCode":"afh"},{"id":"af","locale":"af","label":"Afrikaans (af)","languageCode":"af"},{"id":"agq","locale":"agq","label":"Aghem (agq)","languageCode":"agq"},{"id":"ain","locale":"ain","label":"Ainu (ain)","languageCode":"ain"},{"id":"ak","locale":"ak","label":"Akan (ak)","languageCode":"ak"},{"id":"akk","locale":"akk","label":"Akkadian (akk)","languageCode":"akk"},{"id":"bss","locale":"bss","label":"Akoose (bss)","languageCode":"bss"},{"id":"akz","locale":"akz","label":"Alabama (akz)","languageCode":"akz"},{"id":"sq","locale":"sq","label":"Albanian (sq)","languageCode":"sq"},{"id":"ale","locale":"ale","label":"Aleut (ale)","languageCode":"ale"},{"id":"arq","locale":"arq","label":"Algerian Arabic (arq)","languageCode":"arq"},{"id":"ase","locale":"ase","label":"American Sign Language (ase)","languageCode":"ase"},{"id":"am","locale":"am","label":"Amharic (am)","languageCode":"am"},{"id":"egy","locale":"egy","label":"Ancient Egyptian (egy)","languageCode":"egy"},{"id":"grc","locale":"grc","label":"Ancient Greek (grc)","languageCode":"grc"},{"id":"anp","locale":"anp","label":"Angika (anp)","languageCode":"anp"},{"id":"njo","locale":"njo","label":"Ao Naga (njo)","languageCode":"njo"},{"id":"ar","locale":"ar","label":"Arabic (ar)","languageCode":"ar"},{"id":"an","locale":"an","label":"Aragonese (an)","languageCode":"an"},{"id":"arc","locale":"arc","label":"Aramaic (arc)","languageCode":"arc"},{"id":"aro","locale":"aro","label":"Araona (aro)","languageCode":"aro"},{"id":"arp","locale":"arp","label":"Arapaho (arp)","languageCode":"arp"},{"id":"arw","locale":"arw","label":"Arawak (arw)","languageCode":"arw"},{"id":"hy","locale":"hy","label":"Armenian (hy)","languageCode":"hy"},{"id":"rup","locale":"rup","label":"Aromanian (rup)","languageCode":"rup"},{"id":"frp","locale":"frp","label":"Arpitan (frp)","languageCode":"frp"},{"id":"as","locale":"as","label":"Assamese (as)","languageCode":"as"},{"id":"ast","locale":"ast","label":"Asturian (ast)","languageCode":"ast"},{"id":"asa","locale":"asa","label":"Asu (asa)","languageCode":"asa"},{"id":"cch","locale":"cch","label":"Atsam (cch)","languageCode":"cch"},{"id":"av","locale":"av","label":"Avaric (av)","languageCode":"av"},{"id":"ae","locale":"ae","label":"Avestan (ae)","languageCode":"ae"},{"id":"awa","locale":"awa","label":"Awadhi (awa)","languageCode":"awa"},{"id":"ay","locale":"ay","label":"Aymara (ay)","languageCode":"ay"},{"id":"az","locale":"az","label":"Azerbaijani (az)","languageCode":"az"},{"id":"bfq","locale":"bfq","label":"Badaga (bfq)","languageCode":"bfq"},{"id":"ksf","locale":"ksf","label":"Bafia (ksf)","languageCode":"ksf"},{"id":"bfd","locale":"bfd","label":"Bafut (bfd)","languageCode":"bfd"},{"id":"bqi","locale":"bqi","label":"Bakhtiari (bqi)","languageCode":"bqi"},{"id":"ban","locale":"ban","label":"Balinese (ban)","languageCode":"ban"},{"id":"bal","locale":"bal","label":"Baluchi (bal)","languageCode":"bal"},{"id":"bm","locale":"bm","label":"Bambara (bm)","languageCode":"bm"},{"id":"bax","locale":"bax","label":"Bamun (bax)","languageCode":"bax"},{"id":"bjn","locale":"bjn","label":"Banjar (bjn)","languageCode":"bjn"},{"id":"bas","locale":"bas","label":"Basaa (bas)","languageCode":"bas"},{"id":"ba","locale":"ba","label":"Bashkir (ba)","languageCode":"ba"},{"id":"eu","locale":"eu","label":"Basque (eu)","languageCode":"eu"},{"id":"bbc","locale":"bbc","label":"Batak Toba (bbc)","languageCode":"bbc"},{"id":"bar","locale":"bar","label":"Bavarian (bar)","languageCode":"bar"},{"id":"bej","locale":"bej","label":"Beja (bej)","languageCode":"bej"},{"id":"be","locale":"be","label":"Belarusian (be)","languageCode":"be"},{"id":"bem","locale":"bem","label":"Bemba (bem)","languageCode":"bem"},{"id":"bez","locale":"bez","label":"Bena (bez)","languageCode":"bez"},{"id":"bn","locale":"bn","label":"Bengali (bn)","languageCode":"bn"},{"id":"bew","locale":"bew","label":"Betawi (bew)","languageCode":"bew"},{"id":"bho","locale":"bho","label":"Bhojpuri (bho)","languageCode":"bho"},{"id":"bik","locale":"bik","label":"Bikol (bik)","languageCode":"bik"},{"id":"bin","locale":"bin","label":"Bini (bin)","languageCode":"bin"},{"id":"bpy","locale":"bpy","label":"Bishnupriya (bpy)","languageCode":"bpy"},{"id":"bi","locale":"bi","label":"Bislama (bi)","languageCode":"bi"},{"id":"byn","locale":"byn","label":"Blin (byn)","languageCode":"byn"},{"id":"zbl","locale":"zbl","label":"Blissymbols (zbl)","languageCode":"zbl"},{"id":"brx","locale":"brx","label":"Bodo (brx)","languageCode":"brx"},{"id":"bs","locale":"bs","label":"Bosnian (bs)","languageCode":"bs"},{"id":"brh","locale":"brh","label":"Brahui (brh)","languageCode":"brh"},{"id":"bra","locale":"bra","label":"Braj (bra)","languageCode":"bra"},{"id":"br","locale":"br","label":"Breton (br)","languageCode":"br"},{"id":"bug","locale":"bug","label":"Buginese (bug)","languageCode":"bug"},{"id":"bg","locale":"bg","label":"Bulgarian (bg)","languageCode":"bg"},{"id":"bum","locale":"bum","label":"Bulu (bum)","languageCode":"bum"},{"id":"bua","locale":"bua","label":"Buriat (bua)","languageCode":"bua"},{"id":"my","locale":"my","label":"Burmese (my)","languageCode":"my"},{"id":"cad","locale":"cad","label":"Caddo (cad)","languageCode":"cad"},{"id":"frc","locale":"frc","label":"Cajun French (frc)","languageCode":"frc"},{"id":"yue","locale":"yue","label":"Cantonese (yue)","languageCode":"yue"},{"id":"cps","locale":"cps","label":"Capiznon (cps)","languageCode":"cps"},{"id":"car","locale":"car","label":"Carib (car)","languageCode":"car"},{"id":"ca","locale":"ca","label":"Catalan (ca)","languageCode":"ca"},{"id":"cay","locale":"cay","label":"Cayuga (cay)","languageCode":"cay"},{"id":"ceb","locale":"ceb","label":"Cebuano (ceb)","languageCode":"ceb"},{"id":"tzm","locale":"tzm","label":"Central Atlas Tamazight (tzm)","languageCode":"tzm"},{"id":"dtp","locale":"dtp","label":"Central Dusun (dtp)","languageCode":"dtp"},{"id":"ckb","locale":"ckb","label":"Central Kurdish (ckb)","languageCode":"ckb"},{"id":"esu","locale":"esu","label":"Central Yupik (esu)","languageCode":"esu"},{"id":"shu","locale":"shu","label":"Chadian Arabic (shu)","languageCode":"shu"},{"id":"chg","locale":"chg","label":"Chagatai (chg)","languageCode":"chg"},{"id":"ch","locale":"ch","label":"Chamorro (ch)","languageCode":"ch"},{"id":"ce","locale":"ce","label":"Chechen (ce)","languageCode":"ce"},{"id":"chr","locale":"chr","label":"Cherokee (chr)","languageCode":"chr"},{"id":"chy","locale":"chy","label":"Cheyenne (chy)","languageCode":"chy"},{"id":"chb","locale":"chb","label":"Chibcha (chb)","languageCode":"chb"},{"id":"cgg","locale":"cgg","label":"Chiga (cgg)","languageCode":"cgg"},{"id":"qug","locale":"qug","label":"Chimborazo Highland Quichua (qug)","languageCode":"qug"},{"id":"zh","locale":"zh","label":"Chinese (zh)","languageCode":"zh"},{"id":"chn","locale":"chn","label":"Chinook Jargon (chn)","languageCode":"chn"},{"id":"chp","locale":"chp","label":"Chipewyan (chp)","languageCode":"chp"},{"id":"cho","locale":"cho","label":"Choctaw (cho)","languageCode":"cho"},{"id":"cu","locale":"cu","label":"Church Slavic (cu)","languageCode":"cu"},{"id":"chk","locale":"chk","label":"Chuukese (chk)","languageCode":"chk"},{"id":"cv","locale":"cv","label":"Chuvash (cv)","languageCode":"cv"},{"id":"nwc","locale":"nwc","label":"Classical Newari (nwc)","languageCode":"nwc"},{"id":"syc","locale":"syc","label":"Classical Syriac (syc)","languageCode":"syc"},{"id":"ksh","locale":"ksh","label":"Colognian (ksh)","languageCode":"ksh"},{"id":"swb","locale":"swb","label":"Comorian (swb)","languageCode":"swb"},{"id":"swc","locale":"swc","label":"Congo Swahili (swc)","languageCode":"swc"},{"id":"cop","locale":"cop","label":"Coptic (cop)","languageCode":"cop"},{"id":"kw","locale":"kw","label":"Cornish (kw)","languageCode":"kw"},{"id":"co","locale":"co","label":"Corsican (co)","languageCode":"co"},{"id":"cr","locale":"cr","label":"Cree (cr)","languageCode":"cr"},{"id":"mus","locale":"mus","label":"Creek (mus)","languageCode":"mus"},{"id":"crh","locale":"crh","label":"Crimean Turkish (crh)","languageCode":"crh"},{"id":"hr","locale":"hr","label":"Croatian (hr)","languageCode":"hr"},{"id":"cs","locale":"cs","label":"Czech (cs)","languageCode":"cs"},{"id":"dak","locale":"dak","label":"Dakota (dak)","languageCode":"dak"},{"id":"da","locale":"da","label":"Danish (da)","languageCode":"da"},{"id":"dar","locale":"dar","label":"Dargwa (dar)","languageCode":"dar"},{"id":"dzg","locale":"dzg","label":"Dazaga (dzg)","languageCode":"dzg"},{"id":"del","locale":"del","label":"Delaware (del)","languageCode":"del"},{"id":"din","locale":"din","label":"Dinka (din)","languageCode":"din"},{"id":"dv","locale":"dv","label":"Divehi (dv)","languageCode":"dv"},{"id":"doi","locale":"doi","label":"Dogri (doi)","languageCode":"doi"},{"id":"dgr","locale":"dgr","label":"Dogrib (dgr)","languageCode":"dgr"},{"id":"dua","locale":"dua","label":"Duala (dua)","languageCode":"dua"},{"id":"nl","locale":"nl","label":"Dutch (nl)","languageCode":"nl"},{"id":"dyu","locale":"dyu","label":"Dyula (dyu)","languageCode":"dyu"},{"id":"dz","locale":"dz","label":"Dzongkha (dz)","languageCode":"dz"},{"id":"frs","locale":"frs","label":"Eastern Frisian (frs)","languageCode":"frs"},{"id":"efi","locale":"efi","label":"Efik (efi)","languageCode":"efi"},{"id":"arz","locale":"arz","label":"Egyptian Arabic (arz)","languageCode":"arz"},{"id":"eka","locale":"eka","label":"Ekajuk (eka)","languageCode":"eka"},{"id":"elx","locale":"elx","label":"Elamite (elx)","languageCode":"elx"},{"id":"ebu","locale":"ebu","label":"Embu (ebu)","languageCode":"ebu"},{"id":"egl","locale":"egl","label":"Emilian (egl)","languageCode":"egl"},{"id":"en","locale":"en","label":"English (en)","languageCode":"en"},{"id":"myv","locale":"myv","label":"Erzya (myv)","languageCode":"myv"},{"id":"eo","locale":"eo","label":"Esperanto (eo)","languageCode":"eo"},{"id":"et","locale":"et","label":"Estonian (et)","languageCode":"et"},{"id":"ee","locale":"ee","label":"Ewe (ee)","languageCode":"ee"},{"id":"ewo","locale":"ewo","label":"Ewondo (ewo)","languageCode":"ewo"},{"id":"ext","locale":"ext","label":"Extremaduran (ext)","languageCode":"ext"},{"id":"fan","locale":"fan","label":"Fang (fan)","languageCode":"fan"},{"id":"fat","locale":"fat","label":"Fanti (fat)","languageCode":"fat"},{"id":"fo","locale":"fo","label":"Faroese (fo)","languageCode":"fo"},{"id":"hif","locale":"hif","label":"Fiji Hindi (hif)","languageCode":"hif"},{"id":"fj","locale":"fj","label":"Fijian (fj)","languageCode":"fj"},{"id":"fil","locale":"fil","label":"Filipino (fil)","languageCode":"fil"},{"id":"fi","locale":"fi","label":"Finnish (fi)","languageCode":"fi"},{"id":"fon","locale":"fon","label":"Fon (fon)","languageCode":"fon"},{"id":"gur","locale":"gur","label":"Frafra (gur)","languageCode":"gur"},{"id":"fr","locale":"fr","label":"French (fr)","languageCode":"fr"},{"id":"fur","locale":"fur","label":"Friulian (fur)","languageCode":"fur"},{"id":"ff","locale":"ff","label":"Fulah (ff)","languageCode":"ff"},{"id":"gaa","locale":"gaa","label":"Ga (gaa)","languageCode":"gaa"},{"id":"gag","locale":"gag","label":"Gagauz (gag)","languageCode":"gag"},{"id":"gl","locale":"gl","label":"Galician (gl)","languageCode":"gl"},{"id":"gan","locale":"gan","label":"Gan Chinese (gan)","languageCode":"gan"},{"id":"lg","locale":"lg","label":"Ganda (lg)","languageCode":"lg"},{"id":"gay","locale":"gay","label":"Gayo (gay)","languageCode":"gay"},{"id":"gba","locale":"gba","label":"Gbaya (gba)","languageCode":"gba"},{"id":"gez","locale":"gez","label":"Geez (gez)","languageCode":"gez"},{"id":"ka","locale":"ka","label":"Georgian (ka)","languageCode":"ka"},{"id":"de","locale":"de","label":"German (de)","languageCode":"de"},{"id":"aln","locale":"aln","label":"Gheg Albanian (aln)","languageCode":"aln"},{"id":"bbj","locale":"bbj","label":"Ghomala (bbj)","languageCode":"bbj"},{"id":"glk","locale":"glk","label":"Gilaki (glk)","languageCode":"glk"},{"id":"gil","locale":"gil","label":"Gilbertese (gil)","languageCode":"gil"},{"id":"gom","locale":"gom","label":"Goan Konkani (gom)","languageCode":"gom"},{"id":"gon","locale":"gon","label":"Gondi (gon)","languageCode":"gon"},{"id":"gor","locale":"gor","label":"Gorontalo (gor)","languageCode":"gor"},{"id":"got","locale":"got","label":"Gothic (got)","languageCode":"got"},{"id":"grb","locale":"grb","label":"Grebo (grb)","languageCode":"grb"},{"id":"el","locale":"el","label":"Greek (el)","languageCode":"el"},{"id":"gn","locale":"gn","label":"Guarani (gn)","languageCode":"gn"},{"id":"gu","locale":"gu","label":"Gujarati (gu)","languageCode":"gu"},{"id":"guz","locale":"guz","label":"Gusii (guz)","languageCode":"guz"},{"id":"gwi","locale":"gwi","label":"Gwichʼin (gwi)","languageCode":"gwi"},{"id":"hai","locale":"hai","label":"Haida (hai)","languageCode":"hai"},{"id":"ht","locale":"ht","label":"Haitian (ht)","languageCode":"ht"},{"id":"hak","locale":"hak","label":"Hakka Chinese (hak)","languageCode":"hak"},{"id":"ha","locale":"ha","label":"Hausa (ha)","languageCode":"ha"},{"id":"haw","locale":"haw","label":"Hawaiian (haw)","languageCode":"haw"},{"id":"he","locale":"he","label":"Hebrew (he)","languageCode":"he"},{"id":"hz","locale":"hz","label":"Herero (hz)","languageCode":"hz"},{"id":"hil","locale":"hil","label":"Hiligaynon (hil)","languageCode":"hil"},{"id":"hi","locale":"hi","label":"Hindi (hi)","languageCode":"hi"},{"id":"ho","locale":"ho","label":"Hiri Motu (ho)","languageCode":"ho"},{"id":"hit","locale":"hit","label":"Hittite (hit)","languageCode":"hit"},{"id":"hmn","locale":"hmn","label":"Hmong (hmn)","languageCode":"hmn"},{"id":"hu","locale":"hu","label":"Hungarian (hu)","languageCode":"hu"},{"id":"hup","locale":"hup","label":"Hupa (hup)","languageCode":"hup"},{"id":"iba","locale":"iba","label":"Iban (iba)","languageCode":"iba"},{"id":"ibb","locale":"ibb","label":"Ibibio (ibb)","languageCode":"ibb"},{"id":"is","locale":"is","label":"Icelandic (is)","languageCode":"is"},{"id":"io","locale":"io","label":"Ido (io)","languageCode":"io"},{"id":"ig","locale":"ig","label":"Igbo (ig)","languageCode":"ig"},{"id":"ilo","locale":"ilo","label":"Iloko (ilo)","languageCode":"ilo"},{"id":"smn","locale":"smn","label":"Inari Sami (smn)","languageCode":"smn"},{"id":"id","locale":"id","label":"Indonesian (id)","languageCode":"id"},{"id":"izh","locale":"izh","label":"Ingrian (izh)","languageCode":"izh"},{"id":"inh","locale":"inh","label":"Ingush (inh)","languageCode":"inh"},{"id":"ia","locale":"ia","label":"Interlingua (ia)","languageCode":"ia"},{"id":"ie","locale":"ie","label":"Interlingue (ie)","languageCode":"ie"},{"id":"iu","locale":"iu","label":"Inuktitut (iu)","languageCode":"iu"},{"id":"ik","locale":"ik","label":"Inupiaq (ik)","languageCode":"ik"},{"id":"ga","locale":"ga","label":"Irish (ga)","languageCode":"ga"},{"id":"it","locale":"it","label":"Italian (it)","languageCode":"it"},{"id":"jam","locale":"jam","label":"Jamaican Creole English (jam)","languageCode":"jam"},{"id":"ja","locale":"ja","label":"Japanese (ja)","languageCode":"ja"},{"id":"jv","locale":"jv","label":"Javanese (jv)","languageCode":"jv"},{"id":"kaj","locale":"kaj","label":"Jju (kaj)","languageCode":"kaj"},{"id":"dyo","locale":"dyo","label":"Jola-Fonyi (dyo)","languageCode":"dyo"},{"id":"jrb","locale":"jrb","label":"Judeo-Arabic (jrb)","languageCode":"jrb"},{"id":"jpr","locale":"jpr","label":"Judeo-Persian (jpr)","languageCode":"jpr"},{"id":"jut","locale":"jut","label":"Jutish (jut)","languageCode":"jut"},{"id":"kbd","locale":"kbd","label":"Kabardian (kbd)","languageCode":"kbd"},{"id":"kea","locale":"kea","label":"Kabuverdianu (kea)","languageCode":"kea"},{"id":"kab","locale":"kab","label":"Kabyle (kab)","languageCode":"kab"},{"id":"kac","locale":"kac","label":"Kachin (kac)","languageCode":"kac"},{"id":"kgp","locale":"kgp","label":"Kaingang (kgp)","languageCode":"kgp"},{"id":"kkj","locale":"kkj","label":"Kako (kkj)","languageCode":"kkj"},{"id":"kl","locale":"kl","label":"Kalaallisut (kl)","languageCode":"kl"},{"id":"kln","locale":"kln","label":"Kalenjin (kln)","languageCode":"kln"},{"id":"xal","locale":"xal","label":"Kalmyk (xal)","languageCode":"xal"},{"id":"kam","locale":"kam","label":"Kamba (kam)","languageCode":"kam"},{"id":"kbl","locale":"kbl","label":"Kanembu (kbl)","languageCode":"kbl"},{"id":"kn","locale":"kn","label":"Kannada (kn)","languageCode":"kn"},{"id":"kr","locale":"kr","label":"Kanuri (kr)","languageCode":"kr"},{"id":"kaa","locale":"kaa","label":"Kara-Kalpak (kaa)","languageCode":"kaa"},{"id":"krc","locale":"krc","label":"Karachay-Balkar (krc)","languageCode":"krc"},{"id":"krl","locale":"krl","label":"Karelian (krl)","languageCode":"krl"},{"id":"ks","locale":"ks","label":"Kashmiri (ks)","languageCode":"ks"},{"id":"csb","locale":"csb","label":"Kashubian (csb)","languageCode":"csb"},{"id":"kaw","locale":"kaw","label":"Kawi (kaw)","languageCode":"kaw"},{"id":"kk","locale":"kk","label":"Kazakh (kk)","languageCode":"kk"},{"id":"ken","locale":"ken","label":"Kenyang (ken)","languageCode":"ken"},{"id":"kha","locale":"kha","label":"Khasi (kha)","languageCode":"kha"},{"id":"km","locale":"km","label":"Khmer (km)","languageCode":"km"},{"id":"kho","locale":"kho","label":"Khotanese (kho)","languageCode":"kho"},{"id":"khw","locale":"khw","label":"Khowar (khw)","languageCode":"khw"},{"id":"ki","locale":"ki","label":"Kikuyu (ki)","languageCode":"ki"},{"id":"kmb","locale":"kmb","label":"Kimbundu (kmb)","languageCode":"kmb"},{"id":"krj","locale":"krj","label":"Kinaray-a (krj)","languageCode":"krj"},{"id":"rw","locale":"rw","label":"Kinyarwanda (rw)","languageCode":"rw"},{"id":"kiu","locale":"kiu","label":"Kirmanjki (kiu)","languageCode":"kiu"},{"id":"tlh","locale":"tlh","label":"Klingon (tlh)","languageCode":"tlh"},{"id":"bkm","locale":"bkm","label":"Kom (bkm)","languageCode":"bkm"},{"id":"kv","locale":"kv","label":"Komi (kv)","languageCode":"kv"},{"id":"koi","locale":"koi","label":"Komi-Permyak (koi)","languageCode":"koi"},{"id":"kg","locale":"kg","label":"Kongo (kg)","languageCode":"kg"},{"id":"kok","locale":"kok","label":"Konkani (kok)","languageCode":"kok"},{"id":"ko","locale":"ko","label":"Korean (ko)","languageCode":"ko"},{"id":"kfo","locale":"kfo","label":"Koro (kfo)","languageCode":"kfo"},{"id":"kos","locale":"kos","label":"Kosraean (kos)","languageCode":"kos"},{"id":"avk","locale":"avk","label":"Kotava (avk)","languageCode":"avk"},{"id":"khq","locale":"khq","label":"Koyra Chiini (khq)","languageCode":"khq"},{"id":"ses","locale":"ses","label":"Koyraboro Senni (ses)","languageCode":"ses"},{"id":"kpe","locale":"kpe","label":"Kpelle (kpe)","languageCode":"kpe"},{"id":"kri","locale":"kri","label":"Krio (kri)","languageCode":"kri"},{"id":"kj","locale":"kj","label":"Kuanyama (kj)","languageCode":"kj"},{"id":"kum","locale":"kum","label":"Kumyk (kum)","languageCode":"kum"},{"id":"ku","locale":"ku","label":"Kurdish (ku)","languageCode":"ku"},{"id":"kru","locale":"kru","label":"Kurukh (kru)","languageCode":"kru"},{"id":"kut","locale":"kut","label":"Kutenai (kut)","languageCode":"kut"},{"id":"nmg","locale":"nmg","label":"Kwasio (nmg)","languageCode":"nmg"},{"id":"ky","locale":"ky","label":"Kyrgyz (ky)","languageCode":"ky"},{"id":"quc","locale":"quc","label":"Kʼicheʼ (quc)","languageCode":"quc"},{"id":"lad","locale":"lad","label":"Ladino (lad)","languageCode":"lad"},{"id":"lah","locale":"lah","label":"Lahnda (lah)","languageCode":"lah"},{"id":"lkt","locale":"lkt","label":"Lakota (lkt)","languageCode":"lkt"},{"id":"lam","locale":"lam","label":"Lamba (lam)","languageCode":"lam"},{"id":"lag","locale":"lag","label":"Langi (lag)","languageCode":"lag"},{"id":"lo","locale":"lo","label":"Lao (lo)","languageCode":"lo"},{"id":"ltg","locale":"ltg","label":"Latgalian (ltg)","languageCode":"ltg"},{"id":"la","locale":"la","label":"Latin (la)","languageCode":"la"},{"id":"lv","locale":"lv","label":"Latvian (lv)","languageCode":"lv"},{"id":"lzz","locale":"lzz","label":"Laz (lzz)","languageCode":"lzz"},{"id":"lez","locale":"lez","label":"Lezghian (lez)","languageCode":"lez"},{"id":"lij","locale":"lij","label":"Ligurian (lij)","languageCode":"lij"},{"id":"li","locale":"li","label":"Limburgish (li)","languageCode":"li"},{"id":"ln","locale":"ln","label":"Lingala (ln)","languageCode":"ln"},{"id":"lfn","locale":"lfn","label":"Lingua Franca Nova (lfn)","languageCode":"lfn"},{"id":"lzh","locale":"lzh","label":"Literary Chinese (lzh)","languageCode":"lzh"},{"id":"lt","locale":"lt","label":"Lithuanian (lt)","languageCode":"lt"},{"id":"liv","locale":"liv","label":"Livonian (liv)","languageCode":"liv"},{"id":"jbo","locale":"jbo","label":"Lojban (jbo)","languageCode":"jbo"},{"id":"lmo","locale":"lmo","label":"Lombard (lmo)","languageCode":"lmo"},{"id":"nds","locale":"nds","label":"Low German (nds)","languageCode":"nds"},{"id":"sli","locale":"sli","label":"Lower Silesian (sli)","languageCode":"sli"},{"id":"dsb","locale":"dsb","label":"Lower Sorbian (dsb)","languageCode":"dsb"},{"id":"loz","locale":"loz","label":"Lozi (loz)","languageCode":"loz"},{"id":"lu","locale":"lu","label":"Luba-Katanga (lu)","languageCode":"lu"},{"id":"lua","locale":"lua","label":"Luba-Lulua (lua)","languageCode":"lua"},{"id":"lui","locale":"lui","label":"Luiseno (lui)","languageCode":"lui"},{"id":"smj","locale":"smj","label":"Lule Sami (smj)","languageCode":"smj"},{"id":"lun","locale":"lun","label":"Lunda (lun)","languageCode":"lun"},{"id":"luo","locale":"luo","label":"Luo (luo)","languageCode":"luo"},{"id":"lb","locale":"lb","label":"Luxembourgish (lb)","languageCode":"lb"},{"id":"luy","locale":"luy","label":"Luyia (luy)","languageCode":"luy"},{"id":"mde","locale":"mde","label":"Maba (mde)","languageCode":"mde"},{"id":"mk","locale":"mk","label":"Macedonian (mk)","languageCode":"mk"},{"id":"jmc","locale":"jmc","label":"Machame (jmc)","languageCode":"jmc"},{"id":"mad","locale":"mad","label":"Madurese (mad)","languageCode":"mad"},{"id":"maf","locale":"maf","label":"Mafa (maf)","languageCode":"maf"},{"id":"mag","locale":"mag","label":"Magahi (mag)","languageCode":"mag"},{"id":"vmf","locale":"vmf","label":"Main-Franconian (vmf)","languageCode":"vmf"},{"id":"mai","locale":"mai","label":"Maithili (mai)","languageCode":"mai"},{"id":"mak","locale":"mak","label":"Makasar (mak)","languageCode":"mak"},{"id":"mgh","locale":"mgh","label":"Makhuwa-Meetto (mgh)","languageCode":"mgh"},{"id":"kde","locale":"kde","label":"Makonde (kde)","languageCode":"kde"},{"id":"mg","locale":"mg","label":"Malagasy (mg)","languageCode":"mg"},{"id":"ms","locale":"ms","label":"Malay (ms)","languageCode":"ms"},{"id":"ml","locale":"ml","label":"Malayalam (ml)","languageCode":"ml"},{"id":"mt","locale":"mt","label":"Maltese (mt)","languageCode":"mt"},{"id":"mnc","locale":"mnc","label":"Manchu (mnc)","languageCode":"mnc"},{"id":"mdr","locale":"mdr","label":"Mandar (mdr)","languageCode":"mdr"},{"id":"man","locale":"man","label":"Mandingo (man)","languageCode":"man"},{"id":"mni","locale":"mni","label":"Manipuri (mni)","languageCode":"mni"},{"id":"gv","locale":"gv","label":"Manx (gv)","languageCode":"gv"},{"id":"mi","locale":"mi","label":"Maori (mi)","languageCode":"mi"},{"id":"arn","locale":"arn","label":"Mapuche (arn)","languageCode":"arn"},{"id":"mr","locale":"mr","label":"Marathi (mr)","languageCode":"mr"},{"id":"chm","locale":"chm","label":"Mari (chm)","languageCode":"chm"},{"id":"mh","locale":"mh","label":"Marshallese (mh)","languageCode":"mh"},{"id":"mwr","locale":"mwr","label":"Marwari (mwr)","languageCode":"mwr"},{"id":"mas","locale":"mas","label":"Masai (mas)","languageCode":"mas"},{"id":"mzn","locale":"mzn","label":"Mazanderani (mzn)","languageCode":"mzn"},{"id":"byv","locale":"byv","label":"Medumba (byv)","languageCode":"byv"},{"id":"men","locale":"men","label":"Mende (men)","languageCode":"men"},{"id":"mwv","locale":"mwv","label":"Mentawai (mwv)","languageCode":"mwv"},{"id":"mer","locale":"mer","label":"Meru (mer)","languageCode":"mer"},{"id":"mgo","locale":"mgo","label":"Metaʼ (mgo)","languageCode":"mgo"},{"id":"mic","locale":"mic","label":"Micmac (mic)","languageCode":"mic"},{"id":"dum","locale":"dum","label":"Middle Dutch (dum)","languageCode":"dum"},{"id":"enm","locale":"enm","label":"Middle English (enm)","languageCode":"enm"},{"id":"frm","locale":"frm","label":"Middle French (frm)","languageCode":"frm"},{"id":"gmh","locale":"gmh","label":"Middle High German (gmh)","languageCode":"gmh"},{"id":"mga","locale":"mga","label":"Middle Irish (mga)","languageCode":"mga"},{"id":"nan","locale":"nan","label":"Min Nan Chinese (nan)","languageCode":"nan"},{"id":"min","locale":"min","label":"Minangkabau (min)","languageCode":"min"},{"id":"xmf","locale":"xmf","label":"Mingrelian (xmf)","languageCode":"xmf"},{"id":"mwl","locale":"mwl","label":"Mirandese (mwl)","languageCode":"mwl"},{"id":"lus","locale":"lus","label":"Mizo (lus)","languageCode":"lus"},{"id":"moh","locale":"moh","label":"Mohawk (moh)","languageCode":"moh"},{"id":"mdf","locale":"mdf","label":"Moksha (mdf)","languageCode":"mdf"},{"id":"lol","locale":"lol","label":"Mongo (lol)","languageCode":"lol"},{"id":"mn","locale":"mn","label":"Mongolian (mn)","languageCode":"mn"},{"id":"mfe","locale":"mfe","label":"Morisyen (mfe)","languageCode":"mfe"},{"id":"ary","locale":"ary","label":"Moroccan Arabic (ary)","languageCode":"ary"},{"id":"mos","locale":"mos","label":"Mossi (mos)","languageCode":"mos"},{"id":"mul","locale":"mul","label":"Multiple Languages (mul)","languageCode":"mul"},{"id":"mua","locale":"mua","label":"Mundang (mua)","languageCode":"mua"},{"id":"ttt","locale":"ttt","label":"Muslim Tat (ttt)","languageCode":"ttt"},{"id":"mye","locale":"mye","label":"Myene (mye)","languageCode":"mye"},{"id":"naq","locale":"naq","label":"Nama (naq)","languageCode":"naq"},{"id":"na","locale":"na","label":"Nauru (na)","languageCode":"na"},{"id":"nv","locale":"nv","label":"Navajo (nv)","languageCode":"nv"},{"id":"ng","locale":"ng","label":"Ndonga (ng)","languageCode":"ng"},{"id":"nap","locale":"nap","label":"Neapolitan (nap)","languageCode":"nap"},{"id":"ne","locale":"ne","label":"Nepali (ne)","languageCode":"ne"},{"id":"new","locale":"new","label":"Newari (new)","languageCode":"new"},{"id":"sba","locale":"sba","label":"Ngambay (sba)","languageCode":"sba"},{"id":"nnh","locale":"nnh","label":"Ngiemboon (nnh)","languageCode":"nnh"},{"id":"jgo","locale":"jgo","label":"Ngomba (jgo)","languageCode":"jgo"},{"id":"yrl","locale":"yrl","label":"Nheengatu (yrl)","languageCode":"yrl"},{"id":"nia","locale":"nia","label":"Nias (nia)","languageCode":"nia"},{"id":"niu","locale":"niu","label":"Niuean (niu)","languageCode":"niu"},{"id":"zxx","locale":"zxx","label":"No linguistic content (zxx)","languageCode":"zxx"},{"id":"nog","locale":"nog","label":"Nogai (nog)","languageCode":"nog"},{"id":"nd","locale":"nd","label":"North Ndebele (nd)","languageCode":"nd"},{"id":"frr","locale":"frr","label":"Northern Frisian (frr)","languageCode":"frr"},{"id":"se","locale":"se","label":"Northern Sami (se)","languageCode":"se"},{"id":"nso","locale":"nso","label":"Northern Sotho (nso)","languageCode":"nso"},{"id":"no","locale":"no","label":"Norwegian (no)","languageCode":"no"},{"id":"nb","locale":"nb","label":"Norwegian Bokmål (nb)","languageCode":"nb"},{"id":"nn","locale":"nn","label":"Norwegian Nynorsk (nn)","languageCode":"nn"},{"id":"nov","locale":"nov","label":"Novial (nov)","languageCode":"nov"},{"id":"nus","locale":"nus","label":"Nuer (nus)","languageCode":"nus"},{"id":"nym","locale":"nym","label":"Nyamwezi (nym)","languageCode":"nym"},{"id":"ny","locale":"ny","label":"Nyanja (ny)","languageCode":"ny"},{"id":"nyn","locale":"nyn","label":"Nyankole (nyn)","languageCode":"nyn"},{"id":"tog","locale":"tog","label":"Nyasa Tonga (tog)","languageCode":"tog"},{"id":"nyo","locale":"nyo","label":"Nyoro (nyo)","languageCode":"nyo"},{"id":"nzi","locale":"nzi","label":"Nzima (nzi)","languageCode":"nzi"},{"id":"nqo","locale":"nqo","label":"NʼKo (nqo)","languageCode":"nqo"},{"id":"oc","locale":"oc","label":"Occitan (oc)","languageCode":"oc"},{"id":"oj","locale":"oj","label":"Ojibwa (oj)","languageCode":"oj"},{"id":"ang","locale":"ang","label":"Old English (ang)","languageCode":"ang"},{"id":"fro","locale":"fro","label":"Old French (fro)","languageCode":"fro"},{"id":"goh","locale":"goh","label":"Old High German (goh)","languageCode":"goh"},{"id":"sga","locale":"sga","label":"Old Irish (sga)","languageCode":"sga"},{"id":"non","locale":"non","label":"Old Norse (non)","languageCode":"non"},{"id":"peo","locale":"peo","label":"Old Persian (peo)","languageCode":"peo"},{"id":"pro","locale":"pro","label":"Old Provençal (pro)","languageCode":"pro"},{"id":"or","locale":"or","label":"Oriya (or)","languageCode":"or"},{"id":"om","locale":"om","label":"Oromo (om)","languageCode":"om"},{"id":"osa","locale":"osa","label":"Osage (osa)","languageCode":"osa"},{"id":"os","locale":"os","label":"Ossetic (os)","languageCode":"os"},{"id":"ota","locale":"ota","label":"Ottoman Turkish (ota)","languageCode":"ota"},{"id":"pal","locale":"pal","label":"Pahlavi (pal)","languageCode":"pal"},{"id":"pfl","locale":"pfl","label":"Palatine German (pfl)","languageCode":"pfl"},{"id":"pau","locale":"pau","label":"Palauan (pau)","languageCode":"pau"},{"id":"pi","locale":"pi","label":"Pali (pi)","languageCode":"pi"},{"id":"pam","locale":"pam","label":"Pampanga (pam)","languageCode":"pam"},{"id":"pag","locale":"pag","label":"Pangasinan (pag)","languageCode":"pag"},{"id":"pap","locale":"pap","label":"Papiamento (pap)","languageCode":"pap"},{"id":"ps","locale":"ps","label":"Pashto (ps)","languageCode":"ps"},{"id":"pdc","locale":"pdc","label":"Pennsylvania German (pdc)","languageCode":"pdc"},{"id":"fa","locale":"fa","label":"Persian (fa)","languageCode":"fa"},{"id":"phn","locale":"phn","label":"Phoenician (phn)","languageCode":"phn"},{"id":"pcd","locale":"pcd","label":"Picard (pcd)","languageCode":"pcd"},{"id":"pms","locale":"pms","label":"Piedmontese (pms)","languageCode":"pms"},{"id":"pdt","locale":"pdt","label":"Plautdietsch (pdt)","languageCode":"pdt"},{"id":"pon","locale":"pon","label":"Pohnpeian (pon)","languageCode":"pon"},{"id":"pl","locale":"pl","label":"Polish (pl)","languageCode":"pl"},{"id":"pnt","locale":"pnt","label":"Pontic (pnt)","languageCode":"pnt"},{"id":"pt","locale":"pt","label":"Portuguese (pt)","languageCode":"pt"},{"id":"prg","locale":"prg","label":"Prussian (prg)","languageCode":"prg"},{"id":"pa","locale":"pa","label":"Punjabi (pa)","languageCode":"pa"},{"id":"qu","locale":"qu","label":"Quechua (qu)","languageCode":"qu"},{"id":"raj","locale":"raj","label":"Rajasthani (raj)","languageCode":"raj"},{"id":"rap","locale":"rap","label":"Rapanui (rap)","languageCode":"rap"},{"id":"rar","locale":"rar","label":"Rarotongan (rar)","languageCode":"rar"},{"id":"rif","locale":"rif","label":"Riffian (rif)","languageCode":"rif"},{"id":"rgn","locale":"rgn","label":"Romagnol (rgn)","languageCode":"rgn"},{"id":"ro","locale":"ro","label":"Romanian (ro)","languageCode":"ro"},{"id":"rm","locale":"rm","label":"Romansh (rm)","languageCode":"rm"},{"id":"rom","locale":"rom","label":"Romany (rom)","languageCode":"rom"},{"id":"rof","locale":"rof","label":"Rombo (rof)","languageCode":"rof"},{"id":"rtm","locale":"rtm","label":"Rotuman (rtm)","languageCode":"rtm"},{"id":"rug","locale":"rug","label":"Roviana (rug)","languageCode":"rug"},{"id":"rn","locale":"rn","label":"Rundi (rn)","languageCode":"rn"},{"id":"ru","locale":"ru","label":"Russian (ru)","languageCode":"ru"},{"id":"rue","locale":"rue","label":"Rusyn (rue)","languageCode":"rue"},{"id":"rwk","locale":"rwk","label":"Rwa (rwk)","languageCode":"rwk"},{"id":"ssy","locale":"ssy","label":"Saho (ssy)","languageCode":"ssy"},{"id":"sah","locale":"sah","label":"Sakha (sah)","languageCode":"sah"},{"id":"sam","locale":"sam","label":"Samaritan Aramaic (sam)","languageCode":"sam"},{"id":"saq","locale":"saq","label":"Samburu (saq)","languageCode":"saq"},{"id":"sm","locale":"sm","label":"Samoan (sm)","languageCode":"sm"},{"id":"sgs","locale":"sgs","label":"Samogitian (sgs)","languageCode":"sgs"},{"id":"sad","locale":"sad","label":"Sandawe (sad)","languageCode":"sad"},{"id":"sg","locale":"sg","label":"Sango (sg)","languageCode":"sg"},{"id":"sbp","locale":"sbp","label":"Sangu (sbp)","languageCode":"sbp"},{"id":"sa","locale":"sa","label":"Sanskrit (sa)","languageCode":"sa"},{"id":"sat","locale":"sat","label":"Santali (sat)","languageCode":"sat"},{"id":"sc","locale":"sc","label":"Sardinian (sc)","languageCode":"sc"},{"id":"sas","locale":"sas","label":"Sasak (sas)","languageCode":"sas"},{"id":"sdc","locale":"sdc","label":"Sassarese Sardinian (sdc)","languageCode":"sdc"},{"id":"stq","locale":"stq","label":"Saterland Frisian (stq)","languageCode":"stq"},{"id":"saz","locale":"saz","label":"Saurashtra (saz)","languageCode":"saz"},{"id":"sco","locale":"sco","label":"Scots (sco)","languageCode":"sco"},{"id":"gd","locale":"gd","label":"Scottish Gaelic (gd)","languageCode":"gd"},{"id":"sly","locale":"sly","label":"Selayar (sly)","languageCode":"sly"},{"id":"sel","locale":"sel","label":"Selkup (sel)","languageCode":"sel"},{"id":"seh","locale":"seh","label":"Sena (seh)","languageCode":"seh"},{"id":"see","locale":"see","label":"Seneca (see)","languageCode":"see"},{"id":"sr","locale":"sr","label":"Serbian (sr)","languageCode":"sr"},{"id":"sh","locale":"sh","label":"Serbo-Croatian (sh)","languageCode":"sh"},{"id":"srr","locale":"srr","label":"Serer (srr)","languageCode":"srr"},{"id":"sei","locale":"sei","label":"Seri (sei)","languageCode":"sei"},{"id":"ksb","locale":"ksb","label":"Shambala (ksb)","languageCode":"ksb"},{"id":"shn","locale":"shn","label":"Shan (shn)","languageCode":"shn"},{"id":"sn","locale":"sn","label":"Shona (sn)","languageCode":"sn"},{"id":"ii","locale":"ii","label":"Sichuan Yi (ii)","languageCode":"ii"},{"id":"scn","locale":"scn","label":"Sicilian (scn)","languageCode":"scn"},{"id":"sid","locale":"sid","label":"Sidamo (sid)","languageCode":"sid"},{"id":"bla","locale":"bla","label":"Siksika (bla)","languageCode":"bla"},{"id":"szl","locale":"szl","label":"Silesian (szl)","languageCode":"szl"},{"id":"sd","locale":"sd","label":"Sindhi (sd)","languageCode":"sd"},{"id":"si","locale":"si","label":"Sinhala (si)","languageCode":"si"},{"id":"sms","locale":"sms","label":"Skolt Sami (sms)","languageCode":"sms"},{"id":"den","locale":"den","label":"Slave (den)","languageCode":"den"},{"id":"sk","locale":"sk","label":"Slovak (sk)","languageCode":"sk"},{"id":"sl","locale":"sl","label":"Slovenian (sl)","languageCode":"sl"},{"id":"xog","locale":"xog","label":"Soga (xog)","languageCode":"xog"},{"id":"sog","locale":"sog","label":"Sogdien (sog)","languageCode":"sog"},{"id":"so","locale":"so","label":"Somali (so)","languageCode":"so"},{"id":"snk","locale":"snk","label":"Soninke (snk)","languageCode":"snk"},{"id":"azb","locale":"azb","label":"South Azerbaijani (azb)","languageCode":"azb"},{"id":"nr","locale":"nr","label":"South Ndebele (nr)","languageCode":"nr"},{"id":"alt","locale":"alt","label":"Southern Altai (alt)","languageCode":"alt"},{"id":"sma","locale":"sma","label":"Southern Sami (sma)","languageCode":"sma"},{"id":"st","locale":"st","label":"Southern Sotho (st)","languageCode":"st"},{"id":"es","locale":"es","label":"Spanish (es)","languageCode":"es"},{"id":"srn","locale":"srn","label":"Sranan Tongo (srn)","languageCode":"srn"},{"id":"zgh","locale":"zgh","label":"Standard Moroccan Tamazight (zgh)","languageCode":"zgh"},{"id":"suk","locale":"suk","label":"Sukuma (suk)","languageCode":"suk"},{"id":"sux","locale":"sux","label":"Sumerian (sux)","languageCode":"sux"},{"id":"su","locale":"su","label":"Sundanese (su)","languageCode":"su"},{"id":"sus","locale":"sus","label":"Susu (sus)","languageCode":"sus"},{"id":"sw","locale":"sw","label":"Swahili (sw)","languageCode":"sw"},{"id":"ss","locale":"ss","label":"Swati (ss)","languageCode":"ss"},{"id":"sv","locale":"sv","label":"Swedish (sv)","languageCode":"sv"},{"id":"gsw","locale":"gsw","label":"Swiss German (gsw)","languageCode":"gsw"},{"id":"syr","locale":"syr","label":"Syriac (syr)","languageCode":"syr"},{"id":"shi","locale":"shi","label":"Tachelhit (shi)","languageCode":"shi"},{"id":"tl","locale":"tl","label":"Tagalog (tl)","languageCode":"tl"},{"id":"ty","locale":"ty","label":"Tahitian (ty)","languageCode":"ty"},{"id":"dav","locale":"dav","label":"Taita (dav)","languageCode":"dav"},{"id":"tg","locale":"tg","label":"Tajik (tg)","languageCode":"tg"},{"id":"tly","locale":"tly","label":"Talysh (tly)","languageCode":"tly"},{"id":"tmh","locale":"tmh","label":"Tamashek (tmh)","languageCode":"tmh"},{"id":"ta","locale":"ta","label":"Tamil (ta)","languageCode":"ta"},{"id":"trv","locale":"trv","label":"Taroko (trv)","languageCode":"trv"},{"id":"twq","locale":"twq","label":"Tasawaq (twq)","languageCode":"twq"},{"id":"tt","locale":"tt","label":"Tatar (tt)","languageCode":"tt"},{"id":"te","locale":"te","label":"Telugu (te)","languageCode":"te"},{"id":"ter","locale":"ter","label":"Tereno (ter)","languageCode":"ter"},{"id":"teo","locale":"teo","label":"Teso (teo)","languageCode":"teo"},{"id":"tet","locale":"tet","label":"Tetum (tet)","languageCode":"tet"},{"id":"th","locale":"th","label":"Thai (th)","languageCode":"th"},{"id":"bo","locale":"bo","label":"Tibetan (bo)","languageCode":"bo"},{"id":"tig","locale":"tig","label":"Tigre (tig)","languageCode":"tig"},{"id":"ti","locale":"ti","label":"Tigrinya (ti)","languageCode":"ti"},{"id":"tem","locale":"tem","label":"Timne (tem)","languageCode":"tem"},{"id":"tiv","locale":"tiv","label":"Tiv (tiv)","languageCode":"tiv"},{"id":"tli","locale":"tli","label":"Tlingit (tli)","languageCode":"tli"},{"id":"tpi","locale":"tpi","label":"Tok Pisin (tpi)","languageCode":"tpi"},{"id":"tkl","locale":"tkl","label":"Tokelau (tkl)","languageCode":"tkl"},{"id":"to","locale":"to","label":"Tongan (to)","languageCode":"to"},{"id":"fit","locale":"fit","label":"Tornedalen Finnish (fit)","languageCode":"fit"},{"id":"tkr","locale":"tkr","label":"Tsakhur (tkr)","languageCode":"tkr"},{"id":"tsd","locale":"tsd","label":"Tsakonian (tsd)","languageCode":"tsd"},{"id":"tsi","locale":"tsi","label":"Tsimshian (tsi)","languageCode":"tsi"},{"id":"ts","locale":"ts","label":"Tsonga (ts)","languageCode":"ts"},{"id":"tn","locale":"tn","label":"Tswana (tn)","languageCode":"tn"},{"id":"tcy","locale":"tcy","label":"Tulu (tcy)","languageCode":"tcy"},{"id":"tum","locale":"tum","label":"Tumbuka (tum)","languageCode":"tum"},{"id":"aeb","locale":"aeb","label":"Tunisian Arabic (aeb)","languageCode":"aeb"},{"id":"tr","locale":"tr","label":"Turkish (tr)","languageCode":"tr"},{"id":"tk","locale":"tk","label":"Turkmen (tk)","languageCode":"tk"},{"id":"tru","locale":"tru","label":"Turoyo (tru)","languageCode":"tru"},{"id":"tvl","locale":"tvl","label":"Tuvalu (tvl)","languageCode":"tvl"},{"id":"tyv","locale":"tyv","label":"Tuvinian (tyv)","languageCode":"tyv"},{"id":"tw","locale":"tw","label":"Twi (tw)","languageCode":"tw"},{"id":"kcg","locale":"kcg","label":"Tyap (kcg)","languageCode":"kcg"},{"id":"udm","locale":"udm","label":"Udmurt (udm)","languageCode":"udm"},{"id":"uga","locale":"uga","label":"Ugaritic (uga)","languageCode":"uga"},{"id":"uk","locale":"uk","label":"Ukrainian (uk)","languageCode":"uk"},{"id":"umb","locale":"umb","label":"Umbundu (umb)","languageCode":"umb"},{"id":"und","locale":"und","label":"Unknown Language (und)","languageCode":"und"},{"id":"hsb","locale":"hsb","label":"Upper Sorbian (hsb)","languageCode":"hsb"},{"id":"ur","locale":"ur","label":"Urdu (ur)","languageCode":"ur"},{"id":"ug","locale":"ug","label":"Uyghur (ug)","languageCode":"ug"},{"id":"uz","locale":"uz","label":"Uzbek (uz)","languageCode":"uz"},{"id":"vai","locale":"vai","label":"Vai (vai)","languageCode":"vai"},{"id":"ve","locale":"ve","label":"Venda (ve)","languageCode":"ve"},{"id":"vec","locale":"vec","label":"Venetian (vec)","languageCode":"vec"},{"id":"vep","locale":"vep","label":"Veps (vep)","languageCode":"vep"},{"id":"vi","locale":"vi","label":"Vietnamese (vi)","languageCode":"vi"},{"id":"vo","locale":"vo","label":"Volapük (vo)","languageCode":"vo"},{"id":"vro","locale":"vro","label":"Võro (vro)","languageCode":"vro"},{"id":"vot","locale":"vot","label":"Votic (vot)","languageCode":"vot"},{"id":"vun","locale":"vun","label":"Vunjo (vun)","languageCode":"vun"},{"id":"wa","locale":"wa","label":"Walloon (wa)","languageCode":"wa"},{"id":"wae","locale":"wae","label":"Walser (wae)","languageCode":"wae"},{"id":"war","locale":"war","label":"Waray (war)","languageCode":"war"},{"id":"wbp","locale":"wbp","label":"Warlpiri (wbp)","languageCode":"wbp"},{"id":"was","locale":"was","label":"Washo (was)","languageCode":"was"},{"id":"guc","locale":"guc","label":"Wayuu (guc)","languageCode":"guc"},{"id":"cy","locale":"cy","label":"Welsh (cy)","languageCode":"cy"},{"id":"vls","locale":"vls","label":"West Flemish (vls)","languageCode":"vls"},{"id":"fy","locale":"fy","label":"Western Frisian (fy)","languageCode":"fy"},{"id":"mrj","locale":"mrj","label":"Western Mari (mrj)","languageCode":"mrj"},{"id":"wal","locale":"wal","label":"Wolaytta (wal)","languageCode":"wal"},{"id":"wo","locale":"wo","label":"Wolof (wo)","languageCode":"wo"},{"id":"wuu","locale":"wuu","label":"Wu Chinese (wuu)","languageCode":"wuu"},{"id":"xh","locale":"xh","label":"Xhosa (xh)","languageCode":"xh"},{"id":"hsn","locale":"hsn","label":"Xiang Chinese (hsn)","languageCode":"hsn"},{"id":"yav","locale":"yav","label":"Yangben (yav)","languageCode":"yav"},{"id":"yao","locale":"yao","label":"Yao (yao)","languageCode":"yao"},{"id":"yap","locale":"yap","label":"Yapese (yap)","languageCode":"yap"},{"id":"ybb","locale":"ybb","label":"Yemba (ybb)","languageCode":"ybb"},{"id":"yi","locale":"yi","label":"Yiddish (yi)","languageCode":"yi"},{"id":"yo","locale":"yo","label":"Yoruba (yo)","languageCode":"yo"},{"id":"zap","locale":"zap","label":"Zapotec (zap)","languageCode":"zap"},{"id":"dje","locale":"dje","label":"Zarma (dje)","languageCode":"dje"},{"id":"zza","locale":"zza","label":"Zaza (zza)","languageCode":"zza"},{"id":"zea","locale":"zea","label":"Zeelandic (zea)","languageCode":"zea"},{"id":"zen","locale":"zen","label":"Zenaga (zen)","languageCode":"zen"},{"id":"za","locale":"za","label":"Zhuang (za)","languageCode":"za"},{"id":"gbz","locale":"gbz","label":"Zoroastrian Dari (gbz)","languageCode":"gbz"},{"id":"zu","locale":"zu","label":"Zulu (zu)","languageCode":"zu"},{"id":"zun","locale":"zun","label":"Zuni (zun)","languageCode":"zun"},{"id":"en_US","locale":"en_US","label":"English (United States)","languageCode":"en"},{"id":"en_GB","locale":"en_GB","label":"English (United Kingdom)","languageCode":"en"},{"id":"en_CA","locale":"en_CA","label":"English (Canada)","languageCode":"en"},{"id":"en_AU","locale":"en_AU","label":"English (Australia)","languageCode":"en"},{"id":"en_IN","locale":"en_IN","label":"English (India)","languageCode":"en"},{"id":"en_IE","locale":"en_IE","label":"English (Ireland)","languageCode":"en"},{"id":"en_NZ","locale":"en_NZ","label":"English (New Zealand)","languageCode":"en"},{"id":"en_ZA","locale":"en_ZA","label":"English (South Africa)","languageCode":"en"},{"id":"de_DE","locale":"de_DE","label":"German (Germany)","languageCode":"de"},{"id":"de_AT","locale":"de_AT","label":"German (Austria)","languageCode":"de"},{"id":"de_CH","locale":"de_CH","label":"German (Switzerland)","languageCode":"de"},{"id":"fr_FR","locale":"fr_FR","label":"French (France)","languageCode":"fr"},{"id":"fr_CA","locale":"fr_CA","label":"French (Canada)","languageCode":"fr"},{"id":"fr_BE","locale":"fr_BE","label":"French (Belgium)","languageCode":"fr"},{"id":"fr_CH","locale":"fr_CH","label":"French (Switzerland)","languageCode":"fr"},{"id":"es_ES","locale":"es_ES","label":"Spanish (Spain)","languageCode":"es"},{"id":"es_MX","locale":"es_MX","label":"Spanish (Mexico)","languageCode":"es"},{"id":"es_AR","locale":"es_AR","label":"Spanish (Argentina)","languageCode":"es"},{"id":"es_CO","locale":"es_CO","label":"Spanish (Colombia)","languageCode":"es"},{"id":"es_CL","locale":"es_CL","label":"Spanish (Chile)","languageCode":"es"},{"id":"pt_BR","locale":"pt_BR","label":"Portuguese (Brazil)","languageCode":"pt"},{"id":"pt_PT","locale":"pt_PT","label":"Portuguese (Portugal)","languageCode":"pt"},{"id":"zh_CN","locale":"zh_CN","label":"Chinese (China)","languageCode":"zh"},{"id":"zh_TW","locale":"zh_TW","label":"Chinese (Taiwan)","languageCode":"zh"},{"id":"zh_HK","locale":"zh_HK","label":"Chinese (Hong Kong)","languageCode":"zh"},{"id":"zh_SG","locale":"zh_SG","label":"Chinese (Singapore)","languageCode":"zh"},{"id":"ar_SA","locale":"ar_SA","label":"Arabic (Saudi Arabia)","languageCode":"ar"},{"id":"ar_AE","locale":"ar_AE","label":"Arabic (United Arab Emirates)","languageCode":"ar"},{"id":"ar_EG","locale":"ar_EG","label":"Arabic (Egypt)","languageCode":"ar"},{"id":"ru_RU","locale":"ru_RU","label":"Russian (Russia)","languageCode":"ru"},{"id":"ru_UA","locale":"ru_UA","label":"Russian (Ukraine)","languageCode":"ru"},{"id":"ru_BY","locale":"ru_BY","label":"Russian (Belarus)","languageCode":"ru"},{"id":"ja_JP","locale":"ja_JP","label":"Japanese (Japan)","languageCode":"ja"},{"id":"ko_KR","locale":"ko_KR","label":"Korean (South Korea)","languageCode":"ko"},{"id":"he_IL","locale":"he_IL","label":"Hebrew (Israel)","languageCode":"he"},{"id":"ka_GE","locale":"ka_GE","label":"Georgian (Georgia)","languageCode":"ka"},{"id":"uk_UA","locale":"uk_UA","label":"Ukrainian (Ukraine)","languageCode":"uk"},{"id":"it_IT","locale":"it_IT","label":"Italian (Italy)","languageCode":"it"},{"id":"it_CH","locale":"it_CH","label":"Italian (Switzerland)","languageCode":"it"},{"id":"nl_NL","locale":"nl_NL","label":"Dutch (Netherlands)","languageCode":"nl"},{"id":"nl_BE","locale":"nl_BE","label":"Dutch (Belgium)","languageCode":"nl"},{"id":"hi_IN","locale":"hi_IN","label":"Hindi (India)","languageCode":"hi"},{"id":"bn_BD","locale":"bn_BD","label":"Bengali (Bangladesh)","languageCode":"bn"},{"id":"bn_IN","locale":"bn_IN","label":"Bengali (India)","languageCode":"bn"},{"id":"ur_PK","locale":"ur_PK","label":"Urdu (Pakistan)","languageCode":"ur"},{"id":"ur_IN","locale":"ur_IN","label":"Urdu (India)","languageCode":"ur"},{"id":"fa_IR","locale":"fa_IR","label":"Persian (Iran)","languageCode":"fa"},{"id":"tr_TR","locale":"tr_TR","label":"Turkish (Turkey)","languageCode":"tr"},{"id":"th_TH","locale":"th_TH","label":"Thai (Thailand)","languageCode":"th"},{"id":"vi_VN","locale":"vi_VN","label":"Vietnamese (Vietnam)","languageCode":"vi"},{"id":"id_ID","locale":"id_ID","label":"Indonesian (Indonesia)","languageCode":"id"},{"id":"ms_MY","locale":"ms_MY","label":"Malay (Malaysia)","languageCode":"ms"},{"id":"ms_SG","locale":"ms_SG","label":"Malay (Singapore)","languageCode":"ms"},{"id":"pl_PL","locale":"pl_PL","label":"Polish (Poland)","languageCode":"pl"},{"id":"sv_SE","locale":"sv_SE","label":"Swedish (Sweden)","languageCode":"sv"},{"id":"fi_FI","locale":"fi_FI","label":"Finnish (Finland)","languageCode":"fi"},{"id":"da_DK","locale":"da_DK","label":"Danish (Denmark)","languageCode":"da"},{"id":"no_NO","locale":"no_NO","label":"Norwegian (Norway)","languageCode":"no"},{"id":"cs_CZ","locale":"cs_CZ","label":"Czech (Czechia)","languageCode":"cs"},{"id":"el_GR","locale":"el_GR","label":"Greek (Greece)","languageCode":"el"}];
const COUNTRY_BY_CODE=new Map(COUNTRY_CATALOG.map(item=>[item.code,item]));
const LANGUAGE_BY_CODE=new Map(LANGUAGE_CATALOG.map(item=>[item.code,item]));
const getAgentLanguage=id=>LANGUAGE_BY_CODE.get(id)||LANGUAGE_BY_CODE.get('en');
const getCountry=id=>COUNTRY_BY_CODE.get(id)||COUNTRY_BY_CODE.get('US');
const getLocale=id=>LOCALE_CATALOG.find(item=>item.id===id)||LOCALE_CATALOG.find(item=>item.id==='en_US')||LOCALE_CATALOG.find(item=>item.id==='en');
const LEGACY_COUNTRY_BY_LANGUAGE={'en-US':'US','en-GB':'GB','de-DE':'DE','fr-FR':'FR','ru-RU':'RU','ka-GE':'GE','he-IL':'IL','uk-UA':'UA','es-ES':'ES','es-MX':'MX','ar-AE':'AE','tr-TR':'TR','pl-PL':'PL','it-IT':'IT','pt-BR':'BR','ja-JP':'JP','ko-KR':'KR','zh-CN':'CN'};
const LEGACY_LANGUAGE_CODES={'en-US':'en','en-GB':'en','de-DE':'de','fr-FR':'fr','ru-RU':'ru','ka-GE':'ka','he-IL':'he','uk-UA':'uk','es-ES':'es','es-MX':'es','ar-AE':'ar','tr-TR':'tr','pl-PL':'pl','it-IT':'it','pt-BR':'pt','ja-JP':'ja','ko-KR':'ko','zh-CN':'zh'};
const LEGACY_LOCALES={'en_US':'en_US','en_GB':'en_GB','de_DE':'de_DE','fr_FR':'fr_FR','ru_RU':'ru_RU','ka_GE':'ka_GE','he_IL':'he_IL','uk_UA':'uk_UA','es_ES':'es_ES','es_MX':'es_MX','ar_AE':'ar_AE','tr_TR':'tr_TR','pl_PL':'pl_PL','it_IT':'it_IT','pt_BR':'pt_BR','ja_JP':'ja_JP','ko_KR':'ko_KR','zh_CN':'zh_CN'};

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
  if(!menu||!trigger||!native)return;menu.replaceChildren();native.replaceChildren();
  for(const item of LANGUAGE_CATALOG){const option=document.createElement('option');option.value=item.code;option.textContent=item.name+' · '+item.code;native.append(option);const button=document.createElement('button');button.type='button';button.className='device-picker-option';button.setAttribute('role','option');button.dataset.value=item.code;button.textContent=item.name+' · '+item.code;button.addEventListener('click',()=>{native.value=item.code;updateAgentLanguagePicker(item.code);trigger.setAttribute('aria-expanded','false');menu.hidden=true;});menu.append(button);}
  trigger.addEventListener('click',()=>{const open=trigger.getAttribute('aria-expanded')==='true';trigger.setAttribute('aria-expanded',String(!open));menu.hidden=open;if(!open)menu.scrollTop=0;});
  document.addEventListener('click',e=>{if(!e.target.closest('#agentLanguagePicker')){trigger.setAttribute('aria-expanded','false');menu.hidden=true;}});
}
function updateAgentLanguagePicker(id){
  const native=$('#agentLanguage'),value=$('#agentLanguageValue'),menu=$('#agentLanguageMenu');if(!native||!value||!menu)return;const selected=getAgentLanguage(id);native.value=selected.code;value.textContent=selected.name;
  menu.querySelectorAll('.device-picker-option').forEach(el=>{const active=el.dataset.value===native.value;el.classList.toggle('selected',active);el.setAttribute('aria-selected',String(active));});
}
function renderCountryPicker(){
  const menu=$('#countryMenu'),trigger=$('#countryTrigger'),native=$('#country');if(!menu||!trigger||!native)return;menu.replaceChildren();native.replaceChildren();
  const groups=new Map();for(const item of COUNTRY_CATALOG){if(!groups.has(item.region))groups.set(item.region,[]);groups.get(item.region).push(item);}
  for(const [region,items] of groups){const group=document.createElement('optgroup');group.label=region;native.append(group);const heading=document.createElement('div');heading.className='device-picker-group';heading.textContent=region;menu.append(heading);
    for(const item of items){const label=(item.flag?item.flag+' ':'')+item.name;const option=document.createElement('option');option.value=item.code;option.textContent=label;group.append(option);const button=document.createElement('button');button.type='button';button.className='device-picker-option';button.setAttribute('role','option');button.dataset.value=item.code;button.textContent=label;button.addEventListener('click',()=>{native.value=item.code;updateCountryPicker(item.code);trigger.setAttribute('aria-expanded','false');menu.hidden=true;});menu.append(button);}
  }
  trigger.addEventListener('click',()=>{const open=trigger.getAttribute('aria-expanded')==='true';trigger.setAttribute('aria-expanded',String(!open));menu.hidden=open;if(!open)menu.scrollTop=0;});
  document.addEventListener('click',e=>{if(!e.target.closest('#countryPicker')){trigger.setAttribute('aria-expanded','false');menu.hidden=true;}});
}
function updateCountryPicker(id){
  const native=$('#country'),value=$('#countryValue'),menu=$('#countryMenu');if(!native||!value||!menu)return;const selected=getCountry(id);native.value=selected.code;value.textContent=(selected.flag?selected.flag+' ':'')+selected.name;
  menu.querySelectorAll('.device-picker-option').forEach(el=>{const active=el.dataset.value===native.value;el.classList.toggle('selected',active);el.setAttribute('aria-selected',String(active));});
  const info=$('#countryEnvironment');if(info)info.textContent=selected.timezone+' · '+selected.lat.toFixed(3)+', '+selected.lon.toFixed(3);
}
function renderLocalePicker(){
  const menu=$('#localeMenu'),trigger=$('#localeTrigger'),native=$('#locale');if(!menu||!trigger||!native)return;menu.replaceChildren();native.replaceChildren();
  for(const item of LOCALE_CATALOG){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;native.append(option);const button=document.createElement('button');button.type='button';button.className='device-picker-option';button.setAttribute('role','option');button.dataset.value=item.id;button.textContent=item.label;button.addEventListener('click',()=>{native.value=item.id;updateLocalePicker(item.id);trigger.setAttribute('aria-expanded','false');menu.hidden=true;});menu.append(button);}
  trigger.addEventListener('click',()=>{const open=trigger.getAttribute('aria-expanded')==='true';trigger.setAttribute('aria-expanded',String(!open));menu.hidden=open;if(!open)menu.scrollTop=0;});
  document.addEventListener('click',e=>{if(!e.target.closest('#localePicker')){trigger.setAttribute('aria-expanded','false');menu.hidden=true;}});
}
function updateLocalePicker(id){
  const native=$('#locale'),value=$('#localeValue'),menu=$('#localeMenu');if(!native||!value||!menu)return;const selected=getLocale(id);native.value=selected.id;value.textContent=selected.label;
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
    updateBrowserCompatibility();renderBrowserVersions(saved?.version||null);
    const languageId=saved?.languageCode||LEGACY_LANGUAGE_CODES[saved?.languageId]||'en';
    const countryId=saved?.countryCode||LEGACY_COUNTRY_BY_LANGUAGE[saved?.languageId]||'US';
    const legacyLocale=LEGACY_LOCALES[saved?.locale]||saved?.localeId||'en_US';
    updateAgentLanguagePicker(languageId);updateCountryPicker(countryId);updateLocalePicker(legacyLocale);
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
    const agentLanguage=getAgentLanguage($('#agentLanguage')?.value||'en'),country=getCountry($('#country')?.value||'US'),locale=getLocale($('#locale')?.value||'en_US');
    const acceptLanguage=agentLanguage.code==='en'?'en-US,en;q=0.9':agentLanguage.code+',en;q=0.7';
    const profile={...device,browser,version,engineVersion:selectedVersion.engineVersion,acceptLanguage,languageCode:agentLanguage.code,languageName:agentLanguage.name,locale:locale.locale,localeId:locale.id,countryCode:country.code,countryName:country.name,timezone:country.timezone,geo:{latitude:country.lat,longitude:country.lon,accuracy:1800},name:device.name+' · '+(mobile?(browser==='safari'?'Safari':'Chrome'):DESKTOP_BROWSERS[browser].name+' '+version)+' · '+country.code+' · '+agentLanguage.code};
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
    $('#desktopProfile').value='win11';$('#browserProfile').value='chrome';renderBrowserVersions();window.updateDevicePicker?.();updateBrowserCompatibility();updateAgentLanguagePicker('en');updateCountryPicker('US');updateLocalePicker('en_US');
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
    renderDevicePicker();renderAgentLanguagePicker();renderCountryPicker();renderLocalePicker();await refreshDeviceProfileUI();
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

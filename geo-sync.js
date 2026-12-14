'use strict';
(() => {
 const KEY='geoSyncSettings',RUNTIME_KEY='geoSyncRuntimeStatus',ACTIVE_KEY='geoSyncActiveProxy',defaults={enabled:false,country:'Germany',mode:'automatic'};
 const list=globalThis.AutoMateGeoCountryList||[],countries=Object.fromEntries(list.map(c=>[c.name,{label:c.name,code:c.code}]));
 if(!Object.keys(countries).length)Object.assign(countries,globalThis.AutoMateGeoCountries||{});
 const $=id=>document.getElementById(id),pane=$('geoSyncPane'),tab=$('geoSyncTab');
 if(!pane||!tab||!chrome?.storage?.local)return;
 let settings={...defaults},connectPromise=null;
 function text(id,value){const el=$(id);if(el)el.textContent=value;}
 function renderCountries(){
  const select=$('geoLocationCountry');if(!select)return;
  if(!select.options.length)select.replaceChildren(...Object.entries(countries).map(([v,d])=>{const o=document.createElement('option');o.value=d.code;o.textContent=d.label;return o;}));
  if(!countries[settings.country])settings.country=defaults.country;
  const c=Object.values(countries).find(x=>x.label===settings.country);if(c)select.value=c.code;
 }
 function status(message,details=''){text('geoConnectionStatus',message);text('geoConnectionDetails',details);}
 function renderRuntimeState(value){
  if(!value||!['Connected','Checking','Reconnecting','Disconnected'].includes(value.status))return;
  status(value.status,value.details||'');
 }
 async function request(type){const r=await chrome.runtime.sendMessage({type});if(!r)throw Error('Geo Sync engine did not respond.');if(r.error)throw Error(r.error);return r;}
 function showResult(r){
  const sources=r.sources||[],ok=sources.filter(s=>s.ok);let details='';
  if(r.record)details='Exit IP: '+r.record.ip+' · '+r.record.countryCode+' · '+r.record.proxy.scheme.toUpperCase();
  else if(sources.length){details='Sources responding: '+ok.length+'/'+sources.length+' · Candidates available: '+(r.candidateCount??'—')+' · Tested: '+(r.checked||0);
   if(!ok.length)details+='\n'+sources.map(s=>s.source+': '+(s.error||'No data')).join(' · ');
   else if(!(r.candidateCount>0))details+='\n'+ok.map(s=>s.source+': '+(s.count||0)).join(' · ');
  }
  if(r.ok&&r.record)status('Connected',details||r.status||'Proxy connected.');
  else if(r.prepared)status('Checking',r.status||'A verified proxy is waiting for confirmation.');
  else status('Disconnected',r.status||'Proxy search finished.');
 }
 async function connect(){
  if(connectPromise)return connectPromise;
  connectPromise=(async()=>{
   const button=$('geoFindConnect');button.disabled=true;settings.enabled=true;settings.mode='automatic';
   await chrome.storage.local.set({[KEY]:settings});
   status('Checking','Searching proxy sources and verifying the exit country.');
   try{showResult(await request('GEO_SYNC_APPLY'));}catch(e){status('Disconnected','Connection failed: '+e.message);}
   finally{button.disabled=false;connectPromise=null;}
  })();return connectPromise;
 }
 async function restore(){
  const button=$('geoRestoreProxy');button.disabled=true;
  try{showResult(await request('GEO_SYNC_RESTORE'));}
  catch(e){
   if(e.message.includes('active proxy but no valid original snapshot')){
    const accepted=confirm('The original proxy snapshot is missing.\n\nAutoMate can clear only its own proxy override and return Chromium to the underlying proxy configuration. This cannot reconstruct a custom route that existed only in a removed extension setting. Continue with recovery?');
    if(accepted){try{showResult(await request('GEO_SYNC_RECOVER'));}catch(x){status('Recovery could not be completed: '+x.message);}}
    else status('Recovery cancelled. Browser proxy settings were left unchanged.');
   }else status('Could not restore proxy: '+e.message);
  }finally{button.disabled=false;}
 }
 function render(){renderCountries();text('geoSaveStatus','Saved automatically in this browser profile');}
 function setView(open){pane.hidden=!open;tab.classList.toggle('active',open);tab.setAttribute('aria-selected',String(open));document.querySelectorAll('[data-mode]').forEach(x=>{if(open)x.classList.remove('active');x.setAttribute('aria-selected',String(!open&&x.classList.contains('active')));});}
 $('geoFindConnect').addEventListener('click',connect);$('geoRestoreProxy').addEventListener('click',restore);
 tab.addEventListener('click',()=>setView(pane.hidden));document.querySelectorAll('[data-mode]').forEach(x=>x.addEventListener('click',()=>setView(false)));
 $('geoLocationCountry').addEventListener('change',async e=>{const c=Object.values(countries).find(x=>x.code===e.target.value);if(!c)return;settings.country=c.label;await chrome.storage.local.set({[KEY]:settings});render();if(settings.enabled)await connect();});
 chrome.storage.onChanged.addListener((c,a)=>{
  if(a!=='local')return;
  if(c[KEY]?.newValue){settings={...defaults,...c[KEY].newValue};render();}
  if(c[RUNTIME_KEY]?.newValue)renderRuntimeState(c[RUNTIME_KEY].newValue);
 });
 (async()=>{try{const saved=await chrome.storage.local.get([KEY,'geoSyncLocation',RUNTIME_KEY,ACTIVE_KEY]);settings={...defaults,...(saved[KEY]||{})};if(saved.geoSyncLocation?.country&&countries[saved.geoSyncLocation.country])settings.country=saved.geoSyncLocation.country;if(!countries[settings.country])settings.country=defaults.country;settings.mode='automatic';render();
  if(saved[RUNTIME_KEY])renderRuntimeState(saved[RUNTIME_KEY]);
  else if(saved[ACTIVE_KEY])status('Checking','A saved proxy was found. Waiting for its live health check.');
 }catch(e){text('geoSaveStatus','Could not load Location settings: '+e.message);}})();
})();
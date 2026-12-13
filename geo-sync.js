'use strict';
(() => {
  const KEY = 'geoSyncSettings';
  const defaults = { enabled: false, country: 'Germany', city: 'Frankfurt', mode: 'strict' };
  const countries = Object.fromEntries([
    ["Germany","DE","Berlin|Frankfurt|Munich|Hamburg|Düsseldorf|Cologne|Stuttgart|Leipzig"],
    ["Georgia","GE","Tbilisi|Batumi|Kutaisi"],
    ["United Kingdom","GB","London|Manchester|Birmingham|Edinburgh|Glasgow|Liverpool|Bristol|Leeds"],
    ["United States","US","New York|Los Angeles|Chicago|Miami|Seattle|San Francisco|Washington|Dallas|Houston|Atlanta|Boston|Denver"],
    ["South Korea","KR","Seoul|Busan|Incheon|Daegu|Daejeon"]
  ].map(([label,code,cityList])=>[label,{label,code,cities:cityList.split('|').map(city=>[city,city])}]));
  globalThis.AutoMateGeoCountries = countries;
  const $ = id => document.getElementById(id);
  const pane = $('geoSyncPane');
  const tab = $('geoSyncTab');
  if (!pane || !tab || !chrome?.storage?.local) return;
  let settings = { ...defaults };
  function text(id, value) { const el=$(id); if(el) el.textContent=value; }
  function renderCountries() {
    const select=$('geoCountry');
    if(!select) return;
    const current=settings.country;
    select.replaceChildren(...Object.entries(countries).sort((a,b)=>a[1].label.localeCompare(b[1].label)).map(([value,data])=>{
      const option=document.createElement('option');
      option.value=value; option.textContent=data.label; return option;
    }));
    if(!countries[current]) settings.country=defaults.country;
    select.value=settings.country;
  }
  function renderCities() {
    const select=$('geoCity');
    if(!select) return;
    const list=countries[settings.country]?.cities || [];
    select.replaceChildren(...list.map(([value,label]) => {
      const option=document.createElement('option');
      option.value=value; option.textContent=label; return option;
    }));
    if(!list.some(([value])=>value===settings.city)) settings.city=list[0]?.[0] || '';
    select.value=settings.city;
  }
  function connectionStatus(message,details='') { text('geoConnectionStatus',message); text('geoConnectionDetails',details); }
  async function request(type) {
    const result=await chrome.runtime.sendMessage({type});
    if(!result) throw new Error('Geo Sync engine did not respond.');
    if(result.error) throw new Error(result.error);
    return result;
  }
  function showResult(result) {
    connectionStatus(result.status||'Geo Sync operation finished.',result.record
      ? 'Exit IP: '+result.record.ip+' · '+result.record.countryCode+' · '+(result.record.city||'City unknown')+' · '+result.record.proxy.scheme.toUpperCase()
      : (result.sources ? 'Sources responding: '+result.sources.filter(source=>source.ok).length+'/'+result.sources.length+' · Candidates checked: '+(result.checked||0) : ''));
  }
  let connectPromise=null,reapplyPending=false;
  async function connect() {
    if(connectPromise){reapplyPending=true;return connectPromise;}
    const button=$('geoFindConnect'); button.disabled=true;
    connectionStatus('Searching public proxy sources and verifying exit location…','Checking multiple public lists; the selected city must still pass live IP verification.');
    connectPromise=(async()=>{
      try {
        let result=await request('GEO_SYNC_APPLY');
        if(result.prepared){
          const record=result.record;
          const details='Verified exit IP: '+record.ip+' · '+record.countryCode+' · '+(record.city||'City unknown')+' · '+record.proxy.scheme.toUpperCase();
          connectionStatus('A proxy passed live verification.',details);
          const accepted=confirm('A proxy has passed the live IP and city checks.\n\n'+details+'\n\nConnect this browser profile through this proxy?');
          if(accepted) result=await request('GEO_SYNC_COMMIT');
          else {
            result=await request('GEO_SYNC_CANCEL');
            connectionStatus('Connection cancelled. The existing browser route was left unchanged.',result.status);
            return;
          }
        }
        showResult(result);
      }
      catch(error){connectionStatus('Connection failed: '+error.message);}
      finally{button.disabled=false;}
    })();
    try{await connectPromise;}
    finally{
      connectPromise=null;
      if(reapplyPending&&settings.enabled){
        reapplyPending=false;
        await connect();
      }else reapplyPending=false;
    }
  }
  async function restore() {
    const button=$('geoRestoreProxy'); button.disabled=true;
    try { showResult(await request('GEO_SYNC_RESTORE')); }
    catch(error){connectionStatus('Could not restore proxy: '+error.message);}
    finally{button.disabled=false;}
  }
  function render() {
    $('geoEnabled').checked=!!settings.enabled;
    renderCountries();
    renderCities();
    document.querySelectorAll('[name="geoModeChoice"]').forEach(input=>input.checked=input.value===settings.mode);
    $('geoControls').hidden=!settings.enabled;
    $('geoDisabledNote').hidden=!!settings.enabled;
    text('geoSaveStatus', 'Saved automatically in this Chrome profile');
    text('geoSelectedLocation', (countries[settings.country]?.label || settings.country) + ' · ' + settings.city);
    const descriptions = {
      strict: 'Use only the selected city. If no verified matching route is available, do not silently switch to another location.',
      automatic: 'Prefer the selected city. If it has no eligible server, search other cities in the selected country only.',
      manual: 'Verify a proxy first, then ask before changing this browser profile’s route.'
    };
    text('geoModeDescription', descriptions[settings.mode]);
  }
  async function save() {
    await chrome.storage.local.set({ [KEY]: settings });
    render();
  }
  function setView(open) {
    pane.hidden=!open;
    tab.classList.toggle('active',open);
    tab.setAttribute('aria-selected',String(open));
    document.querySelectorAll('[data-mode]').forEach(button=>{
      if(open) button.classList.remove('active');
      button.setAttribute('aria-selected',String(!open && button.classList.contains('active')));
    });
  }
  $('geoFindConnect').addEventListener('click',connect);
  $('geoRestoreProxy').addEventListener('click',restore);
  tab.addEventListener('click',()=>setView(pane.hidden));
  document.querySelectorAll('[data-mode]').forEach(button=>{
    button.addEventListener('click',()=>setView(false));
  });
  $('geoEnabled').addEventListener('change',async event=>{
    settings.enabled=event.target.checked;
    await save();
    if(settings.enabled) await connect();
    else {
      await restore();
      connectionStatus('Geo Sync is off. Browser proxy settings have been released.');
    }
  });
  async function reapplyIfEnabled() { if(settings.enabled) await connect(); }
  $('geoCountry').addEventListener('change',async event=>{
    settings.country=event.target.value;
    settings.city=countries[settings.country]?.cities[0]?.[0] || '';
    await save();
    await reapplyIfEnabled();
  });
  $('geoCity').addEventListener('change',async event=>{
    settings.city=event.target.value;
    await save();
    await reapplyIfEnabled();
  });
  document.querySelectorAll('[name="geoModeChoice"]').forEach(input=>input.addEventListener('change',async event=>{
    if(event.target.checked){settings.mode=event.target.value;await save();await reapplyIfEnabled();}
  }));
  chrome.storage.onChanged.addListener((changes, area)=>{
    if(area==='local' && changes[KEY]?.newValue) {
      settings={...defaults,...changes[KEY].newValue};
      render();
    }
  });
  (async()=>{
    try {
      const saved=await chrome.storage.local.get(KEY);
      settings={...defaults,...(saved[KEY] || {})};
      if(!countries[settings.country]) settings.country=defaults.country;
      if(!['strict','automatic','manual'].includes(settings.mode)) settings.mode=defaults.mode;
      render();
    } catch(error) {
      text('geoSaveStatus','Could not load Geo Sync settings: '+error.message);
    }
  })();
})();
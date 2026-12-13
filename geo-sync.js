'use strict';
(() => {
  const KEY = 'geoSyncSettings';
  const defaults = { enabled: false, country: 'Germany', city: 'Berlin', mode: 'strict' };
  const countries = {
    Germany: { label: 'Germany', cities: [['Berlin','Berlin'],['Frankfurt','Frankfurt'],['Munich','Munich'],['Hamburg','Hamburg'],['Dusseldorf','Düsseldorf'],['Stuttgart','Stuttgart'],['Cologne','Cologne']] },
    Georgia: { label: 'Georgia', cities: [['Tbilisi','Tbilisi'],['Batumi','Batumi'],['Kutaisi','Kutaisi']] },
    'United Kingdom': { label: 'United Kingdom', cities: [['London','London'],['Manchester','Manchester'],['Birmingham','Birmingham'],['Edinburgh','Edinburgh']] },
    France: { label: 'France', cities: [['Paris','Paris'],['Marseille','Marseille'],['Lyon','Lyon'],['Nice','Nice']] },
    'United States': { label: 'United States', cities: [['New York','New York'],['Los Angeles','Los Angeles'],['Chicago','Chicago'],['Miami','Miami'],['Seattle','Seattle']] },
    Netherlands: { label: 'Netherlands', cities: [['Amsterdam','Amsterdam'],['Rotterdam','Rotterdam'],['The Hague','The Hague']] },
    Poland: { label: 'Poland', cities: [['Warsaw','Warsaw'],['Krakow','Kraków'],['Wroclaw','Wrocław']] },
    Ukraine: { label: 'Ukraine', cities: [['Kyiv','Kyiv'],['Lviv','Lviv'],['Odesa','Odesa']] },
    Israel: { label: 'Israel', cities: [['Tel Aviv','Tel Aviv'],['Jerusalem','Jerusalem'],['Haifa','Haifa']] },
    Canada: { label: 'Canada', cities: [['Toronto','Toronto'],['Montreal','Montreal'],['Vancouver','Vancouver']] },
    Japan: { label: 'Japan', cities: [['Tokyo','Tokyo'],['Osaka','Osaka'],['Yokohama','Yokohama']] },
    'Turkey': { label: 'Turkey', cities: [['Istanbul','Istanbul'],['Ankara','Ankara'],['Izmir','Izmir']] }
  };
  const $ = id => document.getElementById(id);
  const pane = $('geoSyncPane');
  const tab = $('geoSyncTab');
  if (!pane || !tab || !chrome?.storage?.local) return;
  let settings = { ...defaults };

  function text(id, value) { const el=$(id); if(el) el.textContent=value; }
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
      : '');
  }
  async function connect() {
    if(settings.mode==='manual'&&!confirm('Geo Sync will test public proxies and change this profile’s route only after your confirmation. Continue?')) return;
    const button=$('geoFindConnect'); button.disabled=true;
    connectionStatus('Searching public proxy sources and verifying exit location…','HTTP(S) and SOCKS5 candidates are tested; the final exit location must be verified.');
    try { showResult(await request('GEO_SYNC_APPLY')); }
    catch(error){connectionStatus('Connection failed: '+error.message);}
    finally{button.disabled=false;}
  }
  async function restore() {
    const button=$('geoRestoreProxy'); button.disabled=true;
    try { showResult(await request('GEO_SYNC_RESTORE')); }
    catch(error){connectionStatus('Could not restore proxy: '+error.message);}
    finally{button.disabled=false;}
  }
  function render() {
    $('geoEnabled').checked=!!settings.enabled;
    $('geoCountry').value=settings.country;
    renderCities();
    document.querySelectorAll('[name="geoModeChoice"]').forEach(input=>input.checked=input.value===settings.mode);
    $('geoControls').hidden=!settings.enabled;
    $('geoDisabledNote').hidden=!!settings.enabled;
    text('geoSaveStatus', 'Saved automatically in this Chrome profile');
    text('geoSelectedLocation', (countries[settings.country]?.label || settings.country) + ' · ' + settings.city);
    const descriptions = {
      strict: 'Use only the selected city. If no verified matching route is available, do not silently switch to another location.',
      automatic: 'Prefer the selected city. If it has no eligible server, search other cities in the selected country only.',
      manual: 'Search and check servers, but ask before changing the active connection.'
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
    if(settings.enabled) {
      await connect();
    } else {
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
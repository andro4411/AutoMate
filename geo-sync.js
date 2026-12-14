'use strict';
(() => {
  const KEY='geoSyncSettings';
  const defaults={enabled:false,country:'Germany',mode:'automatic'};
  const countryList=globalThis.AutoMateGeoCountryList||[];
  const countries=Object.fromEntries(countryList.map(country=>[country.name,{label:country.name,code:country.code}]));
  if(!Object.keys(countries).length)Object.assign(countries,globalThis.AutoMateGeoCountries||{});

  const $=id=>document.getElementById(id);
  const pane=$('geoSyncPane'),tab=$('geoSyncTab');
  if(!pane||!tab||!chrome?.storage?.local)return;
  let settings={...defaults};
  function text(id,value){const el=$(id);if(el)el.textContent=value;}
  function renderCountries(){
    const select=$('geoLocationCountry');if(!select)return;
    if(!select.options.length)select.replaceChildren(...Object.entries(countries).map(([value,data])=>{
      const option=document.createElement('option');option.value=data.code;option.textContent=data.label;return option;
    }));
    if(!countries[settings.country])settings.country=defaults.country;
    const country=Object.values(countries).find(item=>item.label===settings.country);
    if(country)select.value=country.code;
  }
  function connectionStatus(message,details=''){text('geoConnectionStatus',message);text('geoConnectionDetails',details);}
  async function request(type){
    const result=await chrome.runtime.sendMessage({type});
    if(!result)throw Error('Geo Sync engine did not respond.');
    if(result.error)throw Error(result.error);
    return result;
  }
  function showResult(result){
    connectionStatus(result.status||'Geo Sync operation finished.',result.record
      ?'Exit IP: '+result.record.ip+' · '+result.record.countryCode+' · '+result.record.proxy.scheme.toUpperCase()
      :(result.sources?'Sources responding: '+result.sources.filter(source=>source.ok).length+'/'+result.sources.length+
        ' · Candidates available: '+(result.candidateCount??'—')+' · Tested: '+(result.checked||0):''));
  }
  let connectPromise=null,reapplyPending=false;
  async function connect(){
    if(connectPromise){reapplyPending=true;return connectPromise;}
    const button=$('geoFindConnect');button.disabled=true;
    connectionStatus('Searching public proxy sources and verifying the exit country…','Checking public lists and excluding proxy endpoints and exit IPs already reserved by other profiles.');
    connectPromise=(async()=>{
      try{
        let result=await request('GEO_SYNC_APPLY');
        if(result.prepared){
          const record=result.record;
          const details='Verified exit IP: '+record.ip+' · '+record.countryCode+' · '+record.proxy.scheme.toUpperCase();
          connectionStatus('A proxy passed live country verification.',details);
          const accepted=confirm('A proxy has passed the live IP and country checks.\n\n'+details+'\n\nConnect this browser profile through this proxy?');
          if(accepted)result=await request('GEO_SYNC_COMMIT');
          else{
            result=await request('GEO_SYNC_CANCEL');
            connectionStatus('Connection cancelled. The existing browser route was left unchanged.',result.status);
            return;
          }
        }
        showResult(result);
      }catch(error){connectionStatus('Connection failed: '+error.message);}
      finally{button.disabled=false;}
    })();
    try{await connectPromise;}
    finally{
      connectPromise=null;
      if(reapplyPending&&settings.enabled){reapplyPending=false;await connect();}
      else reapplyPending=false;
    }
  }
  async function restore(){
    const button=$('geoRestoreProxy');button.disabled=true;
    try{showResult(await request('GEO_SYNC_RESTORE'));}
    catch(error){
      if(error.message.includes('active proxy but no valid original snapshot')){
        const accepted=confirm('The original proxy snapshot is missing.\n\nAutoMate can clear only its own proxy override and return Chromium to the underlying proxy configuration. This cannot reconstruct a custom route that existed only in a removed extension setting. Continue with recovery?');
        if(accepted){
          try{showResult(await request('GEO_SYNC_RECOVER'));}
          catch(recoveryError){connectionStatus('Recovery could not be completed: '+recoveryError.message);}
        }else connectionStatus('Recovery cancelled. Browser proxy settings were left unchanged.');
      }else connectionStatus('Could not restore proxy: '+error.message);
    }
    finally{button.disabled=false;}
  }
  function render(){
    $('geoEnabled').checked=!!settings.enabled;
    renderCountries();
    document.querySelectorAll('[name="geoModeChoice"]').forEach(input=>input.checked=input.value===settings.mode);
    $('geoControls').hidden=!settings.enabled;
    $('geoDisabledNote').hidden=!!settings.enabled;
    text('geoSaveStatus','Saved automatically in this browser profile');
    text('geoSelectedLocation',countries[settings.country]?.label||settings.country);
    const descriptions={
      automatic:'Automatically find a working proxy in the selected country. The proxy endpoint and verified exit IP are reserved for this browser profile.',
      manual:'Verify and reserve a proxy in the selected country first, then ask before changing this browser profile’s route.'
    };
    text('geoModeDescription',descriptions[settings.mode]);
  }
  async function save(){await chrome.storage.local.set({[KEY]:settings});render();}
  function setView(open){
    pane.hidden=!open;tab.classList.toggle('active',open);tab.setAttribute('aria-selected',String(open));
    document.querySelectorAll('[data-mode]').forEach(button=>{
      if(open)button.classList.remove('active');
      button.setAttribute('aria-selected',String(!open&&button.classList.contains('active')));
    });
  }
  $('geoFindConnect').addEventListener('click',connect);
  $('geoRestoreProxy').addEventListener('click',restore);
  tab.addEventListener('click',()=>setView(pane.hidden));
  document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>setView(false)));
  $('geoEnabled').addEventListener('change',async event=>{
    settings.enabled=event.target.checked;await save();
    if(settings.enabled)await connect();
    else{await restore();connectionStatus('Geo Sync is off. Browser proxy settings and shared reservations have been released.');}
  });
  $('geoLocationCountry').addEventListener('change',async event=>{
    const country=Object.values(countries).find(item=>item.code===event.target.value);
    if(!country)return;
    settings.country=country.label;await save();
    if(settings.enabled)await connect();
  });
  document.querySelectorAll('[name="geoModeChoice"]').forEach(input=>input.addEventListener('change',async event=>{
    if(event.target.checked){settings.mode=event.target.value;await save();if(settings.enabled)await connect();}
  }));
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes[KEY]?.newValue){settings={...defaults,...changes[KEY].newValue};render();}
  });
  (async()=>{
    try{
      const saved=await chrome.storage.local.get([KEY,'geoSyncLocation']);
      settings={...defaults,...(saved[KEY]||{})};
      if(saved.geoSyncLocation?.country&&countries[saved.geoSyncLocation.country])settings.country=saved.geoSyncLocation.country;
      if(!countries[settings.country])settings.country=defaults.country;
      if(!['automatic','manual'].includes(settings.mode))settings.mode=defaults.mode;
      render();
    }catch(error){text('geoSaveStatus','Could not load Geo Sync settings: '+error.message);}
  })();
})();

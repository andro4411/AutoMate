/* AutoMate Geo Sync: profile-scoped proxy discovery and verified connection. */
'use strict';
(() => {
  const KEY='geoSyncSettings', ACTIVE_KEY='geoSyncActiveProxy', ORIGINAL_KEY='geoSyncOriginalProxy';
  const FAIL_CLOSED={mode:'fixed_servers',rules:{singleProxy:{scheme:'http',host:'127.0.0.1',port:9},bypassList:['<-loopback>']}};
  const SOURCES=[
    {url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.txt',scheme:'socks5'},
    {url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/https/data.txt',scheme:'https'},
    {url:'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/{country}/socks5/data.txt',scheme:'socks5'},
    {url:'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/{country}/https/data.txt',scheme:'https'}
  ];
  const CODES={'Germany':'DE','Georgia':'GE','United Kingdom':'GB','France':'FR','United States':'US','Netherlands':'NL','Poland':'PL','Ukraine':'UA','Israel':'IL','Canada':'CA','Japan':'JP','Turkey':'TR'};
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  async function get(url,ms=8000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
    try{return await fetch(url,{cache:'no-store',signal:controller.signal});}
    finally{clearTimeout(timer);}
  }
  async function exitInfo(){
    let last;
    for(const url of ['https://ipapi.co/json/','https://ipwho.is/']){
      try{
        const response=await get(url,6500);
        if(!response.ok)throw Error('IP lookup HTTP '+response.status);
        const data=await response.json();
        const ip=data.ip||data.ip_address,code=data.country_code||data.country_code2;
        if(ip&&code)return {ip:String(ip),countryCode:String(code).toUpperCase(),city:data.city||'',region:data.region||data.region_name||''};
        throw Error('Incomplete public IP location response');
      }catch(error){last=error;}
    }
    throw last||Error('Could not verify public IP');
  }
  function parse(line,expectedScheme){
    const value=String(line||'').trim();
    if(!value||value[0]==='#')return null;
    let match=value.match(/^(socks5|https):\/\/([^\s/:]+):(\d{1,5})$/i);
    let scheme,host,port;
    if(match){scheme=match[1].toLowerCase();host=match[2];port=Number(match[3]);}
    else{
      match=value.match(/^([^\s/:]+):(\d{1,5})$/);
      if(!match||!expectedScheme)return null;
      scheme=expectedScheme;host=match[1];port=Number(match[2]);
    }
    if(!['socks5','https'].includes(scheme)||!host||port<1||port>65535)return null;
    return {scheme,host,port};
  }
  async function candidates(countryCode){
    const country=String(countryCode||'').toLowerCase();
    const sources=SOURCES.map(source=>({...source,url:source.url.replace('{country}',country)}));
    const responses=await Promise.allSettled(sources.map(async source=>{
      const response=await get(source.url,12000);
      if(!response.ok)throw Error('Proxy source HTTP '+response.status);
      return {source,body:await response.text()};
    }));
    const unique=new Map();
    for(const result of responses){
      if(result.status!=='fulfilled')continue;
      const {source,body}=result.value;
      for(const line of body.split(/\r?\n/)){
        const proxy=parse(line,source.scheme);
        if(proxy)unique.set(proxy.scheme+'://'+proxy.host+':'+proxy.port,proxy);
      }
    }
    const list=[...unique.values()];
    for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    return list.slice(0,40);
  }
  async function proxySnapshot(){
    const state=await chrome.proxy.settings.get({incognito:false});
    if(state.levelOfControl==='controlled_by_other_extensions')
      throw Error('Another extension controls browser proxy settings. Geo Sync will not override it.');
    return {value:state.value||{mode:'system'},levelOfControl:state.levelOfControl||'unknown'};
  }
  async function setProxy(proxy){
    await chrome.proxy.settings.set({value:{
      mode:'fixed_servers',
      rules:{singleProxy:{scheme:proxy.scheme,host:proxy.host,port:proxy.port},bypassList:['<-loopback>']}
    },scope:'regular'});
  }
  async function restoreSnapshot(snapshot){
    if(snapshot?.value)await chrome.proxy.settings.set({value:snapshot.value,scope:'regular'});
    else await chrome.proxy.settings.clear({scope:'regular'});
  }
  async function rememberOriginal(saved){
    if(saved[ORIGINAL_KEY])return saved[ORIGINAL_KEY];
    const snapshot=await proxySnapshot();
    const original={value:snapshot.value,levelOfControl:snapshot.levelOfControl,savedAt:Date.now()};
    await chrome.storage.local.set({[ORIGINAL_KEY]:original});
    return original;
  }
  async function restore(){
    const saved=await chrome.storage.local.get([ORIGINAL_KEY,ACTIVE_KEY]);
    if(saved[ORIGINAL_KEY])await restoreSnapshot(saved[ORIGINAL_KEY]);
    else await chrome.proxy.settings.clear({scope:'regular'});
    await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY]);
    return {ok:true,status:'The browser proxy configuration from before Geo Sync was restored.'};
  }
  async function failClosed(){
    await chrome.proxy.settings.set({value:FAIL_CLOSED,scope:'regular'});
    return {ok:false,status:'No verified route matched the selected location. Direct browser traffic is blocked by the strict-mode fallback.'};
  }
  async function apply(){
    const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY]),settings=saved[KEY]||{};
    if(!settings.enabled)throw Error('Turn on Geo Sync before connecting.');
    const target=CODES[settings.country];if(!target)throw Error('Unsupported country.');
    if(!['strict','automatic','manual'].includes(settings.mode))throw Error('Invalid Geo Sync connection mode.');
    const original=await rememberOriginal(saved);
    let baseline;
    try{baseline=await exitInfo();}
    catch(error){
      if(settings.mode==='strict')return failClosed();
      throw Error('Could not verify the current public IP before testing proxies: '+error.message);
    }
    const list=await candidates(target);
    if(!list.length){
      const previous=saved[ACTIVE_KEY];
      const matches=previous&&previous.countryCode===target&&
        (settings.mode==='automatic'||norm(previous.city)===norm(settings.city));
      if(matches){await setProxy(previous.proxy);return {ok:true,status:'No new candidates. Kept the last verified matching connection.',record:previous};}
      if(settings.mode==='strict')return failClosed();
      await restoreSnapshot(original);
      await chrome.storage.local.remove(ACTIVE_KEY);
      return {ok:false,status:'No usable proxy candidates were found. The previous browser proxy configuration was restored.'};
    }
    let checked=0,countryFallback=null;
    for(const proxy of list){
      checked++;
      try{
        await setProxy(proxy);
        const exit=await exitInfo();
        if(exit.ip===baseline.ip||exit.countryCode!==target)continue;
        const cityMatch=norm(exit.city)===norm(settings.city);
        const record={proxy,ip:exit.ip,countryCode:exit.countryCode,city:exit.city,checkedAt:Date.now()};
        if(settings.mode==='automatic'&&!cityMatch){if(!countryFallback)countryFallback=record;continue;}
        if(!cityMatch)continue;
        await chrome.storage.local.set({[ACTIVE_KEY]:record});
        return {ok:true,checked,record,status:'Connected and verified: '+exit.countryCode+(exit.city?', '+exit.city:'')+'.'};
      }catch(_){}
    }
    if(settings.mode==='automatic'&&countryFallback){
      await setProxy(countryFallback.proxy);
      await chrome.storage.local.set({[ACTIVE_KEY]:countryFallback});
      return {ok:true,checked,record:countryFallback,status:'Connected and verified in the selected country; the preferred city was unavailable.'};
    }
    const previous=saved[ACTIVE_KEY];
    const previousMatches=previous&&previous.countryCode===target&&
      (settings.mode==='automatic'||norm(previous.city)===norm(settings.city));
    if(previousMatches){
      try{await setProxy(previous.proxy);return {ok:true,checked,record:previous,status:'No better matching proxy was found. Kept the last verified connection.'};}catch(_){}
    }
    if(settings.mode==='strict')return failClosed();
    await restoreSnapshot(original);
    await chrome.storage.local.remove(ACTIVE_KEY);
    return {ok:false,checked,status:'No proxy passed verification. The previous browser proxy configuration was restored.'};
  }
  globalThis.AutoMateGeoSync={
    apply,restore,
    async status(){
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]);
      const level=await chrome.proxy.settings.get({incognito:false});
      return {ok:true,active:saved[ACTIVE_KEY]||null,enabled:!!saved[KEY]?.enabled,proxyLevel:level.levelOfControl||'unknown'};
    }
  };
})();
/* AutoMate Geo Sync: profile-scoped proxy discovery and verified connection. */
'use strict';
(() => {
  const KEY='geoSyncSettings', ACTIVE_KEY='geoSyncActiveProxy';
  const FAIL_CLOSED={mode:'fixed_servers',rules:{singleProxy:{scheme:'http',host:'127.0.0.1',port:9},bypassList:['<-loopback>']}};
  const SOURCES=[
    'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.txt',
    'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/https/data.txt',
    'https://raw.githubusercontent.com/maximilianfeix/free-proxy-list/main/all.txt',
    'https://raw.githubusercontent.com/proxmint/free-proxy-list/main/proxies/elite.txt'
  ];
  const CODES={'Germany':'DE','Georgia':'GE','United Kingdom':'GB','France':'FR','United States':'US','Netherlands':'NL','Poland':'PL','Ukraine':'UA','Israel':'IL','Canada':'CA','Japan':'JP','Turkey':'TR'};
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  async function get(url,ms=8000){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
    try{return await fetch(url,{cache:'no-store',signal:c.signal});}finally{clearTimeout(t);}
  }
  async function exitInfo(){
    let last;
    for(const url of ['https://ipapi.co/json/','https://ipwho.is/']){
      try{
        const r=await get(url,7000);if(!r.ok)throw Error('IP lookup HTTP '+r.status);
        const d=await r.json(),ip=d.ip||d.ip_address,cc=d.country_code||d.country_code2;
        if(ip&&cc)return {ip,countryCode:String(cc).toUpperCase(),city:d.city||'',region:d.region||d.region_name||''};
        throw Error('Incomplete IP location response');
      }catch(e){last=e;}
    }
    throw last||Error('Could not verify public IP');
  }
  function parse(line){
    const s=String(line||'').trim();if(!s||s[0]==='#')return null;
    let m=s.match(/^(socks5|https|http):\/\/([^\s/:]+):(\d{1,5})$/i);
    if(!m)m=s.match(/^([^\s/:]+):(\d{1,5})$/);
    if(!m)return null;
    const port=Number(m[m.length-1]);if(port<1||port>65535)return null;
    const scheme=m.length===4?m[1].toLowerCase():'socks5';
    if(!['socks5','https'].includes(scheme))return null;
    return {scheme,host:m[m.length-2],port};
  }
  async function candidates(countryCode){
    const country=String(countryCode||'').toLowerCase();
    const urls=[...SOURCES,
      'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/'+country+'/data.txt',
      'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/'+country+'/socks5/data.txt',
      'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/'+country+'/https/data.txt'
    ];
    const results=await Promise.allSettled(urls.map(async url=>{
      const r=await get(url,12000);if(!r.ok)throw Error('HTTP '+r.status);return r.text();
    }));
    const unique=new Map();
    for(const result of results)if(result.status==='fulfilled')
      for(const line of result.value.split(/\r?\n/)){const p=parse(line);if(p)unique.set(p.scheme+'://'+p.host+':'+p.port,p);}
    const list=[...unique.values()];
    for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    return list.slice(0,25);
  }
  async function setProxy(p){
    await chrome.proxy.settings.set({value:{mode:'fixed_servers',rules:{singleProxy:{scheme:p.scheme,host:p.host,port:p.port},bypassList:['<-loopback>']}},scope:'regular'});
  }
  async function failClosed(){
    await chrome.proxy.settings.set({value:FAIL_CLOSED,scope:'regular'});
    return {ok:false,status:'No verified matching proxy. Direct traffic is blocked in this browser profile.'};
  }
  async function restore(){
    await chrome.proxy.settings.clear({scope:'regular'});
    await chrome.storage.local.remove(ACTIVE_KEY);
    return {ok:true,status:'Previous browser proxy settings restored.'};
  }
  async function apply(){
    const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]),s=saved[KEY]||{};
    if(!s.enabled)throw Error('Turn on Geo Sync before connecting.');
    const target=CODES[s.country];if(!target)throw Error('Unsupported country.');
    let baseline;
    try{baseline=await exitInfo();}
    catch(error){if(s.mode==='strict')return failClosed();throw error;}
    const list=await candidates(target);
    if(!list.length){
      const previous=saved[ACTIVE_KEY];
      const previousMatches=previous&&previous.countryCode===target&&
        (s.mode==='automatic'||norm(previous.city)===norm(s.city));
      if(s.mode!=='strict'&&previousMatches){await setProxy(previous.proxy);return {ok:false,status:'No new candidates. Kept the last verified matching connection.'};}
      if(s.mode==='strict')return failClosed();
      await chrome.proxy.settings.clear({scope:'regular'});
      await chrome.storage.local.remove(ACTIVE_KEY);
      return {ok:false,status:'No country-specific candidates found. Existing browser proxy settings were restored.'};
    }
    let countryFallback=null,checked=0;
    for(const p of list){
      checked++;
      try{
        await setProxy(p);
        const exit=await exitInfo();
        if(exit.ip===baseline.ip||exit.countryCode!==target)continue;
        const cityMatch=norm(exit.city)===norm(s.city);
        const record={proxy:p,ip:exit.ip,countryCode:exit.countryCode,city:exit.city,checkedAt:Date.now()};
        if((s.mode==='strict'||s.mode==='manual')&&!cityMatch)continue;
        if(s.mode==='automatic'&&!cityMatch){if(!countryFallback)countryFallback=record;continue;}
        await chrome.storage.local.set({[ACTIVE_KEY]:record});
        return {ok:true,checked,record,status:'Connected and verified: '+exit.countryCode+(exit.city?', '+exit.city:'')+'.'};
      }catch(_){}
    }
    if(s.mode==='automatic'&&countryFallback){
      await setProxy(countryFallback.proxy);await chrome.storage.local.set({[ACTIVE_KEY]:countryFallback});
      return {ok:true,checked,record:countryFallback,status:'Connected in selected country; preferred city was not found.'};
    }
    const previous=saved[ACTIVE_KEY];
    const previousMatches=previous&&previous.countryCode===target&&
      (s.mode==='automatic'||norm(previous.city)===norm(s.city));
    if(previousMatches){
      try{await setProxy(previous.proxy);return {ok:false,checked,status:'No better matching proxy found. Kept the last verified matching connection.'};}catch(_){}
    }
    if(s.mode==='strict')return failClosed();
    await chrome.proxy.settings.clear({scope:'regular'});
    await chrome.storage.local.remove(ACTIVE_KEY);
    return {ok:false,checked,status:'No matching proxy found. Existing browser proxy settings were restored.'};
  }
  globalThis.AutoMateGeoSync={
    apply,
    restore,
    async status(){
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]);
      const level=await chrome.proxy.settings.get({incognito:false});
      return {ok:true,active:saved[ACTIVE_KEY]||null,enabled:!!saved[KEY]?.enabled,proxyLevel:level.levelOfControl||'unknown'};
    }
  };
})();
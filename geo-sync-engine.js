/* AutoMate Geo Sync: city-aware proxy discovery and verified profile routing. */
'use strict';
(() => {
  const KEY='geoSyncSettings', ACTIVE_KEY='geoSyncActiveProxy', ORIGINAL_KEY='geoSyncOriginalProxy';
  const FAIL_CLOSED={mode:'fixed_servers',rules:{singleProxy:{scheme:'http',host:'127.0.0.1',port:9},bypassList:['<-loopback>']}};
  const SOURCES=[
    {id:'ProxyScrape country JSON',url:'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/{country}/data.json',parser:'proxyscrape'},
    {id:'Proxifly HTTP JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/http/data.json',parser:'proxifly'},
    {id:'Proxifly HTTPS JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/https/data.json',parser:'proxifly'},
    {id:'Proxifly SOCKS5 JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.json',parser:'proxifly'},
    {id:'Proxio metadata list',url:'https://raw.githubusercontent.com/proxio-io/proxy-list/main/all.json',parser:'proxio'},
    {id:'Proxmint checked list',url:'https://raw.githubusercontent.com/proxmint/free-proxy-list/main/proxies/all.json',parser:'proxmint'}
  ];
  const CODES={'Germany':'DE','Georgia':'GE','United Kingdom':'GB','France':'FR','United States':'US','Netherlands':'NL','Poland':'PL','Ukraine':'UA','Israel':'IL','Canada':'CA','Japan':'JP','Turkey':'TR'};
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function get(url,ms=10000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
    try{return await fetch(url,{cache:'no-store',signal:controller.signal});}
    finally{clearTimeout(timer);}
  }
  async function jsonSource(source,country){
    const url=source.url.replace('{country}',String(country||'').toLowerCase());
    const response=await get(url,14000);
    if(!response.ok)throw Error(source.id+' HTTP '+response.status);
    const data=await response.json();
    return Array.isArray(data)?data:(Array.isArray(data?.proxies)?data.proxies:[]);
  }
  function normalizeCandidate(raw,sourceId){
    if(!raw||typeof raw!=='object')return null;
    let scheme=String(raw.protocol||'').toLowerCase();
    let host=String(raw.ip||raw.host||'').trim();
    let port=Number(raw.port);
    if(sourceId==='proxifly'){
      scheme=String(raw.protocol||'').toLowerCase();
      host=String(raw.ip||'').trim();
    }else if(sourceId==='proxio'){
      const protocols=Array.isArray(raw.protocols)?raw.protocols:[];
      const supported=protocols.map(v=>String(v).toLowerCase()).find(v=>['http','https','socks5'].includes(v));
      scheme=supported||'';
    }else if(sourceId==='proxmint'){
      scheme=String(raw.protocol||'').toLowerCase();
      host=String(raw.ip||'').trim();
    }
    if(!['http','https','socks5'].includes(scheme)||!host||!Number.isInteger(port)||port<1||port>65535)return null;
    if(/[\s/@]/.test(host)||host.includes(':'))return null;
    let countryCode=String(raw.country_code||raw.code||raw.country||'').trim().toUpperCase();
    if(countryCode.length!==2){
      const map={'GERMANY':'DE','GEORGIA':'GE','UNITED KINGDOM':'GB','FRANCE':'FR','UNITED STATES':'US','NETHERLANDS':'NL','POLAND':'PL','UKRAINE':'UA','ISRAEL':'IL','CANADA':'CA','JAPAN':'JP','TURKEY':'TR'};
      countryCode=map[countryCode]||'';
    }
    const city=String(raw.city||raw.geolocation?.city||'').trim();
    const latency=Number(raw.latency_ms??raw.latencyMs??(Number(raw.latency_s)*1000));
    const uptime=Number(raw.uptime_percent??raw.uptimePct??(Number(raw.uptime)*100));
    const score=Number(raw.score??raw.reliability??0);
    return {proxy:{scheme,host,port},countryCode,city,
      latencyMs:Number.isFinite(latency)&&latency>0?latency:null,
      uptime:Number.isFinite(uptime)?uptime:null,
      score:Number.isFinite(score)?score:0,
      anonymity:String(raw.anonymity||'').toLowerCase(),
      source:sourceId};
  }
  async function candidates(countryCode,city,mode){
    const country=String(countryCode||'').toLowerCase();
    const results=await Promise.allSettled(SOURCES.map(async source=>({
      source,items:await jsonSource(source,country)
    })));
    const unique=new Map(),sourceStats=[];
    for(let i=0;i<results.length;i++){
      const result=results[i],source=SOURCES[i];
      if(result.status!=='fulfilled'){
        sourceStats.push({source:source.id,ok:false,error:String(result.reason?.message||result.reason||'Unavailable')});
        continue;
      }
      sourceStats.push({source:source.id,ok:true,count:result.value.items.length});
      for(const raw of result.value.items){
        const item=normalizeCandidate(raw,source.parser);
        if(!item||item.countryCode&&item.countryCode!==String(countryCode).toUpperCase())continue;
        const key=item.proxy.scheme+'://'+item.proxy.host+':'+item.proxy.port;
        const existing=unique.get(key);
        if(!existing||((item.score||0)>(existing.score||0)))unique.set(key,item);
      }
    }
    const wanted=norm(city);
    let list=[...unique.values()];
    list.sort((a,b)=>{
      const aCity=norm(a.city),bCity=norm(b.city);
      const aExact=aCity&&aCity===wanted?1:0,bExact=bCity&&bCity===wanted?1:0;
      if(aExact!==bExact)return bExact-aExact;
      const aUnknown=!aCity?1:0,bUnknown=!bCity?1:0;
      if(aUnknown!==bUnknown)return bUnknown-aUnknown;
      const aQuality=(a.score||0)+(a.uptime||0)*0.2-(a.latencyMs||5000)*0.003;
      const bQuality=(b.score||0)+(b.uptime||0)*0.2-(b.latencyMs||5000)*0.003;
      return bQuality-aQuality;
    });
    if(mode==='strict'){
      const exact=list.filter(item=>norm(item.city)===wanted);
      const unknown=list.filter(item=>!norm(item.city));
      list=[...exact,...unknown];
    }
    return {list:list.slice(0,100),sourceStats,total:unique.size};
  }
  async function lookup(url,kind){
    const response=await get(url,6500);
    if(!response.ok)throw Error(kind+' HTTP '+response.status);
    const data=await response.json();
    const ip=data.ip||data.ip_address;
    const code=data.country_code||data.country_code2;
    if(!ip||!code)throw Error(kind+' returned incomplete IP data');
    return {provider:kind,ip:String(ip),countryCode:String(code).toUpperCase(),city:String(data.city||'').trim()};
  }
  async function exitInfo(){
    const settled=await Promise.allSettled([
      lookup('https://ipapi.co/json/','ipapi.co'),
      lookup('https://ipwho.is/','ipwho.is')
    ]);
    const checks=settled.filter(item=>item.status==='fulfilled').map(item=>item.value);
    if(!checks.length)throw Error('Both public IP verification services failed.');
    const ips=[...new Set(checks.map(item=>item.ip))];
    if(ips.length!==1)throw Error('IP verification services returned different exit IPs.');
    const codes=checks.map(item=>item.countryCode);
    const countryCode=codes.length===2&&codes[0]!==codes[1]?'':codes[0];
    const city=checks.find(item=>item.city)?.city||'';
    return {ip:ips[0],countryCode,city,checks};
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
    await delay(350);
  }
  async function restoreSnapshot(snapshot){
    if(snapshot?.value)await chrome.proxy.settings.set({value:snapshot.value,scope:'regular'});
    else await chrome.proxy.settings.clear({scope:'regular'});
    await delay(150);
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
  function cityMatches(actual,wanted){return !!norm(actual)&&norm(actual)===norm(wanted);}
  async function testCandidate(item,target,city,baselineIp,mode,operationSnapshot){
    let exit=null,error=null;
    try{
      await setProxy(item.proxy);
      exit=await exitInfo();
    }catch(err){error=err;}
    finally{
      try{await restoreSnapshot(operationSnapshot);}
      catch(restoreError){throw Error('Could not restore the profile route after testing a candidate: '+restoreError.message);}
    }
    if(!exit)return {ok:false,error:error?.message||'Proxy verification failed.'};
    if(!exit.countryCode||exit.countryCode!==target)return {ok:false,exit,reason:'Country mismatch or verification disagreement'};
    if(exit.ip===baselineIp)return {ok:false,exit,reason:'Proxy did not change the public IP'};
    const cityMatch=exit.checks.some(check=>cityMatches(check.city,city));
    const record={proxy:item.proxy,ip:exit.ip,countryCode:exit.countryCode,city:exit.city||item.city||'',
      cityVerified:cityMatch,verifiedBy:exit.checks.map(check=>({provider:check.provider,city:check.city})),
      source:item.source,sourceCity:item.city||'',latencyMs:item.latencyMs,uptime:item.uptime,score:item.score,
      checkedAt:Date.now()};
    if(cityMatch)return {ok:true,record};
    if(mode==='automatic')return {ok:false,countryFallback:record,reason:'Correct country; preferred city not confirmed'};
    return {ok:false,reason:'Selected city not confirmed'};
  }
  let applying=false;
  async function apply(){
    if(applying)throw Error('Geo Sync is already checking a proxy for this browser profile.');
    applying=true;
    let operationSnapshot=null;
    try{
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY]),settings=saved[KEY]||{};
      if(!settings.enabled)throw Error('Turn on Geo Sync before connecting.');
      const target=CODES[settings.country];if(!target)throw Error('Unsupported country.');
      if(!settings.city)throw Error('Choose a city before connecting.');
      if(!['strict','automatic','manual'].includes(settings.mode))throw Error('Invalid Geo Sync connection mode.');
      const original=await rememberOriginal(saved);
      operationSnapshot=await proxySnapshot();
      let baseline;
      try{baseline=await exitInfo();}
      catch(error){
        if(settings.mode==='strict')return await failClosed();
        throw Error('Could not verify the current public IP before testing proxies: '+error.message);
      }
      const pool=await candidates(target,settings.city,settings.mode);
      if(!pool.list.length){
        if(settings.mode==='strict')return await failClosed();
        return {ok:false,status:'No usable candidates were returned. The current browser proxy configuration was left unchanged.',sources:pool.sourceStats};
      }
      let checked=0,countryFallback=null,selected=null;
      for(const item of pool.list){
        checked++;
        const tested=await testCandidate(item,target,settings.city,baseline.ip,settings.mode,operationSnapshot);
        if(tested.ok){selected=tested.record;break;}
        if(tested.countryFallback&&!countryFallback)countryFallback=tested.countryFallback;
      }
      if(!selected&&settings.mode==='automatic'&&countryFallback)selected=countryFallback;
      if(!selected){
        if(settings.mode==='strict')return await failClosed();
        return {ok:false,checked,status:'No proxy passed verification. The previous browser proxy configuration was kept.',sources:pool.sourceStats};
      }
      try{
        await setProxy(selected.proxy);
        const finalExit=await exitInfo();
        const finalCity=finalExit.checks.some(check=>cityMatches(check.city,settings.city));
        if(finalExit.ip!==selected.ip||finalExit.countryCode!==target||
          (settings.mode!=='automatic'&&!finalCity)){
          await restoreSnapshot(operationSnapshot);
          if(settings.mode==='strict')return await failClosed();
          return {ok:false,checked,status:'The final connection check did not match the selected location. Previous proxy settings were restored.'};
        }
        selected.ip=finalExit.ip;
        selected.city=finalExit.city||selected.city;
        selected.cityVerified=finalCity;
        selected.verifiedBy=finalExit.checks.map(check=>({provider:check.provider,city:check.city}));
        selected.checkedAt=Date.now();
        await chrome.storage.local.set({[ACTIVE_KEY]:selected});
        const location=selected.countryCode+(selected.city?', '+selected.city:'');
        const status=finalCity
          ? 'Connected and verified: '+location+'.'
          : 'Connected in the selected country; the preferred city was not confirmed.';
        return {ok:true,checked,record:selected,status,sources:pool.sourceStats,candidateCount:pool.total};
      }catch(error){
        try{await restoreSnapshot(operationSnapshot);}catch(_){}
        if(settings.mode==='strict')return await failClosed();
        throw Error('Final proxy verification failed: '+error.message);
      }
    }finally{applying=false;}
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
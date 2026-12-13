/* AutoMate Geo Sync: city-aware proxy discovery and verified profile routing. */
'use strict';
(() => {
  const KEY='geoSyncSettings', ACTIVE_KEY='geoSyncActiveProxy', ORIGINAL_KEY='geoSyncOriginalProxy', PREPARED_KEY='geoSyncPreparedProxy';
  const SOURCES=[
    {id:'ProxyScrape country JSON',url:'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/{country}/data.json',parser:'proxyscrape'},
    {id:'Proxifly HTTP JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/http/data.json',parser:'proxifly'},
    {id:'Proxifly HTTPS JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/https/data.json',parser:'proxifly'},
    {id:'Proxifly SOCKS5 JSON',url:'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.json',parser:'proxifly'},
    {id:'Proxio metadata list',url:'https://raw.githubusercontent.com/proxio-io/proxy-list/main/all.json',parser:'proxio'},
    {id:'Proxmint checked list',url:'https://raw.githubusercontent.com/proxmint/free-proxy-list/main/proxies/all.json',parser:'proxmint'},
    {id:'GeoNode live API',url:'https://proxylist.geonode.com/api/proxy-list?limit=500&page=1&sort_by=lastChecked&sort_type=desc',parser:'geonode'},
    {id:'TheSpeedX HTTP list',url:'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',parser:'plain-http'},
    {id:'TheSpeedX SOCKS5 list',url:'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt',parser:'plain-socks5'},
    {id:'Monosans HTTP list',url:'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt',parser:'plain-http'},
    {id:'Monosans HTTPS list',url:'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/https.txt',parser:'plain-https'},
    {id:'Monosans SOCKS5 list',url:'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt',parser:'plain-socks5'},
    {id:'Clarketm proxy list',url:'https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt',parser:'plain-http'},
    {id:'Hookzof SOCKS5 list',url:'https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt',parser:'plain-socks5'}
  ];
  const CODES={"Germany":"DE","Georgia":"GE","United Kingdom":"GB","France":"FR","United States":"US","Netherlands":"NL","Poland":"PL","Ukraine":"UA","Israel":"IL","Canada":"CA","Japan":"JP","Turkey":"TR","Australia":"AU","Austria":"AT","Belgium":"BE","Brazil":"BR","Bulgaria":"BG","Chile":"CL","China":"CN","Colombia":"CO","Croatia":"HR","Czechia":"CZ","Denmark":"DK","Egypt":"EG","Estonia":"EE","Finland":"FI","Greece":"GR","Hong Kong":"HK","Hungary":"HU","Iceland":"IS","India":"IN","Indonesia":"ID","Ireland":"IE","Italy":"IT","Kazakhstan":"KZ","Latvia":"LV","Lithuania":"LT","Luxembourg":"LU","Malaysia":"MY","Mexico":"MX","Moldova":"MD","Morocco":"MA","Nepal":"NP","New Zealand":"NZ","Norway":"NO","Pakistan":"PK","Philippines":"PH","Portugal":"PT","Romania":"RO","Russia":"RU","Saudi Arabia":"SA","Serbia":"RS","Singapore":"SG","Slovakia":"SK","Slovenia":"SI","South Africa":"ZA","South Korea":"KR","Spain":"ES","Sweden":"SE","Switzerland":"CH","Taiwan":"TW","Thailand":"TH","United Arab Emirates":"AE","Vietnam":"VN","Argentina":"AR","Peru":"PE","Qatar":"QA","Bangladesh":"BD","Kenya":"KE","Nigeria":"NG","Ghana":"GH","Ethiopia":"ET","Armenia":"AM","Azerbaijan":"AZ","Albania":"AL","Bosnia and Herzegovina":"BA","Montenegro":"ME","North Macedonia":"MK","Belarus":"BY","Cyprus":"CY","Malta":"MT","Tunisia":"TN","Algeria":"DZ","Uruguay":"UY","Costa Rica":"CR","Panama":"PA","Dominican Republic":"DO","Ecuador":"EC","Paraguay":"PY","Bolivia":"BO","Jamaica":"JM","Lebanon":"LB","Jordan":"JO","Iraq":"IQ","Iran":"IR","Cambodia":"KH","Laos":"LA","Sri Lanka":"LK","Mongolia":"MN","Uzbekistan":"UZ","Kyrgyzstan":"KG","Tajikistan":"TJ","Turkmenistan":"TM","Afghanistan":"AF"};
  const sourceCache=new Map();
  const SOURCE_CACHE_MS=120000;
  const MAX_CANDIDATES=15;
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function get(url,ms=10000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
    try{
      const response=await fetch(url,{cache:'no-store',signal:controller.signal});
      return {response,cleanup:()=>clearTimeout(timer)};
    }catch(error){clearTimeout(timer);throw error;}
  }
  async function jsonSource(source,country){
    const url=source.url.replace('{country}',String(country||'').toLowerCase());
    const {response,cleanup}=await get(url,8500);
    try{
      if(!response.ok)throw Error(source.id+' HTTP '+response.status);
      if(source.parser.startsWith('plain-')){
        const body=await response.text();
        const scheme=source.parser.slice(6);
        return body.split(/\r?\n/).map(line=>line.trim()).filter(line=>line&&!line.startsWith('#'))
          .map(line=>({ip:line.split(':')[0],port:Number(line.split(':')[1]),protocol:scheme}));
      }
      const data=await response.json();
      if(source.parser==='geonode')return Array.isArray(data?.data)?data.data:[];
      return Array.isArray(data)?data:(Array.isArray(data?.proxies)?data.proxies:[]);
    }finally{cleanup();}
  }
  function normalizeCandidate(raw,sourceId){
    if(!raw||typeof raw!=='object')return null;
    let scheme=String(raw.protocol||'').toLowerCase();
    let host=String(raw.ip||raw.host||'').trim();
    let port=Number(raw.port);
    if(sourceId==='geonode'){
      scheme=Array.isArray(raw.protocols)?String(raw.protocols.find(v=>['http','https','socks5'].includes(String(v).toLowerCase()))||'').toLowerCase():'';
      host=String(raw.ip||'').trim();
    }else if(sourceId.startsWith('plain-')){
      scheme=sourceId.slice(6);
      host=String(raw.ip||'').trim();
    }else if(sourceId==='proxifly'){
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
    let countryCode=String(raw.country_code||raw.code||raw.country||raw.geolocation?.country||'').trim().toUpperCase();
    if(countryCode.length!==2){
      const match=Object.entries(CODES).find(([name])=>name.toUpperCase()===countryCode);
      countryCode=match?match[1]:'';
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
    const cacheKey=String(countryCode||'').toUpperCase();
    const cached=sourceCache.get(cacheKey);
    let results;
    if(cached&&Date.now()-cached.at<SOURCE_CACHE_MS){
      results=cached.results;
    }else{
      results=await Promise.allSettled(SOURCES.map(async source=>({
        source,items:await jsonSource(source,country)
      })));
      sourceCache.set(cacheKey,{at:Date.now(),results});
    }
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
      const targetCode=String(countryCode).toUpperCase();
      const aCountry=a.countryCode===targetCode?1:0,bCountry=b.countryCode===targetCode?1:0;
      if(aCountry!==bCountry)return bCountry-aCountry;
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
    return {list:list.slice(0,MAX_CANDIDATES),sourceStats,total:unique.size};
  }
  async function lookup(url,kind){
    const {response,cleanup}=await get(url,4200);
    try{
      if(!response.ok)throw Error(kind+' HTTP '+response.status);
      const data=await response.json();
      const ip=data.ip||data.ip_address;
      const code=data.country_code||data.country_code2;
      if(!ip||!code)throw Error(kind+' returned incomplete IP data');
      return {provider:kind,ip:String(ip),countryCode:String(code).toUpperCase(),city:String(data.city||'').trim()};
    }finally{cleanup();}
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
    await delay(180);
  }
  async function restoreSnapshot(snapshot){
    if(!snapshot?.value||typeof snapshot.value!=='object'||typeof snapshot.value.mode!=='string')
      throw Error('The saved original proxy configuration is missing or invalid. Browser proxy settings were not changed.');
    await chrome.proxy.settings.set({value:snapshot.value,scope:'regular'});
    await delay(90);
  }
  async function restore(){
    operationGeneration++;
    if(applyPromise){
      try{await applyPromise;}catch(_){}
    }
    const saved=await chrome.storage.local.get([ORIGINAL_KEY,ACTIVE_KEY]);
    if(!saved[ORIGINAL_KEY]){
      if(saved[ACTIVE_KEY])throw Error('Geo Sync has an active proxy but no valid original snapshot. Browser proxy settings were left untouched.');
      await chrome.storage.local.remove(PREPARED_KEY);
      return {ok:true,status:'No Geo Sync proxy was active; browser proxy settings were left unchanged.'};
    }
    await restoreSnapshot(saved[ORIGINAL_KEY]);
    await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
    return {ok:true,status:'The browser proxy configuration from before Geo Sync was restored.'};
  }
  async function cancelPrepared(){
    await chrome.storage.local.remove(PREPARED_KEY);
    return {ok:true,status:'The verified proxy candidate was discarded. Browser proxy settings were not changed.'};
  }
  async function commitPrepared(){
    const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
    const prepared=saved[PREPARED_KEY];
    if(!prepared?.record?.proxy||!prepared.snapshot?.value)throw Error('There is no verified proxy waiting for confirmation.');
    const settings=saved[KEY]||{};
    if(!settings.enabled||settings.mode!=='manual'||CODES[settings.country]!==prepared.target||settings.city!==prepared.city){
      await chrome.storage.local.remove(PREPARED_KEY);
      throw Error('Geo Sync settings changed after verification. Search for a proxy again.');
    }
    const current=await proxySnapshot();
    if(JSON.stringify(current.value)!==JSON.stringify(prepared.snapshot.value)){
      await chrome.storage.local.remove(PREPARED_KEY);
      throw Error('Browser proxy settings changed after verification. The prepared connection was cancelled.');
    }
    try{
      await setProxy(prepared.record.proxy);
      const exit=await exitInfo();
      const cityMatch=cityVerified(exit.checks,prepared.city);
      if(exit.ip!==prepared.record.ip||exit.countryCode!==prepared.target||!cityMatch){
        await restoreSnapshot(prepared.snapshot);
        await chrome.storage.local.remove(PREPARED_KEY);
        throw Error('The confirmed proxy failed its final IP or city check. Previous browser proxy settings were restored.');
      }
      const record={...prepared.record,ip:exit.ip,city:exit.city||prepared.record.city,
        cityVerified:true,verifiedBy:exit.checks.map(check=>({provider:check.provider,city:check.city})),checkedAt:Date.now()};
      const update={[ACTIVE_KEY]:record};
      if(!prepared.hadActiveProxy){
        update[ORIGINAL_KEY]={value:prepared.snapshot.value,levelOfControl:prepared.snapshot.levelOfControl,savedAt:Date.now()};
      }
      await chrome.storage.local.set(update);
      await chrome.storage.local.remove(PREPARED_KEY);
      return {ok:true,record,status:'Connected and verified: '+record.countryCode+(record.city?', '+record.city:'')+'.'};
    }catch(error){
      try{await restoreSnapshot(prepared.snapshot);}catch(_){}
      await chrome.storage.local.remove(PREPARED_KEY);
      throw error;
    }
  }
  function cityVerified(checks,wanted){
    const reported=(checks||[]).map(check=>norm(check.city)).filter(Boolean);
    return reported.length>0&&reported.every(city=>city===norm(wanted));
  }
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
    const cityMatch=cityVerified(exit.checks,city);
    const record={proxy:item.proxy,ip:exit.ip,countryCode:exit.countryCode,city:exit.city||item.city||'',
      cityVerified:cityMatch,verifiedBy:exit.checks.map(check=>({provider:check.provider,city:check.city})),
      source:item.source,sourceCity:item.city||'',latencyMs:item.latencyMs,uptime:item.uptime,score:item.score,
      checkedAt:Date.now()};
    if(cityMatch)return {ok:true,record};
    if(mode==='automatic')return {ok:false,countryFallback:record,reason:'Correct country; preferred city not confirmed'};
    return {ok:false,reason:'Selected city not confirmed'};
  }
  let applying=false,applyPromise=null,operationGeneration=0;
  async function apply(){
    if(applying)throw Error('Geo Sync is already checking a proxy for this browser profile.');
    applying=true;
    const generation=++operationGeneration;
    const run=(async()=>{
    let operationSnapshot=null;
    try{
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY]),settings=saved[KEY]||{};
      if(!settings.enabled)throw Error('Turn on Geo Sync before connecting.');
      const target=CODES[settings.country];if(!target)throw Error('Unsupported country.');
      if(!settings.city)throw Error('Choose a city before connecting.');
      if(!['strict','automatic','manual'].includes(settings.mode))throw Error('Invalid Geo Sync connection mode.');
      operationSnapshot=await proxySnapshot();
      const hasActiveProxy=!!saved[ACTIVE_KEY];
      const originalSnapshot=saved[ORIGINAL_KEY];
      if(hasActiveProxy&&(!originalSnapshot?.value||typeof originalSnapshot.value.mode!=='string')){
        throw Error('Geo Sync has an active proxy but its original browser proxy snapshot is missing or invalid. Restore was not attempted and browser settings were left unchanged.');
      }
      let baseline;
      try{baseline=await exitInfo();}
      catch(error){
        throw Error('Could not verify the current public IP before testing proxies. The existing browser connection was left unchanged: '+error.message);
      }
      const activeProxy=saved[ACTIVE_KEY]?.proxy;
      const currentProxy=operationSnapshot.value?.rules?.singleProxy;
      const sameActiveRoute=activeProxy&&currentProxy&&
        activeProxy.scheme===currentProxy.scheme&&activeProxy.host===currentProxy.host&&Number(activeProxy.port)===Number(currentProxy.port);
      const currentLocationValid=baseline.countryCode===target&&
        (settings.mode==='automatic'||cityVerified(baseline.checks,settings.city));
      if(sameActiveRoute&&currentLocationValid){
        return {ok:true,checked:0,record:saved[ACTIVE_KEY],
          status:'Already connected and verified: '+target+(baseline.city?', '+baseline.city:'')+'.'};
      }
      const pool=await candidates(target,settings.city,settings.mode);
      if(!pool.list.length){
        return {ok:false,status:'No usable proxy candidates were found for the selected country. The existing browser connection was left unchanged.',sources:pool.sourceStats};
      }
      let checked=0,countryFallback=null,selected=null;
      for(const item of pool.list){
        checked++;
        const tested=await testCandidate(item,target,settings.city,baseline.ip,settings.mode,operationSnapshot);
        if(generation!==operationGeneration)throw Error('Geo Sync connection attempt was cancelled.');
        if(tested.ok){selected=tested.record;break;}
        if(tested.countryFallback&&!countryFallback)countryFallback=tested.countryFallback;
      }
      if(!selected&&settings.mode==='automatic'&&countryFallback)selected=countryFallback;
      if(!selected){
        return {ok:false,checked,status:'No proxy was verified for '+settings.city+', '+settings.country+'. No other location was selected, and the existing browser connection was left unchanged.',sources:pool.sourceStats};
      }
      if(generation!==operationGeneration)throw Error('Geo Sync connection attempt was cancelled.');
      if(settings.mode==='manual'){
        const prepared={record:selected,target,city:settings.city,snapshot:operationSnapshot,
          hadActiveProxy:hasActiveProxy,preparedAt:Date.now()};
        await chrome.storage.local.set({[PREPARED_KEY]:prepared});
        return {ok:true,prepared:true,checked,record:selected,
          status:'A proxy passed the live checks. Your browser route has not been changed; confirm to connect.',
          sources:pool.sourceStats,candidateCount:pool.total};
      }
      try{
        await setProxy(selected.proxy);
        const finalExit=await exitInfo();
        const finalCity=cityVerified(finalExit.checks,settings.city);
        if(finalExit.ip!==selected.ip||finalExit.countryCode!==target||
          (settings.mode!=='automatic'&&!finalCity)){
          await restoreSnapshot(operationSnapshot);
          if(!hasActiveProxy)await chrome.storage.local.remove(ORIGINAL_KEY);
          return {ok:false,checked,status:'The final connection check did not match '+settings.city+', '+settings.country+'. Previous proxy settings were restored; no alternate location was used.'};
        }
        selected.ip=finalExit.ip;
        selected.city=finalExit.city||selected.city;
        selected.cityVerified=finalCity;
        selected.verifiedBy=finalExit.checks.map(check=>({provider:check.provider,city:check.city}));
        selected.checkedAt=Date.now();
        const activeState={[ACTIVE_KEY]:selected};
        if(!hasActiveProxy){
          activeState[ORIGINAL_KEY]={value:operationSnapshot.value,levelOfControl:operationSnapshot.levelOfControl,savedAt:Date.now()};
        }
        await chrome.storage.local.set(activeState);
        const location=selected.countryCode+(selected.city?', '+selected.city:'');
        const status=finalCity
          ? 'Connected and verified: '+location+'.'
          : 'Connected in the selected country; the preferred city was not confirmed.';
        return {ok:true,checked,record:selected,status,sources:pool.sourceStats,candidateCount:pool.total};
      }catch(error){
        try{await restoreSnapshot(operationSnapshot);}catch(_){}
        if(!hasActiveProxy)await chrome.storage.local.remove(ORIGINAL_KEY);
        throw Error('Final proxy verification failed. Previous browser proxy settings were restored: '+error.message);
      }
    }catch(error){
      throw error;
    }
    })();
    applyPromise=run;
    try{return await run;}
    finally{applying=false;applyPromise=null;}
  }
  globalThis.AutoMateGeoSync={
    apply,restore,commitPrepared,cancelPrepared,
    async status(){
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]);
      const level=await chrome.proxy.settings.get({incognito:false});
      return {ok:true,active:saved[ACTIVE_KEY]||null,enabled:!!saved[KEY]?.enabled,proxyLevel:level.levelOfControl||'unknown'};
    }
  };
})();
/* AutoMate Geo Sync: country-only proxy discovery with shared profile leases. */
'use strict';
(() => {
  const KEY='geoSyncSettings', ACTIVE_KEY='geoSyncActiveProxy', ORIGINAL_KEY='geoSyncOriginalProxy', PREPARED_KEY='geoSyncPreparedProxy', PROFILE_ID_KEY='geoSyncProfileId';
  const SOURCES=[
    {id:'ProxyScrape country JSON',url:'https://cdn.jsdelivr.net/gh/proxyscrape/free-proxy-list@main/proxies/countries/{country}/data.json',parser:'proxyscrape',countryCase:'lower'},
    {id:'Proxifly live JSON',url:'https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/all/data.json',parser:'proxifly'},
    {id:'Proxmint validated JSON',url:'https://raw.githubusercontent.com/proxmint/free-proxy-list/main/proxies/all.json',parser:'proxmint'},
    {id:'Litport live verified JSON',url:'https://raw.githubusercontent.com/litportnet/free-proxy-list/live/proxies/all.json',parser:'litport'},
    {id:'ProxyScrape live API',url:'https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&proxy_format=protocolipport&format=json&country={country}',parser:'proxyscrape',countryCase:'lower'}
  ];
  const CODES={"United States":"US","United Kingdom":"GB","Germany":"DE","France":"FR","South Korea":"KR","Georgia":"GE","Israel":"IL","Ukraine":"UA","Poland":"PL","Spain":"ES","Italy":"IT","Netherlands":"NL","Belgium":"BE","Switzerland":"CH","Austria":"AT","Greece":"GR","Turkey":"TR","Romania":"RO","Bulgaria":"BG","Czechia":"CZ","Hungary":"HU","Portugal":"PT","Ireland":"IE","Norway":"NO","Sweden":"SE","Finland":"FI","Denmark":"DK","Canada":"CA","Mexico":"MX","Brazil":"BR","Argentina":"AR","Japan":"JP","India":"IN","United Arab Emirates":"AE","Saudi Arabia":"SA","Egypt":"EG","South Africa":"ZA","Australia":"AU","New Zealand":"NZ","Singapore":"SG","Thailand":"TH","Indonesia":"ID","Malaysia":"MY","Philippines":"PH","Vietnam":"VN","China":"CN","Taiwan":"TW","Hong Kong":"HK","Kazakhstan":"KZ","Armenia":"AM","Azerbaijan":"AZ","Moldova":"MD","Serbia":"RS","Croatia":"HR","Cyprus":"CY"};
  const sourceCache=new Map();
  const failedCandidates=new Map();
  const FAILED_KEY='geoSyncFailedCandidates',RUNTIME_KEY='geoSyncRuntimeStatus';
  const SOURCE_CACHE_MS=90000;
  const MAX_CANDIDATES=300, MAX_TESTS=24;
  const COORDINATOR_URL='http://127.0.0.1:32189/api';
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  let profileIdPromise=null;
  async function getProfileId(){
    if(!profileIdPromise)profileIdPromise=(async()=>{
      const saved=await chrome.storage.local.get(PROFILE_ID_KEY);
      if(typeof saved[PROFILE_ID_KEY]==='string'&&saved[PROFILE_ID_KEY].length>=16)return saved[PROFILE_ID_KEY];
      const id=crypto.randomUUID?crypto.randomUUID():('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
        const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);
      }));
      await chrome.storage.local.set({[PROFILE_ID_KEY]:id});
      return id;
    })();
    return profileIdPromise;
  }
  async function coordinatorRequest(payload){
    let response;
    try{response=await fetch(COORDINATOR_URL,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});}
    catch(_){throw Error('The shared Geo Sync coordinator is not running. Run Install-GeoSyncCoordinator.ps1 once on this Windows computer, then try again.');}
    let data;try{data=await response.json();}catch(_){throw Error('The local Geo Sync coordinator returned an invalid response.');}
    if(!response.ok)throw Error(data.error||('Geo Sync coordinator HTTP '+response.status));
    return data;
  }
  async function reserveResource(resourceKey){
    const profileId=await getProfileId();
    const result=await coordinatorRequest({operation:'reserve',profileId,resourceKey});
    if(!result.ok&&result.busy)return null;
    if(!result.ok||!result.leaseId)throw Error(result.error||'Could not reserve this proxy resource.');
    return {leaseId:result.leaseId,profileId,resourceKey};
  }
  async function releaseLeases(leases,profileId){
    for(const lease of (Array.isArray(leases)?leases:[])){
      if(!lease?.leaseId)continue;
      try{await coordinatorRequest({operation:'release',profileId:profileId||lease.profileId||await getProfileId(),leaseId:lease.leaseId});}catch(_){}
    }
  }
  async function renewLeaseSet(record){
    if(!record||!Array.isArray(record.leases)||!record.leases.length)return record;
    const profileId=record.profileId||await getProfileId(),renewed=[];
    for(const lease of record.leases){
      // Exit-IP leases are intentionally retired: profiles may share an exit IP.
      if(String(lease.resourceKey||'').startsWith('ip://')){
        await releaseLeases([lease],profileId);
        continue;
      }
      try{
        const result=await coordinatorRequest({operation:'heartbeat',profileId,leaseId:lease.leaseId});
        if(!result.ok)throw Error(result.error||'Lease expired');
        renewed.push({...lease,profileId});
      }catch(_){
        const replacement=await reserveResource(lease.resourceKey);
        if(!replacement)throw Error('A proxy endpoint reservation was lost because another profile now owns the same endpoint.');
        renewed.push(replacement);
      }
    }
    return {...record,profileId,leases:renewed};
  }
  async function renewAllLeases(){
    const saved=await chrome.storage.local.get([ACTIVE_KEY,PREPARED_KEY]),update={};
    if(saved[ACTIVE_KEY]?.leases?.length){
      try{update[ACTIVE_KEY]=await renewLeaseSet(saved[ACTIVE_KEY]);}
      catch(error){console.warn('Geo Sync active lease renewal failed:',error.message);}
    }
    if(saved[PREPARED_KEY]?.leases?.length){
      if(Date.now()-(saved[PREPARED_KEY].preparedAt||0)>300000){
        await releaseLeases(saved[PREPARED_KEY].leases,saved[PREPARED_KEY].profileId);
        await chrome.storage.local.remove(PREPARED_KEY);
      }else{
        try{update[PREPARED_KEY]=await renewLeaseSet(saved[PREPARED_KEY]);}
        catch(error){console.warn('Geo Sync prepared lease renewal failed:',error.message);}
      }
    }
    if(Object.keys(update).length)await chrome.storage.local.set(update);
  }
  chrome.alarms?.create('geo-sync-lease-heartbeat',{periodInMinutes:1});
  chrome.alarms?.onAlarm.addListener(alarm=>{
    if(alarm?.name==='geo-sync-lease-heartbeat')renewAllLeases().catch(error=>console.warn('Geo Sync heartbeat:',error.message));
  });
  chrome.runtime?.onStartup?.addListener(()=>renewAllLeases().catch(()=>{}));
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function get(url,ms=6000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
    try{
      const response=await fetch(url,{cache:'no-store',signal:controller.signal});
      return {response,cleanup:()=>clearTimeout(timer)};
    }catch(error){clearTimeout(timer);throw error;}
  }
  async function jsonSource(source,country){
    const countryValue=source.countryCase==='upper'?String(country||'').toUpperCase():String(country||'').toLowerCase();
    const url=source.url.replace('{country}',countryValue);
    const {response,cleanup}=await get(url,6500);
    try{
      if(!response.ok)throw Error(source.id+' HTTP '+response.status);
      const data=await response.json();
      return Array.isArray(data)?data:(Array.isArray(data?.proxies)?data.proxies:(Array.isArray(data?.data)?data.data:[]));
    }finally{cleanup();}
  }
  function normalizeCandidate(raw,sourceId,requestedCountryCode){
    if(!raw||typeof raw!=='object')return null;
    let scheme=String(raw.protocol||raw.type||'').toLowerCase();
    let host=String(raw.ip||raw.host||'').trim();
    let port=Number(raw.port);
    if(raw.url&&!host){
      try{const parsed=new URL(String(raw.url));scheme=scheme||parsed.protocol.replace(':','');host=parsed.hostname;port=port||Number(parsed.port);}catch(_){}
    }
    if(scheme==='socks5h')scheme='socks5';
    if(!['http','https','socks4','socks5'].includes(scheme)||!host||!Number.isInteger(port)||port<1||port>65535)return null;
    if(/[\\s/@]/.test(host)||host.includes(':'))return null;
    const rawCountry=String(raw.country_code||raw.countryCode||raw.code||raw.country||raw.geolocation?.country||'').trim();
    let countryCode=rawCountry.toUpperCase();
    if(countryCode.length!==2){
      const match=Object.entries(CODES).find(([name])=>name.toLowerCase()===rawCountry.toLowerCase());
      countryCode=match?match[1]:'';
    }
    if(!countryCode&&sourceId==='proxyscrape')countryCode=String(requestedCountryCode||'').toUpperCase();
    const latency=Number(raw.latency_ms??raw.latency_median_ms??raw.latencyMs??(Number(raw.latency_s)*1000));
    const uptime=Number(raw.uptime_percent??raw.uptime_7d??raw.uptime_24h??raw.uptimePct??raw.uptime);
    const checkedRaw=raw.last_checked??raw.lastChecked??raw.checked_at??raw.pingAt;
    let checkedAt=0;
    if(typeof checkedRaw==='number')checkedAt=checkedRaw>1e12?checkedRaw:checkedRaw*1000;
    else if(checkedRaw)checkedAt=Date.parse(checkedRaw)||0;
    if(checkedAt&&Date.now()-checkedAt>12*60*60*1000)return null;
    const score=Number(raw.score??raw.reliability??0);
    return {proxy:{scheme,host,port},countryCode,
      latencyMs:Number.isFinite(latency)&&latency>0?latency:null,
      uptime:Number.isFinite(uptime)?uptime:null,
      score:Number.isFinite(score)?score:0,
      anonymity:String(raw.anonymity||'').toLowerCase(),
      checkedAt,source:sourceId};
  }
  async function markCandidateFailed(key){
    const at=Date.now();failedCandidates.set(key,at);
    const saved=await chrome.storage.local.get(FAILED_KEY),entries=saved[FAILED_KEY]||{};
    entries[key]=at;await chrome.storage.local.set({[FAILED_KEY]:entries});
  }
  async function clearCandidateFailure(key){
    failedCandidates.delete(key);
    const saved=await chrome.storage.local.get(FAILED_KEY),entries={...(saved[FAILED_KEY]||{})};
    delete entries[key];await chrome.storage.local.set({[FAILED_KEY]:entries});
  }
  async function setRuntimeStatus(status,details=''){
    await chrome.storage.local.set({[RUNTIME_KEY]:{status,details,updatedAt:Date.now()}});
  }
  async function candidates(countryCode){
    const country=String(countryCode||'').toLowerCase(),cacheKey=String(countryCode||'').toUpperCase();
    const persisted=await chrome.storage.local.get(FAILED_KEY);
    for(const [key,at] of Object.entries(persisted[FAILED_KEY]||{})){
      if(Number.isFinite(Number(at))&&Date.now()-Number(at)<10*60*1000)failedCandidates.set(key,Number(at));
      else failedCandidates.delete(key);
    }
    const cached=sourceCache.get(cacheKey);let results;
    if(cached&&Date.now()-cached.at<SOURCE_CACHE_MS){
      results=await Promise.all(SOURCES.map(async(source,index)=>{
        if(cached.results[index])return cached.results[index];
        try{return {status:'fulfilled',value:{source,items:await jsonSource(source,country)}};}
        catch(reason){return {status:'rejected',reason};}
      }));
      if(results.some(result=>result.status==='fulfilled'))
        sourceCache.set(cacheKey,{at:Date.now(),results:results.map(result=>result.status==='fulfilled'?result:null)});
    }else{
      results=await Promise.allSettled(SOURCES.map(async source=>({source,items:await jsonSource(source,country)})));
      if(results.some(result=>result.status==='fulfilled'))
        sourceCache.set(cacheKey,{at:Date.now(),results:results.map(result=>result.status==='fulfilled'?result:null)});
    }
    const unique=new Map(),sourceStats=[];
    for(let i=0;i<results.length;i++){
      const result=results[i],source=SOURCES[i];
      if(result.status!=='fulfilled'){sourceStats.push({source:source.id,ok:false,error:String(result.reason?.message||result.reason||'Unavailable')});continue;}
      sourceStats.push({source:source.id,ok:true,count:result.value.items.length});
      for(const raw of result.value.items){
        const item=normalizeCandidate(raw,source.parser,countryCode);
        if(!item||item.countryCode!==String(countryCode).toUpperCase())continue;
        const key=item.proxy.scheme+'://'+item.proxy.host+':'+item.proxy.port;
        const existing=unique.get(key);
        if(!existing||((item.score||0)>(existing.score||0)))unique.set(key,item);
      }
    }
    const list=[...unique.values()];
    list.sort((a,b)=>{
      const qa=(a.score||0)+(a.uptime||0)*0.25-(a.latencyMs||5000)*0.004+
        (a.checkedAt?Math.max(0,1-(Date.now()-a.checkedAt)/(12*60*60*1000))*8:0);
      const qb=(b.score||0)+(b.uptime||0)*0.25-(b.latencyMs||5000)*0.004+
        (b.checkedAt?Math.max(0,1-(Date.now()-b.checkedAt)/(12*60*60*1000))*8:0);
      return qb-qa;
    });
    for(const [key,at] of failedCandidates)if(Date.now()-at>10*60*1000)failedCandidates.delete(key);
    const activeFailures={};for(const [key,at] of failedCandidates)activeFailures[key]=at;
    await chrome.storage.local.set({[FAILED_KEY]:activeFailures});
    const available=list.filter(item=>!failedCandidates.has(item.proxy.scheme+'://'+item.proxy.host+':'+item.proxy.port));
    return {list:available.slice(0,MAX_CANDIDATES),sourceStats,total:unique.size,skippedRecentlyFailed:list.length-available.length};
  }
  async function lookup(url,kind){
    const {response,cleanup}=await get(url,2200);
    try{
      if(!response.ok)throw Error(kind+' HTTP '+response.status);
      const data=await response.json();
      const ip=data.ip||data.ip_address;
      const code=data.country_code||data.country_code2||data.country;
      if(!ip||!code)throw Error(kind+' returned incomplete IP data');
      return {provider:kind,ip:String(ip),countryCode:String(code).toUpperCase()};
    }finally{cleanup();}
  }
  async function exitInfo(){
    const providers=[
      ['https://ipapi.co/json/','ipapi.co'],
      ['https://ipwho.is/','ipwho.is'],
      ['https://ipinfo.io/json','ipinfo.io']
    ];
    // Verify the requested country by independent providers. Their IP databases
    // can disagree on the exact address even when they agree on its country.
    let latest=new Map();
    for(let round=0;round<2;round++){
      const settled=await Promise.allSettled(providers.map(([url,name])=>lookup(url,name)));
      for(const item of settled)if(item.status==='fulfilled')latest.set(item.value.provider,item.value);
      const current=[...latest.values()];
      const counts=new Map();
      for(const item of current)counts.set(item.countryCode,(counts.get(item.countryCode)||0)+1);
      const ranked=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
      if(ranked.length&&ranked[0][1]>=2&&(ranked.length===1||ranked[0][1]>ranked[1][1])){
        // Use the same preferred provider for baseline and candidate IP comparison.
        const preferred=current.find(item=>item.provider==='ipapi.co')||current[0];
        return {ip:preferred.ip,countryCode:ranked[0][0],
          ips:Object.fromEntries(current.map(item=>[item.provider,item.ip])),checks:current};
      }
      if(round===0)await delay(350);
    }
    const checks=[...latest.values()];
    if(!checks.length)throw Error('All public IP verification services failed.');
    throw Error('Public IP country verification services still disagree after a retry. No proxy settings were changed.');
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
    if(applyPromise){try{await applyPromise;}catch(_){}}
    const saved=await chrome.storage.local.get([ORIGINAL_KEY,ACTIVE_KEY,PREPARED_KEY]);
    const profileId=await getProfileId();
    if(!saved[ORIGINAL_KEY]){
      const prepared=saved[PREPARED_KEY];
      if(saved[ACTIVE_KEY]&&prepared?.hadActiveProxy===false&&prepared.snapshot?.value){
        await restoreSnapshot(prepared.snapshot);
        await releaseLeases(saved[ACTIVE_KEY]?.leases,profileId);
        await releaseLeases(prepared.leases,prepared.profileId||profileId);
        await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
        return {ok:true,status:'The original route was recovered from the pending connection snapshot. Shared reservations were released.'};
      }
      if(saved[ACTIVE_KEY])throw Error('Geo Sync has an active proxy but no valid original snapshot. Browser proxy settings were left untouched.');
      await releaseLeases(prepared?.leases,prepared?.profileId||profileId);
      await chrome.storage.local.remove(PREPARED_KEY);
      return {ok:true,status:'No Geo Sync proxy was active; browser proxy settings were left unchanged.'};
    }
    await restoreSnapshot(saved[ORIGINAL_KEY]);
    await releaseLeases(saved[ACTIVE_KEY]?.leases,profileId);
    await releaseLeases(saved[PREPARED_KEY]?.leases,profileId);
    await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
    return {ok:true,status:'The previous browser proxy configuration was restored and shared reservations were released.'};
  }
  async function recover(){
    operationGeneration++;
    if(applyPromise){try{await applyPromise;}catch(_){}}
    const saved=await chrome.storage.local.get([ORIGINAL_KEY,ACTIVE_KEY,PREPARED_KEY]);
    const profileId=await getProfileId();
    if(saved[ORIGINAL_KEY]?.value&&typeof saved[ORIGINAL_KEY].value.mode==='string')return restore();
    const active=saved[ACTIVE_KEY],prepared=saved[PREPARED_KEY];
    if(!active){
      await releaseLeases(prepared?.leases,prepared?.profileId||profileId);
      await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
      return {ok:true,status:'Stale Geo Sync records were cleared. Browser proxy settings were not changed.'};
    }
    const current=await proxySnapshot();
    const configured=current.value?.rules?.singleProxy;
    const proxy=active.proxy;
    const sameActiveRoute=!!(proxy&&configured&&proxy.scheme===configured.scheme&&proxy.host===configured.host&&Number(proxy.port)===Number(configured.port));
    if(!sameActiveRoute){
      await releaseLeases(active.leases,active.profileId||profileId);
      await releaseLeases(prepared?.leases,prepared?.profileId||profileId);
      await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
      return {ok:true,status:'The saved active-proxy record was stale. Existing browser proxy settings were preserved and Geo Sync reservations were released.'};
    }
    if(current.levelOfControl!=='controlled_by_this_extension')
      throw Error('The active proxy is not controlled by AutoMate. Browser settings were not changed; check AliasMode or another proxy extension.');
    await chrome.proxy.settings.clear({scope:'regular'});
    await delay(150);
    const after=await chrome.proxy.settings.get({incognito:false});
    if(after.levelOfControl==='controlled_by_this_extension')
      throw Error('Chromium did not release the Geo Sync proxy override. Stored recovery data was kept.');
    await releaseLeases(active.leases,active.profileId||profileId);
    await releaseLeases(prepared?.leases,prepared?.profileId||profileId);
    await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
    return {ok:true,status:'The Geo Sync proxy override was cleared. Chromium has returned to its underlying proxy configuration; verify the AliasMode route before reconnecting.'};
  }
  async function cancelPrepared(){
    const saved=await chrome.storage.local.get(PREPARED_KEY);
    await releaseLeases(saved[PREPARED_KEY]?.leases,saved[PREPARED_KEY]?.profileId);
    await chrome.storage.local.remove(PREPARED_KEY);
    return {ok:true,status:'The verified proxy and its shared reservations were released. Browser proxy settings were not changed.'};
  }
  async function commitPrepared(){
    const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY,PREPARED_KEY]);
    const prepared=saved[PREPARED_KEY];
    if(!prepared?.record?.proxy||!prepared.snapshot?.value||!Array.isArray(prepared.leases)||!prepared.leases.length)
      throw Error('There is no verified proxy waiting for confirmation.');
    if(Date.now()-(prepared.preparedAt||0)>300000){
      await releaseLeases(prepared.leases,prepared.profileId);await chrome.storage.local.remove(PREPARED_KEY);
      throw Error('The prepared proxy reservation expired. Search for a proxy again.');
    }
    const settings=saved[KEY]||{};
    if(!settings.enabled||settings.mode!=='manual'||CODES[settings.country]!==prepared.target){
      await releaseLeases(prepared.leases,prepared.profileId);await chrome.storage.local.remove(PREPARED_KEY);
      throw Error('Geo Sync settings changed after verification. Search for a proxy again.');
    }
    const current=await proxySnapshot();
    if(JSON.stringify(current.value)!==JSON.stringify(prepared.snapshot.value)){
      await releaseLeases(prepared.leases,prepared.profileId);await chrome.storage.local.remove(PREPARED_KEY);
      throw Error('Browser proxy settings changed after verification. The prepared connection was cancelled.');
    }
    const previous=saved[ACTIVE_KEY];
    let commitLeases=prepared.leases,commitProfileId=prepared.profileId;
    try{
      const renewedPrepared=await renewLeaseSet(prepared);
      commitLeases=renewedPrepared.leases;commitProfileId=renewedPrepared.profileId;
      if(!prepared.hadActiveProxy)await chrome.storage.local.set({[ORIGINAL_KEY]:{
        value:prepared.snapshot.value,levelOfControl:prepared.snapshot.levelOfControl,savedAt:Date.now()
      }});
      await setProxy(prepared.record.proxy);
      const exit=await exitInfo();
      if(exit.ip!==prepared.record.ip||exit.countryCode!==prepared.target){
        await restoreSnapshot(prepared.snapshot);
        throw Error('The confirmed proxy failed its final IP or country check. Previous browser proxy settings were restored.');
      }
      const record={...prepared.record,ip:exit.ip,countryCode:exit.countryCode,checkedAt:Date.now(),
        profileId:renewedPrepared.profileId,leases:renewedPrepared.leases};
      const update={[ACTIVE_KEY]:record};
      if(!prepared.hadActiveProxy)update[ORIGINAL_KEY]={value:prepared.snapshot.value,levelOfControl:prepared.snapshot.levelOfControl,savedAt:Date.now()};
      await chrome.storage.local.set(update);await chrome.storage.local.remove(PREPARED_KEY);
      if(previous?.leases)await releaseLeases(previous.leases,previous.profileId);
      return {ok:true,record,status:'Connected and verified: '+record.countryCode+'. Proxy endpoint is reserved for this profile.'};
    }catch(error){
      try{await restoreSnapshot(prepared.snapshot);}catch(_){}
      await releaseLeases(commitLeases,commitProfileId);await chrome.storage.local.remove(PREPARED_KEY);
      throw error;
    }
  }
  async function testCandidate(item,target,baselineIp,operationSnapshot){
    let exit=null,error=null;
    try{await setProxy(item.proxy);exit=await exitInfo();}
    catch(err){error=err;}
    finally{
      try{await restoreSnapshot(operationSnapshot);}
      catch(restoreError){throw Error('Could not restore the profile route after testing a candidate: '+restoreError.message);}
    }
    if(!exit)return {ok:false,error:error?.message||'Proxy verification failed.'};
    if(!exit.countryCode||exit.countryCode!==target)return {ok:false,reason:'Country mismatch or verification disagreement'};
    if(exit.ip===baselineIp)return {ok:false,reason:'Proxy did not change the public IP'};
    return {ok:true,record:{proxy:item.proxy,ip:exit.ip,countryCode:exit.countryCode,
      source:item.source,latencyMs:item.latencyMs,uptime:item.uptime,score:item.score,checkedAt:Date.now()}};
  }
  let applying=false,applyPromise=null,operationGeneration=0;
  async function ensureActiveLeases(record,profileId){
    const renewed=record?.leases?.length
      ?await renewLeaseSet({...record,profileId:record.profileId||profileId})
      :record;
    if(renewed?.leases?.some(lease=>String(lease.resourceKey||'').startsWith('proxy://')))return renewed;
    const endpoint='proxy://'+record.proxy.scheme+'://'+record.proxy.host+':'+record.proxy.port;
    const endpointLease=await reserveResource(endpoint);
    if(!endpointLease)throw Error('The currently active proxy endpoint is already reserved by another browser profile.');
    return {...record,profileId,leases:[endpointLease]};
  }
  async function apply(options={}){
    const forceNewProxy=options?.forceNewProxy!==false;
    if(applying)throw Error('Geo Sync is already checking a proxy for this browser profile.');
    applying=true;
    const generation=++operationGeneration;
    const run=(async()=>{
      let operationSnapshot=null,pendingLeases=[];
      try{
        const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY,ORIGINAL_KEY]),settings=saved[KEY]||{};
        if(!settings.enabled)throw Error('Turn on Geo Sync before connecting.');
        const target=CODES[settings.country];if(!target)throw Error('Unsupported country.');
        const mode=settings.mode==='manual'?'manual':'automatic';
        const profileId=await getProfileId();
        operationSnapshot=await proxySnapshot();
        let hasActiveProxy=!!saved[ACTIVE_KEY];
        const originalSnapshot=saved[ORIGINAL_KEY],activeProxy=saved[ACTIVE_KEY]?.proxy;
        if(hasActiveProxy&&(!originalSnapshot?.value||typeof originalSnapshot.value.mode!=='string'))
          throw Error('Geo Sync has an active proxy but its original browser proxy snapshot is missing or invalid. Browser settings were left unchanged.');
        const currentProxy=operationSnapshot.value?.rules?.singleProxy;
        const sameActiveRoute=!!(activeProxy&&currentProxy&&activeProxy.scheme===currentProxy.scheme&&
          activeProxy.host===currentProxy.host&&Number(activeProxy.port)===Number(currentProxy.port));
        const activeEndpointKey=activeProxy?'proxy://'+activeProxy.scheme+'://'+activeProxy.host+':'+activeProxy.port:'';
        let baseline,recoveredFromDeadProxy=false;
        try{baseline=await exitInfo();}
        catch(error){
          if(!hasActiveProxy||!sameActiveRoute||!originalSnapshot?.value)
            throw Error('Could not verify the current public IP before testing proxies. The existing browser connection was left unchanged: '+error.message);
          await markCandidateFailed(activeEndpointKey);
          await restoreSnapshot(originalSnapshot);
          await releaseLeases(saved[ACTIVE_KEY]?.leases,profileId);
          await chrome.storage.local.remove([ACTIVE_KEY,ORIGINAL_KEY]);
          operationSnapshot=originalSnapshot;hasActiveProxy=false;recoveredFromDeadProxy=true;
          try{baseline=await exitInfo();}
          catch(retryError){throw Error('The active proxy stopped responding. Geo Sync restored the original browser route, but could not verify its public IP to search for a replacement: '+retryError.message);}
        }
        if(forceNewProxy&&sameActiveRoute&&activeEndpointKey)await markCandidateFailed(activeEndpointKey);
        if(sameActiveRoute&&!forceNewProxy&&baseline.countryCode===target){
          const active=await ensureActiveLeases(saved[ACTIVE_KEY],profileId);
          await chrome.storage.local.set({[ACTIVE_KEY]:active});
          await setRuntimeStatus('Connected','Proxy is responding and the selected country is verified.');
          return {ok:true,checked:0,record:active,status:'Already connected and verified: '+target+'. Its proxy endpoint is reserved for this profile.'};
        }
        const pool=await candidates(target);
        if(!pool.list.length){
          if(forceNewProxy&&sameActiveRoute&&!recoveredFromDeadProxy&&baseline.countryCode===target){
            await setRuntimeStatus('Connected','The current proxy is still working. No different replacement is available right now.');
            return {ok:true,record:saved[ACTIVE_KEY],status:'The current proxy remains connected; no different replacement is currently available.',sources:pool.sourceStats};
          }
          await setRuntimeStatus('Disconnected','No usable proxy candidates are currently available. The browser route was left unchanged.');
          return {ok:false,status:'No usable proxy candidates were found for the selected country. The existing browser connection was left unchanged.',sources:pool.sourceStats};
        }
        let checked=0,selected=null;
        for(const item of pool.list){
          if(checked>=MAX_TESTS)break;
          const endpointKey='proxy://'+item.proxy.scheme+'://'+item.proxy.host+':'+item.proxy.port;
          const endpointLease=await reserveResource(endpointKey);
          if(!endpointLease)continue;
          pendingLeases.push(endpointLease);
          checked++;
          const tested=await testCandidate(item,target,baseline.ip,operationSnapshot);
          if(generation!==operationGeneration)throw Error('Geo Sync connection attempt was cancelled.');
          if(!tested.ok){
            await markCandidateFailed(endpointKey);
            await releaseLeases([endpointLease],profileId);
            pendingLeases=pendingLeases.filter(lease=>lease.leaseId!==endpointLease.leaseId);
            continue;
          }
          // Only the proxy endpoint is exclusive between profiles. Different
          // endpoints are allowed to report the same public exit IP.
          await clearCandidateFailure(endpointKey);
          selected={...tested.record,profileId,leases:[endpointLease]};
          break;
        }
        if(!selected){
          await releaseLeases(pendingLeases,profileId);pendingLeases=[];
          if(forceNewProxy&&sameActiveRoute&&!recoveredFromDeadProxy&&baseline.countryCode===target){
            await setRuntimeStatus('Connected','The current proxy is still working. No different replacement passed verification.');
            return {ok:true,checked,record:saved[ACTIVE_KEY],status:'The current proxy remains connected; no different replacement passed verification.',sources:pool.sourceStats,candidateCount:pool.total};
          }
          await setRuntimeStatus('Disconnected','No replacement proxy passed verification. The previous browser route was left unchanged.');
          return {ok:false,checked,status:'No available proxy endpoint passed verification for '+settings.country+'. Other profiles keep their reservations; your existing browser route was left unchanged.',sources:pool.sourceStats,candidateCount:pool.total};
        }
        if(generation!==operationGeneration)throw Error('Geo Sync connection attempt was cancelled.');
        if(mode==='manual'){
          const prepared={record:selected,target,snapshot:operationSnapshot,hadActiveProxy:hasActiveProxy,
            profileId,leases:selected.leases,preparedAt:Date.now()};
          await chrome.storage.local.set({[PREPARED_KEY]:prepared});
          pendingLeases=[];
          return {ok:true,prepared:true,checked,record:selected,
            status:'A proxy passed the live IP and country checks. It is reserved for this profile; confirm to connect.',
            sources:pool.sourceStats,candidateCount:pool.total};
        }
        try{
          if(!hasActiveProxy)await chrome.storage.local.set({[ORIGINAL_KEY]:{
            value:operationSnapshot.value,levelOfControl:operationSnapshot.levelOfControl,savedAt:Date.now()
          }});
          await setProxy(selected.proxy);
          const finalExit=await exitInfo();
          if(finalExit.countryCode!==target){
            await restoreSnapshot(operationSnapshot);
            await releaseLeases(selected.leases,profileId);pendingLeases=[];
            if(!hasActiveProxy)await chrome.storage.local.remove(ORIGINAL_KEY);
            return {ok:false,checked,status:'The final connection check did not match '+settings.country+'. Previous proxy settings were restored; no other profile reservation was changed.'};
          }
          selected.ip=finalExit.ip;selected.countryCode=finalExit.countryCode;selected.checkedAt=Date.now();
          const activeState={[ACTIVE_KEY]:selected};
          if(!hasActiveProxy)activeState[ORIGINAL_KEY]={value:operationSnapshot.value,levelOfControl:operationSnapshot.levelOfControl,savedAt:Date.now()};
          await chrome.storage.local.set(activeState);
          if(saved[ACTIVE_KEY]?.leases)await releaseLeases(saved[ACTIVE_KEY].leases,saved[ACTIVE_KEY].profileId);
          pendingLeases=[];
          await setRuntimeStatus('Connected','Proxy is connected and the selected country is verified.');
          return {ok:true,checked,record:selected,status:'Connected and verified: '+target+'. This proxy endpoint is reserved for this browser profile.',sources:pool.sourceStats,candidateCount:pool.total};
        }catch(error){
          try{await restoreSnapshot(operationSnapshot);}catch(_){}
          await releaseLeases(selected.leases,profileId);pendingLeases=[];
          if(!hasActiveProxy)await chrome.storage.local.remove(ORIGINAL_KEY);
          throw Error('Final proxy verification failed. Previous browser proxy settings were restored: '+error.message);
        }
      }catch(error){
        if(pendingLeases.length)await releaseLeases(pendingLeases);
        await setRuntimeStatus('Disconnected',error.message||'Proxy connection failed.');
        throw error;
      }
    })();
    applyPromise=run;
    try{return await run;}
    finally{applying=false;applyPromise=null;}
  }
  let monitorPromise=null;
  async function monitorActiveProxy(){
    if(monitorPromise)return monitorPromise;
    monitorPromise=(async()=>{
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]);
      const active=saved[ACTIVE_KEY],settings=saved[KEY]||{};
      if(!settings.enabled||!active?.proxy)return;
      const target=CODES[settings.country];
      await setRuntimeStatus('Checking','Checking the active proxy connection.');
      try{
        const snapshot=await proxySnapshot(),route=snapshot.value?.rules?.singleProxy;
        const matches=route&&route.scheme===active.proxy.scheme&&route.host===active.proxy.host&&Number(route.port)===Number(active.proxy.port);
        if(!matches){
          await setRuntimeStatus('Disconnected','The browser proxy settings no longer match the active Geo Sync proxy. Automatic recovery was paused to avoid overriding another route.');
          return;
        }
        const exit=await exitInfo();
        if(exit.countryCode!==target)throw Error('The active proxy exit country changed from '+target+' to '+exit.countryCode+'.');
        const updated={...active,ip:exit.ip,countryCode:exit.countryCode,checkedAt:Date.now()};
        await chrome.storage.local.set({[ACTIVE_KEY]:updated});
        await setRuntimeStatus('Connected','Proxy is responding and the selected country is verified.');
      }catch(error){
        await setRuntimeStatus('Reconnecting','The active proxy stopped responding. Searching for a different proxy in '+(settings.country||target||'the selected country')+'.');
        try{
          const result=await apply({forceNewProxy:true});
          if(result?.ok&&result.record&&!result.prepared)
            await setRuntimeStatus('Connected','A replacement proxy is connected and verified.');
          else await setRuntimeStatus('Disconnected',result?.status||'No replacement proxy is currently available.');
        }catch(recoveryError){
          await setRuntimeStatus('Disconnected','Automatic reconnection failed: '+recoveryError.message);
        }
      }
    })().finally(()=>{monitorPromise=null;});
    return monitorPromise;
  }
  chrome.alarms?.create('geo-sync-proxy-monitor',{periodInMinutes:1});
  chrome.alarms?.onAlarm.addListener(alarm=>{
    if(alarm?.name==='geo-sync-proxy-monitor')monitorActiveProxy().catch(error=>setRuntimeStatus('Disconnected',error.message));
  });
  chrome.runtime?.onStartup?.addListener(()=>monitorActiveProxy().catch(()=>{}));
  globalThis.AutoMateGeoSync={
    apply,restore,recover,commitPrepared,cancelPrepared,monitorActiveProxy,
    async status(){
      const saved=await chrome.storage.local.get([KEY,ACTIVE_KEY]);
      const level=await chrome.proxy.settings.get({incognito:false});
      let coordinatorAvailable=false;
      try{coordinatorAvailable=!!(await coordinatorRequest({operation:'health'})).ok;}catch(_){}
      return {ok:true,active:saved[ACTIVE_KEY]||null,enabled:!!saved[KEY]?.enabled,proxyLevel:level.levelOfControl||'unknown',coordinatorAvailable};
    }
  };
})();
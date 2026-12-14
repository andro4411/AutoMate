'use strict';
(() => {
  const KEY='geoSyncLocation';
  const $=id=>document.getElementById(id);
  const countries=[{"name":"United States","code":"US","lat":39.5,"lon":-98.35,"zoom":4},{"name":"United Kingdom","code":"GB","lat":54.5,"lon":-3.2,"zoom":5},{"name":"Germany","code":"DE","lat":51.2,"lon":10.4,"zoom":5},{"name":"France","code":"FR","lat":46.2,"lon":2.2,"zoom":5},{"name":"South Korea","code":"KR","lat":36.4,"lon":127.9,"zoom":6},{"name":"Georgia","code":"GE","lat":42.1,"lon":43.5,"zoom":6},{"name":"Israel","code":"IL","lat":31.5,"lon":34.8,"zoom":7},{"name":"Ukraine","code":"UA","lat":48.4,"lon":31.2,"zoom":5},{"name":"Poland","code":"PL","lat":52.1,"lon":19.1,"zoom":5},{"name":"Spain","code":"ES","lat":40.2,"lon":-3.7,"zoom":5},{"name":"Italy","code":"IT","lat":42.8,"lon":12.8,"zoom":5},{"name":"Netherlands","code":"NL","lat":52.2,"lon":5.3,"zoom":7},{"name":"Belgium","code":"BE","lat":50.6,"lon":4.7,"zoom":7},{"name":"Switzerland","code":"CH","lat":46.8,"lon":8.2,"zoom":7},{"name":"Austria","code":"AT","lat":47.6,"lon":14.1,"zoom":6},{"name":"Greece","code":"GR","lat":39.1,"lon":22.9,"zoom":6},{"name":"Turkey","code":"TR","lat":39,"lon":35,"zoom":5},{"name":"Romania","code":"RO","lat":45.9,"lon":24.9,"zoom":6},{"name":"Bulgaria","code":"BG","lat":42.7,"lon":25.5,"zoom":6},{"name":"Czechia","code":"CZ","lat":49.8,"lon":15.5,"zoom":6},{"name":"Hungary","code":"HU","lat":47.2,"lon":19.5,"zoom":6},{"name":"Portugal","code":"PT","lat":39.6,"lon":-8,"zoom":6},{"name":"Ireland","code":"IE","lat":53.2,"lon":-8,"zoom":6},{"name":"Norway","code":"NO","lat":64.5,"lon":11,"zoom":4},{"name":"Sweden","code":"SE","lat":62,"lon":15,"zoom":4},{"name":"Finland","code":"FI","lat":64,"lon":26,"zoom":4},{"name":"Denmark","code":"DK","lat":56,"lon":9.5,"zoom":6},{"name":"Canada","code":"CA","lat":56,"lon":-106,"zoom":3},{"name":"Mexico","code":"MX","lat":23.6,"lon":-102.5,"zoom":4},{"name":"Brazil","code":"BR","lat":-10,"lon":-52,"zoom":3},{"name":"Argentina","code":"AR","lat":-38,"lon":-64,"zoom":3},{"name":"Japan","code":"JP","lat":36.2,"lon":138.2,"zoom":5},{"name":"India","code":"IN","lat":22.5,"lon":79,"zoom":4},{"name":"United Arab Emirates","code":"AE","lat":24.2,"lon":54.3,"zoom":6},{"name":"Saudi Arabia","code":"SA","lat":23.9,"lon":45,"zoom":4},{"name":"Egypt","code":"EG","lat":26.8,"lon":30.8,"zoom":5},{"name":"South Africa","code":"ZA","lat":-29,"lon":24,"zoom":4},{"name":"Australia","code":"AU","lat":-25,"lon":134,"zoom":3},{"name":"New Zealand","code":"NZ","lat":-41,"lon":174,"zoom":5},{"name":"Singapore","code":"SG","lat":1.35,"lon":103.8,"zoom":10},{"name":"Thailand","code":"TH","lat":15.8,"lon":101,"zoom":5},{"name":"Indonesia","code":"ID","lat":-2,"lon":118,"zoom":4},{"name":"Malaysia","code":"MY","lat":4.2,"lon":102,"zoom":5},{"name":"Philippines","code":"PH","lat":12.9,"lon":122.8,"zoom":5},{"name":"Vietnam","code":"VN","lat":16.2,"lon":107.8,"zoom":5},{"name":"China","code":"CN","lat":35.9,"lon":104.2,"zoom":3},{"name":"Taiwan","code":"TW","lat":23.7,"lon":121,"zoom":7},{"name":"Hong Kong","code":"HK","lat":22.3,"lon":114.2,"zoom":10},{"name":"Kazakhstan","code":"KZ","lat":48,"lon":67,"zoom":3},{"name":"Armenia","code":"AM","lat":40.1,"lon":45,"zoom":7},{"name":"Azerbaijan","code":"AZ","lat":40.4,"lon":47.7,"zoom":7},{"name":"Moldova","code":"MD","lat":47,"lon":28.5,"zoom":7},{"name":"Serbia","code":"RS","lat":44,"lon":20.8,"zoom":6},{"name":"Croatia","code":"HR","lat":45.1,"lon":15.2,"zoom":6},{"name":"Cyprus","code":"CY","lat":35.1,"lon":33.3,"zoom":8}];
  const byCode=new Map(countries.map(c=>[c.code,c]));
  globalThis.AutoMateGeoCountryList=countries;
  globalThis.AutoMateGeoCountries=Object.fromEntries(countries.map(c=>[c.name,{label:c.name,code:c.code,latitude:c.lat,longitude:c.lon,zoom:c.zoom}]));
  const defaults={enabled:false,countryCode:'IL',country:'Israel',city:'Tel Aviv',latitude:32.0853,longitude:34.7818,accuracy:30,zoom:13};
  let settings={...defaults},center={lat:defaults.latitude,lon:defaults.longitude},zoom=13;
  let tileOrigin={left:0,top:0},drag=null,searchTimer=null,searchAbort=null,saveBusy=false,pendingSave=false;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const validPoint=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
  function worldPoint(lat,lon,z){
    const n=2**z, x=(lon+180)/360*n;
    const r=clamp(lat,-85.05112878,85.05112878)*Math.PI/180;
    const y=(1-Math.asinh(Math.tan(r))/Math.PI)/2*n;
    return {x:x*256,y:y*256};
  }
  function geoPoint(px,py,z){
    const n=2**z, x=px/256, y=py/256;
    const lon=x/n*360-180;
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
    return {lat:clamp(lat,-85.05112878,85.05112878),lon:((lon+540)%360)-180};
  }
  function renderMap(){
    const map=$('geoLocationMap');if(!map)return;
    const w=map.clientWidth,h=map.clientHeight;if(!w||!h)return;
    const z=clamp(Math.round(zoom),2,18),n=2**z;
    const c=worldPoint(center.lat,center.lon,z),left=c.x-w/2,top=c.y-h/2;
    tileOrigin={left,top};
    map.replaceChildren();
    const layer=document.createElement('div');layer.className='geo-map-tile-layer';map.append(layer);
    const sx=Math.floor(left/256),sy=Math.floor(top/256),ex=Math.floor((left+w)/256),ey=Math.floor((top+h)/256);
    for(let ty=sy;ty<=ey;ty++){
      if(ty<0||ty>=n)continue;
      for(let tx=sx;tx<=ex;tx++){
        const wrapped=((tx%n)+n)%n,img=document.createElement('img');
        img.className='geo-map-tile';img.alt='';img.draggable=false;
        img.src='https://tile.openstreetmap.org/'+z+'/'+wrapped+'/'+ty+'.png';
        img.style.left=(tx*256-left)+'px';img.style.top=(ty*256-top)+'px';
        layer.append(img);
      }
    }
    const p=worldPoint(settings.latitude,settings.longitude,z),marker=document.createElement('div');
    marker.className='geo-map-marker';marker.style.left=(p.x-left)+'px';marker.style.top=(p.y-top)+'px';
    layer.append(marker);
    $('geoLocationZoom').textContent='Zoom '+z;
  }
  function setPoint(lat,lon,{move=true,save=true}={}){
    if(!validPoint(lat,lon))return;
    settings.latitude=Number(lat.toFixed(7));settings.longitude=Number(lon.toFixed(7));
    if(move)center={lat:settings.latitude,lon:settings.longitude};
    $('geoLocationLat').value=settings.latitude.toFixed(6);
    $('geoLocationLon').value=settings.longitude.toFixed(6);
    renderMap();
    if(save)void persist();
  }
  function status(message,error=false){const el=$('geoLocationStatus');if(el){el.textContent=message;el.classList.toggle('is-error',error);}}
  async function persist(){
    if(saveBusy){pendingSave=true;return;}saveBusy=true;
    try{
      settings.country=byCode.get(settings.countryCode)?.name||settings.country;
      settings.accuracy=clamp(Number(settings.accuracy)||30,1,10000);
      settings.zoom=clamp(Math.round(zoom),2,18);
      const stored=await chrome.storage.local.get('geoSyncSettings');
      const proxySettings={...(stored.geoSyncSettings||{}),country:settings.country};
      await chrome.storage.local.set({[KEY]:settings,geoSyncSettings:proxySettings});
      const result=await chrome.runtime.sendMessage({type:'GEO_LOCATION_UPDATE',location:settings});
      if(result?.error||result?.ok===false)throw new Error(result.error||'Could not apply browser geolocation.');
      status(settings.enabled
        ?'Location saved and applied to '+(result.applied||0)+' open tabs.'
        :'Location saved. Browser geolocation override is off.');
    }catch(error){status('Could not save location: '+error.message,true);}
    finally{saveBusy=false;if(pendingSave){pendingSave=false;void persist();}}
  }
  function selectCountry(code){
    const c=byCode.get(code);if(!c)return;
    settings.countryCode=c.code;settings.country=c.name;settings.city='';
    $('geoLocationCountry').value=code;$('geoLocationCity').value='';
    center={lat:c.lat,lon:c.lon};zoom=c.zoom;
    setPoint(c.lat,c.lon,{move:false,save:false});renderMap();void persist();
  }
  function suggestions(items){
    const box=$('geoLocationSuggestions');box.replaceChildren();
    if(!items.length){box.hidden=true;return;}
    for(const item of items){
      const p=item.properties||{},coords=item.geometry?.coordinates||[];
      const b=document.createElement('button');b.type='button';b.className='geo-location-suggestion';
      const name=[p.name,p.state,p.country].filter(Boolean).join(', ');
      b.textContent=name||'Unnamed place';
      b.addEventListener('click',()=>{
        const lon=Number(coords[0]),lat=Number(coords[1]);if(!validPoint(lat,lon))return;
        settings.city=p.name||name; $('geoLocationCity').value=settings.city;
        box.hidden=true;zoom=Math.max(13,zoom);setPoint(lat,lon);status('City selected. Click the map to refine the exact point.');
      });
      box.append(b);
    }
    box.hidden=false;
  }
  async function searchCity(){
    const q=$('geoLocationCity').value.trim();
    if(q.length<2){$('geoLocationSuggestions').hidden=true;return;}
    if(searchAbort)searchAbort.abort();searchAbort=new AbortController();
    try{
      const url='https://photon.komoot.io/api/?q='+encodeURIComponent(q)+'&limit=10&lang=en';
      const response=await fetch(url,{signal:searchAbort.signal,cache:'no-store'});
      if(!response.ok)throw new Error('Place search HTTP '+response.status);
      const data=await response.json(),features=(data.features||[]).filter(f=>{
        const code=String(f.properties?.countrycode||'').toUpperCase();
        return !settings.countryCode||code===settings.countryCode;
      });
      suggestions(features);
    }catch(error){if(error.name!=='AbortError')status('City search is unavailable: '+error.message,true);}
  }
  async function reverseLookup(lat,lon){
    try{
      const response=await fetch('https://photon.komoot.io/reverse?lat='+encodeURIComponent(lat)+'&lon='+encodeURIComponent(lon),{cache:'no-store'});
      if(!response.ok)return;
      const data=await response.json(),p=data.features?.[0]?.properties;
      if(p){settings.city=p.name||p.street||p.city||p.county||'Pinned location';$('geoLocationCity').value=settings.city;void persist();}
    }catch(_){}
  }
  function mapClick(event){
    const rect=$('geoLocationMap').getBoundingClientRect();
    const p=geoPoint(tileOrigin.left+event.clientX-rect.left,tileOrigin.top+event.clientY-rect.top,Math.round(zoom));
    setPoint(p.lat,p.lon);void reverseLookup(p.lat,p.lon);
    status('Map point selected. Exact coordinates saved for this profile.');
  }
  function bindMap(){
    const map=$('geoLocationMap');
    map.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,moved:false,cx:center.lon,cy:center.lat};map.setPointerCapture(e.pointerId);});
    map.addEventListener('pointermove',e=>{
      if(!drag)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;
      if(drag.moved){const layer=map.querySelector('.geo-map-tile-layer');if(layer)layer.style.transform='translate('+dx+'px,'+dy+'px)';}
    });
    map.addEventListener('pointerup',e=>{
      if(!drag)return;const moved=drag.moved,dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      const start={lat:drag.cy,lon:drag.cx};drag=null;
      if(moved){const origin=worldPoint(start.lat,start.lon,Math.round(zoom));center=geoPoint(origin.x-dx,origin.y-dy,Math.round(zoom));renderMap();status('Map moved. Click a point to select its coordinates.');}
      else mapClick(e);
    });
    map.addEventListener('pointercancel',()=>{drag=null;});
    map.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom+(e.deltaY<0?1:-1),2,18);renderMap();void persist();},{passive:false});
    $('geoLocationZoomIn').addEventListener('click',()=>{zoom=clamp(zoom+1,2,18);renderMap();void persist();});
    $('geoLocationZoomOut').addEventListener('click',()=>{zoom=clamp(zoom-1,2,18);renderMap();void persist();});
  }
  function render(){
    $('geoLocationEnabled').checked=!!settings.enabled;
    $('geoLocationCountry').value=settings.countryCode;
    $('geoLocationCity').value=settings.city||'';
    $('geoLocationAccuracy').value=settings.accuracy;
    $('geoLocationLat').value=Number(settings.latitude).toFixed(6);
    $('geoLocationLon').value=Number(settings.longitude).toFixed(6);
    center={lat:Number(settings.latitude),lon:Number(settings.longitude)};zoom=clamp(Number(settings.zoom)||13,2,18);
    renderMap();
    const enabled=!!settings.enabled;
    $('geoLocationCity').closest('label').hidden=!enabled;
    $('geoLocationMapToolbar').hidden=!enabled;
    $('geoLocationMap').hidden=!enabled;
    $('geoLocationCoordinateGrid').hidden=!enabled;
    $('geoLocationStatus').hidden=!enabled;
    document.querySelector('.geo-location-attribution')?.toggleAttribute('hidden',!enabled);
    $('geoLocationStatus').textContent=enabled?'Browser geolocation is enabled for this profile.':'Choose a country for proxy discovery. Enable browser geolocation to use city or map coordinates.';
  }
  $('geoLocationCountry').replaceChildren(...countries.map(c=>{const o=document.createElement('option');o.value=c.code;o.textContent=c.name;return o;}));
  $('geoLocationEnabled').addEventListener('change',()=>{settings.enabled=$('geoLocationEnabled').checked;void persist();});
  $('geoLocationCountry').addEventListener('change',e=>selectCountry(e.target.value));
  $('geoLocationCity').addEventListener('input',()=>{
    clearTimeout(searchTimer);searchTimer=setTimeout(searchCity,350);
  });
  $('geoLocationCity').addEventListener('keydown',e=>{if(e.key==='Escape')$('geoLocationSuggestions').hidden=true;});
  $('geoLocationAccuracy').addEventListener('change',e=>{settings.accuracy=clamp(Number(e.target.value)||30,1,10000);void persist();});
  for(const id of ['geoLocationLat','geoLocationLon']){
    $(id).addEventListener('change',()=>{
      const lat=Number($('geoLocationLat').value),lon=Number($('geoLocationLon').value);
      if(!validPoint(lat,lon)){status('Enter latitude from −90 to 90 and longitude from −180 to 180.',true);return;}
      setPoint(lat,lon);
    });
  }
  bindMap();
  (async()=>{
    try{
      const saved=await chrome.storage.local.get([KEY,'geoSyncSettings']);
      settings={...defaults,...(saved[KEY]||{})};
      if(!saved[KEY]&&saved.geoSyncSettings?.country){
        const match=countries.find(country=>country.name===saved.geoSyncSettings.country);
        if(match){settings.countryCode=match.code;settings.country=match.name;settings.latitude=match.lat;settings.longitude=match.lon;settings.zoom=match.zoom;}
      }
      if(!byCode.has(settings.countryCode))settings.countryCode=defaults.countryCode;
      settings.country=byCode.get(settings.countryCode)?.name||settings.country;
      if(!validPoint(Number(settings.latitude),Number(settings.longitude))){settings.latitude=defaults.latitude;settings.longitude=defaults.longitude;}
      render();
      await chrome.storage.local.set({geoSyncSettings:{...(saved.geoSyncSettings||{}),country:settings.country}});
      if(settings.enabled)await persist();
    }catch(error){status('Could not load location settings: '+error.message,true);}
  })();
  if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(()=>renderMap());observer.observe($('geoLocationMap'));}
  $('geoSyncTab').addEventListener('click',()=>requestAnimationFrame(renderMap));
  window.addEventListener('resize',()=>renderMap());
})();
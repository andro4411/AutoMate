'use strict';
(() => {
  const KEY = 'geoSyncSettings';
  const defaults = { enabled: false, country: 'Germany', city: 'Frankfurt', mode: 'strict' };
  const countries = Object.fromEntries([["Germany","DE","Berlin|Frankfurt|Munich|Hamburg|Düsseldorf|Stuttgart|Cologne|Leipzig|Dortmund|Bremen|Dresden|Hanover|Nuremberg|Essen|Bonn"],["Georgia","GE","Tbilisi|Batumi|Kutaisi|Rustavi|Zugdidi|Gori"],["United Kingdom","GB","London|Manchester|Birmingham|Edinburgh|Glasgow|Liverpool|Bristol|Leeds|Sheffield|Cardiff|Belfast|Newcastle"],["France","FR","Paris|Marseille|Lyon|Nice|Toulouse|Bordeaux|Lille|Nantes|Strasbourg|Montpellier|Rennes|Grenoble"],["United States","US","New York|Los Angeles|Chicago|Miami|Seattle|San Francisco|Boston|Washington|Dallas|Houston|Atlanta|Denver|Phoenix|San Diego|Las Vegas|Portland|Philadelphia|Austin|Detroit|Orlando"],["Netherlands","NL","Amsterdam|Rotterdam|The Hague|Utrecht|Eindhoven|Groningen|Tilburg"],["Poland","PL","Warsaw|Kraków|Wrocław|Gdańsk|Poznań|Łódź|Szczecin|Katowice|Lublin"],["Ukraine","UA","Kyiv|Lviv|Odesa|Kharkiv|Dnipro|Vinnytsia|Zaporizhzhia|Chernivtsi"],["Israel","IL","Tel Aviv|Jerusalem|Haifa|Beer Sheva|Netanya|Ashdod|Eilat"],["Canada","CA","Toronto|Montreal|Vancouver|Calgary|Ottawa|Edmonton|Winnipeg|Quebec City|Halifax"],["Japan","JP","Tokyo|Osaka|Yokohama|Nagoya|Sapporo|Fukuoka|Kobe|Kyoto|Hiroshima"],["Turkey","TR","Istanbul|Ankara|Izmir|Antalya|Bursa|Adana|Gaziantep|Trabzon"],["Australia","AU","Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Gold Coast|Newcastle"],["Austria","AT","Vienna|Graz|Linz|Salzburg|Innsbruck|Klagenfurt"],["Belgium","BE","Brussels|Antwerp|Ghent|Bruges|Liège|Leuven"],["Brazil","BR","São Paulo|Rio de Janeiro|Brasília|Salvador|Belo Horizonte|Curitiba|Recife|Porto Alegre|Fortaleza"],["Bulgaria","BG","Sofia|Plovdiv|Varna|Burgas|Ruse|Stara Zagora"],["Chile","CL","Santiago|Valparaíso|Concepción|Antofagasta|Viña del Mar"],["China","CN","Beijing|Shanghai|Shenzhen|Guangzhou|Chengdu|Hangzhou|Wuhan|Nanjing|Tianjin|Chongqing"],["Colombia","CO","Bogotá|Medellín|Cali|Barranquilla|Cartagena|Bucaramanga"],["Croatia","HR","Zagreb|Split|Rijeka|Dubrovnik|Osijek"],["Czechia","CZ","Prague|Brno|Ostrava|Plzeň|Liberec|Olomouc"],["Denmark","DK","Copenhagen|Aarhus|Odense|Aalborg|Esbjerg"],["Egypt","EG","Cairo|Alexandria|Giza|Luxor|Sharm El Sheikh|Hurghada"],["Estonia","EE","Tallinn|Tartu|Narva|Pärnu"],["Finland","FI","Helsinki|Espoo|Tampere|Turku|Oulu|Vantaa"],["Greece","GR","Athens|Thessaloniki|Patras|Heraklion|Larissa"],["Hong Kong","HK","Hong Kong|Kowloon|Sha Tin"],["Hungary","HU","Budapest|Debrecen|Szeged|Miskolc|Pécs"],["Iceland","IS","Reykjavik|Kópavogur|Hafnarfjörður"],["India","IN","Mumbai|Delhi|Bengaluru|Hyderabad|Chennai|Kolkata|Pune|Ahmedabad|Jaipur|Surat|Kochi|Lucknow|Indore|Chandigarh|Goa"],["Indonesia","ID","Jakarta|Surabaya|Bandung|Medan|Semarang|Yogyakarta|Denpasar|Makassar"],["Ireland","IE","Dublin|Cork|Galway|Limerick|Waterford"],["Italy","IT","Rome|Milan|Naples|Turin|Florence|Venice|Bologna|Palermo|Genoa|Verona|Bari|Catania"],["Kazakhstan","KZ","Almaty|Astana|Shymkent|Karaganda|Aktobe|Atyrau"],["Latvia","LV","Riga|Daugavpils|Liepāja|Jelgava"],["Lithuania","LT","Vilnius|Kaunas|Klaipėda|Šiauliai"],["Luxembourg","LU","Luxembourg City|Esch-sur-Alzette"],["Malaysia","MY","Kuala Lumpur|George Town|Johor Bahru|Kota Kinabalu|Kuching|Malacca"],["Mexico","MX","Mexico City|Guadalajara|Monterrey|Puebla|Tijuana|Cancún|Mérida|Querétaro"],["Moldova","MD","Chișinău|Bălți|Tiraspol|Cahul"],["Morocco","MA","Casablanca|Rabat|Marrakesh|Tangier|Fes|Agadir"],["Nepal","NP","Kathmandu|Pokhara|Lalitpur|Biratnagar"],["New Zealand","NZ","Auckland|Wellington|Christchurch|Hamilton|Dunedin"],["Norway","NO","Oslo|Bergen|Trondheim|Stavanger|Tromsø"],["Pakistan","PK","Karachi|Lahore|Islamabad|Rawalpindi|Faisalabad|Peshawar|Multan"],["Philippines","PH","Manila|Quezon City|Cebu City|Davao|Makati|Taguig|Iloilo"],["Portugal","PT","Lisbon|Porto|Braga|Coimbra|Faro|Funchal"],["Romania","RO","Bucharest|Cluj-Napoca|Timișoara|Iași|Constanța|Brașov"],["Russia","RU","Moscow|Saint Petersburg|Kazan|Novosibirsk|Yekaterinburg|Nizhny Novgorod|Samara|Sochi|Vladivostok|Rostov-on-Don|Krasnodar|Ufa"],["Saudi Arabia","SA","Riyadh|Jeddah|Mecca|Medina|Dammam|Khobar"],["Serbia","RS","Belgrade|Novi Sad|Niš|Kragujevac"],["Singapore","SG","Singapore"],["Slovakia","SK","Bratislava|Košice|Žilina|Nitra"],["Slovenia","SI","Ljubljana|Maribor|Celje|Koper"],["South Africa","ZA","Johannesburg|Cape Town|Durban|Pretoria|Port Elizabeth|Bloemfontein"],["South Korea","KR","Seoul|Busan|Incheon|Daegu|Daejeon|Gwangju|Suwon"],["Spain","ES","Madrid|Barcelona|Valencia|Seville|Málaga|Bilbao|Alicante|Zaragoza|Granada|Palma"],["Sweden","SE","Stockholm|Gothenburg|Malmö|Uppsala|Västerås|Örebro"],["Switzerland","CH","Zurich|Geneva|Basel|Bern|Lausanne|Lugano"],["Taiwan","TW","Taipei|Kaohsiung|Taichung|Tainan|Hsinchu"],["Thailand","TH","Bangkok|Chiang Mai|Phuket|Pattaya|Nonthaburi|Khon Kaen"],["United Arab Emirates","AE","Dubai|Abu Dhabi|Sharjah|Ajman|Al Ain|Ras Al Khaimah"],["Vietnam","VN","Ho Chi Minh City|Hanoi|Da Nang|Hai Phong|Can Tho|Nha Trang"],["Argentina","AR","Buenos Aires|Córdoba|Rosario|Mendoza|La Plata|Mar del Plata"],["Peru","PE","Lima|Arequipa|Trujillo|Cusco|Chiclayo"],["Qatar","QA","Doha|Al Rayyan|Al Wakrah"],["Bangladesh","BD","Dhaka|Chittagong|Khulna|Rajshahi|Sylhet"],["Kenya","KE","Nairobi|Mombasa|Kisumu|Nakuru"],["Nigeria","NG","Lagos|Abuja|Kano|Ibadan|Port Harcourt"],["Ghana","GH","Accra|Kumasi|Tamale|Takoradi"],["Ethiopia","ET","Addis Ababa|Dire Dawa|Mekelle|Gondar"],["Armenia","AM","Yerevan|Gyumri|Vanadzor"],["Azerbaijan","AZ","Baku|Ganja|Sumqayit"],["Albania","AL","Tirana|Durrës|Vlorë|Shkodër"],["Bosnia and Herzegovina","BA","Sarajevo|Banja Luka|Mostar|Tuzla"],["Montenegro","ME","Podgorica|Budva|Nikšić|Kotor"],["North Macedonia","MK","Skopje|Bitola|Ohrid|Kumanovo"],["Belarus","BY","Minsk|Gomel|Brest|Grodno"],["Cyprus","CY","Nicosia|Limassol|Larnaca|Paphos"],["Malta","MT","Valletta|Sliema|St. Julian's"],["Tunisia","TN","Tunis|Sfax|Sousse|Kairouan"],["Algeria","DZ","Algiers|Oran|Constantine|Annaba"],["Uruguay","UY","Montevideo|Salto|Paysandú"],["Costa Rica","CR","San José|Alajuela|Cartago|Heredia"],["Panama","PA","Panama City|Colón|David"],["Dominican Republic","DO","Santo Domingo|Santiago de los Caballeros|Punta Cana"],["Ecuador","EC","Quito|Guayaquil|Cuenca|Manta"],["Paraguay","PY","Asunción|Ciudad del Este|Encarnación"],["Bolivia","BO","La Paz|Santa Cruz|Cochabamba|Sucre"],["Jamaica","JM","Kingston|Montego Bay|Spanish Town"],["Lebanon","LB","Beirut|Tripoli|Sidon|Byblos"],["Jordan","JO","Amman|Aqaba|Irbid|Zarqa"],["Iraq","IQ","Baghdad|Erbil|Basra|Mosul"],["Iran","IR","Tehran|Mashhad|Isfahan|Shiraz|Tabriz"],["Cambodia","KH","Phnom Penh|Siem Reap|Battambang"],["Laos","LA","Vientiane|Luang Prabang|Pakse"],["Sri Lanka","LK","Colombo|Kandy|Galle|Jaffna"],["Mongolia","MN","Ulaanbaatar|Erdenet|Darkhan"],["Uzbekistan","UZ","Tashkent|Samarkand|Bukhara|Namangan"],["Kyrgyzstan","KG","Bishkek|Osh|Jalal-Abad"],["Tajikistan","TJ","Dushanbe|Khujand|Kulob"],["Turkmenistan","TM","Ashgabat|Turkmenabat|Mary"],["Afghanistan","AF","Kabul|Herat|Kandahar|Mazar-i-Sharif"]].map(([label,code,cityList])=>[label,{label,code,cities:cityList.split('|').map(city=>[city,city])}]));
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
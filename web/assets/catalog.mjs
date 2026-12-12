import { BEIJING, hasPoint, nearbyPlaces, validatePlaces } from './nearby.mjs';
import { navigationLinks, toWgs84 } from './navigation.mjs';
import { rankPlaces, overall, distance } from './ranking.mjs';
let drawToken=0;const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),tasteKey='mooneaten-taste-v4';
let places=[],profile=null,position=null,loaded=false,loadPromise=null,timer,foodMap,markerLayer,leafletPromise,renderSeq=0,lastCamera=null,mapContext=null,source="waiting",invalidCount=0;
try{const v=JSON.parse(localStorage.getItem(tasteKey));if(v&&[0,1,2,3,4].includes(v.spicy)&&[0,1,2,3,4].includes(v.sweet)&&[0,1,2,3,4].includes(v.rich)&&[30,60,120,100000].includes(v.budget)&&Array.isArray(v.avoid))profile=v}catch{}
const toast=m=>{$('#toast').textContent=m;$('#toast').classList.add('visible');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('visible'),3000)},distanceText=km=>km===null?'':km<1?Math.round(km*1000)+' 米':km.toFixed(1)+' 公里',cards=(recommend=false)=>rankPlaces(places.map(p=>hasPoint(p)?p:{...p,lat:null,lng:null}),recommend?profile:null,null,0,'match')
  .filter(matchesFilters).map(p=>({...p,km:position&&hasPoint(p)?distance(position,p):null}));
const mapPage = document.documentElement.dataset.page==='map';
let selectedId = new URLSearchParams(location.search).get('place');
const radiusSelect = $('#map-radius');
const locationKey='mooneaten-session-point';
try { const saved=JSON.parse(sessionStorage.getItem(locationKey)); if(hasPoint(saved))position=saved; } catch {}
function setPoint(next) {
  position=next; if(next&&selectedId){selectedId=null;history.replaceState(null,'',location.pathname);} mapContext=null; lastCamera=null;
  try { if(next)sessionStorage.setItem(locationKey,JSON.stringify(next));else sessionStorage.removeItem(locationKey); }catch{}
  render();
}
async function readData(path) {
  const response=await fetch(path,{signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('无法读取数据：'+response.status);
  return response.json();
}
const safeNavigation=p=>hasPoint(p)&&!p.isDemo?navigationLinks(p,navigator.userAgent):null;
const externalLink=(p,nav,button=false)=>nav?'<a '+(button?'class="gold-button" ':'')+'href="'+esc(nav.system)+'">'+esc(button?nav.systemLabel:nav.coordinateText)+' ↗</a>':'';
const localLink=p=>hasPoint(p)?'<a class="view-map" href="'+mapLink(p)+'">地图 ↗</a>':'';
const mapLinks=(p,nav)=>externalLink(p,nav,true)+(hasPoint(p)?'<a href="'+mapLink(p)+'">在地图中查看 ↗</a>':'');
const infoTag=p=>p.isDemo?'示例 · '+p.cuisine:p.cuisine;;
function placeCard(p,i){
  const nav=safeNavigation(p),dish=p.dishes[0],n=String(i+1).padStart(2,'0');
  return '<article class="card atlas-card" style="--order:'+Math.min(i,5)+'"><div class="visual atlas-visual">'+
    photo(p.image,p.name)+'<div class="phase-chart" aria-hidden="true"><i></i><i></i><i></i><b></b></div>'+
    '<span class="atlas-index">NO. '+n+'</span><span class="atlas-visual-tag">'+esc(p.city)+'</span></div>'+
    '<div class="card-main"><p class="atlas-kicker">'+esc(infoTag(p))+'</p><div class="score-row"><h2 class="place-name">'+esc(p.name)+'</h2><span class="rating">'+overall(p).toFixed(1)+'</span></div>'+
    '<p class="meta">人均 ¥'+p.price+(p.km===null?'':' · '+distanceText(p.km))+'</p><div class="dish"><span>'+esc(dish.name)+'</span><small>'+dish.score.toFixed(1)+' / 10</small></div></div>'+
    '<div class="location"><button data-detail="'+esc(p.id)+'" aria-label="查看 '+esc(p.name)+' 详情">展开食录 <span aria-hidden="true">↗</span></button>'+localLink(p)+externalLink(p,nav)+'</div></article>';
}
function loadLeaflet(){if(window.L)return Promise.resolve(window.L);if(leafletPromise)return leafletPromise;leafletPromise=new Promise((resolve,reject)=>{const css=document.createElement('link');css.rel='stylesheet';css.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';document.head.append(css);const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';script.onload=()=>window.L?resolve(window.L):reject(Error('地图加载失败'));script.onerror=()=>{leafletPromise=null;script.remove();css.remove();reject(Error('地图加载失败'));};document.head.append(script)});return leafletPromise}
async function renderMap(visible){
 const seq=++renderSeq,target=$('#food-map');
 const targetPlace=places.find(p=>p.id===selectedId&&hasPoint(p));
 const anchor=targetPlace || position || BEIJING;
 const radius=Number(radiusSelect.value);
 const items=nearbyPlaces(visible,anchor,radius);
 const label=targetPlace?targetPlace.name:position?'你设置的位置':'北京 · 天安门';
 const key=[anchor.lat,anchor.lng,anchor.coordinateSystem,radius].join(',');
 $('#map-context').textContent=label+' 为中心 · 直线 '+radius+' 公里 · '+(source==='demo'?'示例店铺':source==='failed'?'店铺数据读取失败':'店铺');
 $('#reset-map-location').hidden=!position&&!targetPlace;
 $('#map-count').textContent=String(items.length).padStart(2,'0')+' 家';
 $('#nearby-list').innerHTML=items.length?items.map((p,i)=>'<button class="nearby-row" data-map-focus="'+esc(p.id)+'"><span>'+String(i+1).padStart(2,'0')+'</span><strong>'+esc(p.name)+'</strong><small>'+esc(infoTag(p))+'</small><b>'+distanceText(p.mapKm)+'</b></button>').join(''):
  '<p class="nearby-empty">'+(source==='failed'?'暂时无法读取店铺。<button class="text-button" data-retry>重试读取</button>':'这个范围没有匹配店铺。可以扩大距离或调整筛选。')+'</p>';
 $('#nearby-list').onclick=event=>{
  const button=event.target.closest('[data-map-focus]');
  if(event.target.closest('[data-retry]'))return loadCatalog();
  if(!button)return;
  const found=items.find(p=>p.id===button.dataset.mapFocus);
  if(!found)return;
  if(foodMap&&mapContext?.markers.has(found.id)) {
   const next=[found.point.lat,found.point.lng];
   foodMap.setView(next,Math.max(foodMap.getZoom(),14),{animate:!matchMedia('(prefers-reduced-motion: reduce)').matches});
   mapContext.markers.get(found.id).openTooltip();
  }
  showDetail(found);
 };
 try {
  const L=await loadLeaflet(); if(seq!==renderSeq)return;
  if(!foodMap) {
   target.replaceChildren();
   foodMap=L.map(target,{minZoom:9,maxZoom:18,zoomSnap:.25,scrollWheelZoom:false}).setView([BEIJING.lat,BEIJING.lng],12);
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(foodMap);
   markerLayer=L.layerGroup().addTo(foodMap);
   new ResizeObserver(()=>foodMap.invalidateSize({pan:false})).observe(target);
  }
  markerLayer.clearLayers();
  const wgs=toWgs84(anchor),origin=[wgs.lat,wgs.lng];
  const guide=L.circle(origin,{radius:radius*1000,color:'#dca85e',weight:1,dashArray:'4 7',fillOpacity:.04,interactive:false}).addTo(markerLayer);
  L.circleMarker(origin,{radius:4,color:'#ccdbad',weight:2,fillOpacity:1,interactive:false}).addTo(markerLayer);
  const markers=new Map();
  for(const p of items) {
   const selected=p.id===selectedId;
   const marker=L.circleMarker([p.point.lat,p.point.lng],{radius:selected?10:7,color:'#f4d89b',weight:selected?3:2,fillColor:selected?'#ddac69':'#18130b',fillOpacity:1}).addTo(markerLayer);
   marker.bindTooltip(esc(p.name)+' · '+distanceText(p.mapKm),{direction:'top'});
   marker.on('click',()=>showDetail(p)); markers.set(p.id,marker);
  }
  mapContext={markers};
  if(key!==lastCamera) {
   foodMap.fitBounds(guide.getBounds(),{padding:[16,16],maxZoom:13,animate:false});
   if(targetPlace&&markers.has(targetPlace.id))markers.get(targetPlace.id).openTooltip();
   lastCamera=key;
  }
  requestAnimationFrame(()=>foodMap.invalidateSize({pan:false}));
 }catch{
  if(seq!==renderSeq)return;
  target.innerHTML='<div class="empty">地图暂时加载失败，仍可使用下方店铺列表。<button class="text-button" id="retry-map">重试地图</button></div>';
  $('#retry-map').onclick=()=>renderMap(cards());
 }
}
function render(){
 if(!loaded)return;
 const list=cards(); $('#filter-count').textContent=list.length+' 家';
 const status=$('#source-status'); status.dataset.state=source;
 status.innerHTML=source==='demo'?'<b>北京示例</b> · 虚构店铺、位置与评分，不作到店参考。':source==='failed'?'<b>正式店铺加载失败</b> <button class="text-button" data-retry>重试</button>':source==='invalid'?'<b>没有可显示的店铺记录</b> · '+invalidCount+' 条未通过校验。':invalidCount?'已跳过 '+invalidCount+' 条不完整记录。':'';
 status.onclick=e=>{if(e.target.closest('[data-retry]'))loadCatalog()};
 $('#cards').innerHTML=list.length?list.map(placeCard).join(''):'<div class="empty">'+(source==='failed'?'暂时无法读取店铺。':'当前筛选下没有匹配的店铺。')+'</div>';
 $('#cards').onclick=e=>{const id=e.target.closest('[data-detail]')?.dataset.detail;if(id){const row=places.find(p=>p.id===id);if(row)showDetail(row);}};
 $('#explore').classList.add('catalog-ready');
 if(mapPage)renderMap(list);
}
function photo(url,alt,cls=''){const safe=typeof url==='string'&&(/^(https:\/\/|data:image\/)/.test(url)||/^\/(?!\/)/.test(url));return safe?'<img class="'+cls+'" src="'+esc(url)+'" alt="'+esc(alt)+'" loading="lazy">':''}
function mapLink(p){return '/map?place='+encodeURIComponent(p.id)}
function showDetail(p){
 const nav=safeNavigation(p),labels={taste:'味道',value:'性价比',environment:'环境',service:'服务'};
 $('#detail').innerHTML='<div class="dialog-top"><h2>'+esc(p.name)+'</h2><button class="close" aria-label="关闭">×</button></div>'+photo(p.image,p.name,'detail-cover')+'<p class="meta">'+esc(p.city)+' · '+esc(infoTag(p))+' · 人均 ¥'+p.price+'</p><div class="score-grid">'+Object.entries(labels).map(([k,label])=>'<div><span>'+label+'</span><strong>'+p.scores[k].toFixed(1)+'</strong></div>').join('')+'</div><p class="detail-review">'+esc(p.review)+'</p><div class="dish-gallery">'+p.dishes.map(d=>'<article class="detail-dish">'+photo(d.image,d.name,'dish-photo')+'<div class="score-row"><h3>'+esc(d.name)+'</h3><strong>'+d.score.toFixed(1)+' / 10</strong></div><p>¥'+d.price+' · 辣 '+d.spicy+'/4 · 甜 '+d.sweet+'/4 · 浓郁 '+d.rich+'/4</p><p>'+esc(d.note)+'</p><p class="ingredients">'+d.ingredients.map(esc).join(' · ')+'</p></article>').join('')+'</div><div class="detail-map">'+mapLinks(p,nav)+'</div>'+(p.isDemo?'<p class="detail-coordinates">虚构示例，未提供到店导航</p>':'');
 $('#detail').showModal();
}
function drawRecommendation(){if(!loaded){loadCatalog().then(()=>{if(loaded)drawRecommendation()});return}const ranked=cards(true);if(!ranked.length){toast('暂无店铺');return}const scored=ranked.map(p=>{const match=profile?(p.match??0)/100:.65,rating=overall(p)/10,nearby=position?1/(1+(p.km??99)/4):.7;return {...p,quality:match*.5+rating*.35+nearby*.15}}).sort((a,b)=>b.quality-a.quality),best=scored[0].quality,pool=scored.filter(p=>p.quality>=best-.14),total=pool.reduce((n,p)=>n+p.quality**5,0);let pick=Math.random()*total;showRecommendation(pool.find(p=>(pick-=p.quality**5)<=0)||pool[0])}
function showRecommendation(p){const dish=p.dishes[0],nav=safeNavigation(p);$('#recommendation').innerHTML='<button class="close recommendation-close" aria-label="关闭">×</button><div class="visual '+(p.image?'':'placeholder')+'">'+(p.image?'<img src="'+esc(p.image)+'" alt="'+esc(p.name)+'">':'<img src="/assets/original-5248a9f7a2ea.svg" alt="">')+'</div><div class="card-main"><span class="tag">RANDOM PICK'+(p.isDemo?' / 示例':'')+'</span><div class="score-row"><h2 class="place-name">'+esc(p.name)+'</h2><span class="rating">'+overall(p).toFixed(1)+'</span></div><p class="meta">'+esc(p.cuisine)+' · ¥'+p.price+(p.km===null?'':' · '+distanceText(p.km))+'</p><div class="dish"><span>'+esc(dish.name)+'</span><small>'+dish.score.toFixed(1)+' / 10</small></div><p class="reason">'+[profile?'口味匹配 '+p.match+'%':'综合评分 '+overall(p).toFixed(1),position?distanceText(p.km):'设置位置后按距离推荐'].join(' · ')+'</p><div class="detail-map">'+externalLink(p,nav,true)+'<button id="open-detail" class="text-button">详情</button></div></div>';$('#open-detail').onclick=()=>{$('#recommendation').close();showDetail(p)};$('#recommendation').showModal()}
function openTaste(){const f=$('#quiz-form');f.reset();if(profile){for(const k of ['spicy','sweet','rich','budget'])$('#quiz input[name="'+k+'"][value="'+profile[k]+'"]').checked=true;$('#quiz input[name=avoid]').value=profile.avoid.join('、')}$('#quiz').showModal()}
async function loadCatalog(){
 if(loadPromise)return loadPromise;
 if(loaded&&source!=='failed')return;
 loadPromise=(async()=>{
  try{
   const {valid,skipped}=validatePlaces(await readData('/data/places.json'));
   places=valid; invalidCount=skipped; source=valid.length?'live':skipped?'invalid':'demo';
   if(source==='demo')places=validatePlaces(await readData('/data/demo.json')).valid;
  }catch{places=[];source='failed';invalidCount=0;}
  loaded=true;populateFilters();render();
 })();
 try{await loadPromise;}finally{loadPromise=null;}
}
function revealCatalog(){loadCatalog();window.removeEventListener('scroll',revealCatalog);window.removeEventListener('wheel',revealCatalog);window.removeEventListener('touchmove',revealCatalog)}
$('#random').onclick=randomRecommendation;$('#taste').onclick=openTaste;$('#locate').onclick=()=>$('#coordinates').showModal();$('#quiz-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);profile={spicy:+f.get('spicy'),sweet:+f.get('sweet'),rich:+f.get('rich'),budget:+f.get('budget'),avoid:String(f.get('avoid')).split(/[、,，;；\s]+/).filter(Boolean)};try{localStorage.setItem(tasteKey,JSON.stringify(profile))}catch{};$('#quiz').close();render();toast('口味已保存')};$('#coordinate-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);setPoint({lat:+f.get('lat'),lng:+f.get('lng'),coordinateSystem:f.get('system')});$('#coordinates').close();toast('位置已更新')};$('#browser-locate').onclick=()=>{if(!navigator.geolocation){toast('请手动填写坐标');return}navigator.geolocation.getCurrentPosition(p=>{setPoint({lat:p.coords.latitude,lng:p.coords.longitude,coordinateSystem:'wgs84'});$('#coordinates').close();toast('位置已更新')},()=>toast('定位失败，请检查定位权限'),{enableHighAccuracy:true,timeout:12000,maximumAge:60000})};radiusSelect.onchange=()=>render();$('#reset-map-location').onclick=()=>{selectedId=null;history.replaceState(null,'',location.pathname);setPoint(null);};document.querySelectorAll('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}));window.addEventListener('scroll',revealCatalog,{passive:true,once:true});window.addEventListener('wheel',revealCatalog,{passive:true,once:true});window.addEventListener('touchmove',revealCatalog,{passive:true,once:true});if(document.documentElement.dataset.page==='map'||location.hash==='#explore')loadCatalog();addEventListener('hashchange',()=>{if(location.hash==='#explore')loadCatalog()});

function matchesFilters(p){const city=$('#filter-city').value,cuisine=$('#filter-cuisine').value,price=+$('#filter-price').value;return (!city||p.city===city)&&(!cuisine||p.cuisine===cuisine)&&(!price||p.price<=price)}
function populateFilters(){for(const [id,key] of [['filter-city','city'],['filter-cuisine','cuisine']]){const el=$('#'+id),previous=el.value;el.options.length=1;[...new Set(places.map(p=>p[key]))].sort().forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;el.append(option)});if([...el.options].some(o=>o.value===previous))el.value=previous;}}
async function randomRecommendation(){
 if(!loaded)await loadCatalog();if(!loaded)return;
 if(!cards(true).length){toast('当前筛选下暂无店铺');return}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){drawRecommendation();return}
 const token=++drawToken,dialog=$('#recommendation');
 dialog.innerHTML='<button class="close recommendation-close" aria-label="关闭">×</button><div class="draw-stage"><div class="draw-moon" aria-hidden="true"></div><p role="status">正在挑选</p></div>';dialog.showModal();
 setTimeout(()=>{if(token===drawToken&&dialog.open&&!dialog.classList.contains('closing'))drawRecommendation()},850)
}
$('#filters').addEventListener('submit',e=>e.preventDefault());
$('#filters').addEventListener('change',()=>render());
$('#filters').addEventListener('reset',()=>setTimeout(()=>render(),0));
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){e.target.style.display='none';e.target.parentElement.classList.add('photo-unavailable')}},true);

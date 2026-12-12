import { createPreferenceStore } from './preferences.mjs';
import { BEIJING, defaultMapPlace, hasPoint, nearbyPlaces, validatePlaces } from './nearby.mjs';
import { navigationLinks, toWgs84 } from './navigation.mjs';
import { rankPlaces, overall, distance } from './ranking.mjs';
import { closeButton, esc, icon, loading, score } from './ui.mjs';
let drawToken = 0;
const $ = (s) => document.querySelector(s);
const prefs = createPreferenceStore();
let { taste: profile, filters, radius: radiusKm, point: rememberedPoint } = prefs.get();
let places = [],
  position = prefs.sessionPoint() ?? rememberedPoint,
  loaded = false,
  loadPromise = null,
  timer,
  foodMap,
  markerLayer,
  leafletPromise,
  renderSeq = 0,
  lastCamera = null,
  mapContext = null,
  source = 'waiting',
  invalidCount = 0;
const toast = (m) => {
    $('#toast').textContent = m;
    $('#toast').classList.add('visible');
    clearTimeout(timer);
    timer = setTimeout(() => $('#toast').classList.remove('visible'), 3000);
  },
  distanceText = (km) =>
    km === null ? '' : km < 1 ? Math.round(km * 1000) + ' 米' : km.toFixed(1) + ' 公里',
  cards = (recommend = false) =>
    rankPlaces(
      places.map((p) => (hasPoint(p) ? p : { ...p, lat: null, lng: null })),
      recommend ? profile : null,
      null,
      0,
      'match',
    )
      .filter(matchesFilters)
      .map((p) => ({ ...p, km: position && hasPoint(p) ? distance(position, p) : null }));
const mapPage = document.documentElement.dataset.page === 'map';
$(mapPage ? '#food-map' : '#cards').innerHTML = loading(mapPage ? '加载地图' : '加载店铺列表');
document.querySelectorAll('.page-nav a')[mapPage ? 1 : 0].setAttribute('aria-current', 'page');
let selectedId = new URLSearchParams(location.search).get('place');
const radiusControls = [...document.querySelectorAll('input[name="map-radius"]')];
function syncRadius() {
  for (const item of radiusControls) item.checked = Number(item.value) === radiusKm;
}
syncRadius();
const savedMoment = (ok, message) => toast(ok ? message : '已在当前页面应用；浏览器目前无法长期保存');
function clearMapQuery() {
  if (selectedId) {
    selectedId = null;
    history.replaceState(null, '', location.pathname);
  }
}
function setPoint(next, remember = false) {
  position = next;
  clearMapQuery();
  mapContext = null;
  lastCamera = null;
  prefs.setSessionPoint(remember ? null : next);
  rememberedPoint = remember ? next : null;
  const ok = prefs.update({ point: rememberedPoint });
  render();
  return ok;
}
async function readData(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error('无法读取数据：' + response.status);
  return response.json();
}
const safeNavigation = (p) =>
  hasPoint(p) ? navigationLinks(p, navigator.userAgent) : null;
function externalLink(nav, primary = false) {
  if (!nav) return '';
  return `<a class="btn ${primary ? 'btn--primary' : 'btn--quiet'}" href="${esc(nav.system)}">
   ${esc(primary ? nav.systemLabel : nav.coordinateText)} ${icon('north_east')}</a>`;
}
function localLink(p, label = '地图') {
  return hasPoint(p) ? `<a class="btn btn--quiet" href="${mapLink(p)}">${icon('map')} ${label}</a>` : '';
}
const infoTag = (p) => p.cuisine;
const priceText = (price, label = '') => price == null ? label + '未记录' : label + ' ¥' + price;
function visual(p, index) {
  return `<div class="atlas-visual">
   ${photo(p.image, p.name)}
   <div class="phase-chart" aria-hidden="true"><i></i><i></i><i></i><b></b></div>
   <span class="eyebrow atlas-index">${index}</span>
   <span class="eyebrow atlas-visual-tag">${esc(p.city)}</span>
 </div>`;
}
function summary(p) {
  const dish = p.dishes[0];
  return `<div class="card-main">
   <p class="eyebrow">${esc(infoTag(p))}</p>
   <div class="score-row"><h2>${esc(p.name)}</h2>${score(overall(p), p.name + '综合评分')}</div>
   <p class="meta">${priceText(p.price, '人均')}${p.km == null ? '' : ' · ' + distanceText(p.km)}</p>
   ${dish ? `<div class="dish score-row"><span>${esc(dish.name)}</span>${score(dish.score, dish.name + '评分', true)}</div>` : ''}
 </div>`;
}
function placeCard(p, i) {
  return `<article class="panel card atlas-card">
  ${visual(p, 'NO. ' + String(i + 1).padStart(2, '0'))}
  ${summary(p)}
  <div class="location">
    <button class="btn" data-detail="${esc(p.id)}" aria-haspopup="dialog" aria-label="查看 ${esc(p.name)} 详情">展开食录 ${icon('north_east')}</button>
    ${localLink(p)}${externalLink(safeNavigation(p))}
  </div>
 </article>`;
}
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
    document.head.append(css);
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => (window.L ? resolve(window.L) : reject(Error('地图加载失败')));
    script.onerror = () => {
      leafletPromise = null;
      script.remove();
      css.remove();
      reject(Error('地图加载失败'));
    };
    document.head.append(script);
  });
  return leafletPromise;
}
async function renderMap(visible) {
  const seq = ++renderSeq,
    target = $('#food-map');
  const targetPlace = places.find((p) => p.id === selectedId && hasPoint(p));
  const fallback = defaultMapPlace(places);
  const anchor = targetPlace || position || fallback || BEIJING;
  const radius = radiusKm;
  const items = nearbyPlaces(visible, anchor, radius);
  const label = targetPlace ? targetPlace.name : position ? '你设置的位置' : fallback?.city || '北京 · 天安门';
  const key = [anchor.lat, anchor.lng, anchor.coordinateSystem, radius].join(',');
  $('#map-context').textContent =
    label +
    ' 为中心 · 直线 ' +
    radius +
    ' 公里 · ' +
    (source === 'failed' ? '店铺数据读取失败' : '店铺');
  $('#reset-map-location').hidden = !position && !targetPlace;
  $('#map-count').textContent = String(items.length).padStart(2, '0') + ' 家';
  updateFilterBar(items.length);
  $('#nearby-list').innerHTML = items.length
    ? items
        .map(
          (p, i) =>
            '<button class="nearby-row" data-map-focus="' +
            esc(p.id) +
            '"><span>' +
            String(i + 1).padStart(2, '0') +
            '</span><strong>' +
            esc(p.name) +
            '</strong><small>' +
            esc(infoTag(p)) +
            '</small><b>' +
            distanceText(p.mapKm) +
            '</b></button>',
        )
        .join('')
    : '<p class="nearby-empty">' +
      (source === 'failed'
        ? '暂时无法读取店铺。<button class="btn btn--quiet" data-retry>重试读取</button>'
        : '这个范围没有匹配店铺。可以扩大距离或调整筛选。') +
      '</p>';
  $('#nearby-list').onclick = (event) => {
    const button = event.target.closest('[data-map-focus]');
    if (event.target.closest('[data-retry]')) return loadCatalog();
    if (!button) return;
    const found = items.find((p) => p.id === button.dataset.mapFocus);
    if (!found) return;
    if (foodMap && mapContext?.markers.has(found.id)) {
      const next = [found.point.lat, found.point.lng];
      foodMap.setView(next, Math.max(foodMap.getZoom(), 14), {
        animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      });
      mapContext.markers.get(found.id).openTooltip();
    }
    showDetail(found);
  };
  try {
    if (!foodMap && !target.querySelector('progress')) target.innerHTML = loading('加载地图');
    const L = await loadLeaflet();
    if (seq !== renderSeq) return;
    if (!foodMap) {
      target.replaceChildren();
      foodMap = L.map(target, {
        minZoom: 9,
        maxZoom: 18,
        zoomSnap: 0.25,
        scrollWheelZoom: false,
        zoomControl: false,
      }).setView([BEIJING.lat, BEIJING.lng], 12);
      L.control
        .zoom({
          zoomInText: icon('add'),
          zoomOutText: icon('remove'),
          zoomInTitle: '放大地图',
          zoomOutTitle: '缩小地图',
        })
        .addTo(foodMap);
      foodMap.attributionControl.setPosition('bottomleft');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(foodMap);
      markerLayer = L.layerGroup().addTo(foodMap);
      new ResizeObserver(() => foodMap.invalidateSize({ pan: false })).observe(target);
    }
    markerLayer.clearLayers();
    const wgs = toWgs84(anchor),
      origin = [wgs.lat, wgs.lng];
    const guide = L.circle(origin, {
      radius: radius * 1000,
      color: '#dca85e',
      weight: 1,
      dashArray: '4 7',
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(markerLayer);
    L.circleMarker(origin, {
      radius: 4,
      color: '#ccdbad',
      weight: 2,
      fillOpacity: 1,
      interactive: false,
    }).addTo(markerLayer);
    const markers = new Map();
    for (const p of items) {
      const selected = p.id === selectedId;
      const marker = L.circleMarker([p.point.lat, p.point.lng], {
        radius: selected ? 10 : 7,
        color: '#f4d89b',
        weight: selected ? 3 : 2,
        fillColor: selected ? '#ddac69' : '#18130b',
        fillOpacity: 1,
      }).addTo(markerLayer);
      marker.bindTooltip(esc(p.name) + ' · ' + distanceText(p.mapKm), { direction: 'top' });
      marker.on('click', () => showDetail(p));
      markers.set(p.id, marker);
    }
    mapContext = { markers };
    if (key !== lastCamera) {
      foodMap.fitBounds(guide.getBounds(), { padding: [16, 16], maxZoom: 13, animate: false });
      if (targetPlace && markers.has(targetPlace.id)) markers.get(targetPlace.id).openTooltip();
      lastCamera = key;
    }
    requestAnimationFrame(() => foodMap.invalidateSize({ pan: false }));
  } catch {
    if (seq !== renderSeq) return;
    target.innerHTML =
      '<div class="empty">地图暂时加载失败，仍可使用下方店铺列表。<button class="btn btn--quiet" id="retry-map">重试地图</button></div>';
    $('#retry-map').onclick = () => renderMap(cards());
  }
}
function render() {
  if (!loaded) return;
  const list = cards();
  if (!mapPage) updateFilterBar(list.length);
  const status = $('#source-status');
  status.dataset.state = source;
  status.innerHTML =
    source === 'failed'
        ? '<b>正式店铺加载失败</b> <button class="btn btn--quiet" data-retry>重试</button>'
        : source === 'invalid'
          ? '<b>没有可显示的店铺记录</b> · ' + invalidCount + ' 条未通过校验。'
          : invalidCount
            ? '已跳过 ' + invalidCount + ' 条不完整记录。'
            : '';
  status.onclick = (e) => {
    if (e.target.closest('[data-retry]')) loadCatalog();
  };
  $('#cards').innerHTML = list.length
    ? list.map(placeCard).join('')
    : '<div class="empty">' +
      (source === 'failed' ? '暂时无法读取店铺。' : !places.length ? '还没有正式店铺记录。' : '当前筛选下没有匹配的店铺。') +
      '</div>';
  $('#cards').onclick = (e) => {
    const id = e.target.closest('[data-detail]')?.dataset.detail;
    if (id) {
      const row = places.find((p) => p.id === id);
      if (row) showDetail(row);
    }
  };

  if (mapPage) renderMap(list);
}
function photo(url, alt, cls = '') {
  const safe =
    typeof url === 'string' && (/^(https:\/\/|data:image\/)/.test(url) || /^\/(?!\/)/.test(url));
  return safe
    ? '<img class="' + cls + '" src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy">'
    : '';
}
function mapLink(p) {
  return '/map?place=' + encodeURIComponent(p.id);
}
function dishDetails(d, i) {
  return `<details class="panel disclosure"${i === 0 ? ' open' : ''}>
   <summary>
     <span>${esc(d.name)}</span>
     ${score(d.score, d.name + '评分', true)}
     ${icon('expand_more')}
   </summary>
   <div class="dish-notes">
     ${photo(d.image, d.name, 'dish-photo')}
     <p class="meta">${[
       d.price == null ? '价格未记录' : '¥' + d.price,
       ...[['spicy', '辣'], ['sweet', '甜'], ['rich', '浓郁']].filter(([k]) => Number.isFinite(d[k]))
         .map(([k, name]) => name + ' ' + d[k] + '/4'),
     ].join(' · ')}</p>
     ${d.note ? `<p>${esc(d.note)}</p>` : ''}
     ${d.ingredients.length ? `<p class="meta">食材 · ${d.ingredients.map(esc).join(' · ')}</p>` : ''}
   </div>
 </details>`;
}
function detailGallery(p) {
  const images = (p.images || []).filter(i => i.file !== p.image);
  if (!images.length) return '';
  return `<section class="detail-photos" aria-label="店铺照片">${images.map(i =>
    `<figure>${photo(i.file, i.caption || p.name)}${i.caption ? `<figcaption>${esc(i.caption)}</figcaption>` : ''}</figure>`
  ).join('')}</section>`;
}
function showDetail(p) {
  const labels = { taste: '味道', value: '性价比', environment: '环境', service: '服务' };
  const dialog = $('#detail');
  const tags = [...(p.tags || []), ...(p.takeout === true ? ['提供外卖'] : [])];
  const cover = p.images?.find(i => i.file === p.image);
  dialog.innerHTML = `
   <div class="dialog-head">
     <div><span class="eyebrow">MOONEATEN / FIELD NOTES</span><h2>${esc(p.name)}</h2></div>
     ${closeButton()}
   </div>
   <div class="dialog-body">
    ${photo(p.image, cover?.caption || p.name, 'detail-cover')}
    ${cover?.caption ? `<p class="meta">${esc(cover.caption)}</p>` : ''}
    <div class="score-row">
     <p class="meta">${esc(p.city)} · ${esc(infoTag(p))} · ${priceText(p.price, '人均')}</p>
     ${score(overall(p), p.name + '综合评分')}
    </div>
    <div class="score-grid">${Object.entries(labels)
      .map(([k, label]) => `<div><span>${label}</span>${score(p.scores[k], label + '评分', true)}</div>`)
      .join('')}
    </div>
    ${p.address || p.visitedAt ? `<p class="meta">${[p.address && '记录位置：' + p.address, p.visitedAt && '到店记录：' + p.visitedAt].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
    ${tags.length ? `<p class="meta">${tags.map(esc).join(' · ')}</p>` : ''}
    ${p.reviewHtml ? `<section class="detail-review" aria-label="探店正文">${p.reviewHtml}</section>` : ''}
    ${p.dishes.length ? `<div class="dish-gallery">${p.dishes.map(dishDetails).join('')}</div>` : ''}
    ${detailGallery(p)}
   </div>
   ${hasPoint(p) ? `<div class="dialog-actions">${localLink(p, '在地图中查看')}${externalLink(safeNavigation(p), true)}</div>` : ''}`;
  dialog.showModal();
}
function drawRecommendation() {
  if (!loaded) {
    loadCatalog().then(() => {
      if (loaded) drawRecommendation();
    });
    return;
  }
  const ranked = cards(true);
  if (!ranked.length) {
    toast('暂无店铺');
    return;
  }
  const scored = ranked
      .map((p) => {
        const match = profile ? (p.match ?? 50) / 100 : 0.65,
          rating = (overall(p) ?? 5) / 10,
          nearby = position ? 1 / (1 + (p.km ?? 99) / 4) : 0.7;
        return { ...p, quality: match * 0.5 + rating * 0.35 + nearby * 0.15 };
      })
      .sort((a, b) => b.quality - a.quality),
    best = scored[0].quality,
    pool = scored.filter((p) => p.quality >= best - 0.14),
    total = pool.reduce((n, p) => n + p.quality ** 5, 0);
  let pick = Math.random() * total;
  showRecommendation(pool.find((p) => (pick -= p.quality ** 5) <= 0) || pool[0]);
}
function recommendationHeader() {
  return `<div class="dialog-head"><div><span class="eyebrow">MOONEATEN / RANDOM PICK</span><h2>随机推荐</h2></div>${closeButton()}</div>`;
}
function showRecommendation(p) {
  const dialog = $('#recommendation'),
    nav = safeNavigation(p);
  // Keep the focused close button mounted when the draw resolves.
  if (!dialog.open) dialog.innerHTML = recommendationHeader();
  dialog.querySelector('.draw-stage')?.remove();
  dialog.insertAdjacentHTML(
    'beforeend',
    `
   <div class="dialog-body recommendation-content">
    ${visual(p, 'PICK')}
    ${summary(p)}
    ${profile ? `<p class="meta">${p.match == null ? '口味数据暂不足' : '口味匹配 ' + p.match + '%'}</p>` : ''}
   </div>
   <div class="dialog-actions">
    ${externalLink(nav, true)}
    <button id="open-detail" class="btn${nav ? '' : ' btn--primary'}" aria-haspopup="dialog">详情 ${icon('north_east')}</button>
   </div>`,
  );
  $('#open-detail').onclick = () => {
    dialog.close();
    showDetail(p);
  };
  if (!dialog.open) dialog.showModal();
}
function openTaste() {
  const f = $('#quiz-form');
  f.reset();
  if (profile) {
    for (const k of ['spicy', 'sweet', 'rich', 'budget']) {
      const choice = $('#quiz input[name="' + k + '"][value="' + profile[k] + '"]');
      if (choice) choice.checked = true;
    }
    $('#quiz input[name=avoid]').value = profile.avoid.join('、');
  }
  $('#pref-storage-note').textContent = '口味、筛选和地图范围只保存在此浏览器。';
  $('#prefs-clear').textContent = '清除本机偏好';
  clearArmed = false;
  $('#quiz').showModal();
}
async function loadCatalog() {
  if (loadPromise) return loadPromise;
  if (loaded && source !== 'failed') return;
  loadPromise = (async () => {
    try {
      const { valid, skipped } = validatePlaces(await readData('/data/places.json'));
      places = valid;
      invalidCount = skipped;
      source = valid.length ? 'live' : skipped ? 'invalid' : 'empty';
    } catch {
      places = [];
      source = 'failed';
      invalidCount = 0;
    }
    loaded = true;
    reconcileFilters();
    render();
  })();
  try {
    await loadPromise;
  } finally {
    loadPromise = null;
  }
}
function revealCatalog() {
  loadCatalog();
  window.removeEventListener('scroll', revealCatalog);
  window.removeEventListener('wheel', revealCatalog);
  window.removeEventListener('touchmove', revealCatalog);
}
$('#random').onclick = randomRecommendation;
$('#taste').onclick = openTaste;
$('#locate').onclick = () => {
  const form = $('#coordinate-form');
  form.reset();
  if (position) {
    form.elements.lat.value = position.lat;
    form.elements.lng.value = position.lng;
    form.elements.system.value = position.coordinateSystem;
  }
  $('#remember-point').checked = !!rememberedPoint;
  $('#location-note').textContent = '';
  $('#coordinates').showModal();
};
$('#quiz-form').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const next = {
    spicy: +f.get('spicy'),
    sweet: +f.get('sweet'),
    rich: +f.get('rich'),
    budget: +f.get('budget'),
    avoid: String(f.get('avoid'))
      .split(/[、,，;；\s]+/)
      .filter(Boolean),
  };
  const ok = prefs.update({ taste: next });
  profile = prefs.get().taste;
  $('#quiz').close();
  render();
  savedMoment(ok, '口味已保存在此浏览器');
};
function applyPoint(next) {
  const remember = $('#remember-point').checked,
    ok = setPoint(next, remember);
  $('#coordinates').close();
  if (remember) savedMoment(ok, '已在此浏览器记住位置');
  else toast('位置已更新，仅在本次会话使用');
}
$('#coordinate-form').onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  applyPoint({ lat: +f.get('lat'), lng: +f.get('lng'), coordinateSystem: f.get('system') });
};
$('#browser-locate').onclick = () => {
  if (!navigator.geolocation) {
    $('#location-note').textContent = '请手动填写坐标';
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => {
      if ($('#coordinates').open)
        applyPoint({ lat: p.coords.latitude, lng: p.coords.longitude, coordinateSystem: 'wgs84' });
    },
    () => {
      $('#location-note').textContent = '定位失败，请检查定位权限';
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
};
for (const control of radiusControls)
  control.onchange = () => {
    radiusKm = Number(control.value);
    const ok = prefs.update({ radius: radiusKm });
    render();
    if (!ok) toast('范围已应用；浏览器目前无法长期保存');
  };
$('#reset-map-location').onclick = () => {
  const ok = setPoint(null);
  if (!ok) toast('已回到默认区域；无法更新浏览器保存的数据');
};
let clearArmed = false;
$('#quiz').addEventListener('close', () => {
  clearArmed = false;
});
$('#prefs-clear').onclick = () => {
  if (!clearArmed) {
    clearArmed = true;
    $('#prefs-clear').textContent = '再次点击确认清除';
    return;
  }
  const ok = prefs.reset();
  ({ taste: profile, filters, radius: radiusKm, point: rememberedPoint } = prefs.get());
  position = null;
  clearMapQuery();
  lastCamera = null;
  syncRadius();
  $('#quiz').close();
  render();
  savedMoment(ok, '本机偏好与记住的位置已清除');
};
$('#prefs-export').onclick = () => {
  const file = new Blob([JSON.stringify(prefs.backup(), null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file),
    link = document.createElement('a');
  link.href = url;
  link.download = 'mooneaten-preferences.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#prefs-import').onclick = () => $('#prefs-file').click();
$('#prefs-file').onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 20000) throw Error('too large');
    const ok = prefs.restore(JSON.parse(await file.text()));
    ({ taste: profile, filters, radius: radiusKm } = prefs.get());
    reconcileFilters();
    syncRadius();
    $('#quiz').close();
    render();
    savedMoment(ok, '本机偏好已导入');
  } catch {
    $('#pref-storage-note').textContent = '无法导入：请选 MoonEaten 导出的 JSON 备份。';
  }
};
window.addEventListener('scroll', revealCatalog, { passive: true, once: true });
window.addEventListener('wheel', revealCatalog, { passive: true, once: true });
window.addEventListener('touchmove', revealCatalog, { passive: true, once: true });
if (mapPage || location.hash === '#explore') loadCatalog();
addEventListener('hashchange', () => {
  if (location.hash === '#explore') loadCatalog();
});
function matchesFilters(p) {
  return (
    (!filters.city || p.city === filters.city) &&
    (!filters.cuisine || p.cuisine === filters.cuisine) &&
    (!filters.price || (p.price != null && p.price <= filters.price))
  );
}
function reconcileFilters() {
  if (!places.length) return;
  const next = { ...filters };
  for (const key of ['city', 'cuisine'])
    if (next[key] && !places.some((p) => p[key] === next[key])) next[key] = '';
  if (next.city !== filters.city || next.cuisine !== filters.cuisine) {
    filters = next;
    prefs.update({ filters });
  }
}
const filterSheet = $('#filter-sheet'),
  filterForm = $('#filters');
function filterOptions() {
  const values = (key) =>
    [...new Set(places.map((p) => p[key]))].sort((a, b) => a.localeCompare(b, 'zh'));
  return {
    city: [['', '全部'], ...values('city').map((v) => [v, v])],
    cuisine: [['', '全部'], ...values('cuisine').map((v) => [v, v])],
    price: [
      [0, '不限'],
      [30, '¥30 内'],
      [60, '¥60 内'],
      [120, '¥120 内'],
    ],
  };
}
function buildFilterChoices(values) {
  for (const [key, choices] of Object.entries(filterOptions())) {
    const group = $('#filter-' + key);
    group.replaceChildren();
    for (const [value, title] of choices) {
      const label = document.createElement('label'),
        control = document.createElement('input'),
        span = document.createElement('span');
      control.type = 'radio';
      control.name = key;
      control.value = value;
      control.checked = value === values[key];
      span.textContent = title;
      label.append(control, span);
      group.append(label);
    }
  }
}
function updateFilterBar(count) {
  $('#filter-count').textContent = Number.isInteger(count) ? count + ' 家' : '';
  const entries = Object.entries(filters).filter(([, value]) => value),
    badge = $('#filter-badge');
  badge.hidden = !entries.length;
  badge.textContent = String(entries.length);
  const tags = $('#filter-tags');
  tags.replaceChildren();
  tags.hidden = !entries.length;
  for (const [key, value] of entries) {
    const button = document.createElement('button'),
      label = key === 'price' ? '¥' + value + ' 内' : value;
    button.type = 'button';
    button.className = 'btn';
    button.textContent = label;
    button.insertAdjacentHTML('beforeend', icon('close'));
    button.setAttribute('aria-label', '移除筛选：' + label);
    button.onclick = () => saveFilters({ ...filters, [key]: key === 'price' ? 0 : '' });
    tags.append(button);
  }
}
function saveFilters(next) {
  const ok = prefs.update({ filters: next });
  filters = prefs.get().filters;
  render();
  if (!ok) toast('筛选已应用；浏览器目前无法长期保存');
}
$('#filter-toggle').onclick = async () => {
  if (filterSheet.open) return;
  buildFilterChoices(filters);
  filterSheet.showModal();
  if (!loaded) {
    const snapshot = new FormData(filterForm);
    await loadCatalog();
    if (filterSheet.open) {
      const live = new FormData(filterForm);
      const draft = {
        city: live.get('city') ?? snapshot.get('city') ?? '',
        cuisine: live.get('cuisine') ?? snapshot.get('cuisine') ?? '',
        price: Number(live.get('price')),
      };
      buildFilterChoices(draft);
    }
  }
};
$('#filter-reset').onclick = () => buildFilterChoices({ city: '', cuisine: '', price: 0 });
filterForm.onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(filterForm);
  saveFilters({
    city: f.get('city') ?? '',
    cuisine: f.get('cuisine') ?? '',
    price: Number(f.get('price')),
  });
  filterSheet.close();
};
async function randomRecommendation() {
  if (!loaded) await loadCatalog();
  if (!loaded) return;
  if (!cards(true).length) {
    toast('当前筛选下暂无店铺');
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    drawRecommendation();
    return;
  }
  const token = ++drawToken,
    dialog = $('#recommendation');
  dialog.innerHTML =
    recommendationHeader() + '<div class="draw-stage">' + loading('正在挑选') + '</div>';
  dialog.showModal();
  setTimeout(() => {
    if (token === drawToken && dialog.open && !dialog.classList.contains('closing'))
      drawRecommendation();
  }, 850);
}
document.addEventListener(
  'error',
  (e) => {
    if (e.target instanceof HTMLImageElement) {
      e.target.hidden = true;
    }
  },
  true,
);

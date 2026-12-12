import { distance } from './ranking.mjs';
import { toWgs84 } from './navigation.mjs';

export const BEIJING = Object.freeze({lat:39.90872,lng:116.39748,coordinateSystem:'wgs84'});
export const hasPoint = p => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 &&
  Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 && ['wgs84','gcj02'].includes(p.coordinateSystem);

export function nearbyPlaces(places, center, radius) {
  return places.filter(hasPoint).map(p=>({...p, mapKm:distance(center,p), point:toWgs84(p)}))
    .filter(p=>p.mapKm<=radius+1e-8).sort((a,b)=>a.mapKm-b.mapKm || a.name.localeCompare(b.name,'zh'));
}

const scores=['taste','value','environment','service'];
const bounded=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
export function validatePlaces(records) {
  if (!Array.isArray(records)) throw Error('店铺数据不是数组');
  const ids=new Set(), valid=[]; let skipped=0;
  for (const p of records) {
    if (p?.isExample===true) continue;
    if (!p || !['id','name','city','cuisine'].every(k=>typeof p[k]==='string'&&p[k].trim()) ||
        ids.has(p.id) || !bounded(p.price,Infinity) || !scores.every(k=>bounded(p.scores?.[k],10)) ||
        !Array.isArray(p.dishes) || !p.dishes.length ||
        !p.dishes.every(d=>typeof d?.name==='string'&&d.name.trim()&&bounded(d.price,Infinity)&&
          bounded(d.score,10)&&['spicy','sweet','rich'].every(k=>bounded(d[k],4))&&
          Array.isArray(d.ingredients)&&d.ingredients.every(i=>typeof i==='string'))) { skipped++; continue; }
    ids.add(p.id);
    const row={...p};
    if (!hasPoint(row)) { delete row.lat; delete row.lng; delete row.coordinateSystem; }
    valid.push(row);
  }
  return {valid,skipped};
}

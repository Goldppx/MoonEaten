import { hasPoint } from './nearby.mjs';
export const KEY='mooneaten-preferences-v1';
export const LEGACY_TASTE='mooneaten-taste-v4';
export const SESSION_POINT='mooneaten-session-point';
const RADII=[5,10,20], PRICES=[0,30,60,120], BUDGETS=[30,60,120,100000];
const selection=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
const name=v=>typeof v==='string'?v.trim().slice(0,120):'';
export function cleanTaste(p) {
 if(!p||typeof p!=='object'||!['spicy','sweet','rich'].every(k=>Number.isInteger(p[k])&&p[k]>=0&&p[k]<=4)||!BUDGETS.includes(p.budget))return null;
 return {spicy:p.spicy,sweet:p.sweet,rich:p.rich,budget:p.budget,avoid:[...new Set((Array.isArray(p.avoid)?p.avoid:[]).filter(x=>typeof x==='string').map(x=>x.trim().slice(0,40)).filter(Boolean))].slice(0,20)};
}
export function cleanPoint(p){return hasPoint(p)?{lat:p.lat,lng:p.lng,coordinateSystem:p.coordinateSystem}:null;}
export function sanitize(raw) {
 return {version:1,taste:cleanTaste(raw?.taste),
  filters:{city:name(raw?.filters?.city),cuisine:name(raw?.filters?.cuisine),price:selection(raw?.filters?.price,PRICES,0)},
  radius:selection(raw?.radius,RADII,10),point:cleanPoint(raw?.point)};
}
function get(store,key){try{return JSON.parse(store()?.getItem(key)??'null');}catch{return null;}}
function put(store,key,value){try{const s=store();if(!s)return false;s.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function del(store,key){try{const s=store();if(!s)return false;s.removeItem(key);return true;}catch{return false;}}
export function createPreferenceStore(local=()=>globalThis.localStorage,session=()=>globalThis.sessionStorage){
 const stored=get(local,KEY);
 let current=sanitize(stored?.version===1?stored:null);
 if(stored?.version!==1){
  const old=cleanTaste(get(local,LEGACY_TASTE));
  if(old){current.taste=old;if(put(local,KEY,current))del(local,LEGACY_TASTE);}
 }
 const copy=()=>sanitize(current);
 return {
  get:copy,
  update(patch){current=sanitize({...current,...patch});return put(local,KEY,current);},
  sessionPoint(){return cleanPoint(get(session,SESSION_POINT));},
  setSessionPoint(p){const point=cleanPoint(p);return point?put(session,SESSION_POINT,point):del(session,SESSION_POINT);},
  reset(){current=sanitize(null);const a=del(local,KEY),b=del(local,LEGACY_TASTE),c=del(session,SESSION_POINT);return a&&b&&c;},
  backup(){const {taste,filters,radius}=copy();return {type:'mooneaten-preferences',version:1,taste,filters,radius};},
  restore(backup){
   if(backup?.type!=='mooneaten-preferences'||backup.version!==1)throw Error('不是 MoonEaten 偏好备份');
   const {taste,filters,radius}=sanitize(backup);return this.update({taste,filters,radius});
  }
 };
}

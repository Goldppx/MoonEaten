import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY, LEGACY_TASTE, SESSION_POINT, createPreferenceStore } from '../web/assets/preferences.mjs';
const memory=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}};
const taste={spicy:3,sweet:2,rich:0,budget:60,avoid:['香菜']};
const point={lat:39.91,lng:116.4,coordinateSystem:'wgs84'};
test('migrates the legacy taste once on the same origin and restores new controls',()=>{
 const local=memory(),session=memory();
 local.setItem(LEGACY_TASTE,JSON.stringify(taste));
 const store=createPreferenceStore(()=>local,()=>session);
 assert.deepEqual(store.get().taste,taste); assert.equal(local.getItem(LEGACY_TASTE),null);
 assert.equal(store.update({filters:{city:'北京',cuisine:'面食',price:60},radius:5}),true);
 const reload=createPreferenceStore(()=>local,()=>session);
 assert.equal(reload.get().filters.cuisine,'面食');assert.equal(reload.get().radius,5);
 assert.deepEqual(reload.get().taste,taste);assert.equal(reload.get().point,null);
});
test('location defaults to session only and backup never contains coordinates',()=>{
 const local=memory(),session=memory(),open=(s=session)=>createPreferenceStore(()=>local,()=>s);
 const store=open();store.setSessionPoint(point);assert.deepEqual(open().sessionPoint(),point);
 assert.equal(open(memory()).sessionPoint(),null);assert.equal(store.get().point,null);
 store.update({point,taste});assert.deepEqual(open(memory()).get().point,point);
 assert.deepEqual(store.backup(),{type:'mooneaten-preferences',version:1,taste,filters:{city:'',cuisine:'',price:0},radius:10});
 store.restore({...store.backup(),radius:20,point:{lat:1,lng:2,coordinateSystem:'wgs84'}});
 assert.deepEqual(store.get().point,point);assert.equal(store.get().radius,20);
});
test('clearing removes legacy, current and session data',()=>{
 const local=memory(),session=memory(),store=createPreferenceStore(()=>local,()=>session);
 store.update({taste,point,radius:20});store.setSessionPoint(point);
 assert.equal(store.reset(),true);
 assert.equal(local.getItem(KEY),null);assert.equal(local.getItem(LEGACY_TASTE),null);assert.equal(session.getItem(SESSION_POINT),null);
 assert.equal(store.get().taste,null);assert.equal(store.get().point,null);assert.equal(store.get().radius,10);
});
test('invalid input and unavailable storage fail softly',()=>{
 const missing=()=>{throw Error('storage denied')},store=createPreferenceStore(missing,missing);
 assert.equal(store.update({radius:7,taste}),false);assert.equal(store.get().radius,10);
 assert.deepEqual(store.get().taste,taste);assert.equal(store.sessionPoint(),null);
 assert.throws(()=>store.restore({type:'other',version:1}));
});

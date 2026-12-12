import test from 'node:test';
import assert from 'node:assert/strict';
import { BEIJING, defaultMapPlace, nearbyPlaces, validatePlaces, hasPoint } from '../web/assets/nearby.mjs';
import { overall, rankPlaces, wgsToGcj } from '../web/assets/ranking.mjs';

const point = (id, lat, lng) => ({id,name:id,lat,lng,coordinateSystem:'wgs84',city:'地区',cuisine:'川菜',price:null,scores:{},dishes:[]});
const near = point('near', 39.916, 116.4), far = point('far', 39.958417, 116.791056);
test('map applies radius and sorts by distance', () => {
  const middle = point('middle', 39.98, 116.4);
  assert.deepEqual(nearbyPlaces([far,middle,near],BEIJING,5).map(p=>p.id),['near']);
  assert.deepEqual(nearbyPlaces([far,middle,near],BEIJING,10).map(p=>p.id),['near','middle']);
  assert.deepEqual(nearbyPlaces([far,middle,near],far,5).map(p=>p.id),['far']);
});
test('default map shows recorded area when no formal shop is near Beijing', () => {
  assert.equal(defaultMapPlace([]),null);
  assert.equal(defaultMapPlace([near,far]),null);
  assert.equal(defaultMapPlace([far]),far);
});
test('normalizes GCJ coordinates to WGS for markers',()=>{
  const result=nearbyPlaces([{...near,...wgsToGcj(BEIJING.lat,BEIJING.lng),coordinateSystem:'gcj02'}],BEIJING,5)[0];
  assert.ok(result.mapKm<.001);
  assert.ok(Math.abs(result.point.lat-BEIJING.lat)<.000001);
});
test('invalid row isolated and optional point omitted',()=>{
  const {valid,skipped}=validatePlaces([near,{id:'bad'},{...far,lat:null},near]);
  assert.equal(skipped,2);
  assert.equal(valid.length,2);
  assert.equal(hasPoint(valid[1]),false);
  assert.equal(nearbyPlaces(valid,BEIJING,20).length,1);
  assert.throws(()=>validatePlaces({}));
});
test('uses author overall, does not turn absent dimensions into zero',()=>{
  assert.equal(overall({scores:{overall:8,taste:9,value:9,environment:6,service:7}}),8);
  assert.equal(overall({scores:{taste:8,environment:6}}),7);
  assert.equal(overall({scores:{}}),null);
  const row={...near,dishes:[{name:'无口味记录',score:8,ingredients:[]}]};
  assert.equal(rankPlaces([row],{spicy:4,sweet:4,rich:4,budget:15},null)[0].match,null);
  assert.equal(rankPlaces([near],null,null).length,1);
});

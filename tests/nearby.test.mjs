import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { BEIJING, nearbyPlaces, validatePlaces, hasPoint } from '../web/assets/nearby.mjs';
import { wgsToGcj } from '../web/assets/ranking.mjs';
const rows=JSON.parse(readFileSync(new URL('../data/demo.json',import.meta.url),'utf8'));
test('nearby defaults to four Beijing examples and sorts by distance',()=>{
  const map=nearbyPlaces(rows,BEIJING,10);
  assert.deepEqual(map.map(x=>x.id),['demo-dongdan','demo-qianmen','demo-shichahai','demo-sanlitun']);
  assert.ok(map.every((x,i)=>!i||map[i-1].mapKm<=x.mapKm));
  assert.equal(nearbyPlaces(rows,BEIJING,5).length,3);
  assert.equal(nearbyPlaces(rows,BEIJING,20).length,5);
});
test('explicit location recenters and faraway points stay out',()=>{
  const far={...rows[0],id:'far',name:'Away',lat:31.23,lng:121.47};
  assert.equal(nearbyPlaces([...rows,far],BEIJING,20).some(p=>p.id==='far'),false);
  assert.equal(nearbyPlaces([...rows,far],far,5)[0].id,'far');
  assert.equal(nearbyPlaces(rows,rows.at(-1),5)[0].id,'demo-haidian');
});
test('normalizes GCJ coordinates to WGS for markers',()=>{
  const point=wgsToGcj(BEIJING.lat,BEIJING.lng);
  const result=nearbyPlaces([{...rows[0],...point,coordinateSystem:'gcj02'}],BEIJING,5)[0];
  assert.ok(result.mapKm<.001);
  assert.ok(Math.abs(result.point.lat-BEIJING.lat)<.000001);
});
test('example template skipped, invalid row isolated, optional point omitted',()=>{
  const noPoint={...rows[1],lat:null};
  const {valid,skipped}=validatePlaces([{isExample:true},rows[0],{id:'bad'},noPoint,rows[0]]);
  assert.equal(skipped,2);
  assert.equal(valid.length,2);
  assert.equal(hasPoint(valid[1]),false);
  assert.equal(nearbyPlaces(valid,BEIJING,20).length,1);
  assert.throws(()=>validatePlaces({}));
});

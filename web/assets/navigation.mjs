import { normalized, wgsToGcj } from './ranking.mjs';
export function toWgs84(place){
  if(place.coordinateSystem==='wgs84')return {lat:place.lat,lng:place.lng};
  let lat=place.lat,lng=place.lng;
  for(let i=0;i<6;i++){const converted=wgsToGcj(lat,lng);lat+=place.lat-converted.lat;lng+=place.lng-converted.lng}
  return {lat,lng};
}
export function navigationLinks(place,ua=''){
  const wgs=toWgs84(place),gcj=normalized(place),name=encodeURIComponent(place.name);
  const lat=wgs.lat.toFixed(6),lng=wgs.lng.toFixed(6);
  const amap='https://uri.amap.com/navigation?to='+gcj.lng.toFixed(6)+','+gcj.lat.toFixed(6)+','+name+'&mode=walk&coordinate=gaode&src=MoonEaten&callnative=1';
  let system=amap,systemLabel='地图导航';
  if(/Android/i.test(ua)){system='geo:'+lat+','+lng+'?q='+lat+','+lng+'('+name+')';systemLabel='打开系统地图'}
  else if(/iPhone|iPad|iPod|Macintosh|Mac OS/i.test(ua)){system='https://maps.apple.com/?daddr='+lat+','+lng+'&dirflg=w';systemLabel='打开 Apple 地图'}
  return {system,systemLabel,amap,wgs,coordinateText:place.lat.toFixed(5)+', '+place.lng.toFixed(5)};
}

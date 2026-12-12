export function wgsToGcj(lat,lng){
  if(lng<72.004||lng>137.8347||lat<0.8293||lat>55.8271)return{lat,lng};
  const x=lng-105,y=lat-35,pi=Math.PI;
  let dlat=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x));
  dlat+=(20*Math.sin(6*x*pi)+20*Math.sin(2*x*pi))*2/3;
  dlat+=(20*Math.sin(y*pi)+40*Math.sin(y/3*pi))*2/3;
  dlat+=(160*Math.sin(y/12*pi)+320*Math.sin(y*pi/30))*2/3;
  let dlng=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x));
  dlng+=(20*Math.sin(6*x*pi)+20*Math.sin(2*x*pi))*2/3;
  dlng+=(20*Math.sin(x*pi)+40*Math.sin(x/3*pi))*2/3;
  dlng+=(150*Math.sin(x/12*pi)+300*Math.sin(x/30*pi))*2/3;
  const rad=lat/180*pi,magic=1-.00669342162296594323*Math.sin(rad)**2,sqrt=Math.sqrt(magic);
  return{lat:lat+dlat*180/((6378245*(1-.00669342162296594323))/(magic*sqrt)*pi),lng:lng+dlng*180/(6378245/sqrt*Math.cos(rad)*pi)};
}
export function normalized(p){return p.coordinateSystem==='gcj02'?{lat:p.lat,lng:p.lng}:wgsToGcj(p.lat,p.lng)}
export function distance(a,b){const r=Math.PI/180,x=normalized(a),y=normalized(b);const h=Math.sin((y.lat-x.lat)*r/2)**2+Math.cos(x.lat*r)*Math.cos(y.lat*r)*Math.sin((y.lng-x.lng)*r/2)**2;return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)))}
export function overall(p) {
  if (Number.isFinite(p.scores?.overall)) return p.scores.overall;
  const values = ['taste','value','environment','service'].map(k => p.scores?.[k]).filter(Number.isFinite);
  return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
}
const tasteKeys = ['spicy','sweet','rich'];
export function rankPlaces(places,profile,location,radius=0,sort='match'){
  return places.flatMap(p=>{
    const km=location?distance(location,p):null;
    if(radius>0&&(km===null||km>radius))return[];
    if(profile&&p.price != null&&p.price>profile.budget)return[];
    const dishes=p.dishes.filter(d=>!profile?.avoid?.some(a=>d.ingredients.some(i=>i.toLowerCase().includes(a.toLowerCase())) || d.name.toLowerCase().includes(a.toLowerCase()))).map(d=>{
      const known = tasteKeys.filter(k => Number.isFinite(d[k]));
      const compatibility=profile&&known.length?Math.round(100*(1-known.reduce((sum,k)=>sum+Math.abs(d[k]-profile[k]),0)/(4*known.length))):null;
      return{...d,compatibility,rank:profile?(compatibility??50)*.8+(d.score??5)*2:(d.score??-1)*10};
    }).sort((a,b)=>b.rank-a.rank);
    if(profile&&p.dishes.length&&!dishes.length)return[];
    const match=dishes[0]?.compatibility ?? null;
    return[{...p,dishes,km,match,rank:profile?(match??50)*.65+(overall(p)??5)*2.5+(km===null?0:10/(1+km/3)):(overall(p)??-1)*10}];
  }).sort((a,b)=>sort==='distance'?(a.km??Infinity)-(b.km??Infinity)||(overall(b)??-1)-(overall(a)??-1):sort==='score'?(overall(b)??-1)-(overall(a)??-1):b.rank-a.rank);
}

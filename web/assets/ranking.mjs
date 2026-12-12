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
export const overall=p=>Object.values(p.scores).reduce((a,b)=>a+b,0)/4;
export function rankPlaces(places,profile,location,radius=0,sort='match'){
  return places.flatMap(p=>{
    const km=location?distance(location,p):null;
    if(radius>0&&(km===null||km>radius))return[];
    if(profile&&p.price>profile.budget)return[];
    const dishes=p.dishes.filter(d=>!profile?.avoid?.some(a=>d.ingredients.some(i=>i.toLowerCase().includes(a.toLowerCase())) || d.name.toLowerCase().includes(a.toLowerCase()))).map(d=>{
      const compatibility=profile?Math.round(100*(1-(Math.abs(d.spicy-profile.spicy)+Math.abs(d.sweet-profile.sweet)+Math.abs(d.rich-profile.rich))/12)):null;
      return{...d,compatibility,rank:profile?compatibility*.8+d.score*2:d.score*10};
    }).sort((a,b)=>b.rank-a.rank);
    if(!dishes.length)return[];
    const match=dishes[0].compatibility;
    return[{...p,dishes,km,match,rank:profile?match*.65+overall(p)*2.5+(km===null?0:10/(1+km/3)):overall(p)*10}];
  }).sort((a,b)=>sort==='distance'?(a.km??Infinity)-(b.km??Infinity)||overall(b)-overall(a):sort==='score'?overall(b)-overall(a):b.rank-a.rank);
}

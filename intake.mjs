// No storage, requests or browser side effects at import. Keep only allowed fields.
const fail=message=>{throw new Error(message)};
const isObject=x=>x!==null && typeof x==='object' && !Array.isArray(x);
function positive(x){
  if(typeof x==='string' && /^\d+(?:\.\d+)?$/.test(x.trim())) x=Number(x);
  if(!Number.isFinite(x)||x<=0)fail('Use a positive number or omit the field.');
  return x;
}
function count(x,limit){
  x=positive(x);
  if(!Number.isInteger(x)||x>limit)fail(`Use a whole count up to ${limit}.`);
  return x;
}
export function millimetres(value,unit){
  const factors={mm:1,cm:10,m:1000,ft:304.8,in:25.4};
  if(typeof unit!=='string'||!Object.hasOwn(factors,unit))fail('Specify mm, cm, m, ft or in.');
  const mm=Math.round(positive(value)*factors[unit]);
  if(mm<1||mm>100000)fail('Check dimension and unit.');
  return mm;
}
export function buildingRecord(input){
  const data=input?.attributes??input;
  if(!isObject(data))fail('Choose one building record.');
  const out={source:'documented'};
  for(const k of ['width','depth','ceiling','wallThickness'])if(data[k]!=null)out[k]=millimetres(data[k],data.unit);
  if(data.floors!=null)out.floors=count(data.floors,6);
  if(data.rooms!=null&&data.TOTAL_ROOMS!=null||data.area!=null&&data.SQFT_FLOOR!=null)fail('Use one value per record field.');
  const rooms=data.rooms??data.TOTAL_ROOMS;
  if(rooms!=null)out.rooms=count(rooms,288);
  const area=data.area??data.SQFT_FLOOR;
  if(area!=null){
    const unit=data.area!=null?data.areaUnit:'ft2';
    if(!['ft2','m2'].includes(unit))fail('Specify ft2 or m2 for floor area.');
    out.areaM2=positive(area)*(unit==='ft2'?0.09290304:1);
    if(out.areaM2>10000)fail('Check building floor area.');
  }
  if(Object.keys(out).length===1)fail('No building facts found. Do not use parcel area.');
  return out;
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
function intersects(a,b,c,d){
  for(const i of [0,1])if(Math.max(a[i],b[i])<Math.min(c[i],d[i])||Math.max(c[i],d[i])<Math.min(a[i],b[i]))return false;
  return cross(a,b,c)*cross(a,b,d)<=0 && cross(c,d,a)*cross(c,d,b)<=0;
}
function localRing(coords){
  if(!Array.isArray(coords)||coords.length<4||coords.length>257)fail('Use a single closed ring with 3–256 corners.');
  for(const p of coords)if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>=89)fail('Use WGS84 longitude and latitude only.');
  const [lon,lat]=coords[0],last=coords.at(-1);
  if(last[0]!==lon||last[1]!==lat)fail('Close the outline.');
  // WGS84 tangent scale at first corner, east/right and south/down, millimetres.
  const rad=Math.PI/180, e2=0.00669437999014, w=1-e2*Math.sin(lat*rad)**2;
  const east=6378137000*rad*Math.cos(lat*rad)/Math.sqrt(w),south=6378137000*rad*(1-e2)/w**1.5;
  const ring=coords.slice(0,-1).map(([x,y])=>[Math.round((x-lon)*east)||0,Math.round((lat-y)*south)||0]);
  let twiceArea=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];
    if(Math.hypot(...a)>100000||Math.hypot(a[0]-b[0],a[1]-b[1])<10)fail('Check building size or duplicate corners.');
    if(!cross(a,b,c)&&(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])<0)fail('Outline doubles back.');
    for(let j=i+2;j<ring.length;j++){
      if(i===0&&j===ring.length-1)continue;
      if(intersects(a,b,ring[j],ring[(j+1)%ring.length]))fail('Outline crosses itself.');
    }
    twiceArea+=cross([0,0],a,b);
  }
  if(Math.abs(twiceArea)<2e6)fail('Check footprint area.');
  return {ring,footprintM2:Math.abs(twiceArea)/2e6};
}
export function buildingFootprint(input,{confirmedBuilding=false}={}){
  const feature=input?.type==='FeatureCollection'&&input.features?.length===1?input.features[0]:input;
  const g=feature?.geometry,tags=feature?.properties??{};
  if(feature?.type!=='Feature'||g?.type!=='Polygon'||!Array.isArray(g.coordinates)||g.coordinates.length!==1||!isObject(tags))fail('Choose one building Polygon without holes.');
  if(Object.keys(tags).some(k=>/^(parcel(_?id)?|pin|sqft_land|lot(_?id)?)$/i.test(k))||tags.building==='no'||(!confirmedBuilding&&!(typeof tags.building==='string'&&tags.building.trim())))fail('Verify a building footprint, not a parcel.');
  const out={...localRing(g.coordinates[0]),source:'estimated',warnings:[]};
  if(tags['building:levels']!=null){
    try{out.floors=count(tags['building:levels'],6)}catch{out.warnings.push('Check the number of levels manually.')}
  }
  if(tags.height!=null){
    try{out.overallHeight=millimetres(String(tags.height).replace(/\s*m$/,''),'m')}catch{out.warnings.push('Overall height ignored; verify units.')}
  }
  return out;
}
export const localOnly=()=>['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname)&&['http:','https:'].includes(globalThis.location?.protocol);
export async function lookupWay(id,{consent=false}={}){
  const nodeCLI=typeof globalThis.location==='undefined'&&globalThis.process?.release?.name==='node';
  if((!localOnly()&&!nodeCLI)||consent!==true)fail('Use a local copy and explicitly allow a lookup.');
  if(typeof id!=='string'||!/^[1-9]\d{0,14}$/.test(id))fail('Enter a numeric OpenStreetMap way ID.');
  try{
    const response=await fetch('https://overpass-api.de/api/interpreter',{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      signal:AbortSignal.timeout(16000),body:new URLSearchParams({data:`[out:json][timeout:10];way(${id})["building"];out geom;`})
    });
    if(!response.ok)throw Error();
    const data=await response.json(), way=data.elements?.[0];
    if(data.remark||data.elements?.length!==1||way.type!=='way'||way.id!==Number(id)||!Array.isArray(way.geometry))throw Error();
    const polygon=way.geometry.map(({lon,lat})=>[lon,lat]);
    return {...buildingFootprint({type:'Feature',properties:way.tags,geometry:{type:'Polygon',coordinates:[polygon]}}),credit:'© OpenStreetMap contributors · ODbL · openstreetmap.org/copyright'};
  }catch{fail('No usable building returned. Check the way or use a local file instead.');}
}

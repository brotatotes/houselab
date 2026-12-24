import {millimetres} from './intake.mjs';

function check(ok,detail){if(!ok)throw Error(`Check ${detail}.`)}
function vector(v,n=2){
  check(Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7),'plan or image coordinates');return v;
}
function span(a,b){
  vector(a);vector(b);
  const value=Math.hypot(a[0]-b[0],a[1]-b[1]);check(value>=2,'calibration points');return value;
}
function ratio({a,b,length,unit}={}){
  return millimetres(length,unit)/span(a,b);
}
// Explicitly assisted: the caller picks both ends of a reference and a target.
// No image bytes, GPS/EXIF or file names belong in the result.
export function imageSpan(reference,start,end){
  const mm=Math.round(span(start,end)*ratio(reference));
  check(mm>0&&mm<=100000,'reference scale');
  return {mm,source:'estimated',warning:'Use a straight-on image and two spans on the same plane. Verify on site.'};
}
const scales={mm:1,cm:10,m:1000,ft:304.8,in:25.4};
function keys(value,allowed){
  check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k)),'supported plan fields');
}
export function scaledPlan(input){
  keys(input,['unit','reference','levels']);
  const {unit,reference,levels}=input;
  check(Array.isArray(levels)&&levels.length>=1&&levels.length<=6,'one to six plan levels');
  check(typeof unit==='string'&&(unit==='px'||Object.hasOwn(scales,unit)),'plan unit');
  const pixels=unit==='px';
  if(pixels)keys(reference,['a','b','length','unit']);
  else check(!Object.hasOwn(input,'reference'),'reference only with px');
  const factor=pixels?ratio(reference):scales[unit];
  const source=pixels?'estimated':'documented';
  return {source,levels:levels.map(level=>{
    keys(level,['rooms','openings']);
    const {rooms,openings=[]}=level;
    check(Array.isArray(rooms)&&rooms.length>0&&rooms.length<=48,'plan rooms');
    check(Array.isArray(openings)&&openings.length<=160,'plan openings');
    for(const room of rooms){vector(room,4);check(room[0]<room[2]&&room[1]<room[3],'left, top, right, bottom order')}
    const origin=[0,1].map(k=>Math.min(...rooms.map(r=>r[k])));
    function convert(v){return v.map((x,k)=>Math.round((x-origin[k%2])*factor))}
    const boxes=rooms.map(convert);
    const width=Math.max(...boxes.map(b=>b[2])),depth=Math.max(...boxes.map(b=>b[3]));
    check(width<=24000&&depth<=24000,'maximum 24 m per side');
    let area=0;
    for(const [i,[a,b,c,d]] of boxes.entries()){
      check(c-a>=700&&d-b>=700,'room minimum 700 mm');
      check(!boxes.slice(0,i).some(([e,f,g,h])=>e<c&&g>a&&f<d&&h>b),'overlapping rooms');
      area+=(c-a)*(d-b);
    }
    check(area===width*depth,'rooms must fill a rectangle without gaps; include halls');
    const gaps=openings.map(o=>{
      keys(o,['type','a','b']);
      check(['door','passage','window'].includes(o.type),'opening type');
      const a=convert(vector(o.a)),b=convert(vector(o.b));
      check([a,b].every(([x,z])=>x>=0&&z>=0&&x<=width&&z<=depth),'opening bounds');
      check((a[0]===b[0]||a[1]===b[1])&&Math.hypot(a[0]-b[0],a[1]-b[1])>=100,'opening endpoints');
      return {type:o.type,a,b};
    });
    return {width,depth,rooms:boxes,openings:gaps};
  })};
}

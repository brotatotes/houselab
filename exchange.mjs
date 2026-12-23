import {checkFlights} from './stairs.mjs';
import {catalog} from './catalog.mjs';
import {spans,footprint,overlaps} from './geometry.mjs';
import {history} from './layout.mjs';
import {sources} from './measure.mjs';

// A closed v1 vocabulary: reject unsupported fields instead of silently losing
// them on save. Never incorporate untrusted strings into an error message.
export const maxBytes=1024*1024;
function check(ok,what){if(!ok)throw new Error(`Check ${what}.`);}
function record(v,fields){
  check(v&&typeof v==='object'&&!Array.isArray(v),'object format');
  const known=fields.split(' ');check(Object.keys(v).every(k=>known.includes(k)),'unsupported fields');
}
function list(v,max,min=0){check(Array.isArray(v)&&v.length>=min&&v.length<=max,'list length');return v;}
function number(n,min,max){check(Number.isFinite(n)&&n>=min&&n<=max,'numeric range');return n;}
function text(v){check(typeof v==='string'&&v.length<=80&&v.trim()&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v),'name or label');return v;}
function id(v){check(typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v),'identifier');return v;}
function color(v){check(typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v),'finish color');}
function unique(items){check(new Set(items.map(v=>id(v?.id))).size===items.length,'duplicate identifiers');}
function coords(v,n=2){for(const x of list(v,n,n))number(x,-30000,30000);}
function source(v){check(typeof v==='string'&&Object.hasOwn(sources,v),'dimension source');}
function provenance(v,keys){
  if(v.source!==undefined)source(v.source);
  if(v.confidence!==undefined){record(v.confidence,keys);for(const basis of Object.values(v.confidence))source(basis);}
}
export function validateItems(items,level){
  unique(list(items,150));
  for(const f of items){
    record(f,'id label type x z width depth height yaw material source confidence');text(f.label);
    check(catalog.has(f.type),'furniture type');provenance(f,'x z width depth height yaw');
    coords([f.x,f.z]);if(f.yaw!==undefined)number(f.yaw,-360,360);
    if(f.material!==undefined)color(f.material);
  }
  // Validation operates on a scratch history, never the open editor.
  check(!history({...level,furniture:[]}).commit(items),'furniture dimensions, fit or collisions');return items;
}
function validateLevel(l){
  record(l,'id name height elevation wallThickness rooms walls rugs furniture stairs source confidence');
  if(l.name!==undefined)text(l.name);provenance(l,'height elevation wallThickness');
  number(l.height,2000,6000);number(l.wallThickness,50,600);number(l.elevation,0,20000);
  unique(list(l.rooms,48,1));unique(list(l.walls,160,4));
  const areas=[];
  for(const r of l.rooms){
    record(r,'id name bounds walk source confidence');text(r.name);provenance(r,'width depth');coords(r.bounds,4);
    const [a,b,c,d]=r.bounds;number(c-a,700,24000);number(d-b,700,24000);
    const area=footprint({x:(a+c)/2,z:(b+d)/2,width:c-a,depth:d-b});
    check(!areas.some(p=>overlaps(p,area)),'overlapping rooms');areas.push(area);
    if(r.walk!==undefined){coords(r.walk,3);number(r.walk[0],a,c);number(r.walk[1],b,d);number(r.walk[2],-360,360);}
  }
  const openings=[];
  for(const w of l.walls){
    record(w,'id a b openings source confidence');provenance(w,'length');coords(w.a);coords(w.b);
    const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1];check(!dx||!dz,'axis-aligned walls');number(Math.hypot(dx,dz),100,24000);
    for(const o of list(w.openings,32)){
      record(o,'id type width height sill offset swing source confidence');provenance(o,'width height sill offset');
      check(['window','passage','door'].includes(o.type),'opening type');
      if(o.id!==undefined||o.type==='door')openings.push(o);
      number(o.offset,0,24000);number(o.width,100,15000);number(o.height,o.type==='window'?100:1800,l.height);
      if(o.sill!==undefined)number(o.sill,0,o.type==='window'?l.height:0);
      if(o.swing!==undefined)check(o.type==='door'&&[1,-1].includes(o.swing),'door swing');
    }
    try{spans(w,l.height);}catch{throw Error('Check opening extents and spacing.');}
  }
  unique(openings);check(l.walls.reduce((s,w)=>s+w.openings.length,0)<=160,'opening count');
  // The slab and roof are rectangular. Check a continuous wall run on
  // each edge, allowing split walls in either direction and actual apertures.
  const ranges=[0,1].map(k=>{
    const ends=l.walls.flatMap(w=>[w.a[k],w.b[k]]);return [Math.min(...ends),Math.max(...ends)];
  });
  for(const k of [0,1]){
    for(const edge of ranges[1-k]){
      const runs=l.walls.filter(w=>w.a[1-k]===edge&&w.b[1-k]===edge)
        .map(w=>[w.a[k],w.b[k]].sort((a,b)=>a-b)).sort((a,b)=>a[0]-b[0]);
      let cursor=ranges[k][0];
      for(const [start,end] of runs){check(start===cursor,'rectangular perimeter');cursor=end;}
      check(cursor===ranges[k][1],'rectangular perimeter');
    }
    const [min,max]=ranges[k];
    number(max-min,700,24000);for(const r of l.rooms){number(r.bounds[k],min,max);number(r.bounds[k+2],min,max);}
  }
  if(l.rugs!==undefined)for(const r of list(l.rugs,24)){
    record(r,'x z width depth color line');coords([r.x,r.z]);number(r.width,100,24000);number(r.depth,100,24000);color(r.color);color(r.line);
  }
  if(l.stairs!==undefined){
    unique(list(l.stairs,8));
    for(const s of l.stairs){
      record(s,'id role direction bounds steps source confidence');provenance(s,'width depth');coords(s.bounds,4);
      check(['up','down'].includes(s.role)&&['north','south','east','west'].includes(s.direction),'stair direction');
      check(Number.isInteger(s.steps),'stair count');number(s.steps,4,48);
      number(s.bounds[2]-s.bounds[0],700,24000);number(s.bounds[3]-s.bounds[1],700,24000);
    }
  }
  validateItems(l.furniture,l);
}
export function validateModel(model){
  record(model,'version name units source accuracy levels');check(model.version===1&&model.units==='mm','v1 format and mm units');
  text(model.name);source(model.source);if(model.accuracy!==undefined)text(model.accuracy);
  unique(list(model.levels,6,1));check(model.levels[0].elevation===0,'ground floor elevation (0 mm)');
  for(const l of model.levels)validateLevel(l);checkFlights(model.levels);return model;
}
function decode(raw){
  check(typeof raw==='string'&&raw.length<=maxBytes&&new TextEncoder().encode(raw).length<=maxBytes,'file size (1 MiB maximum)');
  try{return JSON.parse(raw);}catch{throw Error('Invalid JSON. No changes made.');}
}
export function readModel(raw){return validateModel(decode(raw));}
export function readLayout(raw,model,level){
  const v=decode(raw);record(v,'version kind units model level name items');
  check(v.version===1&&v.kind==='layout'&&v.units==='mm','v1 layout format');text(v.name);
  check(v.model===model.name&&v.level===level.id,'matching model and floor');validateItems(v.items,level);return v;
}
export function writeLayout(model,level,name){
  const raw=JSON.stringify({version:1,kind:'layout',units:'mm',model:model.name,level:level.id,name,items:level.furniture},null,2);
  readLayout(raw,model,level);return raw;
}
// Input is clear inside-face spans, not wall axes. Scale only the two drawn
// spans; wall thickness and ceiling are independent real-world measurements.
export function measuredRoom({name,width,depth,height,wallThickness:t,confidence,reference}){
  text(name);number(t,50,600);number(height,2000,6000);number(width,1,24000);number(depth,1,24000);
  const factor=reference?number(reference.actual,1,24000)/number(reference.drawn,1,24000):1;
  const w=number(Math.round(width*factor),900,24000)+t,d=number(Math.round(depth*factor),900,24000)+t;
  record(confidence,'width depth height wallThickness');for(const key of ['width','depth','height','wallThickness'])source(confidence[key]);
  const corners=[[0,0],[w,0],[w,d],[0,d]];
  return validateModel({version:1,units:'mm',name,source:'estimated',levels:[{
    id:'main',height,wallThickness:t,elevation:0,confidence:{height:confidence.height,wallThickness:confidence.wallThickness},
    rooms:[{id:'room',name,bounds:[0,0,w,d],confidence:{width:confidence.width,depth:confidence.depth}}],
    walls:['north','east','south','west'].map((id,i)=>({id,a:corners[i],b:corners[(i+1)%4],openings:[]})),furniture:[],rugs:[]
  }]});
}

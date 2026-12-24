import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconstruct,envelope} from './rebuild.mjs';
import {buildingRecord} from './intake.mjs';
import {scaledPlan,imageSpan} from './survey.mjs';
import {readModel} from './exchange.mjs';
import {confidence} from './measure.mjs';
import {tracePlan} from './trace.mjs';

const source={unit:'m',levels:[{rooms:[[0,0,3,3],[3,0,7,3],[0,3,7,5]],openings:[
  {type:'window',a:[6,0],b:[4,0]},{type:'door',a:[3,1.9],b:[3,1]},
  {type:'passage',a:[5,3],b:[6,3]}]}]};
const plan=scaledPlan(source);
const measured=value=>({value,source:'measured'});
const roundTrip=m=>assert.deepEqual(readModel(JSON.stringify(m,null,2)),m);
test('T junction merges a partial shared edge, reversed endpoints produce forward offsets',()=>{
  const r=reconstruct({plan}),l=r.model.levels[0];roundTrip(r.model);
  assert.equal(l.walls.length,6);assert.equal(r.areaM2,35);
  const wall=l.walls.find(w=>w.a[1]===3000&&w.b[1]===3000);
  assert.deepEqual(wall.b,[7000,3000]);assert.equal(wall.openings[0].offset,5000);
  const door=l.walls.flatMap(w=>w.openings).find(o=>o.type==='door');
  assert.equal(door.width,900);assert.equal(door.offset,1000);
  assert.equal(confidence(r.model,door,'width'),'Documented');assert.equal(confidence(r.model,door,'height'),'Estimated');
  assert.ok(r.unknown.includes('ceiling'));assert.match(r.next,/ceiling/);
});
test('do not connect separated collinear runs',()=>{
  const rooms=[[0,0,2,2],[2,0,4,2],[0,2,4,4],[0,4,2,6],[2,4,4,6]];
  const level={rooms};const build=()=>reconstruct({plan:scaledPlan({unit:'m',levels:[level]})});
  assert.equal(build().model.levels[0].walls.filter(w=>w.a[0]===2000&&w.b[0]===2000).length,2);
  level.openings=[{type:'door',a:[2,2.5],b:[2,3.4]}];assert.throws(build,/continuous wall/);
});
test('refuse free floating, crossing and overlapping openings',()=>{
  for(const [a,b,pattern] of [[[1,1],[1,2],/continuous/],[[2,3],[4,3],/crossing/],[[3,1],[3,2],/spacing/]]){
    const v=structuredClone(source);v.levels[0].openings.push({type:'door',a,b});
    assert.throws(()=>reconstruct({plan:scaledPlan(v)}),pattern);
  }
});
test('area cannot set dimensions; hints do not invent rooms or ceiling heights',()=>{
  const record=buildingRecord({SQFT_FLOOR:1400,TOTAL_ROOMS:6});
  assert.throws(()=>reconstruct({record}),/missing width/);
  const result=reconstruct({record,corrections:{width:measured(7800),depth:imageCorrection(),floors:measured(2)}});
  const [a,b]=result.model.levels;
  assert.deepEqual(a.rooms[0].bounds,[0,0,7800,5000]);assert.equal(b.elevation,2800);
  assert.equal(confidence(result.model,a.rooms[0],'width'),'Measured');
  assert.equal(confidence(result.model,a.rooms[0],'depth'),'Estimated');
  assert.equal(confidence(result.model,b.rooms[0],'width'),'Estimated');
  assert.ok(result.unknown.includes('interior partitions'));assert.match(result.conflicts[0],/Area/);
  roundTrip(result.model);
  function imageCorrection(){const {mm,source}=imageSpan({a:[0,0],b:[50,0],length:1,unit:'m'},[20,20],[20,270]);return {value:mm,source}}
});
test('rotated building normalized, irregular footprint requires consent; credit survives',()=>{
  const footprint={ring:[[0,0],[8000,6000],[5000,10000],[-3000,4000]],footprintM2:50,
    floors:2,overallHeight:8000,credit:'© OpenStreetMap contributors · ODbL · openstreetmap.org/copyright'};
  const b=envelope(footprint);assert.equal(b.width,10000);assert.equal(b.depth,5000);assert.equal(b.irregular,false);
  const r=reconstruct({footprint,swap:true});assert.equal(r.facts.width.value,5000);assert.equal(r.facts.ceiling.via,'placeholder');
  assert.equal(r.model.accuracy,footprint.credit);roundTrip(r.model);
  const irregular={ring:[[0,0],[6000,0],[6000,2000],[4000,2000],[4000,5000],[0,5000]],footprintM2:24};
  assert.throws(()=>reconstruct({footprint:irregular}),/irregular/);
  assert.match(reconstruct({footprint:irregular,approximate:true}).warnings.join(),/6.00 m²/);
});
test('plan wins over record; explicit edits rescale, do not silently label partitions measured',()=>{
  const record=buildingRecord({unit:'m',width:8,depth:5,floors:2,rooms:5,ceiling:2.5});
  const r=reconstruct({record,plan});assert.equal(r.conflicts.length,3);assert.equal(r.facts.width.value,7000);
  const next=reconstruct({record,plan,corrections:{width:measured(7700)}});
  const l=next.model.levels[0];assert.equal(l.rooms[0].bounds[2],3300);
  assert.equal(confidence(next.model,l.rooms[0],'width'),'Estimated');assert.equal(confidence(next.model,l,'height'),'Documented');
  assert.equal(next.facts.width.source,'measured');assert.equal(plan.levels[0].width,7000);
  assert.throws(()=>reconstruct({record,plan,corrections:{floors:measured(3)}}),/floor count/);
  assert.throws(()=>reconstruct({plan,corrections:{width:measured(701)}}),/minimum/);
});
// Rasterize only wall strokes and gaps. No room boxes, types, real-world
// dimensions (except one scale bar) or sample names go into the extractor.
function raster(l,step){
  const min=[0,1].map(k=>Math.min(...l.walls.map(w=>w.a[k])));
  const [width,height]=[0,1].map(k=>Math.ceil((Math.max(...l.walls.map(w=>w.b[k]))-min[k])/step)+21);
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  for(const {a,b,openings} of l.walls){
    const k=a[0]===b[0]?1:0, start=Math.round((a[k]-min[k])/step),end=Math.round((b[k]-min[k])/step);
    const pos=Math.round((a[1-k]-min[1-k])/step);
    for(let t=start;t<=end;t++){
      if(openings.some(o=>t>=start+Math.round(o.offset/step)&&t<start+Math.round((o.offset+o.width)/step)))continue;
      for(let d=-1;d<=1;d++){
        const [x,z]=k?[pos+d,t]:[t,pos+d],p=((z+10)*width+x+10)*4;data.fill(0,p,p+3);
      }
    }
  }
  return {width,height,data};
}
function dimensions(l){
  const min=[0,1].map(k=>Math.min(...l.walls.map(w=>w.a[k])));
  const rooms=l.rooms.map(r=>r.bounds.map((x,i)=>x-min[i%2]));
  const gaps=l.walls.flatMap(w=>w.openings.map(o=>[w.a[0]-min[0],w.a[1]-min[1],+(w.a[0]===w.b[0]),o.offset,o.width]));
  const order=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];return 0};
  return [...rooms.sort(order),...gaps.sort(order)];
}
for(const file of ['sample.json','loft.json'])for(const step of [10,17])test(`${file} at ${step} mm/px: blinded room bounds and opening offsets from strokes`,t=>{
  const original=readModel(readFileSync(new URL(file,import.meta.url),'utf8'));
  const levels=original.levels.map(l=>tracePlan(raster(l,step)));
  const plan=scaledPlan({unit:'px',reference:{a:[0,0],b:[100,0],length:step*100,unit:'mm'},levels});
  const r=reconstruct({plan});roundTrip(r.model);
  for(const [i,l] of r.model.levels.entries()){
    const got=dimensions(l),expected=dimensions(original.levels[i]);
    assert.equal(l.rooms.length,original.levels[i].rooms.length);assert.equal(got.length,expected.length);
    const diffs=got.flat().map((x,k)=>Math.abs(x-expected.flat()[k]));
    const error=Math.max(...diffs);
    t.diagnostic(`Floor ${i+1}: ${l.rooms.length} rooms, ${got.length-l.rooms.length} gaps; max absolute horizontal error ${error} mm over ${diffs.length} values`);
    assert.ok(error<=(step===10?0:step));assert.equal(confidence(r.model,l.rooms[0],'width'),'Estimated');
  }
});
test('ambiguous symbols or blank raster fail closed; T junction works',()=>{
  const image=raster(reconstruct({plan}).model.levels[0],10);
  assert.equal(tracePlan(image).rooms.length,3);
  const i=(100*image.width+100)*4;image.data.fill(0,i,i+3);
  assert.throws(()=>tracePlan(image),/clean/);image.data.fill(255);assert.throws(()=>tracePlan(image),/clean/);
});
test('a full corrected span keeps its own source across export',()=>{
  const {model}=reconstruct({plan,corrections:{width:measured(8000)}});
  const reopened=readModel(JSON.stringify(model));
  const wall=reopened.levels[0].walls.find(w=>w.b[0]-w.a[0]===8000);
  assert.equal(confidence(reopened,wall,'length'),'Measured');
  assert.equal(confidence(reopened,wall.openings[0],'width'),'Estimated');
});

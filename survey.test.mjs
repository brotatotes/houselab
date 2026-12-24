import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageSpan,scaledPlan} from './survey.mjs';
const reference={a:[3,4],b:[103,4],length:2,unit:'m'};
const level={rooms:[[-100,20,60,250],[60,20,230,250]],openings:[{type:'door',a:[60,65],b:[60,110]},{type:'window',a:[75,20],b:[165,20]}]};
test('calibrated image lengths remain estimates; reject zero-length references',()=>{
  const r=imageSpan(reference,[0,0],[30,40]);assert.equal(r.mm,1000);assert.equal(r.source,'estimated');
  assert.throws(()=>imageSpan({...reference,b:reference.a},[0,0],[10,10]));
});
test('calibrated plan from pixels: common local origin and preserved door and window spans',()=>{
  const p=scaledPlan({unit:'px',reference,levels:[level]});assert.equal(p.source,'estimated');
  assert.deepEqual(p.levels[0],{width:6600,depth:4600,rooms:[[0,0,3200,4600],[3200,0,6600,4600]],openings:[{type:'door',a:[3200,900],b:[3200,1800]},{type:'window',a:[3500,0],b:[5300,0]}]});
});
test('declared units normalize multiple levels, never treated as measured',()=>{
  const p=scaledPlan({unit:'ft',levels:[{rooms:[[0,0,30,25]]},{rooms:[[0,0,15,25],[15,0,30,25]]}]});assert.equal(p.source,'documented');assert.equal(p.levels[1].width,9144);assert.equal(p.levels[0].depth,7620);
});
test('reject missing scale, unsupported fields, extrapolation, gaps, overlap, diagonal openings',()=>{
  for(const bad of [{unit:'px',levels:[level]},{unit:'m',levels:[{rooms:[[0,0,3,3],[4,0,6,3]]}]},{unit:'m',levels:[{rooms:[[0,0,3,3],[2,0,6,3]]}]},{unit:'m',levels:[{rooms:[[0,0,3,3]],unknown:1}]},...[[[1,1],[2,2]],[[0,0],[0,4]]].map(([a,b])=>({unit:'m',levels:[{rooms:[[0,0,3,3]],openings:[{type:'door',a,b}]}]}))])assert.throws(()=>scaledPlan(bad));
});

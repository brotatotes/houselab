import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readModel,readLayout,writeLayout,measuredRoom,maxBytes} from './exchange.mjs';
const raw=readFileSync(new URL('./sample.json',import.meta.url),'utf8');
test('v1 Cedar and layout round-trip; imported edits never mutate the open floor',()=>{
  const m=readModel(raw),l=m.levels[0];assert.deepEqual(m,JSON.parse(raw));assert.deepEqual(readModel(JSON.stringify(m)),m);
  const layout=writeLayout(m,l,'Study'),copy=readLayout(layout,m,l);assert.deepEqual(copy.items,l.furniture);
  copy.items[0].width=100;assert.equal(l.furniture[0].width,2300);assert.throws(()=>readLayout(JSON.stringify(copy),m,l));
  assert.throws(()=>readLayout(layout,m,{...l,id:'other'}));assert.deepEqual(m,JSON.parse(raw));
});
test('invalid JSON, unsupported keys, duplicate ids, numeric abuse, bad colors, overlap and unsafe names rejected',()=>{
  assert.throws(()=>readModel('{"fictional":'),/Invalid JSON/);assert.throws(()=>readModel(' '.repeat(maxBytes+1)),/size/);
  for(const change of [m=>m.units='cm',m=>m.levels[0].walls[0].openings[0].width=10000,m=>m.levels[0].rooms[0].confidence={depth:'guessed'},
    m=>m.levels[0].rooms[0].name='\u0000',m=>m.levels[0].rooms[0].bounds[2]=5500,m=>m.levels[0].furniture[1].id='sofa',
    m=>m.levels[0].furniture[0].material='url(x)',m=>m.levels[0].furniture[0].yaw=1e99,m=>m.levels[0].furniture[0].z=2100,
    m=>m.levels[0].rugs[0].extra='unsupported',m=>m.levels[0].walls[0].openings[0].width=null]){
    const m=JSON.parse(raw);change(m);assert.throws(()=>readModel(JSON.stringify(m)));
  }
});
test('2:1 scale calibration applies before adding wall thickness, never scales ceiling or metadata',()=>{
  const input={name:'Fictional study',width:2000,depth:1700,height:2600,wallThickness:120,reference:{drawn:800,actual:1600},confidence:{width:'measured',depth:'estimated',wallThickness:'documented',height:'measured'}};
  const m=measuredRoom(input),l=m.levels[0];assert.deepEqual(l.rooms[0].bounds,[0,0,4120,3520]);assert.equal(l.height,2600);
  assert.equal(l.rooms[0].confidence.depth,'estimated');assert.equal(l.confidence.wallThickness,'documented');assert.deepEqual(readModel(JSON.stringify(m)),m);
  assert.throws(()=>measuredRoom({...input,reference:{drawn:0,actual:300}}));
});
test('rectangular shell permits reversed split edges but not gaps, overlaps or a floating base',()=>{
  const m=readModel(raw),l=m.levels[0];
  const simple=measuredRoom({name:'Test',width:3000,depth:3100,height:2500,wallThickness:100,
    confidence:{width:'estimated',depth:'estimated',height:'estimated',wallThickness:'estimated'}});
  const edges=simple.levels[0].walls;edges[0].b=[900,0];edges.push({id:'split',a:[3100,0],b:[900,0],openings:[]});
  assert.deepEqual(readModel(JSON.stringify(simple)),simple);
  for(const n of [899,901]){edges[4].b=[n,0];assert.throws(()=>readModel(JSON.stringify(simple)),/perimeter/);}
  l.elevation=3000;assert.throws(()=>readModel(JSON.stringify(m)),/ground floor/);
});

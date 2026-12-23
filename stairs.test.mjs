import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readModel,readLayout,writeLayout} from './exchange.mjs';
import {stairGeometry} from './stairs.mjs';
import {assess,history} from './layout.mjs';
import {navigation} from './navigation.mjs';
const raw=readFileSync(new URL('./loft.json',import.meta.url),'utf8');
test('Linden round-trips independently edited floors even when furniture IDs repeat',()=>{
  const m=readModel(raw),[low,high]=m.levels;
  const lower=history(low),upper=history(high),a=writeLayout(m,low,'Matinee'),b=writeLayout(m,high,'Reading');
  assert.throws(()=>readLayout(a,m,high),/floor/);assert.throws(()=>readLayout(b,m,low),/floor/);
  assert.equal(lower.commit(low.furniture.filter(f=>f.id!=='sofa')),undefined);
  assert.equal(upper.commit(high.furniture.filter(f=>f.id!=='books')),undefined);
  assert(high.furniture.some(f=>f.id==='sofa'));assert(low.furniture.some(f=>f.id==='books'));
  assert.deepEqual(readModel(JSON.stringify(m)),m);assert(lower.undo());assert.equal(writeLayout(m,low,'Matinee'),a);
  assert.notEqual(writeLayout(m,high,'Reading'),b);assert(upper.undo());assert.deepEqual(m,JSON.parse(raw));
});
test('Linden stair endpoints and landings: 16 equal rises, no step beyond void, clear approach on both storeys',()=>{
  const [a,b]=readModel(raw).levels,g=stairGeometry(a.stairs[0],b.elevation-a.elevation);
  assert.equal(g.riser,180);assert.equal(g.tread,255);assert.equal(g.across,1100);
  assert.deepEqual(g.at(0),[-2380,1160]);assert.deepEqual(g.at(1),[-2380,-2920]);assert.equal(g.steps.at(-1).top,2880);
  assert.deepEqual(g,stairGeometry(b.stairs[0],2880));
  for(const [floor,landing] of [[a,1800],[b,-3480]]){
    assert(navigation(floor).free({x:-2380,z:landing}));assert(!navigation(floor).free({x:-2380,z:0}));
    const piece={...a.furniture[1],id:'on-stairs',x:-2380,z:0};assert.match(assess(floor,piece).error,/stairwell/);
  }
  const p={x:-2380,z:1960};navigation(a).move(p,0,-1400);assert(p.z>=1370&&p.z<=1400);
});
test('stair mismatches, missing pairs, excessive rises, tight floors and wall clashes rejected',()=>{
  for(const change of [(a,b)=>b.stairs[0].bounds[0]++,(a,b)=>b.stairs=[],(a,b)=>b.stairs[0].role='up',
    (a,b)=>b.elevation=2700,(a,b)=>b.elevation=4500,(a,b)=>b.stairs[0].direction='east',
    (a,b)=>{for(const f of [a,b])f.stairs[0].bounds[0]=-3190;}]){
    const m=JSON.parse(raw);change(...m.levels);assert.throws(()=>readModel(JSON.stringify(m)),/stair|separation/);
  }
});
import {cutSurface} from './stairs.mjs';
import {footprint,overlaps} from './geometry.mjs';
import {stairBox} from './stairs.mjs';
test('slab partition leaves actual holes in every layer and no duplicate faces',()=>{
  const opening=readModel(raw).levels[1].stairs[0];
  for(const inset of [0,57.5,110]){
    const holes=[opening,{bounds:[1200,-3900,2400,300]}];
    const parts=cutSurface([-3200-inset,-4100-inset,3200+inset,4100+inset],holes);
    assert.equal(parts.reduce((s,[a,b,c,d])=>s+(c-a)*(d-b),0),(6400+2*inset)*(8200+2*inset)-1100*4080-1200*4200);
    const seen=holes.map(h=>footprint(stairBox(h)));
    for(const bounds of parts){const f=footprint(stairBox({bounds}));assert(!seen.some(p=>overlaps(p,f)));seen.push(f);}
  }
});

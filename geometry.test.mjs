import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {spans,footprint,overlaps} from './geometry.mjs';
const level=JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))).levels[0];
test('solid area equals wall area less actual apertures',()=>{for(const w of level.walls) assert.equal(spans(w,level.height).reduce((s,p)=>s+p.length*(p.top-p.base),0),Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1])*level.height-w.openings.reduce((s,o)=>s+o.width*o.height,0));});
test('overlapping cuts rejected',()=>{const w=level.walls[0];assert.throws(()=>spans({...w,openings:[w.openings[0],w.openings[0]]},level.height));});
test('rotation changes fit and edge contact is allowed',()=>{const a={x:0,z:0,width:2000,depth:800}, b=footprint({...a,x:2000});assert(!overlaps(footprint(a),b));assert(overlaps(footprint({...a,x:1}),b));assert(!overlaps(footprint({...a,x:1,yaw:90}),b));});
test('furniture starts clear',()=>{const items=level.furniture.map(footprint);for(let i=0;i<items.length;i++)for(const b of items.slice(i+1))assert(!overlaps(items[i],b));});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {footprint} from './geometry.mjs';
import {assess,gap} from './layout.mjs';
const room=JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))).levels[0];
const piece=id=>room.furniture.find(f=>f.id===id);
test('original tight reading corner: rotated chair is nearer the table than the sofa',()=>{
  const old={...piece('chair'),x:960,z:1850};
  const items=room.furniture.map(f=>f.id===old.id?old:f);
  const a=72*Math.PI/180;
  const projection=790*Math.sin(a)-60*Math.cos(a)-420;
  assert.ok(Math.abs(gap(footprint(old),footprint(piece('table')))-projection)<1e-6);
  assert.deepEqual(assess(room,piece('table'),items),{clearance:313,near:'Reading chair'});
  assert.deepEqual(assess(room,old,items),{clearance:221,near:'Three-seat sofa'});
});
test('window reading corner has wall breathing room and a usable seat approach',()=>{
  const seat=footprint(piece('chair'));
  const wallGap=Math.min(...seat.map(p=>p[0]))-room.wallThickness/2;
  assert.ok(wallGap>=95&&wallGap<=110);
  for(const id of ['sofa','table'])assert.ok(gap(seat,footprint(piece(id)))>=450,id);
});

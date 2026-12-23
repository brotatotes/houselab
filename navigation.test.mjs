import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {navigation,leaf} from './navigation.mjs';
const level=JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))).levels[0];
test('safe viewpoints, entry to dining through passage, stop at dining table',()=>{
  const n=navigation(level);
  for(const room of level.rooms)assert.equal(n.roomAt(n.start(room)),room);
  const p=n.start(level.rooms[3]);n.move(p,0,-6000);assert.equal(n.roomAt(p).id,'dining');assert.ok(p.z>=3310&&p.z<3340);
});
test('closed study blocks, swing opens south, pass both ways, cannot close on body',()=>{
  const n=navigation(level),d=n.doors.find(d=>d.id==='study'),p=n.start(level.rooms[0]);
  n.move(p,0,3500);assert.ok(p.z<=3968&&p.z>3938);assert.equal(n.toggle(d,p),null);
  assert.equal(leaf(d).z,4675);n.move(p,0,800);assert.equal(n.roomAt(p).id,'studio');
  assert.match(n.toggle(d,p),/Step clear/);assert.ok(d.open);n.move(p,0,-1300);assert.equal(n.roomAt(p).id,'lounge');
  assert.equal(n.toggle(d,p),null);assert.equal(d.open,false);
});
test('mid-sweep obstruction even with both endpoints clear',()=>{
  const n=navigation({...level,furniture:[...level.furniture,{x:4550,z:4750,width:300,depth:250,yaw:28,label:'Stool'}]});
  const d=n.doors.find(d=>d.id==='study');assert.equal(n.toggle(d,{x:4400,z:3200}),'Blocked by Stool');assert.equal(d.open,false);
});
test('east swing and north swing; exterior travel stays on model floor',()=>{
  const n=navigation(level),p=n.start(level.rooms[3]),[front,,entry]=n.doors;
  assert.equal(n.toggle(entry,p),null);assert.equal(leaf(entry).x,5875);n.move(p,-3000,0);assert.equal(n.roomAt(p).id,'studio');
  n.move(p,3000,0);assert.equal(n.toggle(front,p),null);assert.equal(leaf(front).z,6700);n.move(p,0,5000);assert.ok(p.z<=7200&&p.z>7170);
});
test('wall sliding, furniture rotation, blocked spawn recovery and floor glazing',()=>{
  const n=navigation(level);assert.equal(n.free({x:690,z:2150}),false);
  // The 330 mm gap behind the sofa is narrower than a walker. Isolate the
  // glazing for the sliding check, and check the furnished case separately.
  const furnished={x:3900,z:300};n.move(furnished,-980,-1000);assert.ok(furnished.x>3740&&furnished.x<3790);
  const p={x:3900,z:300};navigation({...level,furniture:[]}).move(p,-980,-1000);assert.ok(p.z>=270&&p.z<300&&Math.abs(p.x-2920)<1);
  const room={...level.rooms[0],walk:[2400,2100,0]};assert.ok(n.free(n.start(room)));
  const copy=structuredClone(level);copy.walls[0].openings[0].sill=0;assert.equal(navigation(copy).free({x:3900,z:120}),false);
});

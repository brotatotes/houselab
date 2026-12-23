import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,dimensionError,solids} from './catalog.mjs';
import {assess} from './layout.mjs';
import {navigation} from './navigation.mjs';
import {anchors} from './measure.mjs';
const piece={...catalog.get('sectional'),x:2400,z:2000,id:'a'};
const level={rooms:[{bounds:[0,0,5000,5000]}],height:2750,furniture:[piece],walls:[]};
test('catalog is model-independent, presets fit their supported dimensions',()=>{
  assert.equal(catalog.size,10);
  for(const f of catalog.values()){
    assert.equal(dimensionError(f),undefined);assert.match(dimensionError({...f,height:120}),/height/);
    assert.ok(Object.isFrozen(f));
  }
});
test('chaise open corner admits walking and furniture, but not on either cushion',()=>{
  const seat={...catalog.get('seat'),x:2800,z:2450,id:'b'};
  const nav=navigation(level);assert.ok(nav.free(seat));assert.equal(assess(level,seat).clearance,175);
  assert.equal(assess(level,piece,[piece,seat]).clearance,175);
  for(const change of [{x:1500},{z:1750}]){
    const p={...seat,...change};assert.ok(!nav.free(p));assert.match(assess(level,p).error,/Chaise/);
  }
  assert.ok(anchors(level).some(a=>a.point[0]===2033&&a.point[1]===2000));
});
test('90° clockwise in mathematical yaw convention moves local +z towards +x',()=>{
  const tilted={...piece,yaw:90},[base,leg]=solids(tilted);
  assert.equal(base.x,1965);assert.equal(leg.x,2835);assert.equal(leg.z,2813.5);
  const nav=navigation({...level,furniture:[tilted]});assert.ok(nav.free({x:2850,z:1600}));assert.ok(!nav.free(leg));
});

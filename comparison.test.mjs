import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './comparison.mjs';
test('comparison distinguishes added, removed, moved, resized and recoloured without mutating snapshots',()=>{
  const a=Object.freeze(['a','b','c','d','e'].map(id=>Object.freeze({id,x:120,width:900,yaw:90})));
  const b=[{id:'f'},{...a[1],x:0},{...a[2],material:'#66867a'},{...a[3],width:800},{...a[4],yaw:-270}].reverse();
  const delta=compare(a,b);assert.deepEqual(delta.added,[{id:'f'}]);assert.deepEqual(delta.removed,[a[0]]);
  assert.deepEqual(delta.changed.map(f=>f.id),['d','c','b']);assert.equal(delta.old.length,4);assert.equal(delta.next.length,4);
  assert.deepEqual(compare(a,a).changed,[]);
});

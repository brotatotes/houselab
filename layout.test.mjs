import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assess,history,gap} from './layout.mjs';import {footprint} from './geometry.mjs';
const original=JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))).levels[0];
const table=original.furniture.find(f=>f.id==='table');
test('sample pieces respect walls, openings and one another',()=>{
 for(const f of original.furniture)assert.equal(assess(original,f).error,undefined,f.id);
 assert.deepEqual(assess(original,table),{clearance:520,near:'Three-seat sofa'});
});
test('wall, doorway, exterior, other piece and malformed dimensions rejected',()=>{
 for(const [change,reason] of [[{x:3000,z:100},/north wall/],[{x:7300,z:7200,width:700},/door opening/],[{x:20000},/Outside/],[{z:850},/sofa/],[{width:NaN},/dimensions/]])assert.match(assess(original,{...table,...change}).error,reason);
});
test('rotated edge distances and allowed edge contact',()=>{
 const a=footprint({x:0,z:0,width:600,depth:600}),b={x:1000,z:0,width:500,depth:800,yaw:90};
 assert.equal(gap(a,footprint(b)),300);assert.equal(gap(a,footprint({...b,x:700})),0);
});
test('invalid edits are atomic; branch after undo drops redo',()=>{
 const l=structuredClone(original),h=history(l),change=x=>l.furniture.map(f=>f.id==='table'?{...f,x}:f);
 assert.match(h.commit(change(-3000)),/Outside/);assert(!h.canUndo);
 assert.equal(h.commit(change(2800)),undefined);assert(h.undo());assert.deepEqual(l,original);assert(h.redo());assert.equal(l.furniture[1].x,2800);h.undo();h.commit(change(2900));assert(!h.canRedo);
});

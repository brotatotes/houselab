import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {anchors,distance,lengthText,snap} from './measure.mjs';
const level=JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))).levels[0];
const near=p=>snap(p,anchors(level),80);
test('Cedar wall axes and room intersection',()=>{
  const origin=near([28,12]).point;
  assert.equal(distance(origin,near([8990,30]).point),9000);
  assert.equal(distance(origin,near([5,7190]).point),7200);
  assert.deepEqual(near([5402,4197]).point,[5400,4200]);
});
test('front opening and north glazing snap to jambs',()=>{
  assert.equal(distance(near([6810,7200]).point,near([7790,7199]).point),1000);
  assert.equal(distance(near([1050,15]).point,near([4155,20]).point),3100);
  assert.equal(near([3000,3000]).kind,'free');
});
test('millimetre and eighth-inch precision and whole-foot carry',()=>{
  assert.equal(lengthText(9000),'9.000 m');assert.equal(lengthText(9000,'us'),'29′ 6⅜″');
  assert.equal(lengthText(304,'us'),'1′ 0″');assert.throws(()=>lengthText(NaN));
});
import {confidence} from './measure.mjs';
test('dimension confidence distinguishes source, overrides and unknowns',()=>{
  const m={source:'example'},room={source:'measured',confidence:{width:'documented',depth:'estimated'}};
  assert.equal(confidence(m,{},'height'),'Example');assert.equal(confidence(m,room,'height'),'Measured');
  assert.equal(confidence(m,room,'width'),'Documented');assert.equal(confidence(m,room,'depth'),'Estimated');
  assert.equal(confidence({},room,'width'),'Documented');assert.equal(confidence({},{}),'Unverified');
});

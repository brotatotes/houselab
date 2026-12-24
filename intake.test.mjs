import test from 'node:test';
import assert from 'node:assert/strict';
import {buildingRecord,buildingFootprint,lookupWay,millimetres} from './intake.mjs';
// Synthetic deltas near the mathematical origin. Not geocoded or taken from a map.
const rect=[[0,0],[.00008,0],[.00008,-.00005],[0,-.00005],[0,0]];
const feature=(ring=rect,properties={building:'yes'})=>({type:'Feature',geometry:{type:'Polygon',coordinates:[ring]},properties});
test('convert record lengths, never guess units, ignore identifying fields',()=>{
  assert.deepEqual(buildingRecord({unit:'ft',width:'30',depth:24,ceiling:8,floors:2,owner:'discard',notes:'discard'}),{source:'documented',width:9144,depth:7315,ceiling:2438,floors:2});
  assert.equal(millimetres(12,'in'),305);assert.equal(millimetres(10,'cm'),100);
  for(const bad of [{width:5},{floors:1.5},{rooms:0},{area:20},{area:-1,areaUnit:'m2'},{unit:'m',depth:'12 ft'},{unit:'m',width:true},{area:30,areaUnit:'m2',SQFT_FLOOR:30}])assert.throws(()=>buildingRecord(bad));
});
test('one permit: documented floor area is not a footprint or a source of dimensions',()=>{
  const rec=buildingRecord({attributes:{SQFT_LAND:4000,SQFT_FLOOR:'1200',TOTAL_ROOMS:5,PARCEL_ID:'discard'}});
  assert.deepEqual(rec,{source:'documented',areaM2:1200*0.09290304,rooms:5});
  assert.throws(()=>buildingRecord({SQFT_LAND:4000}));
});
test('one WGS84 ring projects to mm and retains outline, not location or tags',()=>{
  const f=feature(rect,{building:'house','building:levels':'2',height:'6.3 m',name:'discard'});
  const a=buildingFootprint({type:'FeatureCollection',features:[f]});
  assert.deepEqual(a.ring,[[0,0],[8906,0],[8906,5529],[0,5529]]);assert.ok(Math.abs(a.footprintM2-49.24)<.01);
  assert.deepEqual(Object.keys(a).sort(),['floors','footprintM2','overallHeight','ring','source','warnings']);
  assert.equal(a.floors,2);assert.equal(a.overallHeight,6300);assert.equal(a.source,'estimated');
  const l=buildingFootprint(feature([rect[0],rect[1],[.00008,-.00002],[.00004,-.00002],[.00004,-.00005],rect[3],rect[0]],{building:'yes',height:'20 ft','building:levels':'1;2'}));
  assert.equal(l.ring.length,6);assert.ok(l.footprintM2<a.footprintM2);assert.equal(l.warnings.length,2);assert.equal(l.floors,undefined);
});
test('reject parcels, no building, holes, ambiguous collections, broken and crossing outlines',()=>{
  const hole=feature();hole.geometry.coordinates.push(rect);
  for(const bad of [hole,feature(rect,{building:'no'}),feature(rect,{PARCEL_ID:1}),feature(rect.slice(1)),feature([rect[0],rect[2],rect[1],rect[3],rect[0]]),feature([rect[0],...rect]),feature([[0,0],[1000,1],[2,3],[0,0]]),{type:'FeatureCollection',features:[feature(),feature()]}])assert.throws(()=>buildingFootprint(bad,{confirmedBuilding:true}));
  assert.throws(()=>buildingFootprint(feature(rect,{})));assert.ok(buildingFootprint(feature(rect,{}),{confirmedBuilding:true}).footprintM2>0);
});
test('no external calls on hosted origin, without explicit consent, or for invalid input',async t=>{
  globalThis.location={hostname:'example.org',protocol:'https:'};t.after(()=>delete globalThis.location);
  const calls=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected')});
  await assert.rejects(lookupWay('42',{consent:true}),/local copy/);globalThis.location.hostname='127.0.0.1';
  await assert.rejects(lookupWay('42'),/local copy/);await assert.rejects(lookupWay('42',{consent:'true'}));
  for(const id of ['','0','42);node(1','-5','42.0','5e5'])await assert.rejects(lookupWay(id,{consent:true}),/numeric/);
  assert.equal(calls.mock.callCount(),0);
});
test('mock Overpass: one specific way, no cookies/referrer, sanitized result and offline fallback',async t=>{
  globalThis.location={hostname:'localhost',protocol:'http:'};t.after(()=>delete globalThis.location);
  const way={type:'way',id:42,geometry:rect.map(([lon,lat])=>({lon,lat})),tags:{building:'yes',name:'discard'}};
  const calls=t.mock.method(globalThis,'fetch',async()=>Response.json({elements:[way]}));
  const a=await lookupWay('42',{consent:true});assert.ok(a.credit.includes('OpenStreetMap'));assert.ok(!JSON.stringify(a).includes('discard'));
  const [url,opts]=calls.mock.calls[0].arguments;assert.equal(url,'https://overpass-api.de/api/interpreter');assert.equal(opts.body.get('data'),'[out:json][timeout:10];way(42)["building"];out geom;');assert.equal(opts.method,'POST');assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(opts.redirect,'error');
  for(const response of [new Response('',{status:429}),Response.json({elements:[]}),Response.json({elements:[{...way,id:43}]}),Response.json({elements:[way],remark:'timeout'})]){
    calls.mock.mockImplementationOnce(async()=>response);await assert.rejects(lookupWay('42',{consent:true}),/local file/);
  }
  assert.equal(calls.mock.callCount(),5);assert.equal(buildingRecord({floors:1}).floors,1);
});

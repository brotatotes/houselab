import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
function run(args,input){return spawnSync(process.execPath,[fileURLToPath(new URL('./read-source.mjs',import.meta.url)),...args],{input,encoding:'utf8',timeout:4000})}
test('CLI stdin accepts records, plans and confirmed outlines without echoing extra fields',()=>{
  const r=run(['record'],'{"width":4,"unit":"m","name":"discard"}');assert.equal(r.status,0);assert.deepEqual(JSON.parse(r.stdout),{source:'documented',width:4000});
  const p=run(['plan'],'{"unit":"ft","levels":[{"rooms":[[0,0,12,16]]}]}');assert.equal(p.status,0);assert.equal(JSON.parse(p.stdout).levels[0].depth,4877);
  const f=run(['building'],JSON.stringify({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[0,0],[.00005,0],[.00005,.00008],[0,.00008],[0,0]]]}}));assert.equal(f.status,0);assert.equal(JSON.parse(f.stdout).ring.length,4);
});
test('CLI refuses implicit online mode and never repeats invalid input in diagnostics',()=>{
  for(const args of [['way'],['record'],['building'],['plan'],['way','--allow-overpass']]){
    const r=run(args,'discard this fragment\n');assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/discard/);
    if(args.length===1)assert.doesNotMatch(r.stderr,/receive this building/);
  }
});

// Node 22+ only. Read one item on stdin; do not store files, IDs or raw responses.
import {buildingFootprint,buildingRecord,lookupWay} from './intake.mjs';
import {scaledPlan} from './survey.mjs';
const [mode,flag,...extra]=process.argv.slice(2);
try{
  if(extra.length||!['record','plan','building','way'].includes(mode)||
     (mode==='way'?flag!=='--allow-overpass':flag!==undefined)){
    throw Error('usage');
  }
  if(mode==='way')process.stderr.write('Overpass will receive this building ID and your IP. Enter one public way ID, then Enter:\n');
  let text='';process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin){
    text+=chunk;
    if(text.length>1024*1024)throw Error('size');
    if(mode==='way'&&text.includes('\n'))break;
  }
  const result=mode==='way'?await lookupWay(text.trim(),{consent:true}):
    mode==='record'?buildingRecord(JSON.parse(text)):
    mode==='plan'?scaledPlan(JSON.parse(text)):
    buildingFootprint(JSON.parse(text),{confirmedBuilding:true});
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
}catch{
  // Parser errors can contain fragments of personal files. Don't echo them.
  process.stderr.write('No evidence read. Check input and mode (record, plan, building, or way --allow-overpass). If lookup fails, use a local file. See SOURCES.md.\n');
  process.exitCode=1;
}

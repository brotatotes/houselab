import {readModel} from './exchange.mjs';
import {scaledPlan} from './survey.mjs';

const keys=['width','depth','ceiling','wallThickness','floors'];
function check(ok,what){if(!ok)throw Error(`Check ${what}.`)}
// Enclose the local ring, not its geographic north/south extents. For a
// minimum-area box one side lies along a hull edge. Find the convex hull first.
export function envelope({ring,footprintM2}){
  const sorted=ring.slice().sort(([x,z],[u,v])=>x-u||z-v);
  function half(points){
    const out=[];
    for(const [x,y] of points){
      while(out.length>=2){
        const [a,b]=out.at(-2),[c,d]=out.at(-1);
        if((c-a)*(y-b)>(d-b)*(x-a))break;
        out.pop();
      }
      out.push([x,y]);
    }
    return out.slice(0,-1);
  }
  const hull=[...half(sorted),...half(sorted.reverse())];
  let best;
  for(const [i,[x,y]] of hull.entries()){
    const [u,v]=hull[(i+1)%hull.length];
    const a=Math.atan2(v-y,u-x),angle=a-Math.round(a/(Math.PI/2))*Math.PI/2;
    const c=Math.cos(angle),s=Math.sin(angle);
    const extent=(a,b)=>{
      const p=ring.map(([x,z])=>x*a+z*b);return Math.max(...p)-Math.min(...p);
    };
    const width=extent(c,s),depth=extent(-s,c),area=width*depth;
    if(!best||area<best.area-.01)best={width,depth,area,angle};
  }
  const excess=Math.max(0,best.area/1e6-footprintM2);
  return {width:Math.round(best.width),depth:Math.round(best.depth),rotation:best.angle*180/Math.PI,
    excessM2:excess,irregular:excess>Math.max(.005,footprintM2*.001)};
}
// Union coincident edges, including partial overlaps at T junctions. Preserve
// disjoint runs on a single axis: a gap between two walls isn't a doorway.
function runs(boxes){
  const lines=new Map();
  for(const r of boxes)for(const k of [0,1])for(const p of [r[1-k],r[3-k]]){
    const key=`${k}:${p}`;
    if(!lines.has(key))lines.set(key,{k,p,spans:[]});
    lines.get(key).spans.push([r[k],r[k+2]]);
  }
  const walls=[];
  for(const {k,p,spans} of lines.values()){
    const point=t=>k?[p,t]:[t,p];let last;
    for(const [a,b] of spans.sort(([x],[y])=>x-y)){
      if(last&&last.b[k]>=a)last.b[k]=Math.max(b,last.b[k]);
      else{last={id:`wall-${walls.length+1}`,a:point(a),b:point(b),openings:[]};walls.push(last)}
    }
  }
  return walls;
}
function openings(walls,gaps,height,source,thickness){
  for(const [i,{a,b,type}] of gaps.entries()){
    const k=a[0]===b[0]?1:0,p=a[1-k],lo=Math.min(a[k],b[k]),hi=Math.max(a[k],b[k]);
    const w=walls.find(w=>w.a[1-k]===p&&w.b[1-k]===p&&w.a[k]<=lo&&w.b[k]>=hi);
    check(w,'opening must lie on one continuous wall');
    check(!walls.some(t=>t.a[k]===t.b[k]&&t.a[1-k]<=p&&t.b[1-k]>=p&&
      t.a[k]>lo-thickness/2&&t.a[k]<hi+thickness/2),'opening too close to a crossing wall');
    const window=type==='window',sill=window?800:0;
    w.openings.push({id:`gap-${i+1}`,type,offset:lo-w.a[k],width:hi-lo,
      height:Math.min(height-sill,window?1350:2100),sill,source:'estimated',confidence:{width:source,offset:source}});
  }
  for(const w of walls)w.openings.sort((a,b)=>a.offset-b.offset);
}
const different=(a,b)=>Math.abs(a-b)>Math.max(10,Math.min(a,b)*.005);
// Inputs are the normalized outputs of intake and survey. Corrections use mm
// (or an integer floor count) and always include an explicit evidence class.
export function reconstruct({plan,record={},footprint,corrections={},approximate=false,swap=false}={}){
  const warnings=[...(footprint?.warnings??[])],conflicts=[],unknown=[],facts={};
  const ground=plan?.levels[0],box=footprint&&envelope(footprint);
  if(box&&swap)[box.width,box.depth]=[box.depth,box.width];
  if(box){
    warnings.push('Roof or exterior outline only. Orientation is normalized; wall axes may differ.');
    if(box.irregular){
      if(!ground&&(!corrections.width&&!record.width||!corrections.depth&&!record.depth))
        check(approximate===true,`irregular outline: approve an enclosing rectangle (+${box.excessM2.toFixed(2)} m²) or supply a plan or both dimensions`);
      warnings.push(`Irregular footprint: an enclosing rectangle adds ${box.excessM2.toFixed(2)} m². Recesses are not modeled.`);
    }
    if(footprint.overallHeight)warnings.push('Overall building height is not a ceiling measurement.');
  }
  check(Object.keys(corrections).every(k=>keys.includes(k)),'correction fields');
  for(const k of keys){
    const c=corrections[k],choices=[];
    if(c){
      check(Number.isInteger(c.value)&&c.value>0&&['measured','estimated','documented'].includes(c.source),'correction and source');
      choices.push({...c,via:'correction'});
    }
    const value=k==='floors'?plan?.levels.length:ground?.[k];
    if(value!=null)choices.push({value,source:plan.source,via:'plan'});
    if(record[k]!=null)choices.push({value:record[k],source:'documented',via:'record'});
    const hint=k==='floors'?footprint?.floors:box?.[k];
    if(hint!=null)choices.push({value:hint,source:'estimated',via:'outline'});
    if(!choices.length){
      unknown.push(k);
      const value={ceiling:2600,wallThickness:120,floors:1}[k];
      check(value,`missing ${k}: supply wall-axis spans, a building outline or a scaled plan. Area alone cannot locate walls`);
      choices.push({value,source:'estimated',via:'placeholder'});
    }
    const [pick,...others]=choices;facts[k]=pick;
    for(const other of others)if(k==='floors'?pick.value!==other.value:different(pick.value,other.value)){
      const unit=k==='floors'?'':' mm';
      conflicts.push(`${k}: using ${pick.value}${unit} (${pick.via}), not ${other.value}${unit} (${other.via}).`);
    }
  }
  const {width,depth,ceiling,wallThickness,floors}=facts;
  check(floors.value<=6&&(!plan||floors.value===plan.levels.length),'floor count: provide a plan for each level or omit the count correction');
  check([width,depth].every(f=>f.value>=700&&f.value<=24000),'wall-axis spans (700–24000 mm)');
  check(ceiling.value>=2000&&ceiling.value<=6000&&wallThickness.value>=50&&wallThickness.value<=600,'ceiling (2000–6000 mm) and wall thickness (50–600 mm)');
  const fitted=ground&&(width.value!==ground.width||depth.value!==ground.depth);
  let plates=plan?.levels;
  if(fitted){
    // Revalidate after rounding. A corrected total does not measure a room.
    const scale=v=>v.map((x,i)=>Math.round(x*(i%2?depth.value/ground.depth:width.value/ground.width)));
    plates=scaledPlan({unit:'mm',levels:plates.map(l=>({rooms:l.rooms.map(scale),
      openings:l.openings.map(o=>({type:o.type,a:scale(o.a),b:scale(o.b)}))}))}).levels;
    warnings.push('Axis corrections rescale that axis on every floor. Derived spans and openings are estimates.');
  }
  if(!plan){
    unknown.push('interior partitions','openings');
    warnings.push('Shell only: no inferred rooms or openings. Count and area cannot place walls.');
  }else if(plates.some(l=>!l.openings.length))unknown.push('openings on floors without marked gaps');
  if(floors.value>1){
    unknown.push('stairs','floor separation');
    warnings.push(`${plan?'Upper floors align at top left':'Upper floors repeat the shell'}; 200 mm slabs assumed. Switch floors manually.`);
  }
  const levels=Array.from({length:floors.value},(_,i)=>{
    const plate=plates?.[i],boxes=plate?.rooms??[[0,0,width.value,depth.value]],walls=runs(boxes);
    const source=fitted||!plate?'estimated':plan.source;
    const axes=plate?{width:source,depth:source}:i?{width:'estimated',depth:'estimated'}:{width:width.source,depth:depth.source};
    const rooms=boxes.map((bounds,j)=>({id:`room-${j+1}`,name:plate?`Room ${j+1}`:'Unpartitioned shell',bounds:[...bounds],confidence:{...axes}}));
    for(const w of walls){
      const k=w.a[0]===w.b[0]?1:0,key=k?'depth':'width';
      const full=i===0&&w.b[k]-w.a[k]===facts[key].value;
      w.confidence={length:full?facts[key].source:axes[key]};
    }
    openings(walls,plate?.openings??[],ceiling.value,source,wallThickness.value);
    return {id:`level-${i+1}`,height:ceiling.value,wallThickness:wallThickness.value,elevation:i*(ceiling.value+200),
      confidence:{height:ceiling.source,wallThickness:wallThickness.source,elevation:'estimated'},rooms,walls,furniture:[]};
  });
  if(plates?.some(l=>l.openings.length))unknown.push('opening heights, window sills and door swings');
  const areaM2=levels.reduce((a,l)=>a+l.rooms.reduce((sum,{bounds:[x,z,u,v]})=>sum+(u-x)*(v-z)/1e6,0),0);
  if(record.areaM2!=null){
    warnings.push('Total floor area and wall-axis area may use different definitions. Area never sets scale.');
    if(Math.abs(areaM2-record.areaM2)>.05*record.areaM2)conflicts.push(`Area: ${areaM2.toFixed(2)} m² modeled vs ${record.areaM2.toFixed(2)} m² recorded.`);
  }
  if(plan&&record.rooms&&record.rooms!==levels.flatMap(l=>l.rooms).length)conflicts.push(`Record lists ${record.rooms} rooms. Using plan boundaries, including circulation spaces.`);
  const next=conflicts.length?'Recheck the first discrepancy against the same building and date.':
    width.source==='estimated'||depth.source==='estimated'?'Verify the longest estimated wall-axis span with an independent measurement.':
    !plan?'Locate the first partition from an exterior wall axis.':unknown.includes('ceiling')?'Measure floor to ceiling.':
    unknown.includes('wallThickness')?'Measure wall thickness at a doorway.':'Verify a doorway width and the offset to its nearest corner.';
  const accuracy=footprint?.credit??(!plan?'Rectangular shell only. Interior unknown.':'Plan-derived. Verify estimated dimensions.');
  const model=readModel(JSON.stringify({name:plan?'Plan study':'Shell study',version:1,units:'mm',source:'estimated',accuracy,levels}));
  return {model,facts,unknown,conflicts,warnings,next,areaM2,box};
}

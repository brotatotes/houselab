import {buildingRecord,buildingFootprint,localOnly,lookupWay} from './intake.mjs';
import {scaledPlan,imageSpan} from './survey.mjs';
import {reconstruct} from './rebuild.mjs';
import {tracePlan} from './trace.mjs';
import {readModel,maxBytes} from './exchange.mjs';
import {download,openStudy} from './files.mjs';

const $=id=>document.getElementById(id),local=localOnly();
const labels={width:'Width',depth:'Depth',floors:'Floors',ceiling:'Ceiling',wallThickness:'Wall thickness'};
const kinds={window:'#247fa0',passage:'#599267',door:'#c67130'};
const text=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e};
let plan,record,footprint,result,example,drawing,points=[],cursor,revision=0,dirty=false;
function invalidate(){
  revision++;result=null;$('results').hidden=$('finish').hidden=true;$('blank').hidden=false;
  $('notice').textContent=$('finishError').textContent='';$('accept').checked=false;
  $('loaded').textContent=[example,plan&&'Plan',record&&'Record',footprint&&'Outline',drawing&&'Image'].filter(Boolean).join(' · ');
}
function message(error){
  if(error instanceof SyntaxError)return 'Invalid JSON. Check the file or vectors.';
  if(error instanceof Error&&/^(Check |Use |Choose |Verify |Enter |No |Close |Outline |Specify |Area |Apply |Too |Allow |Select |Mark )/.test(error.message))return error.message;
  return 'Could not use this source. Check its format or try another file.';
}
function fail(e){invalidate();$('notice').textContent=message(e);$('notice').scrollIntoView({block:'nearest'})}
function reset(){
  plan=record=footprint=example=drawing=undefined;points=[];dirty=false;
  $('raw').value='';$('calibrate').hidden=true;$('image').width=1;
  for(const e of document.querySelectorAll('#local input')){e.value='';e.checked=false}
  for(const e of document.querySelectorAll('#local select'))e.selectedIndex=0;
  for(const id of ['cedar','linden'])$(id).setAttribute('aria-pressed',false);
  invalidate();
}
$('clear').onclick=reset;
function replaceDrawing(){
  plan=example=null;dirty=false;$('raw').value='';
  for(const id of ['cedar','linden'])$(id).setAttribute('aria-pressed',false);
  invalidate();
}
function setPlan(raw){
  plan=raw?scaledPlan(raw):null;dirty=false;
  $('raw').value=raw?JSON.stringify(raw,null,2):'';invalidate();
}
// Make a line drawing from each fictional floor, discarding room metadata,
// dimensions, labels and opening types before running the same raster reader.
function printFloor(level){
  const c=document.createElement('canvas'),ctx=c.getContext('2d'),unit=10;
  const origin=[0,1].map(k=>Math.min(...level.walls.map(w=>w.a[k])));
  [c.width,c.height]=origin.map((o,k)=>Math.ceil((Math.max(...level.walls.map(w=>w.b[k]))-o)/unit)+21);
  for(const {a,b,openings} of level.walls){
    const k=a[0]===b[0]?1:0,[x,z]=a.map((n,i)=>10+Math.round((n-origin[i])/unit));
    const length=Math.round((b[k]-a[k])/unit);
    ctx.fillRect(x-1,z-1,k?3:length+3,k?length+3:3);
    for(const o of openings){
      const s=Math.round(o.offset/unit),n=Math.round((o.offset+o.width)/unit)-s;
      ctx.clearRect(k?x-1:x+s,k?z+s:z-1,k?3:n,k?n:3);
    }
  }
  return tracePlan(ctx.getImageData(0,0,c.width,c.height));
}
for(const [id,file,name] of [['cedar','sample.json','Cedar'],['linden','loft.json','Linden']]){
  $(id).onclick=async()=>{
    reset();const token=revision;
    try{
      const model=readModel(await (await fetch('./'+file)).text());if(token!==revision)return;
      example=name;$(id).setAttribute('aria-pressed',true);
      setPlan({unit:'px',reference:{a:[0,0],b:[100,0],length:1000,unit:'mm'},levels:model.levels.map(printFloor)});
      preview();
    }catch(e){if(token===revision)fail(e)}
  };
}
function preview(){
  invalidate();
  try{
    if(dirty)throw Error('Apply your edited vectors first.');
    const corrections={};
    if(local)for(const k of Object.keys(labels)){
      const input=$('n-'+k);
      if(input.validity.badInput)throw Error('Check numeric corrections.');
      if(input.value)corrections[k]={value:input.valueAsNumber,source:$('basis-'+k).value};
    }
    result=reconstruct({plan,record,footprint,corrections,swap:$('swap').checked,approximate:$('approximate').checked});
    const {model,facts,areaM2,warnings,conflicts,unknown,next}=result;
    if(example)model.name=example+' study';
    $('floor').replaceChildren(...model.levels.map((l,i)=>new Option(`Floor ${i+1}`,i)));
    $('floor').disabled=model.levels.length===1;
    $('facts').replaceChildren(...Object.entries(facts).map(([k,f])=>{
      const row=document.createElement('div');const unit=k==='floors'?'':' mm';
      row.append(text('span',labels[k]),text('strong',f.value+unit),text('span',`${f.source} · ${f.via}`));return row;
    }));
    $('unknown').textContent=`${areaM2.toFixed(2)} m² across all floor plates · wall axes, not clear spans. `+
      (unknown.length?'Unknown: '+unknown.map(k=>labels[k]??k).join(', ')+'. Defaults are estimates.':'');
    $('alerts').replaceChildren();
    for(const line of [...conflicts,...warnings,footprint?.credit].filter(Boolean)){
      const p=text('p',line);if(conflicts.includes(line))p.className='conflict';$('alerts').append(p);
    }
    $('next').textContent='Next check: '+next;$('acceptRow').hidden=!conflicts.length;
    $('results').hidden=$('finish').hidden=false;$('blank').hidden=true;allow();floor();
    $('check').focus({preventScroll:true});$('check').scrollIntoView({block:'nearest'});
  }catch(e){fail(e)}
}
function allow(){
  for(const k of ['create','save'])$(k).disabled=!!result?.conflicts.length&&!$('accept').checked;
}
$('accept').onchange=allow;
function current(){return result.model.levels[Number($('floor').value)]}
function gaps(){return current().walls.flatMap(w=>w.openings)}
function floor(){
  const n=current().rooms.length,list=gaps();
  $('counts').textContent=`${n} ${plan?'room'+(n===1?'':'s'):'shell'} · ${list.length} gap${list.length===1?'':'s'}`;
  $('gaps').hidden=!list.length;
  $('gap').replaceChildren(...list.map((o,i)=>new Option(`#${i+1} · ${o.width} mm`,i)));
  draw();
}
function draw(){
  const l=current(),map=$('map'),selected=gaps()[$('gap').value];
  if(selected)$('type').value=selected.type;
  const [w,d]=[0,1].map(k=>Math.max(...l.walls.map(t=>t.b[k]))),scale=Math.max(w,d)/450;
  map.setAttribute('viewBox',`${-26*scale} ${-26*scale} ${w+52*scale} ${d+52*scale}`);map.replaceChildren();
  function shape(tag,attrs){const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);map.append(el);return el}
  for(const [i,{bounds:[x,y,u,v]}] of l.rooms.entries()){
    shape('rect',{x,y,width:u-x,height:v-y,fill:i%2?'#f7f1dd':'#fffef7'});
    shape('text',{x:(x+u)/2,y:(y+v)/2,'text-anchor':'middle',fill:'#465e50','font-size':Math.min(17*scale,(u-x)/6,(v-y)/2)}).textContent=plan?`R${i+1}`:'Shell';
  }
  let idx=0;
  for(const {a:[x,y],b:[u,v],openings} of l.walls){
    shape('line',{x1:x,y1:y,x2:u,y2:v,stroke:'#2f453e','stroke-width':6*scale,'stroke-linecap':'square'});
    for(const o of openings){
      const k=x===u,x1=x+(k?0:o.offset),y1=y+(k?o.offset:0),x2=x1+(k?0:o.width),y2=y1+(k?o.width:0);
      const cx=(x1+x2)/2,cy=(y1+y2)/2;
      shape('line',{x1,y1,x2,y2,stroke:kinds[o.type],'stroke-width':9*scale});
      shape('circle',{cx,cy,r:11*scale,fill:kinds[o.type],stroke:o===selected?'#14281e':'white','stroke-width':(o===selected?3:1)*scale});
      shape('text',{x:cx,y:cy+4*scale,'text-anchor':'middle',fill:'white','font-size':12*scale,'font-weight':700}).textContent=++idx;
    }
  }
}
$('floor').onchange=floor;$('gap').onchange=draw;
$('type').onchange=()=>{
  const o=gaps()[$('gap').value];o.type=$('type').value;
  // Gap IDs encode the input index before wall grouping and offset sorting.
  // Keep edits in both normalized evidence and the editable original units.
  const level=Number($('floor').value),index=Number(o.id.slice(4))-1;
  plan.levels[level].openings[index].type=o.type;
  const raw=JSON.parse($('raw').value);raw.levels[level].openings[index].type=o.type;
  $('raw').value=JSON.stringify(raw,null,2);
  o.sill=o.type==='window'?800:0;o.height=Math.min(current().height-o.sill,o.sill?1350:2100);draw();
};
for(const id of ['save','create','report'])$(id).onclick=()=>{
  if(!result)return;
  try{
    const {model,...review}=result;
    if(id==='report')return download(JSON.stringify({...review,credit:footprint?.credit},null,2),'houselab-review.json');
    if(review.conflicts.length&&!$('accept').checked)return;
    const raw=JSON.stringify(model,null,2);readModel(raw);
    if(id==='create')openStudy(model);else download(raw,'houselab-model.json');
  }catch{$('finishError').textContent='Cannot open or export here. Check tab storage and the 1 MiB model limit.'}
};
if(local)setupLocal();
function setupLocal(){
  $('mode').textContent='Local workspace';$('publicNote').hidden=true;$('local').hidden=false;
  for(const [k,title] of Object.entries(labels)){
    const row=document.createElement('div'),label=text('label',title+(k==='floors'?'':' · mm'));
    const n=document.createElement('input');n.type='number';n.min=1;n.step=1;n.id='n-'+k;n.placeholder='Auto';label.append(n);
    const s=document.createElement('select');s.id='basis-'+k;s.setAttribute('aria-label',title+' source');
    for(const v of ['estimated','documented','measured'])s.add(new Option(v,v));row.append(label,s);$('fields').append(row);
  }
  $('adjust').oninput=invalidate;$('preview').onclick=preview;
  $('raw').oninput=()=>{dirty=true;invalidate()};
  $('applyPlan').onclick=()=>{
    try{const raw=$('raw').value.trim();if(new Blob([raw]).size>maxBytes)throw Error('Check JSON size.');
      const parsed=raw?JSON.parse(raw):null;
      if(raw&&!parsed)throw Error('Check plan JSON.');
      setPlan(parsed);example=null;
      for(const id of ['cedar','linden'])$(id).setAttribute('aria-pressed',false);
      if(plan)preview();
    }catch(e){fail(e)}
  };
  for(const id of ['planFile','recordFile','outlineFile','imageFile'])$(id).onchange=async()=>{
    const file=$(id).files[0];$(id).value='';if(!file)return;
    if(id==='planFile')replaceDrawing();
    if(id==='recordFile')record=undefined;
    if(id==='outlineFile')footprint=null;
    if(id==='imageFile'){drawing=null;$('calibrate').hidden=true}
    invalidate();const token=revision;
    try{
      if(id==='imageFile')return await loadImage(file,token);
      if(file.size>maxBytes)throw Error('Check JSON size (1 MiB maximum).');
      const value=JSON.parse(await file.text());if(token!==revision)return;
      if(id==='planFile'){if(!value)throw Error('Check plan JSON.');setPlan(value)}
      if(id==='recordFile')record=buildingRecord(value);
      if(id==='outlineFile'){
        if(!$('building').checked)throw Error('Verify the building checkbox before choosing a file.');
        footprint=buildingFootprint(value,{confirmedBuilding:true});$('building').checked=false;
      }
      invalidate();
    }catch(e){if(token===revision)fail(e)}
  };
  $('way').oninput=()=>{$('consent').checked=false;if($('lookup').disabled)invalidate()};
  $('lookup').onclick=async()=>{
    const consent=$('consent').checked;$('consent').checked=false;
    if(!consent)return fail(Error('Allow this lookup first.'));
    footprint=null;invalidate();const token=revision;$('lookup').disabled=true;
    try{const value=await lookupWay($('way').value.trim(),{consent});if(token===revision){footprint=value;invalidate()}}
    catch(e){if(token===revision)fail(e)}finally{$('lookup').disabled=false}
  };
  const canvas=$('image'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  async function loadImage(file,token){
    if(file.size>10*maxBytes)throw Error('Check image size (10 MiB maximum).');
    const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
    if(!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)&&![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))throw Error('Choose a PNG or JPEG.');
    const bitmap=await createImageBitmap(file);
    try{
      if(token!==revision)return;
      const {width,height}=bitmap;
      if(width>4096||height>4096||width*height>8000000)throw Error('Check image size: up to 4096 px per side and 8 million pixels.');
      canvas.width=width;canvas.height=height;ctx.fillStyle='white';ctx.fillRect(0,0,width,height);ctx.drawImage(bitmap,0,0);
      drawing=ctx.getImageData(0,0,width,height);$('calibrate').hidden=false;$('known').value='';restart();invalidate();
    }finally{bitmap.close()}
  }
  function paint(){
    ctx.putImageData(drawing,0,0);const scale=canvas.width/Math.max(1,canvas.clientWidth);
    for(const [i,[x,y]] of [...points,cursor].entries()){
      ctx.strokeStyle=i===points.length?'#b41f6c':i<2?'#137365':'#c46320';ctx.lineWidth=2*scale;
      ctx.beginPath();ctx.arc(x,y,5*scale,0,Math.PI*2);ctx.stroke();
      if(i%2&&i<points.length){ctx.beginPath();ctx.moveTo(...points[i-1]);ctx.lineTo(x,y);ctx.stroke()}
    }
    $('points').textContent=`${points.length}/4 points · cursor ${cursor.join(', ')} px`;
  }
  function restart(){points=[];cursor=[Math.floor(canvas.width/2),Math.floor(canvas.height/2)];paint()}
  function mark(){if(points.length<4)points.push([...cursor]);paint()}
  $('restart').onclick=restart;
  canvas.onclick=e=>{const b=canvas.getBoundingClientRect();cursor=[Math.floor((e.clientX-b.left)*canvas.width/b.width),Math.floor((e.clientY-b.top)*canvas.height/b.height)];mark()};
  canvas.onkeydown=e=>{
    const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(dir){e.preventDefault();cursor=cursor.map((v,k)=>Math.max(0,Math.min((k?canvas.height:canvas.width)-1,v+dir[k]*(e.shiftKey?10:1))));paint()}
    if(e.key==='Enter'){e.preventDefault();mark()}
  };
  function reference(){if(points.length<2)throw Error('Mark the two reference points.');return {a:points[0],b:points[1],length:$('known').valueAsNumber,unit:'mm'}}
  $('trace').onclick=()=>{
    replaceDrawing();
    try{setPlan({unit:'px',reference:reference(),levels:[tracePlan(drawing)]});preview()}catch(e){fail(e)}
  };
  $('measure').onclick=()=>{
    try{
      if(points.length!==4)throw Error('Mark two reference and two target points.');
      const {mm,source,warning}=imageSpan(reference(),points[2],points[3]);const k=$('target').value;
      $('n-'+k).value=mm;$('basis-'+k).value=source;$('adjust').open=true;invalidate();
      $('points').textContent=`${labels[k]}: ${mm} mm estimated. ${warning}`;
    }catch(e){fail(e)}
  };
}

$("loading").hidden=true;$("workspace").hidden=false;

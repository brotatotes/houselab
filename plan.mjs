import {stairBox,stairGeometry} from './stairs.mjs';
import {runs,solids} from './catalog.mjs';
import {editor} from './editor.mjs';
import {spans,footprint,overlaps} from './geometry.mjs';
import {anchors,confidence,distance,lengthText,snap} from './measure.mjs';
const $=s=>document.querySelector(s);
function svg(parent,tag,attrs={},text){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  if(text!==undefined)node.textContent=text;
  parent.append(node);return node;
}
const rect=(g,x,y,width,height,fill,rx=0)=>svg(g,'rect',{x,y,width,height,fill,rx});
const line=(g,x1,y1,x2,y2,stroke,width=14)=>svg(g,'line',{x1,y1,x2,y2,stroke,'stroke-width':width});
const label=(g,x,y,size,text)=>svg(g,'text',{x,y,'font-size':size,fill:'#254137','text-anchor':'middle','dominant-baseline':'central'},text);
function stairDrawing(parent,s){
  const g=svg(parent,'g',{'data-stair':s.id,'aria-label':`Stairs ${s.role}, ${s.steps} steps`,stroke:'#927051','stroke-width':12});
  const up=s.role==='up',flight=stairGeometry(s,0);
  for(const {x,z,width,depth} of flight.steps)rect(g,x-width/2,z-depth/2,width,depth,up?'#f1ddc1':'#ede7dd');
  const [x,z]=flight.at(up?.18:.82),[u,v]=flight.at(up?.84:.16);
  const ink='#295849',angle=Math.atan2(v-z,u-x)*180/Math.PI;
  line(g,x,z,u,v,ink,32);
  svg(g,'path',{d:'M-210 -120 L0 0 L-210 120',transform:`translate(${u} ${v}) rotate(${angle})`,stroke:ink,'stroke-width':39});
  rect(g,x-265,z-153,530,306,'#fffef8',48).setAttribute('stroke','none');
  const text=label(g,x,z,193,up?'UP':'DN');text.setAttribute('stroke','none');text.setAttribute('font-weight','700');
}
function wallDrawing(parent,level,w){
  const t=level.wallThickness,[x,z]=w.a,theta=Math.atan2(w.b[1]-z,w.b[0]-x)*180/Math.PI;
  const g=svg(parent,'g',{transform:`translate(${x} ${z}) rotate(${theta})`});
  for(const p of spans(w,level.height))if(p.base===0&&p.top===level.height){
    const a=distance(w.a,[p.x,p.z])-p.length/2;
    rect(g,a,-t/2,p.length,t,'#33443e');
  }
  for(const i of [0,distance(w.a,w.b)])rect(g,i-t/2,-t/2,t,t,'#33443e');
  for(const {type,offset:a,width:d,swing=1} of w.openings??[]){
    if(type==='window'){
      rect(g,a,-t/2,d,t,'#cde0df');
      for(const y of [-t/2,0,t/2])line(g,a,y,a+d,y,'#47716f',13);
      for(let j=1;j<Math.ceil(d/1100);j++){const x=a+d*j/Math.ceil(d/1100);line(g,x,-t/2,x,t/2,'#47716f',24);}
    }else if(type==='door'){
      line(g,a,0,a,d*swing,'#936844',37);
      svg(g,'path',{d:`M${a+d} 0 A${d} ${d} 0 0 ${swing>0?1:0} ${a} ${d*swing}`,stroke:'#936844','stroke-width':13,'stroke-dasharray':'50 36'});
    }
  }
}
export function itemDrawing(parent,f){
  const {width:w,depth:d,type:t}=f;
  const g=svg(parent,'g',{'data-item':f.id,transform:`translate(${f.x} ${f.z}) rotate(${-f.yaw||0})`,stroke:'#755e46','stroke-width':14});
  const soft=['chair','sofa','sectional'].includes(t),plant=t==='plant';
  const fill=f.material??(t==='piano'?'#383d39':soft?t==='chair'?'#d18761':'#87a298':plant?'#a2b88c':'#e5c69e');
  const [main,leg]=runs(f);
  if(leg)svg(g,'path',{d:`M${-w/2} ${-d/2}h${w}v${d/2}H${leg.width-w/2}V${d/2}H${-w/2}Z`,fill});
  else rect(g,-w/2,-d/2,w,d,fill,plant?Math.min(w,d)/2:soft?95:34);
  if(soft||t==='seat'){
    const side=soft?159:24,num=t==='sofa'||leg?3:1,span=(w-2*side)/num;
    for(let i=0;i<num;i++)rect(g,-w/2+side+i*span,-d/2+main.depth*.22,span,main.depth*.75+(leg&&!i?leg.depth:0),fill,soft?74:20);
  }else if(t==='piano'){
    const step=(w-142)/52;
    rect(g,-w/2+71,d*.18,w-142,d*.3,'#fffaec');
    for(let j=0;j<51;j++){
      const x=(j+1-26)*step;
      line(g,x,d*.18,x,d*.48,'#806d5e',4);
      if(![1,4].includes(j%7))line(g,x,d*.18,x,d*.35,'#232f2c',step*.6);
    }
    line(g,-w*.36,-d*.2,w*.36,-d*.2,'#ba9455',23);
  }else if(plant){
    for(let i=0;i<7;i++)svg(g,'ellipse',{cx:0,cy:-d*.2,rx:w*.095,ry:d*.24,fill:i%2?'#597b57':'#789663',stroke:'none',transform:`rotate(${i*360/7})`});
  }else if(t==='shelf'){
    for(let i=1;i<12;i++)line(g,-w/2+i*w/12,-d/2,-w/2+i*w/12,d/2,'#987355',14);
  }else if(t==='table'){
    rect(g,-w*.18,-d/2,w*.36,d,'#f3dfb9');
    for(const i of [-1,1])for(const j of [-1,1])svg(g,'circle',{cx:i*w*.31,cy:j*d*.25,r:124,fill:'#fffaec'});
  }
  return g;
}
// Keep names over open floor, preferring the centre and falling back to the
// least occupied candidate in a tightly furnished room.
function placeName([a,b,c,d],width,depth,occupied){
  const x=(a+c)/2,z=(b+d)/2;
  let min=Infinity,best;
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const u=x+i*Math.max(0,c-a-width-400)/8,v=z+j*Math.max(0,d-b-depth-400)/8;
    const area=footprint({x:u,z:v,width:width+100,depth:depth+100});
    const score=i*i+j*j+occupied.filter(f=>overlaps(f,area)).length*50;
    if(score<min){min=score;best=[u,v];}
  }
  return best;
}
export function setupPlan(model,level,B,changed){
  const paper=$('#drawing'),rooms=level.rooms;
  let unit='metric',room=rooms[0],measuring=false,from,to,hover,targets,ink;
  let scale=1,cx=B.x-235,cz=B.z-180,drag;
  const edit=editor(model,level,refresh,changed);
  const startPoint=$('#startPoint'),endPoint=$('#endPoint');
  // Native selectors expose the same room corners, jambs and rotated furniture
  // as pointer snapping. Build the list only on entry, not on hover or zoom.
  function listPoints(){
    const names=new Map(level.furniture.map((f,i)=>[f.id,`${i+1} · ${f.label}`]));
    const corners=['NW','NE','SE','SW'];
    const options=targets.map(({kind,id,point},i)=>{
      const label=kind==='room'?`${rooms[Math.floor(i/4)].name} ${corners[i%4]}`:
        kind==='furniture'?names.get(id):`${id} ${kind}`;
      const at=`${point.map(Math.round).join(', ')} mm`;
      const distinctRoom=kind==='room'&&rooms.filter(r=>r.name===rooms[Math.floor(i/4)].name).length===1;
      const option=new Option(distinctRoom?label:`${label} · ${at}`,i);
      option.title=`${label} · ${at}`;return option;
    });
    startPoint.replaceChildren(new Option('Choose…',''),...options);
    endPoint.replaceChildren(...[...startPoint.options].map(o=>o.cloneNode(true)));
  }
  function syncPoints(){
    for(const [menu,target] of [[startPoint,from],[endPoint,to]]){
      menu.options[0].text=target?.kind==='free'?'Free point':'Choose…';
      menu.value=target&&target.kind!=='free'?String(targets.indexOf(target)):'';
    }
    endPoint.disabled=!from;
  }
  startPoint.onchange=()=>{from=startPoint.value===''?null:targets[+startPoint.value];to=hover=null;syncPoints();overlay();};
  endPoint.onchange=()=>{to=endPoint.value===''?null:targets[+endPoint.value];hover=null;syncPoints();overlay();};
  $('#edit').onclick=()=>{measuring=false;from=to=hover=null;edit.enable(!edit.active);};
  const format=n=>lengthText(n,unit);
  const sizes=({bounds:[a,b,c,d]})=>`${format(c-a)} × ${format(d-b)}`;
  function frame(){
    const w=(B.w+1860)/scale,h=(B.d+1750)/scale;
    paper.setAttribute('viewBox',`${cx-w/2} ${cz-h/2} ${w} ${h}`);
  }
  function rail(g,x,y,width,angle,size){
    const r=svg(g,'g',{transform:`translate(${x} ${y}) rotate(${angle})`}),c='#79877d';
    line(r,0,-380,width,-380,c,11);
    for(const a of [0,width]){line(r,a,-120,a,-540,c,11);line(r,a-60,-320,a+60,-440,c,21);}
    label(r,width/2,-380-size*.82,size,format(width));
  }
  function info(){
    const c=k=>confidence(model,room,k),a=c('width'),b=c('depth');
    const end=to??hover;
    $('#selection').textContent=measuring?(from&&end?format(distance(from.point,end.point)):from?'Pick an end point':'Pick a start point'):room.name;
    $('#values').textContent=measuring?(from?[from.kind,end?.kind].filter(Boolean).join(' → '):'Snap to corners and opening edges'):sizes(room);
    $('#basis').textContent=measuring?`${confidence(model)} · ${to?'Tap to start again':'Esc to cancel'}`:`Wall axes · ${a===b?a:`Width: ${a} · Depth: ${b}`}`;
  }
  function overlay(){
    ink.replaceChildren();info();if(!measuring)return;
    const px=1/paper.getScreenCTM().a,end=to??hover;
    if(from&&end)line(ink,...from.point,...end.point,'#b74723',2.5*px);
    for(const p of [from,end])if(p)svg(ink,'circle',{cx:p.point[0],cy:p.point[1],r:5*px,fill:p.kind==='free'?'#fff':'#b74723',stroke:'#7c341a','stroke-width':1.5*px});
  }
  function select(r){room=r;measuring=false;from=to=hover=null;refresh();}
  function refresh(){
    if(!paper.clientWidth)return;
    // Keep object identity across viewport / unit changes during a measurement.
    if(!measuring||!targets)targets=anchors(level);
    $('#snapPoints').hidden=!measuring;$('#roomList').hidden=measuring;
    paper.replaceChildren();frame();
    const px=1/paper.getScreenCTM().a,small=px>15;
    const size=Math.max(160,Math.min(315,px*12));
    $('#ruler').setAttribute('aria-pressed',measuring);paper.classList.toggle('ruling',measuring);
    for(const u of ['metric','us'])$('#'+u).setAttribute('aria-pressed',u===unit);
    const fills=svg(paper,'g'),items=svg(paper,'g',{class:'items'}),walls=svg(paper,'g'),names=svg(paper,'g',{class:'names'});
    const occupied=level.furniture.flatMap(f=>solids(f).map(footprint));
    for(const s of level.stairs??[])occupied.push(footprint(stairBox(s)));
    for(const r of rooms){
      const [a,b,c,d]=r.bounds;
      const box=rect(fills,a,b,c-a,d-b,r===room&&!measuring&&!edit.active?'#e3eee6':'#fffdf6');box.dataset.room=r.id;
      if(measuring||edit.active)continue;
      const g=svg(names,'g',{'data-room':r.id});
      const fs=Math.min(size*1.24,(c-a)*1.55/r.name.length),sub=Math.min(size,(c-a)*1.55/sizes(r).length);
      const two=!small&&sub/px>=10;
      const width=Math.min(c-a-270,Math.max(fs*r.name.length*.56,two?sub*sizes(r).length*.55:0)+240);
      const [x,z]=placeName(r.bounds,width,fs*(two?3.06:2),occupied);
      rect(g,x-width/2,z-(two?1.53:1)*fs,width,fs*(two?3.06:2),'#fffef8',68).setAttribute('opacity','.94');
      label(g,x,z-(two?.58:0)*fs,fs,r.name).setAttribute('font-weight','600');
      if(two)label(g,x,z+fs*.68,sub,sizes(r));
    }
    for(const r of level.rugs??[])rect(items,r.x-r.width/2,r.z-r.depth/2,r.width,r.depth,r.color).setAttribute('opacity','.36');
    for(const s of level.stairs??[])stairDrawing(items,s);
    const comparison=edit.comparison;
    paper.classList.toggle('comparing',!!comparison);
    if(!comparison){
      for(const f of level.furniture)itemDrawing(items,f).classList.toggle('chosen',f.id===edit.selected);
    }else{
      const {a,b,delta,layer}=comparison;
      for(const f of layer==='a'?a:b){
        const node=itemDrawing(items,f);
        if(layer==='both')node.classList.add(delta.next.includes(f)?'newShape':'unchanged');
      }
      if(layer==='both')for(const f of delta.old){
        const node=itemDrawing(items,f);node.removeAttribute('data-item');node.classList.add('oldShape');
        while(node.childElementCount>1)node.lastChild.remove();
      }
    }
    for(const w of level.walls)wallDrawing(walls,level,w);
    rail(paper,B.left,B.north,B.w,0,size);rail(paper,B.left,B.south,B.d,-90,size);
    ink=svg(paper,'g',{'pointer-events':'none'});overlay();
    for(const [i,button] of [...$('#roomList').children].entries())button.setAttribute('aria-pressed',!measuring&&room===rooms[i]);
  }
  $('#roomList').replaceChildren();
  for(const r of rooms){const b=document.createElement('button');b.textContent=r.name;b.onclick=()=>select(r);$('#roomList').append(b);}
  const point=e=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(paper.getScreenCTM().inverse());return [p.x,p.y];};
  const pick=e=>snap(point(e),targets,(e.pointerType==='touch'?16:10)/paper.getScreenCTM().a);
  paper.onpointerdown=e=>{if(e.button||!e.isPrimary)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cz,piece:edit.start(e.target.closest('[data-item]'))};paper.setPointerCapture(e.pointerId);};
  paper.onpointermove=e=>{
    if(drag?.id===e.pointerId){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=paper.getScreenCTM().a;
      if(drag.piece){
        if(drag.moved||Math.hypot(dx,dy)>3){const f=drag.piece;drag.moved={...f,x:Math.round((f.x+dx/k)/10)*10,z:Math.round((f.z+dy/k)/10)*10};edit.preview(drag.moved);}return;
      }
      if(drag.pan||Math.hypot(dx,dy)>6){drag.pan=true;cx=drag.cx-dx/k;cz=drag.cz-dy/k;frame();}return;
    }
    if(measuring&&!to&&e.pointerType!=='touch'){hover=pick(e);overlay();}
  };
  paper.onpointerleave=()=>{if(measuring&&!to&&!drag){hover=null;overlay();}};
  paper.onpointercancel=()=>{drag=null;edit.cancel();};
  paper.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;const {pan,moved}=drag;drag=null;if(moved){edit.finish(moved);return;}if(pan||edit.active)return;
    if(measuring){if(!from||to){from=pick(e);to=null;}else to=pick(e);hover=null;syncPoints();overlay();}
    else{const [x,z]=point(e),r=rooms.find(({bounds:[a,b,c,d]})=>x>=a&&x<=c&&z>=b&&z<=d);if(r)select(r);}
  };
  function zoom(f){scale=Math.max(.8,Math.min(5,scale*f));refresh();}
  $('#in').onclick=()=>zoom(1.3);$('#out').onclick=()=>zoom(1/1.3);
  $('#fit').onclick=()=>{scale=1;cx=B.x-235;cz=B.z-180;refresh();};
  $('#ruler').onclick=e=>{
    measuring=!measuring;from=to=hover=null;refresh();
    if(measuring){listPoints();syncPoints();if(e.detail===0)startPoint.focus();}
  };
  for(const u of ['metric','us'])$('#'+u).onclick=()=>{unit=u;refresh();};
  $('#plan').onkeydown=e=>{
    if(e.target.matches('input,select'))return;
    if(e.key==='Escape'&&edit.active){edit.enable(false);$('#edit').focus();}
    else if(e.key==='Escape'){select(room);$('#ruler').focus();}else if(e.key==='Home')$('#fit').click();
    else if(e.key==='+'||e.key==='=')zoom(1.3);else if(e.key==='-')zoom(1/1.3);else return;e.preventDefault();
  };
  const observer=new ResizeObserver(refresh);observer.observe(paper);
  return {refresh,detach(){observer.disconnect();edit.enable(false);},importLayout(layout){
    measuring=false;from=to=hover=null;edit.importLayout(layout);
  }};
}

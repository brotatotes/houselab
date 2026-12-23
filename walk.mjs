import {cutSurface} from './stairs.mjs';
import * as T from 'three';
import {box,brass,walnut} from './furniture.mjs';
import {eyeHeight,navigation,leaf} from './navigation.mjs';
const $=id=>document.getElementById(id);

function doorMesh(d){
  const g=new T.Group(),w=d.width,h=d.height;
  g.position.set(d.x,0,d.z);g.rotation.y=-d.angle;
  const base=d.id==='front'?'#426457':'#b68154',inset=d.id==='front'?'#38574c':'#a16c45';
  box(g,base,w/2,h/2,0,w-8,h-12,40,4);
  for(const side of [-1,1]){
    for(const [mid,height] of [[.25,.35],[.72,.41]]){
      box(g,inset,w/2,h*mid,side*21,w-220,h*height,6,2);
      box(g,base,w/2,h*mid,side*25,w-248,h*height-28,7,3);
    }
    box(g,walnut,w-80,980,side*23,54,163,9,4);
    box(g,brass,w-80,1000,side*48,26,26,55,8);
    box(g,brass,w-128,1000,side*76,125,25,27,8);
  }
  return g;
}
// A soft, distant horizon beyond the glazing. No environment map requests.
function landscape(B){
  const c=document.createElement('canvas');c.width=1536;c.height=512;
  const ctx=c.getContext('2d'),gradient=ctx.createLinearGradient(0,0,0,c.height);
  for(const [s,color] of [[0,'#accfda'],[.45,'#ebf4ef'],[.54,'#fff7dc'],[.55,'#bfc590'],[1,'#dad5b1']])gradient.addColorStop(s,color);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,c.width,c.height);
  for(let i=0;i<2;i++){
    ctx.fillStyle=['#bccdb2','#93ad8d'][i];ctx.beginPath();ctx.moveTo(0,281);
    for(let x=0;x<=1536;x+=4)ctx.lineTo(x,245+i*18-9*Math.sin(x*Math.PI/128)-6*Math.sin(x*Math.PI/24+i)-3*Math.cos(x*Math.PI/12));
    ctx.lineTo(1536,281);ctx.fill();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const sphere=new T.Mesh(new T.SphereGeometry(36000,64,32),new T.MeshBasicMaterial({map,side:T.BackSide}));
  sphere.position.set(B.x,1200,B.z);return sphere;
}
export function makeWalk(level,house,canvas,draw,invalidate){
  const camera=new T.PerspectiveCamera(66,1,25,65000);
  const room=$('walkRoom'),door=$('door'),notice=$('walkNotice'),held=new Map();
  const label=canvas.getAttribute('aria-label'),interiors=new WeakMap();
  let nav,interior,panels,pose,near,active=false,look,animation,request=0,last=0;
  // Bind input listeners only once. Each visited storey owns one interior;
  // changing floor starts at a safe pose with fresh door state.
  function attach(floor,building){
    level=floor;nav=navigation(level);near=pose=null;notice.textContent='';
    const B=building.bounds;
    if(!interiors.has(building)){
      const interior=new T.Group();interior.visible=false;building.group.add(interior);
      const holes=(level.stairs??[]).filter(s=>s.role==='up');
      const plaster=new T.MeshStandardMaterial({color:'#fff8eb'});
      for(const [a,b,c,d] of cutSurface([B.left-60,B.north-60,B.right+60,B.south+60],holes)){
        const ceiling=new T.Mesh(new T.PlaneGeometry(c-a,d-b),plaster);
        ceiling.rotation.x=Math.PI/2;ceiling.position.set((a+c)/2,level.height,(b+d)/2);interior.add(ceiling);
      }
      interior.add(landscape(B));
      const panels=nav.doors.map(doorMesh);for(const panel of panels)interior.add(panel);
      interiors.set(building,{interior,panels});
    }
    ({interior,panels}=interiors.get(building));
    for(const d of nav.doors)orient(d,0);
    room.replaceChildren(...level.rooms.map(r=>new Option(r.name,r.id)));
  }
  attach(level,house);
  function orient(d,f){panels[nav.doors.indexOf(d)].rotation.y=-d.angle-d.swing*f*Math.PI/2;invalidate();}
  function closest(){
    let best,score=Infinity;
    for(const d of nav.doors){
      const mid=leaf(d,0),x=mid.x-pose.x,z=mid.z-pose.z,dist=Math.hypot(x,z);
      const facing=(x*Math.sin(pose.bearing)-z*Math.cos(pose.bearing))/Math.max(dist,1);
      const cost=dist-2200*facing;
      if(dist<=2000&&facing>-.15&&cost<score){best=d;score=cost;}
    }
    return best;
  }
  function render(repaint=true){
    if(!active)return;
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.fov=camera.aspect<.8?81:camera.aspect>2?56:66;camera.updateProjectionMatrix();
    camera.position.set(pose.x,level.elevation+eyeHeight,pose.z);
    camera.rotation.set(pose.pitch,-pose.bearing,0,'YXZ');
    const current=nav.roomAt(pose);if(current&&room.value!==current.id)room.value=current.id;
    const next=closest();if(next!==near){near=next;notice.textContent='';}
    door.hidden=!near;door.disabled=!!animation;
    if(near){const text=`${near.open?'Close':'Open'} ${near.id} door`;if(text!==door.textContent)door.textContent=text;}
    Object.assign(canvas.dataset,{x:Math.round(pose.x),z:Math.round(pose.z),bearing:Math.round(pose.bearing*180/Math.PI),eye:eyeHeight});
    if(repaint)draw(camera);
  }
  function toggle(){
    if(!near||animation)return;
    notice.textContent=nav.toggle(near,pose)??'';
    if(notice.textContent)return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)orient(near,+near.open);
    else{animation={panel:near,start:performance.now()};schedule();}
    render();
  }
  function step(keys,dt){
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
    pose.bearing+=axis('arrowright','arrowleft')*1.85*dt;
    pose.pitch=T.MathUtils.clamp(pose.pitch+axis('pageup','pagedown')*dt,-1.34,1.2);
    const f=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown')),r=axis('d','a');
    if(!animation&&(f||r)){
      const s=Math.sin(pose.bearing),c=Math.cos(pose.bearing),distance=1550*dt/Math.hypot(f,r);
      nav.move(pose,(s*f+c*r)*distance,(s*r-c*f)*distance);notice.textContent='';
    }
  }
  function frame(now){
    request=0;if(!active)return;
    if(animation){
      const {panel,start}=animation,t=T.MathUtils.clamp((now-start)/360,0,1),f=t*t*(3-2*t);
      orient(panel,panel.open?f:1-f);if(t===1)animation=null;
    }
    if(held.size)step(new Set(held.values()),T.MathUtils.clamp((now-last)/1000,0,.095));
    last=now;render();if(held.size||animation)schedule();
  }
  function schedule(){if(!request)request=requestAnimationFrame(frame);}
  function down(id,key){
    if(held.has(id))return;
    if(!held.size){last=performance.now();step(new Set([key]),.065);render(false);}
    held.set(id,key);schedule();
  }
  function stop(){
    held.clear();look=null;cancelAnimationFrame(request);request=0;
    if(animation){orient(animation.panel,+animation.panel.open);animation=null;if(active)render();}
  }
  function jump(){
    stop();const target=nav.start(level.rooms.find(r=>r.id===room.value));
    if(target){pose=target;notice.textContent='';}
    else notice.textContent='No standing space in this room';
    render();canvas.focus({preventScroll:true});
  }
  room.onchange=jump;$('restartWalk').onclick=jump;
  // A canvas swipe may suppress the next compatibility click. Act on touch
  // release inside the button, leaving mouse and assistive clicks native.
  door.onpointerup=e=>{
    if(e.pointerType==='touch'&&e.isPrimary&&document.elementFromPoint(e.clientX,e.clientY)===door)toggle();
  };
  door.onclick=e=>{if(e.pointerType!=='touch'&&!e.sourceCapabilities?.firesTouchEvents)toggle();};
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('keydown',e=>{
    if(!active||e.target.closest?.('dialog')||e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('select,input'))return;
    const k=e.key.toLowerCase();
    if(!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','home','pageup','pagedown'].includes(k))return;
    e.preventDefault();if(e.repeat)return;
    if(k==='e')toggle();else if(k==='home')jump();else down(k,k);
  });
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
  for(const b of document.querySelectorAll('[data-move]')){
    b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);down(e.pointerId,b.dataset.move);};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>held.delete(e.pointerId);
    b.onclick=e=>{if(e.detail===0){step(new Set([b.dataset.move]),.12);render();}};
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active||look||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);look={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  canvas.addEventListener('pointermove',e=>{
    if(look?.id!==e.pointerId)return;
    const k=Math.PI/Math.min(canvas.clientWidth,850);
    pose.bearing-=(e.clientX-look.x)*k;pose.pitch=T.MathUtils.clamp(pose.pitch+(e.clientY-look.y)*k,-1.34,1.2);
    look.x=e.clientX;look.y=e.clientY;render(false);schedule();
  });
  canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===look?.id)look=null;});
  function enable(on,edited){
    if(edited){nav=navigation(level);for(const d of nav.doors)orient(d,0);if(pose&&!nav.free(pose))pose=null;}
    if(on&&!pose){
      for(const r of level.rooms){pose=nav.start(r);if(pose)break;}
      if(!pose)return false;
    }
    active=on;if(!active)stop();
    interior.visible=active;$('walkUI').hidden=!active;$('dollhouse').classList.toggle('walking',active);
    canvas.setAttribute('aria-label',on?'Walk. Drag to look, WASD to move, left and right to turn, Page Up or Down to tilt, E for doors, Home to reset room.':label);
    if(active)canvas.focus({preventScroll:true});
    return true;
  }
  return {enable,render,stop,attach,get active(){return active;}};
}

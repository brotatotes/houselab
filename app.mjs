import {initialModel,setupFiles} from './files.mjs';
import {makeWalk} from './walk.mjs';
import {furnishing} from './furniture.mjs';
import {setupPlan} from './plan.mjs';
import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {buildHouse,bounds} from './house.mjs';
const $=s=>document.querySelector(s);
async function start(){
  const sample=await (await fetch('./sample.json')).json();
  const model=initialModel(structuredClone(sample)),levels=model.levels;
  let index=0,level=levels[0],stacked=false,closed=false;
  const floor=$('#floor'),stack=$('#stack');
  $('#storeys').hidden=levels.length===1;
  const floorName=(l,i)=>l.name??(i?`Floor ${i+1}`:'Ground floor');
  floor.replaceChildren(...levels.map((l,i)=>new Option(floorName(l,i),l.id)));
  $('#origin').textContent=model.source==='example'?'Fictional example':'Local model';
  document.title='HouseLab · '+model.name;
  $('#modelName').textContent=model.name.split(' • ')[0];
  function describe(){
    const rooms=(stacked?levels:[level]).flatMap(l=>l.rooms);
    const area=rooms.reduce((sum,{bounds:[a,b,c,d]})=>sum+(c-a)*(d-b)/1e6,0);
    $('h1').textContent=stacked?`${levels.length} floors`:floorName(level,index);
    $('#plan .eyebrow').lastChild.textContent=floorName(level,index);
    $('#summary').textContent=`${rooms.length} room${rooms.length===1?'':'s'}  ·  ${area.toFixed(1)} m²`;
    $('#elevation').textContent=`${level.elevation?'+':'±'}${(level.elevation/1000).toFixed(3)} m`;
    stack.setAttribute('aria-pressed',stacked);
    $('#roof').setAttribute('aria-pressed',closed);
    $('#mode').textContent=closed?'Exterior':'Cutaway';
  }
  describe();
  const canvas=$('#scene'), renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,100,65000);
  const houses=levels.map((l,i)=>buildHouse(l,levels[i+1]));
  houses.forEach((h,i)=>{scene.add(h.group);h.group.visible=i===0;});
  // An isolated upper floor still needs the treads seen through its opening.
  // Share geometry with the actual flight. Never draw both copies in a stack.
  const approaches=levels.map((l,i)=>{
    const group=new T.Group();houses[i].group.add(group);
    for(const stair of l.stairs??[])if(stair.role==='down'){
      const run=houses[i-1].group.getObjectByName('stairs:'+stair.id).clone();
      run.position.y=levels[i-1].elevation-l.elevation;group.add(run);
    }
    return group;
  });
  const envelope=bounds({walls:levels.flatMap(l=>l.walls)});
  let house=houses[0],B=house.bounds,base=0,height=level.height;
  const center=new T.Vector3(B.x,860,B.z);
  const sky=new T.HemisphereLight(0xfff9ee,0xe6d5c9,1.91);scene.add(sky);
  const sun=new T.DirectionalLight(0xfff5de,2.12);sun.position.set(B.x+4900,9300,B.z+6200);
  sun.target.position.set(B.x,0,B.z);scene.add(sun,sun.target);sun.castShadow=true;
  const shadow=sun.shadow;shadow.mapSize.set(1536,1536);shadow.radius=3;
  Object.assign(shadow.camera,{left:-7700,right:7700,bottom:-7700,top:7700,near:100,far:30000});
  shadow.camera.updateProjectionMatrix();shadow.bias=-.00023;shadow.normalBias=5;
  const backing=new T.Mesh(new T.PlaneGeometry(65000,65000),new T.ShadowMaterial({color:0x4e3a26,opacity:.072}));
  backing.rotation.x=-Math.PI/2;backing.position.y=-268;backing.receiveShadow=true;scene.add(backing);
  camera.position.copy(center).add(new T.Vector3(7400,14400,16200));
  const controls=new OrbitControls(camera,canvas);controls.target.copy(center);controls.enablePan=false;
  controls.minZoom=.55;controls.maxZoom=4;controls.minPolarAngle=.035;controls.maxPolarAngle=1.48;controls.rotateSpeed=.68;
  controls.update();controls.saveState();
  let lastCut,framing=false;renderer.shadowMap.autoUpdate=false;
  // Fit the projected envelope at 1×, leaving room for the bottom toolbar.
  // This changes the frustum, not the user's zoom or point of rotation.
  function fit(dir){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const radius=Math.hypot(dir.x,dir.z),sin=Math.abs(dir.x)/radius,cos=Math.abs(dir.z)/radius;
    const eaves=closed?540:240;
    const bw=B.w+eaves,bd=B.d+eaves;
    const depth=bw*sin+bd*cos, projectedWidth=bw*cos+bd*sin;
    const low=-(center.y-base+270)*radius-depth*dir.y/2;
    const high=(height+30-center.y)*radius+depth*dir.y/2;
    const ridge=(height+220+B.d*.16-center.y)*radius+bw*sin*dir.y/2;
    const upper=closed?Math.max(high,ridge):high;
    const compact=w<=830&&h>490;
    const head=compact?118:h<490?12:28,foot=compact?114:h<490?18:Math.min(105,h*.16);
    const span=Math.max(projectedWidth*(compact?1.046:1.1)*h/w,(upper-low)*h/Math.max(1,h-head-foot),B.d*1.16);
    const mid=(upper+low)/2+(head-foot)*span/(2*h);
    Object.assign(camera,{left:-span*w/h/2,right:span*w/h/2,top:mid+span/2,bottom:mid-span/2});
    camera.updateProjectionMatrix();
  }
  const walk=makeWalk(level,house,canvas,eye=>renderer.render(scene,eye),()=>{renderer.shadowMap.needsUpdate=true;});
  function draw(){
    if(framing||!canvas.clientWidth||!canvas.clientHeight)return;
    if(walk.active){walk.render();return;}
    const dir=camera.position.clone().sub(controls.target).normalize();
    fit(dir);
    const cut=closed?'closed':`${Math.sign(dir.x)}/${Math.sign(dir.z)}`;
    if(cut!==lastCut){for(const h of houses)if(h.group.visible)h.update(dir,closed);renderer.shadowMap.needsUpdate=true;lastCut=cut;}
    $('.compass').style.transform=`rotate(${controls.getAzimuthalAngle()}rad)`;
    renderer.render(scene,camera);
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);
    draw();
  }
  function zoom(f){camera.zoom=T.MathUtils.clamp(camera.zoom*f,controls.minZoom,controls.maxZoom);camera.updateProjectionMatrix();draw();}
  // Illustrative sun directions only: no geolocation or solar survey.
  const daylight={
    east:[9300,5400,2500,0xffe5be,2.38,1.75],day:[4900,9300,6200,0xfff5de,2.12,1.91],
    west:[-9600,4700,4200,0xffce92,2.72,1.55],cloud:[0,12000,1500,0xeaf3ff,.51,2.62]
  };
  function relight(){
    const [x,y,z,tint,power,ambient]=daylight[$('#daylight').value];
    sun.position.set(B.x+x,sun.target.position.y+y,B.z+z);sun.color.setHex(tint);sun.intensity=power;sky.intensity=ambient;
    sun.castShadow=$('#shadows').checked;backing.visible=sun.castShadow&&!walk.active;
    renderer.shadowMap.needsUpdate=true;draw();
  }
  $('#daylight').onchange=$('#shadows').onchange=relight;
  const light=$('#light');
  document.addEventListener('pointerdown',e=>{if(!light.contains(e.target))light.open=false;});
  light.onkeydown=e=>{if(e.key==='Escape'){light.open=false;light.querySelector('summary').focus();}};
  function visibility(){
    houses.forEach((h,i)=>{
      h.group.visible=stacked||i===index;approaches[i].visible=!stacked;
      h.roof.visible=closed&&!walk.active&&i===houses.length-1;
    });
    describe();lastCut=null;renderer.shadowMap.needsUpdate=true;
  }
  function frameBuilding(defer=false){
    B=stacked?envelope:house.bounds;base=stacked?0:level.elevation;
    const highest=stacked?levels.at(-1):level;
    height=highest.elevation+highest.height;
    center.set(B.x,stacked?height/2:base+860,B.z);
    const spread=Math.max(1,Math.hypot(B.w,B.d,height-base)/18000);
    controls.target.copy(center);camera.zoom=1;
    camera.position.copy(center).add(new T.Vector3(7400,stacked?4100:14400,16200).multiplyScalar(spread));
    camera.far=65000*spread;
    backing.position.set(B.x,base-268,B.z);
    sun.target.position.set(B.x,stacked?height/2:base,B.z);
    const extent=Math.max(7700,Math.hypot(B.w,B.d,height-base)*.56);
    Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:100,far:extent*4});
    shadow.camera.updateProjectionMatrix();
    visibility();framing=true;controls.update();controls.saveState();framing=defer;relight();framing=false;
  }
  stack.onclick=()=>{stacked=!stacked;closed=false;frameBuilding();};
  $('#roof').onclick=()=>{
    closed=!closed;
    if(closed&&!stacked&&index!==levels.length-1){stacked=true;frameBuilding();}
    else{visibility();draw();}
  };
  $('#more').onclick=()=>zoom(1.2);$('#less').onclick=()=>zoom(1/1.2);$('#reset').onclick=()=>controls.reset();
  canvas.addEventListener('keydown',e=>{
    if(walk.active)return;
    const {key:k}=e;
    if(k==='Home')controls.reset();else if(k==='+'||k==='=')zoom(1.2);else if(k==='-')zoom(1/1.2);
    else if(k.startsWith('Arrow')){
      const s=new T.Spherical().setFromVector3(camera.position.clone().sub(center));
      s.theta+=k==='ArrowLeft'?-.17:k==='ArrowRight'?.17:0;
      s.phi+=k==='ArrowUp'?-.13:k==='ArrowDown'?.13:0;
      camera.position.setFromSpherical(s).add(center);controls.update();
    }else return;e.preventDefault();
  });
  controls.addEventListener('change',draw);
  new ResizeObserver(()=>{
    if(canvas.width!==Math.floor(canvas.clientWidth*renderer.getPixelRatio())||canvas.height!==Math.floor(canvas.clientHeight*renderer.getPixelRatio()))resize();
  }).observe(canvas);resize();
  let dirty=false;
  let plan=setupPlan(model,level,house.bounds,()=>{dirty=true;});
  function reconcile(){
    for(const g of [...house.items.children]){
      const f=level.furniture.find(item=>item.id===g.name),old=g.userData.item;
      if(f&&['type','width','depth','height','material'].every(k=>f[k]===old[k])){
        g.position.set(f.x,0,f.z);g.rotation.y=T.MathUtils.degToRad(f.yaw??0);g.userData.item=f;continue;
      }
      house.items.remove(g);
      g.traverse(m=>{if(!m.isMesh)return;if(m.material.isMeshBasicMaterial)m.material.dispose();if(['CylinderGeometry','PlaneGeometry'].includes(m.geometry.type))m.geometry.dispose();});
    }
    for(const f of level.furniture)if(!house.items.children.some(g=>g.name===f.id))house.items.add(furnishing(f));
    renderer.shadowMap.needsUpdate=true;dirty=false;
  }

  function view(mode){
    const isPlan=mode==='Plan',inside=mode==='Walk';
    const wasInside=walk.active;
    if(wasInside===inside&&isPlan===!$('#plan').hidden)return;
    if((inside||isPlan)&&stacked){stacked=closed=false;frameBuilding(true);}
    if(!walk.enable(inside,!isPlan&&dirty)){
      $('#error').textContent='No standing space. Free some floor area in Layout.';$('#error').hidden=false;return;
    }
    $('#error').hidden=true;
    stack.hidden=isPlan||inside;
    $('#dollhouse').hidden=isPlan;$('#plan').hidden=!isPlan;
    for(const name of ['Plan','3d','Walk'])$('#show'+name).setAttribute('aria-pressed',mode===name);
    if(wasInside!==inside){
      controls.enabled=!inside;backing.visible=!inside&&sun.castShadow;
      visibility();if(inside)house.update(null,true);
      lastCut=null;renderer.shadowMap.needsUpdate=true;
    }
    if(isPlan)plan.refresh();else{if(dirty)reconcile();resize();if(inside)canvas.focus({preventScroll:true});}
  }
  for(const name of ['Plan','3d','Walk'])$('#show'+name).onclick=()=>view(name);
  floor.onchange=()=>{
    const inside=walk.active,isPlan=!$('#plan').hidden;
    if(inside){walk.enable(false,false);controls.enabled=true;}
    if(dirty)reconcile();
    plan.detach();index=floor.selectedIndex;level=levels[index];house=houses[index];
    closed=stacked=false;$('#error').hidden=true;
    walk.attach(level,house);plan=setupPlan(model,level,house.bounds,()=>{dirty=true;});
    frameBuilding(inside);
    if(isPlan)plan.refresh();
    if(inside){
      $('#show3d').setAttribute('aria-pressed',true);$('#showWalk').setAttribute('aria-pressed',false);
      stack.hidden=false;view('Walk');
    }
  };
  setupFiles(model,()=>level,sample,layout=>{view('Plan');plan.importLayout(layout);},walk.stop);
  canvas.dataset.ready='true';
}
start().catch(e=>{console.error(e);$('#error').hidden=false;$('#error').textContent='Could not start the 3D view. Use a WebGL 2 browser and the local HouseLab server.';});

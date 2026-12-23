import {runs} from './catalog.mjs';
import * as T from 'three';

const materials=new Map(), shapes=new Map();
export const wood='#ae724b', walnut='#774733', linen='#f4e5ce', ink='#354341', brass='#cb9554';
export function material(color){
  if(color.isMaterial) return color;
  if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.88}));
  return materials.get(color);
}
export function mesh(group,shape,color,x,y,z){
  const m=new T.Mesh(shape,material(color)); m.position.set(x,y,z); m.castShadow=m.receiveShadow=true; group.add(m); return m;
}
// Rounded edges are actual geometry; preserve a flat centre on wide cushions.
function boxShape(w,h,d,r){
  const key=[w,h,d,r].join(':');
  if(shapes.has(key)) return shapes.get(key);
  const raw=new T.BoxGeometry(w,h,d,...(r?[5,5,5]:[]));
  if(r){
    r=Math.min(w/2,h/2,d/2,r);
    const {position:p,normal:n}=raw.attributes;
    const a=new T.Vector3(), b=new T.Vector3(), limit=new T.Vector3(w/2-r,h/2-r,d/2-r), min=limit.clone().negate();
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i);
      for(const k of ['x','y','z']){
        const edge=limit[k]+r, f=Math.round(Math.abs(a[k])/edge*5);
        a[k]=Math.sign(a[k])*(limit[k]+r*(f-1)/4);
      }
      b.copy(a).clamp(min,limit); a.sub(b).normalize(); n.setXYZ(i,a.x,a.y,a.z);
      b.addScaledVector(a,r); p.setXYZ(i,b.x,b.y,b.z);
    }
  }
  shapes.set(key,raw);return raw;
}
export function box(g,c,x,y,z,w,h,d,r=0){return mesh(g,boxShape(w,h,d,r),c,x,y,z);}
const globe=new T.SphereGeometry(1,12,9);
function oval(g,c,x,y,z,w,h,d){const m=mesh(g,globe,c,x,y,z);m.scale.set(w,h,d);return m;}
function pot(g,x,y,z,s,clay='#bb6849'){
  mesh(g,new T.CylinderGeometry(135*s,92*s,245*s,24),clay,x,y+s*122.5,z);
  mesh(g,new T.CylinderGeometry(121*s,121*s,6*s,24),'#533d2e',x,y+s*245,z);
  for(let i=0;i<17;i++){
    const a=i*2.4, dist=(30+i*9)*s, v=225-i*6;
    const leaf=oval(g,['#476840','#6d874e','#395c43'][i%3],x+Math.sin(a)*dist,y+s*(245+v),z+Math.cos(a)*dist,48*s,v*s,65*s);
    leaf.rotation.order='YXZ';leaf.rotation.set(i*.078,a,0);
  }
}
let shade;
export function contact(g,x,y,z,w,d,opacity=.32){
  if(!shade){
    const c=document.createElement('canvas'); c.width=c.height=128; const ctx=c.getContext('2d');
    ctx.filter='blur(10px)';ctx.fillStyle='#3a2012';ctx.fillRect(19,19,90,90);shade=new T.CanvasTexture(c); shade.colorSpace=T.SRGBColorSpace;
  }
  const m=mesh(g,new T.PlaneGeometry(w*1.35,d*1.35),new T.MeshBasicMaterial({map:shade,transparent:true,opacity,depthWrite:false}),x,y,z);
  m.rotation.x=-Math.PI/2;m.receiveShadow=m.castShadow=false;return m;
}
export function furnishing(f){
  const g=new T.Group();g.name=f.id;g.userData.item=f;g.position.set(f.x,0,f.z);g.rotation.y=T.MathUtils.degToRad(f.yaw??0);
  const {width:w,depth:d,height:h,type:t}=f;
  const b=(...a)=>box(g,...a), legs=(height,size,fill=walnut,inset=55)=>{
    for(const i of [-1,1])for(const j of [-1,1]) b(fill,i*(w/2-inset),height/2,j*(d/2-inset),size,height,size);
  };
  const [main,returnLeg]=runs(f),finish=f.material;
  for(const part of runs(f))contact(g,part.x,12,part.z,part.width,part.depth,t==='table'?.17:.33);
  if(t==='sofa'||t==='chair'||t==='sectional'){
    const fill=finish??(t==='chair'?'#b75b39':'#66867a'), n=t==='chair'?1:3;
    const depth=main.depth,back=-d/2;
    for(const part of runs(f)){
      for(const i of [-1,1])for(const j of [-1,1])b(walnut,part.x+i*(part.width/2-106),77,part.z+j*(part.depth/2-106),65,154,65);
      b(fill,part.x,222,part.z,part.width,205,part.depth,60);
    }
    b(fill,0,(h+280)/2,back+100,w-20,h-280,200,68);
    for(const side of [-1,1]) b(fill,side*(w/2-84),425,main.z+18,168,408,depth-36,64);
    const span=(w-318)/n;
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*span, extension=i===0&&returnLeg?returnLeg.depth:0;
      b(fill,x,382,main.z+88+extension/2,span-8,188,depth-180+extension,65);
      b(fill,x,(h+433)/2,back+213,span-5,h-433,207,70).rotation.x=-.13;
    }
    if(returnLeg)b(fill,-w/2+78,383,d/4,156,186,d/2-4,55);
    if(n>1)for(const side of [-1,1])b(side===1?'#e1aa5a':linen,side*(w/2-380),Math.min(h-226,605),main.z-38,401,400,160,78).rotation.set(-.32,side*-.28,side*.19);
  }else if(t==='piano'){
    const shell=finish??'#333333',bed=h*.59;
    b(shell,0,h*.49,-d*.18,w-32,h*.96,d*.64,14);
    b(shell,0,h-19,-d*.16,w,38,d*.68,9);
    b(shell,0,42,-d*.12,w,84,d*.76,9);
    b(shell,0,bed-38,d*.28,w,76,d*.44,13);
    b(shell,0,bed+123,d*.144,w-94,135,32,9);
    b(brass,0,bed+175,d*.173,130,13,11,2);
    b(brass,0,bed+65,d*.182,w-92,8,29,2);
    for(const side of [-1,1]){
      b(shell,side*(w/2-52),bed/2,d*.39,71,bed,80,10);
      b(shell,side*(w/2-34),bed+24,d*.3,68,75,d*.4,8);
    }
    // 52 naturals from A0 to C8; omit accidentals after B and E.
    const step=(w-142)/52;
    for(let i=0;i<52;i++){
      const x=(i-25.5)*step;
      b('#fff6de',x,bed+13,d*.33,step-1.6,26,d*.307);
      if(i<51&&![1,4].includes(i%7))b('#141817',x+step/2,bed+34,d*.273,step*.57,23,d*.18);
    }
    for(const x of [-68,0,68])b(brass,x,53,d*.31,37,23,d*.25,9);
  }else if(t==='seat'){
    legs(h*.53,40,walnut,42);b(finish??'#c79865',0,h*.53,0,w,58,d,24);
    for(const i of [-1,1]) b(walnut,i*(w/2-42),h*.76,-d/2+42,41,h*.47,40);
    b(finish??wood,0,h-90,-d/2+42,w,180,50,20);
    if(d>=550){
      b(finish??linen,0,h*.53+54,52,w-32,71,d-114,33);
      b(finish??linen,0,h-144,-d/2+90,w-60,275,60,30);
    }
  }else if(t==='shelf'){
    for(const i of [-1,1])b(finish??walnut,i*(w/2-20),h/2,0,40,h,d);
    b(finish??wood,0,h/2,-d/2+8,w-72,h,16);
    const step=(h-44)/5, covers=[ink,'#b45237',linen,'#dbab59','#618175','#d3c2a8'];
    for(let i=0;i<=5;i++){
      b(finish??wood,0,22+i*step,0,w-80,44,d);
      if(i===5)break;
      for(let j=0;j<19;j++){
        if((j+4*i)%13<3)continue;
        const height=(.51+(i*7+j*5)%11*.026)*step;
        b(covers[(j*7+i)%6],(j-9)*(w-100)/19,44+i*step+height/2,20,(w-105)/19-5,height,d*.66);
      }
    }
  }else if(t==='plant'){
    const foliage=new T.Group();g.add(foliage);foliage.scale.set(w/500,h/695,d/500);pot(foliage,0,0,0,1,finish);
  }else{
    legs(h-42,t==='coffee'?42:64,walnut,86); b(f.material??(t==='coffee'?walnut:'#c38b58'),0,h-25,0,w,50,d,23);
    if(t==='desk'){
      b(finish??wood,w*.3,h-118,0,w*.32,148,d*.93,8);
      b(ink,0,h+16,0,480,32,310,12); b(ink,0,h+167,-135,480,311,22,9).rotation.x=-.17;
      b('#8da9a7',0,h+171,-119,451,270,8).rotation.x=-.17;pot(g,-w*.355,h,-40,.43);
    }else if(t==='coffee'){
      b(linen,-w*.17,h+23,10,Math.min(w*.42,355),46,246,6).rotation.y=.19;b('#537871',-w*.15,h+66,0,Math.min(w*.33,277),40,202,6).rotation.y=-.1;
      pot(g,w*.24,h,0,.43);
    }else if(t==='table'){
      b('#e1c49f',0,h+4,0,w*.43,8,d-12);pot(g,0,h+9,0,.65);
      for(const i of [-1,1])for(const j of [-1,1])oval(g,linen,w*.33*i,h+12,d*.245*j,131,14,131);
    }
  }
  return g;
}

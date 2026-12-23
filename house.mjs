import {cutSurface,stairGeometry} from './stairs.mjs';
import * as T from 'three';
import {spans} from './geometry.mjs';
import {box,mesh,contact,furnishing,walnut,linen} from './furniture.mjs';

function texture(paint,side=1024){
  const c=document.createElement('canvas');c.width=c.height=side;paint(c.getContext('2d'),side);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshStandardMaterial({map,roughness:.94});
}
function timber(w,d){
  return texture((ctx,s)=>{
    let seed=875;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    const row=s/Math.round(d/185),run=s*1960/w;
    ctx.fillStyle='#a47b53';ctx.fillRect(0,0,s,s);
    for(let y=0;y<s;y+=row){
      for(let x=-rand()*run;x<s;x+=run){
        ctx.fillStyle=`hsl(${32+rand()*4} 49% ${67+rand()*8}%)`;
        ctx.fillRect(x,y,run-.94,row-.88);
        for(let i=0;i<30;i++){
          ctx.fillStyle=rand()>.5?'#50230010':'#fff8eb22';ctx.fillRect(x+rand()*run*.28,y+rand()*row,run*(.2+rand()*.52),.4+rand());
        }
      }
    }
  },1536);
}
function textile(base,border){
  return texture((c,s)=>{
    c.fillStyle=base;c.fillRect(0,0,s,s);c.strokeStyle=border;
    for(const n of [15,33,46,92]){c.lineWidth=n===46?9:4;c.strokeRect(n,n,s-n*2,s-n*2);}
    c.lineWidth=3;
    for(let y=0;y<7;y++)for(let x=0;x<9;x++){
      const cx=132+x*95,cy=143+y*123;
      c.beginPath();c.moveTo(cx,cy-49);c.lineTo(cx+38,cy);c.lineTo(cx,cy+49);c.lineTo(cx-38,cy);c.closePath();c.stroke();
      c.fillStyle=border;c.fillRect(cx-5,cy-6,10,12);
    }
    for(let n=0;n<s;n+=4){c.fillStyle='#411f0010';c.fillRect(n,0,1,s);c.fillStyle='#fffffa28';c.fillRect(0,n,s,1);}
  });
}
export function bounds(level){
  const pts=level.walls.flatMap(w=>[w.a,w.b]), xs=pts.map(p=>p[0]), zs=pts.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
  return {left,right,north,south,x:(left+right)/2,z:(north+south)/2,w:right-left,d:south-north};
}
function makeWall(level,wall,extents){
  const root=new T.Group(), full=new T.Group(), cut=new T.Group();root.add(full,cut);root.name=wall.id;
  const [x,z]=wall.a,dx=wall.b[0]-x,dz=wall.b[1]-z,len=Math.hypot(dx,dz);
  root.position.set(x,0,z);root.rotation.y=-Math.atan2(dz,dx);
  const t=level.wallThickness,H=level.height,wallColor='#f4ecdd',trim='#fff7e8';
  const side=dx===0?(x===extents.left?[-1,0]:x===extents.right?[1,0]:null):dz===0?(z===extents.north?[0,-1]:z===extents.south?[0,1]:null):null;
  for(const p of spans(wall,H)){
    const at=Math.hypot(p.x-x,p.z-z);
    for(const g of [cut,full]){
      const cap=g===cut?(side?230:535):H, top=Math.min(p.top,cap);
      if(p.base>=top) continue;
      box(g,wallColor,at,(top+p.base)/2,0,p.length,top-p.base,t);
      if(!p.base) box(g,trim,at,47,0,p.length,94,t+30);
      if(top===cap) box(g,g===cut?'#987554':trim,at,top+9,0,p.length,18,t+8);
    }
  }
  for(const o of wall.openings){
    const mid=o.offset+o.width/2, sill=o.sill??0, y=sill+o.height/2;
    if(o.type==='window'){
      const pane=new T.MeshStandardMaterial({color:'#b8dcdd',roughness:.26,transparent:true,opacity:.24,depthWrite:false});
      const glass=box(full,pane,mid,y,0,o.width,o.height,14);glass.castShadow=false;
      const n=Math.ceil(o.width/1100);
      for(let j=0;j<=n;j++)box(full,trim,o.offset+j*o.width/n,y,0,47,o.height,78);
      box(full,trim,mid,sill+o.height*.72,0,o.width,40,70);
      box(full,'#b48a5e',mid,sill+15,0,o.width+120,47,t+120,8);
      box(full,trim,mid,sill+o.height-21,0,o.width,42,87);
    }else{
      for(const i of [-1,1])box(full,trim,mid+i*(o.width/2+22),y,0,48,o.height,t+20);
      box(full,trim,mid,o.height+23,0,o.width+92,46,t+20);
    }
  }
  return {root,show(v,closed){const high=closed||!!(side&&v.x*side[0]+v.z*side[1]<0); full.visible=high;cut.visible=!high;}};
}
function roofFor(B,H){
  const g=new T.Group(),pitch=.31, run=B.d/2+240,rise=run*Math.tan(pitch),length=run/Math.cos(pitch);
  g.position.set(B.x,H+45,B.z);
  for(const i of [-1,1]){
    const slope=new T.Group();slope.position.set(0,rise/2,i*run/2);slope.rotation.x=i*pitch;g.add(slope);
    box(slope,'#455452',0,0,0,B.w+480,115,length);
    for(let x=-B.w/2-160;x<B.w/2+240;x+=420)box(slope,'#596665',x,64,0,18,25,length);
    box(slope,walnut,0,-49,i*(length/2-40),B.w+480,146,85);
  }
  const triangle=new T.Shape();triangle.moveTo(-run,-30);triangle.lineTo(run,-30);triangle.lineTo(0,rise);triangle.closePath();
  const shape=new T.ExtrudeGeometry(triangle,{depth:120,bevelEnabled:false});
  for(const i of [-1,1])mesh(g,shape,linen,B.w*i/2-60,0,0).rotation.y=Math.PI/2;
  box(g,'#42504e',0,rise+54,0,B.w+510,73,145,15);g.visible=false;return g;
}
function slab(group,B,holes){
  const finish=timber(B.w,B.d);
  for(const [color,y,h,border,r] of [['#754d38',-173,180,110,18],['#e4c9a3',-51,100,110,10],[finish,-3,6,57.5,0]]){
    const left=B.left-border,north=B.north-border,right=B.right+border,south=B.south+border;
    for(const [a,b,c,d] of cutSurface([left,north,right,south],holes)){
      let surface=color;
      if(holes.length&&color===finish){
        // The same boards continue across seams where we split the slab.
        surface=finish.clone();surface.map=finish.map.clone();
        surface.map.repeat.set((c-a)/(right-left),(d-b)/(south-north));
        surface.map.offset.set((a-left)/(right-left),(south-d)/(south-north));
      }
      box(group,surface,(a+c)/2,y,(b+d)/2,c-a,h,d-b,holes.length?0:r);
    }
  }
}
function flight(group,s,rise){
  const g=new T.Group();g.name='stairs:'+s.id;group.add(g);
  const shape=stairGeometry(s,rise);
  for(const {x,z,width,depth,top} of shape.steps){
    box(g,'#e8d5b8',x,(top-32)/2,z,width,top-32,depth);
    box(g,'#a16a43',x,top-16,z,width,32,depth,4);
  }
}
// Three guarded edges. The high landing remains open. Keep the rail
// entirely inside the reserved footprint, including at the corners.
function guard(group,s){
  const {dx,dz,run,across,x,z}=stairGeometry(s,0);
  const frame=new T.Group();frame.name='guard:'+s.id;group.add(frame);
  frame.position.set(x,0,z);frame.rotation.y=Math.atan2(dx,dz);
  const w=across-64,d=run-64;
  for(const side of [-1,1]){
    for(const y of [95,966])box(frame,walnut,side*w/2,y,0,58,54,d+54,5);
    const n=Math.ceil(d/143);
    for(let i=0;i<=n;i++){
      const t=i%6&&i!==n?23:46;
      box(frame,'#495248',side*w/2,471,-d/2+d*i/n,t,942,t);
    }
  }
  for(const y of [95,966])box(frame,walnut,0,y,-d/2,w-58,54,58,5);
  const n=Math.ceil(w/143);
  for(let i=1;i<n;i++)box(frame,'#495248',-w/2+w*i/n,471,-d/2,23,942,23);
}
export function buildHouse(level,above){
  const B=bounds(level), group=new T.Group(), items=new T.Group();group.position.y=level.elevation;
  const stairs=level.stairs??[];
  slab(group,B,stairs.filter(s=>s.role==='down'));
  for(const s of stairs)if(s.role==='up')flight(group,s,above.elevation-level.elevation);else guard(group,s);
  if(!level.elevation)contact(group,B.x,-267,B.z,B.w+260,B.d+260,.46);
  for(const r of level.rugs??[])box(group,textile(r.color,r.line),r.x,5,r.z,r.width,10,r.depth);
  const walls=level.walls.map(w=>makeWall(level,w,B));
  for(const wall of walls){group.add(wall.root);}
  const roof=roofFor(B,level.height);group.add(roof,items);
  for(const f of level.furniture)items.add(furnishing(f));
  return {group,items,roof,bounds:B,update(direction,inside=false){for(const wall of walls)wall.show(direction,inside||roof.visible);}};
}

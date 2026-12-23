import {stairBox} from './stairs.mjs';
import {solids as parts} from './catalog.mjs';
import {spans,footprint,overlaps} from './geometry.mjs';

// A standing body, not a camera ray. Rugs are finishes, not barriers.
export const radius=210,eyeHeight=1550;
const stature=1800, rad=Math.PI/180;
function rect(x,z,width,depth,angle){return {x,z,width,depth,yaw:-angle/rad,c:Math.cos(angle),s:Math.sin(angle)};}
function touches(p,r){
  const dx=p.x-r.x,dz=p.z-r.z;
  const x=Math.max(0,Math.abs(dx*r.c+dz*r.s)-r.width/2);
  const z=Math.max(0,Math.abs(dz*r.c-dx*r.s)-r.depth/2);
  return x*x+z*z<radius*radius;
}
export function leaf(d,fraction=Number(d.open),pad=0){
  const a=d.angle+d.swing*fraction*Math.PI/2;
  return rect(d.x+Math.cos(a)*d.width/2,d.z+Math.sin(a)*d.width/2,d.width+2*pad,44+2*pad,a);
}
export function navigation(level){
  const solids=[],doors=[];
  for(const s of level.stairs??[]){
    const {x,z,width,depth}=stairBox(s);solids.push({...rect(x,z,width,depth,0),label:'Stairwell'});
  }
  for(const w of level.walls){
    for(const p of spans(w,level.height))if(p.base<stature){
      solids.push({...rect(p.x,p.z,p.length,level.wallThickness,-p.angle),wall:w.id,label:`${w.id} wall`});
    }
    const [x,z]=w.a,a=Math.atan2(w.b[1]-z,w.b[0]-x);
    for(const o of w.openings??[]){
      const at=s=>[x+s*Math.cos(a),z+s*Math.sin(a)];
      if(o.type==='door'){
        const [hx,hz]=at(o.offset);
        doors.push({...o,x:hx,z:hz,angle:a,swing:o.swing??1,wall:w.id,open:false});
      }else if(o.type==='window'&&!o.sill){
        solids.push({...rect(...at(o.offset+o.width/2),o.width,level.wallThickness,a),wall:w.id,label:'Glazing'});
      }
    }
  }
  for(const piece of level.furniture)for(const f of parts(piece))solids.push({...rect(f.x,f.z,f.width,f.depth,-(f.yaw??0)*rad),label:piece.label});
  const roomAt=({x,z})=>level.rooms.find(({bounds:[a,b,c,d]})=>x>=a&&x<=c&&z>=b&&z<=d);
  const free=p=>!!roomAt(p)&&!solids.some(r=>touches(p,r))&&!doors.some(d=>touches(p,leaf(d)));
  function move(p,dx,dz){
    // Resolve separately for sliding, with bounded substeps even across long frames.
    const n=Math.ceil(Math.hypot(dx,dz)/30);
    for(let i=0;i<n;i++){
      const x=p.x+dx/n,z=p.z+dz/n;
      if(free({x,z:p.z}))p.x=x;
      if(free({x:p.x,z}))p.z=z;
    }
  }
  function toggle(d,p){
    const obstacles=[...solids.filter(r=>r.wall!==d.wall),...doors.filter(v=>v!==d).map(v=>({...leaf(v),label:`${v.id} door`}))].map(r=>({...r,shape:footprint(r)}));
    // Cover each one-degree interval by expanding its midpoint rectangle by
    // the maximum arc travelled by any corner in half a degree.
    const pad=Math.hypot(d.width,22)*rad/2;
    for(let i=0;i<90;i++){
      const r=leaf(d,(i+.5)/90,pad);
      if(touches(p,r))return 'Step clear of the door swing';
      const shape=footprint(r),hit=obstacles.find(o=>overlaps(shape,o.shape));
      if(hit)return `Blocked by ${hit.label}`;
    }
    d.open=!d.open;return null;
  }
  function start(room){
    const [a,b,c,d]=room.bounds,[x,z,bearing=0]=room.walk??[(a+c)/2,(b+d)/2];
    const pose={x,z,bearing:bearing*rad,pitch:-.23};
    if(free(pose))return pose;
    let best,dist=Infinity;
    for(let i=a+radius;i<c;i+=150)for(let j=b+radius;j<d;j+=150){
      const delta=Math.hypot(i-x,j-z);
      if(delta<dist&&free({x:i,z:j})){best={...pose,x:i,z:j};dist=delta;}
    }
    return best;
  }
  return {doors,move,toggle,free,roomAt,start};
}

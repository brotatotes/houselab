import {stairBox} from './stairs.mjs';
import {dimensionError,solids} from './catalog.mjs';
import {footprint,overlaps,spans} from './geometry.mjs';

// Shortest planar distance between oriented rectangles (not bounding boxes).
function vertexGap(a,b){
  let min=Infinity;
  for(const [x,y] of a)for(let i=0;i<b.length;i++){
    const [u,v]=b[i],[s,t]=b[(i+1)%b.length],dx=s-u,dy=t-v;
    const k=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)));
    min=Math.min(min,Math.hypot(x-u-k*dx,y-v-k*dy));
  }
  return min;
}
export function gap(a,b){return overlaps(a,b)?0:Math.min(vertexGap(a,b),vertexGap(b,a));}
export function barriers(level){
  const result=(level.stairs??[]).map(s=>({name:'stairwell',shape:footprint(stairBox(s))}));
  for(const w of level.walls){
    for(const p of spans(w,level.height))if(!p.base){
      result.push({name:`${w.id} wall`,shape:footprint({...p,width:p.length,depth:level.wallThickness,yaw:p.angle*180/Math.PI})});
    }
    const [x,z]=w.a,angle=Math.atan2(w.b[1]-z,w.b[0]-x);
    for(const o of w.openings??[])if(o.type!=='window'){
      const s=o.offset+o.width/2;
      result.push({name:`${o.type} opening`,shape:footprint({x:x+Math.cos(angle)*s,z:z+Math.sin(angle)*s,width:o.width,depth:level.wallThickness,yaw:-angle*180/Math.PI})});
    }
  }
  return result;
}
export function assess(level,item,items=level.furniture,walls=barriers(level)){
  if(!['x','z','width','depth','height','yaw'].every(k=>Number.isFinite(item[k]??(k==='yaw'?0:NaN)))||
    item.width<300||item.depth<250||item.height<100||item.height>level.height||item.width>8000||item.depth>8000)return {error:'Check dimensions'};
  const error=dimensionError(item);if(error)return {error};
  const shapes=solids(item).map(footprint);
  let clearance=Infinity,near='';
  const obstacles=[...walls,...items.filter(f=>f.id!==item.id).flatMap(f=>solids(f).map(r=>({shape:footprint(r),name:f.label})))];
  for(const shape of shapes)for(const other of obstacles){
    if(overlaps(shape,other.shape))return {error:`Blocked by ${other.name}`};
    const next=gap(shape,other.shape);if(next<clearance){clearance=next;near=other.name;}
  }
  if(!shapes.flat().every(([x,z])=>level.rooms.some(({bounds:[a,b,c,d]})=>x>=a&&x<=c&&z>=b&&z<=d)))return {error:'Outside floor'};
  return {clearance:Math.round(clearance),near};
}
// Replacement snapshots: a pointer gesture is one transaction, never one per frame.
export function history(level){
  const past=[],future=[];
  function move(a,b){if(!a.length)return false;b.push(level.furniture);level.furniture=a.pop();return true;}
  return {
    commit(next){
      if(!Array.isArray(next)||next.length>150||new Set(next.map(f=>f.id)).size!==next.length)return 'Invalid furniture list';
      const walls=barriers(level);
      for(const f of next){const {error}=assess(level,f,next,walls);if(error)return error;}
      if(JSON.stringify(next)===JSON.stringify(level.furniture))return;
      past.push(level.furniture);if(past.length>100)past.shift();future.length=0;level.furniture=next;
    },
    undo:()=>move(past,future),redo:()=>move(future,past),get canUndo(){return !!past.length;},get canRedo(){return !!future.length;}
  };
}

import {footprint,overlaps} from './geometry.mjs';
// Bounds describe the entire reserved flight, including the upper slab void.
// Direction always points uphill, even when reading the opening from above.
export function stairBox({bounds:[x,z,u,v]}){
  return {x:(x+u)/2,z:(z+v)/2,width:u-x,depth:v-z};
}
class Flight {
  at(f){const offset=this.run*(f-.5);return [this.x+this.dx*offset,this.z+this.dz*offset];}
}
export function stairGeometry(stair,rise){
  const {x,z,width,depth}=stairBox(stair),{direction,steps}=stair;
  const dx={north:0,south:0,east:1,west:-1}[direction];
  const dz={north:-1,south:1,east:0,west:0}[direction];
  const run=dx?width:depth,tread=run/steps,riser=rise/steps;
  const flight=Object.assign(new Flight(),{x,z,dx,dz,run,tread,riser,across:dx?depth:width});
  flight.steps=Array.from({length:steps},(_,i)=>{
    const [x,z]=flight.at((i+.5)/steps);return {x,z,width:dx?tread:width,depth:dz?tread:depth,top:(i+1)*riser};
  });
  return flight;
}
export function checkFlights(levels){
  const check=(ok,what)=>{if(!ok)throw Error(`Check ${what}.`);};
  for(const [i,floor] of levels.entries()){
    const lower=levels[i-1];
    if(lower)check(floor.elevation-lower.elevation>=lower.height+100,'floor separation');
    const reserved=[];
    for(const s of floor.stairs??[]){
      const up=s.role==='up',adjacent=levels[i+(up?1:-1)];
      const pair=adjacent?.stairs?.find(t=>t.id===s.id&&t.role!==s.role);
      check(pair&&s.direction===pair.direction&&s.steps===pair.steps&&s.bounds.every((v,j)=>v===pair.bounds[j]),'aligned stair pairs');
      const [a,b,c,d]=s.bounds;
      check(floor.rooms.some(({bounds:[x,z,u,v]})=>a>=x&&b>=z&&c<=u&&d<=v),'stairs within a room');
      const geometry=stairGeometry(s,Math.abs(floor.elevation-adjacent.elevation));
      check(geometry.riser>=100&&geometry.riser<=220&&geometry.tread>=200&&geometry.tread<=450&&geometry.across>=700,'stair proportions');
      const shape=footprint(stairBox(s));
      check(!reserved.some(p=>overlaps(shape,p)),'overlapping stairs');reserved.push(shape);
      for(const {a:[x,z],b:[u,v]} of floor.walls){
        const t=floor.wallThickness;
        check(!overlaps(shape,footprint({x:(x+u)/2,z:(z+v)/2,width:Math.abs(u-x)||t,depth:Math.abs(v-z)||t})),'stair wall clearance');
      }
    }
  }
}
// Partition a horizontal surface without filling openings or drawing overlapping
// faces. Reuse for floor finishes, structural layers and the ceiling below.
export function cutSurface(bounds,openings){
  let patches=[bounds];
  for(const {bounds:[x,z,u,v]} of openings){
    patches=patches.flatMap(([a,b,c,d])=>{
      const i=Math.max(x,a),j=Math.max(z,b),k=Math.min(u,c),l=Math.min(v,d);
      if(i>=k||j>=l)return [[a,b,c,d]];
      return [[a,b,c,j],[a,l,c,d],[a,j,i,l],[k,j,c,l]].filter(([x,z,u,v])=>x<u&&z<v);
    });
  }
  return patches;
}

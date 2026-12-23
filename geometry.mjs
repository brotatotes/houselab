// Model coordinates are millimetres, yaw in degrees. The renderer also uses millimetres.
export function spans(wall, ceiling) {
  const [x,z]=wall.a, dx=wall.b[0]-x, dz=wall.b[1]-z, len=Math.hypot(dx,dz);
  if (!Number.isFinite(len)||len<=0) throw Error('Invalid wall');
  const pieces=[];
  function add(from,to,base,top) {
    if (to<=from||top<=base) return;
    const r=(from+to)/(2*len);
    pieces.push({wall:wall.id,x:x+r*dx,z:z+r*dz,base,top,length:to-from,angle:-Math.atan2(dz,dx)});
  }
  let last=0;
  for(const o of [...(wall.openings??[])].sort((a,b)=>a.offset-b.offset)) {
    const y=o.sill??0, end=o.offset+o.width;
    if (![o.offset,o.width,o.height,y].every(Number.isFinite)||o.offset<last||o.width<=0||end>len||y<0||o.height<=0||y+o.height>ceiling) throw Error(`Invalid opening in ${wall.id}`);
    add(last,o.offset,0,ceiling); add(o.offset,end,0,y); add(o.offset,end,y+o.height,ceiling); last=end;
  }
  add(last,len,0,ceiling); return pieces;
}
export function footprint({x,z,width,depth,yaw=0}) {
  const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+(i*width*c+j*depth*s)/2,z+(j*depth*c-i*width*s)/2]);
}
export function overlaps(a,b,epsilon=1e-6) {
  for (const p of [a,b]) for(let i=0;i<p.length;i++) {
    const [x,z]=p[i],[u,v]=p[(i+1)%p.length],n=Math.hypot(v-z,x-u);
    if(n===0) throw Error('Degenerate footprint');
    const project=([h,k])=>(h*(v-z)+k*(x-u))/n, A=a.map(project), B=b.map(project);
    if(Math.max(...A)<=Math.min(...B)+epsilon||Math.max(...B)<=Math.min(...A)+epsilon) return false;
  }
  return true;
}

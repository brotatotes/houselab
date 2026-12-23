// Compare immutable snapshots by identity, not by index or a possibly repeated name.
const properties=['type','x','z','width','depth','height','material'];
export function compare(a,b){
  const A=new Map(a.map(f=>[f.id,f])),B=new Map(b.map(f=>[f.id,f]));
  const removed=a.filter(f=>!B.has(f.id)),added=b.filter(f=>!A.has(f.id));
  const changed=b.filter(f=>{
    const old=A.get(f.id);
    return old&&(properties.some(k=>old[k]!==f[k])||((old.yaw??0)-(f.yaw??0))%360!==0);
  });
  return {removed,added,changed,old:[...removed,...changed.map(f=>A.get(f.id))],next:[...added,...changed]};
}

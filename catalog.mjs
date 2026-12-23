// Presets describe products, not copies of the current model's furniture.
// Dimensions in mm, local front along +z. Limits keep detail geometry usable.
export const catalog=new Map(),limits=new Map();
function define(type,label,size,min,max){
  const [width,depth,height]=size;
  catalog.set(type,Object.freeze({type,label,width,depth,height,yaw:0}));
  limits.set(type,['width','depth','height'].map((key,i)=>({key,min:min[i],max:max[i]})));
}
define('sofa','Three-seat sofa',[2300,940,830],[1500,670,750],[3900,1450,1300]);
define('sectional','Chaise sectional',[2520,1740,850],[1900,1400,750],[3900,2600,1300]);
define('chair','Reading chair',[840,840,885],[600,650,680],[1450,1300,1450]);
define('piano','Upright piano',[1510,620,1220],[1250,490,970],[1850,850,1580]);
define('shelf','Bookshelf',[1200,360,2020],[420,250,600],[3200,900,3200]);
define('coffee','Coffee table',[1300,620,420],[600,320,160],[2800,1400,700]);
define('table','Dining table',[1050,1900,750],[800,720,600],[2600,4200,1150]);
// Upholstered back takes 60 mm beyond the example's 490 mm timber chair.
define('seat','Padded dining chair',[490,550,850],[320,320,600],[850,900,1300]);
define('desk','Writing desk',[1620,780,750],[1000,490,560],[3600,1500,1300]);
define('plant','Potted fern',[810,810,1130],[300,250,260],[1900,1900,2400]);
export const finishes=new Map([['Sage','#66867a'],['Clay','#b75b39'],['Linen','#e9d9bb'],['Honey oak','#c38b58'],['Walnut','#774733'],['Ink','#273537']]);
export function dimensionError(item){
  for(const {key,min,max} of limits.get(item.type)??[]){
    if(item[key]<min||item[key]>max)return `Check dimensions: ${key} ${min}–${max} mm`;
  }
}
// A local rectangle for each solid run. Used by plan, 3D, walk, snap and layout.
export function runs({type,width:w,depth:d}){
  if(type!=='sectional')return [{x:0,z:0,width:w,depth:d}];
  const chaise=(w-318)/3+159;
  return [{x:0,z:-d/4,width:w,depth:d/2},{x:(chaise-w)/2,z:d/4,width:chaise,depth:d/2}];
}
export function solids(f){
  if(f.type!=='sectional')return [f];
  const yaw=f.yaw??0,r=yaw*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  return runs(f).map(({x,z,width,depth})=>({x:f.x+x*c+z*s,z:f.z+z*c-x*s,width,depth,yaw}));
}

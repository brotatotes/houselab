// Restricted raster reader: black axis-aligned wall strokes on white or
// transparent paper, no lettering or symbols. No text recognition or upload.
// Returns editable *pixel* vectors; pass them through scaledPlan with a known
// reference. Gaps are inferred, not a classifier of actual doors or windows.
function requireLine(ok){
  if(!ok)throw Error('Check plan image: use clean, straight dark walls on white, closed corners and no symbols. Otherwise use plan JSON.');
}
export function tracePlan({data,width,height}){
  requireLine([width,height].every(n=>Number.isInteger(n)&&n>=48&&n<=4096)&&width*height<=8000000&&data?.length===width*height*4);
  const rows=new Uint32Array(height),cols=new Uint32Array(width),ink=new Uint8Array(width*height);
  for(let i=0;i<ink.length;i++){
    const p=i*4;
    if(data[p+3]>160&&data[p]+data[p+1]+data[p+2]<360){
      ink[i]=1;rows[Math.floor(i/width)]++;cols[i%width]++;
    }
  }
  function strips(hist){
    const threshold=Math.max(12,Math.max(...hist)*.15),result=[];
    for(let i=0;i<hist.length;i++)if(hist[i]>=threshold){
      const start=i;while(hist[i+1]>=threshold)i++;
      requireLine(i-start<16);
      result.push({start,end:i,mid:Math.floor((start+i)/2)});
    }
    requireLine(result.length>=2&&result.length<=49);
    return result;
  }
  const X=strips(cols),Z=strips(rows),nx=X.length-1,nz=Z.length-1;
  // Never silently omit short partitions or unknown marks between grid lines.
  function mask(strips,n){const out=new Uint8Array(n);for(const s of strips)out.fill(1,s.start,s.end+1);return out}
  const mx=mask(X,width),mz=mask(Z,height);
  for(let i=0;i<ink.length;i++)if(ink[i])requireLine(mx[i%width]||mz[Math.floor(i/width)]);
  const openings=[];
  function lines(cross,along,vertical){
    return cross.map(({mid},i)=>along.slice(1).map((end,j)=>{
      const outer=i===0||i===cross.length-1;
      const a=along[j].end+1,b=end.start;
      requireLine(b-a>=6);
      const point=t=>vertical?[mid,t]:[t,mid];
      const dark=t=>ink[vertical?t*width+mid:mid*width+t];
      let count=0;for(let t=a;t<b;t++)count+=dark(t);
      if(!count){requireLine(!outer);return false}
      requireLine(dark(a)&&dark(b-1)&&count>=4);
      for(let t=a;t<b;t++)if(!dark(t)){
        const start=t;while(t<b&&!dark(t))t++;
        requireLine(t-start>=4&&openings.length<160);
        openings.push({type:outer?'window':'passage',a:point(start),b:point(t)});
      }
      return true;
    }));
  }
  const vertical=lines(X,Z,true),horizontal=lines(Z,X,false);
  // Flood connected grid cells through absent edges, not through openings.
  const visited=new Set(),rooms=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    if(visited.has(j*nx+i))continue;
    let x1=i,x2=i,z1=j,z2=j,n=0;
    const stack=[[i,j]];
    while(stack.length){
      const [x,z]=stack.pop(),id=z*nx+x;
      if(visited.has(id))continue;
      visited.add(id);n++;
      x1=Math.min(x1,x);x2=Math.max(x2,x);z1=Math.min(z1,z);z2=Math.max(z2,z);
      if(!vertical[x][z])stack.push([x-1,z]);
      if(!vertical[x+1][z])stack.push([x+1,z]);
      if(!horizontal[z][x])stack.push([x,z-1]);
      if(!horizontal[z+1][x])stack.push([x,z+1]);
    }
    requireLine(n===(x2-x1+1)*(z2-z1+1)&&rooms.length<48);
    for(let x=x1;x<=x2;x++)for(let z=z1;z<=z2;z++){
      if(x>x1)requireLine(!vertical[x][z]);
      if(z>z1)requireLine(!horizontal[z][x]);
    }
    rooms.push([X[x1].mid,Z[z1].mid,X[x2+1].mid,Z[z2+1].mid]);
  }
  return {rooms,openings};
}

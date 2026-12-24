import { insidePart, partHit, RADIUS } from './course.js';

// Connect the two approaches of every door through its actual cutout.
// The moving leaf is excluded from this static graph, but stays in the
// walker's sweep. Door requests are made only on a crossing segment.
export function createBlockRoutes(block){
  const obstacles=block.solids.filter(p=>p.y<1.88);
  const {doors}=block;
  const steps=block.house.floors;
  const first=steps[0],last=steps[steps.length-1];
  obstacles.push({kind:'wall',x:first.x,z:(first.front+last.back)/2,
    w:first.w,y:0,h:last.frontY,d:first.front-last.back});
  const pad=RADIUS+.015;
  const xs=[],zs=[];
  function add(x,z){
    for(const p of obstacles)if(insidePart(p,x,z,pad))return;
    xs.push(x);zs.push(z);
  }
  for(const e of doors.entries)for(const sign of [-1,1])add(e.x,e.z+sign*1.4);
  for(const p of obstacles){
    if(p.d<.5 && p.h<.4)continue;
    for(const side of [-1,1])for(const sign of [-1,1])add(p.x+side*(p.w/2+.6),p.z+sign*(p.d/2+.6));
  }
  const x=Float64Array.from(xs),z=Float64Array.from(zs),n=x.length;
  const cost=new Float64Array(n*n),entry=new Float64Array(n),exit=new Float64Array(n);
  function clear(ax,az,bx,bz){
    const dx=bx-ax,dz=bz-az;
    for(const p of obstacles){
      if((Math.abs(ax-p.x)>=p.w/2+pad-.025 && (ax-p.x)*dx>=0) ||
         (Math.abs(az-p.z)>=p.d/2+pad-.025 && (az-p.z)*dz>=0))continue;
      if(partHit(p,ax,p.y,az,dx,0,dz,pad,0)<1)return false;
    }
    return true;
  }
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    cost[i*n+j]=clear(x[i],z[i],x[j],z[j])?Math.hypot(x[i]-x[j],z[i]-z[j]):Infinity;
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    cost[i*n+j]=Math.min(cost[i*n+j],cost[i*n+k]+cost[k*n+j]);
  const point={x:0,z:0};
  return (ax,az,_ay,bx,bz,_by)=>{
    point.x=bx;point.z=bz;
    if(clear(ax,az,bx,bz))return point;
    for(let i=0;i<n;i++){
      const d=Math.hypot(ax-x[i],az-z[i]);
      entry[i]=d>.22 && clear(ax,az,x[i],z[i])?d:Infinity;
      exit[i]=clear(bx,bz,x[i],z[i])?Math.hypot(bx-x[i],bz-z[i]):Infinity;
    }
    let best=Infinity;
    for(let i=0;i<n;i++)if(entry[i]<best)for(let j=0;j<n;j++){
      const sum=entry[i]+cost[i*n+j]+exit[j];
      if(sum<best){best=sum;point.x=x[i];point.z=z[i];}
    }
    return point;
  };
}

export function requestPassage(d,px,pz,x,z){
  for(let i=0;i<d.entries.length;i++){
    const e=d.entries[i],dz=e.z-pz;
    if(Math.abs(dz)>1.75 || Math.abs(e.x-px)>1.5 || (z-e.z)*dz<0 || z===pz)continue;
    const cross=px+(x-px)*dz/(z-pz);
    if(Math.abs(cross-e.x)>e.opening/2)continue;
    if(!d.phase[i] && !d.target[i] && e.kind!=='slide')d.direction[i]=Math.sign(dz)||e.normal;
    d.target[i]=1;
    return d.travel[i]<.92;
  }
  return false;
}

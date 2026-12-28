import { RADIUS } from './course.js';
import { rayBox } from '../rayBox.js';

export const yardX=-232;
export const rivalSpawn={x:yardX,z:7.3,y:0,name:'Rival duel',hint:''};
const deck=(x,z,w,d,h)=>({
  kind:'landing',x:yardX+x,w,front:z+d/2,back:z-d/2,
  frontY:h,backY:h,travelFront:h,travelBack:h
});
const part=(x,z,w,d,h,kind='post')=>
  ({kind,x:yardX+x,y:0,z,w,d,h});

// The arena, sight tests and route planner all consume these bounds.
export const duelDecks = [
  deck(-5.6,-1.9,3.7,4.4,1.92),deck(5.6,1.9,3.7,4.4,1.92),
  deck(0,-12,6,3.8,1.85),deck(-5.6,11.4,4.4,3.5,1.85),
  deck(-3.85,5.25,2.85,1.3,1.39),deck(3.85,-5.25,2.85,1.3,1.39),
  deck(-9,-8,2.1,3.6,1.45),deck(9,8,2.1,3.6,1.45),
];
export const barriers = [
  part(0,0,5,.22,.78,'rail'),part(8.8,-2,3.6,.22,.78,'rail'),part(-8.8,2,3.6,.22,.78,'rail'),
  part(-4.9,-8.8,1.5,2.15,3.45),part(4.9,8.8,1.5,2.15,3.45),
  part(9.3,-8,2.4,2.4,3.45),part(-9.3,8,2.4,2.4,3.45)
];
export const perimeter = [
  part(0,-15.5,24.8,.42,3.4,'wall'),part(0,15.5,24.8,.42,3.4,'wall'),
  part(-12.2,0,.4,30.6,3.4,'wall'),part(12.2,0,.4,30.6,3.4,'wall')
];
// Keep the camera indices in mesh order, including the perimeter. Only the
// interior blocks are available as dash destinations.
function arena(decks,obstacles,targets) {
  const parts=[...obstacles,...perimeter];
  const solids=[...decks,...parts.map(p=>deck(p.x-yardX,p.z,p.w,p.d,p.h))];
  return {decks,obstacles,parts,solids,targets};
}
export const duelArena=arena(duelDecks,barriers);
export const duelParts=duelArena.parts;
export const cameraSolids=duelArena.solids;

export const coverSpawn={x:yardX,z:7.6,y:0,name:'Cover sandbox',hint:''};
// The first stance is one step from a corner. Looking straight ahead
// offers a low → high → low dash line with a clear firing lane on the left.
const plate=(x,y,z,drift=0)=>({x:yardX+x,y,z,drift});
export const coverArena=arena([
  deck(-.95,4.7,2.86,1.6,1.39),
  deck(3.1,-1.7,2.6,2.4,1.92),
  deck(.5,-8.6,3.8,1.6,1.39),
  deck(-4.6,-1.3,2.6,2.4,1.92),
  deck(-7.4,6.2,2.6,2.6,1.92),
  deck(7.4,6.2,3.4,1.6,1.39),
  deck(-7.4,-8.4,3.4,1.6,1.39),
  deck(7.4,-8.4,2.6,2.6,1.92)
],[],[
  plate(.75,1.55,-4.2),plate(-4.6,3.05,-11,.52),plate(5.65,1.55,-6.4),
  plate(-8.5,1.6,-12.7,.64),plate(2.67,1.55,-13),plate(8.5,3.05,-13,.72)
]);
export const patrolX=[yardX+.75,yardX+6.6,yardX+7.6,yardX-1.6,yardX-2.5];
export const patrolZ=[-6.5,-8.7,-4,-3.1,-7.5];

const pad=RADIUS+.025;
function clear(x,z,tx,tz,fromY,toY,decks,obstacles) {
  const dx=tx-x,dz=tz-z;
  for(const s of decks) {
    const a=s.w/2+pad,near=s.front+pad,far=s.back-pad;
    // We can run off the current deck or climb the destination deck.
    const start=Math.abs(x-s.x)<=a && z>=far && z<=near;
    const end=Math.abs(tx-s.x)<=a && tz>=far && tz<=near;
    if((start && fromY>=s.frontY-.15) || (end && toY>=s.frontY-.15)) continue;
    if(start && (Math.abs(x-s.x)>a-.04 && (x-s.x)*dx>=0 || z>near-.04 && dz>=0 || z<far+.04 && dz<=0))continue;
    if(rayBox(x,0,z,dx,0,dz,s.x,0,(s.front+s.back)/2,2*a,1,near-far)<1) return false;
  }
  for(const p of obstacles) {
    // Use the vault only for a valid approach to the usable span.
    if(p.kind==='rail' && Math.abs(dz)>.75*Math.abs(dx) && (p.z-z)*(p.z-tz)<0 &&
      Math.abs(x+dx*(p.z-z)/dz-p.x)<p.w/2-.76)continue;
    const a=p.w/2+pad,b=p.d/2+pad;
    if(Math.abs(x-p.x)>a-.04 && (x-p.x)*dx>=0 || Math.abs(z-p.z)>b-.04 && (z-p.z)*dz>=0)continue;
    if(rayBox(x,0,z,dx,0,dz,p.x,0,p.z,2*a,1,2*b)<1)return false;
  }
  return true;
}

// Precompute shortest paths between visible obstacle corners. Only the
// two endpoints move during play. No grid search or allocation per tick.
export function createRoutePlanner(arena=duelArena) {
  const {decks:duelDecks,obstacles:barriers}=arena;
  const direct=(x,z,tx,tz,y,ty)=>clear(x,z,tx,tz,y,ty,duelDecks,barriers);
  const n=(barriers.length+duelDecks.length)*4;
  const x=new Float64Array(n),z=new Float64Array(n),dist=new Float64Array(n*n);
  const entry=new Float64Array(n),exit=new Float64Array(n);
  let count=0;
  function corners(cx,cz,width,depth){
    for(const a of [-1,1])for(const b of [-1,1]){
      x[count]=cx+a*(width/2+.76);
      z[count++]=cz+b*(depth/2+.76);
    }
  }
  for(const p of barriers) corners(p.x,p.z,p.w,p.d);
  for(const s of duelDecks) corners(s.x,(s.front+s.back)/2,s.w,s.front-s.back);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    dist[i*n+j]=direct(x[i],z[i],x[j],z[j],0,0)?Math.hypot(x[i]-x[j],z[i]-z[j]):Infinity;
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    dist[i*n+j]=Math.min(dist[i*n+j],dist[i*n+k]+dist[k*n+j]);
  const waypoint={x:0,z:0};
  return (px,pz,py,tx,tz,ty)=>{
    waypoint.x=tx;waypoint.z=tz;
    if(direct(px,pz,tx,tz,py,ty))return waypoint;
    for(let i=0;i<n;i++){
      const d=Math.hypot(x[i]-px,z[i]-pz);
      entry[i]=d>.35 && direct(px,pz,x[i],z[i],py,0) ? d : Infinity;
      exit[i]=direct(x[i],z[i],tx,tz,0,ty)?Math.hypot(x[i]-tx,z[i]-tz):Infinity;
    }
    let best=Infinity;
    for(let i=0;i<n;i++)if(entry[i]<best)for(let j=0;j<n;j++){
      const d=entry[i]+dist[i*n+j]+exit[j];
      if(d<best) {best=d;waypoint.x=x[i];waypoint.z=z[i];}
    }
    return waypoint;
  };
}

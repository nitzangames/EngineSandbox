import { carTypes, doorFit, glazingFit, PANEL, TYRE, GLASS, marksPerCar } from './cars.js';
import { ignite } from './carFire.js';
import { bankLift } from './carJumps.js';
import { rayBox } from './rayBox.js';

export { PANEL, TYRE, GLASS, marksPerCar } from './cars.js';

export function resetShots(d){
  d.flats.fill(0);d.brokenGlass.fill(0);d.markCount.fill(0);d.marks.fill(0);
  d.shardAge.fill(0);d.lastHit=d.rayCar=-1;d.hitTime=0;
}

// Clip a ray against the tread cylinder and its two sidewalls.
function tyre(x,y,z,dx,dy,dz,r,width){
  const a=dy*dy+dz*dz,b=y*dy+z*dz,c=y*y+z*z-r*r,h=b*b-a*c;
  if(h<0 || (a<1e-12 && c>0))return Infinity;
  const root=Math.sqrt(h);
  let lo=a<1e-12?0:Math.max(0,(-b-root)/a),hi=a<1e-12?Infinity:(-b+root)/a;
  if(Math.abs(dx)<1e-8)return Math.abs(x)<=width/2 && hi>=lo?lo:Infinity;
  const mid=-x/dx,half=width*.5/Math.abs(dx);
  lo=Math.max(lo,mid-half);hi=Math.min(hi,mid+half);
  return hi>=lo?lo:Infinity;
}

export const rimRadius=(spec)=>spec.radius*.69+.008;

// Only overwrite the scratch hit for a nearer intercept. This lets the
// second, muzzle-to-reticle sweep replace a shot blocked at the shoulder.
export function carRay(d,ox,oy,oz,dx,dy,dz,limit){
  d.rayCar=-1;
  for(const v of d.world.vehicles){
    if(v.kind!==0)continue;
    const i=v.id,spec=carTypes[v.body],fit=glazingFit[v.body];
    const cs=Math.cos(d.yaw[i]),sn=Math.sin(d.yaw[i]);
    const a=ox-d.x[i],b=oz-d.z[i],lx=a*cs-b*sn,ldx=dx*cs-dz*sn;
    const ly=oy-d.y[i]-bankLift(spec,d.bank[i]),c=Math.cos(d.bank[i]),s=Math.sin(d.bank[i]);
    const x=c*lx+s*ly,y=c*ly-s*lx,z=a*sn+b*cs;
    const u=c*ldx+s*dy,h=c*dy-s*ldx,w=dx*sn+dz*cs;
    if(rayBox(x,y,z,u,h,w,0,0,0,spec.width+.1,spec.roof,spec.length+.1)>=limit)continue;
    let t=rayBox(x,y,z,u,h,w,0,.16,0,spec.width-.06,spec.deck-.16,spec.length),zone=PANEL;
    // Recess the sill at a wheel opening. A shot into an exposed sidewall
    // must not be swallowed by the flat side of the walkable deck.
    for(let j=0;j<4;j++){
      const r=d.flats[i]&(1<<j)?rimRadius(spec):spec.radius;
      const hit=tyre(x-(j%2?1:-1)*spec.track/2,y-r,z-(j<2?-1:1)*spec.axle,u,h,w,r,spec.tyreWidth);
      if(hit<Infinity && hit<t+.14 && (zone===PANEL || hit<t)){t=hit;zone=TYRE+j;}
    }
    const roof=rayBox(x,y,z,u,h,w,0,spec.roof-.072,(fit.top0+fit.top1)/2,
      fit.width*2,.072,fit.top1-fit.top0);
    if(roof<t){t=roof;zone=PANEL;}
    // Each window is a sloped plane clipped to the tapering cabin.
    const height=spec.roof-.07-spec.deck;
    for(let face=0;face<4;face++){
      const side=face%2?1:-1,end=face>=2;
      const base=end?(side<0?fit.z0:fit.z1):side*fit.base;
      const top=end?(side<0?fit.top0:fit.top1):side*fit.width;
      const slope=(top-base)/height;
      const denom=(end?w:u)-h*slope;
      if(Math.abs(denom)<1e-8)continue;
      const dist=(base+(y-spec.deck)*slope-(end?z:x))/denom;
      if(dist<0 || dist>=t || dist>=limit)continue;
      const f=(y+dist*h-spec.deck)/height;
      if(f<0 || f>1)continue;
      const front=fit.z0+(fit.top0-fit.z0)*f,rear=fit.z1+(fit.top1-fit.z1)*f;
      const span=fit.base+(fit.width-fit.base)*f;
      const across=x+dist*u,along=z+dist*w;
      if(Math.abs(across)>span+.003 || along<front-.003 || along>rear+.003)continue;
      const pillar=front+(rear-front)*(doorFit[v.body].back-fit.z0)/(fit.z1-fit.z0);
      const pane=end?face+2:face+(along>pillar?2:0);
      const frame=f<.045 || f>.96 || (end?Math.abs(across)>span-.045:
        Math.min(along-front,rear-along,Math.abs(along-pillar))<.044);
      if(!frame && (d.brokenGlass[i]&(1<<pane)))continue;
      t=dist;zone=frame?PANEL:GLASS+pane;
    }
    if(t>=limit)continue;
    limit=t;d.rayCar=i;d.rayZone=zone;
    d.localX=x+t*u;d.localY=y+t*h;d.localZ=z+t*w;
  }
  return limit;
}

// Damage per bullet or pellet. A round through the engine bay costs more.
const damage=[0,.092,.057,.028,1,.036];
export function shootCar(d,weapon,x,y,z){
  const i=d.rayCar,v=d.world.vehicles[i];
  if(v.kind!==0 || d.wreck[i])return;
  const zone=d.rayZone,spec=carTypes[v.body];
  const a=d.localX,b=d.localY,c=d.localZ;
  let amount=damage[weapon];
  if(zone>=GLASS){
    const pane=zone-GLASS,j=6*i+pane;
    d.brokenGlass[i]|=1<<pane;
    d.shardX[j]=x;d.shardY[j]=y;d.shardZ[j]=z;d.shardAge[j]=1e-5;
    amount*=.32;
  }else if(zone>=TYRE){
    d.flats[i]|=1<<(zone-TYRE);
    amount*=.35;
  }else{
    const j=(i*marksPerCar+d.markCount[i]++%marksPerCar)*4;
    d.marks[j]=a;d.marks[j+1]=b;d.marks[j+2]=c;
    d.marks[j+3]=Math.abs(c)>spec.length/2-.01?3:Math.abs(a)>spec.width/2-.04?1:2;
    if(c<spec.cabinStart && b<spec.deck+.08)amount*=1.65;
  }
  d.lastHit=i;d.hitZone=zone;d.hitTime=1.3;
  d.damage[i]=Math.min(1,d.damage[i]+amount);
  if(d.damage[i]>=1)ignite(d,i);
}

// Measure from the closest part of each body at detonation, so a rocket
// striking a long bumper has the same effect as one hitting a door.
export function rocketCars(d,x,y,z){
  for(const v of d.world.vehicles){
    const i=v.id;
    if(v.kind!==0 || d.wreck[i])continue;
    const spec=carTypes[v.body],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
    const dx=x-d.x[i],dz=z-d.z[i];
    const distance=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-spec.width/2),
      Math.max(0,Math.abs(dx*s+dz*c)-spec.length/2),Math.max(0,Math.abs(y-d.y[i]-spec.roof*.5)-spec.roof*.5));
    if(distance>=3.25)continue;
    d.damage[i]=Math.min(1,d.damage[i]+1.25*(1-distance/3.25));
    if(d.damage[i]>=1)ignite(d,i);
    if(distance<.1){d.lastHit=i;d.hitZone=PANEL;d.hitTime=1.3;}
  }
}

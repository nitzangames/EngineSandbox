import { angle,clamp } from '../balance.js';
import { carTypes } from '../cars.js';
import { allocateTraffic, starts, townCars, roads, signals } from './cityData.js';
export { townCars, roads, signals } from './cityData.js';

export function go(tick,horizontal){
  const phase=tick%1200;
  return horizontal?phase<470:phase>=600 && phase<1070;
}

export function createTraffic(capacity){
  const t=allocateTraffic(capacity);
  resetTraffic(t);
  return t;
}
export function resetTraffic(t){
  t.tick=0;t.route.set(starts,1);t.gas.fill(0);t.steer.fill(0);t.brake.fill(0);t.stops.fill(0);t.turn.fill(0);
}

export function planTraffic(t,d,w,onFoot,p,squad){
  t.tick++;
  for(let i=1;i<t.end;i++){
    const spec=carTypes[townCars[i].body],road=roads[i<=4?0:1],n=road.length;
    const x=d.x[i],z=d.z[i],fx=-Math.sin(d.yaw[i]),fz=-Math.cos(d.yaw[i]);
    let best=Infinity,index=t.route[i];
    for(let j=-6;j<=8;j++){
      const k=(t.route[i]+j+n)%n,q=road[k],dist=(x-q.x)**2+(z-q.z)**2;
      if(dist<best){best=dist;index=k;}
    }
    t.route[i]=index;
    const target=road[(index+6)%n],dx=target.x-x,dz=target.z-z;
    // Pure pursuit, including the lag of the front tyres at speed.
    const err=angle(Math.atan2(-dx,-dz)-d.yaw[i]);
    const wheel=Math.atan2(4*spec.axle*Math.sin(err),Math.hypot(dx,dz));
    const lock=spec.steer/(1+.0045*d.speed[i]**2);
    t.steer[i]=clamp(-wheel/lock,-1,1);
    const cruise=Math.abs(err)>.14?5.7:8.4;
    let gap=Infinity,reason=0;
    for(const s of signals){
      if(s.horizontal!==(i<=4) || go(t.tick,s.horizontal))continue;
      const along=s.dir*(s.horizontal?s.x-x:s.z-z),cross=s.horizontal?z-s.z:x-s.x;
      // A vehicle already over the line must clear the box.
      if(Math.abs(cross)<2 && along>5.7 && along-6.4<gap){gap=along-6.4;reason=1;}
    }
    for(let j=0;j<d.x.length;j++)if(j!==i){
      const rx=d.x[j]-x,rz=d.z[j]-z,ahead=rx*fx+rz*fz;
      const width=Math.abs(rx*fz-rz*fx);
      if(ahead>0 && width<2.42 && ahead-5.4<gap){gap=ahead-5.4;reason=2;}
    }
    const crowd=p?.x.length??0;
    for(let j=onFoot?-1:0;j<crowd+(squad?.actors.length??0);j++){
      const other=j<0?w:j>=crowd?squad.actors[j-crowd]:undefined;
      if(other && other.groundY+other.y>1.8 || j>=crowd && !squad.health[j-crowd])continue;
      const rx=(other?other.x:p.x[j])-x,rz=(other?other.z:p.z[j])-z;
      const ahead=rx*fx+rz*fz;
      if(ahead>0 && Math.abs(rx*fz-rz*fx)<1.85 && ahead-3.65<gap){gap=ahead-3.65;reason=3;}
    }
    const desired=Math.min(cruise,Math.sqrt(10*Math.max(0,gap)));
    t.stops[i]=desired<cruise?reason:0;
    t.brake[i]=Number(d.speed[i]>desired+.4 || desired<.25);
    t.gas[i]=clamp((desired-d.speed[i])*.48+(.74+.24*d.speed[i])/spec.acceleration,0,1);
  }
}

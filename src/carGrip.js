import { carTypes, trailCapacity } from './cars.js';

export { trailCapacity } from './cars.js';

export function resetGrip(d){
  d.handbrake.fill(0);d.slip.fill(0);d.prevSlip.fill(0);
  d.wheelSlide.fill(0);d.prevWheelSlide.fill(0);d.trails=d.clock=0;
}

export function flatCount(bits){
  return (bits&1)+((bits>>1)&1)+((bits>>2)&1)+(bits>>3);
}

// Rear lock lets the axle swing around the front tyres. Feed the angular
// response through spin so the body keeps rotating briefly after release.
export function slideTurn(d,i,steer,dt){
  const speed=d.speed[i],lock=!!d.handbrake[i];
  if(lock){
    const yaw=-1.65*steer*Math.max(-1,Math.min(1,speed/11));
    d.spin[i]+=(yaw-d.spin[i])*(1-Math.exp(-6*dt));
  }
  const bits=d.flats[i];
  const bias=(bits&1)+.52*((bits>>2)&1)-((bits>>1)&1)-.52*(bits>>3);
  return bias*speed*.011;
}

export function wheelTraces(d,dt){
  d.clock+=dt;
  for(const v of d.world.vehicles){
    if(v.kind!==0)continue;
    const i=v.id,spec=carTypes[v.body];
    const c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
    const lateral=d.vx[i]*c-d.vz[i]*s;
    const speed=Math.hypot(d.vx[i],d.vz[i]);
    d.prevSlip[i]=d.slip[i];
    d.slip[i]=!d.airborne[i] && !d.inverted[i] && speed>3 ? Math.min(1,Math.abs(lateral)/speed):0;
    d.prevWheelSlide[i]=d.wheelSlide[i];
    if(d.handbrake[i])d.wheelSlide[i]+=d.travel[i]-d.prevTravel[i];
    if(d.y[i]>.025 || d.airborne[i] || d.ramp[i] || d.inverted[i] || speed<2)continue;
    const drift=d.handbrake[i] || (speed>6 && Math.abs(lateral)>3.4);
    if(!drift && !d.flats[i])continue;
    const pc=Math.cos(d.prevYaw[i]),ps=Math.sin(d.prevYaw[i]);
    for(let j=0;j<4;j++){
      const flat=d.flats[i]&(1<<j);
      if(!flat && !(drift && j>=2))continue;
      const x=(j%2?1:-1)*spec.track*.5,z=(j<2?-1:1)*spec.axle;
      const k=d.trails++%trailCapacity;
      d.skidStartX[k]=d.px[i]+pc*x+ps*z;d.skidStartZ[k]=d.pz[i]-ps*x+pc*z;
      d.skidEndX[k]=d.x[i]+c*x+s*z;d.skidEndZ[k]=d.z[i]-s*x+c*z;
      d.skidTime[k]=d.clock;d.rim[k]=flat?1:0;
    }
  }
}

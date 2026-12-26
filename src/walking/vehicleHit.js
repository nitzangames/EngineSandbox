import { carTypes } from '../cars.js';
import { overlapsVehicle } from '../carMotion.js';
import { STEP,createWalker } from './controller.js';
import { groundAt } from './ground.js';
import { RADIUS } from './course.js';
import { SETTLED,strike } from './reaction.js';

// One player. Keep the incoming momentum separate from walking velocity.
// Limbs are damped angular springs. The bumper impulse flings them out
// and contact with the ground gives them a second, smaller kick.
export function createVehicleHit(){
  let time=0,cooldown=0,vx=0,vz=0,vy=0,force=0;
  let ribs=0,arm=0,leg=0;
  const source={x:0,z:0},neutral=createWalker();
  function reset(){
    time=cooldown=vx=vz=vy=force=ribs=arm=leg=0;
  }
  function contact(d,w,a){
    cooldown=Math.max(0,cooldown-STEP);
    let damage=0;
    for(const v of d.world.vehicles){
      if(v.kind!==0)continue;
      const i=v.id,spec=carTypes[v.body];
      if(!d.vx[i] && !d.vz[i] && !d.spin[i])continue;
      const bottom=w.groundY+w.y+a.current.lift;
      if(bottom>=d.y[i]+spec.roof-.035 || bottom+1.65<d.y[i])continue;
      const c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]),dx=w.x-d.x[i],dz=w.z-d.z[i];
      const x=c*dx-s*dz,z=s*dx+c*dz;
      const rx=spec.width/2+RADIUS-Math.abs(x),rz=spec.length/2+RADIUS-Math.abs(z);
      if(rx<=0 || rz<=0)continue;
      const side=rx<rz,sign=Math.sign(side?x:z)||1;
      const nx=sign*(side?c:s),nz=sign*(side?-s:c);
      const speed=(d.vx[i]+dz*d.spin[i])*nx+(d.vz[i]-dx*d.spin[i])*nz;
      if(speed<=0)continue;
      w.x+=nx*(Math.min(rx,rz)+.001);w.z+=nz*(Math.min(rx,rz)+.001);
      if(cooldown || time || speed<1.8)continue;
      cooldown=.55;
      damage=Math.min(100,Math.round((speed-1)*4.7));
      source.x=w.x-nx;source.z=w.z-nz;
      strike(a,w,source,damage,i);
      if(speed<4.4)continue;
      const r=a.current,feet=w.groundY+w.y,px=w.x,pz=w.z;
      const camera=w.cameraSprint,climb=w.forwardMantle,combat=w.combatMoves,clear=w.bodyClearance;
      const yaw=w.yaw,adventure=w.adventureMoves;
      Object.assign(w,neutral);
      w.adventureMoves=adventure;
      w.cameraSprint=camera;w.forwardMantle=climb;w.combatMoves=combat;w.bodyClearance=clear;
      w.x=px;w.z=pz;w.groundY=0;w.yaw=yaw;
      r.lift=feet;r.heading=Math.atan2(-nx,-nz)-yaw;
      r.heading=Math.atan2(Math.sin(r.heading),Math.cos(r.heading));
      r.retreat=.2;
      force=Math.min(1,speed/16);
      time=STEP;
      const across=dz*nx-dx*nz;
      const lateral=Math.abs(across)<.04?-1:Math.sign(across);
      vx=nx*speed*.82-nz*lateral*force*6.3;
      vz=nz*speed*.82+nx*lateral*force*6.3;
      vy=1.3+force*3.3;
      ribs=force*6;arm=-force*12;leg=force*9;
      d.vx[i]*=.74;d.vz[i]*=.74;d.speed[i]*=.74;
      d.pitchRate[i]-=force*.65;
    }
    return damage;
  }
  function fall(w,a,d,park,surfaces,fatal){
    const r=a.current;
    const x=w.x+vx*STEP,z=w.z+vz*STEP;
    const feet=w.groundY+r.lift,support=groundAt(x,z,surfaces);
    if(support<=feet+.2 && !overlapsVehicle(d,-1,x,feet,z,1,0,.34,.34,1.2) && !park.blocks(x,z,.34)){
      w.x=x;w.z=z;w.groundY=support;
      r.lift=Math.max(0,feet-support);
    }
    vy-=15*STEP;r.lift+=vy*STEP;
    if(r.lift<0){
      if(vy<-1.6){
        ribs+=vy*1.1;arm-=vy*1.4;leg+=vy*1.7;
        vy*=-.16;
      }else vy=0;
      r.lift=0;
    }
    const friction=Math.exp(-(r.lift?.7:6.5)*STEP);
    vx*=friction;vz*=friction;
    ribs-=(85*r.tilt+9*ribs)*STEP;r.tilt+=ribs*STEP;
    arm-=(66*r.fling+6*arm)*STEP;r.fling+=arm*STEP;
    leg-=(94*r.kick+7*leg)*STEP;r.kick+=leg*STEP;
    const rise=1.25+force*.54;
    r.fall=Math.min(SETTLED,time*(1.15+.32*force));
    if(!fatal && time>rise)r.fall=Math.max(0,SETTLED-(time-rise)*1.35);
    r.rising=!fatal && time>rise ? 1 : 0;
    time+=STEP;
    if(!r.fall){
      reset();r.heading=r.retreat=r.fling=r.kick=r.tilt=r.lift=r.rising=0;
    }
  }
  return {reset,contact,fall,get down(){return time>0;}};
}

import { createTraffic, resetTraffic } from './traffic.js';
import { resetGrip, wheelTraces } from '../carGrip.js';
import { createMotorPark, parkCars } from './motorPark.js';
import { createVehicleHit } from './vehicleHit.js';
import { cars, carTypes, doorFit, doorSwing, doorTicks, driverSide, seatTicks } from '../cars.js';
import { driveFleet, overlapsVehicle } from '../carMotion.js';
import { vehicleColumns } from '../vehicleData.js';
import { resetShots } from '../carShots.js';
import { carDisabled, stepFires } from '../carFire.js';
import { beginFall, clearImpact, createImpact, SETTLED, stepImpact, strike } from './reaction.js';
import { jumpRamps, resetJump } from '../carJumps.js';
import { carLandings, projectCars } from '../carSurfaces.js';
import { STEP, stepWalker } from './controller.js';
import { VAULT_END } from './vault.js';
import { STANDING_HEIGHT } from './course.js';
import { QUICK_ROLL, ROLL_DRAG, SHOULDER } from './traversal.js';

// The centre bay is a straight sprint approach. The two diagonal bays
// leave an open run-out from each door and a clear line onto the oval.
export const practiceCars = [
  {...cars.sprint,id:0,x:0,z:-4.3,yaw:-1.85},
  {...cars.trail,id:1,x:3.55,z:-9,yaw:-2.14},
  {...cars.gt,id:2,x:-3.65,z:-9,yaw:2.14}
];
// A straight run into the SUV, with the GT across its path for a second hit.
export const impactCars = [
  {...practiceCars[0],yaw:-Math.PI/2},
  {...practiceCars[1],x:21,z:-4.3,yaw:-Math.PI/2},
  {...practiceCars[2],x:25.3,z:-6.1,yaw:-.18}
];
export const jumpCars = [
  {...practiceCars[0],yaw:0},
  {...practiceCars[1],x:jumpRamps[0].x,z:-4.3,yaw:0},
  {...practiceCars[2],x:jumpRamps[2].x,z:-4.3,yaw:0}
];
// The white stripe passes under the centreline. Leave the right side
// clear for the inverted driver's door and a run away from the blast.
export const rolloverCars=[
  {...jumpCars[0],x:jumpRamps[1].x+jumpRamps[1].w/2},
  {...jumpCars[1],x:.95,z:-96.1,yaw:.05},
  {...jumpCars[2],x:-4,z:-98,yaw:-.37}
];
export const testLoop = {halfStraight:55,radius:27,centreZ:-22,width:10};
export { seatTicks };
export const handleGap=.52;
export const rolloutTicks=24, releaseGap=.81, releaseZ=.34;
const closeTicks=17, tuckTime=.065;

export const rightTicks=75;
export function createCarPractice(spawns=practiceCars,block){
  const course=createMotorPark(spawns===parkCars,block?.buildings);
  const knock=createVehicleHit();
  let rightCar=-1,hold=0;

  const traffic=block?createTraffic(spawns.length):undefined;
  const d=vehicleColumns(spawns.length,{vehicles:spawns,ramps:block?undefined:jumpRamps,traffic});
  const decks=carLandings(spawns);
  const surfaces=block?.surfaces??Object.assign([...jumpRamps],{requireIntent:true});
  const staticCount=surfaces.length;
  function project(exclude=-1){
    projectCars(d,decks,surfaces,staticCount,undefined,exclude);
  }
  const input={forward:0,steer:0,down:false};
  const preview=vehicleColumns(spawns.length,{...d.world,traffic:undefined});
  const impact=createImpact(),source={x:0,z:0};
  let health=100,closingSide=driverSide;
  let closing=-1,closeFrame=0;
  let releaseVX=0,releaseVZ=0,releaseAngle=0;
  let stage='foot',target=-1,side=1,frame=0,previous=0,notice='',noticeTime=0;
  const pathX=new Float64Array(3),pathZ=new Float64Array(3);
  let count=0,point=0,timeout=0,coasting=false;
  function snapshot(i){
    d.px[i]=d.x[i];d.py[i]=d.y[i];d.pz[i]=d.z[i];d.prevYaw[i]=d.yaw[i];
    d.prevGrade[i]=d.grade[i];d.prevCompression[i]=d.compression[i];
    d.prevBank[i]=d.bank[i];
    d.prevPitch[i]=d.pitch[i];d.prevRoll[i]=d.roll[i];
    d.prevTravel[i]=d.travel[i];d.prevSteer[i]=d.steer[i];
  }
  function park(i){
    d.speed[i]=d.vx[i]=d.vz[i]=d.spin[i]=d.steer[i]=d.braking[i]=0;
    d.pitch[i]=d.roll[i]=d.pitchRate[i]=d.rollRate[i]=0;
    d.y[i]=d.bank[i]=d.bankRate[i]=d.compression[i]=d.springSpeed[i]=0;
    snapshot(i);
  }
  function reset(){
    health=100;clearImpact(impact);closingSide=driverSide;
    coasting=false;target=-1;stage='foot';notice='';noticeTime=frame=previous=0;
    closing=-1;closeFrame=0;
    if(traffic)resetTraffic(traffic);
    course.reset();knock.reset();rightCar=-1;hold=0;
    resetGrip(d);resetShots(d);
    d.damage.fill(0);d.crush.fill(0);d.damageRevision.fill(0);
    for(const v of spawns){
      const i=v.id;
      d.x[i]=v.x;d.z[i]=v.z;d.yaw[i]=v.yaw;
      d.travel[i]=0;
      resetJump(d,i);
      park(i);
    }
    project();
  }
  function nearest(w){
    if(!health || knock.down || w.action || w.impact===SHOULDER || w.y || w.groundY>.01 || w.vaultTime<VAULT_END || w.slideRemaining)return -1;
    let best=-1,reach=4.8;
    for(const v of spawns){
      if((traffic && v.id>0 && v.id<traffic.end) || carDisabled(d,v.id) || d.vx[v.id] || d.vz[v.id] || d.spin[v.id] || d.airborne[v.id] || d.ramp[v.id] || Math.abs(d.bank[v.id])>.1)continue;
      const dist=Math.hypot(w.x-d.x[v.id],w.z-d.z[v.id]);
      if(dist<reach){best=v.id;reach=dist;}
    }
    return best;
  }
  function warn(text){
    notice=text;noticeTime=1.4;return false;
  }
  // Sample oriented panels through the whole sweep, including the space
  // for the player's step back as the latch passes the hip.
  function clear(i,s,fleet=d){
    if(fleet.airborne[i] || fleet.ramp[i] || (!fleet.inverted[i] && Math.abs(fleet.bank[i])>.1))return false;
    const c=Math.cos(fleet.yaw[i]),a=Math.sin(fleet.yaw[i]);
    const body=spawns[i].body,fit=doorFit[body],half=(fit.back-fit.front)/2;
    const x=s*(carTypes[body].width/2+handleGap),z=fit.back+.11;
    if(nearRamp(fleet.x[i]+c*x+a*z,fleet.z[i]-a*x+c*z,1.25))return false;
    if(overlapsVehicle(fleet,i,fleet.x[i]+c*x+a*z,0,fleet.z[i]-a*x+c*z,c,a,.39,.56,STANDING_HEIGHT))return false;
    for(let k=0;k<=12;k++){
      const yaw=fleet.yaw[i]+s*doorSwing*k/12,sn=Math.sin(yaw),cs=Math.cos(yaw);
      const cx=fleet.x[i]+c*s*fit.x+a*fit.front+sn*half;
      const cz=fleet.z[i]-a*s*fit.x+c*fit.front+cs*half;
      if(overlapsVehicle(fleet,i,cx,fit.sill,cz,cs,sn,.15,half+.04,carTypes[body].roof-fit.sill))return false;
    }
    return true;
  }
  function nearRamp(x,z,margin){
    if(course.blocks(x,z,margin))return true;
    if(block)return false;
    for(const p of jumpRamps)if(Math.abs(x-p.x)<p.w/2+margin && z>p.back-margin && z<p.front+margin)return true;
    return false;
  }
  function mark(x,z){
    const c=Math.cos(d.yaw[target]),a=Math.sin(d.yaw[target]);
    pathX[count]=d.x[target]+c*x+a*z;
    pathZ[count++]=d.z[target]-a*x+c*z;
  }
  function route(w,u,v){
    const body=spawns[target].body,fit=doorFit[body],spec=carTypes[body];
    const lateral=spec.width/2+handleGap;
    point=count=0;
    // Round a bumper when approaching end-on or going to the far side.
    if(side*u<spec.width/2+.29){
      const end=(v<0?-1:1)*(spec.length/2+.64);
      if(side*u<0 && Math.abs(v)<spec.length/2+.34)mark(-side*lateral,end);
      mark(side*lateral,end);
    }
    mark(side*lateral,fit.back-.06);
    let x=w.x,z=w.z;
    timeout=.9;
    for(let k=0;k<count;k++){
      const dx=pathX[k]-x,dz=pathZ[k]-z,dist=Math.hypot(dx,dz);
      const steps=Math.max(1,Math.ceil(dist/.16));
      for(let n=1;n<=steps;n++){
        if(course.blocks(x+dx*n/steps,z+dz*n/steps,.37) || overlapsVehicle(d,target,x+dx*n/steps,0,z+dz*n/steps,1,0,.31,.31,STANDING_HEIGHT))return false;
      }
      x=pathX[k];z=pathZ[k];timeout+=dist/1.85;
    }
    return true;
  }
  function moving(i){
    return Math.abs(d.speed[i])>2 || d.vx[i]**2+d.vz[i]**2>4;
  }
  // Driving input is released on the first tick. Preview the same unpowered
  // fleet, including secondary impacts, before committing to the open door.
  function canRoll(i,exitSide){
    if(!clear(i,exitSide))return false;
    const f=preview;
    f.x.set(d.x);f.y.set(d.y);f.z.set(d.z);f.yaw.set(d.yaw);
    f.vx.set(d.vx);f.vz.set(d.vz);f.spin.set(d.spin);
    f.ramp.set(d.ramp);f.grade.set(d.grade);f.vy.set(d.vy);f.airborne.set(d.airborne);
    f.airTime.set(d.airTime);f.flightTime.set(d.flightTime);
    f.inverted.set(d.inverted);f.fuse.set(d.fuse);f.wreck.set(d.wreck);
    f.bank.set(d.bank);f.bankRate.set(d.bankRate);f.takeoffPitchRate.set(d.takeoffPitchRate);
    for(let n=0;n<rolloutTicks;n++){
      driveFleet(f,-1,input,STEP);
      if(!clear(i,exitSide,f) || Math.abs(f.spin[i])>.65)return false;
    }
    const c=Math.cos(f.yaw[i]),s=Math.sin(f.yaw[i]);
    const offset=exitSide*(carTypes[spawns[i].body].width/2+releaseGap);
    let x=f.x[i]+c*offset+s*releaseZ,z=f.z[i]-s*offset+c*releaseZ;
    // Push away from the sill. Keep the sign of travel in reverse and
    // cap the longitudinal component at a speed the roll can absorb.
    const along=Math.max(-5.6,Math.min(5.6,f.speed[i]));
    const out=exitSide*3.9;
    const vx=c*out-s*along,vz=-s*out-c*along;
    let drag=1;
    for(let n=0;n*STEP<QUICK_ROLL-tuckTime;n++){
      if(nearRamp(x,z,.46) || overlapsVehicle(f,-1,x,0,z,c,s,.46,.46,STANDING_HEIGHT))return false;
      if(n<closeTicks && !clear(i,exitSide,f))return false;
      driveFleet(f,-1,input,STEP);
      drag*=Math.exp(-ROLL_DRAG*STEP);
      x+=vx*drag*STEP;z+=vz*drag*STEP;
    }
    releaseVX=vx;releaseVZ=vz;
    releaseAngle=Math.atan2(-out,along);
    return true;
  }
  function recoverable(w){
    if(stage!=='foot' || !health || knock.down || w.action || w.impact || w.y || w.groundY>.05 || w.slide)return -1;
    let best=-1,distance=2.1;
    for(const v of spawns){
      const i=v.id;
      if(!d.inverted[i] || d.fuse[i] || d.wreck[i] || moving(i) || Math.abs(d.spin[i])>.2)continue;
      const dx=w.x-d.x[i],dz=w.z-d.z[i],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
      const spec=carTypes[v.body];
      const gap=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-spec.width/2),Math.max(0,Math.abs(dx*s+dz*c)-spec.length/2));
      if(gap<distance){best=i;distance=gap;}
    }
    return best;
  }
  function right(w,held){
    const i=held?recoverable(w):-1;
    if(i<0 || rightCar!==i)hold=0;
    rightCar=i;
    if(i<0)return;
    const spec=carTypes[spawns[i].body],c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
    const radius=Math.hypot(spec.width,spec.roof)/2;
    if(overlapsVehicle(d,i,d.x[i],0,d.z[i],c,s,radius,spec.length/2,spec.roof) ||
      course.blockedRoll(d.x[i],d.z[i],c,s,radius,spec.length/2)){
      hold=0;warn('No room to flip');return;
    }
    if(++hold<rightTicks)return;
    // Reuse the landing spring and contact envelope, retaining all damage.
    d.bankRate[i]=-d.inverted[i]*5.5;
    d.inverted[i]=0;d.landed[i]=0;coasting=true;hold=0;rightCar=-1;
    warn('Back on wheels');
  }
  function sendCar(){
    if(stage!=='foot' || !health || knock.down || !course.send(d))return false;
    coasting=true;
    warn('SUV approaching from the right');
    return true;
  }
  function interact(w){
    if(!health || knock.down || recoverable(w)>=0)return false;
    if(stage==='foot'){
      target=nearest(w);
      if(target<0)return false;
      const c=Math.cos(d.yaw[target]),a=Math.sin(d.yaw[target]);
      const x=w.x-d.x[target],z=w.z-d.z[target],u=c*x-a*z,v=a*x+c*z;
      side=u>=0?1:-1;
      for(let n=0;n<2;n++){
        if(clear(target,side) && route(w,u,v)){
          notice='';stage='approach';return true;
        }
        side=-side;
      }
      target=-1;return warn('Move closer to a clear door');
    }
    if(stage!=='drive')return false;
    const i=target;
    if(d.airborne[i] || d.ramp[i])return warn('Return to flat ground to exit');
    if(carDisabled(d,i)){
      const first=d.inverted[i]?-driverSide:driverSide;
      if(canRoll(i,first))side=first;
      else if(canRoll(i,-first))side=-first;
      else return warn('Both escape paths blocked');
      coasting=true;frame=previous=0;
      notice='';stage='rollout';return true;
    }
    if(Math.abs(d.bank[i])>.1)return warn('Wait for the car to settle');
    if(Math.abs(d.spin[i])>.4)return warn('Wait for the spin to settle');
    if(moving(i)){
      if(!canRoll(i,driverSide))return warn('No room to roll out on the driver side');
      d.steer[i]=d.braking[i]=0;
      side=driverSide;coasting=true;frame=previous=0;
      notice='';stage='rollout';return true;
    }
    if(clear(i,driverSide))side=driverSide;
    else if(clear(i,-driverSide))side=-driverSide;
    else return warn('Both doors blocked');
    frame=previous=doorTicks(side);
    park(i);
    notice='';stage='exit';return true;
  }
  function approach(w){
    const dx=pathX[point]-w.x,dz=pathZ[point]-w.z,r=Math.hypot(dx,dz);
    const last=point===count-1,face=d.yaw[target]-side*Math.PI/2;
    const speed=1/Math.max(r,last?.36:.08);
    stepWalker(w,dx*speed,dz*speed,STEP,'jog',false,
      last && r<.55?face:Math.atan2(dx,dz),false,course.parts,surfaces);
    if(!last && r<.21){point++;return;}
    if(last && r<.065 && Math.cos(w.yaw-face)>.985){
      w.x=pathX[point];w.z=pathZ[point];w.yaw=face;
      w.vx=w.vz=w.speed=0;
      stage='enter';frame=previous=0;
      project(target);
    }else if((timeout-=STEP)<=0){
      stage='foot';target=-1;warn('Move closer to the door');
    }
  }
  function tick(w,forward=0,steer=0,brake=false,handbrake=false,holding=false,away=false){
    if(noticeTime>0 && (noticeTime-=STEP)<=0)notice='';
    if(closing>=0 && ++closeFrame>=closeTicks)closing=-1;
    d.hitTime=Math.max(0,d.hitTime-STEP);
    for(let k=0;k<d.shardAge.length;k++)if(d.shardAge[k] && (d.shardAge[k]+=STEP)>.85)d.shardAge[k]=0;
    previous=frame;
    for(const v of spawns)snapshot(v.id);
    if(!away)right(w,holding);
    if(stage==='drive'||coasting||traffic){
      input.forward=Math.max(-1,Math.min(1,forward));
      input.steer=Math.max(-1,Math.min(1,steer));
      input.down=brake;input.handbrake=handbrake;
      const driver=stage==='drive' && health?target:-1;
      coasting=driveFleet(d,driver,input,STEP);
    }
    course.tick(d,STEP);
    wheelTraces(d,STEP);
    project(stage==='foot'||stage==='approach'?-1:target);
    const seated=target>=0 && stage!=='approach';
    stepImpact(impact);
    if(!away && !seated && health){
      const loss=knock.contact(d,w,impact);
      if(loss){
        health=Math.max(0,health-loss);target=-1;stage='foot';
        warn('Vehicle hit  ·  −'+loss+' HP');
      }
    }
    const x=seated?d.x[target]:w.x,z=seated?d.z[target]:w.z;
    const hit=stepFires(d,STEP,away?Infinity:x,(seated?d.y[target]:w.groundY+w.y)+.85,z);
    for(const v of spawns)if(d.wreck[v.id] && !d.blastAge[v.id]){
      source.x=d.blastX[v.id];source.z=d.blastZ[v.id];coasting=true;
    }
    if(away)return;
    if(hit && health){
      health=Math.max(0,health-hit);
      strike(impact,w,source,hit,0);
      if(!health && seated){stage='drive';frame=previous=seatTicks;}
    }
    if(knock.down){
      knock.fall(w,impact,d,course,surfaces,!health);
      return;
    }
    if(!health){
      if(!seated){
        const r=impact.current;
        if(!r.fall){
          stepWalker(w,0,0,STEP,'walk',false,w.yaw,false,course.parts,surfaces);
          if(w.y || w.action || w.vaultTime<VAULT_END || w.slide)return;
          beginFall(r,w,course.parts,surfaces);
        }
        r.fall=Math.min(SETTLED,r.fall+STEP);
      }
      return;
    }
    if(stage==='approach' && carDisabled(d,target)){
      target=-1;stage='foot';return;
    }
    if(stage==='foot')return;
    if(stage==='approach'){approach(w);return;}
    if(stage==='enter'){
      if(++frame===doorTicks(side)){
        // Both clips finish in the same driving pose. Drop the entry door.
        side=driverSide;previous=frame=seatTicks;stage='drive';
      }
      return;
    }
    if(stage==='rollout'){
      if(++frame===rolloutTicks){
        const body=spawns[target].body;
        count=0;mark(side*(carTypes[body].width/2+releaseGap),releaseZ);
        w.x=pathX[0];w.z=pathZ[0];
        w.vx=releaseVX;w.vz=releaseVZ;w.yaw=Math.atan2(w.vx,w.vz);
        w.impactSpeed=w.speed=Math.hypot(w.vx,w.vz);
        w.impact=SHOULDER;w.impactTime=tuckTime;w.impactDuration=QUICK_ROLL;
        w.rollDirection=1;
        closingSide=d.inverted[target]?-side:side;
        closing=target;closeFrame=0;
        stage='foot';target=-1;previous=frame=0;
        project();
      }
      return;
    }
    if(stage==='exit'){
      if(--frame===0){
        const body=spawns[target].body;
        count=0;mark(side*(carTypes[body].width/2+handleGap),doorFit[body].back-.06);
        w.x=pathX[0];w.z=pathZ[0];w.yaw=d.yaw[target]-side*Math.PI/2;
        stage='foot';target=-1;
        project();
      }
      return;
    }
  }
  reset();
  return {d,spawns,traffic,surfaces,course,reset,nearest,interact,tick,impact,recoverable,sendCar,
    get righting(){return hold/rightTicks;},get down(){return knock.down;},
    injure(amount){health=Math.max(0,health-amount);},get health(){return health;},get closingSide(){return closingSide;},
    get vehicle(){return stage==='drive'||stage==='exit'||stage==='rollout'?target:-1;},
    get moving(){return stage==='drive' && moving(target);},
    get closing(){return closing;},
    get releaseAngle(){return releaseAngle;},
    closeProgress:(alpha)=>(closeFrame+alpha)/closeTicks,
    get stage(){return stage;},get target(){return target;},get side(){return side;},
    progress:(alpha)=>(previous+(frame-previous)*alpha)/(stage==='rollout'?rolloutTicks:doorTicks(side)),
    get notice(){return notice;}};
}

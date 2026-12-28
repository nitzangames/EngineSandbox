import { groundAt } from './ground.js';
import { JUMP_END, JUMP_LAND, VAULT_END } from './walkerData.js';
import { HANG, SWING, launch, hangAt } from './traversal.js';
import { HANG_HEIGHT } from './ledgeJump.js';
import { standingOn, attachedTo, carryDeck } from './movingDeck.js';
import { HOIST, BEAM, WHEEL, RUNG, STROKE, ARC, WHEEL_RATE, PADDLES, WHEEL_STOP, STRIPE } from './tideData.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const pistonY=(t,i)=>t.level+.62*Math.sin(2.26*t.time+i*Math.PI);
function setHeight(p,y){
  p.frontY=p.backY=p.travelFront=p.travelBack=y;
}
function tilt(t,p,a){
  const dz=.5*t.span*Math.cos(a),dy=.5*t.span*Math.sin(a);
  p.front=p.centerZ+dz;p.back=p.centerZ-dz;
  p.frontY=p.travelFront=p.pivotY-dy;
  p.backY=p.travelBack=p.pivotY+dy;
}
export function resetTide(t){
  t.time=t.prevTime=t.route=0;
  t.rider=-1;
  t.rate.fill(0);t.angle.fill(0);t.previous.fill(0);
  for(let i=0;i<2;i++){
    setHeight(t.pistons[i],t.oldHeight[i]=t.height[i]=pistonY(t,i));
    tilt(t,t.planks[i],0);
  }
}

// The grip is the cross shaft at the outer edge of each pair of paddles.
// A positive angle carries the near side up and over the wheel.
export const paddleAngle=(time,i)=>time*WHEEL_RATE+i*ARC;
// From the balcony, ride the descending side under the axle. Push off
// on the first part of the rise, while the dock is still within reach.
export const wheelReady=(a,dir=-1)=>dir>0 ? Math.cos(a)>.88 && Math.sin(a)>0 :
  Math.sin(a)>.62 && Math.cos(a)<-.12;
const wheelY=(q,a)=>q.y+q.r*Math.sin(a);
const wheelZ=(q,a)=>q.z+q.r*Math.cos(a);

function wheelRoom(t,w,dir){
  return dir>0 ? (t.exit.front-WHEEL_STOP)-w.z : w.z-(t.dock.back+WHEEL_STOP);
}

export function atWheelStop(t,w,dir=-1){
  return wheelRoom(t,w,dir)<=0 && w.jumpTime===JUMP_END && standingOn(w,dir>0?t.exit:t.dock);
}

export function stepTide(t,w,dt){
  t.prevTime=t.time;t.time+=dt;t.rider=-1;
  // Leave the running jump untouched. If the player runs past its stripe,
  // plant at the lip to wait for a paddle. Allow lateral and reverse steps.
  const dir=Math.sign(w.vz),room=wheelRoom(t,w,dir);
  if(dir && room<STRIPE-WHEEL_STOP && w.jumpTime===JUMP_END && standingOn(w,dir>0?t.exit:t.dock)){
    w.vz=dir*Math.min(Math.abs(w.vz),Math.sqrt(2*28*Math.max(0,room)));
    if(room<0)w.z=dir>0?t.exit.front-WHEEL_STOP:t.dock.back+WHEEL_STOP;
    w.speed=Math.hypot(w.vx,w.vz);
  }
  if(w.tideGrip===BEAM)t.route=1;
  for(let i=0;i<2;i++){
    const p=t.pistons[i],ride=standingOn(w,p),grip=attachedTo(w,p,t.first+i);
    if(ride || grip)t.route=2;
    t.oldHeight[i]=t.height[i];
    setHeight(p,t.height[i]=pistonY(t,i));
    carryDeck(w,ride,grip,0,t.height[i]-t.oldHeight[i],p.frontY,dt);

    const b=t.planks[i],z=w.z-b.centerZ;
    const supported=!w.action && !w.y && w.vaultTime===VAULT_END &&
      w.z<=b.front && w.z>=b.back && Math.abs(w.x-b.x)<=b.w/2 &&
      Math.abs(w.groundY-(b.pivotY-z*Math.tan(t.angle[i])))<.045;
    // The mass on the board applies torque about its central pin.
    // A restoring spring and viscous brake settle an unloaded plank.
    const a=t.previous[i]=t.angle[i];
    const v=t.rate[i]+dt*((supported?z*1.24:0)-19*a-5.6*t.rate[i]);
    const next=t.angle[i]=clamp(a+v*dt,-.135,.135);
    t.rate[i]=Math.abs(next)>=.135?0:v;
    tilt(t,b,next);
    if(supported){
      t.rider=i;
      const oldZ=w.z,oldY=w.groundY;
      const along=z/Math.cos(a);
      w.z=b.centerZ+along*Math.cos(next);
      w.groundY=b.pivotY-along*Math.sin(next);
      w.supportVZ=(w.z-oldZ)/dt;
      // Absorb part of a fast tip through the knees during push-off.
      w.supportVY=clamp((w.groundY-oldY)/dt-w.vz*Math.tan(next),-.92,.92);
    }
  }
  // Only catch a descending release on this face. The lower rim cannot
  // re-grab a player dropping from the rim itself.
  if(w.dropTarget){
    const p=t.rim,delta=w.groundY+w.y+HANG_HEIGHT-p.frontY;
    w.yaw=0;w.reachBarY=p.frontY;w.reachBarZ=p.back;
    if(w.action || !w.y || delta<-.26)w.dropTarget=0;
    else if(delta<=0 && w.verticalVelocity<0 && Math.abs(w.x-p.x)<p.w/2-.36 &&
      w.z<p.back && w.z>p.back-.68){
      hangAt(w,t.entryFace+1,w.x,p.back,0,1,p.frontY);
      w.dropTarget=w.fall=w.gripLock=0;
      w.yaw=0;
    }
  }
}

export function tideSample(t,contacts) {
  const decks=[...t.pistons,...t.planks].map((p,i)=>contacts[t.first+i]={...p});
  return alpha=>{
    for(let i=0;i<2;i++){
      setHeight(decks[i],mix(t.oldHeight[i],t.height[i],alpha));
      tilt(t,decks[i+2],mix(t.previous[i],t.angle[i],alpha));
    }
  };
}

function attach(w,kind,x,y,z,slot=0){
  w.action=SWING;w.tideGrip=kind;w.paddle=slot;
  w.gripTravel=kind===HOIST?y:0;
  w.gripSpeed=w.gripSlide=w.actionTime=w.swingPump=w.swingAngle=w.swingRate=0;
  w.swingBlend=w.hangBlend=w.barFlight=w.barReach=w.jumpBuffer=w.fall=0;
  w.moveSign=Math.sign(w.vz);w.ropeLength=w.zipSpeed=0;
  w.attachX=w.x;w.attachZ=w.z;w.attachY=w.groundY+w.y;
  w.catchVY=w.verticalVelocity;w.catchVZ=w.vz;
  w.poleX=x;w.poleY=y;w.poleZ=z;w.poleRadius=.042;
  w.jumpTime=JUMP_END;w.weight=w.jog=w.run=0;
}

function reach(w,kind,x,y,z,width,slot=0){
  const ahead=(z-w.z)*Math.sign(w.vz), rise=y-w.groundY-w.y;
  if(Math.abs(w.x-x)>width || ahead<-.16 || ahead>1.85)return false;
  if(ahead>0 && rise>.94 && rise<2.5){
    w.barReach=clamp(1.85-ahead,0,1);w.reachBarZ=z;w.reachBarY=y;
  }
  if(ahead>.78 || rise<1.27 || rise>2.12 || Math.hypot(rise-.88,ahead)>1.39)return false;
  attach(w,kind,x,y,z,slot);
  return true;
}

// Run before the shared traversal step. These grips share the ordinary
// bar pose, while the beam, rope and wheel each own the path of the hands.
export function tideGrip(t,w,iz,dt,jump,drop,surfaces){
  if(!w.tideGrip){
    if(w.action===HANG && drop && w.face===t.entryFace && w.nz>0)w.dropTarget=1;
    if(w.action || !w.y || w.jumpTime>=JUMP_LAND || w.gripLock || Math.abs(w.vz)<.65 || drop || w.vaultTime<VAULT_END)return false;
    const {rope,beam,wheel}=t;
    if(w.vz<0 && Math.abs(w.z-rope.z)<2){
      return reach(w,HOIST,rope.x,clamp(w.groundY+w.y+1.78,rope.min,rope.max),rope.z,.64);
    }
    if(w.vz<0 && Math.abs(w.z-beam.z)<2)return reach(w,BEAM,beam.x,beam.y,beam.z,.74);
    const returning=w.vz>0;
    const approach=returning ? w.z>t.exit.front && w.z<wheel.z : w.z<t.dock.back && w.z>wheel.z;
    if(approach && Math.abs(w.x-wheel.x)<1.12){
      for(let i=0;i<PADDLES;i++){
        const a=paddleAngle(t.time,i);
        // The higher balcony meets bars in the upper descending quadrant.
        if((returning ? Math.cos(a)<-.4 : Math.cos(a)>.8) &&
          reach(w,WHEEL,w.x,wheelY(wheel,a),wheelZ(wheel,a),1.12,i))return true;
      }
    }
    return false;
  }
  const kind=w.tideGrip,rope=kind===HOIST,beam=kind===BEAM;
  w.actionTime+=dt;
  const a=paddleAngle(t.time+dt,w.paddle);
  const input=clamp(-iz,-1,1);
  w.swingBlend=Math.min(1,w.swingBlend+dt*7);
  const facing=w.moveSign>0?0:Math.PI;
  w.yaw+=Math.atan2(Math.sin(facing-w.yaw),Math.cos(facing-w.yaw))*Math.min(1,dt*16);
  if(rope || beam){
    const target=w.actionTime<.17?0:input*(beam?1.22:input<0?3.65:1.38);
    w.gripSpeed+=clamp(target-w.gripSpeed,-dt*16,dt*16);
    // Slide with both hands around the line. Freeze the stroke phase
    // under the brake and resume climbing with the lead hand in place.
    if(rope)w.gripSlide=clamp(w.gripSlide+dt*(input<0?9:input>0?-7:0),0,1);
    const old=w.gripTravel;
    w.gripTravel=clamp(old+dt*w.gripSpeed,rope?t.rope.min:0,beam?t.beam.length:t.rope.max);
    if(rope)w.poleY=w.gripTravel;
    else w.poleZ=t.beam.z-w.gripTravel;
    if(old===w.gripTravel)w.gripSpeed=0;
    const rhythm=w.gripTravel*Math.PI/(beam?RUNG:STROKE);
    w.swingRate+=dt*(-10*w.swingAngle-2.8*w.swingRate+(beam?.84:.36)*Math.sin(rhythm)*w.gripSpeed);
    w.swingAngle+=dt*w.swingRate;
  }else{
    w.poleZ=wheelZ(t.wheel,a);w.poleY=wheelY(t.wheel,a);
    w.swingRate+=dt*(-10*w.swingAngle-2.5*w.swingRate+1.42*w.moveSign*Math.cos(a));
    w.swingAngle+=dt*w.swingRate;
  }
  const u=Math.min(1,w.actionTime/.17),s=u*u*(3-2*u),carry=w.actionTime*(1-u)**2;
  const oldZ=w.z,oldY=w.groundY+w.y;
  w.x=mix(w.attachX,w.poleX,s);
  w.z=mix(w.attachZ,w.poleZ+w.moveSign*(Math.sin(w.swingAngle)-(rope?.35:.08)),s)+carry*w.catchVZ;
  const feet=mix(w.attachY,w.poleY-(rope?1.62:1.9),s)+carry*w.catchVY;
  w.groundY=groundAt(w.x,w.z,surfaces,true,0,feet);
  w.y=Math.max(.001,feet-w.groundY);
  w.verticalVelocity=(feet-oldY)/dt;w.vz=(w.z-oldZ)/dt;w.vx=0;w.speed=Math.abs(w.vz);
  if(drop || jump){
    const vz=drop?w.vz*.45:rope?-4.6:beam?-4.45-.55*w.gripSpeed:3.7*w.moveSign-t.wheel.r*WHEEL_RATE*Math.sin(a);
    const vy=drop?-.6:rope?3.12+.28*w.gripSpeed:beam?3.05:3.8+t.wheel.r*WHEEL_RATE*Math.cos(a);
    launch(w,surfaces,0,vz,vy);
    w.gripLock=.65;w.barFlight=Number(!drop);
    w.tideGrip=0;
  }
  return true;
}

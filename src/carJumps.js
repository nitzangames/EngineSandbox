import { clamp, smooth } from './balance.js';

// The mesh, tyres, pedestrian support and camera all use the
// same finite wedge. Front is the flush entry, back is the takeoff edge.
function ramp(x,length,height,color) {
  const back=-40;
  return {kind:'ramp',x,w:8,back,front:back+length,frontY:0,backY:height,
    travelFront:0,travelBack:height,color};
}
export const jumpRamps=[
  ramp(-10.5,9.5,1.9,'#12d5bd'),
  ramp(0,11.5,3.6,'#ffbc2f'),
  ramp(10.5,13,5.2,'#ff6743')
];

const gravity=9.81, rollDrag=.36;
export function resetJump(d,i){
  d.y[i]=d.py[i]=d.vy[i]=d.grade[i]=d.prevGrade[i]=d.ramp[i]=d.airborne[i]=0;
  d.inverted[i]=d.fuse[i]=d.burnDuration[i]=d.wreck[i]=d.blastAge[i]=d.blastX[i]=d.blastY[i]=d.blastZ[i]=0;
  d.bank[i]=d.prevBank[i]=d.bankRate[i]=d.takeoffPitchRate[i]=0;
  d.compression[i]=d.prevCompression[i]=d.springSpeed[i]=0;
  d.flightTime[i]=d.airTime[i]=d.airDistance[i]=d.landed[i]=0;
}

// Wheel support rotates the whole chassis. Suspension motion relative to
// the axles (pitch/roll in carMotion) must not cancel this rotation.
function rock(d,i,target,h){
  if(!target && !d.bank[i] && !d.bankRate[i])return;
  const grounded=!d.ramp[i];
  const stiffness=grounded?127:42,damping=grounded?18:8;
  d.bankRate[i]+=((target-d.bank[i])*stiffness-d.bankRate[i]*damping)*h;
  d.bank[i]+=d.bankRate[i]*h;
  if(Math.abs(target-d.bank[i])+Math.abs(d.bankRate[i])<.0001){
    d.bankRate[i]=0;d.bank[i]=target;
  }
}

// The model's pivot is at the tyres. Rotate the body around its midline,
// keeping the simulated origin at ground level on either stable face.
export function bankLift(spec,bank){
  return spec.roof*.5*(1-Math.cos(bank));
}
function wheelDrop(spec,bank){
  const s=Math.abs(Math.sin(bank)),c=Math.cos(bank);
  if(s<1e-8)return 0;
  const tread=(spec.track*.5+spec.tyreWidth*.4)*s;
  const side=spec.width*.48*s-spec.deck*c,roof=spec.width*.37*s-spec.roof*c;
  return Math.max(0,Math.max(tread,side,roof)-bankLift(spec,bank));
}

function fly(d,i,spec,h){
  h=Math.min(h,d.flightTime[i]-d.airTime[i]);
  d.airTime[i]+=h;
  d.airDistance[i]+=Math.hypot(d.vx[i],d.vz[i])*h;
  d.y[i]+=(d.vy[i]-.5*gravity*h)*h;
  d.vy[i]-=gravity*h;
  // With no contacts there is no suspension torque towards level.
  // Integrate both angular velocities with air damping.
  const decay=Math.exp(-rollDrag*h);
  d.bank[i]+=d.bankRate[i]*(1-decay)/rollDrag;
  d.bankRate[i]*=decay;
  d.grade[i]=Math.tan(Math.atan(d.grade[i])+d.takeoffPitchRate[i]*h);
  const drop=wheelDrop(spec,d.bank[i]);
  if(d.airTime[i]<d.flightTime[i] && (d.y[i]>drop || d.vy[i]>0))return;
  // Keep interpolation continuous through complete rolls. At side contact
  // the remaining momentum determines which face tips onto the ground.
  const turns=Math.round(d.bank[i]/(2*Math.PI))*2*Math.PI;
  d.bank[i]-=turns;d.prevBank[i]-=turns;
  const impact=Math.max(0,-d.vy[i]);
  if(Math.abs(d.bank[i]+.08*d.bankRate[i])>Math.PI*.5){
    d.inverted[i]=Math.sign(d.bank[i]);
    d.steer[i]=d.braking[i]=0;
    d.vx[i]*=.54;d.vz[i]*=.54;d.speed[i]*=.54;
    d.bankRate[i]+=Math.sin(d.bank[i])*Math.min(4,impact*.35);
  }else{
    d.bankRate[i]-=Math.sin(d.bank[i])*Math.min(6,impact*.52);
    d.springSpeed[i]=-Math.min(3.9,impact*.30);
  }
  const c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]);
  d.pitch[i]+=Math.atan(d.grade[i]*c);
  d.roll[i]+=Math.atan(d.grade[i]*s);
  d.pitchRate[i]-=Math.min(.85,impact*.055)*c;
  d.landed[i]=3;
  d.y[i]=drop;
  d.vy[i]=d.grade[i]=d.airborne[i]=d.takeoffPitchRate[i]=0;
}

function launch(d,i,spec,k,slope,h){
  d.ramp[i]=0;
  d.vy[i]=-d.vz[i]*slope;
  d.flightTime[i]=(d.vy[i]+Math.sqrt(d.vy[i]**2+2*gravity*d.y[i]))/gravity;
  // As the leading axle unloads, the trailing axle gives the body a
  // nose-down impulse. Estimate inertia about that axle per unit mass.
  const frontFirst=Math.cos(d.yaw[i])>0;
  const arm=2*spec.axle*(frontFirst?spec.frontWeight:1-spec.frontWeight);
  const inertia=(spec.length**2+spec.roof**2)/12+arm**2+spec.cgHeight**2;
  const supportedTime=2*spec.axle/Math.max(2,Math.abs(d.vz[i]));
  const tip=gravity*arm*supportedTime/inertia;
  const angle=Math.atan(d.grade[i]);
  d.takeoffPitchRate[i]=-Math.min(tip*.5,(angle+.055)/d.flightTime[i]);
  // An uneven last push at the lip contributes to the existing roll.
  d.bankRate[i]+=.12*Math.sin(d.bank[i])*Math.max(0,d.vy[i]);
  d.airborne[i]=k+1;
  d.airTime[i]=d.airDistance[i]=d.landed[i]=0;
  fly(d,i,spec,h);
}

export function rideRamp(d,i,spec,oldX,oldZ,h){
  if(d.airborne[i]){fly(d,i,spec,h);return;}
  if(d.inverted[i]){
    rock(d,i,d.inverted[i]*Math.PI,h);
    d.y[i]=wheelDrop(spec,d.bank[i]);
    return;
  }
  const ramps=d.world.ramps;
  const x=d.x[i],z=d.z[i];
  for(let k=0;k<ramps.length;k++){
    if(d.ramp[i] && d.ramp[i]!==k+1)continue;
    const p=ramps[k],width=p.w/2,dx=x-p.x;
    if(!d.ramp[i] && (z>p.front+3 || z<p.back-3 || Math.abs(dx)>width+3))continue;
    const c=Math.cos(d.yaw[i]),s=Math.sin(d.yaw[i]),slope=p.backY/(p.front-p.back);
    const axle=spec.axle,track=spec.track*.5,tread=spec.tyreWidth*.5;
    const sideReach=width+track*Math.abs(c)+axle*Math.abs(s);
    if(d.ramp[i] && (z<p.back || Math.abs(dx)>sideReach)){
      // On a glancing approach the last tyre, not the vehicle centre,
      // determines when the car leaves the side of the wedge.
      const part=z<p.back?(oldZ-p.back)/(oldZ-z):
        (p.x+Math.sign(dx)*sideReach-oldX)/(x-oldX);
      const fraction=Number.isFinite(part)?clamp(part,0,1):0;
      d.y[i]=Math.max(0,d.y[i]+(oldZ-z)*slope*fraction);
      if(d.y[i]<.01){d.ramp[i]=d.grade[i]=d.y[i]=0;return;}
      launch(d,i,spec,k,slope,h*(1-fraction));
      return;
    }
    const halfX=(spec.width*Math.abs(c)+spec.length*Math.abs(s))*.5;
    const halfZ=(spec.width*Math.abs(s)+spec.length*Math.abs(c))*.5;
    if(!d.ramp[i] && Math.abs(dx)<width+halfX && z+halfZ>p.back && z-halfZ<p.front-.25/slope){
      if(oldZ<=p.back && d.vz[i]>0){
        d.z[i]=p.back-halfZ;d.vz[i]=0;
      }else if(Math.abs(oldX-p.x)>=width && oldZ<p.front-.25/slope){
        d.x[i]=p.x+Math.sign(oldX-p.x)*(width+halfX);
        if(dx*d.vx[i]<0)d.vx[i]=0;
      }
      if(d.x[i]!==x || d.z[i]!==z){
        d.speed[i]=-s*d.vx[i]-c*d.vz[i];
        return;
      }
    }
    if(Math.abs(dx)>sideReach || z<p.back)continue;
    // Transform each tyre patch into the wedge frame. Feather the tread
    // across the edge so a small steering correction cannot switch a whole
    // axle on or off. Extend the tangent as the front wheels pass the lip.
    const frontX=dx-axle*s,rearX=dx+axle*s;
    const front=p.front-z+axle*c,rear=p.front-z-axle*c;
    const fl=smooth(-tread,tread,width-Math.abs(frontX-track*c));
    const fr=smooth(-tread,tread,width-Math.abs(frontX+track*c));
    const rl=smooth(-tread,tread,width-Math.abs(rearX-track*c));
    const rr=smooth(-tread,tread,width-Math.abs(rearX+track*c));
    const hfl=Math.max(0,front-track*s)*slope,hfr=Math.max(0,front+track*s)*slope;
    const hrl=Math.max(0,rear-track*s)*slope,hrr=Math.max(0,rear+track*s)*slope;
    if(!(fl*hfl+fr*hfr+rl*hrl+rr*hrr))continue;
    d.ramp[i]=k+1;
    // Solid-road camber already comes from the slope. Only the difference
    // in support across each axle adds a rolling moment about the CG.
    const bias=spec.frontWeight;
    // A tyre just beyond the paint has a shorter unsupported lever arm
    // than a whole side hanging over the edge.
    const frontLoad=smooth(-track,.1,Math.abs(frontX)-width);
    const rearLoad=smooth(-track,.1,Math.abs(rearX)-width);
    const split=(fr-fl)*(fr>fl?hfr:hfl)*bias*frontLoad+(rr-rl)*(rr>rl?hrr:hrl)*(1-bias)*rearLoad;
    rock(d,i,clamp(Math.atan2(split,spec.track),-.72,.72),h);
    const reach=axle*Math.abs(c)+track*Math.abs(s);
    const leading=Math.max(0,p.front-z+reach),trailing=Math.max(0,p.front-z-reach);
    d.grade[i]=slope*(leading-trailing)/(2*reach);
    // Pivot against the edge while straddling it. When steering back onto
    // the ramp, lift the low wheels onto the deck as the bank unwinds.
    const offset=clamp(width-Math.abs(dx),-track,track);
    const rise=(hfl+hfr+hrl+hrr)*.25+offset*Math.abs(Math.sin(d.bank[i]))-bankLift(spec,d.bank[i]);
    d.y[i]=Math.max(wheelDrop(spec,d.bank[i]),rise);
    return;
  }
  if(d.ramp[i])d.ramp[i]=d.y[i]=d.grade[i]=0;
  if(d.bank[i] || d.bankRate[i]){
    rock(d,i,0,h);
    d.y[i]=wheelDrop(spec,d.bank[i]);
  }
}

export function settleJump(d,i,dt){
  d.landed[i]=Math.max(0,d.landed[i]-dt);
  if(!d.springSpeed[i] && !d.compression[i])return;
  d.springSpeed[i]-=(310*d.compression[i]+19*d.springSpeed[i])*dt;
  d.compression[i]+=d.springSpeed[i]*dt;
  if(Math.abs(d.compression[i])+Math.abs(d.springSpeed[i])<.0001)d.compression[i]=d.springSpeed[i]=0;
}

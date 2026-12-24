import * as THREE from 'three';
import { createEntrySkeleton } from './entrySkeleton.js';
import { carTypes, doorFit, doorSwing, doorTicks, driverSide, seatTicks } from '../cars.js';
import { handleGap, releaseGap, releaseZ, rolloutTicks } from '../walking/carPractice.js';

const {lerp,smoothstep}=THREE.MathUtils;
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const diveAngle=1.1;
export function openAngle(progress,side=driverSide){
  return hingeAngle(progress*doorTicks(side)/seatTicks);
}
function hingeAngle(t){
  return doorSwing*smoothstep(t,.12,.37)*(1-smoothstep(t,.69,.89));
}

// Sample in the car frame once when the drill loads. Each frame stores
// the root and local bone rotations. Entry and exit share the same contacts.
export function createEntryRig(source,bodies){
  const {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach:grasp,stride,store,read}=createEntrySkeleton(source);
  function pose(body,s,t,roll=0){
    const f=doorFit[body],spec=carTypes[body],half=spec.width/2;
    const ramp=(a,b)=>smoothstep(t,a,b);
    const reach=ramp(0,.14)*(1-ramp(.18,.34));
    const back=ramp(.13,.31)*(1-ramp(.32,.57));
    const enter=ramp(.32,.69),turn=ramp(.28,.65),settle=ramp(.56,.76);
    // Shut the passenger door, plant a hand, lift the hips over the
    // console and bring the trailing foot across after the leading one.
    const crossing=s!==driverSide;
    const slide=crossing?ramp(.936,1.328):0;
    const shift=crossing?ramp(.89,1.09)*(1-ramp(1.16,1.365)):0;
    const seatedX=lerp(s*f.seatX,driverSide*f.seatX,slide);
    // The moving dismount starts with the same reach to the door. Turn
    // outward under the roof and push off the sill into a low tuck.
    const dive=smoothstep(roll,.39,1),twist=smoothstep(roll,.36,.92);
    const yaw=roll?Math.PI+twist*diveAngle:-s*Math.PI/2*(1+turn)+.17*shift;
    const x=roll?lerp(seatedX,s*(half+releaseGap),dive):
      lerp(s*(half+handleGap-.088*reach+.095*back),seatedX,enter);
    const z=roll?lerp(f.seatZ,releaseZ,dive):
      lerp(f.back-.06+.37*back,f.seatZ+.11,enter)-.11*settle-.038*shift;
    const y=roll?lerp(f.seatY,.64,dive)+.045*Math.sin(dive*Math.PI):
      lerp(.934-.07*reach-.035*back,f.seatY,ramp(.315,.555))+.075*shift;
    const tuck=ramp(.302,.485)*(1-ramp(.59,.755));
    for(let j=0;j<joints.length;j++)joints[j].quaternion.copy(rest[j]);
    model.position.set(0,0,0);
    model.rotation.set(0,yaw,0);
    model.scale.setScalar(lerp(1,f.scale,roll?1-dive:enter));
    model.position.copy(vec(x,y,z).sub(pos(hips)));
    const lean=roll?.185+.88*smoothstep(roll,.36,.72)-.28*smoothstep(roll,.78,1):
      .42*reach+.13*back+.95*tuck+.185*enter+.47*shift;
    bend(spine,lean*.68);bend(chest,lean*.32);bend(neck,-lean*.44+.17*tuck);
    // Lead the reach with the eyes, then look into the cabin before turning.
    neck.rotateY(s*(.14*reach-.23*back+.24*shift));
    // Lean back toward the door while pulling the inner grip. Keep the
    // wrist and armrest on the same circular path as the hinge.
    const pullLean=ramp(.53,.65)*(1-ramp(.71,.86));
    const lateral=vec(0,0,1).applyQuaternion(spine.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    spine.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(lateral,-s*.46*pullLean+.22*shift));
    const door=hingeAngle(t),sin=Math.sin(door),cos=Math.cos(door);
    for(const l of limbs){
      const sign=-l.sign,outer=sign===s;
      const base=pos(l.ankle);
      const lift=roll?1-(outer?smoothstep(roll,.38,.93):smoothstep(roll,.55,1)):
        outer?ramp(.45,.72):ramp(.305,.59);
      const step=outer?ramp(.17,.29):ramp(.215,.33);
      const ankle=vec(s*(half+handleGap)+.06*s*step,.082+.067*Math.sin(Math.PI*step),
        f.back-.06-sign*s*.112+.36*step);
      const stride=crossing?(outer?ramp(1.045,1.35):ramp(.89,1.2)):0;
      const over=Math.sin(Math.PI*stride);
      const footwell=vec(lerp(s*f.seatX,-f.seatX,stride)+sign*.122,
        (body==='trail'?.40:body==='coupe'?.33:.29)+.145*over,f.seatZ-.58-.09*over);
      if(roll)ankle.set(s*(half+releaseGap-(outer?.06:.48)),outer?.11:.32,releaseZ+(outer?-.13:.19));
      ankle.lerp(footwell,lift);
      ankle.y+=Math.sin(Math.PI*lift)*(outer?.32:.28);
      ankle.lerp(base,1-ramp(0,.12));
      const swivel=roll?yaw-Math.PI/2:turn*Math.PI*.5;
      const forward=vec(-s*Math.cos(swivel),0,-Math.sin(swivel));
      const knee=forward.clone().add(vec(sign*.21,1.2*lift,0));
      solve(l.thigh,l.knee,l.ankle,ankle,knee);
      aim(l.ankle,l.toe,forward.setY(lerp(-.46,-.15,lift)));

      const hand=pos(l.hand);
      const wheel=vec(-f.seatX+sign*.124,spec.deck+.166,f.wheelZ+.045);
      const brace=vec(lerp(s*(half-.15),seatedX+sign*.20,enter),spec.deck+.09,f.front+.20);
      if(outer){
        // Follow the moving latch during the pull. Release as it swings
        // beyond reach, then use the inside armrest to pull it closed.
        const handle=f.handleZ-f.front;
        const latch=vec(s*(f.x+.075*cos+sin*handle),f.handleY+.065,f.front+cos*handle-.075*sin);
        const arm=f.pull;
        const pull=vec(s*(f.x-.26*cos+sin*arm),lerp(f.sill,spec.deck,.74)+.055,f.front+cos*arm+.26*sin);
        brace.set(s*(half+.40),spec.deck+.22,.025);
        brace.lerp(pull,ramp(.43,.61));
        hand.lerp(latch.lerp(brace,ramp(.22,.37)),ramp(.01,.125));
      }else{
        hand.lerp(brace,ramp(.16,.425));
      }
      if(crossing){
        const support=outer?vec(.39,f.seatY+.058,f.seatZ-.105):vec(-.12,spec.deck+.14,f.wheelZ+.065);
        hand.lerp(support,outer?ramp(.8,.968):ramp(.67,.96));
        hand.lerp(wheel,outer?ramp(1.04,1.36):ramp(.971,1.243));
      }else hand.lerp(wheel,ramp(outer?.816:.62,outer?1:.93));
      if(roll){
        const plant=vec(s*(half+releaseGap+.44),outer?.15:.29,releaseZ+(outer?.03:-.43));
        hand.lerp(plant,smoothstep(roll,outer?.56:.68,1));
      }
      const fingers=vec(-s,-.68,0).lerp(vec(0,.18,-1),turn);
      const latch=outer ? ramp(.045,.14)*(1-ramp(.23,.34)) : 0;
      const pull=outer ? ramp(.48,.62)*(1-ramp(.72,.84)) : 0;
      const steer=crossing ? (outer?ramp(1.20,1.36):ramp(1.12,1.24)) : ramp(outer?.86:.73,outer?1:.94);
      const grip=(.51*latch+.47*pull+.75*steer)*(1-dive);
      grasp(l,hand,fingers,grip,ramp(0,.12));
    }
    const start=ramp(0,.085);
    if(start<1)for(let j=1;j<joints.length;j++)joints[j].quaternion.slerp(rest[j],1-start);
  }

  function bake(body,side,roll=false){
    const ticks=roll?rolloutTicks:doorTicks(side),samples=new Float32Array(stride*(ticks+1));
    for(let i=0;i<=ticks;i++){
      if(roll)pose(body,side,1-.5*i/ticks,i/ticks);
      else pose(body,side,i/seatTicks);
      store(samples,i);
    }
    return samples;
  }
  // All cars of one body type share the same local transfer samples.
  const clips=[];
  for(const body of bodies){
    const prior=bodies.indexOf(body);
    clips.push(clips[prior]??[bake(body,-1),bake(body,1),bake(body,driverSide,true)]);
  }
  const end=vec();
  function sample(index,side,t,roll=false,angle=diveAngle){
    const frames=clips[index][roll?2:side<0?0:1];
    read(frames,roll?rolloutTicks:doorTicks(side),t);
    // Once the hips are through, follow the actual roll direction, including reverse.
    if(roll && t>.76){
      const turn=(angle-diveAngle)*smoothstep(t,.76,1);
      end.set(-carTypes[bodies[index]].width/2-releaseGap,0,releaseZ);
      model.position.sub(end).applyAxisAngle(up,turn).add(end);
      model.rotateY(turn);
    }
  }
  // Pivot the tucked driver around the hips after clearing the window.
  // Resolve the final pose in the upright runner's frame at hand-off.
  const pivot=vec(),tilt=new THREE.Quaternion(),axisZ=vec(0,0,1);
  function escape(index,t,side,bank,angle){
    sample(index,driverSide,t,true,angle);
    const spec=carTypes[bodies[index]];
    const turn=smoothstep(t,.44,1),out=smoothstep(t,.32,.91);
    const localSide=bank?-side:side;
    const parent=model.parent;
    parent.worldToLocal(hips.getWorldPosition(pivot));
    tilt.setFromAxisAngle(axisZ,-bank*turn);
    model.position.sub(pivot).applyQuaternion(tilt);
    model.quaternion.premultiply(tilt);
    pivot.x=lerp(-doorFit[bodies[index]].seatX,localSide*(spec.width/2+releaseGap),out);
    pivot.y=lerp(pivot.y,bank?spec.roof-.64:.64,turn);
    pivot.z=lerp(pivot.z,releaseZ,out);
    model.position.add(pivot);
  }
  const up=vec(0,1,0),runnerHips=source.getObjectByName('hips');
  const runner=joints.slice(1).map(j=>source.getObjectByName(j.name));
  // Carry the crouched release into the first hand plant. The walker
  // owns horizontal travel from this instant, even as the car pulls away.
  function blendRelease(weight){
    const y=runnerHips.getWorldPosition(end).y;
    for(let j=0;j<runner.length;j++)runner[j].quaternion.slerp(joints[j+1].quaternion,weight);
    runnerHips.quaternion.slerp(hips.quaternion,weight);
    source.position.y+=lerp(y,.64,weight)-runnerHips.getWorldPosition(end).y;
  }
  return {model,sample,escape,blendRelease};
}

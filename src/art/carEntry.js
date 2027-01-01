import * as THREE from 'three';
import { createEntrySkeleton } from './entrySkeleton.js';
import { carTypes, doorFit, doorSwing, doorTicks, driverSide, seatTicks } from '../cars.js';
import { handleGap, releaseGap, releaseZ, rolloutTicks } from '../walking/carPractice.js';

const {lerp,smoothstep}=THREE.MathUtils;
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const diveAngle=1.1;
// Grip height above the deck and offset from the column, at 9 and 3. The
// hands sit well below the shoulders so the elbows hang low and bent.
const wheelFit={coupe:{y:.022,z:.118},sprint:{y:.022,z:.118},trail:{y:-.008,z:.01}};
const wheelRadius=.158, wheelRake=.3;
// Full lock turns the hands this far round the rim.
export const wheelTurn=1.1;
const steerSteps=4;
export function openAngle(progress,side=driverSide){
  return hingeAngle(progress*doorTicks(side)/seatTicks);
}
function hingeAngle(t){
  return doorSwing*smoothstep(t,.12,.37)*(1-smoothstep(t,.69,.89));
}
// One swell that rises to the middle time and settles by the last.
const swell=(t,a,b,c)=>smoothstep(t,a,b)*(1-smoothstep(t,b,c));

// Sample in the car frame once when the drill loads. Each frame stores
// the root and local bone rotations. Entry and exit share the same contacts.
export function createEntryRig(source,bodies){
  const {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach:grasp,turn:rotate,regrip,stride,store,read}=createEntrySkeleton(source);
  // t runs from standing (0) to seated. An exit plays t backwards with its
  // own order: look out, keep the trunk forward and rise late over the legs.
  function pose(body,s,t,roll=0,out=false,steer=0){
    const f=doorFit[body],spec=carTypes[body],half=spec.width/2;
    const ramp=(a,b)=>smoothstep(t,a,b);
    // Going in, dip for the handle and step back. Coming out there is less to do.
    const dip=out?.5:1;
    const reach=dip*ramp(0,.14)*(1-ramp(.18,.34));
    const back=dip*ramp(.13,.31)*(1-ramp(.32,.57));
    // Duck the head first. The hips only swing round once it is under.
    const enter=ramp(.32,.69),turn=ramp(.34,.66),settle=ramp(.56,.76);
    // Shut the passenger door, plant a hand, lift the hips over the
    // console and bring the trailing foot across after the leading one.
    const crossing=s!==driverSide;
    const slide=crossing?ramp(.936,1.328):0;
    const shift=crossing?ramp(.89,1.09)*(1-ramp(1.16,1.365)):0;
    const seatedX=lerp(s*f.seatX,driverSide*f.seatX,slide);
    // Recline once the door is shut. A moving exit sits up as it starts.
    const sit=roll?1-smoothstep(roll,0,.42):crossing?ramp(1.14,1.37):ramp(.70,.94);
    // The moving dismount starts with the same reach to the door. Turn
    // outward under the roof and push off the sill into a low tuck.
    const dive=smoothstep(roll,.39,1),twist=smoothstep(roll,.36,.92);
    const yaw=roll?Math.PI+twist*diveAngle:-s*Math.PI/2*(1+turn)+.17*shift;
    const x=roll?lerp(seatedX,s*(half+releaseGap),dive):
      lerp(s*(half+handleGap-.088*reach+.095*back),seatedX,enter);
    // The pelvis slides a little forward in the seat as the back reclines.
    const z=roll?lerp(f.seatZ-.045,releaseZ,dive):
      lerp(f.back-.06+.37*back,f.seatZ+.11,enter)-.11*settle-.045*sit-.038*shift;
    // Carry the hips just above the cushion, drop them onto it and let the
    // weight sink a few centimetres before the seat pushes back.
    const lift=out?ramp(.26,.52):ramp(.315,.555);
    const y=roll?lerp(f.seatY,.64,dive)+.045*Math.sin(dive*Math.PI):
      lerp(.934-.07*reach-.035*back,f.seatY+.05*(1-ramp(.60,.70)),lift)
        -.027*swell(t,.62,.70,.84)+.075*shift;
    const tuck=out?ramp(.27,.44)*(1-ramp(.61,.77)):ramp(.24,.42)*(1-ramp(.59,.755));
    // Standing up, the chest goes out over the feet ahead of the hips.
    const lead=out?swell(t,.20,.36,.56):0;
    for(let j=0;j<joints.length;j++)joints[j].quaternion.copy(rest[j]);
    model.position.set(0,0,0);
    model.rotation.set(0,yaw,0);
    model.scale.setScalar(lerp(1,f.scale,roll?1-dive:enter));
    model.position.copy(vec(x,y,z).sub(pos(hips)));
    const lean=roll?.185*smoothstep(roll,0,.42)+.88*smoothstep(roll,.36,.72)-.28*smoothstep(roll,.78,1):
      .42*reach+.13*back+.95*tuck+.185*enter*(1-sit)+.47*shift+.24*lead;
    // Rest the shoulders back on the seat with a rounded lower back, and
    // bring the neck forward so the eyes stay on the road.
    bend(spine,lean*.68-.45*sit);bend(chest,lean*.32+.13*sit);
    bend(neck,-lean*.44+.17*tuck+.25*sit+.2*reach);
    // Open the shoulder with the pull, then turn back into the doorway.
    const pullLean=ramp(.53,.65)*(1-ramp(.71,.86));
    const push=out?swell(t,.50,.70,.88):0;
    const opening=-s*(.34*back+.22*pullLean+.26*push);
    rotate(chest,0,1,0,opening);
    // Lead with the eyes: the handle, the cabin, and on the way out a look
    // over the shoulder for traffic before the door opens.
    const check=out?swell(t,.62,.86,1):0;
    rotate(neck,0,1,0,-s*(.34*reach+.78*check)-.55*opening+s*.24*shift);
    bend(neck,.1*check);
    // Lean back toward the door while pulling the inner grip. Keep the
    // wrist and armrest on the same circular path as the hinge, and let
    // the trunk recoil as the latch catches.
    const lateral=vec(0,0,1).applyQuaternion(spine.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    spine.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(lateral,
      -s*.46*pullLean+s*.085*swell(t,.83,.90,1)+.22*shift));
    const door=hingeAngle(t),sin=Math.sin(door),cos=Math.cos(door);
    for(const l of limbs){
      const sign=-l.sign,outer=sign===s;
      const base=pos(l.ankle);
      // Getting out, both shoes leave the footwell sooner than a mirrored
      // entry would take them, so the hips never strand a foot behind.
      const rise=roll?1-(outer?smoothstep(roll,.38,.93):smoothstep(roll,.55,1)):
        out?(outer?ramp(.56,.80):ramp(.38,.70)):outer?ramp(.45,.72):ramp(.305,.59);
      const step=outer?ramp(.17,.29):ramp(.215,.33);
      const ankle=vec(s*(half+handleGap)+.06*s*step,.082+.067*Math.sin(Math.PI*step),
        f.back-.06-sign*s*.112+.36*step);
      // Bring the trailing shoe in under the hips as they go across the
      // sill, so it takes the weight from a bent knee instead of a lunge.
      if(outer && !roll){
        const close=ramp(.34,.47);
        ankle.x=lerp(ankle.x,s*(half+.2),close);
        ankle.z=lerp(ankle.z,f.seatZ+.36,close);
        ankle.y+=.07*Math.sin(Math.PI*close);
      }
      const stride=crossing?(outer?ramp(1.045,1.35):ramp(.89,1.2)):0;
      const over=Math.sin(Math.PI*stride);
      const footwell=vec(lerp(s*f.seatX,-f.seatX,stride)+sign*.122,
        (body==='trail'?.40:body==='coupe'?.33:.29)+.145*over,f.seatZ-.58-.09*over);
      if(roll){
        ankle.set(s*(half+releaseGap-(outer?.06:.48)),outer?.11:.32,releaseZ+(outer?-.13:.19));
        ankle.lerp(footwell,rise);
        ankle.y+=Math.sin(Math.PI*rise)*(outer?.32:.28);
      }else{
        // Fold the knee and carry the shoe over the sill close to the body
        // before reaching forward into the footwell.
        const u=1-rise,mid=2*u*rise,end=rise*rise;
        ankle.set(u*u*ankle.x+mid*s*(half-.12)+end*footwell.x,
          u*u*ankle.y+mid*(2*(f.sill+(out?.13:outer?.25:.22))-.5*(ankle.y+footwell.y))+end*footwell.y,
          u*u*ankle.z+mid*(f.seatZ+.22)+end*footwell.z);
      }
      ankle.lerp(base,1-ramp(0,.12));
      // Keep the knee folded while the shoe crosses. Reaching straight for
      // the footwell from outside the car opens the legs into a split.
      if(!roll){
        const hip=pos(l.thigh),span=hip.distanceTo(ankle);
        const limit=lerp(.86,.74,rise)-.2*Math.sin(Math.PI*rise);
        const excess=span-limit+.04;
        const fold=.46+.07*Math.exp((span-.53)/.07);
        const length=excess>0?limit-.04*Math.exp(-excess/.04):span<.53?fold:span;
        if(length!==span)ankle.sub(hip).multiplyScalar(length/span).add(hip);
      }
      const swivel=roll?yaw-Math.PI/2:turn*Math.PI*.5;
      const forward=vec(-s*Math.cos(swivel),0,-Math.sin(swivel));
      const knee=forward.clone().add(vec(sign*.21,(out?.45:1.2)*rise,0));
      solve(l.thigh,l.knee,l.ankle,ankle,knee);
      aim(l.ankle,l.toe,forward.setY(lerp(-.46,-.15,rise)));

      // Draw the shoulders round to the wheel.
      l.shoulder.parent.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(
        vec(0,1,0).applyQuaternion(l.shoulder.parent.parent.getWorldQuaternion(new THREE.Quaternion()).invert()),
        -l.sign*.2*sit));
      const hand=pos(l.hand);
      const grip=wheelFit[body],angle=steer*wheelTurn;
      const rim=Math.sin(angle)*sign*wheelRadius;
      const wheel=vec(-f.seatX+Math.cos(angle)*sign*wheelRadius,
        spec.deck+grip.y+rim*Math.cos(wheelRake),f.wheelZ+grip.z-rim*Math.sin(wheelRake));
      // The rear door frame, and the inboard edge of the seat.
      // Leaving, the hand stays low so it never crowds the ducked head.
      const frame=vec(s*(half-.13),spec.deck+(out?.06:.14),f.back+.02);
      const cushion=vec(s*(f.seatX-.24),f.seatY+.1,f.seatZ-.06);
      if(outer){
        // Follow the moving latch during the pull. Release as it swings
        // beyond reach, then use the inside armrest to pull it closed.
        const handle=f.handleZ-f.front;
        // A point on the swinging door: how far outside it, how high and how
        // far back from the hinge.
        const onDoor=(off,y,along)=>vec(s*(f.x+off*cos+sin*along),y,f.front+cos*along-off*sin);
        const latch=onDoor(.149,f.handleY+.12,handle);
        const arm=f.pull;
        // Getting out, shove the door and let it swing on alone, so the arm
        // stays bent instead of following it to the end.
        const shove=out?.8*Math.tanh(door/.8):door,wide=Math.sin(shove),along=Math.cos(shove);
        const pull=vec(s*(f.x-.26*along+wide*arm),lerp(f.sill,spec.deck,.74)+.055,f.front+along*arm+.26*wide);
        // Held in close, so the elbow stays bent. A moving exit reaches wider.
        const brace=roll?vec(s*(half+.40),spec.deck+.22,.025):vec(s*(half+(out?.22:.24)),spec.deck+(out?.02:.08),.025);
        brace.lerp(pull,ramp(.43,.61));
        // Between the handle and the inside the hand goes round the rear edge
        // of the door. The window fills everything ahead of it. Getting out,
        // he takes the edge, brings the door with it and then shuts it from
        // the outside.
        const edge=f.back-f.front+(out?.124:.129),high=spec.deck+(out?0:.054);
        latch.lerp(onDoor(out?.11:.08,high,edge),out?ramp(.14,.216):ramp(.213,.307))
          .lerp(onDoor(out?-.226:-.117,high,edge),out?ramp(.216,.246):ramp(.307,.337))
          .lerp(brace,out?ramp(.246,.365):ramp(.337,.528));
        hand.lerp(latch,ramp(.01,.125));
      }else if(roll){
        // A moving exit braces forward, where the car gives it room.
        hand.lerp(vec(lerp(s*(half-.15),seatedX+sign*.20,enter),spec.deck+.09,f.front+.20),ramp(.16,.425));
      }else{
        // The free hand hangs behind the hips while its partner pulls,
        // then takes the frame as the head goes under.
        hand.x+=s*.05*back;hand.z+=.09*back;hand.y+=.02*back;
        // The door hand leads and this one follows.
        hand.lerp(frame,out?ramp(.18,.35):ramp(.26,.42));
      }
      // Let go of the frame before the turn carries it behind the far
      // shoulder, and take the weight on the seat as the hips come down.
      if(!outer && !roll)hand.lerp(cushion,out?ramp(.39,.60):ramp(.42,.61));
      if(crossing){
        const support=outer?vec(.39,f.seatY+.058,f.seatZ-.105):vec(-.12,spec.deck+.14,f.wheelZ+.065);
        hand.lerp(support,outer?ramp(.8,.968):ramp(.67,.96));
        hand.lerp(wheel,outer?ramp(1.04,1.36):ramp(.971,1.243));
      }else if(outer)hand.lerp(wheel,ramp(.855,1));
      else hand.lerp(wheel,roll?ramp(.62,.93):ramp(.62,.80));
      if(roll){
        const plant=vec(s*(half+releaseGap+.44),outer?.15:.29,releaseZ+(outer?.03:-.43));
        hand.lerp(plant,smoothstep(roll,outer?.56:.68,1));
      }
      const fingers=vec(-s,-.68,0).lerp(vec(0,.18,-1),turn);
      const holding=outer||roll||out?0:swell(t,.26,.40,.50);
      fingers.lerp(vec(-s*.7,.6,-.2),holding);
      fingers.applyAxisAngle(vec(0,Math.sin(wheelRake),Math.cos(wheelRake)),angle*turn);
      const latch=outer ? ramp(.045,.14)*(1-ramp(.23,.34)) : 0;
      const pull=outer ? ramp(.48,.62)*(1-ramp(.72,.84)) : 0;
      const wheeled=crossing ? (outer?ramp(1.20,1.36):ramp(1.12,1.24)) : ramp(outer?.91:.70,outer?1:.82);
      // The free hand closes on the frame, then on the edge of the seat.
      const seated=outer||roll?0:swell(t,.46,.56,.70);
      const curl=(.51*latch+.47*pull+.55*holding+.45*seated+.75*wheeled)*(1-dive);
      grasp(l,hand,fingers,curl,ramp(0,.12),outer||roll?0:swell(t,.14,.36,.62));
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
  // The exit is stored at half the tick rate to keep loading short.
  const exitSteps=side=>Math.ceil(doorTicks(side)/2);
  function bakeExit(body,side){
    const ticks=exitSteps(side),samples=new Float32Array(stride*(ticks+1));
    for(let i=0;i<=ticks;i++){
      pose(body,side,i/ticks*doorTicks(side)/seatTicks,0,true);
      store(samples,i);
    }
    return samples;
  }
  // Seated poses from right lock to left lock.
  function bakeSteer(body){
    const samples=new Float32Array(stride*(steerSteps+1));
    for(let i=0;i<=steerSteps;i++){
      pose(body,driverSide,1,0,false,2*i/steerSteps-1);
      store(samples,i);
    }
    return samples;
  }
  // All cars of one body type share the same local transfer samples.
  const clips=[];
  for(const body of bodies){
    const prior=bodies.indexOf(body);
    clips.push(clips[prior]??[bake(body,-1),bake(body,1),bake(body,driverSide,true),
      bakeExit(body,-1),bakeExit(body,1),bakeSteer(body)]);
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
  // Same progress as entry: 1 is still in the seat, 0 stands at the door.
  function exit(index,side,t){
    read(clips[index][side<0?3:4],exitSteps(side),t);
  }
  // Blend the arms and trunk toward the seated pose holding this much lock.
  const held=new THREE.Quaternion(),next=new THREE.Quaternion();
  function steer(index,lock,weight=1){
    const frames=clips[index][5];
    const at=(THREE.MathUtils.clamp(lock,-1,1)+1)*steerSteps/2;
    const i=Math.min(steerSteps-1,Math.floor(at)),mix=at-i;
    for(let j=1;j<joints.length;j++){
      const offset=4+j*4;
      held.fromArray(frames,i*stride+offset).slerp(next.fromArray(frames,(i+1)*stride+offset),mix);
      joints[j].quaternion.slerp(held,weight);
    }
  }
  // Layer the ride on a seated pose: the trunk gives with the car, the head
  // stays level and looks where it is going, and the hands keep their grip.
  const grips=[vec(),vec()];
  const right=limbs.find(l=>l.sign<0);
  function ride({lean,pitch,look,buzz,gas,brake},weight=1){
    for(let i=0;i<2;i++)limbs[i].hand.getWorldPosition(grips[i]);
    rotate(spine,0,0,1,.6*lean*weight);rotate(chest,0,0,1,.4*lean*weight);
    rotate(spine,1,0,0,.66*pitch*weight);rotate(chest,1,0,0,(.34*pitch+buzz)*weight);
    rotate(neck,0,0,1,-.6*lean*weight);
    rotate(neck,1,0,0,(-.62*pitch-.6*buzz)*weight);
    rotate(neck,0,1,0,look*weight);
    for(let i=0;i<2;i++)regrip(limbs[i],grips[i]);
    // Press the right pedal, or slide the shoe across to the brake.
    rotate(right.thigh,0,1,0,.13*brake*weight);
    rotate(right.ankle,1,0,0,-(.17*gas+.2*brake)*weight);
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
  return {model,sample,exit,steer,ride,escape,blendRelease};
}

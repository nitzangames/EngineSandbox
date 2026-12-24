import { MathUtils, Vector3, Quaternion } from 'three';
import { aircraft, PLANE } from '../aircraft.js';
import { createEntrySkeleton } from './entrySkeleton.js';

const {lerp,smoothstep}=MathUtils;
const vec=(x,y,z)=>new Vector3(x,y,z);

// Door travel is shared by the visible panel and the hand targets in the
// baked motion. The plane swings forward, the helicopter slides aft.
export function doorTravel(t){
  return smoothstep(t,.155,.34)*(1-smoothstep(t,.705,.875));
}

export function positionDoor(door,e,side,open){
  door.position.set(side*(e.x+(e.slide?.12*open:0)),0,e.front+e.slide*open);
  door.rotation.y=side*e.swing*open;
}

export function createPilotRig(source){
  const {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach:grasp,stride,store,read}=createEntrySkeleton(source);
  model.name='Pilot';
  function pose(i,s,t){
    const a=aircraft[i],e=a.entry,plane=i===PLANE;
    const ramp=(start,end)=>smoothstep(t,start,end);
    const open=doorTravel(t),angle=e.swing*open;
    const reach=ramp(.01,.155)*(1-ramp(.19,.34));
    const gather=ramp(.04,.17),back=ramp(.16,.31)*(1-ramp(.32,.42));
    const step=ramp(.29,.46),lift=plane?ramp(.39,.55):ramp(.445,.64),sit=ramp(.485,.704);
    const turn=ramp(.405,.695),duck=ramp(.33,.49)*(1-ramp(.61,.74));
    const close=ramp(.615,.71)*(1-ramp(.795,.896));
    const yaw=-s*Math.PI/2*(1+turn);
    const stand=lerp(a.doorX,e.x+.74,gather)+(plane?.31:.06)*back;
    const x=lerp(lerp(stand,e.stepX+.02,step),0,sit);
    const z=lerp(a.doorZ,plane?-1.02:-1.22,gather)+(plane?.18:.05)*back;
    const y=lerp(.934-.095*reach-.075*step,1.29,lift)-.07*ramp(.55,.72);
    for(let j=0;j<joints.length;j++)joints[j].quaternion.copy(rest[j]);
    model.position.set(0,0,0);
    model.rotation.set(0,yaw,0);
    model.position.copy(vec(s*x,y,lerp(z,a.seatZ,sit)).sub(pos(hips)));

    const fold=.38*reach+.13*back+(plane?.85:.66)*duck+.12*turn;
    bend(spine,.65*fold);bend(chest,.35*fold);bend(neck,-.58*fold);
    neck.rotateY(s*(.17*reach-.21*step*(1-turn)+.15*close));
    const axis=vec(0,0,1).applyQuaternion(spine.parent.getWorldQuaternion(new Quaternion()).invert());
    if(plane)spine.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis,-s*.38*close));
    for(const l of limbs){
      const side=-l.sign,outer=side===s;
      const foot=vec(s*a.doorX,.085,a.doorZ+(outer?-.10:.10)),hand=pos(l.hand);
      const plant=outer?ramp(.04,.165):ramp(.155,.29);
      const landing=vec(s*(e.x+.74+(outer?0:plane?.22:.05)),.085,(plane?-1.02:-1.22)+(outer?-.11:.11));
      foot.lerp(landing,plant);
      foot.y+=.087*Math.sin(Math.PI*plant);
      // Plant on the gear step or skid before lifting the hips. The
      // trailing leg waits until the leading shoe has crossed the sill.
      const climb=outer?ramp(.26,.415):ramp(.37,.55);
      foot.lerp(vec(s*e.stepX,e.stepY+.088,a.doorZ+(outer?-.045:.1)),climb);
      foot.y+=.145*Math.sin(Math.PI*climb);
      const inside=outer?ramp(.53,.746):ramp(.437,.638);
      const well=vec(side*.128,e.floor+.101,a.seatZ-(plane?.475:.45));
      foot.lerp(well,inside);
      foot.y+=Math.sin(Math.PI*inside)*(plane?.275:.41);
      const forward=vec(-s*Math.cos(turn*Math.PI/2),0,-Math.sin(turn*Math.PI/2));
      const pole=forward.clone().add(vec(side*.26,.62*climb,0));
      solve(l.thigh,l.knee,l.ankle,foot,pole);
      aim(l.ankle,l.toe,forward.setY(lerp(-.46,-.28,inside)));

      const handle=e.latchZ-e.front,cos=Math.cos(angle),sin=Math.sin(angle);
      const track=e.x+(plane?0:.12*open),front=e.front+open*e.slide;
      const latch=vec(s*(track+.097*cos+handle*sin),e.sill-.065,front+handle*cos-.097*sin);
      const pull=vec(s*(track-.10*cos+.34*sin),e.sill-.07,front+.34*cos+.1*sin);
      const brace=vec(s*(e.x+.095),1.69+.15*lift,outer?e.front+.045:e.back-.04);
      const controls=vec(side*.145,a.seatY+.285,a.seatZ-.40);
      if(outer){
        hand.lerp(latch,ramp(0,.145));
        hand.lerp(brace,ramp(.245,.38));
        if(plane){
          hand.lerp(pull,ramp(.535,.702));
          hand.lerp(controls,ramp(.845,.975));
        }else{
          // The sliding door closes on its track after the pilot releases
          // the forward post and reaches for the cyclic.
          hand.lerp(controls,ramp(.5,.72));
        }
      }else{
        hand.lerp(brace,ramp(.17,.338));
        hand.lerp(controls,ramp(.435,.649));
      }
      const fingers=vec(-s,-.38,0).lerp(vec(0,.1,-1),turn);
      const latchGrip=outer?ramp(.08,.15)*(1-ramp(.24,.33)):0;
      const grab=outer&&plane?close:0;
      const hold=outer&&plane?ramp(.88,.98):ramp(.55,.72);
      grasp(l,hand,fingers,.53*latchGrip+.45*grab+.67*hold,ramp(0,.12));
    }
    const start=ramp(0,.1);
    if(start<1)for(let j=1;j<joints.length;j++)joints[j].quaternion.slerp(rest[j],1-start);
  }
  // Four immutable clips, one rig. Exit follows the same contacts backwards.
  const clips=aircraft.map((a,i)=>[-1,1].map(side=>{
    const ticks=a.entry.ticks,frames=new Float32Array((ticks+1)*stride);
    for(let k=0;k<=ticks;k++){
      pose(i,side,k/ticks);
      store(frames,k);
    }
    return frames;
  }));
  function sample(i,side,t){
    read(clips[i][side<0?0:1],aircraft[i].entry.ticks,t);
  }
  return {model,sample};
}

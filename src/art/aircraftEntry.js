import { MathUtils, Vector3, Quaternion } from 'three';
import { aircraft, PLANE } from '../aircraft.js';
import { createEntrySkeleton } from './entrySkeleton.js';

const {lerp,smoothstep}=MathUtils;
const vec=(x,y,z)=>new Vector3(x,y,z);
const swell=(t,a,b,c)=>smoothstep(t,a,b)*(1-smoothstep(t,b,c));

// Door travel is shared by the visible panel and the hand targets in the
// baked motion. The plane swings forward, the helicopter slides aft.
export function doorTravel(t){
  return smoothstep(t,.155,.37)*(1-smoothstep(t,.705,.875));
}

export function positionDoor(door,e,side,open){
  door.position.set(side*(e.x+(e.slide?.12*open:0)),0,e.front+e.slide*open);
  door.rotation.y=side*e.swing*open;
}

export function createPilotRig(source){
  const {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach:grasp,turn:turn2,stride,store,read}=createEntrySkeleton(source);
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
    const stand=lerp(a.doorX,e.x+.74,gather)+(plane?.4:.06)*back;
    const x=lerp(lerp(stand,e.stepX+.02,step),0,sit);
    const z=lerp(a.doorZ,plane?-1.02:-1.22,gather)+(plane?.3:.05)*back;
    // The hips drop into the cushion, then ride back up a little.
    const y=lerp(.934-.05*reach-.075*step,1.29,lift)-(plane?.03*back:0)-.07*ramp(.55,.72)-.028*swell(t,.66,.73,.86);
    for(let j=0;j<joints.length;j++)joints[j].quaternion.copy(rest[j]);
    model.position.set(0,0,0);
    model.rotation.set(0,yaw,0);
    model.position.copy(vec(s*x,y,lerp(z,a.seatZ,sit)).sub(pos(hips)));

    // The chest leads up over the step, then settles back into the seat.
    const fold=.4*reach+.13*back+(plane?.85:.66)*duck+.12*turn+.17*swell(t,.24,.4,.58);
    const look=swell(t,.17,.31,.46);
    bend(spine,.65*fold-.3*sit);bend(chest,.35*fold+.04*sit);
    bend(neck,-.58*fold+.22*look+.2*sit);
    neck.rotateY(s*(.3*reach-.21*step*(1-turn)+.15*close));
    // Open to the handle, then to the hand that hauls on the front post.
    turn2(chest,0,1,0,s*(.3*reach-.2*swell(t,.2,.36,.56)));
    const axis=vec(0,0,1).applyQuaternion(spine.parent.getWorldQuaternion(new Quaternion()).invert());
    // Hang out to catch the door and rock back as it latches.
    if(plane)spine.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis,-s*(.38*close-.07*swell(t,.86,.91,1))));
    for(const l of limbs){
      const side=-l.sign,outer=side===s;
      const foot=vec(s*a.doorX,.085,a.doorZ+(outer?-.10:.10)),hand=pos(l.hand);
      const plant=outer?ramp(.04,.165):ramp(.155,.29);
      const landing=vec(s*(e.x+.74+(outer?(plane?.06:0):plane?.30:.05)),.085,(plane?-.97:-1.22)+(outer?-.11:.11));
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
      foot.y+=Math.sin(Math.PI*inside)*(plane?.275:.32);
      const forward=vec(-s*Math.cos(turn*Math.PI/2),0,-Math.sin(turn*Math.PI/2));
      const pole=forward.clone().add(vec(side*.26,.62*climb,0));
      solve(l.thigh,l.knee,l.ankle,foot,pole);
      aim(l.ankle,l.toe,forward.setY(lerp(-.46,-.28,inside)));

      const handle=e.latchZ-e.front,cos=Math.cos(angle),sin=Math.sin(angle);
      const track=e.x+(plane?0:.12*open),front=e.front+open*e.slide;
      // A point on the moving door: along it from the hinge, and off its outer face.
      const onDoor=(along,y,off)=>vec(s*(track+off*cos+along*sin),y,front+along*cos-off*sin);
      const pull=onDoor(.34,e.sill-.07,-.10);
      // The plane's handle is mid-panel. Once the door swings, the open hand
      // slides to the free edge, goes round it and sends the door on from inside.
      const slip=plane?ramp(.198,.267):0,within=plane?ramp(.247,.284):0,inward=plane?ramp(.296,.364):0;
      const latch=onDoor(handle+(1.092-handle)*slip-.437*inward,
        e.sill-.113-.123*slip*(1-inward),.172-.272*within);
      // One hand hauls from high on the front post. The other follows,
      // pushes off the rear frame and then finds the seat beside him.
      const brace=outer?vec(s*(e.x+.095),1.45+.17*lift,e.front+.045):
        vec(s*(e.x+.095),1.2+.14*lift,e.back-.04);
      // The seat edge beside him, met as the hips come across to it.
      const own=vec(1,0,0).applyQuaternion(model.quaternion);
      own.multiplyScalar(Math.sign(pos(l.shoulder).sub(pos(chest)).dot(own)));
      const seat=pos(hips).addScaledVector(own,.3).setY(a.seatY+.16);
      // Neither arm locks out toward a post he has not stepped up to yet.
      const shoulder=pos(l.shoulder),most=.9*l.length;
      brace.sub(shoulder).clampLength(0,most).add(shoulder);
      const controls=vec(side*.145,a.seatY+.285,a.seatZ-.40);
      if(outer){
        hand.lerp(latch,ramp(0,.145));
        hand.lerp(brace,plane?ramp(.27,.396):ramp(.22,.36));
        if(plane){
          hand.lerp(pull,ramp(.535,.702));
          hand.lerp(controls,ramp(.845,.975));
        }else{
          // The sliding door closes on its track after the pilot releases
          // the forward post and reaches for the cyclic.
          hand.lerp(controls,ramp(.5,.72));
        }
      }else{
        // The helicopter's rear post is out of reach from the skid.
        if(plane)hand.lerp(brace,ramp(.3,.45));
        hand.lerp(seat,ramp(.52,.68));
        hand.lerp(controls,ramp(.73,.89));
        // Lift it over the thigh on the way to the stick.
        hand.y+=.09*Math.sin(Math.PI*ramp(.7,.89));
        // The trunk turns past these points, so keep the hand to its own
        // side of it until it reaches round in front.
        const off=hand.clone().sub(pos(chest));
        const least=.25*(1-smoothstep(off.dot(vec(0,0,1).applyQuaternion(model.quaternion)),.14,.32))*ramp(.3,.45);
        const short=least-off.dot(own);
        if(short>0)hand.addScaledVector(own,short);
      }
      const fingers=vec(-s,-.38,0).lerp(vec(0,.1,-1),turn);
      // Behind the body the fingers trail after the forearm.
      if(!outer)fingers.lerp(vec(0,-.45,1),swell(t,.42,.6,.82));
      // Close on whatever takes the weight: the post, then the seat.
      const braced=outer?(plane?ramp(.36,.42):ramp(.27,.35))*(1-ramp(.5,.58)):ramp(.38,.45)*(1-ramp(.72,.8));
      const latchGrip=outer?ramp(.08,.15)*(1-(plane?ramp(.19,.235):ramp(.24,.33))):0;
      const grab=outer&&plane?close:0;
      const hold=outer&&plane?ramp(.88,.98):ramp(.55,.72);
      // Elbows stay under a high grip instead of winging out beside the head.
      // Reaching back to the seat, the free elbow goes out to the side.
      grasp(l,hand,fingers,Math.min(1,.53*latchGrip+.45*grab+.67*hold+.62*braced),ramp(0,.12),
        .55*swell(t,.16,.38,.66),outer?(plane?-1.39*swell(t,.22,.42,.62):0):1.2*swell(t,.3,.5,.95));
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

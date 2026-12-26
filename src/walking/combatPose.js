import * as T from 'three';
import { createArmHinge } from './armHinge.js';
import { SETTLED } from './reaction.js';

const ease=T.MathUtils.smootherstep;
const pitch=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0),roll=new T.Vector3(0,0,1);
const bell=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));

// Angles in the runner's facing frame. The hips make contact first,
// followed by the back, shoulders and head. The far knee stays bent.
// time   hip   ribs  head    thigh/shin x2     upper/lower arm  flare  drift
const keys=[
  [0,     .02, -.05,  .02,    .11,-.13, .08,-.10,    .10,.64,     .16, 0],
  [.13,   .10,  .21,  .12,    .24,-.14, .20,-.17,    .28,1.13,    .28,.08],
  [.29,   .32,  .17,  .04,    .82,-.36, .95,-.51,   -.12,.72,     .48,.41],
  [.43,   .60,  .12, -.06,   1.60, .08,1.81,-.14,   -.30,.06,     .65,.83],
  [.54,   .94,  .41,  .08,   2.01, .72,2.35, .44,    .10,.12,     .79,1],
  [.62,  1.25,  .94,  .48,   2.14, .78,2.36, .63,    .62,.84,     .92,1.02],
  [.76,  1.54, 1.60, 1.15,   1.95,1.14,2.34, .72,   1.34,1.52,    .74,1],
  [.84,  1.52, 1.48, 1.60,   1.81,1.30,2.26, .79,   1.52,1.42,    .60,1],
  [.94,  1.51, 1.55, 1.33,   1.69,1.39,2.18, .86,   1.43,1.57,    .55,1],
  [1.14, 1.53, 1.55, 1.50,   1.66,1.41,2.12, .92,   1.48,1.51,    .52,1]
];
// Getting up runs on its own progress: roll onto one side, sit on a hip
// with a palm down, come over the rear knee and drive up the front leg.
// Leans are positive backwards, bank and twist lead to the support side.
// time   hip    ribs   head   bank twist  hip height
const rise=[
  [0,    1.53, 1.55, 1.50,  0,   0,  .17],
  [.2,   1.10, 1.14,  .92, .52, .16, .185],
  [.36,   .36,  .02, -.02, .54, .26, .205],
  [.49,  -.48,-1.22, -.42, .30, .18, .33],
  [.6,   -.55,-1.25, -.40, .18, .10, .43],
  [.76,  -.26, -.55, -.10,  0,   0,  .72],
  [1,     .02, -.05,  .02,  0,   0,  .92]
];
function curve(keys,i,t,k) {
  const a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)];
  const w=c[0]-b[0],u=Math.min(1,(t-b[0])/w);
  const m=(c[k]-a[k])/(c[0]-a[0]),n=(d[k]-b[k])/(d[0]-b[0]);
  return b[k]+(c[k]-b[k])*u*u*(3-2*u)+w*u*(1-u)*(m*(1-u)-n*u);
}

// Reconstruct each target from bind space so the last stride, draw
// or reload can blend out without biasing the final resting position.
export function createFallPose(model,mesh,pelvis,
    spine,chest,neck,head,
    arms,legs,seat,place,{reachFree,orientPalm}) {
  const q=new T.Quaternion(),rot=new T.Quaternion(),parent=new T.Quaternion();
  const mat=new T.Matrix4(),center=new T.Vector3(),base=new T.Vector3(),angles=new Float64Array(keys[0].length);
  const blink=mesh.morphTargetDictionary?.blink;
  const bind=(bone)=>{
    const index=mesh.skeleton.bones.indexOf(bone);
    const rest=new T.Quaternion();
    mat.copy(mesh.skeleton.boneInverses[index]).invert().decompose(base,rest,center);
    rest.normalize();
    return (angle,yaw,bank,weight)=>{
      q.setFromAxisAngle(up,yaw).multiply(rot.setFromAxisAngle(roll,bank))
        .multiply(rot.setFromAxisAngle(pitch,-angle)).multiply(rest);
      q.premultiply(bone.parent.getWorldQuaternion(parent).invert());
      bone.quaternion.slerp(q.normalize(),weight).normalize();
    };
  };
  const hips=bind(pelvis),lumbar=bind(spine.parent),back=bind(spine),ribs=bind(chest);
  const throat=bind(neck),skull=bind(head);
  const limbs=legs.map((f,i)=>{
    const upper=arms[i],lower=upper.children[0],hand=lower.children[0];
    return {thigh:bind(f.hip),shin:bind(f.knee),foot:bind(f.ankle),toe:bind(f.toe),
      collar:bind(upper.parent),arm:bind(upper),forearm:bind(lower),wrist:bind(hand),hand,hinge:createArmHinge(hand)};
  });
  const rising=new Float64Array(rise[0].length);
  const goal=new T.Vector3(),point=new T.Vector3(),ahead=new T.Vector3(),side=new T.Vector3();
  const palm={yaw:0},held=new T.Quaternion();
  // Move the wrist, then keep the palm it arrived with on the forearm.
  function reach(j,yaw,at,weight,guide){
    limbs[j].hand.getWorldQuaternion(held);
    reachFree(j,yaw,at,weight,guide);
    limbs[j].hinge.turn(held,1);
  }
  // Plant what carries the weight. Feet and the support palm hold fixed
  // points on the floor while the hips travel over them.
  function getUp(w,r,p,yaw){
    const S=-r.hand,floor=w.groundY+r.lift;
    const front=S>0 ? 1 : 0,support=S>0 ? 0 : 1;
    ahead.set(Math.sin(yaw),0,Math.cos(yaw));
    side.set(Math.cos(yaw),0,-Math.sin(yaw)).multiplyScalar(S);
    const lifted=ease(p,.22,.36)*(1-ease(p,.82,.97));
    if(lifted){
      pelvis.getWorldPosition(center);
      model.position.y+=(floor+rising[6]-center.y)*lifted;
    }
    const step=ease(p,.64,.86),sit=1-ease(p,.3,.5);
    for(let k=0;k<2;k++){
      const lead=k===0,j=lead ? front : 1-front,f=legs[j],l=limbs[j];
      const weight=ease(p,lead ? .12 : .08,lead ? .34 : .3)*(1-ease(p,.84,.99));
      if(!weight)continue;
      // The front shoe stays flat. The rear knee rests on the floor,
      // out to the side while sitting and then under the hips, until
      // the front leg holds the body and the foot steps through.
      let knee=yaw-S*.16;
      if(lead)goal.set(w.x,floor+.086,w.z).addScaledVector(ahead,Math.min(.12,.42-r.retreat)).addScaledVector(side,-.13);
      else{
        knee=yaw+S*1.2*sit;
        f.hip.getWorldPosition(center);
        const drop=Math.min(f.thigh,Math.max(0,center.y-floor-.075)),out=Math.sqrt(f.thigh**2-drop**2);
        // The shin lies inward while sitting and swings back to kneel.
        point.copy(ahead).multiplyScalar(sit-1).addScaledVector(side,-sit).normalize();
        goal.set(center.x+Math.sin(knee)*out,floor+.09+.1*(1-sit),center.z+Math.cos(knee)*out)
          .addScaledVector(point,f.shin*.97);
        point.set(w.x,floor+.086,w.z).addScaledVector(side,.11);
        goal.lerp(point,step);
        goal.y+=.11*Math.sin(Math.PI*step);
      }
      f.ankle.getWorldPosition(f.target).lerp(goal,weight);
      place(f,weight,knee);
      const toes=lead ? 0 : -1.05*(1-sit)*(1-step);
      l.foot(toes,yaw+(lead ? -S*.12 : S*.1),0,weight);
      l.toe(toes*.3,yaw+(lead ? -S*.12 : S*.1),0,weight);
    }
    // The palm goes down beside the hip and is the last thing to leave.
    const down=ease(p,.05,.47)*(1-ease(p,.6,.86));
    if(down){
      palm.yaw=yaw+S*1.5;
      point.set(w.x,floor+.01,w.z).addScaledVector(ahead,.1-r.retreat).addScaledVector(side,.45);
      reach(support,palm.yaw,point,down,.3);
      orientPalm(palm,support,1-Math.sqrt(1-ease(p,.02,.55)*(1-ease(p,.6,.86))));
    }
    // The free arm reaches ahead as the counterweight for the drive.
    const steady=ease(p,.24,.46)*(1-ease(p,.68,.9));
    if(steady){
      arms[1-support].getWorldPosition(point);
      point.addScaledVector(ahead,.33).addScaledVector(side,-.08);
      point.y-=.3;
      reach(1-support,yaw,point,steady,-.4);
    }
  }
  return (w,r)=>{
    const t=r.fall;
    let i=0;
    while(i<keys.length-2 && keys[i+1][0]<t)i++;
    for(let j=1;j<angles.length;j++)angles[j]=curve(keys,i,t,j);
    const blend=ease(t,0,.29),hand=r.hand,yaw=w.yaw+r.heading*ease(t,.04,.69);
    const up=r.rising,falling=1-up,p=up ? Math.max(0,1-t/SETTLED) : 0;
    // The resting head roll and chin lift ease away as the rise begins.
    const settle=up ? 1-ease(p,0,.3) : 1;
    let bank=0,twist=0;
    if(up){
      let n=0;
      while(n<rise.length-2 && rise[n+1][0]<p)n++;
      for(let j=1;j<rising.length;j++)rising[j]=curve(rise,n,p,j);
      angles[1]=rising[1];angles[2]=rising[2];angles[3]=rising[3];
      bank=hand*rising[4];twist=-hand*rising[5];
    }
    const hip=angles[1],body=angles[2],look=angles[3],turn=hand*(.15-.10*ease(t,.51,.92))*settle+twist;
    // Roll onto the hip, then the side, shoulder and head. The shot's
    // direction bends the way down and is gone once the body is flat.
    const flung=bell(t,.04,.3,.48,.86)*falling;
    const away=-r.fromSide*flung;
    const hipTilt=hand*.17*bell(t,.09,.42,.48,.76)*falling+away*.2;
    const tilt=hand*.2*bell(t,.2,.6,.64,.9)*falling+away*.3;
    const headTilt=hand*.15*bell(t,.34,.72,.76,1.08)*falling+away*.2;
    const swivel=hand*.3*bell(t,.08,.38,.52,.92)*falling+away*.3;
    // Shot from behind, the chest folds forward before the legs go.
    const shove=r.fromBack*flung*(r.fromBack>0 ? .24 : .46);
    // Legs and the free arm rebound once after the back is down.
    const after=Math.max(0,t-.74);
    const bounce=Math.sin(after*19)*Math.exp(-after*8)*(1-ease(t,1,1.14))*falling;
    const brace=bell(t,.16,.4,.56,.82)*falling;
    // A bumper hit carries a second set of angular impulses through
    // the ribs, elbows and knees, including the rebound off the ground.
    angles[4]+=r.kick*.56;angles[6]-=r.kick*.34;
    angles[5]+=r.kick*.82;angles[7]-=r.kick*.54;
    angles[8]+=r.fling*.44;angles[9]+=r.fling*.81;
    angles[10]+=r.fling*.37;
    hips(hip+shove*.3,yaw+swivel+twist*.4,hipTilt+bank*.55,blend);
    lumbar(.5*(body+hip)+shove*.6,yaw+swivel*.8+twist*.7,(hipTilt+tilt)*.5+bank*.8,blend);
    back(body+shove,yaw+turn*.5+swivel*.55,tilt+bank,blend);
    ribs(body+r.tilt+shove*1.2,yaw+turn+swivel*.3,tilt+bank+r.tilt*hand*.6,blend);
    const rest=ease(t,.63,.82);
    throat(.44*body+.56*look+.39*rest*settle+shove*.4,yaw+turn+swivel*.2,headTilt+bank*.5,blend);
    skull(look+.09*rest*settle,yaw+turn,headTilt+bank*.3+.42*hand*ease(t,.6,.95)*settle,blend);
    for(let j=0;j<2;j++){
      const l=limbs[j],sign=j===0 ? 1 : -1;
      const bent=sign===hand,k=bent ? 6 : 4;
      const outward=sign*(bent?.29:.19)*ease(t,.07,.71);
      const compression=ease(t,.33,.55)*(1-ease(t,.55,.82));
      // One knee gives first, so the hips drop off to that side.
      const give=(bent?.34:-.1)*bell(t,.02,.16,.24,.46);
      const kickup=bounce*(bent?.07:.15);
      l.thigh(angles[k]+.14*compression+give+kickup,yaw+outward,sign*.08,blend);
      l.shin(angles[k+1]+.18*compression+(bent?.20:.075)*ease(t,.68,1)-give+kickup*.6,yaw+outward*.81,0,blend);
      const heel=ease(t,bent?.61:.42,1.05)*(bent?.42:1.14);
      l.foot(heel,yaw+outward*1.37,sign*.18*heel,blend);
      l.toe(heel,yaw+outward*1.37,sign*.18*heel,blend);
      l.collar(body,yaw+turn,tilt,blend);
      const flare=angles[10]*(bent?.69:1.12);
      const lay=ease(t,.47,.76);
      const armYaw=yaw+sign*(bent?-.43:.21)*lay;
      const wristYaw=yaw+sign*(bent?-.66:-.34)*lay;
      // One arm stretches back for the floor while the other trails.
      const upperSwing=brace*(bent?-.3:.6)+bounce*(bent?0:.2);
      const lowerSwing=brace*(bent?-.34:.45)+bounce*(bent?0:.26);
      const braced=angles[9]+lowerSwing;
      l.arm(angles[8]-.31*lay+upperSwing,armYaw,sign*(flare-.79)*(1-lay),blend);
      l.forearm(braced-.50*lay+.31*ease(t,.43,.6)*(1-ease(t,.63,.81)),wristYaw,sign*(flare-.75)*(1-lay),blend);
      l.wrist(braced-.40*lay+.34*ease(t,.43,.6)*(1-ease(t,.63,.81)),wristYaw,sign*(flare-.71)*(1-lay),blend);
      // Keep the animated wrist location through the brace and bounce.
      // Roll the shoulder and lower arm independently under the sleeve.
      l.hand.getWorldQuaternion(q);
      l.hinge.align();
      l.hinge.turn(q,1);
    }
    // Center the pelvis independently of the incoming stride. The same
    // skinned hull as a parkour roll picks the support point at each angle.
    pelvis.getWorldPosition(center);
    const slide=r.retreat*angles[11];
    const tuck=ease(t,.04,.5);
    base.set(w.x+r.insetX*tuck-Math.sin(yaw)*slide,center.y,w.z+r.insetZ*tuck-Math.cos(yaw)*slide);
    model.position.addScaledVector(base.sub(center),blend);
    seat(w,t);
    model.position.y+=r.lift;
    if(up)getUp(w,r,p,yaw);
    if(blink!==undefined && mesh.morphTargetInfluences)mesh.morphTargetInfluences[blink]=ease(t,.08,.21);
  };
}

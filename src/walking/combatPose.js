import * as T from 'three';
import { createArmHinge } from './armHinge.js';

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
function curve(i,t,k) {
  const a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(i+2,keys.length-1)];
  const w=c[0]-b[0],u=Math.min(1,(t-b[0])/w);
  const m=(c[k]-a[k])/(c[0]-a[0]),n=(d[k]-b[k])/(d[0]-b[0]);
  return b[k]+(c[k]-b[k])*u*u*(3-2*u)+w*u*(1-u)*(m*(1-u)-n*u);
}

// Reconstruct each target from bind space so the last stride, draw
// or reload can blend out without biasing the final resting position.
export function createFallPose(model,mesh,pelvis,
    spine,chest,neck,head,
    arms,legs,seat) {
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
  return (w,r)=>{
    const t=r.fall;
    let i=0;
    while(i<keys.length-2 && keys[i+1][0]<t)i++;
    for(let j=1;j<angles.length;j++)angles[j]=curve(i,t,j);
    const blend=ease(t,0,.29),hand=r.hand,yaw=w.yaw+r.heading*ease(t,.04,.69);
    const hip=angles[1],body=angles[2],look=angles[3],turn=hand*(.15-.10*ease(t,.51,.92));
    // Roll onto the hip, then the side, shoulder and head. The shot's
    // direction bends the way down and is gone once the body is flat.
    const flung=bell(t,.04,.3,.48,.86);
    const away=-r.fromSide*flung;
    const hipTilt=hand*.17*bell(t,.09,.42,.48,.76)+away*.2;
    const tilt=hand*.2*bell(t,.2,.6,.64,.9)+away*.3;
    const headTilt=hand*.15*bell(t,.34,.72,.76,1.08)+away*.2;
    const swivel=hand*.3*bell(t,.08,.38,.52,.92)+away*.3;
    // Shot from behind, the chest folds forward before the legs go.
    const shove=r.fromBack*flung*(r.fromBack>0 ? .24 : .46);
    // Legs and the free arm rebound once after the back is down.
    const after=Math.max(0,t-.74);
    const bounce=Math.sin(after*19)*Math.exp(-after*8)*(1-ease(t,1,1.14));
    const reach=bell(t,.16,.4,.56,.82);
    // A bumper hit carries a second set of angular impulses through
    // the ribs, elbows and knees, including the rebound off the ground.
    angles[4]+=r.kick*.56;angles[6]-=r.kick*.34;
    angles[5]+=r.kick*.82;angles[7]-=r.kick*.54;
    angles[8]+=r.fling*.44;angles[9]+=r.fling*.81;
    angles[10]+=r.fling*.37;
    // Getting up is not the fall run backwards: roll onto one side, draw
    // a knee under, then bring the chest over it and push up.
    const onSide=r.rising*bell(t,.32,.66,.84,1.16);
    const drive=r.rising*bell(t,.02,.24,.48,.8);
    const sideways=hand*.82*onSide, fold=drive*.6;
    hips(hip+shove*.3-fold*.25,yaw+swivel,hipTilt+sideways,blend);
    lumbar(.5*(body+hip)+shove*.6-fold*.6,yaw+swivel*.8,(hipTilt+tilt)*.5+sideways,blend);
    back(body+shove-fold*.85,yaw+turn*.5+swivel*.55,tilt+sideways,blend);
    ribs(body+r.tilt+shove*1.2-fold,yaw+turn+swivel*.3,tilt+sideways+r.tilt*hand*.6,blend);
    const rest=ease(t,.63,.82);
    throat(.44*body+.56*look+.39*rest+shove*.4-fold*.5,yaw+turn+swivel*.2,headTilt+sideways,blend);
    skull(look+.09*rest-fold*.25,yaw+turn,headTilt+sideways+.42*hand*ease(t,.6,.95),blend);
    for(let j=0;j<2;j++){
      const l=limbs[j],sign=j===0 ? 1 : -1;
      const bent=sign===hand,k=bent ? 6 : 4;
      const outward=sign*(bent?.29:.19)*ease(t,.07,.71);
      const compression=ease(t,.33,.55)*(1-ease(t,.55,.82));
      // One knee gives first, so the hips drop off to that side.
      const give=(bent?.34:-.1)*bell(t,.02,.16,.24,.46);
      const kickup=bounce*(bent?.07:.15);
      // One foot steps under to drive while the other knee trails.
      const tuckIn=onSide*(bent?.25:.08), stride=drive*(bent?-.34:-.16);
      l.thigh(angles[k]+.14*compression+give+kickup+tuckIn+stride,yaw+outward,sign*.08,blend);
      l.shin(angles[k+1]+.18*compression+(bent?.20:.075)*ease(t,.68,1)-give+kickup*.6
        -tuckIn*.2+drive*(bent?.32:-.2),yaw+outward*.81,0,blend);
      const heel=ease(t,bent?.61:.42,1.05)*(bent?.42:1.14);
      l.foot(heel,yaw+outward*1.37,sign*.18*heel,blend);
      l.toe(heel,yaw+outward*1.37,sign*.18*heel,blend);
      l.collar(body,yaw+turn,tilt,blend);
      const flare=angles[10]*(bent?.69:1.12);
      const lay=ease(t,.47,.76);
      const armYaw=yaw+sign*(bent?-.43:.21)*lay;
      const wristYaw=yaw+sign*(bent?-.66:-.34)*lay;
      // One arm stretches back for the floor while the other trails.
      const upperSwing=reach*(bent?-.3:.6)+bounce*(bent?0:.2);
      const lowerSwing=reach*(bent?-.34:.45)+bounce*(bent?0:.26);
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
    if(blink!==undefined && mesh.morphTargetInfluences)mesh.morphTargetInfluences[blink]=ease(t,.08,.21);
  };
}

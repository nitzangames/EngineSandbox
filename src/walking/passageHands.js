import { Matrix4, Quaternion, Vector3 } from 'three';
import { smooth } from '../balance.js';
import { createArmHinge } from './armHinge.js';

// The surface normal points from the contact into the hand. Calibrate the
// fingers once. A block hand uses the same palm frame without finger joints.
export function passageHands(hands,vault,aim) {
  const across=new Vector3(), along=new Vector3(), target=new Vector3();
  const axis=new Vector3(), current=new Vector3(), jointPoint=new Vector3();
  const forearm=new Vector3(), twist=new Quaternion(), neutral=new Quaternion();
  const arms=hands.map(createArmHinge);
  const shoulderQ=new Quaternion(), elbowQ=new Quaternion(), follow=new Quaternion();
  const matrix=new Matrix4(), rotation=new Quaternion(), base=new Quaternion(), parent=new Quaternion();
  const fingers=vault.palms.map((p,i)=>p.fingers.map(joint=>{
    const name=joint.name;
    const spread=name.startsWith('thumb') ? -.92 : name.startsWith('index') ? -.14 :
      name.startsWith('middle') ? 0 : name.startsWith('ring') ? .115 : .23;
    return {joint,spread:spread*(i ? -1 : 1),tip:joint.parent!==hands[i],
      flex:spread<-.5 ? .44 : .84+spread};
  }));
  const pads=vault.palms.map(p=>p.fingers.length ? .037 : .050);
  // What a followed hand showed last tick: joints, and the forearm roll.
  const shown=hands.map(()=>[new Quaternion(),new Quaternion()]);
  const rolled=new Float64Array(2), seen=new Float64Array(2).fill(Infinity);
  const other=new Quaternion();

  // Blend from the gait along whichever way round stays with the last
  // tick. The shortest way changes sides as the two pass half a turn.
  function carry(joint,from,weight,last,fresh){
    const solved=joint.quaternion;
    let d=solved.dot(from), sign=d<0 ? -1 : 1;
    d=Math.min(1,d*sign);
    let best=-1;
    for(let way=0;way<(fresh ? 1 : 2);way++){
      const flip=way ? -sign : sign, angle=Math.acos(way ? -d : d), sine=Math.sin(angle);
      const a=sine<1e-4 ? weight : Math.sin(weight*angle)/sine;
      const b=sine<1e-4 ? 1-weight : Math.sin((1-weight)*angle)/sine;
      other.set(solved.x*a+from.x*b*flip,solved.y*a+from.y*b*flip,
        solved.z*a+from.z*b*flip,solved.w*a+from.w*b*flip).normalize();
      const near=Math.abs(other.dot(last));
      if(fresh || near>best){best=near;follow.copy(other);}
    }
    solved.copy(follow);
    last.copy(follow);
  }

  // First reach a world-space wrist position. Then rotate the palm into
  // the contact and lead with the index finger as the wrist peels away.
  // A hand raised far from its gait pose passes `followed`.
  // `lean` is how far a hand on a wall turns its fingers along the forearm.
  function place(i,w,point,weight,normal,direction,pitch,curl,fan,out,down,ahead,wall=false,followed=false,lean=.81,slack=.055) {
    if(weight<=0)return;
    const hand=hands[i];
    const arm=arms[i], {shaft,elbow,shoulder}=arm;
    base.copy(hand.quaternion);
    shoulderQ.copy(shoulder.quaternion);
    elbowQ.copy(elbow.quaternion);
    // A hand on a wall stops `slack` short of a locked elbow, which can jump.
    vault.guideArm(i,w.yaw,point,1,out,down,ahead,wall ? slack : .004);
    arm.align();
    elbow.getWorldQuaternion(parent);
    // On a wall, follow the projection of the forearm onto the contact.
    // A small bias toward the intended reach steadies the fingertips.
    if(wall)direction.lerp(forearm.copy(shaft).applyQuaternion(parent),lean);
    across.crossVectors(normal,direction).normalize();
    along.crossVectors(across,normal);
    rotation.setFromRotationMatrix(matrix.makeBasis(across,normal,along)).multiply(vault.palms[i].frame);
    rotation.premultiply(twist.setFromAxisAngle(across,pitch));
    const followPalm=!wall && weight<.91;
    if(followPalm)follow.copy(rotation).invert();
    // Pronation belongs to the lower arm. Split the desired local
    // rotation about its shaft before blending the swing at the wrist.
    rotation.premultiply(parent.invert());
    arm.split(rotation,twist);
    if(!followed){
      elbow.quaternion.slerp(elbowQ,1-weight).multiply(twist.slerp(neutral,1-weight));
      shoulder.quaternion.slerp(shoulderQ,1-weight);
    }else{
      // A new reach, or one that skipped a tick, starts over.
      const since=w.actionTime-seen[i], fresh=weight<.02 || !(since>=0 && since<.1);
      seen[i]=w.actionTime;
      // Scale the whole roll followed from the start, past half a turn too.
      let roll=2*Math.atan2(twist.x*shaft.x+twist.y*shaft.y+twist.z*shaft.z,twist.w);
      roll-=2*Math.PI*Math.round((roll-(fresh ? 0 : rolled[i]))/(2*Math.PI));
      rolled[i]=roll;
      carry(elbow,elbowQ,weight,shown[i][0],fresh);
      elbow.quaternion.multiply(twist.setFromAxisAngle(shaft,roll*weight));
      carry(shoulder,shoulderQ,weight,shown[i][1],fresh);
    }
    // Bring the palm flat only after the forearm has swung into line.
    hand.quaternion.slerpQuaternions(base,rotation,weight*weight);
    // During a peel the hand frame rotates away from the contact. Carry
    // the finger targets with it until the palm reaches the surface.
    if(followPalm)follow.premultiply(hand.getWorldQuaternion(parent)).slerp(neutral,smooth(.36,.91,weight));
    for(const f of fingers[i]){
      const joint=f.joint, child=joint.children[0];
      joint.getWorldPosition(jointPoint);
      child.getWorldPosition(current).sub(jointPoint).normalize();
      const flex=pitch+curl*f.flex*(f.tip ? 1.62 : .68);
      axis.copy(along).multiplyScalar(Math.cos(flex)).addScaledVector(normal,-Math.sin(flex));
      target.copy(axis).addScaledVector(across,f.spread*fan*(f.tip ? .78 : 1)).normalize();
      if(followPalm)target.applyQuaternion(follow);
      current.lerp(target,weight).normalize();
      aim(joint,child,jointPoint.add(current));
    }
  }
  return {place,pads};
}

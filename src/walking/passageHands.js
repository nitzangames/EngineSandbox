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

  // First reach a world-space wrist position. Then rotate the palm into
  // the contact and lead with the index finger as the wrist peels away.
  function place(i,w,point,weight,normal,direction,pitch,curl,fan,out,down,ahead,wall=false) {
    if(weight<=0)return;
    const hand=hands[i];
    const arm=arms[i], {shaft,elbow,shoulder}=arm;
    base.copy(hand.quaternion);
    shoulderQ.copy(shoulder.quaternion);
    elbowQ.copy(elbow.quaternion);
    vault.guideArm(i,w.yaw,point,1,out,down,ahead,.004);
    arm.align();
    elbow.getWorldQuaternion(parent);
    // On a wall, follow the projection of the forearm onto the contact.
    // A small bias toward the intended reach steadies the fingertips.
    if(wall)direction.lerp(forearm.copy(shaft).applyQuaternion(parent),.81);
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
    elbow.quaternion.slerp(elbowQ,1-weight).multiply(twist.slerp(neutral,1-weight));
    shoulder.quaternion.slerp(shoulderQ,1-weight);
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

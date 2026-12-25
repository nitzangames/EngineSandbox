import { Matrix4, Quaternion, Vector3 } from 'three';

// The surface normal points from the contact into the hand. Calibrate the
// fingers once. A block hand uses the same palm frame without finger joints.
export function passageHands(hands,vault,aim) {
  const across=new Vector3(), along=new Vector3(), target=new Vector3();
  const axis=new Vector3(), current=new Vector3(), jointPoint=new Vector3();
  const forearm=new Vector3(), twist=new Quaternion(), neutral=new Quaternion();
  // Measure the relaxed bend in upper-arm space on each rig. Preserve
  // that hinge even when the wrist reaches around behind the body.
  const arms=hands.map(hand=>{
    const elbow=hand.parent, shoulder=elbow.parent;
    const shaft=hand.position.clone().normalize();
    const upper=elbow.position.clone().normalize();
    const lower=shaft.clone().applyQuaternion(elbow.quaternion);
    const hinge=new Vector3().crossVectors(upper,lower).normalize();
    const straight=new Quaternion().setFromUnitVectors(lower,upper).multiply(elbow.quaternion);
    return {upper,shaft,hinge,straight,shoulder,elbow};
  });
  const bend=new Vector3(), shoulderQ=new Quaternion(), elbowQ=new Quaternion();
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
    if(wall){
      const {upper,shaft,hinge,straight,elbow,shoulder}=arms[i];
      base.copy(hand.quaternion);
      shoulderQ.copy(shoulder.quaternion);
      elbowQ.copy(elbow.quaternion);
      vault.guideArm(i,w.yaw,point,1,out,down,ahead,.004);
      // Rotate the upper arm to put its hinge in the solved bend plane.
      // Flex the elbow on that hinge, leaving only pronation to the palm.
      forearm.copy(shaft).applyQuaternion(elbow.quaternion);
      const flex=upper.angleTo(forearm);
      bend.crossVectors(upper,forearm).normalize();
      shoulder.quaternion.multiply(twist.setFromUnitVectors(hinge,bend));
      elbow.quaternion.setFromAxisAngle(hinge,flex).multiply(straight);
      forearm.copy(shaft).applyQuaternion(elbow.getWorldQuaternion(parent));
      // The cross product below removes the component into the wall.
      // A small bias toward the intended reach steadies the fingertips.
      direction.lerp(forearm,.81);
    }else{
      hand.getWorldQuaternion(base);
      vault.guideArm(i,w.yaw,point,weight,out,down,ahead);
    }
    across.crossVectors(normal,direction).normalize();
    along.crossVectors(across,normal);
    rotation.setFromRotationMatrix(matrix.makeBasis(across,normal,along)).multiply(vault.palms[i].frame);
    rotation.premultiply(twist.setFromAxisAngle(across,pitch));
    if(wall){
      // Pronation belongs to the lower arm. Split the desired local
      // rotation about its shaft before blending the swing at the wrist.
      rotation.premultiply(parent.invert());
      const {elbow,shoulder,shaft}=arms[i];
      const d=rotation.x*shaft.x+rotation.y*shaft.y+rotation.z*shaft.z;
      twist.set(shaft.x*d,shaft.y*d,shaft.z*d,rotation.w).normalize();
      rotation.premultiply(twist.invert());
      elbow.quaternion.slerp(elbowQ,1-weight).multiply(twist.invert().slerp(neutral,1-weight));
      shoulder.quaternion.slerp(shoulderQ,1-weight);
      // Bring the palm flat only after the forearm has swung into line.
      hand.quaternion.slerpQuaternions(base,rotation,weight*weight);
    }else{
      hand.quaternion.slerpQuaternions(base,rotation,weight)
        .premultiply(hand.parent.getWorldQuaternion(parent).invert());
    }
    for(const f of fingers[i]){
      const joint=f.joint, child=joint.children[0];
      joint.getWorldPosition(jointPoint);
      child.getWorldPosition(current).sub(jointPoint).normalize();
      const flex=pitch+curl*f.flex*(f.tip ? 1.62 : .68);
      axis.copy(along).multiplyScalar(Math.cos(flex)).addScaledVector(normal,-Math.sin(flex));
      target.copy(axis).addScaledVector(across,f.spread*fan*(f.tip ? .78 : 1)).normalize();
      current.lerp(target,weight).normalize();
      aim(joint,child,jointPoint.add(current));
    }
  }
  return {place,pads};
}

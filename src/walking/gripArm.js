import { Quaternion, Vector3 } from 'three';
import { createArmHinge } from './armHinge.js';

// Preserve the contact at the middle knuckle. The wrist can then circle it
// as the stock rises, the gun changes shoulders or a magazine comes free.
export function createGripArm(hand) {
  const arm=createArmHinge(hand);
  const {shoulder,elbow,shaft}=arm;
  const middle=hand.children.find(f=>f.name.startsWith('middle_01'));
  const fingers=middle ? middle.position.clone().normalize() : shaft;
  const length=middle ? middle.position.length() : .077;
  const anchor=new Vector3(), original=new Vector3(), direction=new Vector3(), forearm=new Vector3();
  const shoulderQ=new Quaternion(), elbowQ=new Quaternion(), world=new Quaternion();
  const turn=new Quaternion(), twist=new Quaternion();
  // Forearm roll taken last tick, to carry on the same way past half a turn.
  let roll=NaN;
  // The palm turn belongs to the forearm, as in the hinge's own turn. Part
  // way onto a grip it must not swap sides when the roll passes half a turn.
  function rollOnto(palm,weight){
    twist.copy(elbow.getWorldQuaternion(world)).invert();
    original.copy(shaft);
    turn.copy(palm).premultiply(twist);
    arm.split(turn,twist);
    let angle=2*Math.atan2(original.x*twist.x+original.y*twist.y+original.z*twist.z,twist.w);
    angle-=Math.PI*2*Math.round(angle/(Math.PI*2));
    if(middle && weight<1 && !Number.isNaN(roll))angle+=Math.PI*2*Math.round((roll-angle)/(Math.PI*2));
    roll=angle;
    elbow.quaternion.multiply(twist.setFromAxisAngle(original,angle*weight));
    hand.quaternion.slerp(turn,weight);
  }

  function grip(arms,i,yaw,target,weight,guide,palm){
    if(!weight){roll=NaN;return;}
    shoulderQ.copy(shoulder.quaternion);
    elbowQ.copy(elbow.quaternion);
    original.copy(fingers).applyQuaternion(palm);
    anchor.copy(target).addScaledVector(original,length);
    arms.reach(i,yaw,target,weight,guide);
    // Use the forearm to set a comfortable wrist angle. Project back to
    // the same grip before solving the arm again from its sampled pose.
    forearm.copy(shaft).applyQuaternion(elbow.getWorldQuaternion(world));
    const angle=forearm.angleTo(original);
    if(angle>.30){
      // Ease into a 29 degree limit without a hard stop during recoil.
      const bend=.30+.21*Math.tanh((angle-.30)/.21);
      turn.identity().slerp(twist.setFromUnitVectors(original,forearm),weight*(1-bend/angle));
      palm.premultiply(turn);
      direction.copy(original).applyQuaternion(turn);
      target.copy(anchor).addScaledVector(direction,-length);
      shoulder.quaternion.copy(shoulderQ);
      elbow.quaternion.copy(elbowQ);
      arms.reach(i,yaw,target,weight,guide);
    }
    arm.align();
    rollOnto(palm,weight);
  }
  grip.reset=()=>{roll=NaN;};
  return grip;
}

import { Quaternion, Vector3 } from 'three';

// Preserve the contact at the middle knuckle. The wrist can then circle it
// as the stock rises, the gun changes shoulders or a magazine comes free.
export function createGripArm(hand,arm) {
  const {shoulder,elbow,shaft}=arm;
  const middle=hand.children.find(f=>f.name.startsWith('middle_01'));
  const fingers=middle ? middle.position.clone().normalize() : shaft;
  const length=middle ? middle.position.length() : .077;
  const anchor=new Vector3(), original=new Vector3(), direction=new Vector3(), forearm=new Vector3();
  const shoulderQ=new Quaternion(), elbowQ=new Quaternion(), world=new Quaternion();
  const turn=new Quaternion(), twist=new Quaternion();

  return (arms,i,yaw,target,weight,guide,palm,brace)=>{
    if(!weight)return;
    shoulderQ.copy(shoulder.quaternion);
    elbowQ.copy(elbow.quaternion);
    original.copy(fingers).applyQuaternion(palm);
    anchor.copy(target).addScaledVector(original,length);
    arms.reach(i,yaw,target,weight,guide);
    // Use the forearm to set a comfortable wrist angle. Project back to
    // the same grip before solving the arm again from its sampled pose.
    forearm.copy(shaft).applyQuaternion(elbow.getWorldQuaternion(world));
    const angle=forearm.angleTo(original);
    // A bracing hand has a wall contact instead of a gun socket.
    if(angle>.30 && brace<1){
      // Ease into a 29 degree limit without a hard stop during recoil.
      const bend=.30+.21*Math.tanh((angle-.30)/.21);
      turn.identity().slerp(twist.setFromUnitVectors(original,forearm),(1-brace)*weight*(1-bend/angle));
      palm.premultiply(turn);
      direction.copy(original).applyQuaternion(turn);
      target.copy(anchor).addScaledVector(direction,-length);
      shoulder.quaternion.copy(shoulderQ);
      elbow.quaternion.copy(elbowQ);
      arms.reach(i,yaw,target,weight,guide);
    }
    arm.align();
    arm.turn(palm,weight);
  };
}

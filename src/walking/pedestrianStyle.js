import { MathUtils, Quaternion, Vector3 } from 'three';
import { createArmHinge } from './armHinge.js';

// The shared gait clip makes a crowd march as one person. This layer sits on
// top of it, chosen by each pedestrian's appearance index. It turns joints
// above the ankles only, so stride and foot plants stay with the gait.
// forward lean, chest slump, chin drop, extra arm swing, left/right swing
// bias, elbow bend, arm carriage out from the body, hip drop, hip twist
const manners=[
  [ .07, .02,-.02, .12, .04,.12,-.04,.55,.11],
  [-.02, .08, .05,-.20, .05,.02, .02,.80,.06],
  [-.05,-.03,-.06, .03,-.05,.06, .03,.35,.13],
  [ .12, .11, .09,-.28, .03,.14,-.03,.30,.04],
  [-.06,-.01,-.04, .16, .10,.06, .08,.85,.15],
  [ .03, .05, .00,-.06,-.09,.24,-.01,.65,.09],
  [ .09, .00, .03, .08,-.03,.08, .05,.45,.08],
  [-.01, .03,-.01,-.14, .07,.10, .00,.70,.12]
];
const {clamp}=MathUtils;

export function createPedestrianStyle(model,index){
  const [lean,slump,chin,swing,bias,bend,carriage,drop,twist]=manners[index%manners.length];
  const bone=name=>model.getObjectByName(name);
  const hips=bone('hips'),spine=bone('spine1'),chest=bone('chest'),neck=bone('neck');
  const thighs=[bone('thigh_L'),bone('thigh_R')],feet=[bone('foot_L'),bone('foot_R')];
  const uppers=[bone('upperarm_L'),bone('upperarm_R')];
  const arms=[createArmHinge(bone('hand_L')),createArmHinge(bone('hand_R'))];
  const forward=new Vector3(),side=new Vector3(),up=new Vector3(0,1,0);
  const left=new Vector3(),right=new Vector3(),stance=new Vector3(),point=new Vector3();
  const parent=new Quaternion(),inverse=new Quaternion(),local=new Quaternion();
  // Turn a joint about a world axis, whatever its parents are doing.
  function turn(joint,axis,angle){
    joint.parent.getWorldQuaternion(parent);
    local.setFromAxisAngle(axis,angle).multiply(parent);
    joint.quaternion.premultiply(inverse.copy(parent).invert().multiply(local));
  }
  let time=index*1.7;
  // Call after the pose, which restores every joint before each sample.
  function apply(w,dt){
    time+=dt;
    forward.set(Math.sin(w.yaw),0,Math.cos(w.yaw));
    side.set(Math.cos(w.yaw),0,-Math.sin(w.yaw));
    feet[0].getWorldPosition(left);feet[1].getWorldPosition(right);
    // The live stride drives every swing, so nothing drifts from the feet.
    const stride=clamp((left.x-right.x)*forward.x+(left.z-right.z)*forward.z,-.8,.8);
    const lifted=clamp(left.y-right.y,-.12,.12);
    const planted=lifted>0?1:0;
    thighs[planted].getWorldPosition(stance);

    // The swinging side of the pelvis sags and leads. The legs keep their
    // world angles and the shoulders turn against the hips.
    const roll=-drop*lifted,yaw=-twist*stride;
    turn(hips,forward,roll);turn(hips,up,yaw);
    for(const thigh of thighs){turn(thigh,up,-yaw);turn(thigh,forward,-roll);}
    thighs[planted].getWorldPosition(point);
    hips.getWorldPosition(left);
    left.y+=stance.y-point.y;
    hips.position.copy(hips.parent.worldToLocal(left));

    const moving=clamp(w.speed/1.1,0,1);
    turn(spine,side,lean*(.4+.6*moving));
    turn(spine,up,-1.3*yaw);
    turn(spine,forward,-.7*roll);
    turn(chest,side,slump);
    turn(chest,up,-.8*yaw);
    // The head stays level and looks where the person is going, or around.
    const wander=(1-moving)*.42*Math.sin(.63*time+index*2.1)*Math.sin(.29*time+index);
    turn(neck,up,.6*yaw+wander);
    turn(neck,side,chin-.6*(lean*(.4+.6*moving)+slump));

    for(let i=0;i<2;i++){
      const sign=i?-1:1;
      // An arm goes back as its own leg goes forward.
      const back=sign*stride*(swing+sign*bias)*moving;
      turn(uppers[i],side,back);
      turn(uppers[i],forward,sign*carriage);
      const reaching=Math.max(0,-sign*stride);
      arms[i].elbow.quaternion.premultiply(local.setFromAxisAngle(arms[i].hinge,
        bend*(.45+.55*moving)+reaching*(.1+.3*Math.max(0,swing))*moving));
    }
  }
  return {apply};
}

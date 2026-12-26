import { createArmHinge } from '../walking/armHinge.js';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {lerp}=THREE.MathUtils;

// Two-bone solves run at bake time. Runtime sampling only interpolates
// contiguous root transforms and local rotations into one reusable rig.
export function createEntrySkeleton(source){
  const model=clone(source);
  model.name='Driver';
  const bone=(name)=>model.getObjectByName(name);
  const hips=bone('hips'),spine=bone('spine1'),chest=bone('chest'),neck=bone('neck');
  const limbs=['L','R'].map((suffix,index)=>({
    sign:index? -1:1, shoulder:bone('upperarm_'+suffix),elbow:bone('forearm_'+suffix),
    hand:bone('hand_'+suffix),finger:bone('middle_01_'+suffix),thigh:bone('thigh_'+suffix),
    knee:bone('calf_'+suffix),ankle:bone('foot_'+suffix),toe:bone('toe_'+suffix)
  }));
  for(const l of limbs){
    l.hinge=createArmHinge(l.hand);
    l.digits=[];
    for(const finger of l.hand.children){
      const thumb=finger.name.startsWith('thumb');
      const curl=thumb ? .34 : finger.name.startsWith('index') ? .76 : finger.name.startsWith('middle') ? .91 : 1;
      let segment=finger;
      for(const strength of [.69,1,.48]){
        l.digits.push({joint:segment,curl:-l.sign*strength*curl});
        segment=segment.children[0];
      }
    }
  }
  const joints=[model,spine,chest,neck,...limbs.flatMap(l=>[l.shoulder.parent,l.shoulder,l.elbow,l.hand,
    l.thigh,l.knee,l.ankle,...l.digits.map(d=>d.joint)])];
  const rest=joints.map(j=>j.quaternion.clone());
  const pos=(j)=>j.getWorldPosition(vec());
  const axis=vec(1,0,0);
  function aim(j,end,dir){
    const q=j.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const from=pos(end).sub(pos(j)).normalize().applyQuaternion(q);
    j.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from,dir.normalize().applyQuaternion(q)));
  }
  function bend(j,angle){
    const local=axis.clone().applyQuaternion(model.quaternion).applyQuaternion(j.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    j.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local,angle));
  }
  function solve(a,b,c,goal,pole,soft=0){
    const root=pos(a),mid=pos(b),l=root.distanceTo(mid),r=pos(c).distanceTo(mid);
    const dir=goal.clone().sub(root);
    const limit=l+r-.002;
    let d=THREE.MathUtils.clamp(dir.length(),Math.abs(l-r)+.002,l+r-.001);
    // Ease a nearly straight elbow into extension. A hard reach limit
    // produces a sudden change of bend as the door moves away.
    if(soft && d>limit-soft)d=limit-soft*Math.exp((limit-soft-dir.length())/soft);
    dir.normalize();
    const along=(l*l-r*r+d*d)/(2*d);
    pole.addScaledVector(dir,-dir.dot(pole)).normalize();
    const joint=dir.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
    aim(a,b,joint.clone());
    aim(b,c,dir.multiplyScalar(d).sub(joint));
  }

  // Bring the shoulder toward a distant latch before extending the arm.
  // Guide the palm from the forearm so a handle behind the wrist cannot
  // fold the hand back. The driver and pilot share the same grip motion.
  function reach(l,target,direction,grip,weight){
    const {shoulder,elbow,hand,sign,hinge}=l;
    const distance=target.distanceTo(pos(shoulder));
    const extend=weight*THREE.MathUtils.smoothstep(distance,.37,.63);
    const collar=shoulder.parent;
    const local=target.clone().sub(pos(shoulder)).applyQuaternion(model.quaternion.clone().invert()).normalize();
    collar.rotateY(-sign*.34*local.z*extend);
    collar.rotateZ(sign*(.11+.31*Math.max(0,local.y))*extend);
    const pole=vec(sign*.6,-1,-.89).applyQuaternion(model.quaternion);
    solve(shoulder,elbow,hand,target,pole,.044);
    hinge.align();
    elbow.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(hinge.shaft,sign*(.13+.47*grip)));
    const shaft=pos(hand).sub(pos(elbow)).normalize();
    const motion=new THREE.Quaternion().setFromUnitVectors(shaft,direction.normalize());
    const limit=.39*weight;
    motion.slerp(new THREE.Quaternion(),1-limit/(limit+shaft.angleTo(direction)+.0001));
    aim(hand,l.finger,shaft.applyQuaternion(motion));
    for(const digit of l.digits)digit.joint.rotateZ(digit.curl*grip);
  }

  const stride=4+joints.length*4;
  const end=vec(),q=new THREE.Quaternion();
  function store(samples,i){
    const at=i*stride;
    model.position.toArray(samples,at);samples[at+3]=model.scale.x;
    for(let j=0;j<joints.length;j++)joints[j].quaternion.toArray(samples,at+4+j*4);
  }
  function read(frames,ticks,t){
    const tick=t*ticks,i=Math.min(ticks-1,Math.floor(tick)),mix=tick-i;
    const a=i*stride,b=a+stride;
    model.position.fromArray(frames,a).lerp(end.fromArray(frames,b),mix);
    model.scale.setScalar(lerp(frames[a+3],frames[b+3],mix));
    for(let j=0;j<joints.length;j++){
      const offset=4+j*4;
      joints[j].quaternion.fromArray(frames,a+offset).slerp(q.fromArray(frames,b+offset),mix);
    }
  }
  return {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach,stride,store,read};
}

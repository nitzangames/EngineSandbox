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
  const joints=[model,spine,chest,neck,...limbs.flatMap(l=>[l.shoulder,l.elbow,l.hand,l.thigh,l.knee,l.ankle])];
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
  function solve(a,b,c,goal,pole){
    const root=pos(a),mid=pos(b),l=root.distanceTo(mid),r=pos(c).distanceTo(mid);
    const dir=goal.clone().sub(root),d=THREE.MathUtils.clamp(dir.length(),Math.abs(l-r)+.002,l+r-.001);
    dir.normalize();
    const along=(l*l-r*r+d*d)/(2*d);
    pole.addScaledVector(dir,-dir.dot(pole)).normalize();
    const joint=dir.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
    aim(a,b,joint.clone());
    aim(b,c,dir.multiplyScalar(d).sub(joint));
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
  return {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,stride,store,read};
}

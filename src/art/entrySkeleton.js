import { createArmHinge } from '../walking/armHinge.js';
import { driveSleeves } from '../walking/sleeve.js';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const {lerp,clamp}=THREE.MathUtils;

// Two-bone solves run at bake time. Runtime sampling only interpolates
// contiguous root transforms and local rotations into one reusable rig.
export function createEntrySkeleton(source){
  const model=clone(source);
  model.name='Driver';
  driveSleeves(model);
  const bone=(name)=>model.getObjectByName(name);
  const hips=bone('hips'),spine=bone('spine1'),chest=bone('chest'),neck=bone('neck');
  model.updateMatrixWorld(true);
  const pos=(j)=>j.getWorldPosition(vec());
  const limbs=['L','R'].map((suffix,index)=>({
    sign:index? -1:1, shoulder:bone('upperarm_'+suffix),elbow:bone('forearm_'+suffix),
    hand:bone('hand_'+suffix),finger:bone('middle_01_'+suffix),thigh:bone('thigh_'+suffix),
    knee:bone('calf_'+suffix),ankle:bone('foot_'+suffix),toe:bone('toe_'+suffix)
  }));
  for(const l of limbs){
    l.hinge=createArmHinge(l.hand);
    l.length=pos(l.elbow).distanceTo(pos(l.shoulder))+pos(l.hand).distanceTo(pos(l.elbow));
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
  // raised blends the elbow forward and under for a hand above the shoulder,
  // where the usual down-and-back guide lines up with the arm and flips.
  function reach(l,target,direction,grip,weight,raised=0,wide=0){
    const {shoulder,elbow,hand,sign,hinge}=l;
    const distance=target.distanceTo(pos(shoulder));
    const extend=weight*THREE.MathUtils.smoothstep(distance,.37,.63);
    const collar=shoulder.parent;
    const local=target.clone().sub(pos(shoulder)).applyQuaternion(model.quaternion.clone().invert()).normalize();
    collar.rotateY(-sign*.34*local.z*extend);
    collar.rotateZ(sign*(.11+.31*Math.max(0,local.y))*extend);
    const pole=vec(sign*(.6+wide),-1,-.89+1.5*raised).applyQuaternion(model.quaternion);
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

  // Rotate a joint about an axis of the frame the model sits in (the car or
  // cabin once mounted). Walks local rotations, so it is safe at runtime.
  const frame=new THREE.Quaternion(),about=vec(),spin=new THREE.Quaternion();
  function turn(j,x,y,z,angle){
    if(!angle)return;
    frame.identity();
    for(let p=j.parent;p && p!==model.parent;p=p.parent)frame.premultiply(p.quaternion);
    about.set(x,y,z).applyQuaternion(frame.invert());
    j.quaternion.premultiply(spin.setFromAxisAngle(about,angle));
  }

  // Put a wrist back on its contact after the trunk has moved. Opening the
  // forearm about its present bend axis and swinging the whole arm keeps the
  // elbow hinge and the palm roll chosen by the bake. No allocation.
  const root=vec(),mid=vec(),tip=vec(),upper=vec(),fore=vec(),hingeAxis=vec();
  const unit=new THREE.Quaternion();
  function regrip(l,target){
    const {shoulder,elbow,hand}=l;
    shoulder.getWorldPosition(root);elbow.getWorldPosition(mid);hand.getWorldPosition(tip);
    upper.subVectors(mid,root);fore.subVectors(tip,mid);
    const a=upper.length(),b=fore.length();
    hingeAxis.crossVectors(upper,fore);
    if(hingeAxis.lengthSq()<1e-10)return;
    hingeAxis.normalize();
    const reach=clamp(root.distanceTo(target),Math.abs(a-b)+.002,a+b-.002);
    const bent=Math.acos(clamp((reach*reach-a*a-b*b)/(2*a*b),-1,1));
    shoulder.getWorldQuaternion(unit).invert();
    elbow.quaternion.premultiply(spin.setFromAxisAngle(hingeAxis.applyQuaternion(unit),bent-upper.angleTo(fore)));
    hand.getWorldPosition(tip);
    shoulder.parent.getWorldQuaternion(unit).invert();
    upper.subVectors(tip,root).applyQuaternion(unit).normalize();
    fore.subVectors(target,root).applyQuaternion(unit).normalize();
    shoulder.quaternion.premultiply(spin.setFromUnitVectors(upper,fore));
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
  return {model,hips,spine,chest,neck,limbs,joints,rest,pos,aim,bend,solve,reach,turn,regrip,stride,store,read};
}

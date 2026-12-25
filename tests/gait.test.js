import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runnerFile } from '../src/walking/runner.js';
import { barTop, supportsFeet } from '../src/walking/course.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { passageCourse } from '../src/walking/passages.js';
import { contactSamples } from '../src/walking/shoes.js';
import { createArmHinge } from '../src/walking/armHinge.js';

async function actors() {
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const load=async name=>{
    const bytes=await readFile('public/characters/'+name+'.glb');
    return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  };
  const [walk,jog,run,dummy]=await Promise.all(['walk','jog','run','practice-dummy'].map(load));
  return [
    createWalkerPose(runner.scene,runner.animations,[...walk.animations,...jog.animations,...run.animations]),
    createDummyPose(dummy.scene,dummy.animations)
  ];
}

test('both hands gather and release their fingers independently of the arm swing',async t=>{
  const [actor]=await actors();
  const fingers=['thumb','index','middle','ring','pinky'];
  const tips=['L','R'].flatMap(side=>fingers.map(digit=>{
    const wrist=actor.model.getObjectByName('hand_'+side);
    const last=wrist.getObjectByName(digit+'_03_'+side);
    const axis=new Vector3(side==='L'?.68:-.68,-.68,.27).normalize();
    return {digit,wrist,last,axis};
  }));
  const p=new Vector3();
  // Minimum change in pad reach in mm. The thumb moves across the
  // palm, so it travels less along the palm's length than the others.
  for(const [pace,thumbTravel,fingerTravel] of [
    ['walk',4,20],['jog',4,10],['run',4,6],['idle',.5,4],['crouch',.5,4]
  ]){
    const still=pace==='idle'||pace==='crouch';
    const w=createWalker(0);
    actor.releaseContacts();
    const ranges=tips.map(()=>({min:Infinity,max:-Infinity}));
    for(let i=0;i<(still?360:180);i++){
      if(still)stepWalker(w,0,0,STEP,'walk',false,0,pace==='crouch');
      else stepWalker(w,0,1,STEP,pace);
      actor.pose(w,STEP);
      if(i<90)continue;
      actor.model.updateMatrixWorld(true);
      for(const [j,{wrist,last,axis}] of tips.entries()){
        // Track the pad in palm space so a rigid hand cannot pass by swinging.
        last.localToWorld(p.copy(last.position).multiplyScalar(.77));
        const reach=wrist.worldToLocal(p).dot(axis)*1000;
        const r=ranges[j];
        r.min=Math.min(r.min,reach);
        r.max=Math.max(r.max,reach);
      }
    }
    for(const [j,{digit,last}] of tips.entries()){
      const {min,max}=ranges[j];
      const travel=digit==='thumb'?thumbTravel:fingerTravel;
      assert.ok(max-min>travel,pace+' '+last.name+' moved only '+(max-min).toFixed(1)+' mm');
      if(digit==='middle'){
        t.diagnostic(pace+' '+last.name+' reach '+Math.round(min)+'–'+Math.round(max)+' mm');
        if(still)assert.ok(min>120 && max<156,pace+' should keep a relaxed curve');
        else assert.ok(pace==='walk'?min>85 && max>120:max<100,pace+' lost its hand shape');
      }
    }
  }
});

test('idle hands hang down with the thumbs turned in through both weight shifts',async()=>{
  const [actor]=await actors();
  const w=createWalker(0);
  const hands=['L','R'].map(side=>{
    const joint=name=>actor.model.getObjectByName(name+'_'+side);
    return {wrist:joint('hand'),index:joint('index_01'),little:joint('pinky_01'),
      middle:joint('middle_01'),last:joint('middle_03'),side:side==='L'?1:-1};
  });
  const origin=new Vector3(),across=new Vector3(),down=new Vector3(),point=new Vector3(),forearm=new Vector3();
  for(let frame=0;frame<840;frame++){
    stepWalker(w,0,0,STEP);
    actor.pose(w,STEP);
    if(frame%5)continue;
    for(const {wrist,index,little,middle,last,side} of hands){
      wrist.getWorldPosition(origin);
      middle.getWorldPosition(down).sub(origin);
      forearm.subVectors(origin,wrist.parent.getWorldPosition(point));
      assert.ok(forearm.angleTo(down)<.20,wrist.name+' bent away from the forearm');
      // Measure the back of the hand from its knuckles in the front view.
      index.getWorldPosition(across).sub(little.getWorldPosition(point));
      const back=across.cross(down).normalize().multiplyScalar(side);
      assert.ok(back.z>.42 && side*back.x>.42,wrist.name+' turned edge-on or face-on');
      const tip=last.localToWorld(point.copy(last.position).multiplyScalar(.77)).sub(origin);
      assert.ok(tip.y<-.143 && Math.abs(tip.z)<.05,wrist.name+' hooked up at rest');
    }
  }
});

test('the wrist and finger joints have skin spanning each bend',async()=>{
  const {scene}=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const {geometry,skeleton}=scene.getObjectByName('studio-runner');
  const indices=geometry.index.array, joints=geometry.attributes.skinIndex;
  // Check the exported triangles, including across UV splits. Separate
  // rigid cylinders meeting at a joint have no edge across that joint.
  const adjacent=skeleton.bones.map(()=>new Set());
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=joints.getX(indices[i+j]), b=joints.getX(indices[i+(j+1)%3]);
      adjacent[a].add(b);
      adjacent[b].add(a);
    }
  }
  for(const side of ['L','R']){
    const hand=scene.getObjectByName('hand_'+side);
    hand.traverse(bone=>{
      const parent=skeleton.bones.indexOf(bone.parent);
      assert.ok(adjacent[skeleton.bones.indexOf(bone)].has(parent),'disconnected '+bone.name);
    });
  }
});

test('each pace flexes both elbows on their own hinges and carries the drive from the shoulder',async t=>{
  for(const actor of await actors()) {
    const hero=!!actor.model.getObjectByName('hips');
    const arms=(hero?['hand_L','hand_R']:['LeftHand','RightHand'])
      .map(name=>createArmHinge(actor.model.getObjectByName(name)));
    const z=new Vector3(0,0,1), q=new Quaternion();
    let jog;
    for(const pace of ['walk','jog','run']){
      const w=createWalker(0);
      actor.releaseContacts();
      const range=arms.map(()=>({low:Infinity,high:0,rear:0}));
      for(let i=0;i<190;i++){
        stepWalker(w,0,1,STEP,pace);
        actor.pose(w,STEP);
        if(i<90)continue;
        for(const [side,{upper,elbow,shaft,hinge,shoulder}] of arms.entries()){
          const stats=range[side],fore=shaft.clone().applyQuaternion(elbow.quaternion);
          const flex=upper.angleTo(fore);
          const axis=upper.clone().cross(fore).normalize();
          assert.ok(axis.dot(hinge)>.995,pace+' reversed its elbow');
          stats.low=Math.min(stats.low,flex);
          stats.high=Math.max(stats.high,flex);
          const back=-upper.clone().applyQuaternion(shoulder.getWorldQuaternion(q)).dot(z);
          stats.rear=Math.max(stats.rear,back);
        }
      }
      for(const [i,r] of range.entries()){
        assert.ok(r.high-r.low>.18,pace+' held its elbow rigid');
        assert.ok(r.rear<.92,pace+' drove the elbow to shoulder height');
        if(pace==='run')assert.ok(r.rear>jog[i].rear+.085,'sprint needs more drive than jog');
      }
      if(pace==='jog')jog=range;
      t.diagnostic([hero?'Runner':'Dummy',pace,'elbow flexion',...range.map(r=>
        Math.round(r.low*180/Math.PI)+'–'+Math.round(r.high*180/Math.PI)+'°')].join(' '));
    }
  }
});

test('braking and changing sides on the downhill slide releases the ankle before the first stride',async t=>{
  const c=passageCourse(),s=c.slide;
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  for(const actor of await actors()){
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:s.front+3.1,groundY:c.y,forwardMantle:1});
    let brake=-1,exited=false,peak=0;
    const joints=actor.feet.flatMap(f=>[f.hip,f.ankle]), last=joints.map(()=>new Quaternion());
    const q=new Quaternion();
    for(let i=0;i<450;i++){
      if(brake<0 && w.z<s.front-.3)brake=85;
      const ix=w.z>=s.front+.3?0:brake>45?-1:brake>0?1:0;
      stepWalker(w,ix,brake>0?1:-1,STEP,'walk',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      if(brake>0)brake--;
      assert.ok(w.jog>=0 && w.run>=0 && w.jog+w.run<=1.000001);
      actor.pose(w,STEP,surfaces);
      for(const [j,bone] of joints.entries()){
        bone.getWorldQuaternion(q);
        if(w.z<s.back+1)peak=Math.max(peak,q.angleTo(last[j]));
        last[j].copy(q);
      }
      if(!w.action && w.z<s.back-3){exited=true;break;}
    }
    assert.ok(exited);
    t.diagnostic('Peak thigh or ankle turn '+(peak*180/Math.PI).toFixed(1)+'° at 60 Hz');
    assert.ok(peak<.36);
  }
});

test('a full-width braking carve keeps the outside knee and boot on the ramp',async t=>{
  const c=passageCourse(),s=c.slide;
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  const q=new Quaternion();
  for(const actor of await actors())for(const side of [-1,1]){
    actor.releaseContacts();
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:s.front+3.1,groundY:c.y,forwardMantle:1});
    const joints=actor.feet.flatMap(f=>[f.knee,f.ankle]),last=joints.map(()=>new Quaternion());
    let brake=-1,peak=0,carved=false;
    for(let i=0;i<400;i++){
      if(brake<0 && w.z<s.front-.3)brake=85;
      const ix=w.z>=s.front+.3?0:side;
      stepWalker(w,ix,brake>0?1:-1,STEP,'walk',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      if(brake>0)brake--;
      actor.pose(w,STEP,surfaces);
      if(w.passageBrake>.9 && Math.abs(w.x)>1.8)carved=true;
      for(const [j,bone] of joints.entries()){
        bone.getWorldQuaternion(q);
        if(w.passageMix>.99)peak=Math.max(peak,q.angleTo(last[j]));
        last[j].copy(q);
      }
      if(w.z<s.back-.5)break;
    }
    assert.ok(carved);
    t.diagnostic('Peak knee or ankle turn '+(peak*180/Math.PI).toFixed(1)+'°');
    assert.ok(peak<.25);
  }
});

test('crouch, free fall, canopy opening and steering preserve both elbow hinges',async()=>{
  for(const actor of await actors()){
    const names=actor.model.getObjectByName('hips')?['hand_L','hand_R']:['LeftHand','RightHand'];
    const arms=names.map(name=>createArmHinge(actor.model.getObjectByName(name)));
    const w=createWalker(0);
    for(let i=0;i<280;i++){
      if(i<100)stepWalker(w,0,i>25?1:0,STEP,'walk',false,0,true);
      if(i===100)Object.assign(w,createWalker(0),{y:64,fall:18,verticalVelocity:-18});
      actor.pose(w,STEP);
      if(i>=100)actor.poseFreeFall(w,Math.min(1,Math.max(0,(i-150)/50)),Math.sin(i*.062),Math.min(1,(i-100)/30));
      for(const {upper,shaft,hinge,elbow} of arms){
        const fore=shaft.clone().applyQuaternion(elbow.quaternion);
        assert.ok(upper.clone().cross(fore).normalize().dot(hinge)>.995,'elbow slipped at frame '+i);
      }
    }
  }
});

test('the trailing fingers brush the floor during a skid and peel away without a shoulder flip',async()=>{
  for(const actor of await actors()){
    const w=createWalker(0),v=new Vector3();
    const runner=actor.model.getObjectByName('studio-runner');
    const mesh=runner || actor.model.getObjectByName('humanoid');
    const hand=actor.model.getObjectByName(runner ? 'hand_L' : 'LeftHand');
    const joints=new Set();
    hand.traverse(j=>joints.add(j));
    const points=contactSamples(mesh).hull.filter(i=>joints.has(mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)]));
    const bones=[hand,hand.parent,hand.parent.parent];
    const last=bones.map(()=>new Quaternion());
    let seated=0;
    for(let i=0;i<174;i++){
      stepWalker(w,0,i<115?1:0,STEP,'run',false,0,i>=80);
      actor.pose(w,STEP);
      actor.model.updateMatrixWorld(true);
      for(const [j,b] of bones.entries()){
        if(w.slide)assert.ok(last[j].angleTo(b.quaternion)<.46,'arm flipped at frame '+i);
        last[j].copy(b.quaternion);
      }
      if(!w.slide)continue;
      let low=Infinity;
      for(const id of points)low=Math.min(low,mesh.getVertexPosition(id,v).applyMatrix4(mesh.matrixWorld).y);
      assert.ok(low>-.006,'fingers hit floor at frame '+i);
      if(w.slide===1){
        seated++;
        assert.ok(low<.009,'hand floats '+low);
      }
    }
    assert.ok(seated>15 && !w.slide);
  }
});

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

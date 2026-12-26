import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createArmHinge } from '../src/walking/armHinge.js';
import { createWalker, STEP } from '../src/walking/controller.js';
import { forwardGait } from '../src/walking/gait.js';
import { gaitStride } from '../src/walking/pedestrians.js';
import { createPedestrianStyle } from '../src/walking/pedestrianStyle.js';
import { createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';

test('crowd styling keeps the foot plants, elbow hinges and wrists while each carriage differs',async()=>{
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clips=[];
  for(const name of ['walk','jog','run'])clips.push(...(await loadWalkerRig({path:'public/characters/'+name+'.glb'})).animations);
  const trunks=[],point=new Vector3();
  for(let index=0;index<8;index++){
    const actor=createWalkerPose(clone(studio.scene),studio.animations,clips);
    const {model}=actor,style=createPedestrianStyle(model,index);
    const bone=name=>model.getObjectByName(name);
    const feet=[bone('foot_L'),bone('foot_R')],hands=[bone('hand_L'),bone('hand_R')];
    const arms=hands.map(createArmHinge),before=feet.map(()=>new Vector3());
    const w=createWalker(0);
    w.speed=1.4;w.vz=1.4;w.weight=1;forwardGait(w,w.speed);
    for(let i=0;i<150;i++){
      w.z+=w.speed*STEP;w.phase+=w.speed*STEP/gaitStride(w.speed);
      actor.pose(w,STEP,[]);model.updateMatrixWorld(true);
      feet.forEach((foot,j)=>foot.getWorldPosition(before[j]));
      const wrists=hands.map(hand=>hand.quaternion.clone());
      style.apply(w,STEP);model.updateMatrixWorld(true);
      const low=before[0].y<before[1].y?0:1;
      feet.forEach((foot,j)=>assert.ok(foot.getWorldPosition(point).distanceTo(before[j])<.03,'foot moved'));
      assert.ok(Math.abs(feet[low].getWorldPosition(point).y-before[low].y)<.006,'planted shoe left the ground');
      hands.forEach((hand,j)=>assert.ok(hand.quaternion.angleTo(wrists[j])<1e-6,'wrist changed'));
      for(const {upper,shaft,hinge,elbow} of arms){
        const fore=shaft.clone().applyQuaternion(elbow.quaternion);
        assert.ok(upper.clone().cross(fore).normalize().dot(hinge)>.99,'elbow left its hinge');
      }
    }
    // The pose restores every joint, so a paused frame must not stack turns.
    const hips=bone('hips'),neck=bone('neck');
    actor.pose(w,0,[]);style.apply(w,0);model.updateMatrixWorld(true);
    const held=neck.getWorldPosition(new Vector3());
    actor.pose(w,0,[]);style.apply(w,0);model.updateMatrixWorld(true);
    assert.ok(neck.getWorldPosition(point).distanceTo(held)<.002);
    trunks.push(neck.getWorldPosition(new Vector3()).z-hips.getWorldPosition(point).z);
  }
  assert.ok(Math.max(...trunks)-Math.min(...trunks)>.06,'everyone stands alike');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3 } from 'three';
import { createEntryRig } from '../src/art/carEntry.js';
import { createPilotRig } from '../src/art/aircraftEntry.js';
import { practiceCars } from '../src/walking/carPractice.js';
import { createArmHinge } from '../src/walking/armHinge.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';

test('driver and pilot carry the hand through the latch, seat and controls on a signed elbow hinge',async t=>{
  const {scene,animations}=await loadWalkerRig();
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations[0]).play();
  mixer.update(0);
  const bodies=[...new Set(practiceCars.map(car=>car.body))];
  for(const [rig,count] of [[createEntryRig(scene,bodies),bodies.length],[createPilotRig(scene),2]]){
    const arms=['L','R'].map(side=>{
      const hand=rig.model.getObjectByName('hand_'+side);
      return {...createArmHinge(scene.getObjectByName(hand.name)),hand,
        middle:hand.getObjectByName('middle_01_'+side),last:hand.quaternion.clone()};
    });
    let bend=0,step=0,deviation=0;
    const v=new Vector3();
    for(let i=0;i<count;i++)for(const side of [-1,1]){
      for(let frame=0;frame<=120;frame++){
        rig.sample(i,side,frame/120);
        for(const {hand,upper,shaft,hinge,middle,last} of arms){
          v.copy(shaft).applyQuaternion(hand.parent.quaternion);
          deviation=Math.max(deviation,v.crossVectors(upper,v).angleTo(hinge));
          bend=Math.max(bend,shaft.angleTo(v.copy(middle.position).applyQuaternion(hand.quaternion)));
          if(frame)step=Math.max(step,last.angleTo(hand.quaternion));
          last.copy(hand.quaternion);
        }
      }
    }
    // The dismount is a clip of its own and holds the same limits.
    if(rig.exit)for(let i=0;i<count;i++)for(const side of [-1,1])for(let frame=120;frame>=0;frame--){
      rig.exit(i,side,frame/120);
      for(const {hand,upper,shaft,hinge,middle,last} of arms){
        v.copy(shaft).applyQuaternion(hand.parent.quaternion);
        deviation=Math.max(deviation,v.crossVectors(upper,v).angleTo(hinge));
        bend=Math.max(bend,shaft.angleTo(v.copy(middle.position).applyQuaternion(hand.quaternion)));
        if(frame<120)step=Math.max(step,last.angleTo(hand.quaternion));
        last.copy(hand.quaternion);
      }
    }
    t.diagnostic(rig.model.name+' peak hinge deviation, wrist bend and sample delta (degrees) '+
      [deviation,bend,step].map(r=>(r*180/Math.PI).toFixed(1)).join(', '));
    assert.ok(deviation<.035);
    assert.ok(bend<.4);
    assert.ok(step<.25);
  }
});

test('the ride layer keeps both wrists on the wheel and both elbows on their hinges through lock and sway',async()=>{
  const {scene,animations}=await loadWalkerRig();
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations[0]).play();
  mixer.update(0);
  const rig=createEntryRig(scene,['sprint','trail','coupe']);
  const arms=['L','R'].map(side=>{
    const hand=rig.model.getObjectByName('hand_'+side);
    return {...createArmHinge(scene.getObjectByName(hand.name)),hand,
      middle:hand.getObjectByName('middle_01_'+side),grip:new Vector3()};
  });
  const v=new Vector3(),p=new Vector3();
  for(let body=0;body<3;body++)for(const lock of [-1,-.4,0,.7,1]){
    rig.sample(body,-1,1);rig.steer(body,lock);
    rig.model.updateMatrixWorld(true);
    for(const arm of arms)arm.hand.getWorldPosition(arm.grip);
    rig.ride({lean:.12,pitch:-.13,look:.6,buzz:.004,gas:1,brake:0});
    rig.model.updateMatrixWorld(true);
    for(const {hand,upper,shaft,hinge,middle,grip} of arms){
      assert.ok(hand.getWorldPosition(p).distanceTo(grip)<.012,'hand left the wheel '+p.distanceTo(grip));
      v.copy(shaft).applyQuaternion(hand.parent.quaternion);
      assert.ok(v.crossVectors(upper,v).angleTo(hinge)<.035);
      assert.ok(shaft.angleTo(v.copy(middle.position).applyQuaternion(hand.quaternion))<.4);
    }
  }
});

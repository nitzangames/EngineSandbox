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
    t.diagnostic(rig.model.name+' peak hinge deviation, wrist bend and sample delta (degrees) '+
      [deviation,bend,step].map(r=>(r*180/Math.PI).toFixed(1)).join(', '));
    assert.ok(deviation<.035);
    assert.ok(bend<.4);
    assert.ok(step<.25);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3 } from 'three';
import { createEntryRig } from '../src/art/carEntry.js';
import { createHandoff, HANDOFF } from '../src/walking/handoff.js';
import { STEP } from '../src/walking/controller.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';

test('the driver and the runner each take over from the pose the other showed',async()=>{
  const {scene,animations}=await loadWalkerRig();
  const mixer=new AnimationMixer(scene);
  mixer.clipAction(animations[0]).play();mixer.update(.4);
  const rig=createEntryRig(scene,['sprint']),handoff=createHandoff(scene,rig.model);
  const names=['hips','spine1','head','forearm_L','hand_R','calf_R','foot_L'];
  const read=root=>{
    root.updateMatrixWorld(true);
    return names.map(n=>root.getObjectByName(n).getWorldPosition(new Vector3()));
  };
  const gap=(a,b)=>Math.max(...a.map((p,i)=>p.distanceTo(b[i])));
  // Stand the runner where the clip begins, as the walk to the door does.
  rig.sample(0,-1,0);
  const start=read(rig.model);
  const stand=()=>{
    scene.position.set(start[0].x,0,start[0].z);
    scene.rotation.y=rig.model.rotation.y;
  };
  stand();
  // Catch the runner mid stride, arms swung.
  for(const [name,angle] of [['upperarm_L',.6],['forearm_L',.7],['thigh_R',-.4],['calf_R',.5],['spine1',.2]])
    scene.getObjectByName(name).rotateX(angle);
  const runner=read(scene),clip=read(rig.model);
  assert.ok(gap(runner,clip)>.04,'the poses should differ');
  for(const [fromRunner,target,pose,outgoing] of [
    [true,rig.model,()=>rig.sample(0,-1,0),runner],
    [false,scene,()=>{},clip]]){
    const own=read(target);
    handoff.take(fromRunner);
    let last,step=0;
    for(let age=0;age<HANDOFF+STEP;age+=STEP){
      handoff.restore();pose();
      handoff.apply(STEP);
      const now=read(target);
      if(last)step=Math.max(step,gap(now,last));
      else assert.ok(gap(now,outgoing)<.01,'does not start from the outgoing pose '+gap(now,outgoing));
      last=now;
    }
    assert.ok(gap(last,own)<1e-4,'does not end on its own pose');
    assert.ok(step<gap(runner,clip)*.3,'jumps '+step);
    handoff.restore();pose();
    assert.ok(gap(read(target),own)<1e-4,'the blend stayed in the rig');
  }
});

test('standing poses that differ are stepped between, not slid',async()=>{
  const {scene}=await loadWalkerRig();
  const rig=createEntryRig(scene,['sprint']),handoff=createHandoff(scene,rig.model);
  const feet=['foot_L','foot_R'].map(n=>scene.getObjectByName(n));
  const at=i=>{scene.updateMatrixWorld(true);return feet[i].getWorldPosition(new Vector3());};
  rig.sample(0,-1,0);
  scene.rotation.y=rig.model.rotation.y;
  rig.model.getObjectByName('hips').getWorldPosition(scene.position).y=0;
  // Show the driver as the runner stands, with both shoes a few cm across.
  for(const name of ['hips','thigh_L','calf_L','foot_L','thigh_R','calf_R','foot_R'])
    rig.model.getObjectByName(name).quaternion.copy(scene.getObjectByName(name).quaternion);
  const own=[at(0),at(1)];
  rig.model.updateMatrixWorld(true);
  const shown=['foot_L','foot_R'].map(n=>rig.model.getObjectByName(n).getWorldPosition(new Vector3()));
  // Shift the runner so that each shoe has 4 cm to go.
  scene.position.x+=shown[0].x-own[0].x+.04;
  scene.position.z+=shown[0].z-own[0].z;
  scene.position.y+=shown[0].y-own[0].y;
  const end=[at(0),at(1)];
  handoff.take(false);
  const last=shown.map(p=>p.clone());
  for(let age=0;age<HANDOFF+STEP;age+=STEP){
    handoff.restore();
    handoff.apply(STEP);
    for(let i=0;i<2;i++){
      const p=at(i),moved=Math.hypot(p.x-last[i].x,p.z-last[i].z);
      if(p.y<Math.min(shown[i].y,end[i].y)+.004)
        assert.ok(moved<.004,'shoe '+i+' slid '+moved+' at '+age);
      last[i].copy(p);
    }
  }
  assert.ok(last[0].distanceTo(end[0])<1e-4&&last[1].distanceTo(end[1])<1e-4,'the shoes did not arrive');
});

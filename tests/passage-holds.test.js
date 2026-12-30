import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { runnerFile } from '../src/walking/runner.js';
import { STEP } from '../src/walking/controller.js';
import { playRoute } from './routes.js';

async function load(file) {
  const bytes=await readFile(new URL('../public/characters/'+file+'.glb',import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}
const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
const [walk,dummy]=await Promise.all(['walk','practice-dummy'].map(load));
const actors=[
  ['runner',createWalkerPose(runner.scene,runner.animations,walk.animations),['hand_L','hand_R']],
  ['dummy',createDummyPose(dummy.scene,dummy.animations),['LeftHand','RightHand']]
];

// Every tick of a route's window: both wrists, and where the floor and body are.
function record(actor,names,route,from,to) {
  const hands=names.map(name=>actor.model.getObjectByName(name)), ticks=[];
  actor.releaseContacts();
  playRoute(route,(tick,w,shoes)=>{
    actor.pose(w,STEP,shoes);
    if(tick<from)return true;
    actor.model.updateMatrixWorld(true);
    ticks.push({tick,z:w.z,ground:w.groundY,wrists:hands.map(h=>h.getWorldPosition(new Vector3()))});
    return tick<to;
  });
  return ticks;
}

test('each palm holds one spot on the wall while the body passes, then moves ahead in turn',()=>{
  for(const [rig,actor,names] of actors)for(const [route,from,to] of [['squeeze',170,272],['sidle',285,405]]) {
    const ticks=record(actor,names,route,from,to);
    for(let i=0;i<2;i++) {
      let held=0, longest=0, run=0;
      for(let t=1;t<ticks.length;t++) {
        const still=ticks[t].wrists[i].distanceTo(ticks[t-1].wrists[i])<.004;
        run=still ? run+1 : 0;
        held+=still;
        longest=Math.max(longest,run);
      }
      assert.ok(longest>=7,rig+' '+route+' hand '+i+' never holds, longest '+longest);
      assert.ok(held/ticks.length>.3,rig+' '+route+' hand '+i+' held '+held+' of '+ticks.length);
    }
    // One palm is down whenever the other travels.
    for(let t=1;t<ticks.length;t++)assert.ok(Math.min(...[0,1].map(i=>
      Math.abs(ticks[t].wrists[i].z-ticks[t-1].wrists[i].z)))<.016,rig+' '+route+' both palms sliding at '+ticks[t].tick);
  }
});

test('in the slot the leading palm is at the chest and the trailing one by the ribs',()=>{
  for(const [rig,actor,names] of actors) {
    for(const t of record(actor,names,'squeeze',170,272)) {
      // Hand 0 is the left, which leads on the way in.
      const lead=t.wrists[0].y-t.ground, trail=t.wrists[1].y-t.ground;
      assert.ok(lead>1.22 && lead<1.40,rig+' lead wrist at '+lead+' tick '+t.tick);
      assert.ok(trail>.96 && trail<1.14,rig+' trailing wrist at '+trail+' tick '+t.tick);
    }
  }
});

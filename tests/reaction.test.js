import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {runnerFile} from '../src/walking/runner.js';
import {createWalker,STEP,stepWalker} from '../src/walking/controller.js';
import {createWalkerPose} from '../src/walking/pose.js';
import {createCarry,createEquipment} from '../src/walking/equipment.js';
import {createDuel,stepDuel} from '../src/walking/rival.js';
import {duelDecks,duelParts,yardX} from '../src/walking/rivalYard.js';
import {hangAt} from '../src/walking/traversal.js';
import {beginFall,createImpact,createReaction,sampleReaction,SETTLED,stepImpact,strike} from '../src/walking/reaction.js';

test('hits follow the direction of the shooter and repeated hits blend back to rest',()=>{
  const w=createWalker(0),other=createWalker(0),a=createImpact();
  other.z=w.z+3;
  strike(a,w,other,26,1);
  stepImpact(a);
  const r=sampleReaction(a,.5,createReaction());
  assert.ok(r.back>0 && r.back<a.current.back);
  const start=a.current.back;
  other.x=w.x-3;other.z=w.z;
  strike(a,w,other,14,2);
  assert.equal(a.current.back,start);
  stepImpact(a);
  assert.ok(a.current.side>0);
  for(let i=0;i<90;i++)stepImpact(a);
  assert.ok(Math.hypot(a.current.back,a.current.side,a.current.turn)<.00001);
});

test('jump and hang defeats reach the floor before the fall, without changing the score',()=>{
  for(const hang of [true,false]){
    const w=Object.assign(createWalker(Math.PI,{profile:hang?'adventure':'shooter'}),{x:yardX,z:8});
    const kit=createEquipment(false,true),d=createDuel(w,kit);
    if(hang){
      const deck=duelDecks[1];
      hangAt(w,1,deck.x,deck.front,0,-1,deck.frontY);
    }else{
      for(let n=0;n<20;n++)stepWalker(w,0,0,STEP,'jog',!n,w.yaw,false,duelParts,duelDecks);
    }
    assert.ok(w.y>0);
    Object.assign(d,{result:-1,hp:0,live:true,time:6});
    kit.carry.flash=1;kit.blast=.53;kit.request=.1;
    let airborne=false;
    for(let i=0;i<220;i++){
      stepDuel(d,w,kit,true);
      if(w.y>0 || w.action){airborne=true;assert.equal(d.playerHit.current.fall,0);}
    }
    assert.ok(airborne);
    assert.equal(w.groundY,0);
    assert.equal(d.playerHit.current.fall,SETTLED);
    assert.equal(d.time,6);
    assert.equal(kit.carry.flash+kit.blast+kit.request+d.shots,0);
    d.reset();
    assert.equal(d.playerHit.current.fall+d.playerHit.previous.fall,0);
    assert.equal(d.hp,100);
  }
});

test('the fall steers clear of the rear wall and an elevated edge',()=>{
  const w=Object.assign(createWalker(Math.PI),{x:yardX,z:14.9}),r=createReaction();
  beginFall(r,w,duelParts,duelDecks);
  assert.ok(Math.abs(r.heading)>1);
  const deck=duelDecks[1];
  Object.assign(w,{x:deck.x,z:deck.front-.15,groundY:deck.frontY});
  beginFall(r,w,duelParts,duelDecks);
  assert.ok(Math.abs(Math.cos(r.heading))<.01);
});

test('the skinned runner lands on both sides, plants both heels and resets cleanly',async()=>{
  const {scene,animations}=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const b=await readFile(new URL('../public/characters/walking-07-01.glb',import.meta.url));
  const motion=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const actor=createWalkerPose(scene,animations,motion.animations);
  const mesh=scene.getObjectByName('casual-walker');
  const pos=new Vector3(),skin=mesh.geometry.attributes.skinIndex;
  const carry=createCarry();
  for(const hand of [-1,1]){
    const r=Object.assign(createReaction(),{hand,retreat:.39});
    const w=Object.assign(createWalker(hand*1.17),hand===1 ?
      {x:duelDecks[1].x,z:1.9,groundY:1.92} : {x:yardX,z:7.3});
    const points=new Map();
    for(let i=0;i<=72;i++){
      r.fall=Math.min(SETTLED,i*STEP);
      actor.pose(w,STEP,duelDecks,carry,r);
      if(!i || i%3)continue;
      scene.updateMatrixWorld(true);
      points.clear();
      let min=Infinity;
      for(let n=0;n<skin.count;n++){
        const name=mesh.skeleton.bones[skin.getX(n)].name;
        const y=mesh.getVertexPosition(n,pos).applyMatrix4(mesh.matrixWorld).y-w.groundY;
        points.set(name,Math.min(y,points.get(name)??Infinity));
        min=Math.min(y,min);
      }
      assert.ok(min>-.012 && min<.017,'floor at '+i+' = '+min);
    }
    for(const name of ['head','chest','hips','foot_L','foot_R','hand_L','hand_R']){
      const gap=points.get(name);
      assert.ok(gap<.048,name+' gap '+gap);
    }
    actor.releaseContacts();
    actor.pose(w,STEP,duelDecks,carry,createReaction());
    assert.ok(scene.getObjectByName('head').getWorldPosition(pos).y>w.groundY+1.48);
  }
});

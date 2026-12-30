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
import {obstruction} from '../src/walking/equipment.js';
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
  const b=await readFile(new URL('../public/characters/walk.glb',import.meta.url));
  const motion=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const actor=createWalkerPose(scene,animations,motion.animations);
  const mesh=scene.getObjectByName('studio-runner');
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

test('a hit snaps the chest, the pelvis and head follow, and a burst cannot wind the body up',()=>{
  const w=createWalker(0),shooter=createWalker(0),a=createImpact();
  shooter.z=w.z+3;
  strike(a,w,shooter,10,1);
  const peak={back:[0,0],hipBack:[0,0],nod:[0,0],give:[0,0]};
  for(let i=1;i<=30;i++){
    stepImpact(a);
    const p=a.current,now={back:p.back,hipBack:p.hipBack,nod:p.nod,give:p.giveL+p.giveR};
    for(const k in peak)if(now[k]>peak[k][0])peak[k]=[now[k],i];
    if(i===3)assert.ok(p.back>.3,'three ticks in: '+p.back);
  }
  assert.ok(peak.back[0]>18*Math.PI/180 && peak.back[0]<25*Math.PI/180,'chest '+peak.back[0]);
  assert.ok(peak.hipBack[1]>peak.back[1] && peak.nod[1]>peak.back[1]+2,JSON.stringify(peak));
  assert.ok(peak.give[0]>.8,'knee '+peak.give[0]);
  assert.ok(Math.abs(a.current.back)<.04 && a.current.giveL+a.current.giveR<.15,'half a second on');
  for(let i=0;i<240;i++){
    if(i%3===0)strike(a,w,shooter,100,2);
    stepImpact(a);
    const p=a.current;
    assert.ok(Math.abs(p.back)<=.45 && Math.abs(p.side)<=.3 && Math.abs(p.turn)<=.3 &&
      p.giveL<=1.2 && p.giveR<=1.2,'burst '+JSON.stringify(p));
  }
});

test('a shot runner stumbles forward with the speed and a standing one drops, clear of walls',()=>{
  const w=Object.assign(createWalker(0),{x:yardX,z:4}),r=createReaction();
  r.fromBack=1;
  beginFall(r,w,duelParts,duelDecks,0,6);
  assert.ok(r.style===2 && r.travel>.75 && !r.retreat,'running '+r.style+' '+r.travel);
  beginFall(r,w,duelParts,duelDecks,0,0);
  assert.ok(r.style===1 && !r.travel && r.retreat>0,'standing');
  r.fromBack=-1;
  beginFall(r,w,duelParts,duelDecks,0,0);
  assert.ok(r.style===2 && r.travel>0 && r.travel<=.25,'shot in the back');
  // Into the rear wall: the way down turns or the travel gives up.
  Object.assign(w,{z:14.9});r.fromBack=1;
  beginFall(r,w,duelParts,duelDecks,0,6);
  const along=w.yaw+r.heading;
  for(const side of [-.31,0,.31]){
    const reach=obstruction(w.x+side*Math.cos(along),.18,w.z-side*Math.sin(along),
      Math.sin(along),0,Math.cos(along),2,duelParts,duelDecks);
    assert.ok(r.travel+1.2<=reach+1e-6,'wall '+r.travel+' '+reach);
  }
  // A knockdown passes no velocity and keeps its own take.
  beginFall(r,w,duelParts,duelDecks);
  assert.equal(r.style,0);
});

test('a shot body drops without rising, keeps its shoes off the skates and ends flat',async()=>{
  const {scene,animations}=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const b=await readFile(new URL('../public/characters/walk.glb',import.meta.url));
  const motion=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const actor=createWalkerPose(scene,animations,motion.animations);
  const mesh=scene.getObjectByName('studio-runner'),pos=new Vector3(),carry=createCarry();
  const hips=scene.getObjectByName('hips'),head=scene.getObjectByName('head');
  const toes=['toe_L','toe_R'].map(n=>scene.getObjectByName(n));
  for(const [vx,vz,hand] of [[0,0,1],[0,0,-1],[0,6,1],[0,6,-1]]){
    actor.releaseContacts();
    const w=Object.assign(createWalker(0),{x:yardX,z:4}),r=Object.assign(createReaction(),{hand,fromBack:1});
    actor.pose(w,STEP,duelDecks,carry,createReaction());
    beginFall(r,w,duelParts,duelDecks,vx,vz);
    const last=toes.map(t=>t.getWorldPosition(new Vector3()));
    let height=hips.getWorldPosition(pos).y;
    const start=height,label=(vz?'running ':'standing ')+hand;
    for(let i=1;i<=72;i++){
      r.fall=Math.min(SETTLED,i*STEP);
      actor.pose(w,STEP,duelDecks,carry,r);
      const y=hips.getWorldPosition(pos).y;
      assert.ok(y<start+.005,label+' rose to '+y+' at '+i);
      if(i<=20)assert.ok(y<height+.005,label+' bobbed at '+i);
      height=y;
      for(let k=0;k<2;k++){
        toes[k].getWorldPosition(pos);
        const slid=Math.hypot(pos.x-last[k].x,pos.z-last[k].z);
        if(pos.y<.06 && last[k].y<.06 && i<=48)assert.ok(slid<.03,label+' toe '+k+' slid '+slid+' at '+i);
        last[k].copy(pos);
      }
    }
    scene.updateMatrixWorld(true);
    let low=Infinity;
    for(let n=0;n<mesh.geometry.attributes.position.count;n++)
      low=Math.min(low,mesh.getVertexPosition(n,pos).applyMatrix4(mesh.matrixWorld).y);
    assert.ok(low>-.015 && low<.02,label+' floor '+low);
    assert.ok(hips.getWorldPosition(pos).y<.3 && head.getWorldPosition(pos).y<.4,label+' flat');
    head.getWorldPosition(pos);
    assert.ok(vz ? pos.z>w.z+1 : pos.z<w.z-.5,label+' head '+(pos.z-w.z));
  }
});

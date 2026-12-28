import test from 'node:test';
import assert from 'node:assert/strict';
import {MathUtils,Quaternion,Vector3} from 'three';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {createArmHinge} from '../src/walking/armHinge.js';
import {createArmNet} from '../src/walking/armNet.js';
import {createCover,moveInCover} from '../src/walking/cover.js';
import {duelParts,duelDecks,yardX} from '../src/walking/rivalYard.js';
import {runnerFile} from '../src/walking/runner.js';
import {createWalkerPose,createDummyPose} from '../src/walking/pose.js';
import {createWalker,stepWalker,STEP} from '../src/walking/controller.js';
import {createEquipment,stepEquipment,equipmentInput,PISTOL} from '../src/walking/equipment.js';
import {courseParts} from '../src/walking/course.js';
import {studioGround} from '../src/walking/ground.js';
import {practiceParts,practiceSurfaces} from '../src/parkour/layout.js';
import {VAULT_END} from '../src/walking/vault.js';

const rigs=[];
for(const dummy of [false,true]){
  const load=(name,withMesh=false)=>loadWalkerRig({path:'public/characters/'+name,withMesh});
  const rig=await load(dummy?'practice-dummy.glb':runnerFile,true);
  const clips=dummy ? [] : await Promise.all(['walk','jog','run','jump','leap','strafe-left','strafe-right','backpedal'].map(n=>load(n+'.glb')));
  const actor=dummy ? createDummyPose(rig.scene,rig.animations)
    : createWalkerPose(rig.scene,rig.animations,clips.flatMap(c=>c.animations));
  const bone=(studio,plain)=>actor.model.getObjectByName(dummy?plain:studio);
  rigs.push({actor,bone,name:dummy?'dummy':'studio'});
}

// Largest one-tick turn (radians) or travel (metres) of some bones, measured
// in the body's own frame, and the sum of each bone's steps.
function steps(actor,bones){
  const turned=bones.map(()=>new Quaternion()), placed=bones.map(()=>new Vector3());
  const q=new Quaternion(), p=new Vector3(), facing=new Quaternion(), up=new Vector3(0,1,0);
  const total=bones.map(()=>0);
  let seen=false;
  return {total,read(w){
    let rot=0,pos=0;
    actor.model.updateMatrixWorld(true);
    facing.setFromAxisAngle(up,-w.yaw);
    bones.forEach((bone,i)=>{
      bone.getWorldQuaternion(q).premultiply(facing);
      bone.getWorldPosition(p);
      p.x-=w.x;p.y-=w.groundY+w.y;p.z-=w.z;
      p.applyQuaternion(facing);
      if(seen){
        const angle=q.angleTo(turned[i]);
        total[i]+=angle;
        rot=Math.max(rot,angle);
        pos=Math.max(pos,p.distanceTo(placed[i]));
      }
      turned[i].copy(q);placed[i].copy(p);
    });
    seen=true;
    return {rot,pos};
  }};
}

test('the arm net fades an elbow flip alike at every frame rate and leaves the hand on its contact',()=>{
  for(const {actor,bone,name} of rigs){
    const model=actor.model;
    const hands=[bone('hand_L','LeftHand'),bone('hand_R','RightHand')];
    const arms=hands.map(createArmHinge);
    const {shoulder,elbow,hinge}=arms[0], hand=hands[0];
    const joints=[shoulder,elbow,hand], rest=joints.map(o=>o.quaternion.clone());
    const at=o=>o.getWorldPosition(new Vector3()), facing=o=>o.getWorldQuaternion(new Quaternion());
    const set=pose=>joints.forEach((o,i)=>o.quaternion.copy(pose[i]));
    // A bent arm, then the same hand with the elbow swung 2 radians round. As
    // the solvers do, both put the palm's roll on the forearm.
    elbow.quaternion.premultiply(new Quaternion().setFromAxisAngle(hinge,1.2));
    model.updateMatrixWorld(true);
    const palm=facing(hand);
    arms[0].turn(palm,1);
    model.updateMatrixWorld(true);
    const before=joints.map(o=>o.quaternion.clone()), place=at(hand), upper=facing(shoulder);
    const line=at(hand).sub(at(shoulder)).normalize().applyQuaternion(facing(shoulder.parent).invert());
    shoulder.quaternion.premultiply(new Quaternion().setFromAxisAngle(line,2));
    model.updateMatrixWorld(true);
    arms[0].turn(palm,1);
    const flipped=joints.map(o=>o.quaternion.clone()), target=facing(shoulder);
    assert.ok(upper.angleTo(target)>1.5 && at(hand).distanceTo(place)<1e-4,name+' the flip spins the elbow only');
    for(const hz of [30,60,144]){
      const net=createArmNet(model,arms,hands), dt=1/hz;
      for(let i=0;i<4;i++){set(before);net(dt);}
      for(let n=1;n*dt<.2;n++){
        set(flipped);net(dt);
        model.updateMatrixWorld(true);
        const left=1-MathUtils.smoothstep(n*dt/.12,0,1);
        const off=facing(shoulder).angleTo(target), want=upper.angleTo(target)*left;
        const tick=name+' '+hz+' Hz tick '+n;
        assert.ok(Math.abs(off-want)<.02,tick+' elbow '+off.toFixed(2)+' not '+want.toFixed(2));
        assert.ok(at(hand).distanceTo(place)<.002,tick+' the hand moved');
        assert.ok(facing(hand).angleTo(palm)<.01,tick+' the palm moved');
      }
    }
    set(rest);
  }
});

test('changing guns in a crouch keeps the hand on the gun and the arm from folding',()=>{
  for(const {actor,bone,name} of rigs)for(const [from,to] of [[4,1],[1,5],[5,4],[2,3]]){
    actor.releaseContacts();
    const w=createWalker(0),kit=createEquipment(false,true),input=equipmentInput();
    const hand=bone('hand_R','RightHand'), knuckle=bone('middle_01_R','RightHand');
    const measure=steps(actor,[hand]);
    const at=new Vector3(), tick=name+' '+from+'>'+to;
    let worst=0,start=0,held=0,loose=0,fold=0;
    for(let i=0;i<170;i++){
      input.slot=i===1?from:i===130?to:0;
      stepWalker(w,0,0,STEP,'walk',false,0,true,[],[],false,false,false,'combat');
      stepEquipment(kit,w,input,STEP,[],[]);
      actor.pose(w,STEP,[],kit.carry);
      const step=measure.read(w), away=knuckle.getWorldPosition(at).distanceTo(actor.grip.position);
      if(i===129){start=measure.total[0];held=away;}
      if(i<130)continue;
      worst=Math.max(worst,step.rot);
      fold=Math.max(fold,2*Math.acos(Math.min(1,Math.abs(hand.quaternion.w))));
      if(kit.carry.draw>.6)loose=Math.max(loose,away-held);
    }
    const turned=measure.total[0]-start;
    assert.ok(loose<.05,tick+' hand '+(100*loose).toFixed(0)+' cm off the gun');
    assert.ok(worst<(name==='dummy'?2.2:1.7),tick+' hand step '+worst.toFixed(2));
    assert.ok(turned<13,tick+' hand turned '+turned.toFixed(1)+' rad in all');
    assert.ok(fold<1.4,tick+' wrist folded '+fold.toFixed(2));
  }
});

// Take low cover on the yard wall, then call act with the ticks since it was
// taken. It returns what to press. The result is read by look.
function leaveCover({actor},x,ticks,act,look,item=PISTOL){
  actor.releaseContacts();
  const w=Object.assign(createWalker(Math.PI),{x:yardX+x,z:7.3}),kit=createEquipment(false,true),input=equipmentInput();
  const cover=kit.cover=createCover(duelParts,duelDecks);
  let yaw=0;
  for(let i=0;i<ticks;i++){
    const press=act(i);
    input.slot=i===1?item:0;
    input.fire=!!press.fire;
    input.yaw=yaw;
    const f=press.back?-1:0, jump=!!press.jump, side=press.side||0;
    if(moveInCover(cover,w,kit,duelParts,duelDecks,yaw,side,f,false,i===20||!!press.leave,jump,jump,false,false,false))yaw+=cover.align;
    else stepWalker(w,-f*Math.sin(yaw),-f*Math.cos(yaw),STEP,'jog',jump,yaw+Math.PI,false,duelParts,duelDecks,false,false,jump,'combat');
    stepEquipment(kit,w,input,STEP,duelParts,duelDecks);
    actor.pose(w,STEP,duelDecks,kit.carry);
    look(i,w);
  }
}

test('backing or jumping off low cover in a blind shot turns no arm round in a tick',()=>{
  for(const rig of rigs)for(const how of ['back','jump'])for(const x of [0,-3])for(const delay of [14,20,24]){
    const measure=steps(rig.actor,[['upperarm_L','LeftArm'],['forearm_L','LeftForeArm']].map(n=>rig.bone(...n)));
    const fired=170, out=fired+delay;
    let worst=0;
    leaveCover(rig,x,out+30,
      i=>({fire:i===fired,back:how==='back'&&i>=out,jump:how==='jump'&&i===out}),
      (i,w)=>{const step=measure.read(w);if(i>=out && i<out+20)worst=Math.max(worst,step.rot);});
    assert.ok(worst<1.5,[rig.name,how,x,delay].join(' ')+' arm step '+worst.toFixed(2));
  }
});

test('the cover key and a jump together off low cover whip neither arm round',()=>{
  // The gun goes back in six ticks, and the hand on it has to follow. The free
  // arm has no such hurry.
  for(const rig of rigs)for(const x of [0,-3])for(const [side,plain,limit] of [['L','Left',1.2],['R','Right',1.9]]){
    const measure=steps(rig.actor,[['upperarm_'+side,plain+'Arm'],['forearm_'+side,plain+'ForeArm']].map(n=>rig.bone(...n)));
    const fired=170, out=fired+24;
    let worst=0;
    leaveCover(rig,x,out+30,
      i=>({fire:i===fired,leave:i===out,jump:i===out}),
      (i,w)=>{const step=measure.read(w);if(i>=out && i<out+20)worst=Math.max(worst,step.rot);},3);
    assert.ok(worst<limit,[rig.name,x,side].join(' ')+' arm step '+worst.toFixed(2));
  }
});

test('every way off low cover carries the shoes instead of jumping them',()=>{
  // Side shuffle or stand, then leave at a tick where a step was in the air.
  const cases=[['back+jump',-3,1,8],['leave+jump',-3,1,10],['leave',0,0,18],['jump',-3,-1,54],['back',-3,-1,56]];
  for(const rig of rigs)for(const [how,x,side,at] of cases){
    const measure=steps(rig.actor,[['foot_L','LeftFoot'],['foot_R','RightFoot']].map(n=>rig.bone(...n)));
    const start=110, out=start+at;
    let worst=0;
    leaveCover(rig,x,out+20,
      i=>({side:i>=start && i<=out ? side : 0,back:how.startsWith('back') && i>=out,
        jump:i===out && how.includes('jump'),leave:i===out && how.startsWith('leave')}),
      (i,w)=>{const step=measure.read(w);if(i>=out && i<out+12)worst=Math.max(worst,step.pos);});
    assert.ok(worst<.12,[rig.name,how,x,side,at].join(' ')+' shoe step '+(100*worst).toFixed(0)+' cm');
  }
});

test('a vault caught in the middle of a fade starts from the arms on screen',()=>{
  // The catch blends out of the last pose, fade and all. Adding what is left of
  // the fade again threw one hand 85 cm across the body.
  const parts=[...courseParts,...practiceParts], decks=[...studioGround,...practiceSurfaces];
  for(const {actor,bone,name} of rigs){
    actor.releaseContacts();
    const measure=steps(actor,[bone('hand_L','LeftHand'),bone('hand_R','RightHand')]);
    const w=Object.assign(createWalker(Math.PI),{x:54.539,z:-6.7767}),kit=createEquipment(false,true),input=equipmentInput();
    const yaw=3.1118, dx=-Math.sin(yaw), dz=-Math.cos(yaw);
    let jumped=0,caught=0,faded=false,worst=0;
    for(let i=0;i<150 && (!caught || i<caught+8);i++){
      const near=-3-w.z<1.02;
      const jump=!jumped ? i>40 && near : i===jumped+17;
      // Trigger the fade with a manual stow on the second tap. Proximity
      // alone now keeps the pistol drawn until the vault takes the hands.
      input.toggle=jump && !!jumped;
      if(jump && !jumped)jumped=i;
      const flying=w.vaultTime===VAULT_END, mid=actor.armNet.fading();
      stepWalker(w,dx,dz,STEP,'jog',jump,yaw+Math.PI,false,parts,decks,false,false,jump,'combat');
      stepEquipment(kit,w,input,STEP,parts,decks);
      if(flying && w.vaultTime<VAULT_END){caught=i;faded=mid;}
      actor.pose(w,STEP,decks,kit.carry);
      const step=measure.read(w);
      if(caught)worst=Math.max(worst,step.pos);
    }
    assert.ok(caught && faded,name+' the vault did not start in a fade');
    assert.ok(worst<.2,name+' hand moved '+(100*worst).toFixed(0)+' cm in a tick');
  }
});

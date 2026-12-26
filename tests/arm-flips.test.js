import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {createCover,moveInCover} from '../src/walking/cover.js';
import {duelParts,duelDecks,yardX} from '../src/walking/rivalYard.js';
import {runnerFile} from '../src/walking/runner.js';
import {courseParts} from '../src/walking/course.js';
import {studioGround} from '../src/walking/ground.js';
import {practiceParts,practiceSurfaces} from '../src/parkour/layout.js';
import {createWalkerPose,createDummyPose} from '../src/walking/pose.js';
import {createWalker,stepWalker,STEP} from '../src/walking/controller.js';
import {createEquipment,stepEquipment,equipmentInput,PISTOL} from '../src/walking/equipment.js';

// A flip is an elbow or forearm that turns the long way round in a tick.
const actors=[];
for(const dummy of [false,true]){
  const load=(name,withMesh=false)=>loadWalkerRig({path:'public/characters/'+name,withMesh});
  const rig=await load(dummy?'practice-dummy.glb':runnerFile,true);
  const clips=dummy ? [] : await Promise.all(['walk','jog','run','jump','leap'].map(n=>load(n+'.glb')));
  const actor=dummy ? createDummyPose(rig.scene,rig.animations)
    : createWalkerPose(rig.scene,rig.animations,clips.flatMap(c=>c.animations));
  const bones=(dummy ? ['LeftArm','LeftForeArm','RightArm','RightForeArm']
    : ['upperarm_L','forearm_L','upperarm_R','forearm_R']).map(n=>actor.model.getObjectByName(n));
  actors.push({actor,bones,name:dummy?'dummy':'studio'});
}

// Largest one-tick turn of each arm bone, measured in the body's facing frame.
function turns(bones){
  const last=bones.map(()=>new Quaternion()), now=new Quaternion(), facing=new Quaternion();
  const up=new Vector3(0,1,0);
  let seen=false;
  return w=>{
    let worst=0;
    facing.setFromAxisAngle(up,-w.yaw);
    bones.forEach((bone,i)=>{
      bone.getWorldQuaternion(now).premultiply(facing);
      if(seen)worst=Math.max(worst,now.angleTo(last[i]));
      last[i].copy(now);
    });
    seen=true;
    return worst;
  };
}

test('pistol blind fire over low cover swings the free arm round the shoulder',()=>{
  for(const {actor,bones,name} of actors)for(const shuffle of [null,0,1,-1].flatMap(s=>s ? [0,9,18,27].map(at=>({s,at})) : [null])){
    actor.releaseContacts();
    const w=Object.assign(createWalker(Math.PI),{x:yardX,z:7.3}),kit=createEquipment(false,true),input=equipmentInput();
    kit.cover=createCover(duelParts,duelDecks);
    const measure=turns(bones);
    let yaw=0,worst=0,where=0;
    for(let i=0;i<330;i++){
      input.slot=i===1?PISTOL:0;
      const t=i-170;
      input.fire=t===0||t===80;
      input.yaw=yaw;
      const side=shuffle && t>=shuffle.at ? (Math.floor((t-shuffle.at)/30)%2 ? -shuffle.s : shuffle.s) : 0;
      if(moveInCover(kit.cover,w,kit,duelParts,duelDecks,yaw,side,0,false,i===20,false,false,false,false,false))yaw+=kit.cover.align;
      else stepWalker(w,0,0,STEP,'jog',false,yaw+Math.PI,false,duelParts,duelDecks,false,false,false,'combat');
      stepEquipment(kit,w,input,STEP,duelParts,duelDecks);
      actor.pose(w,STEP,duelDecks,kit.carry);
      const step=measure(w);
      if(t>=0 && step>worst){worst=step;where=t;}
    }
    assert.ok(worst<1,name+' '+JSON.stringify(shuffle)+' tick '+where+' arm step '+worst.toFixed(2));
  }
});

const yardParts=[...courseParts,...practiceParts], yardGround=[...studioGround,...practiceSurfaces];

test('a climb taken from a jump brings the elbows off the pose on screen',()=>{
  // Jog or run at a deck, jump at the listed tick. The arms are thrown
  // wide or back at that moment, far from the climbing elbow guide.
  for(const {actor,bones,name} of actors)for(const [x,z,yaw,pace,jump] of
    [[14,-6,0,'jog',48],[18,-6,0,'jog',48],[0,-2,Math.PI,'run',20],[32,2,Math.PI,'run',48]]){
    actor.releaseContacts();
    const w=Object.assign(createWalker(yaw),{x,z}),measure=turns(bones);
    let worst=0,climbed=false;
    for(let i=0;i<150;i++){
      stepWalker(w,Math.sin(yaw),Math.cos(yaw),STEP,pace,i===jump,undefined,false,yardParts,yardGround,false,false,i===jump,'adventure');
      actor.pose(w,STEP,yardGround);
      const step=measure(w);
      if(w.vaultTime<.96){climbed=true;worst=Math.max(worst,step);}
    }
    assert.ok(climbed && worst<1.2,name+' x'+x+' '+pace+' arm step '+worst.toFixed(2));
  }
});

test('a leap caught out of a crouch turns the arms round the outside of the lip',()=>{
  // Crouched beside a high ledge, turning while jumping at it on the diagonal.
  const start={bank:.0243,pitch:-.2335,airZ:-1,airYaw:3.1416,takeoffZ:.9103,x:18.87,z:-1.0268,yaw:4.8664,
    crouch:.8667,vz:-.1575,lookYaw:.174,speed:.1575,phase:3.8973,weight:.2787,leap:.9909,flightPhaseRate:1.9392};
  for(const {actor,bones,name} of actors){
    let caught=0;
    for(const dx of [-.06,0,.06])for(const turn of [-.06,0,.06]){
    actor.releaseContacts();
    const w=Object.assign(createWalker(Math.PI),start,{x:start.x+dx,yaw:start.yaw+turn}),measure=turns(bones);
    let camera=1.242+turn,worst=0,climbed=false;
    for(let i=0;i<150;i++){
      camera+=.015;
      stepWalker(w,-Math.cos(camera)-Math.sin(camera),Math.sin(camera)-Math.cos(camera),STEP,'run',!i,camera+Math.PI,
        false,yardParts,yardGround,false,false,!i,'adventure');
      actor.pose(w,STEP,yardGround);
      const step=measure(w);
      if(w.vaultTime<.96){climbed=true;worst=Math.max(worst,step);}
    }
    if(climbed)caught++;
    assert.ok(worst<1.2,name+' dx'+dx+' turn'+turn+' arm step '+worst.toFixed(2));
  }
    assert.ok(caught>4,name+' only caught '+caught);
  }
});

test('swapping weapons on the move does not whip the wrists over',()=>{
  const {actor}=actors[0];
  const hands=['hand_L','hand_R'].map(n=>actor.model.getObjectByName(n));
  // Largest one-tick hand turn from the tick the new slot is picked.
  const swap=(pace,from,to,at)=>{
    actor.releaseContacts();
    const w=createWalker(0),kit=createEquipment(false,true),input=equipmentInput(),measure=turns(hands);
    let worst=0;
    for(let i=0;i<at+55;i++){
      input.slot=i===1?from:i===at?to:0;
      stepWalker(w,0,1,STEP,pace,false,0,false,[],[],false,false,false,'combat');
      stepEquipment(kit,w,input,STEP,[],[]);
      actor.pose(w,STEP,[],kit.carry);
      const step=measure(w);
      if(i>=at)worst=Math.max(worst,step);
    }
    return worst;
  };
  // Main turns a hand past 1.5 rad in 16 of these 80 at a run, none at a jog.
  for(const [pace,allowed] of [['jog',0],['run',16]]){
    let whipped=0;
    for(let from=1;from<=5;from++)for(let to=1;to<=5;to++)if(from!==to)for(const at of [130,137,144,151])
      if(swap(pace,from,to,at)>1.5)whipped++;
    assert.ok(whipped<=allowed,pace+': '+whipped+' swaps whip a wrist');
  }
  for(let at=110;at<150;at+=3){
    const worst=swap('run',2,3,at);
    assert.ok(worst<2,'run swap 2 to 3 at '+at+' turns a hand '+worst.toFixed(2));
  }
});

test('a gun already in the hands stays settled when the pose is reset',()=>{
  const {actor}=actors[0];
  const hand=actor.model.getObjectByName('hand_R'),at=new Vector3(),last=new Vector3();
  actor.releaseContacts();
  const w=createWalker(0),kit=createEquipment(false,true),input=equipmentInput();
  for(let i=0;i<215;i++){
    input.slot=i===1?2:0;
    stepWalker(w,0,0,STEP,'walk',false,0,false,[],[],false,false,false,'combat');
    stepEquipment(kit,w,input,STEP,[],[]);
    if(i===200)actor.releaseContacts();
    actor.pose(w,STEP,[],kit.carry);
    hand.getWorldPosition(at);
    // The first tick is the reset itself. Nothing may kick after it.
    if(i>200)assert.ok(at.distanceTo(last)<.001,'hand kicks '+(100*at.distanceTo(last)).toFixed(2)+' cm at '+i);
    last.copy(at);
  }
});

test('the lowered shotgun keeps the support wrist straight at rest',()=>{
  const {actor}=actors[0];
  const hand=actor.model.getObjectByName('hand_L');
  const middle=hand.children.find(j=>j.name.startsWith('middle_01'));
  actor.releaseContacts();
  const w=createWalker(0),kit=createEquipment(false,true),input=equipmentInput();
  let worst=0;
  for(let i=0;i<420;i++){
    input.slot=i===1?3:0;
    stepWalker(w,0,0,STEP,'walk',false,0,false,[],[],false,false,false,'combat');
    stepEquipment(kit,w,input,STEP,[],[]);
    actor.pose(w,STEP,[],kit.carry);
    const bend=hand.position.clone().normalize()
      .angleTo(middle.position.clone().normalize().applyQuaternion(hand.quaternion));
    if(i>=110)worst=Math.max(worst,bend);
  }
  // Main rests at 10 degrees.
  assert.ok(worst<13*Math.PI/180,'support wrist bent '+(worst*180/Math.PI).toFixed(1)+' degrees');
});

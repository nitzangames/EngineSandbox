import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {createCover,moveInCover} from '../src/walking/cover.js';
import {duelParts,duelDecks,yardX} from '../src/walking/rivalYard.js';
import {runnerFile} from '../src/walking/runner.js';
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

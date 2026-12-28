import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {loadWalkerRig} from '../tools/walker-glb.mjs';
import {buildWeapon} from '../src/art/practiceProp.js';
import {moveInCover} from '../src/walking/cover.js';
import {createDuel} from '../src/walking/rival.js';
import {duelParts,duelDecks,rivalSpawn,yardX} from '../src/walking/rivalYard.js';
import {runnerFile} from '../src/walking/runner.js';
import {replaceRunnerSkin} from '../src/walking/actor.js';
import {createWalkerPose,createDummyPose} from '../src/walking/pose.js';
import {createWalker,stepWalker,STEP} from '../src/walking/controller.js';
import {createEquipment,stepEquipment,equipmentInput,weapons,PISTOL,MACHINE_GUN,LAUNCHER} from '../src/walking/equipment.js';
import {createReaction,SETTLED} from '../src/walking/reaction.js';

async function makeActor(dummy=false){
  const load=(name,withMesh=false)=>loadWalkerRig({path:'public/characters/'+name,withMesh});
  const rig=await load(dummy?'practice-dummy.glb':runnerFile,true);
  if(dummy)return createDummyPose(rig.scene,rig.animations);
  const clips=await Promise.all(['walk','jog','run'].map(n=>load(n+'.glb')));
  return createWalkerPose(rig.scene,rig.animations,clips.flatMap(c=>c.animations));
}

const pos=bone=>bone.getWorldPosition(new Vector3());
const orientation=bone=>bone.getWorldQuaternion(new Quaternion());
const hinge=hand=>new Vector3().crossVectors(hand.parent.position,
  hand.position.clone().applyQuaternion(hand.parent.quaternion)).normalize();

// Measure elbow flex in the upper arm's local frame and palm direction
// in world space. A planted wrist alone does not constrain either angle.
function armCheck(actor,dummy=false){
  actor.pose(createWalker(),0);
  const hands=(dummy?['LeftHand','RightHand']:['hand_L','hand_R']).map(n=>actor.model.getObjectByName(n));
  const axes=hands.map(hinge);
  const fingers=hands.map(h=>(h.children.find(j=>j.name.startsWith('middle_01'))??h).position.clone().normalize());
  const previous=hands.map(()=>new Quaternion());
  let bend=0,off=0,spin=0;
  return {hands,measure(label,first){
    for(const [i,h] of hands.entries()){
      const world=orientation(h);
      const forearm=pos(h).sub(pos(h.parent));
      bend=Math.max(bend,forearm.angleTo(fingers[i].clone().applyQuaternion(world)));
      off=Math.max(off,hinge(h).angleTo(axes[i]));
      if(!first)spin=Math.max(spin,previous[i].angleTo(world));
      previous[i].copy(world);
      assert.ok(off<.2,label+' '+h.name+' hinge deviation '+off);
      assert.ok(bend<.69,label+' '+h.name+' wrist bend '+bend);
      assert.ok(h.quaternion.angleTo(new Quaternion())<.74,label+' '+h.name+' cuff twist');
      // The block hand catches up a held-back flip as it closes on the gun.
      assert.ok(spin<(dummy ? 1.3 : .95),label+' '+h.name+' rotation step '+spin);
    }
  },summary:()=>[bend,off,spin].map(n=>Math.round(n*180/Math.PI)).join('° / ')+'°'};
}

test('both rigs carry, sprint, swap shoulders, fire and reload on the relaxed hinge',async t=>{
  for(const dummy of [false,true]){
    const actor=await makeActor(dummy);
    const check=armCheck(actor,dummy);
    for(const weapon of weapons){
      actor.releaseContacts();
      const w=createWalker(Math.PI),kit=createEquipment(false,true),input=equipmentInput();
      input.slot=weapon.id;
      for(let i=0;i<372;i++){
        input.focus=i>=122 && i<345;
        input.swap=i===147;
        input.pitch=i>=178 && i<238 ? .69*Math.sin((i-178)*Math.PI/30) : 0;
        input.fire=i===240;
        input.reload=i===254;
        stepWalker(w,0,i>28 && i<110?-1:0,STEP,'run',false,Math.PI,false,[],[],false,false,false,'strafe');
        stepEquipment(kit,w,input,STEP,[],[]);
        actor.pose(w,STEP,[],kit.carry);
        check.measure(weapon.name+' frame '+i,!i);
      }
      assert.equal(kit.shots,1);
      assert.equal(kit.ammo[weapon.id],weapon.capacity);
    }
    t.diagnostic((dummy?'Dummy':'Runner')+' wrist bend / hinge deviation / frame rotation '+check.summary());
  }
});

for(const dummy of [false,true])test((dummy?'Dummy':'Runner')+' keeps both grips and muzzle clearance through a close-wall shoulder swap',async()=>{
  const actor=await makeActor(dummy),check=armCheck(actor,dummy),tip=new Vector3();
  const parts=[{kind:'wall',x:0,y:0,z:-.1,w:6,h:3,d:.2}];
  for(const weapon of weapons){
    actor.releaseContacts();
    const w=createWalker(Math.PI),kit=createEquipment(false,true),input=equipmentInput();
    input.focus=true;
    kit.selected=kit.carry.item=weapon.id;
    for(let i=0;i<140;i++){
      w.z=.37+.035*Math.max(0,48-i,i-96);
      input.swap=i===70;
      stepEquipment(kit,w,input,STEP,parts,[]);
      actor.pose(w,STEP,[],kit.carry);
      const frame=weapon.name+' frame '+i;
      check.measure(frame,!i);
      const grip=actor.grip;
      for(const [j,hand] of check.hands.entries())
        assert.ok(pos(hand).distanceTo(grip.sockets[j])<.015,'lost grip '+frame);
      tip.set(0,weapon.height,-weapon.tip).applyQuaternion(grip.rotation).add(grip.position);
      assert.ok(tip.z>=0,'buried muzzle '+frame+' '+tip.z);
      if(i>=70 && i<95)assert.equal(kit.pan,0,'turned into the wall '+frame);
    }
  }
});

test('a dropped prop leaves both hands free to brace through impact and rebound',async t=>{
  const actor=await makeActor();
  const check=armCheck(actor);
  for(const side of [1,-1]){
    actor.releaseContacts();
    const w=createWalker(side*.81),kit=createEquipment(false,true);
    const carry=Object.assign(kit.carry,{item:MACHINE_GUN,side,draw:1,focus:1});
    const hit=Object.assign(createReaction(),{retreat:.39,hand:side});
    actor.pose(w,STEP,[],carry,hit);
    const previous=check.hands.map(pos);
    check.measure('aim',true);
    for(let i=1;i<=72;i++){
      hit.fall=Math.min(i*STEP,SETTLED);
      carry.draw=Math.max(0,1-i*.1);
      actor.pose(w,STEP,[],carry,hit);
      check.measure('fall '+i);
      for(const [j,h] of check.hands.entries()){
        const wrist=pos(h);
        assert.ok(previous[j].distanceTo(wrist)<.13,'wrist jumped during release at '+i);
        previous[j].copy(wrist);
      }
    }
  }
  t.diagnostic('Fall wrist bend / hinge deviation / frame rotation '+check.summary());
});

// Transform the moving skin into the local frame of the actual practice
// boxes. A clear muzzle alone can still leave a stock inside the head.
test('either shoulder clears the stock and wraps both hands around the grips',async()=>{
  const actor=await makeActor(), grip=actor.grip;
  const mesh=actor.model.getObjectByName('studio-runner');
  const vertices=[],p=new Vector3(),inverse=new Quaternion();
  const bone=i=>mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
  for(let i=0;i<mesh.geometry.attributes.position.count;i+=4){
    if(/^(head|neck|chest|hips|spine|shoulder|upperarm|forearm)/.test(bone(i)))vertices.push(i);
  }
  const fingers={L:[],R:[]};
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    const finger=bone(i).match(/^(thumb|index|middle|ring|pinky)_\d+_([LR])$/);
    if(finger)fingers[finger[2]].push([i,finger[1]]);
  }
  assert.ok(vertices.length);
  for(const weapon of weapons){
    const boxes=buildWeapon(weapon.id).children.map(({geometry})=>{
      geometry.computeBoundingBox();
      return geometry.boundingBox;
    });
    const inside=boxes.map(box=>box.clone().expandByScalar(-.006));
    const core=boxes.map(box=>box.clone().expandByScalar(-.016));
    for(const side of [-1,1])for(const focus of [0,1]){
      actor.releaseContacts();
      const w=createWalker(Math.PI);
      const carry=Object.assign(createEquipment(false,true).carry,{item:weapon.id,side,ready:1,focus});
      for(let i=0;i<=20;i++){
        carry.draw=i/20;
        actor.pose(w,STEP,[],carry);
        actor.model.updateMatrixWorld(true);
        inverse.copy(grip.rotation).invert();
        for(const j of vertices){
          mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
          p.sub(grip.position).applyQuaternion(inverse).divideScalar(grip.scale);
          for(const box of inside)if(box.containsPoint(p)){
            assert.fail(weapon.name+' crossed '+bone(j)+' on side '+side+' at draw '+carry.draw);
          }
        }
      }
      // Use the final frame to distinguish contact from fingers buried
      // in the receiver, or an open hand floating below the fore-end.
      const contacts=new Set();
      for(const [j,finger] of fingers[side>0?'L':'R']){
        mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
        p.sub(grip.position).applyQuaternion(inverse);
        if(boxes.some(box=>box.distanceToPoint(p)<.015))contacts.add(finger);
        assert.ok(!core.some(box=>box.containsPoint(p)),weapon.name+' buried '+finger);
      }
      assert.equal(contacts.size,5,weapon.name+' support hand on side '+side);
      // The firing fingertips turn back around the far edge. A straight
      // finger can touch the front of the handle and still miss this face.
      const handle=boxes[1],wrapped=new Set();
      for(const [j,finger] of fingers[side>0?'R':'L']){
        if(!bone(j).includes('_03_'))continue;
        mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
        p.sub(grip.position).applyQuaternion(inverse);
        if(handle.distanceToPoint(p)>.012)continue;
        if(finger==='thumb' ? p.z>=handle.max.z :
          finger==='index' ? p.z<=handle.min.z && p.y>.01 :
          finger==='pinky' ? side*p.x<0 :
          side*p.x<handle.min.x && p.z>handle.min.z+.005)wrapped.add(finger);
      }
      assert.equal(wrapped.size,5,weapon.name+' trigger hand on side '+side+' '+[...wrapped]);
    }
  }
});

test('cover entry, turning and blind fire preserve the hinge and wrist alignment',async t=>{
  const actor=await makeActor(),check=armCheck(actor);
  for(const tall of [false,true]){
    actor.releaseContacts();
    const w=Object.assign(createWalker(Math.PI),{x:yardX+(tall?3.25:0),z:rivalSpawn.z});
    const kit=createEquipment(false,true),input=equipmentInput();
    createDuel(w,kit);
    input.slot=tall?LAUNCHER:PISTOL;
    let yaw=0,raised=false;
    for(let i=0;i<382;i++){
      input.yaw=yaw;
      input.fire=i===240;
      const side=i>=125 && i<169 ? (tall?1:-1) : 0;
      if(moveInCover(kit.cover,w,kit,duelParts,duelDecks,yaw,side,0,false,!i,
        false,false,false,false,false))yaw+=kit.cover.align;
      else stepWalker(w,0,0,STEP,'jog',false,yaw+Math.PI,false,duelParts,duelDecks);
      stepEquipment(kit,w,input,STEP,duelParts,duelDecks);
      actor.pose(w,STEP,duelDecks,kit.carry);
      check.measure((tall?'Tall':'Low')+' cover '+i,!i);
      raised ||= kit.carry.blind===1;
    }
    assert.ok(raised && kit.shots===1 && !kit.carry.blind);
  }
  t.diagnostic('Cover wrist bend / hinge deviation / frame rotation '+check.summary());
});

test('slung receivers rest against the upper back through live outfit changes',async()=>{
  const actor=await makeActor(), mesh=actor.model.getObjectByName('studio-runner');
  const chest=actor.model.getObjectByName('chest'),p=new Vector3(),inverse=new Quaternion();
  const carry=createEquipment(false,true).carry,w=createWalker(Math.PI),grip=actor.grip;
  const props=weapons.slice(MACHINE_GUN-1,LAUNCHER).map(weapon=>{
    const geometry=buildWeapon(weapon.id).children[0].geometry;
    geometry.computeBoundingBox();
    return {weapon,box:geometry.boundingBox};
  });
  for(const id of ['breakwater','lux','splash','duster','bolt']){
    const {scene}=await loadWalkerRig({path:'public/characters/'+id+'.glb',withMesh:true});
    replaceRunnerSkin([actor.model],scene);
    const upper=[];
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      const bone=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)];
      if(/^(chest|shoulder|neck|spine|head)/.test(bone.name))upper.push(i);
    }
    for(const {weapon,box} of props)for(const side of [-1,1]){
      Object.assign(carry,{item:weapon.id,side,draw:0});
      actor.pose(w,STEP,[],carry);
      actor.model.updateMatrixWorld(true);
      const label=id+' '+weapon.name+' side '+side;
      const muzzle=p.set(0,weapon.height,-weapon.tip).multiplyScalar(grip.scale)
        .applyQuaternion(grip.rotation).add(grip.position);
      assert.ok(muzzle.y>pos(chest).y+.25,label+' muzzle stays up');
      inverse.copy(grip.rotation).invert();
      const core=box.clone().expandByScalar(-.008);
      let distance=Infinity;
      for(const i of upper){
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
        p.sub(grip.position).applyQuaternion(inverse).divideScalar(grip.scale);
        assert.ok(!core.containsPoint(p),label+' buried in the back');
        distance=Math.min(distance,box.distanceToPoint(p));
      }
      assert.ok(distance<.009,label+' gap '+distance);
    }
  }
});

test('long props leave the sling with the shooting hand already on the grip',async t=>{
  const actor=await makeActor();
  let peak=0;
  for(const run of [false,true])for(const weapon of weapons){
    if(weapon.id<MACHINE_GUN || weapon.id>LAUNCHER)continue;
    actor.releaseContacts();
    const w=createWalker(Math.PI),kit=createEquipment(false,true),input=equipmentInput();
    const hand=actor.model.getObjectByName('middle_01_R');
    let held=0;
    for(let i=0;i<62;i++){
      if(i===30)input.slot=weapon.id;
      stepWalker(w,0,run?-1:0,STEP,'run',false,Math.PI,false,[],[],false,false,false,'strafe');
      stepEquipment(kit,w,input,STEP,[],[]);
      actor.pose(w,STEP,[],kit.carry);
      if(kit.carry.item!==weapon.id || kit.carry.draw<.30 || kit.carry.draw===1)continue;
      const gap=pos(hand).distanceTo(actor.grip.position);
      peak=Math.max(peak,gap);
      assert.ok(gap<.067,weapon.name+' left the hand at draw '+kit.carry.draw);
      held++;
    }
    assert.ok(held>=8);
  }
  t.diagnostic('Peak distance from middle knuckle to grip center '+(peak*1000).toFixed(1)+' mm');
});

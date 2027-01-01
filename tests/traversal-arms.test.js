import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { runnerFile } from '../src/walking/runner.js';
import { createWalkerPose, createDummyPose } from '../src/walking/pose.js';
import { createWalker, interpolateWalker, stepWalker, STEP } from '../src/walking/controller.js';
import { climbParts, drills, practiceParts, practiceSurfaces } from '../src/parkour/layout.js';
import { cliffsideRuins, stepRuins } from '../src/walking/ruins.js';
import { STRIPE, ROPE_STROKE, RUNG, HOIST, BEAM, WHEEL, WHEEL_STOP } from '../src/walking/tideData.js';
import { HARD, SWING } from '../src/walking/traversal.js';
import { barTop, climbFaces, courseParts, supportsFeet, vaultRail } from '../src/walking/course.js';
import { climbingWall } from '../src/walking/climbingWall.js';
import { CLIMB } from '../src/walking/explorer.js';
import { studioGround } from '../src/walking/ground.js';
import { VAULT_END, WALL_PULL } from '../src/walking/vault.js';

async function load(file) {
  const data = await readFile(new URL('../public/characters/' + file + '.glb', import.meta.url));
  return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
}

// Measure in the upper arm's frame, independently of the runtime solver.
// A straight arm may point in any direction. A bent one has a signed hinge.
function bendAxis(hand) {
  const lower = hand.position.clone().applyQuaternion(hand.parent.quaternion);
  return new Vector3().crossVectors(hand.parent.position, lower).normalize();
}

function rig(actor, name, hands) {
  const mesh = actor.model.getObjectByName(name);
  const skin = mesh.geometry.attributes.skinIndex;
  const arms = hands.map(id => {
    const hand = actor.model.getObjectByName(id);
    const knuckle = hand.children.find(j => j.name.startsWith('middle_01'));
    const vertices = [];
    for (let i = 0; i < skin.count; i++) {
      const bone = mesh.skeleton.bones[skin.getX(i)];
      if (hand.getObjectById(bone.id)) vertices.push({ i, bone: bone.name });
    }
    return { hand, vertices, hinge: bendAxis(hand), fingers: (knuckle ?? hand).position.clone() };
  });
  return { actor, name, mesh, arms };
}

const studio = await loadWalkerRig({ path:'public/characters/' + runnerFile, withMesh:true });
const clips = await Promise.all(['walk','jog','run','jump','leap'].map(load));
const dummy = await load('practice-dummy');
const rigs = [
  rig(createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations)),
    'studio-runner', ['hand_L','hand_R']),
  rig(createDummyPose(dummy.scene, dummy.animations), 'humanoid', ['LeftHand','RightHand'])
];

function checkArm({ hand, hinge, fingers }, maxBend) {
  const axis = bendAxis(hand);
  const bend = hand.position.angleTo(fingers.clone().applyQuaternion(hand.quaternion));
  assert.ok(axis.dot(hinge) > .999, hand.name + ' bent off its hinge');
  assert.ok(bend < maxBend, hand.name + ' wrist bend ' + bend);
}

function start(drill) {
  const { x,y,z } = drills[drill];
  return Object.assign(createWalker(Math.PI,{ profile:'adventure' }), { x,z,groundY:y });
}

test('bar grip survives both reversals and rest without folding a wrist or opening a finger', () => {
  for (const { actor, mesh, arms, name } of rigs) {
    const w = start('swing'), p = new Vector3();
    actor.releaseContacts();
    let pressed = false, drive = 1, samples = 0;
    for (let frame = 0; frame < 640; frame++) {
      const jump = !pressed && w.z < -1.77;
      pressed ||= jump;
      if (w.action === SWING && w.swingRate * drive < 0) drive = -drive;
      if (frame > 320) drive = 0;
      stepWalker(w,0,-drive,STEP,'run',jump,Math.PI,false,practiceParts,practiceSurfaces);
      actor.pose(w,STEP,practiceSurfaces);
      if (w.action !== SWING || w.swingBlend < 1) continue;
      for (const arm of arms) checkArm(arm,1.30);
      const phase = w.swingAngle > 1 ? 1 : w.swingAngle < -1 ? 2 : !w.swingRate ? 4 : 0;
      if (!phase || (samples & phase)) continue;
      samples |= phase;
      if (name !== 'studio-runner') continue;
      actor.model.updateMatrixWorld(true);
      for (const { vertices } of arms) {
        const contacts = new Set();
        for (const { i,bone } of vertices) {
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
          const gap = Math.hypot(p.y-w.poleY,p.z-w.poleZ) - w.poleRadius;
          assert.ok(gap > -.003, bone + ' intersects the bar');
          if (gap < .004 && bone.includes('_03_')) contacts.add(bone);
        }
        assert.equal(contacts.size,5,'all fingertips and the opposite thumb touch the bar');
      }
    }
    assert.equal(samples,7,name + ' missed a reversal or rest');
  }
});

test('both hands take weight on a hard landing while the chest rises', t => {
  for (const { actor, mesh, arms, name } of rigs) {
    const w = start('hard'), p = new Vector3();
    const head = actor.model.getObjectByName(name === 'humanoid' ? 'Head' : 'head');
    const chest = actor.model.getObjectByName(name === 'humanoid' ? 'Chest' : 'chest');
    const anchors = arms.map(() => new Vector3());
    actor.releaseContacts();
    let frames = 0, prevY, peakDrop = 0, lowChest, lowHead, lift = 0, rise = 0;
    for (let frame = 0; frame < 210; frame++) {
      stepWalker(w,0,-1,STEP,'run',false,Math.PI,false,practiceParts,practiceSurfaces);
      actor.pose(w,STEP,practiceSurfaces);
      if (w.impact !== HARD) continue;
      const phase = w.impactTime / w.impactDuration;
      actor.model.updateMatrixWorld(true);
      // The release and first few frames of contact stress the wrist
      // more than the fully loaded hold.
      for (const arm of arms) checkArm(arm,1.04);
      const y = head.getWorldPosition(p).y;
      if (prevY != null) peakDrop = Math.max(peakDrop,prevY-y);
      prevY = y;
      if (phase < .19 || phase > .56) continue;
      const chestY = chest.getWorldPosition(p).y;
      if (!frames) {
        lowChest = chestY;
        lowHead = y;
      }
      lift = y - lowHead;
      rise = chestY - lowChest;
      for (const [j,arm] of arms.entries()) {
        arm.hand.getWorldPosition(p);
        if (!frames) anchors[j].copy(p);
        assert.ok(anchors[j].distanceTo(p) < .005, arm.hand.name + ' slid on the ground');
        let gap = Infinity;
        for (const { i } of arm.vertices) {
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
          gap = Math.min(gap,p.y-w.groundY);
        }
        assert.ok(Math.abs(gap) < .008, arm.hand.name + ' missed floor by ' + gap);
      }
      frames++;
    }
    assert.ok(frames > 20,name + ' missed the braced landing');
    assert.ok(peakDrop < .18, name + ' snapped into the landing');
    assert.ok(rise > .015 && lift > rise + .015, name + ' froze over the planted hands');
    t.diagnostic(name + ' at 60 Hz, peak head drop ' + Math.round(1000*peakDrop) +
      ' mm, lift before releasing hands ' + Math.round(1000*lift) + ' mm');
  }
});

test('the trailing fingertips peel free of the rail during a running vault', () => {
  for (const { actor, arms, mesh } of rigs) {
    const w = Object.assign(createWalker(Math.PI,{profile:'adventure'}),
      {x:vaultRail.x, z:vaultRail.z+4, forwardMantle:1});
    const view = createWalker(), previous = { ...w }, p = new Vector3();
    let pressed = false, samples = 0;
    actor.releaseContacts();
    for (let frame = 0; frame < 105; frame++) {
      Object.assign(previous,w);
      const jump = !pressed && w.z < vaultRail.z + 1.12;
      pressed ||= jump;
      stepWalker(w,0,-1,STEP,'run',jump,Math.PI,false,courseParts,studioGround);
      for (const alpha of [.25,.5,.75,1]) {
        interpolateWalker(previous,w,alpha,view);
        actor.pose(view,STEP/4,studioGround);
        const t = view.vaultTime / VAULT_END;
        if (t < .57 || t > .82) continue;
        actor.model.updateMatrixWorld(true);
        for (const { i,bone } of arms[1].vertices) {
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
          const gap = Math.max(Math.abs(p.z-vaultRail.z)-vaultRail.d/2,p.y-view.vaultTop);
          assert.ok(gap > -.006,bone + ' went through the rail');
        }
        samples++;
      }
    }
    assert.ok(samples > 20,'missed the release');
  }
});

test('the articulated fingers clear the next ladder rung and close behind it', () => {
  const { actor, mesh, arms } = rigs[0];
  const surfaces = Object.assign([],{climbs:climbFaces(climbParts)});
  const tops = Object.assign(climbParts.map(barTop),{climbs:surfaces.climbs});
  const ladder = climbParts.find(p => p.rungs);
  const lip = ladder.z + ladder.d/2, depth = ladder.rungHeight;
  const w = Object.assign(createWalker(Math.PI), {x:ladder.x, z:lip+.37, forwardMantle:1});
  const view = createWalker(), previous = { ...w }, p = new Vector3();
  const contacts = arms.map(() => new Set());
  actor.releaseContacts();
  for (let frame = 0; frame < 190; frame++) {
    Object.assign(previous,w);
    stepWalker(w,0,0,STEP,frame < 80 ? 'jog' : 'run',!frame,Math.PI,false,climbParts,surfaces,false,false,true);
    for (const alpha of [.5,1]) {
      interpolateWalker(previous,w,alpha,view);
      actor.pose(view,STEP/2,tops);
      if (!view.action) continue;
      actor.model.updateMatrixWorld(true);
      for (const [j,arm] of arms.entries()) {
        for (const { i,bone } of arm.vertices) {
          mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
          const y = p.y - ladder.y, z = lip - p.z;
          const rung = Math.round(y / ladder.rungStep);
          if (rung < 1 || rung > ladder.rungs) continue;
          const gap = Math.max(-z, z-depth, Math.abs(y-rung*ladder.rungStep) - depth/2);
          assert.ok(gap > -.006, bone + ' went through rung ' + rung);
          if (z > depth && gap < .004 && bone.includes('_03_')) contacts[j].add(rung);
        }
      }
    }
  }
  for (const held of contacts) assert.ok(held.size >= 6,'fingers never wrapped around enough rungs');
});

test('Explorer carries the last two holds and shoe contacts into the roof pull', () => {
  const { parts, surfaces } = climbingWall({layout:'standard'});
  const tops = Object.assign(parts.filter(supportsFeet).map(barTop),{explorer:surfaces.explorer});
  for (const { actor, arms, name } of rigs) {
    const w = Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:.56});
    const view = createWalker(), previous = { ...w };
    const thumbs = ['L','R'].map(side => actor.model.getObjectByName('thumb_03_' + side));
    const other = new Vector3();
    const joints = [...arms.flatMap(a => [a.hand,a.hand.parent]), ...actor.feet.map(f => f.ankle)];
    const last = joints.map(() => new Vector3()), p = new Vector3();
    let crossed = false;
    actor.releaseContacts();
    for (let frame = 0; frame < 650 && !crossed; frame++) {
      Object.assign(previous,w);
      // Traverse the outside corner, then climb the perpendicular face.
      const right = w.holdId >= 2 && w.holdId < 15;
      const x = Math.sin(w.yaw), z = Math.cos(w.yaw);
      stepWalker(w,right ? -z : x,right ? x : z,STEP,'jog',!frame,w.yaw,false,parts,surfaces,false,false,true,'adventure');
      for (const alpha of [.5,1]) {
        interpolateWalker(previous,w,alpha,view);
        actor.pose(view,STEP/2,tops);
        if (view.action === CLIMB && view.actionTime > .4) {
          for (const arm of arms) checkArm(arm,1.62);
          if (thumbs[0]) {
            const gap = thumbs[0].getWorldPosition(p).distanceTo(thumbs[1].getWorldPosition(other));
            assert.ok(gap > .028,'hands crossed at the outside corner');
          }
        }
        const pulling = previous.action === CLIMB && view.vaultStyle === WALL_PULL;
        for (const [i,joint] of joints.entries()) {
          joint.getWorldPosition(p);
          if (pulling) assert.ok(p.distanceTo(last[i]) < .035,joint.name + ' popped on the roof');
          last[i].copy(p);
        }
        crossed ||= pulling;
      }
    }
    assert.ok(crossed,name + ' missed the roof');
  }
});

test('Tideworks grips keep the supporting fingers on the rope, rungs and rotating shaft',()=>{
  const p=new Vector3();
  for(const {actor,name,mesh,arms} of rigs)for(const stage of ['hoist','beam','wheel','balcony']){
    const returning=stage==='balcony',duration=returning?400:190;
    const c=cliffsideRuins(returning?'wheel':stage),t=c.tide,s=c.checkpoints[c.first];
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer',autoHurdle:true}),
      {x:s.x,z:s.z,groundY:s.y,forwardMantle:1,cameraSprint:1});
    if(returning)Object.assign(w,{yaw:0,z:t.exit.front-WHEEL_STOP,groundY:t.exit.frontY});
    actor.releaseContacts();
    let jumped=false,attached=0,checked=0;
    for(let frame=0;frame<duration+150 && attached<duration;frame++){
      const jump=!jumped && (returning || w.z<s.deck.back+STRIPE);
      jumped||=jump;
      const up=returning ? -1 : attached>95 && attached<122 ? 0 : attached>=122 && attached<149 ? -1:1;
      stepWalker(w,0,-up,STEP,'run',jump,Math.PI,false,c.parts,c.surfaces,false,false,jump,'adventure');
      stepRuins(c,w,STEP);
      actor.pose(w,STEP,c.surfaces);
      if(!w.tideGrip)continue;
      attached++;
      if(w.swingBlend<1)continue;
      for(const arm of arms)checkArm(arm,1.12);
      if(attached%5 || name!=='studio-runner')continue;
      actor.model.updateMatrixWorld(true);
      for(const [i,{vertices}] of arms.entries()){
        const rope=w.tideGrip===HOIST;
        const position=w.gripTravel/(rope?ROPE_STROKE:RUNG)-i;
        const phase=position-2*Math.floor(position/2);
        // Only the loaded hand is pinned during a stroke. During a slide
        // both hands close around the line, one above the other.
        if(w.tideGrip!==WHEEL && phase<1 && w.gripSlide<1)continue;
        if(w.gripSlide>0 && w.gripSlide<1)continue;
        const z=w.tideGrip===BEAM?w.poleZ-(2-phase)*RUNG:w.poleZ;
        const tips=new Set();
        for(const {i:vertex,bone} of vertices){
          mesh.getVertexPosition(vertex,p).applyMatrix4(mesh.matrixWorld);
          const distance=rope?Math.hypot(p.x-w.poleX,p.z-w.poleZ):Math.hypot(p.y-w.poleY,p.z-z);
          const gap=distance-w.poleRadius;
          assert.ok(gap>-.003,stage+' pierced '+bone+' by '+(-gap));
          if(gap<.005 && bone.includes('_03_'))tips.add(bone);
        }
        assert.equal(tips.size,5,stage+' lost a fingertip');
        checked|=1<<i;
      }
    }
    assert.equal(attached,duration);
    if(name==='studio-runner')assert.equal(checked,3);
  }
});

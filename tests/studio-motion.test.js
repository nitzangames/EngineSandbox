import { cliffsideRuins, stepRuins } from '../src/walking/ruins.js';
import { passageCourse } from '../src/walking/passages.js';
import { climbingWall } from '../src/walking/climbingWall.js';
import { CLIMB } from '../src/walking/explorer.js';
import { createEquipment, equipmentInput, stepEquipment, weapons, PISTOL, UZI } from '../src/walking/equipment.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { TURN_END, wallSteering } from '../src/walking/wallTurn.js';
import { runnerFile } from '../src/walking/runner.js';
import { bridgeParts, climbParts, drills, momentumDeck, momentumGate, momentumMarks, practiceParts, practiceSurfaces, yardRails, yardHeight } from '../src/parkour/layout.js';
import { HANG, WALL, UP, SWING, ROLL, SHOULDER, PRECISION, SOFT, STUMBLE } from '../src/walking/traversal.js';
import { groundAt, jumpDecks, jumpLineInset, jumpHurdle, tallPlatform, stairCourse, studioGround, studioRamp } from '../src/walking/ground.js';
import { CLIMB_ONTO, CLIMB_OVER, climbPhase, HAND_VAULT, SPEED_VAULT, KONG_VAULT, LAZY_VAULT, SPRINT_HURDLE, STEP_VAULT, VAULT_END } from '../src/walking/vault.js';
import { barTop, insidePart, supportsFeet, beam, climbFaces, courseParts, vaultRail, bodyHeight } from '../src/walking/course.js';
import { WALL_STEP } from '../src/walking/highClimb.js';
import { contactSamples } from '../src/walking/shoes.js';
import { JUMP_END, JUMP_LAND, JUMP_LOAD } from '../src/walking/jump.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, AnimationClip, Line3, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWalker, interpolateWalker, stepWalker, STEP, STRIDE, WALK_CONTACT, JOG_SPEED, RUN_SPEED, JOG_STRIDE, JOG_CONTACT, RUN_STRIDE, RUN_CONTACT } from '../src/walking/controller.js';
import { createDummyPose, createWalkerPose } from '../src/walking/pose.js';
import { loadWalkerRig } from '../tools/walker-glb.mjs';
import { createBlock, narrowWindowX, windowHead } from '../src/walking/block.js';

async function loadGLB(name) {
  const bytes = await readFile(new URL('../public/characters/' + name, import.meta.url));
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

for (const { gait, file, schedule, stride } of [
  { gait: 'walk', file: 'walk.glb', schedule: WALK_CONTACT, stride: STRIDE },
  { gait: 'jog', file: 'jog.glb', schedule: JOG_CONTACT, stride: JOG_STRIDE },
  { gait: 'run', file: 'run.glb', schedule: RUN_CONTACT, stride: RUN_STRIDE }
]) {
  test('both ' + gait + ' clips match the distance driven during each foot contact', async t => {
    const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile });
    const capture = await loadGLB(file);
    const npc = await loadGLB('practice-dummy.glb');
    for (const { name, object, clips, feet } of [
      { name: 'Studio walker', object: studio.scene, clips: capture.animations, feet: ['toe_L', 'toe_R'] },
      { name: 'Practice dummy', object: npc.scene, clips: npc.animations, feet: ['LeftToe', 'RightToe'] }
    ]) {
      const clip = AnimationClip.findByName(clips, gait);
      const mixer = new AnimationMixer(object);
      mixer.clipAction(clip).play();
      for (const [side, foot] of feet.entries()) {
        const joint = object.getObjectByName(foot);
        const start = schedule[side ? 'right' : 'left'];
        const toe = new Vector3();
        let anchor = 0, worst = 0;
        for (let frame = 0; frame <= 30; frame++) {
          const phase = frame / 30 * schedule.duration;
          mixer.setTime((start + phase) * clip.duration);
          const z = joint.getWorldPosition(toe).z + phase * stride;
          if (!frame) anchor = z;
          worst = Math.max(worst, Math.abs(z - anchor));
        }
        t.diagnostic(name + ' ' + foot + ' maximum slip ' + (worst * 100).toFixed(2) + ' cm');
        assert.ok(worst < .02, name + ' ' + foot + ' stride mismatch exceeds 2 cm');
      }
    }
  });
}

test('both rigs roll through the walking step and recover the running heel behind the hip', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = await Promise.all(['walk', 'jog', 'run'].map(gait => loadGLB(gait + '.glb')));
  const dummy = await loadGLB('practice-dummy.glb');
  const actors = [
    createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations)),
    createDummyPose(dummy.scene, dummy.animations)
  ];
  const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3();
  const shoe = new Vector3(), rotation = new Quaternion();
  for (const actor of actors) for (const gait of ['walk', 'jog', 'run']) {
    const w = createWalker(0);
    actor.releaseContacts();
    const steps = actor.feet.map(() => ({ heel: false, push: false, loaded: false, recovery: 0 }));
    for (let frame = 0; frame < 140; frame++) {
      stepWalker(w, 0, 1, STEP, gait);
      actor.pose(w, STEP);
      if (frame < 60) continue;
      for (const [i, foot] of actor.feet.entries()) {
        const step = steps[i];
        foot.hip.getWorldPosition(hip);
        foot.knee.getWorldPosition(knee);
        foot.ankle.getWorldPosition(ankle);
        if (ankle.z < hip.z) step.recovery = Math.max(step.recovery, ankle.y);
        const flex = ankle.sub(knee).angleTo(knee.sub(hip)) * 180 / Math.PI;
        if (gait === 'walk') {
          const phase = (w.phase + 1 - (i ? WALK_CONTACT.right : WALK_CONTACT.left)) % 1;
          shoe.set(0, 0, 1).applyQuaternion(foot.ankle.getWorldQuaternion(rotation));
          if (phase > .91 && phase < .95) step.heel ||= shoe.y > .15;
          if (phase < .025) step.loaded ||= flex > 8 && flex < 25;
          if (phase > .44 && phase < .49) step.push ||= shoe.y < -.25;
        } else if (foot.planted && foot.influence > .97) {
          assert.ok(flex < 65, gait + ' sank too low on the supporting knee');
          step.loaded = true;
        }
      }
    }
    for (const step of steps) {
      assert.ok(step.loaded, gait + ' needs a stable supporting leg');
      if (gait === 'walk') assert.ok(step.heel && step.push, 'Shoe should roll from heel to toe');
      else assert.ok(step.recovery > (gait === 'run' ? .48 : .36), gait + ' trailing heel stayed low');
    }
  }
});

test('the practice dummy lowers its arms and keeps its supporting foot through starts, turns and stops', async () => {
  const { scene, animations } = await loadGLB('practice-dummy.glb');
  const actor = createDummyPose(scene, animations);
  const state = createWalker();
  state.yaw = 0;
  const point = new Vector3(), shoulder = new Vector3();
  const stableSamples = [0, 0];
  const mesh = scene.getObjectByName('humanoid');
  const positions = mesh.geometry.getAttribute('position');
  const soleVertices = [];
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < 0.002) soleVertices.push(i);
  }
  assert.ok(soleVertices.length >= 8, 'Find both boots in the shipped mesh');
  for (const [dx, dz, count] of [[0, 0, 60], [0, 1, 180], [1, 0, 90], [-1, 0, 75], [0, 0, 45]]) {
    for (let frame = 0; frame < count; frame++) {
      stepWalker(state, dx, dz, STEP);
      actor.pose(state, STEP);
      scene.updateMatrixWorld(true);
      let lowest = Infinity;
      for (const i of soleVertices) lowest = Math.min(lowest, mesh.localToWorld(mesh.getVertexPosition(i, point)).y);
      assert.ok(Math.abs(lowest) < 0.003, 'One boot should meet the floor even while blending to a stop');
      for (const [i, side] of ['Left', 'Right'].entries()) {
        scene.getObjectByName(side + 'Arm').getWorldPosition(shoulder);
        scene.getObjectByName(side + 'Hand').getWorldPosition(point);
        scene.worldToLocal(shoulder);
        scene.worldToLocal(point);
        assert.ok(shoulder.y - point.y > 0.27, 'Wrist should stay below the shoulder');
        assert.ok(Math.abs(shoulder.x - point.x) < 0.18, 'Relaxed arm should swing near the side');
        const foot = actor.feet[i];
        if (!foot.planted || foot.influence < 0.97) continue;
        stableSamples[i]++;
        foot.toe.getWorldPosition(point);
        assert.ok(Math.hypot(point.x - foot.anchor.x, point.z - foot.anchor.z) < 0.02, side + ' supporting toe drift');
      }
    }
  }
  assert.ok(stableSamples.every(count => count > 30));
});

for (const gait of ['jog', 'run']) {
  test(gait + ' rolls off each sole into flight and keeps the knees tracking forward on both rigs', async t => {
    const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
    const walk = await loadGLB('walk.glb'), jog = await loadGLB('jog.glb');
    const run = await loadGLB('run.glb');
    const npc = await loadGLB('practice-dummy.glb');
    const hero = createWalkerPose(studio.scene, studio.animations, [...walk.animations, ...jog.animations, ...run.animations]);
    const guest = createDummyPose(npc.scene, npc.animations);
    for (const [actor, meshName] of [[hero, 'studio-runner'], [guest, 'humanoid']]) {
      const mesh = actor.model.getObjectByName(meshName);
      const point = new Vector3();
      const shoes = [];
      actor.model.updateMatrixWorld(true);
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        if (mesh.localToWorld(mesh.getVertexPosition(i, point)).y < 0.14) shoes.push(i);
      }
      assert.ok(shoes.length > 20);
      function soleHeight() {
        let lowest = Infinity;
        for (const id of shoes) lowest = Math.min(lowest, mesh.localToWorld(mesh.getVertexPosition(id, point)).y);
        return lowest;
      }
      const state = createWalker();
      state.yaw = 0;
      let peakFlight = 0, flights = 0, airborne = false, worstDrift = 0;
      // Two consecutive height differences catch one-frame hitches at landing and loop wrap.
      const body = (meshName === 'humanoid' ? ['Hips', 'Head'] : ['hips', 'head']).map(name => ({
        bone: actor.model.getObjectByName(name), heights: []
      }));
      const support = [0, 0], flexion = [0, 0];
      const armNames = meshName === 'humanoid' ? ['LeftArm', 'LeftForeArm', 'LeftHand'] : ['upperarm_L', 'forearm_L', 'hand_L'];
      const arm = armNames.map(name => actor.model.getObjectByName(name));
      let handFront = -Infinity, handBack = Infinity;
      for (let i = 0; i < 240; i++) {
        stepWalker(state, 0, 1, STEP, gait);
        actor.pose(state, STEP);
        if (state[gait] < 0.999) continue;
        actor.model.updateMatrixWorld(true);
        const sole = soleHeight();
        assert.ok(sole > -0.003, 'Shoe sank into the floor');
        peakFlight = Math.max(peakFlight, sole);
        if (gait === 'run') {
          for (const { bone, heights } of body) heights.push(bone.getWorldPosition(point).y);
        }
        const [shoulder, elbow, wrist] = arm.map(bone => actor.model.worldToLocal(bone.getWorldPosition(new Vector3())));
        const upper = elbow.clone().sub(shoulder), lower = wrist.clone().sub(elbow);
        assert.ok(upper.angleTo(lower) > Math.PI / 3, 'Elbows should stay bent through the stride');
        handFront = Math.max(handFront, wrist.z);
        handBack = Math.min(handBack, wrist.z);
        if (sole > 0.012 && !airborne) flights++;
        airborne = sole > 0.012;
        for (const [side, foot] of actor.feet.entries()) {
          const [hip, knee, ankle] = [foot.hip, foot.knee, foot.ankle].map(b => actor.model.worldToLocal(b.getWorldPosition(new Vector3())));
          const thigh = knee.sub(hip), axis = ankle.clone().sub(hip).normalize();
          const shin = ankle.sub(hip).sub(thigh);
          flexion[side] = Math.max(flexion[side], thigh.angleTo(shin) * 180 / Math.PI);
          const bend = thigh.addScaledVector(axis, -thigh.dot(axis));
          assert.ok(Math.abs(Math.atan2(bend.x, bend.z)) < 0.4, 'Knee swung across the line of travel');
          if (!foot.planted || foot.influence < 0.97) continue;
          assert.ok(sole < 0.004, 'A planted shoe must touch the floor');
          support[side]++;
          foot.toe.getWorldPosition(point);
          worstDrift = Math.max(worstDrift, Math.hypot(point.x - foot.anchor.x, point.z - foot.anchor.z));
        }
      }
      if (gait === 'run') {
        // A 135-degree cut still brakes through a jog at the higher top speed.
        let blendedFrames = 0;
        for (let i = 0; i < 80; i++) {
          stepWalker(state, 1, -1, STEP, 'run');
          actor.pose(state, STEP);
          if (state.run <= 0.05 || state.run >= 0.95) continue;
          blendedFrames++;
          actor.model.updateMatrixWorld(true);
          assert.ok(soleHeight() > -0.003, 'Turning jog/run blend sank through the floor');
        }
        assert.ok(blendedFrames >= 10);
        for (const { bone, heights } of body) {
          const excursion = Math.max(...heights) - Math.min(...heights);
          assert.ok(excursion > 0.04 && excursion < 0.12, bone.name + ' should rise and fall with the stride');
          for (let i = 2; i < heights.length; i++) {
            const acceleration = (heights[i] - 2 * heights[i - 1] + heights[i - 2]) / STEP ** 2;
            assert.ok(Math.abs(acceleration) < 35, bone.name + ' vertical hitch at run frame ' + i);
          }
        }
      }
      assert.ok(flights >= 7 && Math.abs(peakFlight - (gait === 'run' ? 0.055 : 0.028)) < 0.006);
      assert.ok(support.every(n => n > 35) && worstDrift < 0.01);
      assert.ok(flexion.every(angle => angle > (gait === 'run' ? 95 : 80)));
      assert.ok(handFront - handBack > 0.16, 'The bent arm swings at the shoulder');
      t.diagnostic(meshName + ' — peak sole clearance ' + (peakFlight * 100).toFixed(1)
        + ' cm, maximum planted drift ' + (worstDrift * 1000).toFixed(1) + ' mm');
    }
  });
}

test('both rigs clear the floor, release their feet in flight, and absorb touchdown at each pace', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const captures = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap']
    .map(file => loadGLB(file + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, captures.flatMap(c => c.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, meshName, hipName] of [[hero, 'studio-runner', 'hips'], [guest, 'humanoid', 'Hips']]) {
    const mesh = actor.model.getObjectByName(meshName);
    const hip = actor.model.getObjectByName(hipName);
    const point = new Vector3(), soles = [];
    actor.model.updateMatrixWorld(true);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (mesh.localToWorld(mesh.getVertexPosition(i, point)).y < 0.14) soles.push(i);
    }
    assert.ok(soles.length > 20);
    for (const gait of ['idle', 'walk', 'jog', 'run']) {
      const state = createWalker(), pace = gait === 'idle' ? 'walk' : gait, forward = gait === 'idle' ? 0 : 1;
      actor.releaseContacts();
      state.yaw = 0;
      for (let i = 0; i < 120; i++) {
        stepWalker(state, 0, forward, STEP, pace);
        actor.pose(state, STEP);
      }
      let clearance = 0, impactHeight = 0, compression = 0, lastHip = hip.getWorldPosition(point).y;
      for (let i = 0; i < 72; i++) {
        stepWalker(state, 0, forward, STEP, pace, i === 0);
        actor.pose(state, STEP);
        actor.model.updateMatrixWorld(true);
        let lowest = Infinity;
        for (const id of soles) lowest = Math.min(lowest, mesh.localToWorld(mesh.getVertexPosition(id, point)).y);
        if (state.jumpTime < JUMP_END) assert.ok(lowest > -0.003, meshName + ' shoe below floor during ' + gait + ' jump');
        if (state.y > 0) {
          assert.ok(actor.feet.every(f => !f.planted && f.influence === 0));
          clearance = Math.max(clearance, lowest);
        }
        const hipY = hip.getWorldPosition(point).y;
        if (Math.abs(state.jumpTime - JUMP_LOAD) < STEP) assert.ok(Math.abs(hipY - lastHip) < 0.085, 'Toe-off hitch');
        if (state.jumpTime >= JUMP_LAND && state.jumpTime < JUMP_LAND + STEP) impactHeight = hipY;
        if (state.jumpTime >= JUMP_LAND && state.jumpTime < JUMP_LAND + 0.16) compression = Math.max(compression, impactHeight - hipY);
        lastHip = hipY;
      }
      assert.ok(clearance > (gait === 'run' ? 0.5 : 0.27));
      assert.ok(compression > 0.035, 'Hips should drop on landing');
    }
    const middle = (jumpHurdle.front + jumpHurdle.back) / 2;
    for (const dz of [-1, 1]) for (const auto of [false, true]) {
      const w = createWalker(dz < 0 ? Math.PI : 0, { autoHurdle: auto });
      w.x = jumpHurdle.x; w.z = middle - dz * (auto && dz > 0 ? 6.9 : 5.5);
      actor.releaseContacts();
      let pressed = false, samples = 0, clearance = Infinity;
      for (let i = 0; i < 150; i++) {
        const press = !auto && !pressed && dz * (middle - w.z) <= jumpHurdle.runMark;
        pressed ||= press;
        stepWalker(w, 0, dz, STEP, 'run', press, w.yaw, false, courseParts, studioGround, false, false, false, 'adventure');
        actor.pose(w, STEP, studioGround);
        if ((!pressed && !auto) || Math.abs(w.z - middle) > 1.5) continue;
        if (auto && Math.abs(w.z - middle) < .08) {
          assert.equal(w.vaultStyle, SPRINT_HURDLE);
          const front = actor.feet[0].ankle.getWorldPosition(point).z;
          const back = actor.feet[1].ankle.getWorldPosition(point).z;
          assert.ok(Math.abs(front - back) > .65, meshName + ' hurdle stride collapsed');
        }
        actor.model.updateMatrixWorld(true);
        for (const id of soles) {
          mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
          if (point.z < jumpHurdle.back || point.z > jumpHurdle.front) continue;
          clearance = Math.min(clearance, point.y - jumpHurdle.frontY);
          samples++;
        }
      }
      assert.ok(samples > 20 && clearance > 0.015, meshName + ' shoe clearance over hurdle ' + clearance);
    }
  }
});

test('both rigs reach sideways, fold their feet back on reverse jumps and clear the floor on steering and braking', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const captures = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap',
    'strafe-left', 'strafe-right', 'backpedal'].map(file => loadGLB(file + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, captures.flatMap(c => c.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  const point = new Vector3(), left = new Vector3(), right = new Vector3();
  for (const actor of [hero, guest]) {
    const mesh = actor.model.getObjectByName(actor === hero ? 'studio-runner' : 'humanoid');
    const soles = [];
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
      if (mesh.localToWorld(mesh.getVertexPosition(i, point)).y < .1) soles.push(i);
    assert.ok(soles.length > 6);
    for (const [x, z, steer, brake] of [[1,0,0,0],[-1,0,0,0],[0,-1,0,0],[0,1,1,0],[0,1,-1,0],[0,1,0,1]]) {
      actor.releaseContacts();
      const w = createWalker(0);
      for (let i = -92; i <= 48; i++) {
        stepWalker(w, w.y && steer ? steer : x, w.y && brake ? -1 : z, STEP, 'run', !i, 0);
        actor.pose(w, STEP);
        if (!w.y) continue;
        actor.model.updateMatrixWorld(true);
        actor.feet[0].ankle.getWorldPosition(left);
        actor.feet[1].ankle.getWorldPosition(right);
        assert.ok(left.distanceTo(right) > .15 && left.x > right.x);
        if (i === 30 && x) assert.ok(x * ((x > 0 ? left : right).x - w.x) > .24);
        if (i === 30 && z < 0) assert.ok(Math.max(left.z, right.z) < w.z - .08);
        if (w.y < .18) for (const id of soles)
          assert.ok(mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld).y > -.003);
      }
    }
  }
});

function checkArmMotion(hand) {
  const elbow=hand.parent;
  const direction=new Vector3(), axis=new Vector3();
  function hinge(){
    direction.copy(hand.position).applyQuaternion(elbow.quaternion);
    return axis.crossVectors(elbow.position,direction).normalize();
  }
  const reference=hinge().clone();
  const fingers=(hand.children.find(b=>b.name.startsWith('middle_01')) ?? hand).position;
  return limit=>{
    assert.ok(reference.angleTo(hinge())<.05,hand.name+' changed elbow axis');
    const bend=hand.position.angleTo(direction.copy(fingers).applyQuaternion(hand.quaternion));
    assert.ok(bend<limit,hand.name+' wrist bent '+bend);
  };
}

test('both rigs load alternate toes and hands on fixed wall seams and ladder rungs through a speed change', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const walk = await loadGLB('walk.glb'), npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, walk.animations);
  const guest = createDummyPose(npc.scene, npc.animations);
  const parts = [...climbParts,...bridgeParts];
  const ground = Object.assign([], { climbs:climbFaces(parts) });
  const tops = Object.assign(parts.map(barTop), { climbs:ground.climbs });
  const point = new Vector3();
  for (const actor of [hero,guest]) {
    const mesh = actor.model.getObjectByName(actor===hero ? 'studio-runner' : 'humanoid');
    const hands = (actor===hero ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(n=>actor.model.getObjectByName(n));
    const checkArms=hands.map(checkArmMotion);
    const fingers = hands.map(hand=>{
      const bones = new Set(), indices=[];
      hand.traverse(bone=>bones.add(mesh.skeleton.bones.indexOf(bone)));
      const skin = mesh.geometry.attributes.skinIndex;
      for (let j=0; j<skin.count; j++) if (bones.has(skin.getX(j))) indices.push(j);
      return indices;
    });
    const {shoes} = contactSamples(mesh);
    for (const {platform:p} of ground.climbs) for(const offset of p===bridgeParts[0] ? [-.16,.16] : [0]) {
      const lip = p.z+p.d/2;
      const w = Object.assign(createWalker(Math.PI), { x:p.x+offset, z:lip+.37, forwardMantle:1 });
      const old = {...w}, view = createWalker();
      const contacts = [new Map(),new Map(),new Map(),new Map()];
      const lift = [0,0,0,0];
      const plantedAcross = [0,0,0,0], anchors = new Map();
      actor.releaseContacts();
      for (let tick=0; tick<300; tick++) {
        Object.assign(old,w);
        stepWalker(w,0,0,STEP,tick<80?'jog':'run',!tick,Math.PI,false,parts,ground,false,false,true);
        for (const alpha of [.5,1]) {
          interpolateWalker(old,w,alpha,view);
          actor.pose(view,STEP/2,tops);
          actor.model.updateMatrixWorld(true);
          if(offset && view.action)for(const check of checkArms)check(1.22);
          if (!view.action || view.y<.55 || view.y>4.4) continue;
          for (let side=0; side<2; side++) {
            let toe=Infinity, sole=Infinity, toeHeight=0;
            for (const id of shoes[side]) {
              mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
              if (point.z-lip<toe) { toe=point.z-lip; toeHeight=point.y; }
              sole = Math.min(sole,point.y);
            }
            if (!p.rungs) {
              let fingertip=Infinity, gripHeight=0;
              for (const id of fingers[side]) {
                mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
                if (point.z-lip<fingertip) { fingertip=point.z-lip; gripHeight=point.y; }
              }
              assert.ok(actor.feet[side].knee.getWorldPosition(point).z > lip+.085);
              for (const hand of [true,false]) {
                const limb=side+(hand?0:2), distance=hand?fingertip:toe;
                assert.ok(distance>-.004, 'Wall penetration ' + distance);
                lift[limb]=Math.max(lift[limb],distance);
                const height=(hand?gripHeight:toeHeight)-p.h, seam=Math.round(height/WALL_STEP);
                if (distance>.005 || Math.abs(height-seam*WALL_STEP)>.012) continue;
                const holds=contacts[limb];
                holds.set(seam,(holds.get(seam)??0)+1);
                if(offset && view.y<2.9){
                  const id=limb+'/'+seam;
                  const joint=hand ? hands[side] : actor.feet[side].toe;
                  if(!anchors.has(id))anchors.set(id,[]);
                  anchors.get(id).push({limb,x:view.x,point:joint.getWorldPosition(new Vector3())});
                }
              }
              continue;
            }
            hands[side].getWorldPosition(point);
            // Count only holds at the actual rung face, excluding passing limbs.
            for (const hand of [true,false]) {
              const height = (hand ? point.y : sole) - p.y - p.rungHeight/2;
              const rung = Math.round(height/p.rungStep);
              if (Math.abs(height-rung*p.rungStep)>.006 || (hand ? Math.abs(point.z-lip-.048)>.006 : toe>0)) continue;
              const holds = contacts[side+(hand?0:2)];
              holds.set(rung,(holds.get(rung) ?? 0)+1);
            }
          }
        }
        if (!w.action && w.vaultTime===VAULT_END) break;
      }
      assert.equal(w.groundY,p.h);
      if(offset){
        // Exclude the first and last 25 ms of contact as the fingers hook
        // and peel away. The loaded hand or toe must stay on the same seam.
        for(const [id,frames] of anchors){
          const anchor=frames[3];
          for(const {limb,x,point} of frames.slice(3,-3)){
            assert.ok(anchor.point.distanceTo(point)<.002,'Slide on bridge seam '+id+' by '+anchor.point.distanceTo(point));
            plantedAcross[limb]=Math.max(plantedAcross[limb],Math.abs(x-anchor.x));
          }
        }
        assert.ok(plantedAcross.every(d=>d>.25),'Travel during four bridge plants '+plantedAcross);
      }
      if (!p.rungs) assert.ok(lift.every(gap=>gap>.085), 'Unloaded limbs must clear the wall');
      for (const limb of contacts) {
        const planted = [...limb.keys()].filter(rung=>limb.get(rung)>=(p.rungs?12:20));
        assert.ok(planted.length>=(p.rungs?5:3), 'Sustained grip or step on ' + planted);
        for (let i=1; i<planted.length; i++) assert.equal(planted[i]-planted[i-1],2);
      }
    }
  }
});

test('both rigs swing opposite the high knee and gather both hands before an angled deck catch', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap']
    .map(n => loadGLB(n + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  const [low, high] = practiceSurfaces;
  const lip = high.x - high.w / 2;
  const point = new Vector3(), shoulder = new Vector3();
  for (const actor of [hero, guest]) {
    const mesh = actor.model.getObjectByName(actor === hero ? 'studio-runner' : 'humanoid');
    const hands = (actor === hero ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(n => actor.model.getObjectByName(n));
    const pushes = new Set();
    for (const route of ['standing', 'early', 'late', 'drop', 'catch']) {
      const elevated = route === 'drop' || route === 'catch';
      const ground = route === 'catch' ? practiceSurfaces : elevated ? [low] : [];
      const kit = createEquipment(false, true), input = equipmentInput();
      input.slot = 1;
      const w = createWalker(Math.PI / 2);
      w.combatMoves = w.forwardMantle = 1;
      w.x = low.x - 1.8;
      w.groundY = elevated ? low.frontY : 0;
      actor.releaseContacts();
      let start = -1, prepared = 0, planted = 0;
      const previous = hands.map(() => new Vector3());
      for (let tick = 0; tick < 120; tick++) {
        if (start < 0 && (route === 'standing' ? tick === 45 : w.x > low.x + (route === 'early' ? .45 : 2.04))) start = tick;
        const frame = tick - start;
        const turn = route === 'catch' && start >= 0 && frame > 24 && frame < 34;
        stepWalker(w, route === 'standing' ? 0 : 1, 0, STEP, 'run', !frame, turn ? 2.03 : Math.PI / 2, false, [], ground);
        if (elevated) stepEquipment(kit, w, input, STEP, [], ground);
        actor.pose(w, STEP, ground, elevated ? kit.carry : undefined);
        if (start < 0) continue;
        if (route !== 'catch') {
          if (frame !== 20 && frame !== 40) continue;
          assert.ok(w.y > 0 && !!w.edgeLeap === elevated);
          if (!elevated) pushes.add(w.launchFoot);
          let drive = 0;
          for (const [i, hand] of hands.entries()) {
            hand.getWorldPosition(point).sub(hand.parent.parent.getWorldPosition(shoulder));
            const direction = (i ? -1 : 1) * w.launchFoot * Math.sign(w.verticalVelocity);
            if (route === 'standing') {
              // Both hands swing ahead, but only the right rises past its
              // shoulder; the left trails well below it, then both come down.
              assert.ok(frame === 20 ? point.x > .26 : point.y < 0, 'standing arm swing');
              if (frame === 20 && !i) drive = point.y;
              else if (frame === 20) assert.ok(point.y > .1 && point.y - drive > .12, 'standing arms split');
            } else assert.ok(point.x * direction > .24 && point.y * direction > .15, route + ' arm drive');
          }
          if (frame === 40) break;
        } else {
          // The same takeoff now meets the higher deck. Follow the lip
          // through a turn, including the transition into the pull-up.
          const close = w.x > lip - .45 && w.vaultTime === VAULT_END;
          if (close) prepared++;
          if (w.vaultTime > .19 && w.vaultTime < VAULT_END) planted++;
          if (close || w.vaultTime < VAULT_END) {
            actor.model.updateMatrixWorld(true);
            for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
              mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
              assert.ok(Math.min(point.x - lip, high.frontY - point.y) < .005, 'reaching pose clipped the deck');
            }
          }
          for (const [i, hand] of hands.entries()) {
            hand.getWorldPosition(point);
            if (close || w.vaultTime < VAULT_END) {
              assert.ok(Math.abs(point.x - lip) < .10 && point.y > high.frontY && point.y < high.frontY + .21);
              assert.ok(point.distanceTo(previous[i]) < .08, 'wrist snapped during the catch');
            }
            previous[i].copy(point);
          }
          if (planted === 3) break;
        }
      }
      if (route === 'catch') assert.ok(prepared >= 4 && planted === 3);
    }
    assert.deepEqual(pushes, new Set([0, 1, -1]));
  }
});

test('both rigs lead with the free knee, land on it, and fit both shoes to a precision block', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const captures = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap']
    .map(file => loadGLB(file + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, captures.flatMap(c => c.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  const point = new Vector3(), other = new Vector3();
  for (const actor of [hero, guest]) {
    const mesh = actor.model.getObjectByName(actor === hero ? 'studio-runner' : 'humanoid');
    const sneakers = [[], []];
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.localToWorld(mesh.getVertexPosition(i, point));
      if (point.y < .1) sneakers[point.x > 0 ? 0 : 1].push(i);
    }
    assert.ok(sneakers.every(ids => ids.length > 3));
    const sides = new Set();
    for (const approach of [76, 92]) {
      actor.releaseContacts();
      const w = createWalker(0);
      let anchor = 0;
      for (let i = -approach; i <= 53; i++) {
        stepWalker(w, 0, 1, STEP, 'run', i === 0, 0);
        actor.pose(w, STEP);
        if (i < 0) continue;
        const side = w.launchFoot > 0 ? 0 : 1;
        const push = actor.feet[side].toe.getWorldPosition(point);
        const lead = actor.feet[1 - side].toe.getWorldPosition(other);
        if (i === 9) {
          anchor = push.z;
          sides.add(w.launchFoot);
        }
        if (i >= 10 && i <= 13) {
          assert.ok(Math.abs(push.z - anchor) < .01 && push.y < .05);
          assert.ok(lead.y > push.y + .25);
        }
        if (i === 30) assert.ok(lead.z > push.z + .6 && push.y > .5);
        if (i === 47) assert.ok(lead.y < .06 && push.y > lead.y + .05 && lead.z > push.z);
        if (i === 51) assert.ok(actor.feet[1 - side].influence > .95);
      }
    }
    assert.deepEqual(sides, new Set([1, -1]));
    actor.releaseContacts();
    // Use the studio's running jump, which discounts launch speed when
    // classifying drops but still needs a two-foot landing on this block.
    const w = Object.assign(createWalker(Math.PI), { x: drills.precision.x, z: drills.precision.z, groundY: drills.precision.y, forwardMantle: 1 });
    let pressed = false, count = 0, predicted = 0, maxGap = 0;
    const anchors = [new Vector3(), new Vector3()];
    for (let i = 0; i < 160 && count < 17; i++) {
      const press = !pressed && w.z <= -1.77;
      pressed ||= press;
      stepWalker(w, 0, count ? 0 : -1, STEP, 'run', press, Math.PI, false, practiceParts, practiceSurfaces);
      actor.pose(w, STEP, practiceSurfaces);
      if (w.y && w.touchIn < .15 && !predicted) predicted = w.touchSurface;
      if (w.impact !== PRECISION) continue;
      assert.ok(predicted && w.narrow === predicted);
      const p = practiceSurfaces[predicted - 1];
      actor.model.updateMatrixWorld(true);
      for (let side = 0; side < 2; side++) {
        actor.feet[side].ankle.getWorldPosition(point);
        if (!count) anchors[side].copy(point);
        assert.ok(Math.hypot(point.x - anchors[side].x, point.z - anchors[side].z) < .005);
        let low = Infinity;
        for (const id of sneakers[side]) {
          mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
          assert.ok(point.z > p.back && point.z < p.front && Math.abs(point.x - p.x) < p.w * .5);
          low = Math.min(low, point.y - p.frontY);
        }
        maxGap = Math.max(maxGap, Math.abs(low));
      }
      count++;
    }
    assert.equal(count, 17);
    assert.ok(maxGap < .008);
    t.diagnostic(mesh.name + ' precision landing, peak sole gap ' + (maxGap * 1000).toFixed(1) + ' mm');
  }
});

test('both rigs swing once and open their arms through a precision stop or a linked jump', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = await Promise.all(['walk','jog','run','jump','leap'].map(n => loadGLB(n + '.glb')));
  const dummy = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations));
  const guest = createDummyPose(dummy.scene, dummy.animations);
  const { x, y, z } = drills.precision;
  for (const actor of [hero, guest]) {
    const wrists = (actor === hero ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(n => actor.model.getObjectByName(n));
    const last = wrists.map(() => new Vector3()), point = new Vector3(), shoulder = new Vector3();
    const launches = new Set();
    let peak = 0;
    // Vary the run-up to change the pushing foot without moving the target.
    for (const [linked, fps] of [[false, 120], [true, 120], [true, 30]]) {
      actor.releaseContacts();
      const w = Object.assign(createWalker(Math.PI), { x, groundY: y, z: linked ? z - 1 : z, forwardMantle: 1 });
      const prev = createWalker(), view = createWalker();
      let pressed = false, queued = false, contact = -1, drove = false;
      for (let tick = 0; tick < 150; tick++) {
        const push = !pressed && w.z <= -1.77;
        const link = linked && !queued && w.verticalVelocity < 0;
        pressed ||= push;
        queued ||= link;
        Object.assign(prev, w);
        stepWalker(w, 0, linked || contact < 0 ? -1 : 0, STEP, 'run', push || link, Math.PI, false,
          practiceParts, practiceSurfaces, false, false, false, 'adventure');
        if (contact < 0 && w.impact === PRECISION) contact = tick;
        // At 30 fps the queued jump can consume the landing between draws.
        if (fps === 30 && tick % 2) continue;
        for (const alpha of fps === 30 ? [1] : [.5, 1]) {
          interpolateWalker(prev, w, alpha, view);
          actor.pose(view, 1 / fps, practiceSurfaces);
          for (const [i, hand] of wrists.entries()) {
            // Subtract the shoulder so sprint speed and the landing dip don't count as arm swing.
            hand.getWorldPosition(point).sub(hand.parent.parent.getWorldPosition(shoulder));
            if (view.y > 0 || contact >= 0) peak = Math.max(peak, point.distanceTo(last[i]) * fps);
            if (contact < 0 && view.y > 0 && Math.abs(view.verticalVelocity) < .15 && view.jumpTime > JUMP_LOAD) {
              launches.add(view.launchFoot);
              assert.ok(-point.z * (i ? -1 : 1) * view.launchFoot > .17, 'Arm should lead opposite the raised knee');
              drove = true;
            }
            if (tick === contact) assert.ok(Math.abs(point.x) > .30, 'Open both arms before touching the block');
            last[i].copy(point);
          }
        }
        if (contact >= 0 && tick - contact >= 17) break;
      }
      assert.ok(drove && contact >= 0);
      assert.equal(w.y > 0, linked);
    }
    assert.deepEqual(launches, new Set([1, -1]));
    assert.ok(peak < 6, 'Wrist snapped during the jump or recovery at ' + peak + ' m/s');
    t.diagnostic((actor === hero ? 'Runner' : 'Dummy') + ' peak wrist speed relative to shoulder ' + peak.toFixed(2) + ' m/s');
  }
});

test('both rigs absorb a sprint stop and take alternating, planted steps to turn in place', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const motion = await Promise.all(['walk', 'jog', 'run'].map(name => loadGLB(name + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const actors = [createWalkerPose(studio.scene, studio.animations, motion.flatMap(m => m.animations)),
    createDummyPose(npc.scene, npc.animations)];
  for (const actor of actors) {
    const head = actor.model.getObjectByName('head') ?? actor.model.getObjectByName('Head');
    const point = new Vector3(), support = new Vector3();
    let peak = 0;
    const w = createWalker(0);
    // Release at different points in both halves of the running stride,
    // including the frames where the old contact used to reattach.
    for (const offset of [0, 4, 8, 11, 16, 20, 24, 27]) {
      Object.assign(w, createWalker(0));
      actor.releaseContacts();
      let previous = 0, velocity = 0;
      for (let i = 0; i < 174 + offset; i++) {
        const braking = i >= 84 + offset;
        stepWalker(w, 0, braking ? 0 : 1, STEP, 'run', false, 0);
        actor.pose(w, STEP);
        const height = head.getWorldPosition(point).y;
        const next = (height - previous) / STEP;
        if (braking || (i >= 2 && i < 48)) peak = Math.max(peak, Math.abs(next - velocity) / STEP);
        previous = height;
        velocity = next;
      }
    }
    assert.ok(peak < 45, 'abrupt start or stop at ' + peak + ' m/s²');
    const z = w.z, phase = w.phase;
    let drift = 0;
    for (const yaw of [2.8, 0]) {
      let foot = 0, steps = 0, lift = 0;
      for (let i = 0; i < 100; i++) {
        stepWalker(w, 0, 0, STEP, 'jog', false, yaw);
        actor.pose(w, STEP);
        assert.equal(w.phase, phase);
        assert.equal(w.z, z);
        assert.equal(w.x, 0);
        if (!w.pivotFoot) continue;
        const planted = w.pivotFoot > 0 ? 1 : 0;
        actor.feet[planted].toe.getWorldPosition(point);
        if (w.pivotFoot !== foot) {
          assert.equal(w.pivotFoot, foot ? -foot : yaw ? 1 : -1);
          foot = w.pivotFoot;
          support.copy(point);
          steps++;
        }
        drift = Math.max(drift, Math.hypot(point.x - support.x, point.z - support.z));
        const floor = point.y;
        lift = Math.max(lift, actor.feet[1 - planted].toe.getWorldPosition(point).y - floor);
      }
      assert.ok(steps >= 3 && steps <= 5 && lift > .05 && lift < .12);
      assert.ok(Math.abs(w.yaw - yaw) < .001 && !w.pivotFoot && !w.leftYaw && !w.rightYaw);
    }
    assert.ok(drift < .005, 'support toe slipped ' + drift + ' m');
    t.diagnostic('Support toe drift ' + (drift * 1000).toFixed(1) + ' mm, peak head acceleration ' + peak.toFixed(1) + ' m/s²');
  }
});

test('both rigs plant alternating feet through lateral, diagonal and backward movement', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const motion = await Promise.all(['walk', 'jog', 'run',
    'strafe-left', 'strafe-right', 'backpedal'].map(name => loadGLB(name + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const actors = [createWalkerPose(studio.scene, studio.animations, motion.flatMap(m => m.animations)),
    createDummyPose(npc.scene, npc.animations)];
  for (const actor of actors) {
    const w = createWalker(0);
    const p = new Vector3(), q = new Vector3();
    let drift = 0, minWidth = Infinity, maxSoleError = 0;
    const mesh = (actor.model.getObjectByName('humanoid') ?? actor.model.getObjectByName('studio-runner'));
    const shoes = [];
    actor.model.updateMatrixWorld(true);
    for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
      if (mesh.localToWorld(mesh.getVertexPosition(id, p)).y < 0.12) shoes.push(id);
    }
    const moves = [[1,0,'walk'], [-1,0,'walk'], [0,-1,'walk'], [1,1,'walk'], [-1,-1,'walk'],
      [1,0,'jog'], [-1,0,'run'], [0,-1,'run'], [-1,1,'run']];
    for (const [x, z, pace] of moves) {
      const stable = [0, 0], highestToe = [0, 0], lowestToe = [Infinity, Infinity];
      for (let i = 0; i < 150; i++) {
        stepWalker(w, x, z, STEP, pace, false, 0);
        actor.pose(w, STEP);
        const [left, right] = actor.feet;
        minWidth = Math.min(minWidth, left.ankle.getWorldPosition(p).x - right.ankle.getWorldPosition(q).x);
        if (i > 40 && i % 4 === 0 && (!x || !z)) {
          actor.model.updateMatrixWorld(true);
          let soleY = Infinity;
          for (const id of shoes) soleY = Math.min(soleY, mesh.localToWorld(mesh.getVertexPosition(id, p)).y);
          maxSoleError = Math.max(maxSoleError, Math.abs(soleY));
        }
        actor.feet.forEach((foot, side) => {
          foot.toe.getWorldPosition(p);
          if (i < 40) return;
          highestToe[side] = Math.max(highestToe[side], p.y);
          lowestToe[side] = Math.min(lowestToe[side], p.y);
          if (!foot.planted || foot.influence < 0.97) return;
          stable[side]++;
          drift = Math.max(drift, Math.hypot(p.x - foot.anchor.x, p.z - foot.anchor.z));
        });
      }
      assert.ok(stable.every(samples => samples >= 7), 'Both feet carry weight');
      assert.ok(highestToe.every((h, i) => h - lowestToe[i] > 0.025), 'Both feet lift during swing');
    }
    t.diagnostic('Planted toe drift ' + (drift * 100).toFixed(2) + ' cm, minimum ankle spacing ' + minWidth.toFixed(3) + ' m, sole height error ' + (maxSoleError * 100).toFixed(2) + ' cm');
    assert.ok(drift < 0.02 && minWidth > 0.158 && maxSoleError < 0.005);
  }
});

test('both rigs clear the beam, plant crouching steps and slide heel first', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = await Promise.all(['walk', 'jog', 'run', 'strafe-left', 'strafe-right', 'backpedal'].map(n => loadGLB(n + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  for (const actor of [createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations)),
    createDummyPose(npc.scene, npc.animations)]) {
    const w = createWalker(0);
    const npcMesh = actor.model.getObjectByName('humanoid');
    const mesh = (npcMesh ?? actor.model.getObjectByName('studio-runner'));
    const crown = [], soles = [];
    const p = new Vector3(), a = new Vector3(), b = new Vector3();
    actor.model.updateMatrixWorld(true);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const y = mesh.localToWorld(mesh.getVertexPosition(i, p)).y;
      if (y > 1.55) crown.push(i);
      if (y < 0.12) soles.push(i);
    }
    assert.ok(crown.length > 8 && soles.length > 8);
    let highest = 0, drift = 0, minKneeLead = Infinity, prevCrown = 0;
    for (const [x, z, crouch] of [[0,0,true], [0,1,true], [1,0,true], [-1,0,true], [0,-1,true], [1,1,true], [0,1,false]]) {
      const support = [0,0];
      for (let i = 0; i < 110; i++) {
        stepWalker(w, x, z, STEP, 'walk', false, 0, crouch);
        actor.pose(w, STEP);
        actor.model.updateMatrixWorld(true);
        let top = -Infinity, floor = Infinity;
        for (const id of crown) top = Math.max(top, mesh.localToWorld(mesh.getVertexPosition(id, p)).y);
        for (const id of soles) floor = Math.min(floor, mesh.localToWorld(mesh.getVertexPosition(id, p)).y);
        assert.ok(top <= bodyHeight(w.crouch), 'Collider must enclose the crown throughout the transition');
        if (w.crouch === 1) highest = Math.max(highest, top);
        if (prevCrown) assert.ok(Math.abs(top - prevCrown) < 0.045, 'Crown moved abruptly');
        prevCrown = top;
        if (w.crouch !== 1) continue;
        assert.ok(Math.abs(floor) < 0.004, 'One sole meets the floor');
        actor.feet.forEach((foot, j) => {
          foot.knee.getWorldPosition(p);
          const hip = foot.hip.getWorldPosition(a), ankle = foot.ankle.getWorldPosition(b);
          minKneeLead = Math.min(minKneeLead, p.z - (hip.z + ankle.z) / 2);
          if (!foot.planted || foot.influence < 0.97) return;
          foot.toe.getWorldPosition(p);
          drift = Math.max(drift, Math.hypot(p.x - foot.anchor.x, p.z - foot.anchor.z));
          support[j]++;
        });
      }
      if ((x || z) && crouch) assert.ok(support.every(n => n > 4));
    }
    // Vary the stride phase at entry, including both flight phases.
    for (let start = 0; start < 8; start++) {
      const runner = createWalker(0);
      runner.phase = start / 8;
      actor.releaseContacts();
      let seated = 0;
      for (let i = 0; i < 175; i++) {
        stepWalker(runner, 0, i < 140 ? 1 : -1, STEP, 'run', false, 0, i >= 105);
        actor.pose(runner, STEP);
        if (runner.crouch === 0) continue;
        actor.model.updateMatrixWorld(true);
        for (const id of crown) {
          const y = mesh.localToWorld(mesh.getVertexPosition(id, p)).y;
          assert.ok(y <= bodyHeight(runner.crouch), 'Sprinting crown escaped its clearance envelope');
        }
        if (runner.slide !== 1) continue;
        seated++;
        const [lead, tucked] = actor.feet;
        assert.ok(!lead.planted && !tucked.planted);
        assert.ok(lead.toe.getWorldPosition(p).y > 0.14);
        assert.ok(lead.ankle.getWorldPosition(a).z > tucked.ankle.getWorldPosition(b).z + 0.4);
        if (start === 0) {
          // Include the trailing fingers and hips as well as the shoes.
          let lowest = Infinity, highest = -Infinity;
          for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
            const y = mesh.localToWorld(mesh.getVertexPosition(id, p)).y;
            lowest = Math.min(lowest, y);
            highest = Math.max(highest, y);
          }
          assert.ok(Math.abs(lowest) < 0.004 && highest < 1.1, 'Seated slide stays grounded and low');
        }
      }
      assert.ok(seated > 15);
    }
    // The trailing hand is uphill of the seated hips on both descents.
    for (const [dz, z] of [[-1, studioRamp.front - 0.4], [1, studioRamp.front + 1.6], [1, studioRamp.back + 0.4]]) {
      const runner = createWalker(dz < 0 ? Math.PI : 0);
      runner.x = stairCourse.x;
      runner.z = z;
      runner.groundY = groundAt(runner.x, z, studioGround, true);
      runner.vz = dz * RUN_SPEED;
      runner.speed = RUN_SPEED;
      runner.weight = runner.run = 1;
      actor.releaseContacts();
      let lowest = Infinity;
      for (let tick = 0; tick < 60; tick++) {
        stepWalker(runner, 0, dz, STEP, 'run', false, runner.yaw, tick === 0, courseParts, studioGround);
        actor.pose(runner, STEP, studioGround);
        if (runner.slide < 0.5) continue;
        actor.model.updateMatrixWorld(true);
        for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          lowest = Math.min(lowest, p.y - groundAt(p.x, p.z, studioGround));
        }
      }
      assert.ok(Math.abs(lowest) < 0.008, 'Sliding hips, fingers and shins clear the grade');
    }
    t.diagnostic(mesh.name + ' — crown ' + highest.toFixed(3) + ' m, planted toe drift ' + (drift * 1000).toFixed(1) + ' mm');
    assert.ok(highest < 1.28, 'Crouch walking keeps the crown below 1.28 m in every direction');
    assert.ok(minKneeLead > 0.20, 'Each bent knee stays forward of its leg midpoint');
    assert.ok(drift < 0.015, 'Supporting toes stay planted');
  }
});

test('idle elbow motion stays continuous between ticks and through both ends of the vault layer', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const walk = await loadGLB('walk.glb'), npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, walk.animations);
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, names] of [[hero, ['forearm_L', 'forearm_R']], [guest, ['LeftForeArm', 'RightForeArm']]]) {
    const elbows = names.map(name => actor.model.getObjectByName(name));
    const idle = createWalker(Math.PI), display = { ...idle };
    const last = elbows.map(() => new Vector3()), point = new Vector3();
    const head = actor.model.getObjectByName(actor === hero ? 'head' : 'Head');
    const facing = new Quaternion(), start = new Quaternion();
    const toes = actor.feet.map(() => new Vector3());
    let glance = 0, minX = Infinity, maxX = -Infinity;
    for (let frame = 0; frame < 600; frame++) {
      // Sample a spread of render fractions over a full idle loop and its seam.
      interpolateWalker(idle, idle, frame / 600, display);
      assert.equal(display.vaultTime, VAULT_END);
      assert.equal(display.jumpTime, JUMP_END);
      actor.pose(display, STEP);
      head.getWorldQuaternion(facing);
      if (!frame) start.copy(facing);
      glance = Math.max(glance, start.angleTo(facing));
      const x = actor.feet[0].hip.parent.getWorldPosition(point).x;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      for (const [i, foot] of actor.feet.entries()) {
        foot.toe.getWorldPosition(point);
        if (!frame) toes[i].copy(point);
        assert.ok(point.distanceTo(toes[i]) < .001, 'Standing weight transfer moved a planted toe');
      }
      for (const [i, elbow] of elbows.entries()) {
        elbow.getWorldPosition(point);
        if (frame > 0) assert.ok(point.distanceTo(last[i]) < 0.001, elbow.name + ' popped at idle');
        last[i].copy(point);
      }
    }
    assert.ok(glance > .25 && glance < .65, 'Look aside without turning the whole body');
    assert.ok(maxX - minX > .045 && maxX - minX < .11, 'Shift between the supporting legs');
    // Only the action clock changes. A vanishing arm weight must leave the
    // sampled elbow in place at both reach and release.
    for (const time of [0, 0.001, VAULT_END - 0.001]) {
      display.vaultTime = time;
      actor.pose(display, 0);
      for (const [i, elbow] of elbows.entries())
        assert.ok(elbow.getWorldPosition(point).distanceTo(last[i]) < 0.001, elbow.name + ' snapped at the vault boundary');
    }
  }
});

test('both rigs stay active through a held jump, free fall and canopy glide', async () => {
  const studio = await loadWalkerRig({path:'public/characters/'+runnerFile, withMesh:true});
  const clips = await Promise.all(['walk','jog','run','jump','leap'].map(n => loadGLB(n+'.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const actor of [hero, guest]) {
    const hand = actor.model.getObjectByName(actor === hero ? 'hand_L' : 'LeftHand');
    const ankle = actor.feet[0].ankle;
    const point = new Vector3(), wrist = new Vector3(), shoe = new Vector3();
    for (const mode of ['jump', 'dive', 'glide']) {
      // Freeze even the altitude and the last airborne sample. Motion
      // must survive the end of the take without relying on root travel.
      const w = Object.assign(createWalker(0), {y:64, jumpTime:JUMP_LAND-.001, fall:18, verticalVelocity:-18});
      if (mode === 'jump') Object.assign(w, {launchFoot:1, leap:1, airSpeed:5, airZ:1, speed:5, vz:5});
      actor.releaseContacts();
      let arm = 0, leg = 0;
      for (let i=0;i<150;i++) {
        actor.pose(w, STEP);
        if (mode !== 'jump') actor.poseFreeFall(w, Number(mode === 'glide'), 0);
        if (!i) {
          hand.getWorldPosition(wrist);
          ankle.getWorldPosition(shoe);
        }
        arm = Math.max(arm, hand.getWorldPosition(point).distanceTo(wrist));
        leg = Math.max(leg, ankle.getWorldPosition(point).distanceTo(shoe));
        assert.equal(actor.model.position.y,w.y);
      }
      assert.ok(leg > .08, mode+' held a static heel');
      if (mode !== 'glide') assert.ok(arm > .095, mode+' held a static arm');
      else assert.ok(arm < .09, 'Keep the steering toggles steady under canopy');
    }

    // Run the actual high drop, including the frames between the last
    // supported step and the first in flight, and the reverse at impact.
    const {x,y,z} = drills.hard;
    const w = Object.assign(createWalker(Math.PI), {x,z,groundY:y,forwardMantle:1});
    const prev = createWalker(), view = createWalker();
    actor.releaseContacts();
    for (let tick=0;tick<210 && !w.impact;tick++) {
      Object.assign(prev, w);
      stepWalker(w,0,-1,STEP,'jog',false,Math.PI,false,practiceParts,practiceSurfaces,false,false,false,'adventure');
      for (let frame=0;frame<3;frame++) {
        interpolateWalker(prev,w,frame/3,view);
        actor.pose(view,STEP/3,practiceSurfaces);
        const height = view.groundY + view.y;
        hand.getWorldPosition(point).y -= height;
        if (view.y) assert.ok(wrist.distanceTo(point) < .07, 'Wrist popped at the lip or before landing');
        wrist.copy(point);
        ankle.getWorldPosition(point).y -= height;
        if (view.y) assert.ok(shoe.distanceTo(point) < .07, 'Shoe dropped into the gap');
        shoe.copy(point);
      }
    }
    assert.ok(w.impact && !w.y);
  }
});

test('both rigs gather the hands on one step and lift them clear of the uphill riser',async()=>{
  const b=createBlock();
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clips=await Promise.all(['walk.glb','jog.glb','run.glb',
    'jump.glb','leap.glb','strafe-left.glb','strafe-right.glb','backpedal.glb'].map(loadGLB));
  const npc=await loadGLB('practice-dummy.glb'),point=new Vector3();
  for(const [actor,name] of [
    [createWalkerPose(studio.scene,studio.animations,clips.flatMap(c=>c.animations)),'studio-runner'],
    [createDummyPose(npc.scene,npc.animations),'humanoid']
  ]){
    const mesh=actor.model.getObjectByName(name);
    const hands=[];
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      const bone=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
      if(/hand|finger|palm/i.test(bone))hands.push(i);
    }
    for(const index of [6,9,10])for(const dir of [-1,1]){
      const p=b.house.floors[index],z=(p.front+p.back)/2,edge=p.x-dir*p.w/2;
      const w=Object.assign(createWalker(dir*Math.PI/2),{x:edge-dir*.37,z,combatMoves:1,forwardMantle:1});
      actor.releaseContacts();
      let planted=0,penetration=0;
      for(let tick=0;tick<64;tick++){
        stepWalker(w,dir,0,STEP,'jog',tick===8,dir*Math.PI/2,false,b.parts,b.surfaces,false,false,false,'adventure');
        actor.pose(w,STEP,b.surfaces);
        const t=w.vaultTime/VAULT_END;
        if(t<.05 || t>.72)continue;
        actor.model.updateMatrixWorld(true);
        let contact=false;
        for(const id of hands){
          mesh.localToWorld(mesh.getVertexPosition(id,point));
          const inset=dir*(point.x-edge);
          if(inset<=0)continue;
          const depth=groundAt(point.x,point.z,b.surfaces)-point.y;
          penetration=Math.max(penetration,Math.min(depth,inset));
          if(t>.2 && t<.4 && point.z>p.back && point.z<p.front && Math.abs(depth)<.015)contact=true;
        }
        if(contact)planted++;
      }
      assert.ok(planted>=4 && penetration<.012,`${name}, tread ${index}, direction ${dir}, ${planted} contacts, penetration ${penetration}`);
    }
  }
});

test('both rigs plant on the window sill and carry both shoes and head through the opening',async()=>{
  const b=createBlock(),sill=b.house.windows.find(p=>p.x===narrowWindowX && p.z===-4);
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const clips=await Promise.all(['walk.glb','jog.glb','run.glb',
    'jump.glb','leap.glb','strafe-left.glb','strafe-right.glb','backpedal.glb'].map(loadGLB));
  const npc=await loadGLB('practice-dummy.glb'),point=new Vector3();
  for(const [actor,name] of [
    [createWalkerPose(studio.scene,studio.animations,clips.flatMap(c=>c.animations)),'studio-runner'],
    [createDummyPose(npc.scene,npc.animations),'humanoid']
  ]){
    const mesh=actor.model.getObjectByName(name);
    const hands=[],shoes=[],head=[];
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      const y=mesh.localToWorld(mesh.getVertexPosition(i,point)).y;
      const bone=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
      if(/hand|finger|palm/i.test(bone))hands.push(i);
      if(y<.175)shoes.push(i);
      if(y>1.45 && i%8===0)head.push(i);
    }
    const rightHand=actor.model.getObjectByName(name==='studio-runner'?'hand_R':'RightHand');
    const wrist=new Vector3();
    for(const approach of ['early','late','standing','auto','left','right']){
      const offset=approach==='left'?-.4:approach==='right'?.4:0;
      const sprint=approach!=='standing' && !offset;
      const yaw=Math.PI+Math.sign(offset)*.72;
      const w=Object.assign(createWalker(yaw,{autoHurdle:approach==='auto'}),{x:sill.x+offset,
        z:sprint?(approach==='late'?1:2):-3.37,combatMoves:1,forwardMantle:1,cameraSprint:1});
      actor.releaseContacts();
      let jumped=false,planted=0,shoeSamples=0,headSamples=0,split=false;
      const knees=[new Vector3(),new Vector3()];
      for(let tick=0;tick<155 && w.z>sill.z-1.8;tick++){
        const press=!jumped && approach!=='auto' && (sprint?w.z-sill.z<(approach==='late'?.73:2.4):tick===8);
        jumped ||= press;
        stepWalker(w,0,offset?0:-1,STEP,sprint?'run':'jog',press,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
        actor.pose(w,STEP,b.surfaces);
        if(w.vaultTime===VAULT_END)continue;
        actor.model.updateMatrixWorld(true);
        const phase=w.vaultTime/VAULT_END;
        if(phase>.22 && phase<.72){
          for(const [i,foot] of actor.feet.entries()){
            const knee=foot.knee.getWorldPosition(point);
            assert.ok(Math.abs(knee.x-w.x)<.24,name+' knee flared sideways');
            if(knees[i].y)assert.ok(knees[i].distanceTo(knee)<.27,name+' knee flipped');
            knees[i].copy(knee);
          }
          const leadZ=actor.feet[0].ankle.getWorldPosition(point).z;
          const heel=actor.feet[1].ankle.getWorldPosition(point);
          split ||= heel.z-leadZ>.23;
          rightHand.getWorldPosition(wrist);
          assert.ok(wrist.distanceTo(heel)>.17,name+' hand swept through the trailing foot');
        }
        for(let i=0;i<mesh.geometry.attributes.position.count;i++){
          mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
          if(Math.abs(point.z-sill.z)<.16)assert.ok(Math.abs(point.x-sill.x)<sill.w/2,name+' struck a jamb');
        }
        let palm=Infinity;
        for(const group of [hands,shoes,head])for(const i of group){
          mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
          if(Math.abs(point.z-sill.z)>sill.d/2)continue;
          if(group===hands)palm=Math.min(palm,point.y-sill.h);
          if(group===shoes){shoeSamples++;assert.ok(point.y>sill.h+.01,name+' shoe caught the sill');}
          if(group===head){headSamples++;assert.ok(point.y<windowHead-.05,name+' head hit the frame');}
        }
        assert.ok(palm>-.005,name+' palm clipped the sill');
        if(palm<.025 && Math.abs(rightHand.getWorldPosition(wrist).y-sill.h)<.09)planted++;
      }
      assert.ok(split && planted>=3 && shoeSamples>20 && headSamples>20 && w.z<sill.z-(offset?1:1.6),name+' '+approach);
    }
  }
});

test('both characters plant the right hand and clear the rail at walking, jogging and running approaches', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const captures = await Promise.all(['walk.glb', 'jog.glb', 'run.glb',
    'jump.glb', 'leap.glb', 'strafe-left.glb', 'strafe-right.glb', 'backpedal.glb'].map(loadGLB));
  const npc = await loadGLB('practice-dummy.glb');
  const studioActor = createWalkerPose(studio.scene, studio.animations, captures.flatMap(c => c.animations));
  const npcActor = createDummyPose(npc.scene, npc.animations);
  const railTop = vaultRail.y + vaultRail.h;
  for (const [actor, meshName, handName] of [[studioActor, 'studio-runner', 'hand_R'], [npcActor, 'humanoid', 'RightHand']]) {
    const mesh = actor.model.getObjectByName(meshName);
    const hand = actor.model.getObjectByName(handName);
    const point = new Vector3(), plant = new Vector3();
    const ankle = new Vector3(), shin = new Vector3(), shoe = new Vector3(), landingToe = new Vector3();
    const handVertices = [], shoeVertices = [];
    for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
      if (mesh.localToWorld(mesh.getVertexPosition(id, point)).y < 0.165) shoeVertices.push(id);
      const bone = mesh.geometry.attributes.skinIndex.getX(id);
      if (mesh.skeleton.bones[bone] === hand) handVertices.push(id);
    }
    let maxDrift = 0, minClearance = Infinity;
    for (const [pace, trigger, sign, fromStop, angle = 0, diagonalKeys = false] of [
      ['run', 0, -1, false], ['run', 0, 1, false, 14],
      ['walk', 0.47, -1, true], ['walk', 0.83, -1, false], ['jog', 0.78, 1, false], ['run', 1.12, -1, false],
      ['jog', 2.35, -1, false], ['run', 2.95, 1, false], ['walk', 1.65, 1, false], ['jog', 1.45, 1, false],
      ['jog', 0.80, -1, false, 30], ['run', 0.80, 1, false, -30],
      ['jog', 0.78, -1, false, 45, true], ['run', 0.78, 1, false, -45, true],
      ['jog', 1.85, 1, false, -45], ['run', 2.2, -1, false, 45],
      ['jog', 0.65, 1, false, 60], ['jog', 0.65, -1, false, -60],
      ['jog', 0.68, 1, false, -60], ['jog', 0.68, -1, false, 60],
      ['run', 2.0, 1, false, -60], ['run', 2.0, -1, false, 60],
      ['jog', 1.75, 1, false, 60], ['jog', 1.75, -1, false, -60],
      ['walk', 0.49, 1, false, -45], ['walk', 0.49, -1, false, -45]
    ]) {
      const dx = Math.sin(angle * Math.PI / 180), dz = sign * Math.cos(angle * Math.PI / 180);
      const yaw = diagonalKeys ? Math.atan2(0, sign) : Math.atan2(dx, dz);
      const automatic = trigger === 0;
      const w = createWalker(yaw, { autoHurdle: automatic });
      const runway = angle && trigger > 1.14 ? 7.2 : 4;
      w.x = vaultRail.x - dx * runway; w.z = vaultRail.z - dz * runway;
      actor.releaseContacts();
      const lastHand = new Vector3(), lastAnkles = actor.feet.map(() => new Vector3());
      const lastRoot = new Vector3(), travel = new Vector3();
      let started = false, committed = false, contacts = 0, crossings = 0, landingFrames = 0;
      for (let i = 0; i < 360; i++) {
        const press = !automatic && !started && Math.abs(w.z - vaultRail.z) <= trigger + 1e-6 &&
          (!fromStop || (w.speed === 0 && w.weight === 0));
        stepWalker(w, dx, dz, STEP, pace, press, yaw, false, courseParts, undefined, false, false, false, automatic ? 'adventure' : 'strafe');
        started ||= press || w.vaultStyle === SPRINT_HURDLE;
        actor.pose(w, STEP);
        if (!started) continue;
        if (w.vaultTime === VAULT_END) {
          if (committed) break;
          hand.getWorldPosition(lastHand);
          lastRoot.set(w.x, w.groundY + w.y, w.z);
          actor.feet.forEach((foot, side) => foot.ankle.getWorldPosition(lastAnkles[side]));
          continue;
        }
        if (!committed && trigger > 1.14) {
          assert.ok(w.vaultJumpTime > 0, 'An early press first started a jump');
          // A full sprint covers 9.5 cm per tick. Measure the discontinuity
          // relative to the travelling root and bound its displacement too.
          travel.set(w.x, w.groundY + w.y, w.z).sub(lastRoot);
          assert.ok(Math.hypot(travel.x, travel.z) <= RUN_SPEED * STEP + .001);
          assert.ok(hand.getWorldPosition(point).sub(travel).distanceTo(lastHand) < 0.045, 'Wrist continuity at catch');
          for (const [i, foot] of actor.feet.entries()) {
            assert.ok(foot.ankle.getWorldPosition(point).sub(travel).distanceTo(lastAnkles[i]) < 0.045, 'Ankle continuity at catch');
          }
        }
        committed = true;
        const phase = w.vaultTime / VAULT_END;
        actor.model.updateMatrixWorld(true);
        if (phase > 0.36 && phase < 0.59) {
          hand.getWorldPosition(point);
          if (contacts++ === 0) plant.copy(point);
          maxDrift = Math.max(maxDrift, point.distanceTo(plant));
          let palm = Infinity;
          for (const id of handVertices) {
            mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
            if (Math.abs(point.z - vaultRail.z) < vaultRail.d / 2 && Math.abs(point.x - vaultRail.x) < vaultRail.w / 2) palm = Math.min(palm, point.y);
          }
          assert.ok(Math.abs(palm - railTop) < 0.014, meshName + ' palm contact at ' + angle + ' degrees');
        }
        if (phase >= 0.30 && phase <= 0.73) {
          for (const foot of actor.feet) {
            foot.ankle.getWorldPosition(ankle);
            foot.knee.getWorldPosition(shin).sub(ankle);
            foot.toe.getWorldPosition(shoe).sub(ankle);
            const angle = shin.angleTo(shoe);
            assert.ok(angle > Math.PI / 2 && angle < 0.80 * Math.PI, 'Tucked shoe folded into or away from the calf');
            assert.ok(foot.toe.quaternion.angleTo(foot.restToe) < 0.04, 'A walking toe-off played during flight');
            assert.equal(foot.planted, false);
          }
        }
        if (phase > 0.95 && fromStop) {
          const lead = actor.feet[0];
          assert.ok(lead.planted, 'A vault from rest needs a supporting step on the far side');
          lead.toe.getWorldPosition(point);
          if (landingFrames++ === 0) landingToe.copy(point);
          assert.ok(point.distanceTo(landingToe) < 0.012, 'Landing shoe slid during the transfer to walking');
        }
        for (const id of shoeVertices) {
          mesh.getVertexPosition(id, point).applyMatrix4(mesh.matrixWorld);
          assert.ok(point.y > -0.006, 'Shoe crossed the floor');
          if (Math.abs(point.z - vaultRail.z) >= vaultRail.d/2 || Math.abs(point.x - vaultRail.x) > vaultRail.w / 2) continue;
          minClearance = Math.min(minClearance, point.y - railTop);
          crossings++;
        }
      }
      if (fromStop) assert.ok(landingFrames >= 2);
      assert.ok(contacts >= (automatic ? 5 : 10) && crossings > 0 && sign * (w.z - vaultRail.z) > 0.89, JSON.stringify({pace,trigger,sign,angle,contacts,crossings,z:w.z}));
    }
    t.diagnostic(meshName + ' palm drift ' + (1000 * maxDrift).toFixed(1) + ' mm, shoe clearance ' + minClearance.toFixed(3) + ' m');
    assert.ok(maxDrift < 0.008 && minClearance > 0.015);
  }
});

test('each rig seats its planted shoes on the visible ramp and individual treads in both directions', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const walk = await loadGLB('walk.glb'), npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, walk.animations);
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, meshName] of [[hero, 'studio-runner'], [guest, 'humanoid']]) {
    const mesh = actor.model.getObjectByName(meshName);
    const p = new Vector3(), shoes = [[], []];
    const ankles = actor.feet.map(f => f.ankle.getWorldPosition(new Vector3()));
    actor.model.updateMatrixWorld(true);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      if (p.y < 0.12) shoes[Math.abs(p.x - ankles[0].x) < Math.abs(p.x - ankles[1].x) ? 0 : 1].push(i);
    }
    for (const dz of [-1, 1]) {
      const w = createWalker(dz < 0 ? Math.PI : 0);
      w.x = stairCourse.x;
      w.z = dz < 0 ? stairCourse.front + 0.8 : studioRamp.back - 0.8;
      const contacts = [0, 0], treads = new Set();
      let deepest = 0, highest = 0, worstDrift = 0, largestAnkleStep = 0;
      const lastY = [NaN, NaN];
      actor.releaseContacts();
      for (let tick = 0; tick < 540; tick++) {
        stepWalker(w, 0, dz, STEP, 'walk', false, w.yaw, false, courseParts, studioGround);
        actor.pose(w, STEP, studioGround);
        if (w.groundY < 0.025) continue;
        actor.model.updateMatrixWorld(true);
        for (const [side, foot] of actor.feet.entries()) {
          const ankleY = foot.ankle.getWorldPosition(p).y;
          if (Number.isFinite(lastY[side])) largestAnkleStep = Math.max(largestAnkleStep, Math.abs(ankleY - lastY[side]));
          lastY[side] = ankleY;
          let gap = Infinity, support = 0;
          for (const id of shoes[side]) {
            mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
            const h = groundAt(p.x, p.z, studioGround);
            if (p.y - h < gap) { gap = p.y - h; support = h; }
          }
          deepest = Math.min(deepest, gap);
          if (foot.influence < 0.98 || !foot.planted) continue;
          foot.toe.getWorldPosition(p);
          worstDrift = Math.max(worstDrift, Math.hypot(p.x - foot.anchor.x, p.z - foot.anchor.z));
          highest = Math.max(highest, gap);
          contacts[side]++;
          if (p.z < stairCourse.front && p.z > stairCourse.front - stairCourse.going * stairCourse.count) treads.add(support);
        }
      }
      t.diagnostic(meshName + (dz < 0 ? ' climbing stairs' : ' descending stairs') + ' — maximum planted gap '
        + (highest * 1000).toFixed(1) + ' mm, deepest penetration ' + (-deepest * 1000).toFixed(1) + ' mm');
      assert.ok(deepest > -0.008 && highest < 0.010, 'A planted shoe meets the top and a swinging shoe clears its nosing');
      assert.ok(largestAnkleStep < 0.065, 'The ankle advances continuously over a 15 cm riser');
      assert.ok(contacts.every(n => n > 75) && treads.size >= 5 && worstDrift < 0.025);
    }
  }
});

test('both rigs clear stair, ramp and deck edges, plant the right palm and keep the free elbow flexing forward', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const walk = await loadGLB('walk.glb'), npc = await loadGLB('practice-dummy.glb');
  const deck = studioGround.find(p => p.kind === 'landing');
  const motions = await Promise.all(['jump.glb', 'leap.glb'].map(loadGLB));
  const hero = createWalkerPose(studio.scene, studio.animations, [...walk.animations, ...motions.flatMap(m => m.animations)]);
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, name, handName] of [[hero, 'studio-runner', 'hand_R'], [guest, 'humanoid', 'RightHand']]) {
    const mesh = actor.model.getObjectByName(name);
    const hand = actor.model.getObjectByName(handName);
    const leftElbow = actor.model.getObjectByName(name === 'humanoid' ? 'LeftForeArm' : 'forearm_L');
    const shoulder = leftElbow.parent, wrist = leftElbow.children[0];
    const freeArm = [], forearm = new Line3(), knee = new Vector3();
    const p = new Vector3(), anchor = new Vector3(), heels = [], lowerLegs = [], palm = [];
    for (let id = 0; id < mesh.geometry.attributes.position.count; id++) {
      mesh.localToWorld(mesh.getVertexPosition(id, p));
      if (p.y < 0.14) heels.push(id);
      if (p.y < 0.75) lowerLegs.push(id);
      const bone = mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(id)];
      if (bone === hand) palm.push(id);
      if (leftElbow.getObjectById(bone.id)) freeArm.push(id);
    }
    // Calibrate flexion in the upper arm's frame independently on each rig.
    const bend = new Vector3();
    const bendAxis = () => bend.crossVectors(leftElbow.position, shoulder.worldToLocal(wrist.getWorldPosition(p))).normalize();
    actor.pose(createWalker(), 0);
    const relaxedHinge = bendAxis().clone();
    assert.ok(freeArm.length > 0);
    for (const [sign, approach, lateral, z] of [
      [-1, 0.37, 0], [1, 0.37, 0], [1, 0.76, 0.25], [-1, 0.68, -0.25], [1, 2.15, 0], [-1, 2.15, 0],
      ...studioGround.filter(p => p.kind !== 'landing').flatMap(p => [-1, 1].map(s => [s, 0.43, 0, (p.front + p.back)/2]))
    ]) {
      const yaw = Math.atan2(sign, lateral), w = createWalker(yaw);
      w.x = deck.x - sign * (deck.w / 2 + approach); w.z = z ?? (deck.front + deck.back)/2;
      const early = approach > 1;
      if (approach > 0.4) { w.speed = early ? 2.75 : 1.32; w.vx = Math.sin(yaw) * w.speed; w.vz = Math.cos(yaw) * w.speed; w.weight = 1; }
      actor.releaseContacts();
      let legGap = Infinity, soleGap = Infinity, palmGap = 0, handDrift = 0, touches = 0, crossed = 0, maxShoeStep = 0;
      const highEdge = groundAt(deck.x, w.z, studioGround) >= 0.43;
      let airborne = false;
      const previous = actor.feet.map(() => new Vector3());
      for (let i = 0; i < (early ? 110 : 75); i++) {
        stepWalker(w, sign, lateral, STEP, early ? 'jog' : 'walk', early && i === 2, w.yaw, false, courseParts, studioGround, !early && i === 2);
        actor.pose(w, STEP, studioGround);
        actor.model.updateMatrixWorld(true);
        if (w.vaultTime >= VAULT_END) {
          actor.feet.forEach((foot, side) => foot.ankle.getWorldPosition(previous[side]));
          continue;
        }
        airborne ||= w.y > 0.10;
        const phase = w.vaultTime / VAULT_END;
        if (w.vaultOnto === HAND_VAULT) {
          for (const id of freeArm) {
            mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
            assert.ok(p.y >= groundAt(p.x, p.z, studioGround) - 0.003, 'Free arm entered the ledge');
          }
          if (phase > 0.14 && phase < 0.79) {
            assert.ok(bendAxis().dot(relaxedHinge) > 0.75, 'Left elbow folded away from its natural hinge');
            leftElbow.getWorldPosition(forearm.start);
            wrist.getWorldPosition(forearm.end);
            actor.feet[0].knee.getWorldPosition(knee);
            assert.ok(forearm.closestPointToPoint(knee, true, p).distanceTo(knee) > 0.11, 'Free arm crossed the rising knee');
          }
        }
        for (const [side, foot] of actor.feet.entries()) {
          foot.ankle.getWorldPosition(p);
          if (i > 2) maxShoeStep = Math.max(maxShoeStep, p.distanceTo(previous[side]));
          previous[side].copy(p);
        }
        for (const id of heels) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(p.x - deck.x) < deck.w/2) { soleGap = Math.min(soleGap, p.y - groundAt(p.x, p.z, studioGround)); crossed++; }
        }
        for (const id of lowerLegs) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(p.x - deck.x) < deck.w/2 - 0.005) {
            legGap = Math.min(legGap, p.y - groundAt(p.x, p.z, studioGround));
          }
        }
        if (!highEdge || phase < 0.20 || phase > 0.33) continue;
        let low = Infinity;
        for (const id of palm) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(p.x - deck.x) < deck.w/2) low = Math.min(low, p.y - groundAt(p.x, p.z, studioGround));
        }
        palmGap = Math.max(palmGap, Math.abs(low));
        hand.getWorldPosition(p);
        if (touches++ === 0) anchor.copy(p);
        handDrift = Math.max(handDrift, p.distanceTo(anchor));
      }
      const route = name + ' crossing ' + (z ?? 'deck') + ' in direction ' + sign;
      if (early) assert.ok(w.vaultEntryHeight > 0.2, route);
      assert.equal(w.vaultOnto, highEdge ? HAND_VAULT : STEP_VAULT, route);
      assert.ok(crossed > 100 && airborne && w.vaultTime === VAULT_END, route);
      assert.ok(legGap > -0.006 && soleGap > -0.006, route);
      assert.ok(maxShoeStep < (highEdge ? 0.095 : 0.105), route);
      if (highEdge) assert.ok(touches >= 5 && palmGap < 0.008 && handDrift < 0.006, route);
    }
  }
});

test('both rigs carry their finishing climb pose into a queued jump after a sprint', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const clips = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap'].map(n => loadGLB(n + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  for (const [actor, wrist] of [[createWalkerPose(studio.scene, studio.animations, clips.flatMap(c => c.animations)), 'hand_L'],
    [createDummyPose(npc.scene, npc.animations), 'LeftHand']]) {
    const joints = [actor.model.getObjectByName(wrist), ...actor.feet.map(f => f.toe)];
    for (const [x, front] of [[tallPlatform.x, tallPlatform.front], [beam.x, beam.z + beam.depth / 2]]) {
      actor.releaseContacts();
      const w = createWalker(Math.PI);
      w.x = x; w.z = front + 3.8;
      let entered = false, queued = false, launchFrames = 0;
      const previous = joints.map(() => new Vector3()), root = new Vector3(), offset = new Vector3();
      for (let i = 0; i < 260 && launchFrames < 6; i++) {
        const start = !entered && w.climbReady === 1;
        const latePress = entered && !queued && w.vaultTime > VAULT_END * 0.93 && w.vaultTime < VAULT_END;
        stepWalker(w, 0, -1, STEP, 'run', start || latePress, Math.PI, false, courseParts, studioGround, false, false, start || (entered && w.vaultTime < .24));
        if (start) { entered = true; assert.ok(w.run > 0.90); }
        queued ||= latePress;
        actor.pose(w, STEP, studioGround);
        root.set(w.x, w.groundY + w.y, w.z);
        const loading = queued && w.vaultTime === VAULT_END && w.jumpTime < JUMP_LOAD;
        for (const [j, joint] of joints.entries()) {
          joint.getWorldPosition(offset).sub(root);
          if (loading) assert.ok(offset.distanceTo(previous[j]) < 0.105, joint.name + ' snapped from climb to jump');
          previous[j].copy(offset);
        }
        if (loading) launchFrames++;
      }
      assert.equal(launchFrames, 6);
    }
  }
});

test('both rigs clear a short running plant and keep taking steps during moving landings', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const motions = await Promise.all(['walk.glb', 'jog.glb', 'run.glb',
    'jump.glb', 'leap.glb'].map(loadGLB));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, motions.flatMap(m => m.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  const top = studioGround.find(p => p.kind === 'landing');
  const edge = top.x - top.w/2, z = (top.front + top.back)/2;
  for (const [actor, name, wrist] of [[hero, 'studio-runner', 'hand_R'], [guest, 'humanoid', 'RightHand']]) {
    const mesh = actor.model.getObjectByName(name);
    const p = new Vector3(), hand = actor.model.getObjectByName(wrist);
    const legs = [], palm = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (mesh.localToWorld(mesh.getVertexPosition(i, p)).y < .75) legs.push(i);
      if (mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)] === hand) palm.push(i);
    }
    for (const gap of [.8, 3.2]) {
      actor.releaseContacts();
      const w = Object.assign(createWalker(Math.PI/2), { x: edge-gap-15*STEP*RUN_SPEED, z, combatMoves: 1,
        forwardMantle: 1, weight: 1, run: 1, speed: RUN_SPEED, vx: RUN_SPEED });
      let touches = 0;
      for (let i = 0; i < 90 && w.x < top.x; i++) {
        stepWalker(w, 1, 0, STEP, 'run', i === 15, w.yaw, false, courseParts, studioGround, false, false, false, 'sprint');
        actor.pose(w, STEP, studioGround);
        if (w.x < edge - .8) continue;
        actor.model.updateMatrixWorld(true);
        for (const id of legs) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          assert.ok(p.x < edge + .002 || p.y >= top.frontY - .006, name + ' clipped the stair landing');
        }
        if (gap === .8 && w.vaultTime / VAULT_END > .19 && w.vaultTime / VAULT_END < .32) {
          let low = Infinity;
          for (const id of palm) {
            mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
            if (p.x > edge) low = Math.min(low, p.y - top.frontY);
          }
          assert.ok(Math.abs(low) < .008, name + ' palm gap ' + low);
          touches++;
        }
      }
      if (gap === .8) assert.ok(touches >= 2);
      assert.ok(w.x >= top.x && w.groundY === top.frontY);
    }
    for (const route of ['step', 'jump', 'walk-off']) {
      actor.releaseContacts();
      const step = route === 'step', kind = route === 'walk-off' ? STUMBLE : SOFT;
      const w = Object.assign(createWalker(step ? Math.PI/2 : 0), {
        x: step ? edge+.2 : tallPlatform.x, z: step ? z : tallPlatform.front - 2.3,
        groundY: step ? top.frontY : tallPlatform.frontY, combatMoves: 1, forwardMantle: 1,
        speed: RUN_SPEED, vx: step ? RUN_SPEED : 0, vz: step ? 0 : RUN_SPEED
      });
      let min = Infinity, max = -Infinity, samples = 0;
      for (let i = 0; i < 128; i++) {
        stepWalker(w, step ? 1 : 0, step ? 0 : 1, STEP, 'run', route === 'jump' && i === 6, w.yaw,
          false, courseParts, studioGround, false, false, false, 'sprint');
        actor.pose(w, STEP, studioGround);
        // The middle of the impact used to replace both legs with idle.
        if (w.impact !== kind || w.impactTime < .24*w.impactDuration || w.impactTime > .72*w.impactDuration) continue;
        if (route === 'jump') assert.ok(w.speed >= RUN_SPEED && w.run === 1);
        const axis = step ? 'x' : 'z';
        const separation = actor.feet[0].ankle.getWorldPosition(p)[axis] - actor.feet[1].ankle.getWorldPosition(p)[axis];
        min = Math.min(min, separation);
        max = Math.max(max, separation);
        samples++;
      }
      assert.ok(samples >= 9 && max - min > .45, name + ' skated through ' + route);
    }
  }
});

test('both rigs plant hands and feet when climbing over the beam and up onto the tall deck', async () => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const motions = await Promise.all(['walk.glb', 'jog.glb', 'run.glb',
    'jump.glb', 'leap.glb', 'strafe-left.glb', 'strafe-right.glb'].map(loadGLB));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, motions.flatMap(m => m.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, name, handNames] of [[hero, 'studio-runner', ['hand_L', 'hand_R']], [guest, 'humanoid', ['LeftHand', 'RightHand']]]) {
    const mesh = actor.model.getObjectByName(name);
    const hands = handNames.map(n => actor.model.getObjectByName(n));
    const p = new Vector3(), plant = hands.map(() => new Vector3());
    const skin = mesh.geometry.attributes.skinIndex, count = mesh.geometry.attributes.position.count;
    const palms = hands.map(h => Array.from({ length: count }, (_, id) => id).filter(id => mesh.skeleton.bones[skin.getX(id)] === h));
    const shoes = [];
    for (let id = 0; id < count; id++) if (mesh.localToWorld(mesh.getVertexPosition(id, p)).y < 0.14) shoes.push(id);
    for (const [side, angle, distance, pace, strafe, onto, gap, moving] of [
      [-1, 0, 3.5, 'run', false, false, false, true], [1, 0, 5, 'run', false, false, false, true],
      [-1, 0, 0.37, 'walk'], [1, 0.42, 0.73, 'jog'], [-1, -0.45, 2.1, 'jog'], [1, 0.21, 2.85, 'run'],
      [-1, Math.PI / 4, 0.65, 'jog', true], [1, -Math.PI / 4, 0.65, 'jog', true], [-1, Math.PI / 3, 0.48, 'run'],
      [-1, 0, 0.37, 'walk', false, true], [1, -0.45, 0.73, 'jog', false, true], [-1, 0.45, 1.9, 'jog', false, true],
      [-1, 0, jumpDecks[1].back - jumpDecks[2].front + jumpLineInset, 'run', false, true, true]
    ]) {
      const dx = Math.sin(angle), dz = side * Math.cos(angle);
      const yaw = strafe ? Math.atan2(0, side) : Math.atan2(dx, dz);
      const w = createWalker(yaw);
      const deck = gap ? jumpDecks[2] : tallPlatform;
      const front = onto ? deck.front : beam.z + beam.depth / 2;
      const back = onto ? deck.back : beam.z - beam.depth / 2;
      const bottom = onto ? 0 : beam.underside, top = onto ? deck.frontY : bottom + beam.height;
      w.x = (onto ? tallPlatform.x : beam.x) - dx * distance;
      w.z = (side < 0 ? front : back) - side * distance;
      if (gap) w.groundY = jumpDecks[1].frontY;
      if (distance > 0.4) {
        w.speed = pace === 'run' ? RUN_SPEED : JOG_SPEED;
        w.vx = w.speed * dx; w.vz = w.speed * dz; w.weight = 1;
        w.run = Number(pace === 'run'); w.jog = Number(pace === 'jog');
      }
      actor.releaseContacts();
      let contact = 0, steps = 0, drift = 0, palmGap = 0, shoeGap = 0, penetration = 0;
      const supportToe = new Vector3(), upper = new Vector3(), lower = new Vector3(), forefoot = new Vector3();
      const deckToe = new Vector3();
      let deckContacts = 0;
      const knee = new Vector3(), ankle = new Vector3(), lastKnees = actor.feet.map(() => new Vector3());
      const wrist = hands[0], elbow = wrist.parent, shoulder = elbow.parent;
      const forearm = new Line3(), shoulderPosition = new Vector3();
      const lastElbow = new Vector3(), lastWrist = new Vector3(), lastRotation = wrist.quaternion.clone();
      let haveArmSample = false;
      // Sample the faster bar pull between ticks, keeping 60 Hz physics.
      const samples = moving ? 4 : 1;
      w.combatMoves = Number(!!moving);
      const sim = moving ? { ...w } : w, previous = { ...w };
      for (let i = 0; i < 200 * samples; i++) {
        if (i % samples === 0) {
          if (moving) Object.assign(previous, sim);
          stepWalker(sim, dx, dz, STEP, pace, i === samples, yaw, false, courseParts, studioGround, false, false, i >= samples && onto);
        }
        if (moving) interpolateWalker(previous, sim, (i % samples + 1) / samples, w);
        actor.pose(w, STEP / samples, studioGround);
        if (w.vaultOnto !== (onto ? CLIMB_ONTO : CLIMB_OVER) || w.vaultTime === VAULT_END) continue;
        const phase = climbPhase(w);
        actor.model.updateMatrixWorld(true);
        elbow.getWorldPosition(forearm.start);
        wrist.getWorldPosition(forearm.end);
        if (phase > 0.33 && phase < 0.53) {
          actor.feet[0].knee.getWorldPosition(knee);
          forearm.closestPointToPoint(knee, true, p);
          assert.ok(p.distanceTo(knee) > 0.11, 'Left forearm crossed the rising knee');
        }
        shoulder.getWorldPosition(shoulderPosition);
        forearm.start.sub(shoulderPosition);
        forearm.end.sub(shoulderPosition);
        if (haveArmSample) {
          assert.ok(forearm.start.distanceTo(lastElbow) < 0.10, 'Left elbow popped during the climb');
          assert.ok(forearm.end.distanceTo(lastWrist) < 0.10, 'Left wrist jumped during the climb');
          assert.ok(wrist.quaternion.angleTo(lastRotation) < Math.PI / 8, 'Left wrist twisted between frames');
        }
        lastElbow.copy(forearm.start);
        lastWrist.copy(forearm.end);
        lastRotation.copy(wrist.quaternion);
        haveArmSample = true;
        for (const [j, foot] of actor.feet.entries()) {
          foot.knee.getWorldPosition(knee);
          if (phase > 0.26 && phase < 0.84) {
            foot.ankle.getWorldPosition(ankle);
            upper.copy(knee).sub(foot.hip.getWorldPosition(p));
            lower.copy(knee).sub(ankle);
            forefoot.copy(foot.toe.getWorldPosition(p)).sub(ankle);
            assert.ok(upper.angleTo(lower) > 40 * Math.PI / 180, 'Knee folded shut over the beam');
            const ankleAngle = lower.angleTo(forefoot);
            assert.ok(ankleAngle > Math.PI / 3 && ankleAngle < 0.75 * Math.PI, 'Shoe folded against or away from its shin');
            assert.ok(knee.distanceTo(lastKnees[j]) < 0.095, 'Knee jumped between frames');
          }
          lastKnees[j].copy(knee);
        }
        if (phase > 0.19 && phase < 0.34) {
          for (const [h, hand] of hands.entries()) {
            hand.getWorldPosition(p);
            if (!contact) plant[h].copy(p);
            drift = Math.max(drift, plant[h].distanceTo(p));
            let gap = Infinity;
            for (const id of palms[h]) {
              mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
              if (p.z > back && p.z < front) gap = Math.min(gap, p.y - top);
            }
            palmGap = Math.max(palmGap, Math.abs(gap));
          }
          contact++;
        }
        if (phase > 0.55 && phase < 0.66) {
          actor.feet[0].toe.getWorldPosition(p);
          if (!steps) supportToe.copy(p);
          assert.ok(p.distanceTo(supportToe) < 0.012, 'Supporting toe slid while the other leg swung past');
          let low = Infinity;
          for (const id of shoes) {
            mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
            if (p.z > back && p.z < front) low = Math.min(low, p.y - top);
          }
          shoeGap = Math.max(shoeGap, Math.abs(low)); steps++;
        }
        if (onto && phase > 0.77 && phase < 0.88) {
          actor.feet[1].toe.getWorldPosition(p);
          if (deckContacts++ === 0) deckToe.copy(p);
          assert.ok(p.distanceTo(deckToe) < 0.012, 'Trailing toe slid as the lead foot stepped onto the deck');
        }
        for (let id = 0; id < count; id++) {
          mesh.getVertexPosition(id, p).applyMatrix4(mesh.matrixWorld);
          const inside = Math.min(front - p.z, p.z - back, top - p.y, p.y - bottom);
          penetration = Math.max(penetration, inside);
        }
      }
      const route = name + ' from ' + distance + ' metres';
      assert.ok(contact > 10 && steps > 5 && w.vaultTime === VAULT_END, route);
      if (onto) assert.ok(deckContacts >= 10 && w.groundY === top && w.y === 0, route);
      if (distance > 1) assert.ok(w.vaultJumpTime > JUMP_LOAD, route);
      assert.ok(drift < 0.004 && palmGap < 0.006, route + ' palm slipped or missed the grip');
      assert.ok(shoeGap < 0.014 && penetration < 0.005, route + ' shoe gap ' + shoeGap + ', penetration ' + penetration);
    }
  }
});

test('both rigs keep contact through rolls, beam landings, wall steps, safety vaults and a bar swing', async t => {
  const studio = await loadWalkerRig({ path: 'public/characters/' + runnerFile, withMesh: true });
  const motions = await Promise.all(['walk', 'jog', 'run', 'jump', 'leap',
    'strafe-left', 'strafe-right', 'backpedal'].map(n => loadGLB(n + '.glb')));
  const npc = await loadGLB('practice-dummy.glb');
  const hero = createWalkerPose(studio.scene, studio.animations, motions.flatMap(m => m.animations));
  const guest = createDummyPose(npc.scene, npc.animations);
  for (const [actor, name, handNames] of [[hero, 'studio-runner', ['hand_L', 'hand_R']], [guest, 'humanoid', ['LeftHand', 'RightHand']]]) {
    const mesh = actor.model.getObjectByName(name);
    const hands = handNames.map(n => actor.model.getObjectByName(n));
    const p = new Vector3(), skin = mesh.geometry.attributes.skinIndex;
    const count = mesh.geometry.attributes.position.count;
    const legs = Array.from({length:count}, (_,i)=>/toe|calf|foot|leg/i.test(mesh.skeleton.bones[skin.getX(i)].name));
    const head = Array.from({length:count}, (_,i)=>i).filter(i=>/head/i.test(mesh.skeleton.bones[skin.getX(i)].name));
    assert.ok(head.length);
    const rail=practiceParts.find(part=>part.kind==='rail');
    // Measure both real faces throughout the transfer. The support leg
    // plants on each side and must be clear of both walls in between.
    const palms=Array.from({length:count},(_,i)=>/hand|finger|thumb/i.test(mesh.skeleton.bones[skin.getX(i)].name));
    for (const pace of ['run','jog']) {
      const {x,y,z}=drills.corner;
      const w=Object.assign(createWalker(Math.PI,{profile:'adventure'}),{x,z,groundY:y}), previous={...w};
      const lastAnkle=new Vector3();
      let heading=0, samples=0, takeoff=0, free=0, touchdown=0;
      actor.releaseContacts();
      for (let i=0;i<190;i++) {
        Object.assign(previous,w);
        stepWalker(w,-Math.sin(heading),-Math.cos(heading),STEP,pace,false,Math.PI+heading,
          false,practiceParts,practiceSurfaces,false,false,false,'adventure');
        heading+=wallSteering(previous,w);
        actor.pose(w,STEP,practiceSurfaces);
        const s=w.turnTravel;
        if (s>TURN_END+.5) break;
        if (w.action!==WALL || !w.wallTurn || s<-.5) continue;
        actor.model.updateMatrixWorld(true);
        let shoe=Infinity, hand=Infinity, gap=Infinity;
        for (let j=0;j<count;j++) {
          mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
          const distance=Math.min(w.turnX-p.x,p.z-w.turnZ);
          gap=Math.min(gap,distance);
          if (legs[j]) shoe=Math.min(shoe,distance);
          if (palms[j]) hand=Math.min(hand,distance);
        }
        assert.ok(gap>-.005,name+' inside corner penetration '+(-gap));
        const before=s>=-.21 && s<=0, after=s>=TURN_END && s<=TURN_END+.21;
        if (before || after) {
          assert.ok(shoe<(actor===hero ? .016 : .06) && hand<.043,
            name+' corner shoe '+shoe+' hand '+hand);
          if (before) takeoff++; else touchdown++;
        }
        if (Math.abs(s-TURN_END/2)<.12) {
          assert.ok(gap>.29,name+' failed to clear both walls');
          free++;
        }
        actor.feet[1].ankle.getWorldPosition(p);
        if (samples++) {
          const planted=(before && previous.turnTravel>=-.21) || (after && previous.turnTravel>=TURN_END);
          assert.ok(lastAnkle.distanceTo(p)<(planted ? .024 : .18),name+' corner ankle drift '+lastAnkle.distanceTo(p));
        }
        lastAnkle.copy(p);
      }
      assert.ok(takeoff>=2 && free>=2 && touchdown>=2);
    }
    // Reproduce the short roll after a slide jump. The longer unarmed roll
    // below doesn't exercise the blend out of a fast falling stride.
    for (const side of [1,-1]) {
      const runner = Object.assign(createWalker(Math.PI), {x:momentumDeck.x, z:momentumMarks.slide+1,
        groundY:momentumDeck.frontY, combatMoves:1, forwardMantle:1, vz:-RUN_SPEED, speed:RUN_SPEED, run:1});
      const skull = actor.model.getObjectByName(actor===hero?'head':'Head');
      const knees = actor.feet.map(() => new Vector3());
      const ankles = actor.feet.map(() => new Vector3());
      const toes = actor.feet.map(() => new Vector3());
      let headGap=Infinity, kneeGap=Infinity, shoeGap=Infinity;
      actor.releaseContacts();
      let slid=false, leap=false, lastHeight=0, peak=0, rollFrames=0, supportError=0;
      for(let i=0;i<180;i++){
        const low=!slid && runner.z<momentumMarks.slide;
        const push=!leap && runner.z<momentumMarks.launch;
        slid ||= low;
        leap ||= push;
        stepWalker(runner,0,-1,STEP,'run',push,Math.PI,low,momentumGate,[momentumDeck],false,false,leap,'sprint');
        // Mirror the pose on identical physics to test both supporting shoulders.
        if(runner.impact===SHOULDER)runner.rollDirection=side;
        actor.pose(runner,STEP,[momentumDeck]);
        const height=skull.getWorldPosition(p).y;
        if(runner.impact===SHOULDER || rollFrames){
          peak=Math.max(peak,Math.abs(height-lastHeight));
          if(!runner.impact)break;
          rollFrames++;
          actor.model.updateMatrixWorld(true);
          // A continuous head trajectory alone can hide a shoe crossing the face.
          for(let k=0;k<2;k++){
            actor.feet[k].knee.getWorldPosition(knees[k]);
            actor.feet[k].ankle.getWorldPosition(ankles[k]);
            actor.feet[k].toe.getWorldPosition(toes[k]);
          }
          for(const j of head){
            mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
            headGap=Math.min(headGap,p.y-runner.groundY);
            for(let k=0;k<2;k++){
              kneeGap=Math.min(kneeGap,p.distanceTo(knees[k]));
              shoeGap=Math.min(shoeGap,p.distanceTo(ankles[k]),p.distanceTo(toes[k]));
            }
          }
          let lowY=Infinity;
          for(let j=0;j<count;j++)lowY=Math.min(lowY,mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld).y);
          supportError=Math.max(supportError,Math.abs(lowY-runner.groundY));
        }
        lastHeight=height;
      }
      assert.ok(rollFrames>=30 && !runner.impact && runner.speed>5.5);
      assert.ok(peak<.25, name+' shoulder roll head change '+peak);
      assert.ok(supportError<.025, name+' shoulder roll ground contact '+supportError);
      assert.ok(headGap>.05, name+' roll on head '+headGap);
      assert.ok(kneeGap>.1, name+' knee to head '+kneeGap);
      assert.ok(shoeGap>.32, name+' shoe to head '+shoeGap);
    }
    let worstGrip = 0, worstRoll = 0, wallOverlap = -Infinity, railClearance = Infinity, headClearance = Infinity;
    for (const drill of ['roll','shoulder','hard','safety','wall','walls','vertical','swing','chain','rope','balance']) {
      const ruins=drill==='rope' ? cliffsideRuins('rope') : null;
      const {x=0,y,z} = ruins ? ruins.checkpoints[ruins.first] : drills[drill];
      const parts=ruins?.parts ?? practiceParts, surfaces=ruins?.surfaces ?? practiceSurfaces;
      const w = Object.assign(createWalker(Math.PI,{profile:ruins?'explorer':'adventure'}),{ x,z,groundY:y });
      actor.releaseContacts();
      let pressed = false, frames = 0, drive = 1, back = false, front = false, transfers = 0;
      const feet = actor.feet.map(f => f.ankle);
      const anchors = [...hands, ...feet].map(() => new Vector3());
      const locked = [0, 0, 0, 0];
      const lastWrist = new Vector3();
      let beamHeight = 0;
      for (let i=0;i<(drill==='swing'?640:305);i++) {
        const release = w.action===SWING && (ruins ? w.swingAngle>.7 : drill==='chain' && w.swingAngle>.42);
        const kick = drill === 'walls' && w.action === WALL && transfers < 2 && w.actionTime > .32;
        if (release || kick) transfers++;
        const jump = kick || release || (!pressed && ((ruins && w.z<ruins.runway.back+1.4) ||
          (drill==='safety' && w.z< -2.51) ||
          ((drill==='swing' || drill==='chain' || drill==='balance') && w.z< -1.77)));
        pressed ||= jump;
        if (w.action===SWING && w.swingRate*drive<0) drive = -drive;
        if (drill==='swing' && i>320) drive = 0;
        const pace = drill === 'safety' ? 'walk' : drill !== 'balance' || frames < 48 ? 'run'
          : frames < 78 ? 'jog' : 'walk';
        stepWalker(w,0,-drive,STEP,pace,jump,Math.PI,false,parts,surfaces);
        if (ruins) stepRuins(ruins,w,STEP);
        actor.pose(w,STEP,surfaces);
        if (ruins && ruins.checkpoint>ruins.first) break;
        if (drill === 'vertical' && w.wallRise) {
          for (let j = 0; j < 4; j++) {
            // Both shoes get a distinct push, then the two grips stay fixed
            // across the transition from reaching to pulling up.
            const planted = j < 2 ? w.vaultTime / VAULT_END >= .15 && w.vaultTime / VAULT_END <= .31 :
              w.action === UP && (j === 2 ? w.actionTime >= .166 && w.actionTime <= .21 : w.actionTime >= .38);
            if (!planted) continue;
            (j < 2 ? hands[j] : feet[j-2]).getWorldPosition(p);
            if (!locked[j]++) anchors[j].copy(p);
            assert.ok(p.distanceTo(anchors[j]) < .012, name+' slid on wall contact '+j);
          }
        }
        if (drill==='balance') {
          const height = actor.feet[0].hip.getWorldPosition(p).y - w.groundY - w.y;
          if (w.narrow) {
            assert.ok(height > .76 && Math.abs(height - beamHeight) < .06, name+' beam landing dip');
          }
          beamHeight = height;
          hands[1].getWorldPosition(p).sub(actor.model.position);
          if (frames > 0) assert.ok(lastWrist.distanceTo(p) < .132, name+' abrupt balance arm swing');
          lastWrist.copy(p);
          if (!w.narrow) continue;
          actor.model.updateMatrixWorld(true);
          let lowest = Infinity;
          for (let j=0;j<count;j++) {
            if (!legs[j]) continue;
            mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
            lowest = Math.min(lowest, p.y-w.groundY);
          }
          assert.ok(lowest > -0.004 && lowest < 0.01, name+' beam sole gap '+lowest);
          if (++frames === 12) {
            for (const hand of hands) {
              const out = Math.abs(hand.getWorldPosition(p).x-w.x);
              assert.ok(out > .42 && out < .68, name+' late balance pose, or a T-pose: '+out);
            }
          }
          // Arms stay low and out. Sway brings one hand in while the other opens.
          if (frames > 12) {
            const span = Math.abs(hands[0].getWorldPosition(p).x - hands[1].getWorldPosition(p).x);
            assert.ok(span > .85, name+' dropped the balance pose during a pace change');
          }
          if (frames === 128) break;
          continue;
        }
        if (drill==='swing' || drill==='chain' || ruins) {
          // Check clearance even while the arms are reaching and releasing.
          if (drill === 'chain' || ruins) {
            actor.model.updateMatrixWorld(true);
            for (const bar of parts) {
              if (bar.kind !== 'pole' || bar.x !== w.x || Math.abs(bar.z - w.z) > 1) continue;
              for (const j of head) {
                mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
                const clearance = Math.hypot(p.y - bar.y - bar.h / 2, p.z - bar.z) - bar.h / 2;
                assert.ok(clearance > .01, name + ' clipped a swing bar on frame ' + i + ' by ' + -clearance);
              }
            }
          }
          if (w.action===SWING && w.swingBlend>.99) {
            frames++;
            back ||= w.swingAngle < -1;
            front ||= w.swingAngle > 1;
            actor.model.updateMatrixWorld(true);
            for (const j of head) {
              mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
              headClearance = Math.min(headClearance,Math.hypot(p.y-w.poleY,p.z-w.poleZ)-w.poleRadius);
            }
            // Check both wrist anchors on the near side of the cylinder.
            // The detailed hand reaches up and over with articulated fingers.
            for (let j=0;j<hands.length;j++) {
              hands[j].getWorldPosition(p);
              const dy = p.y - w.poleY - (actor===hero ? 0.022 : 0);
              const dz = p.z - w.poleZ - w.poleRadius - (actor===hero ? 0.025 : 0);
              worstGrip = Math.max(worstGrip,Math.hypot(p.x-w.poleX+(j?-0.26:0.26),dy,dz));
            }
          }
          continue;
        }
        const landing = w.impact && w.impactTime>.19 && w.impactTime<w.impactDuration-.14;
        const wall = w.action===WALL || w.action===UP;
        const vault = w.safety && w.vaultTime<VAULT_END;
        if (!wall && !landing && !vault) continue;
        frames++;
        actor.model.updateMatrixWorld(true);
        let low=Infinity, shoe=-Infinity;
        for (let j=0;j<count;j++) {
          mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
          if (landing) low=Math.min(low,p.y-w.groundY);
          if (wall) {
            const face=practiceSurfaces[w.face];
            // A reaching hand may pass the vertical plane above the lip.
            // Count only vertices inside the solid and measure toe contact below it.
            const penetration=w.action===WALL ? w.nx*(p.x-face.x)+face.w/2 : Math.min(face.front-p.z,face.frontY-p.y);
            wallOverlap=Math.max(wallOverlap,penetration);
            if (legs[j]) shoe=Math.max(shoe,penetration);
          }
          if (vault && legs[j]) {
            if (Math.abs(p.z-rail.z)<rail.d/2) railClearance=Math.min(railClearance,p.y-rail.y-rail.h);
          }
        }
        if (wall && w.wallBlend>.99) assert.ok(shoe>-.076,name+' foot missed wall on '+drill);
        if (landing) {
          assert.ok(low>-.018,name+' through floor on '+drill);
          if (w.impact===ROLL || w.impact===SHOULDER) worstRoll=Math.max(worstRoll,Math.abs(low));
        }
      }
      assert.ok(frames>=12,name+' needs a full '+drill+' sample');
      if (drill === 'vertical') assert.ok(locked.every(count => count >= 3), name+' missed a wall support');
      if (drill === 'balance') assert.equal(frames, 128, name+' needs all three balance paces');
      if (drill==='swing') assert.ok(back && front && w.action===SWING && !w.swingAngle && !w.swingRate);
      if (ruins) assert.ok(transfers===1 && !w.action && w.groundY===y && !w.y);
      if (drill==='chain') assert.ok(transfers === 3 && !w.action && w.groundY === y && !w.y);
      if (drill==='walls') assert.ok(transfers === 2 && !w.action && w.groundY === y && !w.y);
    }
    assert.ok(railClearance>=-.003 && railClearance<.03);
    assert.ok(wallOverlap<.008, name+' wall overlap '+wallOverlap);
    assert.ok(worstGrip<.005, name+' wrist drift '+worstGrip);
    assert.ok(headClearance>.01, name+' head clearance '+headClearance);
    assert.ok(worstRoll<.018);
    t.diagnostic(name+' maximum wrist drift '+(worstGrip*1000).toFixed(2)+' mm, minimum head clearance '+headClearance.toFixed(3)+' m, roll support error '+worstRoll.toFixed(3)+' m');
  }
});

test('both rigs shuffle along a ledge, load the Canyon lip and clear the yard obstacles', async t => {
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const motions=await Promise.all(['walk','jog','run','jump','leap',
    'strafe-left','strafe-right','backpedal'].map(n=>loadGLB(n+'.glb')));
  const npc=await loadGLB('practice-dummy.glb');
  const hero=createWalkerPose(studio.scene,studio.animations,motions.flatMap(m=>m.animations));
  const guest=createDummyPose(npc.scene,npc.animations);
  for (const [actor,name,names] of [[hero,'studio-runner',['hand_L','hand_R']],[guest,'humanoid',['LeftHand','RightHand']]]) {
    const mesh=actor.model.getObjectByName(name);
    const hands=names.map(n=>actor.model.getObjectByName(n));
    const point=new Vector3(), soles=[], legs=[], palms=[[],[]];
    for (let id=0; id<mesh.geometry.attributes.position.count; id++) {
      if (mesh.localToWorld(mesh.getVertexPosition(id,point)).y<.165) soles.push(id);
      const joint=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(id)];
      if (actor.feet.some(f => joint===f.hip || joint===f.knee)) legs.push(id);
      for (let i=0;i<2;i++) if (hands[i]===joint) palms[i].push(id);
    }
    // Reverse the shuffle, checking both the loaded wrist and the skin
    // below the deck. A correct wrist alone can still bury a sleeve.
    const hanger = Object.assign(createWalker(Math.PI,{profile:'adventure'}),{x:tallPlatform.x,z:tallPlatform.front+.47});
    const previous=[0,0], contacts=[0,0];
    for (let frame=0; frame<212; frame++) {
      const side = frame<58 || (frame>=121 && frame<130) ? 0 : frame<121 ? 1 : -1;
      stepWalker(hanger,side,0,STEP,'jog',frame===0,Math.PI,false,courseParts,studioGround);
      actor.pose(hanger,STEP,studioGround);
      if (frame<40) continue;
      assert.equal(hanger.action,HANG);
      for (let i=0; i<2; i++) {
        const wrist=hands[i].getWorldPosition(point);
        const phase=(hanger.hangPhase+i*.5)%1;
        if (Math.abs(hanger.shimmy)>.998 && phase>.03 && phase<.47) {
          assert.ok(Math.abs(wrist.x-previous[i])<.004, name+' sliding wrist');
          assert.ok(Math.abs(wrist.y-hanger.vaultTop-.04)<.015, name+' lost the lip');
          contacts[i]++;
        }
        previous[i]=wrist.x;
      }
      if (frame%5===0) {
        mesh.updateMatrixWorld(true);
        for (let id=0; id<mesh.geometry.attributes.position.count; id++) {
          const v=mesh.localToWorld(mesh.getVertexPosition(id,point));
          if (v.y<hanger.vaultTop-.058) assert.ok(v.z>tallPlatform.front-.004, name+' clipped the face');
        }
      }
    }
    assert.ok(contacts.every(count=>count>20));
    actor.releaseContacts();
    let clearance=Infinity, palmError=0;
    for (const delay of [.15,.28,.51]) {
      const {x,y,z}=drills.canyon;
      const w=Object.assign(createWalker(Math.PI,{profile:'adventure'}),{x,z,groundY:y});
      let kicks=0, samples=0;
      for(let frame=0;frame<400 && w.z>-18;frame++) {
        const jump=w.action===WALL && kicks<2 && w.actionTime>=delay;
        if (jump) kicks++;
        stepWalker(w,0,-1,STEP,'run',jump,Math.PI,false,practiceParts,practiceSurfaces,false,false,kicks===2);
        actor.pose(w,STEP,practiceSurfaces);
        if (!w.vaultFromWall) continue;
        const phase=w.vaultTime/VAULT_END;
        for (let i=0;i<2;i++) if (phase>.20 && phase<(i ? .40 : .33)) {
          const wrist=hands[i].getWorldPosition(point);
          assert.ok(Math.abs(wrist.y-yardHeight-.04)<.027);
          assert.ok(Math.abs(wrist.z-w.vaultHandZ-.115)<.026);
          samples++;
        }
      }
      assert.ok(samples>=20 && w.groundY===yardHeight);
    }
    const [narrow,lazy]=yardRails, wide={...narrow,y:yardHeight,h:.78,d:.54};
    const cases=[[narrow,SPEED_VAULT],[wide,KONG_VAULT],[lazy,LAZY_VAULT]];
    for (const [rail,style] of cases) for (const distance of style===LAZY_VAULT ? [.54,1.03,1.48,2.15,2.55] : [1.03,1.48,2.55]) {
      const knees=actor.feet.map(()=>new Vector3()), ankles=actor.feet.map(()=>new Vector3());
      const hip=new Vector3(), shin=new Vector3(), root=new Vector3();
      let haveStride=false;
      const obstacles=rail===wide ? [wide] : practiceParts;
      const w=Object.assign(createWalker(Math.PI,{profile:'adventure'}),{x:style===LAZY_VAULT ? narrow.x : rail.x,z:rail.z+7,groundY:yardHeight});
      const top=rail.y+rail.h;
      const contact=[new Vector3(),new Vector3()];
      let pressed=false, samples=0, feet=0;
      for(let frame=0;frame<190;frame++) {
        const jump=!pressed && w.z-rail.z<distance;
        pressed ||= jump;
        const cut=style===LAZY_VAULT && pressed && w.vaultTime===VAULT_END;
        stepWalker(w,cut ? -1 : 0,-1,STEP,'run',jump,Math.PI,false,obstacles,practiceSurfaces,false,false,false,'adventure');
        actor.pose(w,STEP,practiceSurfaces);
        if (w.vaultTime===VAULT_END) { if(samples) break; continue; }
        assert.equal(w.vaultStyle,style);
        if (distance>2) assert.ok(w.vaultJumpTime>0);
        const phase=w.vaultTime/VAULT_END;
        actor.model.updateMatrixWorld(true);
        for (const id of soles) {
          mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(point.z-rail.z)>=rail.d/2) continue;
          clearance=Math.min(clearance,point.y-top);
          feet++;
        }
        if (w.vaultStyle===LAZY_VAULT) {
          // A late plant can drive a knee into the bar before either sole crosses it.
          for (const id of legs) {
            mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
            if (Math.abs(point.z-rail.z)<rail.d/2) clearance=Math.min(clearance,point.y-top);
          }
          root.set(w.x,w.groundY,w.z);
          for (const [j,foot] of actor.feet.entries()) {
            foot.knee.getWorldPosition(point).sub(root);
            if (haveStride) assert.ok(knees[j].distanceTo(point)<.15, name+' knee snapped at '+phase);
            knees[j].copy(point);
            foot.ankle.getWorldPosition(point).sub(root);
            if (haveStride) assert.ok(ankles[j].distanceTo(point)<.15, name+' heel snapped at '+phase);
            ankles[j].copy(point);
          }
          if (phase>.30 && phase<.84) {
            const thigh=actor.feet[0].hip.getWorldPosition(hip).sub(root).sub(knees[0]);
            const bend=thigh.angleTo(shin.subVectors(ankles[0],knees[0]))*180/Math.PI;
            assert.ok(bend<165, name+' locked lead knee at '+phase);
            if (phase>.44 && phase<.6) assert.ok(bend>110, name+' tucked both legs at '+phase);
            assert.ok(knees[0].distanceTo(knees[1])>.16, name+' knees collided at '+phase);
            assert.ok(ankles[0].distanceTo(ankles[1])>.25, name+' heels crossed at '+phase);
          }
          haveStride=true;
        }
        if (style===KONG_VAULT ? phase<.27 || phase>.366 : phase<.36 || phase>.575) continue;
        for (let j=style===KONG_VAULT?0:1;j<2;j++) {
          hands[j].getWorldPosition(point);
          if (!samples) contact[j].copy(point);
          assert.ok(contact[j].distanceTo(point)<.012,name+' slipped on rail '+style);
          let bottom=Infinity;
          for (const id of palms[j]) {
            mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
            if (Math.abs(point.z-rail.z)<rail.d/2) bottom=Math.min(bottom,point.y);
          }
          palmError=Math.max(palmError,Math.abs(bottom-top));
        }
        samples++;
      }
      assert.ok(samples>=4 && feet>0 && w.z<rail.z-.9 && w.vaultTime===VAULT_END);
    }
    t.diagnostic(name+' minimum leg clearance '+clearance.toFixed(3)+' m, peak palm gap '+palmError.toFixed(3)+' m');
    assert.ok(clearance>.015 && palmError<.021);
  }
});

test('armed idle transfers weight over planted shoes, settles under aim and resumes on release', async()=>{
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const walk=await loadGLB('walk.glb'), npc=await loadGLB('practice-dummy.glb');
  for(const [actor,hips,names] of [
    [createWalkerPose(studio.scene,studio.animations,walk.animations),'hips',['hand_L','hand_R']],
    [createDummyPose(npc.scene,npc.animations),'Hips',['LeftHand','RightHand']]
  ]){
    const w=createWalker(Math.PI), input=equipmentInput(), kit=createEquipment(false,true);
    const pelvis=actor.model.getObjectByName(hips);
    const checks=names.map(n=>checkArmMotion(actor.model.getObjectByName(n)));
    const p=new Vector3(), anchors=actor.feet.map(()=>new Vector3());
    input.slot=2;
    for(const focus of [false,true,false]){
      input.focus=focus;
      let min=Infinity,max=-Infinity;
      for(let i=0;i<510;i++){
        stepWalker(w,0,0,STEP,'jog',false,Math.PI,false,[],[],false,false,false,focus?'aim':'combat');
        stepEquipment(kit,w,input,STEP,[],[]);
        input.slot=0;
        actor.pose(w,STEP,[],kit.carry);
        if(kit.carry.draw===1)for(const check of checks)check(.6);
        if(i<30)continue;
        assert.equal(kit.carry.focus,Number(focus));
        min=Math.min(min,pelvis.position.x);
        max=Math.max(max,pelvis.position.x);
        for(const [j,foot] of actor.feet.entries()){
          foot.toe.getWorldPosition(p);
          if(i===30)anchors[j].copy(p);
          assert.ok(p.distanceTo(anchors[j])<.005,hips+' idle toe drift '+p.distanceTo(anchors[j]));
        }
      }
      assert.ok(focus ? max-min<.018 : max-min>.035,hips+' lateral travel '+(max-min));
    }
  }
});

test('the two-hand layer follows both sockets without changing either rig’s footwork',async t=>{
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const motions=await Promise.all(['walk','jog','run','jump',
    'leap','strafe-left','strafe-right','backpedal'].map(n=>loadGLB(n+'.glb')));
  const clips=motions.flatMap(m=>m.animations);
  const npc=await loadGLB('practice-dummy.glb');
  for(const detailed of [true,false]) for(const spec of weapons) {
    const build=()=> detailed ? createWalkerPose(clone(studio.scene),studio.animations,clips)
      : createDummyPose(clone(npc.scene),npc.animations);
    const original=build(), actor=build();
    const input=equipmentInput(), kit=createEquipment(false,true), w=createWalker(Math.PI);
    const hands=(detailed ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(name=>actor.model.getObjectByName(name));
    const p=new Vector3(), q=new Vector3(), v=new Vector3();
    const elbows=hands.map(()=>new Vector3());
    let slip=0, toe=0, frames=0, pickup=0, reach=0, sprinted=-Infinity, pumping=0;
    for(let j=0;j<480;j++){
      const moving=j>=30 && j<210 || j>=350 && j<430;
      input.focus=j>=250 && j<460;
      input.pitch=.695*Math.sin((j-250)*.045);
      input.slot=spec.id;
      input.swap=j===82 || j===421;
      input.fire=j===311;
      input.reload=j===325;
      stepWalker(w,j>=290 && j<350 ? 1:0,moving ? -1:0,STEP,j<85?'walk':j<130?'jog':j<240?'run':'jog',
        j===158,Math.PI,j>=236&&j<298,[],[],false,false,false,'strafe');
      stepEquipment(kit,w,input,STEP,[],[]);
      original.pose(w,STEP,[]);
      actor.pose(w,STEP,[],kit.carry);
      const grip=actor.grip;
      // A sprinter carries a short gun in the firing hand and pumps the other.
      if(w.run>.3)sprinted=j;
      const oneHand=(spec.id===PISTOL || spec.id===UZI) && j-sprinted<30;
      if(grip.tokenSize>.8){
        pickup++;
        assert.equal(kit.carry.side,-1);
        hands[1].getWorldPosition(p);
        assert.ok(p.distanceTo(grip.token)<.09,spec.name+' floating reload prop');
        reach=Math.max(reach,p.distanceTo(grip.position));
      }
      for(const [i,wrist] of hands.entries()) {
        original.feet[i].toe.getWorldPosition(p);
        actor.feet[i].toe.getWorldPosition(q);
        toe=Math.max(toe,p.distanceTo(q));
        wrist.parent.getWorldPosition(q);
        if(j>0 && j<30) assert.ok(elbows[i].distanceTo(q)<.18,spec.name+' elbow jumped during draw at '+j);
        elbows[i].copy(q);
        if(kit.carry.draw<1 || kit.busy)continue;
        if(oneHand && i===(kit.carry.side<0 ? 1 : 0)){pumping++;continue;}
        frames++;
        wrist.getWorldPosition(p);
        slip=Math.max(slip,p.distanceTo(grip.sockets[i]));
        wrist.parent.parent.getWorldPosition(v);
        const bend=p.sub(q).normalize().dot(q.sub(v).normalize());
        assert.ok(bend>-.75 && bend<.9,spec.name+' hyperextended or folded elbow at '+j);
      }
    }
    assert.ok(pickup>=8 && reach>.28,spec.name+' reload frames '+pickup+', reach '+reach);
    assert.ok(frames+pumping>850 && slip<.001 && toe<.00001,spec.name+' error '+slip+', toe '+toe);
    t.diagnostic((detailed?'Runner':'NPC')+' '+spec.name+' wrist error '+(slip*1000).toFixed(3)+' mm, toe difference '+toe+' m');
  }
});

test('both rigs load the outside shoe through armed reversals on either side', async t=>{
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const motion=await Promise.all(['walk','jog','run',
    'strafe-left','strafe-right','backpedal'].map(name=>loadGLB(name+'.glb')));
  const npc=await loadGLB('practice-dummy.glb');
  for(const actor of [createWalkerPose(studio.scene,studio.animations,motion.flatMap(m=>m.animations)),
    createDummyPose(npc.scene,npc.animations)]){
    const p=new Vector3(), anchor=new Vector3(), other=new Vector3();
    let peak=0,minGap=1;
    for(const mode of ['aim','combat','sprint'])for(const dir of [1,-1])for(const lead of [64,78,89]){
      const w=createWalker(Math.PI);
      actor.releaseContacts();
      let count=0, reversed=false;
      for(let n=-lead;n<40;n++){
        const phase=w.phase;
        stepWalker(w,n<0?dir:-dir,0,STEP,mode==='sprint'?'run':'jog',false,Math.PI,false,[],[],false,false,false,mode);
        actor.pose(w,STEP);
        assert.ok(w.phase-phase<=2.26*STEP);
        if(n<0) continue;
        if(!reversed && w.vx*dir<0){
          reversed=true;
          if(mode==='sprint')assert.ok(Math.abs(Math.cos(w.yaw))>.8);
          else assert.ok((dir===1?w.rightStep:w.leftStep)<.12);
        }
        const [l,r]=actor.feet;
        minGap=Math.min(minGap,l.ankle.getWorldPosition(p).distanceTo(r.ankle.getWorldPosition(other)));
        if(w.cutTime<(mode==='sprint'?.156:.103) || w.cutTime>(mode==='sprint'?.235:.19))continue;
        const support=w.cutFoot>0?l:r;
        support.toe.getWorldPosition(p);
        if(!count++)anchor.copy(p);
        peak=Math.max(peak,Math.hypot(p.x-anchor.x,p.z-anchor.z));
      }
      assert.ok(count>=4 && reversed && !w.cutFoot,mode);
    }
    t.diagnostic('Peak plant drift '+(peak*1000).toFixed(1)+' mm, closest ankle spacing '+minGap.toFixed(3)+' m');
    assert.ok(peak<.012 && minGap>.125);
  }
});

test('Explorer holds both faces during a corner and braces on the wall or an existing grip',async t=>{
  const studio=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const walk=await loadGLB('walk.glb'), dummy=await loadGLB('practice-dummy.glb');
  const hero=createWalkerPose(studio.scene,studio.animations,walk.animations);
  const guest=createDummyPose(dummy.scene,dummy.animations);
  for (const layout of ['compact','standard','reach','max','ruins']) {
    const {parts,surfaces,holds}=climbingWall({layout});
    const tops=Object.assign(parts.filter(supportsFeet).map(barTop),{explorer:surfaces.explorer});
    const point=new Vector3();
    for (const actor of [hero,guest]) {
      const mesh=actor.model.getObjectByName(actor===hero ? 'studio-runner' : 'humanoid');
      const hands=(actor===hero ? ['hand_L','hand_R'] : ['LeftHand','RightHand']).map(n=>actor.model.getObjectByName(n));
      const {shoes}=contactSamples(mesh);
      let corner=0,planted=0,worst=0,free=0;
      if (layout==='max') {
        actor.releaseContacts();
        const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:.56});
        for (let tick=0;tick<48;tick++) {
          stepWalker(w,0,-1,STEP,'jog',!tick,w.yaw,false,parts,surfaces);
          actor.pose(w,STEP,tops);
        }
        assert.equal(w.holdId,0);
        assert.equal(w.aimHold,1);
        const lead=w.reachHand>0 ? 1 : 0;
        const wrist=hands[lead].getWorldPosition(new Vector3());
        const elbow=hands[lead].parent.getWorldPosition(new Vector3());
        const shoulder=hands[lead].parent.parent.getWorldPosition(new Vector3());
        const length=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist);
        assert.ok(Math.abs(length-shoulder.distanceTo(wrist))<.003,'preview should fully extend the reaching arm');
        hands[1-lead].getWorldPosition(point);
        assert.ok(wrist.y>point.y+.20 && wrist.y<holds[1].y);
        assert.ok(Math.abs(point.y-holds[0].y-(actor===hero ? .0345 : .054))<.012,'supporting hand left the grip');
        t.diagnostic(mesh.name+' · free wrist reaches '+(wrist.y-point.y).toFixed(3)+' m above supporting wrist before jumping');
      }
      for (const route of [1,2]) {
        const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:.56});
        const old={...w}, view=createWalker();
        actor.releaseContacts();
        for (let tick=0;tick<750;tick++) {
          Object.assign(old,w);
          const hold=holds[w.holdId];
          const right=route===2 && (hold?.fork || hold?.route===2 && (!hold.side || hold.bare));
          const s=Math.sin(w.yaw), c=Math.cos(w.yaw);
          stepWalker(w,right?-c:s,right?s:c,STEP,'jog',!tick,w.yaw,false,parts,surfaces,false,false,true,'adventure');
          if (w.action!==CLIMB) break;
          interpolateWalker(old,w,.5,view);
          actor.pose(view,STEP,tops);
          actor.model.updateMatrixWorld(true);
          if (view.actionTime<.39) continue;
          const h=holds[view.holdId], next=holds[view.nextHold];
          const turning=next && h.side!==next.side;
          if (h.bare && (!next || next.bare)) {
            const left=actor.feet[0].ankle.getWorldPosition(point);
            const x=left.x, z=left.z;
            const other=actor.feet[1].ankle.getWorldPosition(point);
            assert.ok((other.z-z)*w.nx-(other.x-x)*w.nz>.15,'crossed hanging ankles');
            free++;
          }
          const split=turning && view.transfer>=.49 && view.transfer<=.51;
          if (split) corner++;
          for (let i=0;i<2;i++) {
            // At mid-turn each hand must be seated on a different shelf.
            if (split || !next) {
              const grip=split && i===1 ? next : h;
              hands[i].getWorldPosition(point);
              const along=grip.side ? point.z-grip.z : point.x-grip.x;
              const gap=grip.side ? point.x-grip.x : point.z-grip.z;
              assert.ok(Math.abs(along)<grip.span/2-.03,'wrist missed the end of the shelf');
              const error=Math.hypot(gap-(grip.part.roof ? .045 : .068),point.y-grip.y-(actor===hero ? .0345 : .054));
              worst=Math.max(worst,error);
              assert.ok(error<.012,'wrist offset '+error);
            }
            if (next || h.bare) continue;
            const foot=i ? h.right : h.left;
            let gap=Infinity;
            for (const id of shoes[i]) {
              mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
              if (!foot) {
                const wall=h.wall;
                gap=Math.min(gap,h.side ? point.x-wall.x-wall.w/2 : point.z-wall.z-wall.d/2);
              } else if (insidePart(foot,point.x,point.z)) gap=Math.min(gap,point.y-foot.y-foot.h);
            }
            assert.ok(Math.abs(gap)<.012,mesh.name+' '+layout+' hold '+view.holdId+' foot '+i+' gap '+gap);
            planted++;
          }
        }
      }
      t.diagnostic(layout+' · '+mesh.name+' · '+planted+' shoe contacts, max wrist offset '+(worst*1000).toFixed(1)+' mm');
      assert.ok(corner>=1 && free>100 && planted>=25);
    }
  }
});

test('Explorer passages keep both skins clear of side walls, ceilings and the slide landing',async()=>{
  const c=passageCourse();
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const walk=await loadGLB('walk.glb'), dummy=await loadGLB('practice-dummy.glb');
  const point=new Vector3();
  for(const [a,skin,names] of [
    [createWalkerPose(runner.scene,runner.animations,walk.animations),'studio-runner',['hand_L','hand_R']],
    [createDummyPose(dummy.scene,dummy.animations),'humanoid',['LeftHand','RightHand']]
  ]){
    const mesh=a.model.getObjectByName(skin);
    const {hull}=contactSamples(mesh);
    const hands=names.map(name=>a.model.getObjectByName(name));
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:4.5,groundY:c.y,forwardMantle:1});
    const checked=new Set();
    let plants=0;
    for(let i=0;i<2300 && w.z>c.finish;i++){
      stepWalker(w,0,-1,STEP,'run',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      a.pose(w,STEP,surfaces);
      if(!w.passage)continue;
      const s=c.stages[w.passage-1];
      if(s!==c.slide && i%7)continue;
      a.model.updateMatrixWorld(true);
      let low=Infinity,high=-Infinity,left=Infinity,right=-Infinity;
      for(const id of hull){
        mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
        if(point.z>s.front || point.z<s.back)continue;
        low=Math.min(low,point.y-groundAt(point.x,point.z,c.surfaces));
        high=Math.max(high,point.y);
        left=Math.min(left,point.x);
        right=Math.max(right,point.x);
      }
      if(low===Infinity)continue;
      checked.add(s.id);
      const label=skin+' '+s.id+' at '+w.z;
      assert.ok(low>-.012,label+' floor '+low);
      if(s.wall)assert.ok(left>=s.wall.x+s.wall.w/2-.006,label+' back wall '+left);
      if(s===c.slot)assert.ok(right<=s.other.x-s.other.w/2+.006,label+' near wall '+right);
      if(s.near){
        assert.ok(right<=s.near.x-s.near.w/2,label+' side '+right);
        assert.ok(high<s.other.y,label+' roof '+high);
      }
      if(s===c.tunnel && w.passageMix===1){
        const contact=Math.min(...hands.map(h=>h.getWorldPosition(point).y))-c.y;
        assert.ok(contact<.065,label+' supporting wrist '+contact);
        plants++;
      }
    }
    assert.equal(checked.size,5);
    assert.ok(plants>20);
  }
});

test('Explorer hands settle against the passage while the torso keeps moving',async()=>{
  const c=passageCourse();
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const walk=await loadGLB('walk.glb'), dummy=await loadGLB('practice-dummy.glb');
  const point=new Vector3();
  for(const [a,skin,names] of [
    [createWalkerPose(runner.scene,runner.animations,walk.animations),'studio-runner',['hand_L','hand_R','head']],
    [createDummyPose(dummy.scene,dummy.animations),'humanoid',['LeftHand','RightHand','Head']]
  ]){
    const mesh=a.model.getObjectByName(skin);
    const [left,right,head]=names.map(name=>a.model.getObjectByName(name));
    const hands=[left,right];
    const vertices=hands.map(h=>{
      const bones=new Set();
      h.traverse(j=>bones.add(j));
      return contactSamples(mesh).hull.filter(id=>bones.has(mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(id)]));
    });
    const w=Object.assign(createWalker(Math.PI,{profile:'explorer'}),{z:4.5,groundY:c.y,forwardMantle:1});
    function advance(iz=-1,ix=0){
      stepWalker(w,ix,iz,STEP,'jog',false,Math.PI,false,c.parts,c.surfaces,false,false,false,'adventure');
      a.pose(w,STEP,surfaces);
      a.model.updateMatrixWorld(true);
    }
    function handGap(i,s){
      let gap=Infinity;
      for(const id of vertices[i]){
        mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld);
        const d=s===c.slot ? s.other.x-s.other.w/2-point.x :
          s===c.cliff ? point.x-s.wall.x-s.wall.w/2 :
          s===c.low ? s.other.y-point.y : point.y-groundAt(point.x,point.z,c.surfaces);
        gap=Math.min(gap,d);
      }
      return gap;
    }
    const elbows=hands.map(h=>h.parent);
    const previous=elbows.map(()=>new Vector3());
    for(const s of c.stages.slice(0,4)){
      const label=skin+' '+s.id;
      for(let i=0;i<650 && w.z>(s.front+s.back)/2+.12;i++){
        advance();
        if(s===c.slot || s===c.cliff)for(let j=0;j<2;j++){
          elbows[j].getWorldPosition(point);
          if(i)assert.ok(point.distanceTo(previous[j])<.095,label+' elbow jump at '+w.z);
          previous[j].copy(point);
        }
      }
      for(let i=0;i<24;i++)advance(0);
      assert.equal(w.passage,s.type);
      const anchor=hands.map(h=>h.getWorldPosition(new Vector3()));
      const look=head.getWorldQuaternion(new Quaternion());
      let turn=0;
      for(let i=0;i<145;i++){
        advance(0);
        turn=Math.max(turn,head.getWorldQuaternion(new Quaternion()).angleTo(look));
        if(i%8)continue;
        // Under the low roof both arms balance in front, below the head.
        if(s===c.low){
          const top=head.getWorldPosition(point).y;
          for(const h of hands)assert.ok(h.getWorldPosition(point).y<top,label+' hand over the head');
          continue;
        }
        for(let j=0;j<2;j++){
          const gap=handGap(j,s);
          assert.ok(gap>-.004 && gap<.009,label+' hand '+j+' gap '+gap);
          const slip=hands[j].getWorldPosition(point).distanceTo(anchor[j]);
          assert.ok(slip<.004,label+' wrist slip '+slip);
        }
      }
      assert.ok(turn>.08,label+' idle head movement '+turn);
    }
    for(let i=0;i<280 && w.z>c.slide.front-.64;i++)advance();
    let brush=Infinity,lo=Infinity,hi=-Infinity;
    for(let i=0;i<240 && w.z>c.slide.back+.75;i++){
      advance(1,i<16 ? -1 : i<45 ? 1 : 0);
      brush=Math.min(brush,handGap(0,c.slide));
      const reach=right.getWorldPosition(point).y-w.groundY;
      lo=Math.min(lo,reach);
      hi=Math.max(hi,reach);
    }
    assert.ok(brush>-.004 && brush<.01,skin+' slope contact '+brush);
    assert.ok(hi-lo>.13,skin+' balance arm range '+(hi-lo));
  }
});

test('Explorer wall braces keep the elbow on its hinge and the palm aligned through both releases',async t=>{
  const c=passageCourse();
  const surfaces=Object.assign([...c.surfaces,...c.parts.filter(supportsFeet).map(barTop)],{passages:c.stages});
  const runner=await loadWalkerRig({path:'public/characters/'+runnerFile,withMesh:true});
  const walk=await loadGLB('walk.glb'), dummy=await loadGLB('practice-dummy.glb');
  const neutral=new Quaternion(), wrist=new Vector3(), elbow=new Vector3(), palm=new Vector3();
  for(const [actor,names] of [
    [createWalkerPose(runner.scene,runner.animations,walk.animations),['hand_L','hand_R']],
    [createDummyPose(dummy.scene,dummy.animations),['LeftHand','RightHand']]
  ]){
    const hands=names.map(name=>actor.model.getObjectByName(name));
    // The runner has articulated knuckles. The block hand has a single
    // long axis in its bind frame. Check the bend and the axial twist.
    const fingers=hands.map(h=>(h.children.find(j=>j.name.startsWith('middle_01')) ?? h).position.clone().normalize());
    // Use the idle animation as an independent reference. In upper-arm
    // space the hinge must keep its sign even when the palm turns over.
    actor.pose(createWalker(),0);
    const lower=new Vector3(), axis=new Vector3(), shoulder=new Vector3();
    function hinge(h) {
      lower.copy(h.position).applyQuaternion(h.parent.quaternion);
      return axis.crossVectors(h.parent.position,lower).normalize();
    }
    const relaxed=hands.map(h=>hinge(h).clone());
    const peak=[0,0], deviation=[0,0];
    for(const dir of [1,-1]){
      actor.releaseContacts();
      const yaw=dir>0 ? Math.PI : 0;
      const w=Object.assign(createWalker(yaw,{profile:'explorer'}),{
        z:dir>0 ? 4.5 : c.cliff.back-1.98, groundY:c.y, forwardMantle:1
      });
      const seen=new Set(), previous=hands.map(()=>new Quaternion());
      const rotation=new Quaternion();
      let pause=0, released=false;
      for(let tick=0;tick<1500 && (dir>0 ? w.z>c.cliff.back-1.6 : w.z<c.slot.front+1.6);tick++){
        const stage=c.stages[w.passage-1];
        if(stage && !seen.has(stage) && dir*(w.z-(stage.front+stage.back)/2)<0){
          seen.add(stage);
          pause=105;
        }
        // Pause, back up, then return to the original direction while
        // still braced. Test the same transfer from the other entrance.
        const input=pause>30 ? 0 : pause ? dir : -dir;
        stepWalker(w,0,input,STEP,'run',false,yaw,false,c.parts,c.surfaces,false,false,false,'adventure');
        if(pause)pause--;
        actor.pose(w,STEP,surfaces);
        for(let i=0;i<hands.length;i++){
          const h=hands[i];
          h.getWorldQuaternion(rotation);
          if(w.passage){
            const label=h.name+' at '+w.z;
            h.getWorldPosition(wrist);
            const past=dir>0 ? c.slot.back-w.z : w.z-c.slot.front;
            if(w.passage===c.slot.type && past>.45 && past<.55 && i===(dir>0 ? 0 : 1)){
              assert.ok(wrist.y<c.y+1.14,label+' raised hand past the wall');
              released=true;
            }
            const forearm=wrist.sub(h.parent.getWorldPosition(elbow));
            const off=hinge(h).angleTo(relaxed[i]);
            assert.ok(off<.42,label+' elbow left its hinge '+off);
            const s=c.stages[w.passage-1];
            if(w.z<s.front-.8 && w.z>s.back+.8){
              deviation[w.passage-1]=Math.max(deviation[w.passage-1],off);
              assert.ok(off<.18,label+' braced elbow turned sideways '+off);
              h.parent.parent.getWorldPosition(shoulder);
              if(s===c.cliff){
                assert.ok(shoulder.y-elbow.y>.13,label+' raised ledge elbow');
                assert.ok(forearm.y<-.16,label+' ledge forearm folded back');
              }else if(i===(dir>0 ? 0 : 1)){
                assert.ok(forearm.y>.05,label+' elbow above the squeeze brace');
              }else{
                // The trailing palm is by the ribs, its forearm near level.
                assert.ok(forearm.y>-.16,label+' trailing elbow above the hand');
              }
            }
            const bend=forearm.angleTo(palm.copy(fingers[i]).applyQuaternion(rotation));
            peak[w.passage-1]=Math.max(peak[w.passage-1],bend);
            assert.ok(bend<.65,label+' forearm to palm '+bend);
            assert.ok(h.quaternion.angleTo(neutral)<.69,label+' local wrist rotation');
            assert.ok(rotation.angleTo(previous[i])<.65,label+' abrupt hand turn');
          }
          previous[i].copy(rotation);
        }
      }
      assert.equal(seen.size,2);
      assert.ok(released);
      assert.equal(w.passage,0);
    }
    t.diagnostic(names[0]+' peak bend in degrees, squeeze and ledge '+peak.map(n=>(n*180/Math.PI).toFixed(1)).join(', '));
    t.diagnostic(names[0]+' braced elbow deviation from idle in degrees '+deviation.map(n=>(n*180/Math.PI).toFixed(1)).join(', '));
  }
});

// Fit a CMU locomotion cycle or a one-shot jump onto the studio character.
import fs from 'node:fs/promises';
import { handRig } from './walking-hands.mjs';
import { AnimationMixer, Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { glb, loadWalkerRig } from './walker-glb.mjs';

import { footRig, placeFoot } from '../src/walking/pose.js';
import { studioSoleSampler } from '../src/walking/shoes.js';
import { JUMP_TAKES } from '../src/walking/jump.js';
import { jogClearance, RUN_CONTACT } from '../src/walking/controller.js';

const args = process.argv.slice(2);
const takes = {
  walk: { subject: '07', trial: '01', file: 'walking-07-01.glb', first: 56, last: 185,
    flat: { L: 88, R: 152 }, overlap: 0.10, clearance: () => 0,
    lean: { hips: 0, spine: 0.07, spine1: 0.06, chest: 0.055, neck: 0.025, head: 0.02 } },
  jog: { subject: '35', trial: '17', file: 'jogging-35-17.glb', first: 23, last: 112,
    flat: { L: 42, R: 86 }, overlap: 0.10, clearance: jogClearance,
    lean: { hips: 0.055, spine: 0.12, spine1: 0.14, chest: 0.135, neck: 0.07, head: 0.025 } },
  run: { subject: '16', trial: '46', file: 'running-16-46.glb', first: 49, last: 129,
    flat: { L: 68, R: 109 }, overlap: 0.065,
    lean: { hips: 0.10, spine: 0.19, spine1: 0.22, chest: 0.21, neck: 0.11, head: 0.035 } }
};
// A full step-together cycle from each direction of CMU 141/33, and one
// backward cycle from 143/39. Cut just before the left sole takes weight.
const directionalTakes = {
  'strafe-left': { subject: '141', trial: '33', first: 704, last: 775, flat: { L: 731, R: 753 }, travelYaw: Math.PI / 2 },
  'strafe-right': { subject: '141', trial: '33', first: 294, last: 366, flat: { L: 320, R: 357 }, travelYaw: -Math.PI / 2 },
  backpedal: { subject: '143', trial: '39', first: 309, last: 383, flat: { L: 335, R: 375 }, travelYaw: Math.PI }
};
for (const [name, settings] of Object.entries(directionalTakes)) {
  takes[name] = { ...takes.walk, ...settings, file: name + '.glb' };
}
for (const [name, timing] of Object.entries(JUMP_TAKES)) {
  const standing = name === 'jump';
  takes[name] = { ...timing, subject: standing ? '16' : '127', trial: standing ? '03' : '25',
    file: standing ? 'jump-16-03.glb' : 'leap-127-25.glb', flat: standing ? { L: 85, R: 85 } : { L: 48, R: 8 },
    lean: { hips: 0, spine: 0.06, spine1: 0.08, chest: 0.08, neck: 0.04, head: 0 } };
}
const gait = args[0]?.startsWith('--') ? args.shift().slice(2) : 'walk';
const take = takes[gait];
if (!take) throw new Error('Unknown motion: ' + gait);
const { subject, trial, first, last } = take;
const jumping = gait in JUMP_TAKES;
const directional = gait in directionalTakes;
const hasFlight = gait !== 'walk' && !directional;
const source = 'https://mocap.cs.cmu.edu/subjects/' + subject + '/';
async function readMotion(path, name) {
  if (path) return fs.readFile(path, 'utf8');
  const response = await fetch(source + name);
  if (!response.ok) throw new Error('Unable to read ' + name);
  return response.text();
}
const [asf, amc] = await Promise.all([readMotion(args[0], subject + '.asf'), readMotion(args[1], subject + '_' + trial + '.amc')]);

// Acclaim stores each joint's rotation axes separately from the bone direction.
function rotation([x, y, z]) {
  const rad = Math.PI / 180;
  return new Quaternion().setFromEuler(new Euler(x * rad, y * rad, z * rad, 'ZYX'));
}
function readFrames() {
  const [skeleton, tree] = asf.replaceAll('\r', '').split(':hierarchy');
  const bones = new Map();
  for (const [, block] of skeleton.split(':bonedata')[1].matchAll(/begin\s+([\s\S]*?)\s+end/g)) {
    const field = key => block.match(new RegExp('\\b' + key + '\\s+([^\\n]+)'))?.[1].trim();
    const basis = rotation(field('axis').split(/\s+/).slice(0, 3).map(Number));
    const offset = new Vector3(...field('direction').split(/\s+/).map(Number)).multiplyScalar(Number(field('length')));
    bones.set(field('name'), { basis, inverse: basis.clone().invert(), offset, axes: field('dof')?.split(/\s+/) || [] });
  }
  const hierarchy = tree.trim().split('\n').slice(1, -1).map(line => line.trim().split(/\s+/));
  const frames = amc.split(/^\d+\s*$/m).slice(1).map(block => {
    const keys = Object.fromEntries(block.trim().split('\n').map(line => {
      const [name, ...values] = line.trim().split(/\s+/);
      return [name, values.map(Number)];
    }));
    const pose = { root: { p: new Vector3(...keys.root.slice(0, 3)), q: rotation(keys.root.slice(3)) } };
    for (const [parent, ...children] of hierarchy) for (const name of children) {
      const { basis, inverse, offset, axes } = bones.get(name), angles = [0, 0, 0];
      axes.forEach((key, i) => { angles['xyz'.indexOf(key[1])] = keys[name][i]; });
      const q = pose[parent].q.clone().multiply(basis).multiply(rotation(angles)).multiply(inverse);
      pose[name] = { q, p: offset.clone().applyQuaternion(q).add(pose[parent].p) };
    }
    return pose;
  });
  return { frames, bones };
}

const {scene, animations} = hasFlight || directional ? await loadWalkerRig({ path: 'public/characters/studio-walker.glb', withMesh: true }) : await loadWalkerRig();
const soleHeight = gait === 'jog' || jumping || directional ? studioSoleSampler(scene) : null;
const runSoles = gait === 'run' ? { L: studioSoleSampler(scene, 'L'), R: studioSoleSampler(scene, 'R') } : null;
const jumpLegs = jumping ? ['L', 'R'].map(side =>
  footRig(scene, ['thigh', 'calf', 'foot', 'toe'].map(name => name + '_' + side))) : [];
const mixer = new AnimationMixer(scene);
const idle = mixer.clipAction(animations.find(c => c.name === 'idle')).play();
mixer.update(0);
const joint = name => scene.getObjectByName(name);
const position = name => joint(name).getWorldPosition(new Vector3());
const orientation = name => joint(name).getWorldQuaternion(new Quaternion());
const setWorld = (name, q) => joint(name).quaternion.copy(joint(name).parent.getWorldQuaternion(new Quaternion()).invert().multiply(q));
const { frames, bones } = readFrames();
// Cut on matching phases just before the left foot loads.
const cycle = last - first;
const samples = jumping ? cycle : 64, duration = cycle / 120;
const heading = frames[last].root.p.clone().sub(frames[first].root.p);
if (gait === 'jump') {
  heading.copy(frames[first].lhipjoint.p).sub(frames[first].rhipjoint.p).cross(new Vector3(0, 1, 0));
}
const forward = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (take.travelYaw ?? 0) - Math.atan2(heading.x, heading.z));
const mean = qs => {
  const q = new Quaternion(0, 0, 0, 0), base = qs[0];
  for (const v of qs) {
    const sign = v.dot(base) < 0 ? -1 : 1;
    q.set(q.x + sign*v.x, q.y + sign*v.y, q.z + sign*v.z, q.w + sign*v.w);
  }
  return q.normalize();
};
const trunk = {hips:'root', spine:'lowerback', spine1:'upperback', chest:'thorax', neck:'upperneck', head:'head'};
const spinalShare = {hips:0, spine:0.24, spine1:0.67, chest:1, neck:0.43, head:0.10};
const reference = {}, neutral = {};
for (const [name, src] of Object.entries(trunk)) {
  const neutralFrames = jumping ? frames.slice(take.flat.L - 3, take.flat.L + 4) : frames.slice(first, last);
  reference[name] = mean(neutralFrames.map(f => f[src].q)).invert();
  // Keep the gaze level over a slight forward trunk inclination.
  const lean = take.lean[name];
  neutral[name] = rotation([lean*180/Math.PI,0,0]).multiply(orientation(name));
}
const markers = [], footOffsets = {}, shoeHeadings = {};
for (const side of ['L', 'R']) {
  const short = side.toLowerCase(), foot = 'foot_' + side, toe = 'toe_' + side;
  const flatFrame = take.flat[side];
  shoeHeadings[side] = position(toe).sub(position(foot)).setY(0).normalize();
  for (const [name, src] of [[foot,short+'foot'],[toe,short+'toes']]) {
    footOffsets[name] = frames[flatFrame][src].q.clone().invert().multiply(forward.clone().invert()).multiply(orientation(name));
  }
  for (const [name, dz] of [[foot,-0.053],[toe,0.005],[toe,0.047]]) {
    const point = position(name); point.y = 0; point.z += dz;
    markers.push({bone:joint(name), local:joint(name).worldToLocal(point)});
  }
}
const hands = { L: handRig(scene, 'L'), R: handRig(scene, 'R') };
const down = new Vector3(0,-1,0);
const restingHands = {};
for (const [side,hand] of Object.entries(hands)) {
  const reach = position('hand_'+side).sub(position('forearm_'+side)).normalize().lerp(down,0.32);
  hand.pose(reach,0,0,false);
  for (const name of hand.names) restingHands[name+'.quaternion'] = joint(name).quaternion.toArray();
}
// Extra lateral reach, in metres per segment, for this rig's knees and
// shoes. The capture's directions otherwise put the two ankles 5 cm apart.
const lateralReach = { thigh: 0.033, calf: 0.015 };
const legs = ['thigh','calf','foot','toe'], arms = ['shoulder','upperarm','forearm'];
const names = [...Object.keys(trunk), ...['L','R'].flatMap(s => [...[...legs,...arms].map(n => n+'_'+s), ...hands[s].names])];
const tracks = { 'hips.position': [] };
for (const name of names) tracks[name+'.quaternion'] = [];

idle.stop();
const baseWalk = mixer.clipAction(animations.find(c => c.name === (jumping ? 'idle' : 'walk'))).play();
// Snapshot unedited base poses up front. The mixer caches repeated channels.
const baseRotations = Array.from({length:samples+1}, (_,i) => {
  mixer.setTime(i/samples*baseWalk.getClip().duration);
  return names.map(name => joint(name).quaternion.clone());
});
function aim(name, child, target) {
  const start = position(name);
  const from = position(child).sub(start).normalize(), to = target.clone().sub(start).normalize();
  setWorld(name, new Quaternion().setFromUnitVectors(from,to).multiply(orientation(name)));
}
// Keep the sole down while the leg carries weight. On either side of contact,
// let the ankle ease back onto its captured swing path.
function runFootHeight(height, phase, side) {
  const t = (phase - RUN_CONTACT[side] + 1) % 1;
  const margin = Math.min(t - RUN_CONTACT.duration, 1 - t);
  const release = MathUtils.smootherstep(margin, 0, 0.20);
  const free = MathUtils.smootherstep(margin, 0.08, 0.30);
  return MathUtils.lerp(0.092 * release, Math.max(0, height), free);
}

function adjustLegHeight(side, foot, sole, hinge) {
  const thigh = 'thigh_'+side, calf = 'calf_'+side, ankle = 'foot_'+side;
  const h = position(thigh), k = position(calf), a = position(ankle);
  const upper = h.distanceTo(k), lower = k.distanceTo(a);
  const axis = foot.clone().sub(h).normalize();
  // The source tibia flexes about its local X axis. This plane is defined
  // even when the captured thigh and shin are nearly collinear.
  const bend = new Vector3().crossVectors(axis, hinge).normalize();
  // Align the source hinge to the target shoe's line of progression. Keep
  // some independent thigh rotation as the foot rolls through the step.
  const toeLine = shoeHeadings[side].clone();
  toeLine.addScaledVector(axis, -toeLine.dot(axis)).normalize();
  bend.lerp(toeLine, 0.65).normalize();
  const reach = Math.min(foot.distanceTo(h), upper+lower-0.00005);
  const along = (upper*upper-lower*lower+reach*reach)/(2*reach);
  const knee = h.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
  aim(thigh,calf,knee); aim(calf,ankle,foot); setWorld(ankle,sole);
}
let landingHip = 0;
function fitJump(hips, time) {
  hips.position.y -= soleHeight();
  if (Math.abs(time - take.land) < 1e-6) landingHip = hips.position.y;
  const sinceImpact = (time - take.land) / 120;
  if (sinceImpact <= 0 || sinceImpact >= 0.24) return;
  // Match the captured post-impact compression without moving the soles.
  // The change in shoe pitch on touchdown can otherwise lift the hips again.
  for (const leg of jumpLegs) leg.ankle.getWorldPosition(leg.target);
  const descent = (frames[Math.round(time)].root.p.y - frames[take.land].root.p.y) * 0.052;
  hips.position.y = MathUtils.lerp(landingHip + descent, hips.position.y, MathUtils.smootherstep(sinceImpact, 0.08, 0.24));
  for (const leg of jumpLegs) placeFoot(leg);
}
function fitStride(hips, root, phase, poseAt) {
  if (runSoles) {
    hips.position.y = 0.93 + root.y * 0.053;
  } else {
    const lowest = Math.min(...markers.map(m => m.bone.localToWorld(m.local.clone()).y));
    hips.position.y += take.clearance(phase) - lowest;
  }
  const support = ['L','R'].map(s => ({s, p:position('foot_'+s), q:orientation('foot_'+s)}));
  // Preserve the timing of the captured pelvis path, with stronger vertical
  // contrast for this character's silhouette. Take the extra compression at
  // the knees; raising/lowering the entire model would move its planted shoes.
  // The run keeps the captured pelvis arc, lowered 4 cm to leave room for knee flexion.
  const intended = hasFlight ? 0.93 + root.y*0.057 : 0.875 + root.y*0.082;
  let lift = runSoles ? -0.04 : Math.min(0.012, Math.max(-0.04, intended-hips.position.y));
  for (const {s,p} of support) {
    if (runSoles) {
      const height = runSoles[s]();
      p.y += runFootHeight(height, phase, s === 'L' ? 'left' : 'right') - height;
    }
    const h = position('thigh_'+s), k = position('calf_'+s);
    const maxLength = h.distanceTo(k) + k.distanceTo(p);
    const horizontal = (p.x-h.x)**2 + (p.z-h.z)**2;
    lift = Math.min(lift,p.y+Math.sqrt(Math.max(0,maxLength*maxLength-horizontal))-h.y);
  }
  hips.position.y += lift;
  for (const {s,p,q} of support) {
    const tibia = s.toLowerCase() + 'tibia';
    const hinge = new Vector3(1,0,0).applyQuaternion(bones.get(tibia).basis)
      .applyQuaternion(poseAt(tibia).q).applyQuaternion(forward);
    adjustLegHeight(s,p,q,hinge);
  }
  if (soleHeight) hips.position.y += take.clearance(phase) - soleHeight();
}
const pathStart = frames[first].root.p, pathEnd = frames[last].root.p;
for (let i=0; i<=samples; i++) {
  const phase = i/samples, time = first + phase*cycle;
  // The captured strides aren't identical. Wrap with a short overlap using
  // the adjacent frames of the same take so the loop matches in velocity too.
  const a = Math.floor(time), t = time-a, offset = phase > 0.5 ? -cycle : cycle;
  const margin = Math.min(phase, 1-phase);
  const u = jumping ? 0 : Math.max(0, 1-margin/take.overlap);
  const overlap = 0.5*u*u*(3-2*u);
  function poseAt(name) {
    const f = frames[a][name], next = frames[a+1][name];
    const p = f.p.clone().lerp(next.p,t), q = f.q.clone().slerp(next.q,t);
    if (overlap > 0) {
      const other = frames[a+offset][name], end = frames[a+offset+1][name];
      // Remove the take's absolute step advance when blending adjacent cycles.
      const shift = pathEnd.clone().sub(pathStart).multiplyScalar(-offset/cycle);
      p.lerp(other.p.clone().lerp(end.p,t).add(shift),overlap);
      q.slerp(other.q.clone().slerp(end.q,t),overlap);
    }
    return {p,q};
  }
  // Restore the source pose for skin twist before aligning measured segments.
  names.forEach((name,index) => joint(name).quaternion.copy(baseRotations[i][index]));
  const root = poseAt('root').p.sub(pathStart.clone().lerp(pathEnd,phase)).applyQuaternion(forward);
  const armSwing = poseAt('rwrist').p.sub(poseAt('lwrist').p).applyQuaternion(forward).z;
  const twist = Math.max(-1,Math.min(1,armSwing/9));
  // Allow flexion during loading, a side bend toward the supporting hip,
  // and most of the opposing shoulder rotation in the thoracic spine.
  const bend = Math.max(-0.065,Math.min(0.065,(0.18-root.y)*0.14));
  const sideBend = Math.max(-0.065,Math.min(0.065,(0.16-root.x)*0.14));
  for (const [name, src] of Object.entries(trunk)) {
    const share = jumping ? 0 : spinalShare[name];
    const ribMotion = new Quaternion().setFromEuler(new Euler(bend*share,0.105*twist*share,sideBend*share,'YXZ'));
    const relative = forward.clone().multiply(poseAt(src).q).multiply(reference[name]).multiply(forward.clone().invert());
    setWorld(name, ribMotion.multiply(relative).multiply(neutral[name]));
  }
  for (const side of ['L','R']) {
    const s = side.toLowerCase(), sign = side === 'L' ? 1 : -1;
    const collar = 'shoulder_'+side;
    const glide = new Quaternion().setFromEuler(new Euler(0,twist*0.068,sign*0.02-twist*0.028,'YXZ'));
    setWorld(collar,glide.multiply(orientation(collar)));
    for (const [name, end, src, srcEnd] of [
      ['thigh','calf','hipjoint','femur'],['calf','foot','femur','tibia'],
      ['upperarm','forearm','clavicle','humerus'],['forearm','hand','humerus','radius']
    ]) {
      const bone = name+'_'+side;
      const original = position(end+'_'+side).sub(position(bone));
      const desired = poseAt(s+srcEnd).p.sub(poseAt(s+src).p).applyQuaternion(forward).setLength(original.length());
      desired.x += sign * (lateralReach[name] ?? 0);
      desired.normalize();
      original.normalize();
      setWorld(bone, new Quaternion().setFromUnitVectors(original, desired).multiply(orientation(bone)));
    }
    // Use the captured wrist-to-hand direction as the arm reverses. Dampen the
    // lateral component to suit this rig's forearm length and neutral wrist.
    const fore = position('hand_'+side).sub(position('forearm_'+side)).normalize();
    const handDir = poseAt(s+'hand').p.sub(poseAt(s+'wrist').p).applyQuaternion(forward).normalize();
    handDir.x *= 0.5;
    const reach = fore.lerp(handDir,0.52).lerp(down,hasFlight ? 0.08 : 0.25);
    hands[side].pose(reach,-sign*twist,sign*Math.cos(2*Math.PI*(phase-0.10)),true);
    for (const [name,src] of [['foot','foot'],['toe','toes']]) {
      const bone = name+'_'+side;
      setWorld(bone, forward.clone().multiply(poseAt(s+src).q).multiply(footOffsets[bone]));
    }
  }
  const hips = joint('hips');
  hips.position.set(root.x*0.056, 0.94, root.z*0.056);
  if (jumping) fitJump(hips, time);
  else fitStride(hips, root, phase, poseAt);
  tracks['hips.position'].push(...hips.position.toArray());
  for (const name of names) tracks[name+'.quaternion'].push(...joint(name).quaternion.toArray());
}

if (jumping) {
  // Only ground-supported frames use the shoe as a height reference. In flight
  // the controller contributes the ballistic arc, and the knees can tuck freely.
  const pos = tracks['hips.position'], start = take.launch - first, end = take.land - first;
  const from = pos[start * 3 + 1], to = pos[end * 3 + 1];
  for (let i = start + 1; i < end; i++) pos[i * 3 + 1] = MathUtils.lerp(from, to, (i - start) / (end - start));
}
const durationKeys = Array.from({length:samples+1}, (_,i) => i/samples*duration);
const animation = { name: 'captured-' + gait, channels: [], samplers: [] };
const output = { asset:{version:'2.0',generator:'EngineSandbox walk retarget',copyright:'Motion from CMU Graphics Lab, NSF EIA-0196217'},
  nodes:names.map(name => ({name})), animations:[animation], buffers:[], bufferViews:[], accessors:[], scenes:[{nodes:names.map((_,i)=>i)}], scene:0 };
const chunks = []; let bytes = 0;
function accessor(values,type,count) {
  const chunk = Buffer.from(new Float32Array(values).buffer);
  const view = output.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:chunk.length})-1;
  bytes += chunk.length; chunks.push(chunk);
  const a = {bufferView:view,componentType:5126,type,count};
  if (type==='SCALAR') {a.min=[values[0]]; a.max=[values.at(-1)];}
  return output.accessors.push(a)-1;
}
function writeClip(clip, keys, channels) {
  const input = accessor(keys,'SCALAR',keys.length);
  for (const [track,values] of Object.entries(channels)) {
    const [name,component] = track.split('.');
    const isQuat = component==='quaternion';
    const sampler = clip.samplers.push({input,output:accessor(values,isQuat?'VEC4':'VEC3',keys.length),interpolation:'LINEAR'})-1;
    clip.channels.push({sampler,target:{node:names.indexOf(name),path:isQuat?'rotation':'translation'}});
  }
}
writeClip(animation,durationKeys,tracks);
if (gait === 'walk') {
  const relaxed = {name:'relaxed-hands',channels:[],samplers:[]};
  writeClip(relaxed,[0],restingHands);
  output.animations.push(relaxed);
}
output.buffers.push({byteLength:bytes});
await fs.writeFile('public/characters/' + take.file,glb(output,Buffer.concat(chunks)));

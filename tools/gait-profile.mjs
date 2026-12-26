// Print the authored gait angles per 5% of the cycle from the left heel strike.
// Usage: node tools/gait-profile.mjs [walk jog run strafe-left strafe-right backpedal]
import { Quaternion, Vector3 } from 'three';
import { studioJoints } from './runner/rig.mjs';
import { movement } from './runner/movement.mjs';
import { styles } from './runner/gaitStyle.mjs';
import { JOG_CONTACT, RUN_CONTACT, STEP_CONTACT, WALK_CONTACT } from '../src/walking/gait.js';

const joints = studioJoints(), by = new Map(joints.map(j => [j.name,j]));
const contacts = { walk: WALK_CONTACT, jog: JOG_CONTACT, run: RUN_CONTACT };
const names = process.argv.length > 2 ? process.argv.slice(2) : ['walk','jog','run'];
const deg = r => r*180/Math.PI;

// World position and rotation of each joint in one authored frame.
function pose(tracks, frame) {
  const world = new Map();
  for (const { name, parent, at } of joints) {
    const up = world.get(parent), r = tracks.get(name+'.rotation');
    const q = r ? new Quaternion().fromArray(r, frame*4) : new Quaternion();
    const p = up ? new Vector3(...at).sub(new Vector3(...by.get(parent).at)).applyQuaternion(up.q).add(up.p)
      : new Vector3().fromArray(tracks.get(name+'.translation'), frame*3);
    world.set(name, { p, q: up ? up.q.clone().multiply(q) : q });
  }
  return world;
}

function measure(world) {
  const at = name => world.get(name).p;
  const along = (name, x, y, z) => new Vector3(x,y,z).applyQuaternion(world.get(name).q);
  const limb = (a, b) => at(b).clone().sub(at(a));
  const swing = v => deg(Math.atan2(v.z, -v.y));   // forward of hanging, degrees
  const pitch = name => deg(Math.asin(along(name,0,0,1).y));
  const thigh = limb('thigh_L','calf_L'), shin = limb('calf_L','foot_L');
  const upper = limb('upperarm_L','forearm_L'), fore = limb('forearm_L','hand_L');
  const up = name => along(name,0,1,0), side = name => along(name,1,0,0);
  return {
    hip: swing(thigh), knee: deg(thigh.angleTo(shin)), ankle: pitch('foot_L') - swing(shin),
    toe: pitch('toe_L') - pitch('foot_L'), shoe: pitch('foot_L'),
    height: at('hips').y*100, sway: at('hips').x*100,
    list: deg(Math.asin(side('hips').y)), tilt: deg(Math.atan2(up('hips').z, up('hips').y)),
    yaw: deg(Math.atan2(-side('hips').z, side('hips').x)),
    cYaw: deg(Math.atan2(-side('chest').z, side('chest').x)), cRoll: deg(Math.asin(side('chest').y)),
    lean: deg(Math.atan2(up('chest').z, up('chest').y)),
    head: deg(Math.atan2(up('head').z, up('head').y)),
    elbow: deg(upper.angleTo(fore)), arm: swing(upper),
    handY: at('hand_L').y*100, handX: at('hand_L').x*100
  };
}

for (const name of names) {
  const contact = contacts[name] ?? STEP_CONTACT, style = styles[name];
  const { tracks, times } = movement(name, joints), samples = times.length-1;
  const strike = contact.left + (style?.strike ?? 0);
  const rows = Array.from({ length: 20 }, (_,i) =>
    measure(pose(tracks, Math.round((strike + i/20 + 1) % 1 * samples))));
  const keys = Object.keys(rows[0]);
  const line = (label, values) => console.log(label.padEnd(5) + values.map(v => v.padStart(6)).join(''));
  console.log('\n' + name + '  (yaw + takes the left side back, list + drops the right hip)');
  line('%', keys);
  rows.forEach((row,i) => line(String(i*5), keys.map(k => row[k].toFixed(1))));
  // Peak to peak over every authored frame, not only the printed ones.
  const all = Array.from({ length: samples }, (_,f) => measure(pose(tracks, f)));
  line('p-p', keys.map(k => (Math.max(...all.map(r => r[k])) - Math.min(...all.map(r => r[k]))).toFixed(1)));
}

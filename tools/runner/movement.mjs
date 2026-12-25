// Author motion from the controller's stride lengths and the garment rig.
// Targets are in metres, rotations are local, and the controller owns travel.
import { Euler, Quaternion, Vector3 } from 'three';
import { WALK_CONTACT, JOG_CONTACT, RUN_CONTACT, STEP_CONTACT, STRIDE, JOG_STRIDE,
  RUN_STRIDE, jogClearance, runClearance } from '../../src/walking/controller.js';
import { digits } from './rig.mjs';

const V = (x,y,z) => new Vector3(x,y,z);
const Q = (pitch=0,yaw=0,roll=0) => new Quaternion().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'));
const { sin, cos, PI, min, max, sqrt } = Math;
const circle = 2*PI;
const clamp = t => min(1,max(0,t));
const ease = t => clamp(t)**2*(3-2*clamp(t));
const arcBetween = (t,start,peak,end) => ease((t-start)/(peak-start)) * ease((end-t)/(end-peak));
const durations = { idle: 4, walk: 1.08, jog: .75, run: .62, 'strafe-left': .6, 'strafe-right': .6,
  backpedal: .65, jump: 1.2, leap: 1 };
export const actions = Object.keys(durations);

// The sole rolls around the heel on arrival and the ball on departure.
// Move the ankle with that pivot, so lifting the heel doesn't drag the toe.
function rollShoe(foot, pitch) {
  const pivot = pitch < 0 ? -.084 : .20;
  const height = foot.y;
  foot.y = height*cos(pitch) + pivot*sin(pitch);
  foot.z += height*sin(pitch) + pivot*(1-cos(pitch));
}

export function movement(name, joints) {
  const positions = new Map(joints.map(j => [j.name,new Vector3(...j.at)]));
  const tracks = new Map(), times = [];
  const duration = durations[name], samples = name === 'idle' ? 48 : 96;
  const rest = name === 'idle', run = name === 'run', jog = name === 'jog';
  const walk = name === 'walk', fast = jog || run, leap = name === 'leap', jumping = name === 'jump' || leap;
  const strafe = name === 'strafe-left' ? 1 : name === 'strafe-right' ? -1 : 0;
  const back = name === 'backpedal';
  const contact = run ? RUN_CONTACT : jog ? JOG_CONTACT : strafe || back ? STEP_CONTACT : WALK_CONTACT;
  const stride = run ? RUN_STRIDE : jog ? JOG_STRIDE : strafe ? (strafe > 0 ? .82 : .69) : back ? -.97 : STRIDE;
  const at = key => positions.get(key).clone();
  const offset = (parent,child) => at(child).sub(at(parent));
  function key(joint, value) {
    const path = joint + (value.isQuaternion ? '.rotation' : '.translation');
    if (!tracks.has(path)) tracks.set(path, []);
    tracks.get(path).push(...value.toArray());
  }

  for (let frame=0; frame<=samples; frame++) {
    const phase = frame/samples, clock = phase*circle;
    times.push(phase*duration);
    const beat = (phase-contact.left)*circle;
    const swing = cos(beat+.35);
    const compression = cos(2*(beat-PI*contact.duration));
    const load = sin(PI*clamp(phase/.25))**2 + sin(PI*clamp((phase-.75)/.25))**2;
    const float = sin(PI*clamp((phase-.25)/.5));
    const clearance = run ? runClearance(phase) : jog ? jogClearance(phase) : 0;
    const hipY = rest ? .939 + .002*sin(clock) : jumping ? .914-.138*load :
      fast ? (run ? .859 : .869) - (run ? .028 : .024)*compression :
      walk ? .916+.020*cos(2*beat-2.3) :
      .904+.016*compression;
    const sway = rest ? .006*sin(clock) : jumping ? 0 : (fast ? .009 : walk ? .020 : .024)*cos(beat-1);
    const pelvis = V(sway, hipY, jumping ? -.055*load : 0);
    key('hips', pelvis);
    const twist = rest ? .015*sin(clock) : jumping ? (leap ? .085 : 0)*float : .12*swing;
    const root = Q(0,-twist);
    key('hips', root);
    const lean = rest ? .035+.012*sin(clock) : jumping ? .31*load+.16*float :
      (run ? .22 : jog ? .135 : .057)+.043*compression;
    const rib = Q(lean,twist,-sway*1.25);
    const bend = root.clone().invert().multiply(rib);
    const third = new Quaternion().slerp(bend,1/3);
    for (const part of ['spine','spine1','chest']) key(part,third);
    const level = rib.clone().invert().multiply(Q(.018,rest ? .052*sin(clock) : .019*swing));
    key('neck',new Quaternion().slerp(level,.52));
    key('head',new Quaternion().slerp(level,.48));
    for (const s of [1,-1]) {
      const k = s===1 ? '_L':'_R';
      const limb = (joint,q) => key(joint+k,q);
      const t = (phase - (s===1 ? contact.left : contact.right) + 1)%1;
      const u = clamp((t-contact.duration)/(1-contact.duration));
      const arc = sin(PI*u);
      // A linear push during stance, followed by a velocity-matched return.
      const travel = stride*(contact.duration*.5 - t + ease(u));
      const foot = at('foot'+k);
      let pitch = 0;
      if (jumping) {
        foot.y += float*(leap ? (s===1 ? .31 : .235) : .19);
        foot.z += float*(leap ? -s*.39 : -.12);
        if (leap && s < 0) {
          const drive = ease(phase/.19)*(1-ease((phase-.27)/.23));
          foot.y += drive*.31;
          foot.z += drive*.235;
        }
        pitch = float*(leap && s===1 ? .62 : .13);
      } else if (walk) {
        // Flat support occupies only part of a step. Keep travelling over
        // the toe until push-off, and reach the next heel ahead of the hip.
        foot.x -= s*.009;
        foot.z += stride*(contact.duration*.5 - t + ease((t-.455)/.515)) - .014;
        pitch = .72*arcBetween(t,.335,.577,.79) - .23*arcBetween(t,.76,.93,1);
        rollShoe(foot,pitch);
        foot.y += .065*arcBetween(t,.49,.65,.935);
      } else if (fast) {
        // Lift the heel behind the hip first, then swing the bent leg
        // through and extend the shin ahead of the next contact.
        const recovery = arcBetween(t,contact.duration+.046,.55,run ? .89 : .91);
        pitch = (run ? .99 : .85)*arcBetween(t,contact.duration-(run ? .135 : .09),.535,.867)
          - .095*arcBetween(t,.845,.935,1);
        rollShoe(foot,pitch);
        foot.y += clearance + (run ? .325 : .22)*recovery;
        foot.z += travel - .06 - .20*recovery
          - (run ? .027 : .042)*arcBetween(t,run ? .82 : .75,run ? .95 : .913,1);
      } else if (!rest) {
        if (strafe) foot.x += strafe*travel + s*.083;
        else foot.z += travel;
        foot.y += arc**2*(strafe ? .083 : .119);
        pitch = .24*arc**2;
      }
      // Intersect two spheres for a knee on the forward side of the shin.
      const thigh = offset('thigh'+k,'calf'+k), shin = offset('calf'+k,'foot'+k);
      const hip = offset('hips','thigh'+k).applyQuaternion(root).add(pelvis);
      const dir = foot.sub(hip), d = min(thigh.length()+shin.length()-.0001,dir.length());
      dir.normalize();
      const pole = V(0,0,1).addScaledVector(dir,-dir.z).normalize();
      const along = (d*d+thigh.lengthSq()-shin.lengthSq())/(2*d);
      const knee = dir.clone().multiplyScalar(along).addScaledVector(pole,sqrt(max(0,thigh.lengthSq()-along*along)));
      const upper = new Quaternion().setFromUnitVectors(thigh.normalize(),knee.clone().normalize());
      const lower = new Quaternion().setFromUnitVectors(shin.normalize(),dir.multiplyScalar(d).sub(knee).normalize());
      limb('thigh',root.clone().invert().multiply(upper));
      limb('calf',upper.clone().invert().multiply(lower));
      limb('foot',lower.invert().multiply(Q(pitch)));
      limb('toe',Q());
      const pump = rest ? .025*sin(clock) : jumping ? (leap ? s*.83 : -1.42)*float + .67*load :
        s*swing*(fast ? .95 : .42)*(back ? -1:1);
      const elbow = fast ? 1.35 : jumping ? .42+.68*float : .29;
      const armAngle = pump + elbow*.43;
      // Roll the sleeve down from its diagonal cutting pattern before swinging.
      const arm = Q(armAngle,0,s*.115).multiply(Q(0,0,-s*.753));
      limb('shoulder',Q(0,0,s*(rest ? .014*sin(clock) : .02*cos(beat))));
      limb('upperarm',rib.clone().invert().multiply(arm));
      const fore = Q(armAngle-elbow,0,s*.045).multiply(Q(.25,0,-s*.8));
      limb('forearm',arm.clone().invert().multiply(fore));
      limb('hand',Q(-.09+.15*pump,0,s*.11*(rest ? 1 : swing)));
      for (const [digit] of digits) {
        for (let i=1;i<=3;i++) {
          const curl = (fast ? .56 : .19) + .08*(rest ? .2*sin(clock) : s*swing);
          limb(digit+'_0'+i,Q(0,0,-s*curl*(digit==='thumb' ? .52 : 1)));
        }
      }
    }
  }
  return {name,times,tracks};
}

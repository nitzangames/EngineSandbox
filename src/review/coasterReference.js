// Unmodified crowdMaterial() from StarKnightt/rollercoaster, MIT.
// Commit adf94a55ec7a983572415a8bb2dea43feb0e847f. Review control only.
import * as THREE from 'three/webgpu';
import {Fn,vec2,vec3,float,attribute,positionGeometry,normalGeometry,positionPrevious,sin,cos,mix,step,fract,transformNormalToView,varying,abs,max,length,smoothstep,mx_noise_float} from 'three/tsl';
import {PART,JOINT} from '../vendor/rollercoaster/people/body.js';
import {g} from '../vendor/world-taste/globals.js';
const G={time:g(0)},tunnelAO=float(1);
const lin=(hex)=>{const c=new THREE.Color(hex);return vec3(c.r,c.g,c.b);};
export function createCoasterReferenceMaterial() {
  const material = new THREE.MeshStandardNodeMaterial();
  const partData = attribute('part', 'vec2');
  const part = partData.x, side = partData.y;
  const place = attribute('place', 'vec4');     // x, y, z, heading
  const anim = attribute('anim', 'vec4');       // phase, mode, scale, gait
  const style = attribute('style', 'vec4');     // sleeve end, trouser hem, pattern, seed
  const shirt = attribute('shirt', 'vec3'), pants = attribute('pants', 'vec3'), skin = attribute('skin', 'vec3'), hair = attribute('hair', 'vec3');
  const is = (id) => step(abs(part.sub(id)), 0.4);
  // the seed is a whole number, rounded again here: interpolation noise would otherwise speckle the dice
  const roll = (k) => fract(sin(style.w.add(0.5).floor().mul(k * 0.7131 + 0.117)).mul(4375.85));
  const between = (v, a, b) => step(a, v).mul(step(v, b));

  // ---------------------------------------------------------------- pose. modes: walk, stand, wave, cheer, sit
  const mode = anim.y;
  const walking = step(mode, 0.5);
  const standing = between(mode, 0.5, 1.5);
  const waving = between(mode, 1.5, 2.5);
  const cheering = between(mode, 2.5, 3.5);
  const sitting = step(3.5, mode);

  const rotX = (p, py, a) => {
    const y = p.y.sub(py), c = cos(a), s = sin(a);
    return vec3(p.x, y.mul(c).sub(p.z.mul(s)).add(py), y.mul(s).add(p.z.mul(c)));
  };
  const rotZ = (p, px, py, a) => {
    const x = p.x.sub(px), y = p.y.sub(py), c = cos(a), s = sin(a);
    return vec3(x.mul(c).sub(y.mul(s)).add(px), x.mul(s).add(y.mul(c)).add(py), p.z);
  };
  const rotY = (p, a) => {
    const c = cos(a), s = sin(a);
    return vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s)));
  };

  const posed = (base, isNormal) => {
    const p = base.toVar();
    const t = G.time.mul(anim.w).add(anim.x);
    const s = sin(t.mul(5.4)), c = cos(t.mul(5.4));
    const right = step(0, side);
    const at = (v) => (isNormal ? float(0) : float(v));
    const isUpperArm = is(PART.upper), isLowerArm = is(PART.fore).add(is(PART.hand)), isArm = isUpperArm.add(isLowerArm);
    const isShin = is(PART.shin).add(is(PART.shoe)), isLeg = is(PART.thigh).add(isShin);
    const isHead = is(PART.head).add(is(PART.hair)).add(is(PART.hat));
    const isUpper = is(PART.torso).add(is(PART.neck)).add(isHead).add(isArm).add(is(PART.bag));
    if (!isNormal) {
      // builds differ: broader or slighter bodies, and children have big heads for their size
      const width = roll(5).mul(0.2).add(0.91);
      p.assign(mix(vec3(p.x.mul(width), p.y, p.z.mul(width)), p, isHead));
      const child = step(anim.z, 0.82).mul(isHead);
      p.assign(mix(p, p.sub(vec3(0, JOINT.neck, 0)).mul(1.16).add(vec3(0, JOINT.neck, 0)), child));
    }

    // arms: [pitch forward, out from the body, elbow bend forward, forearm out (+) or across (-)]
    const idle = sin(t.mul(1.3)).mul(0.04);
    const r2 = roll(2);
    const poseA = between(r2, 0.34, 0.54).mul(right);          // phone
    const poseB = between(r2, 0.54, 0.7);                      // hands together in front
    const poseC = between(r2, 0.7, 0.82);                      // hands on hips
    const poseD = step(0.82, r2).mul(right);                   // holding a drink
    const wag = sin(t.mul(7.5));
    const both = step(r2, 0.45), filming = between(r2, 0.45, 0.72), fist = step(0.72, r2).mul(right);
    const uneven = side.mul(roll(4).sub(0.5)).mul(0.55).add(roll(3).sub(0.5).mul(0.5));

    const pitch = float(0.02).add(idle)
      .add(walking.mul(s.mul(side).mul(0.34)))
      .add(standing.mul(poseA.mul(0.28).add(poseB.mul(0.16)).sub(poseC.mul(0.22)).add(poseD.mul(0.1))))
      .add(cheering.mul(both.mul(0.15).add(filming.mul(1.65)).add(fist.mul(0.3))))
      .add(sitting.mul(0.3));
    const out = float(0.035)
      .add(standing.mul(poseC.mul(0.55).add(poseA.mul(0.03))))
      .add(waving.mul(right).mul(1.25))
      .add(cheering.mul(both.mul(uneven.add(2.2)).add(fist.mul(2.55))));
    const bend = float(0.17)
      .add(walking.mul(max(s.mul(side), 0).mul(0.32).add(0.12)))
      .add(standing.mul(poseA.mul(1.6).add(poseB.mul(0.95)).add(poseD.mul(1.35))))
      .add(cheering.mul(filming.mul(0.95)))
      .add(sitting.mul(0.95));
    const flare = float(0)
      .sub(standing.mul(poseA.mul(0.3).add(poseB.mul(0.45)).add(poseC.mul(1.3))))
      .add(waving.mul(right).mul(wag.mul(0.38).add(1.25)))
      .add(cheering.mul(both.mul(wag.mul(0.3).add(0.3)).add(fist.mul(wag.mul(0.2).add(0.25))).sub(filming.mul(0.34))))
      .sub(sitting.mul(0.2));
    p.assign(rotZ(p, isNormal ? float(0) : side.mul(JOINT.elbow[0]), at(JOINT.elbow[1]), flare.mul(side).mul(isLowerArm)));
    p.assign(rotX(p, at(JOINT.elbow[1]), bend.mul(isLowerArm)));
    p.assign(rotZ(p, isNormal ? float(0) : side.mul(JOINT.shoulder[0]), at(JOINT.shoulder[1]), out.mul(side).mul(isArm)));
    p.assign(rotX(p, at(JOINT.shoulder[1]), pitch.mul(isArm)));

    // legs: a stride with the knee folding on the way through, one leg relaxed when standing, or seated
    const relaxed = step(abs(side.sub(step(0.5, roll(1)).mul(2).sub(1))), 0.5);
    const hip = walking.mul(s.mul(side).mul(-0.43))
      .add(standing.add(waving).mul(relaxed).mul(0.09))
      .add(sitting.mul(1.48));
    const knee = walking.mul(max(c.mul(side).negate(), 0).mul(0.85).add(0.06))
      .add(standing.add(waving).mul(relaxed).mul(0.19))
      .add(sitting.mul(1.45));
    p.assign(rotX(p, at(JOINT.knee[1]), knee.mul(isShin).negate()));
    p.assign(rotX(p, at(JOINT.hip[1]), hip.mul(isLeg)));
    // a skirt folds forward over the lap
    const lap = is(PART.skirt).mul(sitting).mul(smoothstep(1.0, 0.8, positionGeometry.y));
    p.assign(rotX(p, at(JOINT.hip[1]), lap.mul(1.3)));

    // head: looking about, down at the phone, or up at the train
    const turn = standing.add(sitting).mul(roll(3).sub(0.5).mul(1.1).add(sin(t.mul(0.41)).mul(0.22)))
      .add(walking.add(waving).add(cheering).mul(sin(t.mul(0.9)).mul(0.12)));
    const tilt = cheering.mul(0.4).add(waving.mul(0.12)).sub(standing.mul(between(r2, 0.34, 0.54)).mul(0.34));
    const turned = rotY(p, turn);
    p.assign(mix(p, turned, isHead));
    p.assign(rotX(p, at(JOINT.neck), tilt.mul(isHead)));

    // the whole upper body leans
    const lean = walking.mul(0.06).add(sitting.mul(0.04)).sub(cheering.mul(0.05));
    p.assign(rotX(p, at(JOINT.hip[1]), lean.mul(isUpper).negate()));
    // heading
    return rotY(p, place.w);
  };

  material.positionNode = Fn(() => {
    const t = G.time.mul(anim.w).add(anim.x);
    const local = posed(positionGeometry, false).mul(anim.z);
    const bob = abs(sin(t.mul(5.4))).mul(0.028).mul(walking).add(max(sin(t.mul(6)), 0).mul(cheering).mul(0.05));
    const world = local.add(place.xyz).add(vec3(0, bob.sub(sitting.mul(0.4).mul(anim.z)), 0));
    positionPrevious.assign(world);
    return world;
  })();
  const n = varying(Fn(() => posed(normalGeometry, true))(), 'vCrowdNormal');
  material.normalNode = transformNormalToView(n).normalize();
  material.aoNode = tunnelAO;

  // ---------------------------------------------------------------- dressing
  const y = positionGeometry.y, x = positionGeometry.x, z = positionGeometry.z;
  const isTorso = is(PART.torso), isSkirt = is(PART.skirt);
  const dressOne = step(0.5, roll(6));         // for skirt wearers: a one-piece dress or a separate skirt
  const bareArm = is(PART.upper).add(is(PART.fore)).mul(step(y, style.x)).add(is(PART.hand));
  const bareLeg = is(PART.thigh).add(is(PART.shin)).mul(step(y, style.y));
  const neckline = isTorso.mul(step(1.452, y)).mul(step(z, 0)).mul(step(abs(x), 0.05));
  const skinMask = is(PART.head).add(is(PART.neck)).add(bareArm).add(bareLeg).add(neckline).min(1);
  const hairMask = is(PART.hair);

  material.colorNode = Fn(() => {
    const pg = positionGeometry;
    // the top, with a stripe, a colour block, a print or nothing
    const pattern = style.z;
    const accent = mix(lin(0xe4ded0), shirt.mul(0.35), step(0.5, roll(7)));
    const stripes = between(pattern, 0.5, 1.5).mul(step(0.62, fract(y.mul(24))));
    const block = between(pattern, 1.5, 2.5).mul(between(y, 1.24, 1.33));
    const print = step(2.5, pattern).mul(step(length(vec2(x, y.sub(1.26).mul(1.2))), 0.062)).mul(step(z, -0.05));
    const top = mix(shirt, accent, stripes.add(block).add(print.mul(0.85)).min(1)).toVar();
    const col = top.toVar();
    // belt line and trousers; a dress carries the top's colour down
    const below = isTorso.mul(step(y, 0.995)).add(is(PART.thigh)).add(is(PART.shin)).min(1);
    const hasSkirt = step(0.5, isSkirt);
    col.assign(mix(col, pants, below));
    col.assign(mix(col, mix(pants, shirt, dressOne), hasSkirt));
    col.assign(mix(col, lin(0x2a241f), isTorso.mul(between(y, 0.975, 0.995))));
    // folds and weave
    const folds = mx_noise_float(pg.mul(vec3(22, 52, 22)).add(style.w)).mul(0.13);
    const weave = mx_noise_float(pg.mul(150)).mul(0.06);
    col.mulAssign(float(1).add(folds).add(weave));
    // skin
    const warmth = mx_noise_float(pg.mul(46)).mul(0.07);
    const flesh = skin.mul(float(1).add(warmth)).add(vec3(0.015, 0, 0).mul(mx_noise_float(pg.mul(19)))).toVar();
    // a face: eyes, brows, lips
    const front = is(PART.head).mul(step(z, -0.055));
    const eye = step(length(vec2(abs(x).sub(0.028), y.sub(1.634).mul(1.8))), 0.0115).mul(front);
    const brow = between(y, 1.648, 1.657).mul(between(abs(x), 0.012, 0.047)).mul(front);
    const lips = between(y, 1.557, 1.57).mul(step(abs(x), 0.023)).mul(front);
    flesh.assign(mix(flesh, lin(0x2a1a14), eye.mul(0.82)));
    flesh.assign(mix(flesh, hair.mul(0.8), brow.mul(0.7)));
    flesh.assign(mix(flesh, flesh.mul(vec3(0.86, 0.56, 0.55)), lips));
    col.assign(mix(col, flesh, skinMask));
    // hair with strands
    const strands = mx_noise_float(pg.mul(vec3(190, 24, 190))).mul(0.34).add(mx_noise_float(pg.mul(46)).mul(0.2));
    col.assign(mix(col, hair.mul(float(1).add(strands)), hairMask));
    // shoes, cap and backpack
    const shoe = mix(mix(lin(0xd8d6d0), lin(0x232326), step(0.45, roll(8))), lin(0x7a5236), step(0.8, roll(8)));
    col.assign(mix(col, shoe.mul(mix(float(0.55), float(1), step(0.032, y))), is(PART.shoe)));
    col.assign(mix(col, mix(mix(lin(0xe8e4da), lin(0x24304a), step(0.4, roll(9))), lin(0xb33a34), step(0.75, roll(9))), is(PART.hat)));
    col.assign(mix(col, mix(lin(0x33363d), lin(0x5c6340), step(0.6, roll(10))), is(PART.bag)));
    // soft occlusion where a body shades itself
    const under = isTorso.mul(step(0.135, abs(x))).mul(between(y, 1.0, 1.37)).mul(0.22);
    const inside = is(PART.thigh).add(is(PART.shin)).mul(step(abs(x), 0.06)).mul(0.2);
    const chin = is(PART.neck).mul(0.28).add(is(PART.head).mul(step(y, 1.535)).mul(0.18));
    col.mulAssign(float(1).sub(under).sub(inside).sub(chin));
    return col;
  })();
  material.roughnessNode = mix(mix(float(0.92), float(0.56), skinMask), float(0.5), hairMask.add(is(PART.shoe)).min(1));
  // a little light bleeds back out of skin, so shaded faces stay warm
  material.emissiveNode = skin.mul(vec3(0.03, 0.012, 0.006)).mul(skinMask);
  return material;
}

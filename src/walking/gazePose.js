import * as THREE from 'three';
import { deckX, deckZ, groundAt } from './ground.js';
import { JUMP_FLIGHT, JUMP_LOAD } from './jump.js';
import { VAULT_END } from './vault.js';
import { DEEP, HARD, ROLL, SHOULDER, STUMBLE } from './traversal.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
// How far below level the face may go. A short hop asks for a glance, a real
// drop for all the neck has, and jumping up may lift it a little.
const GLANCE = .44, MOST = 1.13, UP = -.35;
// How far head and neck together may flex past the chest. Any further and the
// chin and mouth sink into a stand-up collar.
const CHIN = 40 * Math.PI / 180;
// Seconds before a foot leaves an edge that the eyes go over it.
const AHEAD = .22;
// The upper back's share of a small turn, the most it leans to make up what the
// neck may not, and the neck's part of what is left for neck and head.
const BACK = .15, LEAN = .48, NECK = .41;

// Critically damped, exact at any frame rate. `s[i]` is the value, `s[i+1]` its rate.
function spring(s, i, target, omega, dt) {
  const off = s[i] - target, step = (s[i + 1] + omega * off) * dt, decay = Math.exp(-omega * dt);
  s[i + 1] = (s[i + 1] - omega * step) * decay;
  s[i] = target + (off + step) * decay;
  return s[i];
}
// A limit with a rounded corner, so the head never stops dead against it.
function upTo(value, most) {
  const corner = Math.min(.1, most);
  return value <= most - corner ? value : corner ? most - corner * Math.exp((most - corner - value) / corner) : most;
}

// He looks at where he is going to land. The pose alone works out the spot, from
// the arc he is on and the surfaces under it, and turns the face to it: head
// first, then neck and upper back. A flight that ends on a hold is left alone.
export function createLandingGaze(spine, chest, neck, head, collars, tip) {
  // Weight on the head, weight on neck and back, pitch, yaw and footing.
  const s = new Float64Array(10);
  const HEAD = 0, BODY = 2, PITCH = 4, YAW = 6, FOOT = 8;
  const spot = { x: 0, y: 0, z: 0, time: 0, held: false };
  const eye = new THREE.Vector3(), face = new THREE.Vector3(), point = new THREE.Vector3();
  const right = new THREE.Vector3(), vertical = new THREE.Vector3(0, 1, 0);
  const turned = new THREE.Quaternion();
  // Every joint the look turns, as the pose left it and as it was shown.
  const joints = [spine, chest, neck, head, ...collars.filter(joint => joint !== chest)];
  const bare = joints.map(() => new THREE.Quaternion()), worn = joints.map(() => new THREE.Quaternion());
  let laid = false;
  // The flight in progress: take-off and highest foot height, and whether it was jumped.
  let from = 0, apex = 0, jumped = false, flying = false;
  // Seconds since the shoes came down from a flight he was watching, or -1.
  let down = -1, freed = -1, kept = 0, pitch = 0, yaw = 0;
  // The turn of neck and head last shown, and what a new move still owes of it.
  let bent = 0, owed = 0, lastVault = VAULT_END;

  // The first top under the arc from (x, y, z), written to `spot`. Tops above
  // `ceiling` are not floors for it, as with the deck he is running off.
  function fall(x, y, z, vx, vy, vz, g, surfaces, ceiling = Infinity) {
    let floor = surfaces.terrain?.(x, z) ?? 0;
    let time = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (y - floor)))) / g;
    if (surfaces.terrain) {
      floor = surfaces.terrain(x + vx * time, z + vz * time);
      time = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (y - floor)))) / g;
    }
    for (let i = 0; i < surfaces.length; i++) {
      const p = surfaces[i], top = p.frontY, fallen = vy * vy + 2 * g * (y - top);
      if (fallen < 0 || top <= floor || top > ceiling) continue;
      const t = (vy + Math.sqrt(fallen)) / g;
      if (t < 0 || t > time) continue;
      const across = x + vx * t, along = z + vz * t;
      const u = deckX(p, across, along), v = deckZ(p, across, along);
      if (Math.abs(u - p.x) > p.w / 2 + .12 || v < p.back - .12 || v > p.front + .12) continue;
      time = t; floor = top;
    }
    spot.time = time; spot.y = floor;
    spot.x = x + vx * time; spot.z = z + vz * time;
  }

  // Whether the arc runs into a face he can take hold of before it comes down.
  function faces(list, x, y, z, vx, vy, vz, g) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.orientation || p.kind === 'tread' || p.kind === 'ramp') continue;
      // When the path crosses into the footprint from outside it.
      let enter = 0, leave = spot.time, outside = false;
      for (let axis = 0; axis < 2 && leave > 0; axis++) {
        const at = axis ? z : x, v = axis ? vz : vx;
        const low = axis ? p.back : p.x - p.w / 2, high = axis ? p.front : p.x + p.w / 2;
        if (at < low || at > high) {
          outside = true;
          if (at < low ? v < 1e-4 : v > -1e-4) leave = -1;
        }
        if (Math.abs(v) < 1e-4) continue;
        // His hands and knees meet a face a body's reach before his root does.
        const a = (low - .35 - at) / v, b = (high + .35 - at) / v;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
      if (!(outside && enter < leave)) continue;
      // However far up the top is, the flight ends on that face, not below it.
      if (p.frontY - (y + vy * enter - .5 * g * enter * enter) > .15) return true;
    }
    return false;
  }

  // Bars are not floors, so the app lists them apart.
  function bar(bars, x, y, z, vx, vy, vz, g) {
    if (!bars || Math.abs(vz) < 1.5) return false;
    for (let i = 0; i < bars.length; i++) {
      const p = bars[i], t = (p.z - z) / vz;
      if (!(t > 0 && t < spot.time) || Math.abs(x - p.x) > p.w / 2 - .42) continue;
      const rise = p.y + p.h / 2 - (y + vy * t - .5 * g * t * t);
      if (rise > .9 && rise < 2.35) return true;
    }
    return false;
  }

  // The mill's rope, beam and wheel are grips that move, each across the channel.
  function grips(tide, x, z, vz) {
    if (!tide || Math.abs(vz) < .65) return false;
    const { rope, beam, wheel } = tide;
    for (let i = 0; i < 3; i++) {
      const p = i === 0 ? rope : i === 1 ? beam : wheel, t = (p.z - z) / vz;
      if (t > 0 && t < spot.time && Math.abs(x - p.x) < (i === 2 ? 1.3 : .9)) return true;
    }
    return false;
  }

  function held(x, y, z, vx, vy, vz, g, surfaces) {
    return faces(surfaces, x, y, z, vx, vy, vz, g) ||
      !!surfaces.faces && faces(surfaces.faces, x, y, z, vx, vy, vz, g) ||
      !!surfaces.climbs && faces(surfaces.climbs, x, y, z, vx, vy, vz, g) ||
      bar(surfaces.bars, x, y, z, vx, vy, vz, g) || grips(surfaces.tide, x, z, vz);
  }

  // A drop just ahead of grounded feet: the arc a jump is loading for, or
  // the walk off an edge. Returns the height of the fall, or 0.
  function edge(w, surfaces) {
    if (w.jumpTime < JUMP_LOAD) {
      const wait = JUMP_LOAD - w.jumpTime, x = w.x + w.vx * wait, z = w.z + w.vz * wait;
      const vy = .5 * w.gravity * JUMP_FLIGHT;
      fall(x, w.groundY, z, w.vx, vy, w.vz, w.gravity, surfaces);
      if (w.groundY - spot.y < .8 || held(x, w.groundY, z, w.vx, vy, w.vz, w.gravity, surfaces)) return 0;
      return w.groundY - spot.y;
    }
    if (w.speed < .8 || w.balance || w.narrow || w.crouch) return 0;
    const x = w.x + w.vx * AHEAD, z = w.z + w.vz * AHEAD;
    // Over a gap with a wall standing beside it, the eyes stay with the wall.
    for (let i = 0; i < surfaces.length; i++) {
      const p = surfaces[i];
      if (p.frontY > w.groundY + 1 && Math.abs(x - p.x) < p.w / 2 + 1 && z > p.back - 1 && z < p.front + 1) return 0;
    }
    const below = groundAt(x, z, surfaces, false, .09, w.groundY + .25);
    if (w.groundY - below < .8) return 0;
    // With a hold across the gap, a jump from here is for the hold.
    const vy = .5 * w.gravity * JUMP_FLIGHT;
    fall(x, w.groundY, z, w.vx, vy, w.vz, w.gravity, surfaces, w.groundY - .2);
    if (held(x, w.groundY, z, w.vx, vy, w.vz, w.gravity, surfaces)) return 0;
    fall(x, w.groundY, z, w.vx, 0, w.vz, w.gravity, surfaces, w.groundY - .2);
    return w.groundY - spot.y;
  }

  // Take the last frame's look off again. Blends start from the joints as they
  // were last shown, and would carry the look under the one laid over them.
  function lift() {
    if (laid) for (let i = 0; i < joints.length; i++)
      if (joints[i].quaternion.equals(worn[i])) joints[i].quaternion.copy(bare[i]);
    laid = false;
  }

  // Lay the look over the finished pose. `aiming` is how far the eyes belong to
  // a sight, and `laden` keeps the back still under carried gear.
  function apply(w, surfaces, dt, aiming, laden) {
    const airborne = w.y > 1e-3 && !w.action && w.vaultTime >= VAULT_END && !w.slide && !w.diving;
    const free = !w.action && w.vaultTime >= VAULT_END && !w.slide && !w.diving;
    let want = 0, most = MOST, fast = false, aimed = false;
    if (airborne) {
      const feet = w.groundY + w.y;
      if (!flying) {
        flying = true;
        from = apex = feet;
        jumped = false;
      }
      jumped ||= w.verticalVelocity > .8;
      apex = Math.max(apex, feet);
      down = freed = -1;
      // The tick the shoes leave can still carry no lift.
      const vy = w.jumpTime < JUMP_LOAD + .02 && w.verticalVelocity <= 0 ?
        .5 * w.gravity * JUMP_FLIGHT : w.verticalVelocity;
      fall(w.x, feet, w.z, w.vx, vy, w.vz, w.gravity, surfaces);
      const height = apex - spot.y, rise = spot.y - from;
      if (!w.barReach && !held(w.x, feet, w.z, w.vx, vy, w.vz, w.gravity, surfaces)) {
        // Level going up, then down to the spot. Over a real drop, or up to a
        // higher top, the eyes go to it from the start.
        const open = Math.max(1 - smoothstep(vy, -.2, 1.4),
          smoothstep(from - spot.y, .8, 1.5), smoothstep(rise, .2, .6));
        want = open * (jumped ? smoothstep(height, .12, .35) : smoothstep(height, .3, .9));
        // The spot under the last few centimetres would only swing the head.
        aimed = spot.time > .12 || s[HEAD] < .05;
      }
      most = lerp(GLANCE, MOST, smoothstep(height, .5, 1.5));
      kept = want;
    } else {
      if (flying) {
        flying = false;
        if (free && kept > 0) down = 0;
      }
      if (!free) down = -1;
      // Over a flight's landing the eyes stay on the floor through the fold,
      // and lift once hips and chest are most of the way up.
      if (down >= 0) {
        down += dt;
        const heavy = w.impact === HARD || w.impact === DEEP || w.impact === STUMBLE;
        const rolling = w.impact === ROLL || w.impact === SHOULDER;
        if (freed < 0 && (rolling || (heavy ? w.impactTime > .76 * w.impactDuration : down > .1))) freed = 0;
        else if (freed >= 0) freed += dt;
        want = freed < 0 ? kept : 0;
        fast = rolling;
        if (down > .1 && w.jumpTime < JUMP_LOAD) down = -1;
        else if (freed > 1) down = -1;
      }
      if (free && down < 0) {
        const height = edge(w, surfaces);
        if (height) {
          want = smoothstep(height, .8, 1.2);
          most = lerp(GLANCE, MOST, smoothstep(height, .5, 1.5));
          aimed = true;
        }
      }
    }
    // Every vault lands level or higher, so none of them is a drop to look down.
    want *= 1 - clamp(aiming, 0, 1);

    // The head goes first and comes back last. A roll tucks its own chin.
    const began = w.vaultTime < lastVault;
    lastVault = w.vaultTime;
    const weight = spring(s, HEAD, want, fast ? 18 : freed >= 0 ? 9 : 15, dt);
    const body = spring(s, BODY, want, fast ? 18 : 10, dt);
    const footing = spring(s, FOOT, airborne ? 0 : 1, 18, dt);
    // Nothing on the body is read until there is a look to lay over it.
    if (!want && weight < 1e-4 && body < 1e-4) {
      bent = owed = 0;
      return;
    }
    head.getWorldPosition(eye);
    eye.y += .05;
    if (aimed) {
      const dx = spot.x - eye.x, dz = spot.z - eye.z, far = Math.hypot(dx, dz);
      pitch = clamp(Math.atan2(eye.y - spot.y, Math.max(far, .01)), UP, most);
      const bearing = Math.atan2(dx, dz) - w.yaw;
      const aside = Math.atan2(Math.sin(bearing), Math.cos(bearing));
      // Only a spot ahead and off to one side turns the head.
      yaw = clamp(aside, -.45, .45) * smoothstep(far, .6, 1.4) * (1 - smoothstep(Math.abs(aside), 1.2, 2));
    }
    if (weight < .02 && Math.abs(s[HEAD + 1]) < .5) {
      s[PITCH] = pitch; s[YAW] = yaw; s[PITCH + 1] = s[YAW + 1] = 0;
    } else {
      spring(s, PITCH, pitch, 12, dt);
      spring(s, YAW, yaw, 12, dt);
    }

    const forwardX = Math.sin(w.yaw), forwardZ = Math.cos(w.yaw);
    right.set(forwardZ, 0, -forwardX);
    const nod = bone => {
      face.set(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(turned));
      return Math.atan2(-face.y, face.x * forwardX + face.z * forwardZ);
    };
    const now = nod(head), trunk = nod(chest);
    // What is still to turn. A face already past it, folded over a landing,
    // is left where it is.
    let turn = s[PITCH] - now;
    // A roll sweeps the head past the look, so it joins that over more frames.
    const corner = fast ? .25 : .05;
    const past = .5 * (turn + Math.sqrt(turn * turn + corner * corner));
    turn += (past - turn) * clamp(footing, 0, 1);
    // Upside down in a roll, there is no way left to look.
    turn = clamp(turn, -1.3, 1.3) * (1 - smoothstep(Math.abs(now), 1.6, 2.2));
    const total = turn * weight;
    const chin = now - trunk;
    const room = Math.max(0, CHIN - Math.atan2(Math.sin(chin), Math.cos(chin)));
    // The back gives a little, and leans for whatever the chin may not do. It
    // goes still again as the shoes and palms take the floor.
    const short = turn - room, share = turn * BACK;
    const needed = .5 * (share + short + Math.hypot(short - share, clamp(turn, 0, .06)));
    const lean = laden ? 0 : upTo(needed, LEAN) * body * (1 - clamp(footing, 0, 1));
    // A vault out of a landing swings the chest up in one frame. The face stays
    // where it was and eases to what the chin now allows.
    const allowed = upTo(total - lean, room);
    owed = began ? clamp(bent - allowed, 0, .6) : owed * Math.exp(-12 * dt);
    const above = bent = allowed + owed;
    // Folded over his hands with the neck arched back, the head alone looks
    // down. Bending the neck there would hold the head still over a rising chest.
    const arched = 1 - smoothstep(chin + above, -.6, -.1);
    const throat = above * NECK * (1 - arched) * Math.min(1, body / Math.max(1e-6, weight));
    for (let i = 0; i < joints.length; i++) bare[i].copy(joints[i].quaternion);
    if (lean) {
      tip(spine, right, .45 * lean);
      tip(chest, right, .55 * lean);
      // The arms keep the way they were held.
      for (let i = 0; i < collars.length; i++) if (collars[i] !== chest) tip(collars[i], right, -lean);
    }
    tip(neck, right, throat);
    tip(head, right, above - throat);
    const aside = s[YAW] * weight;
    tip(neck, vertical, .45 * aside);
    tip(head, vertical, .55 * aside);
    for (let i = 0; i < joints.length; i++) worn[i].copy(joints[i].quaternion);
    laid = true;
  }

  return {
    apply, lift,
    // The head's weight and the trunk's, for tests.
    weights: s,
    reset() {
      s.fill(0);
      flying = jumped = laid = false;
      down = freed = -1;
      from = apex = kept = pitch = yaw = bent = owed = 0;
      lastVault = VAULT_END;
    }
  };
}

import * as THREE from 'three';
import { connectGamepad, gamepadCue, Pad } from '../gamepad.js';
import { createCrouchControl } from '../walking/crouch.js';
import { createWalker, interpolateWalker, onBalanceBeam, slideReady, STEP, RUN_SPEED, JOG_SPEED } from '../walking/controller.js';
import { installRunnerPicker, showLoadError } from '../walking/runnerPicker.js';
import { loadWalkerCast, runnerSwitcher } from '../walking/actor.js';
import { HANG, LEDGE_JUMP, LOWER as LOWERING, WALL, UP, ROLL, SHOULDER, SWING, TRAVERSAL_VERSION, onUpswing } from '../walking/traversal.js';
import { VAULT_END } from '../walking/vault.js';
import { viewDistance, crouchBlend } from '../walking/course.js';
import { makeRoute, moveNames, cues, FINISH, SLIDE, GAP, POLE, RAIL, RISE, DROP, WALL as WALL_LEG, swingIndex, swingLine, isWallPanel, wallCue } from './layout.js';
import { wallSteering, wallLook } from '../walking/wallTurn.js';
import { frameWalls } from './wallPaint.js';
import { createFollow } from '../walking/follow.js';
import {
  startTrial,
  stepTrial,
  playFrame,
  tape,
  formatTime,
  LIMIT,
  LIVE,
  READY,
  FINISHED,
  CAUGHT,
  FORWARD,
  BACK,
  LEFT,
  RIGHT,
  FAST,
  SLOW,
  JUMP,
  JUMP_HELD,
  VAULT,
  ADVENTURE,
  stickBits,
  CROUCH,
  CROUCH_JUMP,
  LOWER,
  RETRY
} from './race.js';
import { readRecord, saveRecord } from './records.js';
import { createEffects } from './sound.js';
import { createWorld } from './world.js';

const el = (s) => document.getElementById(s);
const canvas = el('run');
const query = new URLSearchParams(location.search);
const seed = (Number(query.get('seed')) >>> 0) % 1000000,
  chase = query.get('mode') === 'chase';
// The longer crossing changes the clock and every subsequent checkpoint.
// Keep the original course, records and inputs available at ?classic=1.
const classic = query.get('classic') === '1';
const walls = !classic && query.get('walls') === '1';
const requestedVersion = Number(query.get('v'));
const priorVersion = Number.isInteger(requestedVersion) && requestedVersion >= 7 && requestedVersion < TRAVERSAL_VERSION;
const route = makeRoute(seed, classic ? 5 : priorVersion ? requestedVersion : undefined, walls);
const wallLeg = route.legs.find(l => l.type === WALL_LEG);
const dropLip = route.legs.find((l) => l.type === DROP).lip;
const coarse = matchMedia('(pointer:coarse)');
const recordPrefix = classic ? 'breakwater.1.' : walls
  ? 'breakwater.walls.' + (route.version - 6) + '.'
  : 'breakwater.' + (route.version - 5) + '.';
const storageKey = recordPrefix + seed + (chase ? '.pursuit' : '.trial');
const courseName = seed ? 'Run ' + String(seed).padStart(4, '0') : 'Main course';
const label = (id, value) => {
  const n = el(id);
  if (n.textContent !== value) n.textContent = value;
};

async function start() {
  const tracking = createFollow();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(48, 1, 0.055, 620);
  const updateWorld = createWorld(scene, route);
  const picker = installRunnerPicker(query);
  const [actor, ghost] = await loadWalkerCast(2, { runner: picker.runner });
  scene.add(actor.model);
  const ghostMaterial = new THREE.MeshLambertMaterial({
    color: 0x007597,
    emissive: 0x01364e,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });
  ghostMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      outgoingLight += vec3(.25, 1.6, 1.8) * rim*rim;
      #include <opaque_fragment>`
    );
  };
  ghost.model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = ghostMaterial;
      o.castShadow = false;
    }
  });
  ghost.model.visible = false;
  scene.add(ghost.model);
  picker.connect(runnerSwitcher([actor.model, ghost.model]), () => menu(false));
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let a = startTrial(route, chase),
    rival = startTrial(route, chase),
    best = readRecord(storageKey);
  const log = tape(route.version),
    previous = { ...a.walker },
    display = createWalker(),
    ghostPrev = { ...rival.walker },
    ghostPose = createWalker();
  let paused = false,
    replay = false,
    showGhost = true,
    turned = false,
    changed = true;
  let heading = 0,
    pitch = 0.32,
    orbit = 0,
    cameraYaw = 0,
    boom = 4.3,
    distance = 4.3,
    orbiting = false,
    descent = 0;
  let held = 0,
    taps = 0,
    touch = 0,
    stick = 0,
    stickDown = 0,
    stickSide = 0,
    pointer = -1,
    lastX = 0,
    lastY = 0;
  const keyMap = {
    KeyW: FORWARD,
    ArrowUp: FORWARD,
    KeyS: BACK,
    ArrowDown: BACK,
    KeyA: LEFT,
    ArrowLeft: LEFT,
    KeyD: RIGHT,
    ArrowRight: RIGHT,
    ShiftLeft: FAST,
    ShiftRight: FAST,
    AltLeft: SLOW,
    AltRight: SLOW,
    KeyC: CROUCH,
    KeyF: LOWER,
    Space: JUMP,
    KeyR: RETRY
  };
  const nub = el('pad').firstElementChild;
  const actionKeys = RETRY | JUMP | LOWER | CROUCH;
  const crouch = createCrouchControl();
  const gamepad = connectGamepad(labels => {
    changed = true;
    el('controls').querySelector('kbd').textContent = labels?.menu ?? 'H';
    el('retry').querySelector('kbd').textContent = labels?.retry ?? 'R';
    label('again', labels ? 'Run again' : 'Run again  ↵');
    if (labels && (paused || a.status > LIVE)) el(paused ? 'resume' : 'again').focus();
  });
  const controller = gamepad.input, padCue = gamepadCue(controller);
  let padOrbit = false, strafeKey = false, strafeTouch = false;
  function release() {
    held = taps = touch = stick = stickDown = stickSide = 0;
    controller.consume();
    controller.stopSprint();
    strafeKey = false;
    padOrbit = false;
    orbit = 0;
    orbiting = false;
    pointer = -1;
    nub.style.transform = '';
    el('sprint').setAttribute('aria-pressed', 'false');
    crouch.reset();
    el('crouch').ariaPressed = 'false';
  }
  function resetCamera() {
    heading = cameraYaw = orbit = 0;
    pitch = 0.32;
    descent = 0;
    boom = distance;
    tracking.reset();
    Object.assign(previous, a.walker);
    actor.releaseContacts();
  }
  function reset() {
    release();
    replay = false;
    el('touch').hidden = el('retry').hidden = false;
    a = startTrial(route, chase);
    rival = startTrial(route, chase);
    Object.assign(ghostPrev, rival.walker);
    ghost.releaseContacts();
    log.length = 0;
    resetCamera();
    changed = true;
    paused = false;
    el('menu').hidden = el('result').hidden = true;
    el('controls').setAttribute('aria-expanded', 'false');
    canvas.focus();
  }
  function watch() {
    if (!best.tape.length) return;
    reset();
    replay = true;
    el('touch').hidden = el('retry').hidden = true;
  }
  function menu(value) {
    release();
    controller.dismiss();
    paused = value;
    el('menu').hidden = !paused;
    el('result').hidden = paused || a.status <= LIVE;
    el('controls').setAttribute('aria-expanded', String(paused));
    if (!paused) canvas.focus();
    else if (controller.active) el('resume').focus();
  }
  function go(newSeed, withDrone) {
    const url = new URL(location.href);
    if (newSeed) url.searchParams.set('seed', String(newSeed));
    else url.searchParams.delete('seed');
    if (withDrone) url.searchParams.set('mode', 'chase');
    else url.searchParams.delete('mode');
    location.href = url.href;
  }
  function shuffle() {
    go(((Math.floor(Math.random() * 999998) + 1 + seed) % 999999) + 1, chase);
  }
  let effects,
    sound = false;
  el('sound').onclick = () => {
    effects ??= createEffects();
    sound = !sound;
    effects.enable(sound);
    label('sound', sound ? 'Sound on' : 'Sound off');
  };
  el('watch').onclick = el('replay').onclick = watch;
  el('mode').onclick = () => go(seed, !chase);
  el('pad-mode').onclick = el('mode').onclick;
  label('pad-mode', chase ? 'Time trial' : 'Drone chase');
  el('controls').onclick = () => menu(!paused);
  el('shuffle').onclick = el('new-route').onclick = shuffle;
  el('ghost').onclick = () => {
    showGhost = !showGhost;
    label('ghost', showGhost ? 'Ghost on' : 'Ghost off');
  };
  el('resume').onclick = () => menu(false);
  el('restart').onclick = el('again').onclick = reset;
  el('retry').onclick = () => {
    if (a.status === LIVE) taps |= RETRY;
    else reset();
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ControlLeft' && !paused && !e.metaKey && !e.repeat) taps |= CROUCH;
    if (e.ctrlKey || e.metaKey || (e.code === 'Enter' && e.target === el('character'))) return;
    if (e.code === 'KeyH' || e.code === 'Escape') {
      if (!e.repeat) menu(!paused);
      return;
    }
    if (e.code === 'Enter' && !e.repeat) {
      if (paused) menu(false);
      else reset();
      e.preventDefault();
      return;
    }
    if (paused) return;
    if (e.code === 'KeyQ') { strafeKey = true; return; }
    const k = keyMap[e.code];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    if (k === RETRY && (a.status > LIVE || replay)) {
      reset();
      return;
    }
    if (!(k & actionKeys)) held |= k;
    if (k === JUMP) held |= JUMP_HELD;
    if (k & actionKeys || (k === BACK && a.walker.action === HANG)) taps |= k;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyQ') strafeKey = false;
    held &= ~keyMap[e.code];
    if (e.code === 'Space') held &= ~JUMP_HELD;
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && a.status === LIVE) menu(true);
  });
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (paused || pointer !== -1) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    orbiting = replay || e.button === 2;
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId !== pointer) return;
    const delta = (lastX - e.clientX) * 0.007;
    if (orbiting) orbit += delta;
    else {
      heading += delta;
      turned = true;
    }
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.004, 0.04, 0.96);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  canvas.onlostpointercapture = (e) => {
    if (e.pointerId === pointer) {
      pointer = -1;
      orbiting = false;
      orbit = 0;
    }
  };
  canvas.onwheel = (e) => {
    distance = THREE.MathUtils.clamp(distance * Math.exp(e.deltaY * 0.001), 2.7, 6.4);
  };
  const pad = el('pad');
  function moveStick(e) {
    const box = pad.getBoundingClientRect(),
      x = e.clientX - box.x - box.width / 2,
      y = e.clientY - box.y - box.height / 2;
    const len = Math.max(30, Math.hypot(x, y));
    stickDown = Math.min(1, y / 30);
    stickSide = x / len;
    stick = (x / len > 0.4 ? RIGHT : x / len < -0.4 ? LEFT : 0) | (y / len > 0.4 ? BACK : y / len < -0.4 ? FORWARD : 0);
    nub.style.transform = 'translate(' + (28 * x) / len + 'px,' + (28 * y) / len + 'px)';
  }
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    moveStick(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) moveStick(e);
  };
  pad.onlostpointercapture = () => {
    stick = stickDown = stickSide = 0;
    nub.style.transform = '';
  };
  el('strafe').onpointerdown = () => {
    strafeTouch = !strafeTouch;
    el('strafe').setAttribute('aria-pressed', String(strafeTouch));
  };
  el('sprint').onpointerdown = () => {
    touch ^= FAST;
    el('sprint').setAttribute('aria-pressed', String(!!(touch & FAST)));
  };
  el('jump').onpointerdown = (e) => {
    el('jump').setPointerCapture(e.pointerId);
    touch |= JUMP_HELD;
    taps |= JUMP;
  };
  el('jump').onlostpointercapture = () => { touch &= ~JUMP_HELD; };
  el('lower').onpointerdown = () => {
    taps |= LOWER;
  };
  el('crouch').onpointerdown = () => { taps |= CROUCH; };

  function pollController(dt) {
    gamepad.poll();
    if (picker.dialog.open) { picker.navigate(controller); return; }
    const press = controller.pressed;
    if (press & Pad.menu) { menu(!paused); return; }
    if (paused || a.status > LIVE) {
      controller.consume();
      if (!press) return;
      if (press & Pad.retry) { reset(); return; }
      if (paused && press & Pad.lower) { menu(false); return; }
      const panel = el(paused ? 'menu' : 'result');
      const controls = Array.from(panel.querySelectorAll('button:not([hidden]),a[href]'));
      const current = document.activeElement;
      if (press & Pad.jump) {
        controller.dismiss();
        (controls.includes(current) ? current : el(paused ? 'resume' : 'again')).click();
      } else if (press & (Pad.up | Pad.down | Pad.left | Pad.right)) {
        const delta = press & (Pad.up | Pad.left) ? -1 : 1;
        controls[(controls.indexOf(current) + delta + controls.length) % controls.length].focus();
      }
      return;
    }
    if (press & Pad.retry && (a.status !== LIVE || replay)) { reset(); return; }
    if (press & Pad.right) {
      pitch = .32; distance = 4.3; orbit = 0;
      if (!replay) heading = a.walker.yaw - Math.PI;
    }
    const free = !!(controller.held & Pad.orbit);
    if (padOrbit && !free && !orbiting) orbit = 0;
    padOrbit = free;
    const delta = controller.yawRate * dt;
    if (replay || padOrbit || orbiting) orbit += delta;
    else if (delta) { heading += delta; turned = true; }
    pitch = THREE.MathUtils.clamp(pitch + controller.pitchRate * dt, .04, .96);
  }

  function liveKeys() {
    const buttons = controller.held, pressed = controller.consume(STEP);
    let mask = held | stick | touch | taps | stickBits(controller.x, controller.forward);
    if (!strafeKey && !strafeTouch && !(buttons & Pad.strafe)) mask |= ADVENTURE;
    if (controller.sprinting && (controller.x || controller.forward)) mask |= FAST;
    if (buttons & Pad.jump) mask |= JUMP_HELD;
    if (pressed & Pad.jump) mask |= JUMP;
    if (a.walker.stepVaultReady && pressed & Pad.jump) mask |= VAULT;
    if (pressed & (Pad.lower | Pad.interact)) mask |= LOWER;
    if (pressed & Pad.retry) mask |= RETRY;
    const tap = !!(mask & CROUCH || pressed & Pad.crouch);
    const sprint = !!(mask & FAST || controller.sprinting) && !(mask & SLOW);
    const keys = held | taps;
    const digital = keys & (FORWARD | BACK | LEFT | RIGHT);
    const down = digital ? Number(!!(keys & BACK) && !(keys & FORWARD)) : stick ? stickDown : controller.rawY;
    const side = digital ? Number(!!(keys & (LEFT | RIGHT))) : stick ? stickSide : controller.rawX;
    if (crouch.update(a.walker, tap, sprint, !!(mask & JUMP), down, side)) mask |= CROUCH;
    else mask &= ~CROUCH;
    if ((mask & JUMP) && a.walker.crouch && !a.walker.slide) mask |= CROUCH_JUMP;
    return mask;
  }

  label('mode', chase ? 'Chase ⇄' : 'Time trial ⇄');
  label('route', courseName);
  el('loading').hidden = true;
  el('pursuit').hidden = !chase;
  const markers = route.legs.map(() => el('track').appendChild(document.createElement('i')));
  let lastTick = -1,
    lastLeg = -1;
  function finish() {
    const won = a.status === FINISHED,
      scoreTime = a.time + a.penalty;
    let message = won ? (chase ? 'Drone evaded' : 'Course complete') : 'Drone caught you';
    const flow = Math.max(a.score, best.flow);
    const newBest = won && (!best.time || scoreTime < best.time);
    if (!replay && won && (newBest || flow > best.flow)) {
      const next = newBest ? log : best.tape;
      if (newBest && a.time > LIMIT) next.length = 0;
      const saved = saveRecord(storageKey, newBest ? scoreTime : best.time, flow, next);
      if (saved) best = readRecord(storageKey);
      if (newBest) message = saved ? 'Personal best' : 'Finished · storage unavailable';
    }
    label('finish-label', replay ? 'Best run replay' : message);
    label('finish-time', formatTime(scoreTime));
    label(
      'summary',
      a.tokens +
        ' / 8 rings · ' +
        a.score +
        ' flow · ' +
        a.resets +
        (a.resets === 1 ? ' retry' : ' retries') +
        (a.penalty ? ' (+' + a.penalty / 60 + 's)' : '')
    );
    label('flow-best', best.flow ? 'Best flow  ' + best.flow : '');
    el('result').hidden = false;
    release();
    if (controller.active) el('again').focus();
  }
  function hud() {
    if (!changed && lastTick === a.time) return;
    const w = a.walker,
      l = route.legs[a.checkpoint];
    lastTick = a.time;
    if (coarse.matches) {
      const drop = w.action === HANG || w.action === SWING || w.action === WALL;
      label('crouch', drop ? 'Drop' : w.slide || slideReady(w) ? 'Slide' : 'Crouch');
    }
    label('timer', formatTime(a.time + a.penalty));
    if (changed || a.status > LIVE) el('watch').hidden = el('replay').hidden = !best.tape.length;
    label(
      'best',
      replay ? 'Replay' : best.time ? 'Best ' + formatTime(best.time) : chase ? 'Outrun the drone' : 'Time trial'
    );
    el('next').hidden = a.status > LIVE;
    el('score').hidden = false;
    if (changed || lastLeg !== a.checkpoint) {
      for (let i = 0; i < markers.length; i++)
        markers[i].className = i < a.checkpoint ? 'done' : i === a.checkpoint ? 'current' : '';
      lastLeg = a.checkpoint;
    }
    label('tokens', a.tokens + ' / 8');
    label('flow', String(a.score));
    label('combo', a.combo > 1 ? '×' + a.combo : '');
    if (chase) label('lead', Math.max(0, -w.z - a.drone).toFixed(1) + ' m');
    const remaining = l.lip + w.z;
    label(
      'stage',
      String(a.checkpoint + 1).padStart(2, '0') +
        ' / 09   ' +
        moveNames[l.type] +
        (remaining >= 0.1 ? '   ' + remaining.toFixed(1) + ' m' : '')
    );
    let cue = cueFor(l, remaining);
    if (walls && l.type === WALL_LEG) {
      const last = route.surfaces[w.wallId];
      cue = 'Space on walls 1 and 2';
      if (w.wallKick > 0) cue = w.nx > 0 ? 'Next wall · Left' : 'Next wall · Right';
      else if (isWallPanel(last) && last.panel === 2) cue = 'Keep moving';
    }
    if (a.status === READY) cue = coarse.matches ? 'Tap Run and push the stick' : 'W + Shift to start';
    else if (w.action === LEDGE_JUMP) cue = 'Hold Space to climb · Release to hang';
    else if (w.action === HANG) cue = route.version >= 19 ? 'A / D shimmy · Jump sideways or back · Space climb · S or C drop' :
      'A / D to shimmy · Space to climb · C to drop';
    else if (w.action === UP) cue = 'Keep moving to climb over';
    else if (w.action === SWING) {
      const bar = classic ? '' : swingIndex(w.poleZ, l.lip) + '/' + swingLine.count + '   ·   ';
      cue = bar + (onUpswing(w) ? 'Space to release' : coarse.matches ? 'Stick ↕ to swing' : 'W / S to swing');
    }
    else if (w.barFlight) cue = 'Keep moving';
    else if (w.action === WALL) {
      const face = route.surfaces[w.face];
      cue = isWallPanel(face) ? wallCue(face.panel, coarse.matches && !controller.active) : 'Keep moving · Space to kick off';
    }
    else if (w.vaultTime < VAULT_END) cue = 'Keep moving';
    else if (w.impact === ROLL || w.impact === SHOULDER) cue = 'Roll through';
    else if (w.slide) cue = 'Stay low';
    else if (onBalanceBeam(w, route.surfaces)) cue = route.version >= 9 ?
      (coarse.matches ? 'Hold sideways to step off' : 'Shift faster · Hold A or D alone to step off') :
      (coarse.matches ? 'Run to balance faster' : 'Shift faster · Alt slower');
    if (coarse.matches && !controller.active) {
      if (w.action === HANG) cue = 'Stick sideways to shimmy · Jump to climb · Fully down to drop';
      else
        cue = cue
          .replace('Space   ·   Jump', 'Jump')
          .replace('Space', 'Jump')
          .replace('C   ·   Slide', 'Slide')
          .replace('C at', 'Slide at');
    }
    if (replay) cue = 'Replay · Drag to orbit';
    if (controller.active && a.status === READY && !replay) cue = 'Left stick to start  ·  Shift to sprint';
    label('cue', padCue(cue));
    const fresh = a.time - a.eventAt < 57 && a.event !== 2 && a.status === LIVE;
    el('medal').hidden = !fresh;
    if (fresh)
      label(
        'medal',
        a.event < 0
          ? 'Checkpoint  +2s'
          : a.event === 1
            ? 'Ring +' + a.combo * 100
            : 'Split  ' + formatTime(a.split[a.checkpoint - 1])
      );
    changed = false;
  }
  function cueFor(l, remaining) {
    if (remaining < 0 && l.type !== FINISH) return 'Keep moving';
    if (l.type === RISE && remaining < 1.3 && a.walker.speed < 0.2) return coarse.matches ? 'Push forward and tap Jump' : 'Hold W and tap Space';
    if (Math.abs(a.walker.x) > 2.84 && l.next > l.lip && l.type !== SLIDE && l.type !== RAIL)
      return 'Take the west scaffold';
    if (l.mark + a.walker.z <= 0.31 && remaining > 0) {
      if (l.type === RAIL || l.type === GAP || l.type === POLE) return 'Space   ·   Jump';
      if (l.type === SLIDE) return 'C   ·   Slide';
    }
    return cues[l.type];
  }
  function tick() {
    if (a.status > LIVE) return;
    Object.assign(previous, a.walker);
    Object.assign(ghostPrev, rival.walker);
    const retries = a.resets;
    if (replay) {
      // A tape made with an older course may end before the finish.
      if (a.time >= best.tape.length) {
        reset();
        return;
      }
      heading = best.tape.heading[a.time];
      playFrame(a, route, best.tape);
    } else {
      stepTrial(a, route, liveKeys(), heading, log);
      if (retries !== a.resets) crouch.reset();
      else crouch.afterStep(a.walker);
      const button = el('crouch');
      if (button.ariaPressed !== String(crouch.active)) button.ariaPressed = String(crouch.active);
    }
    taps = 0;
    if (retries !== a.resets) { controller.stopSprint(); resetCamera(); }
    else if (sound && a.status !== READY) effects?.update(previous, a);
    if (!replay && a.status !== READY && rival.time < best.tape.length) {
      const attempts = rival.resets;
      playFrame(rival, route, best.tape);
      if (rival.resets !== attempts) {
        Object.assign(ghostPrev, rival.walker);
        ghost.releaseContacts();
      }
    }
    heading += wallSteering(previous,a.walker);
    if (!turned && (a.walker.action === LOWERING || a.walker.action === HANG || previous.action === LEDGE_JUMP && a.walker.action !== LEDGE_JUMP)) heading = a.walker.yaw - Math.PI;
    turned = false;
    if (a.status === FINISHED || a.status === CAUGHT) finish();
  }

  const focus = new THREE.Vector3(),
    eye = new THREE.Vector3();
  function follow(dt) {
    const w = display;
    const delta = heading + orbit + (orbiting || padOrbit ? 0 : wallLook(w,distance)) - cameraYaw;
    cameraYaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-13 * dt));
    const air = Math.min(w.y, 0.5),
      roll = w.impact === ROLL || w.impact === SHOULDER;
    const dip = roll ? 0.32 * Math.sin((Math.PI * w.impactTime) / w.impactDuration) : 0;
    const aimY = w.groundY + w.y + 1.01 - 0.29 * air - 0.41 * crouchBlend(w.crouch) - dip;
    // Tip over before the lip so the near roof never cuts across the roll.
    const toDrop = w.z + dropLip;
    const overlook = THREE.MathUtils.smoothstep(4 - toDrop, 0, 4) * THREE.MathUtils.smoothstep(toDrop + 6, 0, 3.45);
    descent = THREE.MathUtils.damp(descent, Math.max(0.49 * overlook, Math.min(0.16, w.fall * 0.022)), 10, dt);
    const angle = Math.min(1.16, pitch + descent);
    // Keep the wall arc visible instead of lifting the camera with each plant.
    const arc = route.version >= 15 && !orbiting && !padOrbit && w.wallLean ?
      Math.max(0, w.groundY + w.y - w.attachY)*w.wallBlend : 0;
    focus.set(w.x, aimY - .56*arc, w.z);
    tracking.frame(focus, w, route.surfaces, cameraYaw, camera.aspect, true, dt);
    if (walls) frameWalls(focus, 0, wallLeg.lip, cameraYaw, camera.aspect);
    eye.set(Math.sin(cameraYaw) * Math.cos(angle), Math.sin(angle), Math.cos(cameraYaw) * Math.cos(angle));
    const desired = distance + 0.28 * w.run;
    const clear = viewDistance(focus.x, focus.y, focus.z, eye.x, eye.y, eye.z, desired, route.parts, route.surfaces);
    boom = Math.min(clear, THREE.MathUtils.damp(boom, clear, 7, dt));
    camera.position.copy(focus).addScaledVector(eye, boom);
    camera.lookAt(focus);
    const bank = (w.wallLean * w.wallBlend * 0.071 + w.bank * 0.025) * (orbiting || padOrbit ? 0 : 1);
    camera.rotateZ(bank);
    camera.fov = THREE.MathUtils.damp(
      camera.fov,
      (camera.aspect < 0.88 ? 59 : 46) + 5.6 * THREE.MathUtils.smoothstep(w.speed, JOG_SPEED, RUN_SPEED) + w.wallBlend * 3.8 + w.swingBlend * 4,
      6,
      dt
    );
    camera.updateProjectionMatrix();
  }
  let then = performance.now(),
    acc = 0,
    worldTime = 0;
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, Math.min(0.1, (now - then) / 1000));
    then = now;
    pollController(dt);
    if (!paused && a.status <= LIVE) {
      acc += dt;
      worldTime += dt;
      while (acc >= STEP) {
        tick();
        acc -= STEP;
      }
      interpolateWalker(previous, a.walker, a.status > LIVE ? 1 : acc / STEP, display);
      actor.pose(display, dt, route.surfaces);
      ghost.model.visible = !replay && showGhost && !!best.tape.length && a.status === LIVE && rival.time < best.tape.length;
      if (ghost.model.visible) {
        interpolateWalker(ghostPrev, rival.walker, acc / STEP, ghostPose);
        ghost.pose(ghostPose, dt, route.surfaces);
        ghostMaterial.opacity =
          0.57 * THREE.MathUtils.smoothstep(Math.hypot(display.x - ghostPose.x, display.z - ghostPose.z), 0.13, 1);
      }
      follow(dt);
      updateWorld(display, a, worldTime, camera, focus, dt);
      hud();
    }
    renderer.render(scene, camera);
  });
  Object.assign(window, {
    __parkour: {
      sample: () => ({
        ...a.walker,
        character: picker.runner.id,
        status: a.status,
        paused,
        gamepad: controller.active,
        seed,
        chase,
        stage: a.checkpoint,
        leg: route.legs[a.checkpoint],
        time: a.time,
        penalty: a.penalty,
        points: a.score,
        tokens: a.tokens,
        replay,
        ghost: ghost.model.visible,
        ghostZ: rival.walker.z,
        record: best.time,
        boom,
        cameraYaw,
        drawCalls: renderer.info.render.calls
      })
    }
  });
  import.meta.hot?.dispose(() => {
    renderer.setAnimationLoop(null);
    renderer.dispose();
    void effects?.close();
  });
}
start().catch((error) => {
  console.error(error);
  showLoadError(el('loading'), 'Could not load the course. Reload to retry.');
});

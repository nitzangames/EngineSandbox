import { groundAt, jumpDecks, jumpLineInset, jumpHurdle, stairCourse, studioGround, studioRamp, tallPlatform } from '../src/walking/ground.js';
import { CLIMB_ONTO, CLIMB_OVER, STEP_VAULT, VAULT_END } from '../src/walking/vault.js';
import { beam, vaultRail, roomToStand, courseParts } from '../src/walking/course.js';
import { JUMP_END } from '../src/walking/jump.js';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const url = process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out = process.env.SHOTS || 'artifacts/walking';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function startRecording(page) {
  await page.evaluate(() => {
    const frames = [], chunks = [];
    const stream = document.querySelector('canvas').captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 3800000 });
    recorder.ondataavailable = e => chunks.push(e.data);
    const result = new Promise(resolve => {
      recorder.onstop = async () => {
        for (const track of stream.getTracks()) track.stop();
        const reader = new FileReader();
        reader.onload = () => resolve({ frames, video: reader.result.split(',')[1] });
        reader.readAsDataURL(new Blob(chunks));
      };
    });
    recorder.start();
    function observe() {
      frames.push(window.__walking.sample());
      if (recorder.state === 'recording') requestAnimationFrame(observe);
    }
    observe();
    window.finishWalk = () => { recorder.stop(); return result; };
  });
}

async function finishRecording(page, name) {
  const { frames, video } = await page.evaluate(() => window.finishWalk());
  await writeFile(out + '/' + name + '.webm', Buffer.from(video, 'base64'));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', out + '/' + name + '.webm', '-vf', 'fps=30', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out + '/' + name + '.mp4']);
  return frames;
}

try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__walking);
  const sample = () => page.evaluate(() => window.__walking.sample());
  await page.screenshot({ path: out + '/idle.png' });
  await startRecording(page);
  await page.waitForTimeout(400);
  await page.keyboard.down('q');
  await page.keyboard.down('Alt');
  await page.keyboard.down('d');
  await page.waitForTimeout(2400);
  const moving = await sample();
  assert.ok(moving.speed > 1 && moving.x > 1.3 && moving.rightStep > 0.99);
  await page.screenshot({ path: out + '/stride.png' });
  await page.keyboard.down('w');
  await page.waitForTimeout(650);
  await page.keyboard.up('d');
  await page.waitForTimeout(1100);
  await page.keyboard.up('w');
  await page.waitForTimeout(650);
  const stop = await sample();
  assert.equal(stop.speed, 0);
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(2100);
  await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(600);
  const end = await sample();
  assert.ok(end.z > stop.z + 0.6);
  const frames = await finishRecording(page, 'walk');
  await page.keyboard.up('q');

  assert.ok(frames.every(f => Math.abs(f.yaw - moving.yaw) < 0.001), 'Movement keys preserve camera facing');
  let maxDrift = 0, stableStances = 0;
  for (let i = 0; i < 2; i++) {
    let anchor;
    for (const frame of frames) {
      const foot = frame.toes[i];
      if (!foot.planted || foot.weight < 0.95) { anchor = undefined; continue; }
      if (!anchor) { anchor = foot.position; stableStances++; }
      maxDrift = Math.max(maxDrift, Math.hypot(foot.position[0] - anchor[0], foot.position[2] - anchor[2]));
    }
  }
  assert.ok(stableStances >= 6);
  assert.ok(maxDrift < 0.035, 'Planted toe drifted ' + maxDrift + ' m');
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__walking.sample().speed > 1.319);
  const steps = await page.evaluate(async () => {
    const first = Math.ceil(window.__walking.sample().phase);
    const steps = Array.from({ length: 4 }, () => ({ low: Infinity, high: -Infinity, peakPhase: 0 }));
    await new Promise(resolve => {
      function read() {
        const frame = window.__walking.sample(), phase = frame.phase - first;
        if (phase >= 2) { resolve(); return; }
        if (phase >= 0) {
          const step = steps[Math.floor(phase * 2)];
          step.low = Math.min(step.low, frame.headY);
          if (frame.headY > step.high) { step.high = frame.headY; step.peakPhase = phase % 0.5; }
        }
        requestAnimationFrame(read);
      }
      read();
    });
    return steps.map(s => ({ excursionMetres: s.high - s.low, peakPhase: s.peakPhase }));
  });
  for (const step of steps) {
    assert.ok(step.excursionMetres > 0.045 && step.excursionMetres < 0.09, 'Head excursion per step ' + step.excursionMetres);
    assert.ok(step.peakPhase > 0.17 && step.peakPhase < 0.38, 'Head should peak over the supporting leg');
  }
  await page.getByRole('button', { name: '½ speed' }).click();
  assert.ok((await sample()).sideView && (await sample()).halfSpeed);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/profile.png' });
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Alt');
  await page.mouse.move(300, 220); await page.mouse.down();
  await page.mouse.move(460, 240, { steps: 8 }); await page.mouse.up();
  assert.equal((await sample()).sideView, false);
  await page.getByRole('button', { name: 'Compare NPC' }).click();
  await page.waitForFunction(() => window.__walking.sample().comparison);
  await page.keyboard.down('Alt');
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().speed > 1.3);
  await page.screenshot({ path: out + '/dummy-comparison.png' });
  const npcDrift = await page.evaluate(async () => {
    const firstPhase = window.__walking.sample().phase;
    const anchors = [null, null], contacts = [0, 0];
    let worst = 0;
    await new Promise(resolve => {
      function read() {
        const frame = window.__walking.sample();
        frame.npcToes.forEach((foot, i) => {
          if (!foot.planted || foot.weight < 0.97) { anchors[i] = null; return; }
          if (!anchors[i]) { anchors[i] = foot.position; contacts[i]++; }
          worst = Math.max(worst, Math.hypot(foot.position[0] - anchors[i][0], foot.position[2] - anchors[i][2]));
        });
        if (frame.phase > firstPhase + 2) resolve();
        else requestAnimationFrame(read);
      }
      read();
    });
    return { contacts, worst };
  });
  assert.ok(npcDrift.contacts.every(count => count >= 2));
  assert.ok(npcDrift.worst < 0.02, 'Practice dummy supporting toe drifted ' + npcDrift.worst + ' m');
  await page.keyboard.up('w');
  await page.getByRole('button', { name: 'Compare NPC' }).click();
  assert.equal((await sample()).comparison, false);
  await page.getByRole('button', { name: 'Compare NPC' }).click();
  await page.getByRole('button', { name: '½ speed' }).click();
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().speed > 1.319);
  await startRecording(page);
  await page.waitForTimeout(650);
  await page.keyboard.up('Alt');
  await page.waitForFunction(() => window.__walking.sample().jog > 0.999);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: out + '/jog-profile.png' });
  await page.keyboard.down('d');
  await page.waitForTimeout(900);
  await page.keyboard.up('d');
  await page.waitForTimeout(500);
  await page.keyboard.down('Alt');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.jog === 0 && s.speed > 1.31 && s.speed < 1.33; });
  await page.waitForTimeout(700);
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  const jogFrames = await finishRecording(page, 'jog');
  assert.ok(jogFrames.some(f => f.jog > 0.99 && f.speed > 2.7 && f.npcToes.length === 2));
  assert.ok(jogFrames.some(f => f.jog > 0.2 && f.jog < 0.8));
  await page.keyboard.down('w');
  await page.keyboard.up('Alt');
  await page.waitForFunction(() => window.__walking.sample().jog > 0.999);
  await startRecording(page);
  await page.waitForTimeout(750);
  await page.keyboard.down('Shift');
  await page.waitForFunction(() => window.__walking.sample().run > 0.999);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/run-profile.png' });
  await page.keyboard.down('a');
  await page.waitForTimeout(650);
  await page.keyboard.up('a');
  await page.waitForTimeout(550);
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForFunction(() => window.__walking.sample().run > 0.999);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: out + '/run-rear.png' });
  await page.keyboard.down('Alt');
  await page.waitForFunction(() => Math.abs(window.__walking.sample().speed - 1.32) < 0.001);
  await page.keyboard.up('Alt');
  await page.waitForFunction(() => window.__walking.sample().run > 0.999);
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => window.__walking.sample().jog > 0.999);
  await page.waitForTimeout(650);
  await page.keyboard.down('Alt');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.jog === 0 && s.speed > 1.31 && s.speed < 1.33; });
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  await page.keyboard.up('Alt');
  const runFrames = await finishRecording(page, 'run');
  assert.ok(runFrames.some(f => f.run === 1 && f.speed > 4 && f.npcToes.length === 2));
  assert.ok(runFrames.some(f => f.run > 0.2 && f.jog > 0.2));
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.__walking.sample().y > 0.34);
  await page.screenshot({ path: out + '/jump-standing.png' });
  await page.waitForFunction(end => window.__walking.sample().jumpTime >= end, JUMP_END);
  await page.waitForTimeout(300);
  assert.equal((await sample()).y, 0);
  await page.keyboard.up('Space');
  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  await page.waitForFunction(() => window.__walking.sample().run === 1);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__walking.sample().y > 0.34);
  await page.screenshot({ path: out + '/jump-running.png' });
  await page.waitForFunction(end => window.__walking.sample().jumpTime >= end, JUMP_END);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  const jumpFrames = await finishRecording(page, 'jump');
  assert.ok(jumpFrames.some(f => f.y > 0.34 && f.speed === 0));
  assert.ok(jumpFrames.some(f => f.y > 0.34 && f.speed > 4));
  assert.ok(jumpFrames.filter(f => f.y > 0.01).every(f =>
    [...f.toes, ...f.npcToes].every(toe => !toe.planted && toe.weight === 0)));
  // Keep the normal gameplay camera behind the two rigs. Use actual input
  // to change from a side step to a diagonal, reverse, back up, turn and hop.
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForTimeout(450);
  await page.keyboard.down('q');
  await page.waitForTimeout(400);
  const facing = (await sample()).yaw;
  await startRecording(page);
  await page.keyboard.down('a');
  await page.waitForFunction(() => window.__walking.sample().leftStep > 0.998);
  await page.waitForTimeout(850);
  await page.screenshot({ path: out + '/strafe-left.png' });
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  const diagonal = await sample();
  assert.ok(diagonal.leftStep > 0.4 && diagonal.leftStep < 0.8 && Math.abs(diagonal.yaw - facing) < 0.001);
  await page.keyboard.up('w');
  await page.keyboard.up('a');
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__walking.sample().rightStep > 0.998);
  await page.waitForTimeout(850);
  await page.screenshot({ path: out + '/strafe-right.png' });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__walking.sample().y > 0.32);
  const hop = await sample();
  assert.ok(hop.leap < 0.01 && hop.rightStep > 0.99 && hop.speed > 1);
  await page.waitForFunction(end => window.__walking.sample().jumpTime >= end, JUMP_END);
  await page.keyboard.up('d');
  await page.keyboard.down('s');
  await page.waitForFunction(() => window.__walking.sample().backStep > 0.998);
  await page.waitForTimeout(800);
  const back = await sample();
  assert.ok(back.vx * Math.sin(facing) + back.vz * Math.cos(facing) < -1);
  await page.keyboard.up('s');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  await page.mouse.move(380, 270); await page.mouse.down();
  await page.mouse.move(550, 285); await page.mouse.up();
  await page.waitForTimeout(650);
  const turned = await sample();
  assert.ok(Math.abs(turned.yaw - facing) > 1 && Math.cos(turned.yaw - turned.viewAngle) < -0.999);
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__walking.sample().rightStep > 0.998);
  const side = await sample();
  assert.ok(side.vx * Math.cos(turned.viewAngle) - side.vz * Math.sin(turned.viewAngle) > 1);
  await page.mouse.move(550, 285); await page.mouse.down();
  await page.mouse.move(450, 260, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(600);
  const arc = await sample();
  assert.ok(arc.rightStep > 0.99 && Math.abs(arc.yaw - side.yaw) > 0.7);
  assert.ok(Math.cos(arc.yaw - arc.viewAngle) < -0.999);
  assert.ok(arc.vx * Math.cos(arc.viewAngle) - arc.vz * Math.sin(arc.viewAngle) > 1);
  await page.keyboard.up('d');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  const strafeFrames = await finishRecording(page, 'strafe');
  await page.keyboard.up('q');
  assert.ok(strafeFrames.some(f => Math.abs(f.lookYaw) > 0.1));
  const compareURL = new URL(url);
  compareURL.searchParams.set('compare', '1');
  await page.goto(compareURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  const idleHeading = await sample();
  await page.mouse.move(240, 270);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(633, 300, { steps: 10 });
  await page.waitForFunction(() => {
    const s = window.__walking.sample();
    return Math.cos(s.viewAngle - s.yaw) > 0.995;
  });
  const front = await sample();
  assert.equal(front.yaw, idleHeading.yaw);
  assert.equal(front.x, idleHeading.x);
  assert.equal(front.z, idleHeading.z);
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().z < -0.55);
  const walkingFront = await sample();
  assert.ok(Math.abs(walkingFront.x) < 0.001 && walkingFront.vz < -1.3 && walkingFront.yaw === idleHeading.yaw);
  await page.screenshot({ path: out + '/orbit-front.png' });
  await page.keyboard.up('w');
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await page.waitForFunction(pitch => {
    const s = window.__walking.sample();
    return Math.cos(s.viewAngle - s.yaw) < -0.999 && Math.abs(s.viewPitch - pitch) < 0.005;
  }, idleHeading.viewPitch);
  await startRecording(page);
  await page.keyboard.down('w');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.z < -3.65 && s.speed === 0; });
  const blocked = await sample();
  assert.ok(blocked.crouch === 0 && roomToStand(blocked.x, blocked.z, courseParts));
  await page.keyboard.press('c');
  await page.waitForFunction(z => window.__walking.sample().z < z, beam.z + 0.10);
  await page.keyboard.up('w');
  await page.keyboard.press('c');
  await page.keyboard.press('Space');
  await page.waitForTimeout(450);
  const under = await sample();
  assert.ok(under.crouch === 1 && under.jumpTime === JUMP_END && !roomToStand(under.x, under.z, courseParts));
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.waitForTimeout(650);
  await page.screenshot({ path: out + '/crouch-under.png' });
  assert.ok((await sample()).cameraDistance > 4.4, 'Profile view keeps the feet in frame');
  const profile = await sample();
  await page.mouse.move(320, 270); await page.mouse.down({ button: 'right' });
  await page.mouse.move(550, 238, { steps: 10 });
  await page.waitForFunction(angle => Math.cos(window.__walking.sample().viewAngle - angle) < 0, profile.viewAngle);
  const orbiting = await sample();
  assert.ok(orbiting.crouch === 1 && orbiting.yaw === profile.yaw && orbiting.z === profile.z);
  await page.screenshot({ path: out + '/orbit-crouch.png' });
  await page.mouse.up({ button: 'right' });
  await page.waitForFunction(angle => Math.cos(window.__walking.sample().viewAngle - angle) > 0.999, profile.viewAngle);
  assert.equal(await page.locator('#side').getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.keyboard.down('q');
  await page.mouse.move(350, 280); await page.mouse.down();
  await page.mouse.move(546, 280, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(500);
  await page.keyboard.down('a');
  await page.waitForFunction(() => window.__walking.sample().leftStep > 0.97);
  assert.equal((await sample()).crouch, 1);
  await page.waitForFunction(z => window.__walking.sample().z < z && window.__walking.sample().crouch === 0, beam.z - 1.05);
  await page.keyboard.up('a');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.press('c');
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().crouch === 1);
  await page.waitForTimeout(700);
  await page.screenshot({ path: out + '/crouch-profile.png' });
  await page.keyboard.press('c');
  await page.keyboard.up('w');
  await page.keyboard.up('q');
  const crouchFrames = await finishRecording(page, 'crouch');
  assert.ok(crouchFrames.some(f => f.crouch > 0.25 && f.crouch < 0.75));
  assert.ok(crouchFrames.some(f => f.crouch === 1 && f.speed > 0.6 && f.leftStep > 0.96));

  const slideURL = new URL(compareURL);
  slideURL.searchParams.set('start', 'slide');
  await page.goto(slideURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await startRecording(page);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, beam.z + 3.35);
  await page.keyboard.press('c');
  await page.waitForFunction(() => window.__walking.sample().slide === 1);
  await page.screenshot({ path: out + '/slide.png' });
  await page.waitForFunction(() => {
    const s = window.__walking.sample();
    return s.slide === 0 && s.crouch === 1;
  });
  const low = await sample();
  assert.ok(!roomToStand(low.x, low.z, courseParts) && low.speed > 0);
  await page.waitForFunction(z => {
    const s = window.__walking.sample();
    return s.z < z && s.crouch === 0 && s.speed > 4.1;
  }, beam.z - 1);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  const slideFrames = await finishRecording(page, 'slide');
  assert.ok(slideFrames.some(f => f.slide === 1 && f.speed > 3));
  assert.ok(slideFrames.every(f => roomToStand(f.x, f.z, courseParts) || f.crouch === 1));

  const climbURL = new URL(compareURL);
  climbURL.searchParams.set('start', 'climb');
  await page.goto(climbURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Orbit', exact: true }).click();
  await page.mouse.move(620, 310); await page.mouse.down();
  await page.mouse.move(488, 343, { steps: 10 }); await page.mouse.up();
  await startRecording(page);
  await page.keyboard.down('w');
  await page.getByRole('button', { name: 'Climb', exact: true }).waitFor();
  await page.keyboard.press('Space');
  for (const [phase, name] of [[0.25, 'grip'], [0.59, 'foothold']]) {
    const frame = await page.waitForFunction(t => {
      const time = window.__walking.sample().vaultTime;
      return time >= t && time < t + 0.09 && document.getElementById('studio').toDataURL('image/png').split(',')[1];
    }, phase * VAULT_END);
    await writeFile(out + '/climb-' + name + '.png', Buffer.from(await frame.jsonValue(), 'base64'));
    await frame.dispose();
  }
  await page.waitForFunction(z => window.__walking.sample().z < z, beam.z - 3.6);
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.mouse.move(720, 320); await page.mouse.down();
  await page.mouse.move(327, 320, { steps: 12 }); await page.mouse.up();
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z > z, beam.z - 2.6);
  await page.keyboard.press('Space');
  await page.waitForFunction(z => window.__walking.sample().z > z, beam.z + 1.6);
  await page.keyboard.up('w');
  const climbs = await finishRecording(page, 'climb-over');
  assert.ok(climbs.some(f => f.vaultOnto === CLIMB_OVER && f.y > 1.3 && f.vz < 0 && !f.vaultJumpTime));
  assert.ok(climbs.some(f => f.vaultOnto === CLIMB_OVER && f.y > 1.3 && f.vz > 0 && f.vaultEntryHeight > 0.12));

  const deckURL = new URL(compareURL);
  deckURL.searchParams.set('start', 'tall-platform');
  await page.goto(deckURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Orbit', exact: true }).click();
  await page.mouse.move(690, 330); await page.mouse.down();
  await page.mouse.move(530, 345, { steps: 12 }); await page.mouse.up();
  await startRecording(page);
  await page.keyboard.down('w');
  await page.getByRole('button', { name: 'Climb', exact: true }).waitFor();
  await page.keyboard.down('Space'); await page.keyboard.up('w');
  await page.waitForFunction(kind => window.__walking.sample().vaultOnto === kind, CLIMB_ONTO);
  await page.waitForFunction(height => {
    const s = window.__walking.sample(); return s.groundY === height && s.speed === 0 && s.y === 0;
  }, tallPlatform.frontY);
  await page.keyboard.up('Space');
  await page.screenshot({ path: out + '/tall-platform.png' });
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, (tallPlatform.front + tallPlatform.back) / 2);
  assert.equal((await sample()).groundY, tallPlatform.frontY);
  await page.waitForFunction(z => {
    const s = window.__walking.sample(); return s.z < z && s.groundY === 0 && s.y === 0;
  }, tallPlatform.back);
  await page.keyboard.up('w');
  await finishRecording(page, 'tall-platform');

  deckURL.searchParams.set('start', 'platforms');
  await page.goto(deckURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Orbit', exact: true }).click();
  await page.mouse.move(690, 320); await page.mouse.down();
  await page.mouse.move(506, 321, { steps: 10 }); await page.mouse.up();
  await startRecording(page);
  await page.keyboard.down('Shift'); await page.keyboard.down('w');
  for (const deck of jumpDecks.slice(0, 2)) {
    await page.waitForFunction(z => window.__walking.sample().z < z, deck.back + jumpLineInset);
    if (deck === jumpDecks[0]) await page.keyboard.press('Space');
    else await page.keyboard.down('Space');
  }
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.vaultGapCatch && s.vaultTime > 0.19 && s.vaultTime < 0.31; });
  await page.screenshot({ path: out + '/platform-catch.png' });
  await page.keyboard.up('w'); await page.keyboard.up('Shift');
  await page.waitForFunction(height => { const s = window.__walking.sample(); return s.groundY === height && s.y === 0 && s.speed === 0; }, jumpDecks[2].frontY);
  await page.keyboard.up('Space');
  const gaps = await finishRecording(page, 'platform-jumps');
  assert.ok(gaps.some(f => f.z < jumpDecks[1].front - 0.1 && f.groundY === jumpDecks[1].frontY && f.y === 0 && f.vaultTime === VAULT_END));
  assert.ok(gaps.some(f => f.vaultGapCatch && f.vaultOnto === CLIMB_ONTO && f.vaultEntryVerticalSpeed < -2));

  const railURL = new URL(compareURL);
  railURL.searchParams.set('start', 'vault');
  await page.goto(railURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().vaultReady === 1);
  await page.keyboard.press('Space');
  await page.waitForFunction(z => window.__walking.sample().z < z - 1.6, vaultRail.z);
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  // Turn on the far side, then inspect the supporting hand from an independent orbit.
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForTimeout(580);
  await page.mouse.move(690, 320); await page.mouse.down();
  await page.mouse.move(297, 320, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(550);
  await page.getByRole('button', { name: 'Orbit', exact: true }).click();
  await page.mouse.move(680, 320); await page.mouse.down();
  await page.mouse.move(408, 342, { steps: 12 }); await page.mouse.up();
  await page.getByRole('button', { name: '½ speed' }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().vaultReady === 1);
  await page.keyboard.press('Space');
  const contactImage = await page.waitForFunction(() => {
    const time = window.__walking.sample().vaultTime;
    return time >= 0.47 && time <= 0.65 && document.getElementById('studio').toDataURL('image/png').split(',')[1];
  }, undefined, { timeout: 8000 });
  await writeFile(out + '/vault-contact.png', Buffer.from(await contactImage.jsonValue(), 'base64'));
  await contactImage.dispose();
  await page.waitForFunction(z => window.__walking.sample().z > z + 1.4, vaultRail.z);
  await page.keyboard.up('w');
  const vaultFrames = await finishRecording(page, 'vault');
  const crossing = vaultFrames.filter(f => f.vaultTime < VAULT_END && Math.abs(f.z - vaultRail.z) < 0.12);
  assert.ok(crossing.some(f => f.vz < -1) && crossing.some(f => f.vz > 1));
  assert.ok(crossing.every(f => f.comparison && f.y > 0.27 && f.jumpTime === JUMP_END));

  // Press once before the contextual button changes, then follow the same
  // route without another action input through the hand plant and landing.
  await page.goto(railURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, vaultRail.z + 2.35);
  assert.equal((await sample()).vaultReady, 0);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__walking.sample().vaultEntryHeight > 0.15);
  await page.waitForFunction(() => { const t = window.__walking.sample().vaultTime; return t > 0.37 && t < 0.56; });
  await page.screenshot({ path: out + '/jump-to-vault.png' });
  await page.waitForFunction(z => window.__walking.sample().z < z, vaultRail.z - 1.45);
  await page.keyboard.up('w');
  const earlyFrames = await finishRecording(page, 'jump-to-vault');
  assert.ok(earlyFrames.some(f => f.y > 0.12 && f.vaultTime === VAULT_END));
  assert.ok(earlyFrames.some(f => f.vaultTime < VAULT_END && f.vaultJumpTime > 0.24));
  assert.ok(earlyFrames.at(-1).vaultTime === VAULT_END && earlyFrames.at(-1).y === 0);

  const diagonalURL = new URL(compareURL);
  diagonalURL.searchParams.set('start', 'vault-angle');
  await page.goto(diagonalURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().vaultReady === 1);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.vaultTime < 0.5 && s.vaultJumpTime === 0; });
  await page.waitForFunction(z => window.__walking.sample().z < z, vaultRail.z - 1.25);
  await page.keyboard.up('w');
  assert.ok((await sample()).x > vaultRail.x + 1.2);

  // Same line, but turn the camera square to the bar and use W+D. Press
  // early enough to get both feet airborne before catching the angled vault.
  await page.goto(diagonalURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.mouse.move(650, 320); await page.mouse.down();
  await page.mouse.move(552, 320, { steps: 6 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('d'); await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, vaultRail.z + 1.70);
  assert.equal((await sample()).vaultReady, 0);
  await page.keyboard.press('Space');
  const diagonalPlant = await page.waitForFunction(() => {
    const s = window.__walking.sample();
    return s.vaultEntryHeight > 0.1 && s.vaultTime > 0.42 && s.vaultTime < 0.57 &&
      document.getElementById('studio').toDataURL('image/png').split(',')[1];
  }, undefined, { timeout: 8000 });
  await writeFile(out + '/diagonal-vault.png', Buffer.from(await diagonalPlant.jsonValue(), 'base64'));
  await diagonalPlant.dispose();
  await page.waitForFunction(z => window.__walking.sample().z < z, vaultRail.z - 1.35);
  await page.keyboard.up('w'); await page.keyboard.up('d');
  const diagonalFrames = await finishRecording(page, 'diagonal-vault');
  assert.ok(diagonalFrames.some(f => f.vaultTime < VAULT_END && f.vaultJumpTime > 0.24 && f.vx > 1 && f.vz < -1));
  assert.ok(diagonalFrames.at(-1).x > vaultRail.x + 1.1 && diagonalFrames.at(-1).y === 0);

  const hurdleURL = new URL(compareURL);
  hurdleURL.searchParams.set('start', 'hurdle');
  await page.goto(hurdleURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, (jumpHurdle.front + jumpHurdle.back)/2 + jumpHurdle.runMark);
  await page.keyboard.press('Space');
  await page.waitForFunction(z => window.__walking.sample().z < z, jumpHurdle.front + 0.12);
  await page.screenshot({ path: out + '/running-hurdle.png' });
  await page.waitForFunction(z => { const s = window.__walking.sample(); return s.z < z && s.jumpTime >= 1.12; }, jumpHurdle.back - 1);
  await page.keyboard.up('w'); await page.keyboard.up('Shift');
  const hurdleFrames = await finishRecording(page, 'running-hurdle');
  assert.ok(hurdleFrames.every(f => f.vaultTime === VAULT_END));
  assert.ok(hurdleFrames.some(f => f.z < jumpHurdle.front && f.z > jumpHurdle.back && f.groundY + f.y > jumpHurdle.frontY && f.speed > 4));

  const gradesURL = new URL(compareURL);
  gradesURL.searchParams.set('start', 'stairs');
  const ramp = studioRamp;
  await page.goto(gradesURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await startRecording(page);
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z < z, stairCourse.front - 1.3);
  await page.screenshot({ path: out + '/stairs-ascent.png' });
  await page.waitForFunction(z => window.__walking.sample().z < z, ramp.back - 0.6);
  await page.keyboard.up('w');
  await page.waitForFunction(() => window.__walking.sample().speed === 0);
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.mouse.move(740, 300); await page.mouse.down();
  await page.mouse.move(347, 318, { steps: 16 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(z => window.__walking.sample().z > z, (ramp.back + ramp.front) / 2);
  await page.screenshot({ path: out + '/ramp-ascent.png' });
  await page.waitForFunction(z => window.__walking.sample().z > z, stairCourse.front - 1.5);
  await page.screenshot({ path: out + '/stairs-descent.png' });
  await page.waitForFunction(z => window.__walking.sample().z > z, stairCourse.front + 0.6);
  await page.keyboard.up('w');
  const gradeFrames = await finishRecording(page, 'stairs-ramp');
  assert.ok(gradeFrames.some(f => f.groundY > 0.89 && f.vz < -1));
  assert.ok(gradeFrames.some(f => f.groundY > 0.89 && f.vz > 1));
  assert.ok(gradeFrames.every(f => f.y === 0 && f.comparison));

  const sideURL = new URL(compareURL);
  const edge = stairCourse.x - stairCourse.w / 2;
  sideURL.searchParams.set('start', 'step');
  await page.goto(sideURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(x => { const s = window.__walking.sample(); return s.x > x - 0.38 && s.speed < 0.001; }, edge);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__walking.sample().groundY > 0.29);
  await page.keyboard.up('w');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.y === 0 && s.speed < 0.001; });
  assert.ok(Math.abs((await sample()).groundY - 2 * stairCourse.rise) < 0.002);
  await page.screenshot({ path: out + '/second-tread.png' });

  sideURL.searchParams.set('start', 'platform');
  await page.goto(sideURL.href);
  await page.waitForFunction(() => window.__walking?.sample().comparison);
  await page.getByRole('button', { name: 'Side', exact: true }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.vaultReady && s.speed < 0.001; });
  await page.keyboard.up('w');
  await startRecording(page);
  await page.getByRole('button', { name: 'Vault', exact: true }).click();
  await page.waitForFunction(() => { const s = window.__walking.sample(); return s.vaultOnto && s.vaultTime > 0.22 && s.vaultTime < 0.39; });
  await page.screenshot({ path: out + '/platform-hand.png' });
  await page.waitForFunction(end => { const s = window.__walking.sample(); return s.vaultTime === end && s.groundY > 0.89; }, VAULT_END);
  await page.keyboard.down('w');
  const farEdge = edge + stairCourse.w;
  await page.waitForFunction(x => { const s = window.__walking.sample(); return s.x > x + 1.35 && s.y === 0; }, farEdge);
  await page.keyboard.up('w');
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.mouse.move(730, 310); await page.mouse.down();
  await page.mouse.move(337, 320, { steps: 12 }); await page.mouse.up();
  await page.keyboard.down('w');
  await page.waitForFunction(() => Math.sin(window.__walking.sample().yaw) < -0.98);
  await page.waitForFunction(() => window.__walking.sample().vaultReady);
  await page.keyboard.press('Space');
  await page.waitForFunction(end => { const s = window.__walking.sample(); return s.vaultTime === end && s.groundY > 0.89; }, VAULT_END);
  await page.keyboard.up('w');
  const mantleFrames = await finishRecording(page, 'platform-vault');
  assert.ok(mantleFrames.some(f => f.vaultOnto && f.vaultTime < 0.5 && f.vx > 0.2));
  assert.ok(mantleFrames.some(f => f.vaultOnto && f.vaultTime < 0.5 && f.vx < -0.2));

  for (const entry of ['stairs', 'ramp']) {
    gradesURL.searchParams.set('start', entry);
    await page.goto(gradesURL.href);
    await page.waitForFunction(() => window.__walking?.sample().comparison);
    await page.getByRole('button', { name: 'Side', exact: true }).click();
    await page.keyboard.down('w');
    await page.waitForFunction(() => window.__walking.sample().stepVaultReady);
    await page.keyboard.up('w');
    await page.waitForFunction(() => window.__walking.sample().speed === 0);
    await startRecording(page);
    let height = 0, count = 0;
    while (height < 0.89 && count < 8) {
      await page.waitForFunction(() => window.__walking.sample().stepVaultReady);
      if (count === 0) await page.getByRole('button', { name: 'Vault', exact: true }).click();
      else await page.keyboard.press('e');
      await page.waitForFunction(() => window.__walking.sample().y > 0.18);
      if (count === 0) await page.screenshot({ path: out + '/uphill-' + entry + '.png' });
      await page.waitForFunction(end => window.__walking.sample().vaultTime === end, VAULT_END);
      const s = await sample(), top = groundAt(s.x, s.z, studioGround);
      assert.ok(s.vaultOnto === STEP_VAULT && s.speed === 0 && top > height, entry);
      height = top;
      count++;
    }
    assert.ok(count >= 3 && height >= 0.89, entry);
    await finishRecording(page, 'uphill-' + entry);
  }

  const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await touch.goto(compareURL.href);
  await touch.waitForFunction(() => window.__walking?.sample().comparison);
  const pad = await touch.locator('#stick').boundingBox();
  assert.ok(pad);
  const cdp = await touch.context().newCDPSession(touch);
  await touch.getByRole('button', { name: 'Orbit', exact: true }).tap();
  const touchYaw = await touch.evaluate(() => window.__walking.sample().yaw);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 180 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 334, y: 195 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.waitForFunction(yaw => {
    const s = window.__walking.sample();
    return Math.cos(s.viewAngle - yaw) > 0.5 && s.yaw === yaw;
  }, touchYaw);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + 10 }] });
  await touch.waitForFunction(() => window.__walking.sample().jog > 0.99);
  const pinned = await touch.evaluate(() => window.__walking.sample());
  assert.ok(pinned.yaw === touchYaw && Math.cos(pinned.viewAngle - touchYaw) > 0.5);
  assert.ok(pinned.vz < -2.5 && Math.abs(pinned.vx) < 0.001);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.waitForFunction(() => window.__walking.sample().weight === 0);
  await touch.getByRole('button', { name: 'Follow', exact: true }).tap();
  await touch.waitForFunction(() => {
    const s = window.__walking.sample();
    return Math.cos(s.viewAngle - s.yaw) < -0.999;
  });
  const strafeButton = touch.getByRole('button', { name: 'Strafe', exact: true });
  await strafeButton.tap();
  const walkButton = touch.getByRole('button', { name: 'Walk', exact: true });
  await walkButton.tap();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x + pad.width - 8, y: pad.y + pad.height / 2 }] });
  await touch.waitForFunction(() => {
    const s = window.__walking.sample();
    return s.rightStep > 0.99 && Math.abs(s.speed - 1.05) < 0.001;
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.waitForFunction(() => window.__walking.sample().weight === 0);
  await walkButton.tap();
  assert.equal(await walkButton.getAttribute('aria-pressed'), 'false');
  const crouchButton = touch.getByRole('button', { name: 'Crouch', exact: true });
  await crouchButton.tap();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x + 8, y: pad.y + pad.height / 2 }] });
  await touch.waitForFunction(() => { const s = window.__walking.sample(); return s.crouch === 1 && s.leftStep > 0.99; });
  await touch.screenshot({ path: out + '/crouch-touch.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await crouchButton.tap();
  await touch.waitForFunction(() => window.__walking.sample().crouch === 0);
  await strafeButton.tap();
  // Turn toward the open floor to give the running leap its full approach.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 65, y: 184 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 260, y: 184 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.getByRole('button', { name: 'Run', exact: true }).tap();
  assert.equal(await touch.locator('#walk').getAttribute('aria-pressed'), 'false');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + 10 }] });
  await touch.waitForFunction(() => window.__walking.sample().run > 0.99);
  await touch.screenshot({ path: out + '/run-touch.png' });
  const target = await touch.getByRole('button', { name: 'Jump', exact: true }).boundingBox();
  const thumb = { id: 0, x: pad.x + pad.width / 2, y: pad.y + 10 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
    thumb, { id: 1, x: target.x + target.width / 2, y: target.y + target.height / 2 }
  ] });
  await touch.waitForFunction(() => window.__walking.sample().y > 0.32 && window.__walking.sample().speed > 4);
  await touch.screenshot({ path: out + '/jump-touch.png' });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.waitForFunction(() => window.__walking.sample().weight === 0);
  await touch.screenshot({ path: out + '/dummy-touch.png' });
  await touch.getByRole('button', { name: 'Compare NPC' }).click();
  await touch.screenshot({ path: out + '/touch.png' });
  await touch.goto(slideURL.href);
  await touch.waitForFunction(() => window.__walking?.sample().comparison);
  await touch.locator('#run').tap();
  const buttonBox = await crouchButton.boundingBox();
  const finger = { id: 1, x: buttonBox.x + buttonBox.width / 2, y: buttonBox.y + buttonBox.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
  await touch.waitForFunction(z => window.__walking.sample().z < z, beam.z + 3.35);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb, finger] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [finger] });
  await touch.waitForFunction(() => window.__walking.sample().slide === 1);
  assert.equal(await crouchButton.getAttribute('aria-pressed'), 'false');
  await touch.screenshot({ path: out + '/slide-touch.png' });
  await touch.waitForFunction(z => {
    const s = window.__walking.sample();
    return s.z < z && s.crouch === 0 && s.speed > 4.1;
  }, beam.z - 1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.goto(railURL.href);
  await touch.waitForFunction(() => window.__walking?.sample().comparison);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
  await touch.waitForFunction(() => window.__walking.sample().vaultReady === 1 && window.__walking.sample().speed === 0);
  const vaultButton = await touch.getByRole('button', { name: 'Vault', exact: true }).boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
    thumb, { id: 1, x: vaultButton.x + vaultButton.width / 2, y: vaultButton.y + vaultButton.height / 2 }
  ] });
  await touch.waitForFunction(z => window.__walking.sample().z < z - 1, vaultRail.z);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.goto(climbURL.href);
  await touch.waitForFunction(() => window.__walking?.sample().comparison);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
  await touch.waitForFunction(() => window.__walking.sample().climbReady && window.__walking.sample().speed === 0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.getByRole('button', { name: 'Climb', exact: true }).tap();
  await touch.waitForFunction(z => { const s = window.__walking.sample(); return s.z < z && s.y === 0 && s.speed === 0; }, beam.z - 1.3);
  await touch.goto(gradesURL.href);
  await touch.waitForFunction(() => window.__walking?.sample().comparison);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
  await touch.waitForFunction(() => window.__walking.sample().stepVaultReady);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.waitForFunction(() => window.__walking.sample().speed === 0);
  await touch.getByRole('button', { name: 'Vault', exact: true }).tap();
  await touch.waitForFunction(() => window.__walking.sample().y > 0.18);
  await touch.waitForFunction(end => {
    const s = window.__walking.sample();
    return s.vaultTime === end && s.groundY > 0.025;
  }, VAULT_END);
  assert.deepEqual(errors, []);
  const report = { frames: frames.length, steps, stableStances, npcDrift, maxPlantedToeDriftMetres: maxDrift, errors };
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
  console.log(report);
} finally { await browser.close(); }

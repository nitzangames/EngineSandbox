import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { REACH, WALL, SWING } from '../src/walking/traversal.js';
import { FINISHED, CAUGHT } from '../src/parkour/race.js';
import { GAP, RAIL, SLIDE, BEAM, WALL as RUN, POLE, RISE, DROP, FINISH, swingLine } from '../src/parkour/layout.js';
const url = process.env.PARKOUR_URL || 'http://127.0.0.1:5190/parkour/';
const out = process.env.SHOTS || 'artifacts/parkour';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const p = await browser.newPage({ viewport: { width: 1360, height: 820 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
p.setDefaultTimeout(10500);
const snap = (name) => p.screenshot({ path: out + '/' + name + '.png' });
// Keep the next timing check live while Chrome encodes the prior frame.
const captures = [];
const capture = name => captures.push(snap(name).catch(e => errors.push(e.message)));
const sample = () => p.evaluate(() => window.__parkour.sample());
const key = p.keyboard;
const wait = async (fn, arg) => p.waitForFunction(fn, arg);
async function course() {
  await p.goto(url);
  await wait(() => window.__parkour);
  await p.waitForTimeout(450);
  await snap('start');
  await p.mouse.move(750, 360);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(910, 318, { steps: 10 });
  await p.waitForTimeout(360);
  await snap('bay');
  await p.mouse.up({ button: 'right' });
  await p.mouse.move(750, 360);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(570, 402, { steps: 10 });
  await p.waitForTimeout(360);
  await snap('village');
  await p.mouse.up({ button: 'right' });
  await key.press('h');
  await snap('menu');
  if (process.env.SOUND) {
    await p.locator('#sound').click();
    assert.equal(await p.locator('#sound').textContent(), 'Sound on');
  }
  await key.press('Escape');
  await p.waitForTimeout(400);
  if (process.env.VIDEO)
    await p.evaluate(() => {
      const chunks = [],
        stream = document.querySelector('canvas').captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 6500000 });
      rec.ondataavailable = (e) => chunks.push(e.data);
      window.endRecording = () =>
        new Promise((resolve) => {
          rec.onstop = () => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(new Blob(chunks));
          };
          rec.stop();
        });
      rec.start();
    });
  await p.evaluate(() => {
    const samples = [];
    let last = performance.now();
    const tick = (now) => {
      const s = window.__parkour.sample();
      samples.push([s.stage, s.z, s.groundY + s.y, s.boom, now - last, s.drawCalls]);
      last = now;
      if (s.status < 2) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.stages = samples;
  });
  await key.down('Shift');
  await key.down('w');
  for (let i = 0; i < 9; i++) {
    await wait((i) => window.__parkour.sample().stage === i, i);
    const { leg: l } = await sample();
    console.log('gate', i, l.type);
    if (l.type === DROP && process.env.RINGS) {
      await key.down('d');
      await wait(() => window.__parkour.sample().x > 1.1);
      await key.up('d');
    }
    await wait((s) => -window.__parkour.sample().z > s, l.mark - 2.9);
    capture('approach-' + l.type);
    if ([GAP, RAIL, SLIDE, POLE, BEAM].includes(l.type)) {
      await wait((s) => -window.__parkour.sample().z >= s, l.mark - 0.07);
      await key.press(l.type === SLIDE ? 'c' : 'Space');
      if (l.type === BEAM) await wait(() => window.__parkour.sample().y > 0.2);
    }
    if (l.type === RISE) {
      await wait((n) => window.__parkour.sample().action === n, REACH);
      capture('roof-grip');
      await wait(() => {
        const s = window.__parkour.sample();
        return !s.action && s.vaultTime > 0.43 && s.vaultTime < 0.6;
      });
    } else if (l.type === RUN || l.type === POLE) {
      await wait((n) => window.__parkour.sample().action === n, l.type === RUN ? WALL : SWING);
      if (l.type === RUN) {
        const params = new URL(url).searchParams;
        if (params.get('walls') === '1' && params.get('classic') !== '1') {
          for (const side of [1, -1]) {
            await wait(([action, nx]) => {
              const w = window.__parkour.sample();
              return w.action === action && w.nx === nx && w.actionTime > .32;
            }, [WALL, side]);
            await key.press('Space');
            await wait(() => !window.__parkour.sample().action);
            await p.waitForTimeout(230);
            capture(side === 1 ? 'kick-left' : 'kick-right');
          }
          await wait(n => window.__parkour.sample().action === n, WALL);
          assert.equal((await sample()).nx, 1);
        }
        await p.waitForTimeout(390);
      } else {
        const count = new URL(url).searchParams.get('classic') === '1' ? 1 : swingLine.count;
        for (let bar = 0; bar < count; bar++) {
          await wait(n => {
            const w = window.__parkour.sample();
            return w.action === n && w.swingAngle > .36 && w.swingRate > 0;
          }, SWING);
          await key.press('Space');
          await wait(() => !window.__parkour.sample().action);
        }
      }
    } else if (l.type === BEAM) {
      await wait(() => window.__parkour.sample().balance > 0.3);
      const landing = await sample();
      assert.ok(landing.narrow && !landing.impact && landing.speed > 1.2);
      capture('beam-landing');
      await wait(() => window.__parkour.sample().balance > 0.95);
    } else if (l.type === DROP) {
      await wait(() => {
        const s = window.__parkour.sample();
        return s.impact && s.impactTime > 0.32;
      });
    } else if (l.type === GAP) await wait(() => window.__parkour.sample().verticalVelocity > 1);
    else if (l.type === RAIL)
      await wait(() => window.__parkour.sample().vaultTime > 0.36 && window.__parkour.sample().vaultTime < 0.56);
    else if (l.type === SLIDE) await wait(() => window.__parkour.sample().slide > 0.93);
    if (l.type !== FINISH) capture('move-' + l.type);
    if (l.type === DROP && process.env.RINGS && i < 7) {
      await wait(() => !window.__parkour.sample().impact);
      await key.down('a');
      // Leave the last step for lateral deceleration after the off-centre ring.
      await wait(() => window.__parkour.sample().x < 0.39);
      await key.up('a');
    }
  }
  await wait((n) => window.__parkour.sample().status === n, FINISHED);
  await Promise.all(captures);
  await snap('finish');
  await key.up('w');
  await key.up('Shift');
  const result = await sample();
  assert.equal(result.penalty, 0);
  assert.ok(result.tokens >= (process.env.RINGS ? 8 : 7) && result.record > 0);
  const frames = await p.evaluate(() => window.stages);
  const timings = frames
    .slice(30)
    .map((x) => x[4])
    .sort((a, b) => a - b);
  console.log({
    time: result.time / 60,
    tokens: result.tokens,
    points: result.points,
    mean: timings.reduce((sum, v) => sum + v, 0) / timings.length,
    p95: timings[Math.floor(0.95 * timings.length)],
    worst: timings.at(-1),
    minBoom: Math.min(...frames.map((x) => x[3]))
  });
  await writeFile(out + '/run.json', JSON.stringify(frames));
  if (process.env.VIDEO) {
    const data = await p.evaluate(() => window.endRecording());
    await writeFile(out + '/rooftops.webm', Buffer.from(data, 'base64'));
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-i',
      out + '/rooftops.webm',
      '-vf',
      'fps=30',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '20',
      '-movflags',
      '+faststart',
      out + '/rooftops.mp4'
    ]);
  }
  await p.locator('#replay').click();
  await wait(() => window.__parkour.sample().replay && window.__parkour.sample().z < -3);
  if (process.env.REPLAY) {
    await p.waitForFunction((n) => window.__parkour.sample().status === n, FINISHED, { timeout: 55000 });
    const played = await sample();
    for (const k of ['time', 'tokens', 'points', 'penalty', 'x', 'z']) assert.equal(played[k], result[k]);
    await snap('replay');
  }
  await p.reload();
  await wait(() => window.__parkour?.sample().record > 0);
  await key.down('w');
  await key.down('a');
  await wait(() => window.__parkour.sample().x < -1.2);
  await key.up('a');
  await wait(() => {
    const s = window.__parkour.sample();
    return s.ghost && s.z < -Math.min(7.3, s.leg.lip - 1.5);
  });
  await snap('ghost');
  await key.up('w');
  await key.press('r');
  await wait(() => window.__parkour.sample().penalty > 0);
  await key.press('Enter');
  await wait(() => window.__parkour.sample().time === 0);
  await p.locator('#mode').click();
  await p.waitForFunction((prev) => window.__parkour?.sample().chase !== prev && window.__parkour, result.chase);
  if (!result.chase) {
    await key.down('w');
    await p.waitForTimeout(300);
    await key.up('w');
    await p.waitForTimeout(4630);
    await snap('drone');
    await wait((n) => window.__parkour.sample().status === n, CAUGHT);
    await snap('caught');
  }
  await p.locator('#controls').click();
  await p.locator('#shuffle').click();
  await wait((seed) => window.__parkour && window.__parkour.sample().seed !== seed, result.seed);
  await snap('shuffle');
  assert.deepEqual(errors, []);
}
try {
  await course();
  console.log('PASS course, ghost, checkpoint, restart, mode and shuffle');
} catch (e) {
  console.log(e, errors, await sample().catch(() => ''));
  await snap('failed');
  process.exitCode = 1;
} finally {
  await browser.close();
}

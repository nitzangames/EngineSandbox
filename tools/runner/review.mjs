// Run against the local Vite dev server. Pass --video to export the full turntable.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

import { runners } from '../../src/walking/runner.js';

const ids = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
if (!ids.length) ids.push(runners[0].id);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const faces = process.argv.includes('--faces');
const video = process.argv.includes('--video');
try {
  for (const id of ids) {
    const runner = runners.find(r => r.id === id);
    assert.ok(runner, 'Unknown runner: ' + id);
    await review(runner);
  }
} finally {
  await browser.close();
}

async function review(runner) {
  const output = 'artifacts/' + runner.id;
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const origin = process.env.SANDBOX_URL ?? 'http://127.0.0.1:5190/';
  const route = new URL('runner-review', origin).href;
  await page.route(route, (r) => r.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }));
  await page.goto(route);
  await page.evaluate(async runner => {
    const { createPreview } = await import('/tools/runner/preview.js');
    window.renderRunner = await createPreview(runner);
  }, runner);
  const capture = async (frame) =>
    Buffer.from(await page.evaluate((i) => window.renderRunner(i), frame), 'base64');
  await mkdir(output, { recursive: true });
  await mkdir('public/characters/cards', { recursive: true });
  const card = await capture(-1);
  if (faces) {
    const sheet = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      const w = 540, h = 468;
      canvas.width = 3 * w;
      canvas.height = 3 * h;
      const ctx = canvas.getContext('2d');
      for (const [row, angle] of [0, -.75, 1.42].entries()) {
        for (const [col, blink] of [0, .5, 1].entries()) {
          const shot = window.renderRunner(0, { angle, blink });
          ctx.drawImage(shot, 0, 150, 900, 780, col * w, row * h, w, h);
        }
      }
      return canvas.toDataURL('image/jpeg', .96).split(',')[1];
    });
    await writeFile(output + '/faces.jpg', Buffer.from(sheet, 'base64'));
  }
  if (video) {
    const encoder = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '30',
        '-i',
        '-',
        '-c:v',
        'libx264',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        output + '/turntable.mp4'
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] }
    );
    const done = once(encoder, 'exit');
    try {
      for (let i = 0; i < 345; i++) {
        const bytes = await capture(i);
        if (i % 45 === 0) await writeFile(output + '/frame-' + i + '.jpg', bytes);
        if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain');
      }
    } finally {
      encoder.stdin.end();
    }
    assert.equal((await done)[0], 0);
  }
  assert.deepEqual(errors, []);
  await writeFile('public/characters/cards/' + runner.id + '.png', card);
  console.log('Rendered', runner.name);
  await page.close();
}

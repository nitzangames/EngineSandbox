// Replay the same keyboard and mouse routes at 30 fps, independent of the
// cost of encoding. The game supplies all poses and camera transforms.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rename, rm } from 'node:fs/promises';
import { PRECISION } from '../src/walking/traversal.js';

const base = process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out = 'artifacts/walking/poses';
await mkdir(out,{recursive:true});
const browser = await chromium.launch({channel:'chrome',headless:true});
const page = await browser.newPage({viewport:{width:1280,height:720}});
const {keyboard, mouse} = page;
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => {
  Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
  let id=0, start=0, tick=0, queue=new Map();
  window.requestAnimationFrame = fn => {queue.set(++id,fn); return id;};
  window.cancelAnimationFrame = i => queue.delete(i);
  window.capturePose = save => {
    start ||= performance.now();
    const now = start + tick++ * 1000/30;
    const pending = queue;
    queue = new Map();
    for (const fn of pending.values()) fn(now);
    const w = window.__walking.sample();
    return {z:w.z, height:w.y, ground:w.groundY, impact:w.impact, pad:w.launchPad,
      open:w.flight?.parachute.fill, bailed:w.flight?.bailed,
      image:save ? document.querySelector('#studio').toDataURL('image/jpeg',.95).split(',')[1] : ''};
  };
});

const encoder = spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','-',
  '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',
  out+'/review.part.mp4'],{stdio:['pipe','ignore','inherit']});
const closed = once(encoder,'close');

async function load(query) {
  await page.goto(base+'?'+query);
  await page.waitForFunction(()=>!!window.__walking,null,{polling:100});
  await frames(3,false);
}
async function frames(count, save=true) {
  let sample;
  for (let i=0;i<count;i++) {
    sample = await page.evaluate(save=>window.capturePose(save),save);
    if (save && !encoder.stdin.write(Buffer.from(sample.image,'base64'))) await once(encoder.stdin,'drain');
  }
  return sample;
}
async function button(name) {
  const b = await page.locator('#'+name).boundingBox();
  await mouse.click(b.x+b.width/2,b.y+b.height/2);
}
async function zoom(delta) {
  await mouse.move(640,360);
  await mouse.wheel(0,delta);
  await frames(12,false);
}
try {
  await load('view=portrait');
  await zoom(1090);
  await frames(145);
  console.log('Recorded standing idle');

  await load('start=hard');
  await button('side');
  await zoom(-145);
  await keyboard.down('w');
  await frames(41,false);
  assert.ok((await frames(34)).height>2);
  assert.ok((await frames(20)).impact);
  await keyboard.up('w');
  await frames(38);
  console.log('Recorded high drop and recovery');

  await load('start=trampolines');
  await keyboard.press('h');
  await button('side');
  await zoom(-290);
  await keyboard.down('w');
  await frames(23,false);
  const peak = await frames(61);
  assert.ok(peak.pad && peak.height>8);
  const landing = await frames(47);
  await keyboard.up('w');
  assert.ok(!landing.height && landing.ground>7);
  await frames(12);
  console.log('Recorded trampoline jump and rooftop landing');

  await load('start=precision');
  await button('side');
  await zoom(-105);
  await keyboard.down('Shift');
  await keyboard.down('w');
  await frames(6,false);
  let stride = await frames(19);
  for (let i=0; stride.z > -1.77 && i<8; i++) stride = await frames(1);
  await keyboard.press('Space');
  for (let i=0; !stride.impact && i<40; i++) stride = await frames(1);
  assert.equal(stride.impact,PRECISION);
  await keyboard.up('w');
  await keyboard.up('Shift');
  await frames(36);
  console.log('Recorded precision jump and two-foot stop');

  await load('start=aerobatics');
  await keyboard.press('e');
  await frames(2,false);
  await zoom(-610);
  assert.ok((await frames(61)).bailed);
  await button('side');
  await frames(55);
  await keyboard.press('Space');
  assert.equal((await frames(25)).open,1);
  await button('follow');
  await keyboard.down('a');
  await frames(55);
  await keyboard.up('a');
  await frames(15);
  console.log('Recorded free fall, deployment and bank');

  assert.deepEqual(errors,[]);
  encoder.stdin.end();
  assert.equal((await closed)[0],0);
  await rename(out+'/review.part.mp4',out+'/review.mp4');
} finally {
  if (encoder.exitCode===null) encoder.kill();
  await browser.close();
  await rm(out+'/review.part.mp4',{force:true});
}

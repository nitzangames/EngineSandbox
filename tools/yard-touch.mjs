import { chromium } from '@playwright/test';
import { SPEED_VAULT, LAZY_VAULT } from '../src/walking/vault.js';
import assert from 'node:assert/strict';
import { HANG, WALL } from '../src/walking/traversal.js';
import { drills, yardFinish, yardHeight, yardRails } from '../src/parkour/layout.js';
import { mkdir } from 'node:fs/promises';
const base = process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out = process.env.SHOTS || 'artifacts/parkour';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const input = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints });
  const snap = (name) => page.screenshot({ path: out + '/touch-' + name + '.png' });
  const point = async (sel, id = 0, dy = 0) => {
    const b = await page.locator(sel).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 390 && b.y + b.height <= 844);
    return { id, x: b.x + b.width / 2, y: b.y + b.height / 2 + dy };
  };
  const route = new URL(base);
  route.searchParams.set('start','canyon');
  await page.goto(route.href);
  await page.waitForFunction(()=>window.__walking);
  await page.tap('#yard-time');
  await page.tap('#run');
  const fits = () => page.locator('#yard-time').evaluate(el =>
    el.getBoundingClientRect().right<=innerWidth && el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight);
  assert.ok(await fits());
  await snap('canyon');
  const stick=await point('#stick',0,-33);
  const button=await point('#jump',1);
  const tap=async(direction=stick)=>{
    await send('touchStart',direction,button);
    await send('touchEnd',button);
  };
  const captures=[];
  const capture=name=>captures.push(snap(name).catch(e=>errors.push(e.message)));
  await send('touchStart',stick);
  for (let i=0;i<3;i++) {
    await page.waitForFunction(([wall,side])=>{
      const w=window.__walking.sample();
      return w.action===wall && w.nx===side && w.actionTime>.22;
    },[WALL,i===1?-1:1]);
    capture('canyon-wall-'+(i+1));
    if(i===2) break;
    if (i===0) await tap();
    else await send('touchStart',stick,button);
    await page.waitForFunction(()=>!window.__walking.sample().action);
  }
  await page.waitForFunction(()=>window.__walking.sample().vaultFromWall);
  capture('canyon-roof');
  await page.waitForFunction(()=>window.__walking.sample().vaultTime>.25);
  await send('touchEnd',button);
  for (const [i,r] of yardRails.entries()) {
    await page.waitForFunction(s=>{
      const w=window.__walking.sample();
      return -w.z>s && document.getElementById('lesson').classList.contains('release');
    },-r.z-1.72);
    capture('yard-cue-'+(i+1));
    const direction=i===1 ? {...stick,x:stick.x-33} : stick;
    if (i===1) await send('touchMove',direction);
    await tap(direction);
    await page.waitForFunction(style=>{
      const w=window.__walking.sample();
      return w.vaultStyle===style && w.vaultTime>.31 && w.vaultTime<.80;
    },[SPEED_VAULT,LAZY_VAULT][i]);
    if (i===1) await send('touchMove',stick);
    capture('yard-contact-'+(i+1));
  }
  await page.waitForFunction(end=>-window.__walking.sample().z>end+.12,yardFinish);
  await send('touchEnd');
  await Promise.all(captures);
  await snap('yard-finish');
  assert.ok(await fits());
  assert.equal(await page.evaluate(()=>window.__walking.sample().groundY),yardHeight);
  assert.match(await page.locator('#yard-time').textContent(),/New best/);
  await page.tap('#lesson');
  await page.waitForFunction(()=>window.__walking.sample().z===2);
  route.searchParams.set('start','hang');
  await page.goto(route.href);
  await page.waitForFunction(()=>window.__walking);
  await send('touchStart',stick);
  await page.waitForFunction(()=>window.__walking.sample().climbReady);
  // Release both controls at the lip. Keeping forward requests a pull-up.
  await send('touchStart',stick,button);
  await send('touchEnd');
  await page.waitForFunction(mode=>window.__walking.sample().action===mode,HANG);
  const right=await point('#stick');
  right.x+=34;
  await send('touchStart',right);
  await page.waitForFunction(x=>window.__walking.sample().x>x+.64,drills.hang.x);
  await send('touchEnd');
  await snap('ledge-shimmy');
  assert.equal(await page.evaluate(()=>window.__walking.sample().action),HANG);
  await page.tap('#jump');
  await page.waitForFunction(()=>window.__walking.sample().groundY>1.76);
  for (const start of ['ladder','high-wall']) {
    route.searchParams.set('start',start);
    await page.goto(route.href);
    await page.waitForFunction(()=>window.__walking);
    const forward = await point('#stick',0,-33), climb = await point('#jump',1);
    await send('touchStart',forward);
    await page.waitForFunction(()=>window.__walking.sample().climbReady);
    await send('touchStart',forward,climb);
    await page.waitForFunction(()=>window.__walking.sample().climbFace>=0);
    await send('touchEnd',forward);
    await page.waitForFunction(()=>window.__walking.sample().y>1);
    await snap(start);
    await page.waitForFunction(()=>window.__walking.sample().vaultTime<.5);
    await send('touchEnd');
    await page.waitForFunction(()=>window.__walking.sample().groundY>6 && !window.__walking.sample().y);
    await snap(start+'-top');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS touch wall transfers, held pull-up, timed vaults, restart, ledge shuffle, ladder and high wall');
} finally {
  await browser.close();
}

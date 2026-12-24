import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { HANG, LEDGE_JUMP, WALL, REACH, SWING } from '../src/walking/traversal.js';
import { TURN_END } from '../src/walking/wallTurn.js';
import { turnLips, kickStart, kickEnd, ascentLedges, swingLine } from '../src/parkour/layout.js';
import { mkdir } from 'node:fs/promises';
const base = process.env.PARKOUR_URL || 'http://127.0.0.1:5190/parkour/';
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
  await page.goto(base);
  await page.waitForFunction(() => window.__parkour);
  await snap('start');
  const right = await point('#pad');
  right.x += 33;
  await page.tap('#strafe');
  await send('touchStart',right);
  await page.waitForFunction(() => window.__parkour.sample().rightStep > .98);
  await snap('strafe');
  await send('touchEnd');
  await page.tap('#strafe');
  await send('touchStart',right);
  await page.waitForFunction(() => Math.sin(window.__parkour.sample().yaw) > .999);
  await snap('adventure');
  await send('touchEnd');
  await page.tap('#restart');
  await page.waitForFunction(() => window.__parkour.sample().time === 0);
  await page.tap('#sprint');
  const stick = await point('#pad', 0, -31);
  const jump = await point('#jump', 1);
  await send('touchStart', stick);
  await page.waitForFunction(() => {
    const w = window.__parkour.sample();
    return w.speed > 4.1 && w.z < -w.leg.mark;
  });
  await send('touchStart', stick, jump);
  await send('touchEnd', jump);
  await page.waitForFunction(() => window.__parkour.sample().y > 0.27);
  await snap('leap');
  await page.waitForFunction(() => window.__parkour.sample().stage === 1);
  await send('touchEnd');
  assert.equal(await page.locator('#grip').count(), 0);
  await page.tap('#retry');
  await page.waitForFunction(() => window.__parkour.sample().penalty === 120);
  await page.tap('#controls');
  await snap('menu');
  assert.ok(await page.evaluate(() => window.__parkour.sample().paused));
  await page.tap('#resume');
  await page.tap('#restart');
  await page.waitForFunction(() => window.__parkour.sample().time === 0);
  // Cross three alternating faces, then run up the high wall.
  const route = new URL(base);
  route.searchParams.set('seed', '1');
  route.searchParams.set('walls', '1');
  await page.goto(route.href);
  await page.waitForFunction(() => window.__parkour);
  await page.tap('#sprint');
  await send('touchStart', stick);
  for (let i = 0; i < 3; i++) {
    await page.waitForFunction(([action, nx]) => {
      const w = window.__parkour.sample();
      return w.action === action && w.nx === nx && w.actionTime > .24;
    }, [WALL, i === 1 ? -1 : 1]);
    await snap('wall-' + (i + 1));
    if (i === 2) break;
    await send('touchStart', stick, jump);
    await send('touchEnd', jump);
    await page.waitForFunction(() => !window.__parkour.sample().action);
  }
  await page.waitForFunction(() => window.__parkour.sample().stage === 1);
  await page.waitForFunction(action => window.__parkour.sample().action === action, REACH);
  await snap('grip');
  await page.waitForFunction(() => window.__parkour.sample().stage === 2);
  await send('touchEnd');
  await snap('roof');
  // Seed 2 starts with the bar. Stop completely, then rebuild the swing.
  route.searchParams.set('seed', '2');
  route.searchParams.delete('walls');
  await page.goto(route.href);
  await page.waitForFunction(() => window.__parkour);
  await page.tap('#sprint');
  await send('touchStart', stick);
  await page.waitForFunction(() => {
    const w = window.__parkour.sample();
    return -w.z >= w.leg.mark;
  });
  await send('touchStart', stick, jump);
  await send('touchEnd', jump);
  await page.waitForFunction(action => window.__parkour.sample().action === action, SWING);
  await send('touchEnd');
  await page.waitForFunction(action => {
    const w = window.__parkour.sample();
    return w.action === action && w.actionTime > 1.3 && !w.swingRate && !w.swingAngle;
  }, SWING);
  await snap('hang');
  await send('touchStart', await point('#pad', 0, 31));
  await page.waitForFunction(() => window.__parkour.sample().swingAngle < -0.8);
  await send('touchMove', stick);
  for (let i = 0; i < swingLine.count; i++) {
    await page.waitForFunction(action => {
      const w = window.__parkour.sample();
      return w.action === action && w.swingAngle > .36 && w.swingRate > 0;
    }, SWING);
    await send('touchStart', stick, jump);
    await send('touchEnd', jump);
    await page.waitForFunction(() => !window.__parkour.sample().action);
  }
  await page.waitForFunction(() => window.__parkour.sample().stage === 1);
  await send('touchEnd');
  await page.tap('#restart');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await snap('wide');
  await page.setViewportSize({width:390,height:844});
  await page.goto(new URL('../walking/?start=ledges',base).href);
  await page.waitForFunction(n=>window.__walking?.sample().action===n,HANG);
  await snap('ledge-start');
  const launch=await point('#jump',1);
  for (let i=1;i<=3;i++) {
    const move=await point('#stick');
    if (i<3) move.x-=30;
    else move.y+=30;
    await send('touchStart',move);
    await send('touchStart',move,launch);
    await page.waitForFunction(n=>window.__walking.sample().action===n,LEDGE_JUMP);
    if (i<3) {
      await send('touchEnd');
      await page.waitForFunction(n=>{
        const w=window.__walking.sample();
        return w.action===n && w.actionTime>.15;
      },HANG);
      assert.equal(await page.evaluate(()=>window.__walking.sample().vaultTop),ascentLedges[i].frontY);
      await snap('ledge-'+i);
    } else {
      await send('touchEnd',move);
      await page.waitForFunction(y=>window.__walking.sample().groundY===y,ascentLedges[3].frontY);
      await send('touchEnd');
      await page.waitForFunction(()=>document.querySelector('#lesson').textContent.includes('Summit'));
      await snap('summit');
    }
  }
  console.log('PASS mobile ledge jumps and summit');
  await page.goto(new URL('../walking/?start=corner',base).href);
  await page.waitForFunction(()=>window.__walking);
  const drive=await point('#stick',0,-32), push=await point('#jump',1);
  await send('touchStart',drive);
  await page.waitForFunction(()=>window.__walking.sample().turnAngle>.25);
  await snap('corner');
  await page.waitForFunction(d=>window.__walking.sample().turnTravel>d,TURN_END+(kickStart+kickEnd)*.5);
  await send('touchStart',drive,push);
  await page.waitForFunction(()=>window.__walking.sample().wallKick>.4);
  await send('touchEnd',push);
  await page.waitForFunction(n=>window.__walking.sample().action===n,HANG);
  await send('touchEnd');
  await snap('corner-grip');
  const left=await point('#stick');
  left.x-=32;
  await send('touchStart',left);
  await send('touchStart',left,push);
  await page.waitForFunction(n=>window.__walking.sample().action===n,LEDGE_JUMP);
  await send('touchEnd',left);
  await page.waitForFunction(y=>window.__walking.sample().groundY===y,turnLips[1].frontY);
  await send('touchEnd');
  await snap('corner-finish');
  console.log('PASS mobile corner, wall kick, catch and held jump');
  assert.deepEqual(errors, []);
  console.log('PASS mobile stick, sprint, running jump, two wall kicks and pull-up, bar hang, pump, three releases, checkpoint, pause, new run');
} finally {
  await browser.close();
}

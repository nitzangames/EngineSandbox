// Run against a local Vite server. Navigate using the same links and controls as a player.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { runners } from '../../src/walking/runner.js';

// Keep the full live-switch sequence even when a pass targets the new costumes.
const mascotsOnly = process.argv.includes('--mascots');
const base = process.env.SANDBOX_URL ?? 'http://127.0.0.1:5190/';
const out = 'artifacts/characters';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const { mouse, keyboard } = page;
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }));
const snap = name => page.screenshot({ path: out + '/' + name + '.jpg', quality: 93 });
const ready = async (id, expected = [id]) => {
  await page.waitForFunction(id => (window.__walking ?? window.__parkour)?.sample().character === id, id);
  await page.waitForTimeout(520);
  const assets = await page.evaluate(() => performance.getEntriesByType('resource').map(r => new URL(r.name).pathname));
  assert.deepEqual(runners.filter(r => assets.includes('/characters/' + r.id + '.glb')).map(r => r.id), expected);
};
async function openPicker(view = page) {
  if (view === page) await view.click('#character');
  else await view.tap('#character');
  await view.waitForFunction(() => [...document.querySelectorAll('.roster img')].every(img => img.naturalWidth));
  assert.equal(await view.locator('#characters canvas').count(), 0);
  assert.equal(await view.locator('.roster a').count(), runners.length);
  assert.equal(await view.locator('.roster [aria-current]').count(), 1);
  assert.ok(await view.locator('.roster [aria-current]').evaluate(link => {
    const bounds = link.parentElement.getBoundingClientRect();
    const rect = link.getBoundingClientRect();
    return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
  }), 'Selected runner stays visible');
  assert.ok(await view.locator('#characters').evaluate(d => d.scrollWidth <= d.clientWidth));
  // The rendered card has a transparent border above the hair and below the shoes.
  assert.ok(await view.locator('.roster img').evaluateAll(images => images.every(image => {
    const card = image.parentElement.getBoundingClientRect();
    const body = image.getBoundingClientRect();
    return body.top + .05 * body.height >= card.top && body.bottom - .03 * body.height <= card.bottom;
  })), 'Full figures fit inside the picker');
}
async function drag(dx, dy = 0) {
  await mouse.move(460, 420);
  await mouse.down();
  await mouse.move(460 + dx, 420 + dy, { steps: 5 });
  await mouse.up();
  await page.waitForTimeout(440);
}
const camera = () => page.evaluate(() => {
  const { viewAngle, viewPitch, cameraDistance, x, z } = window.__walking.sample();
  return [performance.timeOrigin, viewAngle, viewPitch, cameraDistance, x, z];
});
try {
  await page.goto(new URL('?view=portrait', base).href);
  await ready('breakwater');
  await drag(60, 8);
  await mouse.wheel(0, 1110);
  await page.waitForFunction(() => window.__walking.sample().cameraDistance > 4);
  await page.waitForTimeout(520);
  const loaded = ['breakwater'];
  await snap('breakwater-body');
  for (const { id, name, theme } of runners.slice(1)) {
    await openPicker();
    const before = await camera();
    if (id === 'mira') {
      await snap('picker');
      await page.click('.roster-jump');
      assert.equal(await page.locator('.roster a:focus strong').textContent(), runners.find(r => r.theme).name);
      await snap('picker-mascots');
      await page.click('.roster-jump');
      assert.equal(await page.locator('.roster a:focus strong').textContent(), runners[0].name);
      await keyboard.press('ArrowDown');
      assert.equal(await page.locator('.roster a:focus strong').textContent(), runners[5].name);
      await keyboard.press('ArrowUp');
      await keyboard.press('ArrowRight');
      await keyboard.press('Enter');
    } else {
      await page.getByRole('link', { name: new RegExp(name) }).click();
    }
    loaded.push(id);
    await ready(id, loaded);
    const after = await camera();
    assert.ok(after.every((value, i) => Math.abs(value - before[i]) < .003), 'Camera and scene stay in place');
    assert.equal(await page.locator('#orbit').getAttribute('aria-pressed'), 'true');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'portrait');
    assert.equal(new URL(page.url()).searchParams.get('character'), id);
    if (mascotsOnly && !theme) continue;
    await snap(id + '-body');
    await mouse.move(460, 420);
    await mouse.wheel(0, -1110);
    await drag(-60, -8);
    await snap(id + '-portrait');
    await drag(60);
    await snap(id + '-front');
    await drag(110, 130);
    await snap(id + '-shoulder');
    await drag(86, -130);
    await snap(id + '-left');
    await drag(-392);
    await snap(id + '-right');
    await drag(-196);
    await snap(id + '-rear');
    await mouse.wheel(0, 1110);
    await drag(392, 8);
    await page.waitForTimeout(440);
    console.log('PASS', id, 'live switch, camera, portrait, orbit');
  }
  for (const { id, theme } of runners.slice(1)) {
    if (mascotsOnly && !theme) continue;
    await page.goto(new URL('?character=' + id, base).href);
    await ready(id);
    await page.click('#follow');
    await keyboard.down('w');
    await page.waitForFunction(() => window.__walking.sample().z < -.95);
    await snap(id + '-jog');
    await keyboard.up('w');
    await keyboard.press('c');
    await page.waitForFunction(() => window.__walking.sample().crouch === 1);
    await snap(id + '-crouch');
    console.log('PASS', id, 'jog, crouch');
  }
  await page.click('#side');
  await page.waitForTimeout(900);
  await openPicker();
  const low = await camera();
  await page.getByRole('link', { name: /Hana/ }).click();
  await ready('hana', ['hana', runners.at(-1).id]);
  const side = await camera();
  assert.ok(side.every((value, i) => Math.abs(value - low[i]) < .003), 'Keep the current side view and position');
  assert.ok(await page.evaluate(() => {
    const state = window.__walking.sample();
    return state.sideView && state.crouch === 1;
  }));
  await snap('hana-side-crouch');
  await page.selectOption('#drill', 'cars');
  await page.waitForURL(/start=cars/);
  await ready('hana');
  await keyboard.press('e');
  await page.waitForFunction(() => window.__walking.sample().cars.stage === 'drive');
  await openPicker();
  await page.getByRole('link', { name: /Jules/ }).click();
  await ready('jules', ['hana', 'jules']);
  assert.equal(await page.evaluate(() => window.__walking.sample().cars.stage), 'drive');
  await keyboard.press('e');
  await page.waitForFunction(() => window.__walking.sample().cars.stage === 'exit' && window.__walking.sample().cars.progress < .55);
  await snap('jules-exit');
  await page.waitForFunction(() => window.__walking.sample().cars.vehicle === -1);
  console.log('PASS side view, crouch, driver change and exit');
  await page.selectOption('#drill', 'stairs');
  await page.waitForURL(/start=stairs/);
  await ready('jules');
  await page.click('#follow');
  await keyboard.down('w');
  await page.waitForFunction(() => window.__walking.sample().groundY > .5);
  await snap('jules-stairs');
  await keyboard.up('w');
  await page.getByRole('link', { name: /Rooftops/ }).click();
  await page.waitForURL(/parkour/);
  await ready('jules');
  await drag(40, 22);
  await mouse.wheel(0, 260);
  await page.waitForTimeout(1000);
  const roofCamera = () => page.evaluate(() => {
    const { cameraYaw, boom } = window.__parkour.sample();
    return [performance.timeOrigin, cameraYaw, boom];
  });
  const roof = await roofCamera();
  await keyboard.press('h');
  await openPicker();
  await page.getByRole('link', { name: /Hana/ }).click();
  await ready('hana', ['hana', 'jules']);
  assert.ok((await roofCamera()).every((value, i) => Math.abs(value - roof[i]) < .01), 'Rooftop camera stays in place');
  await keyboard.down('Shift');
  await keyboard.down('w');
  await page.waitForFunction(() => window.__parkour.sample().speed > 4);
  await snap('hana-rooftops');
  await keyboard.up('w');
  await keyboard.up('Shift');
  const phone = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  await phone.goto(new URL('walking/?character=unknown', base).href);
  await phone.waitForFunction(() => window.__walking?.sample().character === 'breakwater');
  assert.ok(await phone.getByRole('link', { name: /Rooftops/ }).isVisible());
  await openPicker(phone);
  await phone.screenshot({ path: out + '/phone-picker.png' });
  await phone.tap('.roster-jump');
  await phone.screenshot({ path: out + '/phone-mascots.png' });
  await phone.locator('.roster a').last().tap();
  await phone.waitForFunction(id => window.__walking?.sample().character === id, runners.at(-1).id);
  await openPicker(phone);
  await phone.screenshot({ path: out + '/phone-last.png' });
  await phone.getByRole('link', { name: /Mira/ }).tap();
  await phone.waitForFunction(() => window.__walking?.sample().character === 'mira');
  await phone.waitForTimeout(450);
  await phone.screenshot({ path: out + '/phone.png' });
  assert.deepEqual(errors, []);
  await phone.route('**/characters/soren.glb', r => r.abort());
  await openPicker(phone);
  await phone.getByRole('link', { name: /Soren/ }).tap();
  await phone.getByText(/Could not load Soren/).waitFor();
  assert.equal(await phone.evaluate(() => window.__walking.sample().character), 'mira');
  assert.equal(new URL(phone.url()).searchParams.get('character'), 'mira');
  await phone.goto(new URL('parkour/?character=soren&seed=17', base).href);
  await phone.getByRole('link', { name: 'Return to Breakwater' }).tap();
  await phone.waitForFunction(() => window.__parkour?.sample().character === 'breakwater');
  assert.equal(new URL(phone.url()).searchParams.get('seed'), '17');
  console.log('PASS drill and course links, rooftop selection, mobile and unknown character fallback');
} catch (error) {
  console.error(errors);
  await snap('picker-failure');
  throw error;
} finally {
  await browser.close();
}

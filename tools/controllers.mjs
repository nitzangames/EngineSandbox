// Test the real links, from the picker through a few steps and back.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const home = process.env.CONTROLLERS_URL || 'http://127.0.0.1:5190/engine-sandbox/';
const output = 'artifacts/controllers';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1366, height:820}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  await page.goto(home);
  const picker = page.locator('.controllers');
  await picker.waitFor();
  const profiles = ['adventure', 'shooter', 'explorer', 'cover'];
  assert.equal(await picker.locator('a').count(), profiles.length);
  assert.equal(await page.locator('.games a').count(), 5);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path:output+'/home.jpg',fullPage:true});
  for (const profile of profiles) {
    const link = picker.locator('[data-profile="'+profile+'"]');
    if (profile === 'adventure') {
      await page.keyboard.press('ArrowRight');
      assert.ok(await link.evaluate(a => a === document.activeElement));
      await page.keyboard.press('Enter');
    } else await link.click();
    await page.waitForFunction(() => window.__walking?.sample(), undefined, {timeout:60000});
    const start = await page.evaluate(() => window.__walking.sample());
    assert.equal(start.profile, profile);
    await page.keyboard.down('w');
    await page.waitForFunction(({x,z}) => {
      const s = window.__walking.sample();
      return Math.hypot(s.x-x, s.z-z) > .35;
    }, {x:start.x,z:start.z});
    await page.keyboard.up('w');
    await page.screenshot({path:output+'/'+profile+'.jpg'});
    if (profile === 'explorer') {
      await page.setViewportSize({width:390,height:844});
      const header = await page.locator('.heading').boundingBox();
      const clock = await page.locator('#yard-time').boundingBox();
      const stage = await page.locator('#passage-stage').boundingBox();
      assert.ok(header.y + header.height <= Math.min(clock.y,stage.y));
      assert.ok(clock.x + clock.width <= stage.x);
      await page.screenshot({path:output+'/mobile-ruins.jpg'});
      await page.setViewportSize({width:1366,height:820});
    }
    await page.locator('#controllers').click();
    await picker.waitFor();
    console.log('PASS',profile,start.character,'move and return');
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => Promise.all(Array.from(document.images, image => image.decode())));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({path:output+'/mobile.jpg',fullPage:true});
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

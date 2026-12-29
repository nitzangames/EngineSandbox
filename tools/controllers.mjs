// Test the real links, from the picker through a few steps and back.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { yardHeight } from '../src/parkour/layout.js';

const home = process.env.CONTROLLERS_URL || 'http://127.0.0.1:5190/engine-sandbox/';
const output = 'artifacts/controllers';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1366, height:820}});
  await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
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
      // The original menu marked Kong, Lazy, Slide and Rebound. Only Kong should disappear.
      await page.evaluate(()=>sessionStorage.setItem('studio.moves.adventure',(1<<1)|(1<<2)|(1<<3)|(1<<19)));
      await page.keyboard.press('ArrowRight');
      assert.ok(await link.evaluate(a => a === document.activeElement));
      await page.keyboard.press('Enter');
    } else await link.click();
    await page.waitForFunction(() => window.__walking?.sample(), undefined, {timeout:60000});
    const start = await page.evaluate(() => window.__walking.sample());
    assert.equal(start.profile, profile);
    assert.equal(new URL(page.url()).searchParams.get('start'), {
      adventure:'canyon',shooter:'drop',explorer:'ruins',cover:'squad'
    }[profile]);
    await page.locator('#move-guide').waitFor();
    assert.ok(await page.locator('#moves option').count()>8);
    if(profile==='adventure'){
      assert.equal(start.route.stage,'speed');
      assert.equal(start.groundY,yardHeight);
      const menu=await page.locator('#moves option').allTextContents();
      assert.match(menu[0],/3 \/ 19$/);
      assert.deepEqual(menu.filter(label=>label.startsWith('✓')),['✓  Lazy vault','✓  Slide','✓  Rebound']);
      assert.deepEqual(await page.locator('#route-stage option').evaluateAll(options=>
        options.slice(0,3).map(o=>o.value)),['speed','lazy','slide']);
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await page.waitForFunction(()=>window.__walking.sample().z<=-25.3);
      await page.keyboard.press('Space');
      await page.waitForFunction(()=>[...document.querySelectorAll('#moves option')].some(o=>o.textContent.includes('✓  Speed vault')));
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await page.screenshot({path:output+'/vault.jpg'});
      await page.keyboard.press('r');
      await page.waitForFunction(z=>window.__walking.sample().z===z,start.z);
      console.log('PASS speed vault and course restart');
    }
    if(profile==='shooter'){
      assert.ok(start.drop.air && start.y>20 && !start.drop.started);
      assert.equal(start.squad.rivals.length,3);
      assert.ok(!start.world);
      await page.keyboard.down('Space');
      await page.waitForFunction(()=>!window.__walking.sample().drop.air);
      await page.keyboard.up('Space');
      await page.waitForFunction(()=>[...document.querySelectorAll('#moves option')].some(o=>o.textContent.includes('✓  Parachute glide')));
      await page.screenshot({path:output+'/touchdown.jpg'});
      await page.mouse.move(700,410);
      await page.mouse.down({button:'right'});
      await page.mouse.down();
      await page.waitForFunction(()=>window.__walking.sample().equipment.shots>0);
      await page.mouse.up();
      await page.mouse.up({button:'right'});
      await page.locator('#moves').selectOption({label:'Slide'});
      await page.waitForURL(url=>url.searchParams.get('line')==='slide');
      await page.waitForFunction(()=>window.__walking?.sample()?.drop && !window.__walking.sample().drop.air);
      assert.equal(await page.evaluate(()=>window.__walking.sample().character),start.character);
      assert.match(await page.locator('#moves option').filter({hasText:'Parachute glide'}).innerText(),/✓/);
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await page.waitForFunction(()=>window.__walking.sample().z<10.52);
      await page.keyboard.press('c');
      await page.waitForFunction(()=>window.__walking.sample().z<6.8);
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      assert.ok(await page.locator('#moves option').filter({hasText:'Slide'}).innerText().then(text=>text.includes('✓')));
      console.log('PASS drop, shoot, select a move, slide through the shutter and track both moves');
    }
    if(profile==='cover'){
      assert.equal(start.squad.rivals.length,3);
      await page.keyboard.press('e');
      await page.waitForFunction(()=>window.__walking.sample().cover.active>=0);
      await page.mouse.down({button:'right'});
      await page.waitForFunction(()=>document.querySelector('#move-guide strong').textContent==='Peek');
      await page.mouse.up({button:'right'});
      await page.keyboard.press('e');
      await page.waitForFunction(()=>window.__walking.sample().cover.active<0);
      console.log('PASS cover and peek');
    }
    const before=await page.evaluate(()=>window.__walking.sample());
    await page.keyboard.down(profile==='cover'?'s':'w');
    await page.waitForFunction(({x,z}) => {
      const s = window.__walking.sample();
      return Math.hypot(s.x-x, s.z-z) > .35;
    }, {x:before.x,z:before.z});
    await page.keyboard.up(profile==='cover'?'s':'w');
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

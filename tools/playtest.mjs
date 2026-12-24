// Exercise the published entry points. Use the read-only sample to time inputs.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { studioShops, doorway } from '../src/shops.js';
import { beam, vaultRail } from '../src/walking/course.js';
import { studioRamp } from '../src/walking/ground.js';
import { VAULT_END } from '../src/walking/vault.js';
import { HANG } from '../src/walking/traversal.js';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out='artifacts/playtest';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:800}});
await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
const {keyboard,mouse}=page;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const until=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:12000});
const read=()=>page.evaluate(()=>window.__walking.sample());
const snap=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:92});
async function load(path='') {
  await page.goto(new URL(path,base).href);
  await until(()=>window.__walking);
  assert.ok(await page.locator('#studio').isVisible());
}
try {
  await load();
  assert.equal(await page.inputValue('#drill'),'');
  assert.equal((await read()).profile,'shooter');
  assert.equal(await page.locator('#drill optgroup[label="Adventure"] option[value="wall"]').count(),1);
  assert.equal(await page.locator('#drill option[value="doors"]').count(),1);
  await snap('practice-floor');
  await mouse.move(640,400);
  await keyboard.press('l');
  await until(()=>document.pointerLockElement===document.querySelector('#studio'));
  await mouse.move(770,460,{steps:6});
  await until(()=>window.__walking.sample().viewAngle< -1);
  const look=await read();
  assert.ok(look.viewAngle> -1.06 && look.viewPitch>.4);
  await snap('free-look');
  await keyboard.press('Escape');
  await until(()=>!document.pointerLockElement);
  await mouse.move(640,400,{steps:5});
  assert.ok((await read()).viewAngle< -1);
  await keyboard.press('r');
  await until(()=>Math.abs(window.__walking.sample().viewAngle)<.01);
  console.log('PASS Free look without a weapon, single mouse sensitivity and Escape');
  await keyboard.down('w');
  await until(()=>{const s=window.__walking.sample();return s.z< -3.65 && !s.speed;});
  await keyboard.press('c');
  await until(z=>window.__walking.sample().z<z+.1,beam.z);
  await keyboard.up('w');
  await keyboard.press('c');
  await keyboard.press('Space');
  await until(()=>window.__walking.sample().speed===0);
  assert.equal((await read()).crouch,1);
  await snap('under-beam');
  await keyboard.down('w');
  await until(z=>{const s=window.__walking.sample();return s.z<z-1 && s.crouch===0;},beam.z);
  await keyboard.up('w');
  console.log('PASS Practice floor, blocked stand and crouch exit');

  await page.selectOption('#drill','stairs');
  await page.waitForURL('**/?start=stairs');
  await until(()=>window.__walking);
  await keyboard.down('w');
  await until(()=>window.__walking.sample().groundY>.4);
  await snap('stairs');
  await until(()=>window.__walking.sample().groundY>.89);
  await until(z=>window.__walking.sample().z<z-.6,studioRamp.back);
  await keyboard.up('w');
  assert.equal((await read()).groundY,0);
  console.log('PASS Drill selection, stairs and ramp');

  await load('?start=vault');
  await keyboard.down('w');
  await until(()=>window.__walking.sample().vaultReady);
  await keyboard.press('Space');
  await until(()=>{const t=window.__walking.sample().vaultTime;return t>.28 && t<.55;});
  await snap('rail');
  await until(z=>window.__walking.sample().z<z-1,vaultRail.z);
  await keyboard.up('w');
  await load('?start=platform');
  await keyboard.down('w');
  await until(()=>{const s=window.__walking.sample();return s.vaultReady && s.speed<.001;});
  await keyboard.up('w');
  await keyboard.press('Space');
  await until(()=>{const s=window.__walking.sample();return s.vaultOnto && s.vaultTime>.2 && s.vaultTime<.48;});
  await snap('mantle');
  await until(end=>{const s=window.__walking.sample();return s.vaultTime===end && s.groundY>.89;},VAULT_END);
  console.log('PASS Rail vault and platform mantle');

  await page.selectOption('#drill','lower');
  await page.waitForURL('**/?start=lower');
  await until(()=>window.__walking?.sample().profile==='adventure');
  assert.ok(await page.locator('#lower').isVisible());
  await keyboard.press('f');
  await until(h=>window.__walking.sample().action===h,HANG);
  await snap('adventure-hang');
  await page.selectOption('#drill','tall-platform');
  await page.waitForURL('**/?start=tall-platform');
  await until(()=>window.__walking?.sample().profile==='shooter');
  assert.ok(await page.locator('#lower').isHidden());
  await page.click('#keys');
  assert.doesNotMatch(await page.locator('#bindings').innerText(),/shimmy|lower|ledge jump/i);
  await snap('shooter-controls');
  await page.click('#keys');
  await keyboard.down('w');
  await until(()=>window.__walking.sample().climbReady);
  await keyboard.press('Space');
  await keyboard.up('w');
  await until(end=>{const s=window.__walking.sample();return !s.action && s.vaultTime===end && s.groundY>1.7;},VAULT_END);
  await snap('shooter-pull-up');
  console.log('PASS Adventure ledge hang and Shooter pull-up after releasing movement and Jump');

  await load('walking/?start=doors&gear=1');
  const front=studioShops()[0].entrances[0].z;
  async function fire() {
    const count=(await read()).equipment.shots;
    await mouse.move(640,400);
    await mouse.down({button:'right'});
    await until(()=>window.__walking.sample().equipment.focus===1);
    await mouse.click(640,400);
    await until(n=>window.__walking.sample().equipment.shots>n,count);
    await mouse.up({button:'right'});
    return (await read()).equipment.shotZ;
  }
  assert.ok(Math.abs(await fire()-(front+doorway.depth/2))<.01);
  await keyboard.down('w');
  await until(z=>window.__walking.sample().z<z+1.8,front);
  await keyboard.up('w');
  await keyboard.press('e');
  await until(()=>window.__walking.sample().doors[0]===1);
  assert.ok(await fire()<front-2);
  await keyboard.down('w');
  await until(z=>window.__walking.sample().z<z-.9,front);
  await keyboard.up('w');
  await until(()=>!window.__walking.sample().speed);
  await keyboard.press('e');
  await until(()=>window.__walking.sample().doors[0]===0);
  const inside=await read();
  assert.ok(inside.cameraDistance<front-inside.z+.1);
  await snap('camera-inside');
  console.log('PASS /walking/ alias, shots through open doors only and camera collision');

  // Embedded browsers can deny pointer lock even after a user gesture.
  await page.addInitScript(()=>{
    Element.prototype.requestPointerLock=()=>Promise.reject(new DOMException('Blocked','SecurityError'));
  });
  await load('?start=heights');
  await page.click('#orbit');
  await page.click('#mouse-look');
  await until(()=>document.querySelector('#mouse-look').textContent.includes('Cursor'));
  await mouse.move(650,400);
  await page.waitForTimeout(500);
  const before=(await read()).viewAngle;
  assert.ok(Math.abs(before)<.01,'entering the scene from the controls must not swing the camera');
  await keyboard.down('w');
  await mouse.move(790,460,{steps:6});
  await until(angle=>window.__walking.sample().viewAngle<angle-1,before);
  await until(()=>window.__walking.sample().z< -1.3);
  await keyboard.up('w');
  assert.ok(Math.abs((await read()).x+16)<.01,'orbit preserves movement heading');
  await snap('cursor-look');
  await keyboard.press('Escape');
  await until(()=>document.querySelector('#mouse-look').ariaPressed==='false');
  console.log('PASS Free orbit and Escape with pointer lock denied');
  assert.deepEqual(errors,[]);
} catch (error) {
  console.error(errors,page.url());
  await snap('failure');
  throw error;
} finally {
  await browser.close();
}

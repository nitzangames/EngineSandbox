// Exercise real Studio controls. The sample is read only, for timing and assertions.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { VAULT_END } from '../src/walking/vault.js';
import { CLIMB } from '../src/walking/explorer.js';

const root=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/climbing';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
async function studio(options) {
  const p=await browser.newPage(options);
  p.setDefaultTimeout(18000);
  p.on('pageerror',e=>errors.push(e.message));
  return p;
}
const shot=(p,name)=>p.screenshot({path:out+'/'+name+'.jpg',quality:94});
const loaded=p=>p.waitForFunction(()=>window.__walking?.sample().profile==='explorer');
const at=(p,n)=>p.waitForFunction(id=>window.__walking.sample().holdId===id,n);
const top=p=>p.waitForFunction(end=>{
  const w=window.__walking.sample();
  return w.groundY>5.5 && !w.y && w.vaultTime===end;
},VAULT_END);
async function desktop() {
  const p=await studio({viewport:{width:1200,height:768}});
  const {keyboard:k,mouse:m}=p;
  await p.goto(root);
  await p.selectOption('#drill','climbing');
  await loaded(p);
  if (process.env.CLIMB_WALL) {
    const layout=process.env.CLIMB_WALL;
    await p.selectOption('#climb-layout select',layout);
    await p.waitForURL(url=>url.searchParams.get('wall')===layout);
    await loaded(p);
  }
  await shot(p,'wall');
  async function approach() {
    await k.down('w');
    await p.waitForFunction(()=>window.__walking.sample().z<.56);
    await k.up('w');
    await k.press('Space');
    await p.waitForFunction(n=>{const w=window.__walking.sample();return w.action===n && w.actionTime>.42;},CLIMB);
  }
  await approach();
  await p.click('#side');
  await p.waitForTimeout(550);
  await shot(p,'side');
  await p.click('#follow');
  await k.down('w');
  await p.waitForFunction(()=>window.__walking.sample().aimHold===1);
  await p.waitForTimeout(530);
  await shot(p,'preview');
  await k.down('Space');
  await p.waitForFunction(()=>{const w=window.__walking.sample();return w.longReach && w.transfer>.49;});
  await shot(p,'leap');
  await p.waitForFunction(()=>window.__walking.sample().vaultTime<.95);
  await k.up('Space'); await k.up('w');
  await shot(p,'pull');
  await top(p);
  await shot(p,'summit');
  await k.press('r');
  await p.waitForFunction(()=>window.__walking.sample().z>4);
  await approach();
  await k.down('w');
  await k.down('Space');
  await p.waitForFunction(()=>window.__walking.sample().nextHold===2);
  await k.up('Space'); await k.up('w');
  await at(p,2);
  await k.down('d');
  await p.waitForFunction(()=>window.__walking.sample().aimHold===9);
  await shot(p,'fork');
  await k.down('Space');
  await p.waitForFunction(()=>{const w=window.__walking.sample();return w.holdId===12 && w.transfer>.415;});
  await shot(p,'corner');
  await p.waitForFunction(()=>window.__walking.sample().nextHold===15);
  await k.up('Space'); await k.up('d');
  await p.waitForFunction(()=>window.__walking.sample().nextHold<0);
  await m.move(670,420); await m.down({button:'right'});
  await m.move(875,450,{steps:10});
  await p.waitForTimeout(400);
  await shot(p,'orbit');
  await m.up({button:'right'});
  await k.down('w'); await k.down('Space');
  await p.waitForFunction(()=>window.__walking.sample().vaultTime<.95);
  await k.up('Space'); await k.up('w');
  await top(p);
  await shot(p,'side-summit');
  await p.selectOption('#climb-layout select','reach');
  await p.waitForURL(/wall=reach/); await loaded(p);
  await p.click('#compare');
  await p.waitForFunction(()=>window.__walking.sample().comparison);
  await p.click('#pace');
  assert.equal(await p.getAttribute('#pace','aria-pressed'),'true');
  await approach();
  await k.down('w'); await k.down('Space');
  await at(p,3);
  await k.up('w'); await k.up('Space');
  await p.waitForFunction(()=>window.__walking.sample().nextHold<0);
  await shot(p,'comparison');
  await p.click('#pace');
  await k.press('c');
  await p.waitForFunction(()=>{const w=window.__walking.sample();return !w.y && !w.action;});
  await shot(p,'drop');
  await p.close();
  console.log('PASS keyboard, orbit, both summits, layout change, rig comparison and drop');
}

async function touch() {
  const p=await studio({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await p.goto(new URL('?start=climbing&wall=compact&character=mira',root).href);
  await loaded(p);
  const input=await p.context().newCDPSession(p);
  const send=(type,...touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function point(selector,id,dy=0) {
    const b=await p.locator(selector).boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2+dy};
  }
  const up=await point('#stick',1,-35), jump=await point('#jump',2);
  await send('touchStart',up);
  await p.waitForFunction(()=>window.__walking.sample().z<.56);
  await send('touchStart',up,jump);
  await at(p,2);
  await shot(p,'touch');
  await top(p);
  await send('touchEnd');
  await p.tap('#lesson');
  await p.waitForFunction(()=>window.__walking.sample().z>4);
  await p.close();
  console.log('PASS simultaneous touch steering, climb, summit and retry');
}
try {
  for (const run of [desktop,touch]) if (process.argv.length===2 || process.argv.includes(run.name)) await run();
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }

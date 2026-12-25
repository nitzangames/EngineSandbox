// Use the real Studio input handlers and advance the render clock between
// inputs. Taking a screenshot should never cost the player a release.
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { cliffsideRuins } from '../src/walking/ruins.js';
import { SWING, onUpswing } from '../src/walking/traversal.js';
import { CLIMB } from '../src/walking/explorer.js';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/ruins';
const review=process.env.REVIEW==='arms';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
const course=cliffsideRuins();
async function open(touch=false) {
  const p=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1152,height:720},isMobile:touch,hasTouch:touch});
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await p.addInitScript(()=>{
    let t=0,queue=[];
    window.requestAnimationFrame=f=>queue.push(f);
    window.advance=n=>{
      if(!t)t=performance.now();
      for(let i=0;i<n;i++) {
        const callbacks=queue;
        queue=[];
        t+=1000/60;
        for(const fn of callbacks)fn(t);
      }
      return window.__walking.sample();
    };
  });
  const step=n=>p.evaluate(n=>window.advance(n),n);
  const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:93});
  async function until(predicate,stride=3,budget=400) {
    let w=await step(0);
    for(let i=0;i<budget && !predicate(w);i+=stride)w=await step(stride);
    if(!predicate(w)) {
      await shot('failure');
      assert.fail(JSON.stringify({x:w.x,z:w.z,y:w.y,action:w.action,hold:w.holdId,next:w.nextHold,ruins:w.ruins}));
    }
    return w;
  }
  async function ready() {
    await p.waitForFunction(()=>!!window.__walking,undefined,{polling:50});
    if(review)await p.addStyleTag({content:'body > :not(canvas,script){display:none!important}'});
    return step(12);
  }
  await p.goto(base+'?start=ruins'+(touch?'&stage=tower&character=mira':'')+(review?'&review=arms':''));
  const w=await ready();
  assert.equal(w.profile,'explorer');
  assert.equal(await p.locator('#drill optgroup[label="Explorer"] option:checked').textContent(),'Cliffside Ruins');
  return {p,step,shot,until,ready};
}

async function desktop(){
  const {p,step,shot,until,ready}=await open();
  const {keyboard:k,mouse:m}=p;
  await shot('start');
  await k.down('Shift');await k.down('w');
  for (const s of course.path.stages) {
    const w=await until(w=>w.z<(s.front+s.back)/2,15,550);
    assert.equal(w.passage,s.type);
    await shot(s.id);
    if(s===course.path.slot){
      await k.up('w');
      const stop=await step(24);
      await shot('pause');
      await k.down('s');
      assert.ok((await step(30)).z>stop.z);
      await shot('reverse');
      await k.up('s');await k.down('w');
    }
  }
  // Run off the end and recover at the foot of the slide.
  await until(w=>w.z<course.runway.back-.52);
  await k.up('w');await k.up('Shift');
  await until(w=>w.z>course.runway.back+5 && w.ruins.checkpoint==='rope');
  await step(10);await shot('retry');
  await k.down('Shift');await k.down('w');
  async function jump(deck) {
    await until(w=>w.z<deck.back+1.5);
    await k.down('Space');await step(4);await k.up('Space');
  }
  await jump(course.runway);
  await until(w=>w.action===SWING,1);
  await shot('catch');
  await until(w=>onUpswing(w) && w.swingAngle>.43,1);
  await shot('swing');
  await k.down('Space');
  assert.ok((await step(8)).barFlight);
  await shot('release');await k.up('Space');
  await until(w=>w.ruins.checkpoint==='gap');
  await shot('bridge');
  await jump(course.bridge);
  await step(25);await shot('crossing');
  await until(w=>w.ruins.checkpoint==='tower');
  await k.up('Shift');
  await until(w=>w.climbReady,1);
  await k.down('Space');
  await until(w=>w.action===CLIMB && w.longReach && w.transfer>.46);
  await shot('leap');
  await until(w=>w.vaultTime<.94,6,420);
  await k.up('Space');await k.up('w');
  assert.equal((await until(w=>w.ruins.finished)).ruins.route,1);
  await shot('gold');
  await k.press('r');
  assert.equal((await step(4)).ruins.checkpoint,'gate');
  if(review)await p.goto(base+'?start=ruins&stage=tower&review=arms');
  else {
    await p.selectOption('#passage-stage select','tower');
    await p.waitForURL(/stage=tower/);
  }
  assert.equal((await ready()).ruins.checkpoint,'tower');
  await k.down('w');
  await until(w=>w.climbReady);
  await k.down('Space');
  await until(w=>course.tower.holds[w.nextHold]?.fork);
  await k.up('w');await k.up('Space');
  await until(w=>course.tower.holds[w.holdId]?.fork);
  await k.down('d');await step(16);await shot('fork');
  await k.down('Space');
  await until(w=>!course.tower.holds[w.holdId]?.side && course.tower.holds[w.nextHold]?.side && w.transfer>.46);
  await shot('corner');
  await until(w=>course.tower.holds[w.nextHold]?.side && !course.tower.holds[w.nextHold]?.bare);
  await k.up('Space');await k.up('d');
  await until(w=>w.nextHold<0);
  await m.move(600,410);await m.down({button:'right'});
  await m.move(812,430,{steps:8});await step(20);await shot('orbit');
  await m.up({button:'right'});
  await k.down('w');await k.down('Space');
  await until(w=>w.vaultTime<.94);
  await k.up('Space');await k.up('w');
  assert.equal((await until(w=>w.ruins.finished)).ruins.route,2);
  await shot('teal');
  await p.close();
  console.log('PASS passages, fall recovery, rope catch and release, running gap, both summit routes, reset and orbit');
}

async function touch(){
  const {p,step,shot,until}=await open(true);
  const input=await p.context().newCDPSession(p);
  const send=(type,...touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function point(selector,id,dy=0) {
    const b=await p.locator(selector).boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2+dy};
  }
  const up=await point('#stick',1,-35), jump=await point('#jump',2);
  await send('touchStart',up);
  await until(w=>w.climbReady);
  await send('touchStart',up,jump);
  await until(w=>course.tower.holds[w.holdId]?.fork);
  await shot('touch-fork');
  await until(w=>w.vaultTime<.94,8,520);
  await send('touchEnd');
  await until(w=>w.ruins.finished);
  await shot('touch-summit');
  const retry=await point('#lesson',1);
  await p.touchscreen.tap(retry.x,retry.y);
  assert.equal((await step(5)).ruins.finished,false);
  await p.close();
  console.log('PASS touch climb, summit and retry');
}
try {
  await desktop();
  if(!review)await touch();
  assert.deepEqual(errors,[]);
} finally {await browser.close();}

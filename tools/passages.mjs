// Run against a local Vite server. Drive the real input adapter.
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { passageCourse } from '../src/walking/passages.js';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/passages';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1152,height:720}});
const {keyboard:k,mouse:m}=p;
const errors=[];
p.on('pageerror',err=>{errors.push(err.message); console.error(err.message);});
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:93});
const w=()=>p.evaluate(()=>window.__walking.sample());
const until=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:25000});
const course=passageCourse();
try {
  await p.goto(base+'?start=passages');
  await until(()=>window.__walking?.sample().profile==='explorer');
  await shot('start');
  await k.down('w');
  for(const s of course.stages) {
    await until(z=>window.__walking.sample().z<z,(s.front+s.back)/2+.22);
    if(s!==course.slide){
      await k.up('w');
      await until(()=>window.__walking.sample().passageMotion===0);
    }
    const state=await w();
    console.log(s.id,state.z,state.passage,state.passageMix,state.cameraDistance);
    assert.equal(state.passage,s.type);
    await shot(s.id);
    if(s===course.slot){
      await k.down('s');
      await until(z=>window.__walking.sample().z>z,state.z+.51);
      await k.up('s');
    }
    if(s===course.tunnel){
      await k.press('Space');await k.press('c');
      await p.waitForTimeout(230);
      assert.equal((await w()).passageMix,1);
      await m.move(560,330);await m.down({button:'right'});await m.move(471,364,{steps:6});
      await p.waitForTimeout(400);
      await shot('inspect');
      await m.up({button:'right'});
    }
    if(s===course.slide){
      await k.up('w'); await k.down('s');await k.down('d');
      await until(z=>window.__walking.sample().z<z,s.back+.3);
      await k.up('s');await k.up('d');
    }
    await k.down('w');
  }
  await until(z=>window.__walking.sample().z<z,course.finish);
  await k.up('w');
  await shot('finish');
  await k.press('r');
  await until(()=>window.__walking.sample().z>4);
  await p.selectOption('#passage-stage select','crawl');
  await p.waitForURL(/stage=crawl/);
  await until(z=>Math.abs(window.__walking?.sample().z-z)<.01,course.tunnel.front+3.1);
  await k.down('w');
  await until(()=>window.__walking.sample().passage===3);
  await k.up('w');
  await k.press('r');
  await until(z=>Math.abs(window.__walking.sample().z-z)<.01,course.tunnel.front+3.1);
  await p.close();
  console.log('PASS full course, reverse, orbit, steer, brake, stage selection and retry');

  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  mobile.on('pageerror',err=>errors.push(err.message));
  await mobile.goto(base+'?start=passages&stage=duck');
  await mobile.waitForFunction(()=>!!window.__walking);
  const input=await mobile.context().newCDPSession(mobile);
  const stick=await mobile.locator('#stick').boundingBox();
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
    {id:1,x:stick.x+stick.width/2,y:stick.y+stick.height/2-35}
  ]});
  await mobile.waitForFunction(z=>window.__walking.sample().z<z,course.low.front-1);
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await mobile.evaluate(()=>window.__walking.sample().passageMix),1);
  await mobile.screenshot({path:out+'/touch.jpg',quality:93});
  assert.deepEqual(errors,[]);
  console.log('PASS touch steering under low ceiling');
} catch(e) {
  if(p.isClosed()) throw e;
  await shot('failure');
  console.error(await p.evaluate(()=>{const w=window.__walking?.sample();return [w?.passage,w?.z,w?.y,w?.groundY,w?.speed,w?.action];}));
  throw e;
} finally { await browser.close(); }

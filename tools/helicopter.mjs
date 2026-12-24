// Keyboard, pointer and touch routes through Walking Studio. The sample only
// times real input and provides assertions, including after leaving the seat.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const out='artifacts/flight/';
await mkdir(out,{recursive:true});
const url=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
async function route(touch){
  const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
  const k=page.keyboard;
  const shot=id=>page.screenshot({path:out+'helicopter-'+id+'.jpg',quality:94});
  const read=()=>page.evaluate(()=>window.__walking.sample().flight);
  const until=fn=>page.waitForFunction(fn,null,{timeout:20000});
  try {
    await page.goto(url+(touch?'?start=helicopter':'?start=world&spawn=airfield'));
    await until(()=>window.__walking?.sample().flight?.near===1);
    if(touch)await page.tap('#drive');
    else await k.press('e');
    await until(()=>window.__walking.sample().flight.pilot===1);
    await k.down('Space');
    await until(()=>window.__walking.sample().flight.y[1]>28);
    await k.up('Space');
    await until(()=>window.__walking.sample().flight.helicopter.vy===0);
    assert.match(await page.locator('#drive').innerText(),/Jump out/);
    if(touch){
      await shot('touch');
      const bank=await page.locator('#bank-left').boundingBox();
      await page.mouse.move(bank.x+bank.width/2,bank.y+bank.height/2);
      await page.mouse.down();
      await until(()=>window.__walking.sample().flight.roll[1]>.26);
      await page.mouse.up();
      await page.tap('#hover-assist');
      await until(()=>!window.__walking.sample().flight.helicopter.hoverAssist);
      await page.tap('#drive');
    }else{
      const start=await read();
      await k.down('x');
      await until(()=>window.__walking.sample().flight.roll[1]<-.4);
      await shot('strafe');
      await until(()=>window.__walking.sample().flight.speed[1]>8);
      await k.up('x');
      const side=await read();
      assert.ok(side.x[1]>start.x[1]+3 && side.z[1]===start.z[1] && side.yaw[1]===0);
      await until(()=>window.__walking.sample().flight.speed[1]===0);
      await k.press('f');
      await until(()=>!window.__walking.sample().flight.helicopter.hoverAssist);
      await k.down('w');await k.down('a');await k.down('z');
      await until(()=>window.__walking.sample().flight.pitch[1]<-.29);
      await k.up('w');await k.up('a');await k.up('z');
      const bank=await read();
      await page.waitForTimeout(350);
      const drift=await read();
      assert.ok(drift.roll[1]>.32 && drift.pitch[1]===bank.pitch[1] && drift.yaw[1]>.28 && drift.speed[1]>bank.speed[1]);
      await shot('manual');
      await page.click('#hover-assist');
      await until(()=>{const f=window.__walking.sample().flight;return f.helicopter.hoverAssist && !f.speed[1] && Math.abs(f.roll[1])<.001;});
      await k.down('w');
      await until(()=>window.__walking.sample().flight.speed[1]>9);
      await k.press('e');await k.up('w');
    }
    await until(()=>window.__walking.sample().flight.bailed);
    assert.equal((await read()).pilot,-1);
    await shot(touch?'touch-bail':'bail');
    if(touch)await page.tap('#jump');
    else await k.press('Space');
    await until(()=>window.__walking.sample().flight.parachute.fill===1);
    await shot(touch?'touch-chute':'chute');
    await until(()=>window.__walking.sample().flight.helicopter.wreck);
    await until(()=>!window.__walking.sample().flight.bailed);
    const landed=await read();
    assert.ok(!landed.dead && !landed.impact && !landed.wreck);
    await shot(touch?'touch-land':'on-foot');
    await page.click('#reset-cars');
    await until(()=>window.__walking.sample().flight.near===1);
    assert.ok(!(await read()).helicopter.wreck);
    console.log('PASS',touch?'narrow touch layout':'free roam','bank, manual flight, bailout, breakup, parachute landing and reset');
  }catch(e){
    await shot('failure');
    console.log(await read().catch(()=>null),errors);
    throw e;
  }finally{await page.close();}
}
try{
  await route(false);
  await route(true);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

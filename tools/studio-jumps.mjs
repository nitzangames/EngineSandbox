// Run against the dev server. Walk to each car and use the actual controls.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const out='artifacts/studio-cars';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1440,height:900}});
await p.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
const k=p.keyboard, errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const base=(process.env.SANDBOX_URL||'http://127.0.0.1:5190/')+'walking/';
const shot=name=>p.screenshot({path:out+'/jump-'+name+'.jpg',quality:93});
const read=()=>p.evaluate(()=>window.__walking.sample().cars);
const until=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:16000});
try{
  await p.goto(base+'?start=cars');
  await until(()=>window.__walking?.sample().cars);
  await p.selectOption('#drill','ramps');
  await until(()=>window.__walking?.sample().cars?.yaw.every(a=>a===0));
  await p.waitForTimeout(500);
  await shot('bays');
  for(const i of [0,1,2]){
    if(i){
      await k.press('Backspace');
      await until(()=>window.__walking.sample().cars.stage==='foot');
      const key=i===1?'a':'d';
      await k.down('Shift');await k.down(key);
      await until(i=>Math.abs(window.__walking.sample().x-window.__walking.sample().cars.x[i])<.9,i);
      await k.up(key);await k.up('Shift');
    }
    await until(i=>window.__walking.sample().cars.near===i,i);
    await k.press('e');
    await until(i=>window.__walking.sample().cars.vehicle===i,i);
    await p.waitForTimeout(460);
    await shot(i+'-lane');
    if(i===2)await p.click('#side');
    await k.down('w');
    await until(i=>window.__walking.sample().cars.y[i]>.34,i);
    await shot(i+'-climb');
    await until(i=>window.__walking.sample().cars.airborne[i]>0,i);
    await until(i=>window.__walking.sample().cars.airTime[i]>.32,i);
    await shot(i+'-air');
    const flying=await read();
    assert.ok(flying.y[i]>2 && flying.airborne[i]);
    await until(i=>!window.__walking.sample().cars.airborne[i],i);
    const landed=await read();
    assert.equal(landed.y[i],0);assert.ok(landed.speed>16);
    assert.ok(landed.airDistance[i]>18 && landed.airTime[i]>1);
    assert.ok((await p.locator('#lesson').innerText()).includes('Landed'));
    await shot(i+'-land');
    await k.up('w');await k.down('Space');
    await until(()=>window.__walking.sample().cars.speed===0);
    await k.up('Space');
    console.log('PASS',i,landed.airDistance[i].toFixed(1)+' m',landed.airTime[i].toFixed(2)+' s');
  }
  await k.press('e');await until(()=>window.__walking.sample().cars.stage==='foot');
  await p.click('#reset-cars');await until(()=>window.__walking.sample().cars.airTime.every(t=>!t));
  assert.deepEqual(errors,[]);
}catch(e){
  await shot('failed');console.error(await read().catch(()=>null),errors);throw e;
}finally{await browser.close()}

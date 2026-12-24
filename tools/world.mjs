// Exercise the shared world with real controls. The inspector only times input.
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { airport, landingRoof, worldCars } from '../src/walking/worldData.js';
await mkdir('artifacts/world',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1360,height:840}});
const errors=[];
p.on('pageerror', e => {console.error(e);errors.push(e.message)});
p.on('console',m=>{ if(m.type()==='error'){console.error(m.text().slice(0,600));errors.push(m.text());}});
const url=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const snap=async id=>p.screenshot({path:'artifacts/world/'+id+'.jpg',quality:94});
const sample=()=>p.evaluate(()=>window.__walking.sample());
const wait=(f,a)=>p.waitForFunction(f,a,{timeout:26000});
const k=p.keyboard;
try {
 await p.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
 await p.goto(url);
 await wait(()=>window.__walking);
 await p.selectOption('#drill','world');
 await p.waitForURL('**/?start=world');
 await wait(()=>window.__walking);
 await p.waitForTimeout(600);
 await snap('spawn');
 const start=await sample();
 assert.ok(start.world.shells && start.world.bands && start.world.trim);
 assert.equal(start.cars.near,0);
 assert.equal(start.equipment.holstered,true);
 await k.press('e');
 await wait(()=>window.__walking.sample().cars.stage==='drive');
 await p.waitForTimeout(400);
 await snap('driver');
 await k.down('w');
 for(const z of [125,330]){
   await wait(z=>window.__walking.sample().cars.z[0] > z,z);
   if(z===330)assert.deepEqual((await sample()).world,start.world);
   await snap('drive-'+z);
 }
 await wait(()=>window.__walking.sample().cars.z[0]>=375);
 await k.down('Space'); await k.up('w');
 await wait(()=>Math.abs(window.__walking.sample().cars.speed)<.15);
 await k.up('Space');await snap('stop');

 await k.press('e');
 await wait(()=>window.__walking.sample().cars.stage==='foot');
 await p.waitForTimeout(500);
 await snap('exit');
 const s=await sample();
 assert.ok(s.z>386 && s.z<403);
 await k.down('a');
 await wait(()=>window.__walking.sample().z>404.5);
 await k.up('a');await k.down('w');
 await wait(()=>window.__walking.sample().x< -12.1);
 await k.up('w');await k.down('d');
 await wait(()=>window.__walking.sample().flight.near===0);
 await k.up('d');await p.waitForTimeout(300);
 await snap('walk-up');
 await p.locator('#drive').click();
 await wait(()=>window.__walking.sample().flight.pilot===0);
 await p.waitForTimeout(450);await snap('cockpit');
 await k.down('w');
 await wait(()=>window.__walking.sample().flight.speed[0]>=22);
 await k.down('Space');
 await wait(()=>window.__walking.sample().flight.plane.vy>=1);
 await k.up('Space');await k.up('w');
 await wait(()=>window.__walking.sample().flight.y[0]>7);
 await snap('liftoff');
 await wait(()=>window.__walking.sample().flight.z[0]<100);
 await snap('approach');
 // Allow for forward momentum during deployment, then glide to the roof.
 await wait(roof=>{
   const f=window.__walking.sample().flight;
   return f.z[0]<roof.z+25+1.35*(f.y[0]-roof.h);
 },landingRoof);
 const before=await sample();
 await k.press('e');
 await wait(()=>window.__walking.sample().flight.bailed);
 await p.waitForTimeout(100);
 await k.press('Space');
 await wait(()=>window.__walking.sample().flight.parachute.fill>.98);
 await snap('glide');
 // The pilot flag changes on touchdown. The displayed feet and roof
 // height can still be interpolating from the last airborne tick.
 await wait(()=>{const w=window.__walking.sample();return !w.flight.bailed && !w.y;});
 const landed=await sample();
 console.log('flight',before.flight.z[0],before.flight.y[0], 'landing',landed.x,landed.z,landed.groundY);
 await p.waitForTimeout(1100);await snap('landed');
 assert.ok(!landed.flight.dead);
 assert.equal(landed.groundY,landingRoof.h);
 assert.ok(Math.abs(landed.z-landingRoof.z)<landingRoof.d/2);
 assert.equal(landed.cars.z[0],s.cars.z[0]);
 assert.ok(landed.traffic.tick>s.traffic.tick+300);
 await k.down('w');await wait(z=>window.__walking.sample().z<z-2,landed.z);await k.up('w');
 await snap('on-foot');
 await k.press('Backspace');
 await wait(()=>window.__walking.sample().cars.near===0);
 const reset=await sample();
 assert.equal(reset.cars.z[0],worldCars[0].z);
 assert.equal(reset.flight.z[0],airport.z);
 assert.equal(reset.flight.wreck,null);
 console.log('PASS city, car, airport, flight, parachute, rooftop, walking and reset');

 await p.goto(url+'?start=world&spawn=airfield');
 await wait(()=>window.__walking?.sample().flight.near===1);
 await snap('helipad');
 await k.press('e');
 await wait(()=>window.__walking.sample().flight.pilot===1);
 await k.down('Space');
 await wait(()=>window.__walking.sample().flight.y[1]>7);
 await k.up('Space');await snap('hover');
 await k.down('c');
 await wait(()=>window.__walking.sample().flight.y[1]===0);
 await k.up('c');await k.press('e');
 await wait(()=>window.__walking.sample().flight.pilot<0);
 await snap('helicopter-exit');
 await p.setViewportSize({width:390,height:844});
 await p.waitForTimeout(600);await snap('mobile');
 assert.deepEqual(errors,[]);
 console.log('PASS helicopter hover, return, exit and narrow viewport');
} catch(e) {await snap('failure');console.log('err',e.stack);
 const s=await sample().catch(()=>null);
 if(s)console.log('at',s.x,s.z,s.viewAngle,s.cars.stage,s.flight.near,s.flight.pilot,s.flight.z,s.flight.y,s.flight.impact);process.exitCode=1}
finally { await browser.close(); }

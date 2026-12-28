// Exercise the public inputs. Read game state only to time actions and
// measure the result. Simulated pads use the standard browser mapping.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { weapons,labDeck,labParts,targets,shoulder,focusHeight } from '../src/walking/equipment.js';
import { RADIUS } from '../src/walking/course.js';
import { surfacePadding } from '../src/walking/ground.js';
import { WALL,SWING,HANG } from '../src/walking/traversal.js';
import { VAULT_END } from '../src/walking/vault.js';

const base=process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out=process.env.SHOTS || 'artifacts/parkour/equipment';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
async function create(mobile=false,pad=false) {
  const p=await browser.newPage({viewport:mobile ? {width:390,height:844} : {width:1280,height:800},isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(enabled=>{
    const device={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    window.reviewPad=device;
    Object.defineProperty(navigator,'getGamepads',{value:()=>enabled ? [device] : []});
  },pad);
  const read=()=>p.evaluate(()=>window.__walking.sample());
  const load=async (start='equipment')=>{
    await p.goto(base+'?start='+start);
    await p.waitForFunction(()=>window.__walking?.sample().equipment);
  };
  const shot=async name=>p.screenshot({path:out+'/'+name+'.png'});
  const wait=(fn,arg)=>p.waitForFunction(fn,arg);
  return {p,load,shot,read,wait};
}

async function keyboard() {
  const {p,load,shot,read,wait}=await create();
  const down=k=>p.keyboard.down(k), up=k=>p.keyboard.up(k), key=k=>p.keyboard.press(k);
  const cleared=n=>wait(n=>window.__walking.sample().equipment.cleared===n,n);
  const draw=()=>wait(()=>window.__walking.sample().equipment.draw===1);
  let mx=670,my=410;
  const steer=async(yaw,pitch)=>{
    const s=await read();
    mx-=Math.round((yaw-s.viewAngle)/.0034);
    my+=Math.round((pitch-s.viewPitch)/.0029);
    await p.mouse.move(mx,my,{steps:4});
  };
  async function face(i) {
    const s=await read();
    const dx=s.equipment.x[i]-s.x,dz=s.z-targets[i].z;
    await steer(Math.atan2(-dx,dz)+Math.asin(shoulder/Math.hypot(dx,dz)),
      Math.atan2(focusHeight(s)-targets[i].y,Math.sqrt(dx*dx+dz*dz-shoulder**2)));
    await wait(i=>window.__walking.sample().equipment.target===i,i);
  }
  const focus=async()=>{
    await p.mouse.move(mx,my);await p.mouse.down({button:'right'});
    await wait(()=>window.__walking.sample().equipment.focus===1);
  };
  const release=()=>p.mouse.up({button:'right'});
  const fire=async()=>{await p.mouse.down();await p.mouse.up();};
  const select=async n=>{
    await key(String(n));
    await wait(n=>{const s=window.__walking.sample().equipment;return s.item===n && s.draw===1;},n);
  };
  const automatic=async()=>{
    const before=(await read()).equipment.shots;
    await p.mouse.down();
    await wait(before=>window.__walking.sample().equipment.shots>=before+4,before);
    await p.mouse.up();
    const stopped=(await read()).equipment.shots;
    await p.waitForTimeout(195);
    assert.equal((await read()).equipment.shots,stopped);
  };
  try {
    await load();
    await wait(()=>window.__walking.sample().equipment.near);
    await shot('pickup');await key('e');await draw();
    await p.locator('#keys').click();await shot('controls');await key('Escape');
    await focus();await shot('focus');
    await key('v');await wait(()=>window.__walking.sample().equipment.side===-1);
    assert.equal((await read()).equipment.target,0);
    await shot('left-shoulder');await fire();await cleared(1);await shot('pistol');
    await key('r');await wait(()=>window.__walking.sample().equipment.cycle>.34);
    await shot('reload');
    await wait(()=>!window.__walking.sample().equipment.reload);
    assert.equal((await read()).equipment.ammo[1],weapons[0].capacity);
    await key('v');await wait(()=>window.__walking.sample().equipment.side===1);
    assert.equal((await read()).equipment.target,0);
    await select(2);await face(1);await automatic();await cleared(2);await shot('machine');
    await select(3);await face(4);await fire();await cleared(3);await shot('shotgun');
    await steer(0,0);await release();
    await key('h');await wait(()=>!window.__walking.sample().equipment.draw);
    await shot('holster');await key('h');await draw();
    await p.waitForTimeout(300);
    await down('Shift');await down('w');
    await wait(()=>window.__walking.sample().z< -2.15);
    await key('Space');
    await wait(()=>{const s=window.__walking.sample();return s.equipment.busy && s.vaultTime>.16;});
    await shot('vault');await draw();
    await wait(()=>window.__walking.sample().z< -8.12);await down('Space');
    await wait(()=>window.__walking.sample().equipment.busy);
    await shot('climb');
    await wait(y=>{const w=window.__walking.sample();return w.groundY===y && w.vaultTime===.96;},labDeck.frontY);
    await up('w');await up('Shift');await up('Space');await draw();await shot('upper');
    await select(4);await focus();await face(2);await fire();
    await wait(()=>window.__walking.sample().equipment.rocket>0);await shot('rocket');
    await cleared(4);await shot('burst');
    await select(5);
    await face(3);await automatic();await cleared(5);
    await face(5);await automatic();await cleared(6);await shot('complete');await release();
    await key('Backspace');await wait(()=>!window.__walking.sample().equipment.inventory);
    assert.equal((await read()).equipment.cleared,0);
    await key('e');await draw();
    await p.locator('#orbit').click();
    await p.mouse.move(800,490);await p.mouse.down();await p.mouse.move(486,465,{steps:15});await p.mouse.up();
    await p.mouse.wheel(0,-390);await p.waitForTimeout(490);
    for(let i=1;i<=5;i++) {await select(i);await shot('model-'+i);}
    await key('c');await wait(()=>window.__walking.sample().crouch===1);
    await shot('crouch');await key('c');
    await p.locator('#compare').click();await wait(()=>window.__walking.sample().comparison);
    await shot('rigs');
    console.log('PASS all five slots, reload, held actions, six targets, vault, climb, stow, reset, orbit and both rigs');
  }catch(e){console.error('state',await read().then(s=>[s.x,s.z,s.groundY,s.action,s.vaultTime,s.viewAngle,s.viewPitch,s.equipment]));await shot('failure');throw e;}
  finally{await p.close();}
}

async function wall() {
  const {p,load,shot,read,wait}=await create();
  const key=p.keyboard;
  try {
    await load();
    await key.press('2');
    await wait(()=>window.__walking.sample().equipment.draw===1);
    await key.down('Shift');await key.down('w');
    await wait(()=>window.__walking.sample().z< -2.15);
    await key.press('Space');
    await wait(()=>window.__walking.sample().z< -5.65);
    await key.up('Shift');
    await p.mouse.move(670,410);await p.mouse.down({button:'right'});
    await wait(front=>window.__walking.sample().z<front+.4,labDeck.front);
    await key.up('w');
    await wait(()=>window.__walking.sample().equipment.focus===1);
    await p.mouse.down();
    await wait(()=>window.__walking.sample().equipment.shots>=3);
    await p.mouse.up();
    await shot('wall-fire');
    const {equipment:e}=await read();
    assert.ok(!e.holstered && !e.busy && e.visible===1 && e.draw===1);
    assert.ok(Math.abs(e.shotZ-labDeck.front-surfacePadding)<.001 && !e.hits);
    await key.press('v');
    await wait(()=>window.__walking.sample().equipment.side===-1);
    assert.ok(Math.abs((await read()).viewAngle)<.01);
    await shot('wall-left');
    await key.down('s');
    await wait(()=>window.__walking.sample().z> -7.9);
    await key.up('s');await p.mouse.up({button:'right'});
    assert.equal((await read()).equipment.draw,1);
    console.log('PASS close-wall burst, impact, shoulder swap and retreat');
  } finally {await p.close();}
}

async function gamepad() {
  const {p,load,shot,read,wait}=await create(false,true);
  const set=async(buttons=[],axes=[0,0,0,0])=>p.evaluate(([buttons,axes])=>{
    window.reviewPad.axes=axes;
    window.reviewPad.buttons.forEach((b,i)=>{b.pressed=buttons.includes(i);b.value=Number(b.pressed);});
  },[buttons,axes]);
  await load(); await wait(()=>window.__walking.sample().gamepad);
  await set([2]);await wait(()=>window.__walking.sample().equipment.draw===1);
  await set([6]);await wait(()=>window.__walking.sample().equipment.target===0);
  await shot('pad-focus');
  await set([6,11]);await wait(()=>window.__walking.sample().crouch===1);
  const low=await read();
  assert.ok(low.equipment.focus===1 && low.equipment.side===1);
  await shot('pad-crouched-aim');
  await set([6]);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
  await set([6,11]);await wait(()=>window.__walking.sample().crouch===0);
  await set([6,15]);await wait(()=>window.__walking.sample().equipment.side===-1);
  await set([6]);assert.equal((await read()).equipment.target,0);
  await shot('pad-swap');
  await set([6,7]);await wait(()=>window.__walking.sample().equipment.cleared===1);
  await set([2]);await wait(()=>window.__walking.sample().equipment.reload>0);
  await set([6]);await wait(()=>!window.__walking.sample().equipment.reload);
  assert.equal((await read()).equipment.ammo[1],weapons[0].capacity);
  // Keep LT held while cycling through the wrap in both directions.
  for(const [button,slot] of [[4,5],[4,4],[4,3],[4,2],[4,1],[4,5],[5,1],[5,2]]){
    await set([6,button]);
    await wait(slot=>{
      const k=window.__walking.sample().equipment;
      return k.item===slot && k.selected===slot && k.draw===1 && k.focus===1;
    },slot);
    assert.equal((await read()).y,0);
    await set([6]);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
  }
  await set([9]);await p.locator('#bindings').waitFor();
  const guide=await p.locator('#bindings').innerText();
  assert.match(guide,/RS click Crouch/);
  assert.match(guide,/X Interact \/ reload/);
  assert.match(guide,/LB Previous weapon/);
  assert.match(guide,/RB Next weapon/);
  assert.match(guide,/D-pad ↑/);
  assert.doesNotMatch(guide,/Alternate jump/);
  await shot('pad-guide');
  await set([1]);await p.locator('#bindings').waitFor({state:'hidden'});
  // Switching shoulders earlier changes the view to keep the target
  // centered. Orbit should restore that heading, not the spawn heading.
  await set();await wait(()=>window.__walking.sample().equipment.focus===0);
  const before=await read();
  await set([12],[0,0,.86,0]);await wait(a=>window.__walking.sample().viewAngle<a-.5,before.viewAngle);
  const orbit=await read();
  assert.ok(!orbit.comparison && Math.abs(orbit.yaw-before.yaw)<.01);
  await shot('pad-orbit');
  await set();await wait(a=>Math.abs(window.__walking.sample().viewAngle-a)<.03,before.viewAngle);
  await set([14]);await wait(()=>window.__walking.sample().comparison);
  assert.equal((await read()).equipment.selected,2);
  await set([15]);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))));
  await set([14]);await wait(()=>!window.__walking.sample().comparison);
  assert.equal((await read()).equipment.selected,2);
  await set([0]);await wait(()=>window.__walking.sample().y>.15);
  await set();await wait(()=>!window.__walking.sample().y);
  await p.evaluate(()=>window.reviewPad.id='DualSense Wireless Controller');
  await set([4]);await wait(()=>window.__walking.sample().equipment.selected===1);
  await set([5]);await wait(()=>window.__walking.sample().equipment.selected===2);
  await wait(()=>window.__walking.sample().equipment.draw===1);
  assert.deepEqual(await p.locator('.slot kbd').allTextContents(),['L1','','R1','','']);
  assert.equal(await p.locator('#crouch').getAttribute('data-key'),'R3');
  await shot('pad-sony');
  await set([3]);await wait(()=>window.__walking.sample().equipment.holstered);
  await set();await shot('pad-stow');await set([3]);await wait(()=>!window.__walking.sample().equipment.holstered);
  await set([6],[.86,0,.3,0]);await wait(()=>window.__walking.sample().rightStep>.85);
  await shot('pad-strafe');
  await p.evaluate(()=>window.reviewPad.connected=false);
  await wait(()=>!window.__walking.sample().equipment.focus);
  assert.equal((await read()).equipment.shots,1);
  console.log('PASS gamepad pickup, focus, fire, reload, bumper cycling, orbit, jump, Xbox and PlayStation labels, holster, strafe and disconnect');
  await p.close();
}
async function mobile() {
  const {p,load,shot,wait}=await create(true);
  await load();await wait(()=>window.__walking.sample().equipment.near);
  await p.waitForTimeout(620);
  await shot('touch-pickup');
  await p.tap('#interact');await wait(()=>window.__walking.sample().equipment.draw===1);
  await p.tap('#lock');await wait(()=>window.__walking.sample().equipment.target===0);
  await p.waitForTimeout(420);
  await shot('touch-focus');await p.tap('#swap');
  await wait(()=>window.__walking.sample().equipment.side===-1);
  await shot('touch-swap');
  await p.setViewportSize({width:844,height:390});
  await p.tap('#swap');await wait(()=>window.__walking.sample().equipment.side===1);
  await shot('touch-wide');
  assert.ok(await p.locator('#gear .slot').evaluateAll(slots=>slots.every(s=>s.scrollWidth<=s.clientWidth)));
  await p.tap('#fire');
  await wait(()=>window.__walking.sample().equipment.cleared===1);
  await p.setViewportSize({width:390,height:844});
  await p.tap('#lock');await wait(()=>!window.__walking.sample().equipment.focus);
  await p.tap('#weapon-3');await wait(()=>window.__walking.sample().equipment.selected===3);
  await p.tap('#store');await wait(()=>!window.__walking.sample().equipment.draw);
  await shot('touch-stow');
  console.log('PASS touch pickup, focus, fire, switch and stow');
  await p.close();
}

async function movement() {
  const {p,load,shot,wait,read}=await create();
  const down=k=>p.keyboard.down(k),up=k=>p.keyboard.up(k);
  try {
    await load();await p.keyboard.press('2');
    await wait(()=>window.__walking.sample().equipment.draw===1);
    await down('Shift');await down('w');
    const sprint=()=>wait(()=>{const s=window.__walking.sample();return s.speed>5 && s.equipment.sprint>.9;});
    await sprint();await shot('sprint');
    await p.mouse.move(630,385);await p.mouse.down({button:'right'});
    await wait(()=>{const s=window.__walking.sample();return s.speed<2.9 && s.equipment.focus===1 && s.equipment.sprint<.1;});
    await up('w');await down('d');
    await wait(()=>window.__walking.sample().rightStep>.86);
    await p.keyboard.press('c');await wait(()=>window.__walking.sample().crouch===1);
    const low=await read();
    assert.ok(!low.slide && low.equipment.draw===1 && low.equipment.focus===1);
    await p.mouse.down();await p.mouse.up();
    await wait(()=>window.__walking.sample().equipment.shots>0);
    await shot('low-strafe');
    await p.keyboard.press('c');await wait(()=>window.__walking.sample().crouch===0);
    // Clear the rail before testing acceleration. Screenshot timing can
    // otherwise leave too little runway for the second sprint.
    const rail=labParts.find(p=>p.kind==='rail');
    await wait(edge=>window.__walking.sample().x>edge,rail.x+rail.w/2+RADIUS);
    await up('d');await down('w');await p.mouse.up({button:'right'});
    await sprint();await up('w');await up('Shift');
    assert.equal((await read()).equipment.focus,0);
    console.log('PASS armed sprint, aiming speed, crouched strafe, fire and sprint recovery on held Shift');
  }catch(e){console.error('state',await read().then(s=>[s.z,s.speed,s.rightStep,s.crouch,s.slide,s.equipment]));await shot('movement-failure');throw e;}
  finally{await p.close();}
}

async function traversal() {
  const {p,load,shot,wait}=await create();
  for(const [name,mode] of [['wall',WALL],['swing',SWING],['tall-platform',HANG]]){
    await load(name+'&gear=1&profile=adventure');await p.keyboard.down('Shift');await p.keyboard.down('w');
    if(mode===SWING) {
      await wait(()=>window.__walking.sample().z< -1.77);
      await p.keyboard.press('Space');
    }
    if(mode===HANG) {
      await wait(()=>window.__walking.sample().climbReady);
      await p.keyboard.press('Space');
      await p.keyboard.up('w'); // Let go before contact for a deliberate hang.
    }
    await wait(mode=>{const w=window.__walking.sample();return w.action===mode && !w.equipment.visible;},mode);
    await shot(name);
    await p.keyboard.up('w');await p.keyboard.up('Shift');
    if(mode===SWING)await p.keyboard.press('c');
    if(mode===HANG)await p.keyboard.press('Space');
    await wait(end=>{const w=window.__walking.sample();return w.vaultTime===end && w.equipment.draw===1;},VAULT_END);
  }
  console.log('PASS hands free through wall run, swing, hang and pull-up');
  await p.close();
}
try{
  for(const f of [keyboard,wall,gamepad,mobile,movement,traversal]) if(process.argv.length===2 || process.argv.includes(f.name)) await f();
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

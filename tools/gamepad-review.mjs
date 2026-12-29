// Feed standard Gamepad samples to Chromium. The browser input adapter,
// fixed-step loop, camera and saved replays all run unmodified.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { HANG, LEDGE_JUMP, WALL, SWING } from '../src/walking/traversal.js';
import { STEP_VAULT, LAZY_VAULT, SPEED_VAULT } from '../src/walking/vault.js';
import { FINISHED } from '../src/parkour/race.js';
import { TURN_END } from '../src/walking/wallTurn.js';
import { WHEEL, WHEEL_STOP } from '../src/walking/tideData.js';
import { cliffsideRuins } from '../src/walking/ruins.js';
import { lazyLine, turnLips, kickStart, kickEnd, ascentLedges, BEAM, GAP, POLE, RAIL, SLIDE, WALL as WALL_LEG, swingLine, wallJumpStripe } from '../src/parkour/layout.js';
const base = process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out = process.env.SHOTS || 'artifacts/parkour';
await mkdir(out,{recursive:true});
const browser = await chromium.launch({channel:'chrome', headless:true});
const page = await browser.newPage({viewport:{width:1280,height:768}});
page.setDefaultTimeout(9500);
const errors = [];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  const pad={index:1, id:'Xbox Wireless Controller', connected:true, mapping:'standard',
    axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  window.testPad=pad;
  Object.defineProperty(navigator,'getGamepads',{value:()=>[null,pad.connected ? pad : null]});
});
const wait=(fn,arg)=>page.waitForFunction(fn,arg);
const set=(axes=[],buttons=[],id)=>page.evaluate(({axes,buttons,id})=>{
  const pad=window.testPad;
  if (id !== undefined) { pad.connected=!!id; if (id) pad.id=id; }
  for(let i=0;i<4;i++) pad.axes[i]=axes[i]||0;
  for(let i=0;i<pad.buttons.length;i++) {
    pad.buttons[i].pressed=buttons.includes(i);
    pad.buttons[i].value=Number(pad.buttons[i].pressed);
  }
}, {axes,buttons,id});
const releaseMenuButton=async()=>{
  await set();
  // The menu masks its dismiss button until the pad reports a release.
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done(true))));
};
const tap=async (i,axes=[],held=[])=>{
  await set(axes,[...held,i]);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  await set(axes,held);
  // A physical button has a release sample between consecutive taps.
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done(true))));
};
const snap=name=>page.screenshot({path:out+'/pad-'+name+'.png'});
const walk=()=>page.evaluate(()=>window.__walking.sample());
const race=()=>page.evaluate(()=>window.__parkour.sample());
const forward=[0,-1];
async function studio(){
  await page.goto(new URL('walking/',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await set([.07,.04,.06,-.07]);
  await page.waitForTimeout(240);
  assert.equal((await walk()).speed,0);
  await tap(9);
  await page.locator('#bindings').waitFor();
  await tap(15);
  assert.match(await page.locator('#pad-drill').textContent(),/Slide/);
  await snap('guide');
  await set([],[1]);
  await page.locator('#bindings').waitFor({state:'hidden'});
  await page.waitForTimeout(200);
  assert.equal((await walk()).crouch,0);
  await releaseMenuButton();
  await tap(11);
  await wait(()=>window.__walking.sample().crouch===1);
  await snap('crouch');
  await tap(11);await wait(()=>window.__walking.sample().crouch===0);
  await tap(11);await wait(()=>window.__walking.sample().crouch===1);
  await tap(0);await wait(()=>window.__walking.sample().y>.16);
  await wait(()=>!window.__walking.sample().y);
  assert.equal((await walk()).crouch,0);
  await set([0,-.53]);
  await wait(()=>window.__walking.sample().speed>1.15);
  await page.waitForTimeout(225);
  assert.ok((await walk()).speed<1.6);
  await set(forward);
  await wait(()=>window.__walking.sample().speed>2.7);
  await tap(10,forward);
  await wait(()=>window.__walking.sample().speed>5);
  await set(forward,[11]);
  await wait(()=>window.__walking.sample().slide>.8);
  await snap('slide');
  await set(forward);
  await set([],[],null);
  await wait(()=>!window.__walking.sample().gamepad);
  await page.keyboard.press('r');
  await page.keyboard.down('w');
  await wait(()=>window.__walking.sample().speed>2.3);
  await page.keyboard.up('w');
  await wait(()=>!window.__walking.sample().speed);
  await set([0,0,.65,-.4], [4], 'DualSense Wireless Controller');
  await wait(()=>window.__walking.sample().viewAngle<-.32);
  assert.ok(Math.abs((await walk()).yaw-Math.PI)<.01);
  await set();
  await wait(()=>Math.abs(window.__walking.sample().viewAngle)<.04);
  await set([0,0,.85,.5]);
  await wait(()=>window.__walking.sample().viewAngle<-.52);
  await set();
  assert.ok((await walk()).viewPitch>.15);
  assert.equal((await walk()).yaw,Math.PI);
  await set([],[6]);
  await wait(()=>window.__walking.sample().yaw<Math.PI-.4);
  await set();
  await tap(8);
  await wait(()=>window.__walking.sample().viewAngle===0);
  await set([1,0]);
  await wait(()=>Math.sin(window.__walking.sample().yaw)>.999 && window.__walking.sample().speed>2.7);
  await snap('adventure');
  await set([1,0],[6]);
  await wait(()=>window.__walking.sample().rightStep>.99);
  await snap('strafe');
  assert.ok(Math.cos((await walk()).yaw)<-.999);
  await set([0,1]);
  await wait(()=>Math.cos(window.__walking.sample().yaw)>.999 && window.__walking.sample().speed>2.7);
  assert.ok((await walk()).backStep<.01);
  await tap(10,[0,1]);
  await wait(()=>window.__walking.sample().speed>5.6);
  await snap('toward');
  await tap(10,[0,1]);
  await wait(()=>window.__walking.sample().speed<2.76);
  await set();
  await tap(9);
  await snap('sony');
  await tap(9);
  await tap(8);
  await wait(()=>window.__walking.sample().z===0);
  await tap(0);
  await wait(()=>window.__walking.sample().y>.13);
  await page.keyboard.down('d');
  await wait(()=>!window.__walking.sample().gamepad);
  await page.keyboard.up('d');
  console.log('PASS analog jog, walk, sprint, slide, disconnect, camera, reset and keyboard handoff');
}
async function drills(){
  await page.goto(new URL('walking/',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await tap(9);
  const stairs=await page.locator('#drill option[value="stairs"]').evaluate(option=>option.index);
  for(let i=0;i<stairs;i++) await tap(15);
  await set([],[0]);
  await page.waitForURL(/start=stairs/);
  await wait(()=>window.__walking?.sample().gamepad);
  assert.equal((await walk()).profile,'shooter');
  await set(forward);
  await wait(()=>window.__walking.sample().stepVaultReady);
  await set();
  await wait(()=>!window.__walking.sample().speed);
  const ground=(await walk()).groundY;
  await tap(0);
  await wait(()=>window.__walking.sample().y>.15);
  assert.equal((await walk()).vaultOnto,STEP_VAULT);
  await wait(h=>window.__walking.sample().groundY>h && !window.__walking.sample().y,ground);
  await page.goto(new URL('walking/?start=lower',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  assert.equal((await walk()).profile,'adventure');
  await tap(1);
  await wait(h=>window.__walking.sample().action===h,HANG);
  await tap(11);
  await wait(()=>!window.__walking.sample().groundY && !window.__walking.sample().y);
  console.log('PASS gamepad drill picker, uphill vault, lower and drop');
}
async function climbs(){
  for (const drill of ['ladder','high-wall']) {
    await page.goto(new URL('walking/?start='+drill,base).href);
    await wait(()=>window.__walking?.sample().gamepad);
    await set(forward);
    await wait(()=>window.__walking.sample().climbReady);
    await set(forward,[0]);
    await wait(()=>window.__walking.sample().climbFace>=0);
    await set([],[0]);
    await wait(()=>window.__walking.sample().y>1);
    await snap(drill);
    await wait(()=>window.__walking.sample().vaultTime<.5);
    await set();
    await wait(()=>window.__walking.sample().groundY>6 && !window.__walking.sample().y);
    assert.equal((await walk()).climbFace,-1);
  }
  console.log('PASS gamepad approach, hold, release and pull-up on the ladder and high wall');
}
async function explorer(){
  await page.goto(new URL('walking/?start=climbing',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await set(forward);
  await wait(()=>window.__walking.sample().climbReady);
  await set([],[0]);
  await wait(()=>window.__walking.sample().holdId===0);
  await set([0,-.66]);
  await wait(()=>Math.abs(window.__walking.sample().reachHand)>.45 && window.__walking.sample().aimHold===1);
  await snap('explorer-aim');
  assert.equal((await walk()).holdId,0);
  await set(forward,[0]);
  await wait(()=>window.__walking.sample().longReach && window.__walking.sample().transfer>.47);
  await snap('explorer-leap');
  await wait(()=>window.__walking.sample().vaultTime<.5);
  await set();
  await wait(()=>window.__walking.sample().groundY>5.5 && !window.__walking.sample().y);
  console.log('PASS Explorer gamepad preview, leap and pull-up');
}
async function jumpWall(){
  await page.goto(new URL('walking/?start=jump-wall',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await set(forward);
  await wait(z=>window.__walking.sample().z<=z,wallJumpStripe);
  await set(forward,[0]);
  await wait(()=>window.__walking.sample().y>.12);
  await wait(n=>{
    const w=window.__walking.sample();
    return w.action===n && w.actionTime>.38;
  },WALL);
  await snap('jump-wall');
  await set(forward);
  await page.waitForTimeout(80);
  await tap(0,forward);
  await wait(()=>window.__walking.sample().wallKick>.35);
  assert.ok((await walk()).vx<0);
  await set();
  console.log('PASS jump onto the wall, hold through contact and tap to kick');
}
async function corner(){
  await page.goto(new URL('walking/?start=corner',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await set(forward);
  await wait(()=>window.__walking.sample().turnAngle>.1);
  await snap('bend');
  await wait(d=>window.__walking.sample().turnTravel>d,TURN_END+(kickStart+kickEnd)*.5);
  await tap(0,forward);
  await wait(n=>window.__walking.sample().action===n,HANG);
  await set();
  await snap('corner-catch');
  await set([-1,0],[0]);
  await wait(n=>window.__walking.sample().action===n,LEDGE_JUMP);
  await set([],[0]);
  await wait(y=>window.__walking.sample().groundY===y,turnLips[1].frontY);
  await set();
  await snap('corner-finish');
  console.log('PASS gamepad continuous forward through the turn, kick, catch and leap');
}
async function ledgeDrop(){
  await page.goto(new URL('walking/?start=ruins&stage=tide',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  const mode=n=>wait(n=>window.__walking.sample().action===n,n);
  await set(forward);
  await mode(HANG);
  await set();
  const upper=await walk();
  async function hold(x,y){
    const start=(await walk()).actionTime;
    await set([x,y]);
    await wait(([t,hang])=>window.__walking.sample().actionTime>t+.28 || window.__walking.sample().action!==hang,[start,HANG]);
    assert.equal((await walk()).action,HANG);
  }
  await hold(1,.01);
  assert.ok(Math.abs((await walk()).x-upper.x)>.15);
  await hold(-.8,.6);
  await hold(0,.99);
  await snap('partial-down');
  await set([0,1]);
  await wait(()=>window.__walking.sample().dropTarget);
  await mode(HANG);
  await hold(0,1);
  const lower=await walk();
  assert.ok(lower.vaultTop<upper.vaultTop-2);
  await snap('lower-catch');
  await set();
  await wait(t=>window.__walking.sample().actionTime>t+.12,lower.actionTime);
  await set([0,1]);
  await wait(()=>window.__walking.sample().ruins.checkpoint==='hoist');
  await set();
  assert.ok(!(await walk()).crouch);
  console.log('PASS lateral drift, diagonal shimmy, 99% down, full down and second drop after release');
}
async function ruinsMovement(){
  await page.goto(new URL('walking/?start=ruins&stage=beam',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  await set(forward);
  const start=await walk();
  await wait(z=>window.__walking.sample().z<z-2,start.z);
  await set([0,0,-.65]);
  await wait(()=>window.__walking.sample().viewAngle>.7);
  await set();
  await wait(()=>window.__walking.sample().speed<.01);
  // Roll across the horizontal axis in both directions. Neither the
  // sign of the small vertical component nor a pause should select strafe.
  for(const y of [-.12,0,.12,0]){
    const t=(await walk()).ruins.tide.time;
    await set([.72,y]);
    await wait(t=>window.__walking.sample().ruins.tide.time>t+.38,t);
    const w=await walk();
    const right=w.vx*Math.cos(w.viewAngle)-w.vz*Math.sin(w.viewAngle);
    assert.ok(right>1.8 && Math.sin(w.yaw-w.viewAngle)>.98 && w.rightStep<.01 && w.backStep<.01);
    if(y===.12){
      await snap('ruins-turn');
      await set();
      await wait(()=>window.__walking.sample().speed<.01);
    }
  }
  await set([.72,0],[6]);
  await wait(()=>window.__walking.sample().rightStep>.98);
  await snap('ruins-strafe');
  await set([0,1]);
  await wait(()=>{
    const w=window.__walking.sample();
    return Math.cos(w.yaw-w.viewAngle)>.999 && w.speed>2.6;
  });
  const back=await walk();
  assert.ok(back.backStep<.01 && back.rightStep<.01);
  await set();
  console.log('PASS analog turns across horizontal, pause, manual LT strafe and turn back with camera off-axis');
}
async function waterwheel(){
  const {dock,exit,wheel}=cliffsideRuins('wheel').tide;
  await page.goto(new URL('walking/?start=ruins&stage=wheel',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  // Swing the wheel to screen left with the right stick. Ease in to
  // account for camera damping, then hold left all the way to the exit.
  await set([0,0,.57]);
  await wait(()=>window.__walking.sample().viewAngle< -1.1);
  await set([0,0,.27]);
  await wait(()=>window.__walking.sample().viewAngle< -1.54);
  await set();
  await page.waitForTimeout(350);
  const left=[-1,.06];
  await snap('wheel-look');
  await set(left);
  await wait(z=>window.__walking.sample().z<z,dock.front-4);
  const run=await walk();
  assert.ok(Math.abs(run.viewAngle+Math.PI/2)<.05 && Math.abs(run.x-dock.x)<.18);
  assert.ok(run.vz< -2.6 && run.leftStep<.01);
  await snap('wheel-approach');
  await wait(z=>window.__walking.sample().z<=z,dock.back+WHEEL_STOP+.001);
  await page.waitForTimeout(500);
  const stop=await walk();
  assert.ok(Math.abs(stop.z-dock.back-WHEEL_STOP)<.001 && !stop.y && !stop.speed);
  assert.ok(Math.abs(stop.x-dock.x)<.4 && Math.cos(stop.yaw)<-.999);
  await snap('wheel-stop');
  const green=()=>wait(()=>document.querySelector('#lesson').classList.contains('release'));
  await wait(()=>!document.querySelector('#lesson').classList.contains('release'));
  await green();
  await tap(0,left);
  await wait(n=>window.__walking.sample().tideGrip===n,WHEEL);
  await snap('wheel-grab');
  await green();
  await tap(0,left);
  await wait(()=>window.__walking.sample().ruins.finished);
  // From the same side view the wheel is now on the right.
  const right=[1,0];
  await set(right);
  await wait(z=>{
    const w=window.__walking.sample();
    return w.z===z && !w.speed;
  },exit.front-WHEEL_STOP);
  await snap('return-stop');
  await wait(()=>!document.querySelector('#lesson').classList.contains('release'));
  await green();
  await tap(0,right);
  await wait(n=>window.__walking.sample().tideGrip===n,WHEEL);
  await wait(z=>window.__walking.sample().z>=z,wheel.z);
  const below=await walk();
  assert.ok(below.moveSign===1 && below.tideGrip===WHEEL && below.poleY<wheel.y-wheel.r+.1);
  await snap('return-under');
  await green();
  await tap(0,right);
  await wait(z=>{
    const w=window.__walking.sample();
    return w.z>z && !w.y && !w.action;
  },dock.back);
  await set();
  assert.equal((await walk()).groundY,dock.frontY);
  await snap('return-dock');
  console.log('PASS stick left to catch and finish, stick right to ride under the wheel and return to the dock');
}
async function ledges(){
  await page.goto(new URL('walking/?start=ledges',base).href);
  await wait(()=>window.__walking?.sample().gamepad);
  const mode=n=>wait(n=>window.__walking.sample().action===n,n);
  await mode(HANG);
  for (let i=1;i<=2;i++) {
    await set([-1,0],[0]);
    await mode(LEDGE_JUMP);
    await set();
    await wait(n=>{
      const w=window.__walking.sample();
      return w.action===n && w.actionTime>.12;
    },HANG);
    assert.equal((await walk()).vaultTop,ascentLedges[i].frontY);
    await snap('ledge-'+i);
  }
  await set([0,1],[0]);
  await mode(LEDGE_JUMP);
  await set([],[0]);
  await wait(y=>{
    const w=window.__walking.sample();
    return w.groundY===y && !w.y && w.vaultTime===.96;
  },ascentLedges[3].frontY);
  await set();
  await snap('summit');
  console.log('PASS left stick + Jump to transfer, release to hang, hold to pull up');
}
async function canyon(){
  for (const hold of [false,true]) {
    await page.goto(new URL('walking/?start=canyon',base).href);
    await wait(()=>window.__walking?.sample().gamepad);
    await tap(10,forward);
    for (const side of [1,-1]) {
      await wait(([mode,n])=>{
        const w=window.__walking.sample();
        return w.action===mode && w.nx===n && w.actionTime>.27;
      },[WALL,side]);
      if (hold && side===-1) await set(forward,[0]);
      else await tap(0,forward);
      await wait(()=>!window.__walking.sample().action);
    }
    if (!hold) {
      await wait(h=>window.__walking.sample().action===h,HANG);
      const x=(await walk()).x;
      await set([-.8,0]);
      await wait(x=>window.__walking.sample().x<x-.55,x);
      await set();
      await snap('shimmy');
      assert.match(await page.locator('#lesson').textContent(),/Shimmy/);
      await tap(0);
    }
    await wait(()=>window.__walking.sample().groundY===4.54 && !window.__walking.sample().y);
    await set();
    assert.equal((await walk()).action,0);
  }
  console.log('PASS two wall kicks, hanging, shuffling, pulling up and holding through a catch');
}
async function lazyVault(){
  for (const diagonal of [false,true]) {
    await page.goto(new URL('walking/?start=canyon&play=1&checkpoint=lazy',base).href);
    await wait(()=>window.__walking?.sample().gamepad);
    await tap(10,forward);
    await wait(s=>-window.__walking.sample().z>=s,lazyLine.stripe-.14);
    await set(diagonal ? [-.71,-.71] : forward,[0]);
    await wait(()=>window.__walking.sample().vaultTime<.8);
    assert.equal((await walk()).vaultStyle,diagonal ? LAZY_VAULT : SPEED_VAULT);
    await set(diagonal ? forward : []);
    await wait(()=>window.__walking.sample().vaultTime>.32);
    await snap(diagonal ? 'lazy' : 'straight');
    if (diagonal) {
      await wait(()=>window.__walking.sample().route.stage==='slide');
      await wait(()=>-window.__walking.sample().z>=49);
      await tap(11,forward);
      await wait(()=>window.__walking.sample().slide>.65);
      await set();
    }
  }
  console.log('PASS gamepad straight and diagonal approaches to the low rail, then slide');
}
async function rooftops(){
  const url=new URL('parkour/?walls=1&seed=1',base).href;
  await page.goto(url);
  await wait(()=>window.__parkour?.sample().gamepad);
  await snap('rooftops');
  await tap(9);
  await wait(()=>window.__parkour.sample().paused);
  await tap(12);
  await snap('pause');
  await set([],[1]);
  await wait(()=>!window.__parkour.sample().paused);
  await page.waitForTimeout(140);
  assert.equal((await race()).crouch,0);
  await releaseMenuButton();
  await tap(11);await wait(()=>window.__parkour.sample().crouch===1);
  await snap('rooftop-crouch');
  await tap(10,forward);
  await wait(()=>window.__parkour.sample().crouch===0);
  await set([.44,-.66]);
  await wait(()=>window.__parkour.sample().x>.21);
  await tap(8);
  await wait(()=>window.__parkour.sample().penalty===120);
  await tap(10,forward);
  for (let i=0;i<9;i++) {
    await wait(i=>window.__parkour.sample().stage===i,i);
    const {leg}=await race();
    console.log('gate',i,leg.type);
    if ([GAP,RAIL,SLIDE,POLE,BEAM].includes(leg.type)) {
      await wait(s=>-window.__parkour.sample().z>=s,leg.mark-.075);
      if(leg.type===SLIDE){
        await tap(11,forward);
        await wait(()=>window.__parkour.sample().slide>.1);
      }else await tap(0,forward);
    }
    if (leg.type===WALL_LEG) for (const side of [1,-1]) {
      await wait(([mode,n])=>{
        const w=window.__parkour.sample();
        return w.action===mode && w.nx===n && w.actionTime>.32;
      },[WALL,side]);
      await tap(0,forward);
      await wait(()=>!window.__parkour.sample().action);
    }
    if (leg.type===POLE) for(let j=0;j<swingLine.count;j++){
      await wait(mode=>{
        const w=window.__parkour.sample();
        return w.action===mode && w.swingAngle>.36 && w.swingRate>0;
      },SWING);
      await tap(0,forward);
      await wait(()=>!window.__parkour.sample().action);
    }
  }
  await wait(n=>window.__parkour.sample().status===n,FINISHED);
  await set();
  const finished=await race();
  await snap('finish');
  assert.equal(finished.penalty,120);
  await page.goto(url);
  await wait(()=>window.__parkour?.sample().record>0);
  await tap(9);
  await tap(12);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'watch');
  await tap(0);
  await wait(()=>window.__parkour.sample().replay);
  await page.waitForFunction(n=>window.__parkour.sample().status===n,FINISHED,{timeout:60000});
  const replay=await race();
  for(const field of ['x','z','time','tokens','points','penalty'])
    assert.equal(replay[field],finished[field],field);
  console.log('PASS full rooftop course, checkpoint, menus, analog save and replay');
}
try {
  for (const run of [studio,drills,climbs,explorer,jumpWall,corner,ledgeDrop,ruinsMovement,waterwheel,ledges,canyon,lazyVault,rooftops]) if(process.argv.length===2 || process.argv.includes(run.name)) await run();
  assert.deepEqual(errors,[]);
} catch (e) {
  await snap('failure');
  console.error(errors,await page.evaluate(()=>{
    const w=(window.__parkour || window.__walking)?.sample()??{};
    return [document.hasFocus(),w.gamepad,w.x,w.z,w.speed,w.action,w.stage,w.status,w.paused,document.activeElement?.id];
  }));
  throw e;
} finally { await browser.close(); }

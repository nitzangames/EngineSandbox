// Use the real Studio input handlers and advance the render clock between
// inputs. Taking a screenshot should never cost the player a release.
import { playTide, goldRun, wheelSteering } from './tideworks.mjs';
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { cliffsideRuins } from '../src/walking/ruins.js';
import { SWING, onUpswing, HANG, LEDGE_JUMP, WALL, SHOULDER } from '../src/walking/traversal.js';
import { CLIMB } from '../src/walking/explorer.js';
import { TAKEOFF } from '../src/walking/bellTower.js';
import { STRIPE } from '../src/walking/aqueductData.js';
import { VAULT_END } from '../src/walking/walkerData.js';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/ruins';
const review=process.env.REVIEW==='arms';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
const course=cliffsideRuins();
async function open(touch=false,stage=touch?'bend':'',trial=false) {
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
  await p.goto(base+'?start=ruins'+(stage?'&stage='+stage:'')+(['bell','zip'].includes(stage)?'&finish=bell':'')+(trial?'&trial=1':'')+(touch?'&character=mira':'')+(review?'&review=arms':''));
  const w=await ready();
  assert.equal(w.profile,'explorer');
  assert.equal(await p.locator('#drill optgroup[label="Explorer"] option:checked').textContent(),'Cliffside Ruins');
  return {p,step,shot,until,ready};
}

async function crossing(k,step,until,shot) {
  const {balcony,dock,fork}=course.crossing;
  await until(w=>w.ruins.checkpoint==='bend');await shot('bend');
  if(review) {
    await until(w=>w.passage && w.passageTravel>-.52,1);
    await shot('bend-approach');
  }
  await until(w=>w.passage && w.passageTravel>1.4,6);
  await shot('enter-bend');
  await until(w=>w.passageTravel>3.65,3);
  await k.up('w');await k.up('Shift');await step(20);
  await shot('inside');
  const pause=await step(30);
  await k.down('s');assert.ok((await step(23)).passageTravel<pause.passageTravel);
  await k.up('s');await shot('backtrack');
  await k.down('d');
  await until(w=>w.passageTravel>5.25);await shot('along');
  await until(w=>w.passageTravel>6.96);await shot('outside');
  await k.up('d');await k.down('w');
  if(review) {
    await until(w=>w.passageTravel>course.crossing.bend.length-.22,1);
    await shot('bend-release');
  }
  await until(w=>w.ruins.checkpoint==='transfer',6);
  await shot('balcony');
  await until(w=>w.z<balcony.back+.86,1);await k.up('w');await step(20);
  await shot('lip');
  await k.press('f');await step(55);await shot('lower');
  await until(w=>w.action===HANG);assert.ok((await step(25)).cameraDistance>3);await shot('hang');
  await k.down('d');await k.press('Space');
  await until(w=>w.action===LEDGE_JUMP);await k.up('d');
  await step(28);await shot('transfer');
  await until(w=>w.action===HANG && w.x<2);assert.ok((await step(18)).cameraDistance>3);await shot('caught');
  await k.press('ArrowDown');assert.ok((await step(11)).cameraDistance>3);await shot('drop');
  await until(w=>w.ruins.checkpoint==='basin');
  assert.ok((await step(30)).cameraDistance>3);await shot('basin');
  await k.down('a');await until(w=>w.x<.4,1);await k.up('a');await step(18);
  await k.down('w');await until(w=>w.z<dock.front+.6,1);await k.press('Space');
  await step(24);await shot('pull');
  await until(w=>w.z<dock.back+.81,1);await k.up('w');await step(20);await shot('dock');
  await until(w=>w.ruins.docked!==1,6);
  await until(w=>w.ruins.docked===1,6,580);await shot('board');
  await k.down('w');await until(w=>w.z<dock.back-1.3,2);await k.up('w');
  assert.ok((await step(100)).ruins.riding);
  await shot('ride');
  await until(w=>w.ruins.back-fork.front<2.72,1);
  await k.down('w');
  await until(w=>w.ruins.open===-1,1);await shot('arrival');
  const off=await until(w=>!w.ruins.riding,1);
  assert.ok(off.ruins.back-fork.front>.08 && off.ruins.open===-1 && !off.ruins.docked && !off.y);
  await shot('step-off');
  await until(w=>w.z<fork.front-2.6,2);await k.up('w');await step(20);
  assert.equal((await step(0)).ruins.checkpoint,'fork');
  await shot('split');
  await k.down('Shift');await k.down('w');
  await until(w=>w.z<fork.back-2.4,2);await shot('breaking');
  await until(w=>w.z<fork.back-4.57,1);await k.press('Space');
  await step(31);await shot('shortcut');
  assert.equal((await until(w=>w.ruins.checkpoint==='tower')).ruins.branch,2);
}

async function movingCatch() {
  const {p,step,shot,until}=await open(false,'ferry'),k=p.keyboard;
  const {dock}=course.crossing;
  await until(w=>w.ruins.docked===-1,6);
  await step(64);
  await k.down('w');await until(w=>w.z<dock.back+1.4,1);await k.press('Space');
  await step(32);await shot('ferry-jump');
  const catchAt=await until(w=>w.vaultTime<VAULT_END,1,110);
  await k.up('w');await step(7);await shot('ferry-reach');
  await until(w=>w.action===HANG,1,80);
  const hang=await step(46);
  assert.ok(hang.ruins.front>catchAt.ruins.front+.5 && hang.cameraDistance>3);
  assert.equal(hang.ruins.checkpoint,'ferry');
  await shot('ferry-hang');
  await k.down('d');assert.ok((await step(20)).x>.25);await k.up('d');await shot('ferry-shimmy');
  await k.down('a');assert.ok(Math.abs((await step(20)).x)<.06);await k.up('a');await shot('ferry-reverse');
  await k.press('Space');await step(12);await shot('ferry-pull');
  await step(36);await shot('ferry-plant');
  await until(w=>w.ruins.riding,1,110);await shot('ferry-top');
  await p.close();
  console.log('PASS moving catch, hang, shimmy, reverse and pull-up');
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
  await crossing(k,step,until,shot);
  await k.up('Shift');
  await until(w=>w.climbReady,1);
  await k.down('Space');
  await until(w=>w.action===CLIMB && w.longReach && w.transfer>.46);
  await shot('leap');
  await until(w=>w.vaultTime<.94,6,420);
  await k.up('Space');await k.up('w');
  assert.equal((await until(w=>w.ruins.summit)).ruins.route,1);
  await shot('gold');
  await k.press('r');
  assert.equal((await step(4)).ruins.checkpoint,'gate');
  if(review)await p.goto(base+'?start=ruins&stage=fork&review=arms');
  else {
    await p.selectOption('#passage-stage select','fork');
    await p.waitForURL(/stage=fork/);
  }
  assert.equal((await ready()).ruins.checkpoint,'fork');
  // Let the first slab fall and confirm the checkpoint rebuilds it.
  await k.down('w');await until(w=>w.z<course.crossing.fork.back-1.1,1);
  await k.up('w');await step(32);await shot('cracks');
  await step(47);await shot('crumble');
  await until(w=>w.ruins.branch===0 && w.ruins.checkpoint==='fork');
  await step(18);await shot('restored');
  await k.down('a');await until(w=>w.x<-5.55,2);await k.up('a');await step(20);await shot('detour');
  await k.down('w');await until(w=>w.z<course.court.front-2.1,6,550);
  await k.up('w');await step(18);await shot('return');
  await k.down('d');await until(w=>w.x>-.44,1);await k.up('d');
  assert.equal((await step(18)).ruins.branch,1);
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
  assert.equal((await until(w=>w.ruins.summit)).ruins.route,2);
  await shot('teal');
  await p.close();
  console.log('PASS passages, rope, gap, bends, ledge transfer, terrace, swing, slab recovery, both paths and summit routes, reset and orbit');
}

async function touch(){
  const {p,step,shot,until,ready}=await open(true);
  const input=await p.context().newCDPSession(p);
  const send=(type,...touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function point(selector,id,dy=0) {
    const b=await p.locator(selector).boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2+dy};
  }
  const up=await point('#stick',1,-35), jump=await point('#jump',2);
  const right={...up,x:up.x+35,y:up.y+35};
  const {balcony,dock,fork}=course.crossing;
  await send('touchStart',up);
  await until(w=>w.passageTravel>3.6,4,520);
  await send('touchMove',right);await until(w=>w.passageTravel>5.25);
  await shot('touch-bend');
  await until(w=>w.passageTravel>6.94);
  await send('touchMove',up);
  await until(w=>w.z<balcony.back+.86,2,510);
  await send('touchEnd');await step(20);
  await p.locator('#lower').tap();
  await until(w=>w.action===HANG);
  assert.ok((await step(25)).cameraDistance>8);
  assert.equal(await p.locator('#jump').textContent(),'Jump');
  await shot('touch-lip');
  await send('touchStart',right);
  await send('touchStart',right,jump);await until(w=>w.action===LEDGE_JUMP);
  await send('touchEnd');
  await until(w=>w.action===HANG && w.x<2);await shot('touch-catch');
  await p.locator('#crouch').tap();
  await until(w=>w.ruins.checkpoint==='basin');await step(18);
  await send('touchStart',up);
  await until(w=>w.z<dock.front+.6,1);
  await send('touchStart',up,jump);
  await until(w=>w.ruins.checkpoint==='ferry');
  await send('touchEnd');await step(18);
  await send('touchStart',up);await until(w=>w.z<dock.back+.81,1);
  await send('touchEnd');await step(18);
  await until(w=>w.ruins.docked!==1,6);
  await until(w=>w.ruins.docked===1,6,580);
  await send('touchStart',up);await until(w=>w.z<dock.back-1.3,2);
  await send('touchEnd');assert.ok((await step(100)).ruins.riding);
  await shot('touch-ride');
  await until(w=>w.ruins.docked===-1,4);
  await send('touchStart',up);await until(w=>w.z<fork.front-2.6,2);
  await send('touchEnd');await step(20);
  assert.equal((await step(0)).ruins.checkpoint,'fork');
  await shot('touch-paths');
  await p.selectOption('#passage-stage select','tower');
  await p.waitForURL(/stage=tower/);
  assert.equal((await ready()).ruins.checkpoint,'tower');
  await send('touchStart',up);
  await until(w=>w.climbReady);
  await send('touchStart',up,jump);
  await until(w=>course.tower.holds[w.holdId]?.fork);
  await shot('touch-fork');
  await until(w=>w.vaultTime<.94,8,520);
  await send('touchEnd');
  await until(w=>w.ruins.summit);
  await shot('touch-summit');
  await p.close();
  console.log('PASS touch bends, transfer, drop, pull-up, moving platform, climb and summit');
}
// Use the same input route on a desktop and a portrait touch screen.
async function aqueduct(touch=false) {
  const {p,step,shot,until}=await open(touch,'aqueduct'),k=p.keyboard;
  const {entry,launch,gallery,runway}=course.aqueduct;
  const input=touch && await p.context().newCDPSession(p);
  async function point(selector,id){
    const b=await p.locator(selector).boundingBox();
    return {id,x:b.x+b.width/2,y:b.y+b.height/2};
  }
  const stick=touch && await point('#stick',1),jump=touch && await point('#jump',2);
  const send=(...touchPoints)=>input.send('Input.dispatchTouchEvent',
    {type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
  let key,direction;
  async function move(axis){
    key=axis;
    if(!touch)return k.down(axis);
    direction={...stick,x:stick.x+(axis==='d'?35:axis==='a'?-35:0),y:stick.y-(axis==='w'?35:0)};
    await send(direction);
  }
  const press=()=>touch?send(direction,jump):k.press('Space');
  const release=()=>touch?send():k.up(key);
  async function frame(n,name){
    const w=await step(n);
    assert.ok(w.cameraDistance>2.3,name+' camera '+w.cameraDistance);
    await shot((touch?'touch-':'')+name);
  }
  async function leap(from,name) {
    await move('w');
    const a=course.aqueduct.anchors[from];
    await until(w=>w.z<(a?w.ruins.decks[from][0]-a.d:from.back)+STRIPE,1,200);
    await frame(0,name+'-line');
    await press();
    await frame(24,name+'-jump');
    const contact=await until(w=>w.vaultTime<VAULT_END || w.y===0 && w.jumpTime>=.8,1,88);
    await release();
    if(contact.vaultTime<VAULT_END){
      await frame(6,name+'-catch');
      await until(w=>w.action===HANG,1,30);await frame(23,name+'-hang');
      return true;
    }
    await step(18);
    return false;
  }
  async function pull(name){
    if(touch)await p.locator('#jump').tap();
    else await k.press('Space');
    await frame(25,name+'-pull');await frame(35,name+'-knee');
    await until(w=>w.vaultTime===VAULT_END&&!w.action,2,130);
    await frame(20,name+'-up');
  }
  await frame(8,'aqueduct');
  if(await leap(entry,'first'))await pull('first');
  assert.equal((await step(0)).ruins.rider,0);
  // Start the run as the first swing turns away from the launch deck.
  await until(w=>w.ruins.decks[0][0]>entry.back-1.02,2,340);
  await step(32);
  assert.ok(await leap(0,'second'));
  await pull('second');
  assert.equal((await step(0)).ruins.rider,1);
  if(await leap(1,'landing'))await pull('landing');
  assert.equal((await step(0)).ruins.checkpoint,'lift');
  await until(w=>w.ruins.decks[2][1]>gallery.frontY-.25,6,830);
  await until(w=>w.ruins.decks[2][1]<launch.frontY+.87,2,700);
  await frame(0,'lower-lift');
  assert.ok(await leap(launch,'lift'));
  await until(w=>w.ruins.decks[2][1]>gallery.frontY-1.84,3,360);
  await frame(0,'rising');
  const high=await until(w=>w.ruins.decks[2][1]>=gallery.frontY-.3);
  assert.equal(high.action,HANG);
  await frame(0,'raised');await pull('lift');
  if(await leap(2,'upper'))await pull('upper');
  assert.equal((await step(0)).ruins.checkpoint,'fracture');
  assert.ok(await leap(gallery,'stone'));
  if(!touch){
    await frame(118,'cracking');
    await until(w=>w.action!==HANG,1,80);await frame(14,'broken');
    await until(w=>!w.ruins.cracks[0] && w.ruins.checkpoint==='fracture');
    assert.ok(await leap(gallery,'retry-stone'));
  }
  await move('d');await frame(14,'shimmy');await release();
  await move('a');await frame(14,'reverse-stone');await release();
  for(let i=0;i<2;i++){
    await move('d');await press();
    await until(w=>w.action===LEDGE_JUMP,1,14);await release();
    await frame(29,'reach-'+i);
    await until(w=>w.action===HANG,1,56);
    await frame(24,'hold-'+i);
  }
  await pull('stone');
  assert.equal((await step(0)).ruins.checkpoint,'kick');
  await move('w');
  await until(w=>w.action===WALL,1,200);
  await frame(22,'wall');
  await until(w=>w.z<runway.back-4.5,1,120);
  await frame(0,'kick-line');await press();await frame(14,'kick-flight');
  await until(w=>w.vaultTime<VAULT_END,1,85);
  await release();await frame(6,'kick-catch');
  await until(w=>w.action===HANG,1,45);await frame(24,'kick-hang');
  await pull('kick');
  assert.equal((await step(0)).ruins.rider,3);
  if(await leap(3,'final'))await pull('final');
  await until(w=>w.ruins.aqueductComplete,1,60);
  await frame(12,'finish');
  assert.equal((await step(0)).ruins.finished,false);
  await p.close();
  console.log('PASS',touch?'touch':'keyboard','Hanging Aqueduct, twin swings, rising lift, breaking ledges, wall kick and moving catch');
}
async function bellTower(touch=false) {
  const {p,step,shot,until,ready}=await open(touch,'bell',!touch),k=p.keyboard;
  const {court,top,cable}=course.bell;
  const frame=async(n,name)=>{
    const w=await step(n);
    await shot((touch?'touch-':'')+'bell-'+name);
    assert.ok(w.cameraDistance>2.3,name+' camera '+w.cameraDistance);
    return w;
  };
  let jump=()=>k.press('Space');
  const start=await frame(5,'start');
  if(!touch)assert.equal(start.ruins.trial.ticks,0);
  if(touch){
    const input=await p.context().newCDPSession(p);
    const point=async(sel,id,dy=0)=>{
      const b=await p.locator(sel).boundingBox();
      return {id,x:b.x+b.width/2,y:b.y+b.height/2+dy};
    };
    const stick=await point('#stick',1,-35),button=await point('#jump',2);
    const send=(...touchPoints)=>input.send('Input.dispatchTouchEvent',
      {type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
    await p.locator('#run').tap();
    await send(stick);
    jump=async()=>{await send(stick,button);await send();await send(stick);};
  }else{
    await k.down('Shift');await k.down('w');
  }
  for(let i=0;i<2;i++){
    await until(w=>w.vaultTime<VAULT_END,1,110);
    await frame(11,'vault-'+i);
    assert.ok((await until(w=>w.vaultTime===VAULT_END,1,35)).speed>5);
  }
  await until(w=>w.y>1,1,95);await frame(0,'drop');
  await until(w=>w.verticalVelocity< -4 && w.y<1.28,1,55);await frame(0,'roll-cue');await jump();
  await until(w=>w.impact===SHOULDER,1,30);
  await frame(22,'roll');
  async function launch(deck,name){
    await until(w=>w.z<deck.back+TAKEOFF,1,180);
    await frame(0,name+'-line');
    await jump();await frame(20,name+'-jump');
  }
  await launch(court,'bars');
  for(let i=0;i<3;i++){
    await until(w=>w.action===SWING,1,65);
    await frame(7,'bar-grip-'+i);
    await until(w=>w.swingAngle>.32,1,55);
    await frame(0,'swing-'+i);await jump();await frame(14,'release-'+i);
  }
  await until(w=>w.ruins.checkpoint==='shaft',2,100);await frame(25,'lane');
  for(let i=0;i<3;i++){
    await until(w=>w.action===WALL,1,120);
    await frame(8,'plant-'+i);
    await until(w=>w.actionTime>=.31,1,30);
    await frame(0,'kick-'+i);await jump();await frame(15,'rise-'+i);
  }
  await until(w=>w.ruins.checkpoint==='zip',1,140);await frame(18,'top');
  await launch(top,'zip');
  await until(w=>w.zipSpeed>0,1,48);
  await frame(6,'grip');await frame(29,'slide');await frame(52,'line');
  await until(w=>w.poleZ<cable.endZ+2.8,1,170);
  await frame(0,'flags');await jump();await frame(15,'leap');
  await until(w=>w.ruins.finished,1,100);await frame(23,'finish');
  if(!touch){await k.up('w');await k.up('Shift');}
  const finish=await frame(40,'bell');
  if(touch){
    await p.locator('#lesson').tap();
    assert.equal((await step(5)).ruins.finished,false);
  }
  if(!touch && !review){
    const trial=finish.ruins.trial;
    assert.ok(trial.newBest && trial.best===trial.ticks);
    await p.reload();
    const saved=(await ready()).ruins.trial;
    assert.equal(saved.best,trial.best);
    assert.equal(saved.ticks,0);
    await k.down('w');
    const replay=await frame(69,'ghost');
    assert.ok(replay.ruins.trial.ghost && replay.ruins.trial.ghostZ<replay.z-1);
    await k.up('w');
    await k.press('r');
    assert.equal((await step(4)).ruins.trial.ticks,0);
  }
  await p.close();
  console.log('PASS',touch?'touch':'keyboard','Bell Tower, paired vaults, timed roll, three bars, three kicks and zip line');
}

async function zipCatch(){
  const {p,step,shot,until}=await open(false,'zip'),k=p.keyboard;
  const {top,cable}=course.bell;
  await k.down('Shift');await k.down('w');
  await until(w=>w.z<top.back+TAKEOFF,1,100);
  await k.press('Space');
  await until(w=>w.zipSpeed>0 && w.poleZ<cable.endZ+5.7,1,190);
  await k.press('Space');await step(1);
  await k.up('Shift');
  await until(w=>w.vaultTime<VAULT_END,1,80);
  await k.up('w');await shot('bell-catch');
  await until(w=>w.action===HANG,1,30);
  assert.equal((await step(32)).action,HANG);
  await shot('bell-hang');
  await k.press('Space');await step(16);await shot('bell-haul');
  await until(w=>w.ruins.finished,1,130);
  await p.close();
  console.log('PASS early zip-line release, catch, hang and haul up at the bell');
}

try {
  if(!process.env.BELL_ONLY){
    if(!review)await wheelSteering(open);
    if(!review)await goldRun(open,course.tide);
    if(!review)await playTide(open,course.tide,review,process.env.TIDE_START,true);
    await playTide(open,course.tide,review,process.env.TIDE_START);
  }
  if(!process.env.TIDE_ONLY){
    await zipCatch();
    await bellTower();
    if(!review)await bellTower(true);
    if(!process.env.BELL_ONLY){
      await aqueduct();
      if(!review)await aqueduct(true);
      await movingCatch();
      await desktop();
      if(!review)await touch();
    }
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}

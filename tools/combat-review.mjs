// Exercise the actual Walking Studio input handlers with a fixed display clock.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {drills,scrambleDeck,swingLine,momentumMarks} from '../src/parkour/layout.js';
import {FINISH,MISS} from '../src/walking/momentum.js';
import {HANG,SWING,UP,SHOULDER,SOFT,STUMBLE} from '../src/walking/traversal.js';
import {jumpDecks,mantleLineInset,tallPlatform,stairCourse} from '../src/walking/ground.js';
import {beam,courseParts,RADIUS,roomToStand} from '../src/walking/course.js';
import {CLIMB_OVER,HAND_VAULT,SPRINT_HURDLE,VAULT_END} from '../src/walking/vault.js';

const base=process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out=process.env.SHOTS || 'artifacts/parkour/combat/after';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const p=await browser.newPage({viewport:{width:960,height:544}});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{
  let time=0, callbacks=new Map(), id=0;
  window.requestAnimationFrame=f=>{callbacks.set(++id,f);return id;};
  window.cancelAnimationFrame=i=>callbacks.delete(i);
  window.stepFrames=n=>{
    if(!time)time=performance.now();
    for(let i=0;i<n;i++){
      const pending=callbacks;callbacks=new Map();
      time+=1000/60;
      for(const fn of pending.values())fn(time);
    }
    return window.__walking.sample();
  };
  const pad={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  window.padInput=(ids,x,y)=>{pad.axes[0]=x;pad.axes[1]=y;pad.buttons.forEach((b,i)=>{b.pressed=ids.includes(i);b.value=Number(b.pressed);});};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
});
const k=p.keyboard,m=p.mouse;
async function load(query='gear=1'){
  await p.goto(base+'?'+query);
  await p.waitForFunction(()=>!!window.__walking,undefined,{polling:60});
  await step(24);
}
async function step(n,name){
  const s=await p.evaluate(n=>window.stepFrames(n),n);
  if(name)await p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  return s;
}
async function reversals(){
  for(const mode of ['aim','sprint']){
    await load();
    await k.press('2');await step(30);
    await k.down(mode==='aim'?'q':'Shift');
    // Match the original inspection pitch after the new hip camera
    // changed the starting shoulder height and aim elevation.
    await m.move(480,272);
    if(mode==='aim'){
      await m.down({button:'right'});await m.move(480,250);await m.up({button:'right'});
    }
    await k.down('d');await step(57);
    await p.evaluate(()=>document.getElementById('orbit').click());
    if(mode==='sprint'){await m.down();await m.move(480,291);await m.up();}
    const frames=[];
    for(let i=0;i<72;i++){
      if(i===20){await k.up('d');await k.down('a');}
      const {s,data}=await p.evaluate(video=>{
        const s=window.stepFrames(1);
        return {s,data:video?document.querySelector('#studio').toDataURL('image/jpeg',.90).split(',')[1]:null};
      },!!process.env.VIDEO);
      if(data){
        await writeFile(out+'/'+mode+'-'+i+'.jpg',Buffer.from(data,'base64'));
      }
      frames.push({frame:i,vx:s.vx,yaw:s.yaw,right:s.rightStep,left:s.leftStep,hip:s.hipY,toes:s.toes});
    }
    const first=frames.find(f=>f.vx<0);
    const turn=Math.abs(first.yaw-frames[19].yaw)*180/Math.PI;
    console.log(mode,first.frame,first.right,turn);
    if(mode==='aim')assert.ok(first.frame<=29 && first.right<.12);
    else assert.ok(first.frame<=34 && turn<110 && turn>70);
    // The replay needs timestamps and images from the same run.
    if(process.env.VIDEO)await writeFile(out+'/'+mode+'.json', JSON.stringify(frames));
    await k.up('a');await k.up(mode==='aim'?'q':'Shift');
  }
}
async function shiftFirst(){
  const highlighted=()=>p.locator('#run').evaluate(b=>b.classList.contains('held'));
  for(const route of ['plain','drag','load','unlock']){
    const shift=route==='drag'?'ShiftRight':'ShiftLeft';
    // A new document misses the original Shift keydown. W still reports it.
    if(route==='load')await k.down(shift);
    await load('start=slide&gear=1');
    if(route!=='load')await k.down(shift);
    if(route==='unlock'){
      await k.press('KeyL');
      await p.waitForFunction(()=>!!document.pointerLockElement,undefined,{polling:60,timeout:3000});
      await k.press('KeyL');
      await p.waitForFunction(()=>!document.pointerLockElement,undefined,{polling:60,timeout:3000});
    }
    const idle=await step(18);
    assert.equal(idle.speed,0);
    if(route==='drag'){
      await m.move(480,272);await m.down();await m.move(540,272,{steps:4});await step(6);
    }
    await k.down('KeyW');
    const running=await step(45,'shift-first-'+route);
    assert.ok(running.speed>5.6 && running.run>.99 && await highlighted(),route);
    if(route==='drag')await m.up();
    await k.up(shift);
    const jogging=await step(24);
    assert.ok(Math.abs(jogging.speed-2.75)<.01 && !await highlighted(),route);
    assert.equal(jogging.equipment.shots,0,route);
    await k.up('KeyW');
    console.log('PASS Shift before W, release Shift to jog',route);
  }
}
async function sprintTurns(){
  for(const [name,pixels,ticks] of [['drag',196,8],['locked',-367,2]]){
    const locked=name==='locked';
    await load('start=slide&gear=1');
    await m.move(480,272);
    if(locked){
      await k.press('l');
      await p.waitForFunction(()=>document.pointerLockElement!==null,undefined,{polling:60,timeout:3000});
    }else{
      await k.press('2');await step(36);
    }
    await k.down('w');await k.down('Shift');
    let s=await step(45);
    const heading=s.viewAngle-pixels*.008;
    if(!locked)await m.down();
    for(let i=1;i<=ticks+23;i++){
      if(i<=ticks)await m.move(480+Math.round(pixels*i/ticks),272);
      if(!locked && i===ticks+1)await m.up();
      s=await step(1,i===8?'sprint-turn-'+name:undefined);
      assert.ok(s.speed>5.6 && s.run>.99 && !s.cutFoot,name+' frame '+i+' speed '+s.speed);
      assert.equal(s.equipment.shots,0,name);
    }
    assert.ok(Math.cos(s.viewAngle-heading)>.998 && Math.cos(s.yaw-heading-Math.PI)>.998,name);
    // Locked fire stays immediate. A stationary free-cursor hold still
    // starts a burst after the drag threshold.
    await m.down();s=await step(locked?2:20);await m.up();
    assert.ok(s.equipment.shots>=(locked?1:2),name);
    await k.up('w');await k.up('Shift');
    if(locked){
      await k.press('l');
      await p.waitForFunction(()=>!document.pointerLockElement,undefined,{polling:60,timeout:3000});
    }
    console.log('PASS W + Shift camera turn and intentional fire',name);
  }
}
async function controls(){
  await load('start=equipment');
  await k.press('e');await step(25,'ready');
  await m.click(480,272);
  let s=await step(4,'shot');
  assert.ok(s.equipment.shots===1 && !s.equipment.focus && s.equipment.cleared===1);
  assert.ok(await p.locator('#reticle').isVisible());
  await m.wheel(0,120);await p.waitForTimeout(60);s=await step(30);
  assert.equal(s.equipment.selected,2);
  await m.down();await step(11);
  await m.down({button:'right'});s=await step(13,'aim-in');
  assert.ok(s.equipment.focus===1 && s.equipment.shots>=4,JSON.stringify(s.equipment));
  await m.up({button:'right'});s=await step(15,'aim-out');
  assert.ok(!s.equipment.focus && s.equipment.shots>=6);
  await m.up();
  await k.press('r');s=await step(6);assert.ok(s.equipment.reload);
  await k.press('l');
  await p.waitForFunction(()=>document.pointerLockElement===document.querySelector('#studio'),undefined,{polling:60,timeout:3000});
  const yaw=s.viewAngle;
  await m.move(600,300,{steps:4});s=await step(8);
  assert.ok(Math.abs(s.viewAngle-yaw)>.25,'mouse look without a button');
  await k.press('l');await p.waitForTimeout(60);
  assert.ok(await p.evaluate(()=>!document.pointerLockElement));
  await load();
  await k.down('ControlLeft');await k.down('a');s=await step(30,'ctrl');
  assert.ok(s.crouch>.9 && s.x<-.1 && Math.cos(s.yaw)<-.99);
  await k.up('ControlLeft');await k.up('a');
  await k.press('Backspace');await step(8);
  await k.down('s');s=await step(40,'backpedal');
  assert.ok(s.backStep>.98 && s.z>1 && Math.cos(s.yaw)<-.99);
  await k.up('s');await k.press('Backspace');await step(8);
  await k.press('2');await step(30);
  await k.down('w');await k.down('Shift');await step(45,'running');
  await k.press('c');s=await step(10);
  // Probe the actual entrance. A quicker slide can already be clear of
  // the far edge by the old fixed-frame Jump press.
  while(s.z>beam.z && roomToStand(s.x,s.z,courseParts) && s.slide)s=await step(1);
  assert.ok(!roomToStand(s.x,s.z,courseParts) && s.z>beam.z);
  await k.press('Space');s=await step(4,'beam');
  assert.ok(!s.y && s.crouch>.75 && !s.slideJump,'beam must block rising');
  await m.down();s=await step(9,'slide-shot');
  assert.ok(s.slide>.9 && s.equipment.shots>=2 && !s.equipment.focus && !s.equipment.busy);
  await m.up();s=await step(12);
  assert.ok(roomToStand(s.x,s.z,courseParts) && !s.y && !s.slideJump && !s.slideJumpBuffer);
  await k.up('w');await k.up('Shift');
  await load('start=footwork&gear=1');
  await k.down('w');await k.down('Shift');await step(45);
  await k.press('c');await step(24);await k.press('Space');s=await step(19,'jump');
  assert.ok(s.y>.05);await k.up('w');await k.up('Shift');
  console.log('PASS hip fire, mouse look, held fire through aim, wheel, backpedal, crouch, slide fire and jump');
  await load('start=equipment');
  const pad=async(ids=[],x=0,y=0)=>p.evaluate(a=>window.padInput(...a),[ids,x,y]);
  await pad([2]);await step(4);await pad();s=await step(16);
  assert.ok(!s.equipment.inventory);
  await pad([2]);s=await step(32);assert.ok(s.equipment.draw===1);
  await pad([7]);s=await step(4,'pad-hip');
  assert.ok(s.equipment.cleared===1 && !s.equipment.focus);
  await pad([6]);s=await step(14);assert.equal(s.equipment.focus,1);
  await pad();await step(16);
  await pad([10]);await step(2);await pad();await step(6);await pad([10]);await step(1);
  await pad();s=await step(48,'auto-run');
  assert.ok(s.speed>5 && s.z<1.1);
  await pad([],0,1);s=await step(35);assert.ok(s.vz>0 && s.speed<3);
  console.log('PASS hold to collect, controller hip fire, sight zoom and double-click auto-run');
}
async function mantle(){
  for(const route of ['unarmed','rifle','pad']){
    await load('start=tall-platform'+(route==='unarmed'?'':'&gear=1'));
    if(route==='rifle'){await k.press('2');await step(36);}
    const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
    if(route==='pad'){await pad([10]);await step(2);await pad([]);}
    else {await k.down('w');await k.down('Shift');}
    let s=await step(1), tapped=false, air=false, caught=false;
    for(let i=0;i<125;i++){
      if(!tapped && s.z<tallPlatform.front+mantleLineInset){
        if(route==='pad')await pad([0]);
        else await k.down('Space');
        await step(1);
        if(route==='pad')await pad([]);
        else await k.up('Space');
        tapped=true;
      }
      s=await step(1);
      assert.notEqual(s.action,HANG,route);
      if(s.y>0 && s.vaultTime===VAULT_END)air=true;
      if(s.vaultTime<VAULT_END)caught=true;
      else if(caught)break;
    }
    assert.ok(tapped && air && caught && s.vaultTime===VAULT_END && !s.y,route);
    assert.equal(s.groundY,tallPlatform.frontY);
    assert.ok(s.speed>5.6 && s.vz< -5.6,route+' exit speed '+s.speed);
    const exit=s;
    s=await step(12,'mantle-'+route);
    assert.ok(exit.z-s.z>1.1 && !s.y && s.speed>5.6);
    if(route!=='pad'){await k.up('w');await k.up('Shift');}
    console.log('PASS one Jump tap, no hang, running exit',route,exit.speed);
  }
  for(const [name,tilt,distance] of [['light',.54,.88],['early',1,3.13],['flush',1,RADIUS]]){
    await load('start=tall-platform&gear=1');
    const pad=ids=>p.evaluate(({ids,tilt})=>window.padInput(ids,0,-tilt),{ids,tilt});
    await pad([]);
    let s=await step(1);
    for(let i=0;i<255 && s.z>tallPlatform.front+distance+.001;i++)s=await step(1);
    if(name==='flush')s=await step(6);
    assert.ok(Math.abs(s.z-tallPlatform.front-distance)<.05,name);
    const entry=s.speed;
    if(name==='flush')assert.equal(entry,0);
    await pad([0]);await step(1);await pad([]);
    let caught=false;
    for(let i=0;i<130;i++){
      s=await step(1);
      assert.notEqual(s.action,HANG,name);
      if(s.vaultTime<VAULT_END)caught=true;
      else if(caught)break;
    }
    assert.ok(caught && s.vaultTime===VAULT_END && s.groundY===tallPlatform.frontY && !s.y,name);
    const exit=s;
    s=await step(6,'mantle-'+name);
    assert.ok(s.z<exit.z && s.speed>1 && (!entry || Math.abs(s.speed-entry)<.01),name);
    console.log('PASS one gamepad tap at tall ledge',name,s.groundY,s.speed);
  }
  // Miss the first jump completely, then tap on the first grounded frame.
  await load('start=platforms&gear=1');
  const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  await pad([10]);await step(1);await pad([]);
  let s=await step(60);
  for(let i=0;i<65 && (s.groundY || s.y);i++)s=await step(1);
  const target=jumpDecks[1];
  assert.ok(!s.y && !s.groundY && s.impact && Math.abs(s.z-target.front-RADIUS)<.001);
  await pad([0]);await step(1);await pad([]);
  s=await step(48,'mantle-gap-grip');
  assert.ok(s.vaultTime<VAULT_END && s.action!==HANG);
  s=await step(34,'mantle-gap-exit');
  assert.ok(s.groundY===target.frontY && !s.y && s.vz< -5.6);
  console.log('PASS jump from the bottom of the gap during landing recovery');
}
async function hurdles(){
  const stick=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  async function click(id){
    const b=await p.locator(id).boundingBox();
    assert.ok(b,id+' is visible');
    await m.click(b.x+b.width/2,b.y+b.height/2);
    return step(2);
  }
  async function padTap(id){
    await p.evaluate(id=>window.padInput([id],0,0),id);
    await step(2);
    await p.evaluate(()=>window.padInput([],0,0));
    return step(2);
  }
  for(const lane of ['vault','hurdle']) for(const pad of [false,true]){
    await load('start='+lane+'&gear=1');
    assert.equal(await p.locator('#drill').inputValue(),lane);
    assert.match(await p.locator('#lesson').innerText(),/Tap (Space|A) /);
    if(pad){
      await padTap(9);
      await padTap(2);
      await step(2,lane+'-auto-menu');
      await padTap(1);
    }else{
      await k.down('Shift');await k.down('w');
      const blocked=await step(90,lane+'-manual-stop');
      assert.ok(!blocked.autoHurdle && !blocked.speed && !blocked.y && blocked.vaultTime===VAULT_END);
      await k.up('w');await k.up('Shift');
      await k.press('Backspace');await step(3);
      await k.down('Shift');await k.down('w');
      await step(lane==='vault'?54:45);
      await k.press('Space');
      const manual=await step(68,lane+'-manual-exit');
      assert.ok(manual.z<(lane==='vault'?-5:-8) && manual.speed>4 && !manual.y);
      await k.up('w');await k.up('Shift');
      await k.press('Backspace');await step(3);
      await click('#keys');
      await step(2,lane+'-manual-menu');
      await click('#auto-hurdle');
      await click('#keys');
    }
    assert.equal(new URL(p.url()).searchParams.get('autoHurdle'),'1');
    assert.equal((await step(1)).autoHurdle,1);
    assert.doesNotMatch(await p.locator('#lesson').innerText(),/Tap (Space|A) /);
    if(pad)await stick([10]);
    else{await k.down('Shift');await k.down('w');}
    await step(2);
    if(pad)await stick([]);
    let s=await step(40), crossed=false, queued=false;
    for(let i=0;i<64;i++){
      s=await step(1);
      assert.ok(s.speed>5.6,lane+' stalled at '+s.z);
      if(s.vaultTime===VAULT_END){if(crossed)break;continue;}
      assert.equal(s.vaultStyle,SPRINT_HURDLE);
      if(!crossed && s.vaultTime>.45){
        crossed=true;
        assert.ok(s.y>.25 && s.equipment.draw<.05);
        await p.screenshot({path:out+'/'+lane+(pad?'-pad':'-keys')+'.jpg'});
      }
      if(pad && !queued && s.vaultTime>.77){
        queued=true;
        await stick([lane==='vault'?0:11]);await step(1);await stick([]);
      }
    }
    assert.ok(crossed && s.vaultTime===VAULT_END && !s.y);
    s=await step(12);
    if(pad){
      assert.ok(queued && (lane==='vault' ? s.y>.1 : s.slide>.4));
      await p.evaluate(()=>window.padInput([],0,0));
    }else{
      assert.ok(s.speed>5.6 && !s.y && !s.slide && s.equipment.draw>.95);
      await k.up('w');await k.up('Shift');
    }
    await k.press('Backspace');s=await step(3);
    assert.ok(!s.speed && s.z>-2 && s.autoHurdle);
    await click('#keys');
    assert.equal((await click('#auto-hurdle')).autoHurdle,0);
    assert.ok(!new URL(p.url()).searchParams.has('autoHurdle'));
    console.log('PASS automatic '+lane+(pad?' and controller follow-up':' and keyboard sprint exit'));
  }
}
async function swingExit(){
  for(const [name,releaseAt] of [['swing',15],['swing',44],['chain',16]]){
    const pad=name==='chain', bars=pad?swingLine.count:1;
    const stick=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
    await load('start='+name+'&gear=1');
    if(pad)await stick([10]);
    else{await k.down('Shift');await k.down('w');}
    let s=await step(1), grip=0, presses=0, catches=0, onto=0;
    if(pad)await stick([]);
    for(let i=1;i<350;i++){
      const onBar=s.action===SWING;
      const release=onBar && (catches===bars ? i-grip===releaseAt : s.swingAngle>.39 && s.swingRate>0);
      const jump=(!presses && s.z< -1.77) || release;
      if(jump){
        presses++;
        if(pad)await stick([0]);else await k.press('Space');
      }
      s=await step(1);
      if(pad && jump)await stick([]);
      if(!onBar && s.action===SWING){catches++;grip=i;}
      assert.notEqual(s.action,HANG);
      if(s.vaultTime<VAULT_END){
        assert.ok(s.vaultGapCatch && s.movingClimb && !s.barFlight);
        assert.ok(s.cameraDistance>3 && s.headScreenY>0 && s.headScreenY<544,
          name+' lost the pull-up at '+s.vaultTime);
        onto=s.vaultOnto;
      }else if(onto)break;
    }
    assert.equal(catches,bars);
    assert.equal(presses,bars+1);
    assert.ok(onto && s.vaultTime===VAULT_END && s.groundY===drills[name].y && !s.y);
    const exit=s.z;
    s=await step(12,name+'-short-'+releaseAt);
    assert.ok(exit-s.z>1.1 && s.vz< -5.6 && !s.y && !s.impact);
    if(pad)await p.evaluate(()=>window.padInput([],0,0));
    else{await k.up('w');await k.up('Shift');}
    console.log('PASS short swing, running exit',name,releaseAt,onto,s.speed);
  }
}
async function momentum(){
  for(const gamepad of [false,true])for(const hold of [true,false]){
    await load('start=momentum');
    const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
    if(gamepad){await pad([10]);await step(2);await pad([]);}
    else {await k.down('w');await k.down('Shift');}
    let s=await step(1), jump=0, slide=0, leap=0,roll=0;
    const path=[0],prefix=(gamepad?'stick':'keys')+(hold?'':'-stride');
    for(let frame=1;frame<370;frame++){
      if(!jump && s.z<momentumMarks.jump){
        jump=frame;
        if(gamepad)await pad([0]);else await k.press('Space');
      }
      if(gamepad && jump && frame===jump+2)await pad([]);
      if(!slide && s.z<momentumMarks.slide){
        slide=frame;
        if(gamepad)await pad([11]);else await k.press('c');
      }
      if(gamepad && slide && frame===slide+1)await pad([]);
      // Tap a fraction early on the pad to exercise the clearance check.
      if(!leap && s.z<momentumMarks.launch+(gamepad?.56:0)){
        leap=frame;
        if(gamepad)await pad([0]);else await k.down('Space');
      }
      if(!hold && leap && frame===leap+2){
        if(gamepad)await pad([]);else await k.up('Space');
      }
      s=await step(1);
      assert.notEqual(s.runStage,MISS,JSON.stringify({prefix,frame,jump,slide,leap,path,z:s.z}));
      if(s.runStage!==path.at(-1))path.push(s.runStage);
      if(s.impact===SHOULDER)roll ||= frame;
      if(slide && frame===slide+22 || leap && frame===leap+21 || roll && frame===roll+15)
        await step(0,prefix+'-run-'+s.runStage);
      if(s.runStage===FINISH)break;
    }
    assert.deepEqual(path,hold?[0,1,2,3,4,5,6,FINISH]:[0,1,2,3,4,5,FINISH]);
    assert.ok(s.speed>5.5 && (hold ? roll : !roll && s.impact===SOFT));
    if(gamepad)await pad([]);else await k.up('Space');
    s=await step(22,prefix+'-finish');
    assert.ok(!s.y && s.vz< -5.6 && s.equipment.draw===1 && !s.jumpBuffer);
    if(!gamepad){
      await m.click(480,272);s=await step(2);
      assert.equal(s.equipment.shots,1);
      await k.up('w');await k.up('Shift');
      await k.press('Backspace');s=await step(2);
      assert.equal(s.runStage,0);
    }
    console.log('PASS momentum run',prefix,{jump,slide,leap,roll});
  }
}
async function edgeJumps(){
  for(const route of ['stick-walk','stick-sprint','keyboard-sprint']){
    await load('start=platforms&gear=1');
    const keyboard=route==='keyboard-sprint', sprint=route!=='stick-walk';
    const pad=ids=>p.evaluate(({ids,y})=>window.padInput(ids,0,y),{ids,y:sprint?-1:-.5});
    if(keyboard){await k.down('w');await k.down('Shift');}
    else if(sprint){await pad([10]);await step(1);await pad([]);}
    else await pad([]);
    // Wait for visible loss of support, then press once during the fall.
    let s=await step(sprint?50:195);
    for(let i=0;s.groundY>0 && i<70;i++)s=await step(1);
    assert.ok(!s.groundY && s.y>0 && s.z<tallPlatform.back,route);
    const before=await step(sprint?5:1);
    assert.ok(before.verticalVelocity<0 && (sprint?before.speed>5:before.speed<1.32),route);
    if(keyboard)await k.press('Space');else await pad([0]);
    await step(1);
    if(!keyboard)await pad([]);
    s=await step(7,'edge-'+route);
    assert.ok(s.verticalVelocity>2 && s.y+s.groundY>tallPlatform.frontY,route);
    assert.equal(!!s.edgeLeap,sprint);
    assert.ok(!s.edgeGrace && !s.jumpBuffer,route);
    if(keyboard){await k.up('w');await k.up('Shift');}
    console.log('PASS jump after stepping off',route);
  }
}
async function uphill(){
  const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  for(const [entry,frames,controller,gear] of [
    ['stairs',41,false,1],['ramp',50,false,1],['ramp',78,false,1],
    ['stairs',40,true,1],['ramp',49,true,1],['stairs',36,false,0],['ramp',79,false,0]
  ]){
    const name='uphill-'+entry+'-'+frames;
    await load('start='+entry+'&gear='+gear);
    await p.getByRole('button',{name:'Side',exact:true}).click();
    await step(35);
    if(controller){await pad([10]);await step(1);await pad([]);}
    else{await k.down('Shift');await k.down('w');}
    let s=await step(frames,name+'-approach');
    assert.ok(s.groundY>0 && s.groundY<stairCourse.rise*stairCourse.count && !s.y,name);
    if(controller)await pad([0]);else await k.press('Space');
    let peak=0,land=-1;
    for(let i=0;i<90;i++){
      if(controller && i===1)await pad([]);
      const z=s.z;
      s=await step(1);
      const travel=(s.z-z)*(entry==='stairs'?-1:1);
      assert.ok(s.speed>5.6 && s.run>.99 && travel>.09 && s.vaultTime===VAULT_END,
        name+' tick '+i+' speed '+s.speed+' travel '+travel);
      peak=Math.max(peak,s.y);
      if(i===22)await step(0,name+'-flight');
      if(land<0 && peak>0 && !s.y)land=i;
      if(land>=0 && i===land+12){await step(0,name+'-stride');break;}
    }
    assert.ok(peak>.2 && land>20 && !s.y,name);
    if(controller)await p.evaluate(()=>window.padInput([],0,0));
    else{await k.up('w');await k.up('Shift');}
    console.log('PASS',name,controller?'controller':'keyboard','gear',gear,'landing tick',land);
  }
}
async function stride(){
  await load('start=platform&gear=1');
  await p.getByRole('button',{name:'Side',exact:true}).click();
  await step(30);
  await k.down('w');await k.down('Shift');await step(21);await k.press('Space');
  let s=await step(6,'stride-plant');
  assert.ok(s.vaultOnto===HAND_VAULT && s.movingClimb && s.vx>4);
  s=await step(17,'stride-exit');
  assert.ok(s.vaultTime===VAULT_END && s.vx>5.5 && s.groundY===stairCourse.rise*stairCourse.count);
  for(let i=0;i<70 && !s.impact;i++)s=await step(1);
  assert.equal(s.impact,SOFT);
  const start=await step(5,'stride-contact');
  s=await step(10,'stride-pass');
  assert.ok(s.impact===SOFT && s.x-start.x>.85 && s.phase-start.phase>.26);
  await k.up('w');await k.up('Shift');
  console.log('PASS sprint up the stair landing, run off and carry the stride');

  // Drift left on the first deck, then angle the second jump toward the
  // right corner. Tap and release A on each deck, keeping the stick up.
  const pad=(degrees,ids=[])=>p.evaluate(([ids,a])=>window.padInput(ids,Math.sin(a),-Math.cos(a)),
    [ids,degrees*Math.PI/180]);
  await load('start=platforms&gear=1');
  await pad(-35,[10]);await step(1);await pad(-35);await step(28);
  await pad(0);await step(3);await pad(0,[0]);await step(1);await pad(0);
  s=await step(78);
  assert.equal(s.groundY,jumpDecks[1].frontY);
  await pad(25);s=await step(10);
  assert.ok(s.vx>1.8 && s.vz< -5);
  await pad(25,[0]);await step(1);await pad(25);
  s=await step(72,'stride-diagonal-grip');
  assert.ok(s.vaultGapCatch && s.movingClimb && !s.action && s.vaultTime<VAULT_END);
  await pad(0);s=await step(38,'stride-diagonal-exit');
  assert.ok(s.groundY===jumpDecks[2].frontY && !s.y && s.vz< -5.5);
  console.log('PASS two single-tap gamepad jumps and an angled catch on the far deck');
}
async function landing(){
  // Run back along the first deck, turn around and jump onto the open
  // floor beside the timber. Keep the same forward input through contact.
  const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  for(const route of ['keys','unarmed','stick','hold']){
    const stick=route==='stick',roll=route==='hold';
    await load('start=platforms&gear='+(route==='unarmed'?0:1));
    await k.down('w');await step(72);await k.up('w');await step(22);
    await m.move(800,302);await m.down();await m.move(407,307,{steps:10});await m.up();
    await p.getByRole('button',{name:'Side',exact:true}).click();
    await step(52);
    if(stick){await pad([10]);await step(1);await pad([]);}
    else{await k.down('Shift');await k.down('w');}
    let s=await step(1);
    for(let i=0;i<76 && s.z<tallPlatform.front-.43;i++)s=await step(1);
    assert.ok(s.groundY===tallPlatform.frontY && s.vz>5.6,route);
    if(stick)await pad([0]);
    else if(roll)await k.down('Space');
    else await k.press('Space');
    let contact=-1,air=false;
    for(let i=0;i<135;i++){
      if(stick && i===1)await pad([]);
      const z=s.z;
      s=await step(1);
      air ||= s.verticalVelocity>1;
      if(air && !s.y && !s.groundY && contact<0){
        contact=i;
        assert.equal(s.impact,roll?SHOULDER:SOFT,route);
      }
      if(contact<0)continue;
      assert.ok(s.z-z>.09 && s.vz>5.6 && s.run>.99 && !s.crouch && !s.slide && !s.y,
        route+' tick '+i+' speed '+s.vz);
      const t=i-contact;
      if(t===0 || t===11 || t===24)await step(0,'landing-'+route+'-'+t);
      if(t===38)break;
    }
    assert.ok(contact>0 && !s.impact,route);
    if(roll)await k.up('Space');
    if(stick)await p.evaluate(()=>window.padInput([],0,0));
    else{await k.up('w');await k.up('Shift');}
    console.log('PASS tall platform landing',route,'contact',contact,'exit',s.speed);
  }
  // The 4.15 m roof is a different drill. Turn to its east lip, tap
  // once on takeoff and keep Shift + W held until well past the roll.
  await load('start=hard&gear=1');
  await m.move(480,302);await m.down();await m.move(676,302,{steps:10});await m.up();
  await step(45);
  await k.down('Shift');await k.down('w');
  let s=await step(1);
  for(let i=0;i<65 && s.x<26.1;i++)s=await step(1);
  assert.ok(s.groundY===drills.hard.y && s.vx>5.6,'sprint at the high lip');
  await k.press('Space');
  let contact=-1,prep=0;
  for(let i=0;i<160;i++){
    const x=s.x;
    s=await step(1);
    if(s.y)prep=Math.max(prep,s.rollPrep);
    if(contact<0 && !s.y && !s.groundY){
      contact=i;
      assert.equal(s.impact,SHOULDER);
    }
    if(contact<0)continue;
    const t=i-contact;
    assert.ok(s.x-x>.09 && s.vx>5.6 && !s.crouch && !s.slide && !s.y,'high drop tick '+i);
    if(t>0 && t<30)assert.ok(s.equipment.visible<.01,'pistol during roll');
    if(t===0 || t===14 || t===42)await step(0,'landing-high-'+t);
    if(t===52)break;
  }
  assert.ok(contact>0 && prep>.7 && !s.impact && s.run>.99 && s.equipment.draw>.99);
  await k.up('w');await k.up('Shift');
  console.log('PASS high roof tap, roll and sprint',contact,s.speed);
}
async function recovery(){
  // Leave High drop diagonally with the 2.69 m wall just beyond the
  // landing step. Turn slightly outward to approach its far corner.
  for (const stick of [false,true]) {
    const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
    const route=stick?'stick':'keys';
    await load('start=hard&gear=1&profile=adventure');
    await m.move(480,272);await k.press('l');
    await p.waitForFunction(()=>!!document.pointerLockElement,undefined,{polling:50});
    await k.down('w');await step(64);await k.up('w');await step(44);
    await m.move(618,278);await step(10);
    if(stick){await pad([10]);await step(1);await pad([]);}
    else{await k.down('Shift');await k.down('w');}
    let s=await step(1);
    for(let i=0;i<66 && s.x<26.13;i++)s=await step(1);
    assert.ok(s.groundY===drills.hard.y && s.speed>5.6,route);
    if(stick)await pad([0]);else await k.press('Space');
    let contact=-1,exit=-1,climbed=false;
    for(let i=0;i<235;i++){
      if(stick && i===1)await pad([]);
      if(i===57){if(stick)await pad([0]);else await k.down('Space');}
      if(contact>=0){
        const t=i-contact;
        if(t===1)await m.move(591,278);
        if(t===3){if(stick)await pad([]);else await k.up('Space');}
        if(t===10){if(stick)await pad([0]);else await k.press('Space');}
        if(stick && t===12)await pad([]);
      }
      if(exit>=0 && i===exit+12)await m.move(676,278);
      s=await step(1);
      if(contact<0 && !s.y && !s.groundY){
        contact=i;
        assert.equal(s.impact,SOFT,route);
        assert.ok(s.x>35 && s.x<36 && s.z< -6.2 && s.z> -6.8);
      }
      if(contact<0)continue;
      const t=i-contact;
      if(t<10)assert.ok(s.speed>5.6 && !s.y && !s.slide && !s.crouch,route);
      if(t>0 && t<45)assert.ok(s.equipment.visible<.01,route+' gun at tick '+t);
      if(t===0 || t===16 || t===35 || t===70)await step(0,'recovery-'+route+'-'+t);
      climbed ||= s.action===UP;
      assert.notEqual(s.action,HANG);
      if(exit<0 && s.groundY===scrambleDeck.frontY && !s.y && s.vaultTime===VAULT_END)exit=i;
      if(exit>=0 && i===exit+22)break;
    }
    assert.ok(contact>0 && climbed && exit>contact && s.groundY===scrambleDeck.frontY &&
      s.x>40.7 && !s.y && s.speed>5.6 && s.equipment.draw>.99,route+' exit');
    await step(0,'recovery-'+route+'-exit');
    if(stick)await p.evaluate(()=>window.padInput([],0,0));
    else{await k.up('w');await k.up('Shift');}
    await k.press('l');
    console.log('PASS running recovery, second jump, corner climb and sprint',route,contact,exit,s.speed);
  }
}
async function timber(){
  // Face the back of the timber from Deck jumps, with the low rail on
  // the right. Leave the pistol equipped throughout the mouse turn.
  for(const [name,inset] of [['clear',.43],['short',1.7],['recovery',0],['flush',0]]){
    await load('start=platforms&gear=1');
    await m.move(800,272);await k.press('l');
    await p.waitForFunction(()=>!!document.pointerLockElement,undefined,{polling:50});
    if(inset){
      await k.down('w');await step(72);await k.up('w');await step(22);
    }
    await m.move(inset?462:485,280);
    let s=await step(42);
    await k.down('Shift');await k.down('w');
    if(inset){
      for(let i=0;i<70 && s.z<tallPlatform.front-inset;i++)s=await step(1);
      assert.ok(s.groundY===tallPlatform.frontY && s.speed>5.6);
    }else{
      for(let i=0;i<70 && s.z< -7.72;i++)s=await step(1);
      await m.move(412,280);
      if(name==='flush'){
        s=await step(60);
        assert.ok(s.climbReady && s.speed<.4 && Math.abs(s.z-(beam.z-beam.depth/2-RADIUS))<.001);
        assert.match(await p.locator('#lesson').textContent(),/Space to climb/);
      }else{
        for(let i=0;i<22 && s.y;i++)s=await step(1);
        assert.equal(s.impact,STUMBLE);
      }
    }
    await step(0,'return-'+name+'-tap');await k.press('Space');
    if(name==='flush'){
      // Unlock between the jump event and its simulation tick. Neither
      // the queued press nor the held sprint should be lost.
      await k.press('l');
      await p.waitForFunction(()=>!document.pointerLockElement && !document.querySelector('#mouse-look').hidden,
        undefined,{polling:50});
    }
    let catchFrame=-1,cleared=false;
    for(let i=0;i<160;i++){
      s=await step(1);
      if(s.vaultTime<VAULT_END && catchFrame===-1){
        catchFrame=i;
        assert.equal(s.vaultOnto,CLIMB_OVER);
        if(name==='short')assert.ok(s.vaultGapCatch && s.vaultEntryVerticalSpeed<0);
      }
      if(name==='clear' && Math.abs(s.z-beam.z)<beam.depth/2){
        assert.ok(s.y>beam.underside+beam.height && s.vz>5);
        if(!cleared)await step(0,'return-clear-air');
        cleared=true;
      }
      if(catchFrame>=0 && i===catchFrame+24)await step(0,'return-'+name+'-plant');
      if(s.z>beam.z+1.4 && !s.y && s.vaultTime===VAULT_END)break;
    }
    assert.ok(s.z>beam.z+1.4 && !s.y && !s.groundY,name);
    assert.ok(name==='clear'?cleared && catchFrame<0:catchFrame>=0 && s.speed>5.5,name);
    await step(0,'return-'+name+'-exit');
    await k.up('w');await k.up('Shift');await k.press('Escape');
    console.log('PASS return over timber',name);
  }
  const face=beam.z+beam.depth/2;
  const pad=ids=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  for(const stick of [false,true]){
    const name=stick?'bar-descent':'bar-rise';
    await load(stick?'start=slide&gear=1':'start=platforms&gear=1');
    let s;
    if(!stick){
      // Walk back from the Deck jumps spawn and line up between the posts.
      await k.down('s');s=await step(235);
      for(let i=0;i<115&&s.z<-.15;i++)s=await step(1);
      await k.up('s');await step(22);await k.down('a');s=await step(45);
      for(let i=0;i<60&&s.x>.45;i++)s=await step(1);
      await k.up('a');s=await step(30);
      assert.ok(Math.abs(s.x-beam.x)<.3 && s.z>0 && !s.y);
      await k.down('w');await k.down('Shift');
    }else{
      await p.evaluate(()=>document.querySelector('#side').click());
      await step(45);await pad([10]);await step(1);await pad([]);
    }
    s=await step(1);
    for(let i=0;i<100&&s.z>face+(stick?5:2.95);i++)s=await step(1);
    if(stick)await pad([0]);else await k.press('Space');
    let start=-1,peak=0;
    for(let i=0;i<135;i++){
      if(i===1&&stick)await pad([]);
      s=await step(1);
      if(s.vaultTime<VAULT_END){
        if(start<0){
          start=i;
          assert.equal(s.vaultOnto,CLIMB_OVER);
          assert.ok(stick?s.vaultEntryVerticalSpeed< -1.8:s.vaultEntryHeight>.5);
        }
        peak=Math.max(peak,s.y);
        if(i-start<12)assert.ok(s.y>s.vaultEntryHeight-.17);
        if([11,24,45].includes(i-start))await step(0,name+'-'+(i-start));
      }else if(start>=0)break;
    }
    assert.ok(start>0 && peak>1.60 && s.vaultTime===VAULT_END && !s.y && s.z<beam.z-1.4);
    s=await step(8,name+'-exit');
    assert.ok(s.vz< -5.6 && !s.y);
    if(stick)await p.evaluate(()=>window.padInput([],0,0));
    else{await k.up('w');await k.up('Shift');}
    console.log('PASS timber crossing',name,{start,peak,exit:s.speed});
  }
}
async function moves(){
  // Press against the visible face, then jump from the painted stripe.
  // Keep the same clock for keyboard capture and a late gamepad roll.
  await load('start=traversal');
  const frames=out+'/rooftop';
  const record=!!process.env.VIDEO;
  if(record)await mkdir(frames,{recursive:true});
  await k.down('w');await k.down('Shift');
  let s=await step(1), wall=0, roof=0, leap=0, roll=0, recovered=0, pressed=0, second=0;
  let peak=0, sawHands=false;
  for(let i=0;i<350;i++){
    if(!pressed && s.z<scrambleDeck.front+1){await k.down('Space');pressed=i;}
    if(pressed && i===pressed+14)await k.up('Space');
    if(!second && s.z<scrambleDeck.back+.73){await k.down('Space');second=i;}
    const {sample,data}=await p.evaluate(video=>{
      const sample=window.stepFrames(1);
      return {sample,data:video?document.querySelector('#studio').toDataURL('image/jpeg',.94).split(',')[1]:null};
    },record);
    s=sample;
    if(data)await writeFile(frames+'/'+i+'.jpg',Buffer.from(data,'base64'));
    if(s.action===UP && !wall){wall=i;await step(0,'wall-step');}
    if(s.vaultTime>.38 && s.vaultTime<.55 && !s.equipment.visible && !sawHands){
      sawHands=true;await step(0,'pull-up');
    }
    if(wall && !roof && s.vaultTime===VAULT_END && s.groundY===scrambleDeck.frontY)roof=i;
    if(s.edgeLeap && !leap)leap=i;
    if(s.edgeLeap)peak=Math.max(peak,s.groundY+s.y-scrambleDeck.frontY);
    if(leap && i===leap+27)await step(0,'edge-leap');
    if(!roll && s.impact===SHOULDER)roll=i;
    if(roll && i===roll+14)await step(0,'roll');
    if(roll && !s.impact && !recovered)recovered=i;
    if(recovered && i===recovered+24)break;
  }
  await k.up('Space');await k.up('Shift');await k.up('w');
  const result={wall,roof,leap,roll,recovered,peak};
  assert.ok(wall && sawHands && roof>wall && roof-wall<75 && leap>roof && peak>1 &&
    roll>leap && recovered-roll>=30 && recovered-roll<=34 && !s.y && s.speed>5 && s.equipment.draw===1,
    JSON.stringify(result));
  // A preceding side-view check may have left the pointer over a camera button.
  await m.move(480,272);await m.down();s=await step(2,'recovery');await m.up();
  assert.equal(s.equipment.shots,1);
  console.log('PASS scramble, mantle, ledge jump, held roll and return to fire',result);
  await load('start=roll&gear=1');
  const pad=(ids)=>p.evaluate(ids=>window.padInput(ids,0,-1),ids);
  await pad([10]);await step(2);await pad([]);
  for(let i=0;i<140;i++){
    s=await step(1);
    if(s.y>0 && s.y<.8 && s.verticalVelocity<-3)break;
  }
  assert.ok(s.y>0 && s.y<.8);
  await pad([0]);await step(2);await pad([]);
  s=await step(13,'pad-roll');
  assert.equal(s.impact,SHOULDER);
  s=await step(42);
  assert.ok(!s.impact && !s.y && !s.jumpBuffer);
  console.log('PASS late controller tap rolls a drop without rebounding');
}
try{
  const all=process.argv.length===2;
  if(all || process.argv.includes('turn'))await reversals();
  if(all || process.argv.includes('shift'))await shiftFirst();
  if(all || process.argv.includes('steer'))await sprintTurns();
  if(all || process.argv.includes('input'))await controls();
  if(all || process.argv.includes('mantle'))await mantle();
  if(all || process.argv.includes('hurdles'))await hurdles();
  if(all || process.argv.includes('swing'))await swingExit();
  if(all || process.argv.includes('momentum'))await momentum();
  if(all || process.argv.includes('edge'))await edgeJumps();
  if(all || process.argv.includes('uphill'))await uphill();
  if(all || process.argv.includes('stride'))await stride();
  if(all || process.argv.includes('landing'))await landing();
  if(all || process.argv.includes('recovery'))await recovery();
  if(all || process.argv.includes('timber'))await timber();
  if(all || process.argv.includes('moves'))await moves();
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

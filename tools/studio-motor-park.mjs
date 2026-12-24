// Run the actual control path. Only the browser's animation clock is manual.
// Add --video to include the HUD, smoke, impacts and recovery in an MP4.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const out='artifacts/studio-cars',base=process.env.SANDBOX_URL||'http://127.0.0.1:5190/';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1280,height:800}});
const {keyboard:k,mouse:m}=p,errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await p.addInitScript(()=>{
  let connected=false;
  const device={id:'Xbox Wireless Controller',mapping:'standard',connected:true,index:0,
    buttons:Array.from({length:17},()=>({value:0,pressed:false})),axes:[0,0,0,0]};
  window.inputPad=(ids,x)=>{
    connected=true;device.axes[0]=x;
    device.buttons.forEach((b,i)=>{b.pressed=ids.includes(i);b.value=Number(b.pressed);});
  };
  Object.defineProperty(navigator,'getGamepads',{value:()=>connected?[device]:[]});
  let callbacks=new Map(),id=0,tick=0,start=0;
  window.requestAnimationFrame=fn=>{callbacks.set(++id,fn);return id};
  window.cancelAnimationFrame=i=>callbacks.delete(i);
  window.advance=ticks=>{
    if(!start)start=performance.now();
    const now=start+(tick+=ticks)*1000/60;
    const pending=callbacks;callbacks=new Map();
    for(const fn of pending.values())fn(now);
  };
});

const ff=process.argv.includes('--video') && spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',
  '-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-an','-c:v','libx264',
  '-preset','veryfast','-pix_fmt','yuv420p','-crf','17','-movflags','+faststart',out+'/motor-park.mp4'],
  {stdio:['pipe','ignore','inherit']});
const done=ff && once(ff,'close');
const screenshot=()=>p.screenshot({type:'jpeg',quality:92});
async function run(ticks,record=true){
  if(ff && record){
    for(let t=0;t<ticks;t+=2){
      await p.evaluate(()=>window.advance(2));
      if(!ff.stdin.write(await screenshot()))await once(ff.stdin,'drain');
    }
  }else await p.evaluate(n=>{
    for(let j=0;j<n;j+=4)window.advance(Math.min(4,n-j));
  },ticks);
}
async function shot(name){
  const c=await p.evaluate(()=>window.__walking.sample().cars);
  if(name){
    if(c.fuse.some(Boolean) || c.inverted.some(Boolean) || c.wreck.some(Boolean)){
      assert.ok(await p.locator('#car-alert').isHidden(),name);
      assert.doesNotMatch(await p.locator('#lesson').textContent(),/blast|clear|ignit|fire|overturned/i);
    }
    await writeFile(out+'/park-'+name+'.jpg',await screenshot());
    console.log(name,c.stage,c.health,c.damage.map(x=>Math.round(x*100)),c.smashed,c.trails);
  }
  return c;
}
async function open(start){
  await p.goto(new URL('walking/?start='+start+'&gear=1',base).href);
  await p.waitForFunction(()=>window.__walking,null,{polling:80,timeout:45000});
  await run(64,false);
}
async function reset(){
  await k.press('Backspace');await run(48,false);
}
async function aim(dx,dy){
  await m.move(640,370);await m.down({button:'right'});
  await m.move(640+dx,370+dy,{steps:4});await run(32);
}
async function fire(){
  await m.down();await m.up();await run(6);
}
const release=()=>m.up({button:'right'});
async function pad(buttons,ticks,x=0){
  await p.evaluate(([ids,axis])=>window.inputPad(ids,axis),[buttons,x]);
  await run(ticks,false);
}
try{
  await open('motor-park');
  const overlap=await p.evaluate(()=>{
    const box=q=>document.querySelector(q).getBoundingClientRect();
    const a=box('#lesson'),b=box('#gear .kit');
    return a.top<b.bottom && a.bottom>b.top && a.left<b.right && a.right>b.left;
  });
  assert.equal(overlap,false);
  await shot('spawn');await run(32);
  await aim(-55,0);await fire();
  assert.equal((await shot('shards')).glass[0],32);
  await run(26);await release();await run(10);
  await aim(0,60);await fire();await run(16);
  assert.equal((await shot('panel')).marks[0],1);
  await release();await reset();
  await aim(-197,-23);await fire();
  assert.equal((await shot('tyre')).flats[2],8);
  await run(26);await release();await reset();

  // Shoot a rear tyre from the side, board the same car and drive with
  // neutral steering. A bare rim must leave a trace and pull to the left.
  await k.down('a');await run(72,false);await k.up('a');await run(48,false);
  await aim(130,48);await fire();
  assert.equal((await shot('rim')).flats[0],4);
  await run(20);await release();await run(24,false);
  await k.down('w');await run(24,false);await k.up('w');await run(20,false);
  await k.press('e');await run(332,false);
  await k.down('w');await run(78);
  const flat=await shot('sparks');
  assert.ok(flat.yaw[0]>.01 && flat.trails>35 && flat.flats[0]===4);
  await k.up('w');await reset();

  await k.press('e');await run(336,false);
  assert.equal((await shot()).stage,'drive');
  await k.down('w');await run(94);
  assert.equal((await shot('barrier')).smashed,1);
  await run(30);assert.equal((await shot('fence')).smashed,2);
  await run(42);assert.equal((await shot('lamp')).smashed,3);
  await run(50);
  await k.down('d');await k.down('Shift');await run(34);
  const drift=await shot('drift');
  assert.ok(drift.handbrake[0] && drift.slip[0]>.27 && drift.trails>=62 && drift.smashed===5);
  await k.up('Shift');await k.up('d');await run(62);
  const clear=await shot('grip');
  assert.ok(!clear.handbrake[0] && clear.slip[0]<.05);
  await k.up('w');await reset();

  await k.press('t');await run(80);assert.ok((await shot('hit')).down);
  await run(48);const down=await shot('down');
  assert.ok(down.down && down.health>0 && down.health<100);
  await run(58);await shot('rise');
  await run(56);const up=await shot('up');
  assert.ok(!up.down && up.health===down.health);

  await open('rollover');await k.press('e');await run(348,false);
  await k.down('w');await run(194,false);await run(78);await k.up('w');
  assert.ok((await shot('roof')).inverted[0]);
  await run(92);await k.press('e');await run(72);
  await k.down('a');await run(32);await k.up('a');await run(12);
  assert.equal((await shot()).right,0);
  // Turn the camera to keep the car in view through the flip.
  await m.move(640,365);await m.down({button:'right'});
  await m.move(262,397,{steps:6});await run(10);await release();await run(22);
  await k.down('e');await run(56);
  const holding=await shot('hold');
  assert.ok(holding.hold>.65 && holding.hold<.86);
  assert.match(await p.locator('#drive').innerText(),/flip.*%/i);
  await run(26);await shot('flip');await k.up('e');await run(54);
  const saved=await shot('saved');
  assert.ok(!saved.inverted[0] && !saved.fuse[0] && saved.damage[0]>holding.damage[0] && saved.near===0);
  await k.press('e');await run(310,false);await k.down('w');await run(66);await k.up('w');
  const back=await shot('driving');
  assert.ok(back.speed>8 && back.damage[0]===saved.damage[0]);

  await open('motor-park');await k.press('2');await run(44,false);
  await aim(-58,54);await m.down();await run(88);
  const smoke=await shot('smoke');
  assert.ok(smoke.damage[0]>.55 && !smoke.fuse[0]);
  await run(36);await m.up();await release();await run(24);
  assert.ok((await shot('fire')).fuse[0]>0);
  await k.down('Shift');await k.down('s');await run(104);
  await k.up('s');await k.up('Shift');await run(38);
  const safe=await shot('clear');
  assert.ok(safe.fuse[0]>1);
  await run(Math.floor(safe.fuse[0]*30)*2+10);
  const blast=await shot('blast');
  assert.ok(blast.wreck[0] && blast.health===100);
  await run(70);await reset();
  const fresh=await shot();
  assert.ok(!fresh.trails && !fresh.smashed && !fresh.damage.some(Boolean) && !fresh.marks.some(Boolean));
  // Re-run with a standard pad through the browser gamepad interface.
  await pad([],8);await pad([2],8);await pad([],330);
  assert.equal((await shot()).stage,'drive');
  await pad([7],200);await pad([7,1],34,1);
  assert.ok((await shot('pad-drift')).handbrake[0]);
  await pad([],8);assert.ok(!(await shot()).handbrake[0]);
  await open('rollover');
  await pad([],8);await pad([2],8);await pad([],340);
  await pad([7],272);await pad([],92);
  await pad([2],8);await pad([],64);await pad([],32,-1);await pad([],14);
  assert.equal((await shot()).right,0);
  await pad([2],26);assert.ok((await shot()).hold>.25);
  await pad([],8);assert.equal((await shot()).hold,0);
  await pad([2],85);await pad([],52);
  const rescue=await shot('pad-saved');
  assert.ok(rescue.stage==='foot' && rescue.near===0 && !rescue.inverted[0] && rescue.damage[0]>.4);
  assert.deepEqual(errors,[]);
  console.log('PASS Motor Park and rollover recovery');
}finally{
  if(ff)ff.stdin.end();
  await browser.close();
  if(ff)assert.equal((await done)[0],0);
}

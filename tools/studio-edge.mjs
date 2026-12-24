// Replay a steering sequence at fixed intervals using the game's keyboard
// and mouse inputs. Pass --video to also save a 30 fps review with ffmpeg.
import { chromium } from '@playwright/test';
import { blastRadius } from '../src/carFire.js';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const out='artifacts/studio-cars';
await mkdir(out,{recursive:true});
const rollover=process.argv.includes('--rollover');
const url=new URL('walking/?start=ramps',process.env.SANDBOX_URL||'http://127.0.0.1:5190/');
if(rollover)url.searchParams.set('start','rollover');
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1280,height:800}});
const {keyboard:k,mouse:m}=p,errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{
  Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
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
const advance=n=>p.evaluate(n=>{for(let j=0;j<n;j++)window.advance(4)},n);
let ff,finished;
async function frame(record,shot){
  const {c,image}=await p.evaluate(save=>{
    window.advance(1);
    return {c:window.__walking.sample().cars,
      image:save && document.querySelector('#studio').toDataURL('image/jpeg',.94).split(',')[1]};
  },!rollover && (!!shot || !!ff && record));
  if(shot || ff && record){
    // Include the HUD so the escape button and unobstructed fire are visible.
    const bytes=rollover?await p.screenshot({type:'jpeg',quality:93}):Buffer.from(image,'base64');
    if(shot)await writeFile(out+'/edge-'+shot+'.jpg',bytes);
    if(ff && record && !ff.stdin.write(bytes))await once(ff.stdin,'drain');
  }
  return c;
}
async function escape(){
  const shots={204:'flip',344:'damage',512:'smoke',584:'escape',599:'roll',708:'critical',
    824:'burn',1063:'clear',1123:'blast',1277:'chain',1576:'wrecks'};
  const alert=p.locator('#car-alert');
  async function checkHud(stage){
    assert.ok(await alert.isHidden(),stage);
    assert.doesNotMatch(await p.locator('#lesson').textContent(),/blast|clear|ignit|fire|escape|overturned/i);
  }
  for(let n=0;n<1580;n++){
    if(n===272)await k.up('w');
    if(n===564)await k.press('e');
    if(n===583){await k.down('Shift');await k.down('s')}
    if(n===731){
      await k.up('Shift');await k.up('s');await m.move(640,400);await m.down();
    }
    if(n>=731 && n<=747)await m.move(640-82*(n-731)/16,400-4*(n-731)/16);
    if(n===747)await m.up();
    const c=await frame(n%2===0,shots[n]);
    if(n===204)assert.ok(Math.abs(c.bank[0])>1.5 && !c.damage[0] && !c.fuse[0]);
    if(n===344 || n===512 || n===708){
      assert.ok(c.inverted[0] && !c.fuse[0] && !c.wreck[0]);
      assert.ok(Math.abs(c.damage[0]-(n-271)/480)<.01);
      if(n!==708)assert.match(await p.locator('#drive').innerText(),/escape/i);
    }
    if(n===584)assert.equal(c.stage,'rollout');
    if(n===708)assert.equal(c.stage,'foot');
    if(n===824)assert.ok(c.damage[0]===1 && c.fuse[0]>4 && c.fuse[0]<5);
    if(n===1063){
      const player=await p.evaluate(()=>window.__walking.sample());
      assert.ok(c.vehicle===-1 && c.fuse[0]>0 && Math.hypot(player.x-c.x[0],player.z-c.z[0])>=blastRadius);
    }
    if(shots[n] && n>=344)await checkHud(shots[n]);
    if(n===1123)assert.ok(c.wreck[0] && c.fuse[1] && c.damage[2]>0);
    if(n===1576){assert.ok(c.wreck.every(Boolean));assert.equal(c.health,100)}
  }
  await k.press('Backspace');await advance(3);
  const reset=await p.evaluate(()=>window.__walking.sample().cars);
  assert.ok(reset.wreck.every(x=>!x) && reset.damage.every(x=>!x));
  assert.ok(await alert.isHidden());
  // Stay seated through ignition on a second run. Escape is still available.
  await k.press('e');await advance(90);await k.down('w');await advance(68);
  await k.up('w');await advance(138);
  const seated=await frame(false,'seated-fire');
  assert.ok(seated.vehicle===0 && seated.fuse[0]>0);
  await checkHud('seated fire');
  assert.match(await p.locator('#drive').innerText(),/escape/i);
  await k.press('e');await advance(10);
  assert.equal((await p.evaluate(()=>window.__walking.sample().cars)).stage,'foot');
  console.log('PASS rollover, escape before and after ignition, quiet HUD, chain reaction and reset');
}
try{
  if(process.argv.includes('--video')){
    ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg',
      '-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',
      '-movflags','+faststart',out+(rollover?'/rollover.mp4':'/edge-jumps.mp4')],{stdio:['pipe','ignore','inherit']});
    finished=once(ff,'close');
  }
  for(const side of rollover?[1]:[1,-1,0]){
    await p.goto(url.href);
    await p.waitForFunction(()=>window.__walking,null,{polling:100,timeout:35000});
    await advance(6);await k.press('e');await advance(90);
    if(side!==1){
      await p.click('#orbit',{force:true});await m.move(640,400);await m.down();
      await m.move(side?737:836,side?390:374);await m.up();await advance(12);
    }
    await k.down('w');
    if(rollover){await escape();continue}
    if(!side){
      for(let n=0;n<164;n++){
        if(n===80){await k.up('w');await k.down('Space')}
        const c=await frame(n%2===0 || n>=78 && n<=110,n===25?'power':n===95?'brake':'');
        if(n===25)assert.ok(c.pitch[0]>.01);
        if(n===95)assert.ok(c.pitch[0]<-.02);
        if(n===163)assert.ok(!c.speed && Math.abs(c.pitch[0])<.001);
      }
      await k.up('Space');
      console.log('PASS acceleration, brake dive and settling');
      continue;
    }
    const outward=side>0?'d':'a',inward=side>0?'a':'d';
    const label=side>0?'right':'left';
    let takeoff=0,peak=0,landed=false;
    for(let n=0;n<310;n++){
      if(n===21)await k.down(outward);
      if(n===45)await k.up(outward);
      if(n===61)await k.down(inward);
      if(n===81)await k.up(inward);
      const shot=({150:'ramp',195:'air',272:'landing',303:'roof'})[n];
      const c=await frame(n>=(side>0?0:86) && (n%2===0 || n>=134 && n<178 || n>=259 && n<289),shot && label+'-'+shot);
      assert.equal(c.vehicle,0);
      if(c.airborne[0]){
        if(!takeoff){
          assert.ok(Math.abs(c.x[0]-side*4)<.3 && c.z[0]<=-40);
          assert.ok(-side*c.bankRate[0]>0);
          takeoff=-side*c.bank[0];
        }
        peak=Math.max(peak,-side*c.bank[0]);
      }else if(takeoff && !landed){
        assert.ok(c.inverted[0]===-side && !c.fuse[0] && !c.wreck[0]);
        landed=true;
      }
      if(n===309)assert.ok(landed && c.speed<10 && Math.abs(c.bank[0]+side*Math.PI)<.025);
    }
    assert.ok(takeoff>.3 && peak>takeoff+.1);
    await k.up('w');
    console.log('PASS',label,'edge, bank in degrees',Math.round(takeoff*180/Math.PI),'to',Math.round(peak*180/Math.PI));
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  if(ff){ff.stdin.end();assert.equal((await finished)[0],0)}
}

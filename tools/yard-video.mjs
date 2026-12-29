// Offline, uncut canvas recording. Give the real render loop a fixed
// timestamp so encoding a slow frame never delays a kick or skips a pose.
// Only browser inputs drive the simulation. No pose or position injection.
import { chromium } from '@playwright/test';
import { mkdir, rename, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { rangeRun } from './range-video.mjs';
import { rivalRun, squadRun, coverRun, cornerRun, blindRun, dashRun, cameraRun } from './rival-video.mjs';
import { passageCourse } from '../src/walking/passages.js';
import { TURN_END } from '../src/walking/wallTurn.js';
import { turnLips, kickStart, kickEnd, ascentLedges, yardX, yardFinish, yardLane, yardRails, yardGaps, yardLip, yardHeight } from '../src/parkour/layout.js';
import { HANG, LEDGE_JUMP, WALL, SWING } from '../src/walking/traversal.js';

const base=process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out=process.env.SHOTS || 'artifacts/parkour';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
function climbingRun(key,teal) {
  let grab=false, moveAt=0, turned=false, finish=0;
  return async (frame,w)=>{
    if (frame===24) await key.down('w');
    if (!grab && w.z<.56) { await key.press('Space'); grab=true; }
    // Pause to show the tentative reach, then hold Jump through the line.
    if (grab && !moveAt && w.actionTime>.4) moveAt=frame+72;
    if (moveAt && frame===moveAt) await key.down('Space');
    if (teal && w.nextHold===2 && !turned) {
      await key.up('w'); await key.down('d'); turned=true;
    }
    if (turned && w.nextHold===15) {
      await key.up('d'); await key.down('w'); turned=false;
    }
    if (!finish && moveAt && !w.action && w.groundY>0) {
      await key.up('w'); await key.up('Space'); finish=frame+95;
    }
    return finish && frame>=finish && !w.y && w.groundY>5.5;
  };
}
function passagesRun(key,detail) {
  const course=passageCourse();
  let finish=0, stop=0, resume=0, carve=0;
  return async (frame,w)=>{
    if(frame===24) await key.down('w');
    if(detail){
      const s=course.stages[stop];
      if(stop<4 && !resume && w.z<(s.front+s.back)*.5+.12){
        await key.up('w');
        resume=frame+136;
      }
      if(frame===resume && resume){
        await key.down('w');
        resume=0;
        stop++;
      }
      if(!carve && w.z<course.slide.front-.32){
        await key.up('w'); await key.down('s'); await key.down('a');
        carve=1;
      }
      if(carve===1 && w.x<-.93){
        await key.up('a'); await key.down('d'); carve=2;
      }
      if(carve===2 && w.x>.65){ await key.up('d'); carve=3; }
      if(carve===3 && w.z<course.slide.back+3){
        await key.up('s'); await key.down('w'); carve=4;
      }
    }
    if(!finish && w.z<course.finish) {
      await key.up('w');
      finish=frame+56;
    }
    return finish && frame>=finish;
  };
}
async function record(name) {
  const ledge = name === 'ledge', ascent = name === 'ascent', corner = name === 'corner';
  const climb = name === 'ladder' || name === 'high-wall';
  const dir=name==='yard-swings' ? -1 : name==='yard-jumps' ? 1 : 0;
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  const detail=name==='passages-detail', passage=detail || name==='passages';
  const explorer=passage ? passagesRun(p.keyboard,detail) : name==='climb-gold' || name==='climb-teal' ? climbingRun(p.keyboard,name==='climb-teal') : undefined;
  const team=name==='squad';
  const duel=team||name==='rival'||name==='cover-corners'||name==='blind'||name==='cover'||name==='dash'||name==='camera';
  const gear=team ? squadRun(p) : name==='cover-corners' ? cornerRun(p) : name==='blind' ? blindRun(p) : name==='dash' ? dashRun(p) : name==='camera' ? cameraRun(p) : name==='cover' ? coverRun(p) : duel ? rivalRun(p) : name==='equipment' ? rangeRun(p) : undefined;
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  await p.addInitScript(()=>{
    // Keep live controller inputs out of the keyboard and mouse recording.
    Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
    let callbacks=new Map(), id=0, start=0, frame=0;
    window.requestAnimationFrame=fn=>{callbacks.set(++id,fn); return id;};
    window.cancelAnimationFrame=i=>callbacks.delete(i);
    window.captureYard=save=>{
      if (!start) start=performance.now();
      const pending=callbacks;
      callbacks=new Map();
      const now=start+(frame++)*1000/60;
      for(const fn of pending.values()) fn(now);
      const image=save ? document.querySelector('#studio').toDataURL('image/jpeg',.94).split(',')[1] : '';
      const {x,z,action,actionTime,turnTravel,swingAngle,swingRate,y,groundY,equipment,vaultTime,crouch,duel,cover,squad,viewAngle,viewPitch,climbReady,nextHold}=window.__walking.sample();
      return {image,x,z,action,actionTime,turnTravel,swingAngle,swingRate,y,groundY,equipment,vaultTime,crouch,duel,cover,squad,viewAngle,viewPitch,climbReady,nextHold};
    };
  });
  const video=out+'/'+name+'.part.mp4';
  let encoder;
  try {
    const start=passage ? 'passages' : explorer ? 'climbing' : climb?name:team?'squad':duel?'rival':gear?'equipment':corner?'corner':ascent?'ascent':ledge?'hang':dir?'playground':'canyon';
    const url=new URL(base);
    url.searchParams.set('start',start);
    if (!explorer) url.searchParams.set('trial','1');
    if (name==='climb-teal') url.searchParams.set('character','mira');
    if (start==='climbing' && process.env.CLIMB_WALL) url.searchParams.set('wall',process.env.CLIMB_WALL);
    await p.goto(url.href);
    await p.waitForFunction(()=>!!window.__walking,undefined,{polling:100,timeout:35000});
    if(detail){
      await p.mouse.move(635,348);
      await p.mouse.wheel(0,-395);
      await p.waitForTimeout(100);
    }
    if (climb) {
      const orbit=await p.locator('#orbit').boundingBox();
      await p.mouse.click(orbit.x+orbit.width/2,orbit.y+orbit.height/2);
      await p.mouse.move(560,320);await p.mouse.down();
      await p.mouse.move(690,344,{steps:8});await p.mouse.up();
    }
    await p.evaluate(()=>{for(let i=0;i<18;i++)window.captureYard(false);});
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-',
      '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',video],
      {stdio:['pipe','ignore','inherit']});
    const closed=once(encoder,'close');
    const key=p.keyboard, strafe=dir<0?'a':'d';
    let moving=!dir, releasing=false, kicks=0, tap=0, slide=false, stop=0, done=false;
    const marks=dir===-1?[yardLip-1.28]:dir===1?yardGaps.map(s=>s-1.18):yardRails.map(r=>-r.z-1.46);
    let count=0;
    for(;count<(passage ? 3300 : gear ? 1900 : 1540);count++) {
      if(!gear && !explorer && count===29){if(!ledge && !climb) await key.down('Shift');if(dir) await key.down('q');await key.down(dir?strafe:'w');}
      const w=await p.evaluate(canvas=>window.captureYard(canvas),!duel);
      // The duel's score, warning and rematch are part of the DOM.
      const frame=duel ? await p.screenshot({type:'jpeg',quality:94}) : Buffer.from(w.image,'base64');
      if(!encoder.stdin.write(frame)) await once(encoder.stdin,'drain');
      if(gear || explorer){
        if(await (gear ?? explorer)(count,w)){done=true;break;}
        continue;
      }
      if (climb) {
        if (w.climbReady && !tap) { await key.down('Space'); tap++; }
        if (w.action && moving) { await key.up('w'); moving=false; }
        if (w.action && w.y>2 && tap===1) { await key.down('Shift'); tap++; }
        if (!w.action && tap===2) { await key.up('Space'); await key.up('Shift'); tap++; }
        if (!stop && !w.y && w.groundY>6) stop=count+48;
        if (stop && count>=stop) { done=true; break; }
        continue;
      }
      if (ascent || corner) {
        const kick = corner ? !kicks && w.turnTravel>TURN_END+(kickStart+kickEnd)*.5 :
          kicks<2 && w.actionTime>.32;
        if (w.action===WALL && kick) {
          await key.press('Space');
          kicks++;
        }
        if (w.action===HANG && moving) {
          await key.up('w');
          await key.up('Shift');
          moving=false;
        }
        if (w.action===HANG && w.actionTime>.5 && tap<(corner?1:3)) {
          await key.down(tap<2?'a':'s');
          await key.down('Space');
          releasing=true;
          tap++;
        }
        if (w.action===LEDGE_JUMP && releasing) {
          releasing=false;
          await key.up(tap<3?'a':'s');
          if (!corner && tap<3) await key.up('Space');
        }
        if (!stop && !w.y && w.groundY===(corner?turnLips[1]:ascentLedges[3]).frontY) {
          await key.up('Space');
          stop=count+56;
        }
        if (stop && count>=stop) { done=corner ? tap===1 && kicks===1 : tap===3 && kicks===2; break; }
        if (count>860) break;
        continue;
      }
      if (ledge) {
        if (!tap && w.z < -2.57) { await key.press('Space'); await key.up('w'); tap++; }
        if (tap === 1 && w.action === HANG && w.actionTime > .63) {
          await key.down('d');
          tap++;
        }
        if (tap === 2 && w.z < -4.85) {
          assert.equal(w.action,HANG);
          await key.up('d');
          stop=count+26;
          tap++;
        }
        if (tap === 3 && count === stop) { await key.press('Space'); tap++; }
        if (tap === 4 && !w.action && !w.y && w.groundY > 1.76 && w.x < 33.1) {
          stop=count+38;
          tap++;
        }
        if (tap === 5 && count >= stop) { done=true; break; }
        continue;
      }
      if(!moving && dir*(w.x-yardX)>=yardLane-.56) {
        await key.up(strafe); await key.up('q'); await key.down('w'); moving=true;
      }
      if(w.action===WALL && kicks<2 && w.actionTime>(kicks ? .52 : .65)) {
        if (kicks === 0) await key.press('Space');
        else await key.down('Space');
        kicks++;
      }
      if (kicks === 2 && -w.z >= 16) { await key.up('Space'); kicks++; }
      if(dir===1 && !slide && -w.z>=25.15) { await key.press('c'); slide=true; }
      if (-w.z>=marks[tap]) {
        if (!dir && tap===1) await key.down('a');
        await key.press('Space'); tap++;
      }
      if (!dir && tap===2 && w.vaultTime<.9) { await key.up('a'); tap++; }
      if (w.action===SWING && w.swingAngle>.38 && w.swingRate>0) await key.press('Space');
      if (!stop && -w.z>yardFinish+.19 && !w.y && w.groundY===yardHeight) {
        await key.up('w'); await key.up('Shift'); stop=count+54;
      }
      if (stop && count>=stop) { done=true; break; }
      if (count%240===0) console.log(name,count,-w.z);
      if (!w.groundY && !w.y && !w.action) break;
    }
    encoder.stdin.end();
    assert.equal((await closed)[0],0);
    assert.ok(done,'Incomplete course');
    if (!gear && !explorer && !ledge && !ascent && !corner && !climb) assert.match(await p.locator('#yard-time').innerText(),/New best/);
    assert.deepEqual(errors,[]);
    await rename(video,out+'/'+name+'.mp4');
    console.log('PASS',name,count+1,'frames');
  } finally {
    if (encoder && encoder.exitCode===null) encoder.kill();
    await rm(video,{force:true});
    await p.close();
  }
}
try {
  const choices=process.argv.slice(2);
  for(const name of choices.length ? choices : ['canyon','yard-swings','yard-jumps']){
    assert.ok(['squad','rival','cover','cover-corners','blind','dash','camera','equipment','ledge','ascent','corner','canyon','yard-swings','yard-jumps','ladder','high-wall','climb-gold','climb-teal','passages','passages-detail'].includes(name));
    await record(name);
  }
} finally { await browser.close(); }

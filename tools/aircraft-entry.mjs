// Record both full transfers with the normal keyboard controls. Advance
// the render clock explicitly so encoding never skips a contact frame.
import { chromium } from '@playwright/test';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdir, rename, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';

const out='artifacts/flight/boarding';
await mkdir('artifacts/flight',{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1280,height:720}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
  let queue=new Map(),id=0,start=0,frame=0;
  window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
  window.cancelAnimationFrame=i=>queue.delete(i);
  window.recordFrame=save=>{
    start ||= performance.now();
    const pending=queue;
    queue=new Map();
    const time=start+frame++*1000/30;
    for(const fn of pending.values())fn(time);
    const f=window.__walking.sample().flight;
    return {pilot:f.pilot,near:f.near,image:save?
      document.querySelector('#studio').toDataURL('image/jpeg',.95).split(',')[1]:''};
  };
});
const video=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','-',
  '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',out+'.part.mp4'],
  {stdio:['pipe','ignore','inherit']});
const closed=once(video,'close');
try{
  for(const drill of ['airplane','helicopter']){
    await page.goto((process.env.SANDBOX_URL||'http://127.0.0.1:5190/')+'?start='+drill);
    await page.waitForFunction(()=>!!window.__walking,null,{polling:100});
    await page.evaluate(()=>{for(let k=0;k<15;k++)window.recordFrame(false);});
    let seated=0,outside=0;
    for(let frame=0;frame<320 && outside<18;frame++){
      if(frame===13 || seated===25)await page.keyboard.press('e');
      const f=await page.evaluate(()=>window.recordFrame(true));
      if(!video.stdin.write(Buffer.from(f.image,'base64')))await once(video.stdin,'drain');
      if(f.pilot>=0)seated++;
      else if(seated && f.near>=0)outside++;
    }
    assert.equal(outside,18,drill);
    console.log('Recorded',drill);
  }
  assert.deepEqual(errors,[]);
  video.stdin.end();
  assert.equal((await closed)[0],0);
  await rename(out+'.part.mp4',out+'.mp4');
}finally{
  if(video.exitCode===null)video.kill();
  await browser.close();
  await rm(out+'.part.mp4',{force:true});
}

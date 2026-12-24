// Capture the live canvas and its live Web Audio mix. Each output is one continuous take.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const out='artifacts/coaster';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await mkdir(out,{recursive:true});
 await page.goto(process.env.RIDE_URL||'http://127.0.0.1:5191/coaster/');
 await page.waitForFunction(()=>window.__oriole,undefined,{timeout:60000});
 const state=()=>page.evaluate(()=>window.__oriole.state);
 await page.getByRole('button',{name:'Pause',exact:true}).click();const stopped=await state();await page.waitForTimeout(200);assert.equal((await state()).distance,stopped.distance);
 await page.getByRole('button',{name:'Midway',exact:true}).click();assert.equal((await state()).view,'midway');
 const rateButton=page.getByRole('button',{name:'Quarter-speed playback'});await rateButton.click();assert.equal((await state()).rate,.25);await rateButton.click();assert.equal((await state()).rate,1);
 await page.getByRole('button',{name:'Sound off',exact:true}).click();
 await page.getByRole('button',{name:/Restart/}).click();assert.equal((await state()).view,'ride');
 const report={errors,render:await page.evaluate(()=>window.__oriole.rendererInfo),takes:{}};
 await page.evaluate(()=>{document.querySelector('#hud').hidden=true;});
 for(const name of ['lap','midway']){
  const result=await page.evaluate(async name=>{
   const canvas=document.querySelector('#view');
   const api=window.__oriole,stream=canvas.captureStream(60);
   if(name==='lap')document.querySelector('#restart').click();else document.querySelector('[data-view="midway"]').click();
   for(const t of api.audioStream.getAudioTracks())stream.addTrack(t);
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:10_000_000});
   const chunks=[],done=new Promise(r=>{recorder.onstop=r;});recorder.ondataavailable=e=>chunks.push(e.data);
   const start=api.state,t0=performance.now(),frames=[];let last=t0,max=0;
   recorder.start(1000);
   await new Promise((resolve,reject)=>{function monitor(t){const state=api.state;frames.push(t-last);max=Math.max(max,state.speed);last=t;
     if((name==='lap'&&state.lap>start.lap&&state.dwell<2)||(name==='midway'&&state.time-start.time>=20))resolve();
     else if(t-t0>200000)reject(Error('Ride did not finish in 200s'));else requestAnimationFrame(monitor);
   }requestAnimationFrame(monitor);});
   recorder.stop();await done;for(const t of stream.getVideoTracks())t.stop();
   const blob=new Blob(chunks,{type:recorder.mimeType}),url=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(blob);});
   frames.sort((a,b)=>a-b);
   return {video:url.slice(url.lastIndexOf(',')+1),start,end:api.state,elapsed:(last-t0)/1000,frames:frames.length,p95:frames[Math.floor(frames.length*.95)],max};
  },name);
  const {video,...info}=result;report.takes[name]=info;
  console.log(name,JSON.stringify(info));await writeFile(out+'/'+name+'.webm',Buffer.from(video,'base64'));
  execFileSync('ffmpeg',['-v','error','-y','-i',out+'/'+name+'.webm','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',out+'/'+name+'.mp4']);
 }
 assert.equal(report.takes.lap.end.lap,1);assert.equal(report.takes.midway.end.view,'midway');assert.deepEqual(errors,[]);
 await writeFile(out+'/live-review.json',JSON.stringify(report,null,2));
}finally{await browser.close();}

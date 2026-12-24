// Hold the reference's own public midway camera continuously, alongside our recorded midway take.
import {chromium} from '@playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const out='artifacts/coaster',url='https://starknightt.github.io/rollercoaster/?hud=0&cam=midway';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu'],headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}});
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__ready||window.__failed,undefined,{timeout:120000});
 const reference=await page.evaluate(async()=>{
  if(window.__failed)throw Error(window.__failed);
  await window.__worldTaste.setCamera('midway');
  const canvas=window.__game.renderer.domElement,cam=window.__game.camera;
  const initial=cam.position.toArray(),stream=canvas.captureStream(60);
  const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:9_000_000});
  const parts=[];recorder.ondataavailable=e=>parts.push(e.data);const end=new Promise(r=>recorder.onstop=r);
  recorder.start(1000);await new Promise(r=>setTimeout(r,20200));recorder.stop();await end;
  for(const t of stream.getTracks())t.stop();
  const blob=new Blob(parts,{type:'video/webm'});
  const data=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob);});
  return {video:data.slice(data.lastIndexOf(',')+1),initial,final:cam.position.toArray()};
 });
 const {video,initial,final}=reference;assert.deepEqual(final,initial);
 await writeFile(out+'/original-midway.webm',Buffer.from(video,'base64'));
 await writeFile(out+'/midways-source.json',JSON.stringify({url,initial,final},null,2));
 // Headers stay outside the images so that shoes and other close details remain visible.
 const heading=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=1920;c.height=46;const g=c.getContext('2d');
  g.fillStyle='#193d39';g.fillRect(0,0,c.width,c.height);g.fillStyle='#fbe9c3';g.font='500 21px sans-serif';
  g.fillText('REFERENCE   /   Crimson Comet',20,30);g.fillText('OUR BUILD   /   The Kingfisher',980,30);return c.toDataURL();
 });
 await writeFile(out+'/midways-title.png',Buffer.from(heading.split(',')[1],'base64'));
}finally{await browser.close();}
execFileSync('ffmpeg',['-v','error','-y','-i',out+'/original-midway.webm','-i',out+'/midway.mp4','-loop','1','-i',out+'/midways-title.png','-filter_complex','[0:v]fps=30,scale=960:540,setsar=1[a];[1:v]fps=30,scale=960:540,setsar=1[b];[a][b]hstack[views];[2:v]fps=30,format=yuv420p[title];[title][views]vstack[v]','-map','[v]','-t','19.9','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',out+'/midways.mp4']);

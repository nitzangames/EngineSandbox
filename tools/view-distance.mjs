// Run against a quiet dev or preview server. Keep screenshots, keyboard
// round trips and the full simulation inspector outside measured frames.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const checkRange=process.argv.includes('--range');
const out=process.argv.slice(2).find(a=>a!=='--range') || 'artifacts/view-distance';
const viewport={width:1728,height:1000},deviceScaleFactor=Number(process.env.DPR || 2);
const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport,deviceScaleFactor});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const snap=name=>page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:95});
const k=page.keyboard;
const wait=fn=>page.waitForFunction(fn,null,{timeout:60000});
const sample=()=>page.evaluate(()=>{
  const {flight:f,world}=window.__walking.sample();
  return {x:f.x[1],height:f.y[1],z:f.z[1],...world};
});
async function measure(name,ms){
  const start=await sample();
  const stats=await page.evaluate(ms=>new Promise(resolve=>{
    const {render}=window.__walking,canvas=document.querySelector('#studio');
    const times=[],widths=new Set();
    let first=0,prev=0,calls=0,triangles=0,previousFrame=0;
    function observe(now){
      if(!first)first=now;
      if(prev && previousFrame!==render.frame){
        times.push(now-prev);
        calls+=render.calls;
        triangles+=render.triangles;
        widths.add(canvas.width);
      }
      if(previousFrame!==render.frame)prev=now;
      previousFrame=render.frame;
      if(now-first<ms){requestAnimationFrame(observe);return;}
      times.sort((a,b)=>a-b);
      const n=times.length,round=v=>Math.round(v*10)/10;
      resolve({frames:n,fps:round(n*1000/(now-first)),medianMs:round(times[Math.floor(n*.5)]),
        p95Ms:round(times[Math.ceil(n*.95)-1]),worstMs:round(times.at(-1)),
        over50ms:times.filter(t=>t>50).length,calls:Math.round(calls/n),
        triangles:Math.round(triangles/n),bufferWidths:[...widths]});
    }
    requestAnimationFrame(observe);
  }),ms);
  assert.ok(stats.frames>0 && stats.calls>0);
  const end=await sample();
  console.log(name,JSON.stringify({start,end,...stats}));
  return {start,end,...stats};
}
async function benchmark(gpu){
  const hover=await measure('hover',5000);
  await snap('airfield');
  await k.down('w');
  await wait(()=>window.__walking.sample().flight.z[1]<=370);
  const inbound=await measure('inbound',12000);
  await k.up('w');
  await wait(()=>window.__walking.sample().flight.speed[1]===0);
  await page.waitForTimeout(650);
  await snap('approach');
  assert.ok(inbound.end.z<190 && inbound.end.z>140 && Math.abs(inbound.end.height-60)<2);
  await k.down('w');
  await wait(()=>window.__walking.sample().flight.z[1]<=66);
  await k.up('w');
  await wait(()=>window.__walking.sample().flight.speed[1]===0);
  await page.waitForTimeout(1000);
  const city=await measure('city',5000);
  await snap('city');
  await writeFile(out+'/stats.json',JSON.stringify({chrome:browser.version(),gpu,viewport,deviceScaleFactor,hover,inbound,city},null,2)+'\n');
}

// Fly backwards to keep the camera on the city. Release the controls
// before each capture so both the helicopter and the follow camera settle.
async function longRange(){
  const {shells,bands,trim}=await sample();
  for(const z of [820,1110,1540]){
    await k.down('s');
    await page.waitForFunction(z=>window.__walking.sample().flight.z[1]>=z,z,{timeout:95000});
    await k.up('s');
    await wait(()=>window.__walking.sample().flight.speed[1]===0);
    await page.waitForTimeout(1100);
    const state=await sample();
    await snap('far-'+z);
    console.log('hover',state);
    assert.deepEqual([state.shells,state.bands,state.trim],[shells,bands,trim]);
  }
}
try {
  await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
  await page.goto(base+'?start=world&spawn=airfield');
  await wait(()=>window.__walking?.sample().flight.near===1);
  const gpu=await page.evaluate(()=>{
    const gl=document.querySelector('#studio').getContext('webgl2');
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  });
  console.log(browser.version(),viewport,deviceScaleFactor,gpu);
  await k.press('e');
  await wait(()=>window.__walking.sample().flight.pilot===1);
  await k.down('Space');
  await wait(()=>window.__walking.sample().flight.y[1]>=58.5);
  await k.up('Space');
  await wait(()=>window.__walking.sample().flight.helicopter.vy===0);
  await page.waitForTimeout(2000);
  if(checkRange)await longRange();
  else await benchmark(gpu);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

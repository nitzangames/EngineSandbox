// Drive Walking Studio, then render its saved movement in four synchronized
// views. Sample gameplay at 60 Hz, then the half-speed replay at 30 Hz
// so each replay frame shows one fixed simulation tick.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rename, rm } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out='artifacts/bridge';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:800}});
const {keyboard,mouse}=page, errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
  let id=0, start=0, tick=0, queue=new Map();
  window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
  window.cancelAnimationFrame=i=>queue.delete(i);
  const frame=document.createElement('canvas');
  frame.width=1280; frame.height=852;
  const ctx=frame.getContext('2d');
  const query=new URLSearchParams(location.search);
  const quad=query.has('replay'), bridge=query.get('start')==='bridge';
  function capture(w) {
    const label=bridge ?
      w.action ? Math.abs(w.x-w.attachX)>.01 ? 'Traverse' : 'Vertical climb' :
      w.movingClimb && w.vaultTime<.96 ? 'Pull-up' : w.groundY>0 ? 'On the platform' : 'Approach' :
      w.impact ? 'Landing' : w.y ? w.y>21 ? 'Free fall' : w.equipment.draw<1 ? 'Draw' : 'Ready' :
      w.speed>.1 ? 'Run-up' : w.equipment.focus>.1 ? 'Aim' : 'Armed idle';
    ctx.fillStyle='#101c30';
    ctx.fillRect(0,0,1280,52);
    ctx.drawImage(document.querySelector('#studio'),0,52,1280,800);
    ctx.font='bold 17px system-ui';
    ctx.fillStyle='#80e4dc';
    ctx.fillText('ENGINE SANDBOX',24,33);
    ctx.fillStyle='#f5f9ff';
    ctx.fillText(bridge ? 'Bridge climb' : 'Armed drop',212,33);
    ctx.font='17px system-ui';
    ctx.fillText(label,374,33);
    ctx.textAlign='right';
    ctx.fillText(quad ? 'Four-camera replay    ·    0.5×' : 'Gameplay    ·    1×',1256,33);
    ctx.textAlign='left';
    if(quad){
      ctx.font='bold 14px system-ui';
      ['Gameplay',bridge?'Front  ·  cutaway':'Front','Side','Above'].forEach((name,i)=>{
        const x=16+640*(i%2), y=68+400*Math.floor(i/2);
        ctx.fillStyle='#101c30dc';
        ctx.fillRect(x,y,ctx.measureText(name).width+24,28);
        ctx.fillStyle='#fff';
        ctx.fillText(name,x+12,y+19);
      });
    }
    return frame.toDataURL('image/jpeg',.95).split(',')[1];
  }
  window.frameStep=save=>{
    start ||= performance.now();
    const pending=queue;
    queue=new Map();
    const now=start+tick++*1000/(quad ? 30 : 60);
    for(const fn of pending.values())fn(now);
    const w=window.__walking.sample();
    return {x:w.x,y:w.y,z:w.z,ground:w.groundY,ready:w.climbReady,shift:w.wallShift,
      action:w.action,impact:w.impact,draw:w.equipment?.draw,aim:w.equipment?.focus,
      visible:w.equipment?.visible,slow:w.halfSpeed,image:save ? capture(w) : ''};
  };
});

async function load(query) {
  await page.goto(base+'?'+query);
  await page.waitForFunction(()=>!!window.__walking,null,{polling:100});
}
async function record(drill) {
  const bridge=drill==='bridge', file=out+'/'+drill;
  const encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg',
    '-i','-','-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',
    '-movflags','+faststart',file+'.part.mp4'],{stdio:['pipe','ignore','inherit']});
  const closed=once(encoder,'close');
  async function step(save) {
    const w=await page.evaluate(save=>window.frameStep(save),save);
    if(save && !encoder.stdin.write(Buffer.from(w.image,'base64')))await once(encoder.stdin,'drain');
    return w;
  }
  try {
    await load('start='+drill+'&record=1');
    let attached=false, released=false, end;
    for(let i=0;i<(bridge ? 409 : 592);i++){
      if(!bridge){
        if(i===5)await keyboard.press('2');
        if(i===140)await mouse.down({button:'right'});
        if(i===210)await mouse.up({button:'right'});
      }
      if(i===(bridge ? 30 : 262))await keyboard.down('w');
      if(i===(bridge ? 120 : 276))await keyboard.down('Shift');
      const w=await step(i%2===0);
      if(bridge && w.ready && !attached){await keyboard.down('Space');attached=true;}
      if(!released && (bridge ? w.action : !w.ground && w.y>22)){
        await keyboard.up('w');
        if(!bridge)await keyboard.up('Shift');
        released=true;
      }
      end=w;
    }
    await keyboard.up('Space');
    await keyboard.up('Shift');
    const response=page.waitForResponse(r=>r.url().endsWith('/__walking/record'));
    await keyboard.press('k');
    const {id}=await (await response).json();
    assert.ok(id);
    const take=await (await page.request.get(base+'artifacts/walking/movements/'+id+'.json')).json();
    const c=take.columns;
    assert.ok(released && take.count<600);
    if(bridge){
      assert.ok(Math.max(...c.wallShift)>1.8 && end.ground===7.5);
    }else{
      assert.ok(Math.max(...c.gun_focus)===1 && c.gun_focus[250]===0);
      assert.ok(c.y.some((y,i)=>y>22 && c.gunVisible[i]===0));
      assert.ok(c.y.some((y,i)=>y>12 && y<21 && c.gunVisible[i]>.1 && c.gunVisible[i]<.9));
      assert.ok(c.y.some((y,i)=>y>5 && y<10 && c.gunVisible[i]===1));
      assert.ok(c.impact.some(Boolean) && !end.y && !end.impact);
    }
    const query='start='+drill+'&review=arms&replay='+id;
    console.log(base+'?'+query);
    await load(query);
    let replay, shift=0, drawn=false;
    for(let i=0;i<take.count+2;i++){
      replay=await step(true);
      shift=Math.max(shift,replay.shift);
      if(replay.y>5 && replay.y<10 && replay.visible===1)drawn=true;
    }
    assert.ok(replay.slow && (bridge ? shift>1.8 : drawn));
    for(const key of ['x','ground','z'])assert.ok(Math.abs(end[key]-replay[key])<.001);
    assert.deepEqual(errors,[]);
    encoder.stdin.end();
    assert.equal((await closed)[0],0);
    await rename(file+'.part.mp4',file+'.mp4');
    console.log('PASS',file+'.mp4',take.count,'ticks');
  } finally {
    if(encoder.exitCode===null){encoder.kill();await closed;}
    await rm(file+'.part.mp4',{force:true});
  }
}

try {
  for(const drill of ['bridge','armed-drop'])if(!process.argv[2] || process.argv[2]===drill)await record(drill);
} finally {
  await browser.close();
}

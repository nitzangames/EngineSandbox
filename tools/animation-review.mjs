// Compare the same displayed frame from the follow camera and three witness
// cameras. Only Playwright's local test page sees the extra render hook.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { HANG, HARD, SWING, SHOULDER, PRECISION } from '../src/walking/traversal.js';
import { CRAWL, DUCK } from '../src/walking/passages.js';
import { MACHINE_GUN } from '../src/walking/equipment.js';
import { CLIMB } from '../src/walking/explorer.js';
import { WINDOW_VAULT } from '../src/walking/vault.js';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/animation-review';
const label=process.env.VIDEO_LABEL;
const hand=process.env.HAND;
if (hand) assert.ok(hand==='L'||hand==='R','Use HAND=L or HAND=R');
// A labeled 30 fps strip can be stacked with an earlier run of the same keys.
function movie(name) {
  const encoder=spawn('ffmpeg',['-y','-loglevel','error','-framerate','30','-f','image2pipe',
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','16',
    '-pix_fmt','yuv420p',out+'/'+name+'.mp4'],{stdio:['pipe','ignore','inherit']});
  const done=once(encoder,'close');
  return {
    async append(jpg){
      if(!encoder.stdin.write(jpg))await once(encoder.stdin,'drain');
    },
    async close(){
      encoder.stdin.end();
      assert.equal((await done)[0],0);
    }
  };
}
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:800,height:540}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/src/walking/main.js*',async route=>{
  const response=await route.fetch();
  const body=await response.text();
  const draw='renderer.render(scene, camera);';
  assert.ok(body.includes(draw));
  let reviewed=body.replace(draw,draw+'window.review?.(renderer,scene,camera,actor.model);');
  for(const rig of ['flightView.pilot','carView.driver']){
    const marker='renderer.render(scene,camera);';
    assert.ok(reviewed.includes(marker));
    reviewed=reviewed.replace(marker,'renderer.render(scene, camera);window.review?.(renderer,scene,camera,'+rig+',true);');
  }
  await route.fulfill({response,body:reviewed});
});
await page.addInitScript(hand=>{
  Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=4*480;canvas.height=540;
  let id=0,queue=new Map(),tick=0,recorded=false;
  performance.now=()=>1000+tick*1000/60;
  window.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};
  window.cancelAnimationFrame=id=>queue.delete(id);
  function capture(renderer,scene,camera,model,isolated=false) {
    const screen=renderer.domElement, w=screen.width,h=screen.height;
    const record=i=>ctx.drawImage(screen,w/2-h*4/9,0,h*8/9,h,i*480,0,480,540);
    record(0);
    recorded=true;
    const lens=camera.clone(), target=model.getObjectByName('hips').getWorldPosition(camera.position.clone());
    const heading=model.getWorldDirection(target.clone());
    const yaw=Math.atan2(heading.x,heading.z);
    if(hand && !isolated){
      // Two moving close-ups follow the forearm. Use its bind space
      // so a loose wrist still moves against the sleeve in these views.
      const sign=hand==='L'?1:-1;
      const wrist=model.getObjectByName('hand_'+hand);
      const bone=wrist.parent, q=bone.getWorldQuaternion(lens.quaternion.clone());
      const end=wrist.getWorldPosition(target.clone());
      const axis=wrist.position.clone().normalize();
      const thumb=axis.clone().set(0,0,1);
      thumb.addScaledVector(axis,-axis.dot(thumb)).normalize();
      const back=thumb.clone().cross(axis).multiplyScalar(sign);
      for(let i=1;i<=3;i++){
        const focus=end.clone();
        if(i===1){
          lens.position.set(sign*Math.cos(yaw),.07,-sign*Math.sin(yaw)).multiplyScalar(1.58).add(end);
        }else{
          lens.up.copy(axis).negate().applyQuaternion(q);
          focus.addScaledVector(lens.up,-.036);
          const eye=thumb.clone().multiplyScalar(i===2?.25:1).addScaledVector(back,i===2?1:-.25);
          lens.position.copy(eye.normalize().applyQuaternion(q)).multiplyScalar(.43).add(focus);
        }
        lens.fov=38;
        lens.updateProjectionMatrix();
        lens.lookAt(focus);
        renderer.render(scene,lens);
        record(i);
      }
      return;
    }
    // See the pilot through the fuselage while leaving the actual follow
    // view intact. Use a temporary layer on the existing posed skeleton.
    const masks=new Map();
    const door=location.search.includes('start=doors');
    const tunnel=/stage=(crawl|duck)/.test(location.search);
    if(tunnel || location.search.includes('start=hang'))isolated=true;
    if(isolated || door){
      const include=o=>{masks.set(o,o.layers.mask);o.layers.enable(27);};
      scene.traverse(o=>{if(o.isLight)include(o);});
      model.traverse(include);
      if(isolated)lens.layers.set(27);
    }
    lens.fov=36;
    lens.updateProjectionMatrix();
    for(let i=1;i<=3;i++){
      if(door)lens.layers.set(i===1 ? 27 : 0);
      const a=yaw+(i===1?0:Math.PI/2),dist=i===3 ? .36 : 3.55;
      lens.position.set(Math.sin(a)*dist,i===3?3.25:.19,Math.cos(a)*dist).add(target);
      lens.lookAt(target);
      renderer.render(scene,lens);
      record(i);
    }
    for(const [object,mask] of masks)object.layers.mask=mask;
  }
  window.advance=(save,title)=>{
    window.review=save ? capture : null;
    recorded=false;
    const pending=queue;
    queue=new Map();
    for(const fn of pending.values())fn(performance.now());
    tick++;
    if(save&&!recorded)throw Error('Missing animation frame '+tick);
    if(title){
      ctx.font='bold 18px sans-serif';
      ctx.fillStyle='rgba(12,19,30,.86)';
      ctx.fillRect(12,12,ctx.measureText(title).width+26,35);
      ctx.fillStyle='white';
      ctx.fillText(title,25,36);
    }
    if(save)return canvas.toDataURL('image/jpeg',.94).split(',')[1];
  };
},hand);
// Keyboard actions and frame numbers are independent of GPU and encoding time.
const runs={
  idle:['footwork',{},[0,24,48,72,96,120,144,165,180,210,240,264,288,320,380,440]],
  downhill:['passages&stage=slide',{0:'+w',93:'-w +s +d',131:'-d +a',180:'-s -a +w',300:'-w'},
    [55,70,85,94,108,123,135,148,170,182,199,209,227,243,270,311]],
  carve:['passages&stage=slide',{0:'+Alt +w',99:'+d',129:'-w +s',214:'-s +w',337:'-w -d -Alt'},
    [83,99,113,124,133,139,146,154,159,164,169,191,214,246,307,346]],
  walk:['footwork', {0:'+Alt +w',96:'-w -Alt'},[3,9,16,26,34,42,50,58,66,74,82,90,99,104,111,130]],
  jog:['footwork',{0:'+w',88:'-w'},[5,15,27,39,50,55,60,65,70,75,80,85,92,98,104,116]],
  sprint:['footwork',{0:'+Shift +w',91:'-w -Shift'},[3,12,24,38,48,52,56,60,64,68,72,76,95,101,111,130]],
  cut:['footwork',{0:'+Shift +w',59:'-w +s',99:'-s -Shift'},[52,60,63,66,69,72,75,78,81,85,90,96,102,109,116,135]],
  strafe:['footwork',{0:'+q +d',50:'-d +a',88:'-a +s',132:'-s -q'},[14,23,32,40,45,51,55,61,67,75,85,95,106,117,128,143]],
  crouch:['footwork',{0:'c',33:'+w',88:'-w',104:'c'},[1,6,10,16,23,36,44,54,64,74,84,98,107,112,119,134]],
  slide:['footwork',{0:'+Shift +w',53:'c',101:'-Shift -w'},[51,56,60,64,68,72,79,88,97,105,111,117,122,127,132,145]],
  jump:['footwork',{10:'Space',95:'+w +Shift',154:'Space',198:'-w -Shift'},[10,16,22,28,36,43,50,62,154,160,166,174,182,190,197,208]],
  // Sprint through a jump, then side and back jumps from a jog.
  'jump-run':['footwork',{0:'+Shift +w',45:'Space',130:'-w -Shift'},[44,48,53,57,61,65,71,78,85,90,94,98,102,107,113,121]],
  'jump-side':['footwork',{0:'+d',30:'Space',90:'-d +s',120:'Space',190:'-s'},[34,40,45,50,58,66,74,82,86,94,126,138,150,160,170,182]],
  'jump-armed':['footwork&gear=1',{0:'2',40:'Space',96:'+Shift +w',140:'Space',196:'-w -Shift'},[44,52,57,64,72,82,90,96,144,153,160,170,180,188,194,206]],
  drop:['hard',{0:'+w',190:'-w'},[126,144,162,170,175,179,183,188,194,200,210,222,232,240,248,258]],
  trampoline:['trampolines',{0:'+w',290:'-w'},[104,110,122,140,162,186,206,222,236,246,252,256,260,266,274,286]],
  roll:['shoulder&gear=1',{0:'+Shift +w',104:'+Space',118:'-Space',170:'-w -Shift'},[108,112,115,117,119,122,125,128,131,134,137,140,143,147,153,162]],
  'roll-long':['shoulder',{0:'+Shift +w',104:'+Space',118:'-Space',190:'-w -Shift'},[108,112,115,118,121,125,129,133,137,141,145,149,153,158,164,176]],
  precision:['precision',{0:'+Shift +w',56:'Space',92:'-w -Shift'},[62,68,74,80,86,92,98,101,104,107,110,114,118,123,128,136]],
  doors:['doors',{0:'+w',109:'-w',124:'e',210:'e'},[116,128,133,138,143,148,153,158,163,168,173,182,219,228,239,260]],
  reverse:['doors',{0:'+w',109:'-w',124:'e',167:'e'},[123,133,139,145,151,158,164,168,171,175,181,185,189,192,204,213]],
  crawl:['passages&stage=crawl',{0:'+w',268:'-w',310:'+s',345:'-s +w',715:'-w'},
    [45,68,91,106,127,158,190,227,270,308,325,343,389,525,614,719]],
  duck:['passages&stage=duck',{0:'+w',183:'-w',229:'+s',261:'-s +w',441:'-w'},
    [35,59,74,86,106,133,160,198,222,246,261,287,325,364,406,444]],
  vault:['vault',{0:'+Shift +w',72:'Space',130:'-w -Shift'},
    [62,71,73,75,77,79,81,83,85,87,90,93,98,103,116,134]],
  // Space while still sprinting at the rail, so the vault carries its speed.
  'vault-run':['vault',{0:'+Shift +w',51:'Space',110:'-w -Shift'},
    [48,52,54,56,58,60,62,64,66,68,71,74,78,84,90,104]],
  hard:['hard',{0:'+Shift +w',96:'-w -Shift'},
    [44,67,88,105,116,122,126,130,134,138,144,150,156,166,196,223]],
  hang:['hang',{0:'+Shift +w',65:'Space -w -Shift',99:'+d',120:'-d',132:'+a',149:'-a',162:'Space'},
    [63,68,73,77,82,93,110,121,133,143,156,166,171,179,189,213]],
  swing:['swing',{0:'+Shift +w',57:'Space',103:'-w -Shift',173:'+s',193:'-s +w',202:'Space',226:'-w'},
    [58,71,78,83,89,96,104,116,126,143,162,181,197,204,215,239]],
  // Carry the rifle on each shoulder and catch the grip after a reversal.
  sling:['equipment',{0:'2',26:'h',42:'+w',72:'-w +s',95:'-s',116:'h',136:'+aim',160:'v',185:'-aim h'},
    [23,29,33,38,59,78,105,117,119,122,126,151,166,181,191,203]],
  rifle:['equipment',{0:'e',18:'2',48:'+aim',65:'+fire',69:'-fire',79:'r',186:'v',213:'-aim +Shift +w',250:'-w -Shift'},
    [23,32,38,45,54,64,68,81,90,105,119,165,191,205,229,255]],
  // Weapon ready, sidestepping and backing up without aiming.
  ready:['equipment',{0:'e',18:'2',60:'+a',100:'-a +d',140:'-d +s',180:'-s'},
    [52,68,74,80,86,92,108,114,120,126,132,148,154,160,166,200]],
  cover:['rival',{0:'e',119:'+a',150:'-a',170:'+fire',171:'-fire',222:'+aim',248:'-aim'},
    [29,65,101,122,147,168,173,175,177,180,189,201,219,237,250,265]],
  // The walked safety vault, the sill dive and the free climb to its summit.
  'vault-safety':['safety',{0:'+Alt +w',216:'Space',300:'-w -Alt'},
    [218,222,226,230,234,238,242,246,250,254,258,262,266,270,276,290]],
  'vault-window':['heights&window=1',{0:'+Shift +w',51:'Space',130:'-w -Shift'},
    [48,54,58,62,66,70,74,78,82,86,90,94,98,104,112,124]],
  climb:['climbing&wall=compact',{30:'+w',90:'-w',92:'Space',125:'+w',157:'+Space',560:'-w -Space'},
    [166,182,194,206,222,238,258,276,300,330,358,366,374,382,398,414]],
  'climb-top':['climbing&wall=compact',{30:'+w',90:'-w',92:'Space',125:'+w',157:'+Space',600:'-w -Space'},
    [446,462,478,492,504,514,520,526,532,538,544,550,556,564,574,590]],
  // Body dynamics: a tapped step, a sprint stop and a right angle at speed.
  starts:['footwork',{8:'+w',34:'-w',72:'+Shift +w',130:'-w -Shift',184:'+Shift +w',226:'-w +d',262:'-d -Shift'},
    [14,26,40,48,80,92,132,138,144,150,158,168,230,234,240,250]],
  // The whole of a sprint stop: the brace, the rock forward and the settle.
  stops:['footwork',{0:'+Shift +w',60:'-w -Shift'},[58,64,68,72,76,80,84,88,92,96,100,104,110,118,128,140]],
  // Drag the camera to pivot in place both ways, then sprint round a curve.
  // Q faces the body down the camera, so a drag pivots it in place.
  turns:['footwork',{4:'+q +look',10:'pan:13',24:'pan:0',60:'pan:-13',88:'pan:0',120:'-look -q +Shift +w',160:'+look pan:3',210:'pan:-3',260:'pan:0 -look -w -Shift'},
    [12,17,23,35,63,69,76,88,150,170,182,196,218,232,246,272]],
  // Long enough to see support changes, breathing and every standing fidget.
  fidgets:['footwork',{},[60,420,545,600,650,1490,1525,1555,2250,2300,2995,3015,3035,3695,3710,3725]],
  cars:['cars',{8:'e',252:'e'},[90,99,107,115,126,135,146,158,169,182,195,211,241,283,352,402]],
  airplane:['airplane',{8:'e',215:'e'},[66,74,83,91,103,114,128,140,152,163,179,204,236,271,318,355]],
  helicopter:['helicopter',{8:'e',215:'e'},[66,74,83,91,103,114,128,140,152,163,179,204,236,271,318,355]],
  bailout:['aerobatics',{0:'e',194:'Space',255:'+a',300:'-a'},[10,24,38,54,70,88,106,125,145,164,194,209,224,240,270,315]]
};
try {
  const names=process.argv.length>2 ? process.argv.slice(2) : Object.keys(runs);
  await mkdir(out,{recursive:true});
  for(const name of names){
    assert.ok(Object.hasOwn(runs,name),"Unknown route "+name);
    const [drill,events,frames]=runs[name];
    const skin=process.env.CHARACTER;
    await page.goto(base+'?start='+drill+(skin?'&character='+encodeURIComponent(skin):''));
    await page.waitForFunction(()=>!!window.__walking,null,{polling:60});
    await page.evaluate(()=>{for(let i=0;i<12;i++)window.advance(false);});
    const trace=[];
    const video=label && movie(name);
    const title=label && (label+'   /   '+name.replaceAll('-',' ')).toUpperCase();
    const first={doors:100,cars:65,hard:56,hang:35,vault:30,swing:30}[drill]??0;
    // Pixels per tick of a held camera drag.
    let pan=0, mouseX=400;
    for(let i=0;i<=frames.at(-1);i++){
      if(events[i])for(const key of events[i].split(' ')){
        if(key.startsWith('pan:'))pan=Number(key.slice(4));
        else if(key==='+look'){
          mouseX=400;
          await page.mouse.move(mouseX,270);
          await page.mouse.down();
        }else if(key==='-look')await page.mouse.up();
        else if(key.slice(1)==='aim' || key.slice(1)==='fire'){
          const button=key.slice(1)==='aim'?'right':'left';
          await page.mouse.move(400,270);
          if(key[0]==='+')await page.mouse.down({button});
          else await page.mouse.up({button});
        }else if(key[0]==='+')await page.keyboard.down(key.slice(1));
        else if(key[0]==='-')await page.keyboard.up(key.slice(1));
        else await page.keyboard.press(key);
      }
      if(pan)await page.mouse.move(mouseX+=pan,270);
      const selected=frames.includes(i);
      const encode=video && i>=first && i%2===0;
      const image=await page.evaluate(([save,title])=>window.advance(save,title),[!!(selected||encode),encode?title:null]);
      if(!image)continue;
      const bytes=Buffer.from(image,'base64');
      if(encode)await video.append(bytes);
      if(selected){
        await writeFile(out+'/'+name+'-'+String(i).padStart(3,'0')+'.jpg',bytes);
        trace.push({frame:i,...await page.evaluate(()=>window.__walking.sample())});
      }
    }
    if(video)await video.close();
    await writeFile(out+'/'+name+'.json',JSON.stringify(trace,null,2));
    assert.deepEqual(errors,[]);
    const expected={
      hard:s=>s.impact===HARD, vault:s=>s.vaultTime<.5, 'vault-run':s=>s.vaultTime<.5 && s.speed>3, hang:s=>s.action===HANG, swing:s=>s.action===SWING,
      crawl:s=>s.passage===CRAWL && s.passageMix===1, duck:s=>s.passage===DUCK && s.passageMix===1,
      sling:s=>s.equipment.item===MACHINE_GUN && s.equipment.side===-1 && !s.equipment.draw,
      rifle:s=>s.equipment.item===MACHINE_GUN && s.equipment.reload && s.equipment.shots,
      ready:s=>s.guard===1 && s.speed>.9,
      cover:s=>s.cover.active>=0 && s.equipment.shots,
      walk:s=>s.z<10.2, jog:s=>s.jog>.8, sprint:s=>s.run>.8, stops:s=>s.run>.8, cut:s=>s.run>.8,
      starts:s=>s.run>.8, turns:s=>s.run>.8, strafe:s=>s.x> -41, crouch:s=>s.crouch===1, slide:s=>s.slide===1,
      downhill:s=>s.passageBrake>.3, carve:s=>s.x>1.8 && s.passageBrake>.3, jump:s=>s.y>.2, doors:s=>s.doors[0]>.9,
      'jump-run':s=>s.y>.2 && s.run>.8, 'jump-side':s=>s.y>.2, 'jump-armed':s=>s.y>.2 && s.equipment.draw>.9,
      drop:s=>s.impact===HARD, trampoline:s=>s.y>8, roll:s=>s.impact===SHOULDER, 'roll-long':s=>s.impact===SHOULDER,
      precision:s=>s.impact===PRECISION,
      reverse:s=>s.doors[0]>.3, cars:s=>s.cars.stage==='drive',
      airplane:s=>s.flight.pilot===0, helicopter:s=>s.flight.pilot===1,
      bailout:s=>s.flight.bailed && s.flight.parachute.fill>.5,
      'vault-safety':s=>s.safety && s.vaultTime<.5, 'vault-window':s=>s.vaultStyle===WINDOW_VAULT && s.vaultTime<.5,
      climb:s=>s.action===CLIMB, 'climb-top':s=>s.groundY>5.4
    };
    if(expected[name])assert.ok(trace.some(expected[name]),'Did not reach '+name);
    console.log(name,trace.length,'frames');
  }
} finally {
  await browser.close();
}

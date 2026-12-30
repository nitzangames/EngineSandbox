// Compare the same displayed frame from the follow camera and three witness
// cameras. Only Playwright's local test page sees the extra render hook.
//
//   node tools/animation-review.mjs [route ...]      16 stills (+ movie with VIDEO_LABEL)
//   DENSE=1   also <route>.joints.json for every tick and <route>/sheet-NN.jpg
//   SLOWMO=4  with DENSE and VIDEO_LABEL, also <route>-slow.mp4 (every tick, 15 fps)
//   SHARD=2/5 run one of five tick-balanced parts of the route list
//   JOINTS=1  only <route>.joints.json, the same as DENSE writes, with no drawing
import { chromium } from '@playwright/test';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { HANG, HARD, SWING, SHOULDER, PRECISION, WALL, UP, LEDGE_JUMP, SOFT, DEEP, ROLL, STUMBLE } from '../src/walking/traversal.js';
import { CRAWL, DUCK, SQUEEZE, SIDLE } from '../src/walking/passages.js';
import { PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER } from '../src/walking/equipment.js';
import { CLIMB } from '../src/walking/explorer.js';
import { SPEED_VAULT, KONG_VAULT, LAZY_VAULT, SPRINT_HURDLE, WINDOW_VAULT, WALL_PULL,
  HAND_VAULT, STEP_VAULT, CLIMB_OVER, CLIMB_ONTO } from '../src/walking/vault.js';
import { HOIST, WHEEL } from '../src/walking/tideData.js';
import { sheetInit } from './review-sheets.mjs';

const base=process.env.SANDBOX_URL || 'http://127.0.0.1:5190/';
const out=process.env.SHOTS || 'artifacts/animation-review';
const jointsOnly=!!process.env.JOINTS;
const label=jointsOnly ? undefined : process.env.VIDEO_LABEL;
const hand=jointsOnly ? undefined : process.env.HAND;
if (hand) assert.ok(hand==='L'||hand==='R','Use HAND=L or HAND=R');
const dense=jointsOnly || !!process.env.DENSE;
const slowmo=Number(process.env.SLOWMO||0);
// A labeled 30 fps strip can be stacked with an earlier run of the same keys.
function movie(name,fps=30) {
  const encoder=spawn('ffmpeg',['-y','-loglevel','error','-framerate',String(fps),'-f','image2pipe',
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
  // DENSE can follow a rival's skeleton instead of the player's.
  const cast='const actor=cast[0],rivals=cast.slice(1,1+opponents);';
  assert.ok(reviewed.includes(cast));
  reviewed=reviewed.replace(cast,cast+'window.__cast=cast;window.__THREE=THREE;');
  for(const rig of ['flightView.pilot','carView.driver']){
    const marker='renderer.render(scene,camera);';
    assert.ok(reviewed.includes(marker));
    reviewed=reviewed.replace(marker,'renderer.render(scene, camera);window.review?.(renderer,scene,camera,'+rig+',true);');
  }
  if(jointsOnly){
    // Draw nothing, but keep the matrix updates that render() makes, which
    // the next pose reads back.
    const made=/const renderer = new THREE\.WebGLRenderer\([^;]*\);/;
    assert.match(reviewed,made);
    reviewed=reviewed.replace(made,'$&renderer.render=(scene,camera)=>{scene.updateMatrixWorld();camera.updateMatrixWorld();};');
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
  window.advance=(save,title,req)=>{
    let sampled=null;
    window.review=save||req ? (renderer,scene,camera,model,isolated)=>{
      // The witness views must be read before the sheet redraws the screen.
      if(save)capture(renderer,scene,camera,model,isolated);
      if(req){
        const body=req.subject===undefined ? model : window.__cast[req.subject].model;
        sampled=window.sheetCapture(renderer,scene,camera,body,isolated,req);
      }
      recorded=true;
    } : null;
    recorded=false;
    const pending=queue;
    queue=new Map();
    for(const fn of pending.values())fn(performance.now());
    tick++;
    if((save||req)&&!recorded)throw Error('Missing animation frame '+tick);
    if(title){
      ctx.font='bold 18px sans-serif';
      ctx.fillStyle='rgba(12,19,30,.86)';
      ctx.fillRect(12,12,ctx.measureText(title).width+26,35);
      ctx.fillStyle='white';
      ctx.fillText(title,25,36);
    }
    return {image:save ? canvas.toDataURL('image/jpeg',.94).split(',')[1] : null, sampled};
  };
  // Several ticks in one call when no input falls between them.
  window.advanceMany=list=>list.map(([request,check])=>({tick:request?.tick,
    sampled:window.advance(false,null,request).sampled, seen:check ? window.__walking.sample() : null}));
},hand);
await page.addInitScript(sheetInit);
// Sixteen stills spread evenly over the ticks that show a move.
const span=(a,b)=>Array.from({length:16},(_,i)=>Math.round(a+(b-a)*i/15));
const armed=(slot)=>({12:slot,50:'h',80:'h',110:'+aim',140:'+fire',142:'-fire',190:'+fire',192:'-fire',
  210:'r',310:'-aim',326:'+Shift +w',390:'-w -Shift'});
const armedStills=[16,56,66,90,100,120,141,146,192,215,240,270,300,330,360,400];
// Walk up to the rival, then track and shoot until he falls. The drag values
// were recorded from a tracking run; they replay exactly on the virtual clock.
const rivalKill={0:'+w',20:'-w 1',40:'+aim',41:'pan:-16',42:'pan:-9',43:'pan:-6',44:'pan:-3',45:'pan:-2',
  46:'pan:0',191:'pan:-2 +fire',192:'-fire',193:'pan:0',195:'pan:-3',196:'pan:0',197:'pan:-2',198:'pan:-3',
  199:'pan:-2',201:'pan:-4',202:'pan:-2',203:'pan:-3',204:'pan:-4',205:'pan:-3',207:'pan:-5',208:'pan:-3',
  209:'pan:-4',210:'pan:-6 +fire',211:'pan:-4 -fire',213:'pan:-7',214:'pan:-5',216:'pan:-8',217:'pan:-5',
  219:'pan:-9',220:'pan:-5',221:'pan:-6',222:'pan:-9',223:'pan:-5',224:'pan:-6',225:'pan:-9',226:'pan:-6',
  228:'pan:-9',229:'pan:-5 +fire',230:'-fire',231:'pan:-8',232:'pan:-5',233:'pan:-6',234:'pan:-8',
  235:'pan:-5',236:'pan:-7',237:'pan:-4',238:'pan:-5',239:'pan:-7',240:'pan:-4',241:'pan:-5',242:'pan:-7',
  243:'pan:-4',245:'pan:-6',246:'pan:-4',248:'pan:-6 +fire',249:'pan:-4 -fire',250:'pan:0',267:'+fire',
  268:'-fire',286:'+fire',287:'-fire'};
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
  bailout:['aerobatics',{0:'e',194:'Space',255:'+a',300:'-a'},[10,24,38,54,70,88,106,125,145,164,194,209,224,240,270,315]],
  // Every other vault and top-out.
  'vault-lazy':['canyon&play=1&checkpoint=lazy',{0:'+Shift +w',92:'+a +Space',101:'-a',151:'-Space',177:'-w -Shift'},span(94,148)],
  // A speed vault over the first rail, then a kong over the deeper one.
  'vault-kong':['drop&line=vault',{0:'+Shift +w',70:'Space',164:'Space',225:'-w -Shift'},span(74,204)],
  'vault-angle':['vault-angle',{0:'+Shift +w',48:'Space',109:'-w -Shift'},span(50,108)],
  hurdle:['hurdle&autoHurdle=1',{0:'+Shift +w',96:'-w -Shift'},span(52,96)],
  step:['step',{0:'+w',16:'Space',97:'-w'},span(18,92)],
  platform:['platform',{0:'+w',20:'Space',111:'-w'},span(20,96)],
  'climb-over':['climb',{0:'+w',59:'Space',210:'-w'},span(58,132)],
  'tall-platform':['tall-platform',{0:'+Shift +w',58:'Space',105:'-w -Shift'},span(56,108)],
  'gap-catch':['platforms',{0:'+Shift +w',57:'Space',136:'Space',220:'-w -Shift'},span(140,218)],
  // Walls, ladders and ledges.
  wallrun:['wall',{0:'+Shift +w',77:'Space',278:'-w -Shift'},span(58,300)],
  'wall-jumps':['walls',{0:'+Shift +w',71:'Space',119:'Space',275:'-w -Shift'},span(60,248)],
  'wall-kick':['jump-wall',{0:'+Shift +w',51:'+Space',101:'-Space',103:'Space',184:'-w -Shift'},span(70,192)],
  // The second tap just before touchdown turns the landing into a rebound.
  rebound:['rebound',{0:'+Shift +w',56:'Space',96:'Space',181:'-w -Shift'},span(70,176)],
  'wall-pull':['vertical',{0:'+Shift +w',136:'-w -Shift'},span(62,134)],
  'climb-hang':['vertical',{0:'+w',110:'-w',181:'+w Space',219:'-w'},span(120,222)],
  ladder:['ladder',{0:'+w',77:'+Space',79:'-w',159:'+Shift',289:'-Space -Shift'},span(76,292)],
  'high-wall':['high-wall',{0:'+w',77:'+Space',79:'-w',169:'+Shift',334:'-Space -Shift'},span(78,338)],
  bridge:['bridge',{30:'+w',109:'+Space',110:'-w',448:'-Space'},span(112,452)],
  'ledge-lower':['lower',{10:'f',174:'+d',476:'-d',507:'Space'},span(14,590)],
  ledges:['ledges',{1:'+a +Space',2:'-a -Space',68:'+a +Space',70:'-a -Space',138:'+s +Space',140:'-s -Space',213:'Space'},span(4,318)],
  corner:['corner',{0:'+Shift +w',123:'Space',179:'-w -Shift',198:'+a +Space',200:'-a',352:'-Space'},span(60,350)],
  balance:['balance',{0:'+w',194:'+d',225:'-w',239:'-d',270:'+w',331:'-w'},span(60,336)],
  'beam-jump':['balance',{0:'+Shift +w',57:'Space',148:'-w -Shift'},span(50,152)],
  // Flow lines and landings.
  chain:['chain',{0:'+Shift +w',56:'Space',98:'Space',158:'Space',216:'Space',306:'-w -Shift'},span(58,300)],
  momentum:['momentum',{0:'+Shift +w',64:'Space',162:'c',216:'Space',297:'-w -Shift'},span(62,320)],
  'soft-landing':['platform',{0:'+w',20:'Space',200:'-w'},span(150,195)],
  'deep-landing':['roll',{0:'+Alt +w',341:'-w -Alt'},span(250,325)],
  'ledge-roll':['roll',{0:'+w',220:'-w'},span(128,210)],
  stumble:['ruins&stage=bell&finish=bell',{0:'+Shift +w',289:'-w -Shift'},span(190,285)],
  'stairs-up':['stairs',{0:'+w',157:'-w'},span(34,170)],
  'stairs-down':['ramp',{0:'+w',320:'-w'},span(80,300)],
  squeeze:['passages&stage=squeeze',{0:'+w',380:'-w'},span(60,396)],
  sidle:['passages&stage=ledge',{0:'+w',171:'-w',202:'+s',253:'-s +w',534:'-w'},span(40,530)],
  // Ruin stages with their own body actions.
  rope:['ruins&stage=rope',{0:'+Shift +w',62:'Space',107:'Space',214:'-w -Shift'},span(64,196)],
  zip:['ruins&stage=zip&finish=bell',{0:'+Shift +w',71:'Space',249:'Space',339:'-w -Shift'},span(72,330)],
  hoist:['ruins&stage=hoist',{0:'+Shift +w',67:'Space',228:'Space',283:'-w -Shift'},span(70,292)],
  'kick-shaft':['ruins&stage=shaft&finish=bell',{0:'+Shift +w',85:'Space',136:'Space',187:'Space',294:'-w -Shift'},span(64,264)],
  'tower-climb':['ruins&stage=tower',{0:'+w',112:'+Space',672:'-Space'},span(110,672)],
  tilt:['ruins&stage=tilt',{0:'+Shift +w',104:'Space',189:'Space',275:'Space',348:'-w -Shift'},span(106,330)],
  wheel:['ruins&stage=wheel',{0:'+Shift +w',93:'Space',274:'Space',355:'-w -Shift'},span(96,348)],
  // Getting shot and going down, then the same from the rival's side.
  'rival-hit':['rival',{0:'+w',20:'-w'},[200,220,240,260,300,400,500,600,700,720,735,750,765,790,820,870]],
  'rival-fall':['rival',rivalKill,span(200,370)],
  // Draw, aim, fire, reload and run with each weapon.
  pistol:['footwork&gear=1',armed('1'),armedStills],
  shotgun:['footwork&gear=1',armed('3'),armedStills],
  rocket:['footwork&gear=1',armed('4'),armedStills],
  'backpedal-walk':['footwork',{0:'+Alt +q +s',96:'-s -q -Alt'},span(3,120)],
  // Backing up never reaches a jog; without Alt it is only a faster walk.
  'backpedal-jog':['footwork',{0:'+q +s',88:'-s -q'},span(5,116)],
  'crouch-strafe':['footwork',{0:'c',30:'+q +d',80:'-d +a',130:'-a +s',180:'-s -q',200:'c'},span(20,212)],
  'crouch-armed':['footwork&gear=1',{0:'c',30:'+w',90:'-w +q +a',130:'-a +d',170:'-d +s',210:'-s -q',220:'+aim',250:'-aim',260:'c'},span(20,268)],
  'sprint-armed':['footwork&gear=1',{0:'+Shift +w',90:'-w -Shift'},span(3,120)],
  'turn-armed':['footwork&gear=1',{4:'+q +look',10:'pan:13',24:'pan:0',60:'pan:-13',88:'pan:0',120:'-look -q'},span(8,126)]
};
// DENSE sheets: sample step, [from,to,step?] windows that skip repeated strides
// and idling, and isolate where scenery stands between the witness cameras.
const sheets={
  idle:{window:[[0,120],[240,300]],step:4},
  downhill:{window:[[60,300]],step:4},
  carve:{window:[[90,190],[200,300]],step:4},
  walk:{window:[[2,118]]},
  jog:{window:[[2,116]]},
  sprint:{window:[[0,118]]},
  cut:{window:[[52,135]]},
  strafe:{window:[[10,70],[86,143]]},
  crouch:{window:[[0,60],[84,134]]},
  slide:{window:[[45,145]]},
  jump:{window:[[8,64],[150,210]]},
  'jump-run':{window:[[40,122]]},
  'jump-side':{window:[[30,90],[120,182]]},
  'jump-armed':{window:[[40,100],[140,200]]},
  drop:{window:[[140,250]]},
  trampoline:{window:[[100,290]],step:4},
  roll:{window:[[104,170]]},
  'roll-long':{window:[[104,180]]},
  precision:{window:[[52,138]]},
  doors:{window:[[116,180],[214,262]],isolate:false},
  reverse:{window:[[120,214]]},
  crawl:{window:[[40,110],[150,170],[260,390],[700,730]],step:4},
  duck:{window:[[30,130],[195,300],[405,445]],step:4},
  vault:{window:[[60,134]]},
  'vault-run':{window:[[46,106]]},
  hard:{window:[[44,60,4],[100,170],[190,225,4]]},
  hang:{window:[[60,215]],step:3},
  swing:{window:[[55,130],[175,240]],step:3},
  sling:{window:[[22,80,4],[100,205,3]]},
  rifle:{window:[[20,70],[76,110,4],[186,260,4]]},
  ready:{window:[[52,200]],step:3},
  cover:{window:[[30,70,4],[100,130,4],[165,270,3]]},
  'vault-safety':{window:[[214,292]]},
  'vault-window':{window:[[45,126]]},
  climb:{window:[[160,420]],step:4},
  'climb-top':{window:[[440,600]],step:4},
  starts:{window:[[8,50],[72,100],[128,175],[224,272]],step:3},
  stops:{window:[[56,140]]},
  turns:{window:[[4,100],[150,280]],step:4},
  fidgets:{window:[[540,660,6],[1485,1565,6],[2245,2310,6],[2990,3045,6],[3690,3730,4]]},
  cars:{window:[[8,130],[245,340]],step:4,first:0},
  airplane:{window:[[8,110],[210,300]],step:4,first:0},
  helicopter:{window:[[8,110],[210,300]],step:4,first:0},
  bailout:{window:[[0,60],[190,320]],step:4},
  'vault-lazy':{window:[[70,180]]},
  'vault-kong':{window:[[62,118],[156,214]]},
  'vault-angle':{window:[[40,112]]},
  hurdle:{window:[[46,100]]},
  step:{window:[[10,105]]},
  platform:{window:[[14,112]]},
  'climb-over':{window:[[50,140]]},
  'tall-platform':{window:[[48,120]]},
  'gap-catch':{window:[[130,235]]},
  wallrun:{window:[[56,130],[132,172],[206,310,4]]},
  'wall-jumps':{window:[[54,166],[214,254]]},
  'wall-kick':{window:[[70,200]]},
  rebound:{window:[[50,180]]},
  'wall-pull':{window:[[54,140]]},
  'climb-hang':{window:[[120,225]],step:3},
  ladder:{window:[[72,296]],step:4},
  'high-wall':{window:[[72,344]],step:4},
  bridge:{window:[[104,460]],step:4},
  'ledge-lower':{window:[[6,260],[460,600]],step:4},
  ledges:{window:[[0,325]],step:4},
  corner:{window:[[56,358]],step:4},
  balance:{window:[[80,140],[188,340]],step:4},
  'beam-jump':{window:[[48,154]]},
  chain:{window:[[52,310]],step:4},
  momentum:{window:[[60,130,3],[156,320,4]]},
  'soft-landing':{window:[[150,200]]},
  'deep-landing':{window:[[250,330]]},
  'ledge-roll':{window:[[128,214]]},
  stumble:{window:[[50,90],[206,285]]},
  'stairs-up':{window:[[36,128],[136,170]]},
  'stairs-down':{window:[[60,108,4],[196,286]]},
  squeeze:{window:[[62,130],[180,240],[350,396]],step:4},
  sidle:{window:[[40,100],[160,276],[482,540]],step:4},
  rope:{window:[[58,126],[130,206,4]]},
  zip:{window:[[64,130],[134,246,4],[248,340,4]]},
  hoist:{window:[[60,126],[130,226,4],[228,292]]},
  'kick-shaft':{window:[[60,196],[200,264,4]]},
  'tower-climb':{window:[[104,420,6],[600,676,4]]},
  tilt:{window:[[96,150],[180,240],[268,320]],step:3},
  wheel:{window:[[86,136],[138,270,8],[272,348]]},
  'rival-hit':{window:[[204,272],[696,864,4]]},
  'rival-fall':{window:[[196,290,3],[292,372,4]],subject:1},
  pistol:{window:[[12,28,4],[50,66,4],[80,96,4],[108,120],[138,152],[212,268,4],[326,392,6]]},
  shotgun:{window:[[12,28,4],[50,66,4],[80,96,4],[110,122],[138,152],[212,290,6],[326,392,6]]},
  rocket:{window:[[12,28,4],[50,66,4],[80,96,4],[110,122],[138,152],[212,302,6],[326,392,6]]},
  'backpedal-walk':{window:[[2,118]]},
  'backpedal-jog':{window:[[2,116]]},
  'crouch-strafe':{window:[[28,204]],step:4},
  'crouch-armed':{window:[[20,264]],step:4},
  'sprint-armed':{window:[[0,118]]},
  'turn-armed':{window:[[4,124]],step:3}
};
// Rough cost of a route, used to share the list between parallel runs.
function cost(name) {
  const spec=sheets[name]??{}, windows=spec.window??[];
  const ticks=Math.max(runs[name][2].at(-1),...windows.map(w=>w[1]));
  // Without drawing, the ticks and the page load are all there is.
  if(jointsOnly)return ticks+60;
  return ticks+4*windows.reduce((n,[a,b,step=spec.step??2])=>n+Math.floor((b-a)/step)+1,0)+60;
}
function shardOf(names,text) {
  const [part,parts]=text.split('/').map(Number);
  assert.ok(part>=1&&part<=parts,'Use SHARD=part/parts');
  const load=Array(parts).fill(0), picked=[];
  for(const name of [...names].sort((a,b)=>cost(b)-cost(a))){
    const i=load.indexOf(Math.min(...load));
    load[i]+=cost(name);
    if(i===part-1)picked.push(name);
  }
  return picked;
}
const failed=[];
try {
  let names=process.argv.length>2 ? process.argv.slice(2) : Object.keys(runs);
  if(process.env.SHARD)names=shardOf(names,process.env.SHARD);
  await mkdir(out,{recursive:true});
  for(const name of names){
    assert.ok(Object.hasOwn(runs,name),"Unknown route "+name);
    try {
      await record(name);
    } catch(error) {
      if(!dense)throw error;
      // A dense run is long, so finish the other routes before failing.
      failed.push(name);
      console.error('FAIL',name,error.message);
    }
  }
  assert.deepEqual(failed,[]);
} finally {
  await browser.close();
}

async function record(name) {
  const [drill,events,frames]=runs[name];
  const skin=process.env.CHARACTER;
  errors.length=0;
  await page.goto(base+'?start='+drill+(skin?'&character='+encodeURIComponent(skin):''));
  await page.waitForFunction(()=>!!window.__walking,null,{polling:60});
  await page.evaluate(()=>{for(let i=0;i<12;i++)window.advance(false);});
  const trace=[];
  const video=label && movie(name);
  const title=label && (label+'   /   '+name.replaceAll('-',' ')).toUpperCase();
  const first={doors:100,cars:65,hard:56,hang:35,vault:30,swing:30}[drill]??0;

  // Sheet columns (tick to sample step) and the range of dense ticks.
  const spec=sheets[name]??{}, columns=new Map();
  let from=Infinity, end=frames.at(-1);
  const joints={bones:null,parents:null,ticks:[],root:[],pos:[],quat:[],wquat:[],state:[]};
  if(dense){
    const windows=spec.window??[[frames[0],frames.at(-1)]];
    for(const [a,b,step=spec.step??2] of windows)for(let t=a;t<=b;t+=step)if(!columns.has(t))columns.set(t,step);
    from=Math.min(spec.first??first,...windows.map(w=>w[0]));
    end=Math.max(end,...windows.map(w=>w[1]));
    if(!jointsOnly){
      await mkdir(out+'/'+name,{recursive:true});
      for(const file of await readdir(out+'/'+name))
        if(/^sheet-\d+\.jpg$/.test(file))await rm(out+'/'+name+'/'+file);
    }
  }
  const order=[...columns.keys()].sort((a,b)=>a-b);
  const slow=dense&&slowmo&&label && movie(name+'-slow',60/slowmo);

  // Pixels per tick of a held camera drag.
  let pan=0, mouseX=400, sheetCount=0;
  const held=new Set(), buttons=new Set();
  function keep(tick,sampled){
    const j=sampled.joints;
    joints.bones=j.bones;
    joints.parents=j.parents;
    joints.ticks.push(tick);
    joints.root.push(j.root);
    joints.pos.push(j.pos);
    joints.quat.push(j.quat);
    joints.wquat.push(j.wquat);
    joints.state.push(sampled.state);
  }
  let queued=[];
  async function flush(){
    if(!queued.length)return;
    for(const {tick,sampled,seen} of await page.evaluate(list=>window.advanceMany(list),queued)){
      if(sampled)keep(tick,sampled);
      if(seen)trace.push({frame:tick,...seen});
    }
    queued=[];
  }
  for(let i=0;i<=end;i++){
    // Input has to land between the same two ticks as in a drawn run.
    if(events[i]||pan)await flush();
    if(events[i])for(const key of events[i].split(' ')){
      if(key.startsWith('pan:'))pan=Number(key.slice(4));
      else if(key==='+look'){
        mouseX=400;
        await page.mouse.move(mouseX,270);
        await page.mouse.down();
        buttons.add('left');
      }else if(key==='-look'){
        await page.mouse.up();
        buttons.delete('left');
      }else if(key.slice(1)==='aim' || key.slice(1)==='fire'){
        const button=key.slice(1)==='aim'?'right':'left';
        await page.mouse.move(400,270);
        if(key[0]==='+'){await page.mouse.down({button});buttons.add(button);}
        else{await page.mouse.up({button});buttons.delete(button);}
      }else if(key[0]==='+'){
        await page.keyboard.down(key.slice(1));
        held.add(key.slice(1));
      }else if(key[0]==='-'){
        await page.keyboard.up(key.slice(1));
        held.delete(key.slice(1));
      }else await page.keyboard.press(key);
    }
    if(pan)await page.mouse.move(mouseX+=pan,270);
    const selected=frames.includes(i);
    if(jointsOnly){
      queued.push([i>=from ? {tick:i,subject:spec.subject} : null, selected]);
      if(queued.length===60||i===end)await flush();
      continue;
    }
    const encode=video && i>=first && i<=frames.at(-1) && i%2===0;
    const slowed=slow && i>=from;
    let request=null;
    if(dense && i>=from){
      request={tick:i,subject:spec.subject,isolate:spec.isolate,half:spec.half};
      if(columns.has(i)){
        const k=order.indexOf(i), step=columns.get(i);
        Object.assign(request,{step,col:k%6,flush:k%6===5||k===order.length-1,
          gap:k>0&&i-order[k-1]!==step});
      }
    }
    const {image,sampled}=await page.evaluate(([save,title,request])=>window.advance(save,title,request),
      [!!(selected||encode||slowed),encode||slowed?title:null,request]);
    if(sampled){
      keep(i,sampled);
      if(sampled.sheet){
        sheetCount++;
        await writeFile(out+'/'+name+'/sheet-'+String(sheetCount).padStart(2,'0')+'.jpg',
          Buffer.from(sampled.sheet,'base64'));
      }
    }
    if(!image)continue;
    const bytes=Buffer.from(image,'base64');
    if(encode)await video.append(bytes);
    if(slowed)await slow.append(bytes);
    if(selected){
      await writeFile(out+'/'+name+'-'+String(i).padStart(3,'0')+'.jpg',bytes);
      trace.push({frame:i,...await page.evaluate(()=>window.__walking.sample())});
    }
  }
  // The next route must not start with this one's keys still down.
  for(const key of held)await page.keyboard.up(key);
  for(const button of buttons)await page.mouse.up({button});
  if(video)await video.close();
  if(slow)await slow.close();
  if(dense)await writeFile(out+'/'+name+'.joints.json',JSON.stringify(joints));
  if(!jointsOnly)await writeFile(out+'/'+name+'.json',JSON.stringify(trace,null,2));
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
      'vault-lazy':s=>s.vaultStyle===LAZY_VAULT && s.vaultTime<.5,
      'vault-kong':s=>s.vaultStyle===KONG_VAULT && s.vaultTime<.5,
      'vault-angle':s=>s.vaultTime<.5,
      hurdle:s=>s.vaultStyle===SPRINT_HURDLE && s.vaultTime<.6,
      step:s=>s.vaultOnto===STEP_VAULT && s.vaultTime<.6,
      platform:s=>s.vaultOnto===HAND_VAULT && s.vaultTime<.6,
      'climb-over':s=>s.vaultOnto===CLIMB_OVER && s.vaultTime<.6,
      'tall-platform':s=>s.vaultOnto===CLIMB_ONTO && s.vaultTime<.6,
      'gap-catch':s=>s.vaultOnto===CLIMB_ONTO && s.vaultTime<.9,
      wallrun:s=>s.action===WALL, 'wall-jumps':s=>s.action===WALL, 'wall-kick':s=>s.action===WALL,
      rebound:s=>s.rebound, 'wall-pull':s=>s.vaultOnto===CLIMB_ONTO && s.vaultTime<.6,
      'climb-hang':s=>s.action===HANG, ladder:s=>s.action===UP,
      'high-wall':s=>s.vaultStyle===WALL_PULL && s.vaultTime<.6,
      bridge:s=>s.vaultStyle===WALL_PULL && s.vaultTime<.9,
      'ledge-lower':s=>s.action===HANG, ledges:s=>s.action===LEDGE_JUMP, corner:s=>s.action===LEDGE_JUMP,
      balance:s=>s.balance, 'beam-jump':s=>s.y>.2, chain:s=>s.action===SWING,
      momentum:s=>s.slide>.5, 'soft-landing':s=>s.impact===SOFT, 'deep-landing':s=>s.impact===DEEP,
      'ledge-roll':s=>s.impact===ROLL, stumble:s=>s.impact===STUMBLE,
      'stairs-up':s=>s.groundY>.8, 'stairs-down':s=>s.groundY>.05 && s.groundY<.8 && s.z>-5,
      squeeze:s=>s.passage===SQUEEZE, sidle:s=>s.passage===SIDLE,
      rope:s=>s.action===SWING, zip:s=>s.zipSpeed>0, hoist:s=>s.tideGrip===HOIST,
      'kick-shaft':s=>s.action===WALL, 'tower-climb':s=>s.action===CLIMB,
      tilt:s=>s.ruins.tide.rider>=0, wheel:s=>s.tideGrip===WHEEL,
      'rival-hit':s=>s.duel.hp<=0, 'rival-fall':s=>s.duel.enemyHP<=0,
      pistol:s=>s.equipment.item===PISTOL && s.equipment.reload,
      shotgun:s=>s.equipment.item===SHOTGUN && s.equipment.reload,
      rocket:s=>s.equipment.item===LAUNCHER && s.equipment.reload,
      'backpedal-walk':s=>s.speed>.8 && s.jog<.5, 'backpedal-jog':s=>s.speed>1.3,
      'crouch-strafe':s=>s.crouch===1 && s.speed>.5,
      'crouch-armed':s=>s.crouch===1 && s.equipment.draw>.9 && s.speed>.5,
      'sprint-armed':s=>s.run>.8 && s.equipment.draw>.9,
      'turn-armed':s=>s.equipment.draw>.9 && Math.abs(s.yaw-Math.PI)>.5,
      'vault-safety':s=>s.safety && s.vaultTime<.5, 'vault-window':s=>s.vaultStyle===WINDOW_VAULT && s.vaultTime<.5,
      climb:s=>s.action===CLIMB, 'climb-top':s=>s.groundY>5.4
    };
  if(expected[name])assert.ok(trace.some(expected[name]),'Did not reach '+name);
  console.log(name,jointsOnly ? joints.ticks.length+' ticks' :
    trace.length+' frames'+(dense?', '+joints.ticks.length+' ticks, '+sheetCount+' sheets':''));
}

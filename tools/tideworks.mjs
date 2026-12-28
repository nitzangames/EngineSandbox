import assert from 'node:assert/strict';
import { HANG } from '../src/walking/traversal.js';
import { STRIPE, HOIST, BEAM, WHEEL, WHEEL_STOP } from '../src/walking/tideData.js';
import { wheelReady, paddleAngle } from '../src/walking/tideworks.js';
import { wheelOpen } from '../src/walking/tideHint.js';

export async function wheelSteering(open){
  const {p,step,shot}=await open(false,'wheel');
  const {keyboard:k,mouse:m}=p;
  // With the wheel on screen left, left should run down the dock.
  await m.move(420,410);await m.down();await m.move(616,410,{steps:6});await m.up();
  for(const [look,key,yaw] of [['follow','a',-Math.PI/2],['orbit','a',-Math.PI/2],
    ['side','d',Math.PI/2],['follow','w',0]]){
    if(look!=='follow' || key==='w')await p.locator('#'+look).click();
    const start=await step(40);
    assert.ok(Math.cos(start.viewAngle-yaw)>.999 && start.speed<.01,look);
    await k.down(key);
    const run=await step(25);
    assert.ok(Math.abs(run.x-start.x)<.01 && run.z<start.z-.44,look);
    assert.ok(Math.cos(run.yaw)<-.999 && run.leftStep+run.rightStep<.01);
    await shot('wheel-'+look+'-'+key);
    await k.up(key);
  }
  await step(36);
  // Turning the view during a held input redirects the run too.
  await k.down('w');await step(18);
  await m.move(420,410);await m.down();await m.move(616,410,{steps:6});await m.up();
  const turn=await step(35);
  assert.ok(turn.vx>2.4 && Math.sin(turn.yaw)>.99 && turn.rightStep<.01);
  await k.up('w');await step(36);
  await p.locator('#follow').click();await step(40);
  await k.down('q');await k.down('a');
  const strafe=await step(34);
  assert.ok(strafe.leftStep>.95 && Math.cos(strafe.yaw)<-.999);
  await k.up('q');
  const left=await step(24);
  assert.ok(left.leftStep<.01 && Math.sin(left.yaw)<-.999 && left.vx<-2.6);
  await k.up('a');
  await p.close();
  console.log('PASS screen-relative movement in follow, orbit and side, camera turn during a run and manual strafe');
}

export async function playTide(open,t,review,stage='tide',touch=false){
  const {p,step,shot,until,ready}=await open(touch,stage,true);
  let k=p.keyboard;
  if(touch){
    const input=await p.context().newCDPSession(p);
    const point=async(sel,id,dy=0)=>{
      const b=await p.locator(sel).boundingBox();
      return {id,x:b.x+b.width/2,y:b.y+b.height/2+dy};
    };
    const stick=await point('#stick',1,-35),button=await point('#jump',2);
    let direction=stick;
    const send=(...touchPoints)=>input.send('Input.dispatchTouchEvent',
      {type:touchPoints.length?'touchStart':'touchEnd',touchPoints});
    k={
      down(key){
        if(key==='Shift')return p.locator('#run').tap();
        direction=key==='w'?stick:{...stick,y:stick.y+70};
        return send(direction);
      },
      up:key=>key==='Shift'?undefined:send(),
      async press(key){
        if(key==='Space'){await send(direction,button);await send();await send(direction);}
        else await p.locator(key==='c'?'#crouch':'#lower').tap();
      }
    };
  }
  async function frame(n,name){
    const w=await step(n);
    if(process.env.TIDE_LOG)console.log(name,...[w.x,w.z,w.groundY+w.y,w.viewAngle,w.viewPitch,w.cameraDistance,w.gripTravel].map(v=>v.toFixed(2)));
    await shot((touch?'touch-':'')+'tide-'+name);
    return w;
  }
  async function leap(deck,name){
    await until(w=>w.z<deck.back+STRIPE,1,210);
    await frame(0,name+'-line');
    await k.press('Space');await frame(22,name+'-jump');
  }
  async function carry(kind,name){
    await until(w=>w.tideGrip===kind,1,45);
    await frame(5,name+'-catch');await frame(44,name+'-motion');
    await k.up('w');
    const stop=await frame(20,name+'-pause');
    assert.equal((await step(16)).gripTravel,stop.gripTravel);
    await k.down('s');
    assert.ok((await frame(14,name+'-back')).gripTravel<stop.gripTravel);
    await k.up('s');await step(19);await k.down('w');
    await until(w=>w.gripTravel>=(kind===HOIST?t.rope.max:t.beam.length),6,540);
    await frame(8,name+'-ready');await k.press('Space');await frame(12,name+'-release');
  }
  await frame(8,stage+'-start');
  if(stage==='tide'){
    await k.down('w');await until(w=>w.z<t.entry.back+.82,1,160);await k.up('w');
    await frame(19,'stop');await k.press('f');await frame(58,'lower');
    await until(w=>w.action===HANG,2,120);await frame(12,'upper');
    if(touch)await k.down('s');else await k.press('s');
    await frame(26,'drop');
    await until(w=>w.action===HANG,1,34);await frame(28,'lower-grip');
    if(touch){await k.up('s');await step(4);}
    await k.press('c');await until(w=>w.ruins.checkpoint==='hoist',1,70);
    assert.ok((await frame(34,'land')).cameraDistance>3);
  }
  await k.down('Shift');await k.down('w');
  if(['tide','hoist'].includes(stage)){
    await leap(t.foot,'rope');await carry(HOIST,'rope');
    await until(w=>w.ruins.checkpoint==='beam',1,90);
    await frame(14,'fork');
  }
  if(!['tilt','wheel'].includes(stage)){
    await leap(t.fork,'beam');await carry(BEAM,'beam');
    await until(w=>w.ruins.checkpoint==='tilt',1,90);
    assert.equal((await step(1)).ruins.tide.route,1);
  }
  if(stage!=='wheel'){
    await leap(t.quay,'bank');
    for(const [i,b] of t.planks.entries()){
      await until(w=>w.ruins.tide.rider===i,1,68);
      await frame(21,'tilt-'+i);await leap(b,'tilt-'+i);
    }
    await until(w=>w.ruins.checkpoint==='wheel',1,85);
    await k.up('w');await frame(50,'dock');
    await until(w=>wheelOpen({...t,time:w.ruins.tide.time},w),1,84);
    await k.down('w');
  }
  await leap(t.dock,'wheel');
  await until(w=>w.tideGrip===WHEEL,1,60);
  await frame(7,'wheel-catch');await frame(80,'wheel-ride');
  await until(w=>wheelReady(paddleAngle(w.ruins.tide.time,w.paddle)),2,180);
  await frame(9,'wheel-ready');await k.press('Space');await frame(18,'wheel-release');
  await until(w=>w.ruins.finished,1,110);await k.up('w');await k.up('Shift');
  const {ruins:{trial}}=await frame(46,'finish');
  assert.ok(trial.newBest && trial.best===trial.ticks);
  // The finish freezes only the timer. Ride the opposite side from
  // the balcony, including the entire path underneath the axle.
  // Turn the desktop view back toward the dock. On touch, leave the
  // original camera in place and pull the stick toward the player.
  const toward=touch?'s':'w';
  if(!touch){
    const mouse=p.mouse;
    await mouse.move(320,405);await mouse.down();await mouse.move(713,405,{steps:6});await mouse.up();
    assert.ok(Math.cos((await step(40)).viewAngle)<-.999);
  }
  await k.down(toward);
  await until(w=>w.z===t.exit.front-WHEEL_STOP && !w.speed,1,190);
  async function green(){
    for(let n=0;n<75;n++){
      if(await p.locator('#lesson.release').count())return;
      await step(1);
    }
    assert.fail('missed return cue');
  }
  await green();await frame(0,'return-ready');await k.press('Space');
  await until(w=>w.tideGrip===WHEEL,1,80);
  await frame(12,'return-catch');
  assert.ok((await frame(90,'return-descent')).cameraDistance>3);
  await until(w=>w.z>=t.wheel.z,3,270);
  const bottom=await frame(0,'return-under');
  assert.equal(bottom.tideGrip,WHEEL);
  await until(w=>wheelReady(paddleAngle(w.ruins.tide.time,w.paddle),1),2,190);
  await green();await frame(4,'return-launch');await k.press('Space');await frame(25,'return-leap');
  await until(w=>!w.y && w.groundY===t.dock.frontY && w.z>t.dock.back,1,95);
  await k.up(toward);
  const back=await frame(30,'return-dock');
  assert.ok(back.ruins.finished && back.ruins.trial.ticks===trial.ticks && !back.tideGrip);
  if(!review && !touch){
    await p.reload();
    assert.equal((await ready()).ruins.trial.best,trial.best);
    await k.down('d');const ghost=await frame(33,'ghost');
    assert.ok(ghost.ruins.trial.ghost && ghost.ruins.trial.ghostZ<ghost.z);
    await k.up('d');await k.press('r');
    assert.equal((await step(3)).ruins.trial.ticks,0);
  }
  await p.close();
  console.log('PASS',touch?'touch':'keyboard','Tideworks from',stage,'through final balcony and back to the dock');
}

export async function goldRun(open,t){
  const {p,step,shot,until}=await open(false,'beam',true);
  const k=p.keyboard;
  await k.down('Shift');await k.down('w');
  await until(w=>w.z<t.fork.front-2,1);await k.up('w');await step(22);
  await k.down('d');await until(w=>w.x>t.right-1.26,1);await k.up('d');await step(23);
  await shot('tide-gold');
  await k.down('w');
  for(const [i,deck] of [t.fork,...t.pistons].entries()){
    await until(w=>w.z<deck.back+STRIPE,1,140);
    await shot('tide-gold-'+i);
    await k.press('Space');await step(18);
  }
  const bank=await until(w=>w.ruins.checkpoint==='tilt',1,100);
  assert.equal(bank.ruins.tide.route,2);
  await k.up('w');await step(25);await shot('tide-gold-bank');
  await p.close();
  console.log('PASS keyboard shortcut across both pistons');
}

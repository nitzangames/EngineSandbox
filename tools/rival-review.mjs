// Play the duel via browser inputs. Step presentation at 60 Hz so
// screenshots can inspect a particular wind-up, vault or hit.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {coverArena,coverSpawn,yardX} from '../src/walking/rivalYard.js';
import {targets,LAUNCHER} from '../src/walking/equipment.js';

const base=process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out=process.env.SHOTS || 'artifacts/parkour/rival';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
async function open(device,drill='rival'){
  const touch=device==='touch';
  const p=await browser.newPage({viewport:touch?{width:375,height:812}:{width:1280,height:800},isMobile:touch,hasTouch:touch});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.addInitScript(enabled=>{
    const pad={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    window.moveStick=(x,y)=>{pad.axes[0]=x;pad.axes[1]=y;};
    window.pressButtons=ids=>pad.buttons.forEach((b,i)=>{b.pressed=ids.includes(i);b.value=Number(b.pressed);});
    Object.defineProperty(navigator,'getGamepads',{value:()=>enabled?[pad]:[]});
    let t=0,callbacks=new Map(),id=0;
    window.requestAnimationFrame=f=>{callbacks.set(++id,f);return id;};
    window.cancelAnimationFrame=i=>callbacks.delete(i);
    window.framesForTest=n=>{
      if(!t)t=performance.now();
      for(let i=0;i<n;i++){
        const pending=callbacks;callbacks=new Map();
        t+=1000/60;
        for(const fn of pending.values())fn(t);
      }
      return window.__walking.sample();
    };
  },device==='pad');
  await p.goto(base+'?start='+drill+(process.env.ELIMINATION==='beam'?'&elimination=beam':''));
  await p.waitForFunction(()=>!!window.__walking,undefined,{polling:100});
  const step=async(n,name)=>{
    const s=await p.evaluate(n=>window.framesForTest(n),n);
    if(name && (s.duel?.fall>=1.18 || s.squad?.result))await p.waitForTimeout(230);
    if(name)await p.screenshot({path:out+'/'+(drill==='rival'?'':drill+'-')+name+'.png'});
    return s;
  };
  const press=async selector=>{
    const b=await p.locator(selector).boundingBox();
    assert.ok(b,selector);
    if(touch)await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    else await p.mouse.click(b.x+b.width/2,b.y+b.height/2);
  };
  const layout=async(width,height)=>{
    await p.setViewportSize({width,height});
    await p.waitForFunction(w=>innerWidth===w,width,{polling:60});
    await p.waitForTimeout(60);
    await step(4,'screen-'+width);
    const collisions=await p.evaluate(()=>{
      const ids=['header section','.views','#gear .kit','#mag','#interact'];
      if(document.querySelector('#duel'))ids.push('#duel .match','#duel .invite');
      else ids.push('#range-score','#turn-corner');
      const rects=ids.map(id=>document.querySelector(id).getBoundingClientRect());
      return ids.flatMap((id,i)=>ids.filter((_,j)=>{
        const a=rects[i],b=rects[j];
        return i<j && a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom;
      }).map(b=>[id,b]));
    });
    assert.deepEqual(collisions,[],String(width));
  };
  const pad=(...ids)=>p.evaluate(ids=>window.pressButtons(ids),ids);
  const idle=await step(30);
  if(drill==='cover')assert.ok(idle.profile==='cover' && !idle.duel && !idle.squad);
  else assert.equal((idle.duel??idle.squad).live,false);
  return {p,step,press,layout,pad};
}

async function practice(){
  const {p,step,press}=await open('keyboard','cover');
  const m=p.mouse,k=p.keyboard,right={button:'right'};
  assert.equal(await p.locator('#drill optgroup[label="Cover"] option:checked').getAttribute('value'),'cover');
  const start=await step(5,'start');
  assert.ok(start.cover.near>=0 && start.equipment.inventory===31);
  assert.equal(start.equipment.lit.length,coverArena.targets.length);
  await m.move(640,400);
  await k.press('e');
  const low=await step(90,'low');
  assert.ok(low.cover.low && low.cover.corner>=0 && low.cover.target>=0);
  await m.down(right);
  const peek=await step(38,'over');
  assert.ok(peek.cover.ready && peek.equipment.target===0);
  await m.click(640,400);
  assert.equal((await step(6,'hit')).equipment.cleared,1);
  await m.up(right);
  await step(42);
  await m.click(640,400);
  const blind=await step(17,'blind');
  assert.ok(blind.equipment.blind>.9 && blind.equipment.shots===2 && !blind.cover.peek);
  await step(54);
  for(const high of [true,false]){
    const before=await step(2);
    await k.down('e');
    assert.ok((await step(24)).cover.dashing);
    await k.up('e');
    const end=await step(160,high?'high':'finish');
    assert.equal(end.cover.active,before.cover.target);
    assert.ok(!end.cover.approach && end.cover.low!==high);
    if(high){
      await m.down(right);
      assert.ok((await step(64,'around')).cover.ready);
      await m.up(right);
      await step(64);
    }
  }
  await press('#range-score button');
  const reset=await step(8);
  assert.equal(reset.z,coverSpawn.z);
  assert.ok(reset.cover.active<0 && !reset.equipment.cleared && !reset.equipment.shots);
  await k.press('e');await step(90);await k.press('w');
  assert.equal((await step(110,'turn')).cover.active,low.cover.corner);
  await k.press('w');
  assert.equal((await step(110)).cover.active,low.cover.active);
  await k.down('Space');
  assert.ok((await step(120,'climb')).groundY>1.3);
  await k.up('Space');
  await k.press('Backspace');
  assert.equal((await step(6)).z,coverSpawn.z);
  await p.selectOption('#drill','');
  await p.waitForFunction(()=>window.__walking?.sample().profile==='shooter',undefined,{polling:80});
  assert.equal((await step(3)).cover,undefined);
  await p.selectOption('#drill','cover');
  await p.waitForFunction(()=>window.__walking?.sample().profile==='cover',undefined,{polling:80});
  assert.ok((await step(3)).cover.near>=0);
  await p.close();
  const phone=await open('touch','cover');
  await phone.press('#interact');
  assert.ok((await phone.step(95)).cover.low);
  for(const size of [[844,390],[768,1024],[375,812]])await phone.layout(...size);
  await phone.press('#lock');await phone.step(45);await phone.press('#fire');
  assert.equal((await phone.step(8)).equipment.cleared,1);
  await phone.press('#range-score button');
  assert.equal((await phone.step(5)).cover.active,-1);
  await phone.p.close();
  const game=await open('pad','cover');
  await game.pad(1);await game.step(4);await game.pad();
  assert.ok((await game.step(95,'pad')).cover.low);
  await game.pad(6);await game.step(40);await game.pad(6,7);
  assert.equal((await game.step(5)).equipment.cleared,1);
  await game.p.close();
  console.log('PASS solo cover, peeks, targets, blind fire, dash chain, corners, climb, reset, menu, touch and gamepad');
}

async function squad(){
  const {p,step,layout,press}=await open('keyboard','squad');
  const m=p.mouse,k=p.keyboard,aim={button:'right'};
  for(const width of [1440,1200,1024,980,900,811,810,768,390,360,1280])await layout(width,800);
  await m.move(640,400);await m.down(aim);
  const order=await step(47,'signal');
  assert.ok(order.squad.rivals[0].signal>.9 && order.squad.flanker===1);
  const warning=await step(42,'warning');
  assert.equal(warning.squad.shooter,0);
  const push=await step(75,'push');
  assert.ok(push.squad.rivals[2].vault && push.squad.rivals[0].cover>=0);
  const peek=await step(105,'peek');
  assert.equal(peek.squad.rivals[0].intent,'Peek');
  const reload=await step(55,'reload');
  assert.ok(reload.squad.rivals[0].reload>0 && reload.squad.rivals[0].crouch>.9);
  await m.up(aim);
  const loss=await step(685,'loss');
  assert.equal(loss.squad.result,-1);
  await press('#duel .result button');
  let s=await step(7,'rematch');
  assert.ok(!s.squad.live && s.squad.rivals.every(r=>r.hp===100 && !r.shots && !r.fall));

  // Use the public shoulder camera and reticle to play a complete round.
  // The keyboard and mouse drive every step, including the switch.
  await k.press('2');await step(30);
  let mx=730,my=387,firing=false;
  await m.move(mx,my);await m.down(aim);
  s=await step(17);
  let remaining=3;
  for(let j=0;j<210 && !s.squad.result;j++){
    const rivals=s.squad.rivals;
    const target=[0,2,1].find(i=>rivals[i].hp && rivals[i].crouch<.5 && rivals[i].sees)??rivals.findIndex(a=>a.hp);
    const r=rivals[target],dx=r.x-s.x,dz=s.z-r.z;
    const depth=Math.sqrt(Math.max(1,dx*dx+dz*dz-.75*.75));
    const pitch=Math.atan2(s.groundY+s.y+.01-r.groundY-r.y+.51*r.crouch,depth);
    const angle=Math.atan2(-dx,dz)+Math.atan2(.75,depth)-s.viewAngle;
    mx-=Math.round(Math.atan2(Math.sin(angle),Math.cos(angle))/.0034);
    my+=Math.round((pitch-s.viewPitch)/.0029);
    await m.move(mx,my);
    const trigger=s.equipment.target>=targets.length && !s.equipment.reload;
    if(trigger && !firing)await m.down();
    if(!trigger && firing)await m.up();
    firing=trigger;
    s=await step(4);
    if(remaining!==s.squad.remaining){
      remaining=s.squad.remaining;
      await step(0,'remaining-'+remaining);
      if(remaining)assert.equal(s.squad.result,0);
    }
  }
  if(firing)await m.up();
  await m.up(aim);
  assert.equal(s.squad.result,1);
  s=await step(110,'win');
  assert.ok(s.squad.rivals.every(r=>!r.hp && r.fall>=1.18));
  assert.ok(await p.locator('#duel .result').isVisible());
  await k.press('Backspace');s=await step(6);
  assert.ok(!s.squad.live && s.squad.remaining===3 && !s.equipment.shots);
  await k.press('e');s=await step(120,'cover');
  assert.ok(s.cover.active>=0 && s.squad.live);
  await m.click(640,380);s=await step(20,'blind');
  assert.ok(s.equipment.shots===1 && s.cover.blind);

  // Run right from spawn, climb the tall deck and hold the top. Check
  // that a runner who had to brake for an ally can still follow from rest.
  await k.press('Backspace');await step(8);
  await k.down('Shift');await k.down('d');await step(65);
  await k.up('d');await k.down('w');await step(30);await k.down('Space');
  // Release on the planted step. Holding forward for the old climb time
  // sends the faster runner straight off the far side of this short deck.
  let planted=await step(48,'ascent');
  for(let i=0;i<55 && (planted.groundY<1.8 || planted.y>0);i++)planted=await step(1);
  assert.ok(planted.groundY>1.8 && !planted.y);
  await k.up('Space');await k.up('Shift');await k.up('w');
  const top=await step(62,'pursuit');
  assert.ok(top.groundY>1.8 && top.squad.rivals.some(r=>r.vault));
  const close=await step(372,'surrounded');
  assert.ok(close.squad.rivals.every(r=>r.groundY===top.groundY));
  assert.ok(close.squad.hp<100);
  await p.close();

  const pad=await open('pad','squad');
  await pad.pad(6);await pad.step(21);await pad.pad(6,7);
  assert.equal((await pad.step(2,'pad')).squad.rivals[0].hp,74);
  await pad.pad(6,5);
  const rifle=await pad.step(40,'pad-rifle');
  assert.equal(rifle.equipment.selected,2);
  assert.ok(rifle.equipment.focus===1 && !rifle.y && !rifle.action);
  await pad.pad(6,4);
  assert.equal((await pad.step(34)).equipment.selected,1);
  await pad.pad(9);await pad.step(2,'pad-guide');
  await pad.pad(15);await pad.step(2);await pad.pad(1);
  assert.equal((await pad.step(3)).equipment.selected,1);
  await pad.p.close();
  const touch=await open('touch','squad');
  for(const width of [375,430,768])await touch.layout(width,844);
  await touch.layout(844,390);
  await touch.layout(375,812);
  await touch.press('#lock');await touch.step(21);await touch.press('#fire');
  assert.equal((await touch.step(3,'touch')).squad.rivals[0].hp,74);
  await touch.p.close();
  console.log('PASS squad orders, cover, peek, reload, return fire, three eliminations, results, rematches, platform pursuit, gamepad and touch');
}

async function keyboard(){
  const {p,step,press,layout}=await open('keyboard');
  const m=p.mouse,k=p.keyboard,aim={button:'right'};
  for(const width of [1024,1200,1280])await layout(width,800);
  await k.press('ControlLeft');
  assert.equal((await step(36,'ctrl-crouch')).crouch,1);
  await k.press('c');
  assert.equal((await step(38)).crouch,0);
  await k.press('Backspace');await step(6);
  await m.move(640,400);await m.down(aim);
  let s=await step(20,'aim');
  assert.equal(s.equipment.target,targets.length);
  await m.down();await m.up();
  s=await step(4,'hit');
  assert.equal(s.duel.enemyHP,74);
  assert.ok(s.duel.rivalLean>.04);
  assert.equal(s.duel.intent,'Cover');
  await k.press('r');await m.up(aim);
  assert.ok((await step(9)).equipment.reload);
  s=await step(62,'cover');
  assert.ok(!s.duel.sees && s.duel.crouch>.85 && s.equipment.ammo[1]===12);
  s=await step(190,'vault');
  assert.ok(s.duel.vault);
  for(let i=0;i<28 && s.duel.warning<.46;i++)s=await step(4);
  assert.ok(s.duel.warning && !s.duel.shots);
  await step(1,'warning');
  s=await step(19,'return-fire');
  assert.ok(s.duel.hp<100);
  await k.down('a');await step(32);await k.up('a');
  assert.ok((await step(10,'strafe')).x<s.x-.45);
  await k.press('Backspace');
  s=await step(5);
  assert.ok(!s.duel.live && !s.equipment.shots && !s.duel.shots);
  await k.press('4');s=await step(40);
  assert.equal(s.equipment.item,LAUNCHER);
  await m.down(aim);await step(18);
  await m.down();await m.up();
  assert.ok((await step(10,'flight')).equipment.rocket);
  await m.up(aim);
  s=await step(40,'impact');
  assert.equal(s.duel.result,1);
  assert.ok(s.duel.fall>0 && s.duel.fall<.45 && s.equipment.blast>0);
  assert.ok(await p.locator('#duel .result').isHidden());
  await step(25,'rival-down');
  s=await step(58,'won');
  assert.ok(!s.equipment.blast && s.duel.fall>1);
  assert.ok(await p.locator('#duel .result').isVisible());
  await press('#duel .result button');
  assert.equal((await step(6)).duel.live,false);
  await press('#duel .invite');
  s=await step(699,'player-down');
  assert.equal(s.duel.result,-1);
  assert.ok(s.duel.fall>0 && s.duel.fall<.6);
  await step(21,'player-landing');
  await step(62,'lost');
  assert.ok(await p.locator('#duel .result').isVisible());
  await k.press('Backspace');
  s=await step(8,'reset');
  assert.ok(s.duel.hp===100 && !s.duel.fall && !s.duel.playerLean && !s.duel.rivalLean);
  await k.down('a');
  do {s=await step(3);} while(s.x>yardX-3.15 && s.duel.time<2);
  await k.up('a');await k.press('c');
  s=await step(34,'duck');
  assert.ok(!s.slide && s.crouch>.95 && !s.duel.sees && !s.duel.shots);
  assert.ok(s.cameraDistance<2.4,'deck behind the player occludes the crouch');
  await k.press('Backspace');await step(4);
  await k.down('Shift');await k.down('s');
  s=await step(130,'back-wall');
  await k.up('s');await k.up('Shift');
  assert.ok(s.z>14 && s.z<15.3 && s.cameraDistance<1);
  await p.close();
  console.log('PASS keyboard and mouse, hit, cover, vault, warning, return fire, reload, strafe, win, loss and rematch');
}
async function camera(){
  const {p,step}=await open('keyboard'),k=p.keyboard,m=p.mouse,right={button:'right'};
  // Use projected scale, since the physical boom must stop immediately
  // on collision even while the framing changes over several frames.
  await k.down('d');
  const cross=await p.evaluate(()=>{
    let previous=0,change=0,min=Infinity,headMin=Infinity,headMax=0;
    for(let i=0;i<116;i++){
      const s=window.framesForTest(1);
      const size=s.lens.framing*Math.tan(s.lens.fov*Math.PI/360);
      if(previous)change=Math.max(change,Math.abs(size/previous-1));
      previous=size;
      min=Math.min(min,s.cameraDistance);
      headMin=Math.min(headMin,s.headScreenY);
      headMax=Math.max(headMax,s.headScreenY);
    }
    return {change,min,headMin,headMax};
  });
  assert.ok(cross.min<.45 && cross.change<.05 && cross.headMin>130 && cross.headMax<520,JSON.stringify(cross));
  await step(1,'pass-post');await k.up('d');
  await step(26);await m.move(1050,400);await m.down();
  for(let i=1;i<=8;i++){
    await m.move(1050-98*i,400);const s=await step(12,'look-'+i);
    assert.ok(s.headScreenY>110 && s.headScreenY<550 && s.lens.framing>3);
  }
  await m.up();await k.press('Backspace');await step(6);
  await k.down('Shift');await k.down('s');await step(112);
  await k.up('Shift');await k.up('s');
  let s=await step(20,'flush');
  assert.ok(s.cameraDistance<.4 && s.lens.framing>3 && s.headScreenY>130 && s.headScreenY<520);
  await m.move(450,400);await m.down();await m.move(646,400);await m.up();
  await step(33,'parallel');
  await m.down(right);s=await step(32,'tight-aim');
  assert.ok(s.equipment.focus===1 && s.lens.framing>=2.1);
  await k.press('v');s=await step(34,'tight-swap');assert.equal(s.equipment.side,-1);
  await m.move(646,145);await step(23,'sky');await m.up(right);
  await k.press('Backspace');
  s=await step(10);
  assert.ok(!s.duel.live && Math.abs(s.lens.framing-5.32)<.01);
  await p.close();
  console.log('PASS post crossing, turn, wall approach, aim and shoulder swap',cross);
}
async function cover(){
  const {p,step}=await open('keyboard'),m=p.mouse,k=p.keyboard,right={button:'right'};
  await m.move(640,400);await k.press('e');
  let s=await step(112,'tucked');
  assert.ok(s.cover.active>=0 && s.cover.low && s.crouch>.95 && !s.duel.sees);
  const lowX=s.x;
  // Interrupt a click during the rise. No shot should escape a frame later.
  await m.down(right);await m.down();await m.up();
  assert.equal((await step(4)).equipment.shots,0);
  await m.up(right);s=await step(22);
  assert.ok(!s.equipment.shots && s.crouch>.95);
  await m.down(right);s=await step(38,'over');
  assert.ok(s.cover.ready && s.duel.sees && !s.crouch);
  await m.down();await m.up();
  assert.equal((await step(2)).equipment.shots,1);
  await m.up(right);await k.press('r');await k.down('a');
  s=await step(60,'shuffle');await k.up('a');
  assert.ok(s.x<lowX-.5 && !s.cover.peek && s.crouch>.95 && s.equipment.ammo[1]===12);
  assert.ok(Math.sin(s.yaw)<-.95 && s.cover.u>0,'face left on the right half of the low block');
  await k.down('d');s=await step(33,'shuffle-right');await k.up('d');
  assert.ok(Math.sin(s.yaw)>.95 && s.crouch>.95 && !s.cover.peek);
  await k.down('s');assert.equal((await step(4)).cover.active,-1);await k.up('s');
  await k.press('Backspace');await step(6);
  await k.down('d');await step(65);await k.up('d');await k.press('e');
  s=await step(102,'wall');
  assert.ok(s.cover.active>=0 && !s.cover.low && s.cover.edge===-1 && !s.duel.sees);
  const highX=s.x;
  await m.down(right);await m.down();await m.up();
  s=await step(14,'corner-step');
  assert.ok(!s.cover.ready && !s.equipment.shots);
  s=await step(48,'corner-fire');
  assert.ok(s.cover.ready && s.x<highX-.8 && s.equipment.side===-1 && s.equipment.shots===1);
  await m.up(right);s=await step(54,'returned');
  assert.ok(Math.abs(s.x-highX)<.06 && !s.cover.ready);
  await k.down('d');s=await step(32,'wall-right');await k.up('d');
  assert.ok(Math.sin(s.yaw)>.95 && s.cover.u<0 && s.cover.active>=0 && !s.cover.peek);
  await k.down('a');s=await step(32,'wall-left');await k.up('a');
  assert.ok(Math.sin(s.yaw)<-.95 && s.cover.active>=0 && !s.cover.peek);
  await k.down('Space');await step(49,'climbing');
  s=await step(100,'climbed');await k.up('Space');
  assert.ok(s.cover.active<0 && s.groundY>1.9 && s.equipment.side===1);
  await p.close();
  console.log('PASS take cover, interrupt peek, rise, fire, shuffle, exit, corner shot, return and climb');
}
async function corners(){
  const {p,step}=await open('keyboard'),k=p.keyboard,m=p.mouse;
  const cue=p.locator('#turn-corner');
  for(const high of [false,true]){
    const tag=high?'tall':'short',dir=high?-1:1;
    if(high){
      await k.press('Backspace');await step(5);await k.press('2');
      await k.down('d');await step(65);await k.up('d');
    }
    await k.press('e');
    const before=await step(120,'turn-'+tag);
    const next=before.cover.corner;
    assert.ok(next>=0 && await cue.isVisible());
    await k.down('w');
    const mid=await step(high?39:53,'round-'+tag);
    assert.ok(mid.cover.turn===dir && !mid.cover.peek && !mid.cover.ready && mid.cover.target<0);
    assert.ok(mid.cover.phase>.38 && mid.cover.phase<.65 && !await cue.isVisible());
    assert.ok(mid.viewAngle*dir>.4 && mid.viewAngle*dir<1);
    assert.equal(mid.crouch,high?0:1);
    await m.click(640,430);
    let s=await step(106,'arrive-'+tag);
    await k.up('w');
    assert.ok(s.cover.active===next && !s.cover.turn && !s.equipment.shots);
    assert.ok(Math.abs(s.viewAngle-dir*Math.PI/2)<.02 && s.equipment.draw===1);
    await step(3);
    if(high){
      await m.down({button:'right'});await m.down();await m.up();
      s=await step(69,'peek-after-turn');
      assert.ok(s.cover.ready && s.equipment.shots===1);
      await m.up({button:'right'});await step(60);
    }
    await k.press('w');
    s=await step(36,'reverse-'+tag);
    assert.equal(s.cover.turn,-dir);
    s=await step(90,'back-'+tag);
    assert.ok(s.cover.active===before.cover.active && Math.abs(s.viewAngle)<.02);
    assert.ok(Math.hypot(s.x-before.x,s.z-before.z)<.04);
    await k.press('w');await step(32);await k.down('s');
    s=await step(3,'cancel-'+tag);await k.up('s');
    assert.ok(s.cover.active<0 && !s.cover.turn && !await cue.isVisible());
  }
  await p.close();console.log('PASS low and high turns, held forward, camera arc, shot interruption, corner peek, reverse and cancel');
}
async function blind(){
  const {p,step}=await open('keyboard'),k=p.keyboard,m=p.mouse;
  const sight=p.locator('#blind-sight');
  assert.ok(!await sight.isVisible());
  await k.press('e');await step(120,'blind-preview');
  assert.ok(await sight.isVisible());
  await m.move(620,380);await m.down();await m.move(654,380,{steps:5});await m.up();
  assert.equal((await step(23)).equipment.shots,0,'drag must only rotate the view');
  await m.click(654,380);
  assert.equal((await step(6,'blind-lift')).equipment.shots,0);
  assert.ok(await sight.isVisible());
  let s=await step(9,'blind-low');
  assert.ok(s.cover.blind && !s.cover.peek && s.crouch>.95 && !s.equipment.focus && !s.duel.sees);
  assert.equal(s.equipment.shots,1);
  assert.ok(await sight.isVisible());
  await step(33);assert.ok(await sight.isVisible());
  await k.press('x');await step(4);await k.press('e');
  s=await step(32);
  assert.ok(s.cover.active<0 && !s.equipment.blind && s.equipment.shots===1);
  assert.ok(!await sight.isVisible());
  await k.press('Backspace');await step(6);
  await k.press('2');await k.down('d');await step(65);await k.up('d');await k.press('e');
  const base=await step(110,'blind-preview-tall');
  assert.ok(await sight.isVisible());
  await m.move(620,380);await m.down();
  assert.equal((await step(7)).equipment.shots,0);
  s=await step(46,'blind-high');await m.up();
  assert.ok(s.cover.blind && !s.cover.peek && !s.equipment.focus && s.equipment.shots>=3);
  assert.ok(Math.abs(s.x-base.x)<.17);
  const shots=s.equipment.shots;
  s=await step(35,'blind-recover');
  assert.ok(await sight.isVisible());
  assert.ok(!s.cover.blind && !s.equipment.blind && s.equipment.shots===shots);
  await m.move(640,360);await m.down();await m.move(882,360,{steps:10});await m.up();
  await step(14,'blind-preview-blocked');
  assert.ok(await p.locator('#blind-sight.blocked .slash').isVisible());
  await k.press('x');s=await step(15,'blind-blocked');
  assert.ok(await sight.isVisible());
  assert.ok(s.equipment.blocked && s.equipment.shots===shots);
  await k.press('Backspace');await step(3);
  assert.ok(!await sight.isVisible());
  await k.press('e');await step(120);
  await m.move(630,380);await m.wheel(0,-2000);await p.waitForTimeout(80);
  await step(40,'blind-close');
  const dot=await sight.boundingBox(),score=await p.locator('#duel .match').boundingBox();
  assert.ok(dot && dot.y>score.y+score.height,'the scoreboard must clear the zoomed blind crosshair');
  await p.close();console.log('PASS persistent blind crosshair, camera drag, blind click, interrupted lift, automatic corner burst and blocked angle');
}
async function dash(){
  const {p,step}=await open('keyboard'),k=p.keyboard,m=p.mouse;
  const pin=p.locator('#cover-target');
  await k.press('e');
  let s=await step(120,'dash-select');
  const first=s.cover.target;
  assert.ok(first>=0 && await pin.isVisible());
  await k.down('e');s=await step(8,'dash-hold');
  assert.ok(s.cover.hold>0 && !s.cover.dashing);
  s=await step(53,'dash-around');await k.up('e');
  assert.ok(s.cover.dashing && !await pin.isVisible());
  s=await step(102,'dash-brace');
  assert.ok(s.cover.active===first && !s.cover.low && !s.cover.dashing && s.speed<.15);
  // Turn the camera back to the opposite face of the starting block.
  await m.move(840,400);await m.down();await m.move(447,400,{steps:14});await m.up();
  s=await step(25,'dash-back');
  const second=s.cover.target;
  assert.ok(second>=0 && await pin.isVisible());
  await k.down('e');await step(19);await k.up('e');
  s=await step(43,'dash-slide');
  assert.ok(s.cover.skid && s.crouch>.7 && s.speed>1);
  s=await step(50,'dash-tuck');
  assert.ok(s.cover.active===second && s.cover.low && s.crouch>.95 && !s.cover.dashing);
  await k.down('e');await step(27);await k.up('e');
  assert.ok((await step(10)).cover.dashing);
  await k.press('e');s=await step(4,'dash-cancel');
  assert.ok(s.cover.active<0 && !s.cover.dashing);
  await k.press('Backspace');await step(6);
  await k.down('d');await step(65);await k.up('d');await k.press('e');
  s=await step(110,'dash-tall');
  assert.ok(s.cover.target>=0 && !s.cover.low && await pin.isVisible());
  await k.down('e');s=await step(105,'dash-rail');
  assert.ok(s.cover.dashing && s.z<0);
  s=await step(90,'dash-end');await k.up('e');
  assert.ok(s.cover.active>=0 && s.cover.low && !s.cover.dashing && !s.cover.hold);
  await k.press('e');assert.equal((await step(4)).cover.active,-1);
  await p.close();console.log('PASS destination, two-way dash, low slide, cancel, tall start and held button on arrival');
}
async function gamepad(){
  const {p,pad,step}=await open('pad');
  await pad(6);
  assert.equal((await step(22,'pad')).equipment.target,targets.length);
  await pad(6,7);
  assert.equal((await step(5)).duel.enemyHP,74);
  await pad();await step(4);await pad(8);
  const s=await step(4);
  assert.ok(s.gamepad && !s.duel.live && s.duel.enemyHP===100);
  await pad();await step(3);await pad(1);await step(4);await pad();
  assert.ok((await step(110,'pad-cover')).crouch>.95);
  assert.ok(await p.locator('#blind-sight').isVisible());
  await pad(7);await step(3);await pad();
  const tucked=await step(13,'pad-blind');
  assert.ok(tucked.cover.blind && tucked.equipment.shots===1 && tucked.crouch>.95);
  await pad(2);
  const reloading=await step(5,'pad-reload');
  assert.ok(reloading.cover.active>=0 && reloading.equipment.reload>0);
  await pad();await step(65);
  await pad(6);assert.ok((await step(30)).cover.ready);
  await pad();await step(27);await pad(1);
  assert.ok((await step(26,'pad-dash')).cover.dashing);
  await pad();await step(5);await pad(1);await step(3);await pad();
  assert.equal((await step(4)).cover.active,-1);
  await pad(8);await step(5);await pad();await step(4);
  await pad(1);await step(4);await pad();await step(110);
  await pad(1);await step(4);await pad();
  assert.equal((await step(4)).cover.active,-1);
  await pad(8);await step(5);await pad();await step(3);
  await pad(1);await step(4);await pad();
  const edge=await step(118);
  await p.evaluate(()=>window.moveStick(0,-1));
  assert.equal((await step(46,'pad-turn')).cover.turn,1);
  assert.equal((await step(115)).cover.active,edge.cover.corner);
  await p.evaluate(()=>window.moveStick(0,0));
  for(const hold of [false,true]){
    await pad(8);await step(4);await pad();await step(3);
    await p.evaluate(()=>window.moveStick(0,-1));
    await pad(10);await step(2);await pad();
    assert.ok((await step(37)).speed>5);
    await pad(11);await step(2);
    if(!hold)await pad();
    const pose=await step(30,hold?'pad-running-slide':'pad-tap-slide');
    assert.ok(pose.slide>.9);
    await pad();await p.evaluate(()=>window.moveStick(0,0));
  }
  await p.close();console.log('PASS standard gamepad aim, fire, reload in cover, side turn, tap and hold both slide at speed');
}
async function touch(){
  const {p,step,layout,press}=await open('touch');
  for(const size of [[844,390],[768,1024],[375,812]])await layout(...size);
  await press('#weapon-4');await step(37);await layout(375,812);
  await press('#lock');
  assert.equal((await step(18,'touch')).equipment.target,targets.length);
  await press('#fire');
  assert.equal((await step(135,'touch-won')).duel.result,1);
  await press('#duel .result button');
  assert.equal((await step(4)).duel.live,false);
  await press('#interact');
  assert.ok((await step(112,'touch-cover')).crouch>.95);
  await press('#lock');
  assert.ok((await step(33,'touch-peek')).cover.ready);
  assert.ok(!await p.locator('#blind-sight').isVisible() && await p.locator('#reticle').isVisible());
  await press('#fire');assert.equal((await step(4)).equipment.shots,1);
  await press('#lock');await step(28);await press('#interact');
  assert.equal((await step(4)).cover.active,-1);
  await p.keyboard.press('Backspace');await step(5);await press('#interact');
  await step(120,'dash-phone');
  assert.ok(await p.locator('#blind-sight').isVisible());
  await p.touchscreen.tap(188,375);
  assert.equal((await step(20)).equipment.shots,0,'a tap in the camera view must not shoot');
  await press('#fire');
  const tucked=await step(16,'touch-blind');
  assert.ok(tucked.cover.blind && tucked.equipment.shots===1 && tucked.crouch>.95);
  await step(33);
  const b=await p.locator('#interact').boundingBox();
  const touch=await p.context().newCDPSession(p);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
  assert.ok((await step(22,'touch-dash')).cover.dashing);
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await step(3);await press('#interact');
  assert.equal((await step(4)).cover.active,-1);
  await p.keyboard.press('Backspace');await step(5);await press('#interact');
  const edge=await step(120,'phone-edge');
  await press('#turn-corner');
  assert.equal((await step(52,'phone-turn')).cover.turn,1);
  assert.equal((await step(66,'phone-arrival')).cover.active,edge.cover.corner);
  const stick=await p.locator('#stick').boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width/2,y:stick.y+8}]});
  await step(5);
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal((await step(116)).cover.active,edge.cover.active);
  await p.close();console.log('PASS phone and tablet layout, touch aim, launch, rematch, cover, held dash, tap and stick turns');
}
try{
  for(const f of [keyboard,gamepad,touch,cover,blind,corners,dash,camera,squad,practice])if(process.argv.length===2 || process.argv.includes(f.name))await f();
  assert.deepEqual(errors,[]);
}finally{await browser.close();}

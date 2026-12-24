import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {HANG,WALL} from '../src/walking/traversal.js';
import {CLIMB_ONTO,VAULT_END,WINDOW_VAULT} from '../src/walking/vault.js';
const base=process.env.SANDBOX_URL||'http://127.0.0.1:5190/';
const out='artifacts/city';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1360,height:830}});
// Keep a connected controller from steering during keyboard and mouse routes.
await page.addInitScript(()=>Object.defineProperty(navigator,'getGamepads',{value:()=>[]}));
const keys=page.keyboard,errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__walking.sample());
const until=f=>page.waitForFunction(f,null,{timeout:14000});
const snap=async name=>{
  await page.screenshot({path:out+'/'+name+'.jpg',quality:90});
  const w=await state();
  console.log(name,w.x.toFixed(1),w.z.toFixed(1),w.groundY.toFixed(2),'boom',w.cameraDistance.toFixed(2),w.cars?.stage??'',w.squad?.hp??'');
};
const start=async id=>{
  await page.goto(base+'?start='+id);
  await until(()=>window.__walking);
  await page.waitForTimeout(600);
};
const reset=async()=>{
  await keys.press('Backspace');
  await page.waitForTimeout(200);
};
async function clickToLook(x,y){
  await page.mouse.click(x,y);
  await until(()=>document.pointerLockElement===document.querySelector('#studio'));
  await page.waitForTimeout(150);
  assert.equal((await state()).equipment.shots,0,'Free look must not fire on entry');
}
const only=process.argv.slice(2);
const check=name=>!only.length||only.includes(name);
try{
  if(check('hatch')){
    await start('world&spawn=hatch');
    await snap('hatch-start');
    await keys.press('Space');
    await until(()=>window.__walking.sample().y>1.3);
    await snap('hatch-rise');
    await until(()=>{const s=window.__walking.sample();return s.vaultTop>4 && s.vaultTime>.07;});
    await snap('hatch-grip');
    await until(()=>{const s=window.__walking.sample();return s.groundY===4.19 && !s.y && s.speed<.01;});
    await snap('hatch-top');
    await keys.down('s');
    await until(()=>window.__walking.sample().z>-10.1);
    await keys.up('s');
    await until(()=>{const s=window.__walking.sample();return !s.groundY && !s.y && !s.impact;});
    await snap('hatch-drop');
    await reset();
    await page.mouse.move(680,415);await page.mouse.down();
    await page.mouse.move(484,415,{steps:10});await page.mouse.up();
    await until(()=>Math.sin(window.__walking.sample().viewAngle)>.998);
    await keys.down('w');await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.vaultTop>4 && s.vaultTime<.5;});
    await keys.up('w');
    await snap('hatch-side');
    await until(()=>{const s=window.__walking.sample();return s.x<12.5 && s.groundY===4.19 && !s.y;});
    await snap('hatch-side-top');
    // Follow a customer into the same shop from the street. Keep moving
    // into the jump to exercise the rim sweep during takeoff.
    await start('crowd');
    await until(()=>window.__walking.sample().doors[3]>.92);
    await keys.down('w');
    await until(()=>window.__walking.sample().z< -6);
    await snap('hatch-enter');
    await until(()=>window.__walking.sample().z< -8.6);
    await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.vaultTop>4 && s.vaultTime<.5;});
    await keys.up('w');
    await until(()=>{const s=window.__walking.sample();return s.z< -10.6 && s.groundY===4.19 && !s.y;});
    await snap('hatch-arrival');
  }
  if(check('shop-roofs')){
    await start('world&spawn=shops');
    await snap('shop-approach');
    await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.groundY===1.38 && !s.y && s.speed<.01;});
    await snap('shop-car');
    await keys.down('w');await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.vaultTop>4 && s.vaultTime>.12;});
    await keys.up('w');
    await snap('shop-pull');
    await until(()=>{const s=window.__walking.sample();return s.groundY===4.19 && !s.y && s.speed<.01;});
    await snap('shop-top');
    await page.mouse.move(680,415);await page.mouse.down();
    await page.mouse.move(484,437,{steps:10});await page.mouse.up();
    await until(()=>Math.sin(window.__walking.sample().viewAngle)>.998);
    await keys.down('w');
    await until(()=>window.__walking.sample().x<10.8);
    await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.groundY>4.88 && !s.y && s.x<6.4;});
    await keys.up('w');await snap('market-top');
    assert.equal((await state()).equipment.shots,0);
  }
  if(check('climbs')){
    const mount=async(name,height)=>{
      await keys.press('Space');
      await page.waitForFunction(kind=>{
        const s=window.__walking.sample();
        return s.vaultOnto===kind && s.vaultTime>.15 && s.vaultTime<.65;
      },CLIMB_ONTO,{timeout:4500});
      await keys.up('w');
      await keys.up('Shift');
      await snap(name+'-pull');
      await page.waitForFunction(end=>{
        const s=window.__walking.sample();
        return !s.y && s.vaultTime===end && s.speed<.01;
      },VAULT_END,{timeout:4000});
      assert.ok(Math.abs((await state()).groundY-height)<.01);
      await snap(name+'-top');
    };
    // From the default start turn around and sprint up to the blue block.
    await start('heights');
    await page.mouse.move(680,415);
    await keys.press('l');
    await until(()=>!!document.pointerLockElement);
    await page.mouse.move(1073,415,{steps:12});
    await until(()=>Math.cos(window.__walking.sample().viewAngle)<-.999);
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z>20.4);
    await mount('blue-block',1.26);
    await keys.press('Escape');
    // Wait for a complete stop against the riser before a single tap.
    await start('heights&climb=stairs');
    await keys.down('w');
    await until(()=>{const s=window.__walking.sample();return s.climbReady && s.speed<.01});
    await snap('stair-contact');
    await mount('side-entry',1.26);
    await reset();
    await start('heights&climb=blocks&gear=1');
    await keys.down('w');
    await until(()=>{const s=window.__walking.sample();return s.climbReady && s.speed<.01});
    await keys.up('w');
    await mount('armed-block',1.26);
    assert.equal((await state()).equipment.shots,0);
  }
  if(check('trampolines')){
    for (const id of [1,2]) {
      await start('trampolines&pad='+id);
      const launch=await state();
      assert.equal(launch.profile,'shooter');
      await snap('trampoline-'+id);
      await page.mouse.move(680,415);
      await keys.press('l');
      await until(()=>!!document.pointerLockElement);
      if(id===2)await keys.down('Shift');
      await keys.down('w');
      await until(()=>{const s=window.__walking.sample();return s.launchPad && s.verticalVelocity>10;});
      if(id===1)await page.mouse.move(656,415,{steps:4});
      const apex=await (await page.waitForFunction(()=>{
        const s=window.__walking.sample();
        return s.launchPad && s.y+s.groundY>8.7 && Math.abs(s.verticalVelocity)<1.2 && s;
      },null,{timeout:6000})).jsonValue();
      assert.equal(apex.launchPad,id);
      assert.ok(Math.abs(apex.y+apex.groundY-apex.jumpOriginY-(id===1?10.8:9))<.1);
      assert.ok(!apex.action && !apex.equipment.shots);
      await snap('trampoline-'+id+'-peak');
      await until(()=>{const s=window.__walking.sample();return !s.launchPad && !s.y && Math.abs(s.groundY-7.2)<.01;});
      await keys.up('w');
      if(id===2)await keys.up('Shift');
      await keys.press('Escape');
      await until(()=>window.__walking.sample().speed<.01);
      if(id===1)assert.ok((await state()).x>launch.x+.35,'steer during the bounce');
      await snap('trampoline-'+id+'-land');
      await reset();
      assert.ok(Math.abs((await state()).z-launch.z)<.01);
    }
  }
  if(check('narrow')){
    // The stair core separates the side windows. Turn with the mouse
    // inside each gallery, and outside the rear window on the long run.
    for(const [id,dir,route] of [
      ['side',-1,['east','east-return']],
      ['side-left',1,['west','west-return']],
      ['narrow',-1,['front','rear','rear-return','front-return']]
    ]){
      await start('heights&window='+id);
      const side=id!=='narrow';
      const axis=side?'x':'z';
      for(const [i,name] of route.entries()){
        if(i===route.length/2){
          await page.mouse.move(450,410);await page.mouse.down();
          await page.mouse.move(843,410,{steps:16});await page.mouse.up();
          await page.waitForFunction(({side,dir})=>{
            const yaw=window.__walking.sample().viewAngle;
            return (side?Math.sin(yaw):Math.cos(yaw))*dir>.999;
          },{side,dir});
        }
        if(i || !side){
          await keys.down('w');
          await until(()=>{const s=window.__walking.sample();return s.climbReady && s.speed<.01});
          await keys.up('w');
          await page.waitForTimeout(150);
        }
        const before=await state();
        assert.ok(before.climbReady && before.speed<.01,name+' must be climbable at rest');
        if(i===0)await snap('sill-'+name);
        await keys.press('Space');
        await page.waitForFunction(style=>{
          const s=window.__walking.sample();
          return s.vaultStyle===style && s.vaultTime>.23 && s.vaultTime<.75;
        },WINDOW_VAULT,{timeout:4000});
        await snap('through-'+name);
        await page.waitForFunction(end=>{
          const s=window.__walking.sample();
          return s.vaultTime===end && !s.y && s.speed<.01;
        },VAULT_END,{timeout:4000});
        const after=await state();
        const direction=i<route.length/2?dir:-dir;
        assert.ok((after[axis]-before[axis])*direction>1.7 && !after.groundY,name+' must land beyond the sill');
        if(i===0)await snap('landed-'+name);
      }
    }
  }
  if(check('windows')){
    const cross=async name=>{
      await page.waitForFunction(style=>{
        const s=window.__walking.sample();
        return s.vaultStyle===style && s.vaultTime>.32 && s.vaultTime<.79;
      },WINDOW_VAULT,{timeout:9000});
      await snap(name);
      await until(()=>window.__walking.sample().vaultTime===.96);
      assert.ok((await state()).speed>5.25,'Sprint should carry through the window');
    };
    await start('heights&window=1');
    await snap('window-runway');
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z< -1.55);
    await keys.press('Space');
    await cross('window-entry');
    await until(()=>window.__walking.sample().z< -26.65);
    await keys.press('Space');
    await cross('window-exit');
    await until(()=>window.__walking.sample().z< -33);
    await keys.up('w');await keys.up('Shift');
    await until(()=>window.__walking.sample().speed<.01);
    await snap('window-outside');
    await page.click('#keys');await page.click('#auto-hurdle');
    await page.mouse.move(450,410);await page.mouse.down();
    await page.mouse.move(843,410,{steps:16});await page.mouse.up();
    await until(()=>Math.cos(window.__walking.sample().viewAngle)<-.999);
    await keys.down('Shift');await keys.down('w');
    await cross('window-return');
    await cross('window-street');
    await until(()=>window.__walking.sample().z>0);
    await keys.up('w');await keys.up('Shift');
    // Turn down the first side opening and jump into the alley.
    await reset();
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z< -9.65);
    await keys.up('w');await keys.up('Shift');
    await until(()=>window.__walking.sample().speed<.01);
    await page.mouse.move(450,410);await page.mouse.down();
    await page.mouse.move(646,410,{steps:12});await page.mouse.up();
    await until(()=>window.__walking.sample().viewAngle< -1.54);
    await keys.down('w');await keys.press('Space');
    await page.waitForFunction(style=>{
      const s=window.__walking.sample();
      return s.vaultStyle===style && s.vaultTime>.3 && s.vaultTime<.8;
    },WINDOW_VAULT,{timeout:7000});
    await snap('window-side');
    await until(()=>window.__walking.sample().x> -8.6);
    await keys.up('w');
    await snap('window-alley');
    await start('heights&window=narrow&autoHurdle=1');
    await snap('window-narrow');
    await keys.down('Shift');await keys.down('w');
    await cross('narrow-entry');
    await until(()=>window.__walking.sample().z< -22);
    await cross('narrow-exit');
    await keys.up('w');await keys.up('Shift');
    assert.ok((await state()).z< -30);
  }
  if(check('transfers')){
    await start('heights');
    await keys.down('w');
    await until(()=>window.__walking.sample().z< -9.86);
    await keys.up('w');
    await until(()=>window.__walking.sample().speed<.01);
    await page.mouse.move(680,415);
    await keys.press('l');
    await until(()=>!!document.pointerLockElement);
    await page.mouse.move(876,427,{steps:8});
    await until(()=>window.__walking.sample().viewAngle< -1.54);
    await keys.down('w');
    await until(()=>window.__walking.sample().x> -15.01);
    await snap('stair-side');
    await keys.down('Space');
    await until(()=>{const s=window.__walking.sample();return s.vaultOnto && s.vaultTime>.2 && s.vaultTime<.72});
    await snap('gallery-pull');
    await until(()=>window.__walking.sample().groundY>3.59);
    await keys.up('Space');await keys.up('w');
    await until(()=>window.__walking.sample().speed<.01);
    await snap('gallery-top');
    await keys.press('Escape');
    for(const [route,name,profile] of [
      ['1','balcony-jump','shooter'],
      ['wall','balcony-close','shooter'],
      ['wall&profile=adventure','adventure-wall','adventure']
    ]){
      await start('heights&balcony='+route);
      const adventure=profile==='adventure';
      assert.equal((await state()).profile,profile);
      assert.equal(await page.locator('#lower').isVisible(),adventure);
      assert.equal((await page.locator('#lesson').innerText()).includes('Wall run'),adventure);
      assert.equal((await page.locator('#studio').getAttribute('aria-label')).includes('shimmy'),adventure);
      await snap(name+'-start');
      await keys.down('w');await keys.down('Space');
      await until(()=>window.__walking.sample().x< -15.55);
      const mid=await state();
      assert.equal(mid.action,adventure?WALL:0);
      assert.ok(mid.y+mid.groundY>3.8);
      await snap(name);
      await until(()=>{const s=window.__walking.sample();return s.x< -17.6 && s.groundY>3.59 && !s.y;});
      await keys.up('Space');await keys.up('w');
      await until(()=>window.__walking.sample().speed<.01);
      await snap(name+'-land');
      assert.ok(Math.abs((await state()).groundY-3.6)<.01);
    }
  }
  if(check('grips')){
    await start('heights&balcony=1&profile=adventure');
    await keys.down('Alt');await keys.down('w');
    await until(()=>window.__walking.sample().x< -13.8);
    await keys.up('w');await keys.up('Alt');
    await until(()=>window.__walking.sample().speed<.01);
    await keys.press('f');
    await page.waitForFunction(hang=>window.__walking.sample().action===hang,HANG,{timeout:7000});
    await snap('balcony-hang');
    // Lowering turns the camera to face the grip. Jump back across the gap.
    await keys.down('s');await keys.press('Space');
    await page.waitForFunction(hang=>{
      const s=window.__walking.sample();return s.action===hang && s.x< -16;
    },HANG,{timeout:7000});
    await keys.up('s');await snap('balcony-catch');
    await keys.down('w');await keys.press('Space');
    await until(()=>{const s=window.__walking.sample();return s.x< -18 && s.groundY>3.59 && !s.y;});
    await keys.up('w');
    await snap('balcony-climb');
    await reset();
    await until(()=>window.__walking.sample().x> -13);
    assert.equal((await state()).groundY,3.6);
  }
  if(check('roof')){
    await start('heights&roof=1');
    await keys.down('w');
    await until(()=>{const s=window.__walking.sample();return s.z< -28.6 && !s.speed;});
    await snap('roof-stop');
    await keys.press('Space');
    await until(()=>window.__walking.sample().z< -29.06);
    const cross=await state();
    assert.ok(cross.groundY+cross.y>7.75);
    await snap('roof-clear');
    await until(()=>{const s=window.__walking.sample();return !s.groundY && !s.y;});
    await keys.up('w');
    assert.ok((await state()).z< -29.7);
    await snap('roof-land');
    // Turn toward the side parapet. A jump in place should stay on the roof.
    await reset();
    await page.mouse.move(480,420);await page.mouse.down();
    await page.mouse.move(676,420,{steps:12});await page.mouse.up();
    await until(()=>window.__walking.sample().viewAngle< -1.54);
    await keys.down('w');await until(()=>window.__walking.sample().x> -10.59);
    await keys.up('w');await until(()=>!window.__walking.sample().speed);
    await keys.press('Space');
    await until(()=>window.__walking.sample().y>.35);
    await until(()=>!window.__walking.sample().y);
    const back=await state();
    assert.ok(Math.abs(back.groundY-7.2)<.01 && back.x< -10.4);
    await snap('roof-side');
  }
  if(check('heights')){
    await start('heights');
    await snap('stairs');
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z< -10);
    await snap('flight');
    await until(()=>window.__walking.sample().z< -15);
    await keys.up('w');await keys.up('Shift');
    await until(()=>window.__walking.sample().speed<.01);
    await snap('landing');
    await keys.down('d');await until(()=>window.__walking.sample().x> -12.9);await keys.up('d');
    await until(()=>window.__walking.sample().speed<.01);
    await snap('gallery');
    await keys.down('s');await until(()=>window.__walking.sample().z> -3.6);await keys.up('s');
    await until(()=>window.__walking.sample().speed<.01);
    assert.ok(Math.abs((await state()).groundY-3.6)<.01);
    await snap('balcony');
    await reset();
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z< -26.1);
    await keys.up('w');await keys.up('Shift');
    await until(()=>window.__walking.sample().speed<.01);
    assert.ok(Math.abs((await state()).groundY-7.2)<.01);
    await page.mouse.move(410,425);await page.mouse.down();
    await page.mouse.move(803,525,{steps:15});await page.mouse.up();
    await page.waitForTimeout(450);
    await snap('roof');
    await keys.down('w');await until(()=>window.__walking.sample().groundY<.1);await keys.up('w');
    await snap('descent');
    await start('heights&window=1');
    await keys.down('w');await until(()=>window.__walking.sample().z< -3.34);
    await keys.press('Space');await until(()=>{const t=window.__walking.sample().vaultTime;return t>.32 && t<.65;});
    await snap('window');
    await until(()=>window.__walking.sample().z< -6.5);await keys.up('w');
    await snap('windows-in');
  }
  if(check('market')){
    await start('market');
    await page.mouse.move(679,410);await page.mouse.down({button:'right'});
    await until(()=>window.__walking.sample().equipment.focus>.99);
    await page.mouse.click(679,410);await until(()=>window.__walking.sample().equipment.shots>0);
    const shot=await state();
    assert.ok(shot.equipment.shotZ> -4.3 && shot.equipment.shotZ< -3.9);
    assert.ok(shot.squad.rivals.every(a=>a.hp===100));
    await page.mouse.up({button:'right'});await snap('blocked');
    await until(()=>window.__walking.sample().doors[0]>.88);
    await snap('pursuit');
    await until(()=>window.__walking.sample().squad.rivals.some(a=>a.cover>=0));
    await snap('enemy-cover');
    await reset();
    await keys.down('w');await until(()=>window.__walking.sample().z< -2.8);
    await keys.press('e');await until(()=>window.__walking.sample().z< -6.1);await keys.up('w');
    await snap('shop');
    await keys.press('e');await until(()=>window.__walking.sample().cover.active>=0);
    await page.waitForTimeout(950);await snap('counter');
    await page.mouse.down({button:'right'});await until(()=>window.__walking.sample().cover.ready);
    await page.mouse.click(679,410);await page.mouse.up({button:'right'});
    await snap('peek');
  }
  if(check('escape')){
    await start('market');
    await keys.down('Shift');await keys.down('w');
    for(const [distance,index] of [[-2.75,0],[-11,2],[-23.35,1]]){
      await page.waitForFunction(z=>window.__walking.sample().z<z,distance);
      // The squad can beat us to a door. Leave it open in that case.
      const w=await state();
      if(!w.doors[index])await keys.press('e');
      await snap('crossing-'+index);
    }
    await until(()=>window.__walking.sample().squad.escaped);
    await keys.up('w');await keys.up('Shift');
    await page.waitForTimeout(400);await snap('escape');
    assert.equal((await state()).squad.result,1);
  }
  if(check('crowd')){
    await start('crowd');
    await until(()=>window.__walking.sample().doors[3]>.92);
    await snap('customer');
    await until(()=>window.__walking.sample().people.z[0]< -5);
    await clickToLook(653,394);
    await page.mouse.click(653,394);
    await until(()=>window.__walking.sample().people.panic.some(v=>v>0));
    await page.waitForTimeout(320);await snap('flee');
    await reset();assert.ok((await state()).people.panic.every(v=>!v));
  }
  if(check('traffic')){
    await start('traffic');
    await snap('traffic');
    await until(()=>window.__walking.sample().traffic.stops.includes(1));
    await keys.press('e');await until(()=>window.__walking.sample().cars.stage==='drive');
    await snap('driver');
    await clickToLook(680,415);
    await page.mouse.move(510,415,{steps:6});
    await until(()=>{
      const w=window.__walking.sample();
      return Math.sin(w.viewAngle-w.cars.yaw[0])>.94;
    });
    await snap('driver-look');
    await page.mouse.move(680,415,{steps:6});
    await until(()=>{
      const w=window.__walking.sample();
      return Math.cos(w.viewAngle-w.cars.yaw[0])>.99;
    });
    await keys.down('w');await until(()=>window.__walking.sample().cars.speed>7);
    await keys.down('d');await until(()=>window.__walking.sample().cars.yaw[0]< -1.98);
    await keys.up('d');await keys.up('w');await keys.down('Space');
    await until(()=>Math.abs(window.__walking.sample().cars.speed)<.02);
    await keys.up('Space');await snap('braked');
    await keys.press('e');await until(()=>window.__walking.sample().cars.stage==='foot');
    await snap('exit');assert.ok((await state()).traffic.travel[1]>5);
    await keys.press('l');await until(()=>!document.pointerLockElement);
    await reset();assert.ok(Math.abs((await state()).cars.x[0]-8.7)<.001);
  }
  if(check('block')){
    await start('block');
    await snap('block');
    await clickToLook(680,415);
    await page.mouse.move(805,460,{steps:6});
    await until(()=>window.__walking.sample().viewAngle<-.94);
    const look=await state();
    assert.ok(Math.abs(look.viewAngle+1)<.07 && look.viewPitch>.16 && !look.squad.live);
    await snap('free-look');
    await page.mouse.move(680,415,{steps:6});
    await until(()=>Math.abs(window.__walking.sample().viewAngle)<.01);
    await keys.down('Shift');await keys.down('w');
    await until(()=>window.__walking.sample().z< -2.6);
    await keys.press('e');await until(()=>window.__walking.sample().z< -6);
    await keys.up('w');await keys.up('Shift');await snap('block-enter');
    await until(()=>window.__walking.sample().squad.live);
    await page.mouse.click(680,415);
    await until(()=>window.__walking.sample().people.panic.some(v=>v>0));
    await snap('block-combat');
    await keys.press('Escape');
    await until(()=>!document.pointerLockElement);
    await reset();
    const w=await state();
    assert.ok(!w.squad.live && w.squad.hp===100 && !w.doors[0] && w.traffic.tick<45);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS City routes',only.join(' ')||'all');
}catch(e){
  console.log(errors);
  const s=await state();console.log(s.x,s.z,s.groundY,s.y,s.doors,s.cover,s.squad,s.cars?.stage);
  await snap('failure');throw e;
}finally{await browser.close();}

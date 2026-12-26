import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlock, level, towerX, windowX, narrowWindowX } from '../src/walking/block.js';
import { stepDoors } from '../src/shops.js';
import { createWalker, RUN_SPEED, STEP, stepWalker } from '../src/walking/controller.js';
import { createEquipment, obstruction } from '../src/walking/equipment.js';
import { createSquad, stepSquad } from '../src/walking/squad.js';
import { createPedestrians, resetPedestrians, startle, stepPedestrians } from '../src/walking/pedestrians.js';
import { createCarPractice } from '../src/walking/carPractice.js';
import { go, planTraffic, roads, townCars } from '../src/walking/traffic.js';
import { insidePart, RADIUS, STANDING_HEIGHT } from '../src/walking/course.js';
import { faceAt, groundAt } from '../src/walking/ground.js';
import { HANG, LEDGE_JUMP, WALL } from '../src/walking/traversal.js';
import { CLIMB_ONTO, VAULT_END, WINDOW_VAULT } from '../src/walking/vault.js';

test('both trampolines launch a jog or sprint over the parapet onto the roof without a jump press',()=>{
  const b=createBlock();
  assert.equal(b.surfaces.pads.length,2);
  for(const [i,p] of b.surfaces.pads.entries())for(const pace of ['jog','run']){
    const w=Object.assign(createWalker(0),{x:p.x,z:p.back-4,forwardMantle:1,combatMoves:1,cameraSprint:1});
    let peak=0,flights=0;
    for(let k=0;k<290;k++){
      const pad=w.launchPad;
      stepWalker(w,0,1,STEP,pace,false,0,false,b.parts,b.surfaces,false,false,false,pace==='jog'?'combat':'sprint');
      if(!pad && w.launchPad)flights++;
      if(w.launchPad && w.y){
        assert.equal(w.launchPad,i+1);
        assert.ok(w.speed>=(pace==='jog'?2.7:RUN_SPEED-.01),'lost speed against the rear wall');
        peak=Math.max(peak,w.y+w.groundY);
      }
      assert.equal(w.action,0);
      if(pad && !w.launchPad)break;
    }
    assert.equal(flights,1);
    assert.ok(Math.abs(peak-p.frontY-(i===0?3:2.5)*level)<.002);
    assert.equal(w.groundY,2*level);
    assert.equal(w.y,0);
    assert.equal(w.impact,0);
    assert.ok(w.z>b.house.back);
  }
});

test('landing on a trampoline absorbs the fall, repeats at the same height and allows steering off',()=>{
  const b=createBlock(),p=b.surfaces.pads[0];
  const w=Object.assign(createWalker(0),{x:p.x,z:(p.back+p.front)/2,y:6,verticalVelocity:-7,gravity:12,combatMoves:1});
  let peak=0,contacts=0;
  for(let k=0;k<540;k++){
    const old=w.y;
    stepWalker(w,contacts===3?1:0,0,STEP,'jog',false,0,false,b.parts,b.surfaces,false,false,true,'combat');
    if(old && !w.y){
      if(!w.launchPad)break;
      if(contacts)assert.ok(Math.abs(peak-p.frontY-p.rise)<.002);
      assert.equal(w.impact,0);
      contacts++;
      peak=0;
    }
    peak=Math.max(peak,w.groundY+w.y);
  }
  assert.equal(contacts,3);
  assert.ok(w.x>p.x+3 && !w.y && !w.groundY && !w.launchPad && !w.impact);
});

test('trampolines require Shooter foot contact, respect overhead solids and leave the window lanes clear',()=>{
  const b=createBlock(),p=b.surfaces.pads[0];
  assert.equal(createBlock('adventure').surfaces.pads.length,0);
  for(const x of [p.x+p.w/2+.01,windowX,narrowWindowX,towerX,p.x]){
    const w=Object.assign(createWalker(0,{profile:x===p.x?'adventure':'shooter'}),{x,z:p.back-1});
    for(let i=0;i<80;i++){
      stepWalker(w,0,1,STEP,'run',false,0,false,b.parts,b.surfaces);
      assert.equal(w.launchPad,0);
    }
  }
  const w=Object.assign(createWalker(0),{x:p.x,z:(p.back+p.front)/2,forwardMantle:1,combatMoves:1});
  const ceiling={kind:'wall',x:w.x,z:w.z,w:4,d:4,y:4,h:.3};
  b.parts.push(ceiling);
  let high=0;
  for(let i=0;i<90;i++){
    stepWalker(w,0,0,STEP,'jog',false,0,false,b.parts,b.surfaces);
    high=Math.max(high,w.groundY+w.y+STANDING_HEIGHT);
  }
  assert.equal(high,ceiling.y);
});

test('the stairwell joins both galleries, roof and ground without stepping onto the overhead slabs',()=>{
  const b=createBlock();
  const w=Object.assign(createWalker(Math.PI),{x:towerX,forwardMantle:1,cameraSprint:1});
  const step=(dx,dz,pace='jog')=>
    stepWalker(w,dx,dz,STEP,pace,false,Math.PI,false,b.parts,b.surfaces,false,false,false,'adventure');
  for(let i=0;i<174;i++)step(0,-1,'run');
  for(let i=0;i<55;i++)step(0,0);
  assert.equal(w.groundY,level);
  for(let i=0;i<86;i++)step(1,0);
  for(let i=0;i<360;i++)step(0,1);
  assert.equal(w.groundY,level);
  assert.ok(w.z> -4 && w.z< -2);
  // Repeat the full flight in both directions at sprint speed.
  Object.assign(w,createWalker(Math.PI),{x:towerX,forwardMantle:1,cameraSprint:1});
  for(let i=0;i<330;i++)step(0,-1,'run');
  assert.equal(w.groundY,level*2);
  for(let i=0;i<390;i++)step(0,1,'run');
  assert.equal(w.groundY,0);
  assert.ok(w.z> -4);
  assert.equal(obstruction(windowX,1,-8,0,1,0,10,b.parts,b.surfaces),level-.18-1);
});

test('the four parapets stop a run, then allow a directed jump from contact or at speed',()=>{
  const b=createBlock(),roof=level*2;
  assert.equal(b.house.parapets.length,4);
  for(const wall of b.house.parapets){
    const dx=Math.sign(wall.x-towerX),dz=dx?0:Math.sign(wall.z+16);
    const yaw=Math.atan2(dx,dz);
    const x=wall.x-dx*wall.w/2,z=wall.z-dz*wall.d/2;
    // A short jump landing on the lip must have support on the next tick too.
    const landing=Object.assign(createWalker(yaw),{x:wall.x,z:wall.z,y:.8,groundY:roof,
      verticalVelocity:-1.8,forwardMantle:1,combatMoves:1});
    for(let i=0;i<60;i++){
      stepWalker(landing,0,0,STEP,'jog',false,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
      assert.ok(landing.groundY+landing.y>=wall.y+wall.h);
    }
    assert.equal(landing.groundY,wall.y+wall.h);
    for(const pace of ['jog','run'])for(const fromStop of [true,false]){
      const w=Object.assign(createWalker(yaw),{x:x-dx*2.5,z:z-dz*2.5,groundY:roof,
        cameraSprint:1,forwardMantle:1,combatMoves:1});
      const gap=()=>(x-w.x)*dx+(z-w.z)*dz;
      // A full sprint from the right edge reaches the market roof.
      // Continue across its entire width before dropping to the street.
      const marketJump=dx===1 && pace==='run' && !fromStop;
      const marketTop=b.market.ceiling.y+b.market.ceiling.h;
      let jumped=false,crossed=false,marketSteps=0;
      for(let i=0;i<(marketJump?360:245);i++){
        const jump=!jumped && (fromStop?i===90:gap()<1.25);
        if(jump && fromStop)assert.ok(Math.abs(gap()-RADIUS)<1e-6 && !w.speed);
        jumped ||= jump;
        stepWalker(w,dx,dz,STEP,pace,jump,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
        const feet=w.y+w.groundY;
        if (!w.y && w.groundY===marketTop && insidePart(b.market.ceiling,w.x,w.z)) marketSteps++;
        if(!jumped)assert.ok(gap()>=RADIUS-.001 && feet===roof);
        if(insidePart(wall,w.x,w.z)){
          assert.ok(feet>=wall.y+wall.h,'runner entered the parapet');
          crossed=true;
        }
        if(feet<roof-.05)assert.ok(crossed && gap()< -Math.min(wall.w,wall.d),'fell before clearing the outside edge');
        if(crossed && !feet)break;
      }
      if(marketJump)assert.ok(marketSteps>100 && w.x>b.market.w/2,'run across the market roof');
      assert.ok(crossed && w.groundY+w.y===0,'land on the street');
    }
  }
});

test('a vertical jump, late forward input or cancelled push cannot walk through the roof edge',()=>{
  const b=createBlock(),roof=level*2;
  for(const cancel of [false,true]){
    const w=Object.assign(createWalker(Math.PI),{x:towerX,z:b.house.back+RADIUS,groundY:roof,
      cameraSprint:1,forwardMantle:1,combatMoves:1});
    for(let tick=0;tick<150;tick++){
      const dz=cancel?(tick<9?-1:tick<45?1:0):tick>31?-1:0;
      stepWalker(w,0,dz,STEP,'jog',tick===0,Math.PI,false,b.parts,b.surfaces,false,false,false,'adventure');
      assert.ok(w.z>b.house.back && w.groundY+w.y>=roof-.001);
    }
    assert.equal(w.groundY,roof);
  }
});

function crossHouse(b,x,z,dir,press,
                    target,balcony=false,pace='jog',profile='shooter') {
  const yaw=dir*Math.PI/2;
  const w=Object.assign(createWalker(yaw,{profile}),{x:towerX+x,z,cameraSprint:1,forwardMantle:1,combatMoves:1,
    groundY:balcony?level:groundAt(towerX+x,z,b.surfaces,true)});
  let wall=false,climb=false,arrived=false;
  for(let i=0;i<125;i++){
    stepWalker(w,dir,0,STEP,pace,i===press,yaw,false,b.parts,b.surfaces,false,false,i>=press && press>=0,'adventure');
    wall ||= w.action===WALL;
    climb ||= w.vaultTime<VAULT_END && w.vaultOnto===CLIMB_ONTO;
    if (dir*(w.x-towerX)>1.54 && !w.y && w.vaultTime===VAULT_END && Math.abs(w.groundY-target)<.01){
      arrived=true;
      break;
    }
  }
  return {wall,climb,arrived,w};
}

test('a single jump climbs onto either side of both flights from the floor and gallery',()=>{
  const b=createBlock();
  for(const [i,p] of b.house.floors.entries()){
    if(p.kind!=='tread')continue;
    const base=p.frontY>level?level:0, rise=p.frontY-base;
    if(rise<.2 || rise>2)continue;
    for(const dir of [-1,1])for(const t of [.04,.5,.96])for(const approach of ['stop','jog','run']){
      const yaw=dir*Math.PI/2, z=p.front+t*(p.back-p.front);
      const w=Object.assign(createWalker(yaw),{x:p.x-dir*(p.w/2+2.1),z,groundY:base,forwardMantle:1,combatMoves:1});
      const label=`step ${i} dir ${dir} fraction ${t} ${approach}`;
      let pressed=false,climbed=false;
      for(let tick=0;tick<160;tick++){
        const jump=!pressed && (approach==='stop'?tick===65:Math.abs(p.x-w.x)-p.w/2<1.25);
        pressed ||= jump;
        const input=climbed?0:dir;
        stepWalker(w,input,0,STEP,approach==='run'?'run':'jog',jump,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
        // A moving jump can clear the low steps without using the hands.
        if(w.vaultTime<VAULT_END || (pressed && !w.y && w.groundY>base && Math.abs(w.x-p.x)<p.w/2))climbed=true;
        if(climbed && w.vaultTime===VAULT_END)break;
      }
      assert.ok(pressed && climbed && w.vaultTime===VAULT_END && !w.y,label);
      assert.ok(w.z>p.back && w.z<p.front && Math.abs(w.x-p.x)<p.w/2,label);
      assert.ok(Math.abs(w.groundY-groundAt(w.x,w.z,b.surfaces,true))<.001,label);
    }
  }
});

test('a side climb respects high steps, headroom and blocked footholds',()=>{
  for(const kind of ['high','overhead','post']){
    const b=createBlock(),p=b.house.floors[kind==='high'?16:8],z=(p.front+p.back)/2;
    if(kind!=='high') b.parts.push({kind:'wall',x:towerX-.7,y:p.frontY+(kind==='overhead'?1.1:0),z,w:1.1,h:.6,d:.6});
    const w=Object.assign(createWalker(Math.PI/2),{x:towerX-p.w/2-RADIUS,z,combatMoves:1});
    for(let i=0;i<90;i++){
      stepWalker(w,1,0,STEP,'jog',!i,w.yaw,false,b.parts,b.surfaces);
      assert.equal(w.vaultTime,VAULT_END,kind);
      assert.ok(w.x<towerX-p.w/2,kind);
    }
  }
});

test('all four blue blocks accept a stopped, jogging or sprinting approach from every face',()=>{
  const b=createBlock();
  for(const p of b.islands)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const approach of ['stop','jog','run']){
    const yaw=Math.atan2(dx,dz), extent=(dx?p.w:p.d)/2;
    const w=Object.assign(createWalker(yaw),{x:p.x-dx*(extent+2.5),z:p.z-dz*(extent+2.5),combatMoves:1,forwardMantle:1});
    let pressed=false,climbed=false;
    for(let i=0;i<170;i++){
      const jump=!pressed && (approach==='stop'?i===75:(p.x-w.x)*dx+(p.z-w.z)*dz<extent+1.45);
      pressed ||= jump;
      stepWalker(w,climbed?0:dx,climbed?0:dz,STEP,approach==='run'?'run':'jog',jump,yaw,false,b.parts,b.surfaces);
      climbed ||= w.vaultTime<VAULT_END;
    }
    assert.ok(climbed && !w.y && w.groundY===p.h && insidePart(p,w.x,w.z));
  }
});

test('jumping to either side of the stairwell catches the gallery or roof',()=>{
  const b=createBlock();
  for(const dir of [-1,1])for(const flight of [0,1]){
    const offset=flight*(b.house.floors[0].front-b.house.second);
    for(const from of [-9.1,-9.8,-10.4,-11.2,-12.15,-13.2])for(const press of [0,11,30]){
      const z=from-offset;
      const result=crossHouse(b,0,z,dir,press,(flight+1)*level);
      assert.ok(result.arrived && !result.wall,`flight ${flight} at ${z}, dir ${dir}, press ${press}`);
      if(from>=-11.2)assert.ok(result.climb);
    }
    const close=crossHouse(b,dir,-9.1-offset,dir,11,(flight+1)*level);
    assert.ok(close.climb && close.arrived);
  }
});

test('a blocked gallery and a jump already under its floor cannot pull through the slab',()=>{
  const b=createBlock();
  b.parts.push({kind:'wall',x:towerX+2.3,z:-10.5,y:level,w:1.2,h:2.1,d:2});
  const blocked=crossHouse(b,0,-10.5,1,12,level);
  assert.ok(!blocked.climb && !blocked.arrived);
  const under=crossHouse(b,1,-9.1,1,30,level);
  assert.ok(!under.climb && !under.arrived && under.w.groundY===0);
});

test('Shooter crosses the balcony gap both ways without wall running, even beside the facade',()=>{
  const b=createBlock();
  assert.ok(!b.house.faces.some(p=>p.runWall));
  for(const dir of [-1,1])for(const x of [1.65,3.08,3.7])for(const z of [-2.45,-2.68,-3.03,-3.35]){
    for(const press of [0,8]){
      const r=crossHouse(b,-dir*x,z,dir,press,level,true,press?'run':'jog');
      assert.equal(r.wall,false,`wall at ${x},${z} dir ${dir}, press ${press}`);
      assert.ok(r.arrived,`land at ${x},${z} dir ${dir}, press ${press}`);
    }
  }
  const drop=crossHouse(b,2,-3.32,-1,-1,level,true);
  assert.ok(!drop.wall && !drop.arrived && drop.w.groundY===0);
});

test('only an Adventure runner can attach to a runnable facade on the same jump',()=>{
  const b=createBlock('adventure');
  assert.ok(b.house.faces.some(p=>p.runWall===b.house.facade));
  for(const profile of ['shooter','adventure']){
    const r=crossHouse(b,3.08,-3.32,-1,0,level,true,'jog',profile);
    assert.equal(r.wall,profile==='adventure');
    assert.ok(r.arrived);
  }
});

test('only Adventure can lower to an open balcony lip and jump to the opposite grip',()=>{
  const b=createBlock('adventure'),yaw=-Math.PI/2;
  assert.equal(faceAt(b.house.floors,-1),undefined);
  const spawn={x:towerX+2,z:-2.7,groundY:level,combatMoves:1,forwardMantle:1};
  const shooter=Object.assign(createWalker(yaw),spawn);
  stepWalker(shooter,0,0,STEP,'jog',false,yaw,false,b.parts,b.surfaces,false,true,false,'adventure');
  assert.equal(shooter.action,0);
  assert.equal(shooter.groundY,level);
  const w=Object.assign(createWalker(yaw,{profile:'adventure'}),spawn);
  const step=(dx=0,jump=false,lower=false)=>
    stepWalker(w,dx,0,STEP,'jog',jump,yaw,false,b.parts,b.surfaces,false,lower,false,'adventure');
  step(0,false,true);
  for(let i=0;i<80 && w.action!==HANG;i++)step();
  assert.equal(w.action,HANG);
  assert.ok(faceAt(b.surfaces,w.face).platform.x>towerX);
  step(-1,true);
  assert.equal(w.action,LEDGE_JUMP);
  for(let i=0;i<80 && w.action!==HANG;i++)step();
  assert.equal(w.action,HANG);
  assert.ok(faceAt(b.surfaces,w.face).platform.x<towerX);
  step(-1,true);
  for(let i=0;i<65;i++)step(-1);
  assert.ok(w.x<towerX-1.5 && !w.y && w.groundY===level);
});

test('a window has a real sill, overhead clearance, and a landing on each side',()=>{
  for(const dir of [-1,1]){
    const b=createBlock();
    const w=Object.assign(createWalker(dir<0?Math.PI:0),{x:windowX,z:dir<0?0:-8,forwardMantle:1});
    const shot=(y)=>obstruction(w.x,y,w.z,0,0,dir,8,b.parts,b.surfaces);
    assert.ok(shot(.5)<4 && shot(3)<4);
    assert.equal(shot(1.5),8);
    const move=(jump=false)=>stepWalker(w,0,dir,STEP,'jog',jump,w.yaw,false,b.parts,b.surfaces);
    for(let i=0;i<120;i++)move();
    assert.ok(Math.abs(w.z+4)>.6);
    assert.ok(w.climbReady);
    move(true);
    assert.ok(w.vaultTime<VAULT_END);
    for(let i=0;i<145;i++)move();
    assert.ok((w.z+4)*dir>2);
    assert.equal(w.groundY+w.y,0);
  }
});

test('three window widths share solid, non-overlapping jambs and lintels',()=>{
  const b=createBlock(),{frames,windows,shell,slabs}=b.house;
  assert.equal(new Set(windows.map(p=>Math.max(p.w,p.d))).size,3);
  assert.equal(frames.length,3*windows.length);
  for(const p of [...frames,...windows]){
    assert.ok(b.solids.includes(p));
    if(!p.y)assert.ok(b.buildings.includes(p));
    for(const q of [...frames,...windows,...shell,...slabs]){
      if(p===q)continue;
      const overlap=Math.min((p.w+q.w)/2-Math.abs(p.x-q.x),(p.d+q.d)/2-Math.abs(p.z-q.z),
        Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y));
      assert.ok(overlap<1e-6,'frame geometry overlaps the wall or sill');
    }
  }
});

test('a single press at either face of every narrow window works at rest and against the sill',()=>{
  const b=createBlock(),narrow=b.house.windows.filter(s=>Math.max(s.w,s.d)<4*RADIUS);
  assert.equal(narrow.length,4);
  for(const sill of narrow)for(const dir of [-1,1]){
    const side=sill.w<sill.d,dx=side?dir:0,dz=side?0:dir;
    const contact=RADIUS+Math.min(sill.w,sill.d)/2;
    for(const offset of [-.4,0,.4])for(const pushing of [false,true]){
      const yaw=Math.atan2(dx,dz)+(offset>0?-.17:.17);
      const w=Object.assign(createWalker(yaw),{x:sill.x-dx*contact+dz*offset,z:sill.z-dz*contact-dx*offset,
        combatMoves:1,forwardMantle:1,cameraSprint:1});
      const across=()=>(w.x-sill.x)*dz-(w.z-sill.z)*dx;
      const along=()=>(w.x-sill.x)*dx+(w.z-sill.z)*dz;
      for(let i=0;i<65;i++){
        const push=pushing && i<=6,prior=across();
        stepWalker(w,push?Math.sin(yaw):0,push?Math.cos(yaw):0,STEP,'jog',i===6,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
        if(i===5){
          assert.ok(w.climbReady || w.vaultReady);
          assert.equal(w.vaultTime,VAULT_END);
        }
        if(i===6)assert.equal(w.vaultStyle,WINDOW_VAULT);
        assert.ok(Math.abs(across()-prior)<.05,'lateral snap');
        if(along()>=0)assert.ok(Math.abs(across())<.001,'drift on exit');
        for(const frame of b.house.frames){
          if(frame.y)continue;
          const x=Math.max(0,Math.abs(w.x-frame.x)-frame.w/2);
          const z=Math.max(0,Math.abs(w.z-frame.z)-frame.d/2);
          assert.ok(Math.hypot(x,z)>=RADIUS-.001,'body hit the jamb');
        }
      }
      assert.ok(along()>1 && !w.y && !w.groundY && w.vaultTime===VAULT_END && !w.speed);
    }
  }
});

test('a manual narrow window entry respects facing, the jambs and the landing',()=>{
  for(const reason of ['away','backing','jamb','blocked','distant']){
    const b=createBlock(),sill=b.house.windows.find(p=>p.x===narrowWindowX && p.z===-4);
    const yaw=reason==='away'?0:Math.PI;
    const w=Object.assign(createWalker(yaw),{x:sill.x+(reason==='jamb'?.61:.34),
      z:sill.z+sill.d/2+RADIUS+(reason==='distant'?.5:0),combatMoves:1,forwardMantle:1});
    if(reason==='blocked')b.parts.push({kind:'wall',x:sill.x,z:sill.z-1.2,w:.6,h:1,y:0,d:.4});
    for(let i=0;i<3;i++){
      stepWalker(w,0,reason==='backing'?1:0,STEP,'jog',i===2,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
      assert.ok(!w.climbReady && w.vaultStyle!==WINDOW_VAULT,reason);
    }
  }
});

test('a single-file window guides a near-centre sprint but rejects either jamb',()=>{
  const b=createBlock(),sill=b.house.windows.find(p=>p.x===narrowWindowX && p.z===-4);
  assert.ok(sill.w>2*RADIUS && sill.w<4*RADIUS);
  for(const offset of [-.31,-.18,.18,.31]){
    const w=Object.assign(createWalker(Math.PI,{autoHurdle:true}),{x:sill.x+offset,z:1,
      combatMoves:1,forwardMantle:1,cameraSprint:1});
    let crossed=false;
    for(let i=0;i<115;i++){
      const x=w.x;
      stepWalker(w,0,-1,STEP,'run',false,Math.PI,false,b.parts,b.surfaces,false,false,false,'adventure');
      assert.ok(Math.abs(w.x-x)<.025,'sideways snap');
      if(w.vaultTime<VAULT_END && Math.abs(w.z-sill.z)<.1){
        assert.ok(Math.abs(w.x-sill.x)<.05);
        crossed=true;
      }
    }
    assert.equal(crossed,Math.abs(offset)<.2);
    assert.ok(crossed?w.z<sill.z-2 && w.speed>5.25:w.z>sill.z+.6);
  }
});

test('both faces of every window carry the runner past the sill and into the next stride',()=>{
  const b=createBlock();
  assert.equal(b.house.windows.length,8);
  for(const sill of b.house.windows)for(const dir of [-1,1]){
    const side=sill.w<sill.d, dx=side?dir:0, dz=side?0:dir;
    const yaw=Math.atan2(dx,dz);
    for(const press of [.84,1.6,2.45]){
      const w=Object.assign(createWalker(yaw),{x:sill.x-dx*3.2,z:sill.z-dz*3.2,
        combatMoves:1,forwardMantle:1,cameraSprint:1});
      const remaining=()=>(sill.x-w.x)*dx+(sill.z-w.z)*dz;
      let tapped=false,frames=0,entry=0;
      for(let i=0;i<130;i++){
        const jump=!tapped && remaining()<=press;
        tapped ||= jump;
        stepWalker(w,dx,dz,STEP,'run',jump,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
        if(w.vaultTime<VAULT_END){
          assert.equal(w.vaultStyle,WINDOW_VAULT);
          assert.ok(w.speed>1 && w.vaultTop===sill.h);
          entry=w.vaultEntrySpeed;
          frames++;
        }else if(frames)break;
      }
      assert.ok(frames>20 && frames<46 && remaining()<-1,`sill ${sill.x},${sill.z}, direction ${dir}, press ${press}`);
      assert.ok(w.speed>=entry-.001 && w.y===0 && w.groundY===0);
    }
  }
});

test('one sprint chains two windows, with one tap per opening or opt-in auto hurdle',()=>{
  const b=createBlock();
  for(const autoHurdle of [true,false])for(const dir of [-1,1]){
    const yaw=dir>0?0:Math.PI;
    const w=Object.assign(createWalker(yaw,{autoHurdle}),{x:windowX,z:dir<0?2:b.house.back-6,
      combatMoves:1,forwardMantle:1,cameraSprint:1});
    const line=b.house.windows.filter(p=>p.x===windowX);
    if(dir>0)line.reverse();
    let taps=0,entered=0,minSpeed=Infinity;
    for(let i=0;i<600;i++){
      const jump=!autoHurdle && taps<line.length && (line[taps].z-w.z)*dir<2.6;
      if(jump)taps++;
      const ready=w.vaultTime===VAULT_END;
      stepWalker(w,0,dir,STEP,'run',jump,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
      if(w.vaultTime<VAULT_END){
        if(ready)entered++;
        minSpeed=Math.min(minSpeed,w.speed);
      }
      if((w.z-line[1].z)*dir>3)break;
    }
    assert.equal(entered,2);
    assert.ok(minSpeed>RUN_SPEED-.4 && (w.z-line[1].z)*dir>3);
  }
});

test('the window sweep respects frames, low headers and blocked landings',()=>{
  for(const obstacle of ['jamb','ceiling','crate','manual']){
    const b=createBlock(),yaw=Math.PI;
    const w=Object.assign(createWalker(yaw),{x:windowX+(obstacle==='jamb'?1.22:0),z:1,
      combatMoves:1,forwardMantle:1,cameraSprint:1});
    if(obstacle==='ceiling')b.parts.push({kind:'wall',x:windowX,z:-4,w:3,h:.5,y:2.12,d:.3});
    if(obstacle==='crate')b.parts.push({kind:'wall',x:windowX,z:-5.36,w:2,h:1,y:0,d:.6});
    let tapped=false;
    for(let i=0;i<145;i++){
      const jump=obstacle!=='manual' && !tapped && w.z< -1.7;
      tapped ||= jump;
      stepWalker(w,0,-1,STEP,'run',jump,yaw,false,b.parts,b.surfaces,false,false,false,'adventure');
      assert.equal(w.vaultTime,VAULT_END,obstacle);
    }
    assert.ok(w.z> -3.4 && !w.y,obstacle);
  }
});

test('a heard shot pulls the squad through closed doors, around counters and into cover',()=>{
  const b=createBlock(),w=createWalker(Math.PI),kit=createEquipment(false,true);
  const s=createSquad(w,kit,b);
  w.z=-1;
  assert.ok(obstruction(0,1.45,-1,0,0,-1,10,b.parts,b.surfaces)<3.2);
  let flank=false,cover=false,inside=false;
  kit.shots++;
  for(let j=0;j<480;j++){
    stepDoors(b.doors,w.x,0,w.z,STEP);
    stepSquad(s,w,kit,true);
    if(b.doors.travel[0]===0)assert.equal(s.shots,0);
    flank ||= s.flanker>=0;
    cover ||= s.guns.some(k=>k.cover.active>=0);
    inside ||= s.actors[2].z> -12;
    for(const a of s.actors)for(const p of b.market.walls)
      assert.ok(!insidePart(p,a.x,a.z,RADIUS-.002) || p.y>2);
  }
  assert.ok(flank && cover && inside && s.shots>0);
  assert.deepEqual(Array.from(b.doors.travel.slice(0,3)),[1,1,1]);
  s.reset();assert.equal(s.remaining,3);assert.equal(s.hp,100);
});

test('the rear alley is an escape only after the front entrance and stockroom',()=>{
  const b=createBlock(),w=createWalker(Math.PI),kit=createEquipment(false,true);
  const s=createSquad(w,kit,b);
  w.z=-25.6;stepSquad(s,w,kit,true);assert.equal(s.result,0);
  for(const z of [-4.8,-13,-25.6]){w.z=z;stepSquad(s,w,kit,true);}
  assert.ok(s.escaped && s.result===1);
  s.reset();assert.ok(!s.entered && !s.stockroom && !s.escaped);
});

test('traffic holds short of a pedestrian, releases, and yields to a stopped car',()=>{
  const b=createBlock(),lot=createCarPractice(townCars,b),d=lot.d,t=lot.traffic,w=createWalker();
  const i=1;
  w.x=d.x[i]+9;w.z=d.z[i];
  for(let j=0;j<170;j++){
    planTraffic(t,d,w,true);
    lot.tick(w);
  }
  assert.equal(t.stops[i],3);
  assert.ok(d.speed[i]<.1 && w.x-d.x[i]>3);
  assert.equal(lot.health,100);
  w.z=0;
  for(let j=0;j<48;j++){planTraffic(t,d,w,true);lot.tick(w);}
  assert.ok(d.speed[i]>4);
  d.x[0]=d.x[i]+6;d.z[0]=d.z[i];
  planTraffic(t,d,w,true);
  assert.equal(t.stops[i],2);
  assert.ok(t.brake[i]);
  lot.reset();assert.equal(t.tick,0);
  assert.ok(d.travel.every(x=>!x));
  assert.equal(b.house.floors.length,42);
});

test('both circuits complete turns, obey separate signals and avoid collisions over multiple light cycles',()=>{
  const b=createBlock(),lot=createCarPractice(townCars,b),w=createWalker(),d=lot.d,t=lot.traffic;
  const p=createPedestrians(b),stopped=new Set();
  const occupancy={x:p.x,z:p.z,count:p.x.length};
  for(let j=0;j<4200;j++){
    stepPedestrians(p,w,d);
    planTraffic(t,d,w,true,p);lot.tick(w);
    stepDoors(b.doors,w.x,0,w.z,STEP,occupancy);
    assert.ok(!go(t.tick,true)||!go(t.tick,false));
    for(let i=1;i<townCars.length;i++){
      if(t.stops[i]===1 && d.speed[i]<.15)stopped.add(i);
      const pt=roads[i<=4?0:1][t.route[i]];
      assert.ok(Math.hypot(pt.x-d.x[i],pt.z-d.z[i])<1.2);
      assert.equal(d.damage[i],0);
    }
  }
  assert.ok(stopped.size>=6);
  assert.ok(d.travel.slice(1).every(n=>n>170));
  assert.ok(p.visits.every(n=>n>1));
  assert.ok(b.doors.travel[3] && b.doors.travel[5]);
  resetPedestrians(p);
  assert.ok(p.visits.every(n=>!n));
});

test('pedestrians flee a nearby shot, dodge an approaching bumper and block a closing panel',()=>{
  const b=createBlock(),w=createWalker(),p=createPedestrians(b),d=createCarPractice(townCars,b).d;
  startle(p,14,0);assert.ok(p.panic[0]>0 && !p.panic[3]);
  resetPedestrians(p);
  d.x[0]=p.x[0]-6;d.z[0]=p.z[0]+.3;d.vx[0]=7;
  stepPedestrians(p,w,d);
  assert.ok(p.panic[0] && p.z[0]<p.pz[0]);
  const doors=b.doors;
  doors.target[0]=1;
  for(let j=0;j<45;j++)stepDoors(doors,0,0,0,STEP);
  doors.target[0]=0;
  p.x[0]=0;p.z[0]=doors.entries[0].z;
  const occupants={x:p.x,z:p.z,count:1};
  for(let j=0;j<65;j++)stepDoors(doors,0,0,0,STEP,occupants);
  assert.equal(doors.travel[0],1);
});

test('a pedestrian looks into the next turn before leaving a stop, then banks away from danger',()=>{
  const people=createPedestrians(createBlock()),w=Object.assign(createWalker(),{x:14,z:2});
  const i=7;
  let glance=0,lean=0;
  for(let tick=0;tick<250;tick++){
    if(tick===150)startle(people,14,2);
    const gaze=people.gaze[i],bank=people.bank[i];
    stepPedestrians(people,w);
    assert.equal(people.oldGaze[i],gaze);
    assert.equal(people.oldBank[i],bank);
    assert.ok(Math.abs(people.gaze[i]-gaze)<.25);
    if(!people.speed[i] && people.wait[i])glance=Math.max(glance,people.gaze[i]);
    if(people.panic[i])lean=Math.min(lean,people.bank[i]);
  }
  assert.ok(glance>.4 && lean<-.3);
  assert.ok(Math.abs(people.gaze[i])<.01 && Math.abs(people.bank[i])<.01);
  resetPedestrians(people);
  for(const column of [people.gaze,people.bank,people.oldGaze,people.oldBank])
    assert.ok(column.every(n=>n===0));
});

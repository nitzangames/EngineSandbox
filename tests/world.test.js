import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpatialGrid, queryGrid } from '../src/spatialGrid.js';
import { createFreeRoam, projectFleet } from '../src/walking/freeRoam.js';
import { airport, cityStart, landingRoof, shopStart, worldCars } from '../src/walking/worldData.js';
import { createBlock } from '../src/walking/block.js';
import { createWalker, STEP, stepWalker } from '../src/walking/controller.js';
import { canExit, nearestAircraft, resetFlight, stepBailout, stepFlight, useAircraft, padX, HELI, PLANE } from '../src/walking/flight.js';
import { planTraffic } from '../src/walking/traffic.js';
import { insidePart, roomToStand, viewDistance } from '../src/walking/course.js';
import { groundAt } from '../src/walking/ground.js';
import { CLIMB_ONTO, VAULT_END } from '../src/walking/vault.js';
import { obstruction } from '../src/walking/equipment.js';

test('one jump through the shop roof catches all four rims, including corner approaches',()=>{
  const {lot,flight,shops}=createFreeRoam(createBlock());
  const {hatch,ceiling,roofParts}=shops[1], top=ceiling.y+ceiling.h;
  for(const [dx,dz] of [[0,-1],[1,0],[0,1],[-1,0],[1,-1],[-1,1]]){
    const yaw=Math.atan2(dx,dz), ux=Math.sin(yaw), uz=Math.cos(yaw);
    for(const approach of ['tap','sprint','near','far']){
      const offset=approach==='near'?1.1:approach==='far'?-1.1:0;
      const speed=approach==='sprint'?5.5:0;
      const w=Object.assign(createWalker(yaw),{x:hatch.x+offset*dx,z:hatch.z+offset*dz,
        speed,vx:speed*ux,vz:speed*uz,combatMoves:1,forwardMantle:1,bodyClearance:.3});
      let caught=false;
      for(let i=0;i<145;i++){
        const moving=approach!=='tap' && !caught, feet=w.groundY+w.y;
        stepWalker(w,moving?ux:0,moving?uz:0,STEP,'run',!i,yaw,false,flight.parts,lot.surfaces,false,false,false,'adventure');
        if(!caught && w.vaultTime<VAULT_END){
          assert.equal(w.vaultOnto,CLIMB_ONTO);
          assert.equal(w.vaultTop,top);
          assert.ok(feet>2 && feet<2.25 && Math.abs(w.groundY+w.y-feet)<.08);
          assert.ok(insidePart(hatch,w.x,w.z));
          caught=true;
        }
      }
      assert.ok(caught && w.groundY===top && !w.y && !w.highJump,approach+' '+dx+','+dz);
      assert.ok(roofParts.some(p=>insidePart(p,w.x,w.z)));
      assert.ok((w.x-hatch.x)*ux+(w.z-hatch.z)*uz>1.5);
    }
  }
});

test('an overhead jump uses live geometry and cannot pass a ceiling or stand in blocked space',()=>{
  for(const route of ['open','covered','too high','blocked landing','removed','reverse']){
    const shelf={kind:'wall',x:0,z:-3,w:5,d:3,y:route==='too high'?4.5:3.95,h:.24};
    const parts=[shelf];
    if(route==='covered')parts.push({...shelf,z:0});
    if(route==='blocked landing')parts.push({...shelf,z:-2.4,d:.5,y:5.6});
    const w=Object.assign(createWalker(Math.PI),{combatMoves:1,forwardMantle:1});
    let peak=0, caught=false;
    for(let i=0;i<155;i++){
      if(route==='removed' && i===25)parts.length=0;
      stepWalker(w,0,route==='reverse' && i>12?1:0,STEP,'jog',!i,Math.PI,false,parts,[],false,false,false,'adventure');
      peak=Math.max(peak,w.y);
      caught ||= w.vaultTime<VAULT_END;
    }
    assert.equal(caught,route==='open',route);
    assert.equal(w.groundY,caught?4.19:0,route);
    assert.ok(!w.y && !w.highJump);
    if(route==='covered'||route==='too high')assert.ok(peak<.8);
    else assert.ok(peak>2);
  }
});

test('the roof opening admits the camera and shots, with solid panels on every side',()=>{
  const {lot,flight,shops}=createFreeRoam(createBlock());
  const {hatch,ceiling,roofParts}=shops[1], aboveShelves=2.4;
  for(const p of [hatch,...roofParts]){
    const hit=obstruction(p.x,aboveShelves,p.z,0,1,0,8,flight.parts,lot.surfaces);
    const boom=viewDistance(p.x,aboveShelves,p.z,0,1,0,8,flight.parts,lot.surfaces,true);
    if(p===hatch){
      assert.equal(hit,8);assert.equal(boom,8);
    }else{
      assert.equal(hit,ceiling.y-aboveShelves);
      assert.ok(boom<hit && boom>hit-.2);
    }
  }
});

test('a beam projecting into the opening blocks the grip under the roof',()=>{
  const {parts,surfaces,shops}=createBlock();
  const {hatch,ceiling}=shops[1];
  const w=Object.assign(createWalker(Math.PI),{x:hatch.x,z:hatch.z,combatMoves:1,forwardMantle:1});
  parts.push({kind:'wall',x:hatch.x,z:hatch.z-hatch.d/2+.18,y:ceiling.y-.8,w:2,h:.8,d:.36});
  for(let i=0;i<135;i++){
    stepWalker(w,0,0,STEP,'jog',!i,Math.PI,false,parts,surfaces);
    assert.equal(w.vaultTime,VAULT_END);
  }
  assert.ok(!w.groundY && !w.y && insidePart(hatch,w.x,w.z));
});

test('one tap per lip carries the runner from the street to the GT, shop and market',()=>{
  const {lot,flight,shops}=createFreeRoam(createBlock(),shopStart.cars);
  const car=lot.traffic.end, shop=shops[1].ceiling, market=shops[0].ceiling;
  const carTop=groundAt(lot.d.x[car],lot.d.z[car],lot.surfaces);
  for(const pace of ['jog','run'])for(const secondTap of [32,40,47]){
    const w=Object.assign(createWalker(Math.PI),{x:shopStart.x,z:shopStart.z,combatMoves:1,forwardMantle:1,bodyClearance:.3});
    let onCar=false,onShop=false,third=false;
    for(let i=0;i<380;i++){
      const leap=onShop && !third && w.x<10.8;
      third ||= leap;
      stepWalker(w,onShop?-1:0,onShop?0:-1,STEP,pace,!i || i===secondTap || leap,
        onShop?-Math.PI/2:Math.PI,false,flight.parts,lot.surfaces,false,false,false,'adventure');
      if(w.vaultTime!==VAULT_END || w.y)continue;
      onCar ||= w.groundY===carTop;
      onShop ||= w.groundY===shop.y+shop.h;
      if(w.groundY===market.y+market.h)break;
    }
    assert.ok(onCar && onShop && third,pace+' tap '+secondTap);
    assert.equal(w.groundY,market.y+market.h);
    assert.ok(!w.y && w.x<market.x+market.w/2);
  }
});

test('a jump from a repositioned car catches the shop lip but cannot bypass a blocked face or landing',()=>{
  const {lot,flight,shops}=createFreeRoam(createBlock());
  const car=lot.traffic.end, roof=shops[1].ceiling, top=roof.y+roof.h, front=roof.z+roof.d/2;
  for(const route of ['close','diagonal','far edge','corner','ceiling','projection','too far','reverse']){
    const x=roof.x+(route==='corner'?roof.w/2-.07:2);
    const z=front+(route==='too far'?6:route==='far edge'?4.2:route==='close'?1.08:2.55);
    const w=Object.assign(createWalker(Math.PI),{x,z,combatMoves:1,forwardMantle:1,bodyClearance:.3});
    lot.d.x[car]=x;lot.d.z[car]=z;lot.d.yaw[car]=route==='diagonal'?-1.12:-Math.PI/2;
    lot.tick(w);
    w.groundY=groundAt(x,z,lot.surfaces);
    assert.equal(w.groundY,1.38);
    const parts=flight.parts.slice();
    if(route==='ceiling')parts.push({kind:'wall',x,z:front-.9,y:top+1.4,w:2,d:.3,h:.2});
    if(route==='projection')parts.push({kind:'wall',x,z:front+.15,y:roof.y-.4,w:2,d:.35,h:.4});
    let caught=false;
    for(let i=0;i<120;i++){
      const dz=caught?0:route==='reverse' && i>=10?1:-1;
      stepWalker(w,0,dz,STEP,'jog',!i,Math.PI,false,parts,lot.surfaces,false,false,false,'adventure');
      caught ||= w.vaultOnto===CLIMB_ONTO && w.vaultTop===top;
    }
    assert.equal(caught,['close','diagonal','far edge','corner'].includes(route),route);
    if(caught)assert.ok(w.groundY===top && !w.y && w.z<front,route);
    else assert.ok(w.z>=front,route);
  }
});

test('spatial queries include solids across signed cell seams and retain moving slots',()=>{
  const parts=[{x:-49,z:0,w:8,d:6},{x:48,z:-1,w:4,d:2},{x:910,z:7,w:4,d:1,moving:true}];
  const grid=createSpatialGrid(parts), ids=grid.nearby;
  const query=(x,z)=>Array.from(ids.subarray(0,queryGrid(grid,x,z,1)));
  assert.deepEqual(query(-45,-1),[0,2]);
  assert.deepEqual(query(46,0),[1,2]);
  parts[2].x=-1000;
  assert.deepEqual(query(-1000,7),[2]);
  assert.deepEqual(query(910,7),[2]);
  assert.equal(grid.nearby,ids);
});

test('world has one player fleet with four usable cars and eight independent traffic slots',()=>{
  const b=createBlock(),world=createFreeRoam(b),{flight,lot}=world;
  const w=createWalker();
  const slots=[0,lot.traffic.end,lot.traffic.end+1,lot.traffic.end+2];
  const route=lot.traffic.route,pose=flight.current.x;
  w.x=cityStart.x;w.z=cityStart.z;
  assert.equal(lot.nearest(w),0);
  assert.equal(route.length,worldCars.length);
  assert.equal(flight.field.ground,b.surfaces);
  assert.deepEqual(flight.parts.slice(-b.doors.panels.length),b.doors.panels);
  assert.equal(airport.x,pose[PLANE]);
  assert.equal(airport.x+padX,pose[HELI]);
  for(const i of slots){
    lot.reset();
    const d=lot.d, v=worldCars[i];
    w.x=v.x-1.6*Math.cos(v.yaw);w.z=v.z+1.6*Math.sin(v.yaw);
    assert.equal(lot.nearest(w),i);
    assert.ok(lot.interact(w),'enter car '+i);
    for(let n=0;n<250 && lot.stage!=='drive';n++)lot.tick(w);
    assert.equal(lot.vehicle,i);
    for(let n=0;n<35;n++){
      planTraffic(lot.traffic,d,w,false);
      lot.tick(w,1);
      projectFleet(world);
    }
    assert.ok(d.travel[i]>.4,'driven slot '+i);
    for(const j of slots)if(j!==i)assert.equal(d.travel[j],0);
    assert.ok(d.travel[1]>0);
    assert.equal(flight.cars[i].x,d.x[i]);
  }
  lot.reset();resetFlight(flight);projectFleet(world);
  assert.equal(lot.traffic.route,route);
  assert.equal(flight.current.x,pose);
  assert.equal(flight.cars[0].z,worldCars[0].z);
});

test('a taxiing plane hits a parked car and its wreck stays solid until reset',()=>{
  const world=createFreeRoam(createBlock()),{flight:f,lot}=world;
  const w=createWalker();
  w.x=airport.x+2;w.z=airport.z-1;
  assert.equal(nearestAircraft(f,w),PLANE);
  assert.ok(useAircraft(f,w));
  lot.d.x[0]=airport.x;lot.d.z[0]=airport.z-23;projectFleet(world);
  for(let n=0;n<260 && !f.impact;n++)stepFlight(f,1,0,0);
  assert.ok(f.impact && f.wreck.active && !canExit(f));
  assert.ok(f.current.z[0]>lot.d.z[0]);
  stepFlight(f,0,0,0);
  const debris=f.parts[f.wreck.first];
  assert.ok(debris.w>0 && lot.course.parts.includes(debris));
  resetFlight(f);
  assert.equal(debris.w,0);
  assert.ok(!f.impact && !f.wreck.active);
});

test('a parked aircraft and a building both obstruct ground travel and gunfire',()=>{
  const {flight:f,lot}=createFreeRoam(createBlock());
  for(const b of [landingRoof,airport.buildings[0],f.parts[f.first[PLANE]]]){
    assert.ok(!roomToStand(b.x,b.z,f.parts));
    assert.ok(lot.course.blocks(b.x,b.z,.2));
    const hit=obstruction(b.x+b.w/2+1,1.3,b.z,-1,0,0,5,f.parts,lot.surfaces);
    assert.ok(hit>0 && hit<=1.001);
  }
  // An empty car must fit under the direction signs.
  assert.ok(!lot.course.blocks(0,92,1.4));
});

test('fly back over town, bail out, land and cross the first gap without changing scenes',()=>{
  const world=createFreeRoam(createBlock());
  const {flight:f,lot}=world,w=createWalker();
  w.forwardMantle=1;w.x=airport.x+2;w.z=airport.z-1;
  assert.ok(useAircraft(f,w));
  let climb=true;
  const d=f.current;
  for(let n=0;n<1200 && d.z[0]>-45;n++){
    if(f.vy[0]>=1)climb=false;
    stepFlight(f,1,0,d.speed[0]>=22 && climb?1:0);
  }
  assert.ok(!f.impact && !f.plane.grounded && !f.gate[0]);
  assert.ok(useAircraft(f,w) && f.bailed);
  for(let i=0;i<600 && f.bailed;i++){
    stepFlight(f,0,0,0);
    stepBailout(f,w,i===7);
  }
  assert.ok(!f.bailed && !f.dead);
  assert.equal(w.groundY,landingRoof.h);
  for(let i=0;i<80;i++)stepWalker(w,0,0,STEP,'jog',false,0,false,f.parts,lot.surfaces);
  let jumped=false;
  for(let i=0;i<240 && w.x<7;i++){
    const jump=!jumped && w.x>-2.25;
    jumped ||= jump;
    stepWalker(w,1,0,STEP,'run',jump,Math.PI/2,false,f.parts,lot.surfaces);
  }
  assert.ok(jumped && w.x>5);
  assert.equal(w.groundY,12);
});

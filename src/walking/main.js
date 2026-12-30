import { cliffsideRuins, resetRuins, stepRuins, ruinsHint, showingFinish } from './ruins.js';
import { tideReady } from './tideHint.js';
import { bellReady } from './bellTower.js';
import { passageCourse, passageHint, CRAWL, DUCK, DESCENT } from './passages.js';
import { passageView } from './passageView.js';
import { climbingWall } from './climbingWall.js';
import { climbingView } from './climbingView.js';
import { CLIMB } from './explorer.js';
import { createFreeRoam, projectFleet } from './freeRoam.js';
import { cityStart, shopStart, airport } from './worldData.js';
import { canBail, canExit, createFlight, HELI, lanes, nearestAircraft, padZ, PLANE, resetFlight, stepBailout, stepFlight, stepAircraftTransfer, takeoffSpeed, useAircraft } from './flight.js';
import { blockDrills, createBlock, towerX, windowX, narrowWindowX, level } from './block.js';
import { createBlockView, pedestrianView } from './blockView.js';
import { planTraffic, townCars } from './traffic.js';
import { createPedestrians, pedestrianCount, resetPedestrians, startle, stepPedestrians } from './pedestrians.js';
import { atMomentumMark, momentumCue, momentumStep, READY, FINISH, MISS } from './momentum.js';
import { GLASS,TYRE } from '../carShots.js';
import { flatCount } from '../carGrip.js';
import { parkCars,laneX } from './motorPark.js';
import { carDisabled } from '../carFire.js';
import { BOOM, HURT, CHIP, RING, soundBank } from './weaponSound.js';
import { createCarPractice, impactCars, jumpCars, rolloverCars, releaseGap, releaseZ } from './carPractice.js';
import { createRenderScale } from './renderScale.js';
import { carTypes } from '../cars.js';
import { createCover, moveInCover } from './cover.js';
import { createCrouchControl } from './crouch.js';
import { createCarry, resetCarry } from './equipmentData.js';
import { advanceRocket, clearOffset, createEquipment, descentDraw, DIVE_END, resetEquipment, interpolateCarry, labDeck, labParts, focusHeight, focusPitch, shoulder } from './equipment.js';
import { createRangeView } from './rangeView.js';
import { equipmentControls } from './equipmentControls.js';
import './equipment.css';
import { adventureDrill, buildAcademy, installDrills, instruction, linkCue } from './academy.js';
import { connectGamepad, gamepadCue, Pad } from '../gamepad.js';
import { practiceSurfaces, practiceParts, turnLips, ascentX, ascentLedges, isWallPanel, canyonWalls, yardFinish, wallLip, chainLanding, gardenDecks, advanceGardens } from '../parkour/layout.js';
import { yardClock } from './yardClock.js';
import { LEDGE_LOAD } from './ledgeJump.js';
import { wallSteering, wallLook } from './wallTurn.js';
import { frameWalls } from '../parkour/wallPaint.js';
import { GRIP_TIME, HANG, hangAt, LEDGE_JUMP, LOWER, ROLL, SHOULDER, WALL, onUpswing } from './traversal.js';
import * as THREE from 'three';
import { faceAt, stairCourse, studioGround, studioRamp, tallPlatform } from './ground.js';
import { forwardAxis, jumpHeight } from './jump.js';
import { CLIMB_ONTO, VAULT_END } from './vault.js';
import { createWalker, interpolateWalker, stepWalker, STEP, STEP_PUSH_SPEED } from './controller.js';
import { installRunnerPicker, showLoadError } from './runnerPicker.js';
import { loadPracticeDummy, loadWalkerCast, runnerSwitcher } from './actor.js';
import { createReaction, sampleReaction } from './reaction.js';
import { createSquad, stepSquad } from './squad.js';
import { squadRoles, intentNames } from './squadData.js';
import { createDuel, stepDuel } from './rival.js';
import { coverArena, duelArena } from './rivalYard.js';
import { buildArena, createRivalView } from './rivalView.js';
import { beam as gate, vaultRail, courseParts, barTop, climbFaces, supportsFeet, bodyHeight, crouchBlend, insidePart, RADIUS, STANDING_HEIGHT, viewDistance } from './course.js';
import { createCourse, createFloor, createStudioGrid } from './floor.js';
import { createDuelCamera } from './duelCamera.js';
import { createFollow } from './follow.js';
import { practiceSky } from './sky.js';
import { createDoors, stepDoors, nearbyDoor, resetDoors, studioShops, shopAt, shopParts } from '../shops.js';
import { createDoorAction, stepDoorAction, useDoor } from './doorInteraction.js';

import { quay, quaySpawn, createDrop, resetDrop, descend } from './showcase/quay.js';
const canvas = document.querySelector('#studio');
const coarse = matchMedia('(pointer: coarse)');
const status = document.querySelector('#status');
const button = (id) => document.getElementById(id);

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdff2fc);
  scene.fog = new THREE.FogExp2(0xdff2fc, 0.040);
  const sky = practiceSky();
  scene.add(sky);
  const grid = createStudioGrid();
  const params = new URLSearchParams(location.search);
  const requestedProfile=params.get('profile');
  // Older shared Adventure links opened on the roof. Keep explicit
  // practice starts and the standalone yard time trial on that deck.
  const rooftopLink=params.get('start')==='playground' && params.has('play') &&
    !params.has('move') && !params.has('line') && !params.has('trial');
  const entry = rooftopLink ? 'canyon' : params.get('start') ?? (requestedProfile==='cover' ? 'cover' : null);
  const yard = entry === 'canyon' || entry === 'playground';
  const drop=entry==='drop' ? createDrop(params.get('line')) : null;
  const featured=!!drop || (params.has('play') && (yard || ['ruins','squad','cover','rival','footwork','roll','rebound',
    'armed-drop','ladder','high-wall','heights','wall','corner','walls','hang','lower','ledges','precision','ascent','shoulder'].includes(entry)));
  const showcase=featured ? await import('./showcase/index.js') : null;
  const route=showcase?.createRoute(entry,params);
  const coverPractice=entry==='cover';
  const practiceMarket=featured && entry==='squad' && !route ? showcase.market() : undefined;
  const range = route?.range ?? practiceMarket?.range ?? (drop ? quay : coverPractice ? coverArena : entry==='rival' || entry==='squad' ? duelArena : undefined);
  if (/\/walking\/?$/.test(location.pathname)) document.getElementById('controllers').textContent = '← Controllers';
  if (entry === 'walls') document.getElementById('rooftops').search = '?walls=1&seed=1';
  const picker = installRunnerPicker(params);
  const trampolines = entry === 'trampolines';
  const climbing=entry==='climbing' ? climbingWall({layout:params.get('wall')}) : undefined;
  const updateHolds=climbing && climbingView(scene,grid,climbing);
  const ruins=entry==='ruins' ? cliffsideRuins(params.get('stage'),params.get('finish')) : undefined;
  const racing=!!ruins && params.get('trial')==='1' && !params.has('replay');
  const passages=entry==='passages' ? passageCourse() : ruins?.path;
  const stage=passages && (passages.stages.find(s=>s.id===params.get('stage')) ?? passages.slot);
  const passageArt=ruins ? (await import('./ruinsView.js')).ruinsView(scene,grid,ruins,featured) :
    passages && passageView(scene,grid,passages,stage);
  const profile = drop ? 'shooter' : coverPractice ? 'cover' :
    passages || climbing || (!trampolines && requestedProfile==='explorer') ? 'explorer' :
    adventureDrill(entry) || (!trampolines && requestedProfile==='adventure') ? 'adventure' :
    range ? 'cover' : 'shooter';
  const unified=entry==='world';
  document.getElementById('free-roam').hidden=unified;
  const atAirfield=unified && params.get('spawn')==='airfield';
  const block=unified || blockDrills.some(([id])=>id===entry)?createBlock(profile):undefined;
  const hatch=block?.shops[1].hatch;
  const streetStart=unified && params.get('spawn')==='hatch' ? {x:hatch.x,z:hatch.z,heading:0} :
    params.get('spawn')==='shops' ? shopStart : cityStart;
  const roam=entry==='block';
  const balcony=entry==='heights' && params.has('balcony');
  const climbStart=entry==='heights' ? params.get('climb') : null;
  const windowRoute=entry==='heights'?params.get('window'):null;
  const windowStart=windowRoute==='narrow'?narrowWindowX:windowX;
  const windowRun=windowRoute!==null;
  const wallSide=windowRoute==='side'?1:windowRoute==='side-left'?-1:0;
  const sideWindow=wallSide ? block?.house.windows.find(p=>
    (p.x-towerX)*wallSide>0 && p.w<p.d && p.d<4*RADIUS) : undefined;
  const world=unified ? createFreeRoam(block,streetStart.cars) : undefined;
  const street=unified || roam || entry==='traffic';
  const populated=street || entry==='crowd';
  const shops=block?.shops ?? (entry==='doors'?studioShops():undefined);
  const doors=block?.doors ?? (shops && createDoors(shops));
  const capacity=pedestrianCount+squadRoles.length;
  const occupants=block?{count:0,x:new Float64Array(capacity),z:new Float64Array(capacity)}:undefined;
  const doorAction=createDoorAction();
  const motorPark=entry==='motor-park';
  const collisions = entry === 'collisions';
  const rollover=entry==='rollover';
  const ramps = entry==='ramps' || rollover;
  const lotPitch=motorPark?.355:ramps?.18:.245;
  const lot = world ? world.lot : street ? createCarPractice(townCars,block) : motorPark ? createCarPractice(parkCars) : rollover ? createCarPractice(rolloverCars) : collisions ? createCarPractice(impactCars) : ramps ? createCarPractice(jumpCars) :
    entry === 'cars' ? createCarPractice() : undefined;
  const aerobatics=entry==='aerobatics';
  const flight = world ? world.flight : aerobatics || entry==='airplane' || entry==='helicopter' ? createFlight(aerobatics) : undefined;
  const flightArt=flight && await import('./flightView.js');
  const worldView=world && (await import('./worldView.js')).createWorldView(scene,world);
  const streets=block && createBlockView(scene,grid,block,lot?.traffic,worldView?.marks);
  const fieldMarks=flightArt?.airfield(scene,flight.field);
  const floor=createFloor(grid,world ? [...worldView.marks,...fieldMarks] : fieldMarks);
  const driving = () => (!!lot && lot.target >= 0) || (!!flight && (flight.pilot>=0 || flight.transfer.index>=0));
  const momentum = entry === 'momentum';
  let runStage = READY;
  const team = !!drop || entry === 'squad' || entry==='market' || roam;
  const arena = team || !!range;
  const beamFinish = range===duelArena && params.get('elimination') === 'beam';
  const surfaces = route ? route.decks : passages ? passages.surfaces : climbing ? climbing.surfaces : block ? block.surfaces : flight ? [] : doors ? [] : lot ? lot.surfaces : range ? [...range.decks] : [...studioGround,...practiceSurfaces];
  const parts = route ? route.parts : ruins ? ruins.parts : passages ? passages.parts : climbing ? climbing.parts : flight ? flight.parts : block ? block.parts : shops && doors ? [...shops.flatMap(shopParts),...doors.panels] :
    lot ? lot.course.parts : range ? [...range.parts] : [...courseParts,...practiceParts];
  const duelCamera = range && createDuelCamera(range.solids);
  const academy = route || passages || climbing || flight || lot || doors || range ? undefined : buildAcademy(grid,profile);
  const course = academy && createCourse(grid);
  if(academy && course)scene.add(academy.group,course.group);
  scene.add(floor, new THREE.HemisphereLight(0xd5eaff, 0x9cb6dd, 1.64));
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.8);
  const rim = new THREE.DirectionalLight(0xbadfff, 1.35);
  rim.position.set(3, 1, -5);
  scene.add(rim);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.2, far: 38 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.009;
  sun.shadow.bias = -0.00012;
  scene.add(sun, sun.target);
  const opponents=team?squadRoles.length:entry==='rival'?1:0;
  const outfits=featured && opponents ? ['dax','vega','sami','cleo'].filter(id=>id!==picker.runner.id).slice(0,opponents) : null;
  const cast=await loadWalkerCast(1+opponents+(populated?pedestrianCount:0)+Number(racing), { runner: picker.runner, mannequinNPCs: !racing, outfits });
  const actor=cast[0],rivals=cast.slice(1,1+opponents);
  const ghost=racing ? cast[1] : undefined;
  const flightView=flight && flightArt.createFlightView(scene,actor.model,flight);
  const carView = lot && (await import('./carPracticeView.js')).createCarPracticeView(scene,actor.model,lot,!!world);
  picker.connect(runnerSwitcher([actor.model, ghost?.model, carView?.driver, flightView?.pilot].filter(Boolean), !!lot?.traffic));
  const shopView=shops && doors && (await import('../art/shops.js')).createShopView(scene,grid,shops,doors);
  const viewParts=passageArt ? passageArt.cameraParts : shopView ? [...parts.slice(0,-shopView.panels.length),...shopView.panels] : parts;
  const crashParts=flight && parts.slice(0,flight.wreck.first);
  if(flight){
    // Keep the whole city legible from the airfield. Both the 2.8 km
    // sky cylinder and the 3 km ground radius extend past the haze.
    scene.fog=new THREE.Fog(0xdff2fc,120,2600);
    sky.scale.setScalar(28);
    floor.scale.setScalar(15);
    floor.material.defines={...floor.material.defines,FLIGHT_GRID:1};
    Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,far:58});
    sun.shadow.camera.updateProjectionMatrix();
  }
  if(!world && (lot || doors)){
    scene.fog.density=.016;
    Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,far:46});
    sun.shadow.camera.updateProjectionMatrix();
  }
  if(range){
    if(!featured)buildArena(scene,grid,duelCamera.opacity,range);
    scene.fog.density=.019;
    Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,far:48});
    sun.shadow.camera.updateProjectionMatrix();
  }
  scene.add(actor.model);

  const camera = new THREE.PerspectiveCamera(33, 1, 0.05, flight?4500:featured?600:160);
  const focus = new THREE.Vector3(), eye = new THREE.Vector3();
  const follow = createFollow();
  const lab = entry === 'equipment';
  const armedDrop = entry === 'armed-drop';
  const atDive = w => armedDrop || (route?.diveZ!==undefined && w.z<route.diveZ);
  if (armedDrop) scene.fog.density=.012;
  const packed = armedDrop || populated || motorPark || arena || momentum || trampolines || entry==='traversal' || !lab && !racing && params.get('gear') === '1';
  const kit = lab || packed ? createEquipment(lab, packed, unified, range?.targets) : undefined;
  if (coverPractice) kit.cover=createCover(range.obstacles,surfaces);
  if(kit && lot)kit.fleet=lot.d;
  if (lab) { surfaces.push(labDeck); parts.push(...labParts); scene.fog.density=.022; }
  const tops=parts.filter(supportsFeet).map(barTop);
  const shoeSurfaces=lot && !block?surfaces:[...surfaces,...tops];
  // Bars are not floors. The pose reads them to tell a catch from a drop.
  shoeSurfaces.bars=parts.filter(p=>p.kind==='pole');
  if(surfaces.tide)shoeSurfaces.tide=surfaces.tide;
  const updateCrossing=ruins && passageArt.bindCrossing(shoeSurfaces);
  if (academy && !arena) shoeSurfaces.climbs = surfaces.climbs = climbFaces(parts);
  if(route && surfaces.climbs) shoeSurfaces.climbs=surfaces.climbs;
  if(passages) shoeSurfaces.passages=surfaces.passages;
  if(surfaces.explorer) shoeSurfaces.explorer=surfaces.explorer;
  if(block)Object.assign(shoeSurfaces,{faces:block.surfaces.faces});
  const gearView=kit && createRangeView(scene,grid,kit,surfaces,featured ? (await import('./rangeProps.js')).buildWeapon : undefined);
  const carried=kit && createCarry();
  const lesson = document.getElementById('lesson');
  const selectedDrill = installDrills(entry);
  const drill = drop ? quaySpawn : selectedDrill;
  lesson.hidden = !drill;
  const sideEntry = entry === 'platform' || entry === 'step';
  let steeringYaw = sideEntry ? -Math.PI / 2 : entry === 'ramp' ? Math.PI : 0;
  if(route)steeringYaw=route.stages[route.first].yaw ?? 0;
  if(entry==='traffic' || trampolines || climbStart==='blocks')steeringYaw=Math.PI;
  if(balcony || climbStart==='stairs')steeringYaw=Math.PI/2;
  if(sideWindow)steeringYaw=wallSide*Math.PI/2;
  if (entry === 'vault-angle') steeringYaw = -Math.PI / 4;
  let elevation = entry === 'platforms' || entry === 'balance' ? .31 : drill ? .21 : .115, distance = 4.8, halfSpeed = false;
  if (lab || arena || entry==='traversal') { elevation=.18; distance=5.32; }
  const ascent = entry === 'ascent' || entry === 'ledges';
  const corner = entry === 'corner';
  if (ascent || corner) { elevation = .26; distance = 5.3; }
  if (yard) { elevation = featured?.22:.28; distance = 5.45; scene.fog.density = .025; }
  if (passages) { elevation=.16; distance=5.25; scene.fog.density=.031; }
  if (ruins) {
    floor.visible=false;
    distance=6.4;
    scene.fog.density=.023;
    scene.fog.color.setHex(0xffedcf);
    sun.color.setHex(0xffedd0);
  }
  if (climbing) { elevation=.065; distance=6.05; }
  if (entry === 'bridge') { elevation=.045; distance=6.3; }
  if (momentum) { elevation=.25; distance=5.6; }
  if (entry === 'gardens') { elevation = .34; distance = 6.15; }
  if (packed && !drill) elevation=.18;
  if(unified)steeringYaw=atAirfield ? 2.17 : streetStart.heading;
  else if(flight){steeringYaw=aerobatics?0:entry==='airplane'?-2.17:2.17;elevation=aerobatics?.195:.245;distance=7.2;}
  if (lot) { elevation=lotPitch; distance=5.8; }
  if (doors) elevation=block ? .135 : .08;
  if (trampolines) { elevation=.53; distance=5.65; }
  const state = createWalker(steeringYaw + Math.PI, { profile, autoHurdle: !!ruins || !arena && params.get('autoHurdle') === '1' });
  if (yard && params.get('v') === '22') state.traversalVersion = 22;
  const clock = yard && !route ? yardClock(state.traversalVersion) : undefined;
  if (entry === 'slide') { state.x = gate.x; state.z = gate.z + 7; }
  if (entry === 'climb') { state.x = gate.x; state.z = gate.z + 3.2; }
  if (entry === 'tall-platform') { state.x = tallPlatform.x; state.z = tallPlatform.front + 4.6; }
  if (entry === 'platforms') {
    state.x = tallPlatform.x; state.z = tallPlatform.front - 0.42; state.groundY = tallPlatform.frontY;
  }
  if (entry === 'vault-angle') {
    state.x = vaultRail.x + Math.sin(steeringYaw) * 4.4;
    state.z = vaultRail.z + Math.cos(steeringYaw) * 4.4;
  }
  if (entry === 'stairs' || entry === 'ramp') {
    state.x = stairCourse.x;
    state.z = entry === 'stairs' ? stairCourse.front + 1.6 : studioRamp.back - 1.6;
  }
  if (sideEntry) {
    const target = entry === 'step' ? studioGround[1] : studioGround.find(p => p.kind === 'landing');
    state.x = target.x - target.w / 2 - 1.45;
    state.z = (target.front + target.back) / 2;
  }
  if (drill) { state.x = drill.x; state.z = drill.z; state.groundY = drill.y; }
  if (ruins) {
    const start=ruins.checkpoints[ruins.first];
    state.x=start.x ?? 0;
    state.z=start.z;
    state.groundY=start.y;
  } else if (stage && stage!==passages.slot) state.z=stage.front+3.1;
  if (entry === 'ledges') {
    const lip = ascentLedges[0];
    hangAt(state, surfaces.indexOf(lip), lip.x, lip.front, 0, -1, lip.frontY);
  }
  if(featured && entry==='playground'){
    const lane=params.get('line');
    state.x+=lane==='beam' || lane==='swing' ? -6 : lane==='slide' || lane==='jumps' ? 6 : 0;
    state.z=lane==='swing' || lane==='jumps' ? -31.58 : lane==='lazy' ? -38 : -20.91;
  }
  if(featured && coverPractice && params.get('line')==='corner'){
    state.x=quaySpawn.x+2.72;state.z=.22;
  }
  const duel=entry==='rival' && kit ? createDuel(state,kit) : undefined;
  const squad=team && kit ? createSquad(state,kit,block,roam,range===duelArena ? undefined : range) : undefined;
  if(squad)squad.outfits=outfits;
  if(route)showcase.startRoute(route,state,drop,kit);
  else if(drop)resetDrop(drop,state,kit);
  else if(practiceMarket){state.x=practiceMarket.x;state.z=practiceMarket.stages[0].z;}
  if(duel)duel.outfits=outfits;
  const people=populated && block?createPedestrians(block,squad?.plan):undefined;
  const walkers=people && pedestrianView(scene,people,cast.slice(1+opponents));
  const match=duel ?? squad;
  const reaction=match || lot || flight ? createReaction() : undefined;
  const duelView=match && createRivalView(scene,rivals,match,gearView.items,()=>{reset=true;},roam || !!route,beamFinish);
  state.combatMoves = Number(!!kit || !!block);
  if(lot)state.bodyClearance=.3;
  if(doors){
    const start=doors.entries.find(e=>e.kind===params.get('door'))??doors.entries[0];
    state.x=start.x;state.z=start.z+4.16;
  }
  if(block){
    state.x=entry==='heights'?(windowRun?windowStart:towerX):entry==='traffic'?5.25:entry==='crowd'?14:0;
    state.z=entry==='traffic'?.48:windowRun?1.8:entry==='heights'?0:roam?12.5:1;
    if(trampolines){
      const pad=block.surfaces.pads[params.get('pad')==='2' ? 1 : 0];
      state.x=pad.x;
      state.z=pad.back-4;
    }else if(sideWindow){
      state.x=sideWindow.x+wallSide*(sideWindow.w/2+RADIUS);
      state.z=sideWindow.z+wallSide*.26;
    }else if(climbStart==='stairs'){
      const tread=block.house.floors[6];
      state.x=tread.x+tread.w/2+1.5;
      state.z=(tread.front+tread.back)/2;
    }else if(climbStart==='blocks'){
      const blue=block.islands.find(p=>p.x===towerX);
      state.x=blue.x;
      state.z=blue.z-blue.d/2-4;
    }else if(entry==='heights' && params.has('roof')){
      state.x=towerX;
      state.z=block.house.crest-.6;
      state.groundY=2*level;
    }else if(balcony) {
      state.x=towerX+3.08;
      state.groundY=level;
      state.z=params.get('balcony')==='wall' ? -3.32 : -2.62;
    }
    document.body.classList.add('city');
  }
  if(world){
    state.x=atAirfield ? flight.current.x[HELI]+3.4 : streetStart.x;
    state.z=atAirfield ? airport.z-2.65 : streetStart.z;
    elevation=.21;
  }else if(flight){
    const i=entry==='helicopter'?HELI:PLANE;
    state.x=flight.current.x[i]+(i===PLANE?-3.4:3.4);
    state.z=-2.65;
  }
  if(motorPark)state.x=laneX;
  if(rollover)state.x=rolloverCars[0].x;
  state.cameraSprint = 1;
  state.forwardMantle = 1;
  const stageView=featured ? showcase.buildStage({scene,sky,floor,sun,renderer,grid,entry,yard,range,actor,drop,
    profile,match,kit,ruins,passageArt,route,origin:state.x,retry:()=>{reset=true;},opacity:duelCamera?.opacity,params}) : null;
  const spawn = { ...state }, spawnAngle = steeringYaw;
  const trial=ruins && (await import('./ruinsClock.js')).ruinsClock(scene,ruins,spawn,ghost,tops);
  const previous = { ...state }, display = { ...state };
  const review = import.meta.env.DEV && params.get('review')==='arms' ?
    (await import('./armReview.js')).armReview(renderer,scene,actor,gearView,floor,sky,entry) : undefined;
  const recorder = import.meta.env.DEV ? await (await import('./movementRecorder.js')).studioRecorder(entry) : undefined;
  let viewAngle = steeringYaw, viewPitch = elevation;
  let orbitYaw = viewAngle, orbitPitch = viewPitch, temporaryOrbit = false;
  const views = ['follow', 'orbit', 'side'];
  let view = 'follow';

  function orbitFromHere() {
    orbitYaw = viewAngle;
    orbitPitch = viewPitch;
  }
  function selectView(next) {
    if (next !== view && next === 'orbit') orbitFromHere();
    if (next !== 'orbit' && distance < 2.6) distance = 4.8;
    view = next;
    temporaryOrbit = false;
    for (const name of views) button(name).setAttribute('aria-pressed', String(name === next));
  }
  for (const name of views) button(name).onclick = () => {
    if (ruins && name==='follow') steeringYaw=spawnAngle;
    selectView(name);
  };
  if (entry === 'walls') distance = 5.45;
  if (entry === 'chain' && innerWidth > innerHeight) {
    // Show the arc and the next grip without turning the input heading.
    viewAngle = .99;
    viewPitch = .14;
    distance = 6.35;
    selectView('orbit');
  }
  if (params.get('view') === 'portrait') {
    viewAngle = steeringYaw + Math.PI + .48;
    viewPitch = .045;
    distance = 1.42;
    selectView('orbit');
  }
  if(racing)button('pace').disabled=true;
  button('pace').onclick = () => {
    halfSpeed = !halfSpeed;
    button('pace').setAttribute('aria-pressed', String(halfSpeed));
  };
  if(review && recorder?.replay)button('pace').click();

  const preset = params.get('gait');
  const strafeButton = button('strafe');
  if(ruins){
    button('follow').title='Recenter on the course. Drag to look around.';
    strafeButton.title='Toggle strafe or hold Q to face the camera heading';
  }
  let strafeToggle = false;
  function toggleStrafe() {
    strafeToggle = !strafeToggle;
    strafeButton.setAttribute('aria-pressed', String(strafeToggle));
  }
  strafeButton.onpointerdown = e => { if (e.button === 0) toggleStrafe(); };
  strafeButton.onclick = e => { if (e.detail === 0) toggleStrafe(); };
  let selectedPace = preset === 'walk' || preset === 'run' ? preset : 'jog';
  function selectPace(pace) {
    selectedPace = pace;
    button('walk').setAttribute('aria-pressed', String(pace === 'walk'));
    button('run').setAttribute('aria-pressed', String(pace === 'run'));
  }
  selectPace(selectedPace);
  button('walk').onclick = () => selectPace(selectedPace === 'walk' ? 'jog' : 'walk');
  button('run').onclick = () => selectPace(selectedPace === 'run' ? 'jog' : 'run');
  const keys = new Set();
  // Shift can already be down when the scene gains focus or reloads.
  // The next key event reports it even if its own keydown was missed.
  let shiftModifier = false;
  const bindings = document.getElementById('bindings');
  const drills = document.querySelector('#drill');
  const choice = document.getElementById('pad-drill');
  let drillIndex = drills.selectedIndex;
  function chooseDrill(index) {
    drillIndex = (index + drills.length) % drills.length;
    const option = drills.options[drillIndex];
    choice.textContent = option.value==='cover' ? option.text : option.parentElement.label+' · '+option.text;
  }
  function showBindings(open) {
    if (open) chooseDrill(drills.selectedIndex);
    bindings.hidden = !open;
    button('keys').setAttribute('aria-expanded', String(open));
  }
  button('keys').onclick = () => showBindings(!!bindings.hidden);
  const autoHurdle = button('auto-hurdle');
  autoHurdle.hidden = !!passages || !!climbing || arena || !!recorder?.replay;
  function showHurdleMode() {
    autoHurdle.ariaPressed = String(!!spawn.autoHurdle);
    autoHurdle.querySelector('b').textContent = spawn.autoHurdle ? 'On' : 'Off';
  }
  showHurdleMode();
  autoHurdle.onclick = () => {
    spawn.autoHurdle = Number(!spawn.autoHurdle);
    showHurdleMode();
    const url = new URL(location.href);
    if (spawn.autoHurdle) url.searchParams.set('autoHurdle', '1');
    else url.searchParams.delete('autoHurdle');
    history.replaceState(history.state, '', url);
  };
  canvas.addEventListener('pointerdown', () => showBindings(false));
  let lower = false, reset = false, gardensCleared = 0;
  const rooftop = !!kit && (entry==='traversal' || entry==='vertical' || entry==='roll' || entry==='shoulder');
  const hurdles = entry === 'vault' || entry === 'hurdle';
  if (passages || climbing || entry === 'gardens' || yard || ascent || corner || rooftop || momentum || hurdles)
    lesson.onpointerdown = () => { if (!momentum || runStage===FINISH || runStage===MISS) reset = true; };
  if (state.adventureMoves && !climbing && (!passages || ruins)) {
    document.querySelectorAll('[data-adventure]').forEach(el => el.hidden = false);
    button('lower').onclick = () => { lower = true; };
    button('jump').title = 'Jump, vault or release a bar. Release movement and Jump to hang (Space)';
    canvas.setAttribute('aria-label', canvas.getAttribute('aria-label') +
      ' Adventure controls. Jump alongside a wall to run along it. Release movement and Space at a ledge to hang. F lowers to a ledge. A and D shimmy. S or Down drops from a hang. Jump toward a bar to grab it. W and S swing. Space releases and C drops.');
  }
  if (passages && !ruins) {
    canvas.setAttribute('aria-label','Passages. Follow the arrows with W. S to back up or brake. A and D steer on the slope. R to retry.');
  }
  if (coverPractice) {
    canvas.setAttribute('aria-label','Cover sandbox. Hit all six targets. Move with WASD. Peek over teal blocks or around blue blocks. Space climbs out of cover. R reloads. Backspace resets the drill.');
  }
  if (climbing || ruins) {
    document.querySelectorAll('[data-climbing]').forEach(el=>el.hidden=false);
    button('jump').title=ruins ? 'Jump, release the rope or climb (Space)' : 'Grab a hold, then steer and press Space to climb';
    if(!ruins) canvas.setAttribute('aria-label','Climbing Studio. Walk to the orange grips. Space to grab. WASD to reach, hold Space to climb. C to drop. R to reset.');
  }
  if (ruins) canvas.setAttribute('aria-label','Cliffside Ruins. W to enter passages. Shift and W to sprint. Space to jump and release the rope. W, D, W around the bend. F to lower, D and Space to leap, S or C to drop. Board and exit on green. A for the detour or sprint straight and jump at gold. Hold Space to climb. Beyond the summit, jump between the swings, ride the lift, leap right across the breaking ledges and kick left off the wall. At the Bell Tower, sprint over both rails and run off the edge. Tap Space before landing to roll, on each upswing, at each wall panel and at the green flags on the zip line. In the Tideworks, lower with F, then tap S or C once per drop. Sprint and jump at the stripes. Use W and S on the rope and overhead beam. Jump on green to leave the waterwheel. T toggles time trials. R to restart.');
  const handled = /^(Key[WASDCQ]|Arrow(Up|Down|Left|Right)|(Shift|Alt)(Left|Right))$/;
  let jumpRequested = false, vaultRequested = false, crouchRequested = false;
  const crouch = createCrouchControl();
  const crouchButton = button('crouch');
  // The second finger won't generate a click while the stick is held.
  crouchButton.onpointerdown = e => { if (e.button === 0) crouchRequested = true; };
  crouchButton.onclick = e => { if (e.detail === 0) crouchRequested = true; };
  document.addEventListener('click', e => {
    if (e.detail > 0 && e.target instanceof HTMLButtonElement) canvas.focus({ preventScroll: true });
  });
  const jumpButton = button('jump');
  let jumpPointer = -1;
  jumpButton.onpointerdown = e => {
    if (e.button !== 0 || jumpPointer !== -1) return;
    jumpButton.setPointerCapture(e.pointerId);
    jumpPointer = e.pointerId;
    jumpRequested = true;
  };
  jumpButton.onlostpointercapture = e => { if (e.pointerId === jumpPointer) jumpPointer = -1; };
  jumpButton.onclick = e => { if (e.detail === 0) jumpRequested = true; };
  const vaultButton = button('vault');
  const carButton = button('drive'), resetCars = button('reset-cars');
  const driftButton=button('handbrake'),trafficButton=button('traffic');
  const assistButton=button('hover-assist'),bankLeft=button('bank-left'),bankRight=button('bank-right');
  let toggleAssist=false,holdLeft=false,holdRight=false;
  let holdCar=false,holdDrift=false,sendTraffic=false;
  function flightButtons(pilot) {
    const plane=pilot===PLANE;
    jumpButton.textContent=plane?'Pitch up':pilot===HELI?'Climb':'Jump';
    jumpButton.title=plane?'Hold to pull up (Space or ↓)':pilot===HELI?'Hold to climb (Space)':'Jump or climb (Space)';
    driftButton.textContent=plane?'Pitch down':pilot===HELI?'Descend':'Handbrake';
    driftButton.title=plane?'Hold to push over (C or ↑)':pilot===HELI?'Hold to descend (C)':'Hold while steering to drift (Shift)';
  }
  if(flight){
    flightButtons(flight.pilot);
    assistButton.onclick=()=>{toggleAssist=true;};
    bankLeft.onpointerdown=e=>{bankLeft.setPointerCapture(e.pointerId);holdLeft=true;};
    bankLeft.onlostpointercapture=()=>{holdLeft=false;};
    bankRight.onpointerdown=e=>{bankRight.setPointerCapture(e.pointerId);holdRight=true;};
    bankRight.onlostpointercapture=()=>{holdRight=false;};
    carButton.onclick=()=>{vaultRequested=true;};
    resetCars.hidden=false;resetCars.onclick=()=>{reset=true;};
    driftButton.onpointerdown=e=>{driftButton.setPointerCapture(e.pointerId);holdDrift=true;};
    driftButton.onpointerup=driftButton.onlostpointercapture=()=>{holdDrift=false;};
    const help=document.getElementById('flight-help');
    help.hidden=false;canvas.setAttribute('aria-describedby',help.id);
  }
  if(doors){
    carButton.onclick=()=>{vaultRequested=true;};
    resetCars.hidden=false;
    resetCars.onclick=()=>{reset=true;};
    document.getElementById('door-help').hidden=false;
  }
  if(lot){
    let flipGesture=false;
    carButton.onpointerdown=e=>{
      flipGesture=e.button===0 && lot.recoverable(state)>=0;
      if(flipGesture){
        carButton.setPointerCapture(e.pointerId);holdCar=true;
      }
    };
    carButton.onpointerup=carButton.onlostpointercapture=()=>{holdCar=false;};
    driftButton.onpointerdown=e=>{driftButton.setPointerCapture(e.pointerId);holdDrift=true;};
    driftButton.onpointerup=driftButton.onlostpointercapture=()=>{holdDrift=false;};
    trafficButton.onclick=()=>{sendTraffic=true;};
    resetCars.hidden=false;
    resetCars.onclick=()=>{reset=true;};
    // Releasing a long hold after the springs settle must not also enter.
    carButton.onclick=e=>{if(!flipGesture || !e.detail)vaultRequested=true;};
    document.getElementById('car-help').hidden=false;
  }
  vaultButton.onpointerdown = e => { if (e.button === 0) vaultRequested = true; };
  vaultButton.onclick = e => { if (e.detail === 0) vaultRequested = true; };
  let stickX = 0, stickY = 0, stickDown = 0, downTap = false;
  window.addEventListener('keydown', e => {
    if (e.target instanceof HTMLSelectElement) return;
    shiftModifier = e.shiftKey;
    if (e.code === 'ControlLeft' && !e.metaKey && !e.repeat) crouchRequested = true;
    if (e.metaKey || (e.ctrlKey && !/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(e.code))) return;
    if (!e.repeat && !e.altKey && recorder?.key(e.code)) { e.preventDefault(); return; }
    if (e.code==='KeyL' && !e.repeat && !e.altKey) { toggleMouseLook(); return; }
    if(motorPark && e.code==='KeyT' && !e.repeat){sendTraffic=true;return;}
    if (clock && e.code === 'KeyT' && !e.repeat) clock.toggle();
    if (trial && e.code === 'KeyT' && !e.repeat) trial.toggle();
    if (e.code === 'Escape') { releaseMouseLook(); showBindings(false); }
    if (e.key === '?' && !e.repeat) showBindings(!!bindings.hidden);
    if((flight || lot || doors) && (e.code==='Backspace' || ((driving() || flight?.bailed || flight?.dead) && e.code==='KeyR'))){
      if(!e.repeat)reset=true;
      e.preventDefault();return;
    }
    if (!driving() && !flight?.bailed && !flight?.dead && controls?.key(e)) { e.preventDefault(); return; }
    if (e.code==='KeyF' && flight?.pilot===HELI){
      if(!e.repeat)toggleAssist=true;
      e.preventDefault();return;
    }
    if (e.code === 'KeyR' || (state.adventureMoves && e.code === 'KeyF')) {
      if (!e.repeat) { if (e.code === 'KeyR') reset = true; else lower = true; }
      e.preventDefault(); return;
    }
    if (e.code === 'KeyE') {
      if (!e.repeat) { keys.add(e.code); vaultRequested = true; }
      e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
      if (!e.repeat) { keys.add(e.code); jumpRequested = true; }
      e.preventDefault();
      return;
    }
    const lateral=flight?.pilot>=0 && (e.code==='KeyZ' || e.code==='KeyX');
    if (!lateral && !handled.test(e.code)) return;
    if (e.code === 'KeyC' && !e.repeat) crouchRequested = true;
    if (state.action === HANG && !e.repeat && (e.code === 'KeyS' || e.code === 'ArrowDown')) downTap = true;
    keys.add(e.code);
    e.preventDefault();
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    shiftModifier = e.shiftKey;
  });
  const stick = document.querySelector('#stick');
  const nub = stick.querySelector('i');
  function releaseStick() { stickX = stickY = stickDown = 0; nub.style.transform = ''; }
  function releaseHeldInput() {
    releaseMouseLook();
    controls?.clear();
    lower = false;
    jumpPointer = -1;
    holdCar=holdDrift=sendTraffic=false;
    holdLeft=holdRight=toggleAssist=false;
    keys.clear(); shiftModifier = jumpRequested = vaultRequested = crouchRequested = downTap = false;
    releaseStick();
    endCameraDrag();
  }
  function releaseInput() {
    releaseHeldInput();
    crouch.reset();
    crouchButton.setAttribute('aria-pressed', 'false');
  }
  button('character').addEventListener('click', releaseHeldInput);
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInput(); });
  function steer(e) {
    const rect = stick.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2, dy = e.clientY - rect.top - rect.height / 2;
    const magnitude = Math.max(32, Math.hypot(dx, dy));
    stickX = dx / magnitude; stickY = -dy / magnitude;
    stickDown = Math.min(1, dy / 32);
    nub.style.transform = 'translate(' + stickX * 28 + 'px,' + -stickY * 28 + 'px)';
  }
  stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); steer(e); };
  stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) steer(e); };
  stick.onlostpointercapture = releaseStick;
  let cameraPointer = null, lastX = 0, lastY = 0;
  let captureClick = false;
  function endCameraDrag() {
    const id = cameraPointer;
    cameraPointer = null;
    captureClick = false;
    temporaryOrbit = false;
    if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function beginTemporaryOrbit() {
    if (view === 'orbit' || temporaryOrbit) return;
    orbitFromHere();
    temporaryOrbit = true;
  }
  const lookButton = button('mouse-look');
  let mouseLook = false;
  function releaseMouseLook() {
    if (!mouseLook) return;
    mouseLook = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    lookButton.ariaPressed = 'false';
    lookButton.textContent = 'Free look · L';
    lookButton.title = 'Move the mouse to look around without dragging';
    // A lock change can arrive after the next W or Space press.
    controls?.stop();
    endCameraDrag();
  }
  function cursorLook() {
    if (!mouseLook || document.pointerLockElement === canvas) return;
    lookButton.textContent = 'Cursor look · Esc';
    lookButton.title = 'Mouse capture unavailable. Move within the game window or press Escape to stop.';
  }
  function toggleMouseLook() {
    if (mouseLook) { releaseMouseLook(); return; }
    showBindings(false);
    if (view === 'side') selectView('follow');
    canvas.focus();
    mouseLook = true;
    lookButton.ariaPressed = 'true';
    lookButton.textContent = 'Release · Esc';
    lookButton.title = 'Press Escape or L to release the mouse';
    if (!canvas.requestPointerLock) { cursorLook(); return; }
    try { canvas.requestPointerLock()?.catch(cursorLook); }
    catch { cursorLook(); }
  }
  lookButton.onclick = toggleMouseLook;
  document.addEventListener('pointerlockerror', cursorLook);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) releaseMouseLook();
    else if (!mouseLook) document.exitPointerLock();
  });
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if (cameraPointer !== null || (e.button !== 0 && e.button !== 2)) return;
    canvas.focus();
    if(document.pointerLockElement!==canvas)canvas.setPointerCapture(e.pointerId);
    cameraPointer = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    // Reserve a plain click for entering play. A drag still steers, and
    // aiming first keeps the existing right + left button firing gesture.
    captureClick = e.pointerType === 'mouse' && e.button === 0 && !e.altKey && !mouseLook &&
      view === 'follow' && !controls?.focused() && (!!block || !kit?.selected || kit.holstered || driving());
    if (captureClick) e.preventDefault();
    if ((e.pointerType==='touch' || !controls?.startFocus(e)) && (e.button === 2 || e.altKey)) beginTemporaryOrbit();
  };
  function turnCamera(e, dx, dy) {
    if(driving())lookDelay=1.1;
    const aiming=!!controls?.aiming();
    // A second mouse button sends pointermove before mousedown.
    // Let the equipment handler see the chord before choosing an orbit.
    if (!aiming && (((e.buttons & 2) && (!kit?.selected || kit.holstered || driving())) ||
        (e.altKey && e.buttons))) beginTemporaryOrbit();
    const fine = aiming || (!driving() && kit && kit.carry.focus>.75 && !temporaryOrbit);
    const yawDelta = -dx * (fine ? .0034 : .008);
    const pitchDelta = dy * (fine ? .0029 : .006);
    if (temporaryOrbit || view === 'orbit') {
      orbitYaw += yawDelta;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + pitchDelta, -0.045, 0.95);
    } else {
      if (view === 'side') { steeringYaw = viewAngle; selectView('follow'); }
      steeringYaw += yawDelta;
      elevation = THREE.MathUtils.clamp(elevation + pitchDelta, kit?.selected ? -.56 : -.045, 0.95);
    }
  }
  // Pointer lock guarantees relative mouse events. Don't apply the same
  // motion a second time in browsers that also emit pointer events.
  let overScene = false;
  canvas.onmouseleave = () => { overScene = false; };
  canvas.onmousemove = e => {
    // With a free cursor, ignore travel from a toolbar back into the game.
    if (mouseLook && (overScene || document.pointerLockElement === canvas))
      turnCamera(e, e.movementX, e.movementY);
    overScene = true;
  };
  canvas.onpointermove = e => {
    if (mouseLook && e.pointerType === 'mouse') return;
    if (e.pointerId !== cameraPointer || !e.buttons) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (captureClick && Math.hypot(dx, dy) <= 5 && e.buttons === 1) return;
    captureClick = false;
    turnCamera(e, dx, dy);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => {
    if (e.pointerId !== cameraPointer) return;
    // Some browsers drop capture on the first motion after a second
    // button releases, even with the original focus button still down.
    if (e.type==='lostpointercapture' && controls?.aiming() && (e.buttons&2)) {
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const startLook = captureClick && e.type === 'pointerup' && e.button === 0 && !mouseLook;
    controls?.stop();
    endCameraDrag();
    if (startLook) toggleMouseLook();
  };
  canvas.addEventListener('wheel', e => {
    if(!driving() && controls && kit?.inventory && view==='follow' && !temporaryOrbit && !e.altKey)
      controls.cycle(Math.sign(e.deltaY));
    else distance = THREE.MathUtils.clamp(distance * Math.exp(e.deltaY * 0.001), view === 'orbit' ? .86 : 2.6, 8);
    e.preventDefault();
  }, { passive: false });

  let padOrbit = false;
  const gamepad = connectGamepad(labels => {
    for (const id of ['strafe','run','crouch','jump','lower','keys']) {
      button(id).dataset.key = labels ? labels[id === 'keys' ? 'menu' : id] : '';
    }
  }, !!kit);
  const pad = gamepad.input, padCue = gamepadCue(pad);
  let lookDelay=0,exitOffset=0,exitTime=0;
  const cover=kit?.cover;
  const pressed = (a, b) => Number(keys.has(a) || keys.has(b));
  const keyboardSide = () => pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft');
  const keyboardForward = () => forwardAxis(state, pressed('KeyW', 'ArrowUp'), pressed('KeyS', 'ArrowDown'));
  const shiftHeld = () => shiftModifier || keys.has('ShiftLeft') || keys.has('ShiftRight');
  const sprintSteering = () => shiftHeld() || (selectedPace==='run' && !!(keyboardForward() || keyboardSide()));
  const controls=kit && gearView && equipmentControls(canvas,kit,state,pad,parts,surfaces,gearView.icons,
    ()=>view==='follow' && !temporaryOrbit && !padOrbit,()=>{ if(view!=='follow') selectView('follow'); },()=>{reset=true;},()=>{vaultRequested=true;},sprintSteering,driving);
  const motorAudio=lot && (controls?.audio ?? soundBank(state));
  if(motorAudio && !controls){
    window.addEventListener('keydown',motorAudio.unlock,{once:true});
    window.addEventListener('pointerdown',motorAudio.unlock,{once:true});
  }
  function pollController(dt) {
    gamepad.poll();
    const pressed = pad.pressed;
    if (pressed & Pad.menu) {
      if (pad.autoRun) pad.stopSprint();
      showBindings(!!bindings.hidden);
      pad.dismiss();
    } else if (!bindings.hidden && pad.active) {
      if (pressed & Pad.lower) showBindings(false);
      else if (pressed & Pad.interact && !autoHurdle.hidden) autoHurdle.click();
      else if (pressed & Pad.down) button('character').click();
      else if (pressed & Pad.left) chooseDrill(drillIndex-1);
      else if (pressed & Pad.right) chooseDrill(drillIndex+1);
      else if (pressed & Pad.jump) {
        if (drillIndex !== drills.selectedIndex) {
          drills.selectedIndex = drillIndex;
          drills.dispatchEvent(new Event('change'));
        }
        showBindings(false);
      }
      pad.dismiss();
      return;
    }
    const controlsOpen = pad.active && !bindings.hidden;
    const free = !controlsOpen && !!(pad.held & Pad.orbit) && view !== 'orbit';
    if (free && !padOrbit) orbitFromHere();
    padOrbit = free;
    if (controlsOpen) return;
    if (!driving() && (pressed & (kit ? Pad.left : Pad.up))) button('compare').click();
    if (pressed & Pad.down) button('pace').click();
    if (!(flight?.pilot>=0) && (pressed & Pad.right) && !(kit?.selected && !kit.holstered && (pad.held & Pad.strafe))) {
      selectView('follow');
      steeringYaw = ruins ? spawnAngle : flight && flight.pilot>=0 ? flight.current.yaw[flight.pilot] : lot && driving() ? lot.d.yaw[lot.target] : state.yaw - Math.PI;
      distance = flight && (!world || flight.pilot>=0) ? 7.2 : lot ? 5.8 : trampolines ? 5.65 : ascent || corner || lab || arena ? 5.3 : yard || entry === 'walls' ? 5.45 : 4.8;
      elevation = lot ? lotPitch : ascent || corner ? .26 : lab || arena ? .18 : .21;
    }
    if (pressed & Pad.retry) reset = true;
    if (pad.yawRate || pad.pitchRate) {
      if(driving())lookDelay=1.1;
      if (padOrbit || temporaryOrbit || view === 'orbit') {
        orbitYaw += pad.yawRate * dt;
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + pad.pitchRate * dt, -.045, .95);
      } else {
        if (view === 'side') selectView('follow');
        const look = kit && kit.carry.focus>.2 ? .47 : 1;
        steeringYaw += pad.yawRate * dt * look;
        elevation = THREE.MathUtils.clamp(elevation + pad.pitchRate * dt * look, kit?.selected ? -.56 : -.045, .95);
      }
    }
  }
  function updateController() {
    if (recorder?.replay) {
      const recorded=recorder.playback(previous,state,kit);
      if(ruins)stepRuins(ruins,state,STEP);
      steeringYaw=recorded.steering[recorder.frame];
      elevation=recorded.pitchInput[recorder.frame];
      return;
    }
    state.autoHurdle = spawn.autoHurdle;
    const fell=ruins?.fell || route?.fell;
    if (reset || fell) {
      if(recorder?.trace?.pending)void recorder.save('landing');
      pad.consume(); pad.stopSprint();
      reset = false; exitTime=0; releaseInput();
      gardensCleared = bank = 0;
      runStage = READY;
      clock?.reset();
      if(doors){resetDoors(doors);Object.assign(doorAction,createDoorAction());selectView('follow');elevation=viewPitch=.08;distance=4.8;}
      if(lot){
        button('run').classList.remove('held');
        lot.reset();selectView('follow');elevation=viewPitch=lotPitch;distance=5.8;
        jumpButton.textContent='Jump';jumpButton.title='Jump or climb (Space)';
      }
      if(flight){
        resetFlight(flight);flightView.chase.reset();flightButtons(flight.pilot);
        selectView('follow');elevation=viewPitch=aerobatics?.195:.245;distance=7.2;lookDelay=0;
      }
      if(people)resetPedestrians(people);
      if (match) {match.reset();duelView.reset();}
      else if (kit) resetEquipment(kit, packed, unified);
      if (lab || arena) elevation=viewPitch=.18;
      if(block)elevation=viewPitch=trampolines ? .53 : .135;
      if(world){
        projectFleet(world);
        elevation=viewPitch=.21;distance=5.8;
      }
      Object.assign(state,spawn);
      if(drop)stageView.launch=false;
      if(route)showcase.startRoute(route,state,drop,kit,fell ? route.index : route.first);
      else if(drop)resetDrop(drop,state,kit);
      if(ruins) {
        const start=resetRuins(ruins,fell && !racing ? ruins.checkpoint : ruins.first);
        trial.reset?.();
        state.x=start.x ?? 0;
        state.z=start.z;
        state.groundY=start.y;
        elevation=viewPitch=.16;
      }
      Object.assign(previous,state);
      actor.releaseContacts(); npc?.releaseContacts();
      follow.reset();duelCamera?.reset();
      steeringYaw = route ? route.stages[route.index].yaw ?? 0 : spawnAngle;
      viewAngle = view === 'orbit' ? orbitYaw : steeringYaw;
      boom = aerobatics?15:distance;
      return;
    }
    if(match?.result && !((roam || route) && match.result>0)) {
      Object.assign(previous,state);
      if(squad)stepSquad(squad,state,kit,false);
      else stepDuel(duel,state,kit,false);
      return;
    }
    let side = keyboardSide() + stickX;
    const keysForward = keyboardForward();
    let forward = keysForward + stickY;
    const playing = bindings.hidden || !pad.active;
    const held = playing ? pad.held : 0;
    let taps = pad.consume(playing ? STEP : 0);
    if(people)stepPedestrians(people,state,lot?.d,squad);
    if(occupants){
      let count=0;
      if(people)for(let j=0;j<people.x.length;j++){
        occupants.x[count]=people.x[j];occupants.z[count++]=people.z[j];
      }
      if(squad)for(let j=0;j<squad.actors.length;j++)if(squad.health[j]){
        const a=squad.actors[j];
        occupants.x[count]=a.x;occupants.z[count++]=a.z;
      }
      occupants.count=count;
    }
    if(flight){
      const before=flight.pilot,transfer=flight.transfer;
      if((vaultRequested || (taps & Pad.interact)) && canUseAircraft() && useAircraft(flight,state,true)){
        controls?.clear();cover?.reset();pad.stopSprint();crouch.reset();
        crouchButton.ariaPressed='false';button('run').classList.remove('held');
        selectView('follow');lookDelay=portrait=0;
        vaultButton.hidden=true;
      }
      const transferring=transfer.index>=0;
      const plane=flight.pilot===PLANE;
      const up=jumpRequested || jumpPointer!==-1 || keys.has('Space') || !!(held & Pad.jump) || (plane && keys.has('ArrowDown'));
      const down=holdDrift || keys.has('KeyC') || !!(held & Pad.lower) || (plane && keys.has('ArrowUp'));
      const lift=up || down ? Number(up)-Number(down) : playing ? pad.throttle-pad.reverse : 0;
      const lateral=Number(holdRight || keys.has('KeyX') || !!(held & Pad.right))-Number(holdLeft || keys.has('KeyZ') || !!(held & Pad.left));
      const power=plane?Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+stickY:forward;
      const turn=side || (playing?pad.x:0),thrust=power || (playing?pad.forward:0);
      stepFlight(flight,thrust,turn,lift,lateral,toggleAssist || !!(taps & Pad.crouch));
      toggleAssist=false;
      if(transferring){
        Object.assign(previous,state);
        stepAircraftTransfer(flight,state,surfaces);
      }
      if(before!==flight.pilot){
        const seated=flight.pilot>=0;
        const {x,z,yaw}=state;
        if(!flight.bailed){Object.assign(state,spawn);state.x=x;state.z=z;state.yaw=yaw;}
        Object.assign(previous,state);
        actor.releaseContacts();npc?.releaseContacts();follow.reset();
        flightView.chase.reset();
        const heading=seated?(flight.pilot===PLANE?0:flight.current.yaw[flight.pilot]):
          flight.bailed?yaw-Math.PI:flight.current.yaw[before]+(before===PLANE?flight.side*.95:0);
        steeringYaw=viewAngle=heading;
        if(flight.bailed && before===HELI){
          // Look past the open side until a hovering rotor is clear of
          // the chase boom. A pure sideways jump would look through it.
          const d=flight.current,angle=d.yaw[HELI];
          const side=(x-d.x[HELI])*Math.cos(angle)-(z-d.z[HELI])*Math.sin(angle);
          viewAngle=angle+Math.sign(side)*.65;
          exitOffset=Math.atan2(Math.sin(viewAngle-heading),Math.cos(viewAngle-heading));
          exitTime=1.75;
        }
        elevation=viewPitch=seated?(flight.pilot===HELI?.26:.195):flight.bailed?.42:.245;
        distance=world && !seated && !flight.bailed ? 5.8 : 7.2;boom=seated?15:distance;
        flightButtons(flight.pilot);
      }
      const falling=flight.bailed || flight.dead;
      if(falling){
        Object.assign(previous,state);
        stepBailout(flight,state,jumpRequested || !!(taps & Pad.jump),turn,thrust);
        steeringYaw+=state.yaw-previous.yaw;
        if(!flight.bailed && !flight.dead){
          flightButtons(-1);
          if(world)distance=5.8;
        }
      }
      if(transferring || before>=0 || flight.pilot>=0 || falling){
        if(world){
          // Aircraft own this tick's controls. Continue the town without
          // leaving an invisible player standing at the boarding position.
          planTraffic(lot.traffic,lot.d,state,false,people);
          lot.tick(state,0,0,false,false,false,true);
          projectFleet(world);
          stepDoors(doors,0,Infinity,0,STEP,occupants);
        }
        // Continue the weapon clock through the dive with no queued fire.
        // The canopy owns both hands until the lines are fully slack.
        if (kit && falling && !flight.dead) {
          controls.clear();
          controls.step(steeringYaw,elevation,false,descentDraw(state.y,flight.parachute.fill));
        } else if (kit) advanceRocket(kit,STEP,parts,surfaces);
        jumpRequested=vaultRequested=crouchRequested=lower=false;
        return;
      }
    }
    if(doors && !driving() && !lot?.down){
      const y=state.groundY+state.y;
      const door=nearbyDoor(doors,state.x,y,state.z);
      if(door>=0 && (vaultRequested || (taps & Pad.interact))){
        if(cover && cover.active>=0)cover.reset();
        useDoor(doorAction,doors,door,state);
        vaultRequested=false;
        taps&=~Pad.interact;
      }
    }
    if(lot){
      const before=lot.stage;
      if(sendTraffic){lot.sendCar();sendTraffic=false;}
      const interact=vaultRequested || !!(taps & Pad.interact);
      if(interact && (!block || driving() || lot.nearest(state)>=0)){
        motorAudio?.unlock();
        vaultRequested=false;
        if(lot.interact(state)){
          controls?.clear();crouch.reset();pad.stopSprint();
          button('run').classList.remove('held');
          crouchButton.ariaPressed='false';
          selectView('follow');lookDelay=0;portrait=0;
        }
      }
      Object.assign(previous,state);
      const gas=playing && (pad.throttle || pad.reverse) ? pad.throttle-pad.reverse : forward;
      const brake=jumpRequested || jumpPointer!==-1 || keys.has('Space') || !!((held|taps)&Pad.jump);
      const hp=lot.health;
      const smashed=lot.course.smashed;
      const drift=holdDrift || shiftHeld() || !!(held & Pad.lower);
      const hold=holdCar || keys.has('KeyE') || !!(held & Pad.interact);
      if(lot.traffic)planTraffic(lot.traffic,lot.d,state,!driving(),people,squad);
      lot.tick(state,gas,side || (playing?pad.x:0),brake,drift,hold);
      if(world)projectFleet(world);
      const away=before!=='foot' || driving() || lot.down || !lot.health;
      if(squad && !squad.result)squad.hp=lot.health;
      if(away && doors)stepDoors(doors,state.x,state.groundY+state.y,state.z,STEP,occupants);
      if(lot.course.smashed>smashed){
        motorAudio?.play(CHIP,.65);motorAudio?.play(RING,.38);
      }
      // An in-flight rocket keeps travelling through entry and knockdown.
      if(kit && (before!=='foot' || driving() || lot.down || !lot.health)){
        const blast=kit.blast;
        advanceRocket(kit,STEP,parts,surfaces);
        if(kit.blast>blast)motorAudio?.at(BOOM,1,kit.impactX,kit.impactZ,viewAngle);
      }
      if(away && squad && kit){
        stepSquad(squad,state,kit,false,true);
        squad.damage.fill(0);
      }
      const d=lot.d;
      for(const v of lot.spawns)if(d.wreck[v.id] && d.blastAge[v.id]===0){
        if(lot.vehicle===v.id)motorAudio?.play(BOOM,1);
        else motorAudio?.at(BOOM,1,d.blastX[v.id],d.blastZ[v.id],viewAngle);
      }
      if(lot.health<hp)motorAudio?.play(HURT,.4);
      if(!lot.health || lot.down){if(hp!==lot.health)controls?.clear();jumpRequested=vaultRequested=crouchRequested=false;return;}
      if(before!=='foot' || driving()){
        jumpRequested=vaultRequested=crouchRequested=lower=false;
        if(lot.stage==='approach'){
          const yaw=lot.d.yaw[lot.target]+lot.side*Math.PI/2;
          steeringYaw+=Math.atan2(Math.sin(yaw-steeringYaw),Math.cos(yaw-steeringYaw))*.11;
          elevation=lotPitch;
        }
        if(before!==lot.stage && (lot.stage==='drive'||lot.stage==='foot')){
          const seated=lot.stage==='drive';
          const {x,z,yaw}=state;
          if(before!=='rollout')Object.assign(state,spawn,{x,z,yaw});
          else if(kit){
            resetCarry(kit.carry,kit.selected);
            Object.assign(kit.previous,kit.carry);
          }
          Object.assign(previous,state);
          if(before==='rollout'){
            // The car is still interpolating through its last occupied tick.
            // Start at the same point on the sill instead of skipping ahead.
            const i=lot.closing,d=lot.d;
            previous.x+=d.px[i]-d.x[i];
            previous.z+=d.pz[i]-d.z[i];
            previous.impactTime-=STEP;
          }
          actor.releaseContacts();npc?.releaseContacts();follow.reset();controls?.clear();
          steeringYaw=seated?lot.d.yaw[lot.target]:before==='rollout'?lot.d.yaw[lot.closing]:yaw-Math.PI;
          elevation=seated?(collisions?.53:ramps?.27:.32):lotPitch;
          jumpButton.textContent=seated?'Brake':'Jump';
          jumpButton.title=seated?'Hold to brake (Space)':'Jump or climb (Space)';
        }
        return;
      }
    }
    const analog = playing && !side && !forward && (pad.autoRun || pad.x !== 0 || pad.forward !== 0);
    if (analog) { side = pad.x; forward = pad.autoRun ? 1 : pad.forward; }
    if(drop?.bailed){
      Object.assign(previous,state);
      const dive=jumpRequested || !!(taps & Pad.jump);
      if(dive || side || forward || stageView.launch){
        drop.started=true;
        stageView.launch=false;
      }
      descend(drop,state,side,forward,keys.has('Space') || !!(held & Pad.jump) || jumpPointer!==-1);
      if(route)showcase.stepRoute(route,state,match,kit,drop);
      if(!drop.bailed){
        follow.reset();
        steeringYaw=viewAngle=0;
        elevation=viewPitch=.188;
      }
      crouchRequested=jumpRequested=vaultRequested=lower=downTap=false;
      return;
    }
    // Let a held sprint settle beyond the finish stripe. A new input
    // can explore the landing or return for another look at the ledge.
    if(route?.finished && route.brake){
      if(Math.hypot(side,forward)<.1)route.brake=false;
      side=forward=0;
    }
    if(controls?.turnRequested() && !forward && cover && cover.corner>=0)forward=1;
    // Project free movement onto the last displayed camera axes, including
    // orbit and side views. A grip or passage owns its traversal controls.
    const angle = state.action===CLIMB ? state.yaw-Math.PI :
      ruins && !state.action ? viewAngle : steeringYaw;
    const manualStrafe = strafeToggle || keys.has('KeyQ') || !!(held & Pad.strafe);
    const aiming = controls?.prepare(playing ? (lot && lot.recoverable(state)>=0?taps & ~Pad.interact:taps) : 0,held,manualStrafe,temporaryOrbit || padOrbit || view!=='follow');
    const armed=!!kit?.selected && !kit.holstered;
    let pace = analog ? 'jog' : selectedPace;
    if (keys.has('AltLeft') || keys.has('AltRight')) pace = 'walk';
    else if (shiftHeld() || (analog && pad.sprinting)) pace = 'run';
    // Aim goes into the authored lateral gaits. Keep the sprint
    // input held so releasing aim flows straight back into the run.
    if (aiming && pace==='run' && !state.action && !state.balance) pace='jog';
    const focused=manualStrafe || controls?.focused();
    const mode=armed ? (focused ? 'aim' : (aiming || pace!=='run') ? 'combat' : 'sprint')
      : manualStrafe ? 'strafe' : 'adventure';
    strafeButton.classList.toggle('held', !!focused);
    const runText=pad.autoRun ? 'Auto-run' : 'Run';
    if(button('run').textContent!==runText)button('run').textContent=runText;
    button('run').classList.toggle('held', pace==='run');
    const jump = jumpRequested || !!(taps & Pad.jump);
    // At speed A / × is a travelling jump. A deliberate step vault
    // remains available from a standstill or a slow approach.
    const padStep = state.speed <= STEP_PUSH_SPEED && !(pace === 'run' && (side || forward));
    const crouchTap = crouchRequested || !!(taps & Pad.crouch);
    Object.assign(previous, state);
    const operating=doors && stepDoorAction(doorAction,doors,state,parts,surfaces,occupants);
    if(operating)crouch.reset();
    const down = analog ? pad.rawY : Math.max(stickDown, downTap && !pressed('KeyW', 'ArrowUp') ? 1 : -keysForward);
    const low = !operating && crouch.update(state, crouchTap, pace === 'run', jump, down, analog ? pad.rawX : side);
    downTap = false;
    const heldJump=keys.has('Space') || jumpPointer !== -1 || !!(held & Pad.jump);
    const lowerPad=!!(taps & Pad.lower) || (!kit && !!(taps & Pad.interact));
    const entering=cover && cover.active<0;
    const vault=(vaultRequested && (!cover || entering)) || !!(padStep && state.stepVaultReady && taps & Pad.jump);
    const trace=recorder?.trace;
    if(trace){
      const t=trace.input;
      t.side=side; t.forward=forward; t.shift=Number(shiftHeld()); t.pad=Number(pad.active);
      t.pace=pace==='run'?2:pace==='jog'?1:0;
      t.mode=mode==='sprint'?4:mode==='aim'?3:mode==='combat'?2:mode==='strafe'?1:0;
      t.steering=angle; t.pitchInput=elevation;
      t.jumpTap=Number(jump); t.jumpHeld=Number(heldJump);
      t.crouchTap=Number(crouchTap); t.low=Number(low);
      t.vault=Number(vault); t.lower=Number(lower || lowerPad);
      t.aimInput=Number(!!aiming); t.coverInput=0;
    }
    if(!operating && cover && kit && moveInCover(cover,state,kit,parts,surfaces,angle,side,forward,!!aiming,
      vaultRequested || lowerPad,jump,heldJump,low,controls.swapping(),
      keys.has('KeyE') || !!(held & Pad.lower) || controls.holdingCover())){
      steeringYaw+=cover.align;
      if(trace)trace.input.coverInput=1;
      if(entering){
        pad.stopSprint();
      }
    }else if(!operating){
      const x=side*Math.cos(angle)-forward*Math.sin(angle);
      const z=-side*Math.sin(angle)-forward*Math.cos(angle);
      // Leave the runner and all moving supports at tick zero until the
      // first input. A retry and the previous best start in phase.
      if(!racing || trial.advance(x,z,angle+Math.PI,pace,jump,low,vault,lower || lowerPad,heldJump,mode)){
        stepWalker(state,x,z,STEP,pace,jump,angle+Math.PI,low,parts,surfaces,vault,lower || lowerPad,heldJump,mode);
        if(ruins)stepRuins(ruins,state,STEP);
        if(racing)trial.tick();
      }
    }
    const swapSide=controls?.swapping() && kit.side;
    const priorShots=kit?.shots;
    const diving = atDive(state) && !state.groundY && state.y > 0;
    const onBoard=route?.diveZ!==undefined && Math.abs(state.groundY-route.top)<.01;
    const drawLimit = diving ? descentDraw(state.y,0) : onBoard && !aiming ? 0 : undefined;
    controls?.step(angle,elevation,operating || flight?.parachute.fill>0,drawLimit);
    if(people && kit?.shots!==priorShots)startle(people,state.x,state.z);
    if(match && kit) {
      const hp=match.hp;
      const begin=!!((drop && !drop.line) || (featured && kit.shots!==priorShots) || side || forward || jump || aiming || (block && kit.shots!==priorShots) || (cover && cover.active>=0) || duelView.begin());
      if(squad){
        const market=block?.market;
        const alert=roam && market ? (Math.abs(state.x-market.x)<market.w/2 &&
          Math.abs(state.z-market.z)<market.d/2+.4 || kit.shots!==priorShots) : begin;
        stepSquad(squad,state,kit,alert,!!(roam || route) && squad.result>0);
        // Damage columns are consumed once, even on the tick before
        // boarding, when the next player equipment step may be skipped.
        if(lot){
          squad.damage.fill(0);
          if(squad.hp<lot.health)lot.injure(lot.health-squad.hp);
        }
        for(let i=0;i<squad.fired.length;i++)if(squad.fired[i]){
          const a=squad.actors[i];
          controls.enemyShot(squad.guns[i],a);
          if(people)startle(people,a.x,a.z);
        }
      }else if(duel){
        const before=duel.shots;
        stepDuel(duel,state,kit,begin);
        if(before!==duel.shots)controls.enemyShot(duel.gun,duel.rival);
      }
      if(hp!==match.hp)controls.hurt();
    }
    steeringYaw += wallSteering(previous,state)+(kit?.pan ?? 0);
    if(route)showcase.stepRoute(route,state,match,kit,drop,swapSide && swapSide!==kit.side);
    clock?.tick(previous, state);
    lower = false;
    if (state.action === CLIMB || state.action === LOWER || state.action === HANG || previous.action === LEDGE_JUMP && state.action !== LEDGE_JUMP) {
      // The descent ledges face back along the course. Their inspection
      // turn belongs to the camera and must not reverse W after a drop.
      const face=ruins && faceAt(surfaces,state.face);
      const backwardLedge=ruins && (face===ruins.crossing.balcony || face===ruins.crossing.lip || face===ruins.tide.entry || face===ruins.tide.rim);
      steeringYaw=backwardLedge && state.nz>0 ? 0 : state.yaw-Math.PI;
    }
    crouch.afterStep(state);
    if(trace){
      trace.input.selected=kit?.selected ?? 0;
      trace.input.holstered=Number(!!kit?.holstered);
      if(trace.sample(previous,state,kit?.carry))void recorder.save('landing');
    }
    if (crouchButton.ariaPressed !== String(crouch.active)) crouchButton.ariaPressed = String(crouch.active);
    const catching = state.vaultOnto === CLIMB_ONTO && state.vaultTime < GRIP_TIME;
    if (!flight && !lot && !lab && !arena && (drill || state.action || catching || state.climbReady || entry === 'platforms' || entry === 'tall-platform')) {
      if (entry === 'gardens' && !state.y && previous.y && !state.action && state.vaultTime === VAULT_END)
        gardensCleared = advanceGardens(gardensCleared, state.x, state.z, state.groundY);
      if (momentum) runStage = momentumStep(runStage,state);
      const cue = momentum && atMomentumMark(runStage,state.z) ? 'ready' : linkCue(state, entry, route?.approachX);
      const touch=coarse.matches && !pad.active;
      const next = ruins ? padCue(ruinsHint(ruins,state,touch) ?? instruction(state,'',surfaces,touch,'climbing')) :
        passages ? padCue(passageHint(state,passages,touch)) : momentum ? padCue(momentumCue(runStage,coarse.matches && !pad.active)) :
        entry==='footwork' && armed ?
        (pad.active ? 'Reverse the left stick. Hold '+pad.labels.strafe+' to aim.' :
          coarse.matches ? 'Reverse the stick. Tap Aim to zoom.' : 'Switch D to A. Hold Shift to sprint or Q to aim.') :
        padCue(instruction(state, drill?.hint ?? '', surfaces, coarse.matches && !pad.active, entry, cue, gardensCleared));
      lesson.hidden = !next;
      const face = faceAt(surfaces,state.face);
      const panel = isWallPanel(face) ? face.panel : canyonWalls.indexOf(face);
      const kick = state.action === WALL && panel >= 0 && panel < 2 && state.actionTime >= .14;
      if (passages) lesson.classList.toggle('retry',touch && (ruins ? showingFinish(ruins,state) : state.groundY+state.y<.1));
      if (climbing) lesson.classList.toggle('retry',coarse.matches && !state.y && !state.action && state.groundY>0);
      if (yard) lesson.classList.toggle('retry',coarse.matches && !state.y && (!state.groundY || -state.z>=yardFinish));
      if (momentum) lesson.classList.toggle('retry',coarse.matches && (runStage===FINISH || runStage===MISS));
      if (rooftop || hurdles || armedDrop || entry==='bridge') lesson.classList.toggle('retry',coarse.matches && next==='Tap to retry');
      lesson.classList.toggle('release', ruins && state.z<=ruins.tide.entry.front ? tideReady(ruins.tide,state) :
        ruins && state.z<=ruins.bell.approach.front ?
        bellReady(ruins.bell,state) : onUpswing(state) || kick || cue === 'ready');
      if (ascent || corner) lesson.classList.toggle('retry',coarse.matches && !state.y &&
        (!state.groundY || state.groundY === (corner ? turnLips[1] : ascentLedges[3]).frontY));
      if (entry === 'gardens') lesson.classList.toggle('retry', coarse.matches && !state.y &&
        (!state.groundY || state.z <= gardenDecks[4].front + .09));
      if (lesson.textContent !== next) lesson.textContent = next;
    } else if(!flight && !lot && !doors && !coverPractice)lesson.hidden = true;
    vaultButton.hidden = !state.stepVaultReady || pad.active;
    const lip=ruins && state.action===HANG && faceAt(surfaces,state.face);
    const transfer=lip && (lip.gripOnly || state.nz>0 && lip===ruins.crossing.balcony);
    const actionLabel = state.action === HANG && (transfer || Math.abs(side) > .5 || forward < -.5) ? 'Jump' :
      state.action === CLIMB || state.action === HANG || state.climbFace >= 0 || state.climbReady || catching ? 'Climb' :
      state.vaultReady || (pad.active && padStep && state.stepVaultReady) ? 'Vault' : 'Jump';
    if (jumpButton.textContent !== actionLabel) jumpButton.textContent = actionLabel;
    jumpRequested = vaultRequested = crouchRequested = false;
  }

  const showRate=params.get('fps')==='1';
  let scale;
  function resize() {
    const ratio=Math.min(devicePixelRatio,2);
    scale=lot || flight ? createRenderScale(ratio) : undefined;
    renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
  }
  window.addEventListener('resize', resize);
  resize();
  status.hidden = true;
  const panels = document.getElementById('panels');
  let comparison = false;
  let npc;
  let loadingNpc;
  async function setComparison(enabled) {
    comparison = enabled;
    button('compare').setAttribute('aria-pressed', String(enabled));
    status.hidden = true;
    if (!enabled) {
      panels.hidden = true;
      npc?.releaseContacts();
      return;
    }
    if (!npc) {
      status.textContent = 'Loading practice dummy…';
      status.hidden = false;
      try {
        loadingNpc ??= loadPracticeDummy().then(actor => {
          npc = actor;
          npc.model.visible = false;
          scene.add(npc.model);
        });
        await loadingNpc;
      } catch {
        loadingNpc = undefined;
        if (comparison) {
          comparison = false;
          button('compare').setAttribute('aria-pressed', 'false');
          status.textContent = 'Could not load practice dummy. Select Compare NPC to retry.';
        }
        return;
      }
    }
    status.hidden = true;
    panels.hidden = !comparison;
  }
  button('compare').onclick = () => { void setComparison(!comparison); };
  if (params.get('compare') === '1') void setComparison(true);
  const p = new THREE.Vector3();
  const head = actor.model.getObjectByName('head'), hips = actor.model.getObjectByName('hips');
  const face = actor.model.getObjectByName('studio-runner');
  let portrait = 0, bank = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let last = performance.now(), accumulated = 0, boom = aerobatics?15:distance;
  function placeStudio(x,y,z){
    worldView?.update(viewAngle,x,z,accumulated/STEP);
    sky.position.set(x,y+31*sky.scale.y,z);
    grid.userData.runner.set(x,y,z);
    sun.target.position.copy(grid.userData.runner);
    sun.position.set(x-8,y+14,z+6);
    floor.position.set(Math.round(x/4)*4,0,Math.round(z/4)*4);
  }
  function flyView(model,dt){
    const boarding=flight.transfer.index>=0;
    if(boarding)flightView.transferCamera.capture(camera,focus);
    const plane=flight.pilot===PLANE;
    const crashed=flight.impact;
    const heli=flight.pilot===HELI && !crashed;
    const yaw=heli?flightView.helicopter.yaw:0,inspect=temporaryOrbit || padOrbit || view==='orbit';
    lookDelay=Math.max(0,lookDelay-dt);
    if(!lookDelay && cameraPointer===null && !inspect){
      const delta=Math.atan2(Math.sin(yaw-steeringYaw),Math.cos(yaw-steeringYaw));
      steeringYaw+=delta*(1-Math.exp(-10*dt));
    }
    const target=inspect?orbitYaw:view==='side'?yaw+Math.PI/2:steeringYaw;
    viewAngle+=Math.atan2(Math.sin(target-viewAngle),Math.cos(target-viewAngle))*(1-Math.exp(-15*dt));
    const landing=flight.pilot===HELI && flight.gate[HELI]===lanes[HELI].gates.length && !flight.complete[HELI];
    const pitch=inspect?orbitPitch:view==='side'?.012:crashed?.78:elevation+(landing?.31:0);
    viewPitch=crashed?pitch:THREE.MathUtils.damp(viewPitch,pitch,6,dt);
    eye.set(Math.sin(viewAngle)*Math.cos(viewPitch),Math.sin(viewPitch),Math.cos(viewAngle)*Math.cos(viewPitch));
    focus.copy(heli?flightView.helicopter.position:model.position);
    // At steep attitudes the rotor and long tail sweep vertically through
    // the frame. Ease back while keeping the horizon level for the pilot.
    const q=model.quaternion;
    const tilt=heli?THREE.MathUtils.smoothstep(q.x*q.x+q.z*q.z,.06,.36):0;
    focus.y+=inspect || view==='side'?1.56:2.7-tilt;
    const aspect=canvas.clientWidth/canvas.clientHeight;
    let desired=Math.max(9,distance*2.05,14.2/aspect);
    desired+=tilt*Math.max(0,19.5-desired);
    if(crashed){
      const age=flight.wrecks[flight.pilot].age;
      desired+=Math.min(1,age*.8)*Math.max(12,16/aspect);
      focus.y=model.position.y;
      flightView.chase.crashFrame(eye,camera,flight.current.yaw[flight.pilot],dt);
    }else if(plane){
      flightView.chase.frame(flight,accumulated/STEP,dt,eye,focus,camera.up,inspect || view==='side'?0:1.05);
    }
    // Keep the boom above the ground during steep rotations near the strip.
    if(plane && focus.y+eye.y*desired<.24){
      const minY=Math.max(-1,(.24-focus.y)/desired);
      const horizontal=Math.sqrt(1-minY*minY)/Math.max(1e-6,Math.hypot(eye.x,eye.z));
      eye.set(eye.x*horizontal,minY,eye.z*horizontal);
    }
    if(boarding){
      desired=flightView.transferCamera.frame(flight,flightView.progress,focus,eye,aspect);
      camera.up.set(0,1,0);
    }
    const obstacles=crashed?crashParts:viewParts;
    let clear=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,desired,obstacles,surfaces,true);
    if(!boarding && clear<9){
      // Lift the boom over the other aircraft or a nearby hangar.
      eye.y=Math.max(eye.y,1.5);eye.normalize();
      clear=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,desired,obstacles,surfaces,true);
    }
    boom=boarding?clear:Math.min(clear,THREE.MathUtils.damp(boom,clear,9,dt));
    camera.position.copy(focus).addScaledVector(eye,boom);
    camera.lookAt(focus);
    camera.up.set(0,1,0);
    camera.aspect=aspect;
    camera.fov=THREE.MathUtils.damp(camera.fov,49,10,dt);
    camera.updateProjectionMatrix();
    placeStudio(focus.x,model.position.y,focus.z);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,canvas.clientWidth,canvas.clientHeight);
    renderer.render(scene,camera);
  }
  function canUseAircraft(){
    return !world || (lot.stage==='foot' && lot.health && !lot.down && doorAction.stage==='idle');
  }
  function showFlight(){
    const f=flight,i=f.pilot,d=f.current,seated=i>=0;
    const near=seated?i:nearestAircraft(f,state),busy=f.transfer.index>=0;
    document.body.classList.toggle('driving',seated);
    document.body.classList.toggle('flying',seated);
    document.body.classList.toggle('bailout',f.bailed);
    document.body.classList.toggle('fatal-fall',f.dead);
    carButton.hidden=busy || (seated?!canExit(f):near<0);
    driftButton.hidden=busy || !seated || f.impact;
    jumpButton.hidden=busy || f.dead || (seated && f.impact);
    feedback.hidden=!f.dead;
    if(f.dead && feedback.textContent!=='You died')feedback.textContent='You died';
    const touch=coarse.matches && !pad.active;
    const helicopter=i===HELI && !busy && !f.impact;
    assistButton.hidden=!helicopter;
    bankLeft.hidden=bankRight.hidden=!helicopter || !touch;
    if(helicopter){
      const mode=(pad.active?pad.labels.crouch+' · ':touch?'':'F · ')+(f.hoverAssist?'Hover assist':'Manual');
      if(assistButton.textContent!==mode)assistButton.textContent=mode;
      assistButton.ariaPressed=String(f.hoverAssist);
    }
    const key=pad.active?pad.labels.interact+' · ':touch?'':'E · ';
    const action=key+(canBail(f)?'Jump out':seated?'Exit':near===PLANE?'Fly airplane':'Fly helicopter');
    if(carButton.textContent!==action)carButton.textContent=action;
    let hint='';
    if(busy)hint=f.transfer.exiting?'Stepping out':f.transfer.approach?'Approaching cockpit':'Boarding';
    else if(f.dead)hint=touch?'Tap Reset to try again':(pad.active?pad.labels.retry:'R')+'  ·  Try again';
    else if(f.bailed){
      const open=f.parachute.open;
      const toggle=open?'Close parachute':'Open parachute';
      if(jumpButton.textContent!==toggle){
        jumpButton.textContent=toggle;jumpButton.title=toggle+' (Space)';
      }
      const jump=pad.active?pad.labels.jump:touch?'Tap':'Space';
      hint=open?(touch || pad.active?'Steer with the stick':'A/D steer  ·  W/S glide  ·  Space to close'):
        touch?'Open parachute before landing':jump+'  ·  Open parachute before landing';
    }
    else if(!seated && f.noticeTime)hint=f.notice;
    else if(!seated && near<0 && (f.wreck.active || f.wrecks[HELI].active))hint='Aircraft wrecked  ·  Reset to fly again';
    else if(!seated)hint=near<0?'Approach a cockpit to fly':near===PLANE?'Gull 172  ·  Runway 36':'Luma 6  ·  Helipad';
    else if(f.impact)hint='Impact  ·  Reset to try again';
    else if(f.noticeTime)hint=f.notice;
    else if(i===PLANE && f.plane.stall)hint='Stall  ·  Ease off pitch and add power';
    else if(i===PLANE && !f.plane.grounded && f.vy[i]<-5 && d.y[i]<18)hint='Low altitude  ·  Level wings and pull up';
    else if(i===HELI && !f.hoverAssist)hint=pad.active?'Left stick pitch / turn  ·  D-pad bank  ·  Triggers lift':
      touch?'Bank to steer sideways · Tap Manual to resume hover assist':'W/S pitch  ·  A/D turn  ·  Z/X bank  ·  Space/C lift  ·  F to hover';
    else if(f.complete[i])hint=canExit(f) && !canBail(f)?'Landing complete  ·  Exit or fly again':'Free flight  ·  Reset to repeat the course';
    else if(i===PLANE){
      const stick=pad.active || touch;
      if(f.plane.grounded)hint=f.gate[i]===lanes[i].gates.length?(stick?'Pull back to brake':'Hold S to brake'):
        d.speed[i]<takeoffSpeed?(stick?`Push forward to ${takeoffSpeed*3.6} km/h`:`W power  ·  At ${takeoffSpeed*3.6} km/h pull up with Space`):
        pad.active?'Squeeze RT to lift off':touch?'Tap Pitch up to lift off':'Tap Space to lift off';
      else if(!f.airStart && f.gate[i]===lanes[i].gates.length)hint=stick?'Pull back to cut power and land':'Hold S to glide and brake  ·  Space to flare';
      else if(pad.active)hint='Left stick power / roll  ·  RT / LT pitch  ·  D-pad rudder';
      else if(touch)hint='Stick power and roll  ·  Hold Pitch up for a loop';
      else hint='W/S power  ·  A/D roll  ·  Space/C pitch  ·  Z/X rudder';
    }else if(!world && f.gate[i]<lanes[i].gates.length && d.z[i]<lanes[i].gates[f.gate[i]][0]){
      hint='Missed ring  ·  Circle back or reset';
    }else{
      const goal=f.gate[i]===lanes[i].gates.length;
      hint=goal ? (d.z[i]>padZ+22?'Approach the far pad':
        pad.active?'Release stick  ·  LT to land':touch?'Release stick  ·  Descend onto H':'Release W  ·  Hold C to land on H'):
        !world && d.y[i]<5 ? (pad.active?'Hold RT to climb to 9 m':touch?'Hold Climb to reach 9 m':'Hold Space to climb to 9 m'):
        pad.active?'Left stick to fly  ·  D-pad bank  ·  RT / LT altitude':touch?'Use the stick to fly · Bank to move sideways':
        'W/S forward and back  ·  A/D turn  ·  Z/X bank  ·  Space/C altitude';
    }
    lesson.hidden=false;
    if(lesson.textContent!==hint)lesson.textContent=hint;
  }
  function driveView(model,dt){
    const {target:vehicle,d,stage,side}=lot,speed=Math.abs(d.speed[vehicle]),yaw=model.rotation.y;
    const t=lot.progress(accumulated/STEP);
    const rollout=stage==='rollout',changing=stage!=='drive' && !rollout;
    const release=rollout?THREE.MathUtils.smoothstep(t,.25,1):0;
    const away=rollout?0:1-THREE.MathUtils.smoothstep(t,.83,1);
    const inspect=temporaryOrbit || padOrbit || view==='orbit';
    lookDelay=Math.max(0,lookDelay-dt);
    if(!lookDelay && cameraPointer===null && !inspect && speed>.3){
      const offset=Math.atan2(Math.sin(yaw-steeringYaw),Math.cos(yaw-steeringYaw));
      steeringYaw+=offset*(1-Math.exp(-9*dt));
    }
    const target=inspect?orbitYaw:view==='side'?yaw+side*Math.PI/2:
      changing?yaw+side*away*(1.08+.49*(1-THREE.MathUtils.smoothstep(t,0,.32))):steeringYaw;
    viewAngle+=Math.atan2(Math.sin(target-viewAngle),Math.cos(target-viewAngle))*(1-Math.exp(-15*dt));
    const jump=THREE.MathUtils.smoothstep(model.position.y,0,5);
    viewPitch=THREE.MathUtils.damp(viewPitch,Math.max(.04,inspect?orbitPitch:changing?.22:rollout?.32:elevation+.25*jump),12,dt);
    eye.set(Math.sin(viewAngle)*Math.cos(viewPitch),Math.sin(viewPitch),Math.cos(viewAngle)*Math.cos(viewPitch));
    focus.copy(model.position);
    focus.y-=Math.min(1,1-Math.cos(model.rotation.z))*.68;
    focus.y+=inspect ? .85+.08*away : 1.1-.17*away;
    const lateral=side*away*(1.32-.58*THREE.MathUtils.smoothstep(t,0,.58))*
      (inspect?Math.abs(Math.sin(viewAngle-yaw)):1);
    focus.x+=Math.cos(yaw)*lateral;focus.z-=Math.sin(yaw)*lateral;
    if(release){
      const offset=side*(carTypes[lot.spawns[vehicle].body].width/2+releaseGap-(inspect?0:.46));
      focus.x+=(Math.cos(yaw)*offset+Math.sin(yaw)*releaseZ)*release;
      focus.z+=(-Math.sin(yaw)*offset+Math.cos(yaw)*releaseZ)*release;
    }
    const aspect=canvas.clientWidth/canvas.clientHeight;
    const motion=reducedMotion.matches?0:Math.min(1,speed/24);
    // Show both bumpers and the second impact beyond the SUV in this drill.
    const pullback=(carDisabled(d,vehicle)?1.2*(1-release):0)+(collisions?2.3*(1-away)*(1-release):0)+jump*2.3;
    const framing=inspect?Math.max(4.1,distance+.5-away*1.55):Math.max(5.3,distance+.5)+pullback-away*1.55;
    const desired=framing+motion+Math.max(0,1/aspect-1)*2;
    // In a tight parking gap, lift the boom over the neighbouring roof
    // before it can retract inside the occupied car.
    let clear=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,desired,viewParts,surfaces,!!doors);
    if(clear<3.6){
      eye.y=Math.max(eye.y,.85);
      eye.normalize();
      clear=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,desired,viewParts,surfaces,!!doors);
    }
    boom=Math.min(clear,THREE.MathUtils.damp(boom,clear,9,dt));
    camera.position.copy(focus).addScaledVector(eye,boom);
    camera.lookAt(focus);
    camera.aspect=aspect;
    camera.fov=THREE.MathUtils.damp(camera.fov,50+6*motion-12*away,9,dt);
    camera.updateProjectionMatrix();
    if(duelView){
      camera.updateMatrix();
      duelView.show(accumulated/STEP,dt,camera,state,carried,'',false);
    }
    placeStudio(focus.x,model.position.y,focus.z);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,canvas.clientWidth,canvas.clientHeight);
    renderer.render(scene,camera);
  }
  const feedback=document.getElementById('car-alert');
  function showCars(){
    if(!lot)return;
    const i=lot.target,right=lot.recoverable(state),near=i<0?lot.nearest(state):i;
    driftButton.hidden=lot.stage!=='drive' || carDisabled(lot.d,i) || !lot.health;
    driftButton.classList.toggle('held',i>=0 && !!lot.d.handbrake[i]);
    trafficButton.hidden=!motorPark || i>=0 || lot.course.released || !lot.health;
    document.body.classList.toggle('knocked',lot.down || !lot.health);
    const busy=i>=0 && lot.stage!=='drive';
    document.body.classList.toggle('driving',i>=0);
    panels.hidden=i>=0 || !comparison || !npc;
    document.body.classList.toggle('boarding',busy);
    const flying=i>=0 && lot.d.airborne[i],climbing=i>=0 && lot.d.ramp[i];
    carButton.hidden=!lot.health || (near<0 && right<0) || busy || !!flying || !!climbing;
    const key=pad.active?pad.labels.interact:coarse.matches?'':'E';
    const d=lot.d,escape=i>=0 && carDisabled(d,i);
    const action=right>=0?(key?'Hold '+key+' · Flip':'Hold to flip')+(lot.righting?' '+Math.floor(lot.righting*100)+'%':''):(key?key+' · ':'')+(escape?'Escape':lot.moving?'Roll out':i>=0?'Exit':'Drive');
    if(carButton.textContent!==action)carButton.textContent=action;
    const jump=pad.active?pad.labels.jump:coarse.matches?'Jump':'Space';
    // Smoke, flames and the blast carry the hazard cues. Keep hit feedback
    // from lingering over a car after the last shot sets it alight.
    let alert='',hit=false;
    if(!lot.health)alert='Knocked out  ·  Reset to retry';
    else if(lot.down)alert='Knocked down  ·  '+lot.health+' HP';
    else if(i<0 && d.hitTime && d.lastHit>=0 && !carDisabled(d,d.lastHit)){
      const part=d.hitZone>=GLASS?'Glass shattered':d.hitZone>=TYRE?'Tire punctured':'Body hit';
      alert=part+'  ·  '+Math.round(d.damage[d.lastHit]*100)+'% damage';
      hit=true;
    }
    feedback.classList.toggle('hit',hit);
    feedback.hidden=!alert;
    if(feedback.textContent!==alert)feedback.textContent=alert;
    const skipHint=escape || right>=0 || (near<0 && (d.inverted.some(Boolean) || d.fuse.some(Boolean) || d.wreck.some(Boolean)));
    const hint=!lot.health?'Backspace · Reset':lot.down?'Recovering':lot.notice || (skipHint?'':
      lot.stage==='rollout' || state.impact===SHOULDER?'Rolling out':
      busy ? (lot.stage==='exit'?'Getting out':lot.stage==='approach'?'Walking to door':'Getting in') :
      i>=0 && (flying || lot.d.landed[i]) ?
        (flying?'Airborne':'Landed')+'  ·  '+lot.d.airDistance[i].toFixed(1)+' m  ·  '+lot.d.airTime[i].toFixed(2)+' s' :
      climbing?'On ramp' :
      i>=0 && d.handbrake[i] ? 'Handbrake  ·  Release to regain grip' :
      world && i>=0 && d.z[i]>airport.z-60 && d.z[i]<airport.z-4 && Math.cos(d.yaw[i])<-.7 ?
        (d.speed[i]>6?(pad.active?pad.labels.jump:coarse.matches?'Tap Brake':'Space')+'  ·  Brake at the gold lines':'Park beside the aircraft') :
      i>=0 ? (pad.active?pad.labels.fire+' / '+pad.labels.strafe+' Drive · '+jump+' Brake · '+pad.labels.lower+' Drift':
      coarse.matches?'Stick to drive · Hold Brake':'W/S Drive · A/D Steer · Space Brake · Shift Drift') :
      state.vaultTime<VAULT_END?'Climbing' : state.y?'Keep moving to catch the roof' :
      state.groundY>0?'On top':motorPark && !lot.course.released && !carDisabled(d,0)?'Try the tires or windows  ·  '+(pad.active || coarse.matches?'Send SUV for a crossing':'T sends the SUV'):
      near<0?'Approach a car to drive or climb':
      rollover && near===0?'Drive straight to flip':ramps?'Drive straight for the jump':collisions && near===0 && !lot.d.travel[0]?'Drive straight into the SUV':jump+' to climb');
    let message=near<0?'':lot.spawns[near].name;
    if(i>=0 && !busy)message+='  ·  '+Math.round(d.speed[i]*3.6)+' km/h';
    if(near>=0 && !escape){
      const flats=flatCount(d.flats[near]),damage=Math.round(d.damage[near]*100);
      if(flats)message+='  ·  '+flats+(flats===1?' flat':' flats');
      if(motorPark && i>=0 && lot.course.smashed)message+='  ·  '+lot.course.smashed+' smashed';
      if(damage)message+='  ·  Damage '+damage+'%';
    }
    if(hint)message+=(message?'  ·  ':'')+hint;
    if(lot.health>0 && lot.health<100)message+=(message?'  ·  ':'')+lot.health+' HP';
    if(showRate && scale?.fps)message+=(message?'  ·  ':'')+scale.fps+' FPS';
    lesson.hidden=!message;
    if(lesson.textContent!==message)lesson.textContent=message;
  }
  let flightControls=false;
  renderer.setAnimationLoop((now) => {
    if(scale){
      const ratio=scale.sample(now-last);
      if(ratio!==renderer.getPixelRatio())renderer.setPixelRatio(ratio);
    }
    const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
    last = now;
    if (picker.dialog.open) { gamepad.poll(); picker.navigate(pad); return; }
    pollController(dt);
    const simulationDt = recorder?.paused ? 0 : (halfSpeed ? 0.5 : 1) * dt;
    accumulated += simulationDt;
    while (accumulated >= STEP) { updateController(); accumulated -= STEP; }
    walkers?.(accumulated/STEP,simulationDt,world && camera.position);
    shopView?.update(accumulated/STEP);
    const car=carView?.update(accumulated/STEP,world && camera.position,simulationDt);
    if(gearView && driving())gearView.root.visible=false;
    const showPilot=flight && (!world || flight.transfer.index>=0 || flight.pilot>=0 || flight.bailed || flight.dead ||
      (canUseAircraft() && nearestAircraft(flight,state)>=0));
    if(flightView){
      if(showPilot)showFlight();
      else if(flightControls){
        document.body.classList.remove('flying','bailout','fatal-fall');
        jumpButton.hidden=false;
      }
      flightControls=showPilot;
      interpolateWalker(previous,state,accumulated/STEP,display);
      const model=flightView.update(accumulated/STEP,display,simulationDt);
      if(model){flyView(model,dt);return;}
    }
    if(carView && !showPilot)showCars();
    if(!showPilot && doors && shops && !driving() && !lot?.down && (!lot || lot.health)){
      const door=nearbyDoor(doors,state.x,state.groundY+state.y,state.z);
      const parked=lot?lot.nearest(state):-1;
      const nearCar=parked>=0;
      if(!nearCar)carButton.hidden=door<0;
      document.body.classList.toggle('at-door',door>=0);
      if(door>=0){
        const key=pad.active?pad.labels.interact:coarse.matches?'':'E';
        const kind=doors.entries[door].kind;
        const close=kind==='single'?'Close door':'Close doors';
        const action=doors.target[door]?close:kind==='slide'?'Slide open':'Push open';
        const label=doorAction.stage==='align'||doorAction.stage==='reach'
          ? (doorAction.opening?'Opening…':'Closing…') : (key?key+' · ':'')+action;
        if(carButton.textContent!==label)carButton.textContent=label;
      }
      lesson.hidden=door>=0;
      const inside=shopAt(shops,state.x,state.groundY+state.y,state.z);
      const jumpKey=pad.active || coarse.matches?'Jump':'Space';
      const hint=state.climbReady && !state.action ? jumpKey+' to climb' :
        state.vaultReady && !state.action ? jumpKey+' to vault' :
        inside?.hatch && state.y ? 'Roof opening  ·  Gold rim' :
        inside?.hatch ? insidePart(inside.hatch,state.x,state.z,-RADIUS) ?
          jumpKey+' to pull up through the roof' : 'Stand inside the gold square to reach the roof' :
        !block?(inside?'Try the other exit.':'← 03 Single   ·   01 Double swing   ·   02 Slide →'):
        lot?.notice || (nearCar?(world?lot.spawns[parked].name+'  ·  Airfield south':'Red hatchback  ·  Drive the block'):
        world && flight.noticeTime ? flight.notice :
        world && state.z>55 ? (state.z>airport.z-48 ? 'Runway 36  ·  Walk up to either cockpit' : 'Airfield south  ·  City north') :
        world && state.z< -55 ? 'North roofs  ·  Sprint and jump between buildings' :
        state.launchPad?'Steer in the air  ·  Clear the gold roof edge':
        state.z>14 && entry==='heights'?
          state.groundY>.2 ? 'Walk off the edge or jump to travel farther' : 'Move toward a blue block  ·  '+jumpKey+' to climb':
        climbStart==='stairs' && !state.groundY && Math.abs(state.x-towerX)<4?
          'Face the side of the stairs  ·  '+jumpKey+' to climb':
        block.surfaces.pads.length && Math.abs(state.x-towerX)<6 && state.z<block.house.back-.5 && !state.y ?
          'Run onto a pad  ·  Cyan 10.8 m  ·  Gold 9 m':
        entry==='traffic'?'Follow the arrows  ·  Stop at red lines':
        entry==='crowd'?'Follow a shopper  ·  Fire to test their reaction':
        Math.abs(state.x-towerX)<7 || entry==='heights' || trampolines?
          state.action===WALL?'Wall run  ·  Keep moving across or jump to kick off':
          state.action===HANG?'Hanging  ·  Jump to climb or press down to drop':
          state.y>.01 && state.jumpOriginY>=2*level-.1?'Roof jump  ·  Steer toward your landing':
          state.groundY>2*level-.1?'Rooftop  ·  Move toward a gold edge and jump to clear it':
          state.z> -4 && state.groundY+state.y>level-.1?
            state.adventureMoves?'Wall run  ·  Follow the arrows and jump beside the wall':'Balconies  ·  Jump across the gap between the gold edges':
          Math.abs(state.x-towerX)<1.41 && state.z< -8.4 && state.z> -25.75 &&
            state.groundY%level>1 && state.groundY%level<3.25?'Move toward either gold edge and jump to climb':
          state.groundY>level-.1?'Level 2  ·  Side galleries lead to the balconies':
          windowRun || Math.abs(state.x-towerX)>2 ?
            state.autoHurdle?'Sprint through the gold windows':
            'Face a gold sill  ·  '+jumpKey+' to vault through':
          'Middle stairs to roof  ·  Jump through the gold windows':
        squad?.result===1?'Market clear  ·  Explore the block':
        squad?.stockroom?'Through the far doors to the rear alley':
        inside===block.market || entry==='market'?'Use the counters for cover  ·  Exit through the stockroom':
        world?'Stairs  ·  Market  ·  Shops  ·  Airfield to the south':
        '← Stairs   ·   Market 1v3   ·   Shops & car →');
      if(lesson.textContent!==hint)lesson.textContent=hint;
    }
    if(carView){
      if(car){driveView(car,dt);return;}
    }
    if(!flightView)interpolateWalker(previous, state, accumulated / STEP, display);
    streets?.(display);
    if (kit && carried) interpolateCarry(carried,kit.previous,kit.carry,accumulated/STEP);
    if(lot && reaction)sampleReaction(lot.impact,accumulated/STEP,reaction);
    if(flight && reaction && (!world || flight.dead))sampleReaction(flight.fatal,accumulated/STEP,reaction);
    if(match && reaction && !lot?.down && (!lot || lot.health>0 || match.result<0))sampleReaction(match.playerHit,accumulated/STEP,reaction);
    if(block){
      // Keep overhead floors out of the swinging foot and vault solves.
      // Vehicle decks change in place when the player boards or exits.
      let n=0;
      for(const p of surfaces)shoeSurfaces[n++]=p;
      for(const p of tops)if(p.frontY<=display.groundY+.25 || p.frontY<=display.vaultTop && display.vaultTime<VAULT_END)
        shoeSurfaces[n++]=p;
      shoeSurfaces.length=n;
    }
    updateCrossing?.(accumulated/STEP);
    updateHolds?.(display);
    if(drop)stageView.wing.sample(drop,drop.bailed?accumulated/STEP:1);
    const canopy=flightView?.parachute.fill ?? stageView?.wing?.fill ?? 0;
    const diving=drop?.bailed || flight?.bailed || (atDive(display) && !display.groundY && display.y>0);
    const fallSpread=diving ? THREE.MathUtils.smoothstep(display.y,DIVE_END,36) : 0;
    // An aircraft seat or a skydive has its own pose, laid over the walker's.
    display.diving=diving || flight?.pilot>=0;
    // Finish slinging the weapon as the runner leaves the practice deck.
    // An aircraft exit starts with the weapon already out of sight.
    const handsOccupied=canopy>0 || (diving && display.y>DIVE_END && (!atDive(display) || !carried.draw));
    const poseCarry=driving() || handsOccupied || flight?.dead || lot?.down || (lot && !lot.health) ? undefined : carried;
    if(gearView)gearView.root.visible=!!poseCarry;
    actor.pose(display, simulationDt, shoeSurfaces, poseCarry,reaction);
    if(racing)trial.pose(display,simulationDt,accumulated/STEP);
    if(diving)actor.poseFreeFall(display,canopy,flightView?.parachute.bank ?? stageView?.wing?.bank ?? 0,fallSpread);
    flightView?.parachute.draw(display);
    stageView?.wing?.draw(display);
    if(doors && shopView)actor.poseDoor(display,doorAction,doors,shopView.panels,accumulated/STEP);
    carView?.blendRelease(accumulated/STEP,simulationDt);
    flightView?.blendRelease(simulationDt);
    recorder?.trace?.pose(hips.getWorldPosition(p).y,head.getWorldPosition(p).y,poseCarry ? actor.grip.visibility : 0,
      actor.grip.position.x,actor.grip.position.y,actor.grip.position.z);

    // A straight profile down the length of the beam hides the step behind
    // its end post. Ease to a three-quarter profile for this part of the floor.
    const nearBeam = 1 - THREE.MathUtils.smoothstep(Math.hypot(display.x - gate.x, display.z - gate.z), 0.5, 2.2);
    const nearRail = 1 - THREE.MathUtils.smoothstep(Math.hypot(display.x - vaultRail.x, display.z - vaultRail.z), 0.9, 2.8);
    const inspecting = temporaryOrbit || padOrbit || view === 'orbit';
    const zoom=carried && !driving() && !inspecting && view==='follow' ? THREE.MathUtils.smoothstep(carried.focus,0,1) : 0;
    // The two reticles share a ray, even when the lens pulls back.
    const sight=carried && !driving() && !inspecting && view==='follow' ?
      Math.max(zoom,THREE.MathUtils.smoothstep(carried.ready,0,1)) : 0;
    controls?.render(inspecting || view!=='follow',comparison && !!npc);
    if (inspecting && (display.action === CLIMB || display.action === HANG || display.action === WALL || display.climbFace >= 0)) {
      // Stay on the outside of the supporting face. Orbiting through it
      // collapses the camera boom into the runner during a jump or shimmy.
      const outward = Math.atan2(-display.nx, -display.nz);
      const relative = Math.atan2(Math.sin(orbitYaw-outward), Math.cos(orbitYaw-outward));
      orbitYaw = outward + THREE.MathUtils.clamp(relative, -1.52, 1.52);
    }
    let followAngle = view === 'side' ? display.yaw + Math.PI * 0.5 + 0.46 * nearBeam - 0.58 * nearRail : steeringYaw;
    if(exitTime>0){
      exitTime=Math.max(0,exitTime-simulationDt);
      if(view==='follow')followAngle+=exitOffset*THREE.MathUtils.smoothstep(exitTime,0,1.15);
    }
    if (kit && zoom) followAngle-=kit.pan*(1-accumulated/STEP)*zoom;
    if (view === 'side') {
      // Inspect a side approach from the low end. From the uphill end the
      // taller treads hide the actual feet at takeoff and touchdown.
      const outside = Math.max(0, Math.abs(display.x - stairCourse.x) - stairCourse.w/2,
        display.z - stairCourse.front, studioRamp.back - display.z);
      const weight = (1 - THREE.MathUtils.smoothstep(outside, 1.0, 2.5))
        * THREE.MathUtils.smoothstep(Math.abs(Math.sin(display.yaw)), 0.55, 0.92);
      const lowSide = -0.42 * Math.sin(display.yaw);
      followAngle += Math.atan2(Math.sin(lowSide - followAngle), Math.cos(lowSide - followAngle)) * weight;
    }
    if (ascent && !inspecting && view === 'follow' && display.groundY + display.y > 2.4 &&
        (display.action === HANG || display.action === LEDGE_JUMP || display.vaultTime < VAULT_END)) {
      // Sight down the open space between the walls as the runner moves
      // left. Follow the back eject around the open end of the last lip.
      const across = ascentX - display.x;
      const look = Math.min(1.26, Math.max(-.13, (across - .6)*.21) + .33*THREE.MathUtils.smoothstep(across,2.1,4.65));
      const eject = display.action === LEDGE_JUMP && !display.jumpSide;
      const rotation = THREE.MathUtils.smoothstep(display.actionTime, 0, display.gripFlight + LEDGE_LOAD);
      const turn = eject ? (display.nz < 0 ? rotation : 1 - rotation) : across > 3.7 && display.nz > 0 ? 1 : 0;
      const weight = THREE.MathUtils.smoothstep(-display.z, 9.3, 12.1);
      const target = THREE.MathUtils.lerp(look, Math.PI, turn);
      followAngle += Math.atan2(Math.sin(target-followAngle),Math.cos(target-followAngle))*weight;
    }
    // Reveal the span and both exits from below, then close on the grip.
    // Only the boom moves. Forward input stays square to the wall.
    const bridgeView = entry==='bridge' && !inspecting && view==='follow' && !kit ?
      1-THREE.MathUtils.smoothstep(display.groundY+display.y, .25,4.25) : 0;
    if (view === 'follow' && !inspecting) followAngle += wallLook(display,distance) + .58*bridgeView;
    const section=surfaces.passages?.[display.passage-1];
    if (passageArt && !inspecting) {
      if(view==='side')followAngle=Math.PI*.5;
      else if(!reducedMotion.matches){
        // A scripted pan during a run would steer the player off course.
        // Reserve the alternate views for constrained traversal, and let
        // a player who has already turned the camera keep that view.
        if(!ruins || display.action || display.dropTarget || display.vaultTime<VAULT_END)
          followAngle+=passageArt.angle(display,steeringYaw,viewAngle);
      }
    }
    const targetAngle = inspecting ? orbitYaw : followAngle;
    const delta = Math.atan2(Math.sin(targetAngle - viewAngle), Math.cos(targetAngle - viewAngle));
    const cameraBlend = 1 - Math.exp(-12 * dt);
    // Lift clear of the cliff before swinging back behind the runner.
    const descent=ruins && view==='follow' && !inspecting ? passageArt.descent(display,targetAngle) : 0;
    const turnBlend=descent>0 ? cameraBlend*(1-display.hangBlend) : cameraBlend;
    viewAngle += delta * THREE.MathUtils.lerp(turnBlend,1,sight);
    // Lift the unzoomed boom over neighboring decks while shuffling
    // along a low face. A full aim still uses the exact weapon ray.
    // At short boom lengths and on landscape phones, leave room for
    // the low-cover firing line below the scoreboard.
    const room=THREE.MathUtils.smoothstep(distance,2.6,5.3)*THREE.MathUtils.smoothstep(innerHeight,390,720);
    const lift=view==='follow' && carried ? (.04+.13*room)*carried.over+.10*carried.dash : 0;
    // Reveal the landing area near the apex without changing the aim ray.
    const launchView = display.launchPad && view==='follow' && !inspecting && !reducedMotion.matches
      ? THREE.MathUtils.smoothstep(display.groundY+display.y-display.jumpOriginY,1,8) : 0;
    // Show the opening above the runner, then frame the hands as they
    // reach the lip. The ordinary boom sweep still owns camera clearance.
    const hatchView = hatch && view==='follow' && !inspecting ?
      1-THREE.MathUtils.smoothstep(Math.hypot(display.x-hatch.x,display.z-hatch.z),1.7,3.8) : 0;
    const underHatch = reducedMotion.matches ? 0 :
      hatchView * (1-THREE.MathUtils.smoothstep(display.groundY+display.y,1.6,3.6));
    const passagePitch=reducedMotion.matches ? 0 : section ? display.passageMix *
      (section.type===DESCENT ? .37 : section.type===CRAWL || section.type===DUCK ? -.13 : 0) :
      ruins && !inspecting && view==='follow' ? passageArt.pitch(display) : 0;
    const towerView=ruins && view==='follow' && !inspecting ?
      (1-THREE.MathUtils.smoothstep(display.z,ruins.court.back+6,ruins.court.front)) *
      THREE.MathUtils.smoothstep(display.z,ruins.aqueduct.entry.front-2,ruins.aqueduct.entry.front+2) : 0;
    const pitch = inspecting ? orbitPitch : THREE.MathUtils.lerp(Math.max(-.045,elevation+lift+passagePitch-.11*towerView,launchView*.61)-.33*underHatch,carried?.pitch ?? focusPitch(elevation),sight);
    const dropView = atDive(display) && !inspecting && view==='follow' && !display.groundY ?
      THREE.MathUtils.smoothstep(display.y,0,12)*THREE.MathUtils.smoothstep(display.fall,0,8) : 0;
    // Reveal the target before takeoff and carry that view into free fall.
    const board=route?.diveZ!==undefined && view==='follow' && !inspecting ?
      THREE.MathUtils.smoothstep(-display.z,70,76)*
      THREE.MathUtils.smoothstep(display.groundY+display.y,12,route.top)*(1-sight) : 0;
    const targetPitch=descent>0 ? Math.max(pitch,descent) : pitch;
    const lookDown=THREE.MathUtils.lerp(.48*dropView*(1-sight),Math.max(0,1.15-pitch),board);
    viewPitch += (targetPitch-.25*bridgeView+lookDown-viewPitch)*THREE.MathUtils.lerp(cameraBlend,1,sight);
    const jumpCarry = display.vaultTime < 0.24 && display.vaultJumpTime > 0
      ? jumpHeight(display.vaultJumpTime + display.vaultTime) * (1 - THREE.MathUtils.smoothstep(display.vaultTime, 0, 0.24))
      : jumpHeight(display.jumpTime);
    const lower = (STANDING_HEIGHT - bodyHeight(display.crouch)) * 0.54 + 0.11 * crouchBlend(display.slide);
    focus.set(display.x, 0.93 + display.groundY + display.y - Math.min(display.y, jumpCarry) * 0.48 - lower, display.z);
    focus.z-=board*1.68;
    if(descent>0)focus.z-=.85*THREE.MathUtils.smoothstep(descent,.25,1);
    focus.y+=1.9*bridgeView;
    if(section?.type===CRAWL)focus.y-=.14*display.passageMix;
    if (towerView) {
      const cap=ruins.tower.cap;
      focus.y+=.58*towerView*(1-THREE.MathUtils.smoothstep(display.groundY+display.y,cap.y-1.2,cap.y+cap.h));
    }
    if (climbing && view==='follow' && !inspecting) {
      // Keep the next two holds visible above the leading hand.
      const roof=climbing.cap.y+climbing.cap.h;
      focus.y+=(climbing.layout==='max' ? .77 : .40)*(1-THREE.MathUtils.smoothstep(display.groundY+display.y,roof-1.45,roof));
    }
    if(flight){
      focus.y+=(world?2.45:2.15)*canopy;
      if(flight.dead)focus.y-=.75*THREE.MathUtils.smoothstep(reaction.fall,0,.7);
    }
    const tight=duelCamera && view==='follow' && !inspecting ? (1-zoom)*duelCamera.tight : 0;
    if (duelCamera && carried && view==='follow' && !inspecting) {
      // Keep sight of the lane when ducked. The shot still starts at
      // the runner and only clears the surface after a physical peek.
      focus.y+=carried.brace*(.17+.34*carried.over)+.08*carried.dash;
      focus.y+=.19*tight;
      // As the body turns away from the peek shoulder, center the
      // follow view so the leading hand stays in frame beside a wall.
      const across=carried.side*Math.sin(display.yaw-viewAngle);
      const center=carried.brace*THREE.MathUtils.smoothstep(-across,-1,1);
      const desired=carried.side*(1-.84*center)*Math.min(.86-.2*tight+.41*(carried.brace-carried.over),camera.aspect*1.05);
      const offset=clearOffset(focus.x,focus.y,focus.z,viewAngle,duelCamera.shoulder(focus,viewAngle,desired,dt),parts,surfaces);
      focus.x+=Math.cos(viewAngle)*offset;focus.z-=Math.sin(viewAngle)*offset;
    }
    if (entry === 'gardens' && view === 'follow' && !inspecting) {
      const shoulder = Math.min(.68, camera.aspect * .62);
      focus.x += Math.cos(viewAngle) * shoulder - Math.sin(viewAngle) * .87;
      focus.z -= Math.sin(viewAngle) * shoulder + Math.cos(viewAngle) * .87;
    }
    if ((entry === 'walls' || yard) && view === 'follow' && !inspecting) {
      const weight = frameWalls(focus, spawn.x, wallLip, viewAngle, camera.aspect, route?.lane);
      const base=route?.lane?.y ?? spawn.groundY;
      const height = display.groundY + display.y - base;
      const center = base + .93 + height - .68 * THREE.MathUtils.clamp(height, 0, 1.05) - lower;
      focus.y += (center - focus.y) * weight;
    }
    eye.set(Math.sin(viewAngle) * Math.cos(viewPitch), Math.sin(viewPitch), Math.cos(viewAngle) * Math.cos(viewPitch));
    if (ascent && view === 'follow' && !inspecting) {
      const across = ascentX - display.x;
      const lane = (1 - THREE.MathUtils.smoothstep(-display.z, 11, 14)) *
        (1 - THREE.MathUtils.smoothstep(across, 3, 4));
      focus.x += (ascentX - 1.1 - focus.x)*.8*lane;
      focus.y -= .45 * lane * Math.max(0, display.groundY + display.y - 2.6);
      const ledges = THREE.MathUtils.smoothstep(-display.z,13.1,15);
      focus.x -= .43 * ledges * (1 - THREE.MathUtils.smoothstep(across, 1.5, 3.2));
      focus.z += .54 * ledges * THREE.MathUtils.smoothstep(across, 3.8, 4.95);
    }
    if (entry === 'chain' && inspecting) {
      const wide = THREE.MathUtils.smoothstep(distance, 4, 6.35);
      // Stop leading the runner as the final deck fills the frame.
      // A focus point inside the deck collapses the boom on a low catch.
      const lead = THREE.MathUtils.smoothstep(display.z + chainLanding, .15, 2);
      focus.z -= 1.04 * wide * Math.abs(eye.x) * lead;
      // Let the body trace the arc in frame. Switching between the leap
      // and pendulum clocks must not kick the camera vertically.
      const height = display.groundY + display.y - spawn.groundY;
      const center = spawn.groundY + .84 + height - .48 * THREE.MathUtils.clamp(height, 0, 1.25) - lower;
      focus.y += (center - focus.y) * wide;
    }
    if (corner && view === 'follow' && !inspecting) {
      const across=spawn.x-display.x;
      const progress=THREE.MathUtils.smoothstep(across,.3,4.9);
      focus.x -= .84*THREE.MathUtils.smoothstep(-display.z,2.2,4.9)*(1-progress);
      focus.z += .65*progress*THREE.MathUtils.smoothstep(-display.z,1.8,3.75);
      focus.y -= .55*Math.max(0,display.groundY+display.y-display.attachY)*display.wallBlend;
    }
    if (entry === 'jump-wall' && view === 'follow' && !inspecting) {
      // Keep the jump and the wall arc on a single continuous camera path.
      focus.y = .93 + display.groundY + display.y - .48 * Math.min(display.y, 1.15) - lower;
    }
    if (entry === 'wall' && view === 'follow' && !inspecting && display.wallLean)
      focus.y -= .65 * Math.max(0, display.groundY + display.y - display.attachY) * display.wallBlend;
    const roll = display.impact === ROLL || display.impact === SHOULDER;
    if (roll) focus.y -= .28*Math.sin(Math.PI*display.impactTime/display.impactDuration);
    const chase = follow.frame(focus, display, surfaces, viewAngle, innerWidth / innerHeight,
      view === 'follow' && !inspecting, dt, reducedMotion.matches ? 0 : 1-zoom);
    focus.y += .08 * chase;
    if((flight || lot || doors) && !inspecting && view==='follow'){
      let room=shopView?.shoulderRoom(focus.x,focus.z,viewAngle,distance,accumulated/STEP) ?? .46;
      if(block){
        // Looking along the wall, the normal shoulder offset can put the
        // camera behind the end of the frame and hide the takeoff lane.
        const face=block.house.facade;
        const near=Math.max(Math.abs(display.x-face.x)-face.w, Math.abs(display.z-face.z)-.85,
          Math.abs(display.groundY+display.y-face.y)-1.1);
        room*=1-(1-THREE.MathUtils.smoothstep(near,0,.65))*THREE.MathUtils.smoothstep(Math.abs(Math.sin(viewAngle)),.74,.99);
      }
      const offset=clearOffset(focus.x,focus.y,focus.z,viewAngle,room*(1-sight)*(1-canopy)*(1-hatchView),viewParts,surfaces);
      focus.x+=Math.cos(viewAngle)*offset;focus.z-=Math.sin(viewAngle)*offset;
      focus.y+=(.22+.66*underHatch)*(1-sight);
    }
    // Frame the face when the player deliberately zooms in. A wall pushing
    // the camera forward must never switch the player's framing.
    const close = view === 'orbit' ? 1 - THREE.MathUtils.smoothstep(distance, .84, 3.85) : 0;
    portrait += (close - portrait) * cameraBlend;
    if (portrait > .001) focus.lerp(head.getWorldPosition(p), portrait);
    if (sight) {
      const side=carried.side;
      const y=focusHeight(display,side);
      const offset=clearOffset(display.x,y,display.z,viewAngle,shoulder*side,viewParts,surfaces);
      p.set(display.x+Math.cos(viewAngle)*offset,y,display.z-Math.sin(viewAngle)*offset);
      focus.lerp(p,sight);
    }
    // Keep the character's shoulder inside narrow and split viewports
    // without shifting the center ray relative to the targets.
    const aspect=Math.max(.35,camera.aspect);
    const phone=(lab || arena) && !inspecting ? 1-THREE.MathUtils.smoothstep(aspect,.45,.94) : 0;
    const aimDistance=Math.max(2.11,2.13/aspect);
    const aimFov=THREE.MathUtils.radToDeg(2*Math.atan(1.055/(aspect*aimDistance)));
    const crossingRoom=ruins && view==='follow' && !inspecting ? passageArt.frame(focus,display,aspect) : 0;
    const framing=distance+board*1.7+5*bridgeView+2.1*phone+.38*(carried?.brace??0)+1.65*launchView+crossingRoom;
    const portraitWidth = 1 - THREE.MathUtils.smoothstep(innerWidth / innerHeight, .38, .84);
    const flightFov=48+18*portraitWidth;
    // Fit the banked wing and line fan in the horizontal field of view.
    const spread=world ? THREE.MathUtils.smoothstep(canopy,0,.7) : canopy;
    const pullback=canopy?spread*Math.max(0,(world?12.5:10.5)-framing,5.1/(aspect*Math.tan(flightFov*Math.PI/360))-framing):0;
    if(drop?.bailed) {
      const pitch=.08+.56*THREE.MathUtils.smoothstep(display.y,0,26);
      eye.set(0,Math.sin(pitch),Math.cos(pitch));
      focus.set(display.x,display.y+1.35+1.2*canopy,display.z);
    }
    const desired=THREE.MathUtils.lerp(framing+pullback+(drop?.bailed?3.2*canopy:0),aimDistance,zoom);
    const aboveFloor=kit && eye.y<0 ? Math.max(.12,(focus.y-.13)/-eye.y) : Infinity;
    if(duelCamera){
      boom=duelCamera.solve(focus,eye,display.x,display.z,desired,zoom,dt);
    }else{
      let clearDistance=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,Math.min(desired,aboveFloor),viewParts,surfaces,!!passages || !!climbing || !!doors || !!flight);
      if(hatchView && !sight && !reducedMotion.matches && insidePart(hatch,focus.x,focus.z)){
        // Ease inside the opposite rim before it can hide the hands or
        // force the camera to jump forward on the first frame of contact.
        const gap=hatch.y-display.groundY-display.y;
        const gather=THREE.MathUtils.smoothstep(gap,0,.8)*(1-THREE.MathUtils.smoothstep(gap,1.9,3.2));
        if(gather){
          const rim=viewDistance(focus.x,hatch.y,focus.z,eye.x,0,eye.z,clearDistance,viewParts,surfaces,true);
          clearDistance=THREE.MathUtils.lerp(clearDistance,rim,gather);
        }
      }
      let target=clearDistance;
      if(block && view==='follow' && !inspecting && !sight && display.y>0 &&
          display.jumpOriginY>=2*level-.1 && display.verticalVelocity<0){
        // Start drawing the boom in before it crosses the parapet on the
        // way down. The current collision limit always takes precedence.
        const lead=.24;
        const future=viewDistance(focus.x+display.vx*lead,
          focus.y+lead*(display.verticalVelocity-.5*display.gravity*lead),focus.z+display.vz*lead,
          eye.x,eye.y,eye.z,desired,viewParts,surfaces,true);
        target=Math.min(target,future);
      }
      boom=Math.min(clearDistance,THREE.MathUtils.damp(boom,target,10,dt));
      boom=viewDistance(focus.x,focus.y,focus.z,eye.x,eye.y,eye.z,boom,viewParts,surfaces);
    }
    course?.updateView(focus, eye, boom, dt);
    if(doors || flight)actor.model.visible=boom>.72;
    if(beamFinish)actor.model.visible=!reaction.fall;
    // An axial kick keeps the aim point and wall clearance intact.
    const recoil=carried && view==='follow' && !inspecting && !reducedMotion.matches ? carried.recoil : 0;
    camera.position.copy(focus).addScaledVector(eye, boom-Math.min(boom*.07,.35*Math.max(0,recoil)));
    passageArt?.update(display,focus,camera.position,dt,accumulated/STEP);
    academy?.updateView(display, camera.position);
    if (gearView && carried) {
      gearView.update(accumulated/STEP,display.x,display.z,camera.position);
      gearView.pose(actor.grip,carried,actor.model.visible);
    }
    camera.lookAt(focus);
    if(duelView)camera.updateMatrix();
    duelView?.show(accumulated/STEP,simulationDt,camera,display,carried,pad.active ? pad.labels.retry : '',coarse.matches && !pad.active);
    const targetBank = view === 'follow' && !inspecting && !reducedMotion.matches
      ? .053 * display.wallLean * display.wallBlend : 0;
    bank += (targetBank - bank) * (1 - Math.exp(-8.5 * dt));
    camera.rotateZ(bank+recoil*.054*(carried?.side??1));
    const sprint = follow.sprint;
    // Include the next lip alongside the runner on a narrow phone screen.
    const extraWidth = ascent ? 13 * THREE.MathUtils.smoothstep(-display.z,11,15) : 0;
    const wide=drop?.bailed?flightFov+6:flight?flightFov:doors?51:(featured?40:33)+5.5*sight+4.5*tight+(kit?.near ? 37 : 12)*phone;
    const fov = THREE.MathUtils.lerp(wide+15*underHatch+13*bridgeView,Math.max(33,aimFov),zoom) + (5.2 + (16 + extraWidth) * portraitWidth) * chase*(1-canopy) +
      (inspecting ? 0 : 3.6*sprint + 2.1*follow.reveal + 1.9*display.wallBlend + 3*display.swingBlend + .9*Math.min(1,display.fall/5));
    if (Math.abs(camera.fov - fov) > .002) {
      camera.fov += (fov-camera.fov)*(1-Math.exp(-6*dt)); camera.updateProjectionMatrix();
    }
    placeStudio(display.x,display.groundY+display.y,display.z);
    stageView?.update(display,carried,camera,dt,pad.active,coarse.matches);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const comparisonActor = comparison && !driving() ? npc : undefined;
    const stacked = width <= height;
    const w = comparisonActor && !stacked ? Math.floor(width / 2) : width;
    const h = comparisonActor && stacked ? Math.floor(height / 2) : height;
    if (camera.aspect !== w / h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    duelCamera?.project(camera);
    if(cover && controls){
      const hints=!inspecting && view==='follow' && !comparison && (!match?.result || route && match.result>0);
      if(hints && cover.corner>=0 && !cover.turn && !cover.hold && !kit?.blindTime){
        const from=cover.faces[cover.active],to=cover.faces[cover.corner];
        camera.updateMatrixWorld();
        p.set(from.x+to.nx*from.half,Math.min(from.height,1.95)+.07,from.z+to.nz*from.half).project(camera);
        controls.cornerCue(p.x,p.y,p.z,from.left===cover.corner);
      }else controls.cornerCue(0,0,2,false);
      if(cover.target>=0 && hints){
        const face=cover.faces[cover.target];
        camera.updateMatrixWorld();
        p.set(cover.tx,face.height+.08,cover.tz).project(camera);
        controls.destination(p.x,p.y,p.z);
      }else controls.destination(0,0,2);
      if(hints && carried?.sight){
        camera.updateMatrixWorld();
        p.set(carried.sightX,carried.sightY,carried.sightZ).project(camera);
        controls.blindSight(p.x,p.y,p.z);
      }else controls.blindSight();
    }
    if (review && !comparisonActor) {
      review(display,camera,width,height);
      return;
    }
    renderer.setScissorTest(Boolean(comparisonActor));
    renderer.setViewport(0, height - h, w, h);
    renderer.setScissor(0, height - h, w, h);
    renderer.render(scene, camera);
    if (comparisonActor) {
      comparisonActor.pose(display, simulationDt, shoeSurfaces, poseCarry);
      if(diving)comparisonActor.poseFreeFall(display,canopy,flightView?.parachute.bank ?? stageView?.wing?.bank ?? 0,fallSpread);
      if(doors && shopView)comparisonActor.poseDoor(display,doorAction,doors,shopView.panels,accumulated/STEP);
      const playerVisible = actor.model.visible;
      if (gearView && carried) gearView.pose(comparisonActor.grip,carried,playerVisible);
      actor.model.visible = false;
      comparisonActor.model.visible = playerVisible;
      const x = stacked ? 0 : w, otherHeight = stacked ? height - h : h;
      renderer.setScissor(x, 0, width - x, otherHeight);
      renderer.setViewport(x, 0, width - x, otherHeight);
      renderer.render(scene, camera);
      comparisonActor.model.visible = false;
      actor.model.visible = playerVisible;
    }
  });
  Object.assign(window, { __walking: { render:renderer.info.render, sample: () => ({
    ruins:ruins && {checkpoint:ruins.checkpoints[ruins.checkpoint].id,route:ruins.route,finished:ruins.finished,bellComplete:ruins.bellComplete,tide:{route:ruins.tide.route,rider:ruins.tide.rider,angles:Array.from(ruins.tide.angle),time:ruins.tide.time},aqueductComplete:ruins.aqueductComplete,summit:ruins.summit,
      trial:trial.sample?.(),
      rider:ruins.aqueduct.rider,decks:ruins.aqueduct.platforms.map(p=>[p.front,p.frontY]),cracks:Array.from(ruins.aqueduct.age),
      riding:ruins.crossing.riding,docked:ruins.crossing.docked,open:ruins.crossing.open,
      front:ruins.crossing.ferry.front,back:ruins.crossing.ferry.back,branch:ruins.crossing.branch},
    route:route && {stage:route.stages[route.index].id,index:route.index,finished:route.finished,seen:route.seen},
    ...display, drop:drop && {air:drop.bailed,started:drop.started}, character: picker.runner.id, profile, runStage, world:worldView?.sample(),
    people:people && {x:Array.from(people.x),z:Array.from(people.z),panic:Array.from(people.panic),visits:Array.from(people.visits)},
    traffic:lot?.traffic && {tick:lot.traffic.tick,stops:Array.from(lot.traffic.stops),travel:Array.from(lot.d.travel)}, doors:doors && Array.from(doors.travel),doorDirection:doors && Array.from(doors.direction),
    doorAction:doors && {...doorAction},
    flight:flight && {pilot:flight.pilot,transfer:{...flight.transfer,progress:flightView.progress},bailed:flight.bailed,dead:flight.dead,parachute:{...flight.parachute},
      fall:flight.fatal.current.fall,plane:{...flight.plane,vy:flight.vy[0]},
      helicopter:{hoverAssist:flight.hoverAssist,vy:flight.vy[HELI],wreck:flight.wrecks[HELI].active},
      wreck:flight.wreck.active?{age:flight.wreck.age,x:Array.from(flight.wreck.current.x),
        y:Array.from(flight.wreck.current.y),z:Array.from(flight.wreck.current.z)}:null,
      orientation:[flight.current.qx[0],flight.current.qy[0],flight.current.qz[0],flight.current.qw[0]],
      cameraQ:camera.quaternion.toArray(),near:nearestAircraft(flight,state),impact:flight.impact,
      x:Array.from(flight.current.x),y:Array.from(flight.current.y),z:Array.from(flight.current.z),
      yaw:Array.from(flight.current.yaw),roll:Array.from(flight.current.roll),pitch:Array.from(flight.current.pitch),
      speed:Array.from(flight.current.speed),rpm:Array.from(flight.current.rpm),
      gate:Array.from(flight.gate),complete:Array.from(flight.complete)},
    cars:lot && {health:lot.health,fuse:Array.from(lot.d.fuse),wreck:Array.from(lot.d.wreck),inverted:Array.from(lot.d.inverted),stage:lot.stage,side:lot.side,progress:lot.progress(accumulated/STEP),vehicle:lot.vehicle,near:lot.nearest(state),speed:lot.d.speed[lot.vehicle]??0,
      y:Array.from(lot.d.y),airborne:Array.from(lot.d.airborne),airTime:Array.from(lot.d.airTime),airDistance:Array.from(lot.d.airDistance),
      bank:Array.from(lot.d.bank),bankRate:Array.from(lot.d.bankRate),pitch:Array.from(lot.d.pitch),roll:Array.from(lot.d.roll),
      down:lot.down,fall:lot.impact.current.fall,hold:lot.righting,right:lot.recoverable(state),smashed:lot.course.smashed,
      flats:Array.from(lot.d.flats),glass:Array.from(lot.d.brokenGlass),marks:Array.from(lot.d.markCount),
      slip:Array.from(lot.d.slip),handbrake:Array.from(lot.d.handbrake),trails:lot.d.trails,
      damage:Array.from(lot.d.damage),x:Array.from(lot.d.x),z:Array.from(lot.d.z),yaw:Array.from(lot.d.yaw)},
    squad:squad && {live:squad.live,escaped:squad.escaped,result:squad.result,hp:squad.hp,time:squad.time,remaining:squad.remaining,
      shots:squad.shots,shooter:squad.shooter,flanker:squad.flanker,
      rivals:squad.actors.map((r,i)=>({x:r.x,z:r.z,y:r.y,groundY:r.groundY,yaw:r.yaw,crouch:r.crouch,
        hp:squad.health[i],sees:squad.sees[i],intent:intentNames[squad.intent[i]],vault:r.vaultTime<VAULT_END,
        cover:squad.guns[i].cover.active,shots:squad.guns[i].shots,signal:squad.guns[i].carry.signal,
        warning:squad.warning[i],reload:squad.guns[i].reload,fall:squad.impacts[i].current.fall}))},
    duel: duel && {live:duel.live,hp:duel.hp,enemyHP:duel.enemyHP,result:duel.result,time:duel.time,
      fall:Math.max(duel.playerHit.current.fall,duel.rivalHit.current.fall),
      playerLean:duel.playerHit.current.back,rivalLean:duel.rivalHit.current.back,
      intent:duel.intent,sees:duel.sees,shots:duel.shots,memory:duel.memory,lastX:duel.lastX,lastZ:duel.lastZ,
      x:duel.rival.x,z:duel.rival.z,y:duel.rival.y,groundY:duel.rival.groundY,crouch:duel.rival.crouch,
      vault:duel.rival.vaultTime<VAULT_END,warning:duel.warning},
    cover:cover && {active:cover.active,near:cover.near,low:cover.low,edge:cover.edge,approach:cover.approach,
      peek:cover.aiming,ready:cover.ready,u:cover.u,target:cover.target,tx:cover.tx,tz:cover.tz,
      hold:cover.hold,dashing:cover.dashing,skid:cover.skid,blind:cover.blind,
      corner:cover.corner,turn:cover.turn,phase:cover.phase},
    equipment: kit && {inventory:kit.inventory,selected:kit.selected,near:kit.near,cleared:kit.cleared,
      holstered:kit.holstered,busy:kit.busy,draw:kit.carry.draw,focus:kit.carry.focus,visible:gearView.root.visible ? actor.grip.visibility : 0,
      blind:kit.carry.blind,blocked:kit.blocked,shots:kit.shots,shotZ:kit.endZ[0],score:kit.score,hits:kit.hits,ammo:Array.from(kit.ammo),reload:kit.reload,
      side:kit.carry.side,shoulder:kit.side,cycle:kit.carry.cycle,sprint:kit.carry.sprint,
      item:kit.carry.item,rocket:kit.rocket,blast:kit.blast,target:kit.target,lit:Array.from(kit.lit),x:Array.from(kit.x)},
    lens:duelCamera && {x:camera.position.x,y:camera.position.y,z:camera.position.z,
      fov:camera.fov,framing:duelCamera.framing},
    gamepad: pad.active, sideView: view === 'side', halfSpeed, viewAngle, viewPitch, cameraDistance: camera.position.distanceTo(focus),
    comparison: comparison && Boolean(npc),
    blink: face.morphTargetInfluences?.[face.morphTargetDictionary?.blink ?? -1] ?? 0,
    npcToes: comparison && npc ? npc.feet.map(f => ({ position: f.toe.getWorldPosition(p).toArray(), planted: f.planted, weight: f.influence })) : [],
    headY: head.getWorldPosition(p).y,
    headScreenY: (1 - p.project(camera).y) * (comparison && npc && canvas.clientWidth <= canvas.clientHeight
      ? Math.floor(canvas.clientHeight / 2) : canvas.clientHeight) / 2,
    hipY: hips.getWorldPosition(p).y,
    toes: actor.feet.map(f => ({ position: f.toe.getWorldPosition(p).toArray(), planted: f.planted, weight: f.influence }))
  }) } });
  import.meta.hot?.dispose(() => { renderer.setAnimationLoop(null); renderer.dispose(); });
}
start().catch(error => { console.error(error); showLoadError(status, 'Could not load the walking studio. Reload to try again.'); });

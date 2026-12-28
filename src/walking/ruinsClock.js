import * as THREE from 'three';
import { interpolateWalker, STEP } from './controller.js';
import { inputTape, loadTape, saveTape, createRuinsGhost, recordInput } from './ruinsTrial.js';
import { tideSample } from './tideworks.js';
import { aqueductSample } from './aqueduct.js';
import { crossingSample } from './ruinsCrossing.js';

function time(ticks) {
  const cents=Math.round(ticks*STEP*100);
  return Math.floor(cents/6000)+':'+((cents%6000)/100).toFixed(2).padStart(5,'0');
}

export function ruinsClock(scene,course,spawn,actor,tops) {
  const button=document.querySelector('#yard-time');
  const stage=course.checkpoints[course.first].id;
  const key=(course.toBell?'ruins.bell.1.':'ruins.tide.1.')+spawn.traversalVersion+'.'+stage;
  function toggle(){
    const url=new URL(location.href);
    if(actor)url.searchParams.delete('trial');
    else url.searchParams.set('trial','1');
    url.searchParams.delete('replay');
    location.href=url.href;
  }
  button.hidden=false;
  button.classList.add('ruins-clock');
  button.onclick=toggle;
  button.title=actor?'Exit time trial (T)':'Time a clean run from this start (T)';
  button.setAttribute('aria-pressed',String(!!actor));
  if(!actor)return {toggle};

  const run=inputTape(),tape=inputTape();
  let best=0,done=false,newBest=false;
  try{best=loadTape(tape,localStorage.getItem(key));}catch{/* Optional browser storage. */}
  const ghost=createRuinsGhost(stage,spawn,course.toBell?'bell':undefined);
  const {surfaces,crossing,aqueduct}=ghost.course;
  const contacts=[...surfaces,...tops];
  contacts.passages=surfaces.passages;
  contacts.explorer=surfaces.explorer;
  const ferry=crossingSample(crossing,surfaces,contacts),decks=aqueductSample(aqueduct,contacts);
  const machinery=tideSample(ghost.course.tide,contacts);
  const display={...spawn};
  const material=new THREE.MeshLambertMaterial({color:0x62ffeb,emissive:0x13777e,transparent:true,depthWrite:false});
  actor.model.traverse(node=>{
    if(node.isMesh){node.material=material;node.castShadow=false;}
  });
  scene.add(actor.model);
  function show(){
    const label=run.ticks?time(run.ticks):'Ready';
    button.textContent=label+(newBest?' · New best':best?' · Best '+time(best):done?' · Finish':' · Trial');
    button.classList.toggle('record',newBest);
  }
  function reset(){
    run.ticks=0;done=newBest=false;
    ghost.reset();actor.releaseContacts();actor.model.visible=false;
    show();
  }
  function advance(x,z,yaw,pace,jump,low,vault,lower,held,mode){
    if(done)return true;
    if(!recordInput(run,x,z,yaw,pace,jump,low,vault,lower,held,mode))return false;
    ghost.step(tape,run.ticks-1);
    return true;
  }
  function tick(){
    if(done || !run.ticks)return;
    if(course.finished){
      done=true;
      if(!best || run.ticks<best){
        newBest=true;
        const record=saveTape(run);
        best=loadTape(tape,record);
        try{localStorage.setItem(key,record);}
        catch{try{localStorage.setItem(key,JSON.stringify({ticks:best,rows:[]}));}catch{/* Keep session best. */}}
      }
    }
    show();
  }
  function pose(player,dt,alpha){
    actor.model.visible=!done && run.ticks>0 && run.ticks<tape.ticks;
    if(!actor.model.visible)return;
    interpolateWalker(ghost.previous,ghost.state,alpha,display);
    const separation=Math.hypot(player.x-display.x,player.z-display.z,
      player.groundY+player.y-display.groundY-display.y);
    material.opacity=.52*THREE.MathUtils.smoothstep(separation,.12,1);
    ferry(alpha);decks(alpha);machinery(alpha);
    actor.pose(display,dt,contacts);
  }
  reset();
  return {toggle,advance,tick,reset,pose,
    sample:()=>({ticks:run.ticks,best,newBest,ghost:actor.model.visible,ghostZ:ghost.state.z})};
}

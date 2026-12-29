import {yardX} from '../rivalYard.js';
import {moves,movement,moveLink,moveId} from './moves.js';
import {routeHint,stagesMenu} from './routeGuide.js';
import './style.css';

function catalogTarget(catalog,id){
  return catalog.find(([name])=>moveId(name)===id)?.[0];
}

export function guide({entry,profile,kit,drop,match,ruins,params,retry,route}){
  document.body.classList.add('showcase',profile);
  const movesMenu=document.createElement('select');
  movesMenu.id='moves';movesMenu.setAttribute('aria-label','Choose a move to practice');
  movesMenu.add(new Option('Practice a move',''));
  movesMenu.add(new Option('Full course','course'));
  const firstMove=movesMenu.length;
  for(const [i,[label]] of moves[profile].entries())movesMenu.add(new Option(label,i+1));
  document.querySelector('#drill').after(movesMenu);
  movesMenu.onchange=()=>{
    if(!movesMenu.value)return;
    location.href=moveLink(location.href,profile,movesMenu.value==='course'?null:movesMenu.selectedIndex-firstMove);
  };
  const target=catalogTarget(moves[profile],params.get('move'));
  const previousKey='studio.moves.'+profile;
  const storageKey=profile==='adventure' ? previousKey+'.4' : previousKey;
  const catalog=moves[profile];
  let checked=0,done=0;
  const refresh=()=>{
    done=0;
    for(let i=0;i<catalog.length;i++){
      const complete=(checked>>i)&1;
      done+=complete;
      movesMenu.options[firstMove+i].textContent=(complete?'✓  ':'')+catalog[i][0];
    }
    movesMenu.options[0].textContent='Moves  '+done+' / '+catalog.length;
    movesMenu.selectedIndex=0;
  };
  try{
    const stored=sessionStorage.getItem(storageKey);
    if(stored===null && profile==='adventure'){
      // Only the original list recorded Lazy. Never give credit for the old Kong slot.
      const original=Number(sessionStorage.getItem(previousKey))|0; // Speed, Kong, Lazy, Slide…
      const two=Number(sessionStorage.getItem(previousKey+'.2'))|0; // Speed, Kong, Slide…
      const one=Number(sessionStorage.getItem(previousKey+'.3'))|0; // Speed, Slide…
      checked=(original & 1) | ((original >>> 1) & ~1) | (two & ~2) | (one & 1) | ((one & ~1) << 1);
      sessionStorage.setItem(storageKey,checked);
    }else checked=Number(stored)|0;
  }catch{}
  refresh();
  let flash=0,earned='',lastSide=kit?.side,lastCover=-1;
  const moveIds=new Map(catalog.map(([key],i)=>[key,i]));
  const learned=label=>!!(route.seen & route.bits.get(label));
  const record=label=>{
    const i=moveIds.get(label)??-1;
    if(i<0 || checked&(1<<i))return;
    checked|=1<<i;
    refresh();flash=1.1;earned=label;
    try{sessionStorage.setItem(storageKey,checked);}catch{}
  };
  const box=document.createElement('aside');box.id='move-guide';
  const name={shooter:'Harbour Drop',cover:'Market Square',adventure:'Skyline Run',explorer:'Sunspire Ruins'}[profile];
  box.innerHTML='<small></small><strong></strong><div></div>';
  const [locationLabel,title,hint]=box.children;
  const stage=route && stagesMenu(route,box);
  locationLabel.textContent=name;
  const replay=document.createElement('button');
  replay.textContent='Retry';
  replay.onclick=()=>{
    if(route?.finished)location.href=moveLink(location.href,profile,null);
    else retry();
    replay.blur();
  };
  replay.hidden=true;box.append(replay);
  const launch=document.createElement('button');launch.id='sky-jump';
  launch.onclick=()=>{ui.launch=true;launch.blur();};
  document.body.append(box,launch);
  const lesson=document.getElementById('lesson');
  const set=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  const ui={launch:false,show(w,carry,dt,pad,touch){
    const tap=touch&&!pad,air=!!drop?.bailed;
    const jump=pad?'A / ×':tap?'Jump':'Space';
    const low=pad?'R3':tap?'Crouch':'C';
    const run=pad?'L3':tap?'Run':'Shift';
    document.body.classList.toggle('in-sky',air);
    box.hidden=!!match?.result && (!route || match.result<0);
    launch.hidden=!air || drop.started;
    if(!launch.hidden)set(launch,(tap?'':jump+'   ·   ')+'Drop in');
    let move=movement(w,kit,carry,drop,entry,ruins,route);
    if(route){
      if(route.climbingOut)move='Climb out';
      const added=route.seen & ~checked;
      if(added)for(let i=0;i<catalog.length;i++)if(added & (1<<i))record(catalog[i][0]);
    }else{
      if(lastCover>=0 && move==='Mantle' && kit?.cover)move='Climb out';
      if(move!=='Parachute glide' || drop?.started)record(move);
      if(match?.live && (entry==='rival' || entry==='squad' && kit.shots))record('Duel');
      if(kit && lastSide!==kit.side && !kit.cover?.turn && move!=='Turn corner')record('Switch shoulder');
    }
    lastCover=kit?.cover?.active;
    lastSide=kit?.side;
    flash=Math.max(0,flash-dt);
    set(locationLabel,flash?'✓  '+earned+'   ·   '+done+' / '+catalog.length:target?'Practice  ·  '+target:name);
    set(title,move);
    let next=lesson.textContent;
    if(air)next=(pad?'Left stick':tap?'Stick':'A / D')+' to steer  ·  Hold '+jump+' to dive';
    else if(drop){
      const lane=w.x-yardX;
      if(w.z>9 && Math.abs(lane)<2.95)next=run+' to sprint  ·  '+jump+' at the gold line';
      else if(w.z>9 && lane<0)next=jump+' at the container to climb';
      else if(w.z>9)next=run+' to sprint  ·  '+low+' to slide under';
      else if(w.groundY>1.8 && w.z>3)next=run+' + '+jump+' to clear the gap';
      else next=pad?'LT aim  ·  RT fire':tap?'Hold Aim  ·  Tap Fire':'Right click to aim  ·  Left click to fire';
    }else if(entry==='playground' && !target && w.z>-23.6){
      next='Left · Balance     /     Centre · Vault     /     Right · Slide';
    }else if(profile==='cover'){
      const cover=pad?'B / ○':tap?'Take cover':'E';
      next=kit.cover?.active>=0 ? (pad?'LT':tap?'Aim':'Right click')+' to peek  ·  Hold '+cover+' to dash' :
        cover+' at a wall  ·  '+jump+' to climb over';
    }
    if(entry==='cover' && kit.cover?.active>=0){
      if(params.get('line')==='corner')next='Shuffle to the end and push forward to turn';
      else if(params.get('line')==='vault')next='Hold '+jump+' to climb out of cover';
      else if(params.get('line')==='dash')next='Hold '+(pad?'B / ○':tap?'Take cover':'E')+' to dash to the marker';
      else next=(pad?'LT / RT':tap?'Aim / Fire':'Right click / Left click')+' to peek or blind fire';
    }
    if(target && !air){
      const fire=pad?'RT':tap?'Fire':'Left click',aim=pad?'LT':tap?'Aim':'Right click';
      if(target==='Aim')next=aim+' to aim at a rival';
      if(target==='Duel')next=aim+' to peek   ·   '+fire+' when a rival peeks';
      if(target==='Fire')next=aim+' to aim  ·  '+fire+' to shoot';
      if(target==='Reload')next=fire+' to shoot  ·  '+(pad?'X / □':tap?'Tap ammo':'R')+' to reload';
      if(target==='Crouch')next=low+' while standing or walking';
      if(target==='Strafe')next='Hold '+aim+' and move sideways';
      if(target==='Switch shoulder')next=pad?'Hold LT and tap D-pad right':tap?'Aim and tap Swap':'V to switch shoulders';
      if(target==='Zip line' && !w.zipSpeed && w.z>ruins.bell.top.back)next=run+' · '+jump+' at the stripe to catch the line';
      if(kit?.cover?.active>=0){
        if(target==='Blind fire')next=fire+' from cover without aiming';
        if(target==='Shuffle')next=(pad?'Left stick':tap?'Stick':'A / D')+' to move along the wall';
      }
    }
    if(route){
      if(stage.selectedIndex!==route.index)stage.selectedIndex=route.index;
      if(!air)next=routeHint(route,w,kit,match,move,pad,tap,learned) ?? next;
      if(route.finished){
        set(title,'Course complete');
        set(locationLabel,name+'   ·   '+done+' / '+catalog.length+' moves');
      }
      replay.hidden=!route.finished;
      set(replay,'Run again');
    }else replay.hidden=!touch || air || !lesson.classList.contains('retry');
    box.classList.toggle('cue',lesson.classList.contains('release'));
    set(hint,next);
  }};
  return ui;
}

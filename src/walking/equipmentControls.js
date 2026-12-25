import { equipmentInput, clearEquipmentInput } from './equipmentData.js';
import { DASH_HOLD } from './cover.js';
import { Pad } from '../gamepad.js';
import { focusPitch, atRack, stepEquipment, weapons, labDeck } from './equipment.js';
import { STEP } from './controller.js';
import { soundBank, DRAW, BOOM, HIT, HURT } from './weaponSound.js';

export function equipmentControls(canvas,k,w,pad,
  parts,surfaces,icons,following,follow,reset,takeCover,
  sprintSteering,driving=()=>false) {
  document.body.classList.add('equipped');
  const targets=k.targets;
  const practice=!!k.cover && targets.length>0;
  if(practice)document.body.classList.add('cover-practice');
  const hud=document.createElement('aside');
  hud.id='gear';
  hud.innerHTML=`
    <div class="kit">${weapons.map(r=>`<button class="slot" id="weapon-${r.id}" aria-label="${r.name}" style="--accent:#${r.color.toString(16)}">
      <kbd>${r.id}</kbd><span>${r.name}</span></button>`).join('')}
      <button id="store"><kbd>H</kbd><span>Stow</span></button>
    </div>
    <div id="range-score"><strong>RANGE</strong><span></span><b></b></div>
    <button id="mag" title="Reload"><strong></strong><span></span><small></small><i></i></button>
    <div class="equipment-aim"><div id="reticle"></div></div>
    <button id="swap" title="Switch shoulder (V)" aria-label="Switch shoulder"><kbd>V</kbd><span></span></button>
    <button id="interact"></button>
    <button id="turn-corner" hidden><i></i><span></span></button>
    <div id="blind-sight" hidden aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
        <path d="M20 3v7m0 20v7M3 20h7m20 0h7"/>
        <circle cx="20" cy="20" r="2.2" fill="white" stroke="none"/>
        <path class="slash" d="M11 29 29 11"/>
      </svg>
    </div>
    <div id="cover-target" hidden><span></span><i></i></div>
    <div class="touch-kit"><button id="lock">Aim</button><button id="fire">Fire</button></div>`;
  document.body.append(hud);
  const bindings=document.getElementById('bindings');
  document.getElementById('orbit-help').textContent='Alt + drag to orbit';
  document.querySelector('#drill-reset kbd').textContent='Backspace';
  document.getElementById('wheel-help').textContent='Wheel switches weapons · Alt + wheel zooms';
  const aimButton=document.getElementById('strafe');
  aimButton.textContent='Aim';
  aimButton.title='Toggle aim or hold Q. Strafe while holstered.';
  const description=canvas.getAttribute('aria-label') ?? '';
  canvas.setAttribute('aria-label',description.replace('Right-drag or hold','Hold')
    .replace('Hold Q to strafe and backpedal.','Move sideways to strafe and back to backpedal while armed.')
    .replace('Scroll to zoom.','Alt and scroll to zoom.')
    .replace('R restarts the drill.','R reloads. Backspace restarts the drill.')+
    ' Sprint and jump near an edge to leap farther. Hold Jump or tap before landing a drop to roll.'+
    (w.adventureMoves?' Jump toward a tall wall to scramble. Jump again to kick off.':'')+
    (k.lab?' Collect the kit with E.':'')+
    (k.cover?' Tap E to take or leave cover. Hold E to dash to marked cover. Tap E again to cancel. Use A and D to move along it. Press W at a clear end to turn the corner. Aim to peek. Fire without aiming for blind fire.':'')+
    ' Use 1 through 5 or the wheel to switch, H to stow, Q to aim, V to switch shoulders and left click or X to fire.');
  const gearKeys=document.createElement('div');
  gearKeys.className='gear-keys';
  gearKeys.innerHTML='<strong>Equipment</strong><span>'+(k.lab?'E · Collect kit &nbsp; ':'')+
    '1–5 · Switch &nbsp; H · Holster or draw</span>'+
    '<span>Hold right mouse or Q · Aim &nbsp; Left click or X · Fire</span><span>V · Switch shoulder</span>'+
    '<span>R · Reload</span>'+
    (k.cover?'<span>E · Take or leave cover &nbsp; A/D · Shuffle &nbsp; Aim · Peek</span><span>Hold E · Dash to marked cover &nbsp; Tap E or S · Cancel</span><span>W · Turn corner &nbsp; Click or X · Blind fire</span>':'');
  bindings.append(gearKeys);
  const pads=document.createElement('div');pads.className='gear-pads';bindings.append(pads);
  const get=(id)=>document.getElementById(id);
  const pick=get('interact'),lock=get('lock'),store=get('store'),fire=get('fire'),mag=get('mag');
  const name=mag.querySelector('strong'),number=mag.querySelector('span'),capacity=mag.querySelector('small');
  const bar=mag.querySelector('i'), score=hud.querySelector('#range-score span'), points=hud.querySelector('#range-score b');
  const reticle=get('reticle'),storeText=store.querySelector('span'),storeKey=store.querySelector('kbd');
  const slots=weapons.map((r,i)=>{
    const slot=get('weapon-'+r.id);
    slot.prepend(icons[i]);
    return slot;
  });
  const slotKeys=slots.map(b=>b.querySelector('kbd'));
  const scoreboard=get('range-score');
  scoreboard.hidden=!targets.length;
  const title=scoreboard.querySelector('strong');
  const tip=document.getElementById('lesson');
  if(practice){
    points.hidden=true;
    const restart=document.createElement('button');
    restart.textContent='Reset';
    restart.title='Restart cover practice (Backspace)';
    restart.onclick=reset;
    scoreboard.append(restart);
  }
  const touch=matchMedia('(pointer: coarse)'), audio=soundBank(w);
  window.addEventListener('keydown',audio.unlock,{once:true});
  window.addEventListener('pointerdown',audio.unlock,{once:true});
  let mouse=false, sticky=false, keyFocus=false, held=false, touchHeld=false, keyHeld=false;
  let coverPointer=-1,pressX=0,pressY=0,pressTime=-1,coverPress=false;
  const input=equipmentInput();
  let collectTime=0;
  function cycle(dir){
    if(k.inventory && dir)input.slot=1+((input.slot || k.selected || 1)-1+dir+weapons.length)%weapons.length;
  }
  function take() { if(atRack(k,w)) input.take=true; else input.toggle=true; }
  const drawn=()=>!driving() && !!k.selected && !k.holstered;
  function use() { if(drawn()) { follow(); input.fire=true; } }
  function onTap(button,fn) {
    button.onpointerdown=e=>{ if(!e.button){ audio.unlock();fn(); } };
    button.onclick=e=>{ if(e.detail===0) fn(); };
  }
  const turn=get('turn-corner'),turnText=turn.querySelector('span');
  let turnRequested=false;
  onTap(turn,()=>{follow();turnRequested=true;});
  if(k.cover){
    pick.onpointerdown=e=>{
      if(e.button || coverPointer!==-1)return;
      pick.setPointerCapture(e.pointerId);
      coverPointer=e.pointerId;
      audio.unlock();follow();takeCover();
    };
    pick.onlostpointercapture=e=>{if(e.pointerId===coverPointer)coverPointer=-1;};
    pick.onclick=e=>{if(!e.detail){follow();takeCover();}};
  }else onTap(pick,()=>{if(k.near)take();else if(k.cleared===targets.length)reset();});
  slots.forEach((b,i)=>onTap(b,()=>input.slot=i+1));
  const swap=get('swap'), sideText=swap.querySelector('span'), sideKey=swap.querySelector('kbd');
  onTap(swap,()=>input.swap=true);
  onTap(store,()=>input.toggle=true);
  onTap(mag,()=>input.reload=true);
  onTap(lock,()=>{sticky=!sticky; if(sticky)follow();});
  fire.onpointerdown=e=>{fire.setPointerCapture(e.pointerId); audio.unlock();use();touchHeld=true;};
  fire.onlostpointercapture=()=>{touchHeld=false;};
  fire.onclick=e=>{if(!e.detail)use();};
  function key(e) {
    if(!e.repeat && (e.code==='KeyW' || e.code==='ArrowUp') && k.cover && k.cover.corner>=0 && !k.cover.turn)
      turnRequested=true;
    if (e.code==='KeyE' && !atRack(k,w)) return false;
    if(e.code==='Backspace') { if(!e.repeat)reset(); return true; }
    if(!/^(Key[EHXVR]|Digit[1-5])$/.test(e.code)) return false;
    if (!e.repeat) {
      audio.unlock();
      if(e.code==='KeyE') input.take=true;
      else if(e.code==='KeyV') input.swap=true;
      else if(e.code==='KeyH') input.toggle=true;
      else if(e.code==='KeyR') input.reload=true;
      else if(e.code==='KeyX') { use();keyHeld=true; }
      else input.slot=Number(e.code.slice(-1));
    }
    return true;
  }
  window.addEventListener('keyup',e=>{if(e.code==='KeyX')keyHeld=false;});
  function startFocus(e) {
    if(e.button!==2 || !drawn() || e.altKey)return false;
    mouse=true;
    audio.unlock();follow();return true;
  }
  // Mouse events still arrive for the second button on a captured pointer.
  canvas.addEventListener('mousedown',e=>{
    if(e.altKey || (e).sourceCapabilities?.firesTouchEvents)return;
    if(e.button===2 && !mouse && (e.buttons & 1))startFocus(e);
    if(e.button!==0 || !drawn())return;
    // Aim and captured mouse look have a dedicated fire button.
    // With a free cursor the same button can also steer a sprint.
    if(mouse || keyFocus || sticky || document.pointerLockElement===canvas ||
       (pressTime<0 && following())){
      pressTime=-1;audio.unlock();use();held=true;
    }
  });
  // Ignore compatibility mouse events from taps on the touch camera.
  canvas.addEventListener('pointerdown',e=>{
    if(e.defaultPrevented || e.pointerType==='touch' || e.button!==0 || e.altKey || mouse || keyFocus || sticky)return;
    coverPress=!!k.cover && k.cover.active>=0 && !k.cover.approach;
    // The mouse can start turning between pressing Shift and pressing W.
    const steer=following() && !w.slide && !w.crouch && (e.shiftKey || sprintSteering());
    if(drawn() && document.pointerLockElement!==canvas && (coverPress || steer)){
      audio.unlock();pressX=e.clientX;pressY=e.clientY;pressTime=0;
    }
  });
  canvas.addEventListener('pointercancel',()=>{pressTime=-1;});
  // A drag selects cover or steers. A stationary click fires on
  // release, and a deliberate hold starts automatic fire.
  canvas.addEventListener('pointermove',e=>{
    if(pressTime>=0 && Math.hypot(e.clientX-pressX,e.clientY-pressY)>5)pressTime=-1;
  });
  window.addEventListener('mouseup',e=>{
    if(e.button===0){
      if(pressTime>=0 && (coverPress ? k.cover && k.cover.active>=0 : following()))use();
      pressTime=-1;held=false;
    }
    if(e.button===2) mouse=false;
  });
  function clear() {
    coverPointer=pressTime=-1;turnRequested=false;collectTime=0;
    if(k.cover)k.cover.hold=0;
    mouse=held=sticky=keyFocus=keyHeld=touchHeld=false;
    clearEquipmentInput(input);
    k.request=k.blindRequest=k.blindTime=0;
  }
  function prepare(taps,buttons,strafe,inspecting) {
    if(pressTime>=0){
      if(inspecting || !drawn() || (coverPress && (!k.cover || k.cover.active<0 || k.cover.approach)))pressTime=-1;
      else if(weapons[k.selected-1].automatic && (pressTime+=STEP)>=.16){
        pressTime=-1;use();held=true;
      }
    }
    if(taps & (Pad.interact|Pad.equip|Pad.fire))audio.unlock();
    if((buttons & Pad.interact) && atRack(k,w)){
      collectTime+=STEP;
      if(collectTime>=.2) input.take=true;
    }else collectTime=0;
    if((taps & Pad.interact) && drawn())input.reload=true;
    if(taps & Pad.equip && k.selected)input.toggle=true;
    const dir=Number(!!(taps & Pad.nextWeapon))-Number(!!(taps & Pad.previousWeapon));
    cycle(dir);
    if((taps & Pad.right) && (buttons & Pad.strafe) && drawn()) input.swap=true;
    if(taps & Pad.fire) use();
    keyFocus=strafe && drawn() && !inspecting;
    const wasAiming=input.focus;
    input.focus=drawn() && !inspecting && (mouse || keyFocus || sticky);
    // Releasing aim cancels a buffered click during a peek.
    if(wasAiming && !input.focus && k.cover && k.cover.active>=0){
      k.request=0;input.fire=false;
    }
    input.held=drawn() && !inspecting && !!(held || touchHeld || keyHeld || (buttons & Pad.fire));
    if(k.cover && k.cover.active>=0 && !k.cover.approach)return input.focus;
    return drawn() && (input.focus || input.held || input.fire || k.request>0);
  }
  function step(yaw,elevation,handsBusy=false,drawLimit) {
    turnRequested=false;
    input.yaw=yaw; input.pitch=focusPitch(elevation);
    const shots=k.shots, selected=k.selected, hits=k.hits, blast=k.blast;
    stepEquipment(k,w,input,STEP,parts,surfaces,undefined,handsBusy,drawLimit);
    input.take=input.toggle=input.fire=input.reload=input.swap=false;input.slot=0;
    if(selected!==k.selected)audio.play(DRAW,.25);
    if(k.holstered) sticky=false;
    if(k.shots!==shots) audio.shot(k,w,yaw);
    if(k.blast>blast) audio.at(BOOM,1,k.impactX,k.impactZ,yaw);
    if(k.hits!==hits) audio.play(HIT,.125);
    audio.gesture(k);
  }
  const label=(node,text)=>{ if(node.textContent!==text) node.textContent=text; };
  const marker=document.getElementById('cover-target'), metres=marker.querySelector('span');
  function destination(x,y,z){
    const c=k.cover;
    marker.hidden=z>1 || z< -1 || c.dashing;
    if(marker.hidden)return;
    marker.style.left='clamp(37px,'+(50+50*x)+'%,100% - 37px)';
    marker.style.top='clamp(var(--pin-top),'+(50-50*y)+'%,100% - 100px)';
    marker.style.setProperty('--hold',String(c.hold/DASH_HOLD));
    label(metres,Math.round(c.length)+' m');
  }
  function cornerCue(x,y,z,left){
    turn.hidden=z>1 || z< -1 || Math.abs(x)>1 || Math.abs(y)>1;
    if(turn.hidden)return;
    turn.classList.toggle('left',left);
    turn.style.setProperty('--corner-x',(50+50*x)+'%');
    turn.style.setProperty('--corner-y',(50-50*y)+'%');
    label(turnText,pad.active?'LS ↑  Turn':touch.matches?'Turn':'W  Turn');
  }
  const sight=document.getElementById('blind-sight');
  // Keep the projected marker above the scoreboard during a fast pan.
  document.body.append(sight);
  function blindSight(x,y=0,z=0){
    sight.hidden=x===undefined || k.carry.focus>.6;
    if(x===undefined || sight.hidden)return;
    // Keep a visible cue through quick drags while the camera catches up.
    const behind=z>1 || z< -1;
    sight.style.left='clamp(23px,'+(behind?50:50+50*x)+'%,100% - 23px)';
    sight.style.top='clamp(23px,'+(behind?50:50-50*y)+'%,100% - 23px)';
    sight.classList.toggle('hit',k.hitTime>0);
    sight.classList.toggle('blocked',k.blocked);
  }
  function render(inspecting,comparison) {
    const gamepad=pad.active, l=pad.labels, mobile=touch.matches&&!gamepad;
    if(gamepad && !bindings.hidden) label(pads,l.equip+' Holster / draw   ·   '+l.strafe+' Aim   ·   '+l.fire+' Fire   ·   '+l.strafe+' + '+l.center+' Shoulder'+(k.cover?'   ·   '+l.lower+' Cover / hold to dash   ·   Stick up to turn corner   ·   Aim to peek   ·   '+l.fire+' Blind fire':''));
    const active=k.carry.focus>.6 && !inspecting && drawn() && !k.busy;
    hud.classList.toggle('sighted',!inspecting && drawn() && !k.busy &&
      (active || ((!k.cover || k.cover.active<0) && k.carry.ready>.95)));
    label(sideKey,gamepad ? l.strafe+' + →' : 'V');
    label(sideText,k.side===1 ? '⇄  Right' : '⇄  Left');
    hud.classList.toggle('focused',active);
    hud.classList.toggle('split',comparison);
    hud.classList.toggle('ready',drawn());
    reticle.classList.toggle('locked',k.target>=0);
    reticle.classList.toggle('hit',k.hitTime>0);
    if(targets.length){
      label(score,k.cleared+' / '+targets.length);
      if(practice)label(title,k.cleared===targets.length?'Range clear':'Targets');
      else label(points,k.score.toString().padStart(4,'0'));
    }
    const selected=(k.selected || 1)-1;
    for(let i=0;i<slots.length;i++) {
      const offset=(i-selected+slots.length)%slots.length;
      label(slotKeys[i],!gamepad ? String(i+1) : offset===1 ? l.rightBumper : offset===slots.length-1 ? l.leftBumper : '');
      const b=slots[i], disabled=!k.near && !k.inventory;
      if(b.disabled!==disabled)b.disabled=disabled;
      b.classList.toggle('selected',k.selected===i+1 && !k.holstered);
    }
    if(store.disabled===!!k.selected)store.disabled=!k.selected;
    label(storeKey,gamepad ? l.equip : 'H');
    label(storeText,k.holstered?'Draw':k.busy?'Stowed':'Stow');
    lock.classList.toggle('selected',sticky);
    if(mag.hidden===drawn())mag.hidden=!drawn();
    if(drawn()) {
      const r=weapons[k.selected-1];
      label(name,k.reload ? 'Reloading' : r.name);
      label(number,String(k.ammo[r.id]).padStart(2,'0'));label(capacity,'/ '+r.capacity);
      const width=(k.reload ? 1-k.reload/r.reload : k.ammo[r.id]/r.capacity);
      bar.style.transform='scaleX('+width+')';
    }
    let prompt='';
    const cover=k.cover;
    if(practice){
      let hint='';
      if(!inspecting && !comparison && !cover.aiming && !cover.approach && !cover.turn && !cover.leaving && !k.busy && !k.holstered){
        if(cover.active<0)hint='Peek over teal blocks and around blue ones';
        else if(!k.shots)hint=gamepad ? l.strafe+' to peek  ·  '+l.fire+' while tucked to blind-fire' :
          mobile?'Aim to peek  ·  Fire while tucked to blind-fire':'Hold right mouse to peek  ·  Left-click while tucked to blind-fire';
        else if(!cover.low)hint=gamepad?'Push the stick sideways to change ends':
          mobile?'Move along the wall to change ends':'Press V to switch ends of the wall';
        else hint=gamepad?'Left stick to shuffle  ·  '+l.jump+' to climb':
          mobile?'Move along the wall or jump to climb':'A / D to shuffle  ·  Space to climb';
      }
      tip.hidden=!hint;
      label(tip,hint);
    }
    if(cover && cover.near>=0){
      const key=mobile?'':(gamepad?l.lower:'E')+'   ';
      if(cover.active<0)prompt=key+'Take cover';
      else if(cover.dashing)prompt=key+'Cancel dash';
      else if(cover.turn)prompt=key+'Leave cover';
      else if(k.blindTime)prompt=k.blocked?'Blind fire  ·  Blocked':k.carry.blind>0?'Blind fire':'Moving to edge';
      else if(cover.target>=0 && !cover.leaving && !cover.aiming && !inspecting && !comparison)
        prompt=mobile?'Tap to leave  ·  Hold to dash':key+'Leave  ·  Hold '+(gamepad?l.lower:'E')+' to dash';
      else {
        const action=cover.approach?'Moving to cover':cover.leaving?'Climbing':cover.aiming?
          (cover.ready ? 'Exposed' : 'Peeking') : k.holstered?'Draw to peek':cover.low?'Aim over cover':'Aim around corner';
        prompt=gamepad && keyFocus ? action+'  ·  '+l.interact+' Reload' : key+'Leave  ·  '+action;
      }
    }
    else if(k.near) prompt=(mobile?'Tap':gamepad?'Hold '+l.interact:'E')+' · Collect all five';
    else if(k.lab && !k.inventory) prompt='Return to the weapon rack';
    else if(k.lab && k.cleared===targets.length) prompt=mobile?'Range clear · Tap to reset':(gamepad?l.retry:'Backspace')+' · Range clear · Reset';
    else if(k.lab && k.busy) prompt='Hands free';
    else if(k.lab && k.holstered) prompt=mobile?'Tap a slot to draw':(gamepad?l.equip:'H')+' · Draw';
    else if(k.lab && !active && k.lit[0] && k.lit[1] && k.lit[4] && w.z>labDeck.front)
      prompt=(mobile?'Jump':gamepad?l.jump:'Space')+' · Vault the rail and climb onto 02';
    else if(k.lab && !mobile && !active && !k.shots && !w.speed) prompt=gamepad ? l.strafe+' Aim   ·   '+l.fire+' Fire   ·   '+l.leftBumper+' / '+l.rightBumper+' Switch' :
      'Hold right mouse to aim   ·   Left click to fire   ·   R to reload';
    label(pick,prompt);
    if(pick.hidden===!!prompt)pick.hidden=!prompt;
    pick.classList.toggle('take',k.near || k.lab && k.cleared===targets.length || !!cover && cover.near>=0);
    pick.classList.toggle('in-cover',!!cover && cover.active>=0);
  }
  return {audio,key,cycle,focused:()=>input.focus,startFocus,clear,prepare,step,render,destination,blindSight,cornerCue,turnRequested:()=>turnRequested,holdingCover:()=>coverPointer!==-1,swapping:()=>input.swap,enemyShot:(gun,rival)=>audio.shot(gun,rival,input.yaw),hurt:()=>audio.play(HURT,.39),aiming:()=>mouse,stop:()=>{mouse=held=false;}};
}

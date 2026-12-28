import * as T from 'three';
import { interpolateWalker,createWalker } from './controller.js';
import { applyGrid } from './floor.js';
import { groundAt } from './ground.js';
import { createCarry,interpolateCarry,focusHeight,obstruction,PISTOL } from './equipment.js';
import { createItemView } from './rangeView.js';
import { box, batch, finish, mesh, glow, ink, ceramic, gold, trim, buildWeapon } from './rangeModels.js';
import { createReaction,sampleReaction,SETTLED } from './reaction.js';
import { squadRoles } from './squad.js';
import { yardSpace } from './rival.js';
import { yardX as X,perimeter,duelDecks,duelParts } from './rivalYard.js';
import { lowCoverHeight } from './cover.js';
import './rival.css';

function print(width,height,draw) {
  const surface=document.createElement('canvas');
  surface.width=width; surface.height=height;
  draw(surface.getContext('2d'));
  const map=new T.CanvasTexture(surface);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

export function buildArena(scene,grid,opacity,{decks,obstacles,targets}) {
  const parts=new T.Group();
  const deck=applyGrid(finish(0x829cb7,0,.81),grid);
  const blue=finish(0x17519b),dark=finish(0x1e385f),silver=finish(0xbacddd);
  const amber=finish(0xf9a030),cyan=glow(0x67fcfa);
  const teal=finish(0x037e82);
  let tagged=0;
  // Preserve a solid's index through the material batches so trim,
  // lettering and the body of a block disappear together.
  function tag(index){
    for(;tagged<parts.children.length;tagged++){
      const geometry=(parts.children[tagged]).geometry;
      const id=new Uint16Array(geometry.getAttribute('position').count).fill(index);
      geometry.setAttribute('solid',new T.BufferAttribute(id,1));
    }
  }
  const lettering=(text,accent)=>{
    const map=print(768,192,c=>{
      c.fillStyle='#112949';c.fillRect(0,0,768,192);
      c.fillStyle=accent;
      c.transform(1,0,-.28,1,0,0);
      for(let j=0;j<3;j++)c.fillRect(67+j*34,25,23,142);
      c.fillStyle='#edf7ff';c.font='900 126px Arial';c.fillText(text,188,142,560);
    });
    return new T.MeshBasicMaterial({map,toneMapped:false});
  };
  const lowLabel=targets && lettering('LOW','#66f7ef');
  const highLabel=targets && lettering('HIGH','#ffbd3a');
  const sign=(x,y,z,w,h,angle,m)=>{
    const panel=mesh(parts,new T.PlaneGeometry(w,h),m,x,y,z);
    panel.rotation.y=angle;panel.castShadow=false;
  };
  for(const [i,p] of perimeter.entries()){
    const end=i<2, s=i%2 ? -1:1;
    const length=end?p.w:p.d;
    box(parts,silver,p.x,p.h/2,p.z,p.w,p.h,p.d);
    const panel=(mat,u,y,len,h,depth,relief)=>{
      const a=s*(.211+relief);
      box(parts,mat,p.x+(end?u:a),y,p.z+(end?a:u),end?len:depth,h,end?depth:len);
    };
    panel(ink,0,.31,length,.62,.026,.002);
    panel(blue,0,1.56,length,1.77,.026,.002);
    panel(dark,0,3.31,length,.18,.035,.002);
    panel(cyan,0,2.46,length,.029,.035,.002);
    for(let j=-10;j<=10;j+=2) {
      panel(trim,j,.44,.075,.43,.03,.02);
      panel(ink,j,1.54,.026,1.72,.03,.02);
    }
    for(const j of [-1,1]) {
      panel(ink,9.7*j,2.77,.64,5.54,.33,-.12);
      panel(gold,9.7*j,4.88,.65,.18,.36,-.112);
      panel(ink,9.7*j,5.54,2.15,.48,.38,-.12);
      for(let k=-2;k<=2;k++)panel(ceramic,9.7*j+.393*k,5.54,.34,.295,.06,.095);
      panel(dark,6.12*j,2.02,.16,3.98,.12,.03);
      panel(ceramic,6.12*j,2.86,.18,.92,.06,.08);
    }
    if(end)sign(X,s>0?2.8:1.55,p.z+s*.27,4.6,1.15,s>0?0:Math.PI,
      s>0?lettering(targets?'COVER':'RIVAL','#66f7ef'):lettering('HOME','#ffbd3a'));
    else sign(p.x+s*.27,1.55,0,5.8,1.45,s*Math.PI/2,lettering('SECTOR '+(i-1),'#ffbd3a'));
    tag(decks.length+obstacles.length+i);
  }
  for(const [i,p] of decks.entries()){
    const h=p.frontY,w=p.w,d=p.front-p.back,z=(p.front+p.back)/2;
    const low=h<=lowCoverHeight;
    const tint=targets ? (low?teal:blue) : (i<4?blue:dark);
    box(parts,deck,p.x,h/2,z,w,h,d,.035);
    box(parts,tint,p.x,h*.46,z,w+.012,h*.83,d+.012,.027);
    box(parts,ink,p.x,.074,z,w+.018,.148,d+.018);
    box(parts,targets && low?cyan:amber,p.x,h-.075,z,w+.025,.087,d+.025);
    for(const a of [-1,1]){
      for(const b of [-1,1]){
        const x=p.x+a*(w*.5-.105),vz=z+b*(d*.5-.105);
        box(parts,trim,x,h*.48,vz,.25,h*.79,.25,.022);
        box(parts,ceramic,x,h-.255,vz,.255,.096,.255);
      }
      for(let j=-1;j<=1;j++){
        box(parts,ink,p.x+j*w*.21,h*.46,z+a*(d/2+.008),.025,h*.62,.019);
        box(parts,ink,p.x+a*(w/2+.008),h*.46,z+j*d*.21,.019,h*.62,.025);
      }
      // Paired white chevrons indicate a traversable face.
      for(const dir of [-1,1])for(const shift of [0,.19]){
        const y=h*.49+shift, x=p.x+dir*.117;
        if(!targets)box(parts,ceramic,x,y,z+a*(d*.5+.03),.3,.067,.022).rotation.z=-dir*.59;
        box(parts,ceramic,p.x+a*(w*.5+.03),y,z+dir*.117,.022,.067,.3).rotation.x=dir*.59;
      }
      if(targets)sign(p.x,h*.5,z+a*(d*.5+.025),1.53,.385,a>0?0:Math.PI,low?lowLabel:highLabel);
      box(parts,targets && low?cyan:gold,p.x+a*(w*.5-.18),h+.006,z,.062,.009,d-.27);
    }
    tag(i);
  }
  for(const [i,p] of obstacles.entries()){
    const rail=p.kind==='rail';
    box(parts,rail?dark:ink,p.x,p.h/2,p.z,p.w,p.h,p.d,.035);
    if(rail){
      box(parts,amber,p.x,p.h-.066,p.z,p.w+.02,.132,p.d+.016,.018);
      box(parts,trim,p.x,.08,p.z,p.w+.012,.16,p.d+.026);
      for(const s of [-1,1]){
        const z=p.z+s*(p.d/2+.01);
        for(let i=-2;i<=2;i++)box(parts,ceramic,p.x+i*.21,.41,z,.117,.35,.012).rotation.z=-.45;
        for(const dir of [-1,1])box(parts,amber,p.x+dir*(p.w/2-.132),.36,z,.185,.55,.016);
      }
    }else{
      box(parts,blue,p.x,p.h/2,p.z,p.w+.02,p.h-.72,p.d+.02,.026);
      for(const y of [.38,p.h-.4])box(parts,cyan,p.x,y,p.z,p.w+.028,.042,p.d+.028);
      for(let i=0;i<6;i++)box(parts,trim,p.x,2.58-i*.092,p.z,p.w*.76,.049,p.d+.032);
    }
    tag(decks.length+i);
  }
  // Inset lane stripes, tick marks and a broken center circle on the grid.
  for(const s of [-1,1]){
    box(parts,dark,X+s*10.97,.005,0,.10,.01,29.8);
    box(parts,ceramic,X+s*10.8,.005,0,.056,.01,29.8);
    for(let j=-14;j<=14;j++)box(parts,dark,X+s*10.55,.006,j,j%5?.17:.31,.01,.045);
    for(let j=0;j<11;j++)box(parts,ceramic,X+s*2.72,.005,j-5,.116,.01,.61);
    for(const z of [-6.45,7.35])box(parts,dark,X+s*1.3,.005,z,.92,.01,.075);
  }
  const ring=mesh(parts,new T.RingGeometry(3.13,3.245,72),ceramic,X,.008,0);
  ring.rotation.x=-Math.PI/2;
  tag(opacity.length-1);
  batch(parts);
  for(const child of parts.children){
    const node=child;
    const source=node.material,material=node.material=source.clone();
    material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-arena-'+opacity.length;
    material.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile(shader,renderer);
      shader.uniforms.coverage={value:opacity};
      shader.vertexShader='attribute float solid; uniform float coverage['+opacity.length+']; varying float visibility;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          visibility=coverage[int(solid)];
        `);
      shader.fragmentShader='varying float visibility;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if(visibility<1.0 && visibility<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;
      `);
    };
  }
  scene.add(parts);
}

function rivalMaterial(model,color) {
  const body=model.getObjectByName('studio-runner');
  const mat=body.material=body.material.clone();
  // Use team colours on the mannequin’s shoulder caps and back stripe.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.jacketDye={value:new T.Color(color)};
    shader.fragmentShader='uniform vec3 jacketDye;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 dye=diffuseColor.rgb;
      float jacket=smoothstep(.28,.55,dye.r)*smoothstep(.66,.81,1.-dye.g/max(.01,dye.r));
      diffuseColor.rgb=mix(dye,jacketDye*dye.r,jacket);
    `);
  };
  mat.emissive.setHex(0xff7640);
  return mat;
}

// A released prop keeps the hand's transform at contact. Its visual
// trajectory is sampled from the same clock as the fall, including replay.
function droppedItem(items,space=yardSpace) {
  const {parts:duelParts,surfaces:duelDecks}=space;
  const from=new T.Vector3(),to=new T.Vector3();
  const start=new T.Quaternion(),end=new T.Quaternion(),q=new T.Quaternion();
  const up=new T.Vector3(0,1,0),axis=new T.Vector3(0,0,1);
  const bounds=items.map(item=>new T.Box3().setFromObject(item,true));
  let flight=0;
  return Object.assign((w,c,t)=>{
    if(!t || !c.item){flight=0;return;}
    const item=items[c.item-1];
    if(!flight){
      from.copy(item.position);start.copy(item.quaternion);
      const side=c.side<0 ? -1 : 1;
      const s=Math.sin(w.yaw),co=Math.cos(w.yaw);
      const dx=.48*s-.93*side*co,dz=.48*co+.93*side*s;
      const room=obstruction(w.x,w.groundY+.14,w.z,dx,0,dz,1.18,duelParts,duelDecks);
      const ratio=Math.max(0,room-.18);
      to.set(w.x+dx*ratio,0,w.z+dz*ratio);
      const box=bounds[c.item-1];
      to.y=groundAt(to.x,to.z,duelDecks)+.008+(side>0 ? -box.min.x : box.max.x);
      end.setFromAxisAngle(up,w.yaw+Math.PI-.37*side).multiply(q.setFromAxisAngle(axis,side*Math.PI/2));
      flight=Math.sqrt(2*Math.max(.02,from.y-to.y)/9.81);
    }
    const f=Math.min(1,t/flight),bounce=Math.min(1,Math.max(0,(t-flight)/.21));
    item.position.lerpVectors(from,to,.84*f+.16*bounce*(2-bounce));
    item.position.y=to.y+(from.y-to.y)*(1-f*f)+.19*bounce*(1-bounce);
    item.quaternion.slerpQuaternions(start,end,T.MathUtils.smoothstep(f,0,.96));
    item.scale.setScalar(1);
  },{reset:()=>{flight=0;}});
}

// ThePit's rising fragments, sampled from the same fall clock as the
// default finish. No separate timer or particle state survives a rematch.
function eliminationBeam(scene){
  const bits=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0x81fcff}),74);
  bits.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bits.boundingSphere=new T.Sphere(new T.Vector3(0,4,0),4.3);
  // Alpha blending keeps the fragments distinct over the bright home deck.
  const beam=new T.Mesh(new T.CylinderGeometry(.02,.54,6,20),new T.MeshBasicMaterial({
    color:0x1cdcff,transparent:true,depthWrite:false,toneMapped:false}));
  const transform=new T.Object3D(),group=new T.Group();
  group.add(beam,bits);scene.add(group);group.visible=false;
  return Object.assign((w,_carry,t)=>{
    group.visible=t>0 && t<SETTLED;
    if(!group.visible)return;
    const fade=1-t/SETTLED;
    group.position.set(w.x,w.groundY+w.y,w.z);
    beam.position.y=3+t;beam.material.opacity=.56*fade;
    transform.scale.setScalar(.084*fade);
    for(let j=0;j<bits.count;j++){
      const r=(.17+.78*t)*Math.cos(j*8),phase=j*2.4+t*3;
      transform.position.set(Math.sin(phase)*r,j*.024+t*t*(1+j%4),Math.cos(phase)*r);
      transform.rotation.set(phase,t,0);
      transform.updateMatrix();bits.setMatrixAt(j,transform.matrix);
    }
    bits.instanceMatrix.needsUpdate=true;
  },{reset:()=>{group.visible=false;}});
}

// Align the fill to the left of the billboard, including in orbit view.
function overhead(scene,own=false){
  const cameraRight=new T.Vector3();
  const base=new T.Sprite(new T.SpriteMaterial({color:0x102441,depthWrite:false,toneMapped:false}));
  const fill=new T.Sprite(new T.SpriteMaterial({depthWrite:false,toneMapped:false}));
  base.renderOrder=5;fill.renderOrder=6;
  fill.center.x=0;
  scene.add(base,fill);
  return (camera,w,y,value,visible)=>{
    base.visible=fill.visible=visible && value>0;
    if(!base.visible)return;
    base.position.set(w.x,y,w.z);
    const width=Math.min(1.48,base.position.distanceTo(camera.position)*.078);
    base.scale.set(width,width*.133,1);
    fill.position.copy(base.position).addScaledVector(cameraRight.setFromMatrixColumn(camera.matrix,0),-width*.477);
    fill.scale.set(width*.954*value/100,width*.085,1);
    fill.material.color.setHex(value<=25?0xff5445:own?0x51efb1:0xffbe45);
  };
}

function opponent(scene,actor,match,i,items,beam){
  const team='actors' in match;
  const space=team?match.space:yardSpace;
  const {parts:duelParts,surfaces:duelDecks}=space;
  const w=team?match.actors[i]:match.rival,previous=team?match.previous[i]:match.previous;
  const gun=team?match.guns[i]:match.gun,hit=team?match.impacts[i]:match.rivalHit;
  const color=team?squadRoles[i].color:0x20eeff;
  const material=match.outfits ? actor.model.getObjectByName('studio-runner').material : rivalMaterial(actor.model,color);
  material.emissive.setHex(0xff7640);
  const prop=new T.Group();
  scene.add(actor.model,prop);
  // Cloned transforms, shared meshes. Weapons, casings, clocks and
  // drop poses remain attached to their original owner after a takedown.
  const view=createItemView(prop,team?items.map(item=>item.clone()):[buildWeapon(PISTOL)],gun,duelDecks);
  const pose=createWalker(0),carry=createCarry(),reaction=createReaction();
  const finish=beam?eliminationBeam(scene):droppedItem(view.items,space);
  const mark=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false,
    map:print(96,72,c=>{
      c.beginPath();c.moveTo(1,3);c.lineTo(95,3);c.lineTo(48,68);c.closePath();
      c.fillStyle='#fff';c.fill();c.strokeStyle='#102441';c.lineWidth=7;c.stroke();
    })}));
  scene.add(mark);
  const bar=overhead(scene);
  function show(alpha,dt,camera,player){
    interpolateWalker(previous,w,alpha,pose);
    interpolateCarry(carry,gun.previous,gun.carry,alpha);
    actor.pose(pose,dt,duelDecks,carry,sampleReaction(hit,alpha,reaction));
    view.pose(actor.grip,carry);
    finish(pose,carry,reaction.fall);
    const warning=team?match.warning[i]:match.warning;
    material.emissiveIntensity=(team?match.stagger[i]:match.stagger)*1.25;
    const y=focusHeight(pose),p=camera.position;
    const dist=Math.hypot(p.x-pose.x,p.y-y,p.z-pose.z);
    const clear=obstruction(p.x,p.y,p.z,pose.x-p.x,y-p.y,pose.z-p.z,1,duelParts,duelDecks)>=.999;
    const behind=(pose.x-player.x)*camera.matrix.elements[8]+(pose.z-player.z)*camera.matrix.elements[10]>0;
    actor.model.visible=prop.visible=(!beam || !reaction.fall) && (!behind || clear);
    const hp=team?match.health[i]:match.enemyHP;
    const visible=clear || (!!match.arena?.cover &&
      obstruction(p.x,p.y,p.z,pose.x-p.x,y+.8-p.y,pose.z-p.z,1,duelParts,duelDecks)>=.999);
    mark.visible=!match.result && visible && hp>0;
    mark.position.set(pose.x,y+.54,pose.z);
    const width=Math.min(.46,dist*.022)*(1+.36*warning);
    mark.scale.set(width,width*.75,1);
    bar(camera,pose,y+.65+width*.48,hp,mark.visible);
    mark.material.color.setHex(warning>.12?0xff5126:team?color:0x47fff3);
  }
  return {show,reset:()=>{actor.releaseContacts();finish.reset();}};
}

export function createRivalView(scene,actors,match,items,retry,roam=false,beam=false) {
  const team='actors' in match;
  const ownBar=overhead(scene,true);
  const opponents=actors.map((actor,i)=>opponent(scene,actor,match,i,items,beam));
  const finishPlayer=beam?eliminationBeam(scene):droppedItem(items,team?match.space:yardSpace);
  const panel=document.createElement('div');
  panel.id='duel';
  if(team)panel.className='squad';
  const roster=team ? squadRoles.map(r=>
    '<div style="color:#'+r.color.toString(16)+'"><span>'+r.name+'</span><b>100</b><i></i></div>').join('') :
    '<div><span>Rival</span><b>100</b><i></i></div>';
  panel.innerHTML=`<div class="injury"></div><div class="match">
    <div><span>You</span><b>100</b><i></i></div><strong>VS</strong>${roster}
    <em></em></div>
    <div class="bearing" hidden aria-hidden="true"></div>
    <button class="invite">Move or aim to begin</button>
    <div class="result" hidden><section><small>${team?'SQUAD · 1V3':'RIVAL DUEL'}</small><strong></strong><p></p><button>Rematch</button></section></div>`;
  document.body.append(panel);
  const read=(s)=>panel.querySelector(s);
  const invite=read('.invite'),status=read('em'),end=read('.result'),banner=read('section strong'),stats=read('p');
  const injury=read('.injury'),bars=panel.querySelectorAll('i'),score=panel.querySelectorAll('b');
  const rematch=read('section button'),bearing=read('.bearing');
  rematch.onclick=retry;
  let start=false;
  invite.onclick=()=>{start=true;};
  const label=(e,t)=>{if(e.textContent!==t)e.textContent=t;};
  function health(i,value) {
    const text=value || !team ? String(value) : '×';
    if(score[i].textContent===text)return;
    label(score[i],text);
    bars[i].style.transform='scaleX('+value/100+')';
    score[i].parentElement.classList.toggle('out',!value);
  }
  const states={Patrol:'Patrolling',Investigate:'Alert',Pursue:'Closing in',Cover:'Taking cover',Search:'Searching',Engage:'Aiming'};
  function show(alpha,dt,camera,player,carried,pad,touch) {
    for(const rival of opponents)rival.show(alpha,dt,camera,player);
    const fall=match.playerHit;
    finishPlayer(player,carried,T.MathUtils.lerp(fall.previous.fall,fall.current.fall,alpha));
    health(0,match.hp);
    ownBar(camera,player,focusHeight(player)+.51,match.hp,!match.result && (!!match.arena?.cover || match.live && (!roam || !!match.arena)));
    injury.style.opacity=match.result?'0':String(match.hurt*2.8);
    panel.hidden=roam && (!match.live || match.result>0 || document.body.classList.contains('driving'));
    invite.hidden=roam || match.live;
    label(invite,touch?'Tap to begin':pad?'Move or hold aim to begin':'Move or aim to begin');
    status.hidden=!match.live || !!match.result;
    let done=match.result<0 && fall.current.fall>=SETTLED;
    if(team){
      done ||= match.escaped || match.result>0 && match.impacts.every(a=>a.current.fall>=SETTLED);
      const i=match.shooter,warning=i>=0 && match.warning[i]>.08 && !match.result;
      for(let j=0;j<squadRoles.length;j++)health(j+1,match.health[j]);
      const call=warning ? squadRoles[i].name+' · Incoming' : match.signal ? 'Flank signal' :
        match.flanker>=0 ? squadRoles[match.flanker].name+' flanking' :
        match.remaining===1 ? 'Last opponent' : match.remaining+' opponents';
      label(status,call);status.classList.toggle('warn',warning);
      // Point toward the winding-up shooter in the actual view frame,
      // including a threat outside the field of view or behind the player.
      bearing.hidden=!warning;
      if(warning){
        const w=match.actors[i],dx=w.x-player.x,dz=w.z-player.z,m=camera.matrix.elements;
        const angle=Math.atan2(m[0]*dx+m[2]*dz,-m[8]*dx-m[10]*dz);
        bearing.style.transform='translate(-50%, -50%) rotate('+angle+'rad)';
        bearing.style.opacity=String(.55+.45*match.warning[i]);
      }
    }else{
      health(1,match.enemyHP);
      label(status,match.warning>.12?'Incoming':match.gun.reload?'Reloading':states[match.intent]);
      status.classList.toggle('warn',match.warning>.12);
      done ||= match.result>0 && match.rivalHit.current.fall>=SETTLED;
    }
    panel.classList.toggle('finishing',!!match.result && !panel.hidden);
    end.hidden=!done;
    if(done){
      label(banner,team && match.escaped?'Escaped the market':team ? match.result>0?'Squad defeated':'Squad wins' : match.result>0?'Duel won':'Rival wins');
      const result=match.result>0?'You  '+match.hp+' HP':team?(3-match.remaining)+' of 3 defeated':'Rival  '+match.enemyHP+' HP';
      label(stats,match.time.toFixed(1)+' s   ·   '+result);
      label(rematch,pad?pad+'   ·   Rematch':touch?'Rematch':'Backspace   ·   Rematch');
    }
  }
  return {show,begin:()=>start,reset:()=>{
    start=false;
    finishPlayer.reset();
    for(const r of opponents)r.reset();
  }};
}

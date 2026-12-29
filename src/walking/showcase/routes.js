// Course distances increase along -Z. A checkpoint stores a safe approach,
// never a pose in the middle of an action. Only the fixed step advances it.
import {deck,crossbar,climbParts,canyonBase,canyonWalls,yardHeight as H,yardX as X,
  yardVaultParts,lazyDeck,lazyLine,wallLip,turnX,turnBase,turnWall,turnExit,turnLips,turnStart} from '../../parkour/layout.js';
import {climbFaces} from '../course.js';
import {coverGap,lowCoverHeight} from '../cover.js';
import {yardX,coverArena,perimeter} from '../rivalYard.js';
import {quay,resetDrop} from './quay.js';
import {VAULT_END} from '../walkerData.js';
import {moves,movement} from './moves.js';

function stage(id,name,x,s,y=0){
  return {id,name,x,z:-s,y};
}
function skyline(){
  const approachX=X+lazyLine.shift;
  const decks=[deck(approachX,4.25,15.65,lazyLine.begin,H),lazyDeck(approachX),
    deck(X,4.25,lazyLine.end,57,H),
    {...deck(X,.23,57,64,H),sideSupport:.032},deck(X,4,64,71,H),
    deck(X,4,75.5,84,H),deck(X,.64,87.03,87.9,H),deck(X,4,88.58,97,H),
    deck(X,2.4,99.45,101.6,H),deck(X,4,103.55,112,H)];
  const parts=yardVaultParts.map(p=>({...p,x:p.x+lazyLine.shift}));
  const slideStripe=49;
  crossbar(parts,X,slideStripe+2,H,'bar',4);
  crossbar(parts,X,72.68,H,'pole',4);
  const high=H+2.85,mid=high-1.85,low=mid-2.7;
  decks.push(deck(X,4,112,122,high),deck(X,4,122,133,mid),deck(X,4,133,143,low));
  const bend=147;
  const translate=p=>deck(p.x-turnX+X,p.w,bend-p.front,bend-p.back,p.frontY-turnBase+low);
  // Allow room to lower onto the front lip even after a late wall kick.
  const ledge=translate(turnLips[0]),runway=translate(turnLips[1]);
  ledge.back=-bend-5.94;
  // A pull-up finishes one braking step in from the painted edge.
  ledge.lowerReach=1.32;
  const corner=translate(turnWall),exit=translate(turnExit);
  // The ledge transfer leaves the runner facing west. Rotate the practice
  // channel into that heading and extend the catch deck up to its lip.
  const lane={x:X-13,z:-bend-1.54,y:runway.frontY,yaw:Math.PI/2};
  const edge=runway.x+runway.w/2;
  runway.w=edge-lane.x+wallLip;runway.x=edge-runway.w/2;
  const panels=canyonWalls.map((p,panel)=>{
    const s=p.x-X-lane.z;
    return {...deck(lane.x+(p.front+p.back)/2,p.front-p.back,s-p.w/2,s+p.w/2,
      lane.y+p.frontY-canyonBase),panel};
  });
  const summit=deck(lane.x-19.65,8,-lane.z-2,-lane.z+2,lane.y+H-canyonBase);
  decks.push(translate(turnStart),corner,exit,ledge,runway,...panels,summit);
  const stages=[
    stage('speed','Speed vault',approachX,18,H),stage('lazy','Lazy vault',approachX,34,H),
    stage('slide','Slide',X,45,H),stage('balance','Balance beam',X,54,H),stage('swing','Swing',X,64.9,H),
    stage('precision','Precision jump',X,77,H),stage('rebound','Linked jumps',X,90,H),
    stage('rise','Wall climb',X,105,H),stage('roll','Landing roll',X,115,high),
    stage('shoulder','Shoulder roll',X,126,mid),stage('corner','Inside corner',X,139,low),
    {...stage('ledge','Lower and shimmy',ledge.x+ledge.w/2-.62,bend+4.32,ledge.frontY),yaw:Math.PI/2},
    {...stage('canyon','Wall run',lane.x+2,-lane.z,lane.y),yaw:lane.yaw}
  ];
  return {decks,parts,stages,approachX,slideStripe,summit,runway,lane,ledge,corner,exit,x:X,finish:18.4,end:bend+7.25};
}
const box=(kind,x,s,w,d,h,y=0)=>({kind,x,z:-s,w,d,h,y});
function arena(decks,parts,obstacles,spawns,cover){
  const solids=[...decks,...parts.map(p=>deck(p.x,p.w,-p.z-p.d/2,-p.z+p.d/2,p.h+p.y))];
  return {decks,surfaces:decks,parts,obstacles,solids,spawns,cover,damageScale:.32,
    patrolX:spawns.map(([x])=>yardX+x),patrolZ:spawns.map(([,z])=>z)};
}
function harbour(){
  const x=yardX,upper=x+3.1;
  const decks=[{...deck(x,4,24,31,1.94),finish:'cargo'},
    {...deck(x,4,33.35,39,2.17),finish:'cargo'}];
  // The foot of the staircase meets the apron. Its exposed left side
  // also offers a faster mantle directly onto a higher tread.
  const stairStart=47.48;
  for(let i=0;i<14;i++){
    const h=(i+1)*.18;
    decks.push({...deck(upper,3.2,stairStart+i*.42,stairStart+(i+1)*.42,h),kind:'tread',
      travelFront:i?h-.09:0,travelBack:Math.min(2.52,h+.09)});
  }
  decks.push(deck(upper,3.2,53.36,60,2.52));
  const sill=box('wall',x,15,2.7,.52,.86);
  decks.windows=[sill];
  decks.continuousStairs=true;
  const ladder={...climbParts[0],x:upper,y:2.52,z:-60.42};
  const bridge=ladder.y+ladder.h;
  const wall={...climbParts[2],x:upper,z:-70,y:0,h:bridge+13.5,d:4};
  const top=wall.y+wall.h;
  const obstacles=[quay.obstacles[0],box('shutter',x,6,4.45,1.04,.94,1.49),
    box('post',x-2.35,6,.38,1.04,2.43),box('post',x+2.35,6,.38,1.04,2.43),
    sill,box('wall',x,15,2.7,.52,1.1,2.84),
    box('wall',x-2.1,15,1.5,.52,3.94),box('wall',x+2.1,15,1.5,.52,3.94)];
  // The landing apron funnels into one opening at each obstacle.
  const sides=[];
  for(const dir of [-1,1]){
    sides.push(box('quay',x+dir*4.97,16,.48,68,2.86));
    for(const [s,edge] of [[-8.4,2.3],[6,2.54],[15,2.85]]){
      const width=4.73-edge;
      sides.push(box('quay',x+dir*(edge+width/2),s,width,1.1,2.86));
    }
  }
  sides.push(box('quay',x-1.76,52.76,6.46,1.11,3.12));
  const divingBoard=box('walkway',upper,75,3.8,6,.24,top-.24);
  const parts=[...obstacles,...sides,ladder,box('walkway',upper,64.42,3.2,7.16,.24,bridge-.24),
    wall,divingBoard,{...box('wall',upper,77.84,3.8,.2,.31,top),takeoff:true},
    box('quay',upper,102,11,.5,1.27)];
  for(const side of [-1,1])parts.push(box('guard',upper+side*1.84,73.3,.12,9.1,1,top));
  decks.landingPad=deck(upper,10,78,97,0);
  decks.climbs=climbFaces(parts);
  const stages=[
    stage('drop','Drop in',x,-14.6),stage('vault','Speed vault',x,-14.6),
    stage('fire','Fire lane',x,-6),stage('slide','Low shutter',x,0),
    stage('window','Window vault',x,9),stage('cargo','Container climb',x,18),
    stage('gap','Gap jump',x,25.5,1.94),stage('roll','Landing roll',x,35,2.17),
    stage('stairs','Stairs',x,43),stage('ladder','Ladder',upper,54,2.52),
    stage('wall','High wall',upper,62,bridge),stage('dive','Jump to the pad',upper,69.2,top)
  ];
  const range=arena(decks,parts,obstacles,[[0,-2.5],[3.4,-4],[-3,-1]],false);
  range.exitZ=-17;
  return {x,upper,stages,decks,parts,range,end:103,finish:98,top,diveZ:divingBoard.z-divingBoard.d/2};
}
export function market(){
  // A tucked head stays below the rim. A standing shoulder can sight
  // down onto the facing crates without hitting the near edge first.
  const x=yardX,parts=[...perimeter];
  const decks=coverArena.decks.slice(0,3).map(p=>p.frontY>lowCoverHeight ? p : deck(p.x,p.w,-p.front,-p.back,1.24));
  const stages=[stage('low','Take cover',x,-7.6),stage('corner','High cover',x+3.1,-.38),
    stage('out','Climb out',x+.5,6.4),stage('duel','Last stand',x+.5,10.5)];
  // The player's three linked faces are a separate lane from the defenders.
  const posts=[[-3.9,11.3],[5.1,11.8],[-5.85,2.4]].map(([dx,s])=>
    ({...deck(x+dx,2.85,s-.7,s+.7,1.34),defender:true}));
  const spawns=posts.map(p=>[p.x-x,p.back-coverGap]);
  const range=arena([...decks,...posts],parts,[],spawns,true);
  range.playerBlocks=decks.length;
  return {stages,decks:range.decks,parts,x,range,finish:13.3,end:15.5};
}

export function createRoute(entry,params){
  if(params.has('move') || params.has('line') || params.has('trial'))return;
  const build=entry==='canyon'?skyline:entry==='drop'?harbour:entry==='squad'?market:null;
  if(!build)return;
  const r=build();
  const first=Math.max(0,r.stages.findIndex(c=>c.id===params.get('checkpoint')));
  const catalog=moves[r.summit?'adventure':r.range.cover?'cover':'shooter'];
  const bits=new Map(catalog.map(([name],i)=>[name,1<<i]));
  return Object.assign(r,{entry,first,index:first,fell:false,finished:false,
    bits,seen:0,inCover:false,climbingOut:false});
}
export function startRoute(r,w,drop,kit,checkpoint=r.first){
  if(!r.fell)r.seen=0;
  r.index=checkpoint;
  r.fell=r.finished=r.inCover=r.climbingOut=false;
  r.brake=true;
  const c=r.stages[checkpoint];
  if(drop){
    drop.limit=1.38;
    drop.line=checkpoint?'vault':null;
    resetDrop(drop,w,kit);
    if(!checkpoint)return;
  }
  w.x=c.x;w.z=c.z;w.groundY=c.y;w.y=0;w.yaw=Math.PI+(c.yaw ?? 0);
}
// A precision landing can last just one simulation step. Collect the
// performed moves here and let the guide read them at the display rate.
export function stepRoute(r,w,match,k,drop,swapped=false){
  if(drop?.bailed){
    if(drop.started)r.seen|=r.bits.get('Parachute glide');
    return;
  }
  const move=movement(w,k,k?.carry,drop,r.entry,null,r);
  r.seen|=r.bits.get(move) ?? 0;
  if(k?.cover){
    if(swapped)r.seen|=r.bits.get('Switch shoulder');
    if(match.live && k.shots)r.seen|=r.bits.get('Duel');
    r.climbingOut=move==='Mantle' && (r.inCover || r.climbingOut);
    if(r.climbingOut)r.seen|=r.bits.get('Climb out');
    r.inCover=k.cover.active>=0;
  }
  if(k && w.crouch>.5 && !w.slideRemaining)r.seen|=r.bits.get('Crouch') ?? 0;
  if(r.ledge && r.decks[w.face]===r.ledge && w.action)r.index=r.stages.length-2;
  if(w.action || w.vaultTime<VAULT_END || w.y>.02)return;
  const s=-w.z;
  if(r.summit){
    if(w.groundY<1){r.fell=true;return;}
    r.finished ||= Math.abs(w.groundY-r.summit.frontY)<.01 && w.x<r.lane.x-r.finish;
    if(w.x<X-4 && Math.abs(w.groundY-r.runway.frontY)<.01)r.index=r.stages.length-1;
    if(w.x<X-4 && Math.abs(w.groundY-r.ledge.frontY)<.01)r.index=r.stages.length-2;
  }else{
    if(!r.range.cover){
      const offPier=Math.abs(w.x-r.x)>9.45 || s < -17.9 || s>r.end;
      const missedCargo=s>24 && s< -r.decks[1].back && w.groundY<1;
      const missedClimb=s>54 && w.z>r.diveZ+.1 && w.groundY<1;
      if(offPier || missedCargo || missedClimb){r.fell=true;return;}
    }
    const finishX=r.upper ?? r.x+.5;
    r.finished ||= s>=r.finish && Math.abs(w.x-finishX)<2.83 && w.groundY<.1 && (!r.range.cover || match.result>0);
  }
  // A fast jump can carry the runner past the start of a short stage.
  for(let i=r.index+1;i<r.stages.length;i++){
    const c=r.stages[i];
    if(!c.yaw && s>=-c.z-.01 && Math.abs(w.groundY-c.y)<.1)r.index=i;
  }
}

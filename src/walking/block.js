import { createDoors, shop, shopParts, wallDepth, doorway } from '../shops.js';
import { barTop } from './course.js';

export const blockDrills = [
  ['block','City block'], ['market','Market · 1v3'], ['heights','Stairs & windows'],
  ['trampolines','Trampolines'],
  ['crowd','Pedestrians'], ['traffic','City traffic']
];
export const towerX=-16, level=3.6, stairWidth=2.8;
const windowOffset=3.8, singleWidth=1.24, doubleWidth=2.1, wideWidth=3;
export const windowX=towerX+windowOffset, narrowWindowX=towerX-windowOffset;
export const windowHead=2.84;
const marketFront=-4;
export const crossings=[-28,28], avenues=[7,32];
export const parked={x:8.7,z:1.85,yaw:-Math.PI/2};

// A flight has a solid core, while both side galleries are thin slabs.
// Keep the underside available for movement, camera and weapon tests.
function stairHouse(profile) {
  const floors=[], shell=[], accents=[], slabs=[], windows=[], frames=[];
  function box(out,x,y,z,w,h,d,kind='wall'){
    out.push({kind,x:towerX+x,y,z,w,h,d});
  }
  const parapets=[];
  const step=.41,n=20,rise=level/n,front=-4,first=-6.2,mid=first-step*n,second=mid-3.2;
  const crest=second-step*n,back=crest-3.2,roof=2*level;
  function flight(start,y){
    for(let j=0;j<n;j++){
      const top=y+(j+1)*rise;
      floors.push({kind:'tread',x:towerX,w:stairWidth,front:start-j*step,back:start-(j+1)*step,
        frontY:top,backY:top,travelFront:y+(j?j+.5:0)*rise,travelBack:y+Math.min(n,j+1.5)*rise});
    }
    const top=y+level;
    floors.push({kind:'landing',x:towerX,w:stairWidth,front:start-n*step,back:start-n*step-3.2,
      frontY:top,backY:top,travelFront:top,travelBack:top});
  }
  flight(first,0);flight(second,level);
  const slab=(x,y,near,far,w)=>
    box(slabs,x,y-.18,(near+far)/2,w,.18,near-far,'bar');
  const half=stairWidth/2;
  // Cut the jambs and lintel out of the wall itself. Each exposed face
  // belongs to just one box, including the inside returns of the opening.
  const jamb=.10, lintel=.12, ceiling=level-.18, rear=back-.16;
  function opening(x,z,side,span,top){
    const outer=span+2*jamb;
    box(windows,x,0,z,side?.52:span,.86,side?span:.52);
    for(const sign of [-1,1]){
      const offset=sign*(span+jamb)/2;
      box(frames,x+(side?0:offset),0,z+(side?offset:0),side?.32:jamb,windowHead,side?jamb:.32);
    }
    box(frames,x,windowHead,z,side?.32:outer,lintel,side?outer:.32);
    box(shell,x,windowHead+lintel,z,side?.32:outer,top-windowHead-lintel,side?outer:.32);
  }
  function endWall(sign,z,span,inner,top){
    const lo=windowOffset-span/2-jamb, hi=windowOffset+span/2+jamb;
    box(shell,sign*(inner+lo)/2,0,z,lo-inner,top,.32);
    opening(sign*windowOffset,z,false,span,top);
    box(shell,sign*(hi+6)/2,0,z,6-hi,top,.32);
  }
  for(const sign of [-1,1]){
    const lane=sign*(6+half)/2;
    slab(lane,level,front+2.35,back,6-half);
    slab(lane,roof,front,back,6-half);
    endWall(sign,front,sign<0?singleWidth:doubleWidth,half,ceiling);
    endWall(sign,rear,sign<0?singleWidth:wideWidth,0,roof);
    // Upstairs the balcony doors retain their full width for wall runs.
    box(shell,sign*5.65,level,front,.7,roof-level-.18,.32);
    box(shell,sign*windowOffset,level+2.65,front,3,roof-level-.18-2.65,.32);
    const sideX=sign*5.84;
    let edge=front-.16;
    box(shell,sideX,level,(edge+back)/2,.32,roof-level-.18,edge-back);
    for(const [center,span] of [[-11,wideWidth],[-22,singleWidth]]){
      const near=center+span/2+jamb;
      box(shell,sideX,0,(edge+near)/2,.32,ceiling,edge-near);
      opening(sideX,center,true,span,ceiling);
      edge=center-span/2-jamb;
    }
    box(shell,sideX,0,(edge+back)/2,.32,ceiling,edge-back);
    box(accents,lane,level,front+2.29,6-half,.85,.12);
    // Leave the facing edges open for takeoff and a two-hand catch.
    box(accents,sign*5.94,level,front+1.19,.12,.85,2.2);
    // Thin, solid tops can catch a descending foot. The back wall supports
    // the rear lip, while the front and side lips sit on the roof slab.
    box(parapets,sign*5.9,roof,(front-.2+back)/2,.2,.55,front-.2-back,'bar');
  }
  box(parapets,0,roof,back-.16,12,.55,.32,'bar');
  box(parapets,0,roof,front-.10,12,.55,.2,'bar');
  slab(0,roof,front,second,stairWidth);
  box(shell,0,ceiling,front,stairWidth,.18,.32);
  box(shell,0,level,front,stairWidth+1.8,roof-level-.18,.32);
  const facade=shell[shell.length-1];
  const faces=slabs.map(p=>({...barTop(p),platform:p}));
  if (profile === 'adventure') faces.push({...barTop(facade),runWall:facade});
  return {floors,shell,accents,parapets,slabs,windows,frames,faces,facade,mid,second,back,crest};
}

export function createBlock(profile = 'shooter') {
  const house=stairHouse(profile);
  // Both pads face the rear parapet. Keep the two window runouts and
  // the centre of the roof jump lane clear between and beside them.
  const pads=[];
  if (profile==='shooter') for (const side of [1,-1]) {
    // Leave a full sprint's ascent between toe-off and the parapet.
    const z=house.back-5.1, size=2.6, top=.12;
    pads.push({kind:'landing',x:towerX+side*2.05,w:size,front:z+size/2,back:z-size/2,
      frontY:top,backY:top,travelFront:top,travelBack:top,rise:level*(side===1 ? 3 : 2.5)});
  }
  const market=shop('slide',0,0,marketFront,1);
  const shops=[market,shop('swing',14,0,-4,1,{w:3,d:3.2}),shop('single',14,0,-18,1)];
  // The front counters have a crouch-height protected face and room at
  // either end to peek. Leave a second room behind the interior sliders.
  for(const p of market.fixtures)if(p.kind==='bar'){
    p.h=1.34;
    p.w=1.65;
    p.d=3;
    if(p.z> -12){p.w=2.95;p.d=1.25;p.x=Math.sign(p.x)*2.67;}
  }
  const partition=[];
  const z=-12.5, gap=doorway.width;
  for(const side of [-1,1])partition.push({kind:'wall',x:side*(market.w+gap)/4,y:0,z,
    w:(market.w-gap)/2,d:wallDepth,h:market.h});
  partition.push({kind:'wall',x:0,y:doorway.height,z,w:gap,d:wallDepth,h:market.h-doorway.height});
  market.entrances.push({...market.entrances[0],z});
  const doors=createDoors(shops);
  const islands=[];
  for(const side of [-1,1])for(const row of [0,1]){
    islands.push({kind:'bar',x:side*(row?16:7),y:0,z:row?23:17,w:5,h:1.26,d:2});
  }
  const solids=[...shops.flatMap(shopParts),...partition,...house.shell,...house.frames,...house.windows,...house.slabs,...house.accents,...house.parapets,...islands];
  const parts=[...solids,...doors.panels];
  const surfaces=Object.assign([...house.floors,...pads],{pads,continuousStairs:true,gradeSpeed:5,requireIntent:true,faces:house.faces,windows:house.windows,parapets:house.parapets});
  // Shop frames are narrower than every car. The stair house has a
  // wider entry, so use its ground walls, sills and the stair core.
  const buildings=shops.map(s=>({kind:'wall',x:s.x,y:0,z:s.z,w:s.w,d:s.d,h:s.h}));
  const start=house.floors[0].front;
  buildings.push(...house.shell.filter(p=>!p.y),...house.frames.filter(p=>!p.y),...house.windows,...house.accents.filter(p=>!p.y),
    {kind:'wall',x:towerX,y:0,z:(start+house.back)/2,w:stairWidth,d:start-house.back,h:level*2},...islands);
  const cover=market.fixtures.filter(p=>p.kind==='bar');
  return {house,shops,market,doors,partition,parts,solids,buildings,islands,surfaces,cover};
}

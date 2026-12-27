import { deck } from '../parkour/layout.js';

export const FIRST=0, SECOND=1, LIFT=2, CATCH=3;
export const CRACK_TIME=3.2, LIFT_RISE=3.6, ARM=6.5;
export const STRIPE=.93;

// The aqueduct begins flush with the rear edge of the summit cap.
// Fixed masonry, the motion anchors and the exposed lips set both
// collision and drawing dimensions. Distances increase down the route.
export function aqueductData(surfaces,cap) {
  const h=cap.y+cap.h, start=-cap.z+cap.d/2;
  const line=start+8;
  // Both approaches project 21 cm toward the swing, keeping the
  // closest rim outside the full hanging clearance.
  const entry=deck(0,5.6,start,line+.21,h);
  const launch=deck(0,4.6,line+15.2-.21,line+21.5,h+1.02);
  const upper=launch.frontY+.86+LIFT_RISE;
  const gallery=deck(0,3.6,line+29,line+35,upper);
  const edge=-gallery.back+1.88, level=upper+1.17;
  const stones=[deck(0,3.4,edge,edge+1.48,level),deck(2.98,1.8,edge,edge+1.48,level)];
  const cliff=deck(1.01,6,edge+1.48,edge+5.5,level+3.92);
  const runway=deck(4.96,1.68,edge,edge+7,level);
  const wall=deck(6.62,2.1,edge+2,edge+14.6,level+4.4);
  const end=deck(3,5.2,edge+19.9,edge+28,level+1.12);
  const piers=[entry,launch,gallery,runway];
  surfaces.push(...piers,wall,cliff,end);
  const stoneFace=surfaces.length;
  for(const p of stones) {
    p.gripOnly=true;
    p.oneWay=true;
    surfaces.push(p);
  }
  const anchors=[
    {x:0,w:3.6,d:4,z:-line-4,y:h+.31,range:.81,phase:0},
    {x:0,w:3.6,d:4,z:-line-11.2,y:h+1,range:.81,phase:Math.PI},
    {x:0,w:3.9,d:4,z:-line-25.27,y:launch.frontY+.86,range:0,phase:0},
    {x:3,w:3.92,d:4,z:-edge-15.95,y:level+1.08,range:.49,phase:1.2}
  ];
  const face=surfaces.length;
  const platforms=anchors.map(a=>{
    const p=deck(a.x,a.w,-a.z-a.d/2,-a.z+a.d/2,a.y);
    p.moving=p.oneWay=true;
    surfaces.push(p);
    return p;
  });
  surfaces.movingGrips=true;
  const column=()=>new Float64Array(anchors.length);
  return {entry,launch,gallery,runway,wall,cliff,end,anchors,face,platforms,stoneFace,stones,
    stages:piers.map((p,i)=>({id:['aqueduct','lift','fracture','kick'][i],
      label:['Hanging Aqueduct','Counterweight lift','Breaking ledges','Cliff kick'][i],
      x:p.x,z:p.front-2,y:p.frontY,deck:p})),
    time:0,rider:-1,prevY:column(),prevZ:column(),y:column(),z:column(),
    age:new Float64Array(stones.length),previousAge:new Float64Array(stones.length)};
}

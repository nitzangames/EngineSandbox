export const wallDepth = .32;
export const doorway = { width: 1.72, height: 2.56, depth: .12, reach: 1.95, seconds: .62 };

// Both ends of each block are usable. The same boxes become the visible
// greybox, the walker's obstacles and the camera/weapon occluders.
export function shop(kind, x, y, front, facing, cutout) {
  const long = kind==='slide';
  const w=long?13:9.4, d=long?21:10, h=long?4.65:3.95;
  const z=front-facing*d/2, opening=kind==='single'?1.2:doorway.width, t=wallDepth;
  const walls=[], fixtures=[];
  const entrances=[facing,-facing].map(normal=>{
    const at=z+normal*(d-t)/2;
    for(const side of [-1,1]){
      walls.push({kind:'wall',x:x+side*(w+opening)/4,y,z:at,w:(w-opening)/2,h,d:t});
    }
    walls.push({kind:'wall',x,y:y+doorway.height,z:at,w:opening,h:h-doorway.height,d:t});
    return {x,y,z:at,normal,kind,opening,count:kind==='single'?1:2};
  });
  const block=(u,v,width,height,depth)=>{
    fixtures.push({kind:height<1.5?'bar':'wall',x:x+u*facing,y,z:z+v*facing,w:width,h:height,d:depth});
  };
  for(const side of [-1,1]){
    walls.push({kind:'wall',x:x+side*(w-t)/2,y,z,w:t,h,d:d-2*t});
    if(long){
      for(const v of [-6,0,6]){
        block(side*(w/2-t-.32),v,.64,2.25,4.2);
        block(side*2.58,v,1.46,1.05,3.5);
      }
    }else block(-2.55,side*(cutout?3.25:2.03),1.02,.78,1.02);
  }
  if(!long){
    block(-3.87,0,.85,1.08,6.35);
    block(cutout?2.98:2.44,0,1.06,1.06,5.4);
    block(3.99,0,.68,2.26,4.95);
  }
  const hatch=cutout && {x,y:y+h,z,w:cutout.w,d:cutout.d};
  const ceiling={kind:'wall',x,y:y+h,z,w,h:.24,d,roof:true,hatch};
  const roofParts=[];
  // Keep the envelope for room queries. Only the four solid spans are
  // rendered and queried for contacts, occlusion and shots.
  if(hatch)for(const side of [-1,1]){
    roofParts.push(
      {...ceiling,roofBounds:ceiling,z:z+side*(d+hatch.d)/4,d:(d-hatch.d)/2},
      {...ceiling,roofBounds:ceiling,x:x+side*(w+hatch.w)/4,w:(w-hatch.w)/2,d:hatch.d}
    );
  }
  else roofParts.push(ceiling);
  return {kind,x,y,z,w,h,d,facing,opening,entrances,walls,fixtures,ceiling,hatch,roofParts};
}
export function studioShops() {
  return [shop('swing',0,0,-4,1),shop('slide',14,0,-4,1),shop('single',-11,0,-4,1)];
}
export function shopParts(s) { return [...s.walls,...s.roofParts,...s.fixtures]; }
export function createPanels(entries) {
  const panels=[];
  for(const e of entries)for(let j=0;j<e.count;j++)panels.push({
    kind:'wall',moving:true,x:e.x,y:e.y,z:e.z,
    w:e.opening/e.count,h:doorway.height,d:doorway.depth,
    orientation:e.kind==='slide'?undefined:{c:1,s:0}
  });
  return panels;
}

export function allocateDoors(shops) {
  let first=0;
  const entries=shops.flatMap(s=>s.entrances).map(e=>{
    const entry={...e,first};
    first+=e.count;
    return entry;
  });
  const n=entries.length;
  return {entries,panels:createPanels(entries),direction:new Int8Array(n),target:new Uint8Array(n),
    phase:new Float64Array(n),travel:new Float64Array(n),previous:new Float64Array(n)};
}

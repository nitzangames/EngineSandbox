import { carTypes } from './cars.js';

// Each parking pose is sampled at its current yaw. A hood, roof and tail
// share the model's hardpoints, including after a drive and exit.
export function carLandings(vehicleSpawns) {
  const decks=[];
  for(const v of vehicleSpawns)if(v.kind===0){
    const spec=carTypes[v.body],orientation={c:1,s:0};
    for(let k=0;k<3;k++)decks.push({kind:'landing',x:0,w:spec.width,front:0,back:0,
      frontY:0,backY:0,travelFront:0,travelBack:0,orientation,standingReach:.9,edgeTakeoff:k===0});
  }
  return decks;
}

export function projectCars(d,decks,surfaces,n=0,near,exclude=-1) {
  let j=0;
  for(const v of d.world.vehicles)if(v.kind===0){
    const i=v.id;
    if(i===exclude || (near && (Math.abs(near.x-d.x[i])>12 || Math.abs(near.z-d.z[i])>12))){j+=3;continue;}
    const spec=carTypes[v.body],a=decks[j].orientation;
    a.c=Math.cos(d.yaw[i]);a.s=Math.sin(d.yaw[i]);
    if(d.inverted[i]){
      const floor=decks[j];j+=3;
      floor.x=d.x[i];floor.front=d.z[i]+spec.length/2;floor.back=d.z[i]-spec.length/2;
      floor.frontY=floor.backY=floor.travelFront=floor.travelBack=d.y[i]+spec.roof;
      surfaces[n++]=floor;
      continue;
    }
    for(let k=0;k<3;k++){
      const start=k===0?spec.cabinStart:k===1?-spec.length/2:spec.cabinEnd;
      const end=k===0?spec.cabinEnd:k===1?spec.cabinStart:spec.length/2;
      const offset=(start+end)/2,p=decks[j++];
      if(end<=start)continue;
      p.x=d.x[i]+a.s*offset;
      const z=d.z[i]+a.c*offset;
      p.back=z-(end-start)/2;p.front=z+(end-start)/2;
      p.frontY=p.backY=p.travelFront=p.travelBack=d.y[i]+(k===0?spec.roof:spec.deck);
      surfaces[n++]=p;
    }
  }
  surfaces.length=n;
}

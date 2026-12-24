export const stride=1.28;
const walkers=lane=>Math.max(4,Math.min(72,Math.round(lane.length*.52)));

// Keep model ids in authoring order so wardrobe and pair spacing are
// stable. A dense list of walking slots skips the stationary groups.
export function createCrowdData(lanes) {
  let count=0,movingCount=0;
  for(const lane of lanes){
    movingCount+=walkers(lane);
    count+=Math.floor(lane.length/12);
  }
  count+=movingCount;
  const column=()=>new Float64Array(count);
  const c={count,lanes,id:new Uint32Array(count),lane:new Uint16Array(count),
    moving:new Uint32Array(movingCount),scale:column(),radius:column(),offset:column(),
    start:column(),speed:column(),phase:column(),x:column(),z:column(),yaw:column()};
  let slot=0,active=0;
  for(let j=0;j<lanes.length;j++){
    const lane=lanes[j], count=walkers(lane);
    const wide=lane.width>=12 || (lane.width==null&&j===0&&lane.length>60);
    const streams=wide?3:2;
    for(let k=0;k<streams;k++){
      const radius=wide?[.91,2.54,4.36][k]:[.72,1.55][k];
      const offset=wide?-.23:.02;
      const perimeter=2*(Math.max(1,lane.length-2*radius)+Math.PI*radius);
      const quantity=Math.floor((count+k)/streams);
      const speed=.88+.16*k+.045*Math.sin(j*2.64);
      for(let i=0;i<quantity;i++){
        const id=slot++;
        c.id[id]=id;c.lane[id]=j;
        const child=id%13===7;
        const proportion=child?.79:.98+.14*(.5+.5*Math.sin(id*38.19));
        // Friends share a longitudinal pace and walk shoulder to shoulder. Stagger
        // the other gaps along each route to avoid evenly spaced files at a crossing.
        const pair=i%5===1;
        const position=pair?i-1+.07:i+.2*Math.sin(i*2.3+k*.7);
        const personalOffset=pair?.44:i%5===0?-.32:.21*Math.sin(i*2.1);
        c.scale[id]=proportion;c.radius[id]=radius;c.offset[id]=offset+personalOffset;
        c.start[id]=((position+.14+k*.37+quantity*.34*k)%quantity)*perimeter/quantity;
        c.speed[id]=speed;
        c.moving[active++]=id;
      }
    }
    for(let i=0;i<Math.floor(lane.length/12);i++){
      const id=slot++;
      c.id[id]=id;c.lane[id]=j;
      const pair=Math.floor(i/2);
      const pairCount=Math.ceil(Math.floor(lane.length/12)/2);
      const u=((pair+.37)/pairCount-.5)*lane.length+(i%2)*.78;
      const v=(pair%2===0?-1:1)*(wide?5.9:2.17)+(i%2)*.29;
      const facing=Math.atan2(-lane.dx,-lane.dz)+(i%2)*Math.PI+.32;
      c.scale[id]=1.04+Math.sin(id)*.065;
      c.x[id]=lane.x+lane.dx*u-lane.dz*v;
      c.z[id]=lane.z+lane.dz*u+lane.dx*v;
      c.yaw[id]=facing;
    }
  }
  return c;
}

function followLane(c,i,lane,distance,radius,offset) {
  const straight=Math.max(1,lane.length-2*radius), half=straight/2, turn=Math.PI*radius;
  const d=distance%(2*(straight+turn)); let u,v,heading;
  if(d<straight){ u=d-half; v=-radius; heading=0; }
  else if(d<straight+turn){
    heading=(d-straight)/radius;
    u=half+radius*Math.sin(heading); v=-radius*Math.cos(heading);
  }else if(d<2*straight+turn){
    u=half-(d-straight-turn); v=radius; heading=Math.PI;
  }else{
    heading=Math.PI+(d-2*straight-turn)/radius;
    u=-half+radius*Math.sin(heading); v=-radius*Math.cos(heading);
  }
  v+=offset;
  c.x[i]=lane.x+lane.dx*u-lane.dz*v;
  c.z[i]=lane.z+lane.dz*u+lane.dx*v;
  c.yaw[i]=Math.atan2(-lane.dx,-lane.dz)-heading;
}

// Position is a function of the simulation clock, including during replay.
export function sampleCrowd(c,time){
  for(let j=0;j<c.moving.length;j++){
    const i=c.moving[j],travel=time*c.speed[i];
    followLane(c,i,c.lanes[c.lane[i]],c.start[i]+travel,c.radius[i],c.offset[i]);
    c.phase[i]=((i*.618)%1+travel/(stride*c.scale[i]))%1;
  }
}

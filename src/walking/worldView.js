import * as T from 'three';
import { districtMesh } from '../art/districts.js';
import { airport, landingRoof, streetPlan, signStations, roadWidth } from './worldData.js';
import { padX, padZ } from '../aircraft.js';
import { roads } from './traffic.js';

const ink = '#163654', gold = '#ffbf3b', white = '#f7fbff';
const mapWidth = 384, mapDepth = 768, mapZ = 128;

function paintRoads(g) {
  // Continuous intersections, then edge lines and lane markings. Leave the
  // junction centres clear for the live signal and crossing paint.
  for (const [pad,colour] of [[2.3,'#c2d0d5'],[0,'#506473']]) {
    g.fillStyle=colour;
    for (const [x,z,w,d] of streetPlan) g.fillRect(x-w/2-pad,z-d/2-pad,w+2*pad,d+2*pad);
  }
  g.lineWidth=.2;
  for (const [x,z,w,d] of streetPlan) {
    if (z===airport.z) continue;
    const horizontal=w>d, len=Math.max(w,d), half=Math.min(w,d)/2;
    g.save();g.translate(x,z);
    if(horizontal)g.rotate(Math.PI/2);
    g.strokeStyle=white;
    for(const s of [-1,1]){
      g.beginPath();g.moveTo(s*(half-.36),-len/2);g.lineTo(s*(half-.36),len/2);g.stroke();
    }
    g.setLineDash([3.2,3.8]);g.strokeStyle=gold;
    g.beginPath();g.moveTo(0,-len/2);g.lineTo(0,len/2);g.stroke();
    g.restore();
  }
  g.fillStyle='#506473';
  for(const [x,z,w,d] of streetPlan)if(w>d){
    for(const [u,v,a,b] of streetPlan)if(a<b && Math.abs(x-u)<=w/2 && Math.abs(v-z)<=b/2){
      g.fillRect(u-a/2,z-d/2,a,d);
    }
  }
  g.fillStyle='#627483';
  g.fillRect(-28,airport.z-11.5,59,23);
  g.fillStyle=gold;
  for(const dir of [-1,1]) for(const distance of [72,120,166,224,278,320,369]) {
    g.save();g.translate(dir*roadWidth/4,distance);if(dir<0)g.rotate(Math.PI);
    g.beginPath();g.moveTo(-.89,0);g.lineTo(0,-2);g.lineTo(.89,0);
    g.lineTo(.21,-.46);g.lineTo(.21,1.9);g.lineTo(-.21,1.9);g.lineTo(-.21,-.46);
    g.closePath();g.fill();g.restore();
  }
  g.strokeStyle=white;g.lineWidth=.23;
  for(let i=0;i<5;i++)g.strokeRect(-3.55,airport.z-8+i*5,3.5,5);
  g.fillStyle='#ffaa20';
  for(let j=0;j<3;j++)g.fillRect(-4,airport.z-25+j*5,8,.28);
}

function roadMark() {
  const tile=document.createElement('canvas');
  tile.width=2048;tile.height=4096;
  const g=tile.getContext('2d');
  g.translate(tile.width/2,tile.height/2);
  g.scale(tile.width/mapWidth,tile.height/mapDepth);g.translate(0,-mapZ);
  g.fillStyle='#a5bcbc';g.fillRect(-mapWidth/2,mapZ-mapDepth/2,mapWidth,mapDepth);
  for(const [x,z,w,d] of [[-89,0,124,357],[87,-30,124,302],[30,243,80,265],[-15,248,34,385]]) {
    g.fillStyle='#91b6a7';g.fillRect(x-w/2,z-d/2,w,d);
  }
  paintRoads(g);
  const map=new T.CanvasTexture(tile);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return {map,x:0,z:mapZ,w:mapWidth,d:mapDepth};
}

function signFace(label,number,reverse) {
  const tile=document.createElement('canvas');tile.width=1024;tile.height=144;
  const g=tile.getContext('2d');
  g.fillStyle=reverse?'#096b76':ink;g.fillRect(0,0,1024,144);
  g.lineWidth=4;g.strokeStyle=white;g.strokeRect(9,9,1006,126);
  g.fillStyle=gold;g.fillRect(30,26,118,92);
  g.fillStyle=ink;g.font='900 62px Arial';g.fillText('36',54,95);
  g.fillStyle=white;g.font='bold 72px Arial';g.fillText(label,190,96);
  g.fillStyle=gold;g.font='bold 46px Arial';g.textAlign='right';g.fillText(number,970,90);
  const map=new T.CanvasTexture(tile);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return new T.MeshBasicMaterial({map,toneMapped:false});
}

function landmarks(scene,signs) {
  const steel=new T.MeshStandardMaterial({color:0x536e83});
  for(const p of signs){
    const outgoing=p.z===signStations[2]?'SLOW':Math.round(airport.z-p.z)+' m';
    const faces=p.y?[steel,steel,steel,steel,signFace('↑   City centre',Math.round(p.z)+' m',true),
      signFace('↑   Airfield',outgoing,false)]:steel;
    const m=new T.Mesh(new T.BoxGeometry(p.w,p.h,p.d),faces);
    m.position.set(p.x,p.y+p.h/2,p.z);m.castShadow=true;scene.add(m);
  }
  const b=landingRoof, g=new T.RingGeometry(8,8.85,64);
  const paint=new T.MeshBasicMaterial({color:0xffbb1d,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const circle=new T.Mesh(g,paint);
  circle.rotation.x=-Math.PI/2;circle.position.set(b.x,b.h,b.z);scene.add(circle);
  for(const angle of [0,Math.PI/2]){
    const bar=new T.Mesh(new T.PlaneGeometry(6,.9),paint);
    bar.rotation.set(-Math.PI/2,0,angle);bar.position.copy(circle.position);scene.add(bar);
  }
}

export function createWorldView(scene, world) {
  const marks=[roadMark()];
  const tiles=districtMesh(world.buildings);
  scene.add(tiles);
  landmarks(scene,world.signs);
  return {marks,sample:()=>({...tiles.userData}),update:createNavigator(world,marks[0].map.image)};
}

// Camera-up map. Bake the static plan once and draw only the live markers
// and heading during play. Pins clamp to the rim for the long return leg.
function createNavigator({buildings,lot,flight,shops},base) {
  const tile=document.createElement('canvas');
  tile.width=768;tile.height=1536;
  const g=tile.getContext('2d');
  g.drawImage(base,0,0,tile.width,tile.height);
  g.translate(tile.width/2,tile.height/2);g.scale(2,2);g.translate(0,-mapZ);
  g.strokeStyle='#475e6d';g.lineWidth=7;
  for(const path of roads){
    g.beginPath();
    for(const p of path)g.lineTo(p.x,p.z);
    g.closePath();g.stroke();
  }
  g.fillStyle='#426584';
  for(const p of [...buildings,...airport.buildings,...shops])g.fillRect(p.x-p.w/2,p.z-p.d/2,p.w,p.d);
  g.fillRect(-22,-29,12,25);
  g.fillStyle=ink;
  const strip=airport.runway;
  g.fillRect(airport.x-strip.width/2,airport.z+strip.back,strip.width,strip.front-strip.back);
  g.fillRect(airport.x+padX-9,airport.z-9,18,18);
  g.fillRect(airport.x+padX-9,airport.z+padZ-9,18,18);
  g.setLineDash([6,6]);g.lineWidth=1;g.strokeStyle=white;
  g.beginPath();g.moveTo(airport.x,airport.z+strip.back);g.lineTo(airport.x,airport.z+strip.front);g.stroke();
  const hud=document.createElement('aside');
  hud.id='world-map';hud.setAttribute('aria-label','Free roam navigation');
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const text=document.createElement('strong');
  hud.append(canvas,text);document.body.append(hud);
  const c=canvas.getContext('2d');
  const {lerp}=T.MathUtils;
  let scale,cos,sin,x,z;
  function pin(px,pz,label,tint,edge=true){
    const dx=(px-x)*scale,dz=(pz-z)*scale,r=Math.hypot(dx,dz);
    if(r<21 || (!edge && r>118))return;
    const k=112/Math.max(112,r),u=(dx*cos-dz*sin)*k,v=(dz*cos+dx*sin)*k;
    c.fillStyle=ink;c.beginPath();c.arc(u,v,16,0,2*Math.PI);c.fill();
    c.fillStyle=tint;c.fillText(label,u,v+1);
  }
  return (angle,px,pz,alpha)=>{
    x=px;z=pz;
    const d=flight.current,p=flight.previous,i=flight.pilot;
    const flying=i>=0 || flight.bailed;
    scale=flying ? .57 : lot.vehicle>=0 ? 1.24 : 2.45;
    cos=Math.cos(angle);sin=Math.sin(angle);
    c.setTransform(1,0,0,1,160,160);
    c.fillStyle='#8faeaf';c.fillRect(-160,-160,320,320);
    c.save();c.rotate(angle);
    c.scale(scale,scale);c.translate(-x,-z);
    c.drawImage(tile,-mapWidth/2,mapZ-mapDepth/2,mapWidth,mapDepth);c.restore();
    c.fillStyle='#1c344b38';c.fillRect(-160,-160,320,320);
    c.font='900 22px Arial';c.textAlign='center';c.textBaseline='middle';
    const town=Math.hypot(x,z);
    if(town>55 && (flying || z>100))pin(0,0,'C','#8ae7ed');
    pin(landingRoof.x,landingRoof.z,'+',gold,false);
    if(i!==0 && !flight.wreck.active && (!flying || z>90))pin(lerp(p.x[0],d.x[0],alpha),lerp(p.z[0],d.z[0],alpha),'✈',gold);
    if(i!==1 && !flight.wrecks[1].active)pin(lerp(p.x[1],d.x[1],alpha),lerp(p.z[1],d.z[1],alpha),'H',white,flight.wreck.active);
    if(!flying && lot.vehicle<0)for(let j=0;j<lot.spawns.length;j++){
      if(j>0 && j<lot.traffic.end || lot.d.wreck[j])continue;
      pin(lerp(lot.d.px[j],lot.d.x[j],alpha),lerp(lot.d.pz[j],lot.d.z[j],alpha),'P','#ff9d87',false);
    }
    c.lineWidth=5;c.strokeStyle=ink;c.fillStyle=white;
    c.beginPath();c.moveTo(0,-19);c.lineTo(13,13);c.lineTo(0,7);c.lineTo(-13,13);c.closePath();c.stroke();c.fill();
    c.strokeText('N',sin*143,-cos*143);c.fillText('N',sin*143,-cos*143);
    const dist=Math.hypot(x-airport.x,z-airport.z);
    const label=dist<42 && !flying ? 'Airfield' : flying || z>airport.z-40 || (z>100 && cos>.25)
      ? 'City · '+Math.round(town)+' m' : 'Airfield · '+Math.round(dist)+' m';
    if(text.textContent!==label)text.textContent=label;
  };
}

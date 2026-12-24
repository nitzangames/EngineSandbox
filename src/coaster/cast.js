import { createCrowdData, sampleCrowd, stride } from './crowd.js';
// Original metre-scale cast. Models face -Z. Each joint is an instance batch, so a
// person turning in the foreground costs the same draw calls as a distant walker.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const sphere = new THREE.SphereGeometry(1, 12, 10);
const squash = (x, y, z, rx, ry, rz) => sphere.clone().scale(rx, ry, rz).translate(x,y,z);
const block = (w,h,d,r,x,y,z) => new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z);

function loft(rings, segments = 16) {
  // Ring = height, half width, half depth, depth offset.
  const pos = [], idx = [];
  for (const [y,w,d,z=0] of rings) {
    for (let i=0; i<segments; i++) {
      const a=i*TAU/segments;
      pos.push(w*Math.cos(a),y,z+d*Math.sin(a));
    }
  }
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<segments;i++) {
    const a=j*segments+i, b=j*segments+(i+1)%segments;
    idx.push(a,a+segments,b, b,a+segments,b+segments);
  }
  const end=(rings.length-1)*segments;
  for(let i=1;i<segments-1;i++) idx.push(0,i,i+1,end,end+i+1,end+i);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function join(geometries) {
  return mergeGeometries(geometries.map(g => {
    const flat = g.index ? g.toNonIndexed() : g;
    for(const attr of Object.keys(flat.attributes)) if (attr!=='position'&&attr!=='normal') flat.deleteAttribute(attr);
    return flat;
  }));
}

function rod(a,b,r,r2=r) {
  const from=new THREE.Vector3(...a), to=new THREE.Vector3(...b);
  const d=to.clone().sub(from);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());
  return new THREE.CylinderGeometry(r2,r,d.length(),12).applyQuaternion(q).translate(...from.lerp(to,.5).toArray());
}

function pipe(points,radius) {
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');
  return new THREE.TubeGeometry(curve,Math.max(10,points.length*5),radius,8,false);
}

const skins=[0xc48562,0xe6af8a,0xa56442,0xd59973,0x975a3f,0xedbb9b,0x714333];
const shirts=[0x548e89,0xb44f39,0xd8a150,0xe6d6b6,0x6788a2,0x67628a,0x54809b,0x8c955b,0xb56b77];
const trousers=[0x384a59,0x465a67,0x805b4e,0x5e7058,0x57494e,0xb29e7a];
const hairs=[0x342726,0x574132,0x9a7446,0x4a3227,0x262324,0xb3885a,0x59443b];
const picks=(palette,seed,salt)=>palette[(Math.imul((seed+1)*17+salt,1987)>>>0)%palette.length];

// Bone origins use real joint centers. Sleeve, cheek, ear, shoe and garment profiles
// share each joint matrix, while different colours and silhouettes remain instanced.
function hairCrown() {
  const geo=loft([[-.011,.099,.099,.005],[.057,.105,.1,.006],[.114,.091,.092,.01],[.151,.064,.072,.014],[.17,.026,.032,.01]],20);
  const position=geo.getAttribute('position');
  for(let i=0;i<20;i++){
    const angle=i*TAU/20;
    const front=Math.max(0,-Math.sin(angle));
    const part=.009*Math.sin(angle*4+.7)*front;
    position.setY(i,-.028+.096*front+part);
  }
  geo.computeVertexNormals();
  return geo;
}

function characterKit() {
  const parts=[];
  const add=(joint,geo,colour,include=()=>true)=>parts.push({joint,geo,colour,include});
  const skin=i=>picks(skins,i,4), cloth=i=>picks(shirts,i,2), denim=i=>picks(trousers,i,7), hair=i=>picks(hairs,i,1);
  const shoes=i=>[0xddd8c8,0x414348,0x916b51][i%3];
  add('body',loft([[-.083,.166,.122],[-.069,.17,.125],[.04,.17,.119],[.14,.145,.108],[.275,.172,.115,-.008],[.34,.192,.097],[.38,.092,.071],[.382,.068,.06]]),cloth);
  add('body',loft([[-.119,.121,.108],[0,.156,.112],[.027,.149,.11]]),denim);
  add('body',loft([[.374,.069,.061],[.403,.066,.059],[.458,.065,.061]]),skin);
  add('body',loft([[.367,.086,.069],[.381,.074,.063],[.384,.069,.06]]), i=>new THREE.Color(cloth(i)).multiplyScalar(.72));
  add('head',loft([[-.108,.047,.054,-.011],[-.09,.072,.066,-.018],[-.047,.093,.086,-.005],[.014,.099,.096],[.081,.094,.095,.006],[.124,.07,.077,.008],[.144,.038,.047,.004]]),skin);
  add('head',join([squash(0,-.012,-.09,.02,.031,.026),squash(-.096,-.006,.008,.016,.027,.014),squash(.096,-.006,.008,.016,.027,.014)]),skin);
  add('head',join([-1,1].map(s=>squash(s*.042,.024,-.088,.024,.0045,.005))),hair);
  const haircap=hairCrown();
  add('head',join([haircap,squash(0,.017,.066,.092,.077,.047),squash(-.049,.087,-.072,.054,.031,.033)]),hair);
  add('head',join([squash(.003,-.045,.094,.068,.089,.052),squash(.017,-.12,.104,.048,.074,.039)]),hair,i=>i%5===1);
  add('head',join([-1,1].map(s=>squash(s*.084,-.006,.027,.026,.089,.072))),hair,i=>i%5===3);
  add('body',loft([[-.086,.166,.122],[-.078,.168,.124],[-.073,.17,.125]]),i=>new THREE.Color(cloth(i)).multiplyScalar(.9));
  add('head',join([squash(-.04,.012,-.088,.012,.005,.006),squash(.04,.012,-.088,.012,.005,.006)]),()=>0x46352c);
  add('head',squash(0,-.064,-.082,.024,.0035,.005),i=>new THREE.Color(skin(i)).multiplyScalar(.57));
  add('head',join([squash(0,.104,.008,.113,.089,.113),squash(0,.081,-.085,.104,.012,.069)]),i=>picks(shirts,i,13),i=>i%6===2);
  const frame=join([-1,1].flatMap(s=>[squash(s*.044,.011,-.093,.036,.024,.009),rod([s*.078,.019,-.087],[s*.096,.019,.012],.004)]).concat([rod([-.022,.014,-.097],[.022,.014,-.097],.005)]));
  add('head',frame,()=>0x3e4447,i=>i%7===3);
  add('body',block(.237,.294,.113,.036,0,.18,.122),i=>picks(trousers,i,1),i=>i%4===0);
  add('body',join([-1,1].map(s=>pipe([[s*.085,.036,-.099],[s*.123,.221,-.099],[s*.111,.34,-.069],[s*.1,.366,.018],[s*.091,.32,.097]],.011))),()=>0x594b3d,i=>i%4===0);
  for(const side of ['L','R']){
    const s=side==='L'?-1:1;
    add('upper'+side,loft([[-.28,.039,.045],[-.185,.047,.052],[-.112,.053,.057],[-.04,.059,.064],[0,.055,.055]]),skin);
    add('upper'+side,loft([[-.156,.053,.059],[-.138,.059,.063],[-.04,.069,.072],[.012,.059,.061],[.037,.033,.034]]),cloth);
    add('fore'+side,loft([[-.236,.028,.032],[-.161,.032,.036],[-.068,.043,.041],[-.023,.046,.042],[.012,.035,.038]]),skin);
    add('fore'+side,join([squash(0,-.272,0,.032,.064,.023),squash(-s*.022,-.252,-.019,.014,.033,.014)]),skin);
    const shorts=i=>i%5===1||i%5===4;
    const long=i=>!shorts(i);
    add('thigh'+side,loft([[-.473,.03,.041],[-.454,.056,.062],[-.395,.064,.069],[-.25,.073,.079],[-.15,.082,.087],[-.069,.087,.096],[.04,.073,.079]]),denim,long);
    add('thigh'+side,loft([[-.467,.043,.049],[-.426,.057,.061],[-.31,.059,.069],[-.16,.079,.085],[.01,.077,.08]]),skin,shorts);
    add('thigh'+side,loft([[-.316,.075,.079],[-.308,.079,.084],[-.28,.076,.081],[-.12,.09,.098],[.025,.078,.093]]),denim,shorts);
    add('shin'+side,loft([[-.435,.044,.051,.005],[-.413,.05,.055,.005],[-.388,.045,.05,.005],[-.34,.046,.052,.007],[-.161,.062,.068,.018],[-.057,.06,.068],[.004,.057,.065],[.034,.044,.048]]),denim,long);
    add('shin'+side,loft([[-.422,.033,.041],[-.33,.038,.042,.007],[-.19,.051,.06,.019],[-.127,.059,.065,.02],[-.049,.055,.057],[.025,.05,.056]]),skin,shorts);
    add('shin'+side,loft([[-.427,.037,.044],[-.358,.037,.045,.004],[-.35,.041,.046,.004],[-.342,.04,.046,.004]]),shoes,shorts);
    add('foot'+side,loft([[-.08,.056,.122,-.046],[-.057,.058,.126,-.047],[-.034,.058,.118,-.045],[.005,.05,.082,-.017],[.024,.047,.059,.002]]),shoes);
    add('foot'+side,loft([[-.082,.056,.121,-.046],[-.069,.06,.127,-.047],[-.06,.059,.126,-.047]]),()=>0xc5b9a1);
  }
  return parts;
}

const joint=(parent,x,y,z)=>{
  const bone=new THREE.Object3D(); parent.add(bone); bone.position.set(x,y,z); return bone;
};
function makeRig(){
  const actor=new THREE.Object3D(), body=joint(actor,0,.865,0);
  const bones={actor,body,head:joint(body,0,.544,0)};
  for(const [side,sign] of [['L',-1],['R',1]]){
    bones['upper'+side]=joint(body,sign*.18,.314,0);
    bones['fore'+side]=joint(bones['upper'+side],0,-.275,0);
    bones['thigh'+side]=joint(actor,sign*.094,.865,0);
    bones['shin'+side]=joint(bones['thigh'+side],0,-.455,0);
    bones['foot'+side]=joint(bones['shin'+side],0,-.425,0);
  }
  return bones;
}

let sharedKit;
function makeCast(parent, ids){
  sharedKit??=characterKit();
  const parts=sharedKit.map(part=>{
    const indices=new Int16Array(ids.length).fill(-1);
    let count=0;
    ids.forEach((id,i)=>{if(part.include(id))indices[i]=count++;});
    if(!count)return null;
    const m=new THREE.InstancedMesh(part.geo,new THREE.MeshStandardMaterial({roughness:.83}),count);
    m.castShadow=true; m.receiveShadow=true; m.frustumCulled=false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ids.forEach((id,i)=>{if(indices[i]>=0)m.setColorAt(indices[i], new THREE.Color(part.colour(id)));});
    m.name='cast / '+part.joint; parent.add(m);
    return {m,indices,bone:part.joint};
  }).filter(Boolean);
  const bones=makeRig();
  return {bones,
    write(slot){ bones.actor.updateMatrixWorld(true); for(const part of parts){
      const index=part.indices[slot]; if(index>=0)part.m.setMatrixAt(index,bones[part.bone].matrixWorld);
    }},
    upload(){ for(const part of parts)part.m.instanceMatrix.needsUpdate=true; }
  };
}

const stance=.57, upperLeg=.455, lowerLeg=.425;
function walkingLeg(b,side,phase,hipY,activity) {
  // During stance the ankle travels backwards at exactly the root's forward speed.
  // Hermite swing has the same velocity at release and touchdown.
  let z,y=0,angle;
  if(phase<stance){
    const t=phase/stance;
    z=stride*(phase-stance*.5);
    angle=.21*Math.max(0,1-t/.22)-.46*Math.max(0,(t-.74)/.26);
  }else{
    const t=(phase-stance)/(1-stance), smooth=t*t*(3-2*t);
    z=stride*(stance*.5-stance*smooth+(1-stance)*t*(1-t)*(1-2*t));
    y=.122*Math.sin(Math.PI*t)**2;
    angle=mix(-.46,.21,smooth);
  }
  z*=activity; angle*=activity;
  // The ankle lifts as the sole rolls from its heel to its toe.
  y=.083+y*activity+(angle>0?.073:.17)*Math.abs(Math.sin(angle));
  const dy=hipY-y;
  const r=Math.min(Math.hypot(dy,z),upperLeg+lowerLeg-.0001);
  const hip=Math.atan2(-z,dy)+Math.acos(clamp((r*r+upperLeg**2-lowerLeg**2)/(2*r*upperLeg),-1,1));
  const knee=Math.acos(clamp((upperLeg**2+lowerLeg**2-r*r)/(2*upperLeg*lowerLeg),-1,1))-Math.PI;
  const thigh=b['thigh'+side];
  thigh.position.y=hipY; thigh.rotation.x=hip;
  b['shin'+side].rotation.x=knee;
  b['foot'+side].rotation.x=angle-hip-knee;
}

function poseWalker(b,t,cycle,id,moving) {
  const a=TAU*cycle, amplitude=moving?1:0;
  const idle=Math.sin(t*1.32+id), contact=Math.cos(a);
  const hipY=moving?.925-.026*Math.cos(2*a):.943+.003*idle;
  b.body.position.set(.014*Math.sin(a)*amplitude,hipY,0);
  b.body.rotation.set(-.05,.068*contact*amplitude,.022*Math.sin(a)*amplitude+.009*idle);
  b.head.rotation.set(.018*Math.cos(a*2)*amplitude,.18*Math.sin(t*.67+id)-b.body.rotation.y*.65,.025*idle);
  walkingLeg(b,'L',cycle,hipY,amplitude);
  walkingLeg(b,'R',(cycle+.5)%1,hipY,amplitude);
  for(let j=0;j<2;j++){
    const sign=j===0?-1:1, side=j===0?'L':'R', arm=b['upper'+side];
    arm.rotation.set(sign*contact*.39*amplitude-.083+.017*idle,0,sign*.08);
    b['fore'+side].rotation.x=.25+(1+sign*contact)*.09*amplitude;
  }
  if(!moving && id%2===0){
    b.upperR.rotation.x=.27; b.foreR.rotation.x=.88+.055*idle;
  }
}

export function createCrowd(scene, lanes) {
  const crowd=createCrowdData(lanes);
  const cast=makeCast(scene,crowd.id),b=cast.bones;
  function update(time){
    sampleCrowd(crowd,time);
    for(let i=0;i<crowd.count;i++){
      b.actor.scale.setScalar(crowd.scale[i]);
      b.actor.position.set(crowd.x[i],lanes[crowd.lane[i]].y??.05,crowd.z[i]);
      b.actor.rotation.y=crowd.yaw[i];
      poseWalker(b,time,crowd.phase[i],i,crowd.speed[i]>0);
      cast.write(i);
    }
    cast.upload();
  }
  update(0);
  return update;
}

const enamels={paint:.33,metal:.29,seat:.78,rubber:.91};
function bodyShop(group){
  const bins=new Map();
  function part(surface,color,geometry){
    if(!bins.has(surface))bins.set(surface,[]);
    const raw=geometry.index?geometry.toNonIndexed():geometry;
    for(const attr of Object.keys(raw.attributes))if(attr!=='position'&&attr!=='normal')raw.deleteAttribute(attr);
    const rgb=new THREE.Color(color);
    const colors=new Float32Array(raw.getAttribute('position').count*3);
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
    raw.setAttribute('color',new THREE.BufferAttribute(colors,3));
    bins.get(surface).push(raw);
  }
  function finish(){
    for(const [surface,batch] of bins){
      const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:enamels[surface],metalness:surface==='metal'?.64:surface==='paint'?.25:.03});
      const mesh=new THREE.Mesh(mergeGeometries(batch),mat);
      mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh);
    }
  }
  return {part,finish};
}

function coachShell(rows){
  // Each section measures the metal footwell and the rolled shoulder of the panel.
  const pos=[],ix=[];
  for(const [z,w,bottom,top] of rows){
    for(const [a,b] of [[-.79,0],[.79,0],[.95,.12],[1,.66],[.96,.93],[.87,1],[-.87,1],[-.96,.93],[-1,.66],[-.95,.12]]){
      pos.push(a*w,mix(bottom,top,b),z);
    }
  }
  for(let j=0;j<rows.length-1;j++) for(let i=0;i<10;i++){
    const a=j*10+i,b=j*10+(i+1)%10;
    ix.push(a,b,a+10,b,b+10,a+10);
  }
  const end=(rows.length-1)*10;
  for(let i=1;i<9;i++) ix.push(0,i+1,i,end,end+i,end+i+1);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();return g;
}

function seat(shop,x,z){
  const {part}=shop, pad=0x21474b, rim=0x346368;
  part('seat',pad,block(.47,.12,.47,.051,x,.64,z-.035));
  part('seat',rim,block(.47,.56,.135,.06,x,.888,z+.162));
  part('seat',pad,block(.357,.445,.087,.042,x,.905,z+.08));
  for(const s of [-1,1]){
    part('seat',rim,block(.074,.155,.42,.034,x+s*.215,.712,z-.018));
    part('seat',pad,squash(x+s*.194,.918,z+.105,.052,.2,.087));
    part('metal',0xa8b4a9,rod([x+s*.215,.575,z-.25],[x+s*.215,.81,z-.315],.025));
  }
  part('metal',0xc1c9be,pipe([[x-.215,.79,z-.314],[x-.203,.85,z-.326],[x-.155,.871,z-.331],[x+.155,.871,z-.331],[x+.203,.85,z-.326],[x+.215,.79,z-.314]],.022));
  part('rubber',0x303c3b,rod([x-.143,.871,z-.33],[x+.143,.871,z-.33],.034));
}

function fitCar(group,first){
  const shop=bodyShop(group), {part}=shop;
  const gold=0xe29a25, dark=0x244246, stainless=0xabbcb4, teal=0x245657, cream=0xf6dfa6;
  part('metal',dark,block(1.39,.17,2.42,.052,0,.231,.01));
  part('paint',gold,coachShell([[-1.45,.43,.34,.72],[-1.36,.68,.312,.78],[-1.09,.79,.296,.76],[-.69,.83,.28,.571],[.73,.82,.28,.555],[1.22,.77,.31,.54],[1.36,.66,.35,.54]]));
  // Racing stripe is an inlay across the frontal cowl, formed from the same section heights.
  const noseTip=first?-1.5:-1.39;
  part('paint',gold,coachShell([[noseTip,.43,.59,.768],[-1.33,.68,.62,.844],[-1.08,.76,.672,.901],[-.88,.73,.682,.91],[-.78,.68,.652,.89]]));
  part('paint',teal,coachShell([[noseTip-.002,.087,.666,.772],[-1.33,.095,.73,.848],[-1.08,.1,.81,.905],[-.88,.102,.81,.914],[-.78,.099,.8,.894]]));
  for(const s of [-1,1]){
    part('paint',cream,pipe([[s*.112,.894,-.79],[s*.115,.914,-.88],[s*.115,.904,-1.08],[s*.11,.849,-1.33],[s*.098,.771,noseTip]],.008));
    part('paint',teal,pipe([[s*.52,.501,-1.417],[s*.727,.473,-1.295],[s*.79,.436,-1.09],[s*.824,.418,-.67],[s*.818,.421,.77],[s*.77,.444,1.21],[s*.703,.453,1.31]],.037));
    part('paint',cream,pipe([[s*.52,.538,-1.417],[s*.727,.51,-1.295],[s*.79,.474,-1.09],[s*.824,.455,-.67],[s*.818,.458,.77],[s*.77,.481,1.21],[s*.703,.49,1.31]],.009));
    // Enamel side rail above the floor, with polished end posts and rubber elbow rest.
    part('metal',stainless,pipe([[s*.775,.55,-.765],[s*.79,.735,-.658],[s*.79,.77,-.548],[s*.79,.77,1.015],[s*.77,.716,1.151],[s*.752,.55,1.2]],.026));
    part('rubber',dark,rod([s*.79,.77,-.43],[s*.79,.77,.91],.032));
    for(const z of [-.9,.87]){
      // Running tire contacts the rail crown. Guide and up-stop wheels grip its sides.
      part('metal',dark,block(.13,.4,.39,.036,s*.68,.098,z));
      part('rubber',0x343938,rod([s*.74,.157,z],[s*.89,.157,z],.157));
      part('metal',stainless,rod([s*.897,.157,z],[s*.905,.157,z],.096));
      part('metal',dark,rod([s*.907,.157,z],[s*.915,.157,z],.035));
      part('rubber',0x414341,rod([s*.82,-.193,z],[s*.905,-.193,z],.1));
      part('metal',stainless,rod([s*.909,-.193,z],[s*.915,-.193,z],.043));
      part('rubber',0x333e40,rod([s*.988,-.07,z],[s*.988,.011,z],.112));
    }

    for(let k=0;k<4;k++)part('metal',stainless,squash(s*(.4+k*.071),.913,-.89,.01,.006,.01));
  }
  part('paint',dark,block(1.29,.034,1.81,.014,0,.567,.14));
  const xs=first?[0]:[-.292,.292];
  for(const x of xs) seat(shop,x,-.11);
  for(const x of [-.292,.292])seat(shop,x,.841);
  if(first){
    // Padded bar in the foreground of the actual POV, just aft of the fairing.
    part('metal',stainless,pipe([[-.53,.64,-.745],[-.49,.856,-.768],[-.425,.931,-.771],[0,.95,-.774],[.425,.931,-.771],[.49,.856,-.768],[.53,.64,-.745]],.027));
    part('rubber',0x344747,rod([-.29,.947,-.773],[.29,.947,-.773],.038));
  }
  part('metal',dark,rod([0,.28,1.28],[0,.28,1.61],.061));
  shop.finish();
}

function poseRider(b,time,speed,id){
  const wave=Math.sin(time*2.2+id), lift=clamp((speed-8)/13,0,1);
  b.body.position.set(0,.77,0);
  b.body.rotation.set(.10+.024*wave, .075*Math.sin(time*.6+id), .014*wave);
  b.head.rotation.set(-.088+.064*Math.sin(time*1.4+id),.15*Math.sin(time*.61+id*2),.031*wave);
  const raised=(id%4===1||id%5===3)?lift:0;
  for(let j=0;j<2;j++){
    const sign=j===0?-1:1, side=j===0?'L':'R';
    const thigh=b['thigh'+side];
    thigh.position.y=.77; thigh.rotation.set(1.44,.02*sign,.015*sign);
    b['shin'+side].rotation.x=-1.43; b['foot'+side].rotation.x=-.012;
    b['upper'+side].rotation.set(mix(.23,2.83,raised)+.026*wave,0,sign*mix(.12,.32,raised));
    b['fore'+side].rotation.x=mix(1.40,-.13,raised);
  }
}

export function createTrain(){
  const cars=Array.from({length:4},(_,i)=>{
    const car=new THREE.Group();car.name='Coach '+(i+1);fitCar(car,i===0);return car;
  });
  const riders=[];
  for(let car=0;car<cars.length;car++){
    for(let row=(car===0?1:0);row<2;row++)for(const x of [-.292,.292]){
      riders.push({car,x,z:row===0?-.11:.841,id:57+riders.length});
    }
  }
  const cast=makeCast(cars[0],riders.map(r=>r.id));
  const seatFrame=new THREE.Matrix4(), inverseLead=new THREE.Matrix4(), carFrames=cars.map(()=>new THREE.Matrix4());
  const b=cast.bones;
  // Update after assigning the four coach transforms. All fourteen passengers draw
  // from one set of batches in the lead coach's frame, including through inversions.
  function animate(time,speed){
    for(const car of cars)car.updateMatrix();
    inverseLead.copy(cars[0].matrix).invert();
    for(let c=0;c<cars.length;c++)carFrames[c].multiplyMatrices(inverseLead,cars[c].matrix);
    for(let i=0;i<riders.length;i++){
      const r=riders[i];
      b.actor.matrixAutoUpdate=false;
      b.actor.matrix.copy(carFrames[r.car]);
      b.actor.matrix.multiply(seatFrame.makeTranslation(r.x,0,r.z));
      b.actor.matrixWorldNeedsUpdate=true;
      poseRider(b,time,speed,r.id);
      cast.write(i);
    }
    cast.upload();
  }
  animate(0,0);
  return {cars,animate};
}

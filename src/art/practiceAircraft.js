import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { airplane, helicopter, aircraft, HELI, PLANE, section, heliSection } from '../aircraft.js';

const white=0xf5f5e9, navy=0x142e49, blue=0x087ac1, red=0xf13c1a, gold=0xffa608;
const tyre=0x172132, alloy=0x98aec2, teal=0x007780;
// Each cross section gives the longitudinal station, half width, bottom and top.

// One coloured mesh per rigid assembly. The cabin panes form their own
// shell so the same seated rig can be seen through the windscreen.
export function practiceAircraft(i) {
  const root=new T.Group(),rotor=new T.Group(),tail=new T.Group();
  const sections=aircraft[i].sections.map(()=>new T.Group());
  for(const part of sections)root.add(part);
  const cabin=sections[section.cabin];
  const ailerons=[],rudder=new T.Group();
  root.name=aircraft[i].name;
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,flatShading:true});
  const glass=new T.MeshStandardMaterial({color:0x184876,roughness:.34,transparent:true,
    opacity:.68,depthWrite:false,side:T.DoubleSide,flatShading:true});
  const batch=[];
  function add(g,hex) {
    const geo=g.index?g.toNonIndexed():g;
    geo.deleteAttribute('uv');
    const n=geo.attributes.position.count,tint=new T.Color(hex),rgb=new Float32Array(n*3);
    for(let j=0;j<n;j++)tint.toArray(rgb,3*j);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    batch.push(geo);
  }
  function finish(group) {
    const mesh=new T.Mesh(mergeGeometries(batch),paint);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);batch.length=0;
  }
  function box(color,x,y,z,w,h,d) {
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),color);
  }
  function strut(color,a,b,r,rEnd=r) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const g=new T.CylinderGeometry(rEnd,r,start.distanceTo(end),8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize()));
    add(g.translate(...start.lerp(end,.5).toArray()),color);
  }
  function shell(color,rows,bevel=.22) {
    const points=[],indices=[];
    for(const [z,w,lo,hi] of rows) {
      const a=w*(1-bevel),b=(hi-lo)*bevel;
      points.push(-a,lo,z, a,lo,z, w,lo+b,z, w,hi-b,z, a,hi,z, -a,hi,z, -w,hi-b,z, -w,lo+b,z);
    }
    const end=8*(rows.length-1);
    for(let n=0;n<end;n++){
      const j=n%8===7?n-7:n+1;
      indices.push(n,j,j+8,n,j+8,n+8);
    }
    for(let j=1;j<7;j++)indices.push(0,j+1,j,end,end+j,end+j+1);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setIndex(indices);g.computeVertexNormals();
    if(color===null)cabin.add(new T.Mesh(g,glass));
    else add(g,color);
  }
  function fin(color,profile,width) {
    const path=new T.Shape(profile.map(([z,y])=>new T.Vector2(-z,y)));
    const g=new T.ExtrudeGeometry(path,{depth:width,bevelEnabled:false});
    add(g.translate(0,0,-width/2).rotateY(Math.PI/2),color);
  }
  const seat=aircraft[i],e=seat.entry,doors=[];
  box(navy,0,seat.seatY-.095,seat.seatZ,.45,.15,.51);
  box(navy,0,seat.seatY+.21,seat.seatZ+.22,.45,.63,.11);
  box(navy,0,seat.seatY+.18,seat.seatZ-.63,.77,.21,.25);
  strut(tyre,[-.16,seat.seatY+.28,seat.seatZ-.45],[.16,seat.seatY+.28,seat.seatZ-.45],.025);

  // Break the shell at both jambs. Doors carry their own skin, trim,
  // window and pull so an open cockpit has a real hole on either side.
  const depth=e.back-e.front,mid=(e.back+e.front)/2;
  box(navy,0,e.floor-.045,mid,2*e.x,.09,depth);
  box(navy,0,e.top+.025,mid,2*e.x,.05,depth);
  for(const side of [-1,1]){
    for(const z of [e.front,e.back])box(navy,side*e.x,(e.top+e.floor)/2,z,.06,e.top-e.floor,.055);
  }
  finish(cabin);
  for(const side of [-1,1]){
    const door=new T.Group();
    door.name=side<0?'Port door':'Starboard door';
    cabin.add(door);doors.push(door);
    door.position.set(side*e.x,0,e.front);
    const height=e.top-e.sill;
    box(i===PLANE?white:gold,0,(e.sill+e.floor)/2,depth/2,.065,e.sill-e.floor,depth-.025);
    for(const z of [.028,depth-.028])box(navy,0,e.sill+height/2,z,.056,height,.044);
    for(const y of [e.sill,e.top-.022])box(navy,0,y,depth/2,.07,.043,depth-.024);
    if(i===PLANE){
      box(blue,side*.035,1.385,depth/2,.015,.18,depth-.025);
      box(red,side*.035,1.237,depth/2,.015,.052,depth-.025);
    }else{
      box(teal,side*.035,1.22,depth/2,.015,.126,depth-.025);
    }
    box(navy,side*.065,e.sill-.108,e.latchZ-e.front,.08,.045,.18);
    box(alloy,-side*.065,e.sill-.12,.34,.075,.05,.25);
    finish(door);
    const pane=new T.Mesh(new T.BoxGeometry(.016,height-.04,depth-.09),glass);
    pane.position.set(0,e.sill+height/2,depth/2);door.add(pane);
  }

  if(i===PLANE) {
    const a=airplane,w=a.cabinBeam/2,tip=a.span/2;
    shell(white,[[-2.25,w,.8,1.64],[-1.96,w,.79,1.54],[e.front,w,.8,1.54]]);
    shell(white,[[e.back,w,.8,1.54],[.28,w,.8,1.54],[1.28,.42,1.11,1.63]]);
    shell(null,[[-1.965,w,1.54,1.57],[e.front,w,1.54,2.26]]);
    shell(null,[[e.back,w,1.54,2.26],[.28,w,1.54,2.26],[.98,.45,1.54,1.93]],.1);
    shell(blue,[[.28,w,1.52,2.26],[1.25,.43,1.41,1.955]]);
    for(const s of [-1,1]) {
      strut(navy,[s*w,1.53,-1.96],[s*w,2.26,e.front],.036);
      box(navy,s*w,1.9,-.21,.046,.72,.061);
      for(const [start,end] of [[-2.26,e.front],[e.back,.3]]){
        box(blue,s*w,1.385,(start+end)/2,.024,.18,end-start);
        box(red,s*w,1.237,(start+end)/2,.023,.052,end-start);
      }
    }
    finish(cabin);
    shell(white,[[-3.72,.24,1.05,1.56],[-3.35,.45,.92,1.68],[-2.25,w,.8,1.64]]);
    shell(blue,[[-3.74,.25,1.04,1.55],[-3.42,.435,.94,1.672]]);
    finish(sections[section.engine]);
    for(const s of [-1,1]){
      // Taper both tips in plan and give the underside a visible spar.
      const span=new T.Shape();
      span.moveTo(0,-a.chord/2);span.lineTo(s*2.42,-.76);
      // Leave the trailing edge open for the two hinged ailerons.
      span.lineTo(s*2.42,-.37);span.lineTo(s*4.48,-.37);span.lineTo(s*4.48,-.7);
      span.lineTo(s*(tip-.45),-.69);span.lineTo(s*tip,-.4);
      span.lineTo(s*tip,.35);span.lineTo(s*(tip-.24),.51);span.lineTo(0,a.chord/2);
      const wing=new T.ExtrudeGeometry(span,{depth:.18,bevelEnabled:false});
      add(wing.rotateX(-Math.PI/2).translate(0,a.wingHeight-.09,a.wingZ),white);
      box(red,s*(tip-.49),a.wingHeight,a.wingZ+.1,.38,.207,1.23);
      box(blue,s*(tip-.88),a.wingHeight,a.wingZ+.1,.19,.201,1.25);
      box(s<0?0xe62414:0x0baf78,s*(tip-.048),a.wingHeight,a.wingZ,.11,.21,.45);
      finish(sections[s<0?section.left:section.right]);
      strut(blue,[s*.47,1.04,-.37],[s*3.24,2.274,-.8],.048);
      finish(sections[s<0?section.leftStay:section.rightStay]);
      strut(alloy,[s*.42,.93,-.29],[s*a.mainTrack/2,a.mainRadius,a.mainAxle],.074);
      box(alloy,s*e.stepX,e.stepY-.027,seat.doorZ,.26,.054,.35);
      strut(navy,[s*e.stepX,e.stepY-.04,seat.doorZ],[s*1.04,.37,a.mainAxle],.025);
      finish(sections[section.noseGear+s]);
    }
    shell(white,[[1.28,.42,1.11,1.63],[4.14,.093,1.5,1.74]]);
    shell(blue,[[1.25,.43,1.41,1.955],[3.85,.098,1.57,1.74]]);
    for(const s of [-1,1])box(blue,s*1.655,1.58,3.52,.39,.135,1.015);
    box(white,0,1.58,3.335,3.3,.12,.65);
    finish(sections[section.tail]);
    fin(blue,[[2.6,1.7],[3.56,2.79],[3.77,2.79],[3.77,1.6]],.14);
    fin(red,[[3.32,2.52],[3.56,a.height],[3.77,a.height],[3.77,2.52]],.165);
    finish(sections[section.fin]);
    strut(alloy,[0,a.noseRadius,a.noseAxle],[0,1,a.noseAxle],.061);
    finish(sections[section.noseGear]);
    strut(red,[0,1.3,-3.69],[0,1.3,-4.18],.22,.045);
    finish(sections[section.prop]);
  }else{
    const h=helicopter,w=h.cabinBeam/2;
    shell(gold,[[-3,.23,1.05,1.28],[-2.59,.69,.82,1.36],[e.front,w,.64,1.36]],.29);
    shell(gold,[[e.back,w,.64,1.36],[.25,.92,.63,1.36],[1.36,.48,1.21,1.77],[1.87,.3,1.64,1.99]],.29);
    shell(null,[[-3,.23,1.28,1.32],[-2.59,.69,1.36,1.97],[e.front,w,1.36,2.44]],.23);
    shell(null,[[e.back,w,1.36,2.44],[-.12,.977,1.36,2.46],[.28,.92,1.36,2.29]],.23);
    shell(teal,[[.23,.924,1.26,2.3],[.84,.78,1.05,2.32],[1.52,.47,1.42,2.21],[2,.29,1.66,2.14]]);
    shell(white,[[-1.86,.71,2.38,2.45],[-.43,.84,2.38,2.59],[.36,.78,2.18,2.5],[1.12,.49,2.07,2.2]]);
    shell(navy,[[-.92,.43,2.5,2.56],[-.56,.43,2.41,2.88],[.57,.43,2.4,2.88],[1.55,.32,2.18,2.49]]);
    finish(cabin);
    shell(gold,[[1.31,.36,1.43,2.21],[2.07,.31,1.65,2.16],[6.79,.087,2.07,2.31]]);
    fin(teal,[[5.74,2.06],[6.51,3.36],[6.84,3.36],[6.97,1.5],[6.59,1.5]],.2);
    box(gold,0,3.22,6.686,.22,.24,.39);
    box(teal,0,1.66,5.15,2.46,.11,.68);
    strut(navy,[0,1.65,5.15],[0,2.13,5.15],.09);
    strut(alloy,[.16,2.3,6.46],[...h.tailHub],.085);
    finish(sections[heliSection.boom]);
    strut(navy,[0,1.27,-3],[0,1.98,-2.59],.035);
    strut(navy,[0,1.98,-2.59],[0,2.46,-1.8],.035);
    strut(alloy,[0,2.79,.03],[...h.rotorHub],.1);
    for(const s of [-1,1]) {
      strut(navy,[s*w,1.33,-1.8],[s*.84,2.42,-1.8],.048);
      strut(navy,[s*.994,1.33,-.63],[s*.876,2.46,-.63],.055);
      strut(white,[s*w,1.34,e.back],[s*.919,1.34,.25],.04);
      strut(teal,[s*w,1.22,e.back],[s*.919,1.22,.25],.063);
      for(let j=0;j<4;j++)box(alloy,s*.43,2.69,-.37+j*.17,.024,.18,.05);
    }
    finish(cabin);
    for(const s of [-1,1]){
      const x=s*(h.skidBeam/2-.06);
      strut(navy,[x,.06,1.26],[x,.06,-2.19],.06);
      strut(navy,[x,.06,-2.19],[x,.26,-2.55],.06);
      for(const z of [-1.66,.34])strut(alloy,[x,.06,z],[s*.6,.85,z],.072);
    }
    finish(sections[heliSection.skids]);
  }
  const wheels=[];
  if(i===PLANE) {
    const a=airplane;
    for(const side of [-1,1]){
      const flap=new T.Group();
      flap.position.set(side*3.45,a.wingHeight,a.wingZ+.38);
      box(white,0,0,.166,2.02,.135,.332);
      finish(flap);sections[side<0?section.left:section.right].add(flap);ailerons.push(flap);
    }
    tail.position.set(0,1.58,3.67);
    for(const side of [-1,1])box(white,side*.8,0,.18,1.29,.1,.36);
    finish(tail);sections[section.tail].add(tail);
    rudder.position.set(0,0,3.78);
    fin(blue,[[0,1.75],[0,2.52],[.31,2.52],[.39,1.75]],.12);
    fin(red,[[0,2.52],[0,a.height],[.26,a.height],[.31,2.52]],.145);
    finish(rudder);sections[section.fin].add(rudder);
    for(const side of [-1,0,1]) {
      const r=side?a.mainRadius:a.noseRadius,width=side?.185:.135;
      const wheel=new T.Group();sections[section.noseGear+side].add(wheel);wheels.push(wheel);
      wheel.position.set(side*a.mainTrack/2,r,side?a.mainAxle:a.noseAxle);
      add(new T.CylinderGeometry(r,r,width,20).rotateZ(Math.PI/2),tyre);
      add(new T.CylinderGeometry(.52*r,.52*r,width+.018,12).rotateZ(Math.PI/2),alloy);
      box(navy,0,r*.23,0,width+.036,r*.4,.035);
      finish(wheel);
    }
  }
  // The swept arcs give the fast blades a short exposure at cruise.
  // Both hubs share one opacity driven by interpolated engine speed.
  const sweep=new T.MeshBasicMaterial({color:navy,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false});
  function blades(hub,axis,diameter,count,chord) {
    sections[i===PLANE?section.prop:axis==='y'?heliSection.rotor:heliSection.tail].add(hub);
    const trails=[],arc=axis==='y'?.31:1.06;
    for(let j=0;j<count;j++) {
      const r=diameter/2,tip=r*.12;
      const angle=j*2*Math.PI/count;
      const trail=new T.RingGeometry(r*.13,r,12,1,angle-arc,arc);
      if(axis==='x')trail.rotateY(Math.PI/2);
      if(axis==='y')trail.rotateX(-Math.PI/2);
      trails.push(trail);
      for(const end of [false,true]) {
        const length=end?tip:r-tip,offset=end?r-tip/2:length/2;
        const g=new T.BoxGeometry(length,axis==='y'?.055:chord,axis==='y'?chord:.05).translate(offset,0,0);
        if(axis==='x')g.rotateY(Math.PI/2);
        if(axis==='x')g.rotateX(angle);
        else if(axis==='y')g.rotateY(angle);
        else g.rotateZ(angle);
        add(g,end?gold:tyre);
      }
    }
    finish(hub);
    hub.add(new T.Mesh(mergeGeometries(trails),sweep));
  }
  if(i===HELI) {
    rotor.position.set(...helicopter.rotorHub);tail.position.set(...helicopter.tailHub);
    blades(rotor,'y',helicopter.rotorDiameter,4,.19);
    blades(tail,'x',helicopter.tailRotorDiameter,2,.12);
  }else{
    rotor.position.set(...airplane.propHub);
    blades(rotor,'z',airplane.propDiameter,2,.144);
  }
  return {root,cabin,doors,sections,rotor,tail,wheels,glass,sweep,ailerons,rudder};
}

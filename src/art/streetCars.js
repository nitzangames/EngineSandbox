import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildDoors } from './carDoors.js';
import { carTypes, glazingFit, doorFit } from '../cars.js';
import { Batches, coatedPaint, finish, glazing, lamp, stationCurve, surface, transform, wheel } from './vehicleGeometry.js';
import { seat } from './vehicleModels.js';

// Two original silhouettes. Cross sections run from bumper to bumper,
// with separate shoulder, crown, wheel opening and glasshouse curves.
// z, half-width, hood/belt height, shoulder height, lower sill
const sprint = [
  [-1.92,.68,.56,.54,.21],[-1.88,.765,.648,.63,.17],[-1.74,.835,.73,.722,.16],
  [-1.38,.875,.79,.815,.16],[-1.2,.88,.81,.823,.16],[-.83,.861,.861,.841,.16],
  [-.43,.844,.867,.848,.16],[.41,.849,.879,.867,.16],[1.21,.88,.926,.922,.16],
  [1.66,.863,.931,.923,.18],[1.86,.815,.90,.88,.20],[1.92,.772,.847,.825,.24]
];
const trail = [
  [-2.14,.835,.88,.862,.34],[-2.07,.909,.98,.933,.29],[-1.94,.941,1.01,.973,.28],
  [-1.34,.947,1.035,.99,.28],[-.88,.933,1.056,1,.28],[-.61,.923,1.047,1.013,.28],
  [.43,.922,1.046,1.019,.28],[1.34,.947,1.055,1.026,.28],[1.93,.945,1.054,1.028,.29],
  [2.09,.917,1.037,1.015,.30],[2.14,.86,1.012,.991,.33]
];
const lerp=THREE.MathUtils.lerp;
export function createStreetCar(type, color,breakable=false) {
  const suv=type==='trail', spec=carTypes[type], rows=suv?trail:sprint;
  const root=new THREE.Group(), b=new Batches(), half=spec.length/2;
  const paint=coatedPaint(color), ivory=coatedPaint('#f9edcf','enamel'), dark=finish(0x172027,.55,.22,'trim'),
    chrome=finish(0xc8d2d0,.25,.8,'alloy'), cabin=finish(0x352e2b,.88,0,'seats'), glass=glazing(),
    tail=lamp(0xea291c,'brake lenses',.28), white=lamp(0xfff1c9,'projectors',.82), amber=lamp(0xff801b,'indicators',.42);
  const panes=root.userData.panes=Array.from({length:6},()=>breakable?glass.clone():glass);
  const fit=doorFit[type],doors=buildDoors(root,type,b,dark,paint);
  const width=stationCurve(rows,1), deck=stationCurve(rows,2), shoulder=stationCurve(rows,3), floor=stationCurve(rows,4);
  const r=spec.radius, arch=r+(suv?.072:.052), axle=spec.axle;
  function box(mat,position,w,h,d,round=.01,angle=[0,0,0]) {
    b.add(new RoundedBoxGeometry(w,h,d,2,round),mat,transform(position,[1,1,1],angle));
  }
  function flank(z,y,side) {
    const t=(y-floor(z))/(shoulder(z)-floor(z));
    return [side*(width(z)-.039*(1-t)**2+.009*Math.sin(t*6)),y,z];
  }
  function crown(z,u){
    return [width(z)*u,lerp(deck(z),shoulder(z),Math.abs(u)**4)+.012*(1-u*u),z];
  }
  // A separate patch around each wheel keeps the arch round down to the sill.
  const breaks=[-half,-axle-arch,-axle+arch,fit.front,fit.back,axle-arch,axle+arch,half];
  for(const side of [-1,1]){
    const door=doors.panel(side);
    for(let j=0;j<breaks.length-1;j++){
      const cut=j===1||j===5, hub=j===1?-axle:axle;
      const zAt=(t)=>cut?hub-arch*Math.cos(Math.PI*t):lerp(breaks[j],breaks[j+1],t);
      const low=(t)=>cut?r+arch*Math.sin(Math.PI*t):floor(zAt(t));
      const panel=j===3;
      const sill=(u)=>panel?fit.sill:low(u);
      (panel?door:b).add(surface((u,v)=>flank(zAt(u),lerp(sill(u),shoulder(zAt(u)),v),side),cut?40:panel?20:6,9,side>0),paint);
      if(panel)b.add(surface((u,v)=>flank(zAt(u),lerp(low(u),fit.sill,v),side),20,2,side>0),paint);
      if(!cut)continue;
      const lip=[];
      for(let k=0;k<=32;k++)lip.push(flank(zAt(k/32),low(k/32),side));
      b.tube(suv?dark:paint,lip,suv?.046:.021,48);
      b.add(surface((u,v)=>{
        const [x,y,z]=flank(zAt(u),low(u),side);
        return [x-side*.37*v,y-.018*v,z];
      },40,2,side<0),dark);
      b.ellipsoid(dark,[side*(spec.track/2-.21),r,hub],[.074,arch,arch],undefined,16,14);
    }
    // Painted door skins, handles, sill, and a coach stripe following the swage.
    const start=fit.front,end=fit.back;
    for(const z of [start,end]){
      const y0=fit.sill;
      door.tube(dark,Array.from({length:10},(_,k)=>flank(z,lerp(y0,shoulder(z),k/9),side)),.005,12);
    }
    door.add(new RoundedBoxGeometry(.043,.038,.205,2,.016),dark,
      transform([side*(width(fit.handleZ)+.006),fit.handleY,fit.handleZ]));
    box(suv?dark:paint,[side*(width(0)-.028),suv?.279:.174,0],.125,.102,2*(axle-arch),.031);
    if(suv)box(chrome,[side*.953,.24,0],.10,.046,1.55,.02);
    for(const offset of [0,.061])for(let j=2;j<=4;j++){
      (j===3?door:b).add(surface((u,v)=>{
        const z=lerp(breaks[j],breaks[j+1],u);
        const [x,y]=flank(z,(suv?.55:.329)+offset+v*(offset?.019:.048)+.045*z,side);
        return [x+side*.004,y,z];
      },24,2,side>0),suv?dark:ivory);
    }
    // Headlight and grille surrounds wrap the two front corners.
    const cx=side*(suv?.646:.594), cy=suv?.811:.539;
    if(suv){
      box(dark,[cx,cy,-half],.374,.36,.102,.065);
      for(const [depth,radius,m] of [[.062,.145,chrome],[.072,.12,dark],[.08,.103,white]])
        b.rod(m,[cx,cy,-half-depth+.023],[cx,cy,-half-depth],radius,radius,36);
      box(amber,[cx,.577,-half-.03],.24,.056,.04,.019);
    }else{
      box(dark,[cx,cy,-half+.009],.326,.158,.124,.044);
      for(const d of [-.074,.074])b.rod(white,[cx+d,cy,-half-.048],[cx+d,cy,-half-.065],.057,.057,24);
      box(amber,[side*.772,.47,-half+.084],.06,.043,.157,.018);
    }
    const rearX=side*(suv?.744:.62), rearY=suv?.78:.714;
    box(dark,[rearX,rearY,half-.008],suv?.199:.343,suv?.434:.194,.094,.034);
    box(tail,[rearX,rearY+.024,half+.039],suv?.162:.315,suv?.322:.105,.024,.017);
    box(amber,[rearX,rearY-(suv?.16:.052),half+.04],suv?.159:.302,.032,.027,.011);
    box(white,[rearX,rearY+.016,half+.054],suv?.105:.189,.023,.01,.008);
    b.rod(chrome,[side*.555,floor(half),half-.35],[side*.555,floor(half),half+.056],.054,.056);
    b.rod(dark,[side*.555,floor(half),half+.055],[side*.555,floor(half),half+.061],.044);
  }
  // Leave the cabin open from the cowl to the rear parcel shelf.
  const {z0,z1,top0,top1,width:roofW}=glazingFit[type];
  b.add(surface((u,v)=>crown(lerp(-half,z0,v),2*u-1),30,24,true),paint);
  b.add(surface((u,v)=>crown(lerp(z1,half,v),2*u-1),30,12,true),paint);
  for(const side of [-1,1]){
    const divisions=[z0,fit.front,fit.back,z1];
    for(let k=0;k<3;k++){
      const a=divisions[k],end=divisions[k+1];
      (k===1?doors.panel(side):b).add(surface((u,v)=>crown(lerp(a,end,v),side*(.85+.15*u)),6,16,side>0),paint);
      if(k!==1)box(cabin,[side*(spec.track/2-.018),spec.deck-.22,(a+end)/2],.102,.422,end-a,.03);
    }
  }
  box(dark,[0,spec.deck-.059,z1-.21],spec.track,.123,.54,.032);
  box(dark,[0,spec.deck-.36,.342],.225,.19,1.702,.044);
  if(!suv)for(const a of [-.205,.132]){
    b.add(surface((u,v)=>{
      const [x,y,z]=crown(lerp(-half,z0,v),a+.073*u);
      return [x,y+.002,z];
    },6,24,true),ivory);
  }
  box(dark,[0,floor(0)+.023,0],spec.track-.29,.092,spec.length-.12);
  for(const side of [-1,1]){
    const z=side*half;
    b.add(surface((u,v)=>[lerp(-1,1,u)*width(z),lerp(floor(z),crown(z,u*2-1)[1],v),z],30,6,side<0),paint);
    box(dark,[0,suv?.406:.289,z-side*.022],suv?1.91:1.65,suv?.189:.121,.199,.046);
    box(chrome,[0,suv?.329:.238,z+side*.069],suv?1.22:1.52,.038,.052,.014);
  }
  const grilleY=suv?.763:.522;
  box(dark,[0,grilleY,-half-.012],suv?.903:.802,suv?.4:.2,.069,.03);
  for(let n=-2;n<=2;n++)box(suv?paint:chrome,[0,grilleY+n*(suv?.066:.034),-half-.049],suv?.816:.777,suv?.029:.009,.02,.003);
  box(chrome,[0,grilleY,-half-.065],.113,.102,.022,.015,[0,0,Math.PI/4]);
  box(dark,[0,grilleY,-half-.079],.068,.063,.015,.006,[0,0,Math.PI/4]);
  // Recessed tailgate seam and small enamel maker's mark.
  const hatch=suv?.574:.379;
  b.tube(dark,[[-hatch,deck(half)-.017,half+.004],[-hatch,.56,half+.004],
    [-hatch+.042,.486,half+.004],[0,.482,half+.004],[hatch-.042,.486,half+.004],
    [hatch,.56,half+.004],[hatch,deck(half)-.017,half+.004]],.006,38);
  box(chrome,[0,suv?.76:.737,half+.02],.073,.073,.025,.01,[0,0,Math.PI/4]);
  box(dark,[0,suv?.76:.737,half+.035],.041,.041,.01,.005,[0,0,Math.PI/4]);
  box(dark,[0,.58,half+.015],.465,.143,.024,.018);
  box(ivory,[0,.58,half+.033],.405,.101,.016);
  for(let i=-3;i<=3;i++)box(dark,[.045*i,.58,half+.043],.026,.044,.008,.003);

  // The same four perimeter curves anchor pillars, seals and all four panes.
  const roofY=spec.roof-.07;
  function corner(sign,t,side) {
    const z=sign<0?z0:z1, top=sign<0?top0:top1;
    return [side*lerp(width(z)-.047,roofW,t),lerp(deck(z),roofY,t),lerp(z,top,t)];
  }
  for(const side of [-1,1]){
    const sidePane=(u,v)=>{
      const a=corner(-1,v,side),c=corner(1,v,side);
      return [lerp(a[0],c[0],u)+side*.017*Math.sin(Math.PI*v),lerp(a[1],c[1],u),lerp(a[2],c[2],u)];
    };
    const door=doors.panel(side);
    const post=(fit.back-z0)/(z1-z0);
    const pane=(front,back)=>(u,v)=>sidePane(lerp(front,back,u),v);
    door.add(surface(pane(0,post),12,10,side>0),panes[side<0?0:1]);
    b.add(surface(pane(post,1),12,10,side>0),panes[side<0?2:3]);
    for(const u of [0,post,1]){
      const p=Array.from({length:8},(_,k)=>sidePane(u,k/7));
      b.tube(u===post?dark:paint,p,u===1?.067:.044,10);
    }
    for(const v of [0,1]){
      door.rod(dark,sidePane(0,v),sidePane(post,v),.024);
      b.rod(dark,sidePane(post,v),sidePane(1,v),.024);
    }
    for(const u of [0,post])
      door.tube(dark,Array.from({length:8},(_,k)=>sidePane(u,k/7)),.014,10);
    const window=(u,v)=>{
      const a=corner(side,v,1),t=u*2-1;
      return [a[0]*t,a[1],a[2]+side*.055*(1-t*t)];
    };
    b.add(surface(window,18,12,side<0),panes[side<0?4:5]);
    for(const v of [0,1])b.tube(dark,Array.from({length:13},(_,k)=>window(k/12,v)),.022,14);
    const mirror=sidePane(.135,.21);
    door.rod(dark,mirror,[mirror[0]+side*.15,mirror[1],mirror[2]],.024);
    door.ellipsoid(paint,[mirror[0]+side*.175,mirror[1]+.04,mirror[2]],[.107,.063,.069]);
    door.ellipsoid(chrome,[mirror[0]+side*.175,mirror[1]+.041,mirror[2]+.044],[.089,.045,.025]);
    const seatY=fit.seatY-.045;
    seat(b,cabin,.38*side,seatY,.201,suv?1:.92,ivory);
    seat(b,cabin,.38*side,spec.deck-.28,1.02,.84);
  }
  box(dark,[0,spec.deck+.033,z0+.267],spec.track,.113,.418,.047);
  b.add(new THREE.TorusGeometry(.153,.019,7,28),dark,transform([-.36,spec.deck+.136,z0+.572],[1,1,1],[-.44,0,0]));
  const roofZ=(top0+top1)/2;
  box(suv?ivory:paint,[0,roofY+.022,roofZ],2*roofW+.125,.096,top1-top0+.174,.047);
  if(!suv){
    for(const x of [-.118,.118])box(ivory,[x,spec.roof+.002,roofZ],.054,.005,top1-top0+.077,.002);
    box(dark,[0,roofY+.01,top1+.116],1.493,.056,.183,.025);
  }else{
    for(const side of [-1,1])box(dark,[side*.765,spec.roof+.023,roofZ],.039,.051,top1-top0-.175,.019);
    box(dark,[0,.879,half+.023],.457,.048,.05);
  }
  for(const x of [-.37,.37]){
    const y=deck(z0)+.06;
    b.rod(dark,[x-.23,y,z0+.009],[x+.24,y+.034,z0-.008],.011);
  }
  // Passenger-side glove box.
  box(cabin,[.382,spec.deck+.058,z0+.43],.43,.07,.046,.018);
  doors.finish();
  b.finish(root,type);
  root.userData.wheels=[];
  for(const side of [-1,1])for(const z of [-axle,axle]){
    const pivot=new THREE.Group(), rotor=wheel(r,spec.tyreWidth,side,suv?5:8);
    pivot.position.set(side*spec.track/2,r,z);
    pivot.add(rotor);root.add(pivot);
    root.userData.wheels.push({pivot,wheel:rotor,front:z<0,radius:r,side});
  }
  root.userData.tail=tail;
  root.userData.glass=glass;
  root.userData.hardpoints=spec;
  return root;
}

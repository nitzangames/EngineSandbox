// Metres, +Y up, -Z forward. Both art variants share the same ground datum.
export const PLANE=0, HELI=1;
export const helicopter = {
  fuselageLength: 9.97, cabinBeam: 2.02, skidBeam: 2.28, skidContact: 0,
  rotorHub: [0, 3.18, .03], rotorDiameter: 10.2, tailRotorDiameter: 1.74,
  tailHub: [-.16, 2.30, 6.46], skidLength: 3.9
};
export const airplane = {
  length: 8.36, span: 11.084, height: 2.851, cabinBeam: 1.10, wingHeight: 2.34,
  mainTrack: 2.20, mainRadius: .28, noseRadius: .23, mainAxle: -.40, noseAxle: -2.83,
  wingZ: -.69, chord: 1.64, propHub: [0, 1.30, -3.79], propDiameter: 2.05
};

// Local contact boxes for the cabin, flying surfaces, gear and drives.
// Rotor clearance is reserved across the sweep so the blades can always spin up safely.
function box(x, y, z, w, h, d) {
  return {x,y,z,w,h,d};
}
const a=airplane, h=helicopter;
// Break joints in the practice model. Each local box gives the detached
// assembly its pivot, ground contact and solid footprint. Y is the underside.
export const section={cabin:0,left:1,right:2,tail:3,fin:4,engine:5,prop:6,
  leftGear:7,noseGear:8,rightGear:9,leftStay:10,rightStay:11};
export const planeSections=[
  box(0,.79,-.485,a.cabinBeam+.08,1.50,3.53),
  box(-a.span/4,a.wingHeight-.11,a.wingZ,a.span/2,.22,a.chord),
  box(a.span/4,a.wingHeight-.11,a.wingZ,a.span/2,.22,a.chord),
  box(0,1.11,2.695,3.7,.845,2.89),
  box(0,1.60,3.385,.165,a.height-1.6,1.57),
  box(0,.8,-2.995,a.cabinBeam,.88,1.49),
  box(0,a.propHub[1]-a.propDiameter/2,-3.935,a.propDiameter,a.propDiameter,.49),
  box(-.786,0,a.mainAxle,.84,1,.4+2*a.mainRadius),
  box(0,0,a.noseAxle,.172,1.06,2*a.noseRadius),
  box(.786,0,a.mainAxle,.84,1,.4+2*a.mainRadius),
  box(-1.855,.99,-.585,2.87,1.334,.53),
  box(1.855,.99,-.585,2.87,1.334,.53)
];
export const heliSection={cabin:0,boom:1,skids:2,rotor:3,tail:4};
export const heliSections=[
  box(0,.63,-.5,h.cabinBeam+.16,2.25,5),
  box(0,1.43,4.14,2.46,1.93,5.66),
  box(0,h.skidContact,-.65,h.skidBeam,.92,h.skidLength),
  box(0,h.rotorHub[1]-.028,h.rotorHub[2],h.rotorDiameter,.056,h.rotorDiameter),
  box(h.tailHub[0],h.tailHub[1]-h.tailRotorDiameter/2,h.tailHub[2],.05,h.tailRotorDiameter,h.tailRotorDiameter)
];
export const aircraft = [
  { name:'Gull 172', sections:planeSections, seatY:1.22, seatZ:-.84, doorX:1.75, doorZ:-1.27,
    entry:{ticks:126,x:a.cabinBeam/2,front:-1.58,back:-.53,floor:.89,sill:1.54,top:2.22,
      slide:0,swing:1.38,stepX:1.02,stepY:.42,latchZ:-.91},
    hull:[
      box(0,.79,-1.17,a.cabinBeam,1.49,4.78),
      box(0,1.29,2.69,.55,.59,2.98),
      box(0,a.wingHeight-.11,a.wingZ,a.span,.22,a.chord),
      box(0,1.52,3.52,3.7,.12,1.02),
      box(0,1.64,3.64,.16,a.height-1.64,1.15),
      box(0,0,a.noseAxle,.15,.96,2*a.noseRadius),
      box(0,0,a.mainAxle,a.mainTrack+.19,.86,2*a.mainRadius),
      box(0,a.propHub[1]-a.propDiameter/2,a.propHub[2],a.propDiameter,a.propDiameter,.12)
    ] },
  { name:'Luma 6', sections:heliSections, seatY:1.22, seatZ:-1.29, doorX:1.77, doorZ:-1.24,
    entry:{ticks:132,x:h.cabinBeam/2,front:-1.8,back:-.63,floor:.75,sill:1.36,top:2.37,
      slide:1.19,swing:0,stepX:h.skidBeam/2-.06,stepY:.12,latchZ:-1.58},
    hull:[
      box(0,.61,-.7,h.cabinBeam,1.9,4.55),
      box(0,1.61,4,.6,.65,5.45),
      box(0,1.6,5.15,2.46,.11,.68),
      box(0,1.47,6.35,.29,1.89,1.23),
      box(0,0,-.66,h.skidBeam,.68,h.skidLength),
      box(0,2.5,.14,.86,h.rotorHub[1]-2.5,1.48),
      box(h.tailHub[0],h.tailHub[1]-h.tailRotorDiameter/2,h.tailHub[2],.12,h.tailRotorDiameter,h.tailRotorDiameter),
      box(0,h.rotorHub[1]-.04,h.rotorHub[2],h.rotorDiameter,.08,h.rotorDiameter)
    ] }
];

// Airfield geometry shared by the collision, gate and drawing passes.
export const runway={width:22, front:28, back:-484};
export const padX=23, padZ=-135, padRadius=7.5;
export const lanes=[
  { x:0, radius:8, gates:[[-91,11],[-156,14],[-222,12]] },
  { x:padX, radius:6, gates:[[-32,10],[-65,11],[-98,9]] }
];
export const fieldBuildings=[
  {kind:'wall',x:-32,y:0,z:-23,w:19,h:7,d:26},
  {kind:'wall',x:-32,y:0,z:-55,w:19,h:7,d:26},
  {kind:'wall',x:-23,y:0,z:-83,w:6,h:14,d:6},
  {kind:'wall',x:-23,y:14,z:-83,w:9,h:4,d:9},
  {kind:'wall',x:42,y:0,z:-140,w:12,h:6,d:22}
];

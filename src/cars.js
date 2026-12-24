// Metres in the car's frame. The nose points down -Z, tire contact is Y=0.
// cgHeight is measured from the road. frontWeight is the fraction of
// static weight on the front axle. These are tuning values for the three rigs.
export const carTypes = {
  coupe: {mass:1490, cgHeight:.46, frontWeight:.48, width:1.92, length:4.64, roof:1.38, deck:.81, cabinStart:-.86, cabinEnd:1.39,
    axle:1.36, track:1.62, tyreWidth:.216, radius:.34, acceleration:12, maxSpeed:32, steer:.46, grip:9},
  sprint: {mass:1180, cgHeight:.55, frontWeight:.59, width:1.76, length:3.84, roof:1.44, deck:.86, cabinStart:-.77, cabinEnd:1.92,
    axle:1.21, track:1.5, tyreWidth:.216, radius:.316, acceleration:14.5, maxSpeed:35, steer:.52, grip:11},
  trail: {mass:1860, cgHeight:.78, frontWeight:.55, width:1.98, length:4.28, roof:1.76, deck:1.04, cabinStart:-.73, cabinEnd:2.14,
    axle:1.34, track:1.68, tyreWidth:.269, radius:.399, acceleration:9.5, maxSpeed:26, steer:.49, grip:7.5}
};

// Mass in kg. Parked cars skid against the parking brake after a hit.
export const carContact = {
  bounce:.17, bounceThreshold:1.4, friction:.24, skidDecel:5.2, spinDrag:2.5,
  maxAdvance:.14, separation:.0001, passes:8,
  spring:250, damping:16, pitchImpulse:.076, rollImpulse:.12
};

// Each panel stores a profile of permanent crush along its length.
export const damageSamples=17;
export const damageStride=4*damageSamples;
export const damageTuning={minHit:1.8,fullHit:15,crushEnd:.188,crushSide:.104};

export const cars = {
  gt:{kind:0,name:'Azzurra GT',body:'coupe',color:'#477888',variant:0},
  sprint:{kind:0,name:'Vela Sprint',body:'sprint',color:'#e33822'},
  trail:{kind:0,name:'Brava Trail',body:'trail',color:'#f5a820'}
};

// Closed hinge, latch and driver anchors, in metres in the car frame.
// X is a distance from the centreline. Mirror it for the left door.
export const doorFit = {
  sprint:{x:.84,front:-.81,back:.47,pull:.43,handleZ:.26,handleY:.78,sill:.22,seatX:.38,seatY:.558,seatZ:.065,wheelZ:-.438,scale:.90},
  trail:{x:.925,front:-.815,back:.48,pull:.42,handleZ:.26,handleY:.93,sill:.33,seatX:.38,seatY:.79,seatZ:.065,wheelZ:-.278,scale:.985},
  coupe:{x:.905,front:-.94,back:.86,pull:.53,handleZ:.59,handleY:.73,sill:.26,seatX:.36,seatY:.546,seatZ:-.106,wheelZ:-.63,scale:.90}
};
export const driverSide=-1;
export const doorSwing=1.12;
export const seatTicks=100;
export const doorTicks=(side)=>side===driverSide?seatTicks:seatTicks+38;

// Lower and upper glazing limits, and roof half-width. The same stations
// define the glasshouse in the body builder and in the local shot test.
export const glazingFit={
  sprint:{z0:-1.01,z1:1.777,top0:-.382,top1:1.37,width:.677,base:.81},
  trail:{z0:-.85,z1:2.061,top0:-.55,top1:1.956,width:.844,base:.89},
  coupe:{z0:-1.03,z1:1.48,top0:-.28,top1:.67,width:.642,base:.75}
};

export const trailCapacity=1024;
// Wheel order is front left, front right, rear left, rear right.
// Glazing follows the same order, then the windshield and backlight.
export const PANEL=0, TYRE=1, GLASS=5, marksPerCar=12;

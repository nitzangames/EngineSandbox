import { damageStride, marksPerCar, PANEL, trailCapacity } from './cars.js';

// The spawn id selects the same slot in every column. The driving preview
// uses an independent allocation so it cannot modify the live fleet.
export function vehicleColumns(n,world){
  return {
    ...jumpColumns(n),...fireColumns(n),...shotColumns(n),...gripColumns(n),
    world,speed:new Float32Array(n),spin:new Float64Array(n),
    damage:new Float64Array(n),crush:new Float32Array(n*damageStride),damageRevision:new Uint32Array(n),
    carHit:{nx:0,nz:0,depth:0},
    pitchRate:new Float32Array(n),rollRate:new Float32Array(n),
    prevPitch:new Float32Array(n),prevRoll:new Float32Array(n),
    x:new Float64Array(n),y:new Float64Array(n),z:new Float64Array(n),
    px:new Float64Array(n),py:new Float64Array(n),pz:new Float64Array(n),
    vx:new Float64Array(n),vy:new Float64Array(n),vz:new Float64Array(n),
    yaw:new Float64Array(n),prevYaw:new Float64Array(n),pitch:new Float64Array(n),roll:new Float64Array(n),
    steer:new Float32Array(n),prevSteer:new Float32Array(n),braking:new Uint8Array(n),
    travel:new Float64Array(n),prevTravel:new Float64Array(n),
  };
}

function gripColumns(n){
  return {
    handbrake:new Uint8Array(n),slip:new Float64Array(n),prevSlip:new Float64Array(n),
    wheelSlide:new Float64Array(n),prevWheelSlide:new Float64Array(n),
    clock:0,trails:0,skidStartX:new Float32Array(trailCapacity),skidStartZ:new Float32Array(trailCapacity),
    skidEndX:new Float32Array(trailCapacity),skidEndZ:new Float32Array(trailCapacity),
    skidTime:new Float64Array(trailCapacity),rim:new Uint8Array(trailCapacity)
  };
}

function fireColumns(n){
  return {
    inverted:new Int8Array(n), fuse:new Float64Array(n),burnDuration:new Float64Array(n),wreck:new Uint8Array(n),
    blastAge:new Float64Array(n),blastX:new Float64Array(n),blastY:new Float64Array(n),blastZ:new Float64Array(n)
  };
}

function jumpColumns(n){
  return {
    ramp:new Uint8Array(n), airborne:new Uint8Array(n),
    grade:new Float64Array(n),prevGrade:new Float64Array(n),
    bank:new Float64Array(n),prevBank:new Float64Array(n),bankRate:new Float64Array(n),
    takeoffPitchRate:new Float64Array(n),
    compression:new Float64Array(n),prevCompression:new Float64Array(n),springSpeed:new Float64Array(n),
    flightTime:new Float64Array(n),airTime:new Float64Array(n),airDistance:new Float64Array(n),
    landed:new Float64Array(n)
  };
}

function shotColumns(n){
  return {
    flats:new Uint8Array(n),brokenGlass:new Uint8Array(n),
    marks:new Float32Array(n*marksPerCar*4),markCount:new Uint32Array(n),
    rayCar:-1,rayZone:PANEL,localX:0,localY:0,localZ:0,
    lastHit:-1,hitZone:PANEL,hitTime:0,
    shardX:new Float64Array(n*6),shardY:new Float64Array(n*6),shardZ:new Float64Array(n*6),shardAge:new Float32Array(n*6)
  };
}

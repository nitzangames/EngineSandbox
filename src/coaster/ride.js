import { clamp } from '../balance.js';

export const COAST = 0, LIFT = 1, BRAKE = 2;
export function createRide() {
  return {distance:0, speed:4, lap:0, dwell:1.1};
}

// One fixed step. The grade and drive mode are sampled at the same arc
// lengths as the track poses, so lift and brake transitions line up.
export function advanceRide(ride, track, dt) {
  if (ride.dwell > 0) {
    ride.dwell -= dt;
    return;
  }
  const i = Math.floor(ride.distance % track.length / track.length * track.grade.length);
  let acceleration;
  if (track.mode[i] === LIFT) acceleration = (4.6 - ride.speed) * 2.2;
  else if (track.mode[i] === BRAKE) acceleration = Math.max(-6, (3.7 - ride.speed) * 1.2);
  else acceleration = -9.81 * track.grade[i] - .13 - .00064 * ride.speed ** 2;
  ride.speed = clamp(ride.speed + acceleration * dt, 3.7, 40);
  ride.distance += ride.speed * dt;
  if (ride.distance >= track.length) {
    ride.distance %= track.length;
    ride.lap++;
    ride.dwell = 2.5;
  }
}

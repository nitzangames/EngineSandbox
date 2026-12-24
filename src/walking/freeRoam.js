import { carTypes } from '../cars.js';
import { createSpatialGrid } from '../spatialGrid.js';
import { airport, createDistricts, worldCars } from './worldData.js';
import { createCarPractice } from './carPractice.js';
import { createFlight } from './flight.js';

// Keep the block's local door graph and stair data. Aircraft, pedestrian
// movement, shots and cameras can use the same world-space obstacles.
export function createFreeRoam(block, spawns=worldCars) {
  const { buildings, signs } = createDistricts();
  const fixed = [...block.solids, ...buildings, ...signs, ...airport.buildings];
  const flight = createFlight(false, { ...airport, fixed, ground:block.surfaces });
  const hulls = flight.parts.slice(flight.first[0]);
  // Door panels stay last so presentation can substitute interpolated poses.
  flight.parts.push(...block.doors.panels);
  block.buildings.push(...buildings, ...signs, ...airport.buildings, ...hulls);
  const lot = createCarPractice(spawns, block);
  flight.cars = spawns.map(v => {
    const spec = carTypes[v.body];
    return { kind:'wall', moving:true, x:0, y:0, z:0, w:spec.width, h:spec.roof,
      d:spec.length, orientation:{ c:1,s:0 } };
  });
  const world = { buildings, signs, shops:block.shops, lot, flight };
  projectFleet(world);
  flight.contacts = [...flight.parts, ...flight.cars];
  flight.grid = createSpatialGrid(flight.contacts);
  return world;
}

// Walkers already use the hood, cabin and trunk as separate support
// surfaces. Aircraft need a solid volume too, including for door clearance.
export function projectFleet({lot, flight}) {
  const {d} = lot;
  for (let i=0; i<flight.cars.length; i++) {
    const p = flight.cars[i];
    p.x=d.x[i]; p.y=d.y[i]; p.z=d.z[i];
    p.orientation.c=Math.cos(d.yaw[i]);
    p.orientation.s=Math.sin(d.yaw[i]);
  }
}

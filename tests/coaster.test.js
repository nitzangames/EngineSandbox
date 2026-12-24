import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { createRide, stepRide, poseAt, trackLength } from '../src/coaster/track.js';

test('all four cars stay on continuous banked frames through the inversion and station seam', () => {
  const pose = new Object3D();
  const previous = pose.quaternion.clone();
  for (let distance = -9.39; distance <= trackLength + 3.13; distance += 0.15) {
    poseAt(distance, pose);
    assert.ok(pose.position.toArray().every(Number.isFinite));
    if (distance > -9.39) assert.ok(previous.angleTo(pose.quaternion) < 0.09);
    previous.copy(pose.quaternion);
  }
  const tail = new Object3D();
  poseAt(-9.39, tail);
  poseAt(trackLength - 9.39, pose);
  assert.ok(pose.position.distanceTo(tail.position) < 1e-6);
});

test('a dispatch crests the lift, gains speed down the drop and brakes before returning', () => {
  const ride = createRide();
  const pose = new Object3D();
  const seen = new Set();
  let maxSpeed = 0;
  for (let frame = 0; frame < 120 * 100 && ride.lap === 0; frame++) {
    stepRide(ride, 1 / 120);
    seen.add(poseAt(ride.distance, pose).name);
    maxSpeed = Math.max(maxSpeed, ride.speed);
  }
  assert.equal(ride.lap, 1);
  assert.ok(ride.dwell > 0);
  assert.ok(ride.speed < 5);
  assert.ok(maxSpeed > 25 && maxSpeed < 35);
  for (const section of ['Crest', 'Vertical loop', 'Heartline roll', 'Lake dive', 'Lantern gallery', 'Brake run'])
    assert.ok(seen.has(section), section);
});

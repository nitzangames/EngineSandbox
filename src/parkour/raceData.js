import { createWalker, TRAVERSAL_VERSION } from '../walking/walkerData.js';

// A five-minute run owns its input tape. Playback reads the recorded slots
// without affecting the live trial or its checkpoints.
export const READY = 0,
  LIVE = 1,
  FINISHED = 2,
  CAUGHT = 3;
export const LIMIT = 60 * 300;

export function tape(version = TRAVERSAL_VERSION) {
  return { version, keys: new Uint32Array(LIMIT), heading: new Float32Array(LIMIT), length: 0 };
}

export function startTrial(route, chase) {
  const walker = createWalker(Math.PI, {profile:'adventure'});
  walker.traversalVersion = route.version;
  walker.groundY = route.legs[0].h;
  walker.z = -0.9;
  return {
    walker,
    start: { ...walker },
    checkpoint: 0,
    split: new Int32Array(route.legs.length),
    time: 0,
    status: READY,
    chase,
    drone: -16,
    score: 0,
    combo: 0,
    tokens: 0,
    tokenMask: 0,
    resets: 0,
    idle: 0,
    lastAward: 0,
    lastSkill: 0,
    penalty: 0,
    event: 0,
    eventAt: -1000,
    previousAction: 0
  };
}

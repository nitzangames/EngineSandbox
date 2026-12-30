// Upper-body and pelvis styling for the locomotion clips. Angles are degrees,
// phases are fractions of the cycle from that side's heel strike.
const { abs, sign, min } = Math;
const wrap = p => ((p % 1) + 1) % 1;

// Periodic monotone cubic through [phase,value] keys: no overshoot past a
// keyed extreme, and the slope carries across the loop.
export function cycle(keys) {
  const k = [...keys].sort((a,b) => a[0]-b[0]), n = k.length;
  const at = i => [k[(i%n+n)%n][0] + Math.floor(i/n), k[(i%n+n)%n][1]];
  const slope = i => {
    const [x0,y0] = at(i-1), [x1,y1] = at(i), [x2,y2] = at(i+1);
    const h0 = x1-x0, h1 = x2-x1, a = (y1-y0)/h0, b = (y2-y1)/h1;
    return (sign(a)+sign(b)) * min(abs(a), abs(b), abs((a*h1+b*h0)/(h0+h1))/2);
  };
  const m = k.map((_,i) => slope(i)), values = k.map(([,v]) => v);
  return Object.assign(phase => {
    let p = wrap(phase - k[0][0]) + k[0][0], i = 0;
    while (i < n-1 && p >= k[i+1][0]) i++;
    const [x0,y0] = at(i), [x1,y1] = at(i+1), h = x1-x0, t = (p-x0)/h, u = 1-t;
    return u*u*((1+2*t)*y0 + t*h*m[i]) + t*t*((3-2*t)*y1 - u*h*m[(i+1)%n]);
  }, { low: Math.min(...values), high: Math.max(...values) });
}

// Pelvis list: positive drops the free hip while the left leg supports. The
// right half of the cycle is the mirror image of the left.
function halfCycle(keys) {
  return cycle([...keys, ...keys.map(([p,v]) => [p+.5,-v])]);
}

// Shoe pitch in radians through a step, from the start of flat contact.
// Positive lifts the heel.
export const stepPitch = {
  // Land toe first behind the body, roll back to the heel and peel off.
  back: cycle([[0,.3],[.09,0],[.24,0],[.36,-.2],[.52,.08],[.76,.4],[.93,.4]]),
  // The leading shoe touches on the ball; the trailing one drives off late.
  lead: cycle([[0,.09],[.08,0],[.25,0],[.4,.22],[.6,.2],[.82,.08],[.94,.14]]),
  trail: cycle([[0,0],[.18,0],[.36,.34],[.52,.3],[.76,.1],[.93,0]])
};

// strike: phase of heel strike before the flat contact window opens.
// yawAt: when the left hip is furthest forward. The ribs answer it later.
// swayAt: when the weight is furthest over the left foot.
// Arm curves are for the left arm against the left leg; the right arm reads
// them half a cycle later. Positive shoulder angles swing the arm forward.
export const styles = {
  walk: {
    strike: -.06, list: halfCycle([[0,.6],[.15,3.4],[.3,1.8],[.42,.2]]),
    tilt: 4, ripple: 1.5, tiltAt: .3, yaw: 6.6, yawAt: 0, chestYaw: 7.8, chestRoll: -.85,
    sway: .022, swayAt: .3, lean: 5, leanRipple: 1.8, leanAt: .12,
    shoulder: cycle([[.98,-28],[.24,-5],[.48,15],[.7,-3]]),
    // The elbow opens behind the body and folds in front, after the upper arm.
    elbow: cycle([[.07,14],[.34,22],[.58,32],[.83,22]]),
    // The shoulders turn and dip against the hips while the eyes hold the
    // horizon. The arms take less of that turn, so the hands keep their reach.
    gaze: [.08,.1], follow: .2,
    clavicle: 3, rise: 1.2, open: 9, spread: 0, inward: 7, reach: 3
  },
  jog: {
    strike: -.035, list: halfCycle([[0,.2],[.13,4.8],[.23,4],[.37,.4]]),
    tilt: 9, ripple: 1.5, tiltAt: .32, yaw: 6, yawAt: .9, chestYaw: 11, chestRoll: -.4,
    sway: .015, swayAt: .2, lean: 12.5, leanRipple: 1.6, leanAt: .2,
    shoulder: cycle([[.42,14],[.68,-14],[.93,-48],[.17,-14]]),
    elbow: cycle([[.46,94],[.73,68],[.96,73],[.2,69]]),
    clavicle: 5, rise: 2.2, open: 13, spread: 3, inward: 7, reach: 7
  },
  run: {
    strike: -.03, list: halfCycle([[0,.3],[.13,5.6],[.22,5],[.37,.5]]),
    tilt: 11, ripple: 1.8, tiltAt: .32, yaw: 8, yawAt: .88, chestYaw: 14, chestRoll: -.42,
    sway: .012, swayAt: .18, lean: 19, leanRipple: 1.3, leanAt: .2,
    // The elbows stay by the ribs. pose.js lifts the front of the swing in a free sprint.
    shoulder: cycle([[.41,30],[.66,-13],[.91,-63],[.16,-13]]),
    elbow: cycle([[.45,102],[.67,68],[.93,78],[.17,69]]),
    clavicle: 7.5, rise: 4, open: 10, spread: 3, inward: 8, reach: 7
  },
  // Walking backwards the foot behind lands first, so that hip goes back
  // and the arm on the same side comes forward.
  backpedal: {
    strike: 0, list: halfCycle([[0,.3],[.15,3],[.31,1.6],[.43,.2]]),
    tilt: 6, ripple: 1, tiltAt: .2, yaw: 4, yawAt: .5, chestYaw: 4.5, chestRoll: -.35,
    sway: .02, swayAt: .2, lean: 9, leanRipple: 1, leanAt: .1,
    shoulder: cycle([[.03,9],[.3,-1],[.53,-10],[.8,0]]),
    elbow: cycle([[.09,36],[.34,31],[.59,27],[.84,31]]),
    clavicle: 2, rise: .8, open: 11, spread: 2, inward: 3, reach: 2
  },
  'strafe-left': sidestep(1),
  'strafe-right': sidestep(-1)
};

// Sidestepping: weight rides over each support, the trunk tips toward the
// travel side and the arms stay low and ready.
function sidestep(side) {
  return {
    strike: 0, list: halfCycle([[0,.3],[.14,3.6],[.3,1.8],[.43,.2]]),
    tilt: 4.5, ripple: 1.2, tiltAt: .2, yaw: 3.5, yawAt: 0, chestYaw: 4.5, chestRoll: -.45,
    sway: .022, swayAt: .17, lean: 7, leanRipple: 1, leanAt: .14, bank: -2.5*side, drift: .01*side,
    shoulder: cycle([[.05,-13],[.3,-5],[.54,4],[.78,-4]]),
    elbow: cycle([[.1,22],[.36,27],[.6,36],[.86,27]]),
    clavicle: 2, rise: .8, open: 14, spread: 3, inward: 3, reach: 3
  };
}

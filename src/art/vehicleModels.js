import { airplane, helicopter } from '../aircraft.js';
import { buildDoors } from './carDoors.js';
import { doorFit, glazingFit } from '../cars.js';
import * as THREE from 'three';
import {Batches, airfoil, coatedPaint, finish, glazing, lamp, loft, loftPoint,
  outwardNormal, roundedPanel, stationCurve, surface, transform, wheel} from './vehicleGeometry.js';

const PI = Math.PI, TAU = PI * 2;
const mix = THREE.MathUtils.lerp;

/** Metres, +Y up, nose -Z; the root is the ground contact plane for every vehicle. */
export const vehicleHardpoints = {
  car: {length: 4.64, beam: 1.92, height: 1.38, wheelbase: 2.72, frontAxle: -1.36,
    rearAxle: 1.36, frontTrack: 1.61, rearTrack: 1.63, frontRadius: .335, rearRadius: .345,
    rocker: .22, cowl: [-1.03, .82], roofPeak: [0.22, 1.38]},
  helicopter, plane: airplane
};

function border(b, material, sample, radius,
  segments = 24) {
  for (let edge = 0; edge < 4; edge++) {
    const p = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      p.push(edge === 0 ? sample(t, 0) : edge === 1 ? sample(1, t) : edge === 2 ? sample(1 - t, 1) : sample(0, 1 - t));
    }
    b.tube(material, p, radius, segments);
  }
}

export function seat(b, material, x, y, z,
  scale = 1, trim) {
  b.ellipsoid(material, [x, y, z], [.205 * scale, .085 * scale, .225 * scale]);
  b.ellipsoid(material, [x, y + .24 * scale, z + .16 * scale], [.205 * scale, .30 * scale, .075 * scale], [.12, 0, 0]);
  b.ellipsoid(material, [x, y + .54 * scale, z + .18 * scale], [.123 * scale, .10 * scale, .065 * scale]);
  if (trim) {
    for (const side of [-1, 1]) b.tube(trim, [[x + side * .15 * scale, y + .06 * scale, z - .16 * scale],
      [x + side * .17 * scale, y + .13 * scale, z + .12 * scale],
      [x + side * .17 * scale, y + .45 * scale, z + .16 * scale]], .009 * scale, 12);
  }
}

/** Original Aster 64 coastal coupe. No imported body, cabin, wheel or trim meshes. */
export function createCar(color = '#426f79', variant = 0, breakable=false) {
  const root = new THREE.Group(); root.name = 'Aster 64 coupe';
  const b = new Batches(), paint = coatedPaint(color), glass = glazing();
  const roofPaint = variant === 1 ? coatedPaint(0x26383a, 'contrasting roof') : paint;
  const trim = finish(0x243134, .65, .18, 'satin trim');
  const seal = finish(0x141e22, .80, 0, 'gaskets and panel gaps');
  const wheelLiner = finish(0x283133, .96, 0, 'moulded wheelhouse liner');
  const metal = finish(0xaab5b1, .27, .84, 'bright metal');
  const interior = finish(0x263536, .85, 0, 'cabin charcoal');
  const upholstery = finish(variant === 2 ? 0x9c7454 : 0x8b8980, .91, 0, 'woven seats');
  const headlight = lamp(0xf5f1d7, 'headlamp emitters', .7);
  const tail = lamp(0xbf3a2e, 'rear lamp emitters', .28);
  const amber = lamp(0xd18c3f, 'amber lamps', .25);
  const reflector = finish(0xb8c6c8, .16, .82, 'lamp reflectors');
  const brake = finish(0x8f4e35, .46, .33, 'brake calipers');

  // z, half-beam, deck crown, fender shoulder, rocker. Independent measured stations.
  const stations = [
    [-2.32, .739, .526, .570, .294], [-2.285, .790, .572, .620, .260],
    [-2.23, .840, .620, .684, .235],
    [-2.05, .901, .681, .738, .224], [-1.62, .950, .728, .806, .220],
    [-1.36, .957, .751, .824, .220], [-.91, .929, .811, .825, .220],
    [-.40, .917, .827, .813, .220], [.35, .920, .838, .819, .220],
    [.95, .950, .846, .845, .220], [1.36, .960, .861, .867, .220],
    [1.76, .945, .843, .841, .224], [2.12, .901, .764, .760, .237],
    [2.24, .867, .733, .725, .257], [2.32, .802, .679, .666, .301]
  ];
  const width = stationCurve(stations, 1), deck = stationCurve(stations, 2);
  const shoulder = stationCurve(stations, 3), rocker = stationCurve(stations, 4);
  const axles = [{z: -1.36, radius: .335, track: .805, width: .225, arch: .405, front: true},
    {z: 1.36, radius: .345, track: .815, width: .245, arch: .410, front: false}];
  const endSweep = (z, x) => {
    const front = THREE.MathUtils.smoothstep(-z, 2.04, 2.32);
    const rear = THREE.MathUtils.smoothstep(z, 2.04, 2.32);
    return z + (.105 * front - .115 * rear) * (Math.abs(x) / width(z)) ** 4;
  };
  const topPoint = (z, x, side = 1) => {
    const u = Math.min(1, x / width(z));
    const y = mix(deck(z), shoulder(z), u * u * (3 - 2 * u)) + .027 * Math.sin(PI * u);
    return [side * x, y, endSweep(z, x)];
  };
  const flank = (z, y, side) => {
    const h = (y - rocker(z)) / (shoulder(z) - rocker(z));
    const waist = .038 * Math.sin(PI * Math.max(0, Math.min(1, h))) ** 2;
    const sill = .027 * (1 - h) ** 2;
    const x = width(z) - waist - sill;
    return [side * x, y, endSweep(z, x)];
  };
  const cut = (z) => {
    let y = rocker(z);
    for (const axle of axles) {
      const dz = z - axle.z;
      if (Math.abs(dz) < axle.arch) y = Math.max(y, axle.radius + Math.sqrt(axle.arch ** 2 - dz ** 2));
    }
    return y;
  };
  // Add stations immediately inside the arch spring points. Their vertical ends meet the sill.
  const fit=doorFit.coupe,doors=buildDoors(root,'coupe',b,interior,paint);
  const zcuts = [-2.32, -1.03, fit.front, fit.back, 1.48, 2.32];
  for (let i = 1; i < 116; i++) zcuts.push(-2.32 + 4.64 * i / 116);
  for (const axle of axles) for (const side of [-1, 1]) {
    const end = axle.z + side * axle.arch;
    zcuts.push(end, end - side * .00015);
  }
  zcuts.sort((a, c) => a - c);
  for (const side of [-1, 1]) for (let j = 0; j < zcuts.length - 1; j++) {
    const za = zcuts[j], zb = zcuts[j + 1];
    if (zb - za < .00001) continue;
    const inner = (z) => z >= -1.03 && z <= 1.48 ? .745 + .014 * ((z + 1.03) / 2.51) : 0;
    // The cabin is a real opening. Only the cowl, rear deck and shoulder strips are stamped.
    const cabinStrip = (za + zb) / 2 > -1.03 && (za + zb) / 2 < 1.48;
    const sampleTop = (u, v) => {
      const z = mix(za, zb, u), start = cabinStrip ? inner(z) : 0;
      return topPoint(z, mix(start, width(z), v), side);
    };
    const inDoor=za>=fit.front && zb<=fit.back;
    const stamping=inDoor?doors.panel(side):b;
    stamping.add(surface(sampleTop, 1, 18, side < 0,
      (u, v) => outwardNormal(sampleTop, u, v, side < 0)), paint);
    const sampleSide = (u, v) => {
      const z = mix(za, zb, u); return flank(z, mix(shoulder(z), inDoor?fit.sill:cut(z), v), side);
    };
    stamping.add(surface(sampleSide, 1, 14, side < 0, (u, v) => {
      const z = mix(za, zb, u), y = mix(shoulder(z), inDoor?fit.sill:cut(z), v);
      const uncut = (a, c) => flank(a, c, side);
      return outwardNormal(uncut, z, y, side > 0);
    }), paint);
    if(inDoor)b.add(surface((u,v)=>{
      const z=mix(za,zb,u);return flank(z,mix(fit.sill,rocker(z),v),side);
    },1,2,side<0),paint);
    // A 65 mm return and dark wheelhouse line follow the *same* cut used by the body stamping.
    const inArch = cut((za + zb) / 2) > rocker((za + zb) / 2) + .005;
    if (inArch) {
      b.add(surface((u, v) => {
        const z = mix(za, zb, u), p = flank(z, cut(z), side);
        return [p[0] - side * .065 * v, p[1] - .009 * Math.sin(v * PI / 2), z];
      }, 1, 3, side < 0), paint);
    }
  }
  // Close the front and rear with the same round shoulder/flank section, including real thickness.
  for (const z of [-2.32, 2.32]) {
    const face = (u, v) => {
      const x = (u * 2 - 1) * width(z), top = topPoint(z, Math.abs(x))[1];
      const px = x * (1 - .028 * v);
      return [px, mix(top, rocker(z), v), endSweep(z, px)
        + (z < 0 ? -.020 : .023) * Math.sin(PI * v) * (1 - .25 * Math.abs(u * 2 - 1))];
    };
    b.add(surface(face, 40, 14, z > 0), paint);
  }
  // A narrower belly beneath the axles leaves the actual tire/suspension envelope open.
  for (let j = 0; j < zcuts.length - 1; j++) {
    const za = zcuts[j], zb = zcuts[j + 1];
    const bellyWidth = (z) => axles.some(a => Math.abs(a.z - z) < .43) ? .525 : .83;
    b.add(surface((u, v) => {
      const z = mix(za, zb, v), half = Math.min(bellyWidth(z), width(z) - .027);
      return [(u * 2 - 1) * half, rocker(z) + .006, endSweep(z, (u * 2 - 1) * half)];
    }, 1, 1), trim);
  }
  // The cavity is an open-bottom tub with a recessed, dished end wall. Its entrance is
  // the painted cut above, so the well cannot expose the opposite wheel opening.
  for (const side of [-1, 1]) for (const axle of axles) {
    const floorY = rocker(axle.z), hubY = axle.radius, r = axle.arch;
    const outline = (v) => {
      if (v < .08) return [0, mix(floorY, hubY, v / .08), axle.z - r];
      if (v < .84) {
        const a = (v - .08) / .76 * PI;
        return [0, hubY + Math.sin(a) * r, axle.z - Math.cos(a) * r];
      }
      if (v < .92) return [0, mix(hubY, floorY, (v - .84) / .08), axle.z + r];
      return [0, floorY, axle.z + mix(r, -r, (v - .92) / .08)];
    };
    const innerX = axle.front ? .535 : .550;
    const linerPoint = (u, v) => {
      const p = outline(v * .92), outer = flank(p[2], p[1], side);
      const y = p[1] - mix(.009, .018, u);
      return [mix(outer[0] - side * .065, side * innerX, u), y, p[2]];
    };
    b.add(surface(linerPoint, 12, 108, side > 0), wheelLiner);
    const cap = (u, v) => {
      const p = outline(v), q = 1 - u;
      const dish = -.055 * q * q + .012 * Math.sin(PI * u) ** 2 * Math.cos(TAU * v) ** 2;
      return [side * (innerX + dish), mix(hubY + .04, p[1] - .018, u), mix(axle.z, p[2], u)];
    };
    b.add(surface(cap, 14, 116, side < 0), wheelLiner);
    // A shallow formed bead and suspension mounting dome give the closure real depth.
    const bead = [];
    for (let j = 0; j <= 52; j++) {
      const a = j / 52 * PI;
      bead.push([side * (innerX - .008), hubY + .020 + Math.sin(a) * r * .78,
        axle.z - Math.cos(a) * r * .78]);
    }
    b.tube(wheelLiner, bead, .008, 52);
    b.ellipsoid(wheelLiner, [side * (innerX - .040), hubY + .035, axle.z],
      [.031, .125, .155], [0, 0, 0], 20, 14);
  }
  // Rocker finish, lower bumper lips and the contour-cut arch lips.
  for (const side of [-1, 1]) {
    b.tube(trim, [[side * .920, .237, -.94], [side * .897, .222, -.25],
      [side * .912, .230, .75]], .025, 24);
    for (const axle of axles) {
      const points = [];
      for (let j = 0; j <= 44; j++) {
        const a = j / 44 * PI, z = axle.z - Math.cos(a) * axle.arch;
        const y = axle.radius + Math.sin(a) * axle.arch;
        const p = flank(z, y, side); points.push([p[0] + side * .002, y, z]);
      }
      b.tube(paint, points, .010, 44);
    }
  }
  for (const z of [-2.31, 2.31]) {
    const y = z < 0 ? .294 : .301;
    b.tube(trim, [[-.70, y + .014, endSweep(z, -.70)], [-.54, y + .002, endSweep(z, -.54) + (z < 0 ? -.025 : .025)],
      [0, y - .003, z + (z < 0 ? -.04 : .04)], [.54, y + .002, endSweep(z, .54) + (z < 0 ? -.025 : .025)],
      [.70, y + .014, endSweep(z, .70)]], .018, 32);
  }

  const panes=root.userData.panes=Array.from({length:6},()=>breakable?glass.clone():glass);
  const fitGlass=glazingFit.coupe;
  const windshield = (u, v) => {
    const across = 2 * u - 1, w = mix(.747, .638, v);
    const baseY = topPoint(-1.03, Math.abs(across) * .747)[1];
    return [across * w, mix(baseY, 1.321 + .041 * (1 - across * across), v),
      mix(fitGlass.z0, fitGlass.top0, v) - .042 * (1 - across * across) * Math.sin(v * PI)];
  };
  const rearScreen = (u, v) => {
    const across = 2 * u - 1, w = mix(.645, .758, v);
    const baseY = topPoint(1.48, Math.abs(across) * .758)[1];
    return [across * w, mix(1.321 + .041 * (1 - across * across), baseY, v),
      mix(fitGlass.top1, fitGlass.z1, v) + .028 * (1 - across * across) * Math.sin(v * PI)];
  };
  b.add(surface(windshield, 30, 22, true), panes[4]); border(b, seal, windshield, .011, 22);
  b.add(surface(rearScreen, 28, 22, true), panes[5]); border(b, seal, rearScreen, .011, 22);
  const roof = (u, v) => {
    const across = 2 * v - 1, z = mix(-.28, .67, u);
    const roofY = 1.321 + .018 * Math.sin(PI * u);
    return [across * mix(.638, .645, u), roofY + .041 * (1 - across * across), z];
  };
  b.add(surface(roof, 28, 24), roofPaint);
  b.add(surface(roof, 28, 24,true).translate(0,-.013,0), interior);
  // Narrow roof rails and crowned pillars use shared glass edges, not wedges placed beside it.
  for (const side of [-1, 1]) {
    const A = [], C = [], rail = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24; A.push(windshield(side < 0 ? 0 : 1, t));
      C.push(rearScreen(side < 0 ? 0 : 1, t)); rail.push(roof(t, side < 0 ? 0 : 1));
    }
    b.tube(paint, A, .022, 24); b.tube(paint, C, .028, 24); b.tube(roofPaint, rail, .021, 24);
    const sidePane = (front, back) => (u, v) => {
      const t = mix(front, back, u);
      const zLow = mix(-1.025, 1.475, t), zHigh = mix(-.28, .67, t);
      const highY = 1.317 + .006 * Math.sin(PI * t);
      return [side * mix(mix(.747, .758, t), mix(.638, .645, t), v),
        mix(mix(.837, .863, t), highY, v), mix(zLow, zHigh, v)];
    };
    const doorGlass = sidePane(.015, .755), quarterGlass = sidePane(.787, .985);
    const door=doors.panel(side);
    door.add(surface(doorGlass, 22, 16, side > 0), panes[side<0?0:1]); border(door, seal, doorGlass, .009, 16);
    b.add(surface(quarterGlass, 10, 16, side > 0), panes[side<0?2:3]); border(b, seal, quarterGlass, .009, 12);
    const pillar = sidePane(.756, .786);
    b.add(surface(pillar, 2, 16, side > 0), trim);
    door.tube(metal, [[side * .749, .831, -1.01], [side * .752, .839, -.30],
      [side * .755, .850, .65], [side * .756, .851, fit.back]], .006, 24);
    b.rod(metal,[side*.756,.851,fit.back],[side*.760,.861,1.43],.006);
    // Scribed door closure sits on the actual curved flank.
    const doorPath = [];
    for (const [z, y] of [[fit.front, .812], [fit.front, .66], [fit.front, .39], [-.84, .265],
      [-.38, .260], [.46, .265], [.72, .31], [.83, .53], [fit.back, .827]]) {
      const p = flank(z, y, side); doorPath.push([p[0] + side * .0025, y, z]);
    }
    door.tube(seal, doorPath, .0035, 56);
    const handlePoint = flank(.59, .731, side);
    door.ellipsoid(seal, [handlePoint[0] + side * .002, .730, .59], [.008, .018, .097]);
    door.ellipsoid(metal, [handlePoint[0] + side * .011, .737, .59], [.013, .009, .073]);
    door.tube(trim, [[side * .755, .845, -.82], [side * .858, .904, -.78], [side * .986, .923, -.73]], .017, 10);
    door.ellipsoid(paint, [side * .993, .938, -.740], [.114, .061, .141], [0, side * -.14, 0]);
    door.ellipsoid(glass, [side * 1.061, .939, -.716], [.018, .043, .096], [0, side * -.14, 0]);
    // The hood and rear deck lines are tied to the common deck surface.
    for (const [za, zb, x] of [[-2.09, -1.08, .60], [1.54, 2.10, .58]]) {
      const p = [];
      for (let i = 0; i <= 24; i++) {
        const z = mix(za, zb, i / 24), q = topPoint(z, x, side); p.push([q[0], q[1] + .003, z]);
      }
      b.tube(seal, p, .0025, 24);
    }
  }
  // Visible cabin: floor, two sculpted seats, rear shelf and a rounded dashboard.
  b.add(new THREE.BoxGeometry(1.54,.20,1.31),interior,transform([0,.33,.562]));
  b.add(new THREE.BoxGeometry(1.43,.45,.13),interior,transform([0,.595,1.19]));
  seat(b, upholstery, -.36, .49, .13, .92, interior);
  seat(b, upholstery, .36, .49, .13, .92, interior);
  b.ellipsoid(interior, [0, .770, -.77], [.692, .115, .235], [0, 0, 0]);
  b.ellipsoid(interior, [0, .826, 1.12], [.690, .040, .25]);
  b.ellipsoid(interior, [0, .54, -.02], [.108, .108, .53]);
  const steering = new THREE.TorusGeometry(.128, .013, 8, 32);
  steering.rotateX(-.30); steering.translate(-.36, .89, -.63); b.add(steering, trim);
  b.rod(metal, [-.36, .89, -.64], [-.36, .79, -.81], .018);
  for (const dx of [-.043, .043]) b.ellipsoid(reflector, [-.36 + dx, .844, -.768], [.030, .020, .008]);

  // Recessed, framed lamps: housing, reflector, bright element and a distinct lens edge.
  const terminal = (g, material, position,
    rear = false, scale = [1, 1, 1]) => {
    g.applyMatrix4(transform(position, scale));
    const positions = g.attributes.position, normals = g.attributes.normal;
    const k = rear ? -.115 : .105, w = rear ? .802 : .739;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), slope = 4 * k * x ** 3 / w ** 4;
      positions.setZ(i, positions.getZ(i) + k * (x / w) ** 4);
      const nx = normals.getX(i) - slope * normals.getZ(i), ny = normals.getY(i), nz = normals.getZ(i);
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      normals.setXYZ(i, nx / length, ny / length, nz / length);
    }
    b.add(g, material);
  };
  for (const side of [-1, 1]) {
    const x = side * .520, z = -2.333;
    terminal(roundedPanel(.340, .112, .047, .023), seal, [x, .502, z]);
    terminal(roundedPanel(.310, .087, .034, .006), reflector, [x, .505, z - .006]);
    for (const dx of [-.078, .078]) {
      terminal(new THREE.SphereGeometry(1, 24, 16), trim, [x + dx, .505, z - .013], false, [.043, .034, .012]);
      terminal(new THREE.SphereGeometry(1, 24, 16), headlight, [x + dx, .505, z - .022], false, [.031, .026, .010]);
    }
    terminal(roundedPanel(.253, .010, .004, .005), headlight, [x, .533, z - .026]);
    terminal(roundedPanel(.026, .052, .011, .008), amber, [x + side * .135, .505, z - .024]);
    const rearZ = 2.336;
    terminal(roundedPanel(.446, .109, .040, .018), seal, [side * .536, .619, rearZ - .010], true);
    terminal(roundedPanel(.407, .071, .027, .010), tail, [side * .536, .622, rearZ + .010], true);
    terminal(roundedPanel(.340, .014, .006, .008), tail, [side * .536, .641, rearZ + .024], true);
    terminal(roundedPanel(.075, .016, .005, .008), headlight, [side * .424, .603, rearZ + .021], true);
    // Lower front air curtain and rear exhaust mouths have depth and a metal rim.
    terminal(roundedPanel(.157, .114, .035, .025), seal, [side * .635, .359, -2.338]);
    b.rod(metal, [side * .584, .307, 2.25], [side * .584, .307, 2.385], .045, .047, 20);
    b.rod(seal, [side * .584, .307, 2.386], [side * .584, .307, 2.389], .035, .035, 20);
  }
  terminal(roundedPanel(1.035, .131, .049, .020), seal, [0, .366, -2.335]);
  for (let i = 0; i < 3; i++) terminal(roundedPanel(.95, .007, .003, .008), trim,
    [0, .335 + i * .027, -2.351]);
  terminal(roundedPanel(.343, .068, .012, .008), trim, [0, .464, -2.35]);
  b.add(roundedPanel(.335, .079, .012, .008), trim, transform([0, .465, 2.346]));
  b.add(roundedPanel(.277, .050, .006, .008), metal, transform([0, .465, 2.357]));
  for (let i = 0; i < 5; i++) b.add(roundedPanel(.025, .019, .003, .003), trim,
    transform([-.087 + i * .043, .465, 2.369]));
  b.ellipsoid(metal, [0, deck(-2.18) + .006, -2.18], [.029, .008, .044]);

  doors.finish();
  b.finish(root, 'coupe');
  const wheels = [];
  for (const side of [-1, 1]) for (const axle of axles) {
    const pivot = new THREE.Group(); pivot.name = axle.front ? 'front steering upright' : 'rear upright';
    pivot.position.set(side * axle.track, axle.radius, axle.z); root.add(pivot);
    const spinning = wheel(axle.radius, axle.width, side, variant === 2 ? 5 : 7); pivot.add(spinning);
    const caliper = new Batches();
    caliper.ellipsoid(brake, [-side * .018, .10, .15], [.038, .068, .045]); caliper.finish(pivot, 'fixed caliper');
    wheels.push({pivot, wheel: spinning, front: axle.front, radius: axle.radius, side});
  }
  root.userData.wheels = wheels; root.userData.tail = tail;
  root.userData.glass = glass;
  root.userData.hardpoints = vehicleHardpoints.car;
  return root;
}

function shellWindows(b, rows, body, glass,
  gasket, windows,
  stripe, square = 2) {
  const point = loftPoint(rows, square), z0 = rows[0][0], z1 = rows[rows.length - 1][0];
  const zs = [z0, z1], angles = [-PI, PI, -2.05, -1.80, 1.80, 2.05];
  for (let i = 1; i < 70; i++) zs.push(mix(z0, z1, i / 70));
  for (const w of windows) { zs.push(w.z0, w.z1); angles.push(w.a0, w.a1); }
  zs.sort((a, c) => a - c); angles.sort((a, c) => a - c);
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < angles.length - 1; j++) {
    const za = zs[i], zb = zs[i + 1], aa = angles[j], ab = angles[j + 1];
    if (zb - za < .00001 || ab - aa < .00001) continue;
    const z = (za + zb) / 2, a = (aa + ab) / 2;
    const isGlass = windows.some(w => z > w.z0 && z < w.z1 && a > w.a0 && a < w.a1);
    const material = isGlass ? glass : (Math.abs(a) > 1.80 && Math.abs(a) < 2.05 ? stripe : body);
    b.add(surface((u, v) => point(mix(za, zb, u), mix(aa, ab, v)), 1,
      Math.max(2, Math.ceil((ab - aa) * 13)), false,
      (u, v) => outwardNormal(point, mix(za, zb, u), mix(aa, ab, v))), material);
  }
  for (const w of windows) {
    const panel = (u, v) => point(mix(w.z0, w.z1, u), mix(w.a0, w.a1, v));
    border(b, gasket, panel, .015, 20);
    // Each aperture has a visible return into the cabin, not a black patch on a solid hull.
    for (const angle of [w.a0, w.a1]) b.add(surface((u, v) => {
      const p = point(mix(w.z0, w.z1, u), angle);
      return [p[0] * (1 - .021 * v), p[1] - .013 * v, p[2]];
    }, 20, 1), gasket);
  }
  return point;
}

/** Original Luma 6 single-engine civilian helicopter with a continuous rounded cabin. */
export function createHelicopter() {
  const root = new THREE.Group(); root.name = 'Luma 6 coastal helicopter';
  const b = new Batches(), white = coatedPaint(0xe0e3d8, 'warm ceramic airframe');
  const blue = coatedPaint(0x3b7280, 'ocean blue livery'), glass = glazing();
  const black = finish(0x1f2e31, .75, .15, 'seals and vents');
  const metal = finish(0x9aa9a5, .34, .80, 'aircraft metal');
  const skid = finish(0x38464a, .57, .55, 'skid runners');
  const cabin = finish(0x283a3b, .89, 0, 'cabin lining');
  const seats = finish(0x9a9482, .94, 0, 'woven aircraft seats');
  const blade = finish(0x354347, .58, .40, 'composite rotor blades');
  const yellow = finish(0xcbb576, .43, .22, 'rotor tip markers');
  const red = lamp(0xcc5542, 'port navigation light', .65);
  const green = lamp(0x75b6a1, 'starboard navigation light', .65);
  const whiteLamp = lamp(0xf5edce, 'landing light', .65);
  const rows = [
    [-3.00, .035, .055, 1.30], [-2.88, .37, .32, 1.32], [-2.63, .66, .54, 1.40],
    [-2.26, .83, .73, 1.49], [-1.77, .95, .88, 1.55], [-1.13, 1.01, .96, 1.57],
    [-.43, 1.00, .96, 1.58], [.31, .92, .89, 1.59], [.87, .76, .73, 1.62],
    [1.31, .57, .54, 1.70], [1.69, .39, .34, 1.85], [1.93, .30, .25, 1.96]
  ];
  const windows = [
    {z0: -2.61, z1: -1.13, a0: -.99, a1: -.020},
    {z0: -2.61, z1: -1.13, a0: .020, a1: .99},
    {z0: -2.15, z1: -1.13, a0: -1.61, a1: -1.055},
    {z0: -2.15, z1: -1.13, a0: 1.055, a1: 1.61},
    {z0: -1.055, z1: .22, a0: -1.62, a1: -.67},
    {z0: -1.055, z1: .22, a0: .67, a1: 1.62},
    {z0: .30, z1: .91, a0: -1.66, a1: -.78},
    {z0: .30, z1: .91, a0: .78, a1: 1.66}
  ];
  const bodyPoint = shellWindows(b, rows, white, glass, black, windows, blue);
  // The taper is a separately measured continuation with an oval section, never a cone on a box.
  const boomRows = [[1.42, .39, .34, 1.88], [2.00, .29, .26, 1.97],
    [3.00, .225, .215, 2.02], [4.10, .166, .169, 2.08], [5.25, .114, .135, 2.14],
    [6.24, .073, .102, 2.21], [6.71, .052, .085, 2.24], [6.97, .016, .034, 2.25]];
  loft(b, boomRows, blue, 32, 72);
  for (const side of [-1, 1]) {
    const stripe = [];
    for (let i = 0; i <= 40; i++) {
      const z = mix(-2.66, 1.40, i / 40), p = bodyPoint(z, side * 1.78);
      stripe.push([p[0] * 1.003, p[1] + .010, z]);
    }
    b.tube(white, stripe, .009, 40);
    // Pilot and passenger doors are scribed against the curved outer skin.
    for (const [za, zb] of [[-2.19, -1.10], [-1.09, .26], [.26, 1.03]]) {
      const path = [];
      for (const [z, a] of [[za, .72], [za, 1.20], [za, 2.05], [za + .18, 2.22],
        [zb - .10, 2.22], [zb, 2.06], [zb, 1.12], [zb, .72]]) {
        const p = bodyPoint(z, side * a); path.push([p[0] * 1.003, p[1], p[2]]);
      }
      b.tube(black, path, .0032, 44);
    }
    for (const z of [-1.00, .35]) {
      const p = bodyPoint(z, side * 1.77);
      b.ellipsoid(metal, [p[0] + side * .020, p[1], z], [.014, .023, .080]);
    }
    // High skid gear: constant-y runner contact is exactly at y=0.
    const runner = new THREE.CurvePath();
    runner.add(new THREE.CubicBezierCurve3(new THREE.Vector3(side * 1.08, .39, -2.77),
      new THREE.Vector3(side * 1.08, .39, -2.56), new THREE.Vector3(side * 1.08, .060, -2.50),
      new THREE.Vector3(side * 1.08, .060, -2.10)));
    runner.add(new THREE.LineCurve3(new THREE.Vector3(side * 1.08, .060, -2.10),
      new THREE.Vector3(side * 1.08, .060, 1.38)));
    runner.add(new THREE.CubicBezierCurve3(new THREE.Vector3(side * 1.08, .060, 1.38),
      new THREE.Vector3(side * 1.08, .060, 1.53), new THREE.Vector3(side * 1.08, .10, 1.62),
      new THREE.Vector3(side * 1.08, .10, 1.72)));
    b.add(new THREE.TubeGeometry(runner, 72, .060, 12, false), skid);
    for (const z of [-1.10, .82]) {
      b.tube(skid, [[side * .44, .72, z], [side * .70, .58, z + .03],
        [side * 1.02, .17, z + .08], [side * 1.08, .095, z + .10]], .049, 24);
      b.rod(metal, [side * .52, .68, z], [side * .81, .52, z + .04], .034);
    }
    b.tube(skid, [[side * .89, .69, -1.4], [side * 1.20, .50, -1.4],
      [side * 1.20, .46, -.74], [side * .94, .60, -.74]], .027, 24);
    b.ellipsoid(side < 0 ? red : green, [side * .92, 1.63, .58], [.042, .029, .060]);
  }
  // Engine doghouse, intake lips and a dark exhaust bore above the tapered tail.
  loft(b, [[-.10, .24, .16, 2.43], [.12, .48, .28, 2.49], [.55, .53, .32, 2.47],
    [1.05, .40, .27, 2.41], [1.45, .21, .19, 2.30], [1.64, .09, .10, 2.22]], white, 32, 36);
  for (const side of [-1, 1]) {
    b.ellipsoid(black, [side * .355, 2.685, .28], [.175, .074, .285], [0, side * .14, 0]);
    for (let i = 0; i < 6; i++) b.rod(metal, [side * .32, 2.740, .11 + i * .055],
      [side * .433, 2.707, .12 + i * .055], .008, .008, 6);
  }
  b.rod(metal, [0, 2.55, 1.13], [0, 2.57, 1.64], .141, .125, 32);
  b.rod(black, [0, 2.57, 1.645], [0, 2.57, 1.650], .105, .105, 32);
  b.rod(metal, [0, 2.64, .03], [0, 3.18, .03], .054, .047, 20);
  b.ellipsoid(black, [0, 2.72, .03], [.22, .11, .22]);
  // Linkages stay with the hub; they are independent of the shell and rotor blade batch.
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU;
    b.rod(metal, [.16 * Math.cos(a), 2.84, .03 + .16 * Math.sin(a)],
      [.20 * Math.cos(a), 3.14, .03 + .20 * Math.sin(a)], .012);
  }
  // A swept vertical airfoil with rounded edges gives the tail actual thickness.
  const fin = new THREE.Shape();
  fin.moveTo(5.68, 2.14); fin.bezierCurveTo(5.94, 2.36, 6.13, 2.95, 6.35, 3.29);
  fin.quadraticCurveTo(6.44, 3.36, 6.59, 3.32); fin.lineTo(6.93, 2.14);
  fin.quadraticCurveTo(6.45, 1.93, 5.68, 2.14);
  const finG = new THREE.ExtrudeGeometry(fin, {depth: .070, bevelEnabled: true, bevelSize: .025,
    bevelThickness: .025, bevelSegments: 3, curveSegments: 24, steps: 1});
  finG.rotateY(-PI / 2); finG.translate(.035, 0, 0); b.add(finG, blue);
  for (const side of [-1, 1]) {
    airfoil(b, blue, {span: 1.40, chord: .68, tipChord: .40, y: 2.11, z: 4.88,
      thickness: .10, camber: 0, sweep: .16, dihedral: .015, side});
    b.ellipsoid(white, [side * 1.36, 2.12, 5.02], [.070, .033, .200]);
  }
  b.ellipsoid(whiteLamp, [0, .73, -2.26], [.18, .10, .11], [-.35, 0, 0]);
  b.ellipsoid(black, [0, .76, -2.21], [.22, .13, .14], [-.35, 0, 0]);
  b.ellipsoid(whiteLamp, [0, .701, -2.329], [.142, .067, .022], [-.35, 0, 0]);
  b.rod(black, [0, 2.55, -.78], [0, 2.91, -.91], .008, .003, 8);
  b.rod(black, [0, .67, .87], [0, .25, 1.11], .011, .004, 8);
  b.ellipsoid(cabin, [0, .68, -.71], [.82, .045, 1.39]);
  for (const x of [-.43, .43]) seat(b, seats, x, .78, -1.22, 1.18, cabin);
  for (const x of [-.55, 0, .55]) seat(b, seats, x, .78, .20, .91, cabin);
  b.ellipsoid(cabin, [0, 1.32, -2.15], [.72, .17, .23], [.15, 0, 0]);
  for (const x of [-.36, .36]) {
    b.ellipsoid(black, [x, 1.45, -2.13], [.21, .08, .06], [.30, 0, 0]);
    b.rod(black, [x, .90, -1.65], [x, 1.22, -1.80], .015);
  }
  b.finish(root, 'helicopter');

  const main = new THREE.Group(); main.name = 'main rotor'; main.position.set(0, 3.18, .03); root.add(main);
  const mainB = new Batches(); mainB.ellipsoid(metal, [0, 0, 0], [.25, .075, .25]);
  for (let i = 0; i < 3; i++) {
    const angle = i / 3 * TAU, bladeB = new Batches();
    // Measured planform and changing pitch, with a thin closed airfoil instead of a board.
    const rotorSurface = (u, v) => {
      const x = mix(.24, 5.10, u), a = v * TAU, t = (1 - Math.cos(a)) / 2;
      const chord = .245 + .035 * Math.sin(PI * u) - .048 * u ** 8;
      const thick = .018 * Math.sin(PI * t) * Math.sign(Math.sin(a));
      const pitch = .09 - .05 * u;
      return [x, -.075 * u ** 2 + (t - .5) * chord * pitch + thick,
        (t - .5) * chord + .16 * u ** 5];
    };
    const g = surface((u, v) => rotorSurface(u * .965, v), 42, 24, true); g.rotateY(angle); mainB.add(g, blade);
    const tip = surface((u, v) => rotorSurface(.965 + u * .035, v), 3, 24, true);
    tip.rotateY(angle); mainB.add(tip, yellow);
    bladeB.rod(metal, [.16, -.01, 0], [.52, -.006, .02], .022);
    for (const pieces of bladeB.buckets.values()) for (const g of pieces) g.rotateY(angle);
    for (const [m, pieces] of bladeB.buckets) for (const g of pieces) mainB.add(g, m);
  }
  mainB.finish(main, 'main rotor');
  const tail = new THREE.Group(); tail.name = 'tail rotor'; tail.position.set(-.16, 2.30, 6.46); root.add(tail);
  const tailB = new Batches();
  tailB.rod(metal, [-.10, 0, 0], [.08, 0, 0], .068, .055, 20);
  for (const sign of [-1, 1]) {
    tailB.add(surface((u, v) => {
      const a = v * TAU, t = (1 - Math.cos(a)) / 2, r = mix(.08, .87, u);
      return [-.025 + Math.sin(a) * .012, sign * r, (t - .5) * (.115 - .025 * u) + sign * .07 * u ** 3];
    }, 18, 20, sign < 0), blade);
    tailB.rod(yellow, [-.028, sign * .81, -.036], [-.028, sign * .85, -.036], .031, .029, 8);
  }
  tailB.finish(tail, 'tail rotor');
  root.userData.rotors = [{mesh: main, axis: 'y', rate: 1}, {mesh: tail, axis: 'x', rate: 4.3}];
  root.userData.hardpoints = vehicleHardpoints.helicopter;
  return root;
}

/** Original high-wing Gull 172: section-built fuselage, lifting surfaces and tricycle gear. */
export function createPlane() {
  const root = new THREE.Group(); root.name = 'Gull 172 high wing airplane';
  const b = new Batches(), white = coatedPaint(0xe5e5d8, 'ivory aluminum airframe');
  const blue = coatedPaint(0x527f8e, 'muted blue aircraft livery'), glass = glazing();
  const seal = finish(0x25363b, .71, .15, 'seals and apertures');
  const metal = finish(0x9ea9a4, .38, .78, 'brushed aircraft metal');
  const interior = finish(0x3a4544, .90, 0, 'cabin lining');
  const seats = finish(0x9b9481, .93, 0, 'woven seats');
  const tire = finish(0x283033, .93, 0, 'aircraft tire');
  const propFinish = finish(0x263638, .52, .45, 'propeller composite');
  const marker = finish(0xd8d1b5, .43, .22, 'propeller tip');
  const red = lamp(0xca554a, 'port light', .70), green = lamp(0x78ac9b, 'starboard light', .70);
  const light = lamp(0xf6edca, 'wing landing light', .65);
  // Fifth column is section exponent: round cowling, softened square cabin, oval tail.
  const rows = [
    [-3.72, .10, .11, 1.30, 2], [-3.55, .38, .35, 1.30, 2.1],
    [-3.20, .49, .43, 1.30, 2.5], [-2.65, .525, .46, 1.31, 2.8],
    [-2.14, .535, .49, 1.33, 3], [-1.72, .543, .68, 1.47, 3],
    [-1.15, .55, .76, 1.52, 3], [-.40, .55, .77, 1.53, 3],
    [.36, .526, .73, 1.53, 2.8], [.95, .452, .57, 1.54, 2.5],
    [1.62, .346, .405, 1.56, 2.2], [2.47, .239, .27, 1.59, 2],
    [3.35, .135, .174, 1.62, 2], [4.08, .045, .080, 1.65, 2], [4.15, .008, .023, 1.65, 2]
  ];
  const windows = [
    {z0: -2.09, z1: -1.16, a0: -.80, a1: -.021},
    {z0: -2.09, z1: -1.16, a0: .021, a1: .80},
    {z0: -1.78, z1: .26, a0: -1.49, a1: -.85},
    {z0: -1.78, z1: .26, a0: .85, a1: 1.49},
    {z0: .34, z1: .91, a0: -1.48, a1: -.92},
    {z0: .34, z1: .91, a0: .92, a1: 1.48}
  ];
  const point = shellWindows(b, rows, white, glass, seal, windows, blue, 3);
  for (const side of [-1, 1]) {
    airfoil(b, white, {span: 5.16, chord: 1.72, tipChord: 1.3034, y: 2.34, z: -.77,
      sweep: .19883, dihedral: .11361, thickness: .13, camber: .018, side, roundTip: false});
    // Blue tip skins follow the actual foil; their trailing edges remain thin.
    airfoil(b, blue, {span: .29, chord: 1.3034, tipChord: 1.280, y: 2.45361, z: -.57117,
      sweep: .01117, dihedral: .00639, thickness: .13, camber: .018, side});
    // Place the authored tip patch at the outboard station before merging.
    const tipPieces = b.buckets.get(blue);
    for (const g of tipPieces.slice(-2)) g.translate(side * 5.16, 0, 0);
    b.rod(metal, [side * .48, .94, -.20], [side * 3.38, 2.39, -.83], .032, .036, 12);
    b.rod(white, [side * .50, .96, -.20], [side * 3.33, 2.38, -.82], .045, .044, 12);
    b.ellipsoid(side < 0 ? red : green, [side * 5.505, 2.47, -.61], [.037, .033, .072]);
    b.ellipsoid(seal, [side * 2.42, 2.346, -1.388], [.245, .058, .044]);
    b.ellipsoid(light, [side * 2.42, 2.347, -1.421], [.204, .036, .016]);
    // Control-surface seams sampled onto the wing's top camber.
    const flap = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36, span = mix(.65, 5.17, t), c = mix(1.72, 1.28, span / 5.45);
      flap.push([side * span, 2.34 + span / 5.45 * .12 + .047,
        -.77 + .21 * span / 5.45 + c * .30]);
    }
    b.tube(seal, flap, .0028, 36);
    airfoil(b, white, {span: 1.88, chord: 1.04, tipChord: .63, y: 1.88, z: 3.38,
      sweep: .18, dihedral: .015, thickness: .09, camber: 0, side});
    const tailSeam = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20; tailSeam.push([side * mix(.18, 1.83, t), 1.895 + t * .015,
        3.38 + .18 * t + mix(1.04, .63, t) * .30]);
    }
    b.tube(seal, tailSeam, .0025, 20);
    // Door gap and latch derive from the skin so they follow its rounded corners.
    const door = [];
    for (const [z, a] of [[-1.80, .87], [-1.82, 1.55], [-1.70, 2.30],
      [-1.38, 2.42], [.17, 2.40], [.29, 2.18], [.29, 1.40], [.29, .88]]) {
      const p = point(z, side * a); door.push([p[0] + side * .002, p[1], z]);
    }
    b.tube(seal, door, .0030, 48);
    const handle = point(.11, side * 1.65);
    b.ellipsoid(metal, [handle[0] + side * .012, handle[1], .11], [.013, .022, .079]);
    for (const z of [-1.65, -.10]) {
      const p = point(z, side * 1.38);
      b.ellipsoid(white, [p[0] + side * .012, p[1], z], [.017, .042, .021]);
    }
    // Thin sprung main gear with its own actual wheel contact, followed by a boarding step.
    b.tube(white, [[side * .36, .96, -.22], [side * .61, .72, -.26],
      [side * .91, .42, -.37], [side * 1.10, .28, -.40]], .035, 24);
    b.rod(metal, [side * 1.05, .30, -.40], [side * 1.14, .28, -.40], .044, .044, 12);
    b.tube(metal, [[side * .54, .70, -.51], [side * .78, .54, -.51],
      [side * .78, .54, -.09], [side * .54, .67, -.09]], .021, 18);
    b.ellipsoid(seal, [side * .452, 1.37, -3.30], [.021, .103, .175]);
    b.ellipsoid(metal, [side * .468, 1.37, -3.30], [.013, .075, .143]);
    b.ellipsoid(seal, [side * .480, 1.37, -3.31], [.006, .057, .116]);
    // Cowling closure and fasteners sit a few millimetres off the actual common surface.
    const cowl = [];
    for (let i = 0; i <= 24; i++) {
      const a = side * mix(.42, 2.55, i / 24), p = point(-2.20, a); cowl.push([p[0] * 1.004, p[1], -2.20]);
    }
    b.tube(seal, cowl, .0023, 24);
  }
  // Swept vertical stabilizer: solid bevelled airfoil, dorsal blend and an articulated rudder line.
  const fin = new THREE.Shape();
  fin.moveTo(2.45, 1.71); fin.bezierCurveTo(2.82, 1.84, 3.12, 2.39, 3.36, 2.76);
  fin.quadraticCurveTo(3.42, 2.83, 3.52, 2.80); fin.lineTo(3.92, 2.74);
  fin.quadraticCurveTo(4.00, 2.72, 3.99, 2.58); fin.lineTo(4.11, 1.67);
  fin.quadraticCurveTo(3.33, 1.55, 2.45, 1.71);
  const finG = new THREE.ExtrudeGeometry(fin, {depth: .058, bevelEnabled: true, bevelSize: .021,
    bevelThickness: .021, bevelSegments: 3, curveSegments: 24, steps: 1});
  finG.rotateY(-PI / 2); finG.translate(.029, 0, 0); b.add(finG, blue);
  for (const side of [-1, 1]) b.tube(seal, [[side * .052, 1.73, 3.97],
    [side * .052, 2.18, 3.88], [side * .052, 2.70, 3.78]], .0027, 18);
  b.ellipsoid(red, [0, 2.826, 3.52], [.031, .025, .043]);
  b.ellipsoid(light, [0, 1.69, 4.15], [.037, .025, .035]);
  // Nose oleo and fork clear the rotating tire rather than passing through it.
  b.rod(metal, [0, 1.05, -2.70], [0, .40, -2.83], .041, .032, 14);
  for (const side of [-1, 1]) b.tube(metal, [[side * .072, .42, -2.83],
    [side * .102, .31, -2.83], [side * .102, .23, -2.83]], .017, 12);
  b.ellipsoid(seal, [0, .95, -3.17], [.19, .115, .185]);
  b.rod(metal, [.27, .92, -2.60], [.31, .75, -2.53], .027, .023, 12);
  b.rod(seal, [0, 2.28, -.07], [0, 2.71, .06], .009, .003, 8);
  b.rod(seal, [0, 1.40, 3.91], [0, 1.15, 4.03], .007, .003, 8);
  // The cabin stays visible through transparent panes, including the far-side light.
  b.ellipsoid(interior, [0, .85, -.50], [.47, .035, 1.27]);
  for (const x of [-.265, .265]) {
    seat(b, seats, x, .96, -.60, .87, interior); seat(b, seats, x, .96, .45, .83, interior);
    b.rod(seal, [x, 1.37, -1.51], [x, 1.44, -1.33], .014);
    b.tube(seal, [[x - .09, 1.44, -1.33], [x - .07, 1.40, -1.33],
      [x + .07, 1.40, -1.33], [x + .09, 1.44, -1.33]], .012, 12);
  }
  b.ellipsoid(interior, [0, 1.39, -1.64], [.48, .19, .145], [-.1, 0, 0]);
  for (let i = 0; i < 5; i++) b.ellipsoid(metal, [-.32 + i * .16, 1.47, -1.511], [.048, .048, .008]);
  b.finish(root, 'airplane');

  const wheels = [];
  for (const [x, z, radius, width] of [[-1.10, -.40, .28, .185], [1.10, -.40, .28, .185], [0, -2.83, .23, .135]]) {
    const pivot = new THREE.Group(); pivot.name = x === 0 ? 'nose steering fork' : 'main wheel upright';
    pivot.position.set(x, radius, z); root.add(pivot);
    const spinning = wheel(radius, width, x < 0 ? -1 : 1, 5); pivot.add(spinning);
    wheels.push({pivot, wheel: spinning, front: x === 0, radius, side: x < 0 ? -1 : 1});
  }
  // Propeller geometry is authored in its own local plane. Rotation is about local Z.
  const prop = new THREE.Group(); prop.name = 'two blade propeller'; prop.position.set(0, 1.30, -3.79); root.add(prop);
  const propB = new Batches();
  for (const side of [-1, 1]) {
    const bladeSurface = (u, v) => {
      const a = v * TAU, t = (1 - Math.cos(a)) / 2, r = mix(.11, 1.025, u);
      const chord = .185 * Math.sin(PI * (.15 + u * .73)) - .070 * u ** 5;
      const pitch = .48 - .32 * u;
      return [side * ((t - .5) * chord + .11 * u ** 2), side * r,
        (t - .5) * chord * pitch + .013 * Math.sin(a) * Math.sin(PI * t)];
    };
    propB.add(surface((u, v) => bladeSurface(u * .94, v), 32, 24, side > 0), propFinish);
    const tip = surface((u, v) => bladeSurface(.94 + .06 * u, v), 4, 24, side > 0);
    propB.add(tip, marker);
  }
  // Spinner has a rounded section and closes cleanly at the nose.
  loft(propB, [[-.38, .004, .004, 0], [-.34, .082, .082, 0], [-.24, .152, .152, 0],
    [-.10, .194, .194, 0], [.025, .202, .202, 0]], white, 36, 28);
  propB.finish(prop, 'propeller');
  root.userData.propeller = prop; root.userData.wheels = wheels;
  root.userData.hardpoints = vehicleHardpoints.plane;
  return root;
}

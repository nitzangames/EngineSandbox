import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FINISH, RISE, GAP, WALL, POLE, BEAM, moveNames, isWallPanel } from './layout.js';
import { paintWall } from './wallPaint.js';
import { cameraHit } from '../walking/course.js';
import { scenery } from './coast.js';
import { applyGrid, createStudioGrid, createFloor } from '../walking/floor.js';
import { practiceSky } from '../walking/sky.js';

function marking(title, color, small = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = small ? 'bold 142px Helvetica Neue,Arial' : 'italic 900 176px Helvetica Neue,Arial';
  ctx.fillText(title, 512, 139, 970);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
}

function buildDrone() {
  const drone = new THREE.Group(),
    rotors = [];
  const hull = new THREE.MeshStandardMaterial({ color: 0x112832, metalness: 0.27 });
  const light = new THREE.MeshStandardMaterial({ color: 0xf9330e, emissive: 0xff2605, emissiveIntensity: 3 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.24, 0.41, 2, 0.07), hull);
  drone.add(body);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.049, 0.05), light);
  eye.position.z = -0.21;
  drone.add(eye);
  const blade = new THREE.BoxGeometry(0.38, 0.012, 0.05);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.06), hull);
      arm.rotation.y = -x * z * 0.56;
      arm.position.set(x * 0.29, 0, z * 0.18);
      const rotor = new THREE.Mesh(blade, hull);
      rotor.position.set(x * 0.47, 0.086, z * 0.29);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 5, 20), hull);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.copy(rotor.position);
      drone.add(arm, rotor, ring);
      rotors.push(rotor);
    }
  return { drone, rotors };
}

export function createWorld(scene, route) {
  scene.background=new THREE.Color(0xdff2fc);
  scene.fog=new THREE.FogExp2(0xdff2fc,.018);
  const grid=createStudioGrid(),sky=practiceSky(),floor=createFloor(grid);
  floor.position.y=-.05;
  scene.add(sky,floor);
  const sun = new THREE.DirectionalLight(0xffebcd, 2.74);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 0.2, far: 82 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00016;
  sun.shadow.normalBias = 0.014;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xe8f8ff, 0xf8d9bf, 1.72));
  const batch = scenery(scene),
    { box } = batch;
  const paint = 0xff571b,
    white = 0xfff3de,
    teal = 0x185664,
    navy = 0x163540,
    platform = 0xb7cce0;
  const deckGeo = new THREE.BoxGeometry(1, 1, 1),
    slab = new THREE.InstancedMesh(deckGeo, applyGrid(new THREE.MeshStandardMaterial({roughness:1}),grid), route.surfaces.length);
  const matrix = new THREE.Matrix4(),
    tone = new THREE.Color();
  slab.castShadow = slab.receiveShadow = true;
  scene.add(slab);
  for (const [i, p] of route.surfaces.entries()) {
    const y = p.frontY,
      x = p.x,
      z = (p.front + p.back) / 2,
      d = p.front - p.back;
    const scaffold = p.x < -2 && !isWallPanel(p),
      beam = p.w < 0.69,
      side = p.w < 2 && !scaffold && !beam;
    const thickness = scaffold || beam ? 0.29 : y;
    matrix.makeScale(p.w, thickness, d).setPosition(x, y - thickness / 2, z);
    slab.setMatrixAt(i, matrix);
    slab.setColorAt(i, tone.setHex(beam ? 0xffb448 : scaffold ? 0x819494 : side ? teal : platform));
    if (beam || scaffold) {
      for (const dir of [-1, 1]) box(x + dir * (p.w / 2 - 0.025), y - 0.17, z, 0.051, 0.27, d, navy);
      if (scaffold) for (let s = p.back + 0.1; s < p.front; s += 0.33) box(x, y + 0.002, s, p.w, 0.004, 0.02, navy);
      continue;
    }
    if (side) {
      if (isWallPanel(p)) {
        paintWall(scene, p);
        box(x, y + .023, z, p.w + .08, .069, d + .1, white);
        continue;
      }
      for (const level of [0.3, 1.13]) box(x - p.w / 2 - 0.003, y - 3.6 + level, z, 0.007, 0.11, d, paint);
      for (let k = 0; k < 4; k++)
        box(x - p.w / 2 - 0.004, y - 2.11, p.front - 0.86 - k * 1.18, 0.009, 0.72, 0.11, white, 0, 0, -0.55);
      box(x, y + 0.023, z, p.w + 0.08, 0.069, d + 0.1, white);
      continue;
    }
    // Preserve lane edges and take-off markers on the bare practice blocks.
    for (const sign of [-1, 1]) {
      box(x + sign * (p.w / 2 - 0.1), y + 0.004, z, 0.2, 0.008, d, teal);
      box(x + sign * (p.w / 2 - 0.43), y + 0.005, z, 0.048, 0.009, d, white);
    }
  }
  function stencil(text, x, y, z, size, wall = false) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size * 0.25),
      marking(text, wall ? '#ffffff' : '#805e4d', true)
    );
    if (!wall) decal.rotation.x = -Math.PI * 0.5;
    decal.position.set(x, y, z);
    decal.receiveShadow = true;
    scene.add(decal);
  }
  const rings = [];
  const ringShape = new THREE.TorusGeometry(0.224, 0.043, 10, 36);
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffb920,
    emissive: 0xda6804,
    emissiveIntensity: 0.52,
    roughness: 0.28,
    metalness: 0.16
  });
  for (const [i, l] of route.legs.entries()) {
    const y = l.h,
      stripe = -l.mark,
      number = String(i + 1).padStart(2, '0');
    if (l.type !== FINISH) {
      // Cockpit cues and painted take-off lines share a single marker.
      box(0, y + 0.009, stripe, 3.55, 0.013, 0.155, paint);
      box(0, y + 0.008, stripe + 0.15, 3.55, 0.012, 0.038, white);
      for (const dir of [-1, 1]) {
        box(dir * 1.88, y + 0.011, stripe, 0.093, 0.014, 0.162, white);
        box(dir * 2.05, y + 0.011, stripe, 0.093, 0.014, 0.162, white);
        for (let s = l.start + 0.3; s < l.mark - 0.7; s += 1.42) box(dir * 1.37, y + 0.007, -s, 0.047, 0.009, 0.88, paint);
      }
      for (const dir of [-1, 1]) box(dir * 0.235, y + 0.012, stripe + 1.0, 0.57, 0.017, 0.117, paint, -dir * 0.54);
      stencil(number + '   ' + moveNames[l.type].toUpperCase(), -2.77, y + 0.018, stripe + 0.88, 2.36);
      if (l.type === RISE) {
        box(0, y + 2.41, -l.lip + 0.022, 4.38, 0.19, 0.009, paint);
        stencil('GRIP', 0, y + 1.8, -l.lip + 0.01, 1.7, true);
      }
      if ([WALL, BEAM, GAP, POLE].includes(l.type)) {
        for (const s of [l.lip, l.next]) box(0, y + 0.007, -s + (s === l.lip ? 0.055 : -0.055), 9.6, 0.011, 0.11, white);
        for (let k = 0; k < 8; k++) box(-3.78, y + 0.009, -l.lip + 0.28 + k * 0.29, 0.056, 0.011, 0.135, teal);
      }
      const ring = new THREE.Mesh(ringShape, gold);
      ring.position.set(l.tokenX, l.tokenY, -l.token);
      ring.castShadow = true;
      scene.add(ring);
      rings.push(ring);
    } else {
      for (let j = 0; j < 20; j++)
        for (let k = 0; k < 2; k++)
          box(-4.56 + j * 0.48, y + 0.014, -l.lip + k * 0.46, 0.48, 0.018, 0.46, (j + k) % 2 ? navy : white);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 1.18), marking('FINISH', '#fff9d9'));
      banner.position.set(0, y + 4, -l.lip + 0.11);
      scene.add(banner);
      box(0, y + 4, -l.lip, 10.1, 1.14, 0.2, paint);
      for (const dir of [-1, 1]) box(dir * 4.94, y + 2.23, -l.lip, 0.22, 4.55, 0.27, navy);
    }
  }
  // Thin crossbars fade when they pass between the lens and the actor.
  const obstacles = route.parts.map((p) => {
    const material = new THREE.MeshStandardMaterial({
      color: p.kind === 'post' ? navy : p.kind === 'pole' ? 0xff971a : paint,
      transparent: true
    });
    const obj = new THREE.Mesh(
      p.kind === 'pole'
        ? new THREE.CylinderGeometry(p.h / 2, p.h / 2, p.w, 24)
        : new RoundedBoxGeometry(p.w, p.h, p.d, 2, 0.012),
      material
    );
    if (p.kind === 'pole') obj.rotation.z = Math.PI * 0.5;
    obj.position.set(p.x, p.y + p.h / 2, p.z);
    obj.castShadow = obj.receiveShadow = true;
    scene.add(obj);
    return material;
  });
  batch.bake();
  const { drone, rotors } = buildDrone();
  scene.add(drone);
  const away = new THREE.Vector3();
  function update(w, a, time, camera, focus, dt) {
    const z = Math.round(w.z * 12) / 12 - 4;
    sun.target.position.set(0, 8, z);
    sun.position.set(-17, 31, z + 13);
    sky.position.copy(camera.position);
    floor.position.z=z;
    grid.userData.runner.set(w.x,w.groundY+w.y,w.z);
    const range = away.subVectors(camera.position, focus).length();
    away.normalize();
    for (let i = 0; i < obstacles.length; i++) {
      const p = route.parts[i],
        m = obstacles[i];
      const hides = cameraHit(p, focus.x, focus.y, focus.z, away.x, away.y, away.z) < range;
      m.opacity = THREE.MathUtils.damp(m.opacity, hides ? 0.075 : 1, hides ? 32 : 14, dt);
      if (m.opacity > 0.997) m.opacity = 1;
      m.depthWrite = m.opacity === 1;
    }
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      ring.visible = !(a.tokenMask & (1 << i));
      ring.rotation.y = 0.49 * Math.sin(time * 2.3 + i);
      ring.position.y = route.legs[i].tokenY + 0.07 * Math.sin(time * 2.5 + i);
    }
    drone.visible = a.chase;
    if (a.chase) {
      drone.position.set(
        w.x + 1.27 + 0.23 * Math.cos(time * 3),
        w.groundY + w.y + 1.82 + 0.12 * Math.sin(time * 4),
        -a.drone
      );
      drone.rotation.z = Math.cos(time * 2.5) * 0.18;
      for (const r of rotors) r.rotation.y = time * 31;
    }
  }
  return update;
}

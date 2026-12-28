import * as THREE from 'three';
import { wallLift, TRAVERSAL_VERSION } from '../walking/traversal.js';
import { wallCenter, wallGap, wallHeight, wallLine } from './layout.js';

// Keep both walls in shot during a transfer. Fade back to player tracking
// when steering out of the channel or following the outside scaffold.
export function frameWalls(focus, x, lip, yaw, aspect, lane) {
  const offset = lane ? wallCenter + focus.z - lane.z : x + wallCenter - focus.x;
  const s = (lane ? lane.x - focus.x : -focus.z) - lip;
  const weight = THREE.MathUtils.smoothstep(s, -10, -5)
    * (1 - THREE.MathUtils.smoothstep(s, wallGap + 1, wallGap + 5))
    * (1 - THREE.MathUtils.smoothstep(Math.abs(offset), 1.5, 2.35))
    * THREE.MathUtils.smoothstep(Math.cos(yaw - (lane?.yaw ?? 0)), .85, .998);
  const shift = offset * .8 * weight * Math.min(1, aspect / 1.15);
  if (lane) focus.z -= shift;
  else focus.x += shift;
  return weight;
}

// The same thin paint layer fits the solid practice blocks and rooftop slabs.
export function paintWall(parent, p, height = wallHeight) {
  const side = wallLine[p.panel].side, length = p.front - p.back;
  const base = p.frontY - height;
  function decal(w, h, x, y, z, angle) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 128);
    canvas.height = Math.ceil(h * 128);
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const paint = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false }));
    paint.position.set(x, y, z);
    paint.rotation.y = angle;
    paint.receiveShadow = true;
    parent.add(paint);
    ctx.scale(canvas.width / w, canvas.height / h);
    return ctx;
  }
  const sign = decal(p.w, 1.08, p.x, base + 1.58, p.front + .004, 0);
  sign.fillStyle = '#173f48';
  sign.fillRect(0, 0, p.w, 1.08);
  sign.fillStyle = '#ffc052';
  sign.fillRect(0, .96, p.w, .12);
  sign.fillStyle = '#fff8e8';
  sign.textAlign = 'center';
  sign.font = 'italic 900 0.48px Arial';
  sign.fillText('0' + (p.panel + 1), p.w / 2, .66);
  const ctx = decal(length, height, p.x - side * (p.w / 2 + .004), base + height / 2,
    (p.front + p.back) / 2, -side * Math.PI / 2);
  if (side > 0) {
    ctx.translate(length, 0);
    ctx.scale(-1, 1);
  }
  // A guide for the nominal line. The physical arc starts at the
  // runner's actual contact, which varies with the previous kick.
  const baseY = height - .45 - p.panel * .34;
  const rise = wallLift(.5, TRAVERSAL_VERSION);
  ctx.strokeStyle = '#ffc052';
  for (const offset of [0, .165]) {
    ctx.lineWidth = offset ? .035 : .126;
    ctx.beginPath();
    ctx.moveTo(0,baseY + offset);
    ctx.quadraticCurveTo(length*.5,baseY + offset - 2*rise, length,baseY + offset);
    ctx.stroke();
  }
  ctx.strokeStyle = '#fff8e8';
  ctx.lineWidth = .14;
  for (let x = .38; x < length - .45; x += .78) {
    ctx.beginPath();
    const y = baseY - wallLift((x+.19)/length, TRAVERSAL_VERSION);
    ctx.moveTo(x, y - 1.08);
    ctx.lineTo(x + .39, y - .68);
    ctx.lineTo(x, y - .28);
    ctx.stroke();
  }
}

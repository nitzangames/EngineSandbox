import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gardenBeds, gardenDecks, gardenStripe, gardenTrunks } from '../parkour/layout.js';
import { applyGrid } from './floor.js';

// Paint in deck coordinates. The gold centreline is the same station used by the cue.
function markings(width, length, index) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(192 * width);
  canvas.height = Math.round(192 * length);
  const g = canvas.getContext('2d');
  g.scale(192, 192);
  g.translate(width / 2, 0);
  g.fillStyle = '#125252';
  for (const side of [-1, 1]) {
    g.fillRect(side * (width / 2 - .1) - .032, .06, .064, length - .12);
    for (let z = .25; z < length; z += .25)
      g.fillRect(side * (width / 2 - .19) - .025, z, .05, .015);
  }
  if (index < 3) {
    g.fillStyle = '#16383c';
    g.fillRect(-width / 2, gardenStripe - .117, width, .234);
    g.fillStyle = '#ffb719';
    g.fillRect(-width / 2, gardenStripe - .081, width, .162);
    g.save();
    g.translate(0, .67);
    g.rotate(index === 0 ? .55 : index === 1 ? -.55 : 0);
    g.strokeStyle = '#064e50';
    g.lineWidth = .092;
    for (const y of [0, .23]) {
      g.beginPath();
      g.moveTo(-.26, y);
      g.lineTo(0, y - .21);
      g.lineTo(.26, y);
      g.stroke();
    }
    g.restore();
  } else if (index === 3) {
    g.strokeStyle = '#0d383f';
    g.lineWidth = .042;
    g.beginPath();
    g.arc(0, length / 2, .215, 0, Math.PI * 2);
    g.stroke();
    g.fillRect(-.042, length / 2 - .042, .084, .084);
  } else {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) {
      g.fillStyle = (i + j) % 2 ? '#105256' : '#ffffff';
      g.fillRect((i - 8) * width / 16, length - 2.65 + j * width / 16, width / 16, width / 16);
    }
    g.save();
    g.translate(0, length - 3);
    g.scale(.01, .01);
    g.font = 'italic 900 58px Helvetica';
    g.textAlign = 'center';
    g.fillText('FINISH', 0, 0);
    g.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false });
}

export function buildGardens(grid) {
  const group = new THREE.Group();
  const tile = applyGrid(new THREE.MeshStandardMaterial({color: 0xb8d6cb}), grid);
  const target = new THREE.MeshStandardMaterial({color: 0xffb01d});
  const rim = new THREE.MeshStandardMaterial({color: 0xe5e9d8});
  const teal = new THREE.MeshStandardMaterial({color: 0x047673});
  const shade = new THREE.MeshStandardMaterial({color: 0x103d46});
  function box(x, y, z, w, h, d, mat, r = 0) {
    const geo = r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d);
    const m = new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  for (let i = 0; i < gardenDecks.length; i++) {
    const p = gardenDecks[i], { x, w, frontY: h } = p;
    const z = (p.front + p.back) / 2, d = p.front - p.back;
    box(x,(h-.21)/2,z,w-.035,h-.21,d-.035,shade,.035);
    box(x,h-.48,z,w-.01,.42,d-.01,i === 3 ? target : teal,.02);
    box(x,h-.18,z,w,.12,d,rim,.016);
    box(x,h-.064,z,w,.128,d,i === 3 ? target : tile,.018);
    const paint = new THREE.Mesh(new THREE.PlaneGeometry(w,d), markings(w,d,i));
    paint.rotation.x = -Math.PI / 2;
    paint.position.set(x,h+.003,z);
    paint.receiveShadow = true;
    group.add(paint);
    if (i) {
      const label = document.createElement('canvas');
      label.width = 384; label.height = 256;
      const ctx = label.getContext('2d');
      ctx.fillStyle = '#fcfff5';
      ctx.font = 'italic 900 215px Helvetica';
      ctx.textAlign = 'center';
      ctx.fillText('0' + i, 192, 201);
      const map = new THREE.CanvasTexture(label);
      map.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(.99,.66),
        new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false }));
      plate.position.set(x,h-1.08,p.front);
      group.add(plate);
    }
  }

  // Batch the grove by geometry. Trees are grown once from the collision
  // trunks, with branches reaching out beneath overlapping blossom sprays.
  let seed = 435;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const transform = new THREE.Object3D(), tint = new THREE.Color();
  function batch(geo, capacity) {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({roughness: .92}), capacity);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return (x,y,z,w,h,d,color,tilt=0,yaw=0) => {
      transform.position.set(x,y,z);
      transform.rotation.set(0,yaw,tilt,'YXZ');
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count, transform.matrix);
      mesh.setColorAt(mesh.count++, tint.setHex(color));
    };
  }
  const wood = batch(new THREE.CylinderGeometry(.68,1,1,8), gardenBeds.length * 7);
  const crown = batch(new THREE.IcosahedronGeometry(1,1), gardenBeds.length * 130);
  const leaf = batch(new THREE.OctahedronGeometry(1), gardenBeds.length * 560);
  const blossoms = batch(new THREE.IcosahedronGeometry(1,0), gardenBeds.length * 430);
  for (let i = 0; i < gardenBeds.length; i++) {
    const b = gardenBeds[i], t = gardenTrunks[i];
    box(b.x,b.h*.5,b.z,b.w,b.h,b.d,rim,.055);
    box(b.x,b.h-.23,b.z,b.w+.012,.16,b.d+.012,teal,.012);
    box(b.x,b.h,b.z,b.w-.16,.035,b.d-.16,shade);
    for (let n = 0; n < 44; n++) {
      const x = b.x + (rand()-.5)*(b.w-.44), z = b.z + (rand()-.5)*(b.d-.45);
      const scale = .25 + rand() * .34;
      crown(x,b.h+.06,z,scale,scale*.84,scale*.92,rand()>.4 ? 0x197362 : 0x30946a);
      for (let k = 0; k < 6; k++) {
        const a = rand()*Math.PI*2, v = .28 + rand() * .33;
        leaf(x,b.h+v*.52,z,.073,v*.64,.045,k === 5 ? 0xfca665 : rand()>.5 ? 0x75ba59 : 0x35965e,rand()*1.8-.9,a);
      }
    }
    wood(t.x,t.y+t.h/2,t.z,t.w*.54,t.h,t.d*.54,0x573238);
    const pink = i % 3 !== 1;
    for (let j = 0; j < 6; j++) {
      const a = j*2.4 + i, tilt = .64 + .52*rand();
      const len = 1.05 + .93*rand(), reach = Math.sin(tilt)*len;
      const dx = Math.cos(a)*reach, dz = -Math.sin(a)*reach, dy = Math.cos(tilt)*len;
      const start = t.y+t.h*(.52+j*.075);
      wood(t.x+dx/2,start+dy/2,t.z+dz/2,.091,len,.091,0x613a39,-tilt,a);
      for (let k = 0; k < 14; k++) {
        const theta = k*2.4, r = Math.sqrt(k/14)*1.02;
        const size = .45+rand()*.52;
        const y = start+dy+.46*(1-r)+rand()*.38;
        const color = pink ? (k<4 ? 0xffb5b0 : rand()>.45 ? 0xf67887 : 0xdb5276)
          : (k<4 ? 0xa2ca68 : rand()>.45 ? 0x57ad71 : 0x228878);
        const x = t.x+dx+r*Math.cos(theta), z = t.z+dz+r*Math.sin(theta);
        crown(x,y,z,size*.83,size*(.48+.18*rand()),size*.78,color,.26*rand(),theta);
        // Break the silhouette at the outer tips with light-catching sprays.
        for (let n = 0; n < 5; n++) {
          const a = theta + rand()*3.6 - 1.8;
          const radius = size*(.65+rand()*.24), scale = size*(.14+.23*rand());
          const px = x+Math.cos(a)*radius, pz = z+Math.sin(a)*radius;
          const py = y+size*(rand()*.44-.21);
          const hue = pink ? (py>y ? 0xffb2b4 : 0xee7591) : (py>y ? 0x98ca63 : 0x4d9c65);
          blossoms(px,py,pz,scale,scale*.72,scale,hue,rand(),a);
          if (n < 3) leaf(px,py+scale*.66,pz,scale*.39,scale*.68,scale*.31,
            pink ? 0xffd6be : 0xccdb72,rand()*2-1,a);
        }
      }
    }
  }
  return group;
}

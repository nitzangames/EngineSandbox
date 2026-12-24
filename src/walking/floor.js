import { jumpDecks, jumpLineInset, mantleLineInset, tallPlatform, jumpHurdle, stairFlight } from './ground.js';
import { cameraHit, courseParts } from './course.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';

// One four-metre repeat. Draw the outer lines on both edges so they join
// at full width when the texture wraps.
const gridMetres = 4;
export function createStudioGrid() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const g = tile.getContext('2d');
  const cell = tile.width / gridMetres;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, tile.width, tile.height);
  g.fillStyle = '#edf4fb';
  for (let z = 0; z < gridMetres; z++) for (let x = z % 2; x < gridMetres; x += 2) {
    g.fillRect(x * cell, z * cell, cell, cell);
  }
  for (let i = 0; i <= gridMetres; i++) {
    const major = i === 0 || i === gridMetres;
    const width = major ? 3 : 2;
    g.fillStyle = major ? '#8dabc6' : '#b5ccdf';
    g.fillRect(i * cell - width / 2, 0, width, tile.height);
    g.fillRect(0, i * cell - width / 2, tile.width, width);
  }
  g.fillStyle = '#ffffff';
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    g.fillRect(i * cell - 4, j * cell - 1, 8, 2);
    g.fillRect(i * cell - 1, j * cell - 4, 2, 8);
  }
  const texture = new THREE.CanvasTexture(tile);
  texture.userData.runner = new THREE.Vector3();
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function applyGrid(material, grid, marks=[]) {
  // Project in world metres so recentering the floor, scaling a wall, or
  // instancing the timber boards cannot drag or stretch the markings.
  if(marks.length)material.defines={...material.defines,FLOOR_MARKS:marks.length};
  material.onBeforeCompile = shader => {
    // Markings and the grid share a single surface at every viewing distance.
    let uniforms='',paint='';
    marks.forEach(({map,x,z,w,d},i)=>{
      shader.uniforms['paint'+i]={value:map};
      shader.uniforms['rect'+i]={value:new THREE.Vector4(x,z,1/w,-1/d)};
      uniforms+=`uniform sampler2D paint${i}; uniform vec4 rect${i};\n`;
      paint+=`{
        vec2 offset = (metres - rect${i}.xy) * rect${i}.zw;
        vec4 painted = texture2D(paint${i}, offset + 0.5);
        if(max(abs(offset.x),abs(offset.y)) <= 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, painted.rgb, painted.a);
      }`;
    });
    shader.uniforms.studioGrid = { value: grid };
    shader.uniforms.runner = { value: grid.userData.runner };
    shader.vertexShader = 'varying vec3 gridPosition;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 gridVertex = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        gridVertex = instanceMatrix * gridVertex;
      #endif
      gridPosition = (modelMatrix * gridVertex).xyz;
    `);
    shader.fragmentShader = uniforms + 'varying vec3 gridPosition;\nuniform sampler2D studioGrid;\nuniform vec3 runner;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 face = abs(cross(dFdx(gridPosition), dFdy(gridPosition)));
        vec2 metres = face.y >= max(face.x, face.z) ? gridPosition.xz
          : (face.x > face.z ? gridPosition.zy : gridPosition.xy);
        vec3 gridColour = texture2D(studioGrid, metres / ${gridMetres.toFixed(1)}).rgb;
        #ifdef FLIGHT_GRID
          // Keep a sense of speed and scale once metre markings become subpixel.
          vec3 largeGrid = texture2D(studioGrid, metres / 64.0).rgb;
          gridColour = mix(gridColour, largeGrid, smoothstep(30.0, 100.0, cameraPosition.y));
        #endif
        diffuseColor.rgb *= gridColour;
        ${paint}
        vec3 gap = gridPosition - runner;
        float ao = exp(-dot(gap.xz, gap.xz) * 6.0 - abs(gap.y) * 3.8);
        diffuseColor.rgb *= 1.0 - .54 * ao;
      `);
  };
  return material;
}

export function createFloor(grid, marks) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400),
    applyGrid(new THREE.MeshStandardMaterial({ color: 0xa0b8d3, roughness: 1 }), grid, marks));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

// Build the full flight as one mesh. Each top and riser comes from the
// support recipe, including the wedge's two endpoint elevations.
function createGrades(grid) {
  const positions = [], colors = [], indices = [];
  const tint = new THREE.Color();
  function quad(a, b, c, d, color) {
    const start = positions.length / 3;
    tint.setHex(color);
    for (const point of [a, b, c, d]) {
      positions.push(...point);
      colors.push(tint.r, tint.g, tint.b);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  let previousHeight = 0;
  for (const p of stairFlight) {
    const l = p.x - p.w/2, r = p.x + p.w/2, f = p.front, b = p.back, yf = p.frontY, yb = p.backY;
    const top = (x1, x2, z1, z2, y1, y2, color) =>
      quad([x1,y1,z1], [x2,y1,z1], [x2,y2,z2], [x1,y2,z2], color);
    top(l, r, f, b, yf, yb, 0xbab9aa);
    quad([l,0,b], [l,0,f], [l,yf,f], [l,yb,b], 0x4a6059);
    quad([r,0,f], [r,0,b], [r,yb,b], [r,yf,f], 0x4a6059);
    if (yf > previousHeight) quad([l,previousHeight,f], [r,previousHeight,f], [r,yf,f], [l,yf,f], 0x77867c);
    if (p.kind === 'tread') {
      top(l + 0.07, r - 0.07, f - 0.035, f - 0.060, yf + 0.001, yf + 0.001, 0x58635a);
    } else {
      for (const edge of [l + 0.07, r - 0.10]) top(edge, edge + 0.03, f, b, yf + 0.001, yb + 0.001, 0x68756b);
    }
    previousHeight = yb;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, applyGrid(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), grid));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function createPlatform(surface, wood, steel, grid) {
  const { x, w, front, back, frontY: height } = surface;
  const depth = front - back, cap = 0.085, rim = 0.045;
  const group = new THREE.Group();
  group.position.set(x, 0, (front + back) / 2);
  const panel = document.createElement('canvas');
  panel.width = 1024; panel.height = 384;
  const g = panel.getContext('2d');
  g.fillStyle = '#2e5985';
  g.fillRect(0, 0, panel.width, panel.height);
  for (let i = 0; i < 4; i++) {
    const left = i * 256;
    g.fillStyle = '#173854';
    g.fillRect(left, 0, 3, panel.height);
    g.fillStyle = '#92a29a';
    for (const u of [left + 12, left + 244]) for (const v of [18, 366]) {
      g.beginPath(); g.arc(u, v, 2.4, 0, Math.PI * 2); g.fill();
    }
  }
  g.fillStyle = '#e7dbb9';
  g.font = 'bold 36px sans-serif';
  g.fillText(height.toFixed(2) + ' m', 278, 65);
  const skin = new THREE.CanvasTexture(panel);
  skin.colorSpace = THREE.SRGBColorSpace;
  skin.anisotropy = 4;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w - 0.014, height - cap - rim, depth - 0.014),
    applyGrid(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.85 }), grid));
  body.position.y = (height - cap - rim) / 2;
  const lip = new THREE.Mesh(new RoundedBoxGeometry(w, rim, depth, 2, 0.006), steel);
  lip.position.y = height - cap - rim / 2;
  const count = Math.ceil(depth / 0.25), pitch = depth / count;
  const boards = new THREE.InstancedMesh(new RoundedBoxGeometry(w, cap, pitch - 0.003, 2, 0.004), applyGrid(wood.clone(), grid), count);
  const transform = new THREE.Matrix4(), shade = new THREE.Color();
  for (let i = 0; i < count; i++) {
    boards.setMatrixAt(i, transform.makeTranslation(0, height - cap / 2, -depth / 2 + (i + 0.5) * pitch));
    boards.setColorAt(i, shade.setScalar(0.87 + 0.08 * Math.sin(i * 2.4)));
  }
  for (const mesh of [body, lip, boards]) {
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// A timber training beam on painted steel feet. The fillets stay inside the
// authored dimensions so its visible underside is also its clearance plane.
export function createCourse(grid) {
  const group = new THREE.Group();
  group.add(createGrades(grid));
  const h = jumpHurdle, center = (h.front + h.back) / 2;
  const block = new THREE.Mesh(new RoundedBoxGeometry(h.w, h.frontY, h.front - h.back, 3, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x2d657a, roughness: 0.86 }));
  block.position.set(h.x, h.frontY / 2, center);
  block.castShadow = block.receiveShadow = true;
  group.add(block);
  const tape = new THREE.MeshStandardMaterial({ color: 0xeae7c9, roughness: 0.85 });
  const band = new RoundedBoxGeometry(0.11, h.frontY + 0.002, h.front - h.back + 0.002, 3, 0.025);
  const mark = new THREE.PlaneGeometry(h.w - 0.15, 0.06);
  const paint = new THREE.MeshStandardMaterial({ color: 0x517b84, roughness: 1 });
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(band, tape);
    stripe.position.set(h.x + side * (h.w / 2 - 0.24), h.frontY / 2, center);
    const line = new THREE.Mesh(mark, paint);
    line.rotation.x = -Math.PI / 2;
    line.position.set(h.x, 0.002, center + side * h.runMark);
    line.receiveShadow = true;
    group.add(stripe, line);
  }
  const timber = document.createElement('canvas');
  timber.width = 1024; timber.height = 96;
  const g = timber.getContext('2d');
  g.fillStyle = '#bb8c5e';
  g.fillRect(0, 0, timber.width, timber.height);
  for (let row = 0; row < 98; row += 1.3) {
    g.strokeStyle = 'rgba(80,47,23,' + (0.065 + 0.04 * Math.sin(row * 2.1)) + ')';
    g.beginPath();
    for (let x = 0; x <= 1024; x += 8) {
      const y = row + Math.sin(x / 156 + row / 14) * 1.4 + Math.sin(x / 51 + row / 9) * 0.4;
      if (!x) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  const grain = new THREE.CanvasTexture(timber);
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 4;
  const wood = new THREE.MeshStandardMaterial({ map: grain, roughness: 0.82 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x405650, metalness: 0.32, roughness: 0.57 });
  const takeoffPaint = new THREE.MeshStandardMaterial({ color: 0xffdc74, roughness: 0.94 });
  const approach = new THREE.Mesh(new THREE.PlaneGeometry(tallPlatform.w - 0.24, 0.12), takeoffPaint);
  approach.rotation.x = -Math.PI / 2;
  approach.position.set(tallPlatform.x, 0.003, tallPlatform.front + mantleLineInset);
  approach.receiveShadow = true;
  group.add(approach);
  for (const deck of jumpDecks) {
    group.add(createPlatform(deck, wood, steel, grid));
    if (deck === jumpDecks[jumpDecks.length - 1]) continue;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(deck.w - 0.24, 0.12), takeoffPaint);
    line.rotation.x = -Math.PI / 2;
    line.position.set(deck.x, deck.backY + 0.002, deck.back + jumpLineInset);
    line.receiveShadow = true;
    group.add(line);
  }
  const rail = new THREE.MeshStandardMaterial({ color: 0xba6a32, roughness: 0.66 });
  const hardware = new THREE.MeshStandardMaterial({ color: 0x76817c, metalness: 0.65, roughness: 0.44 });
  const bolt = new THREE.CylinderGeometry(0.023, 0.023, 0.012, 6);
  const surfaces = courseParts.map(part => {
    const material = (part.kind === 'bar' ? wood : part.kind === 'rail' ? rail : steel).clone();
    material.transparent = true;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(part.w, part.h, part.d, 2, 0.008), material);
    mesh.position.set(part.x, part.y + part.h / 2, part.z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const caps = [];
    if (part.kind === 'base') {
      for (const side of [-1,1]) for (const end of [-1,1]) {
        const cap = new THREE.Mesh(bolt, hardware);
        cap.position.set(part.x + side * (part.w / 2 - 0.04), part.h + 0.005, part.z + end * (part.d / 2 - 0.055));
        group.add(cap);
        caps.push(cap);
      }
    }
    return { part, material, caps };
  });
  function updateView(focus, eye, distance, dt) {
    for (const { part, material, caps } of surfaces) {
      const hit = cameraHit(part, focus.x, focus.y, focus.z, eye.x, eye.y, eye.z);
      const obscures = hit < distance;
      const opacity = THREE.MathUtils.damp(material.opacity, obscures ? 0.10 : 1, 16, dt);
      material.opacity = opacity > 0.995 ? 1 : opacity;
      material.depthWrite = material.opacity === 1;
      for (const cap of caps) cap.visible = material.opacity > 0.5;
    }
  }
  return { group, updateView };
}

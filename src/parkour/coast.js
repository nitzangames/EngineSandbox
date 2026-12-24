import * as THREE from 'three';

// All opaque scenery is instanced by primitive. Uniform colour is per instance,
// so the shutters, boats and the full waterfront need only a few draws.
export function scenery(scene) {
  const boxes = [],
    round = [],
    leaves = [];
  const paints = [],
    metals = [],
    greens = [];
  const obj = new THREE.Object3D();
  function put(
    list,
    colors,
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    turn = 0,
    roll = 0,
    pitch = 0
  ) {
    obj.position.set(x, y, z);
    obj.rotation.set(pitch, turn, roll, 'YXZ');
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    list.push(obj.matrix.clone());
    colors.push(color);
  }
  function box(
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    turn = 0,
    roll = 0,
    pitch = 0
  ) {
    put(boxes, paints, x, y, z, w, h, d, color, turn, roll, pitch);
  }
  function tube(
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    turn = 0,
    roll = 0,
    pitch = 0
  ) {
    put(round, metals, x, y, z, w, h, d, color, turn, roll, pitch);
  }
  function crown(
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    turn = 0,
    roll = 0,
    pitch = 0
  ) {
    put(leaves, greens, x, y, z, w, h, d, color, turn, roll, pitch);
  }
  function bake() {
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const tint = new THREE.Color();
    function batch(geo, ms, cs) {
      const mesh = new THREE.InstancedMesh(geo, paint, ms.length);
      for (let i = 0; i < ms.length; i++) {
        mesh.setMatrixAt(i, ms[i]);
        mesh.setColorAt(i, tint.setHex(cs[i]));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
    batch(new THREE.BoxGeometry(1, 1, 1), boxes, paints);
    batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), round, metals);
    batch(new THREE.IcosahedronGeometry(0.5, 0), leaves, greens);
  }
  return { box, tube, crown, bake };
}

export function coastline(scene, batch) {
  const { box, tube, crown } = batch;
  let seed = 214;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const map = (a, b) => a + (b - a) * rand();
  const choice = (a) => a[Math.floor(rand() * a.length)];
  const wall = [0xffdfb5, 0xe8ddd1, 0xe9af83, 0xf5e1bd, 0xe8cfb9, 0xeeede1, 0xf7c58a, 0xbdd8cb];
  const accent = [0x316a78, 0x59796b, 0x973f27, 0x32616c, 0x345478];
  const coral = 0xbf5833,
    navy = 0x254555,
    white = 0xffefd8,
    iron = 0x435760,
    sandstone = 0xc9b09c;
  const time = { value: 0 };
  const vertexShader = `
    varying vec3 vP;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      vP=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`;
  const noise = `
    float hash(vec2 p) {
      vec3 t=fract(p.xyx*vec3(.1031,.103,.0973));
      t+=dot(t,t.yzx+33.33);
      return fract((t.x+t.y)*t.z);
    }
    float noise(vec2 p) {
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float fbm(vec2 p){
      float a=0.,s=.56;
      for(int i=0;i<5;i++){
        a+=s*noise(p);p=mat2(1.7,1.09,-1.09,1.7)*p+vec2(33.,71.);s*=.48;
      }
      return a;
    }
  `;
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader,
    fragmentShader: `
    varying vec3 vP;
    ${noise}
    void main() {
      vec3 d=normalize(vP-cameraPosition), sun=normalize(vec3(-.72,.38,-.47));
      float h=max(d.y,0.);
      vec3 col=mix(vec3(1.38,1.08,.83),vec3(.095,.47,.92),smoothstep(.0,.49,pow(h,.64)));
      float light=max(dot(d,sun),0.);
      col+=vec3(1.,.74,.42)*(.3*pow(light,9.)+1.4*pow(light,135.)+7.*smoothstep(.9997,.99996,light));
      vec2 uv=d.xz/(h+.023)*1.12;
      float f=fbm(uv*vec2(.72,1.7));
      float cloud=smoothstep(.48,.69,f)*smoothstep(.015,.18,h);
      col=mix(col,vec3(1.42,1.23,1.12)+pow(light,4.)*.4,cloud*.83);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), skyMaterial);
  dome.renderOrder = -100;
  scene.add(dome);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.ShaderMaterial({
      uniforms: { time },
      vertexShader,
      fragmentShader: `
    uniform float time;
    varying vec3 vP;
    ${noise}
    void main() {
      vec3 d=normalize(cameraPosition-vP);
      vec2 p=vP.xz;
      float f=fbm(p*vec2(.054,.105)+time*.034);
      float wave=fbm(p*vec2(1.4,4.)+vec2(time*.31,-time*.65)+f*4.);
      float sun=pow(max(0.,dot(normalize(d.xz),vec2(.83,.556))),14.);
      float reflection=pow(1.-d.y,3.);
      vec3 col=mix(vec3(.007,.16,.23),vec3(.017,.52,.58),f*.88+wave*.25);
      col+=vec3(.7,.63,.59)*reflection*(.23+sun*.42);
      col+=vec3(2.2,1.55,.79)*smoothstep(.69,.85,wave)*(.12+sun*1.52);
      col=mix(col,vec3(1.22,1.,.84),smoothstep(47.,235.,length(cameraPosition-vP)));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.12, -55);
  scene.add(sea);
  // Headlands frame a harbour mouth. Jitter each radial ring independently
  // so the two ridgelines still separate at roof height.
  for (let k = 0; k < 3; k++) {
    const ridge = new THREE.PlaneGeometry(1, 1, 176, 16),
      pos = ridge.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5,
        v = pos.getY(i) + 0.5;
      const a = u * Math.PI * 2,
        radius = 85 + 47 * k + v * 32 + Math.sin(9 * a + k) * 5;
      const silhouette =
        0.46 +
        0.19 * Math.sin(3 * a + k * 4) +
        0.15 * Math.cos(8 * a) +
        0.06 * Math.sin(31 * a + k) +
        0.045 * Math.sin(77 * a);
      const y = (13 + 10 * k) * silhouette * Math.sin(v * Math.PI) + map(-1.4, 1.4) - 1.9;
      pos.setXYZ(i, Math.cos(a) * radius, y, Math.sin(a) * radius - 58);
    }
    ridge.computeVertexNormals();
    const hill = new THREE.Mesh(
      ridge,
      new THREE.MeshStandardMaterial({ color: [0x78897a, 0x8b928d, 0x7e8e99][k], flatShading: true, side: THREE.DoubleSide })
    );
    scene.add(hill);
  }
  function house(x, z, w, h, d, detail) {
    const color = choice(wall),
      trim = choice(accent),
      roof = choice([0xa83f26, 0xbb5833, 0xcb693a, 0xb04b2a]);
    box(x, h / 2, z, w, h, d, color);
    box(x, h - 0.14, z, w + 0.29, 0.27, d + 0.26, white);
    if (rand() < 0.55) {
      for (const sign of [-1, 1])
        box(x + sign * w * 0.25, h + w * 0.085, z, w * 0.56, 0.19, d + 0.57, roof, 0, -sign * 0.33);
      box(x, h + w * 0.17, z, 0.18, 0.15, d + 0.54, roof);
    } else {
      box(x, h + 0.07, z, w, 0.12, d, sandstone);
      for (const dir of [-1, 1]) box(x + dir * (w * 0.5 - 0.1), h + 0.23, z, 0.2, 0.46, d, color);
      if (detail) {
        tube(x - 0.4, h + 1.08, z + 1, 1.32, 2.12, 1.32, white);
        for (const y of [0.15, 0.52, 1.88, 2.11]) tube(x - 0.4, h + y, z + 1, 1.37, 0.046, 1.37, iron);
        box(x + w * 0.3, h + 0.55, z - 1, 1.25, 1.1, 1.74, trim);
        tube(x - 0.2, h + 2.1, z - 2, 0.052, 4.3, 0.052, iron);
        for (let k = 0; k < 4; k++) box(x - 0.2, h + 3.4 + k * 0.18, z - 2, 0.75, 0.028, 0.025, iron, 0.24);
      }
    }
    box(x + w * 0.24, h + 0.72, z - d * 0.3, 0.56, 1.55, 0.6, color);
    box(x + w * 0.24, h + 1.53, z - d * 0.3, 0.72, 0.14, 0.72, roof);
    if (!detail) return;
    const floors = Math.floor(h / 3);
    for (let f = 0; f < floors; f++) {
      const y = h - 1.72 - f * 3;
      for (let j = 0; j < Math.floor(d / 2.14); j++) {
        const wz = z - d / 2 + 1.15 + j * 2.14,
          face = x - w / 2;
        box(face - 0.025, y, wz, 0.07, 1.63, 1.09, white);
        box(face - 0.07, y, wz, 0.08, 1.47, 0.95, rand() > 0.3 ? navy : 0x60898d);
        box(face - 0.119, y, wz, 0.05, 1.48, 0.047, white);
        for (const dir of [-1, 1]) box(face - 0.078, y, wz + dir * 0.74, 0.1, 1.51, 0.41, trim);
        box(face - 0.13, y - 0.82, wz, 0.35, 0.13, 1.27, white);
        if (j % 2 === 0 && f < 3) {
          box(face - 0.48, y - 0.96, wz, 1.01, 0.15, 1.9, white);
          for (let i = -3; i <= 3; i++) box(face - 0.93, y - 0.39, wz + i * 0.29, 0.036, 1, 0.036, iron);
          box(face - 0.94, y + 0.1, wz, 0.065, 0.064, 1.88, iron);
          for (const sign of [-1, 1]) box(face - 0.46, y + 0.1, wz + sign * 0.91, 0.98, 0.064, 0.055, iron);
          if (rand() < 0.67) {
            box(face - 0.72, y + 0.16, wz, 0.36, 0.21, 0.92, coral);
            for (let o = 0; o < 3; o++)
              crown(face - 0.74, y + 0.32, wz + (o - 1) * 0.28, 0.36, 0.31, 0.48, choice([0x628443, 0x477243, 0xc54766]));
          }
        }
      }
      for (let j = 0; j < Math.floor(w / 2.3); j++) {
        const wx = x - w / 2 + 1.2 + j * 2.3;
        box(wx, y, z + d / 2 + 0.043, 1.11, 1.6, 0.1, white);
        box(wx, y, z + d / 2 + 0.1, 0.94, 1.48, 0.08, navy);
        for (let k = -2; k <= 2; k++)
          box(wx + k * 0.29, y + 0.79, z + d / 2 + 0.31, 0.286, 0.06, 0.74, k % 2 ? trim : white, 0, 0, 0.28);
      }
    }
  }
  box(12, -0.19, -54, 40, 0.56, 192, 0x957d69);
  box(6, 0.15, -54, 4.8, 0.15, 192, 0x777671);
  for (let z = 24; z > -144; ) {
    const d = map(6.2, 11),
      w = map(5.6, 9.4);
    house(10.8 + w / 2 + map(0, 3), z - d / 2, w, map(6.8, 17), d, true);
    z -= d + map(0.55, 2.9);
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 18; j++) house(27 + 13 * i, -151 + j * 11, 9, map(10, 23), 9, false);
  for (let j = 0; j < 7; j++) house(-10 + j * 7, -139 - map(0, 6), 6.4, map(6, 16), 8, true);
  // Quay, bollards, moored boats and sailing masts.
  box(-6.3, 0.45, -55, 3.2, 1.12, 178, sandstone);
  for (let j = 0; j < 30; j++) tube(-7.6, 1.26, 24 - j * 5.5, 0.23, 0.51, 0.23, iron);
  for (let i = 0; i < 6; i++) {
    const z = 10 - i * 24;
    box(-17, 0.33, z, 19, 0.4, 1.65, 0x906548);
    for (let j = 0; j < 6; j++) tube(-9 - j * 3, 0.32, z + 0.67, 0.22, 1.96, 0.22, 0x594435);
    for (let j = 0; j < 3; j++) {
      const bx = -11.4 - 5.1 * j,
        bz = z - 6;
      box(bx, 0.22, bz, 2.95, 0.74, 7.9, white);
      box(bx, 0.07, bz, 3, 0.14, 7.95, choice(accent));
      box(bx, 0.75, bz, 2.3, 0.65, 3.8, white);
      box(bx, 0.85, bz, 2.34, 0.28, 3.5, navy);
      const h = map(8, 15);
      tube(bx, h * 0.5, bz, 0.082, h, 0.082, iron);
      box(bx, h * 0.73, bz, 2, 0.055, 0.05, white);
      box(bx, h - 0.45, bz - 0.4, 0.045, 0.46, 0.84, j === 1 ? coral : 0x05649b);
      for (const dir of [-1, 1]) tube(bx, h * 0.49, bz + dir * 1.76, 0.025, h, 0.025, 0xd7d8cf, 0, 0, -dir * 0.27);
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = map(-92, -35),
      z = map(-142, 14);
    box(x, 0.13, z, 2.1, 0.59, 6.4, white);
    tube(x, 4.6, z, 0.075, 9.5, 0.075, white);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x, 1, z, x, 9, z, x + 1.8, 1.4, z + 3.7], 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: i % 5 ? white : 0xe88150, side: THREE.DoubleSide })));
  }
  // A folded frond has a curved rib and tapered leaflets. Use a single
  // indexed canopy for all palms and vary the crown span and sun exposure.
  const canopy = [],
    colors = [],
    indices = [];
  const tint = new THREE.Color();
  for (let j = 0; j < 22; j++) {
    const z = 18 - j * 7.2,
      x = j % 3 ? 8.9 : -7.1,
      h = map(6.2, 10.6);
    tube(x, h * 0.5, z, 0.24, h, 0.24, 0x815e42);
    for (let b = 0; b < 6; b++) tube(x, h - b * 0.135, z, 0.26, 0.053, 0.26, 0x69482f);
    crown(x, h, z, 0.72, 0.91, 0.67, 0x455a2c);
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4 + j,
        r = map(2.2, 3.09) * (k > 9 ? 0.76 : 1);
      const dx = Math.cos(a),
        dz = Math.sin(a),
        rise = map(0.77, 1.24) + k * 0.12;
      const fall = map(1.68, 2.26),
        arc = map(-0.34, 0.34);
      tint.setHex(choice([0x487348, 0x7b9539, 0x376849, 0x6b8b46])).multiplyScalar(0.78 + k * 0.038);
      function point(t, side, span) {
        const u = r * t + span * 0.54,
          v = arc * t * t + span * side;
        canopy.push(x + dx * u - dz * v, h + rise * t - fall * t * t - span * 0.52, z + dz * u + dx * v);
        const shade = 0.74 + 0.38 * t + side * 0.072;
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      }
      for (let m = 0; m < 12; m++)
        for (const side of [-1, 1]) {
          const n = canopy.length / 3,
            t = m / 12;
          const width = 0.07 + 0.34 * Math.sin(Math.PI * (t + 0.05)) ** 0.78;
          const split = rand() > 0.7 ? 0.035 : 0.009;
          point(t, 0, 0);
          point(t + 1 / 12, 0, 0);
          point(t, side, width);
          point(t + 1 / 12 - split, side, width * map(0.77, 1.14));
          indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
        }
    }
  }
  const fronds = new THREE.BufferGeometry();
  fronds.setAttribute('position', new THREE.Float32BufferAttribute(canopy, 3));
  fronds.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fronds.setIndex(indices);
  fronds.computeVertexNormals();
  const trees = new THREE.Mesh(fronds, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true }));
  trees.castShadow = trees.receiveShadow = true;
  scene.add(trees);
  // The beacon is visible from the entire final straight.
  tube(-4, 1, -140, 19, 2.55, 19, sandstone);
  tube(-4, 11, -140, 4.65, 19, 4.65, white);
  for (let j = 0; j < 3; j++) tube(-4, 6 + j * 5.8, -140, 4.71, 2.2, 4.71, coral);
  tube(-4, 20.6, -140, 6.1, 0.46, 6.1, navy);
  tube(-4, 22, -140, 3.3, 2.74, 3.3, 0xf8b845);
  for (let i = 0; i < 10; i++)
    tube(-4 + 1.7 * Math.cos(i * 0.628), 22, -140 + 1.7 * Math.sin(i * 0.628), 0.12, 2.76, 0.12, navy);
  tube(-4, 23.46, -140, 4.44, 0.31, 4.44, coral);
  tube(-4, 24.5, -140, 0.086, 2.5, 0.086, navy);
  return (t, wz) => {
    time.value = t;
    dome.position.z = wz;
  };
}

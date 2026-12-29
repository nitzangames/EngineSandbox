import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canyonBase, canyonRim, canyonWalls, yardX, yardLane, yardHeight, yardGaps, yardLip,
  lazyLine, yardExit, yardPalms, yardGantry, yardSurfaces, yardRails, yardPlaza } from '../parkour/layout.js';
import { paintWall } from '../parkour/wallPaint.js';
import { applyGrid } from './floor.js';
import { isBeam } from './ground.js';

// A warm stone cut with a cooler, high-contrast line for feet and hands.
// Assemble the static architecture once, in batches by finish.
export function buildYard(grid) {
  const group = new THREE.Group();
  const batches = new Map();
  const finish = (color) => new THREE.MeshStandardMaterial({ color, roughness: .83 });
  const paint = finish(0xffae25), white = finish(0xfff3d5), ink = finish(0x183c46);
  const tile = applyGrid(finish(0xe0d5b9), grid), blue = applyGrid(finish(0x287174), grid);
  const coral = applyGrid(finish(0xbc5133), grid), gold = applyGrid(finish(0xf4a02b), grid);
  const face = applyGrid(finish(0x527979), grid);
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  // World-space bedding crosses the seams between strata. Change the
  // scale and phase with elevation so adjacent tiers do not repeat.
  stone.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rock;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrock = position;');
    shader.fragmentShader = 'varying vec3 rock;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float u = dot(rock.xz, vec2(.34,.57));
      float h = rock.y + .21*sin(u) + .038*sin(2.7*u+rock.y*.53);
      float strata = sin(h*5.1+.65*sin(h*4.12)) + .54*sin(h*21.1+u*.41);
      float cut = smoothstep(.84,1.,sin(h*3.13+.7*sin(u*.63)));
      diffuseColor.rgb *= 1.0 + .066*strata - .095*cut;
    `);
  };
  function batch(g, mat) {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g.index ? g.toNonIndexed() : g);
  }
  function box(mat, x, y, z, w, h, d, r = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    batch(g.translate(x, y, z), mat);
  }
  function lettering(text, x, y, z, width, height, flat = true) {
    const c = document.createElement('canvas');
    c.width = 768; c.height = 144;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#183c46'; ctx.fillRect(0,0,768,144);
    ctx.fillStyle = '#ffb434'; ctx.fillRect(0,0,20,144);
    ctx.fillStyle = '#fff6dc'; ctx.font = 'italic 900 88px Arial';
    ctx.textAlign = 'center'; ctx.fillText(text, 389, 104, 676);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({map}));
    sign.position.set(x, y, z);
    if (flat) sign.rotation.x = -Math.PI/2;
    sign.receiveShadow = true;
    group.add(sign);
  }
  for (const p of yardSurfaces) {
    const x = p.x, h = p.frontY, z = (p.front+p.back)*.5, d = p.front-p.back, w = p.w;
    const tier = canyonRim.indexOf(p), panel = canyonWalls.indexOf(p);
    if (tier >= 0) {
      const bottom = tier % 3 ? canyonRim[tier-1].frontY - .25 : 0;
      const g = new RoundedBoxGeometry(w, h-bottom, d, 2, Math.min(.54,.18*(h-bottom))).translate(x,(bottom+h)*.5,z);
      // Sedimentary bands wrap across the full face and follow elevation.
      const v = g.getAttribute('position'), colors = [], tint = new THREE.Color();
      for (let i=0; i<v.count; i++) {
        const a = v.getX(i), b = v.getY(i), c = v.getZ(i);
        // Break up the vertical joints while retaining the top plane and
        // the footprint used by sweeps. Keep the relief inside the block.
        const height = (b-bottom)/(h-bottom);
        const relief = Math.sin(Math.PI*height)*(.072+.044*Math.sin(a*4+c*1.8+b*.5));
        v.setXYZ(i,a-(a-x)*relief*.24,b,c-(c-z)*relief*.24);
        const strata = b + .25*Math.sin(.43*c+.22*a) + .11*Math.sin(.93*a-.28*c);
        tint.setHex([0xa05236,0xbc6942,0xd38656][tier%3])
          .multiplyScalar(.87+.16*Math.sin(strata*3.7)+.09*Math.sin(c*1.3+a*2));
        colors.push(tint.r,tint.g,tint.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
      g.computeVertexNormals();
      batch(g, stone);
      continue;
    }
    if (p.kind === 'ramp') {
      const g = new THREE.BoxGeometry(w,p.backY,d), v = g.getAttribute('position');
      for (let i=0; i<v.count; i++) if (v.getZ(i)>0) v.setY(i,-p.backY*.5);
      g.computeVertexNormals();
      batch(g.translate(x,p.backY*.5,z),tile);
      continue;
    }
    const narrow = isBeam(p);
    if (panel >= 0) {
      box(panel === 1 ? coral : blue,x,h*.5,z,w,h,d,.045);
      box(ink,x,h-.14,z,w+.012,.066,d+.012);
      box(paint,x,h-.045,z,w+.016,.052,d+.016);
      paintWall(group,{...p,panel},h-canyonBase);
      continue;
    }
    // Small insets keep adjacent faces at a shared deck seam coplanar
    // only where both solids meet.
    box(narrow ? ink : face,x,(h-.24)*.5,z,w-.036,h-.24,d-.036);
    box(ink,x,h-.25,z,w-.014,.105,d-.014);
    box(narrow ? gold : tile,x,h-.105,z,w,.21,d,.016);
    if (!narrow && w < 6) for (const side of [-1,1]) {
      box(ink,x+side*(w*.5-.106),h+.002,z,.088,.003,d-.08);
      box(paint,x+side*(w*.5-.198),h+.002,z,.048,.003,d-.08);
    }
    if (p === yardPlaza) {
      box(paint,x,h-.095,p.front+.002,w,.144,.006);
      lettering('PULL UP',x,h-.62,p.front+.009,2.55,.46,false);
      for (let k=-8; k<=8; k++)
        box(ink,x+k,(h-1.33)*.5,p.front-.01,.072,h-1.33,.04);
    }
  }
  const bark = finish(0x865539);
  const fronds = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.86, side:THREE.DoubleSide });
  const blades=[], colors=[];
  const point=new THREE.Vector3(), tint=new THREE.Color();
  // Tapered, folded fronds follow a drooping rachis. Cut the outer edge
  // into leaflets without alpha cards or a texture repeating around the tree.
  for (const [i,p] of yardPalms.entries()) {
    batch(new THREE.CylinderGeometry(.137,p.w*.5,p.h,9).translate(p.x,p.h*.5,p.z),bark);
    for (let j=0; j<16; j++) {
      const angle=j*2.39996+i*1.12, dx=Math.cos(angle), dz=Math.sin(angle);
      const length=1.84+.6*Math.sin(4.91*j+i)+.4*j/16;
      const slope=1.16-1.94*j/16;
      const vertex=(u,side,lit)=>{
        const width=.295*side*Math.sin(Math.PI*Math.pow(u,.79));
        const radius=length*u*(1-.39*slope);
        const y=p.h-.07+length*u*(slope+1.23*(1-u))-.45*Math.abs(width);
        point.set(p.x+dx*radius-dz*width, y, p.z+dz*radius+dx*width);
        blades.push(point.x,point.y,point.z);
        tint.setHex(j<6 ? 0x77a552 : j<12 ? 0x427955 : 0x356259)
          .multiplyScalar((.49+.64*u)*lit);
        colors.push(tint.r,tint.g,tint.b);
      };
      for (const side of [-1,1]) for(let k=0;k<9;k++) {
        const u=k/10, a=u+.095, b=u+.192, light=side>0 ? 1 : .82;
        vertex(u,0,1); vertex(a,0,1); vertex(a,side,light);
        vertex(a,side,light); vertex(a,0,1); vertex(b,side*.9,light);
      }
    }
  }
  const crowns=new THREE.BufferGeometry();
  crowns.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
  crowns.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  crowns.computeVertexNormals();
  batch(crowns,fronds);
  const banner = yardGantry;
  box(paint,banner.x,banner.y+.04,banner.z,banner.w,.068,banner.d+.018);
  for (let i=-1; i<=1; i++) {
    const x=yardX+(i ? i*yardLane : -lazyLine.shift/2);
    lettering('FINISH',x,banner.y+.313,banner.z+banner.d*.5+.008,2.14,.44,false);
    for (const side of [-1,1]) for(let row=0;row<3;row++) for(let j=0;j<6;j++) {
      if ((j+row)%2) box(white,x+side*(1.32+j*.146),banner.y+.17+row*.145,banner.z+banner.d*.5+.006,.145,.145,.009);
    }
  }
  for (const r of yardRails) {
    box(blue,r.x,r.y+r.h*.5,r.z,r.w,r.h,r.d,.027);
    for (const side of [-1,1]) box(paint,r.x+side*(r.w*.5-.24),r.y+r.h*.5,r.z,.14,r.h+.006,r.d+.006,.021);
  }
  for (let i=-8; i<=8; i++) {
    box(ink,yardX+i,yardHeight+.002,-23.35,.98,.003,.16);
    box(paint,yardX+i,yardHeight+.003,-23.34,.74,.004,.055);
  }
  const line = (x,s,width) => {
    box(paint,x,yardHeight+.002,-s,width,.003,.18);
    box(ink,x,yardHeight+.002,-s+.19,width,.003,.042);
  };
  line(yardX,-yardRails[0].z-1.27,3.44);
  line(yardX-.25,lazyLine.stripe,2.06);
  lettering('↖  LAZY',yardX-1.65,yardHeight+.008,-lazyLine.stripe+.87,2.18,.72);
  for (const side of [-1,1]) for (const step of [.61,.92]) {
    const dx=side*.155;
    const chevron=new THREE.BoxGeometry(.44,.008,.13).rotateY(Math.PI/4-side*.57);
    batch(chevron.translate(yardX-step+dx,yardHeight+.006,-lazyLine.stripe-step-dx),paint);
  }
  for (const s of yardGaps) line(yardX+yardLane,s-.82,3.03);
  line(yardX-yardLane,yardLip-.82,3.12);
  line(yardX+yardLane,25.3,3.44);
  for (const [i,label] of ['BALANCE','SPEED','SLIDE'].entries()) {
    const x = yardX+(i-1)*yardLane;
    const finishX = i===1 ? x-lazyLine.shift/2 : x;
    lettering(label,x,yardHeight+.004,-22.15,3.5,.9);
    lettering(['SWING','LAZY','JUMPS'][i],x,yardHeight+.004,-32,2.9,.68);
    for (let n=0;n<16;n++) box((n%2) ? ink : white,finishX-1.875+n*.25,yardHeight+.002,banner.z,.25,.003,.25);
  }
  lettering('RETURN',yardX+10,yardHeight+.004,-yardExit-2,2.38,.66);
  for (const [material,list] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.receiveShadow = true;
    mesh.castShadow = material !== paint && material !== white;
    group.add(mesh);
    for (const geometry of list) geometry.dispose();
  }
  return group;
}

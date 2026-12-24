import * as THREE from 'three';
import { TURN_PLANT } from './wallTurn.js';
import { turnWall, turnExit, turnBase, kickStart, kickEnd } from '../parkour/layout.js';

function paint(width, height) {
  const canvas = document.createElement('canvas');
  const scale = 192;
  canvas.width = Math.round(width*scale);
  canvas.height = Math.round(height*scale);
  const ink = canvas.getContext('2d');
  ink.scale(scale, scale);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { ink, material: new THREE.MeshStandardMaterial({map, roughness:.79}) };
}

// Continue the numbered wall line onto the actual grip faces. Arrows
// belong to the practice route. The controller only sees solid decks.
export function ascentPaint(group, p, index, corner = false) {
  const summit = index === (corner ? 1 : 3), h = p.frontY;
  const width = corner ? p.front-p.back : p.w;
  const { ink: g, material } = paint(width, h);
  const tint = g.createLinearGradient(0, 0, 0, h);
  tint.addColorStop(0, summit ? '#179488' : '#377ccc');
  tint.addColorStop(1, summit ? '#074949' : '#11294a');
  g.fillStyle = tint;
  g.fillRect(0,0,width,h);
  g.fillStyle = '#123150';
  g.fillRect(0,0,width,.27);
  g.fillStyle = '#ffbd38';
  g.fillRect(0,0,width,.116);
  g.fillStyle = '#ffedb7';
  g.fillRect(0,.016,width,.018);
  for (let i=0; i<2; i++) {
    g.fillStyle = '#123150';
    g.fillRect(i ? width-.09 : .03, .27, .06,h);
    g.fillStyle = '#b6dbea';
    for (let j=0; j<20; j++) g.fillRect(i ? width-.082 : .038, .42+j*.245,.044,.066);
  }
  g.fillStyle = '#103156';
  g.fillRect(.18,.38,.68,.58);
  g.fillStyle = '#fff7df';
  g.font = 'italic 900 0.4px Arial';
  g.fillText('0'+(index+(corner ? 2 : 4)),.266,.805);
  g.font = 'bold 0.141px Arial';
  g.fillText(h.toFixed(2)+' m',.213,1.16);
  g.strokeStyle = '#fff7df';
  g.lineWidth = .085;
  g.lineJoin = 'miter';
  g.translate(width-.51,.69);
  if (summit) g.rotate(Math.PI/2);
  if (index===2) {
    g.beginPath();
    g.arc(0,0,.19, Math.PI, Math.PI*2);
    g.lineTo(.19,.19);
    g.moveTo(.06,.07); g.lineTo(.19,.20); g.lineTo(.32,.07);
    g.stroke();
  } else for (const x of [-.11,.11]) {
    g.beginPath();
    g.moveTo(x+.077,-.168); g.lineTo(x-.077,0); g.lineTo(x+.077,.168);
    g.stroke();
  }
  if (summit) {
    const { ink, material: finish } = paint(width-.4,1.1);
    ink.fillStyle = '#104349';
    ink.fillRect(0,0,width-.4,1.1);
    ink.fillStyle = '#f9fff4';
    ink.textAlign = 'center';
    ink.font = 'italic 900 0.36px Arial';
    ink.fillText('SUMMIT', (width-.4)*.5,.535);
    for (let i=0; i<16; i++) ink.fillRect(i*(width-.4)/16,.82+(i%2)*.125,(width-.4)/16,.125);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(width-.4,1.1), finish);
    mark.position.set(p.x,h+.008,corner ? (p.front+p.back)/2 : p.back+3.4);
    mark.rotation.set(-Math.PI/2,corner ? Math.PI/2 : Math.PI,0,'YXZ');
    mark.receiveShadow = true;
    group.add(mark);
  }
  return material;
}

// Each face measures out from the seam. The turquoise rings mark the
// two foot plants and the gold band is measured from the second plant.
export function cornerPaint(exit) {
  const width = exit ? turnExit.w : turnWall.front-turnWall.back;
  const height = turnWall.frontY;
  const {ink:g, material}=paint(width,height);
  const tint=g.createLinearGradient(0,0,0,height);
  tint.addColorStop(0,'#3265bb');
  tint.addColorStop(.65,'#113575');
  tint.addColorStop(1,'#122947');
  g.fillStyle=tint;
  g.fillRect(0,0,width,height);
  const y=height-turnBase-1;
  const start=TURN_PLANT+kickStart, end=TURN_PLANT+kickEnd;
  const stripe=(s)=>y+.4*(s/3.85)**2;
  g.fillStyle='#0b2b55';
  for(let i=.1;i<width;i+=.65) g.fillRect(i,0,.009,height);
  if (exit) {
    g.fillStyle='#ffb527';
    g.fillRect(width-end,y-1.75,end-start,2.17);
    g.fillStyle='#0b2b55';
    g.textAlign='center';
    g.font='italic 900 .44px Arial';
    g.fillText('JUMP',width-(end+start)*.5,y-1.14);
    for (let i=0;i<7;i++) g.fillRect(width-end+.07+i*.24,y+.15,.15,.1);
  }
  for (const off of [0,.16]) {
    g.beginPath();
    for (let i=0;i<=64;i++) {
      const x=width*i/64;
      g.lineTo(x,stripe(exit ? width-x : x)+off);
    }
    g.lineWidth=off ? .034 : .115;
    g.strokeStyle='#73e9f2';
    g.stroke();
  }
  const plant=exit ? width-TURN_PLANT : TURN_PLANT;
  g.fillStyle='#133e77';
  g.lineWidth=.06;
  g.beginPath();
  g.arc(plant,stripe(TURN_PLANT)+.08,.215,0,Math.PI*2);
  g.fill(); g.stroke();
  g.strokeStyle='#fff9e7';
  g.lineWidth=.115;
  for(let s=TURN_PLANT;s<width-.23;s+=.63) {
    if (exit && s>start-.25 && s<end+.25) continue;
    const x=exit ? width-s : s, top=stripe(s)-.8;
    g.beginPath(); g.moveTo(x+.14,top-.34); g.lineTo(x-.14,top); g.lineTo(x+.14,top+.34); g.stroke();
  }
  return material;
}

export function turnSign() {
  const { ink:g, material }=paint(turnWall.w,turnWall.frontY);
  const y=turnWall.frontY-turnBase-1.15;
  g.fillStyle='#113575';
  g.fillRect(0,0,turnWall.w,turnWall.frontY);
  g.fillStyle='#0b2a56';
  g.fillRect(0,y-1.3,turnWall.w,2.6);
  g.fillStyle='#ffb527';
  g.fillRect(0,y+1.24,turnWall.w,.08);
  g.fillStyle='#f3fbff';
  g.textAlign='center';
  g.font='italic 900 .83px Arial';
  g.fillText('01',turnWall.w/2,y-.28);
  g.strokeStyle='#73e9f2';
  g.lineWidth=.14;
  g.beginPath();
  g.moveTo(1.08,y+.92);
  g.arcTo(1.08,y+.34,.6,y+.34,.32);
  g.lineTo(.32,y+.34);
  g.moveTo(.62,y+.03);
  g.lineTo(.32,y+.34);
  g.lineTo(.62,y+.65);
  g.stroke();
  return material;
}

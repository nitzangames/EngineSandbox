import * as THREE from 'three';

// A distant panoramic backdrop for the otherwise empty practice grid.
// Paint the ridges once in cylindrical coordinates so the seam closes.
export function practiceSky() {
  const c = document.createElement('canvas');
  c.width = 6144; c.height = 1024;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 744);
  sky.addColorStop(0, '#3679e0');
  sky.addColorStop(.59, '#5bb5f4');
  sky.addColorStop(.86, '#a6dcf8');
  sky.addColorStop(1, '#dff2fc');
  g.fillStyle = sky;
  g.fillRect(0,0,c.width,c.height);
  for (let layer = 0; layer < 3; layer++) {
    const mist = g.createLinearGradient(0, 599, 0, 713);
    mist.addColorStop(0, ['#91bfec','#75addd','#629ccd'][layer]);
    mist.addColorStop(1, '#dff2fc');
    g.fillStyle = mist;
    g.beginPath();
    g.moveTo(0, 775);
    for (let i = 0; i <= 1536; i++) {
      const a = i / 1536 * Math.PI * 2 + layer * 1.91;
      const elevation = 40 + 26 * Math.cos(7*a) + 17 * Math.sin(13*a) + 14 * Math.sin(23*a)
        + 6 * Math.cos(47*a) + 4 * Math.sin(114*a) + 2.5 * Math.cos(245*a) + 1.3 * Math.sin(391*a);
      g.lineTo(i*4, 700 + layer * 23 - Math.abs(elevation) * (1 - layer * .19));
    }
    g.lineTo(c.width, 775);
    g.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  // Aiming above the rim should continue the top row of the panorama.
  const shell=new THREE.CylinderGeometry(100,100,146,128,1,false);
  const {normal,uv}=shell.attributes;
  for(let i=0;i<normal.count;i++)if(normal.getY(i)>.5)uv.setY(i,1);
  return new THREE.Mesh(shell,
    new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false, side: THREE.BackSide, depthWrite: false }));
}

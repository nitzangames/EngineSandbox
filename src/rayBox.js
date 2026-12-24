export function rayBox(ox,oy,oz,dx,dy,dz,x,y,z,w,h,depth) {
  let lo=0,hi=1e9;
  const ax=x-w/2,bx=x+w/2,ay=y,by=y+h,az=z-depth/2,bz=z+depth/2;
  if(Math.abs(dx)<1e-9){if(ox<ax||ox>bx)return Infinity;}else{const a=(ax-ox)/dx,b=(bx-ox)/dx;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  if(Math.abs(dy)<1e-9){if(oy<ay||oy>by)return Infinity;}else{const a=(ay-oy)/dy,b=(by-oy)/dy;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  if(Math.abs(dz)<1e-9){if(oz<az||oz>bz)return Infinity;}else{const a=(az-oz)/dz,b=(bz-oz)/dz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  return hi>=lo?lo:Infinity;
}

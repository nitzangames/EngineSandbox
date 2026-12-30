// Fixed-size ring of shot contacts, indexed by shot number modulo capacity.
export const capacity=80;
export function createImpacts(){
  return {total:0,kind:new Uint8Array(capacity),time:new Float64Array(capacity),
    x:new Float64Array(capacity),y:new Float64Array(capacity),z:new Float64Array(capacity),
    nx:new Float32Array(capacity),ny:new Float32Array(capacity),nz:new Float32Array(capacity)};
}

// back, side and turn drive the chest. The rest follow it: the pelvis
// (hipBack, hipSide), each knee (giveL, giveR), the head (nod, swing). A shot
// defeat also has a style (1 buckle, 2 stumble forward) and visual travel.
const restReaction={tilt:0,fling:0,kick:0,lift:0,back:0,side:0,turn:0,fromBack:0,fromSide:0,rising:0,fall:0,heading:0,retreat:0,insetX:0,insetZ:0,hand:1,
  hipBack:0,hipSide:0,giveL:0,giveR:0,nod:0,swing:0,style:0,travel:0,driftX:0,driftZ:0};
export function createReaction() {
  return {...restReaction};
}

export function createImpact() {
  return {current:createReaction(),previous:createReaction(),backSpeed:0,sideSpeed:0,turnSpeed:0,
    hipBackSpeed:0,hipSideSpeed:0,giveLSpeed:0,giveRSpeed:0,nodSpeed:0,swingSpeed:0};
}

export function clearImpact(a) {
  a.backSpeed=a.sideSpeed=a.turnSpeed=0;
  a.hipBackSpeed=a.hipSideSpeed=a.giveLSpeed=a.giveRSpeed=a.nodSpeed=a.swingSpeed=0;
  Object.assign(a.current,restReaction);
  Object.assign(a.previous,restReaction);
}

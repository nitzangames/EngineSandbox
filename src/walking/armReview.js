import { PerspectiveCamera, Vector3 } from 'three';
import { bridgeParts } from '../parkour/layout.js';

// Development view for live motion or a recorded take. All four cameras
// read the very same posed skeleton. The cutaway layer is visual only.
export function armReview(renderer, scene, actor, gear, floor, sky, entry) {
  const bridge=entry==='bridge', ruins=entry==='ruins';
  const camera = new PerspectiveCamera(34,1,.04,160);
  const target = new Vector3();
  const include = node => node.layers.enable(1);
  for (const node of scene.children) if (node.isLight) include(node);
  for (const root of [actor.model,gear?.root,floor,sky]) root?.traverse(include);
  function panel(x,y,width,height,eye) {
    renderer.setViewport(x,y,width,height);
    renderer.setScissor(x,y,width,height);
    renderer.render(scene,eye);
  }
  function inspect(x,y,width,height,yaw,pitch,distance,cutaway) {
    camera.layers.set(cutaway ? 1 : 0);
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(distance).add(target);
    camera.lookAt(target);
    panel(x,y,width,height,camera);
  }
  return (w,game,width,height)=>{
    const wide=Math.floor(width/2), tall=Math.floor(height/2);
    if (camera.aspect!==wide/tall) {
      camera.aspect=wide/tall;
      camera.updateProjectionMatrix();
    }
    renderer.setScissorTest(true);
    panel(0,tall,wide,height-tall,game);
    target.set(w.x,w.groundY+w.y+1,w.z);
    inspect(wide,tall,width-wide,height-tall,w.yaw,.025,4.1,bridge || ruins);
    // Keep the bridge deck behind the hands on either route to the lip.
    const side=bridge && w.x<bridgeParts[0].x ? 1 : -1;
    inspect(0,0,wide,tall,w.yaw+side*Math.PI/2,.045,4.1,ruins && (!w.passage || w.passageTravel!==0));
    inspect(wide,0,width-wide,tall,w.yaw+Math.PI,1.415,ruins ? 4.5 : 3.4,ruins);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,width,height);
  };
}

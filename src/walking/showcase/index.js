export {createRoute,startRoute,stepRoute,market} from './routes.js';
import {routeView} from './routeView.js';
import * as T from 'three';
import { createParachute } from '../../art/parachute.js';
import { yardX } from '../rivalYard.js';
import { atmosphere } from './bay.js';
import { harbor } from './harbor.js';
import { guide } from './guide.js';
import { decorate,practice } from './trails.js';

export function buildStage(options){
  const {scene,sky,floor,sun,renderer,drop,range,opacity,actor,ruins,entry,yard,route}=options;
  const trail=yard || !!ruins;
  const center=range?yardX:ruins?0:options.origin;
  const spans=route?route.end:ruins?-ruins.tide.exit.back:range?0:54;
  const weather=atmosphere(scene,center,spans,ruins?0:-3.5,!drop && !ruins);
  floor.visible=false;sky.visible=false;
  if(!range && !trail)practice(scene,center,entry);
  scene.fog=new T.FogExp2(ruins?0xffdbc0:range?0xaedcf4:0xffdeac,ruins?.011:range?.0087:.009);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  sun.color.setHex(0xffebc5);sun.intensity=3.45;
  const extent=range?25:21;
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,far:94});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00009;sun.shadow.normalBias=.019;
  scene.children.forEach(o=>{
    if(o.isHemisphereLight){o.color.setHex(0xfff7f2);o.groundColor.setHex(0xffc8b2);o.intensity=1.22;}
    if(o.isDirectionalLight && o!==sun){o.color.setHex(0x86b4ff);o.intensity=1.02;}
  });
  const draw=route?routeView(options):range?harbor(scene,range,opacity,!drop):trail?decorate(options):undefined;
  const ui=guide(options);
  const wing=drop && createParachute(scene,actor.model);
  return {
    wing,
    get launch(){return ui.launch;},set launch(value){ui.launch=value;},
    update(w,carry,camera,dt,pad,touch){
      const fixed=range && !route;
      const x=fixed?center:w.x,y=fixed?1:w.groundY,z=fixed?0:w.z;
      sun.target.position.set(x,y,z);
      sun.position.set(x-22,y+31,z+14);
      weather(camera,dt);
      draw?.(w,dt);
      ui.show(w,carry,dt,pad,touch);
    }
  };
}

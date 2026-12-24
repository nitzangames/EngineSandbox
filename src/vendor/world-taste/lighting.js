// The one sun (cascaded shadow maps) and the sky fill. Every shadow, highlight and fog tint follows the same sun
// direction as the sky, because the direction comes from the atmosphere. Materials may set
// `userData.horizonNode`, a 0..1 factor for baked shadows of distant hills, applied on top of the cascades.
// MIT. From The Golden Line (sonnet-next).
import * as THREE from 'three/webgpu';
import { Fn, vec4 } from 'three/tsl';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { LAYER } from './globals.js';

/**
 * @param splits     far edge of each shadow cascade in metres (the last one is the shadow distance)
 * @param mapSize    shadow map size per cascade
 * @param margin     how far behind the view the sun may cast from: at a low sun a tree casts ~10x its height
 */
export function createLighting({ scene, camera, renderer, atmosphere, splits = [17, 62, 200, 650], mapSize = 2048, margin = 750 }) {
  const SPLITS = splits;
  const MAX_FAR = splits[splits.length - 1];
  const sun = new THREE.DirectionalLight(0xffffff, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 3200;       // must exceed lightMargin + the depth of the widest cascade
  sun.shadow.bias = -0.000018;
  sun.shadow.normalBias = 0;
  sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);
  sun.shadow.camera.layers.enable(LAYER.NO_REFLECT);

  const csm = new CSMShadowNode(sun, {
    cascades: SPLITS.length,
    maxFar: MAX_FAR,
    mode: 'custom',
    lightMargin: margin,
    customSplitsCallback: (count, near, far, target) => {
      for (const split of SPLITS) target.push(Math.min(1, split / far));
    },
  });
  csm.fade = true;

  const projection = new THREE.Matrix4();
  let projectionDirty = true;
  function syncProjection() {
    if (csm.camera === null) return;
    if (projectionDirty || !projection.equals(camera.projectionMatrix)) {
      csm.updateFrustums();
      projection.copy(camera.projectionMatrix);
      projectionDirty = false;
    }
  }

  // Below the sun line (atmosphere.uniforms.sunline) the valley is in the far ridge's shade, at any distance.
  const sunline = atmosphere.sunlineAt;

  sun.shadow.shadowNode = Fn((builder) => {
    // Shader setup runs after the renderer has prepared the camera's coordinate
    // system and reverse-depth projection. Initializing before that interpreted
    // the 4.5 km far plane as the near plane and produced enormous shadow bands.
    // Pin the game camera: the water's reflected camera must not own the cascades.
    if (csm.camera === null) {
      csm._init({camera, renderer: builder.renderer});
      csm.lights.forEach((light, i) => {
        light.shadow.autoUpdate = false;
        light.shadow.needsUpdate = true;
        light.shadow.radius = [1.6, 2.9, 2.4, 2.5][i] ?? 2.5;
      });
      projection.copy(camera.projectionMatrix);
      projectionDirty = false;
    }
    const horizon = builder.material.userData?.horizonNode;
    const cascaded = vec4(csm).mul(vec4(sunline, sunline, sunline, 1));
    return horizon ? cascaded.mul(vec4(horizon, horizon, horizon, 1)) : cascaded;
  })();

  const hemi = new THREE.HemisphereLight(0x9db8de, 0x8c6e48, 0.9);
  scene.add(hemi);

  const offset = new THREE.Vector3();
  return {
    sun,
    csm,
    hemi,
    apply(p) {
      offset.copy(atmosphere.uniforms.lightDir.value).multiplyScalar(600);
      sun.position.copy(offset);
      sun.target.position.set(0, 0, 0);
      sun.color.copy(p.sunColor);
      sun.intensity = p.sunIntensity;
      hemi.color.copy(p.hemiSky);
      hemi.groundColor.copy(p.hemiGround);
      hemi.intensity = p.hemiIntensity;
      scene.environmentIntensity = 0.55;
    },
    /** Once per frame, before rendering, so extra cameras (a water mirror) don't redraw the cascades. */
    beforeRender() {
      // Called after the game camera has moved and updated its projection. This
      // also covers eased aim/vehicle FOV, photos and viewport aspect changes.
      syncProjection();
      for (const light of csm.lights) light.shadow.needsUpdate = true;
    },
    /** Call after the camera's fov, aspect or near/far change (a cut, a resize). */
    cameraChanged() {
      projectionDirty = true;
    },
  };
}

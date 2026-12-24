import * as T from 'three';
import {Water} from 'three/addons/objects/Water.js';
import {groundSpacing, lakeLevel, landHeight} from './ground.js';
import {surfaceNoise} from './surface-noise.js';

export function buildLake(scene, sunDirection) {
  // Vertices sit directly above terrain vertices and use the same diagonals.
  // Interpolating signed depth therefore puts the shallows at the visible bank.
  const x = 55.5, z = 7.5, width = 93, length = 117;
  const geometry = new T.PlaneGeometry(width, length, width/groundSpacing, length/groundSpacing);
  const pos = geometry.attributes.position, depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    depths[i] = lakeLevel - landHeight(x + pos.getX(i), z - pos.getY(i));
  }
  geometry.setAttribute('bedDepth',new T.BufferAttribute(depths,1));
  const lake = new Water(geometry, {textureWidth: 1024, textureHeight: 640, sunDirection, fog:true});
  lake.rotation.x = -Math.PI/2;
  lake.position.set(x,lakeLevel,z);
  lake.receiveShadow = true;
  const material = lake.material;
  material.vertexShader = 'attribute float bedDepth; varying float depthToBed;\n' +
    material.vertexShader.replace('worldPosition = mirrorCoord.xyzw;', 'worldPosition = mirrorCoord.xyzw; depthToBed = bedDepth;');
  material.fragmentShader = /* glsl */`
    uniform sampler2D mirrorSampler;
    uniform float time;
    uniform vec3 eye, sunDirection;
    varying vec4 mirrorCoord, worldPosition;
    varying float depthToBed;
    #include <common>
    #include <packing>
    #include <bsdfs>
    #include <fog_pars_fragment>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    #include <logdepthbuf_pars_fragment>
    ${surfaceNoise}

    // A gust gathers short crests aligned with its wind. The crests branch and
    // end as their phases wander. Each band travels at a different velocity.
    vec2 windRipples(vec2 metres, vec2 wind, vec2 frequency, float travel) {
      vec2 across = vec2(-wind.y, wind.x);
      vec2 q = vec2(dot(metres,wind),dot(metres,across))*frequency;
      vec2 slope = field(q + vec2(-travel,.12*travel)).yz;
      return resolved(q)*(wind*slope.x + across*slope.y*frequency.y/frequency.x);
    }
    void main() {
      #include <logdepthbuf_fragment>
      vec2 p = worldPosition.xz;
      float depth = max(0.,depthToBed);
      vec2 bend = vec2(field(p*.068+vec2(time*.021,6.)).x,
                       field(p*.091+vec2(31.,-time*.013)).x);
      vec2 q = p + .48*bend;
      float breeze = .74 + .30*field(p*.087+vec2(-time*.052,14.)).x;
      vec2 slope = .028*windRipples(q,vec2(.89,.456),vec2(.71,.31),time*.53);
      slope += .034*windRipples(q+12.1,vec2(.75,.661),vec2(2.12,.69),time*.98);
      slope += .020*windRipples(p+.21*bend-17.,vec2(.979,-.203),vec2(4.76,1.45),time*1.51);
      slope += .011*windRipples(p+7.,vec2(.539,.842),vec2(9.16,3.08),time*2.2);
      vec3 normal = normalize(vec3(-slope.x*breeze,1.,-slope.y*breeze));
      vec3 toEye = eye-worldPosition.xyz;
      vec3 viewDir = normalize(toEye);
      float incidence = clamp(dot(normal,viewDir),.015,1.);
      float fresnel = .026+.84*pow(1.-incidence,4.8);
      vec2 reflectedUV = mirrorCoord.xy/mirrorCoord.w;
      // Deflect the reflected ray in both axes. Projecting the normal alone
      // collapses its vertical component at grazing angles and smears the bank.
      vec3 mirrorRay = reflect(reflect(-viewDir,normal),vec3(0.,1.,0.));
      vec2 bendUV = (viewMatrix*vec4(mirrorRay+viewDir,0.)).xy;
      reflectedUV = clamp(reflectedUV + bendUV*mix(.045,.13,smoothstep(.05,1.5,depth)),.003,.997);
      vec2 blur = vec2(.00075,.0012)*(1.+breeze);
      vec3 reflection = .4*texture2D(mirrorSampler,reflectedUV).rgb
                      + .2*texture2D(mirrorSampler,reflectedUV+blur*vec2(.93,.36)).rgb
                      + .2*texture2D(mirrorSampler,reflectedUV+blur*vec2(-.77,.64)).rgb
                      + .2*texture2D(mirrorSampler,reflectedUV+blur*vec2(-.16,-.99)).rgb;

      // Light from the gravel bed decays with its optical path through water.
      float transmission = exp(-depth*(1.45+.29/max(.20,incidence)));
      vec3 gravel = mix(vec3(.18,.226,.145),vec3(.31,.273,.171),
                        .52+.32*field(p*1.37).x+.14*field(p*7.3).x*resolved(p*7.3));
      vec3 column = mix(vec3(.013,.104,.149),vec3(.028,.178,.179),exp(-depth*.91));
      vec3 scatter = mix(column,gravel,transmission);
      float shadow = getShadowMask();
      vec3 halfDir = normalize(viewDir+sunDirection);
      float glint = pow(max(dot(normal,halfDir),0.),760.) * shadow;
      vec3 outgoingLight = mix(scatter*(.60+.40*shadow),reflection,fresnel)
                         + vec3(1.15,.98,.71)*glint;
      gl_FragColor=vec4(outgoingLight,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  scene.add(lake);
  return lake;
}

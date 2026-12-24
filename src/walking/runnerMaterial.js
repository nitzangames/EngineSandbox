// The finish atlas stores skin in R and hair in B alongside glTF roughness.
// Keep the scene's PBR lighting and use the same draw and texture lookup for
// soft skin fill, rim light and the broad sheen across the hair.
export function finishRunner(root) {
  const { material } = root.getObjectByName('casual-walker');
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      #ifdef USE_ROUGHNESSMAP
        float skin = texelRoughness.r;
        float hair = texelRoughness.b;
        vec3 V = normalize(vViewPosition);
        float edge = 1.0 - saturate(dot(normal, V));
        float sky = smoothstep(-0.55, 0.85, normal.y - 0.35 * normal.x);
        vec3 key = normalize(vec3(-0.46, 0.59, 0.74));
        float wrap = saturate((dot(normal, key) + 0.56) / 1.56);
        vec3 softLight = diffuseColor.rgb * vec3(1.0, 0.81, 0.72) * (0.10 + 0.30 * wrap);
        outgoingLight += skin * softLight;
        float gloss = pow(saturate(dot(normal, normalize(key + V))), 28.0);
        outgoingLight += skin * gloss * vec3(0.048, 0.029, 0.019);
        float sheen = 1.0 - smoothstep(0.0, 0.32, abs(normal.y - 0.48));
        outgoingLight += hair * sheen * (0.15 + wrap) *
          (0.12 * sqrt(diffuseColor.rgb) + vec3(0.012, 0.014, 0.021));
        outgoingLight += edge * edge * sky * (0.075 + 0.084 * hair) *
          mix(vec3(0.63, 0.84, 1.0), vec3(1.0, 0.56, 0.31), skin);
      #endif
      #include <opaque_fragment>
    `);
  };
}

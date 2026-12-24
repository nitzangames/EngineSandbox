// A continuous, seeded triangular noise field. xyz contains the height and its
// two analytic derivatives, so a reflection normal follows the actual surface.
export const surfaceNoise = /* glsl */`
  vec2 gradientAt(vec2 cell) {
    uvec2 k = uvec2(ivec2(cell));
    uint h = (k.x * 1597334677u) ^ (k.y * 3812015801u);
    h = (h ^ (h >> 16u)) * 2246822507u;
    h ^= h >> 13u;
    vec2 g = vec2(h & 65535u, h >> 16u) / 32767.5 - 1.;
    return g * inversesqrt(max(dot(g, g), .0001));
  }
  vec3 noiseCorner(vec2 cell, vec2 delta) {
    float w = max(.5 - dot(delta,delta), 0.);
    float w3 = w*w*w;
    vec2 g = gradientAt(cell);
    float height = dot(g,delta);
    return vec3(w*w3*height, w3*(w*g - 8.*height*delta));
  }
  vec3 field(vec2 p) {
    const float skew = .366025404, unskew = .211324865;
    vec2 cell = floor(p + (p.x+p.y)*skew);
    vec2 d = p-cell+(cell.x+cell.y)*unskew;
    vec2 stepCell = d.x > d.y ? vec2(1.,0.) : vec2(0.,1.);
    return 67.*(noiseCorner(cell,d)
             + noiseCorner(cell+stepCell,d-stepCell+unskew)
             + noiseCorner(cell+1.,d-1.+2.*unskew));
  }
  // Subpixel features average out rather than sparkling as the camera moves.
  float resolved(vec2 p) {
    vec2 footprint = fwidth(p);
    return 1.-smoothstep(.18,.78,max(footprint.x,footprint.y));
  }
`;

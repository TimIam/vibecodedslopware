// The realistic look's surface grain, copied from the-endgame-is-3d/js/assets3d.js (GLSL_SURFACE).
export const GLSL_SURFACE = /* glsl */`
float eg_h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float eg_n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eg_h3(i), eg_h3(i + vec3(1, 0, 0)), u.x), mix(eg_h3(i + vec3(0, 1, 0)), eg_h3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(eg_h3(i + vec3(0, 0, 1)), eg_h3(i + vec3(1, 0, 1)), u.x), mix(eg_h3(i + vec3(0, 1, 1)), eg_h3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float eg_fbm3(vec3 p) { return eg_n3(p) * 0.55 + eg_n3(p * 2.17 + 3.1) * 0.3 + eg_n3(p * 4.7 + 9.2) * 0.15; }
// id → roughness, metalness, bump strength, grain frequency (per axis: y is up the model), colour variation
void eg_surf(float id, out float r, out float m, out float b, out vec3 fq, out float av) {
  r = 0.8; m = 0.0; b = 0.25; fq = vec3(0.7); av = 0.1;
  if (id < 0.5) {}
  else if (id < 1.5) { r = 0.92; b = 0.95; fq = vec3(0.42); av = 0.24; }                 // stone
  else if (id < 2.5) { r = 0.86; b = 0.85; fq = vec3(1.7, 0.2, 1.7); av = 0.22; }        // wood, bark
  else if (id < 3.5) { r = 0.6; b = 0.0; fq = vec3(0.6); av = 0.16; }                    // leaf
  else if (id < 4.5) { r = 0.96; b = 0.3; fq = vec3(2.6); av = 0.1; }                    // cloth
  else if (id < 5.5) { r = 0.38; m = 0.9; b = 0.12; fq = vec3(1.4); av = 0.12; }         // metal
  else if (id < 6.5) { r = 0.3; m = 0.95; b = 0.08; fq = vec3(1.4); av = 0.08; }         // gold
  else if (id < 7.5) { r = 0.58; b = 0.06; fq = vec3(1.2); av = 0.05; }                  // skin
  else if (id < 8.5) { r = 0.9; b = 0.9; fq = vec3(2.4, 0.45, 2.4); av = 0.24; }         // fur
  else if (id < 9.5) { r = 0.42; b = 0.3; fq = vec3(0.5, 2.2, 0.5); av = 0.14; }         // bone, horn
  else if (id < 10.5) { r = 0.95; b = 1.0; fq = vec3(2.2, 0.3, 2.2); av = 0.26; }        // thatch, straw
  else if (id < 11.5) { r = 0.9; b = 0.35; fq = vec3(0.33); av = 0.14; }                 // plaster
  else if (id < 12.5) { r = 0.8; b = 0.6; fq = vec3(0.8, 1.5, 0.8); av = 0.2; }          // roof
  else if (id < 13.5) { r = 0.62; b = 0.3; fq = vec3(1.4); av = 0.14; }                  // leather
  else if (id < 14.5) { r = 0.1; b = 0.0; av = 0.0; }                                    // gloss: eyes, gems, wet
  else if (id < 15.5) { r = 0.96; b = 0.55; fq = vec3(0.24); av = 0.0; }                 // ground
  else { r = 0.8; b = 0.0; av = 0.0; }                                                   // glow
}
// bends normal N by the screen-space slope of height h (world units)
vec3 eg_bump(vec3 N, vec3 vp, float h) {
  vec3 dpdx = dFdx(vp), dpdy = dFdy(vp);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
  float det = dot(dpdx, r1);
  vec3 g = sign(det) * (dhdx * r1 + dhdy * r2);
  return normalize(abs(det) * N - g);
}
`;

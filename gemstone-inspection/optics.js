// Written by tools/sync.mjs from tools/GemOptics.ush and tools/web-optics.glsl. Do not edit.
export default `#define H_CAM      0
#define H_ROT0     1
#define H_ROT1     2
#define H_ROT2     3
#define H_LIGHT    4
#define H_LIGHT2   5
#define H_INDEX    6
#define H_ABSO     7
#define H_ABSE     8
#define H_CAXIS    9
#define H_PAT      10
#define H_PATCOL   11
#define H_PATDIR   12
#define H_PATROT   13
#define H_FLUOR    14
#define H_FLUOR2   15
#define H_STRAIN   16
#define H_GIRDLE   17
#define H_COUNT    18
#define H_AMBIENT  19
#define H_PLANES   32
#define H_INCL     160
#define INCL_SIZE  6
#define L_DARKFIELD   0
#define L_BRIGHTFIELD 1
#define L_FIBER       2
#define L_DIFFUSE     3
#define L_OVERHEAD    4
#define L_NONE        5
#define S_ELLIPSOID 0
#define S_BOX       1
#define S_OCTA      2
#define S_HEXPRISM  3
#define S_PLATE     4
#define S_NEEDLE    5
#define S_CLOUD     6
#define M_DIELECTRIC 0
#define M_METAL      1
#define M_DARK       2
#define M_SCATTER    3
#define M_FILM       4
#define P_SOLID       0
#define P_FEATHER     1
#define P_FINGERPRINT 2
#define P_FILLED      3
#define P_SILK        4
#define P_TWIN        5
#define P_VEIL        6
#define P_HEXPLATE    7
#define P_DENDRITE    8
#define P_SILKDOTS    9
#define P_WISP        10
#define P_DOTS        11
#define P_PORES       12
#define P_DISC        13
#define P_CAVITY      14
#define GEM_PI 3.14159265f
uint GemHash(uint x)
{
x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
return x;
}
float GemRand(GEM_INOUT(uint) s)
{
s = s * 747796405u + 2891336453u;
uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
w = (w >> 22u) ^ w;
return float(w >> 8u) * (1.0f / 16777216.0f);
}
float GemHash3(int x, int y, int z, float seed)
{
uint h = GemHash(uint(x) * 73856093u ^ uint(y) * 19349663u ^ uint(z) * 83492791u ^ uint(int(seed * 977.0f)) * 2654435761u);
return float(h >> 8u) * (1.0f / 16777216.0f);
}
float GemNoise(vec3 p, float seed)
{
vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
uvec3 a = uvec3(ivec3(i)), b = a + 1u; uint s = uint(int(seed * 977.0)) * 2654435761u;
uvec4 xy = uvec4(a.x, b.x, a.x, b.x) * 73856093u ^ uvec4(a.y, a.y, b.y, b.y) * 19349663u ^ s;
uvec4 h = xy ^ (a.z * 83492791u), k = xy ^ (b.z * 83492791u);
h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u;
k ^= k >> 16u; k *= 0x7feb352du; k ^= k >> 15u; k *= 0x846ca68bu; k ^= k >> 16u;
vec4 m = mix(vec4(h >> 8u), vec4(k >> 8u), f.z) / 16777216.0; vec2 n = mix(m.xz, m.yw, f.x); return mix(n.x, n.y, f.y);
}
vec3 GemOctave(int i) { return i == 0 ? vec3(1.0, 0.0, 0.55) : (i == 1 ? vec3(2.13, 1.7, 0.28) : vec3(4.41, 3.1, 0.17)); }
float GemFbm(vec3 p, float seed)
{
float t = 0.0;
for (int i = 0; i < N3; i++) { vec3 k = GemOctave(i); t += k.z * GemNoise(p * k.x, seed + k.y); }
return t;
}
float GemChan(float3 v, int c) { return c == 0 ? v.x : (c == 1 ? v.y : v.z); }
float GemSat(float x) { return clamp(x, 0.0f, 1.0f); }
float GemSmooth(float a, float b, float x) { float t = GemSat((x - a) / (b - a)); return t * t * (3.0f - 2.0f * t); }
float3 GemRandSphere(GEM_INOUT(uint) s)
{
float z = GemRand(s) * 2.0f - 1.0f;
float a = GemRand(s) * 2.0f * GEM_PI;
float r = sqrt(max(0.0f, 1.0f - z * z));
return float3(r * cos(a), r * sin(a), z);
}
float3 GemToWorld(float3 v)
{
return float3(dot(GemXYZ(GemLoad(H_ROT0)), v), dot(GemXYZ(GemLoad(H_ROT1)), v), dot(GemXYZ(GemLoad(H_ROT2)), v));
}
float3 GemToStone(float3 v)
{
return GemXYZ(GemLoad(H_ROT0)) * v.x + GemXYZ(GemLoad(H_ROT1)) * v.y + GemXYZ(GemLoad(H_ROT2)) * v.z;
}
float3 GemRotZ(float3 p, float a)
{
float c = cos(a); float s = sin(a);
return float3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}
float3 GemLightDir(float4 light)
{
return float3(cos(light.z) * cos(light.y), cos(light.z) * sin(light.y), sin(light.z));
}
float3 GemEnv(float3 d)
{
float4 light = GemLoad(H_LIGHT);
float4 light2 = GemLoad(H_LIGHT2);
int mode = int(light.x + 0.5f);
float3 amb = GemXYZ(GemLoad(H_AMBIENT));
float3 c = amb * (0.35f + 0.65f * GemSmooth(-0.2f, 0.9f, d.z)) * (1.0f - 0.85f * GemSmooth(0.90f, 0.97f, d.z));
float down = -d.z;
if (mode == L_DARKFIELD)
{
float ring = GemSmooth(0.30f, 0.42f, down) * (1.0f - GemSmooth(0.78f, 0.84f, down));
c = c + float3(1.0f, 0.965f, 0.90f) * (ring * light.w);
}
else if (mode == L_BRIGHTFIELD)
{
float disc = GemSmooth(light2.x - 0.012f, light2.x + 0.012f, down);
c = c + float3(1.0f, 0.97f, 0.92f) * (disc * light.w);
}
else if (mode == L_FIBER)
{
float k = dot(d, GemLightDir(light));
c = c + float3(1.0f, 0.97f, 0.93f) * (light.w * 8.0f * GemSmooth(0.955f, 0.975f, k));
}
else if (mode == L_DIFFUSE)
{
c = c + float3(1.0f, 0.985f, 0.96f) * (light.w * GemSmooth(-0.05f, 0.15f, down));
}
else if (mode == L_OVERHEAD)
{
float k = dot(d, GemLightDir(light));
c = c + float3(1.0f, 0.98f, 0.95f) * (light.w * 2.2f * GemSmooth(0.80f, 0.93f, k));
}
return c;
}
float GemFresnel(float ci, float n1, float n2)
{
float s2 = (n1 / n2) * (n1 / n2) * (1.0f - ci * ci);
if (s2 >= 1.0f) { return 1.0f; }
float ct = sqrt(1.0f - s2);
float rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
float rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci);
return 0.5f * (rs * rs + rp * rp);
}
float3 GemRefract(float3 d, float3 n, float eta)
{
float ci = -dot(d, n);
float k = max(0.0f, 1.0f - eta * eta * (1.0f - ci * ci));
return normalize(d * eta + n * (eta * ci - sqrt(k)));
}
float3 GemReflect(float3 d, float3 n) { return d - n * (2.0f * dot(d, n)); }
float GemNe(float3 k, float no, float dn)
{
float3 c = GemXYZ(GemLoad(H_CAXIS));
float ne = no + dn;
float cc = dot(k, c); cc = cc * cc;
return 1.0f / sqrt(cc / (no * no) + (1.0f - cc) / (ne * ne));
}
float3 GemWalk(float3 k, float no, float dn)
{
float3 c = GemXYZ(GemLoad(H_CAXIS));
float a = 1.0f / (no * no); float b = 1.0f / ((no + dn) * (no + dn));
return normalize(k * b + c * (dot(k, c) * (a - b)));
}
float3 GemUnwalk(float3 s, float no, float dn)
{
float3 c = GemXYZ(GemLoad(H_CAXIS));
float a = no * no; float b = (no + dn) * (no + dn);
return normalize(s * b + c * (dot(s, c) * (a - b)));
}
float GemPattern(vec3 p, int type)
{
vec4 pat = GemLoad(H_PAT), dir = GemLoad(H_PATDIR), rot = GemLoad(H_PATROT); float ratio = GemLoad(H_PATCOL).w;
if (type == 11)
{
float a = 0.0, e1 = 0.0, e2 = 0.0; int count = int(GemLoad(H_COUNT).x + 0.5);
for (int i = 0; i < count; i++) { vec4 pl = GemLoad(H_PLANES + i); float dist = max(0.0, pl.w - dot(pl.xyz, p)) / dir.w; float edge = exp(-9.0 * dist * dist); a += exp(-dist * dist) * (0.35 + 0.65 * GemHash3(i, 3, 7, pat.w)); e1 += edge; e2 += edge * edge; }
vec4 g = GemLoad(H_GIRDLE); if (g.x > 0.0) { float rim = max(0.0, 1.0 - length(vec2(p.x / g.x, p.y / g.y))) * g.y / dir.w; float edge = exp(-9.0 * rim * rim); a += 0.45 * exp(-rim * rim); e1 += edge; e2 += edge * edge; }
return (0.10 * a + 2.5 * max(0.0, e1 * e1 - e2)) * pat.y;
}
vec3 q = type == 1 || type == 7 || type == 2 || type == 8 ? GemRotZ(p - dir.xyz, rot.x) : (type == 6 ? p : p * pat.y);
vec3 P0 = vec3(0.0), P1 = vec3(0.0); float S0 = pat.w, S1 = pat.w; int n0 = 0, n1 = 0; float a = 0.0, b = 0.0, c = 0.0, k = 0.0, h = 0.0; vec3 three = vec3(0.0);
if (type == 1 || type == 7) { a = (abs(q.x) + abs(q.y) + abs(q.z)) * 0.57735; c = max(abs(q.x), max(abs(q.y), abs(q.z))); k = a - c * ratio; if (dir.w > 0.0) k = a - 0.57735 * c - dir.w * ratio; if (type == 1) { P0 = q * 1.3; n0 = 1; } }
else if (type == 2) { h = max(abs(q.x), max(abs(q.x * 0.5 + q.y * 0.866025), abs(q.x * 0.5 - q.y * 0.866025))) + 0.25 * abs(q.z); P0 = vec3(h * 1.7, 0.0, 0.0); n0 = 1; }
else if (type == 3) { h = length(p - dir.xyz * dir.w); P0 = vec3(h * 3.0, 0.0, 0.0); n0 = 1; }
else if (type == 4) { h = dot(p, dir.xyz); P0 = vec3(h * pat.y, 0.3, 0.7); n0 = 1; }
else if (type == 5) { P0 = q; n0 = 3; }
else if (type == 6) { h = dot(p, dir.xyz) - dir.w; P0 = q * 0.8; n0 = 1; S1 = pat.w + 2.0; n1 = 1; }
else if (type == 9) { P0 = q; n0 = 3; P1 = p * 0.8; n1 = 3; }
else if (type == 10) { P0 = q; n0 = 3; P1 = p * pat.y * 1.9; S1 = pat.w + 3.0; n1 = 3; }
else if (type == 8) { P0 = q * 0.9; n0 = 3; S1 = pat.w + 5.0; n1 = 1; h = abs(q.x) + abs(q.y) + 0.35 * abs(q.z); }
else return 0.0;
float A = 0.0, B = 0.0;
for (int i = 0; i < N6; i++)
{
bool second = i >= 3; int o = second ? i - 3 : i, n = second ? n1 : n0;
if (o >= n) continue;
vec3 w = n == 1 ? vec3(1.0, 0.0, 1.0) : GemOctave(o), P = second ? P1 : P0; float S = second ? S1 : S0;
if (type == 9 && !second) { w = vec3(1.0, 0.0, 1.0); S = 3.0 + 2.0 * float(o); }
if (type == 8 && second) P = vec3((h + 0.10 * A) * pat.y, 0.0, 0.0);
if (type == 6 && second) { c = h + 0.9 * abs(fract((p.y * dir.x - p.x * dir.y) * pat.y * 0.22 + 0.6 * A) - 0.5); P = vec3(c * 1.3, 0.0, 0.0); }
float v = w.z * GemNoise(P * w.x, S + w.y);
if (second) B += v; else { A += v; if (o == 0) three.x = v; else if (o == 1) three.y = v; else three.z = v; }
}
if (type == 1 || type == 7)
{
float s = GemSmooth(-0.02, 0.02, k); if (type == 7) return s;
float band = 0.5 + 0.5 * sin((k > 0.0 ? a : c) * pat.y + 2.0 * A); return s * (0.85 + 0.15 * band) + (1.0 - s) * 0.05 * band + (abs(q.z) >= c ? 5.0 : 0.5) * (1.0 - GemSmooth(0.030, 0.065, abs(k)));
}
if (type == 2) { b = 0.5 + 0.5 * sin(h * pat.y + 6.0 * A); return b * b; }
if (type == 3) { float w = h * pat.y; return (0.5 + 0.5 * sin(w + 1.5 * A)) * 0.65 + (0.5 + 0.5 * sin(w * 2.37 + 1.0)) * 0.35; }
if (type == 4) { float cell = floor(h * 1.1 + 0.35); return GemSat(A * 0.6 + (1.0 - GemSmooth(0.0, 0.035, abs(h * 1.1 + 0.35 - cell - 0.5))) * 0.9); }
if (type == 5) return 0.5 + 0.5 * sin((A * 6.0 + q.x) * 3.0);
if (type == 6) { float band = 0.5 + 0.5 * sin(c * pat.y * 3.0 + 1.5 * B); return ratio <= 0.0 ? band : GemSmooth(ratio - 0.03, ratio + 0.03, abs(h)) * (0.65 + 0.35 * band); }
if (type == 9) { vec3 g = floor(q + three * 1.4); return 0.65 * GemHash3(int(g.x), int(g.y), int(g.z), pat.w) + 0.35 * B; }
if (type == 10 && ratio > 1.5) return (1.0 - GemSmooth(0.006, 0.026, abs(A - 0.5))) * GemSmooth(0.0, 0.03, B - 0.47);
if (type == 10) return 1.0 - GemSmooth(0.015, 0.06, min(abs(A - 0.5), abs(B - 0.5)));
return B;
}
vec2 GemStrain(vec3 p)
{
vec4 st = GemLoad(H_STRAIN); int type = int(st.x + 0.5), n = 0; vec3 g = GemLoad(H_PATDIR).xyz, q = p * st.z, X = vec3(0.0), Y = vec3(0.0);
if (type == 1) n = 4; else if (type == 2) n = 6; else if (type == 3) { q = (p - g * dot(p, g)) * st.z; n = 2; } else if (type == 4) n = 1; else if (type == 5) n = 3; else if (type == 6) n = 2; else return vec2(st.y, 0.8);
for (int i = 0; i < N6; i++)
{
if (i >= n) break;
vec3 P = q; float S = st.w, w = 1.0;
if (type == 1) { P = p * (i < 2 ? 0.7 : (i == 2 ? 1.5 : 0.6)); S += i == 1 ? 4.0 : (i == 3 ? 1.0 : 0.0); }
else if (type == 2) { vec3 o = GemOctave(i < 3 ? i : i - 3); P = q * (i < 3 ? o.x : 0.5 * o.x); S += o.y + (i < 3 ? 0.0 : 9.0); w = o.z; }
else if (type == 3) { if (i == 1) { P = q * 2.7; S += 3.0; } }
else if (type == 5) S = 3.0 + 2.0 * float(i);
else if (type == 6) { if (i == 1) { P = q * 0.6; S += 2.0; } }
float v = w * GemNoise(P, S);
if (i == 0) X.x = v; else if (i == 1) X.y = v; else if (i == 2) X.z = v; else if (i == 3) Y.x = v; else if (i == 4) Y.y = v; else Y.z = v;
}
if (type == 1) { float a = sin(p.x * st.z + 3.0 * X.x), b = sin(p.y * st.z + 3.0 * X.y); return vec2(st.y * (0.45 * abs(a) + 0.45 * abs(b) + 0.35 * X.z), (a > b ? 0.8 : 2.3) + Y.x); }
if (type == 2) return vec2(st.y * (0.25 + X.x + X.y + X.z), 1.2 + 3.2 * (Y.x + Y.y + Y.z));
if (type == 3) return vec2(st.y * (0.25 + 0.9 * X.x * X.y * 2.0), 0.8 + 1.4 * X.x);
if (type == 4) return vec2(st.y, 6.28 * X.x + p.x * 0.6);
if (type == 6) return vec2(st.y * GemSmooth(0.2, 0.7, X.x), 0.8 + 1.4 * X.y);
vec3 c = floor(q + X * 1.4); return vec2(st.y, 6.28 * GemHash3(int(c.x), int(c.y), int(c.z), st.w));
}
float GemPlateCover(int pat, float u, float v, float r, float seed)
{
if (pat == P_SOLID || pat == P_HEXPLATE) return 1.0;
if (pat == P_TWIN) return 0.16;
if (pat == P_CAVITY)
{
float an = atan(v, u), edge = 0.60 + 0.34 * abs(fract(an * 1.7507 + 0.6 * GemNoise(vec3(an * 2.0, 0.0, 0.0), seed)) * 2.0 - 1.0);
return (1.0 - GemSmooth(edge - 0.02, edge, r)) * (0.10 + 0.80 * GemSmooth(edge - 0.16, edge - 0.06, r));
}
vec3 q = vec3(u, v, seed);
if (pat == P_DENDRITE)
{
float t = abs(v), arm = abs(fract(u * 9.0 + t * 7.0) - 0.5), reach = (1.0 - GemSat(r)) * 0.6;
return max(1.0 - GemSmooth(0.012, 0.022, t), t < reach ? 1.0 - GemSmooth(0.10, 0.18, arm) : 0.0) * (1.0 - GemSmooth(0.9, 1.0, r));
}
vec3 a = vec3(1.0, 0.0, 0.0), b = a, c = a;
if (pat == P_FEATHER) { a = vec3(3.0, 0.0, 3.0); b = vec3(5.0, 0.0, 1.0); }
else if (pat == P_FINGERPRINT) { a = vec3(2.0, 0.0, 3.0); b = vec3(2.2, 2.0, 3.0); c = vec3(34.0, 5.0, 1.0); }
else if (pat == P_VEIL) { a = vec3(2.4, 0.0, 3.0); b = vec3(6.0, 1.0, 3.0); c = vec3(13.0, 7.0, 3.0); }
else if (pat == P_FILLED) a = vec3(2.0, 0.0, 3.0);
else if (pat == P_SILK || pat == P_SILKDOTS) a = vec3(1.5, 0.0, 3.0);
else if (pat == P_WISP) { a = vec3(2.0, 0.0, 1.0); b = vec3(26.0, 0.0, 1.0); c = vec3(9.0, 2.0, 1.0); }
else if (pat == P_DOTS) { a = vec3(1.4, 0.0, 3.0); b = vec3(22.0, 0.0, 1.0); }
else if (pat == P_PORES) { a = vec3(16.0, 0.0, 1.0); b = vec3(2.2, 4.0, 3.0); }
else if (pat == P_DISC) a = vec3(14.0, 0.0, 1.0);
else return 0.0;
float A = 0.0, B = 0.0, C = 0.0;
for (int i = 0; i < N9; i++)
{
int g = i / 3, o = i - g * 3; vec3 k = g == 0 ? a : (g == 1 ? b : c); if (float(o) >= k.z) continue;
vec3 w = k.z < 2.0 ? vec3(1.0, 0.0, 1.0) : GemOctave(o), P = pat == P_WISP && g == 0 ? vec3(u, 0.0, 0.0) : q;
float n = w.z * GemNoise(P * (k.x * w.x), seed + k.y + w.y);
if (g == 0) A += n; else if (g == 1) B += n; else C += n;
}
if (pat == P_FEATHER) return (1.0 - GemSmooth(0.55, 0.95, r + 0.45 * (A - 0.5))) * (0.55 + 0.45 * (0.55 + 0.45 * sin((r + 0.12 * B) * 26.0)));
if (pat == P_FINGERPRINT) return (1.0 - GemSmooth(0.70, 1.0, r + 0.5 * (A - 0.5))) * GemSmooth(0.15, 0.55, sin((u * 0.8 + v) * 38.0 + B * 30.0)) * GemSmooth(0.38, 0.52, C);
if (pat == P_VEIL) return (1.0 - GemSmooth(0.55, 1.0, r + 0.7 * (A - 0.5))) * (1.0 - GemSmooth(0.02, 0.055, min(abs(B - 0.5), abs(C - 0.5) * 1.4)));
if (pat == P_FILLED) return 1.0 - GemSmooth(0.80, 1.0, r + 0.4 * (A - 0.5));
if (pat == P_WISP)
{
float w = 0.05 + 0.10 * A, band = 1.0 - GemSmooth(w * 0.4, w, abs(v - (0.32 * sin(u * 2.6 + seed) + 0.12 * sin(u * 6.1))));
return band * min(1.0, GemSmooth(0.52, 0.62, B) + 0.35 * GemSmooth(0.5, 0.8, C)) * (1.0 - GemSmooth(0.85, 1.0, r));
}
if (pat == P_DOTS) return (1.0 - GemSmooth(0.75, 1.0, r + 0.3 * (A - 0.5))) * (GemSmooth(0.72, 0.78, B) + 0.05);
if (pat == P_PORES) return min(1.0, GemSmooth(0.62, 0.68, A) * 0.8 + 1.0 - GemSmooth(0.012, 0.03, abs(B - 0.5)));
if (pat == P_DISC) return 0.55 + 0.45 * GemSmooth(0.80, 0.90, r) * GemSmooth(0.35, 0.5, A);
float most = 0.0;
for (int k = 0; k < N3; k++)
{
float an = 1.04719755 * float(k), s = u * cos(an) + v * sin(an), t = -u * sin(an) + v * cos(an), row = floor(t * 17.0);
float h = GemHash3(int(row), k, 17, seed), len = 0.10 + 0.75 * GemHash3(int(row), k, 5, seed), along = s / (len * 1.5) + h * 9.0, cell = floor(along);
if (GemHash3(int(row), int(cell), k + 3, seed) >= 0.42 || fract(along) >= 0.62) continue;
float off = abs(t * 17.0 - row - 0.2 - 0.6 * GemHash3(int(row), int(cell), k + 9, seed));
most = max(most, pat == P_SILKDOTS ? (1.0 - GemSmooth(0.08, 0.14, off)) * GemSmooth(0.52, 0.60, GemNoise(vec3(s * 24.0, row, float(k)), seed)) : 1.0 - GemSmooth(0.06, 0.11, off));
}
return most * (1.0 - GemSmooth(0.45, 1.0, r + 0.6 * (A - 0.5)));
}
bool GemSlab(float o, float d, float h, float3 n, GEM_INOUT(float) t0, GEM_INOUT(float) t1, GEM_INOUT(float3) n0, GEM_INOUT(float3) n1)
{
if (abs(d) < 1e-7f) { return abs(o) <= h; }
float s = d > 0.0f ? 1.0f : -1.0f;
float a = (-h * s - o) / d;
float b = (h * s - o) / d;
if (a > t0) { t0 = a; n0 = n * (-s); }
if (b < t1) { t1 = b; n1 = n * s; }
return t0 < t1;
}
bool GemSolid(int shape, float3 h, float3 o, float3 d, GEM_OUT(float) t0, GEM_OUT(float) t1, GEM_OUT(float3) n0, GEM_OUT(float3) n1)
{
t0 = -1e9f; t1 = 1e9f;
n0 = float3(0.0f, 0.0f, 1.0f); n1 = n0;
if (shape == S_ELLIPSOID || shape == S_CLOUD)
{
float3 oo = o / h; float3 dd = d / h;
float a = dot(dd, dd); float b = dot(oo, dd); float c = dot(oo, oo) - 1.0f;
float q = b * b - a * c;
if (q <= 0.0f) { return false; }
q = sqrt(q);
t0 = (-b - q) / a; t1 = (-b + q) / a;
n0 = normalize((oo + dd * t0) / h);
n1 = normalize((oo + dd * t1) / h);
return true;
}
if (shape == S_BOX)
{
if (!GemSlab(o.x, d.x, h.x, float3(1.0f, 0.0f, 0.0f), t0, t1, n0, n1)) { return false; }
if (!GemSlab(o.y, d.y, h.y, float3(0.0f, 1.0f, 0.0f), t0, t1, n0, n1)) { return false; }
return GemSlab(o.z, d.z, h.z, float3(0.0f, 0.0f, 1.0f), t0, t1, n0, n1);
}
if (shape == S_OCTA)
{
float3 oo = o / h; float3 dd = d / h;
float k = 0.57735f;
for (int i = 0; i < N4; i++)
{
float3 m = float3(k, (i == 1 || i == 3) ? -k : k, i >= 2 ? -k : k);
if (!GemSlab(dot(oo, m), dot(dd, m), k, normalize(m / h), t0, t1, n0, n1)) { return false; }
}
return true;
}
if (shape == S_HEXPRISM)
{
for (int i = 0; i < N3; i++)
{
float an = 1.04719755f * float(i);
float3 m = float3(cos(an) / h.x, sin(an) / h.y, 0.0f);
if (!GemSlab(dot(o, m), dot(d, m), 1.0f, normalize(m), t0, t1, n0, n1)) { return false; }
}
return GemSlab(o.z, d.z, h.z, float3(0.0f, 0.0f, 1.0f), t0, t1, n0, n1);
}
{
float a = d.y * d.y + d.z * d.z; float b = o.y * d.y + o.z * d.z; float c = o.y * o.y + o.z * o.z - h.y * h.y;
float q = b * b - a * c;
if (q <= 0.0f || a < 1e-9f) { return false; }
q = sqrt(q);
t0 = (-b - q) / a; t1 = (-b + q) / a;
float3 e0 = o + d * t0; float3 e1 = o + d * t1;
n0 = float3(0.0f, e0.y, e0.z) / h.y; n1 = float3(0.0f, e1.y, e1.z) / h.y;
return GemSlab(o.x, d.x, h.x, float3(1.0f, 0.0f, 0.0f), t0, t1, n0, n1);
}
}
float GemExit(float3 o, float3 d, GEM_OUT(float3) n, GEM_OUT(int) facet)
{
float best = 1e9f;
n = float3(0.0f, 0.0f, 1.0f); facet = -1;
int count = int(GemLoad(H_COUNT).x + 0.5f);
for (int i = 0; i < count; i++)
{
float4 pl = GemLoad(H_PLANES + i);
float dn = dot(GemXYZ(pl), d);
if (dn > 1e-6f)
{
float t = (pl.w - dot(GemXYZ(pl), o)) / dn;
if (t < best) { best = t; n = GemXYZ(pl); facet = i; }
}
}
float4 g = GemLoad(H_GIRDLE);
if (g.x > 0.0f)
{
float ox = o.x / g.x; float oy = o.y / g.y; float dx = d.x / g.x; float dy = d.y / g.y;
float a = dx * dx + dy * dy; float b = ox * dx + oy * dy; float c = ox * ox + oy * oy - 1.0f;
float q = b * b - a * c;
if (a > 1e-9f && q > 0.0f)
{
float t = (-b + sqrt(q)) / a;
if (t < best)
{
best = t; facet = 200;
n = normalize(float3((ox + dx * t) / g.x, (oy + dy * t) / g.y, 0.0f));
}
}
}
return max(best, 0.0f);
}
bool GemEnter(float3 o, float3 d, GEM_OUT(float) t, GEM_OUT(float3) n, GEM_OUT(int) facet)
{
float t0 = -1e9f; float t1 = 1e9f;
n = float3(0.0f, 0.0f, 1.0f); facet = -1; t = 0.0f;
int count = int(GemLoad(H_COUNT).x + 0.5f);
for (int i = 0; i < count; i++)
{
float4 pl = GemLoad(H_PLANES + i);
float dn = dot(GemXYZ(pl), d);
float k = pl.w - dot(GemXYZ(pl), o);
if (abs(dn) < 1e-7f) { if (k < 0.0f) { return false; } }
else
{
float h = k / dn;
if (dn < 0.0f) { if (h > t0) { t0 = h; n = GemXYZ(pl); facet = i; } }
else { t1 = min(t1, h); }
}
if (t0 > t1) { return false; }
}
float4 g = GemLoad(H_GIRDLE);
if (g.x > 0.0f)
{
float ox = o.x / g.x; float oy = o.y / g.y; float dx = d.x / g.x; float dy = d.y / g.y;
float a = dx * dx + dy * dy; float b = ox * dx + oy * dy; float c = ox * ox + oy * oy - 1.0f;
if (a < 1e-9f) { if (c > 0.0f) { return false; } }
else
{
float q = b * b - a * c;
if (q <= 0.0f) { return false; }
q = sqrt(q);
float a0 = (-b - q) / a; float a1 = (-b + q) / a;
if (a0 > t0) { t0 = a0; facet = 200; n = normalize(float3((ox + dx * a0) / g.x, (oy + dy * a0) / g.y, 0.0f)); }
t1 = min(t1, a1);
}
}
t = t0;
return t0 < t1;
}
float GemRough(int facet)
{
float4 g = GemLoad(H_GIRDLE);
if (facet == 200 || (float(facet) >= g.z && float(facet) < g.w)) { return GemLoad(H_CAXIS).w; }
return GemLoad(H_PATROT).z;
}
void GemFilm(vec3 q, float seed, int n, out vec3 rough, out float hue, out float glow, out float vein)
{
rough = vec3(0.0); hue = 0.0; glow = 0.0; vein = 0.0;
for (int i = 0; i < N10; i++)
{
if (i >= n) break;
vec3 o = i < 4 ? vec3(1.0, 0.0, 1.0) : GemOctave((i - 4) - (i > 6 ? 3 : 0)); float k = i < 3 ? 7.0 : (i == 3 ? 2.2 : (i < 7 ? 2.4 : 1.5)), s = i < 3 ? 3.0 * float(i) : (i == 3 ? 11.0 : (i < 7 ? 0.0 : 20.0));
float v = o.z * GemNoise(q * (k * o.x), seed + s + o.y);
if (i == 0) rough.x = v; else if (i == 1) rough.y = v; else if (i == 2) rough.z = v; else if (i == 3) hue = v; else if (i < 7) glow += v; else vein += v;
}
}
float GemPath(float3 o, float3 d, int ch, float dl, GEM_INOUT(uint) rng, GEM_OUT(float) hitStone)
{
float4 idx = GemLoad(H_INDEX);
float4 light2 = GemLoad(H_LIGHT2);
float4 cnt = GemLoad(H_COUNT);
float4 fl = GemLoad(H_FLUOR);
float4 fl2 = GemLoad(H_FLUOR2);
float4 abso = GemLoad(H_ABSO);
float4 abse = GemLoad(H_ABSE);
float4 patcol = GemLoad(H_PATCOL);
int patType = int(GemLoad(H_PAT).x + 0.5f);
float patK = GemLoad(H_PAT).z;
int nInc = int(cnt.y + 0.5f);
int maxB = int(cnt.z + 0.5f);
bool crossed = light2.z > 0.5f;
float slope = (idx.z - idx.x) * 0.25f;
float no = GemChan(GemXYZ(idx), ch) + slope * dl;
float nOut = light2.y;
hitStone = 0.0f;
float tIn; float3 n; int facet;
if (!GemEnter(o, d, tIn, n, facet))
{
if (crossed) { return 0.0f; }
return GemChan(GemEnv(GemToWorld(d)), ch) * GemLoad(H_AMBIENT).w;
}
hitStone = 1.0f;
float3 p = o + d * tIn; float3 surface = p; bool deep = false;
float side = GemRand(rng); if (Even) { side = Spare.y; } bool eray = side < 0.5f;
if (abso.w > 0.5f) { eray = abso.w > 1.5f; }
float dn = idx.w;
if (dn == 0.0f) { eray = false; }
float rad = 0.0f;
float thr = 1.0f;
float skin = GemRough(facet);
if (skin > 0.0f)
{
if (GemLoad(H_PATROT).z > 0.0f)
{
float lump = GemNoise(p * 2.2f, 11.0f) - 0.5f; float bead = GemNoise(p * 5.5f, 23.0f) - 0.5f;
n = normalize(n + float3(0.9f * lump + 0.35f * bead, 0.22f * sin(p.y * 17.0f + 5.0f * lump) + 0.6f * bead, 0.0f));
}
n = normalize(n + GemRandSphere(rng) * skin);
if (dot(n, d) >= -0.02f) { n = normalize(n - d * (dot(n, d) + 0.05f)); }
}
float groove = 0.0f; float lustre = 1.0f;
if (cnt.w > 0.5f)
{
for (int i = 0; i < nInc; i++)
{
int b0 = H_INCL + i * INCL_SIZE;
float4 ia = GemLoad(b0);
if (int(ia.x + 0.5f) == S_PLATE && int(ia.y + 0.5f) == M_FILM)
{
float4 ib = GemLoad(b0 + 1); float4 ic = GemLoad(b0 + 2); float4 id = GemLoad(b0 + 3); float4 ig = GemLoad(b0 + 5);
float3 w = cross(GemXYZ(ic), GemXYZ(id));
float3 q = p - GemXYZ(ib);
float dist = abs(dot(q, w)) / max(0.15f, sqrt(max(0.0f, 1.0f - dot(w, n) * dot(w, n))));
float r = length(float3(dot(q, GemXYZ(ic)) / ic.w, dot(q, GemXYZ(id)) / id.w, 0.0f));
float width = 0.006f * (0.5f + GemNoise(q * 9.0f, ia.w));
if (r < 1.0f && dist < width)
{
if (ig.y > 1.5f) { lustre = 0.72f; }
else { groove = 1.0f; }
}
}
}
}
float F = GemFresnel(-dot(d, n), nOut, no);
if (!crossed)
{
rad += thr * F * lustre * (1.0f - 0.85f * groove) * GemChan(GemEnv(GemToWorld(GemReflect(d, n))), ch);
}
if (fl.w > 0.5f)
{
deep = true;
}
thr *= (1.0f - F) * (1.0f - 0.7f * groove);
float nk = eray ? GemNe(d, no, dn) : no;
float3 k = GemRefract(d, n, nOut / nk);
if (eray) { nk = GemNe(k, no, dn); k = GemRefract(d, n, nOut / nk); }
float3 s = eray ? GemWalk(k, no, dn) : k;
p = p - n * 1e-4f;
float2 ret = float2(0.0f, 0.0f);
float lamScale = ch == 0 ? 0.87f : (ch == 1 ? 1.0f : 1.18f);
for (int bounce = 0; bounce < maxB; bounce++)
{
float3 ne; int fi;
float tx = GemExit(p, s, ne, fi);
int hit = -1; float th = tx; float3 hn = ne; float tOut = 0.0f; float3 hn1 = ne;
for (int i = 0; i < nInc; i++)
{
int b0 = H_INCL + i * INCL_SIZE;
float4 ia = GemLoad(b0);
float4 ib = GemLoad(b0 + 1);
float3 oc = p - GemXYZ(ib);
float bq = dot(oc, s);
float cq = dot(oc, oc) - ia.z * ia.z;
if (bq * bq - cq < 0.0f || (cq > 0.0f && bq > 0.0f)) { continue; }
float4 ic = GemLoad(b0 + 2);
float4 id = GemLoad(b0 + 3);
float3 u = GemXYZ(ic); float3 v = GemXYZ(id); float3 w = cross(u, v);
float3 lo = float3(dot(oc, u), dot(oc, v), dot(oc, w));
float3 ld = float3(dot(s, u), dot(s, v), dot(s, w));
int shape = int(ia.x + 0.5f);
if (shape == S_PLATE)
{
if (abs(ld.z) < 1e-6f) { continue; }
float t = -lo.z / ld.z;
float x = lo.x + ld.x * t; float y = lo.y + ld.y * t;
if (ib.w > 0.0f)
{
float wob = ib.w * (GemNoise(float3(x * 1.6f, y * 1.6f, 0.0f), ia.w) - 0.5f);
t = (wob - lo.z) / ld.z; x = lo.x + ld.x * t; y = lo.y + ld.y * t;
}
if (t < 1e-4f || t >= th) { continue; }
float rr = length(float3(x / ic.w, y / id.w, 0.0f));
if (rr >= 1.0f) { continue; }
float4 ig = GemLoad(b0 + 5);
int pat = int(GemLoad(b0 + 4).w + 0.5f);
if (pat == P_HEXPLATE)
{
float hx = max(abs(x / ic.w), max(abs(x / ic.w * 0.5f + y / id.w * 0.866f), abs(x / ic.w * 0.5f - y / id.w * 0.866f)));
if (hx > 0.866f) { continue; }
}
float cov = GemPlateCover(pat, x, y, rr, ia.w) * ig.w;
if (GemRand(rng) >= cov) { continue; }
th = t; hit = i; hn = w * (ld.z > 0.0f ? -1.0f : 1.0f);
}
else
{
float t0; float t1; float3 n0; float3 n1;
float3 h = float3(ic.w, id.w, ib.w);
if (!GemSolid(shape, h, lo, ld, t0, t1, n0, n1)) { continue; }
if (shape == S_CLOUD)
{
float a0 = max(t0, 1e-4f); float a1 = min(t1, th);
if (a1 <= a0) { continue; }
float tm = lerp(a0, a1, GemRand(rng));
float3 m = (lo + ld * tm) / h;
float dens = GemLoad(b0 + 5).w * GemSat(1.0f - dot(m, m)) * (0.35f + 1.3f * GemNoise((lo + ld * tm) * 5.0f, ia.w));
float tc = a0 - log(max(1e-6f, GemRand(rng))) / max(1e-5f, dens);
if (tc < a1) { th = tc; hit = i; hn = s * (-1.0f); }
continue;
}
if (t0 < 1e-4f || t0 >= th) { continue; }
th = t0; hit = i; tOut = t1;
hn = u * n0.x + v * n0.y + w * n0.z;
hn1 = u * n1.x + v * n1.y + w * n1.z;
}
}
{
float along = GemRand(rng); float dense = patK;
if (patType == 11)
{
float reach = min(0.5f * th, 1.0f * GemLoad(H_PATDIR).w);
dense = patK * 2.0f * reach / max(th, 1e-5f);
along = (along < 0.5f ? 2.0f * along * reach : th - (2.0f * along - 1.0f) * reach) / max(th, 1e-5f);
}
float3 m = deep ? surface : p + s * (th * along); int ft = int(fl2.w + 0.5f); float pv = 0.0f; float fm = 0.0f;
for (int k2 = 0; k2 < N2; k2++) { int ty = k2 == 0 ? (deep ? 0 : patType) : ft; if (ty > 0) { float g = GemPattern(m, ty); if (k2 == 0) pv = g; else fm = g; } }
if (deep) { return rad + lerp(GemChan(GemXYZ(fl), ch), GemChan(GemXYZ(fl2), ch), fm) * (0.55f + 0.45f * abs(dot(n, d))); }
float ab = GemChan(eray ? GemXYZ(abse) : GemXYZ(abso), ch) + dense * pv * GemChan(GemXYZ(patcol), ch);
float em = GemChan(GemXYZ(fl), ch);
if (em > 0.0f || GemChan(GemXYZ(fl2), ch) > 0.0f)
{
rad += thr * th * 0.25f * lerp(em, GemChan(GemXYZ(fl2), ch), fm);
}
thr *= exp(-ab * th);
if (crossed)
{
for (int j = 0; j < N6; j++)
{
float2 st = GemStrain(p + s * (th * (float(j) + GemRand(rng)) / 6.0f));
ret.x += st.x * cos(st.y) * th / 6.0f;
ret.y += st.x * sin(st.y) * th / 6.0f;
}
if (dn != 0.0f)
{
float cc = dot(s, GemXYZ(GemLoad(H_CAXIS)));
float g = 11400.0f * abs(dn) * (1.0f - cc * cc) * th;
float3 cw = GemToWorld(GemXYZ(GemLoad(H_CAXIS)));
float an = 2.0f * atan2(cw.y, cw.x);
ret.x += g * cos(an); ret.y += g * sin(an);
}
}
if (abse.w > 0.0f)
{
float tc = -log(max(1e-6f, GemRand(rng))) / abse.w;
if (tc < th) { p = p + s * tc; s = normalize(s * 0.6f + GemRandSphere(rng)); k = s; continue; }
}
}
if (hit < 0)
{
float dull = GemRough(fi);
if (dull > 0.0f)
{
ne = normalize(ne + GemRandSphere(rng) * dull);
if (dot(ne, s) < 0.05f) { ne = normalize(ne + s * (0.1f - dot(ne, s))); }
}
float ni = eray ? GemNe(k, no, dn) : no;
float ci = dot(k, ne);
if (ci <= 0.0f) { ci = 1e-3f; }
float Fi = GemFresnel(ci, ni, nOut);
if (Fi < 1.0f)
{
float3 od = GemRefract(k, ne * (-1.0f), ni / nOut);
float e = GemChan(GemEnv(GemToWorld(od)), ch);
if (crossed)
{
float g = length(float3(ret.x, ret.y, 0.0f)) * lamScale;
float an = atan2(ret.y, ret.x) - 2.0f * light2.w;
float sg = sin(0.5f * g); float sa = sin(an);
sg = sg * sg;
if (GemLoad(H_STRAIN).x > 5.5f) { sg = 0.05f * sg / (sg + 0.05f); }
e = e * (sg * sa * sa + 0.0002f);
}
rad += thr * (1.0f - Fi) * e;
}
thr *= Fi;
if (thr < 0.004f) { break; }
p = p + s * tx - ne * 1e-4f;
k = normalize(GemReflect(k, ne));
s = eray ? GemWalk(k, no, dn) : k;
continue;
}
{
int b0 = H_INCL + hit * INCL_SIZE;
float4 ia = GemLoad(b0);
float4 ie = GemLoad(b0 + 4);
float4 ig = GemLoad(b0 + 5);
int mat = int(ia.y + 0.5f);
float3 q = p + s * th;
float ni = GemChan(GemXYZ(ig), ch) + (ig.z - ig.x) * 0.25f * dl;
float col = GemChan(GemXYZ(ie), ch);
if (dot(hn, s) > 0.0f) { hn = hn * (-1.0f); }
if (mat == M_FILM)
{
int fp = int(ie.w + 0.5f);
float rough = (fp == P_FINGERPRINT || fp == P_VEIL || fp == P_SILKDOTS) ? 1.1f : 0.05f;
float glow = GemLoad(H_PATROT).y; float3 fr; float fh; float fg; float fv; GemFilm(q, ia.w, fp == P_FILLED ? 10 : (fp == P_SILK ? 0 : 3), fr, fh, fg, fv);
if (fp == P_FILLED && glow > 0.0f)
{
rad += thr * glow * GemChan(float3(0.75f, 0.85f, 1.0f), ch) * (0.15f + 0.85f * (1.0f - GemSmooth(0.02f, 0.07f, abs(fg - 0.5f))));
}
float3 hr = normalize(hn + (fr - float3(0.5f, 0.5f, 0.5f)) * (fp == P_SILK ? 0.0f : 0.30f) + GemRandSphere(rng) * rough);
if (dot(hr, s) > -0.02f) { hr = hn; }
float R = GemFresnel(-dot(s, hr), no, ni);
R = 2.0f * R / (1.0f + R);
if (fp == P_FILLED)
{
float hue = GemSmooth(0.30f, 0.80f, -dot(s, hr) + 0.5f * (fh - 0.5f));
float tint = ch == 0 ? 0.35f + 1.3f * hue : (ch == 1 ? 0.5f + 0.9f * hue : 0.25f + 1.6f * (1.0f - hue));
R = min(0.85f, R * 9.0f * lerp(1.0f, tint, GemSmooth(0.02f, 0.10f, ig.z - ig.x)));
float vein = 1.0f - GemSmooth(0.010f, 0.026f, abs(fv - 0.5f));
if (GemRand(rng) < vein * 0.8f) { R = 0.75f; hr = normalize(hn + GemRandSphere(rng) * 0.9f); if (dot(hr, s) > -0.02f) { hr = hn; } }
}
if (GemRand(rng) < R) { s = normalize(GemReflect(s, hr)); p = q + hn * 1e-4f; thr *= 0.97f; }
else { p = q - hn * 1e-4f; thr *= col; }
if (dot(s, hn) < 0.0f) { p = q - hn * 1e-4f; }
k = s;
}
else if (mat == M_METAL)
{
float3 hr = normalize(hn + GemRandSphere(rng) * ie.w * 0.6f);
s = normalize(GemReflect(s, hr));
if (dot(s, hn) < 0.05f) { s = normalize(s + hn * 0.2f); }
thr *= col; p = q + hn * 1e-4f; k = s;
}
else if (mat == M_DARK)
{
thr *= col;
s = normalize(hn + GemRandSphere(rng)); p = q + hn * 1e-4f; k = s;
}
else if (mat == M_SCATTER)
{
thr *= col;
s = GemRandSphere(rng); p = q + s * 1e-4f; k = s;
}
else
{
float Fd = GemFresnel(-dot(s, hn), no, ni);
if (GemRand(rng) < Fd) { s = normalize(GemReflect(s, hn)); p = q + hn * 1e-4f; }
else
{
float3 di = GemRefract(s, hn, no / ni);
float3 lu = GemXYZ(GemLoad(b0 + 2)); float3 lv = GemXYZ(GemLoad(b0 + 3)); float3 lw = cross(lu, lv);
float3 h = float3(GemLoad(b0 + 2).w, GemLoad(b0 + 3).w, GemLoad(b0 + 1).w);
float3 q0 = q - hn * 1e-5f;
for (int j = 0; j < N4; j++)
{
float3 oc = q0 - GemXYZ(GemLoad(b0 + 1));
float a0; float a1; float3 m0; float3 m1;
bool ok = GemSolid(int(ia.x + 0.5f), h, float3(dot(oc, lu), dot(oc, lv), dot(oc, lw)), float3(dot(di, lu), dot(di, lv), dot(di, lw)), a0, a1, m0, m1);
if (!ok || a1 < 0.0f) { a1 = 0.0f; m1 = float3(0.0f, 0.0f, 1.0f); }
float3 no1 = lu * m1.x + lv * m1.y + lw * m1.z;
q0 = q0 + di * a1;
thr *= exp(-(1.0f - col) * 14.0f * a1);
float cc = max(1e-3f, dot(di, no1));
float Fo = GemFresnel(cc, ni, no);
if (Fo < 1.0f && (GemRand(rng) >= Fo || j == 3))
{
s = GemRefract(di, no1 * (-1.0f), ni / no);
p = q0 + no1 * 1e-4f;
break;
}
di = normalize(GemReflect(di, no1));
q0 = q0 - no1 * 1e-5f;
s = di; p = q0;
}
}
k = s;
}
if (thr < 0.004f) { break; }
}
}
return rad;
}
float4 GemMicroscope(float px, float py, uint pixelSeed, int sampleIndex)
{
float4 cam = GemLoad(H_CAM);
uint rng = GemHash(pixelSeed ^ GemHash(uint(sampleIndex) * 9781u + uint(int(cam.w))));
float a = GemRand(rng); float r = GemRand(rng); if (Even) { a = Lens.x; r = Lens.y; } a *= 2.0f * GEM_PI; r = sqrt(r) * cam.y;
float3 dw = normalize(float3(r * cos(a), r * sin(a), -1.0f));
float3 fw = float3(px * cam.z + GemLoad(H_ROT0).w, py * cam.z + GemLoad(H_ROT1).w, cam.x);
float3 ow = fw - dw * ((40.0f - cam.x) / (-dw.z)) - float3(0.0f, 0.0f, GemLoad(H_ROT2).w);
float3 o = GemToStone(ow);
float3 d = GemToStone(dw);
float dl = GemRand(rng); if (Even) { dl = Spare.x; } dl = dl * 2.0f - 1.0f;
float h = 0.0f;
return float4(float3(GemPath(o, d, Channel, dl, rng, h)), h);
}
`;

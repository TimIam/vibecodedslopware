// Web versions of four functions of GemOptics.ush. They give the same numbers with far less text after inlining:
// Windows browsers use a Direct3D compiler that pastes every call in place, and needed most of a minute for the originals.
// sync.mjs puts them in place of the originals. check-pictures.mjs compares the result with the original shader.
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
	// first what noise is wanted: two sums, each one octave or three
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
	// up to three sums of noise: scale, seed, octaves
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
	// rutile needles in three directions; heating breaks them into dots and dashes that keep the old directions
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
// The noise a crack's film needs, in one loop: roughness of its face, turn of its flash, and for glass fillers the chalky glow and empty veins.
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

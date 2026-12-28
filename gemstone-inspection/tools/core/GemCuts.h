#pragma once
#include "GemTypes.h"

namespace Gem
{
enum class Cut
{
	RoundBrilliant, OvalMixed, CushionMixed, EmeraldStep,
	// from before the brilliant, oldest first
	PointCut, TableCut, RoseCut, OldSingle, OldMine, OldEuropean,
	// later shapes
	OvalBrilliant, Pear, Marquise, Princess, Asscher, Baguette,
	// never cut at all
	Rough,
	Count
};
const int CutCount = (int)Cut::Count;

// For the parcel paper and the handbook. source: the C list in Docs/research/cuts.md
struct CutInfo { const char* key; const char* name; const char* when; const char* about; const char* source; };
inline const CutInfo& Info(Cut c)
{
	static const CutInfo t[CutCount] = {
		{ "round", "round brilliant", "1919 onwards", "Fifty-seven or fifty-eight facets at angles worked out to send light back to the eye. The commonest diamond cut today.", "C2" },
		{ "oval", "oval, mixed cut", "Usual for coloured stones today", "A brilliant crown over a pavilion cut in steps, which keeps weight and depth of colour.", "general" },
		{ "cushion", "cushion, mixed cut", "Usual for coloured stones today", "The oval's squarer relation, with the same stepped pavilion.", "general" },
		{ "emerald", "emerald cut", "20th century name, older idea", "Long steps and cut-off corners. The open table hides nothing, and the missing corners spare a brittle crystal.", "general" },
		{ "point", "point cut", "From the 1300s", "The diamond crystal itself, an eight-sided octahedron, with its faces ground and polished. No table.", "C1 C2" },
		{ "table", "table cut", "From the 1400s", "A point cut with its tip ground away to a flat table, and often a small flat culet below. In its day ruby and sapphire were liked better, because diamonds cut this way looked dark.", "C1 C2" },
		{ "rose", "rose cut", "From the 1500s", "A flat back and a dome of triangles, up to twenty-four of them. No pavilion, so light goes straight through.", "C1 C2" },
		{ "single", "old single cut", "From the 1600s", "A table cut with its four corners faceted too: eight facets round the table, eight below. Also called the eight cut.", "C1 C2" },
		{ "oldmine", "old mine cut", "1700s and 1800s", "The brilliant's pattern on a cushion outline, shaped by eye: high crown, small table, and a culet so large it shows as a hole in the middle.", "C1 C2 C3" },
		{ "oldeuro", "old European cut", "About 1890 to 1930", "Round at last, but still with a high crown, a small table and an open culet. The modern brilliant came straight out of it.", "C1 C2 C3" },
		{ "ovalbrilliant", "oval brilliant", "Modern", "The round brilliant, stretched.", "general" },
		{ "pear", "pear brilliant", "Modern form of an old shape", "One end round, the other a point.", "general" },
		{ "marquise", "marquise", "From the 1700s", "A boat shape with a point at each end.", "general" },
		{ "princess", "princess cut", "Late 1900s", "Square with sharp corners. Rows of chevrons below give it a brilliant's sparkle.", "general" },
		{ "asscher", "Asscher cut", "From 1902", "A square emerald cut with a high crown and wide corners. The steps run in rings, like a hall of mirrors.", "general" },
		{ "baguette", "baguette", "20th century", "A narrow bar with four sides and a few plain steps.", "general" },
		{ "rough", "not cut", "", "A piece as it came out of the machine.", "R1" } };
	return t[(int)c];
}

struct CutSpec
{
	Cut cut = Cut::RoundBrilliant;
	float radius = 3.25f;       // mm, half the longest girdle diameter
	float aspect = 1.0f;        // width / length
	float table = 0.57f;        // fraction of the diameter
	float crown = 34.5f;        // degrees
	float pavilion = 40.8f;     // degrees
	float girdle = 0.035f;      // thickness, fraction of the diameter
	float star = 0.52f;
	float lower = 0.77f;
	float culet = 0.012f;       // height cut off the point, fraction of the radius
	uint32_t seed = 1;          // for a piece with no regular shape
};

// Typical proportions. Old cuts are steep and small-tabled, with a culet that can be seen.
inline CutSpec UsualSpec(Cut cut)
{
	CutSpec c; c.cut = cut;
	auto set = [&](float aspect, float table, float crown, float pavilion, float girdle, float culet) { c.aspect = aspect; c.table = table; c.crown = crown; c.pavilion = pavilion; c.girdle = girdle; c.culet = culet; };
	switch (cut)
	{
	case Cut::OvalMixed: case Cut::CushionMixed: set(0.83f, 0.58f, 35, 43, 0.035f, 0.02f); break;
	case Cut::EmeraldStep: set(0.74f, 0.58f, 35, 43, 0.035f, 0); break;
	case Cut::PointCut: set(0.98f, 0, 53, 53, 0.02f, 0); break;
	case Cut::TableCut: set(0.90f, 0.62f, 45, 45, 0.03f, 0.16f); break;
	case Cut::RoseCut: set(0.96f, 0, 38, 0, 0.05f, 0); break;
	case Cut::OldSingle: set(0.95f, 0.56f, 42, 44, 0.03f, 0.12f); break;
	case Cut::OldMine: set(0.92f, 0.46f, 40, 43, 0.03f, 0.11f); c.star = 0.42f; c.lower = 0.50f; break;
	case Cut::OldEuropean: set(1, 0.47f, 37.5f, 41.5f, 0.025f, 0.07f); c.star = 0.42f; c.lower = 0.52f; break;
	case Cut::OvalBrilliant: set(0.72f, 0.57f, 35, 41, 0.035f, 0.012f); break;
	case Cut::Pear: set(0.66f, 0.56f, 35, 42, 0.035f, 0.012f); break;
	case Cut::Marquise: set(0.52f, 0.56f, 35, 42, 0.035f, 0.012f); break;
	case Cut::Princess: set(1, 0.68f, 34, 40, 0.035f, 0); break;
	case Cut::Asscher: set(1, 0.52f, 37, 43, 0.035f, 0); break;
	case Cut::Baguette: set(0.42f, 0.62f, 34, 42, 0.04f, 0); break;
	case Cut::Rough: set(0.82f, 0, 0, 0, 0, 0); break;
	default: break;
	}
	return c;
}

struct CutShape
{
	std::vector<Plane> planes;
	float rx = 0, ry = 0;       // girdle ellipse
	float top = 0, bottom = 0;  // z of table and culet
	float halfGirdle = 0;
	float reach = 0;            // to the farthest corner, seen from above
	bool stepped = false;       // girdle made of planes, not an ellipse: rx and ry are half its length and width
	int ground = 0, groundEnd = 0;   // which planes are an unpolished girdle
	float skin = 0;             // roughness of every other face: only a piece that was never polished has any
	bool Inside(const Vec3& p, float margin) const
	{
		for (const Plane& k : planes) if (Dot(k.n, p) > k.d - margin) return false;
		if (rx > 0 && !stepped)
		{
			float ax = p.x / std::max(0.01f, rx - margin), ay = p.y / std::max(0.01f, ry - margin);
			if (ax * ax + ay * ay > 1) return false;
		}
		return true;
	}
};

inline Plane PlaneThrough(const Vec3& a, const Vec3& b, const Vec3& c)
{
	Vec3 n = Normalize(Cross(b - a, c - a));
	if (Dot(n, a) < 0) n = -n;
	return Plane{ n, Dot(n, a) };
}

// Cuts with straight sides: emerald and Asscher, and the plainer ones that came long before them.
// sides: 4 or 8. Each tier goes up (or down) from the girdle: its slope, and how far in it reaches.
struct Tier { float degrees, in; };
inline CutShape BuildSteps(const CutSpec& c, int sides, float cornerCut, const std::vector<Tier>& crown, const std::vector<Tier>& below)
{
	CutShape s; const float A = c.aspect, corner = cornerCut * A, g = c.girdle, R = c.radius; std::vector<Plane> pl;
	// a ring of sloping facets through the outline drawn in by `in` at height z
	auto ring = [&](float degrees, float in, float z, float up)
	{
		const float sp = std::sin(Deg(degrees)), cp = std::cos(Deg(degrees));
		for (int i = 0; i < 8; i += 8 / sides)
		{
			const float a = i * Pi / 4, far = i % 4 == 0 ? 1.0f : (i % 4 == 2 ? A : (1 + A - corner) * 0.70711f);
			pl.push_back(Plane{ Vec3(sp * std::cos(a), sp * std::sin(a), cp * up), sp * (far - in) + cp * up * z });
		}
	};
	ring(90, 0, 0, 1);
	float in = 0, z = g; for (const Tier& t : crown) { ring(t.degrees, in, z, 1); in += A * t.in; z += A * t.in * std::tan(Deg(t.degrees)); }
	if (in < A - 0.001f) pl.push_back(Plane{ Vec3(0, 0, 1), z });
	s.top = z * R;
	in = 0; z = -g; for (const Tier& t : below) { ring(t.degrees, in, z, -1); in += A * t.in; z -= A * t.in * std::tan(Deg(t.degrees)); }
	if (in < A - 0.001f) pl.push_back(Plane{ Vec3(0, 0, -1), -z });
	s.bottom = z * R;
	s.rx = R; s.ry = R * A; s.halfGirdle = g * R; s.stepped = true;
	for (const Plane& p : pl) s.planes.push_back(Plane{ p.n, p.d * R });
	return s;
}

// Rose cut: a flat back, six triangles round the point and eighteen below them.
inline CutShape BuildRose(const CutSpec& c)
{
	CutShape s; const float g = c.girdle, h = std::tan(Deg(c.crown)), R = c.radius, A = c.aspect; std::vector<Plane> pl;
	auto at = [&](float r, float a, float z) { return Vec3(r * std::cos(a), r * std::sin(a), z); };
	const Vec3 tip(0, 0, g + h * 0.66f); const float ring = 0.56f, lift = g + h * 0.52f;
	for (int i = 0; i < 6; i++)
	{
		const float a = i * Pi / 3, m = a + Pi / 6, b = a + Pi / 3; const Vec3 p0 = at(ring, a, lift), p1 = at(ring, b, lift), low = at(1, m, g);
		pl.push_back(PlaneThrough(tip, p0, p1)); pl.push_back(PlaneThrough(p0, p1, low)); pl.push_back(PlaneThrough(p0, at(1, a, g), low)); pl.push_back(PlaneThrough(p1, low, at(1, b, g)));
	}
	pl.push_back(Plane{ Vec3(0, 0, -1), g });
	for (const Plane& p : pl) { const Vec3 n(p.n.x / R, p.n.y / (R * A), p.n.z / R); const float l = Length(n); s.planes.push_back(Plane{ n * (1 / l), p.d / l }); }
	s.rx = R; s.ry = R * A; s.top = tip.z * R; s.bottom = -g * R; s.halfGirdle = g * R; return s;
}

// Princess cut. Every facet starts in a corner and ends on the middle line of a side, where the profile bends.
inline CutShape BuildPrincess(const CutSpec& c)
{
	CutShape s; const float g = c.girdle, W = 0.80f, R = c.radius, tc = std::tan(Deg(c.crown)), tp = std::tan(Deg(c.pavilion)); std::vector<Plane> pl;
	const float up[3][2] = { { W, g }, { W * 0.86f, g + W * 0.14f * tc * 1.35f }, { W * c.table, g + W * (0.14f * 1.35f + 0.86f - c.table) * tc } };
	const float down[5][2] = { { W, -g }, { W * 0.80f, -g - W * 0.20f * tp * 1.75f }, { W * 0.52f, -g - W * (0.35f + 0.28f * 1.22f) * tp }, { W * 0.25f, -g - W * (0.35f + 0.3416f + 0.27f) * tp }, { 0, -g - W * (0.35f + 0.3416f + 0.27f + 0.25f * 0.86f) * tp } };
	for (int i = 0; i < 4; i++)
	{
		const float a = i * Pi / 2; const Vec3 u(std::cos(a), std::sin(a), 0), v(-std::sin(a), std::cos(a), 0);
		pl.push_back(Plane{ u, W });
		auto fan = [&](const float (*q)[2], int n)
		{
			const Vec3 z0(0, 0, q[0][1]), left = u * W + v * W + z0, right = u * W - v * W + z0;
			for (int k = 0; k + 1 < n; k++) { const Vec3 p = u * q[k][0] + Vec3(0, 0, q[k][1]), e = u * q[k + 1][0] + Vec3(0, 0, q[k + 1][1]); if (k == 0) pl.push_back(PlaneThrough(left, right, e)); else { pl.push_back(PlaneThrough(left, p, e)); pl.push_back(PlaneThrough(right, p, e)); } }
		};
		fan(up, 3); fan(down, 5);
	}
	pl.push_back(Plane{ Vec3(0, 0, 1), up[2][1] });
	for (const Plane& p : pl) s.planes.push_back(Plane{ p.n, p.d * R });
	s.rx = s.ry = W * R; s.top = up[2][1] * R; s.bottom = down[4][1] * R; s.halfGirdle = g * R; s.stepped = true; return s;
}

// A brilliant on an outline that is no ellipse. The outline is given by how far it reaches in each direction (its support),
// and by its distance from the middle.
inline CutShape BuildFancy(const CutSpec& c)
{
	CutShape s; const float A = c.aspect, g = c.girdle, R = c.radius; const bool pear = c.cut == Cut::Pear, boat = c.cut == Cut::Marquise; std::vector<Plane> pl;
	const float bow = (1 + A * A) / (2 * A);          // radius of a marquise's two arcs
	auto reach = [&](float a) -> float
	{
		const float x = std::cos(a), y = std::fabs(std::sin(a));
		if (boat) { const float side = bow - (bow - A) * y; return y * bow > bow - A ? side : std::fabs(x); }
		if (pear)
		{
			// a round end at the left, tapering in a gentle curve to a point at the right
			float far = 0; for (int i = 0; i <= 32; i++) { const float t = i / 32.0f; far = std::max(far, (A - 1 + (2 - A) * t) * x + A * (1 - std::pow(t, 1.75f))); } return far;
		}
		return std::pow(std::pow(std::fabs(x), 1.45f) + std::pow(A * y, 1.45f), 1 / 1.45f);      // a square with full, round sides
	};
	const int N = 32; float far[N]; for (int i = 0; i < N; i++) far[i] = reach(i * 2 * Pi / N);
	const float mid = pear ? (A - 1) * 0.72f : 0;     // the culet lies under the widest part
	auto edge = [&](float a) -> float { float d = 99; for (int i = 0; i < N; i++) { const float k = std::cos(i * 2 * Pi / N - a); if (k > 0.05f) d = std::min(d, (far[i] - mid * std::cos(i * 2 * Pi / N)) / k); } return d; };
	auto at = [&](float r, float a, float z) { const float d = r * edge(a); return Vec3(mid + d * std::cos(a), d * std::sin(a), z); };
	s.ground = 0; for (int i = 0; i < N; i++) pl.push_back(Plane{ Vec3(std::cos(i * 2 * Pi / N), std::sin(i * 2 * Pi / N), 0), far[i] }); s.groundEnd = N;
	const float high = g + (1 - c.table) * std::tan(Deg(c.crown)) * std::sqrt(A), deep = -g - std::tan(Deg(c.pavilion)) * std::sqrt(A);
	const Vec3 tip(mid, 0, deep);
	auto half = [&](float up, float inner, float flat, float share)
	{
		// mains hold a point of the girdle and lie level along it; the small ones are fitted between them
		Plane main[8]; float ang[8];
		for (int i = 0; i < 8; i++) { ang[i] = i * Pi / 4; const Vec3 e = at(1, ang[i], up * g), t = up > 0 ? at(inner, ang[i], flat) : tip, along = at(1, ang[i] + 0.2f, up * g) - at(1, ang[i] - 0.2f, up * g); main[i] = PlaneThrough(e, t, e + along); pl.push_back(main[i]); }
		for (int i = 0; i < 8; i++)
		{
			const float m = ang[i] + Pi / 8, b = ang[i] + Pi / 4; const Plane& p = main[i], & q = main[(i + 1) % 8]; Vec3 st = at(share, m, 0);
			const float zp = (p.d - p.n.x * st.x - p.n.y * st.y) / p.n.z, zq = (q.d - q.n.x * st.x - q.n.y * st.y) / q.n.z; st.z = up > 0 ? std::min(zp, zq) : std::max(zp, zq);
			if (up > 0) pl.push_back(PlaneThrough(at(inner, ang[i], flat), at(inner, b, flat), st));
			pl.push_back(PlaneThrough(st, at(1, ang[i], up * g), at(1, m, up * g))); pl.push_back(PlaneThrough(st, at(1, m, up * g), at(1, b, up * g)));
		}
	};
	const float c22 = std::cos(Pi / 8);
	half(1, c.table, high, c.table * c22 + c.star * (1 - c.table * c22)); half(-1, 0, 0, 1 - c.lower);
	pl.push_back(Plane{ Vec3(0, 0, 1), high }); pl.push_back(Plane{ Vec3(0, 0, -1), -(deep + c.culet) });
	for (const Plane& p : pl) s.planes.push_back(Plane{ p.n, p.d * R });
	s.rx = R; s.ry = R * A; s.top = high * R; s.bottom = (deep + c.culet) * R; s.halfGirdle = g * R; s.stepped = true; return s;
}

// A sintered piece: a low, uneven slab, built up in layers and never ground or polished.
inline CutShape BuildRough(const CutSpec& c)
{
	CutShape s; Rng r(c.seed); const float R = c.radius, A = c.aspect, T = 0.40f;
	auto side = [&](int n, float lo, float hi, float zed) { for (int i = 0; i < n; i++) { const float a = (i + r.Range(0.15f, 0.85f)) * 2 * Pi / n, t = Deg(r.Range(lo, hi)); const Vec3 m(std::sin(t) * std::cos(a), std::sin(t) * std::sin(a), std::cos(t) * zed); const float e = std::sqrt(m.x * m.x + A * A * m.y * m.y) * r.Range(0.84f, 0.97f); s.planes.push_back(Plane{ m, (e + std::fabs(m.z) * T * r.Range(0.72f, 0.95f)) * R }); } };
	side(17, 80, 90, 1); side(17, 50, 70, 1); side(15, 48, 68, -1); side(9, 22, 40, 1); side(7, 20, 38, -1); side(4, 6, 14, 1);
	s.planes.push_back(Plane{ Vec3(0, 0, 1), T * R }); s.planes.push_back(Plane{ Vec3(0, 0, -1), T * R });
	s.rx = R; s.ry = R * A; s.top = T * R; s.bottom = -T * R; s.halfGirdle = 0.1f * R; s.stepped = true; s.skin = 0.10f; return s;
}

// Built on a unit circle, then scaled. Scaling a plane n.p<=d by S gives (n/S).p<=d.
inline CutShape ShapeOf(const CutSpec& c)
{
	{
		// crown and pavilion in steps, as fractions of half the width; what is left over is the table or the culet
		const float k = (1 - c.table) / 3, cr = c.crown, pa = c.pavilion;
		switch (c.cut)
		{
		case Cut::EmeraldStep: return BuildSteps(c, 8, 0.30f, { { cr + 11, k }, { cr, k }, { cr - 11, k } }, { { pa + 13, 0.28f }, { pa + 3, 0.32f }, { pa - 4, 0.40f } });
		case Cut::Asscher: return BuildSteps(c, 8, 0.56f, { { cr + 13, k }, { cr + 2, k }, { cr - 9, k } }, { { pa + 13, 0.28f }, { pa + 3, 0.32f }, { pa - 4, 0.38f } });
		case Cut::Baguette: return BuildSteps(c, 4, 0, { { cr + 8, k * 1.5f }, { cr - 8, k * 1.5f } }, { { pa + 10, 0.36f }, { pa - 2, 0.64f } });
		case Cut::PointCut: return BuildSteps(c, 4, 0, { { cr, 0.995f } }, { { pa, 0.995f } });
		case Cut::TableCut: return BuildSteps(c, 4, 0, { { cr, 1 - c.table } }, { { pa, 1 - c.culet } });
		case Cut::OldSingle: return BuildSteps(c, 8, 0.50f, { { cr, 1 - c.table } }, { { pa, 1 - c.culet } });
		case Cut::RoseCut: return BuildRose(c);
		case Cut::Princess: return BuildPrincess(c);
		case Cut::OldMine: case Cut::Pear: case Cut::Marquise: return BuildFancy(c);
		case Cut::Rough: return BuildRough(c);
		default: break;
		}
	}
	CutShape s;
	const float g = c.girdle;                       // half thickness on a unit radius = fraction of diameter
	const float tc = std::tan(Deg(c.crown)), tp = std::tan(Deg(c.pavilion));
	const float q = Pi / 8.0f, c22 = std::cos(q);
	const float ht = g + (1.0f - c.table) * tc;
	std::vector<Plane> pl;
	pl.push_back(Plane{ Vec3(0, 0, 1), ht });
	auto at = [](float r, float a, float z) { return Vec3(r * std::cos(a), r * std::sin(a), z); };
	for (int i = 0; i < 8; i++)
	{
		float a = i * Pi / 4, m = a + q, b = a + Pi / 4;
		pl.push_back(Plane{ Vec3(std::sin(Deg(c.crown)) * std::cos(a), std::sin(Deg(c.crown)) * std::sin(a), std::cos(Deg(c.crown))),
			std::sin(Deg(c.crown)) + g * std::cos(Deg(c.crown)) });
		Vec3 t0 = at(c.table, a, ht), t1 = at(c.table, b, ht);
		float rs = c.table * c22 + c.star * (1 - c.table * c22);
		Vec3 st = at(rs, m, g + tc * (1 - rs * c22));
		pl.push_back(PlaneThrough(t0, t1, st));
		Vec3 g0 = at(1, a, g), gm = at(1, m, g), g1 = at(1, b, g);
		pl.push_back(PlaneThrough(st, g0, gm));
		pl.push_back(PlaneThrough(st, gm, g1));
	}
	float depth;
	if (c.cut == Cut::RoundBrilliant || c.cut == Cut::OldEuropean || c.cut == Cut::OvalBrilliant)
	{
		depth = g + tp;
		for (int i = 0; i < 8; i++)
		{
			float a = i * Pi / 4, m = a + q, b = a + Pi / 4;
			float sp = std::sin(Deg(c.pavilion)), cp = std::cos(Deg(c.pavilion));
			pl.push_back(Plane{ Vec3(sp * std::cos(a), sp * std::sin(a), -cp), sp + g * cp });
			float rl = 1 - c.lower;
			Vec3 l = at(rl, m, -g - tp * (1 - rl * c22));
			pl.push_back(PlaneThrough(l, at(1, a, -g), at(1, m, -g)));
			pl.push_back(PlaneThrough(l, at(1, m, -g), at(1, b, -g)));
		}
		pl.push_back(Plane{ Vec3(0, 0, -1), depth - c.culet });   // very small today, wide open in old stones
		depth -= c.culet;
	}
	else
	{
		// step-cut pavilion, as on most rubies: three tiers that flatten towards the culet
		const int n = c.cut == Cut::OvalMixed ? 14 : 12;
		const float ang[3] = { c.pavilion + 12, c.pavilion + 1, c.pavilion - 5 };
		const float rad[3] = { 1.0f, 0.72f, 0.40f };
		float z = -g, r = 1;
		for (int t = 0; t < 3; t++)
		{
			if (t) { z -= (rad[t - 1] - rad[t]) * std::tan(Deg(ang[t - 1])); r = rad[t]; }
			for (int i = 0; i < n; i++)
			{
				float a = (i + 0.5f) * 2 * Pi / n, sp = std::sin(Deg(ang[t])), cp = std::cos(Deg(ang[t]));
				float rr = r * std::cos(Pi / n);
				pl.push_back(Plane{ Vec3(sp * std::cos(a), sp * std::sin(a), -cp), sp * rr - cp * z });
			}
		}
		depth = -(z - rad[2] * std::tan(Deg(ang[2]))) - 0.02f;
		pl.push_back(Plane{ Vec3(0, 0, -1), depth });
	}
	const float R = c.radius, A = c.aspect;
	for (Plane& p : pl)
	{
		Vec3 n(p.n.x / R, p.n.y / (R * A), p.n.z / R);
		float l = Length(n);
		s.planes.push_back(Plane{ n * (1 / l), p.d / l });
	}
	s.rx = R; s.ry = R * A; s.top = ht * R; s.bottom = -depth * R; s.halfGirdle = g * R;
	return s;
}

inline CutShape BuildCut(const CutSpec& c)
{
	CutShape s = ShapeOf(c); s.reach = std::max(s.rx, s.ry);
	if (s.stepped) for (int i = 0; i < 128; i++)
	{
		const float a = i * Pi / 64; float d = 99; for (const Plane& p : s.planes) { const float k = p.n.x * std::cos(a) + p.n.y * std::sin(a); if (k > 1e-4f) d = std::min(d, p.d / k); }
		s.reach = std::max(s.reach, d);
	}
	return s;
}
}

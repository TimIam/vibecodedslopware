#pragma once
#include "GemTypes.h"

namespace Gem
{
enum class Cut { RoundBrilliant, OvalMixed, CushionMixed, EmeraldStep };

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
};

struct CutShape
{
	std::vector<Plane> planes;
	float rx = 0, ry = 0;       // girdle ellipse
	float top = 0, bottom = 0;  // z of table and culet
	float halfGirdle = 0;
	bool stepped = false;       // straight girdle made of facets: rx and ry are half its length and width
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

// Emerald cut: eight straight sides, three steps up to the table and three down to a keel.
inline CutShape BuildStepCut(const CutSpec& c)
{
	CutShape s; const float A = c.aspect, corner = 0.30f * A, g = c.girdle, R = c.radius; std::vector<Plane> pl;
	// a ring of eight sloping facets through the outline drawn in by `in` at height z
	auto ring = [&](float degrees, float in, float z, float up)
	{
		const float sp = std::sin(Deg(degrees)), cp = std::cos(Deg(degrees));
		for (int i = 0; i < 8; i++)
		{
			const float a = i * Pi / 4, far = i % 4 == 0 ? 1.0f : (i % 4 == 2 ? A : (1 + A - corner) * 0.70711f);
			pl.push_back(Plane{ Vec3(sp * std::cos(a), sp * std::sin(a), cp * up), sp * (far - in) + cp * up * z });
		}
	};
	const float edge = A * (1 - c.table), crown[3] = { c.crown + 11, c.crown, c.crown - 11 }, below[3] = { c.pavilion + 13, c.pavilion + 3, c.pavilion - 4 };
	ring(90, 0, 0, 1);
	float in = 0, z = g; for (int t = 0; t < 3; t++) { ring(crown[t], in, z, 1); in += edge / 3; z += edge / 3 * std::tan(Deg(crown[t])); }
	pl.push_back(Plane{ Vec3(0, 0, 1), z }); s.top = z * R;
	in = 0; z = -g; for (int t = 0; t < 3; t++) { ring(below[t], in, z, -1); const float step = A * (t == 0 ? 0.28f : (t == 1 ? 0.32f : 0.40f)); in += step; z -= step * std::tan(Deg(below[t])); }
	s.bottom = z * R; s.rx = R; s.ry = R * A; s.halfGirdle = g * R; s.stepped = true;
	for (const Plane& p : pl) s.planes.push_back(Plane{ p.n, p.d * R });
	return s;
}

// Built on a unit circle, then scaled. Scaling a plane n.p<=d by S gives (n/S).p<=d.
inline CutShape BuildCut(const CutSpec& c)
{
	if (c.cut == Cut::EmeraldStep) return BuildStepCut(c);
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
	if (c.cut == Cut::RoundBrilliant)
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
		pl.push_back(Plane{ Vec3(0, 0, -1), depth - 0.012f });   // a very small culet
		depth -= 0.012f;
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
}

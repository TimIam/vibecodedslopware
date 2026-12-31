// A stone is data. Generate() makes one from (profile, seed); everything else reads it.
#pragma once
#include "GemPick.h"
#include "GemEvidence.h"
#include <cstdio>

namespace Gem
{
// Where to look for a feature: used by the tests, by hints and by "show me" in the debrief.
struct Sight { bool found = false; float yaw = 0, pitch = 0, roll = 0, x = 0, y = 0, focus = 0, mag = 30; Light light = Light::Darkfield; int pixels = 0; bool immersion = false; float azimuth = 0.9f, elevation = 0.75f; };

struct Feature { Obs obs; Sight sight; };

struct Stone
{
	Class truth = Class::DiaNatural;
	int profile = 0;
	uint64_t seed = 0;
	float carat = 1;
	CutSpec spec; CutShape cut; Optics optics;
	std::vector<Inclusion> inclusions;
	std::vector<Feature> features;      // Pick features; Inclusion::feature indexes this list
	std::vector<Obs> facts;             // everything true of this stone, instrument readings included
	float sg = 0, ri = 0;               // measured values, with a little honest scatter
	bool Has(Obs o) const { return std::find(facts.begin(), facts.end(), o) != facts.end(); }
};

// For the parcel paper.
inline const char* CutName(const Stone& s) { return Info(s.spec.cut).name; }
inline const char* ColourName(const Stone& s)
{
	if (s.Has(Obs::ColourDF)) return "D to F";
	if (s.Has(Obs::ColourGM)) return "G to M";
	if (s.Has(Obs::ColourYellow)) return "yellow";
	if (s.Has(Obs::ColourGold)) return "yellow";
	if (s.Has(Obs::ColourOrange)) return "orange";
	static const char* n[SpeciesCount] = { "", "red", "green", "blue" }; return n[(int)Info(s.truth).species];
}

// Magnification to half field of view in mm: a 10x eyepiece with a 23 mm field.
inline float FieldAt(float mag) { return 115.0f / mag; }
// Microscopes gain aperture with zoom, so focus gets shallower. A digital one keeps its aperture small and sees nearly three times as deep as a gem microscope with eyepieces.
inline float ApertureAt(float mag) { return 0.008f + 0.0004f * mag; }

inline View ViewFrom(const Sight& s)
{
	View v; SetRotation(v, s.yaw, s.pitch, s.roll);
	v.field = FieldAt(s.mag); v.aperture = ApertureAt(s.mag); v.panX = s.x; v.panY = s.y; v.focus = s.focus; v.light = s.light; v.immersion = s.immersion;
	if (s.light == Light::Fiber || s.light == Light::Overhead) { v.azimuth = s.azimuth; v.elevation = s.light == Light::Fiber ? s.elevation : 1.05f; }
	return v;
}

namespace Detail
{
inline Vec3 RandomInside(const Stone& s, Rng& r, float margin, float zlo, float zhi, float spread = 0.62f)
{
	for (int i = 0; i < 400; i++)
	{
		Vec3 p{r.Range(-1, 1) * s.cut.rx * spread, r.Range(-1, 1) * s.cut.ry * spread, r.Range(s.cut.bottom * zlo, s.cut.top * zhi)};
		if (s.cut.Inside(p, margin)) return p;
	}
	return Vec3(0, 0, 0);
}
inline void Basis(const Vec3& n, Vec3& u, Vec3& v, float spin = 0)
{
	Vec3 a = std::fabs(n.x) < 0.8f ? Vec3(1, 0, 0) : Vec3(0, 1, 0);
	Vec3 x = Normalize(Cross(a, n)), y = Cross(n, x);
	u = x * std::cos(spin) + y * std::sin(spin); v = y * std::cos(spin) - x * std::sin(spin);
}

// The order in which C++ works out the arguments of a call is up to the compiler, but inside braces it is as written.
// Random draws therefore go in braces or in statements of their own, or each compiler would make other stones from the same seed.
struct Solid { Shape sh; Mat m; Vec3 p, h; };
struct Sheet { PlatePat pat; Mat m; Vec3 p, n; float a, b, warp; };
struct Maker
{
	Stone& s; Rng& r; float size;     // size: girdle radius relative to a one-carat stone
	int feature = -1;
	Inclusion& Add(const Solid& t)
	{
		Inclusion k; k.shape = t.sh; k.mat = t.m; k.pos = t.p; k.half = t.h; k.feature = feature; k.seed = r.Range(1, 60);
		Basis(r.Dir(), k.u, k.v); s.inclusions.push_back(k); return s.inclusions.back();
	}
	Inclusion& Plate(const Sheet& t)
	{
		Inclusion& k = Add({ Shape::Plate, t.m, t.p, Vec3(t.a, t.b, t.warp) }); k.pat = t.pat; Basis(Normalize(t.n), k.u, k.v, r.Range(0, 6.28f)); return k;
	}
	Vec3 In(float margin = 0.12f, float zlo = 0.42f, float zhi = 0.75f, float spread = 0.62f) { return RandomInside(s, r, margin, zlo, zhi, spread); }

	Vec3 Near(const Vec3& p, float far) { const Vec3 d = r.Dir(); return p + d * (far * r.F()); }

	// steep enough for a filler to flash when the stone is rocked
	Vec3 Oblique() { float a = r.Range(0, 6.28f), z = r.Range(0.30f, 0.50f), h = std::sqrt(1 - z * z); return Vec3(h * std::cos(a), h * std::sin(a), z); }

	void Make(Obs o)
	{
		const bool green = Info(s.truth).species == Species::Emerald, later = green || Info(s.truth).species == Species::Sapphire;
		const Vec3 c = s.optics.cAxis;
		const Vec3 bright(2.1f, 2.1f, 2.1f);   // small white things outshine the facets behind them in darkfield
		switch (o)
		{
		case Obs::ColouredCrystal:
		{
			static const Vec3 col[4] = { Vec3(0.80f, 0.12f, 0.42f), Vec3(0.97f, 0.42f, 0.08f), Vec3(0.20f, 0.72f, 0.24f), Vec3(0.72f, 0.10f, 0.30f) };
			int w = r.Int(0, 3), n = r.Int(1, 2);
			for (int i = 0; i < n; i++)
			{
				float a = r.Range(0.085f, 0.17f);
				Inclusion& k = Add({ r.Chance(0.5f) ? Shape::Octahedron : Shape::Ellipsoid, Mat::Dielectric, In(0.25f, 0.3f), Vec3{a, a * r.Range(0.75f, 1), a * r.Range(0.7f, 1.2f)} });
				k.color = col[w]; k.index = w == 2 ? Vec3(1.68f, 1.685f, 1.695f) : Vec3(1.745f, 1.75f, 1.765f);
			}
			break;
		}
		case Obs::ClearCrystal:
		{
			float a = r.Range(0.08f, 0.15f);
			Inclusion& k = Add({ Shape::Octahedron, Mat::Dielectric, In(0.25f, 0.3f), Vec3(a, a, a * r.Range(0.8f, 1.2f)) }); k.index = Vec3(1.655f, 1.66f, 1.67f); k.color = Vec3(0.985f, 0.985f, 0.98f);
			break;
		}
		case Obs::SulphideRosette:
		{
			Vec3 p = In(0.3f, 0.25f); Vec3 n = Normalize(r.Dir() * 0.5f + Vec3(0, 0, 1));
			float a = r.Range(0.05f, 0.09f);
			Inclusion& g = Add({ Shape::Ellipsoid, Mat::Metal, p + n * 0.012f, Vec3(a, a * 0.85f, a * 0.8f) }); g.color = Vec3(0.55f, 0.43f, 0.22f); g.rough = 0.55f;
			Inclusion& d = Plate({ PlatePat::Feather, Mat::Dark, p, n, a * 3.2f, a * 3.0f, 0.02f }); d.color = Vec3(0.06f, 0.06f, 0.065f);
			break;
		}
		case Obs::GraphiteFlake:
			for (int i = 0, n = r.Int(1, 3); i < n; i++) { float a = r.Range(0.05f, 0.10f); Inclusion& k = Plate({ PlatePat::HexPlate, Mat::Dark, In(0.2f, 0.3f), r.Dir() + Vec3(0, 0, 0.8f), a, a * r.Range(0.6f, 1), 0 }); k.color = Vec3(0.05f, 0.05f, 0.055f); }
			break;
		case Obs::Feather:
		{
			float a = r.Range(0.26f, 0.60f) * size; Vec3 n = r.Dir(); n = n + Vec3(0, 0, r.Chance(0.5f) ? 0.9f : -0.9f);
			Inclusion& k = Plate({ PlatePat::Feather, Mat::Film, In(0.2f, 0.15f, 0.7f, 0.72f), n, a, a * r.Range(0.6f, 0.95f), a * 0.25f }); k.index = Vec3(1, 1, 1);
			break;
		}
		case Obs::Pinpoints:
		{
			Vec3 p = In(0.3f, 0.3f);
			for (int i = 0, n = r.Int(5, 9); i < n; i++) { float a = r.Range(0.013f, 0.024f); Inclusion& k = Add({ Shape::Ellipsoid, Mat::Scatter, Near(p, 0.28f), Vec3(a, a, a) }); k.color = bright; }
			Inclusion& k = Add({ Shape::Cloud, Mat::Scatter, p, Vec3(0.32f, 0.26f, 0.2f) }); k.color = Vec3(1.3f, 1.3f, 1.3f); k.amount = r.Range(0.5f, 1.1f);
			break;
		}
		case Obs::TwinningWisp:
		{
			Inclusion& k = Plate({ PlatePat::Wisp, Mat::Scatter, In(0.25f, 0.2f, 0.7f, 0.45f), r.Dir() * 0.6f + Vec3(0, 0, 1), 1.35f * size, 0.80f * size, 0.35f }); k.color = bright;
			break;
		}
		case Obs::YellowNeedles:
			for (int g = 0; g < 2; g++)
			{
				Vec3 p = In(0.35f, 0.25f), d = Normalize(r.Dir() + Vec3(1, 0, 0));
				for (int i = 0; i < 9; i++) { Inclusion& k = Add({ Shape::Needle, Mat::Scatter, Near(p, 0.26f), Vec3(r.Range(0.05f, 0.11f), 0.008f, 0.008f) }); k.u = Normalize(d + r.Dir() * 0.12f); k.v = Normalize(Cross(k.u, r.Dir())); k.color = Vec3(2.0f, 1.9f, 1.6f); }
			}
			break;
		case Obs::MetalFlux:
		{
			Vec3 line = Normalize(r.Dir());
			Vec3 p = In(0.3f, 0.2f);
			for (int i = 0, n = r.Int(1, 4); i < n; i++)
			{
				// rods, plates and rounded lumps; rods are the commonest and the brightest
				const bool rod = r.Chance(0.6f); float l = rod ? r.Range(0.16f, 0.36f) : r.Range(0.07f, 0.16f), w = rod ? r.Range(0.022f, 0.042f) : r.Range(0.04f, 0.08f); Vec3 q = i ? p + line * (0.45f * i) : p;
				if (!s.cut.Inside(q, 0.3f)) q = In(0.3f, 0.2f);
				Inclusion& k = Add({ rod ? Shape::Box : (r.Chance(0.6f) ? Shape::Ellipsoid : Shape::Box), Mat::Metal, q, Vec3(l, w, w * (rod ? 1 : r.Range(0.4f, 0.8f))) }); k.u = Normalize(line + r.Dir() * 0.25f); k.v = Normalize(Cross(k.u, r.Dir())); k.color = Vec3(0.95f, 0.94f, 0.92f); k.rough = 0.45f;
			}
			break;
		}
		case Obs::BlackSpecks:
			for (int i = 0, n = r.Int(3, 7); i < n; i++) { float a = r.Range(0.016f, 0.030f); Inclusion& k = Add({ r.Chance(0.5f) ? Shape::Box : Shape::Ellipsoid, Mat::Dark, In(0.2f, 0.3f), Vec3{a, a * r.Range(0.6f, 1), a * r.Range(0.5f, 1)} }); k.color = Vec3(0.03f, 0.03f, 0.03f); }
			break;
		case Obs::GrowthPlane:
		{
			Inclusion& k = Plate({ PlatePat::Dots, Mat::Scatter, Vec3(0, 0, r.Range(s.cut.bottom * 0.22f, s.cut.top * 0.4f)), s.optics.growthOrigin, 1.9f * size, 1.7f * size, 0 }); k.color = Vec3(0.55f, 0.52f, 0.50f);
			break;
		}
		case Obs::MoissaniteNeedles:
			for (int i = 0, n = r.Int(14, 24); i < n; i++) { Inclusion& k = Add({ Shape::Needle, Mat::Scatter, In(0.35f, 0.3f), Vec3(r.Range(0.25f, 0.65f) * size, 0.013f, 0.013f) }); k.u = Normalize(c + r.Dir() * 0.04f); k.v = Normalize(Cross(k.u, Vec3(1, 0.3f, 0))); k.color = bright; }
			break;
		case Obs::RoundBubble:
		{
			Vec3 ctr = s.optics.growthOrigin * s.optics.growthRadius; Vec3 first = In(0.25f, 0.25f); float rad = Length(first - ctr);
			for (int i = 0, n = r.Int(4, 11); i < n; i++)
			{
				Vec3 p = i ? In(0.2f, 0.3f) : first;
				if (s.optics.growth == Growth::CurvedStriae && i % 2) { Vec3 q = ctr + Normalize(p - ctr) * rad; if (s.cut.Inside(q, 0.15f)) p = q; }   // strung along one layer
				float a = r.Range(0.03f, 0.085f); Inclusion& k = Add({ Shape::Ellipsoid, Mat::Dielectric, p, Vec3(a, a, a * r.Range(1, 1.25f)) }); k.index = Vec3(1, 1, 1);
			}
			break;
		}
		case Obs::SilkLong: case Obs::SilkBroken:
		{
			Vec3 p = In(0.6f, 0.2f, 0.4f, 0.35f); const bool dots = o == Obs::SilkBroken; float a = r.Range(1.0f, 1.5f) * size;
			for (int i = 0; i < 6; i++)
			{
				Inclusion& k = Plate({ dots ? PlatePat::SilkDots : PlatePat::Silk, dots ? Mat::Scatter : Mat::Film, p + c * ((i - 2.5f) * 0.11f), c, a, a * 0.85f, 0 });
				Basis(c, k.u, k.v, s.optics.growthAzimuth); k.index = Vec3(2.65f, 2.70f, 2.82f); k.color = dots ? Vec3(0.95f, 0.93f, 0.93f) : Vec3(1, 1, 1);
			}
			break;
		}
		case Obs::NaturalCrystal:
			for (int i = 0, n = r.Int(1, 4); i < n; i++)
			{
				float a = r.Range(0.07f, 0.16f); int w = r.Int(0, 2);
				Inclusion& k = Add({ w == 0 ? Shape::Octahedron : (w == 1 ? Shape::HexPrism : Shape::Box), Mat::Dielectric, In(0.25f, 0.3f), Vec3{a, a * r.Range(0.8f, 1), a * r.Range(0.8f, 1.6f)} });
				k.index = green ? (w == 1 ? Vec3(1.655f, 1.66f, 1.665f) : Vec3(1.48f, 1.485f, 1.49f)) : (w == 1 ? Vec3(1.63f, 1.635f, 1.64f) : Vec3(1.60f, 1.605f, 1.61f)); k.color = r.Chance(0.3f) ? Vec3(0.93f, 0.80f, 0.55f) : Vec3(0.985f, 0.985f, 0.98f);
			}
			break;
		case Obs::HealedFracture:
			for (int i = 0, n = s.truth == Class::RubyFlameFusion || s.truth == Class::SapFlameFusion ? 3 : 1; i < n; i++)
			{
				float a = r.Range(0.7f, 1.2f) * size; Inclusion& k = Plate({ PlatePat::Fingerprint, Mat::Film, In(0.4f, 0.2f, 0.6f, 0.45f), r.Dir() + Vec3(0, 0, 1.0f), a, a * r.Range(0.6f, 0.9f), a * 0.35f }); k.index = n == 3 ? Vec3(1.45f, 1.46f, 1.47f) : Vec3(1.0f, 1.0f, 1.0f);
			}
			break;
		case Obs::Snowball:
			for (int i = 0, n = r.Int(1, 3); i < n; i++) { float a = r.Range(0.06f, 0.13f); Inclusion& k = Add({ Shape::Ellipsoid, Mat::Scatter, In(0.25f, 0.3f), Vec3(a, a * 0.9f, a * 0.95f) }); k.color = Vec3(0.97f, 0.96f, 0.96f); }
			break;
		case Obs::DiscoidFracture:
		{
			float a = r.Range(0.24f, 0.42f) * size; Vec3 p = In(0.4f, 0.2f, 0.6f, 0.5f), n = r.Dir() + Vec3(0, 0, 0.9f);
			Inclusion& k = Plate({ PlatePat::Disc, Mat::Film, p, n, a, a * 0.95f, 0.05f }); k.index = Vec3(1, 1, 1);
			Inclusion& m = Add({ Shape::Ellipsoid, Mat::Scatter, p, Vec3(a * 0.17f, a * 0.17f, a * 0.17f) }); m.color = Vec3(0.93f, 0.92f, 0.92f);
			break;
		}
		case Obs::FilledFracture:
		{
			// a net of sheets that cross one another, as in the badly cracked rough this treatment is used on
			const Vec3 hub = In(0.4f, 0.3f, 0.6f, 0.3f);
			for (int i = 0, n = r.Int(3, 5); i < n; i++)
			{
				float a = r.Range(1.1f, 1.8f) * size; const Vec3 at = i ? Near(hub, 0.55f * size) : hub;
				Inclusion& k = Plate({ PlatePat::Filled, Mat::Film, at, Oblique(), a, a * r.Range(0.55f, 0.9f), a * 0.14f });
				k.index = green ? Vec3(1.505f, 1.572f, 1.720f) : Vec3(1.670f, 1.764f, 1.960f); // lead glass: mean index near ruby, dispersion much stronger, hence the flash
			}
		}
			break;
		case Obs::FlatBubble:
		{
			// always in the plane of a filled fracture, never loose
			std::vector<int> host; for (int i = 0; i < (int)s.inclusions.size(); i++) if (s.inclusions[i].pat == PlatePat::Filled && s.inclusions[i].shape == Shape::Plate) host.push_back(i);
			if (host.empty())
			{
				// a filled crack whose glass matches the ruby so well that it shows no flash
				float a = r.Range(1.0f, 1.5f) * size; Inclusion& k = Plate({ PlatePat::Filled, Mat::Film, In(0.4f, 0.2f, 0.6f, 0.45f), Oblique(), a, a * 0.8f, a * 0.12f }); k.index = green ? Vec3(1.500f, 1.505f, 1.515f) : Vec3(1.759f, 1.768f, 1.782f); host.push_back((int)s.inclusions.size() - 1);
			}
			for (int h : host) for (int i = 0, n = r.Int(2, 4); i < n; i++)
			{
				const Inclusion f = s.inclusions[h]; Vec3 u = Normalize(f.u), w = Normalize(Cross(u, f.v)), y = Cross(w, u);
				float q = r.Range(0, 6.28f), d = std::sqrt(r.F()) * 0.7f; Vec3 p = f.pos + u * (d * f.half.x * std::cos(q)) + y * (d * f.half.y * std::sin(q));
				float a = r.Range(0.05f, 0.17f); if (!s.cut.Inside(p, 0.15f)) continue;
				Inclusion& k = Add({ Shape::Ellipsoid, Mat::Dielectric, p, Vec3(a, a * r.Range(0.5f, 0.95f), 0.010f) }); k.u = u; k.v = y; k.index = Vec3(1, 1, 1);
			}
			break;
		}
		case Obs::FluxVeil:
			for (int i = 0, n = r.Int(1, 2); i < n; i++)
			{
				float a = r.Range(0.8f, 1.3f) * size; Inclusion& k = Plate({ PlatePat::Veil, Mat::Scatter, In(0.4f, 0.2f, 0.6f, 0.45f), r.Dir() + Vec3(0, 0, 1), a, a * r.Range(0.6f, 0.9f), a * 0.5f }); k.color = Vec3(0.95f, 0.91f, 0.84f);
			}
			break;
		case Obs::FluxDrops:
		{
			Vec3 p = In(0.45f, 0.2f, 0.6f, 0.5f), d = r.Dir();
			for (int i = 0, n = r.Int(5, 9); i < n; i++) { float a = r.Range(0.03f, 0.085f); Vec3 q = p + d * (r.Range(-0.5f, 0.5f)); q = q + r.Dir() * 0.14f; if (!s.cut.Inside(q, 0.12f)) q = p; Inclusion& k = Add({ Shape::Ellipsoid, Mat::Scatter, q, Vec3(a * r.Range(1, 2.2f), a, a * 0.8f) }); k.u = Normalize(d + r.Dir() * 0.3f); k.v = Normalize(Cross(k.u, r.Dir())); k.color = later ? Vec3(0.94f, 0.84f, 0.62f) : Vec3(0.97f, 0.66f, 0.26f); }
			break;
		}
		case Obs::Platinum:
			for (int i = 0, n = r.Int(1, 3); i < n; i++) { float a = r.Range(0.08f, 0.20f); Inclusion& k = Plate({ PlatePat::HexPlate, Mat::Metal, In(0.25f, 0.3f), r.Dir() + Vec3(0, 0, 0.9f), a, a, 0 }); k.color = Vec3(0.80f, 0.79f, 0.77f); k.rough = 0.05f; }
			break;
		case Obs::OctahedraRows:
			for (int g = 0; g < 2; g++) { Vec3 p = In(0.5f, 0.2f, 0.6f, 0.45f), d = Normalize(r.Dir() + Vec3(0.8f, 0.3f, 0)); for (int i = 0; i < 8; i++) { float a = r.Range(0.022f, 0.038f); Vec3 q = p + d * ((i - 3.5f) * 0.11f); if (!s.cut.Inside(q, 0.1f)) continue; Inclusion& k = Add({ Shape::Octahedron, Mat::Dielectric, q, Vec3(a, a, a) }); k.index = Vec3(1.5f, 1.5f, 1.51f); k.u = Normalize(Vec3(1, 0.2f, 0.1f)); k.v = Vec3(0, 1, 0); } }
			break;
		case Obs::PoreLayer:
		{
			// layer thickness 0.125 to 0.5 mm in the published work
			float step = r.Range(0.28f, 0.48f); Vec3 n = s.optics.growthOrigin;
			for (float z = -1.7f; z < 1.0f; z += step) { Inclusion& k = Plate({ PlatePat::Pores, Mat::Scatter, n * z, n, s.cut.rx * 1.05f, s.cut.rx * 1.05f, 0.03f }); k.color = Vec3(0.80f, 0.62f, 0.60f); k.amount = 0.9f; }
			break;
		}
		// ---- emerald
		case Obs::ThreePhase:
			for (int i = 0, n = r.Int(1, 3); i < n; i++)
			{
				const Vec3 p = In(0.35f, 0.25f, 0.7f, 0.5f), d = r.Dir() * 0.7f + Vec3(0, 0, 1); const float a = r.Range(0.20f, 0.34f), b = a * r.Range(0.42f, 0.60f);
				Inclusion& k = Plate({ PlatePat::Cavity, Mat::Film, p, d, a, b, 0 }); k.index = Vec3(1, 1, 1); const Vec3 u = k.u, y = k.v;
				Inclusion& salt = Add({ Shape::Box, Mat::Dielectric, p + u * (a * 0.26f), Vec3(b * 0.30f, b * 0.30f, b * 0.30f) }); salt.u = Normalize(u + y * 0.4f); salt.v = y; salt.index = Vec3(1.39f, 1.395f, 1.40f);
				Inclusion& gas = Add({ Shape::Ellipsoid, Mat::Dielectric, p - u * (a * 0.24f), Vec3(b * 0.27f, b * 0.27f, b * 0.27f) }); gas.index = Vec3(1, 1, 1);
			}
			break;
		case Obs::GrowthTubes:
		{
			const Vec3 p = In(0.5f, 0.2f, 0.6f, 0.45f);
			for (int i = 0, n = r.Int(9, 15); i < n; i++) { const Vec3 q = Near(p, 0.75f * size); const float l = r.Range(0.14f, 0.42f); if (!s.cut.Inside(q, l)) continue; Inclusion& k = Add({ Shape::Needle, Mat::Scatter, q, Vec3(l, 0.010f, 0.010f) }); k.u = c; k.v = Normalize(Cross(c, Vec3(1, 0.3f, 0))); k.color = Vec3(1.7f, 1.7f, 1.6f); }
			break;
		}
		case Obs::MicaFlakes:
			for (int i = 0, n = r.Int(3, 7); i < n; i++) { const float a = r.Range(0.07f, 0.19f); Inclusion& k = Plate({ PlatePat::HexPlate, Mat::Scatter, In(0.25f, 0.3f), r.Dir() + Vec3(0, 0, 0.8f), a, a * r.Range(0.6f, 1), 0 }); k.color = Vec3(0.62f, 0.34f, 0.13f); }
			break;
		case Obs::PyriteCube:
			for (int i = 0, n = r.Int(1, 3); i < n; i++) { const float a = r.Range(0.05f, 0.10f); Inclusion& k = Add({ r.Chance(0.6f) ? Shape::Box : Shape::Octahedron, Mat::Metal, In(0.25f, 0.3f), Vec3(a, a, a) }); k.color = Vec3(0.92f, 0.74f, 0.36f); k.rough = 0.35f; }
			break;
		case Obs::AmphiboleNeedles:
		{
			const Vec3 p = In(0.6f, 0.2f, 0.5f, 0.4f);
			for (int i = 0, n = r.Int(7, 13); i < n; i++) { const float l = r.Range(0.25f, 0.62f) * size; const Vec3 q = Near(p, 0.6f * size); if (!s.cut.Inside(q, 0.3f)) continue; Inclusion& k = Add({ Shape::Needle, Mat::Scatter, q, Vec3(l, 0.014f, 0.014f) }); k.color = Vec3(1.5f, 1.9f, 1.4f); }
			break;
		}
		case Obs::NailHead:
		{
			Vec3 p = In(0.6f, 0.2f, 0.5f, 0.45f); for (int i = 0; i < 20 && !s.cut.Inside(p + c * 0.62f, 0.03f); i++) p = In(0.4f, 0.2f, 0.6f, 0.45f);
			for (int i = 0, n = r.Int(2, 5); i < n; i++)
			{
				const Vec3 q = i ? Near(p, 0.6f * size) : p; const float l = r.Range(0.16f, 0.30f); if (i && !(s.cut.Inside(q, 0.35f) && s.cut.Inside(q + c * (2 * l), 0.03f))) continue;
				// a cone in three steps, widest at the crystal it grew from
				for (int j = 0; j < 3; j++) { const float w = 0.036f - 0.011f * j; Inclusion& k = Add({ Shape::Needle, Mat::Dielectric, q + c * (l * (2 * j + 1) / 3), Vec3(l / 3, w, w) }); k.u = c; k.v = Normalize(Cross(c, Vec3(1, 0.3f, 0))); k.index = Vec3(1.33f, 1.333f, 1.337f); }
				Inclusion& h = Add({ Shape::HexPrism, Mat::Dielectric, q, Vec3(0.060f, 0.060f, 0.030f) }); h.u = Normalize(Cross(c, Vec3(1, 0.3f, 0))); h.v = Normalize(Cross(c, h.u)); h.index = Vec3(1.665f, 1.67f, 1.68f);
			}
			break;
		}
		case Obs::OilResidue:
			for (int i = 0, n = r.Int(1, 3); i < n; i++) { const float a = r.Range(0.8f, 1.4f) * size; Inclusion& k = Plate({ PlatePat::Filled, Mat::Film, In(0.4f, 0.25f, 0.6f, 0.4f), Oblique(), a, a * r.Range(0.55f, 0.9f), a * 0.14f }); k.index = Vec3(1.500f, 1.505f, 1.515f); }   // bends all colours alike, so no flash
			break;
		case Obs::MetalCrumbs:
		{
			const Vec3 p = In(0.45f, 0.25f, 0.65f, 0.5f);
			for (int i = 0, n = r.Int(12, 20); i < n; i++) { const float a = r.Range(0.022f, 0.050f); const Vec3 q = Near(p, 0.32f); Inclusion& k = Add({ r.Chance(0.5f) ? Shape::Box : Shape::Octahedron, Mat::Metal, q, Vec3{a, a * r.Range(0.5f, 1), a * 0.4f} }); k.color = green ? Vec3(1.0f, 0.78f, 0.32f) : Vec3(0.98f, 0.55f, 0.33f); k.rough = 0.5f; }
			break;
		}
		case Obs::ColourSheet:
			for (int i = 0; i < 3; i++) { Inclusion& k = Add({ Shape::Plate, Mat::Film, Vec3(0, 0, s.optics.growthRadius + 0.03f * i), Vec3(s.cut.rx * 1.6f, s.cut.rx * 1.6f, 0) }); k.u = Vec3(1, 0, 0); k.v = Vec3(0, 1, 0); k.index = s.optics.index; k.color = Vec3(0.45f, 0.90f, 0.62f); }
			break;
		case Obs::JoinBubbles:
			for (int i = 0, n = r.Int(8, 15); i < n; i++) { const Vec3 q = In(0.2f, 0.3f, 0.7f, 0.7f); const float a = r.Range(0.04f, 0.13f); Inclusion& k = Add({ Shape::Ellipsoid, Mat::Dielectric, Vec3(q.x, q.y, s.optics.growthRadius + 0.09f), Vec3{a, a * r.Range(0.6f, 1), 0.014f} }); k.u = Vec3(1, 0, 0); k.v = Vec3(0, 1, 0); k.index = Vec3(1, 1, 1); }
			break;
		// ---- sapphire
		case Obs::CarbonicCavity:
			for (int i = 0, n = r.Int(1, 3); i < n; i++)
			{
				// a flat hollow lying nearly level; the bubble is as thick as the hollow, so that it is met first from either side
				const Vec3 p = In(0.35f, 0.3f, 0.7f, 0.5f), up = Normalize(r.Dir() * 0.45f + Vec3(0, 0, 1)); const float a = r.Range(0.16f, 0.27f), z = a * r.Range(0.28f, 0.36f);
				Inclusion& k = Add({ Shape::HexPrism, Mat::Dielectric, p, Vec3(a, a * 0.8f, z) }); k.index = Vec3(1.19f, 1.195f, 1.20f); k.u = Normalize(Cross(up, r.Dir())); k.v = Normalize(Cross(up, k.u)); const Vec3 u = k.u, y = k.v;
				Inclusion& gas = Add({ Shape::Ellipsoid, Mat::Dielectric, p + u * (a * 0.16f) + y * (a * 0.12f), Vec3(a * 0.40f, a * 0.40f, z * 1.06f) }); gas.u = u; gas.v = y; gas.index = Vec3(1, 1, 1);
			}
			break;
		case Obs::InkSpots:
			for (int i = 0, n = r.Int(5, 9); i < n; i++)
			{
				const Vec3 p = In(0.3f, 0.3f); const float a = r.Range(0.16f, 0.30f);
				Inclusion& k = Add({ Shape::Cloud, Mat::Scatter, p, Vec3(a, a, a) }); k.color = Vec3(0.06f, 0.12f, 0.70f); k.amount = r.Range(9.0f, 14.0f);
				Inclusion& d = Add({ Shape::Ellipsoid, Mat::Dark, p, Vec3(0.028f, 0.020f, 0.020f) }); d.color = Vec3(0.04f, 0.03f, 0.05f);
			}
			break;
		case Obs::BlueCracks:
		{
			const Vec3 hub = In(0.4f, 0.3f, 0.6f, 0.3f);
			for (int i = 0, n = r.Int(5, 7); i < n; i++) { const float a = r.Range(1.2f, 1.9f) * size; const Vec3 at = i ? Near(hub, 0.8f * size) : hub; Inclusion& k = Plate({ PlatePat::Filled, Mat::Film, at, Oblique(), a, a * r.Range(0.6f, 0.9f), a * 0.14f }); k.index = Vec3(1.670f, 1.764f, 1.960f); k.color = Vec3(0.30f, 0.45f, 0.94f); }
			break;
		}
		default: break;
		}
	}
};

inline Obs Draw(const Profile& v, std::initializer_list<Obs> set, Rng& r)
{
	float sum = 0; for (Obs o : set) for (auto& q : v.p) if (q.first == o) sum += q.second;
	float x = r.F() * sum;
	for (Obs o : set) for (auto& q : v.p) if (q.first == o) { x -= q.second; if (x <= 0) return o; }
	return Obs::Count;
}
}

// The light that shows each kind of thing best, found by trying them all (Tests/visibility.cpp, "lights").
inline Light BestLight(Obs o)
{
	switch (o)
	{
	case Obs::SilkLong: return Light::Fiber;
	case Obs::BlueCracks: return Light::Diffuse;
	case Obs::MetalCrumbs: return Light::Fiber;
	default: { const int l = Info(o).lights; return (l & LD) ? Light::Darkfield : ((l & LF) ? Light::Fiber : ((l & LB) ? Light::Brightfield : Light::Diffuse)); }
	}
}

// Scan the field for every pick feature at a handful of stone positions and remember where each shows best.
inline void FindSights(Stone& s)
{
	struct Pose { float yaw, pitch, roll; };
	static const Pose poses[] = { { 0.2f, 0, 0 }, { 0.2f, 0.42f, 0 }, { 0.2f, -0.42f, 0 }, { 0.2f, 0, 0.42f }, { 0.2f, 0, -0.42f }, { 0.2f, 0.8f, 0 }, { 0.2f, -0.8f, 0 }, { 0.2f, 0, 0.8f }, { 0.2f, 0, -0.8f }, { 0.2f, 3.14159f, 0 }, { 0.2f, 2.6f, 0 }, { 0.2f, 3.7f, 0 } };
	const int N = 40;
	std::vector<Pose> all; Sight flash; bool silk = false;
	for (const Feature& f : s.features) if (f.obs == Obs::SilkLong) silk = true;
	if (silk)
	{
		// silk flashes only when the lamp, the needles' plane and the eye line up: find such a tilt
		float least = 9;
		for (int i = -6; i <= 6; i++) for (int j = -6; j <= 6; j++)
		{
			View v; const float pitch = i * 0.1f, roll = j * 0.1f; SetRotation(v, 0.2f, pitch, roll);
			auto world = [&](const Vec3& a) { return Vec3(Dot(v.row0, a), Dot(v.row1, a), Dot(v.row2, a)); };
			Vec3 table = world(Vec3(0, 0, 1)), c = world(s.optics.cAxis), d(0, 0, -1); const float n = s.optics.index.y;
			float ci = -Dot(d, table); Vec3 k = Normalize(d * (1 / n) + table * (ci / n - std::sqrt(1 - (1 - ci * ci) / (n * n))));
			Vec3 b = k - c * (2 * Dot(k, c)); float cb = Dot(b, table); float s2 = n * n * (1 - cb * cb);
			if (cb <= 0 || s2 >= 0.95f) continue;
			Vec3 out = Normalize((b - table * cb) * n + table * std::sqrt(1 - s2)); float el = std::asin(std::min(1.0f, out.z)), tilt = std::fabs(pitch) + std::fabs(roll);
			if (el < 0.65f || el > 1.2f || tilt >= least) continue;
			least = tilt; flash.found = true; flash.pitch = pitch; flash.roll = roll; flash.azimuth = std::atan2(out.y, out.x); flash.elevation = el;
		}
		if (flash.found) all.push_back(Pose{ 0.2f, flash.pitch, flash.roll });
	}
	const bool lead = !all.empty();
	for (const Pose& q : poses) all.push_back(q);
	for (size_t pose = 0; pose < all.size(); pose++)
	{
		const Pose& q = all[pose];
		bool need = false; for (const Feature& f : s.features) if (f.sight.pixels < 6) need = true;
		if (!need) break;
		View v; SetRotation(v, q.yaw, q.pitch, q.roll); v.field = s.cut.reach * 1.05f; v.aperture = 0; v.focus = 0; v.surface = false;
		std::vector<Vec4> d = Pack(s.cut, s.optics, s.inclusions, v);
		struct Hit { int f, i; float x, y; }; std::vector<Hit> hits;
		std::vector<int> n(s.features.size(), 0); std::vector<float> cx(s.features.size()), cy(s.features.size());
		for (int y = 0; y < N; y++) for (int x = 0; x < N; x++)
		{
			float px = (x + 0.5f) / N * 2 - 1, py = (y + 0.5f) / N * 2 - 1;
			Pick k = PickRay(d, px, py, 0);
			if (k.inclusion < 0) continue;
			int f = s.inclusions[k.inclusion].feature; if (f < 0) continue;
			if (s.features[f].obs == Obs::FlatBubble && s.inclusions[k.inclusion].shape == Shape::Plate) continue;   // the bubble, not the crack round it
			if (s.features[f].obs == Obs::SilkLong && lead && pose > 0) continue;
			n[f]++; hits.push_back(Hit{ f, k.inclusion, px * v.field, py * v.field }); cx[f] += px * v.field; cy[f] += py * v.field;
		}
		for (size_t f = 0; f < s.features.size(); f++)
		{
			Feature& t = s.features[f]; if (n[f] <= t.sight.pixels) continue;
			auto mine = [&](const Pick& a) { return a.inclusion >= 0 && s.inclusions[a.inclusion].feature == (int)f && (t.obs != Obs::FlatBubble || s.inclusions[a.inclusion].shape != Shape::Plate); };
			// try hits from the middle of the feature outwards until one can really be put in the centre, in focus
			std::vector<Hit> own; for (const Hit& h : hits) if (h.f == (int)f) own.push_back(h);
			const float mx = cx[f] / n[f], my = cy[f] / n[f];
			std::sort(own.begin(), own.end(), [&](const Hit& a, const Hit& b) { return (a.x - mx) * (a.x - mx) + (a.y - my) * (a.y - my) < (b.x - mx) * (b.x - mx) + (b.y - my) * (b.y - my); });
			for (size_t h = 0; h < own.size() && h < 12; h++)
			{
				View w = v; w.field = 0.02f; w.aperture = 0.5f; w.focus = 0;
				std::vector<Vec4> dw = Pack(s.cut, s.optics, s.inclusions, w); Pick a; bool hit = false;
				for (int m = 0; m < 90 && !hit; m++)
				{
					float rad = 0.0085f * std::sqrt((float)m), an = 2.39996f * m; w.panX = own[h].x + rad * std::cos(an); w.panY = own[h].y + rad * std::sin(an);
					dw[1].w = w.panX; dw[2].w = w.panY; a = PickRay(dw, 0, 0, 0); hit = mine(a);
				}
				if (!hit) continue;
				// rack the focus as a person would: coarse, then fine
				float top = 9;
				for (float step = 0.2f; step > 0.015f; step *= 0.3f)
				{
					const float mid = top > 8 ? a.apparent : w.focus;
					for (int m = -4; m <= 4; m++) { dw[0].x = mid + m * step; dw[0].y = 0.05f; const float b = PickRay(dw, 0, 0, 0).blur; if (b < top) { top = b; w.focus = dw[0].x; } }
				}
				const ObsInfo& i = Info(t.obs); const Inclusion& k = s.inclusions[a.inclusion];
				Sight g; g.found = true; g.pixels = n[f]; g.yaw = q.yaw; g.pitch = q.pitch; g.roll = q.roll; g.x = w.panX; g.y = w.panY; g.focus = w.focus;
				// sheets want room round them, small things want filling the field
				g.mag = std::min(100.0f, std::max(std::max(i.minMag, 30.0f), 115.0f / ((k.shape == Shape::Plate ? 1.7f : 6.0f) * k.Bound())));
				g.light = BestLight(t.obs);
				if (t.obs == Obs::SilkLong && lead) { g.azimuth = flash.azimuth; g.elevation = flash.elevation; }
				View z = ViewFrom(g); Pick c = PickRay(Pack(s.cut, s.optics, s.inclusions, z), 0, 0, 0);
				if (!mine(c) || c.blur > z.field * 0.05f || (k.shape != Shape::Plate && k.shape != Shape::Cloud && c.blur > k.Bound())) continue;
				t.sight = g; break;
			}
		}
	}
}

// The stone on its edge, looking along the girdle.
inline Sight SideOn(const Stone& s)
{
	Sight g; g.found = true; g.yaw = 0.1f; g.pitch = 1.35f; g.light = Light::Diffuse; g.mag = std::max(12.0f, std::min(34.0f, 115.0f / (s.cut.reach * 1.08f))); g.immersion = true; g.pixels = 100; return g;
}

// Which shapes a variety is met in. The cut never says what a stone is, so no list is the property of one origin alone,
// but the shares follow the trade: old cuts on stones from the ground, step cuts on emerald, plain rounds on early lab-grown stones.
inline Cut DrawCut(const Profile& v, Rng& r)
{
	struct Share { Cut cut; float share; }; typedef std::vector<Share> List;
	static const List oldDiamond = { { Cut::RoundBrilliant, 40 }, { Cut::OldEuropean, 13 }, { Cut::OldMine, 13 }, { Cut::OldSingle, 5 }, { Cut::RoseCut, 6 }, { Cut::TableCut, 5 }, { Cut::PointCut, 3 }, { Cut::OvalBrilliant, 3 }, { Cut::Pear, 3 }, { Cut::Marquise, 3 }, { Cut::Princess, 3 }, { Cut::Asscher, 3 } };
	static const List earlyLab = { { Cut::RoundBrilliant, 62 }, { Cut::EmeraldStep, 22 }, { Cut::OldSingle, 8 }, { Cut::Baguette, 8 } };
	static const List newLab = { { Cut::RoundBrilliant, 52 }, { Cut::OvalBrilliant, 11 }, { Cut::Princess, 9 }, { Cut::Pear, 7 }, { Cut::EmeraldStep, 7 }, { Cut::Marquise, 4 }, { Cut::Asscher, 3 }, { Cut::OldEuropean, 3 }, { Cut::OldMine, 3 }, { Cut::RoseCut, 1 } };
	static const List lookalike = { { Cut::RoundBrilliant, 62 }, { Cut::OvalBrilliant, 12 }, { Cut::Princess, 12 }, { Cut::OldEuropean, 7 }, { Cut::OldMine, 7 } };
	static const List oldColour = { { Cut::OvalMixed, 38 }, { Cut::CushionMixed, 22 }, { Cut::TableCut, 7 }, { Cut::RoseCut, 5 }, { Cut::OldMine, 7 }, { Cut::OldSingle, 4 }, { Cut::EmeraldStep, 6 }, { Cut::Pear, 5 }, { Cut::RoundBrilliant, 3 }, { Cut::Asscher, 3 } };
	static const List newColour = { { Cut::OvalMixed, 46 }, { Cut::CushionMixed, 24 }, { Cut::EmeraldStep, 8 }, { Cut::Pear, 7 }, { Cut::RoundBrilliant, 6 }, { Cut::Marquise, 3 }, { Cut::Baguette, 3 }, { Cut::OldMine, 3 } };
	static const List green = { { Cut::EmeraldStep, 62 }, { Cut::OvalMixed, 12 }, { Cut::CushionMixed, 8 }, { Cut::Pear, 5 }, { Cut::Asscher, 5 }, { Cut::Baguette, 4 }, { Cut::TableCut, 4 } };
	const List* l = &newColour; const Species sp = Info(v.cls).species;
	if (v.cls == Class::RubyLaser) return Cut::Rough;
	if (sp == Species::Diamond) l = v.cls == Class::DiaNatural ? &oldDiamond : (v.cls == Class::DiaEarlyHPHT ? &earlyLab : (v.cls == Class::Moissanite || v.cls == Class::CubicZirconia ? &lookalike : &newLab));
	else if (sp == Species::Emerald) l = &green;
	else if (v.cls == Class::RubyNatural || v.cls == Class::SapNatural || v.cls == Class::Spinel || v.cls == Class::RedGlass || v.cls == Class::BlueGlass) l = &oldColour;
	float sum = 0; for (const Share& q : *l) sum += q.share; float x = r.F() * sum; for (const Share& q : *l) { x -= q.share; if (x <= 0) return q.cut; } return l->front().cut;
}

// Half the width of the square in the middle of a pressure-grown diamond: well inside the table, so all of it can be seen.
inline float SectorWidth(const CutShape& c) { return 0.24f * std::min(c.rx, c.ry); }

// A stone made to order (GemMake.h): this cut and weight, and everything the profile lists.
struct Wish { Cut cut = Cut::RoundBrilliant; float carat = 1; };

inline Stone Generate(const Profile& v, int profile, uint64_t seed, const Wish* wish = nullptr)
{
	using namespace Detail;
	Stone s; s.profile = profile; s.truth = v.cls; s.seed = seed;
	Rng r(seed * 131 + profile * 7919 + 17);
	Optics& o = s.optics;
	const Species sp = Info(v.cls).species; const bool dia = sp == Species::Diamond, green = sp == Species::Emerald, blue = sp == Species::Sapphire;
	// To order, each part rolls dice of its own, so that changing one thing leaves the others where they are.
	auto fresh = [&](int part) { if (wish) r = Rng(seed * 6367 + part * 104729 + 11); };
	auto warm = [&]() { return s.Has(Obs::ColourGold) || s.Has(Obs::ColourOrange); };
	auto fact = [&](Obs k) { if (k != Obs::Count) s.facts.push_back(k); return k; };
	auto draw = [&](std::initializer_list<Obs> set) { return fact(Draw(v, set, r)); };
	auto drawOr = [&](std::initializer_list<Obs> set, Obs usual) { const Obs k = Draw(v, set, r); return fact(k == Obs::Count ? usual : k); };   // the usual reading unless this variety has its own

	// ---- size, colour grade, cut
	if (dia)
	{
		Obs size = draw({ Obs::UnderHalf, Obs::OverHalf });
		s.carat = size == Obs::UnderHalf ? r.Range(0.20f, 0.45f) : (v.cls == Class::DiaNatural && r.Chance(0.3f) ? r.Range(1.5f, 3.2f) : r.Range(0.55f, 2.1f));
		if (std::string(v.key) == "nat_deep") s.carat = r.Range(2.2f, 5.0f);
	}
	else s.carat = r.Range(0.9f, 3.6f);
	if (wish) { s.carat = wish->carat; if (dia) fact(s.carat < 0.5f ? Obs::UnderHalf : Obs::OverHalf); fresh(1000); }
	{
		// a carat is spread wider by a flat cut than by a deep one
		s.spec = UsualSpec(wish ? wish->cut : DrawCut(v, r)); const Cut k = s.spec.cut; const bool plain = s.spec.table > 0;
		s.spec.aspect = std::min(1.0f, s.spec.aspect * (k == Cut::RoundBrilliant || k == Cut::OldEuropean || k == Cut::Princess || k == Cut::Asscher ? 1.0f : r.Range(0.94f, 1.06f)));
		if (plain) { s.spec.table *= r.Range(0.95f, 1.06f); s.spec.crown += r.Range(-1.3f, 1.3f); s.spec.pavilion += r.Range(-0.6f, 0.6f); }
		s.spec.seed = r.Next();
		float wide = 1; if (k == Cut::RoseCut) wide = 1.22f; if (k == Cut::PointCut) wide = 0.80f; if (k == Cut::OvalMixed || k == Cut::CushionMixed) wide = 0.98f; if (k == Cut::Marquise || k == Cut::Baguette) wide = 1.35f; if (k == Cut::Pear) wide = 1.18f; if (k == Cut::OvalBrilliant) wide = 1.14f; if (k == Cut::EmeraldStep) wide = 1.06f; if (k == Cut::OldMine || k == Cut::OldSingle || k == Cut::TableCut || k == Cut::Asscher) wide = 0.95f; if (k == Cut::Rough) wide = 1.05f;
		s.spec.radius = 3.25f * std::pow(s.carat, 1.0f / 3) * wide * (v.cls == Class::Moissanite ? 1.03f : (v.cls == Class::CubicZirconia ? 0.84f : 1));
	}
	s.cut = BuildCut(s.spec);
	const float size = s.spec.radius / 3.25f;

	// ---- body
	fresh(1001);
	o.growthSeed = r.Range(1, 60); o.growthAzimuth = r.Range(0, 1.57f);
	o.growthOrigin = Normalize(Vec3{r.Range(-0.08f, 0.08f), r.Range(-0.08f, 0.08f), 1});
	const Vec3 white(0.0010f, 0.0010f, 0.0014f), tint(0.004f, 0.006f, 0.022f), yellow(0.012f, 0.035f, 0.24f);
	if (dia)
	{
		Obs col = draw({ Obs::ColourDF, Obs::ColourGM, Obs::ColourYellow });
		o.absO = col == Obs::ColourDF ? white : (col == Obs::ColourGM ? tint : yellow); o.absE = o.absO;
		if (v.cls == Class::Moissanite) { o.index = Vec3(2.633f, 2.654f, 2.706f); o.biref = 0.043f; o.cAxis = Normalize(Vec3{r.Range(-0.05f, 0.05f), r.Range(-0.05f, 0.05f), 1}); }
		if (v.cls == Class::CubicZirconia) o.index = Vec3(2.150f, 2.165f, 2.200f);
	}
	else
	{
		float depth = r.Range(0.75f, 1.25f);
		o.index = Vec3(1.762f, 1.769f, 1.781f); o.biref = -0.008f; o.cAxis = Normalize(Vec3{r.Range(-0.35f, 0.35f), r.Range(-0.35f, 0.35f), 1});
		o.absO = Vec3(0.012f, 0.50f, 0.27f) * depth; o.absE = Vec3(0.016f, 0.33f, 0.34f) * depth;
		if (v.cls == Class::Spinel) { o.index = Vec3(1.712f, 1.718f, 1.729f); o.biref = 0; o.absO = o.absE = Vec3(0.02f, 0.38f, 0.32f) * depth; }
		if (v.cls == Class::RedGlass) { float n = r.Range(1.52f, 1.68f); o.index = Vec3(n - 0.006f, n, n + 0.013f); o.biref = 0; o.absO = o.absE = Vec3(0.03f, 0.55f, 0.50f) * depth; }
		if (green || blue)
		{
			// deep enough to show the colour, pale enough to see into, whatever the size
			depth *= 1 / size; const Vec3 leafO(0.30f, 0.030f, 0.17f), leafE(0.32f, 0.045f, 0.11f), skyO(0.38f, 0.23f, 0.030f), skyE(0.34f, 0.155f, 0.045f), goldO(0.010f, 0.036f, 0.34f), goldE(0.008f, 0.026f, 0.25f), fireO(0.012f, 0.150f, 0.52f), fireE(0.030f, 0.105f, 0.42f);
			if (blue) drawOr({ Obs::ColourBlue, Obs::ColourGold, Obs::ColourOrange }, Obs::ColourBlue);
			const bool gold = s.Has(Obs::ColourGold), fire = s.Has(Obs::ColourOrange); o.absO = (green ? leafO : (fire ? fireO : (gold ? goldO : skyO))) * depth; o.absE = (green ? leafE : (fire ? fireE : (gold ? goldE : skyE))) * depth;
			if (green) { const float n = r.Range(1.576f, 1.588f); o.index = Vec3(n - 0.007f, n, n + 0.012f); o.biref = -r.Range(0.005f, 0.008f); o.bath = 1.575f; }
			if (v.cls == Class::SapHydrothermal) { o.absO = Vec3(0.34f, 0.10f, 0.045f) * depth; o.absE = Vec3(0.30f, 0.15f, 0.030f) * depth; }
			if (v.cls == Class::BlueSpinel) { o.index = Vec3(1.721f, 1.728f, 1.739f); o.biref = 0; o.absE = o.absO; }
			if (v.cls == Class::GreenGlass || v.cls == Class::BlueGlass) { const float n = v.cls == Class::GreenGlass ? r.Range(1.505f, 1.515f) : r.Range(1.50f, 1.56f); o.index = Vec3(n - 0.005f, n, n + 0.010f); o.biref = 0; o.absE = o.absO; o.bath = n; }
			if (v.cls == Class::EmAssembled) { o.absO = o.absE = Vec3(0.012f, 0.004f, 0.006f); o.growthRadius = r.Range(-0.12f, -0.02f); }
			if (v.cls == Class::SapGlassFilled) o.absO = o.absE = Vec3(0.030f, 0.022f, 0.006f);
			// flame fusion bends all its layers alike, seen or not
			if (v.cls == Class::SapFlameFusion) { o.growthFreq = r.Range(9, 15) / size; o.growthRadius = r.Range(6, 12); const float a = r.Range(0, 6.28f); o.growthOrigin = Normalize(Vec3{std::cos(a), std::sin(a), r.Range(-0.25f, 0.25f)}); }
		}
		if (v.cls == Class::RubyLaser) { o.biref = 0; o.absO = o.absE = Vec3(0.05f, 0.42f, 0.32f); o.haze = r.Range(0.16f, 0.30f); o.cAxis = Vec3(0, 0, 1); o.girdleRough = 0.3f; }
	}

	// ---- growth features seen across the stone
	for (const auto& q : v.p)
	{
		if (Info(q.first).kind == Kind::Whole) fresh((int)q.first);
		if (Info(q.first).kind != Kind::Whole || !r.Chance(q.second)) continue;
		fact(q.first);
		switch (q.first)
		{
		case Obs::GrowthSectors:
			o.growth = Growth::HphtSectors; o.growthStrength = 1; o.growthFreq = 7; o.growthRatio = r.Range(0.95f, 1.08f); o.growthOrigin = Vec3{r.Range(-0.2f, 0.2f), r.Range(-0.2f, 0.2f), s.cut.bottom * r.Range(0.4f, 0.6f)}; o.growthColor = Vec3(0.07f, 0.21f, 1.0f) * (1 / size); o.growthRadius = SectorWidth(s.cut); o.absO = o.absE = Vec3(0.006f, 0.014f, 0.06f);
			break;
		case Obs::OctahedralGraining:
			o.growth = Growth::OctahedralPatchy; o.growthStrength = 1; o.growthFreq = r.Range(4.5f, 7); o.growthColor = r.Chance(0.6f) ? Vec3(0.16f, 0.27f, 0.42f) : Vec3(0.20f, 0.20f, 0.20f); o.growthOrigin = Vec3{r.Range(-0.4f, 0.4f), r.Range(-0.4f, 0.4f), -0.4f};
			break;
		case Obs::CurvedStriae:
			if (blue) { o.growth = Growth::CurvedStriae; o.growthStrength = 1; o.growthColor = warm() ? Vec3(0.02f, 0.08f, 0.55f) : Vec3(0.60f, 0.36f, 0.05f); o.absO = o.absO * 0.45f; o.absE = o.absE * 0.45f; break; }
			o.growth = Growth::CurvedStriae; o.growthStrength = 1; o.growthFreq = r.Range(22, 38) / size; o.growthColor = Vec3(0.015f, 0.42f, 0.24f); o.absO = o.absO * 0.72f; o.absE = o.absE * 0.72f; o.growthRadius = r.Range(6, 12); { float a = r.Range(0, 6.28f); o.growthOrigin = Normalize(Vec3(std::cos(a), std::sin(a), r.Range(-0.25f, 0.25f))); }
			break;
		case Obs::AngularZoning:
			if (green || blue)
			{
				o.growth = Growth::AngularZoning; o.growthStrength = 1; o.growthFreq = r.Range(4, 7) / size; o.growthColor = green ? Vec3(0.34f, 0.04f, 0.20f) : (warm() ? Vec3(0.02f, 0.08f, 0.55f) : Vec3(0.60f, 0.36f, 0.05f)); o.absO = o.absO * 0.5f; o.absE = o.absE * 0.5f; o.growthOrigin = Vec3{r.Range(-0.7f, 0.7f), r.Range(-0.5f, 0.5f), 0};
				break;
			}
			o.growth = Growth::AngularZoning; o.growthStrength = 1; o.growthFreq = r.Range(5, 9) / size; o.growthColor = Vec3(0.02f, 0.55f, 0.32f); o.absO = o.absO * 0.65f; o.absE = o.absE * 0.65f; o.growthOrigin = Vec3{r.Range(-0.7f, 0.7f), r.Range(-0.5f, 0.5f), 0};
			break;
		case Obs::ChevronGrowth: case Obs::SeedPlate:
		{
			const bool plate = q.first == Obs::SeedPlate; const Vec3 body = o.absO;
			if (plate && !s.Has(Obs::ChevronGrowth)) fact(Obs::ChevronGrowth);
			if (o.growth != Growth::Chevron)
			{
				const float a = r.Range(0, 6.28f); o.growth = Growth::Chevron; o.growthStrength = 1; o.growthFreq = r.Range(2.6f, 3.6f) / size; o.growthOrigin = Normalize(Vec3{std::cos(a), std::sin(a), r.Range(-0.2f, 0.2f)}); o.growthRatio = 0;
				o.growthColor = body * 1.35f; o.absO = o.absO * 0.35f; o.absE = o.absE * 0.35f;
			}
			if (plate) { o.growthRatio = r.Range(0.32f, 0.50f); o.growthRadius = r.Range(-0.5f, 0.5f) * size; o.growthColor = o.growthColor * 1.1f; o.absO = o.absO * 0.2f; o.absE = o.absE * 0.2f; }
			break;
		}
		case Obs::ColourSkin:
		{
			const bool gold = warm();
			o.growth = Growth::Skin; o.growthStrength = 1; o.growthFreq = r.Range(2.0f, 3.0f); o.growthRadius = r.Range(0.16f, 0.21f); o.growthColor = gold ? Vec3(0.15f, 1.1f, 2.9f) : Vec3(2.8f, 1.7f, 0.25f); o.absO = o.absE = gold ? Vec3(0.02f, 0.05f, 0.05f) : Vec3(0.030f, 0.020f, 0.005f);
			break;
		}
		case Obs::GlassSwirls:
			if (blue) { o.growth = Growth::Swirl; o.growthStrength = 1; o.growthFreq = r.Range(0.7f, 1.1f); o.growthColor = Vec3(0.50f, 0.32f, 0.05f); o.absO = o.absE = o.absO * 0.5f; break; }
			o.growth = Growth::Swirl; o.growthStrength = 1; o.growthFreq = r.Range(0.7f, 1.1f); o.growthColor = Vec3(0.02f, 0.40f, 0.34f); o.absO = o.absE = o.absO * 0.7f;
			break;
		case Obs::GrainMosaic:
			o.growth = Growth::Grains; o.growthStrength = 1; o.growthFreq = r.Range(3.0f, 4.5f); o.growthColor = Vec3(0.10f, 0.55f, 0.42f);
			break;
		default: break;
		}
	}
	if (v.cls == Class::DiaCVD) { o.growth = Growth::CvdLayers; o.growthFreq = 7; o.growthStrength = 0; }

	// ---- instrument readings
	fresh(1002);
	switch (draw({ Obs::StrainMosaic, Obs::StrainTatami, Obs::StrainColumns, Obs::StrainNone, Obs::PolarBlinks, Obs::PolarDark, Obs::PolarSnake, Obs::PolarGrains }))
	{
	case Obs::StrainMosaic: o.strain = Strain::Mosaic; o.strainStrength = 1.8f; o.strainFreq = 0.8f; break;
	case Obs::StrainTatami: o.strain = Strain::Tatami; o.strainStrength = 1.5f; o.strainFreq = 9; break;
	case Obs::StrainColumns: o.strain = Strain::CvdColumns; o.strainStrength = 1.0f; o.strainFreq = 2.3f; break;
	case Obs::StrainNone: o.strain = Strain::Faint; o.strainStrength = 0.80f / s.cut.rx; o.strainFreq = 2.0f / s.cut.rx; break;      // by size, so that a small stone shows it too
	case Obs::PolarSnake: o.strain = Strain::Snake; o.strainStrength = 0.5f; o.strainFreq = 0.5f; break;
	case Obs::PolarGrains: o.strain = Strain::Grains; o.strainStrength = 6; o.strainFreq = 4; break;
	default: break;
	}
	if (v.cls >= Class::RubyNatural && v.cls <= Class::RubyFlux) fact(Obs::PolarBlinks);
	if (IsBeryl(v.cls) || IsSapphire(v.cls)) fact(Obs::PolarBlinks);
	const float Dim = 0.031f;      // a dim glow is a small part of a bright one: nobody should have to guess which it is
	switch (draw({ Obs::LwInert, Obs::LwBlue, Obs::LwYellowGreen, Obs::LwOrange, Obs::LwRedStrong, Obs::LwRedWeak, Obs::LwCrackNet, Obs::LwPatchy }))
	{
	case Obs::LwPatchy: break;
	case Obs::LwBlue: o.lw = Vec3(0.08f, 0.24f, 1.0f) * 0.55f; break;
	case Obs::LwYellowGreen: o.lw = Vec3(0.45f, 0.62f, 0.12f) * Dim; break;
	case Obs::LwOrange: o.lw = Vec3(0.95f, 0.38f, 0.06f) * Dim; break;
	case Obs::LwRedStrong: o.lw = Vec3(1.0f, 0.030f, 0.030f) * 0.85f; break;
	case Obs::LwRedWeak: o.lw = Vec3(1.0f, 0.04f, 0.04f) * Dim; break;
	case Obs::LwCrackNet: o.lw = green ? Vec3(0.03f, 0.05f, 0.03f) : Vec3(1.0f, 0.04f, 0.04f) * 0.35f; o.fillerGlow = 0.8f; break;
	default: break;
	}
	o.lwPattern = o.lw;
	if (s.Has(Obs::LwPatchy)) { o.lw = Vec3(0.02f, 0.02f, 0.01f); o.lwPattern = Vec3(0.75f, 0.80f, 0.34f) * 0.45f; o.glowGrowth = Growth::AngularZoning; if (o.growth == Growth::None) o.growthFreq = 5; }
	Obs sw = draw({ Obs::SwInert, Obs::SwWeakerBlue, Obs::SwYellowGreen, Obs::SwCross, Obs::SwRed, Obs::SwChalky, Obs::SwCurved });
	if (sw == Obs::SwWeakerBlue && !s.Has(Obs::LwBlue)) { s.facts.back() = Obs::SwInert; sw = Obs::SwInert; }   // cannot be weaker than nothing
	if (s.Has(Obs::LwBlue) && sw != Obs::SwWeakerBlue) { s.facts.back() = Obs::SwWeakerBlue; sw = Obs::SwWeakerBlue; }
	if (blue || green)
	{
		const Vec3 milk(0.52f, 0.66f, 0.95f);
		if (sw == Obs::SwRed) o.sw = o.swPattern = Vec3(1.0f, 0.05f, 0.05f) * Dim;
		if (sw == Obs::SwCurved) { o.sw = milk * 0.015f; o.swPattern = milk * 0.30f; o.glowGrowth = Growth::CurvedStriae; }
		if (sw == Obs::SwChalky)
		{
			// straight zones in a crystal that has them, an even haze in glass, spinel and flame fusion
			const bool zones = v.cls == Class::SapNatural || v.cls == Class::SapHeated || v.cls == Class::SapDiffused || v.cls == Class::SapFlux;
			o.swPattern = (v.cls == Class::SapFlux ? Vec3(0.72f, 0.80f, 0.45f) : milk) * 0.36f; o.sw = zones ? o.swPattern * 0.08f : o.swPattern * 0.6f;
			if (zones) { o.glowGrowth = Growth::AngularZoning; if (o.growth != Growth::AngularZoning) o.growthFreq = o.growth == Growth::Skin ? o.growthFreq : 5; } else o.swPattern = o.sw;
		}
		sw = Obs::Count;
	}
	switch (sw)
	{
	case Obs::SwWeakerBlue: o.sw = o.swPattern = Vec3(0.10f, 0.26f, 1.0f) * (Dim * 1.6f); break;
	case Obs::SwYellowGreen: o.sw = o.swPattern = Vec3(0.50f, 0.80f, 0.10f) * 0.40f; break;
	case Obs::SwCross: o.sw = Vec3(0.02f, 0.03f, 0.01f); o.swPattern = Vec3(0.70f, 0.90f, 0.16f) * 0.9f; o.glowGrowth = Growth::HphtSectorsPlain; break;
	case Obs::SwRed: o.sw = o.swPattern = Vec3(1.0f, 0.05f, 0.05f) * Dim; break;
	case Obs::SwChalky: if (v.cls != Class::RubyHeated && o.growth == Growth::None) { o.sw = o.swPattern = Vec3(0.68f, 0.42f, 0.55f) * 0.5f; break; }   // no crystal, no zones
		o.sw = Vec3(0.75f, 0.12f, 0.15f) * 0.4f; o.swPattern = Vec3(0.60f, 0.72f, 0.95f) * 0.7f; o.glowGrowth = o.growth == Growth::None ? Growth::AngularZoning : o.growth; if (o.growth == Growth::None) o.growthFreq = 6; break;
	default: break;
	}
	fresh(1003);
	Obs glow = dia ? draw({ Obs::GlowNone, Obs::GlowBrief, Obs::GlowLong, Obs::GlowShift }) : fact(Obs::GlowNone);
	// No source reports a CVD diamond that is dark under the short-wave lamp and glows after it.
	if (v.cls == Class::DiaCVD && glow == Obs::GlowBrief && s.Has(Obs::SwInert)) { s.facts.back() = Obs::GlowNone; glow = Obs::GlowNone; }
	// Reported for HPHT (2 of 44 in S11): dark under the lamp, yet it glows on. Such a glow is weak, or it would have been seen with the lamp on.
	const float faint = s.Has(Obs::SwInert) ? 0.40f : 1.0f;
	if (glow == Obs::GlowBrief) { o.phosSeconds = 0.35f; o.phos = Vec3(0.10f, 0.38f, 0.66f) * 0.45f * faint; }
	if (glow == Obs::GlowLong) { o.phosSeconds = r.Range(9, 28) * 0.7f; o.phos = (r.Chance(0.5f) ? Vec3(0.12f, 0.62f, 0.60f) : Vec3(0.55f, 0.70f, 0.18f)) * 0.55f * faint; }
	if (glow == Obs::GlowShift)
	{
		// half-lives as measured in S11: 8.6 to 9.2 s for the band at 500 nm, about 32.5 s for the one at 575 nm
		const float a = r.Range(8.5f, 9.2f), b = r.F(); o.phosSeconds = a; o.phosLateSeconds = 32.5f; o.phos = Vec3(0, 0.33f, 0.72f) * 0.20f * faint; o.phosLate = Vec3(1, 0.42f, 0) * (0.24f * (0.23f + 0.06f * b)) * faint;
	}
	fresh(1004);
	fact(dia && v.cls != Class::CubicZirconia ? Obs::ThermalDiamond : Obs::ThermalNot);
	if (dia) { draw({ Obs::ConductNone, Obs::ConductSome }); draw({ Obs::MagnetNone, Obs::MagnetPull }); } else { fact(Obs::ConductNone); fact(Obs::MagnetNone); }
	// a magnet needs metal to pull on
	if (s.Has(Obs::MagnetPull) && v.cls != Class::DiaHPHT && Likelihood(Obs::MetalFlux, v) < 0.99f) { /* flux may be too small to see; allowed */ }
	switch (v.cls)
	{
	case Class::Moissanite: s.sg = 3.22f; fact(Obs::SgMoissanite); break;
	case Class::CubicZirconia: s.sg = r.Range(5.65f, 5.95f); fact(Obs::SgZirconia); break;
	case Class::Spinel: s.sg = 3.60f; fact(Obs::SgSpinel); break;
	case Class::RedGlass: s.sg = r.Chance(0.5f) ? r.Range(2.5f, 3.2f) : r.Range(4.3f, 4.7f); fact(Obs::SgGlass); break;
	case Class::RubyLaser: s.sg = r.Range(3.55f, 3.82f); fact(Obs::SgPorous); break;
	case Class::GreenGlass: case Class::BlueGlass: s.sg = r.Range(2.44f, 2.56f); fact(Obs::SgGlass); break;
	case Class::BlueSpinel: s.sg = 3.64f; fact(Obs::SgSpinel); break;
	case Class::EmFlux: s.sg = 2.652f; fact(Obs::SgBerylLow); break;
	case Class::EmNatural: case Class::EmFilled: case Class::EmHydrothermal: case Class::EmAssembled: s.sg = v.cls == Class::EmNatural || v.cls == Class::EmFilled ? r.Range(2.70f, 2.755f) : r.Range(2.69f, 2.71f); fact(Obs::SgBeryl); break;
	default: s.sg = dia ? 3.52f : 4.00f; fact(dia ? Obs::SgDiamond : Obs::SgCorundum); break;
	}
	s.sg += r.Range(-0.012f, 0.012f) * (v.cls == Class::EmFlux ? 0.4f : 1.0f);
	if (v.cls == Class::EmFlux && Draw(v, { Obs::RiBerylLow, Obs::RiBeryl }, r) == Obs::RiBerylLow) { const float n = r.Range(1.5615f, 1.5645f); o.index = Vec3(n - 0.007f, n, n + 0.012f); o.biref = -r.Range(0.003f, 0.004f); fact(Obs::RiBerylLow); }
	s.ri = o.index.y;
	if (dia) fact(Obs::RiOver);
	else if (v.cls == Class::Spinel) fact(Obs::RiSpinel);
	else if (v.cls == Class::RedGlass || v.cls == Class::GreenGlass || v.cls == Class::BlueGlass) fact(Obs::RiGlass);
	else if (green) { if (!s.Has(Obs::RiBerylLow)) fact(Obs::RiBeryl); }
	else if (v.cls == Class::BlueSpinel) fact(Obs::RiSynSpinel);
	else fact(v.cls == Class::RubyLaser ? Obs::RiPatchy : Obs::RiCorundum);
	if (s.Has(Obs::RiCorundum)) s.ri = 1.770f;      // what the scale says and the choice promises: 1.762 and 1.770
	if (green || blue)
	{
		drawOr({ Obs::DichroOne, Obs::DichroBlue, Obs::DichroWeak }, green ? Obs::DichroGreen : Obs::DichroBlue); drawOr({ Obs::LineNone, Obs::LineDye, Obs::LineIron, Obs::LineCobalt }, green ? Obs::LineEmerald : Obs::LineNone);
		draw({ Obs::LabNatural, Obs::LabHydrothermal, Obs::LabFlux, Obs::LabMelt, Obs::LabFiller, Obs::LabDiffused, Obs::LabOther });
		// the pair of colours goes with the colour of the stone, and one hydrothermal kind has a pair of its own
		for (Obs& f : s.facts) if (f == Obs::DichroWeak || f == Obs::DichroBlue) f = s.Has(Obs::ColourOrange) ? Obs::DichroOrange : (s.Has(Obs::ColourGold) ? Obs::DichroWeak : (v.cls == Class::SapHydrothermal ? Obs::DichroNickel : Obs::DichroBlue));
	}
	else if (!dia) { fact(v.cls == Class::RubyLaser ? Obs::DichroPatchy : (v.cls == Class::Spinel || v.cls == Class::RedGlass ? Obs::DichroOne : Obs::DichroTwo)); fact(v.cls == Class::Spinel || v.cls == Class::RedGlass ? Obs::LineSpinel : Obs::LineRuby); }
	else draw({ Obs::Line415, Obs::LineNone });
	{
		// What the two windows show. Set with the reading and not worked out from the body, whose colour may sit in zones or in a skin.
		auto pair = [&](const Vec3& a, const Vec3& b) { o.dichroO = a; o.dichroE = b; };
		// A single colour is the body's own hue, never paler than the eye needs to name it: in glass most of the colour sits in swirls.
		const Vec3 body = o.absO * 0.5f + o.absE * 0.5f; const float apart = std::max({ body.x, body.y, body.z }) - std::min({ body.x, body.y, body.z }), path = std::max(1.6f * s.cut.ry, apart > 0 ? 1.4f / apart : 0.0f);
		const Vec3 one = Vec3(std::exp(-body.x * path), std::exp(-body.y * path), std::exp(-body.z * path)) * 0.85f; pair(one, one);
		if (v.cls == Class::EmAssembled) pair(Vec3(0.077f, 0.620f, 0.203f), Vec3(0.077f, 0.620f, 0.203f));      // the halves are pale: the green is that of the three layers of the join, one after the other
		if (s.Has(Obs::DichroTwo)) pair(Vec3(0.56f, 0.012f, 0.150f), Vec3(0.80f, 0.090f, 0.018f));
		if (s.Has(Obs::DichroGreen)) pair(Vec3(0.010f, 0.330f, 0.215f), Vec3(0.200f, 0.430f, 0.022f));
		if (s.Has(Obs::DichroBlue)) pair(Vec3(0.085f, 0.045f, 0.560f), Vec3(0.022f, 0.260f, 0.400f));
		if (s.Has(Obs::DichroNickel)) pair(Vec3(0.330f, 0.060f, 0.520f), Vec3(0.012f, 0.300f, 0.330f));
		if (s.Has(Obs::DichroWeak)) pair(Vec3(0.800f, 0.570f, 0.060f), Vec3(0.820f, 0.625f, 0.110f));
		if (s.Has(Obs::DichroOrange)) pair(Vec3(0.880f, 0.200f, 0.012f), Vec3(0.500f, 0.300f, 0.040f));
		if (s.Has(Obs::DichroPatchy)) pair(Vec3(0.58f, 0.020f, 0.150f), Vec3(0.78f, 0.110f, 0.030f));   // the colours of single grains
	}
	if (!dia && v.cls != Class::RubyGlassFilled && v.cls != Class::EmFilled && v.cls != Class::SapGlassFilled) fact(Obs::NoFiller);
	// Readings added after players had met these stones roll dice of their own, so everything else about a stone stays as it was.
	Rng own(seed * 193 + profile * 6151 + 71); auto late = [&](std::initializer_list<Obs> set) { return fact(Draw(v, set, own)); };
	if (!green && !blue) late({ Obs::LabDiamond, Obs::LabHPHT, Obs::LabCVD, Obs::LabNatural, Obs::LabHeated, Obs::LabFiller, Obs::LabMelt, Obs::LabFlux, Obs::LabGrains, Obs::LabOther });
	if (green)
	{
		// chromium makes the stone itself glow red to orange, iron damps it, and a filler shows as blue lines
		const bool cracks = late({ Obs::DeepCracks, Obs::DeepEven }) == Obs::DeepCracks; const float weak = std::string(v.key) == "em_schist" ? 0.5f : 1; const Vec3 body = own.Chance(0.5f) ? Vec3(0.40f, 0.030f, 0.035f) : Vec3(0.46f, 0.135f, 0.025f);
		o.deep = v.cls == Class::GreenGlass ? Vec3(0.045f, 0.085f, 0.075f) : (v.cls == Class::EmAssembled ? Vec3(0.05f, 0.06f, 0.10f) : body * weak); o.deepPattern = cracks ? Vec3(0.12f, 0.32f, 1.0f) : o.deep;
	}
	else switch (draw({ Obs::DeepOctahedral, Obs::DeepNetwork, Obs::DeepSectors, Obs::DeepStriations, Obs::DeepCurved, Obs::DeepAngular, Obs::DeepEven, Obs::DeepGrains, Obs::DeepCracks }))
	{
	case Obs::DeepCracks: o.deep = Vec3(0.02f, 0.025f, 0.05f); o.deepPattern = Vec3(0.45f, 0.62f, 1.0f); break;
	case Obs::DeepOctahedral: o.deep = Vec3(0.02f, 0.06f, 0.22f); o.deepPattern = Vec3(0.12f, 0.32f, 1.0f); break;
	case Obs::DeepNetwork: o.deep = Vec3(0.03f, 0.06f, 0.24f); o.deepPattern = Vec3(0.20f, 0.42f, 1.0f); break;
	case Obs::DeepSectors: o.deep = Vec3(0.02f, 0.10f, 0.11f); o.deepPattern = Vec3(0.14f, 0.78f, 0.62f); break;
	case Obs::DeepStriations:
	{
		// left as grown: orange or red from nitrogen beside a gap. Heated under pressure: mostly greenish blue, also blue and green.
		const float x = own.F(); if (std::string(v.key) == "cvd_asgrown") { o.deep = x < 0.6f ? Vec3(0.30f, 0.060f, 0.012f) : Vec3(0.26f, 0.016f, 0.055f); o.deepPattern = x < 0.6f ? Vec3(0.80f, 0.23f, 0.045f) : Vec3(0.78f, 0.085f, 0.20f); break; }
		o.deep = x < 0.45f ? Vec3(0.04f, 0.34f, 0.30f) : (x < 0.82f ? Vec3(0.03f, 0.13f, 0.44f) : Vec3(0.05f, 0.30f, 0.09f)); o.deepPattern = x < 0.45f ? Vec3(0.14f, 0.72f, 0.60f) : (x < 0.82f ? Vec3(0.16f, 0.42f, 1.0f) : Vec3(0.24f, 0.80f, 0.24f)); break;
	}
	case Obs::DeepCurved: case Obs::DeepAngular: o.deep = blue ? Vec3(0.03f, 0.06f, 0.14f) : Vec3(0.40f, 0.03f, 0.06f); o.deepPattern = !blue ? Vec3(0.85f, 0.30f, 0.45f) : (v.cls == Class::SapFlux ? Vec3(0.55f, 0.80f, 0.35f) : Vec3(0.30f, 0.48f, 0.95f)); break;
	case Obs::DeepGrains: o.deep = Vec3(0.30f, 0.02f, 0.03f); o.deepPattern = Vec3(0.95f, 0.12f, 0.12f); break;
	default: o.deep = o.deepPattern = dia ? Vec3(0.04f, 0.05f, 0.09f) : blue ? Vec3(0.05f, 0.08f, 0.18f) : Vec3(0.45f, 0.04f, 0.05f); break;
	}

	// ---- things inside
	Maker m{ s, r, size };
	for (const auto& q : v.p)
	{
		if (Info(q.first).kind == Kind::Pick) fresh((int)q.first);
		if (Info(q.first).kind != Kind::Pick || !r.Chance(q.second)) continue;
		s.features.push_back(Feature{ q.first, Sight() }); m.feature = (int)s.features.size() - 1; m.Make(q.first);
	}
	if (v.cls == Class::EmAssembled) { s.features.push_back(Feature{ Obs::ColourSheet, Sight() }); m.feature = (int)s.features.size() - 1; m.Make(Obs::ColourSheet); }
	if (green && s.Has(Obs::LwCrackNet) && !s.features.empty())
	{
		// a filler can only glow where there is one
		bool film = false; for (const Inclusion& i : s.inclusions) if (i.pat == PlatePat::Filled && i.shape == Shape::Plate) film = true;
		if (!film) { *std::find(s.facts.begin(), s.facts.end(), Obs::LwCrackNet) = Obs::LwInert; o.lw = o.lwPattern = Vec3(); o.fillerGlow = 0; }
	}
	if (s.inclusions.size() > (size_t)MaxInclusions) s.inclusions.resize(MaxInclusions);
	if (wish) { for (Feature& f : s.features) if (f.obs != Obs::ColourSheet) s.facts.push_back(f.obs); return s; }      // where to look is worked out when asked for
	FindSights(s);
	for (Feature& f : s.features)
	{
		if (f.obs == Obs::ColourSheet) f.sight = SideOn(s);
		else if (f.sight.found) s.facts.push_back(f.obs);
	}
	return s;
}

inline Stone Generate(int profile, uint64_t seed) { return Generate(Profiles()[profile], profile, seed); }

// Face up in the immersion cell, where light goes nearly straight, so a thing lies where it seems to lie.
inline Sight Soaked(const Stone& s, Obs o)
{
	for (int pose = 0; pose < 3; pose++) for (size_t n = 0; n < s.inclusions.size(); n++)
	{
		const Inclusion& k = s.inclusions[n]; if (s.features[k.feature].obs != o || k.shape == Shape::Cloud) continue;
		Sight g; g.found = true; g.immersion = true; g.light = Light::Diffuse; g.yaw = 0.2f; g.pitch = 0.16f * pose; g.mag = 60; g.pixels = 100;
		View v = ViewFrom(g); const Vec3 at(Dot(v.row0, k.pos), Dot(v.row1, k.pos), Dot(v.row2, k.pos));
		g.x = at.x; g.y = at.y; g.focus = at.z;
		const Pick p = PickRay(Pack(s.cut, s.optics, s.inclusions, ViewFrom(g)), 0, 0);
		if (p.inclusion >= 0 && s.features[s.inclusions[p.inclusion].feature].obs == o && p.blur < 0.05f) return g;
	}
	return Sight();
}

// Where a feature shows best. Features spread through the whole stone have a fixed way of looking at them.
inline Sight SightFor(const Stone& s, Obs o, bool immersion)
{
	if (o == Obs::InkSpots && immersion) { const Sight g = Soaked(s, o); if (g.found) return g; }
	for (const Feature& f : s.features) if (f.obs == o) { Sight g = f.sight; g.immersion = g.immersion && immersion; return g; }
	Sight g; if (Info(o).kind != Kind::Whole) return g;
	g.found = true; g.yaw = 0.2f; g.light = Light::Diffuse; g.mag = 32; g.focus = s.cut.top * 0.3f; g.immersion = immersion; g.pixels = 100;
	if (o == Obs::FacetDoubling)
	{
		// tilt off the optic axis, then bring the point of the pavilion, where the edges meet, into the middle and into focus
		g.pitch = 0.60f; g.roll = 0.10f; g.mag = 75; g.immersion = false;
		const gemhlsl::float3 culet(0, 0, s.cut.bottom * 0.97f);
		View v = ViewFrom(g); v.aperture = 0; std::vector<Vec4> d = Pack(s.cut, s.optics, {}, v); gemhlsl::GemData = reinterpret_cast<const gemhlsl::float4*>(d.data());
		float cx = 0, cy = 0, best = 99;
		for (float step = s.cut.rx * 0.1f; step > 0.004f; step *= 0.3f)
		{
			const float ox = cx, oy = cy;
			for (int i = -10; i <= 10; i++) for (int j = -10; j <= 10; j++) { d[1].w = ox + i * step; d[2].w = oy + j * step; const float m = SpreadAt(0, 0, culet, 0); if (m < best) { best = m; cx = d[1].w; cy = d[2].w; } }
		}
		g.x = d[1].w = cx; g.y = d[2].w = cy; d[0].y = 0.05f; best = 99;
		for (int i = -40; i <= 40; i++) { d[0].x = i * 0.05f * s.cut.rx / 3; const float m = SpreadAt(0, 0, culet, 0); if (m < best) { best = m; g.focus = d[0].x; } }
	}
	if (o == Obs::NoFiller) { g.light = Light::Overhead; g.focus = s.cut.top; g.immersion = false; }
	return g;
}

// Deep-UV growth pattern that belongs with each reading, for the imager.
inline Optics DeepOptics(const Stone& s)
{
	Optics o = s.optics;
	if (s.Has(Obs::DeepOctahedral)) { o.glowGrowth = Growth::OctahedralPatchy; if (o.growth != Growth::OctahedralPatchy) { o.growthFreq = 4.5f; o.growthOrigin = Vec3(0.2f, 0.1f, -0.5f); } }
	if (s.Has(Obs::DeepNetwork)) { o.glowGrowth = Growth::Web; o.growthFreq = 1.5f; }
	if (s.Has(Obs::DeepSectors)) { o.glowGrowth = Growth::HphtSectorsPlain; if (o.growth != Growth::HphtSectors) { o.growthRatio = 1; o.growthRadius = SectorWidth(s.cut); o.growthOrigin = Vec3(0, 0, s.cut.bottom * 0.5f); } }
	if (s.Has(Obs::DeepStriations)) { o.glowGrowth = Growth::CvdLayers; o.growthFreq = 9; o.growthOrigin = Normalize(Vec3(0.25f, 0.1f, 1)); }
	if (s.Has(Obs::DeepCurved)) o.glowGrowth = Growth::CurvedStriae;
	if (s.Has(Obs::DeepAngular)) { o.glowGrowth = Growth::AngularZoning; if (o.growth != Growth::AngularZoning) o.growthFreq = 6; }
	// a ratio of two asks the web for a few thin, broken lines: published pictures of filled emeralds show those and not a net
	if (s.Has(Obs::DeepCracks)) { o.glowGrowth = Growth::Web; const bool few = Info(s.truth).species == Species::Emerald; o.growthFreq = few ? 0.55f : 0.8f; if (few) o.growthRatio = 2; }
	if (s.Has(Obs::DeepGrains)) o.glowGrowth = Growth::Grains;
	return o;
}
inline Optics OpticsFor(const Stone& s, const View& v)
{
	Optics o = v.lamp == Lamp::DeepUV ? DeepOptics(s) : s.optics;
	if (v.lamp == Lamp::ShortWave && s.Has(Obs::SwCross) && o.growth != Growth::HphtSectors) { o.growthRatio = 1; o.growthRadius = SectorWidth(s.cut); o.growthOrigin = Vec3(0, 0, s.cut.bottom * 0.5f); }
	return o;
}
}

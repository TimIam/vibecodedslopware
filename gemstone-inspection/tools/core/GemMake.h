// A stone made to order: pick a material and a cut, switch each thing it can show on or off, and move what is inside.
// Only what the evidence table lists for that material is on offer, so nobody can build a stone that does not exist.
#pragma once
#include "GemStone.h"

namespace Gem
{
// One thing that moves as a whole: a crystal, a crack with its bubbles, a cloud. n: its number among those of the same sign.
struct Thing { Obs obs = Obs::Count; int n = 0; Vec3 at; bool fixed = false, level = false; std::vector<int> parts; };      // level: keeps its height

// ---------------------------------------------------------------- what may be chosen
// Readings on one scale: only one of them can be true. -1: not a reading.
inline int ScaleOf(Obs o)
{
	if (o == Obs::UnderHalf || o == Obs::OverHalf) return 101;
	if (OnPaper(o)) return 100;
	if (Info(o).kind != Kind::Reading) return -1;
	return (int)Info(o).tool + (IsShortWave(o) ? 50 : 0);
}
inline int CountOn(const Profile& v, int scale) { int n = 0; for (const auto& q : v.p) if (ScaleOf(q.first) == scale) n++; return n; }
enum class Offer { None = 0, Always, Switch, OneOf };
inline Offer Offered(const Profile& v, Obs o)
{
	float often = 0; for (const auto& q : v.p) if (q.first == o) often = q.second;
	if (often <= 0) return Offer::None;
	const int s = ScaleOf(o);
	if (s >= 0) return s == 101 || Info(o).tool == Tool::Dichroscope || CountOn(v, s) < 2 ? Offer::None : Offer::OneOf;      // the weight says the one, the colour the other
	if (o == Obs::PoreLayer || o == Obs::BlueCracks || (Info(o).kind == Kind::Whole && often > 0.999f)) return Offer::Always;      // without it this would be another material
	return Offer::Switch;
}
inline bool IsFiller(Obs o) { return o == Obs::FilledFracture || o == Obs::FlatBubble || o == Obs::OilResidue || o == Obs::BlueCracks; }

// ---------------------------------------------------------------- keeping things inside the stone
// How far a shape reaches from its middle in direction n.
inline float ReachOf(const Inclusion& k, const Vec3& n)
{
	const Vec3 u = Normalize(k.u), w = Normalize(Cross(u, k.v)), y = Cross(w, u); const float a = std::fabs(Dot(n, u)) * k.half.x, b = std::fabs(Dot(n, y)) * k.half.y, c = std::fabs(Dot(n, w)) * k.half.z;
	switch (k.shape)
	{
	case Shape::Box: return a + b + c;
	case Shape::Octahedron: return std::max(a, std::max(b, c));
	case Shape::HexPrism: return 1.16f * std::sqrt(a * a + b * b) + c;
	case Shape::Needle: return a + k.half.y;
	case Shape::Plate: return k.pat == PlatePat::HexPlate || k.pat == PlatePat::Cavity ? std::sqrt(a * a + b * b) : 0.03f;      // cracks and veils may run out to the surface, as real ones do; their middle stays inside
	case Shape::Cloud: return 0.05f;
	default: return std::sqrt(a * a + b * b + c * c);
	}
}
// The faces that hold things in. A round girdle becomes 32 flat ones.
inline std::vector<Plane> Walls(const CutShape& c)
{
	std::vector<Plane> w = c.planes; if (!c.stepped) for (int i = 0; i < 32; i++) { const float a = i * Pi / 16, x = std::cos(a), y = std::sin(a); w.push_back(Plane{ Vec3(x, y, 0), std::sqrt(c.rx * c.rx * x * x + c.ry * c.ry * y * y) * 0.995f }); }
	return w;
}
const float Skin = 0.02f;      // mm of stone left between a thing and the nearest face

struct Making
{
	int profile = 0; uint64_t seed = 1; Cut cut = Cut::RoundBrilliant; float carat = 1.5f;
	std::vector<Obs> on;
	struct Moved { Obs obs; int n; Vec3 at; }; std::vector<Moved> moved;      // at: parts of the way from the middle to the edge, so it holds for every cut and size
	std::vector<Thing> things;

	const Profile& kind() const { return Profiles()[profile]; }
	bool On(Obs o) const { return std::find(on.begin(), on.end(), o) != on.end(); }
	static bool Rough(const Profile& v) { return v.cls == Class::RubyLaser; }

	// Starts with what this material usually shows.
	static Making Usual(int profile, uint64_t seed)
	{
		Making m; m.profile = std::max(0, std::min((int)Profiles().size() - 1, profile)); m.seed = seed; const Profile& v = m.kind(); const Species sp = Info(v.cls).species;
		m.cut = Rough(v) ? Cut::Rough : (sp == Species::Emerald ? Cut::EmeraldStep : (sp == Species::Diamond ? Cut::RoundBrilliant : Cut::OvalMixed)); m.carat = sp == Species::Diamond ? 1.5f : 2.0f;
		Obs first = Obs::Count; float top = 0; bool any = false;
		for (const auto& q : v.p)
		{
			const Offer o = Offered(v, q.first);
			if (o == Offer::Switch) { if (q.second >= 0.5f) { m.on.push_back(q.first); any = any || Info(q.first).kind == Kind::Pick; } if (Info(q.first).kind == Kind::Pick && q.second > top) { top = q.second; first = q.first; } }
			if (o == Offer::OneOf) { bool best = true; for (const auto& k : v.p) if (ScaleOf(k.first) == ScaleOf(q.first) && (k.second > q.second || (k.second == q.second && k.first < q.first))) best = false; if (best) m.on.push_back(q.first); }
		}
		if (!any && first != Obs::Count) m.on.push_back(first);
		for (Obs o : std::vector<Obs>(m.on)) m.Set(o, true);
		return m;
	}
	void Drop(Obs o) { on.erase(std::remove(on.begin(), on.end(), o), on.end()); }
	void Take(Obs o)
	{
		if (Offered(kind(), o) == Offer::None || Offered(kind(), o) == Offer::Always || On(o)) return;
		if (Offered(kind(), o) == Offer::OneOf) for (const auto& q : kind().p) if (ScaleOf(q.first) == ScaleOf(o)) Drop(q.first);
		on.push_back(o);
	}
	// the usual reading on this scale, leaving out one
	void Usually(int scale, Obs but) { Obs best = Obs::Count; float top = 0; for (const auto& q : kind().p) if (ScaleOf(q.first) == scale && q.first != but && q.second > top) { top = q.second; best = q.first; } if (best != Obs::Count) Take(best); }
	bool Filled() const { for (const auto& q : kind().p) if (IsFiller(q.first) && (On(q.first) || Offered(kind(), q.first) == Offer::Always)) return true; return false; }

	// Switches one thing. Some go together: the last one touched has its way.
	void Set(Obs o, bool yes)
	{
		const Offer f = Offered(kind(), o); if (f == Offer::None || f == Offer::Always || (f == Offer::OneOf && !yes)) return;
		if (yes) Take(o); else Drop(o);
		const int lw = (int)Tool::UVLamp, sw = lw + 50;
		// a natural blue glow is always weaker under short wave, and nothing can be weaker than no glow
		if (yes && o == Obs::LwBlue) Take(Obs::SwWeakerBlue);
		if (yes && ScaleOf(o) == lw && o != Obs::LwBlue && On(Obs::SwWeakerBlue)) Usually(sw, Obs::SwWeakerBlue);
		if (yes && o == Obs::SwWeakerBlue) Take(Obs::LwBlue);
		if (yes && ScaleOf(o) == sw && o != Obs::SwWeakerBlue && On(Obs::LwBlue)) Usually(lw, Obs::LwBlue);
		// a CVD diamond that glows on also glows under the lamp
		if (kind().cls == Class::DiaCVD) { if (yes && o == Obs::GlowBrief && On(Obs::SwInert)) Take(Obs::SwYellowGreen); if (yes && o == Obs::SwInert && On(Obs::GlowBrief)) Take(Obs::GlowNone); }
		// a magnet pulls on metal, where this material has any
		if (Offered(kind(), Obs::MetalFlux) == Offer::Switch) { if (yes && o == Obs::MagnetPull) Take(Obs::MetalFlux); if (!yes && o == Obs::MetalFlux && On(Obs::MagnetPull)) Take(Obs::MagnetNone); }
		// the plate it grew on comes with its growth pattern
		if (yes && o == Obs::SeedPlate) Take(Obs::ChevronGrowth);
		if (!yes && o == Obs::ChevronGrowth) Drop(Obs::SeedPlate);
		// a filler can glow only where there is one
		if (yes && (o == Obs::LwCrackNet || o == Obs::DeepCracks) && !Filled()) for (const auto& q : kind().p) if (IsFiller(q.first) && q.first != Obs::FlatBubble) { Take(q.first); break; }
		if (!yes && IsFiller(o) && !Filled()) { if (On(Obs::LwCrackNet)) Usually(lw, Obs::LwCrackNet); if (On(Obs::DeepCracks)) Usually((int)Tool::DeepUV, Obs::DeepCracks); }
	}

	// ------------------------------------------------------------ building
	Stone Build()
	{
		const Profile& v = kind(); Profile p = v; p.p.clear(); bool pair = false;
		for (const auto& q : v.p)
		{
			const Offer f = Offered(v, q.first); if (ScaleOf(q.first) == 101) continue;
			if (f == Offer::None && Info(q.first).tool == Tool::Dichroscope && Info(q.first).kind == Kind::Reading) { if (pair) continue; pair = true; }      // which pair follows the colour
			if (f == Offer::None || f == Offer::Always || On(q.first)) p.p.push_back({ q.first, 1.0f });
		}
		Wish w; w.cut = cut; w.carat = carat; Stone s = Generate(p, profile, seed, &w); Sort(s);
		for (int i = 0; i < (int)things.size(); i++)
		{
			Thing& t = things[i]; Vec3 to = t.at; for (const Moved& m : moved) if (m.obs == t.obs && m.n == t.n) to = Out(s, m.at);
			if (!t.fixed) Place(s, t, to);
		}
		return s;
	}
	int ThingOf(int inclusion) const { for (size_t i = 0; i < things.size(); i++) for (int k : things[i].parts) if (k == inclusion) return (int)i; return -1; }
	// Moves a thing as near to `to` as the stone allows, and remembers it. True: all the way.
	bool Move(Stone& s, int i, const Vec3& to)
	{
		Thing& t = things[i]; if (t.fixed) return false; const Vec3 want(to.x, to.y, t.level ? t.at.z : to.z); Place(s, t, want); const Vec3 in = In(s, t.at);
		for (Moved& m : moved) if (m.obs == t.obs && m.n == t.n) { m.at = in; return Length(t.at - want) < 0.01f; }
		moved.push_back(Moved{ t.obs, t.n, in }); return Length(t.at - want) < 0.01f;
	}
	static Vec3 In(const Stone& s, const Vec3& p) { return Vec3(p.x / s.cut.rx, p.y / s.cut.ry, p.z / (p.z > 0 ? s.cut.top : -s.cut.bottom)); }
	static Vec3 Out(const Stone& s, const Vec3& q) { return Vec3(q.x * s.cut.rx, q.y * s.cut.ry, q.z * (q.z > 0 ? s.cut.top : -s.cut.bottom)); }

private:
	// What belongs together. Most features are single things; some always come in sets, and bubbles in a filler stay in their crack.
	void Sort(const Stone& s)
	{
		things.clear(); std::vector<int> count(ObsCount, 0); std::vector<int> seen(s.features.size(), 0), last(s.features.size(), -1);
		for (int i = 0; i < (int)s.inclusions.size(); i++)
		{
			const Inclusion& k = s.inclusions[i]; const Obs o = s.features[k.feature].obs; int set = 1;
			switch (o)
			{
			case Obs::SulphideRosette: case Obs::DiscoidFracture: case Obs::CarbonicCavity: case Obs::InkSpots: set = 2; break;
			case Obs::ThreePhase: set = 3; break;
			case Obs::NailHead: set = 4; break;
			case Obs::YellowNeedles: set = 9; break;
			case Obs::Pinpoints: case Obs::SilkLong: case Obs::SilkBroken: case Obs::FluxDrops: case Obs::OctahedraRows: case Obs::MetalCrumbs: case Obs::PoreLayer: case Obs::ColourSheet: set = 999; break;
			default: break;
			}
			if (o == Obs::FlatBubble && k.shape != Shape::Plate)
			{
				int host = -1; for (int t = 0; t < (int)things.size() && host < 0; t++) { const Inclusion& f = s.inclusions[things[t].parts[0]]; if (f.shape != Shape::Plate || f.pat != PlatePat::Filled) continue; const Vec3 d = k.pos - f.pos; if (std::fabs(Dot(d, Normalize(Cross(f.u, f.v)))) < 0.01f && Length(d) < f.Bound()) host = t; }
				if (host >= 0) { things[host].parts.push_back(i); continue; }
			}
			if (seen[k.feature]++ % set == 0) { Thing t; t.obs = o; t.n = count[(int)o]++; t.at = k.pos; t.fixed = o == Obs::PoreLayer || o == Obs::ColourSheet; t.level = o == Obs::JoinBubbles; last[k.feature] = (int)things.size(); things.push_back(t); }
			things[last[k.feature]].parts.push_back(i);
		}
		for (Thing& t : things)
		{
			// held by its middle, except a set round one main part
			if (t.parts.size() > 4 && s.inclusions[t.parts[0]].pat != PlatePat::Filled) { Vec3 m; for (int i : t.parts) m = m + s.inclusions[i].pos; t.at = m * (1.0f / t.parts.size()); }
		}
	}
	// Puts a thing at `to`, or at the nearest place where all of it is inside. A thing too large for the stone is made smaller.
	static void Place(Stone& s, Thing& t, const Vec3& to)
	{
		const std::vector<Plane> walls = Walls(s.cut); const float mid = 0.5f * (s.cut.top + s.cut.bottom);
		for (int round = 0; round < 24; round++)
		{
			std::vector<float> room(walls.size(), 99.0f);
			for (int i : t.parts) { const Inclusion& k = s.inclusions[i]; for (size_t w = 0; w < walls.size(); w++) room[w] = std::min(room[w], walls[w].d - Skin - ReachOf(k, walls[w].n) - Dot(walls[w].n, k.pos - t.at)); }
			auto worst = [&](const Vec3& p) { float m = -99; for (size_t w = 0; w < walls.size(); w++) m = std::max(m, Dot(walls[w].n, p) - room[w]); return m; };
			// step to the nearest point of each wall it has crossed, until it has crossed none
			auto settle = [&](Vec3 p) { for (int k = 0; k < 160 && worst(p) > 0.0005f; k++) for (size_t w = 0; w < walls.size(); w++) { Vec3 n = walls[w].n; if (t.level) n.z = 0; const float l = Dot(n, n), over = Dot(walls[w].n, p) - room[w]; if (over > 0 && l > 1e-4f) p = p - n * (over / l * 1.02f + 1e-5f); } return p; };
			Vec3 p = settle(to); if (worst(p) > 0.002f) p = settle(Vec3(0, 0, t.level ? t.at.z : mid));
			if (worst(p) <= 0.002f || round == 23) { const Vec3 d = p - t.at; for (int i : t.parts) s.inclusions[i].pos = s.inclusions[i].pos + d; t.at = p; return; }
			for (int i : t.parts) { Inclusion& k = s.inclusions[i]; k.pos = t.at + (k.pos - t.at) * 0.85f; k.half = k.half * 0.85f; }
		}
	}
};
}

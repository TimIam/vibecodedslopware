// The create-a-gem mode: every material in every cut, everything switched on and off, everything dragged as far as it goes. Nothing may leave the stone.
#include "../core/GemSession.h"
using namespace Gem;
static int fails = 0, checks = 0, placed = 0; static size_t most = 0;
#define CHECK(c, ...) do { _Pragma("omp atomic") checks++; if (!(c)) { _Pragma("omp critical") { fails++; if (fails < 40) { printf("FAIL %d  ", __LINE__); printf(__VA_ARGS__); printf("\n"); } } } } while (0)

// points on the skin of a solid, worked out apart from ReachOf
static std::vector<Vec3> Corners(const Inclusion& k)
{
	const Vec3 u = Normalize(k.u), w = Normalize(Cross(u, k.v)), y = Cross(w, u); std::vector<Vec3> r; const Vec3 h = k.half;
	auto add = [&](float a, float b, float c) { r.push_back(k.pos + u * a + y * b + w * c); };
	if (k.shape == Shape::Box) for (int i = 0; i < 8; i++) add(i & 1 ? h.x : -h.x, i & 2 ? h.y : -h.y, i & 4 ? h.z : -h.z);
	else if (k.shape == Shape::Octahedron) { add(h.x, 0, 0); add(-h.x, 0, 0); add(0, h.y, 0); add(0, -h.y, 0); add(0, 0, h.z); add(0, 0, -h.z); }
	else if (k.shape == Shape::Needle) { add(h.x, 0, 0); add(-h.x, 0, 0); }
	else if (k.shape == Shape::Ellipsoid || k.shape == Shape::HexPrism) for (int i = 0; i < 12; i++) for (int j = 0; j <= 6; j++) { const float a = i * Pi / 6, b = j * Pi / 6; if (k.shape == Shape::HexPrism) add(h.x * std::cos(a), h.y * std::sin(a), j & 1 ? h.z : -h.z); else add(h.x * std::cos(a) * std::sin(b), h.y * std::sin(a) * std::sin(b), h.z * std::cos(b)); }
	else if (k.shape == Shape::Plate && (k.pat == PlatePat::HexPlate || k.pat == PlatePat::Cavity)) for (int i = 0; i < 12; i++) add(h.x * std::cos(i * Pi / 6), h.y * std::sin(i * Pi / 6), 0);
	else add(0, 0, 0);
	return r;
}
static void Within(const Session& s, const char* when)
{
	const Stone& t = s.stone();
	for (const Thing& g : s.make.things) if (!g.fixed) for (int i : g.parts) for (const Vec3& p : Corners(t.inclusions[i])) CHECK(t.cut.Inside(p, 0), "%s, %s, %s: %s %d sticks out at %.2f %.2f %.2f", s.make.kind().key, Info(s.make.cut).key, when, Info(g.obs).key, g.n, p.x, p.y, p.z);
}
int main()
{
	const int kinds = (int)Profiles().size();
	#pragma omp parallel for schedule(dynamic, 1) collapse(2)
	for (int p = 0; p < kinds; p++) for (int cut = 0; cut < CutCount; cut++)
	{
		Session s; s.StartCreate(p, 5 + cut); Making& m = s.make; const Profile& v = m.kind(); Rng r(p * 97 + cut);
		m.cut = (Cut)cut; m.carat = cut % 3 == 0 ? 0.3f : (cut % 3 == 1 ? 1.5f : 4.5f); for (const auto& q : v.p) if (Offered(v, q.first) == Offer::Switch) m.Set(q.first, true);
		s.Rebuild(true); const Stone all = s.stone(); CHECK(all.spec.cut == (Cut)cut && std::fabs(all.carat - m.carat) < 1e-4f && all.truth == v.cls, "%s: not the stone that was asked for", v.key);
		CHECK(all.inclusions.size() < (size_t)MaxInclusions, "%s: %d things are more than the microscope can draw", v.key, (int)all.inclusions.size());
		size_t parts = 0; for (const Thing& t : m.things) parts += t.parts.size(); CHECK(parts == all.inclusions.size(), "%s: %d of %d parts belong to a thing", v.key, (int)parts, (int)all.inclusions.size());
		Within(s, "everything on");
		#pragma omp critical
		{ most = std::max(most, all.inclusions.size()); placed += (int)m.things.size(); }
		for (const auto& q : v.p) { const Offer f = Offered(v, q.first); if (f == Offer::Switch || f == Offer::Always) CHECK(s.stone().Has(q.first), "%s: %s is on and not there", v.key, Info(q.first).key); }
		// far too far, in every direction
		for (int i = 0; i < (int)m.things.size(); i++)
		{
			const Vec3 d = r.Dir() * 20, was = m.things[i].at; m.Move(s.c.stone, i, was + d); if (m.things[i].fixed) CHECK(Length(m.things[i].at - was) < 1e-5f, "a fixed thing moved");
			if (m.things[i].level) CHECK(std::fabs(m.things[i].at.z - was.z) < 0.002f, "a bubble left the join");
		}
		Within(s, "dragged outwards");
		// a small move goes where it is told, and is still there after the stone is made again
		if (cut == 0) for (int i = 0; i < (int)m.things.size(); i++) if (!m.things[i].fixed)
		{
			const Vec3 c = m.things[i].level ? Vec3(0.1f, 0.1f, m.things[i].at.z) : Vec3(0.1f, 0.1f, 0.1f), half = m.things[i].at * 0.6f + c * 0.4f; m.Move(s.c.stone, i, half); const Vec3 at = m.things[i].at; s.held = i; s.Rebuild(false); CHECK(s.held == i && Length(m.things[i].at - at) < 0.02f, "%s: %s %d jumped back", v.key, Info(m.things[i].obs).key, m.things[i].n);
		}
		for (int k = 0; k < CutCount; k += 4) { m.cut = (Cut)((cut + k) % CutCount); s.Rebuild(true); Within(s, "moved, then cut anew"); }
		// switch things one by one: what was asked for is what the instruments show, and the rest stays put
		s.StartCreate(p, 40 + cut); m.cut = (Cut)cut; s.Rebuild(true);
		for (int k = 0; k < 24; k++)
		{
			const Obs o = v.p[r.Int(0, (int)v.p.size() - 1)].first; const Offer f = Offered(v, o); if (f != Offer::Switch && f != Offer::OneOf) continue; const bool yes = f == Offer::OneOf || !m.On(o); const Stone was = s.stone(); const std::vector<Thing> before = m.things;
			m.Set(o, yes); CHECK(m.On(o) == yes, "%s: %s does not switch", v.key, Info(o).key); s.Rebuild(false); const Stone& now = s.stone(); CHECK(now.Has(o) == yes, "%s: %s should be %d", v.key, Info(o).key, yes);
			for (const auto& q : v.p) if (Offered(v, q.first) == Offer::Switch || Offered(v, q.first) == Offer::OneOf) CHECK(now.Has(q.first) == m.On(q.first), "%s: after %s, %s says %d and the stone %d", v.key, Info(o).key, Info(q.first).key, m.On(q.first), now.Has(q.first));
			CHECK(now.optics.growthSeed == was.optics.growthSeed && now.cut.planes.size() == was.cut.planes.size(), "the body changed");
			for (const Thing& a : before) if (a.obs != Obs::FlatBubble && a.obs != Obs::FilledFracture && a.obs != Obs::RoundBubble && a.obs != Obs::ColourSheet) for (const Thing& b : m.things) if (a.obs == b.obs && a.n == b.n) CHECK(Length(a.at - b.at) < 1e-4f, "%s: %s moved because of %s", v.key, Info(a.obs).key, Info(o).key);
			for (const Obs t : now.facts) for (const Obs u : now.facts) if (t != u && ScaleOf(t) >= 0) CHECK(ScaleOf(t) != ScaleOf(u), "%s: %s and %s at once", v.key, Info(t).key, Info(u).key);
		}
		Within(s, "switched");
	}
	// through the eyepiece: find each thing, take hold of it there, drag it
	int seen = 0, total = 0;
	#pragma omp parallel for schedule(dynamic, 1) reduction(+ : seen, total)
	for (int p = 0; p < kinds; p++)
	{
		Session s; s.StartCreate(p, 3); const int n = (int)s.make.things.size();
		for (int i = 0; i < n; i++)
		{
			total++; if (!s.FindThing(i)) continue; if (s.ThingAt(0, 0) == i) seen++; if (s.make.things[i].fixed) continue;
			const Vec3 was = s.make.things[i].at; s.HomeView(); s.held = i; s.MoveHeld(0.02f, 0, 0); const Vec3 d = s.make.things[i].at - was; CHECK(Length(d) < 0.02f * FieldAt(s.mag) + 0.02f, "%s: %s leaps %.2f mm", s.make.kind().key, Info(s.make.things[i].obs).key, Length(d));
		}
		Within(s, "dragged under the microscope");
	}
	CHECK(seen > total * 0.9f, "only %d of %d things can be found", seen, total);
	printf("make: %d kinds in %d cuts, %d things, at most %d parts, %d of %d found, %d checks, %d failed\n", kinds, CutCount, placed, (int)most, seen, total, checks, fails); return fails ? 1 : 0;
}

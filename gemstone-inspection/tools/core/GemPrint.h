// Every compiler must make the same stones, or the tests check other stones than the ones players get.
// A print is a short description of a stone. GemExpected.h holds the prints that all builds have to match:
// Tests/stones.cpp compares them with g++, the automation test with the engine's own compiler, the web version with clang.
#pragma once
#include "GemSession.h"

namespace Gem
{
struct Print { int facts, things; float place, shape, look; };

inline Print PrintOf(const Stone& s)
{
	Print p = { 0, (int)s.inclusions.size(), 0, 0, 0 };
	for (Obs o : s.facts) p.facts = (p.facts * 31 + (int)o + 1) % 1000003;
	float n = 1;
	auto add = [&n](float& sum, const Vec3& v) { sum += (v.x + 2 * v.y + 3 * v.z) * n; };
	for (const Inclusion& k : s.inclusions)
	{
		add(p.place, k.pos); add(p.shape, k.half); add(p.shape, k.u); add(p.look, k.color); p.look += k.amount + k.rough + (float)(int)k.shape + (float)(int)k.mat + (float)(int)k.pat + k.seed * 0.1f;
		n = n > 7 ? 1 : n + 1;
	}
	add(p.look, s.optics.absO); add(p.look, s.optics.growthOrigin); add(p.look, s.optics.cAxis); p.shape += s.carat + s.cut.rx + s.cut.ry; p.look += s.ri + s.sg;
	return p;
}
// sums of rounded numbers differ a little between compilers; other stones differ a lot
inline bool Matches(const Print& a, const Print& b)
{
	auto near_ = [](float x, float y) { return std::fabs(x - y) <= 0.002f + 0.0005f * std::max(std::fabs(x), std::fabs(y)); };
	return a.facts == b.facts && a.things == b.things && near_(a.place, b.place) && near_(a.shape, b.shape) && near_(a.look, b.look);
}

// The stones that are compared, always in this order: some of every kind, every lesson, cases at every bench, the reference collection.
template <class F> void EachPrinted(F f)
{
	for (int p = 0; p < (int)Profiles().size(); p++) for (int k = 0; k < 12; k++) f("kind", p, k, Generate(p, 1000 + k));
	for (int l = 0; l < (int)Lessons().size(); l++) { Session s; s.StartLesson(l); f("lesson", l, 0, s.stone()); }
	for (int b = 0; b < 4; b++) for (int k = 0; k < 40; k++) f("case", b, k, MakeCase((Stage)b, 1 + k).stone);
	for (int c = 0; c < ClassCount; c++) for (int k = 1; k <= 6; k++) { Session s; s.StartPractice((Class)c, k); f("reference", c, k, s.stone()); }
}
}

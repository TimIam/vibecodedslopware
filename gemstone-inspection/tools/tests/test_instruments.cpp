// Does the picture in each instrument agree with the reading the game will accept? Renders and measures.
// test_instruments [stones per kind]      "pictures" as a second argument also writes Saved/Inst/<class>_<tool>.ppm
#include "render.h"
#include "../core/GemSession.h"
#include <cstdlib>
#include <map>
using namespace Gem;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { const bool good_ = (c); _Pragma("omp critical(say)") { checks++; if (!good_) { fails++; if (fails < 40) { printf("FAIL %s seed %d: ", Info(s.stone().truth).key, seed); printf(__VA_ARGS__); printf("\n"); } } } } while (0)

// mean light over the middle of the stone, as the eyepiece shows it
static Vec3 Mean(const Session& s, int size = 56, int spp = 12)
{
	const Image i = Render(s.SceneData(), size, spp); Vec3 sum; int n = 0; const float f = s.CurrentView().field, r = s.stone().cut.ry * 0.6f, e = s.Exposure();
	for (int y = 0; y < size; y++) for (int x = 0; x < size; x++)
	{
		const float u = (2.0f * x / size - 1) * f, v = (2.0f * y / size - 1) * f; if (u * u + v * v > r * r) continue;
		const float* p = &i.rgb[(y * size + x) * 3]; sum = sum + Vec3(p[0], p[1], p[2]) * e; n++;
	}
	return sum * (1.0f / n);
}
static float Sum(Vec3 v) { return (v.x + v.y + v.z) / 3; }
static void Sweep(Session& s, float& lo, float& hi) { lo = 9; hi = 0; for (int k = 0; k < 8; k++) { s.polar = k * Pi / 16; const float m = Sum(Mean(s)); lo = std::min(lo, m); hi = std::max(hi, m); } }

// How far apart two colours look, about 100 from black to white (CIE Lab). Under 2 nobody sees a difference, over 20 everybody does.
static float Apart(Vec3 a, Vec3 b)
{
	auto lab = [](Vec3 c) { auto f = [](float t) { return t > 0.008856f ? std::cbrt(t) : 7.787f * t + 0.137931f; }; const float x = f((0.4124f * c.x + 0.3576f * c.y + 0.1805f * c.z) / 0.9505f), y = f(0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z), z = f((0.0193f * c.x + 0.1192f * c.y + 0.9505f * c.z) / 1.089f); return Vec3(116 * y - 16, 500 * (x - y), 200 * (y - z)); };
	return Length(lab(a) - lab(b));
}
struct Range { float lo = 99, hi = 0; void Add(float v) { _Pragma("omp critical(range)") { lo = std::min(lo, v); hi = std::max(hi, v); } } };

int main(int argc, char** argv)
{
	Range dim, bright, darkest, faint; std::map<Obs, Range> pairs;
	// readings that need no picture: many stones
	for (int c = 0; c < ClassCount; c++) for (int seed = 1; seed <= 80; seed++)
	{
		Session s; s.StartPractice((Class)c, seed); const Stone& st = s.stone(); auto has = [&](Obs o) { return st.Has(o); };
		// the two windows of the dichroscope against the reading
		{
			s.dichro = 0; Vec3 a, b; s.DichroWindows(a, b); const float d = Apart(a, b); s.dichro = Pi / 4; Vec3 e, f; s.DichroWindows(e, f); int readings = 0;
			CHECK(Apart(e, f) < 0.5f, "half-way round the windows should match, %.1f apart", Apart(e, f));
			for (Obs o : st.facts) if (Info(o).tool == Tool::Dichroscope && Info(o).kind == Kind::Reading) { readings++; pairs[o].Add(d); if (o == Obs::DichroOne) CHECK(d < 0.5f, "one colour, but the windows are %.1f apart", d); else if (o == Obs::DichroWeak) CHECK(d > 3 && d < 16, "a weak pair, but the windows are %.1f apart", d); else if (o != Obs::DichroPatchy) CHECK(d > 28, "%s, but the windows are only %.1f apart", Info(o).key, d); }
			// a coloured stone shows its colour here too, also when the colour sits in a sheet or a skin
			if (Info(st.truth).species != Species::Diamond) CHECK(std::max({ a.x, a.y, a.z }) > 1.5f * std::min({ a.x, a.y, a.z }), "%s: windows without colour, %.2f %.2f %.2f", Info(st.truth).key, a.x, a.y, a.z);
			CHECK(readings == (Info(st.truth).species == Species::Diamond ? 0 : 1), "%d dichroscope readings", readings);
			if (has(Obs::ColourOrange) && st.truth != Class::BlueGlass) CHECK(has(Obs::DichroOrange) || has(Obs::DichroOne), "an orange stone needs its own pair");
		}
		// every stone has one laboratory finding and a printed report that fits the paper, keeps to findings and says the same as the reading
		{
			int found = 0; Obs lab = Obs::Count; for (Obs o : st.facts) if (Info(o).tool == Tool::Analysis) { found++; lab = o; } CHECK(found == 1, "%d laboratory findings", found);
			const std::string r = Report(st); CHECK(r == Report(st) && r == s.Dial(Tool::Analysis), "another report the second time"); size_t from = 0; int lines = 0;
			while (from < r.size()) { const size_t to = r.find('\n', from); CHECK(to - from <= (size_t)ReportWidth, "line of %d signs: %s", (int)(to - from), r.substr(from, to - from).c_str()); from = to + 1; lines++; } CHECK(lines > 20 && lines < 75, "%d lines", lines);
			for (const char* w : { "NATURAL", "SYNTHETIC", "GROWN", "HEATED", "HPHT", "CVD", "TREATED" }) CHECK(r.find(w) == std::string::npos, "%s: the report gives the answer away: %s", Info(st.truth).key, w);
			auto line = [&](const char* w, const char* v) { const size_t a = r.find(std::string("   ") + w); return a != std::string::npos && r.substr(a, r.find('\n', a) - a).find(v) != std::string::npos; }; auto shows = [&](const char* w) { return r.find(std::string("   ") + w) != std::string::npos && !line(w, " ND ") && !line(w, " BDL "); };
			const Species sp = Info(st.truth).species;
			if (lab == Obs::LabHPHT) CHECK(shows("882.6") && !shows("736.6"), "HPHT report"); if (lab == Obs::LabCVD) CHECK(shows("736.6") && !shows("882.6") && line("DIAMOND TYPE", "IIA"), "CVD report"); if (lab == Obs::LabDiamond) CHECK(!shows("736.6") && !shows("882.6") && shows("741.2"), "natural diamond report");
			if (sp == Species::Ruby && lab == Obs::LabNatural) CHECK(shows("GA ") && !shows("3232") && !shows("PT "), "ruby report"); if (lab == Obs::LabHeated) CHECK(shows("3309") && shows("3232"), "heated report");
			if (sp == Species::Ruby && lab == Obs::LabFlux) CHECK(shows("PT ") || shows("LA "), "flux report"); if (sp == Species::Emerald && lab == Obs::LabFlux) CHECK(!shows("3698"), "flux emerald report"); if (lab == Obs::LabDiffused) CHECK(shows("BE ") || r.find("TITANIUM AGAINST") != std::string::npos, "diffusion report");
			if (lab == Obs::LabFiller) CHECK(r.find("PBO") != std::string::npos || shows("2870") || shows("2925"), "filler report"); if (lab == Obs::LabOther) CHECK(!shows("1332") && (sp != Species::Ruby || !shows("418")), "imitation report");
			if (has(Obs::DeepCracks) && sp == Species::Emerald) { CHECK(st.truth == Class::EmFilled, "blue lines without a filler"); const Vec3 body = st.optics.deep, l = st.optics.deepPattern; CHECK(l.z > l.x && body.x > body.z * 3, "blue lines on a red or orange stone"); }
		}
		// what a choice says in numbers is what the instrument shows, at every turn of the stone, and no other choice for this gem fits as well
		{
			auto numbers = [](const char* t) { std::vector<float> v; for (const char* p = t; *p; ) if (*p >= '0' && *p <= '9') { char* q; v.push_back(std::strtof(p, &q)); p = q; } else p++; return v; };
			float lo = 9, hi = 0; for (int k = 0; k <= 40; k++) { s.gemTurn = k * Pi / 40; const Session::Edges r = s.Refraction(); lo = std::min({ lo, r.fixed, r.moving }); hi = std::max({ hi, r.fixed, r.moving }); } const bool two = hi - lo > 0.0005f;
			for (int k = 0; k < ObsCount; k++)
			{
				const Obs o = (Obs)k; const ObsInfo& i = Info(o); if (!Can(Info(st.truth).species, o) || (i.tool != Tool::Refractometer && i.tool != Tool::Balance)) continue;
				const std::vector<float> n = numbers(i.name); const std::string name = i.name; if (n.empty()) continue;
				if (i.tool == Tool::Balance)
				{
					const float a = n.front(), b = n.back(); if (o == Obs::SgPorous) { if (has(o)) CHECK(st.sg < a, "%s reads %.2f", i.name, st.sg); continue; }
					if (has(o)) CHECK(st.sg > a - 0.017f && st.sg < b + 0.017f, "%s reads %.3f", i.name, st.sg); continue;
				}
				if (o == Obs::RiPatchy) continue;
				const bool range = name.find("between") != std::string::npos, fits = two == (name.find("two edges") != std::string::npos) && (range ? lo > n.front() && hi < n.back() : std::fabs(lo - n.front()) < 0.0006f && std::fabs(hi - n.back()) < 0.0006f);
				CHECK(fits == has(o), "%s: the instrument shows %.4f to %.4f, the choice says %s", Info(st.truth).key, lo, hi, i.name);
			}
		}
		// and the refractometer
		{
			const Session::Edges r = s.Refraction(); CHECK(r.any == !has(Obs::RiOver), "an edge should show unless the stone is over the scale");
			if (has(Obs::RiSpinel) || has(Obs::RiGlass) || has(Obs::RiSynSpinel)) CHECK(!r.two, "a singly refracting stone has one edge");
			if (has(Obs::RiCorundum) || has(Obs::RiBeryl) || has(Obs::RiBerylLow)) { CHECK(r.two, "a doubly refracting stone has two edges"); float far = 0; for (int k = 0; k < 40; k++) { s.gemTurn = k * Pi / 40; far = std::max(far, std::fabs(s.Refraction().moving - r.fixed)); } CHECK(std::fabs(far - std::fabs(st.optics.biref)) < 0.0004f, "the edges should part by %.4f, not %.4f", std::fabs(st.optics.biref), far); }
		}
	}
	const int each = argc > 1 ? atoi(argv[1]) : 5; const bool pictures = argc > 2;
	#pragma omp parallel for schedule(dynamic, 1) collapse(2)
	for (int c = 0; c < ClassCount; c++) for (int seed = 1; seed <= each; seed++)
	{
		Session s; s.StartPractice((Class)c, seed); const Stone st = s.stone(); auto has = [&](Obs o) { return st.Has(o); };
		float lo, hi;
		s.SetTool(Tool::Polariscope); s.Turn(0, 0.6f, 0); Sweep(s, lo, hi);
		if (has(Obs::PolarBlinks)) CHECK(hi > 0.08f && hi > lo * 5, "should blink, %.3f to %.3f", lo, hi);
		if (has(Obs::PolarDark)) { darkest.Add(hi); CHECK(hi < 0.0015f, "should stay black, reaches %.4f", hi); }
		if (has(Obs::StrainMosaic) || has(Obs::StrainTatami) || has(Obs::StrainColumns)) CHECK(hi > 0.05f, "strain should show, reaches %.3f", hi);
		if (has(Obs::StrainNone)) { CHECK(hi > 0.003f && hi < 0.07f && hi > lo * 2, "next to no strain is a faint glow that comes and goes, %.4f to %.4f", lo, hi); faint.Add(hi); }
		s.HomeView();
		s.SetTool(Tool::UVLamp); const Vec3 lw = Mean(s); s.SetLamp(Lamp::ShortWave); const Vec3 sw = Mean(s);
		if (has(Obs::LwInert)) CHECK(Sum(lw) < 0.02f, "long wave should be dark, is %.3f", Sum(lw)); else CHECK(Sum(lw) > 0.02f, "long wave should glow, is %.3f", Sum(lw));
		if (has(Obs::SwInert)) CHECK(Sum(sw) < 0.02f, "short wave should be dark, is %.3f", Sum(sw)); else CHECK(Sum(sw) > 0.02f, "short wave should glow, is %.3f", Sum(sw));
		if (has(Obs::LwBlue)) CHECK(lw.z > lw.x * 1.5f, "long wave should be blue");
		if (has(Obs::LwRedStrong)) CHECK(lw.x > lw.y * 3 && lw.x > 0.3f, "long wave should be strong red, %.2f", lw.x);
		if (has(Obs::SwWeakerBlue)) CHECK(Sum(sw) < Sum(lw) * 0.7f, "short wave should be weaker, %.3f against %.3f", Sum(sw), Sum(lw));
		if (has(Obs::SwYellowGreen)) CHECK(Sum(sw) > Sum(lw) * 1.4f, "short wave should be stronger, %.3f against %.3f", Sum(sw), Sum(lw));
		for (Obs o : { Obs::LwYellowGreen, Obs::LwOrange, Obs::LwRedWeak }) if (has(o)) { dim.Add(Sum(lw)); CHECK(Sum(lw) > 0.02f && Sum(lw) < 0.13f, "%s should be dim, is %.3f", Info(o).key, Sum(lw)); }
		for (Obs o : { Obs::SwWeakerBlue, Obs::SwRed }) if (has(o)) { dim.Add(Sum(sw)); CHECK(Sum(sw) > 0.02f && Sum(sw) < 0.13f, "%s should be dim, is %.3f", Info(o).key, Sum(sw)); }
		for (Obs o : { Obs::LwBlue, Obs::LwRedStrong }) if (has(o)) { bright.Add(Sum(lw)); CHECK(Sum(lw) > 0.30f, "%s should be bright, is %.3f", Info(o).key, Sum(lw)); }
		if (has(Obs::SwYellowGreen)) { bright.Add(Sum(sw)); CHECK(Sum(sw) > 0.30f, "%s should be bright, is %.3f", Info(Obs::SwYellowGreen).key, Sum(sw)); }
		s.SetTool(Tool::Afterglow); s.SetLamp(Lamp::Afterglow); s.Tick(3); const float at3 = Sum(Mean(s)); s.Tick(9); const float at12 = Sum(Mean(s));
		if (has(Obs::GlowNone)) CHECK(at3 < 0.02f, "should not glow on, %.3f", at3);
		if (has(Obs::GlowLong)) CHECK(at3 > 0.04f && at12 > 0.02f, "should glow on, %.3f then %.3f", at3, at12);
		if (has(Obs::GlowBrief)) CHECK(at12 < 0.02f, "a short glow should be gone, %.3f", at12);
		if (has(Obs::GlowLong) || has(Obs::GlowShift))
		{
			s.SetLamp(Lamp::Afterglow); s.Tick(1); const Vec3 first = Mean(s); s.Tick(34); const Vec3 last = Mean(s);
			if (has(Obs::GlowShift)) CHECK(first.z > first.x * 1.5f && last.x > last.z * 1.1f, "should turn from blue to orange, %.3f %.3f %.3f to %.3f %.3f %.3f", first.x, first.y, first.z, last.x, last.y, last.z);
			else CHECK(std::fabs(first.x / Sum(first) - last.x / Sum(last)) < 0.06f, "should keep its colour");
		}
		if (st.truth == Class::DiaCVD && has(Obs::SwInert)) CHECK(has(Obs::GlowNone), "no source has a CVD stone that is dark under the lamp and glows after it");
		if (pictures && seed == 1)
		{
			struct T { const char* name; Tool tool; Lamp lamp; }; const T tools[] = { { "0pol", Tool::Polariscope, Lamp::LongWave }, { "1lw", Tool::UVLamp, Lamp::LongWave }, { "2sw", Tool::UVLamp, Lamp::ShortWave }, { "3glow", Tool::Afterglow, Lamp::Afterglow }, { "4duv", Tool::DeepUV, Lamp::ShortWave }, { "5over", Tool::Microscope, Lamp::LongWave } };
			for (const T& t : tools)
			{
				s.HomeView(); if (t.tool == Tool::Polariscope) { s.Turn(0, 0.6f, 0); s.polar = 0.6f; } if (t.tool == Tool::Microscope) s.SetLight(Light::Overhead);
				s.SetTool(t.tool); s.SetLamp(t.lamp); s.Tick(1); char p[128]; snprintf(p, sizeof p, "Saved/Inst/%02d_%s.ppm", c, t.name); Save(Render(s.SceneData(), 200, 40), p, s.Exposure());
			}
		}
	}
	for (auto& q : pairs) printf("windows  %-14s %5.1f to %5.1f apart\n", Info(q.first).key, q.second.lo, q.second.hi);
	printf("polars   stays dark up to %.4f, almost no strain from %.4f to %.4f\n", darkest.hi, faint.lo, faint.hi);
	if (faint.lo < darkest.hi * 4) { fails++; printf("FAIL the faintest strain must be four times as bright as a stone that stays dark\n"); }
	printf("glows    dim %.3f to %.3f, bright %.3f to %.3f\n", dim.lo, dim.hi, bright.lo, bright.hi);
	if (bright.lo < dim.hi * 3) { fails++; printf("FAIL the dimmest bright glow must be three times the brightest dim one\n"); }
	printf("instruments: %d checks, %d failed\n", checks, fails); return fails ? 1 : 0;
}

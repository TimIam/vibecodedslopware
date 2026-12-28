// Does the picture in each instrument agree with the reading the game will accept? Renders and measures.
// test_instruments [stones per kind]      "pictures" as a second argument also writes Saved/Inst/<class>_<tool>.ppm
#include "render.h"
#include "../core/GemSession.h"
#include <cstdlib>
using namespace Gem;
static int checks = 0, fails = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 40) { printf("FAIL %s seed %d: ", Info(s.stone().truth).key, seed); printf(__VA_ARGS__); printf("\n"); } } } while (0)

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

int main(int argc, char** argv)
{
	const int each = argc > 1 ? atoi(argv[1]) : 5; const bool pictures = argc > 2;
	for (int c = 0; c < ClassCount; c++) for (int seed = 1; seed <= each; seed++)
	{
		Session s; s.StartPractice((Class)c, seed); const Stone st = s.stone(); auto has = [&](Obs o) { return st.Has(o); };
		float lo, hi;
		s.SetTool(Tool::Polariscope); s.Turn(0, 0.6f, 0); Sweep(s, lo, hi);
		if (has(Obs::PolarBlinks)) CHECK(hi > 0.08f && hi > lo * 5, "should blink, %.3f to %.3f", lo, hi);
		if (has(Obs::PolarDark)) CHECK(hi < 0.012f, "should stay dark, reaches %.3f", hi);
		if (has(Obs::StrainMosaic) || has(Obs::StrainTatami) || has(Obs::StrainColumns)) CHECK(hi > 0.05f, "strain should show, reaches %.3f", hi);
		if (has(Obs::StrainNone)) CHECK(hi < 0.04f, "should show no strain, reaches %.3f", hi);
		s.HomeView();
		s.SetTool(Tool::UVLamp); const Vec3 lw = Mean(s); s.SetLamp(Lamp::ShortWave); const Vec3 sw = Mean(s);
		if (has(Obs::LwInert)) CHECK(Sum(lw) < 0.02f, "long wave should be dark, is %.3f", Sum(lw)); else CHECK(Sum(lw) > 0.03f, "long wave should glow, is %.3f", Sum(lw));
		if (has(Obs::SwInert)) CHECK(Sum(sw) < 0.02f, "short wave should be dark, is %.3f", Sum(sw)); else CHECK(Sum(sw) > 0.02f, "short wave should glow, is %.3f", Sum(sw));
		if (has(Obs::LwBlue)) CHECK(lw.z > lw.x * 1.5f, "long wave should be blue");
		if (has(Obs::LwRedStrong)) CHECK(lw.x > lw.y * 3 && lw.x > 0.3f, "long wave should be strong red, %.2f", lw.x);
		if (has(Obs::SwWeakerBlue)) CHECK(Sum(sw) < Sum(lw) * 0.7f, "short wave should be weaker, %.3f against %.3f", Sum(sw), Sum(lw));
		if (has(Obs::SwYellowGreen)) CHECK(Sum(sw) > Sum(lw) * 1.4f, "short wave should be stronger, %.3f against %.3f", Sum(sw), Sum(lw));
		s.SetTool(Tool::Afterglow); s.SetLamp(Lamp::Afterglow); s.Tick(3); const float at3 = Sum(Mean(s)); s.Tick(9); const float at12 = Sum(Mean(s));
		if (has(Obs::GlowNone)) CHECK(at3 < 0.02f, "should not glow on, %.3f", at3);
		if (has(Obs::GlowLong)) CHECK(at3 > 0.04f && at12 > 0.02f, "should glow on, %.3f then %.3f", at3, at12);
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
	printf("instruments: %d checks, %d failed\n", checks, fails); return fails ? 1 : 0;
}

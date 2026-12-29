// Is every feature that decides a verdict actually visible where the game says it is?
// Renders each one from its suggested view, with and without the feature, and compares what reaches the eye.
//   visibility [size spp stones [key-filter[,key...] [lights]]]   'lights' tries every light a feature may be named in     pictures go to Saved/See/<key>_<n>.ppm
#include "render.h"
#include "../core/GemCase.h"
#include <chrono>
using namespace Gem;

// Share of the picture that changes by more than `step` display levels (of 255) at a scale the eye resolves.
static float Changed(const Image& a, const Image& b, float e, int step)
{
	const int B = 4, n = a.w / B; int hit = 0;
	for (int y = 0; y < n; y++) for (int x = 0; x < n; x++)
	{
		float d = 0;
		for (int c = 0; c < 3; c++) { float p = 0, q = 0; for (int j = 0; j < B; j++) for (int i = 0; i < B; i++) { size_t k = ((y * B + j) * a.w + x * B + i) * 3 + c; p += Tone(a.rgb[k], e); q += Tone(b.rgb[k], e); } d = std::max(d, std::fabs(p - q) / (B * B)); }
		if (d > step) hit++;
	}
	return (float)hit / (n * n);
}
// The sharpest edge a pattern draws inside the table: share of the middle of the picture where its own brightness jumps between neighbours.
// Changed() alone passed growth sectors that were only a wash of yellow, which nobody could see.
static float Edges(const Image& a, const Image& b, float e, int step, float reach)
{
	const int B = 2, n = a.w / B; std::vector<float> d(n * n); int hit = 0, all = 0; static const float w[3] = { 0.30f, 0.59f, 0.11f };
	for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) for (int c = 0; c < 3; c++) for (int j = 0; j < B; j++) for (int i = 0; i < B; i++) { const size_t k = ((y * B + j) * a.w + x * B + i) * 3 + c; d[y * n + x] += w[c] * ((float)Tone(a.rgb[k], e) - Tone(b.rgb[k], e)) / (B * B); }
	for (int y = 2; y < n - 2; y++) for (int x = 2; x < n - 2; x++)
	{
		const float px = (x + 0.5f) / n * 2 - 1, py = (y + 0.5f) / n * 2 - 1; if (px * px + py * py > reach * reach) continue;
		all++; if (std::max(std::fabs(d[y * n + x + 1] - d[y * n + x - 1]), std::fabs(d[(y + 1) * n + x] - d[(y - 1) * n + x])) > step) hit++;
	}
	return all ? (float)hit / all : 0;
}
int main(int argc, char** argv)
{
	const int size = argc > 1 ? atoi(argv[1]) : 160, spp = argc > 2 ? atoi(argv[2]) : 40, want = argc > 3 ? atoi(argv[3]) : 3; std::string only = argc > 4 ? argv[4] : ""; const bool lights = argc > 5; if (only == "all") only = "";
	int fails = 0; auto t0 = std::chrono::steady_clock::now();
	for (int o = 0; o < ObsCount; o++)
	{
		const ObsInfo& f = Info((Obs)o); if (f.kind == Kind::Reading || (Obs)o == Obs::NoFiller) continue;
		if (!only.empty() && ("," + only + ",").find("," + std::string(f.key) + ",") == std::string::npos) continue;
		std::vector<int> who; for (int p = 0; p < (int)Profiles().size(); p++) if (Likelihood((Obs)o, Profiles()[p]) > 0.02f) who.push_back(p);
		int seen = 0, good = 0; std::string line; const int need = f.weight == Weight::Consistent ? 5 : 8;   // a stone never hangs on a merely consistent feature
		// a few stones settle most features; one that falls short is judged on twelve
		for (int k = 0; k < 400 && (seen < want || (seen < 12 && good * 10 < seen * need)); k++)
		{
			Stone s = Generate(who[k % who.size()], 5000 + k); if (!s.Has((Obs)o)) continue;
			seen++; float shown = 0;
			for (int l = 0; l < 5; l++)
			{
				Sight g = SightFor(s, (Obs)o, true);
				if (lights ? !(f.lights >> l & 1) : l != (int)g.light) continue;
				g.light = (Light)l;
				// the game's picture is about six times sharper than this one, so look at the middle of the field for small things
				View v = ViewFrom(g); if (f.kind == Kind::Pick) { float b = 0; for (auto& i : s.inclusions) if (s.features[i.feature].obs == (Obs)o && !((Obs)o == Obs::FlatBubble && i.shape == Shape::Plate)) b = std::max(b, i.Bound()); v.field = std::min(v.field, std::max(4 * b, 0.12f)); }
				Optics q = OpticsFor(s, v); std::vector<Inclusion> rest;
				Image a = Render(Pack(s.cut, q, s.inclusions, v), size, spp);
				if (f.kind == Kind::Pick) { for (auto& i : s.inclusions) if (s.features[i.feature].obs != (Obs)o) rest.push_back(i); }
				else { rest = s.inclusions; if ((Obs)o == Obs::SeedPlate) q.growthRatio = 0; else if ((Obs)o == Obs::ColourSheet) { rest.clear(); for (auto& i : s.inclusions) if (i.pat != PlatePat::Solid || i.shape != Shape::Plate) rest.push_back(i); } else q.growthStrength = 0; if ((Obs)o == Obs::FacetDoubling) q.biref = 0; if ((Obs)o == Obs::GrainMosaic) q.haze = 0; }
				const Image without = Render(Pack(s.cut, q, rest, v), size, spp); float c = Changed(a, without, 1, 14);
				if ((Obs)o == Obs::GrowthSectors) { const float edge = Edges(a, without, 1, 20, 0.42f * std::min(s.cut.rx, s.cut.ry) / v.field); c = edge > 0.06f ? edge : 0; } shown = std::max(shown, c);
				char t[64]; if (lights) snprintf(t, 64, " %c%.1f", "DBFWO"[l], c * 100); else snprintf(t, 64, " %5.1f%%", c * 100); line += t;
				char path[200]; if (lights) snprintf(path, 200, "Saved/See/%s_%d%c.ppm", f.key, seen, "DBFWO"[l]); else snprintf(path, 200, "Saved/See/%s_%d.ppm", f.key, seen); Save(a, path, 1);
			}
			if (lights) line += " |";
			if (shown > 0.005f) good++;
		}
		const bool ok = seen > 0 && good * 10 >= seen * need;
		if (!ok) fails++;
		printf("%-4s %-22s %d/%d  %s\n", ok ? "ok" : "FAIL", f.key, good, seen, line.c_str());
	}
	printf("%d features not visible enough, %.0f s\n", fails, std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count());
	return fails ? 1 : 0;
}

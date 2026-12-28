// Every cut, checked and drawn. A few planes may lie idle: small facets that a neighbour swallows.   cuts [size spp]   writes Saved/Cuts/<key>_{top,side}.ppm
#include "render.h"
#include <cstdlib>
using namespace Gem;
int main(int argc, char** argv)
{
	const int size = argc > 1 ? atoi(argv[1]) : 0, spp = argc > 2 ? atoi(argv[2]) : 40; int bad = 0;
	for (int k = 0; k < CutCount; k++)
	{
		const CutSpec c = UsualSpec((Cut)k); const CutShape s = BuildCut(c); const char* key = Info((Cut)k).key;
		// how far the solid really reaches, and which planes touch it, found by walking rays out from the middle
		float x = 0, y = 0, hi = 0, lo = 0; std::vector<int> used(s.planes.size(), 0); Rng r(5);
		for (int i = 0; i < 60000; i++)
		{
			const Vec3 d = r.Dir(), o(0, 0, (s.top + s.bottom) * 0.5f); float t = 1e9f; int at = -1; for (int j = 0; j < (int)s.planes.size(); j++) { const float dn = Dot(s.planes[j].n, d); if (dn > 1e-6f) { const float q = (s.planes[j].d - Dot(s.planes[j].n, o)) / dn; if (q < t) { t = q; at = j; } } }
			if (!s.stepped) { const float a = d.x * d.x / (s.rx * s.rx) + d.y * d.y / (s.ry * s.ry), q = 1 / std::sqrt(a); if (q < t) { t = q; at = -1; } }
			if (at >= 0) { used[at]++; }
			const Vec3 p = o + d * t; x = std::max(x, std::fabs(p.x)); y = std::max(y, std::fabs(p.y)); hi = std::max(hi, p.z); lo = std::min(lo, p.z);
		}
		int idle = 0; for (int u : used) if (!u) idle++;
		const bool ok = (int)s.planes.size() <= MaxPlanes && std::fabs(hi - s.top) < 0.12f * s.rx && std::fabs(lo - s.bottom) < 0.12f * s.rx && x > 0.9f * s.rx && y > 0.9f * s.ry && x < 1.25f * s.rx && s.Inside(Vec3(0, 0, 0), 0.05f) && (idle <= 10 || (Cut)k == Cut::Rough);
		if (!ok) bad++;
		printf("%-4s %-14s planes %3d idle %2d  half length %.2f/%.2f width %.2f/%.2f  top %.2f/%.2f bottom %.2f/%.2f\n", ok ? "ok" : "FAIL", key, (int)s.planes.size(), idle, x, s.rx, y, s.ry, hi, s.top, lo, s.bottom);
		if (!size) continue;
		Optics o; o.absO = o.absE = Vec3(0.004f, 0.004f, 0.006f); if ((Cut)k == Cut::Rough) { o.index = Vec3(1.762f, 1.769f, 1.781f); o.absO = o.absE = Vec3(0.05f, 0.42f, 0.32f); o.haze = 0.2f; }
		for (int side = 0; side < 2; side++)
		{
			View v; SetRotation(v, 0.1f, side ? 1.15f : 0, 0); v.field = s.rx * 1.25f; v.aperture = 0.01f; v.light = Light::Overhead; v.azimuth = 0.9f; v.elevation = 1.05f; v.ambient = Vec3(0.35f, 0.37f, 0.40f);
			char p[128]; snprintf(p, sizeof p, "Saved/Cuts/%s_%s.ppm", key, side ? "side" : "top"); Save(Render(Pack(s, o, {}, v), size, spp), p, 1.2f);
		}
	}
	printf("cuts: %d of %d wrong\n", bad, CutCount); return bad ? 1 : 0;
}

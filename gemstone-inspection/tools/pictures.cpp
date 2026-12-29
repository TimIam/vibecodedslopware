// Pictures by the ORIGINAL shader (GemOptics.ush as C++), for check-pictures.mjs to hold the web version against.   pictures part parts > file
// One record for each thing in the handbook: class, seed, observation, then size x size x 3 floats, bottom row first and with the page's dice.
#include "bridge.cpp"
int main(int argc, char** argv)
{
	const int part = atoi(argv[1]), parts = atoi(argv[2]), size = 96, spp = 32; int n = 0;
	for (int o = 0; o < ObsCount; o++) for (int sp = 0; sp < SpeciesCount; sp++)
	{
		const ObsInfo& f = Info((Obs)o); if (f.kind == Kind::Reading && !Session::Pictured(f.tool)) continue;
		int k = -1, seed = 0;
		for (int s = 1; s <= 12 && k < 0; s++) for (int c = 0; c < ClassCount && k < 0; c++) if ((int)Info((Class)c).species == sp) { startPractice(c, s); if (G.stone().Has((Obs)o)) { k = c; seed = s; } }
		if (k < 0 || n++ % parts != part) continue;
		startPractice(k, seed); showMe(o); if (f.tool == Tool::Afterglow) lamp((int)Lamp::Afterglow);
		std::vector<Vec4> d = G.SceneData(); gemhlsl::GemData = reinterpret_cast<const gemhlsl::float4*>(d.data());
		std::vector<float> im(size * size * 3); int head[3] = { k, seed, o }; fwrite(head, 4, 3, stdout);
		for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) for (int s = 0; s < spp; s++)
		{
			const uint32_t at = gemhlsl::GemHash((uint32_t)(y * 4096 + x)), j = gemhlsl::GemHash(at + s * 77u);
			const gemhlsl::float4 c = gemhlsl::GemMicroscope((x + (j & 0xffff) / 65536.0f) / size * 2 - 1, (y + (j >> 16) / 65536.0f) / size * 2 - 1, at, s);
			float* p = &im[(y * size + x) * 3]; p[0] += std::min(c.x, 24.0f) / spp; p[1] += std::min(c.y, 24.0f) / spp; p[2] += std::min(c.z, 24.0f) / spp;
		}
		fwrite(im.data(), 4, im.size(), stdout);
	}
}

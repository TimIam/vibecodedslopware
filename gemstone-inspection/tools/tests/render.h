// CPU renderer around the shipping shader. Writes binary PPM.
#pragma once
#include "../core/GemPick.h"

#include <cstdio>
#include <cstring>
struct Image { int w = 0, h = 0; std::vector<float> rgb; };
inline Image Render(const std::vector<Gem::Vec4>& data, int size, int spp)
{
	static_assert(sizeof(Gem::Vec4) == sizeof(gemhlsl::float4), "layout");
	
	Image im; im.w = im.h = size; im.rgb.assign(size * size * 3, 0.0f);
	#pragma omp parallel
	{
	gemhlsl::GemData = reinterpret_cast<const gemhlsl::float4*>(data.data());
	#pragma omp for schedule(dynamic, 4)
	for (int y = 0; y < size; y++) for (int x = 0; x < size; x++)
	{
		float r = 0, g = 0, b = 0;
		for (int s = 0; s < spp; s++)
		{
			uint32_t seed = gemhlsl::GemHash((uint32_t)(y * 4096 + x));
			uint32_t j = gemhlsl::GemHash(seed + s * 77u);
			float jx = (j & 0xffff) / 65536.0f, jy = (j >> 16) / 65536.0f;
			gemhlsl::float4 c = gemhlsl::GemMicroscope((x + jx) / size * 2 - 1, 1 - (y + jy) / size * 2, seed, s);
			// one runaway path must not leave a white dot
			r += std::min(c.x, 24.0f); g += std::min(c.y, 24.0f); b += std::min(c.z, 24.0f);
		}
		float* p = &im.rgb[(y * size + x) * 3]; p[0] = r / spp; p[1] = g / spp; p[2] = b / spp;
	}
	}
	return im;
}
inline unsigned char Tone(float v, float e)
{
	v = std::max(0.0f, v * e);
	v = v * (2.51f * v + 0.03f) / (v * (2.43f * v + 0.59f) + 0.14f);   // the display curve used in game
	return (unsigned char)(255 * std::pow(std::min(1.0f, v), 1 / 2.2f) + 0.5f);
}
inline void Save(const Image& im, const char* path, float e = 1)
{
	FILE* f = fopen(path, "wb"); fprintf(f, "P6\n%d %d\n255\n", im.w, im.h);
	std::vector<unsigned char> o(im.rgb.size());
	for (size_t i = 0; i < o.size(); i++) o[i] = Tone(im.rgb[i], e);
	fwrite(o.data(), 1, o.size(), f); fclose(f);
}

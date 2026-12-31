// Turns a stone plus the state of the microscope into the numbers the shader reads.
// Layout must match the H_* indices at the top of Shaders/GemOptics.ush (Tests check the shared ones).
#pragma once
#include "GemCuts.h"

namespace Gem
{
enum class Shape { Ellipsoid = 0, Box, Octahedron, HexPrism, Plate, Needle, Cloud };
enum class Mat { Dielectric = 0, Metal, Dark, Scatter, Film };
enum class PlatePat { Solid = 0, Feather, Fingerprint, Filled, Silk, Twin, Veil, HexPlate, Dendrite, SilkDots, Wisp, Dots, Pores, Disc, Cavity };
enum class Growth { None = 0, HphtSectors = 1, AngularZoning = 2, CurvedStriae = 3, CvdLayers = 4, Swirl = 5, Chevron = 6, HphtSectorsPlain = 7, OctahedralPatchy = 8, Grains = 9, Web = 10, Skin = 11 };
enum class Strain { None = 0, Tatami = 1, Mosaic = 2, CvdColumns = 3, Snake = 4, Grains = 5, Faint = 6 };
enum class Light { Darkfield = 0, Brightfield, Fiber, Diffuse, Overhead, Off };

struct Inclusion
{
	Shape shape = Shape::Ellipsoid;
	Mat mat = Mat::Dielectric;
	Vec3 pos;
	Vec3 u = Vec3(1, 0, 0), v = Vec3(0, 1, 0);
	Vec3 half = Vec3(0.1f, 0.1f, 0.1f);     // plate: x,y radii and z = warp; needle: x half length, y radius
	Vec3 color = Vec3(1, 1, 1);
	Vec3 index = Vec3(1, 1, 1);
	float rough = 0.2f;                      // metal roughness
	float amount = 1;                        // plate coverage, or cloud density per mm
	PlatePat pat = PlatePat::Solid;
	float seed = 0;
	int feature = -1;                        // which feature of the stone this belongs to
	float Bound() const
	{
		if (shape == Shape::Plate) return std::sqrt(half.x * half.x + half.y * half.y) + half.z;
		if (shape == Shape::Needle) return std::sqrt(half.x * half.x + half.y * half.y);
		if (shape == Shape::Box) return Length(half);
		if (shape == Shape::HexPrism) return std::sqrt(std::max(half.x, half.y) * std::max(half.x, half.y) * 1.34f + half.z * half.z);
		return std::max(half.x, std::max(half.y, half.z));
	}
};

struct Optics
{
	Vec3 index = Vec3(2.407f, 2.417f, 2.451f);
	float biref = 0;
	Vec3 absO, absE;                         // per mm
	float haze = 0;
	Vec3 cAxis = Vec3(0, 0, 1);
	float girdleRough = 0.12f;
	Growth growth = Growth::None;
	float growthFreq = 10, growthStrength = 0, growthSeed = 1, growthRatio = 1;
	Vec3 growthColor;
	Vec3 growthOrigin;
	float growthRadius = 0, growthAzimuth = 0;
	Strain strain = Strain::None;
	float strainStrength = 0, strainFreq = 2;
	// what glows, by lamp: base and in-pattern colours
	Vec3 lw, lwPattern, sw, swPattern, deep, deepPattern;
	Growth glowGrowth = Growth::None;
	// Afterglow: up to two bands, each with its own colour and the seconds it takes to fall to a half. When the second lasts longer, the colour changes as it fades.
	float phosSeconds = 0, phosLateSeconds = 0;
	Vec3 phos, phosLate;
	// Measured decays in HPHT diamond are hyperbolic and not exponential: quick at first, then a long tail.
	static float Fade(float t, float half) { const float k = 1 + 0.41421f * t / half; return half > 0 ? 1 / (k * k) : 0; }
	// With two bands the last of the first one goes faster than measured: its long tail over the other colour would make gray on a screen, where the sources saw orange.
	Vec3 GlowAfter(float t) const { return phos * (phosLateSeconds > 0 ? std::exp(-0.6931f * t / phosSeconds) : Fade(t, phosSeconds)) + phosLate * Fade(t, phosLateSeconds); }
	float bath = 1.74f;                      // index of the liquid in the immersion cell, chosen to suit the stone
	float fillerGlow = 0;                    // chalky glow of a filler under long wave
	Vec3 dichroO, dichroE;                   // the two windows of the dichroscope, as light: decided with the reading, so they always agree
};

enum class Lamp { None = 0, LongWave, ShortWave, DeepUV, Afterglow };

struct View
{
	float focus = 0;                         // world z of the focal plane, mm
	float aperture = 0.06f;                  // tan of the half-angle
	float field = 4;                         // half field of view, mm
	float panX = 0, panY = 0;
	Vec3 row0 = Vec3(1, 0, 0), row1 = Vec3(0, 1, 0), row2 = Vec3(0, 0, 1);   // stone -> world
	Light light = Light::Darkfield;
	float azimuth = 0, elevation = 0.5f, intensity = 1, iris = 0.86f;
	bool immersion = false, crossed = false;
	float polar = 0;
	int ray = 0;                             // 0 both, 1 ordinary, 2 extraordinary (dichroscope)
	Lamp lamp = Lamp::None;
	float lampSeconds = 0;                   // since the short-wave lamp went off
	int bounces = 10;
	bool surface = true;
	Vec3 ambient = Vec3(0.05f, 0.055f, 0.065f);
};

inline void SetRotation(View& v, float yaw, float pitch, float roll)
{
	// yaw about the table normal, then tilt about world x, then roll about world y
	float cy = std::cos(yaw), sy = std::sin(yaw), cp = std::cos(pitch), sp = std::sin(pitch), cr = std::cos(roll), sr = std::sin(roll);
	Vec3 a0(cy, -sy, 0), a1(cp * sy, cp * cy, -sp), a2(sp * sy, sp * cy, cp);
	v.row0 = a0 * cr + a2 * sr; v.row1 = a1; v.row2 = a2 * cr - a0 * sr;
}

const int HeaderTexels = 32, MaxPlanes = 128, FirstInclusion = 160, InclusionTexels = 6, MaxInclusions = 96;
const int SceneTexels = FirstInclusion + MaxInclusions * InclusionTexels;   // 736

inline std::vector<Vec4> Pack(const CutShape& cut, const Optics& o, const std::vector<Inclusion>& inc, const View& v)
{
	std::vector<Vec4> d(SceneTexels);
	const int np = std::min((int)cut.planes.size(), MaxPlanes), ni = std::min((int)inc.size(), MaxInclusions);
	d[0] = Vec4(v.focus, v.aperture, v.field, 1);
	d[1] = Vec4(v.row0, v.panX); d[2] = Vec4(v.row1, v.panY);
	d[3] = Vec4(v.row2, 0);
	bool uv = v.lamp != Lamp::None;
	d[4] = Vec4(uv ? (float)Light::Off : (float)v.light, v.azimuth, v.elevation, v.intensity);
	d[5] = Vec4(v.iris, v.immersion ? o.bath : 1.0003f, v.crossed ? 1.0f : 0.0f, v.polar);
	d[6] = Vec4(o.index, o.biref);
	d[7] = Vec4(o.absO, (float)v.ray); d[8] = Vec4(o.absE, o.haze);
	d[9] = Vec4(Normalize(o.cAxis), o.girdleRough);
	d[10] = Vec4((float)o.growth, o.growthFreq, o.growthStrength, o.growthSeed);
	d[11] = Vec4(o.growthColor, o.growthRatio);
	d[12] = Vec4(o.growthOrigin, o.growthRadius);
	d[13] = Vec4(o.growthAzimuth, v.lamp == Lamp::LongWave ? o.fillerGlow : 0, cut.skin, 0);
	Vec3 a, b; float deep = 0;
	if (v.lamp == Lamp::LongWave) { a = o.lw; b = o.lwPattern; }
	if (v.lamp == Lamp::ShortWave) { a = o.sw; b = o.swPattern; }
	if (v.lamp == Lamp::DeepUV) { a = o.deep; b = o.deepPattern; deep = 1; }
	if (v.lamp == Lamp::Afterglow && o.phosSeconds > 0) { a = o.GlowAfter(v.lampSeconds); b = a; }
	d[14] = Vec4(a, deep);
	d[15] = Vec4(b, uv ? (float)o.glowGrowth : 0);
	d[16] = Vec4((float)o.strain, o.strainStrength, o.strainFreq, o.growthSeed);
	d[17] = Vec4(cut.stepped ? 0 : cut.rx, cut.ry, (float)cut.ground, (float)cut.groundEnd);
	d[18] = Vec4((float)np, (float)ni, (float)v.bounces, v.surface ? 1.0f : 0.0f);
	d[19] = uv ? Vec4(0.002f, 0.001f, 0.004f, 0.6f) : (v.crossed ? Vec4(0, 0, 0, 0) : Vec4(v.ambient, 0.6f));
	for (int i = 0; i < np; i++) d[HeaderTexels + i] = Vec4(cut.planes[i].n, cut.planes[i].d);
	for (int i = 0; i < ni; i++)
	{
		const Inclusion& k = inc[i];
		Vec4* t = &d[FirstInclusion + i * InclusionTexels];
		Vec3 u = Normalize(k.u), w = Normalize(Cross(u, k.v)), y = Cross(w, u);
		bool plate = k.shape == Shape::Plate;
		// w of texel 5 doubles as the plate coverage; 0 marks glass filler for the surface test through index y > 1.5
		t[0] = Vec4((float)k.shape, (float)k.mat, k.Bound(), k.seed);
		t[1] = Vec4(k.pos, k.half.z);
		t[2] = Vec4(u, k.half.x);
		t[3] = Vec4(y, k.half.y);
		t[4] = Vec4(k.color, plate ? (float)k.pat : k.rough);
		t[5] = Vec4(k.index, k.amount);
	}
	return d;
}
}

// Engine-independent. No Unreal headers here: this folder also compiles with plain g++ (see Tests/).
#pragma once
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>
#include <algorithm>

namespace Gem
{
struct Vec3
{
	float x = 0, y = 0, z = 0;
	Vec3() {}
	Vec3(float a, float b, float c) : x(a), y(b), z(c) {}
	Vec3 operator+(const Vec3& o) const { return Vec3(x + o.x, y + o.y, z + o.z); }
	Vec3 operator-(const Vec3& o) const { return Vec3(x - o.x, y - o.y, z - o.z); }
	Vec3 operator*(float s) const { return Vec3(x * s, y * s, z * s); }
	Vec3 operator-() const { return Vec3(-x, -y, -z); }
};
inline float Dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 Cross(const Vec3& a, const Vec3& b) { return Vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
inline float Length(const Vec3& a) { return std::sqrt(Dot(a, a)); }
inline Vec3 Normalize(const Vec3& a) { float l = Length(a); return l > 1e-12f ? a * (1.0f / l) : Vec3(0, 0, 1); }

struct Vec4
{
	float x = 0, y = 0, z = 0, w = 0;
	Vec4() {}
	Vec4(float a, float b, float c, float d) : x(a), y(b), z(c), w(d) {}
	Vec4(const Vec3& v, float d) : x(v.x), y(v.y), z(v.z), w(d) {}
};

const float Pi = 3.14159265f;
inline float Deg(float d) { return d * Pi / 180.0f; }

// Same numbers on every compiler: the standard distributions are not portable, so none are used.
struct Rng
{
	uint64_t s;
	explicit Rng(uint64_t seed) : s(seed * 0x9E3779B97F4A7C15ull + 0xD1B54A32D192ED03ull) { Next(); Next(); }
	uint32_t Next()
	{
		s = s * 6364136223846793005ull + 1442695040888963407ull;
		uint32_t x = (uint32_t)(((s >> 18) ^ s) >> 27);
		uint32_t r = (uint32_t)(s >> 59);
		return (x >> r) | (x << ((32 - r) & 31));
	}
	float F() { return (Next() >> 8) * (1.0f / 16777216.0f); }
	float Range(float a, float b) { return a + (b - a) * F(); }
	int Int(int a, int b) { return a + (int)(Next() % (uint32_t)(b - a + 1)); }
	bool Chance(float p) { return F() < p; }
	Vec3 Dir()
	{
		float z = Range(-1, 1), a = Range(0, 2 * Pi), r = std::sqrt(std::max(0.0f, 1 - z * z));
		return Vec3(r * std::cos(a), r * std::sin(a), z);
	}
};

struct Plane { Vec3 n; float d; };   // n.p <= d is inside
}

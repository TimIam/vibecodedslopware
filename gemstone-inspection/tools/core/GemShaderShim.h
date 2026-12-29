// Compiles Shaders/GemOptics.ush as C++, for picking in the game and for the tests. Just enough HLSL for that one file.
#pragma once
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <vector>
namespace gemhlsl {
typedef uint32_t uint;
struct float2 { float x, y; float2() : x(0), y(0) {} float2(float a, float b) : x(a), y(b) {} };
struct float3 { float x, y, z; float3() : x(0), y(0), z(0) {} float3(float a, float b, float c) : x(a), y(b), z(c) {} };
struct float4 { float x, y, z, w; float4() : x(0), y(0), z(0), w(0) {} float4(float a, float b, float c, float d) : x(a), y(b), z(c), w(d) {} };
inline float3 operator+(float3 a, float3 b) { return float3(a.x + b.x, a.y + b.y, a.z + b.z); }
inline float3 operator-(float3 a, float3 b) { return float3(a.x - b.x, a.y - b.y, a.z - b.z); }
inline float3 operator*(float3 a, float3 b) { return float3(a.x * b.x, a.y * b.y, a.z * b.z); }
inline float3 operator/(float3 a, float3 b) { return float3(a.x / b.x, a.y / b.y, a.z / b.z); }
inline float3 operator*(float3 a, float b) { return float3(a.x * b, a.y * b, a.z * b); }
inline float3 operator/(float3 a, float b) { return float3(a.x / b, a.y / b, a.z / b); }
inline float dot(float3 a, float3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline float3 cross(float3 a, float3 b) { return float3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
inline float length(float3 a) { return std::sqrt(dot(a, a)); }
inline float3 normalize(float3 a) { return a / length(a); }
inline float3 floor(float3 a) { return float3(std::floor(a.x), std::floor(a.y), std::floor(a.z)); }
inline float floor(float a) { return std::floor(a); }
inline float frac(float a) { return a - std::floor(a); }
inline float lerp(float a, float b, float t) { return a + (b - a) * t; }
inline float clamp(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
inline float sqrt(float a) { return std::sqrt(a); }
inline float abs(float a) { return std::fabs(a); }
inline float sin(float a) { return std::sin(a); }
inline float cos(float a) { return std::cos(a); }
inline float exp(float a) { return std::exp(a); }
inline float log(float a) { return std::log(a); }
inline float atan2(float a, float b) { return std::atan2(a, b); }
inline float min(float a, float b) { return a < b ? a : b; }
inline float max(float a, float b) { return a > b ? a : b; }
inline float3 GemXYZ(float4 v) { return float3(v.x, v.y, v.z); }
inline thread_local const float4* GemData = nullptr;
inline float4 GemLoad(int i) { return GemData[i]; }
#define GEM_INOUT(T) T&
#define GEM_OUT(T) T&
// The shader's functions are not marked inline (it has to stay plain HLSL), so each C++ file gets its own copy: otherwise they clash at link.
namespace {
#include "../GemOptics.ush"
}
}

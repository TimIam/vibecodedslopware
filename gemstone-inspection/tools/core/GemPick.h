// What is under the crosshair? Follows the same ray the shader follows - through the facet, off the
// pavilion if need be - so a feature can be marked directly or through one of its reflections.
#pragma once
#include <algorithm>
#include "GemScene.h"
#include "GemShaderShim.h"

namespace Gem
{
struct Pick
{
	bool stone = false;
	int inclusion = -1;     // index into the inclusion list, -1 for none
	int bounces = 0;        // 0 = seen directly, more = seen as a reflection
	Vec3 point;             // stone space
	float apparent = 0;     // world z where it seems to lie, for a facet seen square on
	float blur = 0;         // mm of defocus at the feature, for "you cannot name what you have not focused on"
};

// How blurred is a point in the stone when seen at (px,py)? Follows rays from the edge of the aperture and
// measures how far from the point they pass, so the astigmatism of a tilted facet counts, as it does for the eye.
// Expects GemData to be set.
inline float SpreadAt(float px, float py, const gemhlsl::float3& target, int bounces)
{
	using namespace gemhlsl;
	float4 cam = GemLoad(H_CAM); const float no = GemLoad(H_INDEX).y, nOut = GemLoad(H_LIGHT2).y;
	float miss[8]; const float3 fw(px * cam.z + GemLoad(H_ROT0).w, py * cam.z + GemLoad(H_ROT1).w, cam.x);
	for (int i = 0; i < 8; i++)
	{
		const float a = 0.785398f * i, r = 0.8f * cam.y;
		float3 dw = normalize(float3(r * std::cos(a), r * std::sin(a), -1.0f)), ow = fw - dw * ((40.0f - cam.x) / (-dw.z));
		float3 d = GemToStone(dw), o = GemToStone(ow), n; float t; int f; miss[i] = 9;
		if (!GemEnter(o, d, t, n, f)) continue;
		float3 p = o + d * t - n * 1e-4f, s = GemRefract(d, n, nOut / no);
		for (int b = 0; b < bounces; b++) { float3 ne; int fi; float x = GemExit(p, s, ne, fi); p = p + s * x - ne * 1e-4f; s = normalize(GemReflect(s, ne)); }
		float3 q = target - p; miss[i] = length(q - s * dot(q, s));
	}
	std::sort(miss, miss + 8);          // rays that strayed onto another facet show a different picture, not a blurred one
	return miss[3] + miss[4];
}

inline Pick PickRay(const std::vector<Vec4>& data, float px, float py, int maxBounce = 3)
{
	using namespace gemhlsl;
	Pick r;
	GemData = reinterpret_cast<const float4*>(data.data());
	float4 cam = GemLoad(H_CAM);
	float3 fw(px * cam.z + GemLoad(H_ROT0).w, py * cam.z + GemLoad(H_ROT1).w, cam.x);
	float3 d = GemToStone(float3(0, 0, -1)), o = GemToStone(fw + float3(0, 0, 40.0f - cam.x));
	float t; float3 n; int f;
	if (!GemEnter(o, d, t, n, f)) return r;
	r.stone = true;
	const float no = GemLoad(H_INDEX).y, nOut = GemLoad(H_LIGHT2).y;
	const float depthSurface = 40.0f - t;                 // world z where the ray enters
	float3 p = o + d * t - n * 1e-4f, s = GemRefract(d, n, nOut / no);
	float path = 0;
	const int count = (int)(GemLoad(H_COUNT).y + 0.5f);
	for (int b = 0; b <= maxBounce; b++)
	{
		float3 ne; int fi; float best = GemExit(p, s, ne, fi); int hit = -1;
		for (int i = 0; i < count; i++)
		{
			int b0 = H_INCL + i * INCL_SIZE;
			float4 ia = GemLoad(b0), ib = GemLoad(b0 + 1), ic = GemLoad(b0 + 2), id = GemLoad(b0 + 3);
			float3 u = GemXYZ(ic), v = GemXYZ(id), w = cross(u, v), oc = p - GemXYZ(ib);
			float3 lo(dot(oc, u), dot(oc, v), dot(oc, w)), ld(dot(s, u), dot(s, v), dot(s, w));
			int shape = (int)(ia.x + 0.5f);
			if (shape == S_PLATE)
			{
				if (std::fabs(ld.z) < 1e-6f) continue;
				float h = -lo.z / ld.z, x = lo.x + ld.x * h, y = lo.y + ld.y * h;
				float rr = std::sqrt(x * x / (ic.w * ic.w) + y * y / (id.w * id.w));
				if (h < 1e-4f || h >= best || rr >= 0.95f) continue;
				// any part of the pattern within a finger's breadth of the crosshair counts
				float cov = 0, g = cam.z * 0.03f; int pat = (int)(GemLoad(b0 + 4).w + 0.5f); if (pat == P_SOLID) continue;   // the coloured join of a glued stone: looked through, not at
				for (int k = 0; k < 25 && cov < 0.12f; k++)
					cov = std::max(cov, GemPlateCover(pat, x + (k % 5 - 2) * g * 0.5f, y + (k / 5 - 2) * g * 0.5f, rr, ia.w));
				if (cov < 0.12f) continue;
				best = h; hit = i;
			}
			else
			{
				// small things get a little help: widen the target to about 2% of the field
				float grow = cam.z * 0.02f; float t0, t1; float3 n0, n1;
				float3 h3(ic.w + grow, id.w + grow, ib.w + grow);
				if (!GemSolid(shape == S_CLOUD ? S_ELLIPSOID : shape, h3, lo, ld, t0, t1, n0, n1) || t1 < 0) continue;
				t0 = std::max(t0, 0.0f);
				if (t0 < best) { best = t0; hit = i; }
			}
		}
		path += best;
		if (hit >= 0)
		{
			float3 q = p + s * best;
			r.inclusion = hit; r.bounces = b; r.point = Vec3(q.x, q.y, q.z);
			// how far the feature's apparent image sits from the focal plane
			r.apparent = depthSurface - path / no;
			r.blur = SpreadAt(px, py, q, b);
			return r;
		}
		float ci = dot(s, ne);
		if (ci < 0.999f && GemFresnel(max(ci, 1e-3f), no, nOut) < 0.15f) return r;   // the light leaves here: nothing more to see
		p = p + s * best - ne * 1e-4f; s = normalize(GemReflect(s, ne));
	}
	return r;
}
}

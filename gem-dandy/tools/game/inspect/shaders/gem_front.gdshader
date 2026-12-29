shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_back, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/gem.gdshaderinc"

void fragment() {
	vec3 n = normalize(NORMAL);
	float rim = 1.0 - clamp(abs(dot(n, VIEW)), 0.0, 1.0);
	float glint = smoothstep(0.955, 0.985, dot(n, normalize(vec3(-0.42, 0.55, 0.72))))
		+ 0.7 * smoothstep(0.965, 0.99, dot(n, normalize(vec3(0.6, -0.15, 0.78))));
	vec3 c = facet_tone(n, UV.y);
	c = mix(c, light_col.rgb, rim * 0.6);
	c = mix(c, vec3(1.0), clamp(glint, 0.0, 1.0));
	float a = body_alpha + rim * rim * 0.45 + glint * 0.3;
	float e = facet_edge(UV);
	ALBEDO = mix(c, line_col.rgb, e);
	ALPHA = clamp(mix(a, max(a, line_alpha), e), 0.0, 1.0);
}

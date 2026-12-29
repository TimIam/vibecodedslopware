shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_front, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/gem.gdshaderinc"

void fragment() {
	vec3 n = normalize(NORMAL);
	vec3 c = facet_tone(n, UV.y + 0.37);
	float e = facet_edge(UV);
	ALBEDO = mix(c, line_col.rgb, e * line_alpha);
	ALPHA = mix(body_alpha, max(body_alpha, line_alpha), e);
}

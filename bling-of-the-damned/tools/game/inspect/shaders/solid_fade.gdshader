shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_back, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/solid.gdshaderinc"

void fragment() {
	vec4 c = shade(normalize(NORMAL), VERTEX, UV);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}

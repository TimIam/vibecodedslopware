// A soft cloud; with a speck in the middle when speck > 0.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/billboard.gdshaderinc"
uniform vec4 core_color : source_color = vec4(1.0);
uniform vec4 edge_color : source_color = vec4(1.0);
uniform float alpha = 0.5;
uniform float speck = 0.0;

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float lump = 1.0 + 0.09 * sin(atan(p.y, p.x) * 5.0 + 1.3) + 0.06 * sin(atan(p.y, p.x) * 9.0);
	float d = length(p) * lump;
	if (d > 1.0) {
		discard;
	}
	vec3 c = mix(core_color.rgb, edge_color.rgb, smoothstep(0.35, 0.72, d));
	float a = alpha * (1.0 - smoothstep(0.62, 1.0, d));
	if (speck > 0.0) {
		float s = 1.0 - smoothstep(speck - 0.03, speck + 0.03, length(p));
		c = mix(c, vec3(0.02, 0.0, 0.08), s);
		a = max(a, s);
	}
	ALBEDO = c;
	ALPHA = a * show;
}

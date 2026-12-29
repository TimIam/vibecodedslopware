// A gas bubble: dark rim, bright middle, one hard glint.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/billboard.gdshaderinc"
uniform vec4 rim_color : source_color = vec4(0.1, 0.04, 0.16, 1.0);
uniform vec4 middle_color : source_color = vec4(1.0);
uniform vec4 halo_color : source_color = vec4(0.75, 0.85, 1.0, 1.0);

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float d = length(p);
	float soft = max(fwidth(d), 0.001);
	if (d > 1.0) {
		discard;
	}
	float rim = smoothstep(0.62 - soft, 0.62 + soft, d);
	vec3 mid = mix(middle_color.rgb, halo_color.rgb, smoothstep(0.15, 0.6, d));
	vec3 c = mix(mid, rim_color.rgb, rim);
	c = mix(c, vec3(1.0), 1.0 - smoothstep(0.12, 0.2, length(p - vec2(-0.34, -0.36))));
	c = mix(c, halo_color.rgb, (1.0 - smoothstep(0.03, 0.07, abs(d - 0.86))) * step(0.3, p.y) * 0.7);
	ALBEDO = c;
	ALPHA = show * (1.0 - smoothstep(1.0 - soft * 1.5, 1.0, d)) * mix(0.93, 1.0, rim);
}

// Thin flat things: cracks, feathers, mirror discs, the glued colour layer. UV runs -1..1 across.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec4 color : source_color = vec4(1.0);
uniform float alpha = 0.4;
uniform float show = 1.0;
uniform float side = 0.0;
uniform int mode = 0;   // 0 plain, 1 colour flash, 2 feather, 3 mirror disc

void fragment() {
	vec3 n = normalize(NORMAL);
	float facing = clamp(abs(dot(n, VIEW)), 0.0, 1.0);
	vec3 c = color.rgb;
	float a = alpha;
	if (mode == 1) {
		float wave = sin(UV.x * 3.4 + UV.y * 2.2 + n.x * 7.0 + n.y * 5.0 + TIME * 0.9);
		vec3 blue = vec3(0.02, 0.45, 1.0);
		vec3 orange = vec3(1.0, 0.5, 0.0);
		c = mix(blue, orange, smoothstep(-0.35, 0.35, wave));
		c = mix(c, vec3(1.0, 1.0, 0.75), smoothstep(0.9, 1.0, sin(UV.x * 7.0 - UV.y * 4.0 + n.x * 9.0)) * 0.7);
		a = alpha * (0.75 + 0.25 * abs(wave));
	} else if (mode == 2) {
		float silk = smoothstep(0.55, 0.9, sin(UV.x * 24.0 + sin(UV.y * 6.0) * 1.8));
		float mirror = smoothstep(0.55, 1.0, sin(facing * 11.0 + UV.x * 1.5));
		c = mix(c * 0.82, vec3(1.0), max(silk, mirror));
		a = alpha * (0.62 + 0.38 * max(silk, mirror));
	} else if (mode == 3) {
		float r = length(UV);
		float spoke = smoothstep(0.4, 1.0, sin(atan(UV.y, UV.x) * 15.0)) * smoothstep(0.3, 0.6, r);
		float sweep = smoothstep(0.3, 1.0, sin((UV.x + UV.y) * 3.0 + n.x * 8.0 + n.y * 6.0));
		float ring = smoothstep(0.76, 0.86, r);
		c = mix(c * 0.7, vec3(1.0), clamp(max(max(spoke * 0.7, sweep), ring), 0.0, 1.0));
	}
	ALBEDO = c;
	ALPHA = clamp(a * show, 0.0, 1.0);
}

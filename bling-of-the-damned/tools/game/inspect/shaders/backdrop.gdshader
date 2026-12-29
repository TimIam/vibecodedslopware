// What lies behind the stone: a plum spotlight, darkness for the side light, or the liquid dish.
shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec4 middle : source_color = vec4(0.46, 0.3, 0.6, 1.0);
uniform vec4 outer : source_color = vec4(0.19, 0.11, 0.29, 1.0);
uniform vec4 dark_middle : source_color = vec4(0.13, 0.08, 0.17, 1.0);
uniform vec4 dark_outer : source_color = vec4(0.035, 0.02, 0.06, 1.0);
uniform vec4 lamp : source_color = vec4(1.0, 0.8, 0.45, 1.0);
uniform vec4 liquid : source_color = vec4(0.9, 0.95, 0.96, 1.0);
uniform vec4 liquid_deep : source_color = vec4(0.73, 0.86, 0.9, 1.0);
uniform vec4 glass_rim : source_color = vec4(0.36, 0.55, 0.66, 1.0);
uniform vec4 bench : source_color = vec4(0.42, 0.3, 0.45, 1.0);
uniform float side = 0.0;
uniform float dish = 0.0;

void fragment() {
	vec2 p = SCREEN_UV - 0.5;
	p.x *= VIEWPORT_SIZE.x / VIEWPORT_SIZE.y;
	p /= min(1.0, VIEWPORT_SIZE.x / VIEWPORT_SIZE.y);
	float r = length(p);
	vec3 c = mix(middle.rgb, outer.rgb, smoothstep(0.1, 0.62, r));
	float ray = smoothstep(0.55, 1.0, sin(atan(p.y, p.x) * 14.0)) * smoothstep(0.2, 0.55, r);
	c += vec3(0.025) * ray;
	if (side > 0.5) {
		c = mix(dark_middle.rgb, dark_outer.rgb, smoothstep(0.1, 0.6, r));
		float beam = exp(-pow(p.y * 5.5 / max(0.2, 1.2 + p.x), 2.0)) * smoothstep(0.35, -0.75, p.x);
		c = mix(c, lamp.rgb, beam * 0.55);
	}
	if (dish > 0.5) {
		c = mix(bench.rgb, outer.rgb, smoothstep(0.45, 0.8, r));
		if (r < 0.485) {
			c = mix(liquid.rgb, liquid_deep.rgb, smoothstep(0.15, 0.48, r));
			c += vec3(0.03) * sin(r * 70.0 - TIME * 2.0) * smoothstep(0.3, 0.45, r);
		}
		c = mix(c, glass_rim.rgb, 1.0 - smoothstep(0.008, 0.012, abs(r - 0.485)));
		c = mix(c, vec3(1.0), (1.0 - smoothstep(0.004, 0.007, abs(r - 0.466))) * step(p.y, -0.1));
	}
	ALBEDO = c;
}

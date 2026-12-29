// The stone itself: flat cartoon tones per facet, with the facet edges drawn in.
// UV.x is 0 on a facet's edge and 1 at its middle; UV.y is a number of that facet's own.
uniform vec4 base_col : source_color = vec4(0.9, 0.1, 0.3, 1.0);
uniform vec4 light_col : source_color = vec4(1.0, 0.6, 0.7, 1.0);
uniform vec4 dark_col : source_color = vec4(0.4, 0.0, 0.1, 1.0);
uniform vec4 line_col : source_color = vec4(1.0);
uniform float body_alpha = 0.5;
uniform float line_alpha = 0.5;
uniform float line_px = 1.2;

float facet_edge(vec2 uv) {
	float d = uv.x / max(fwidth(uv.x), 0.00001);
	return 1.0 - smoothstep(line_px - 0.6, line_px + 0.6, d);
}

vec3 facet_tone(vec3 n, float own) {
	float t = fract(own * 2.7 + dot(n, vec3(0.83, 1.31, 0.47)) * 1.25);
	vec3 c = mix(dark_col.rgb, base_col.rgb, smoothstep(0.18, 0.34, t));
	return mix(c, light_col.rgb, smoothstep(0.7, 0.86, t));
}

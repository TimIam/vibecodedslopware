// Cartoon shading for the things inside a stone: three flat tones, a hard highlight, optional
// facet edges, a metal look that wakes up under the side light, and a crackled skin.
uniform vec4 color : source_color = vec4(1.0);
uniform vec4 edge_color : source_color = vec4(0.2, 0.1, 0.25, 1.0);
uniform float edge_px = 0.0;
uniform float alpha = 1.0;
uniform float show = 1.0;
uniform float side = 0.0;
uniform float metal = 0.0;
uniform float crackle = 0.0;
uniform float shimmer = 0.0;

varying vec3 local_pos;

void vertex() {
	local_pos = VERTEX;
}

vec3 cell(vec3 p) {
	return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)),
		dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
}

float cracks(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	float a = 8.0;
	float b = 8.0;
	for (int x = -1; x <= 1; x++) {
		for (int y = -1; y <= 1; y++) {
			for (int z = -1; z <= 1; z++) {
				vec3 g = vec3(float(x), float(y), float(z));
				float d = length(g + cell(i + g) - f);
				if (d < a) {
					b = a;
					a = d;
				} else if (d < b) {
					b = d;
				}
			}
		}
	}
	return 1.0 - smoothstep(0.04, 0.14, b - a);
}

vec4 shade(vec3 n, vec3 view_pos, vec2 uv) {
	float d = dot(n, normalize(vec3(-0.42, 0.62, 0.66)));
	vec3 c = color.rgb * mix(0.6, 0.9, smoothstep(-0.05, 0.08, d));
	c = mix(c, color.rgb * 1.12, smoothstep(0.45, 0.55, d));
	c = mix(c, vec3(1.0), smoothstep(0.9, 0.94, d) * 0.85);
	if (metal > 0.5) {
		if (side > 0.5) {
			float band = sin((view_pos.x - view_pos.y) * 17.0 + n.x * 5.0 + n.y * 3.0 + TIME * 2.2);
			c = mix(c * 1.1, vec3(1.0, 0.98, 0.9), smoothstep(0.45, 0.95, band) * 0.85);
		} else {
			c *= 0.3;
			c = mix(c, vec3(0.75), smoothstep(0.93, 0.97, d) * 0.6);
		}
	}
	if (shimmer > 0.5 && side > 0.5) {
		float s = sin(local_pos.x * 9.0 + local_pos.y * 6.0 - TIME * 3.0);
		c = mix(c, vec3(1.0), smoothstep(0.55, 1.0, s));
	}
	if (crackle > 0.5) {
		c = mix(c, vec3(0.45, 0.12, 0.02), cracks(local_pos * 6.0));
	}
	if (edge_px > 0.0) {
		float e = 1.0 - smoothstep(edge_px - 0.6, edge_px + 0.6, uv.x / max(fwidth(uv.x), 0.00001));
		c = mix(c, edge_color.rgb, e);
	}
	return vec4(c, alpha * show);
}

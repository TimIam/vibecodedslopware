// A dark rim round a shape: a slightly bigger copy, seen from inside.
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled, fog_disabled;
uniform vec4 color : source_color = vec4(0.17, 0.08, 0.2, 1.0);

void fragment() {
	ALBEDO = color.rgb;
}

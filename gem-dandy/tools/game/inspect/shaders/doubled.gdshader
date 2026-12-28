// One of the two images of a back edge: the line, pushed a little to one side of where it really is.
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_back, shadows_disabled, fog_disabled;
uniform vec4 color : source_color = vec4(1.0);
uniform float alpha = 1.0;
uniform vec2 shift = vec2(0.0);

void vertex() {
	vec4 view_pos = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	view_pos.xy += shift;
	POSITION = PROJECTION_MATRIX * view_pos;
}

void fragment() {
	ALBEDO = color.rgb;
	ALPHA = alpha;
}

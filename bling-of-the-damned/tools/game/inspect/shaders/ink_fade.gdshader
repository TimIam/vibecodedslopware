shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_front, shadows_disabled, fog_disabled;
uniform vec4 color : source_color = vec4(0.17, 0.08, 0.2, 1.0);
uniform float alpha = 0.8;
uniform float show = 1.0;

void fragment() {
	ALBEDO = color.rgb;
	ALPHA = alpha * show;
}

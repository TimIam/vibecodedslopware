// Rounds the corners of the loupe window and gives it its ink frame.
shader_type canvas_item;
uniform vec2 rect = vec2(100.0, 100.0);
uniform float radius = 22.0;
uniform float frame = 4.0;
uniform vec4 frame_color : source_color = vec4(0.23, 0.14, 0.27, 1.0);

void fragment() {
	vec2 q = abs(UV * rect - rect * 0.5) - (rect * 0.5 - vec2(radius));
	float d = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - radius;
	COLOR = mix(COLOR, frame_color, smoothstep(-frame - 0.7, -frame + 0.7, d));
	COLOR.a *= 1.0 - smoothstep(-0.7, 0.7, d);
}

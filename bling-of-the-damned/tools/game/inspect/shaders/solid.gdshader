shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled, fog_disabled;
#include "res://inspect/shaders/solid.gdshaderinc"

void fragment() {
	ALBEDO = shade(normalize(NORMAL), VERTEX, UV).rgb;
}

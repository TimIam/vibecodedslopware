// A quad that always faces the camera (billboard 1) or lies where it was put (0).
uniform float billboard = 1.0;
uniform float show = 1.0;

void vertex() {
	if (billboard > 0.5) {
		VERTEX *= length(MODEL_MATRIX[0].xyz);
		MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
		MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	}
}

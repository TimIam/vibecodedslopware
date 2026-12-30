#!/usr/bin/env python3
"""
Generate a marble bust of Abraham Lincoln in Sculta-Pipe format.
Claude Opus 4.5's entry for The Lincoln Test.

Final version with larger, more prominent facial features that survive remesh.
"""

def gen_bust():
    """Generate the Sculta-Pipe code for Lincoln's bust."""

    lines = []
    lines.append("# Abraham Lincoln Marble Bust - Claude Opus 4.5")
    lines.append("units(\"m\")")
    lines.append("")

    # === HEAD ===
    lines.append("# === CRANIUM - Lincoln's distinctively tall, narrow head ===")
    lines.append("_skull = sphere(0.098)")
    lines.append("_skull = _skull | scale(0.84, 0.90, 1.14)")  # Narrow, elongated
    lines.append("")

    # === FOREHEAD ===
    lines.append("# === FOREHEAD - high and prominent ===")
    lines.append("_forehead = sphere(0.055)")
    lines.append("_forehead = _forehead | scale(1.35, 0.6, 0.72)")
    lines.append("_forehead = _forehead | move(0, 0.05, 0.07)")
    lines.append("_head1 = _skull | add(_forehead)")
    lines.append("")

    # === BROW - make it more prominent ===
    lines.append("# === BROW RIDGE - very prominent ===")
    lines.append("_brow = box(0.09, 0.03, 0.025)")
    lines.append("_brow = _brow | bevel(all, 0.01, segs=1)")
    lines.append("_brow = _brow | move(0, 0.072, 0.05)")
    lines.append("_head2 = _head1 | add(_brow)")
    lines.append("")

    # === EYE SOCKETS - deeper cuts ===
    lines.append("# === EYE SOCKETS - deeply set, Lincoln's haunted gaze ===")
    lines.append("_socket_l = sphere(0.02)")
    lines.append("_socket_l = _socket_l | move(-0.032, 0.078, 0.038)")
    lines.append("_socket_r = sphere(0.02)")
    lines.append("_socket_r = _socket_r | move(0.032, 0.076, 0.035)")
    lines.append("_head3 = _head2 | cut(_socket_l) | cut(_socket_r)")
    lines.append("")

    # === EYEBALLS ===
    lines.append("# === EYEBALLS ===")
    lines.append("_eye_l = sphere(0.013)")
    lines.append("_eye_l = _eye_l | move(-0.032, 0.082, 0.038)")
    lines.append("_eye_r = sphere(0.013)")
    lines.append("_eye_r = _eye_r | move(0.032, 0.08, 0.035)")
    lines.append("_head4 = _head3 | add(_eye_l) | add(_eye_r)")
    lines.append("")

    # === CHEEKBONES - more prominent ===
    lines.append("# === CHEEKBONES - high and gaunt ===")
    lines.append("_cheek_l = sphere(0.028)")
    lines.append("_cheek_l = _cheek_l | scale(1.0, 0.7, 0.75)")
    lines.append("_cheek_l = _cheek_l | move(-0.052, 0.05, 0.012)")
    lines.append("_cheek_r = sphere(0.028)")
    lines.append("_cheek_r = _cheek_r | scale(1.0, 0.7, 0.75)")
    lines.append("_cheek_r = _cheek_r | move(0.052, 0.05, 0.012)")
    lines.append("_head5 = _head4 | add(_cheek_l) | add(_cheek_r)")
    lines.append("")

    # === NOSE - larger and more prominent ===
    lines.append("# === NOSE - long and very prominent ===")
    lines.append("_nose_bridge = box(0.018, 0.035, 0.06)")
    lines.append("_nose_bridge = _nose_bridge | bevel(all, 0.007, segs=1)")
    lines.append("_nose_bridge = _nose_bridge | move(0, 0.088, 0.015)")
    lines.append("")
    lines.append("_nose_tip = sphere(0.016)")
    lines.append("_nose_tip = _nose_tip | scale(1.0, 1.15, 0.7)")
    lines.append("_nose_tip = _nose_tip | move(0, 0.11, -0.015)")
    lines.append("")
    lines.append("_nostril_l = sphere(0.006)")
    lines.append("_nostril_l = _nostril_l | move(-0.008, 0.095, -0.025)")
    lines.append("_nostril_r = sphere(0.006)")
    lines.append("_nostril_r = _nostril_r | move(0.008, 0.095, -0.025)")
    lines.append("")
    lines.append("_nose = _nose_bridge | add(_nose_tip)")
    lines.append("_head6 = _head5 | add(_nose) | cut(_nostril_l) | cut(_nostril_r)")
    lines.append("")

    # === MOUTH AREA ===
    lines.append("# === MOUTH - thin, serious ===")
    lines.append("_philtrum = sphere(0.01)")
    lines.append("_philtrum = _philtrum | scale(1.2, 0.75, 1.5)")
    lines.append("_philtrum = _philtrum | move(0, 0.08, -0.038)")
    lines.append("")
    lines.append("_upper_lip = box(0.032, 0.012, 0.01)")
    lines.append("_upper_lip = _upper_lip | bevel(all, 0.004, segs=1)")
    lines.append("_upper_lip = _upper_lip | move(0, 0.078, -0.052)")
    lines.append("")
    lines.append("_lower_lip = box(0.028, 0.013, 0.01)")
    lines.append("_lower_lip = _lower_lip | bevel(all, 0.004, segs=1)")
    lines.append("_lower_lip = _lower_lip | move(0, 0.072, -0.06)")
    lines.append("")
    lines.append("_mouth_cut = box(0.025, 0.004, 0.006)")
    lines.append("_mouth_cut = _mouth_cut | move(0, 0.076, -0.055)")
    lines.append("_head7 = _head6 | add(_philtrum) | add(_upper_lip) | add(_lower_lip) | cut(_mouth_cut)")
    lines.append("")

    # === CHIN - more defined ===
    lines.append("# === CHIN - strong, square ===")
    lines.append("_chin = sphere(0.028)")
    lines.append("_chin = _chin | scale(0.8, 0.85, 0.6)")
    lines.append("_chin = _chin | move(0, 0.058, -0.082)")
    lines.append("_chin_cleft = cyl(0.003, 0.012, segs=10, axis=y)")
    lines.append("_chin_cleft = _chin_cleft | move(0, 0.065, -0.084)")
    lines.append("_head8 = _head7 | add(_chin) | cut(_chin_cleft)")
    lines.append("")

    # === JAW ===
    lines.append("# === JAW - angular and strong ===")
    lines.append("_jaw_l = box(0.022, 0.03, 0.04)")
    lines.append("_jaw_l = _jaw_l | bevel(all, 0.008, segs=1)")
    lines.append("_jaw_l = _jaw_l | rot(0, 0, 10)")
    lines.append("_jaw_l = _jaw_l | move(-0.048, 0.038, -0.055)")
    lines.append("_jaw_r = box(0.022, 0.03, 0.04)")
    lines.append("_jaw_r = _jaw_r | bevel(all, 0.008, segs=1)")
    lines.append("_jaw_r = _jaw_r | rot(0, 0, -10)")
    lines.append("_jaw_r = _jaw_r | move(0.048, 0.038, -0.055)")
    lines.append("_head9 = _head8 | add(_jaw_l) | add(_jaw_r)")
    lines.append("")

    # === BEARD - larger and more defined ===
    lines.append("# === BEARD - Lincoln's signature full beard ===")
    lines.append("_beard_chin = box(0.065, 0.048, 0.05)")
    lines.append("_beard_chin = _beard_chin | bevel(all, 0.016, segs=1)")
    lines.append("_beard_chin = _beard_chin | move(0, 0.055, -0.095)")
    lines.append("")
    lines.append("_beard_l = sphere(0.022)")
    lines.append("_beard_l = _beard_l | scale(0.8, 0.85, 0.9)")
    lines.append("_beard_l = _beard_l | move(-0.04, 0.038, -0.072)")
    lines.append("_beard_r = sphere(0.022)")
    lines.append("_beard_r = _beard_r | scale(0.8, 0.85, 0.9)")
    lines.append("_beard_r = _beard_r | move(0.04, 0.038, -0.072)")
    lines.append("")
    lines.append("_beard_tip = sphere(0.012)")
    lines.append("_beard_tip = _beard_tip | move(0, 0.065, -0.115)")
    lines.append("")
    lines.append("_beard = _beard_chin | add(_beard_l) | add(_beard_r) | add(_beard_tip)")
    lines.append("_head10 = _head9 | add(_beard)")
    lines.append("")

    # === EARS - large ===
    lines.append("# === EARS - large, prominent ===")
    lines.append("_ear_l = sphere(0.023)")
    lines.append("_ear_l = _ear_l | scale(0.42, 0.9, 1.2)")
    lines.append("_ear_l = _ear_l | rot(0, -15, 6)")
    lines.append("_ear_l = _ear_l | move(-0.085, -0.004, 0.015)")
    lines.append("_ear_r = sphere(0.023)")
    lines.append("_ear_r = _ear_r | scale(0.42, 0.9, 1.2)")
    lines.append("_ear_r = _ear_r | rot(0, 15, -6)")
    lines.append("_ear_r = _ear_r | move(0.085, -0.004, 0.015)")
    lines.append("")
    lines.append("_canal_l = sphere(0.006)")
    lines.append("_canal_l = _canal_l | move(-0.08, 0.004, 0.015)")
    lines.append("_canal_r = sphere(0.006)")
    lines.append("_canal_r = _canal_r | move(0.08, 0.004, 0.015)")
    lines.append("_head11 = _head10 | add(_ear_l) | add(_ear_r) | cut(_canal_l) | cut(_canal_r)")
    lines.append("")

    # === HAIR - tousled ===
    lines.append("# === HAIR - Lincoln's characteristically tousled hair ===")
    lines.append("_hair_base = sphere(0.088)")
    lines.append("_hair_base = _hair_base | scale(0.9, 0.72, 0.4)")
    lines.append("_hair_base = _hair_base | move(0, -0.006, 0.085)")
    lines.append("")
    lines.append("_tuft1 = sphere(0.02)")
    lines.append("_tuft1 = _tuft1 | scale(0.65, 0.5, 0.9)")
    lines.append("_tuft1 = _tuft1 | move(-0.04, -0.015, 0.105)")
    lines.append("_tuft2 = sphere(0.018)")
    lines.append("_tuft2 = _tuft2 | scale(0.6, 0.5, 0.9)")
    lines.append("_tuft2 = _tuft2 | move(0.035, 0.005, 0.11)")
    lines.append("_tuft3 = sphere(0.016)")
    lines.append("_tuft3 = _tuft3 | scale(0.65, 0.45, 0.85)")
    lines.append("_tuft3 = _tuft3 | move(0.0, -0.02, 0.112)")
    lines.append("_tuft4 = sphere(0.015)")
    lines.append("_tuft4 = _tuft4 | move(-0.055, 0.008, 0.098)")
    lines.append("_tuft5 = sphere(0.014)")
    lines.append("_tuft5 = _tuft5 | move(0.05, -0.012, 0.1)")
    lines.append("")
    lines.append("_hair = _hair_base | add(_tuft1) | add(_tuft2) | add(_tuft3) | add(_tuft4) | add(_tuft5)")
    lines.append("_head = _head11 | add(_hair)")
    lines.append("")

    # === NECK - overlaps properly ===
    lines.append("# === NECK - thin and tall ===")
    lines.append("_neck_main = cyl(0.046, 0.14, segs=24, axis=z)")
    lines.append("_neck_main = _neck_main | scale(0.85, 1.0, 1.0)")
    lines.append("_neck_main = _neck_main | move(0, 0.008, -0.138)")
    lines.append("")
    lines.append("_adams = sphere(0.01)")
    lines.append("_adams = _adams | scale(0.7, 1.15, 0.85)")
    lines.append("_adams = _adams | move(0, 0.05, -0.12)")
    lines.append("_neck = _neck_main | add(_adams)")
    lines.append("")

    # === SHOULDERS ===
    lines.append("# === SHOULDERS - dignified classical bust ===")
    lines.append("_shoulders = box(0.22, 0.065, 0.11)")
    lines.append("_shoulders = _shoulders | bevel(all, 0.014, segs=1)")
    lines.append("_shoulders = _shoulders | move(0, 0.0, -0.26)")
    lines.append("")
    lines.append("_collar_l = box(0.028, 0.02, 0.05)")
    lines.append("_collar_l = _collar_l | rot(0, 0, 25)")
    lines.append("_collar_l = _collar_l | move(-0.038, 0.038, -0.232)")
    lines.append("_collar_r = box(0.028, 0.02, 0.05)")
    lines.append("_collar_r = _collar_r | rot(0, 0, -25)")
    lines.append("_collar_r = _collar_r | move(0.038, 0.038, -0.232)")
    lines.append("")
    lines.append("_torso = _shoulders | add(_collar_l) | add(_collar_r) | add(_neck)")
    lines.append("")

    # === SOCLE - overlapping ===
    lines.append("# === SOCLE - classical triple-tier pedestal ===")
    lines.append("_socle_top = cyl(0.095, 0.04, segs=28, axis=z)")
    lines.append("_socle_top = _socle_top | move(0, 0, -0.325)")
    lines.append("_socle_mid = cyl(0.08, 0.05, segs=28, axis=z)")
    lines.append("_socle_mid = _socle_mid | move(0, 0, -0.37)")
    lines.append("_socle_base = cyl(0.105, 0.04, segs=28, axis=z)")
    lines.append("_socle_base = _socle_base | move(0, 0, -0.405)")
    lines.append("_socle = _socle_top | add(_socle_mid) | add(_socle_base)")
    lines.append("")

    # === ASSEMBLY ===
    lines.append("# === FINAL ASSEMBLY ===")
    lines.append("_bust_raw = _head | add(_torso) | add(_socle)")
    lines.append("_bust_mesh = _bust_raw | remesh(0.003)")
    lines.append("bust = _bust_mesh | rot(0, 0, 180)")  # Face toward -Y (front view)
    lines.append("bust = bust | smooth(angle=35)")
    lines.append("")

    # === SIGNATURE ===
    lines.append("# === SIGNATURE - on back of base, readable from behind ===")
    lines.append('signature = text3d("Claude Opus 4.5", height=0.009, depth=0.002)')
    lines.append("signature = signature | move(0, -0.07, -0.37)")  # Back of socle (-Y side, readable from behind)
    lines.append("")

    return "\n".join(lines)


if __name__ == "__main__":
    sculta_code = gen_bust()

    with open("bust.sculta", "w") as f:
        f.write(sculta_code)

    print("Generated bust.sculta")

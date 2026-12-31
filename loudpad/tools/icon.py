# Draws icon-512.png, icon-192.png and loudpad.ico: python loudpad/tools/icon.py
import pathlib
from PIL import Image, ImageDraw
S = 1024; im = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(im)
d.rounded_rectangle((120, 90, 904, 964), 90, fill="#1f5f8b")
d.rounded_rectangle((160, 170, 864, 924), 50, fill="#ffffff")
for x in (270, 431, 592, 753): d.rounded_rectangle((x - 24, 40, x + 24, 210), 24, fill="#14405f")
d.rounded_rectangle((235, 300, 789, 350), 25, fill="#c3ccd6")
d.rounded_rectangle((235, 760, 640, 810), 25, fill="#c3ccd6")
d.rounded_rectangle((205, 425, 819, 685), 50, fill="#ffc933")  # the line being read
for i, h in enumerate((50, 120, 190, 90, 170, 110, 40)): d.rounded_rectangle((276 + i * 74, 555 - h // 2, 306 + i * 74, 555 + h // 2), 15, fill="#1b1400")
out = pathlib.Path(__file__).resolve().parents[1]
for n in (512, 192): im.resize((n, n), Image.LANCZOS).save(out / f"icon-{n}.png", optimize=True)
im.save(out / "loudpad.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])

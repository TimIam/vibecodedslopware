"""Builds cards/slop-files.mp4 and .jpg from the logo and the files: python tools/card-clips/slop-files.py
Not a card-clips.mjs driver: the clip is cut from finished video."""
import pathlib
import av
from PIL import Image, ImageEnhance

root = pathlib.Path(__file__).resolve().parents[2]
files = root / "slop-files" / "files"
FPS, SIZE = 24, (640, 360)
# (file, seconds)
CUTS = [("001", 34.4), ("002", 29.4), ("001", 83.6), ("002", 63.0), ("001", 152.4), ("002", 104.9)]

def frames(name, start, count):
    with av.open(str(files / f"slop-{name}.mp4")) as box:
        v = box.streams.video[0]
        box.seek(int(start / v.time_base), stream=v)
        got = 0
        for f in box.decode(v):
            if f.time < start - 1e-3:
                continue
            yield f.to_image().resize(SIZE, Image.LANCZOS)
            got += 1
            if got == count:
                return

logo = Image.open(root / "slop-files" / "logo.jpg").convert("RGB").resize(SIZE, Image.LANCZOS)
out = av.open(str(root / "cards" / "slop-files.mp4"), "w", options={"movflags": "+faststart"})
video = out.add_stream("libx264", rate=FPS, options={"crf": "28", "preset": "slow", "maxrate": "1100k", "bufsize": "2200k"})
video.width, video.height, video.pix_fmt = *SIZE, "yuv420p"

def put(image):
    for p in video.encode(av.VideoFrame.from_image(image)):
        out.mux(p)

for i in range(FPS * 2):  # the logo, stuttering like a bad bulb before the files start
    put(ImageEnhance.Brightness(logo).enhance(0.45) if i in (30, 31, 36, 40, 41) else logo)
for name, at in CUTS:
    for image in frames(name, at - 0.4, round(1.2 * FPS)):
        put(image)
for p in video.encode():
    out.mux(p)
out.close()
logo.save(root / "cards" / "slop-files.jpg", quality=80, optimize=True, progressive=True)

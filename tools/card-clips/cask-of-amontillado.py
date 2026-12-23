"""Builds cards/cask-of-amontillado.mp4 and .jpg from the two films: python tools/card-clips/cask-of-amontillado.py
Not a card-clips.mjs driver: the clip is cut from finished video, one matching moment from each model in turn."""
import pathlib
import av
from PIL import Image, ImageDraw, ImageFont

root = pathlib.Path(__file__).resolve().parents[2]
media = root / "cask-of-amontillado" / "media"
FPS, SIZE, HOLD = 24, (640, 360), 1.1
NAMES = {"sonnet": "Sonnet 5.6", "opus": "Opus 5.6"}
# (film, seconds): carnival, the meeting, the catacombs, Fortunato, the chain and wall
CUTS = [("sonnet", 34.4), ("opus", 29.4), ("sonnet", 44.2), ("opus", 37.8), ("sonnet", 83.6), ("opus", 63.0),
        ("sonnet", 93.4), ("opus", 79.8), ("sonnet", 152.4), ("opus", 104.9)]

def frames(film, start, count):
    with av.open(str(media / f"{film}.mp4")) as box:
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

font = ImageFont.truetype("arialbd.ttf", 22)

def label(image, text, x=12):
    d = ImageDraw.Draw(image)
    w = d.textlength(text, font=font)
    d.rounded_rectangle((x, 12, x + w + 22, 48), 8, fill=(14, 10, 20))
    d.text((x + 11, 18), text, font=font, fill=(244, 234, 216))
    return image

def half(film, at, centre):
    image = next(frames(film, at, 1))
    x = int(centre * SIZE[0]) - SIZE[0] // 4
    return image.crop((x, 0, x + SIZE[0] // 2, SIZE[1]))

out = av.open(str(root / "cards" / "cask-of-amontillado.mp4"), "w", options={"movflags": "+faststart"})
video = out.add_stream("libx264", rate=FPS, options={"crf": "28", "preset": "slow", "maxrate": "1100k", "bufsize": "2200k"})
video.width, video.height, video.pix_fmt = *SIZE, "yuv420p"
for film, at in CUTS:
    for image in frames(film, at - 0.4, round(HOLD * FPS)):
        for p in video.encode(av.VideoFrame.from_image(label(image, NAMES[film]))):
            out.mux(p)
for p in video.encode():
    out.mux(p)
out.close()

still = Image.new("RGB", SIZE)
still.paste(half("sonnet", 36.83, 0.45), (0, 0))
still.paste(half("opus", 104.9, 0.50), (SIZE[0] // 2, 0))
ImageDraw.Draw(still).line((320, 0, 320, 360), fill=(244, 234, 216), width=4)
label(label(still, NAMES["sonnet"]), NAMES["opus"], 334)
still.save(root / "cards" / "cask-of-amontillado.jpg", quality=80, optimize=True, progressive=True)

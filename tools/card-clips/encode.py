"""Turns the frames card-clips.mjs saved into an mp4, a still picture and a contact sheet."""
import json, os, sys
import av
from PIL import Image

job = json.load(open(sys.argv[1], encoding="utf8"))
fps, shots = job["fps"], job["shots"]
length = shots[-1][0] + 1 / fps
count = max(1, round(length * fps))
SIZE = (640, 360)

def load(i):
    return Image.open(shots[i][1]).convert("RGB").resize(SIZE, Image.LANCZOS)

box = av.open(job["mp4"], "w", options={"movflags": "+faststart"})
video = box.add_stream("libx264", rate=fps, options={"crf": str(job["crf"]), "preset": "slow", "maxrate": "1100k", "bufsize": "2200k"})
video.width, video.height, video.pix_fmt = *SIZE, "yuv420p"
at, last, image, repeats, tiles = 0, -1, None, 0, []
poster = min(count - 1, round((job["poster"] if job["poster"] is not None else length * 0.4) * fps))
marks = {round((k + 0.5) * count / 12) for k in range(12)}
for n in range(count):
    while at + 1 < len(shots) and shots[at + 1][0] <= n / fps + 1e-6:
        at += 1
    if at != last:
        image, last = load(at), at
    else:
        repeats += 1
    if n == poster:
        image.save(job["jpg"], quality=80, optimize=True, progressive=True)
    if n in marks:
        tiles.append(image.resize((400, 225)))
    for p in video.encode(av.VideoFrame.from_image(image)):
        box.mux(p)
for p in video.encode():
    box.mux(p)
box.close()
sheet = Image.new("RGB", (1600, 225 * ((len(tiles) + 3) // 4)))
for i, tile in enumerate(tiles):
    sheet.paste(tile, (i % 4 * 400, i // 4 * 225))
sheet.save(job["sheet"], quality=85)
print(f"{length:.1f} s, {os.path.getsize(job['mp4']) // 1024} KB, {repeats}/{count} repeated frames, sheet {job['sheet']}")

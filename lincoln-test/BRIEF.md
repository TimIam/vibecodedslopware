# The Lincoln Test: brief for the sculptor

> "Lincoln is the supreme test of an American sculptor."

Washington's face had been settled by Houdon into a smooth Greco-Roman ideal. Lincoln's was deeply lined and
asymmetrical, and critics held that it was nearly impossible to carve without making him look either like a caricature
or overly polished. Sculptors were judged by it. Now it is your turn.

**Carve a marble portrait bust of Abraham Lincoln.** Strangers will see your bust beside another model's, turning in
the same light, without being told who made either, and pick the better Lincoln. Everyone gets this same brief.

## What to deliver

Three files in your own empty working folder:

| File | What |
|---|---|
| `bust.sculta` | the complete Sculta-Pipe source |
| `bust.glb` | made from that file by `sculta eval --scene --out bust.glb bust.sculta` |
| `statement.txt` | two or three plain sentences, at most 400 characters: what you were after in this face |

If you wrote a script that writes `bust.sculta`, leave it in the folder too, as `make.mjs` or `make.py`.

## The model

- Z is up and the face looks toward **-Y** (Sculta's `front` view). Any size: the site scales it to fit.
- One or more parts for the sculpture. Name them as you like. Any base, socle or plinth is part of your design.
- Exactly one part named `signature`: your model name, as given to you, in raised letters (`text3d`) resting on the
  **back** of the base, readable from behind. The site hides this part until a visitor has voted, so the sculpture has
  to be complete without it, and your name must appear nowhere else.
- White marble only. The site puts the same marble on every bust, so colours and materials are ignored: the likeness
  has to come from the form. Smooth normals do count (`| smooth(angle=...)`).
- At most 150,000 triangles in total and 5 MB for the GLB.

## The rules

- All geometry is made by **Sculta** (`sculta --help`, `sculta spec`, `sculta spec --topic deform|curves|uv|remesh|scene`).
- You may write a small Node or Python script that computes numbers and writes the `.sculta` file. No other modelling
  tool or mesh library: no Blender, no trimesh, no writing a mesh file yourself.
- `load()` is not allowed. Nothing downloaded, no reference pictures, no scans, no web, no other files on this machine.
  Work from what you know of his face.
- Work alone: no subagents, and do not look at other entries.
- One entry per model. Look at your own renders (`sculta render --scene --view front|right|left|back|iso --size 1024
  --out x.png bust.sculta`) as a hard critic would, and keep correcting until you would sign it.

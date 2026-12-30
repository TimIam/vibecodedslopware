# Murmuration

15,000 starlings over a lake that turn into 40 moving shapes. Tim asked for a screensaver version of an earlier sketch: about 40 shapes, creatures that crash into the water and become fish, icons round the edge of the screen when the mouse moves, and a play button at the bottom centre. Tim loves the whale, so leave its look and dive alone.

- **`shapes.js`:** the 40 shapes. Each is a small moving skeleton: `draw(g, t)` lays tubes, curves, balls and sheets for second `t`, and the birds spread over them. Options are explained at the top of the file.
- **`flock.js`:** the birds, lake, sky, icons and controls. Timing is in `TUNE`; the running order of the show is `TOUR`, and the icons follow it.
- **Adding a shape:** add it to `SHAPES` and `TOUR`. The icon draws itself.

Traps:

- `draw` must lay the same number of parts every time, or birds jump to the wrong part.
- Don't flip a tube's side vector to "tidy" it: near-vertical tubes then swap sides every frame and the shape collapses.
- `dive` shapes face +x and follow the path table `PC`. `sea` shapes are made of fish, below the water level `W`.
- The first frame must not count page loading time, or the icons hide too early.

Check on localhost: `__mu.show('whale', 9)` turns the flock into a shape and runs 9 seconds; `__mu.run(s)` runs on; `__mu.state()` shows what it is doing. After a change, run the whole show with `step(1/30)` and check that every shape appears, that dives end with all birds wet, and that no position is NaN.

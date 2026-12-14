# Par for the Curse 2 — Full Swing

This is a standalone sequel. Version 1 lives at `/par-for-the-curse/`. Keep its game files, saves, multiplayer channels and published course data separate.

## Play locally

Run `node tools/dev.mjs` from the site root. Open [Full Swing](http://localhost:3131/par-for-the-curse-v2/) with a mouse and keyboard. The game loads Three.js and Rapier from a CDN. Progress stays in the current browser and origin.

- Right-click near the ball. Aim with the mouse or A and D. Hold Shift for fine aim.
- Hold the left button, draw left and sweep right through the ball. A short, slow sweep makes a tap. Lifting your hands can top the ball or miss. Release to reset.
- Choose driver, iron, wedge or putter with 2–5. The dotted arc shows a full shot with that club. Hold F to scout.
- Run with WASD and Shift. Space jumps. Press E beside the cart to drive it. Space brakes and left click honks.
- Sink the ball and drive through the glowing bay in either order. Cleared cups stay cleared after a fall, but the ball must climb back up. The cart stays where you left it.
- H shows the controls. Esc opens the menu. The back nine is available from the course selector.

## Development

The front nine is built in `js/ascent.js` and `js/ascent-road.js`. The local editor uses `?edit` and the V2-only `/__dev/pftc2-level` endpoint. Club physics and pose live in `js/golfer.js`, with mouse handling in `js/controls.js`.

Run these checks from this directory with the dev server running and Chrome installed. Pass the server port to the last command if you changed it.

```sh
npm install --prefix . --no-save --no-package-lock three@0.160.0 playwright-core
node --test tools/swing.test.mjs
node tools/check-driving.mjs
node tools/check-play.mjs
```

The Chrome check uses a disposable profile with public rooms blocked. It tests every green, both halfpipes, the widened fairway, a full downhill roll, a full first hole through the next tee, save isolation, and resuming the climb.

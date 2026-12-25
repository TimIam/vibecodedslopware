# Fell Swoop

A tree-chopping game with a weighted axe: a giant sequoia run, plus the original six-pine physics clearing.

- The giant sequoia run combines weighted swipe controls (`js/sweep.js`), a deformable trunk (`js/redwood.js`), a rigged faller (`js/stand.js`) and the Giantfall progression (`js/mill.js`).
- Drag back and forth, tap or hold Space.
- Press T to change view and E for camp.
- Both modes use the locally bundled Three.js and GLTFLoader.
- The original six-pine physics game is in `clearing.html` with drag, guided swings and optional mouse lock.
- `js/axe.js` is the axe: a rigid body the arms pull around a sphere centred on the chest with limited strength, plus the bite, stick and yank rules.
- `js/trees.js` stores the cut zone of each trunk as 2 cm slices of 40×40 wood bitmaps that the mesh, the V notch, the break test and the fall direction all read.
- `js/main.js` maps the mouse to the swing (pointer lock, full screen by default so a fast flick can't escape, dropping the odd huge jump some mice report; or the pointer position when the browser refuses it) and runs the player (every stroke direction bites from 0.82 to 1.13 m off the bark, `CHOP`, and walking in plants you at 0.97 m; `tools/swingbot.js` is the in-browser scorecard that measures it), the grip (X or the Grip setting swaps which hand is on top: the hands slide past each other with the axe weak for a moment, and the top hand's side gets the longer wind-up, the stronger forehand and the back foot), targeting (Tab locks onto the tree ahead and cycles round the clearing, a ring marks it, Q/E turn freely and let go), the cameras (first person, over either shoulder; T cycles them), settings (localStorage `fellswoop.settings.v1`) and HUD.
- `js/arms.js` draws the first-person arms.
- The third-person faller plants its feet with leg IK and shifts its weight over them (`plantFeet` in `js/faller.js`).
- `js/elbow.js` picks where each elbow goes so the arms wrap round the chest and stay out of your face instead of passing through you.
- Crowns are a dark cone core under drooping needle-spray cards.
- A felled crown lands on its branches, which snap and fold flat as the log settles (`updateSettle`), and the `crushable` crown shader sags tipped branches and squashes anything under the ground into a mat (`needleTexture`, `frondGeometry` in `js/world.js`, also instanced over the background forest).
- The third-person body is Timberline's faller, copied as `assets/faller.glb` and `js/faller.js` so the games change independently (`js/body.js` is the fallback).
- `js/audio.js` generates the sound and the lo-fi music.
- On localhost `window.__fs.run(n)` steps the game headless for tests.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

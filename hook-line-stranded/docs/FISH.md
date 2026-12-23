# Painting a fish

One species = one object in `js/fish/species/<location>.js`, `export default { id: spec, ... }`, keyed by the ids in
js/data/fish.js. The engine turns it into a hero (about 60k to 130k triangles, 3 draw calls, 2048x1024 skin) and a low version
(about 0.8k to 2.3k triangles, 1 draw call) from the same spec. `js/fish/species/castaway.js` has seven finished examples: copy
the nearest one and change it. `tools/fish-kit.js` uses every optional part once (`?id=kit_a`, `kit_b`, `kit_flat`).

```
node tools/fish-shoot.mjs --out docs/shots/fish-mangrove- tarpon snook:head redfish:side:"yaw=0.4&span=0.5"
```
Views: `sheet` (default: side, head, three-quarter, top, low), `side`, `head` (closed, open mouth, front), `thrash`,
`low`, `all` (id may be a location: `mangrove:all`), `portrait`, `school`. Any view takes `yaw pitch span at ex bg`.
One browser and one queue slot for the whole list, so shoot many at once.

## Units

Everything is in **body lengths (SL)**: snout tip `t = 0`, tail base (end of the flesh, before the tail fin) `t = 1`.
`y` is up in the same unit, 0 = snout level. This is how fish books give proportions: "depth 28 % of SL" means
top - bot = 0.28. The tail fin and any bill lie outside 0..1; the engine scales the whole to `length` afterwards.
Angles are degrees as seen from the side: **0 = straight back toward the tail, 90 = up, -90 = down**. Left profile,
nose to the left, exactly like a field-guide plate.

Work from the real animal: write down depth, head length, eye diameter, fin origins and ray counts first.

## The spec

| field | meaning |
|---|---|
| `seed` | any number |
| `profile` | `[[t, top, bot, halfWidth], ...]` 8 to 12 rows. Row 0 is the snout tip (top = bot, width 0). The nose rounds itself: for a pointed snout keep the rows near 0 small |
| `mid` | `[[t, y], ...]` where the body is widest; default halfway |
| `roundTop`, `roundBot` | cross-section exponent (number or `[[t, e]]`): 1 ellipse, below 1 boxy (0.8), above 1 pinched to a keel (1.2 to 1.5) |
| `displace(t, v, {side, y, gauss, smooth, top, bot, hw})` | extra bulge in SL: keels, humps, brow ridges, shark gill folds. `v` 0 back .. 0.5 side .. 1 belly. e.g. `0.006 * gauss(v - 0.5, 0.04) * smooth(0.85, 0.93, t)` is a caudal keel. Runs on the low model too |
| `gill` | `{ t, v:[v0,v1], vc, bulge, lift }` the gill opening: position at height `vc`, how far it curves, how proud the cover stands. The breathing flare follows the head's width at `t` by itself. `false` for sharks |
| `mouth` | below |
| `eye` | `{ t, y, r, iris:[inner, middle, rim], pupil 0..1, metal, bulge, face, socket, notch, slit, bar, shadeTop, lid, white, limbus, depth }`. `r` = radius. `white` is the skin round the eyeball in its socket (default near black: use a dark tone of the head colour or a pale fish gets a black ring), `limbus` the ring at the iris edge. `socket` (0.10) is the height of the rim, `pit` (0.92) the size of the black painted under the eyeball (smaller if black shows beside a flush eye), `depth` (0.34) how far the socket is cut in, both in eye radii: above 0.34 the eyeball sinks with it (0.6 deep-set), 0.1 leaves it flush (bonefish, adipose eyelid); `bulge` moves only the eyeball. `oneSide: 1` for a flatfish, and the second eye goes in `moreEyes: [{...}]` |
| `headLines` | `{ opercle, pre, sub, maxilla, nostril, cheek, pores }` strengths of the engine's bones (0 turns one off), `nostrilAt:[t,y]`, `preT`, `dark`, `gillColor`; `false` for none |
| `scale` | `{ kind, size, aspect, relief, glint, edge, edgeColor, rim, rimColor, pocket, spot, vary, quant, cheek, nape, taper, striae, streak }` below |
| `lateral` | `{ path:[[t,y],...], dark, relief }`, or `false` |
| `skin` | `{ rough, silverRough, irid, iridNm, wet, wetRough, wetNormal, normal, spec, speckle, speckColor, noise, hue, bump, wobble, lowRough }` |
| `reliefDepth` | how deep full black/white in `p.relief` is, SL (0.016) |
| `tailBase`, `tailBlend` | how far the flesh rounds over the tail fin (0.04); how much of the fin colour it takes there (follows the fin alpha, `false` for none) |
| `tailThin` | thickness left at the very end of the flesh, as a share of the profile's halfWidth (0.05). 0 welds the flanks into a hard rim; up to 0.85 for a thick stalk that carries on (sturgeon). Metal and wet film fade out over the last 7 % by themselves |
| `finSkin` | `{ rough 0.38, wet 0.5, metal 0, normal 0.8 }` surface of all fins: `rough: 0.55, wet: 0.2` for leathery fins that must not glint |
| `fins` | below |
| `extras` | below |
| `paint(p)`, `paintOver(p)`, `paintOther(p)` | pattern; after the head bones; and the other flank (-x) if it differs (flatfish blind side) |
| `swim` | `{ style, amp, k, head, start, pow, rate, bend, fin, finRate, flare, sag }`. `sag` (moray 0.26, oarfish 0.2): the lazy curve of a long limp fish held in the air; heroes only, fades out above speed 0.9. Styles: carangiform (most), subcarangiform (salmon, herring), thunniform (tuna, marlin, mako), anguilliform (eel, wolffish), ribbon (oarfish), balistiform and labriform (fins do the work: trigger, wrasse, mola; raise `fin`), ostraciiform |
| `roll` | `Math.PI / 2` for flatfish: they swim lying down, portraits stand them up |
| `rings`, `ringPow`, `centre`, `extent:[tFront,tBack]` | rarely needed |
| `build(api)` | last resort: push your own geometry into `api.skin / fins / bits` (`grid`, `tube`, `surf(t,y,side)`) |

### Scales
`kind`: `cycloid` (smooth), `ctenoid` (toothed edge: snapper, drum, bream), `ganoid` (gar lozenges), `plate`
(triggerfish), `denticle` (shark; size about 0.003), `none` (catfish, eel, tuna head, mola).
`size` is one scale's length: about `1 / scales along the lateral line` (tarpon 0.024, cod 0.007).
`relief` how raised, `glint` how differently each scale is tilted (the sparkle of silver fish: 0.8 to 1.2),
`vary` tone from scale to scale, `quant` how much the pattern steps per scale, `edge`+`edgeColor` dark rims,
`rim`+`rimColor` pale line inside it, `pocket` shading under the scale in front, `spot` a dot on every scale,
`streak` lines along the scale rows, `teeth` strength of the ctenoid comb (1; its teeth keep their real size, so big scales show more of them and scales under 0.006 none), `cheek` 0..1 scales on the head, `nape` t where they start on the back,
`taper` how much they shrink toward the tail, `striae` grooves on each scale (keep low: high looks like seashells).
Paint `p.scale` black where skin is naked.

### Mouth
`{ line:[[t,y],...], open, rest, jut, gap, lip:{h,w}, hinge, throat, dome, deep, inside:[c0,c1,c2], tongue, teeth, beak }`
`line` runs from the front to the corner. Terminal mouth: first point `[0, snout y]`. **Underslung mouth** (bonefish,
sturgeon, shark, redfish slightly): start at t > 0 with y = the belly line there, and the snout overhangs.
`open` radians at full gape, `rest` 0..1 how open it hangs, `jut` lower jaw past the upper, `gap` keeps the lips apart
so teeth show. The mouth closes itself with a dark gullet (`deep` how far behind the corner it starts, `inside` lip to throat): no plug needed. The floor is a trough with a tongue (`tongue` 0 = none, 1 = normal) and the palate a vault; `dome` is their least depth, and they never go deeper than the jaw. The first `inside` colour is the gums: keep it pink, near white looks like a slab. `beak:{color, root, reach, serrate}` parrotfish plates.
`teeth` one or a list: `{ jaw:'upper'|'lower', n, size | sizes:[[0..1, size]], width, inset, range:[a,b], shape:'incisor',
flat, lean, vary, color, row, seed }`; `inset` 1 = on the lip, lower = further in; `row` a second row further in.

### Fins
Any key; the kind is the key without its number (`dorsal1`, `dorsal2`, `anal`, `caudal`, `pectoral`, `pelvic`) or `kind`.
All fins share one idea: `rows: [[s, length, angle, curl?], ...]`, rays from the first (s = 0) to the last (s = 1). Rows without a curl take the fin's `curl`, or 0.
- on the back or belly: `base:[t0, t1]`, s = 0 at the front. `kind:'anal'` or `side:-1` puts it under.
- `caudal`: s = 0 is the top lobe. Forked = long at 0 and 1, short at 0.5. Lunate: angles 55 to 65, very short middle,
  `curl` minus on top, plus below. Rounded: longest at 0.5. `bulge` (0.03) bows the root backward, never past the end of the flesh. Sharks: long top lobe.
- paired (`at:[t, y]`, both sides made for you): `span` and `baseAngle` of the root line, `out` degrees away from the
  body (one number or `[first ray, last ray]`), `cup` extra outward bend toward the tip, `tuck`, `single`.
- a pointed (falcate) lobe needs its longest ray at s = 0, dropping fast; a peak at s = 0.05 gives a blunt top.
- `n` rays, `spines` how many of the first are hard, `spineR` makes real 3D spines (`spineColor`), `notch:[spiny, soft]`
  how deep the membrane is cut between rays (0..1; 0.95 leaves separate ribbons: lionfish, oarfish crest),
  `jag` uneven ray lengths, `fray`, `branch`, `segments`, `rayWidth`, `rayTone` (below 1 darker), `rayColor`, `relief`.
- `alpha:[membrane, ray]`, `thin` how much clearer toward the edge. Clear fins 0.25, solid fins 0.9. The engine
  overrides two cases (`finCells`, js/fish/fishBuild.js): a tail whose `alpha[0]` is above 0.7 is drawn fully solid,
  and paired fins with `alpha[0]` below 0.5 get +0.12.
- `color:[root, ..., tip]` (or `[0..1, colour]`), `edge:[colour, width]`, `blend` body colour running into the root,
  `paint(g, api)`: a 1000x1000 canvas, x = first to last ray, y = 1000 at the root, 0 at the tip; `api.across(q, width,
  colour, alpha, blur)`, `api.spots(n, radius, colour, alpha, q0, q1)`.
- `rip:[waves, size]` rest ripple, `flex`, `phase` movement, `res` atlas width (512; big sails 1024), `steps`, `lowCols`.
- finlets: `{ base:[t0,t1], count, each, shrink, rows, n }`; the under set can `share:'<key>'` the texture.
- `lobe:{ len, r, thick }` a scaled fleshy arm with the fan on its end (coelacanth).

### Extras
`{type:'barbel', at:[t,y], len, r, angle, curl, out, wave, skew, sink, sway, jaw:true (moves with the chin), single, color | skin:[t,v]}` (rooted inside the skin; `single` sits on the midline, `y: -1` = under the chin) ·
`{type:'bill', len, root, y, h, w, flat, droop, taper:[[0..1, k]], taperH}` (round for marlin, `h` tiny for swordfish) ·
`{type:'scutes', from, to, n, y: number|'top'|'lateral'|fn(t), size|sizes, high, wide, single, down, color}` ·
`{type:'tube', path:[[x,y,t],...], radii, color|skin:[t,v], single, flat, flex}`.

### paint(p)
Canvases `p.color p.silver p.scale p.relief p.gloss` are 2D contexts in units x 0..2000 (t), y 0..1000 (v).
Prefer the helpers: they take side-view `[t, y]` and keep true proportions.
`p.shade([[v, colour], ...])` or `p.shade([[t, stops], ...])` base gradient, back to belly (rows may have different numbers of stops); `{on:'silver'}` for metal ·
`p.patch(points, colour, {alpha, blur, on, comp, smooth})` · `p.ribbon(points, width | [w...], colour, {...rag})` ·
`p.spot(t, y, r, colour, {ry, rot, rag, blur})` · `p.scatter(n, {t:[a,b], v:[a,b], min}, (t, y, r) => ...)` ·
`p.mottle(n, size, colours, {alpha, t, v})` · `p.crease(points, width, depth -1..1, dark)` groove or ridge ·
`p.gillLine(offset)` · `p.path`, `p.put`, `p.xy(t,y)`, `p.top(t)`, `p.bot(t)`, `p.mix`, `p.r()`.
Greys on `silver`: black = matt pigment, white = mirror. `relief`: grey 50 % = flat, white raised, black sunk.

## What to watch for

1. **Keep the back dark and unsilvered** (`silver` below #404040 for v < 0.25) and paint it darker than you think. The
   sky lights it from above: a mid-tone back turns white. Silver belongs on the flank.
2. Do not paint highlights, shadows or scales. The bake and the light do it. Paint pigment only.
3. Marks should be irregular: `rag` 0.2 to 0.5, vary the spacing, blur 3 to 8. Every blurred `ribbon` or `patch` costs a pass over the canvas, so keep them under about a hundred, or put many marks in one path; small blurred `spot`s are cheap. Scales break up the edges for you.
4. Fins in life are held at rest: spiny dorsals up at 55 to 70 degrees, pectorals `out` 15 to 35.
5. `y` of eye, mouth and marks must lie inside the profile at that t.
6. Fins share one 2048x1024 atlas: about eight 512 cells; past that every cell shrinks. Share where you can.
7. Do not add new material flags: all heroes share one compiled shader, which is why landing a fish does not hitch.
8. Judge the silhouette first (squint at `low`), then the head, then colour. Compare with what you know of the real
   fish: which three things does an angler check to name it? Those must read at thumbnail size.

## Low version
Grows from the same spec. Coloured tubes, barbels and anything `build` pushes into `api.bits` are in it too (flat colours, at most 48),
so a `build` hook must cut its segments when `api.hi` is false: about 10 along, 3 or 4 around, and leave out what does not change the silhouette.

## Engine API
`createFish(id, {length, hi, castShadow, prio})` returns at once; the meshes arrive with `.ready` (the building is
done in a worker, js/fish/fishWorker.js), `.built` and `.info` are false / null until then. `?noworker` builds on the
page instead. `wantFish(id)` builds ahead of need. `.update(dt, {speed, turn, thrash, mouth, sag})` (`mouth` and `sag` 0..1 override), `.info.z(t)`,
`.info.mouth` ([y, z] at length 1, for the hook). `createSchool(id, n, {length})` one draw call, `.setAt(i, matrix)`
(matrix scale = metres), `.update(dt, {speed})`. `fishPortrait(ctx, id, {w, h})`. `prewarmFish(ctx)` compiles hero
shaders in the background: call it once after a location loads.

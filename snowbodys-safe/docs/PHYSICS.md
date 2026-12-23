# How the snowballs fly

Code: `js/shared/physics.js`. Checks: `node tools/physics-check.mjs` (`-v` prints the table below).
Every number is marked **M** measured by someone and read in the source, **D** derived here from measured numbers, or
**G** a game choice or an estimate of ours. Nobody seems to have published drag, density or strength for thrown snowballs, so
the ball is put together from snow mechanics, rough-sphere aerodynamics and throwing studies.

## The result

Full wind-up, still air at -8 °C, level throw from 1.62 m.

| | powder (q 0.2) | packed (q 0.5) | ice (q 1) |
|---|---|---|---|
| density (kg/m3) | 260 | 450 | 650 |
| true radius / mass | 4.3 cm / 87 g | 4.0 cm / 121 g | 3.8 cm / 149 g |
| leaves the hand at | 26.1 m/s | 25.5 m/s | 25.0 m/s |
| Reynolds number / Cd there (before the lump factor) | 178,000 / 0.35 | 162,000 / 0.34 | 151,000 / 0.23 |
| time to 20 m, speed left | 0.97 s, 17.0 m/s | 0.88 s, 20.8 m/s | 0.85 s, 23.0 m/s |
| longest throw (if it holds together) | 41 m | 50 m | 55 m |

The light ball leaves fastest and arrives last. That is not tuning, it falls out of the numbers.

## Gravity, step, exactness

- g = 9.81 m/s2, real. Heun's method at 60 steps a second: without air it equals the closed form to 1e-13 m, with air it is
  within 1 mm of a run at 480 steps a second after 1.5 s (**checked**).
- Every player's machine flies every ball, so `makeBall`, `stepBall` and `windAt` use only + - * / and `Math.sqrt` (plus exact integer
  helpers). A 400-ball run gives the same bits in Node with and without its optimiser, with no JIT at all, and in Firefox 161.

## Air

- Density: ideal gas, 101325 / (287.05 T). Viscosity: Sutherland's law. Both reproduce the standard atmosphere (1.225 kg/m3 and
  1.4607e-5 m2/s at 15 °C) [1]. The level's `tempC` sets them: 1.33 kg/m3 at -8 °C, 9% thicker than at 15 °C. **D**

## The ball

- **Density.** Fresh snow is 70 to 150 kg/m3 and "compacted snow" 370 to 560 kg/m3 [2] **M**. 260 for a quick scoop, 450 for a properly
  packed ball and 650 for one worked until it is icy are ours **G**; the middle one sits inside the measured range.
- **Size.** 7.6 to 8.6 cm across, one handful **G**. The ball is **drawn and collided 1.5 times larger than life** so that it can be seen
  and can hit something **G**. The air, the mass and the spin use the true size.
- **Strength.** The strongest natural snow of density rho breaks in tension at 10^-4.3 rho^3 (units of 100 Pa): Sommerfeld's envelope
  of centrifuge tests [3] **M**. At 450 kg/m3 that is 457 kPa; Mellor's compilation [4] shows about 100 to 430 kPa there.
- **Fresh bonds.** That snow had days or months to freeze together. Ice grains do bond in under a second, more strongly the harder they are
  pressed and the closer to melting [5] **M**, but we found no number for a ball a second old. So: 0.8 to 0.9% of the old-snow strength for powder,
  3% packed, 15% ice **G**. This gives 0.8, 14 and 206 kPa. The first half second of packing gathers snow and hardly strengthens it.

## Drag

- Read point by point off the rough-sphere figure in Munson, Young & Okiishi, reproduced in a Penn State lab handout [6] **M**: roughness
  1.25% of the diameter (1 mm grains on an 8 cm ball) for powder and packed, 0.5% for ice **G**, blended between.
- A full throw is **past the drag crisis**: roughness trips the boundary layer, the wake narrows and Cd falls from 0.5 to between 0.2 and 0.35.
  A packed ball keeps low drag down to about 10 m/s, then Cd jumps back to 0.5 and the ball seems to give up: watch the end of a lob.
  An ice ball is smoother, so its jump comes earlier, below about 19 m/s. The general trend is also in Achenbach's abstract [7]
  (we could read only the abstract).
- For comparison, a smooth sphere has Cd about 0.445 from Re 1,000 to 260,000 [8]. A perfectly polished ice ball would fly *worse*.
- Hand-made balls are not round: drag is multiplied by 1.45 (powder), 1.1 (packed), 1.0 (ice) **G**.

## Spin

- Lift coefficient 1.5 S for S < 0.1, else 0.09 + 0.6 S, with S = R omega / v: the fit of Sawicki, Hubbard & Stronge, confirmed by
  Nathan's own baseball measurements for S < 0.3 [9] **M**. Assuming it holds for snow is ours.
- An overarm throw gets 50 rad/s of backspin at 25 m/s, about 8 turns a second **G**. That carries 22% of a packed ball's weight at release.
- Spin decay: measured on golf balls and scaled by mass over radius squared, as Nathan does for baseballs [10] **D**. It takes some 30 s,
  so it hardly matters.

## Throwing

- Seven experienced handball players threw 0.2 to 0.8 kg balls of one size as hard as they could; the means fall from 24.1 to 18.2 m/s [11] **M**
  (read off figure 2B).
- Those seven means fit, within 0.25 m/s, a fixed 236 J shared between the ball and 0.607 kg of moving arm:
  v = sqrt(2 * 236 / (m + 0.607)) **D**. Our balls are lighter than any they threw, so this is an extrapolation. It is also a skilled
  thrower's arm: everybody here throws like a second-division handballer.
- Wind-up puts that energy in linearly, starting from 18% **G**: 10.8, 19.6 and 25.5 m/s for a packed ball at none, half and full.

## Coming apart

- The air pulls the ball flat with a pressure difference of about 1.5 times rho v^2 / 2, and spin pulls it outward with about
  0.35 rho_snow omega^2 R^2 **D** (order of magnitude; the exact factors are ours).
- When that beats the ball's strength, damage grows with the excess, and past a limit the ball bursts. Snow fails at its worst flaw, which makes
  strength a matter of chance [3], so the limit differs from ball to ball (from its seed, so everyone sees the same burst). Limits: **G**.
- Outcome (1,000 balls each, still air): the quickest powder ball (0.35 s of packing) thrown flat out always bursts, 2 to 7 m from the hand. It
  holds up to about 80% wind-up. At full strength, 0.40 s of packing bursts 93% of the time, 0.45 s 44%, 0.50 s 7%, and
  from 0.55 s it holds, as do packed and ice. A headwind in the storm counts too.
- Loose snow blows off in flight: 12% of the mass a second for powder at 25 m/s, 2% packed, 0.1% ice **G**.

## Wind

- The level gives the mean at 2 m. Height follows the logarithmic profile over snow, roughness length 5 mm **D**.
- Gusts are 16 m patches carried along by the wind, eddies are 4 m, and the direction veers by up to 14 degrees either way. The whiteout adds
  5 m/s of mean wind, 3.5 m/s of gust and wider veering. All **G**.
- On Maple Court's kind of crosswind a flat full throw drifts about 0.14 m, a high lob 2.4 m, the same lob in the storm 8 m.

## Impact (effects only, never the score)

- Stress of a plane-wave impact: rho v^2 / (1 - rho/rho_max), the mass and momentum balance with a limiting density that Mellor
  describes [4] **D**; rho_max = 700 **G**. A packed ball at 25 m/s gives about 0.8 MPa against a strength of 14 kPa: it always bursts.
  Snow blocks at 11 to 13 m/s averaged 150 to 200 kPa on a wall, with short peaks 2 to 5 times that [12] **M**: the same order.
- How much sticks and how many pieces fly are **G**. In wind-tunnel work on single snow grains, faster impacts also make more, smaller pieces [13].

## Sources we read

1. [International Standard Atmosphere](https://wikipedia.com/wiki/ISO_2533) and [Cambridge's atmosphere tables](https://www-mdp.eng.cam.ac.uk/web/library/enginfo/aerothermal_dvd_only/aero/atmos/atmos.html): search extracts only
2. [Review of compressed snow mechanics, J. Terramechanics 2022](https://vtechworks.lib.vt.edu/bitstream/10919/113811/1/Manuscript_Review%20of%20Compressed%20Snow%20Mechanics_final-1.pdf)
3. [Sommerfeld 1971, The relationship between density and tensile strength in snow](https://doi.org/10.3189/S002214300002205X)
4. [Mellor 1975, A review of basic snow mechanics](https://iahs.info/uploads/dms/iahs_114_0251.pdf): the passages on compression and strength, figures 13 and 17
5. [Szabo & Schneebeli 2006, Sub-second sintering of ice](https://meetings.copernicus.org/www.cosis.net/abstracts/EGU06/06327/EGU06-J-06327.pdf): conference abstract
6. [Penn State, drag of spheres, figure 2](https://www.me.psu.edu/cimbala/me325web_Spring_2012/Labs/Drag/intro.pdf)
7. [Achenbach 1974, Effects of surface roughness and tunnel blockage on the flow past spheres](https://doi.org/10.1017/S0022112074001285): abstract
8. [Morrison 2013, data correlations](https://pages.mtu.edu/~fmorriso/cm310/DataCorrelationsforExaminations2013.pdf)
9. [Nathan et al. 2006, The effect of spin on the flight of a baseball](https://arxiv.org/pdf/physics/0605041)
10. [Nathan, The spin decay of a baseball](https://baseball.physics.illinois.edu/spindown-rev1.pdf)
11. [van den Tillaar & Ettema 2004, A force-velocity relationship and coordination patterns in overarm throwing](https://jssm.org/volume03/iss4/cap/jssm-03-211.pdf)
12. [Lang & Brown, Snow-avalanche impact on structures](https://www.cambridge.org/core/product/35008F2AA945A0C839CF17AF4A7B7D82/core-reader), quoting Salm 1964: read through a summarising tool
13. [The Cryosphere 18, 3633 (2024), snow in a ring wind tunnel](https://tc.copernicus.org/articles/18/3633/2024/tc-18-3633-2024.pdf): searched, not read in full

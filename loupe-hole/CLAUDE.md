# Loupe Hole

A gemstone inspection simulator. Tim asked for 3D gems checked through a microscope for inclusions, by real gemological criteria: early lab-grown vs modern lab-grown vs natural diamond, natural vs laser-sintered ruby, and so on. No assets and no libraries: WebGL2, ES modules, two vendored fonts.

- `js/stones.js` is the only judge: every kind of stone (`KINDS`), its features, instrument readings, what counts as proof, and `score()`. Facts follow GIA's published material; check a new claim there before adding it.
- `js/shader.js` traces light through the facets and paints inclusions along the ray. Feature types are the `K==` branches; growth patterns are `pattern()`; lamps are `sky()`.
- `js/gem.js` is the same light path on the CPU, for clicking (`js/pick.js`) and for flying to a feature. Change optics in both places.
- Shifts, bench time and wording are in `js/game.js` (`DAYS`, `CLAIMS`, `LETTERS`).
- "Laser-sintered" ruby isn't a trade category. The game covers it as sintered polycrystalline ruby, next to flame fusion, which is what most lab rubies are.

Checks, both must pass:

    node loupe-hole/tools/check.mjs
    python3 loupe-hole/tools/play.py /tmp      # real page: clicks every clue on every stone

`tools/sheet.html` renders any stone under any lamp (`shot("rnat", {mode:"dark", at:"silk", mag:40})`). Hook on localhost: `window.__lh`.

Chrome on Windows turns the shader into Direct3D code. Loops with a number as their length and big functions called in several places are written out in full there: the page froze for 47 s. Loop lengths are uniforms (`N1`, `N3`, `N7`, `N9`), `inclusions()` is called in one place, and `createScope` waits without blocking. Time the first start on Windows (`--use-angle=d3d11`) after a shader change.

Traps: inclusion sizes are in girdle radii, about 3.2 mm. `C.a` above 1 on a fingerprint means a coarse flux veil. The scope stops drawing after 90 still frames, so call `scope.touch()` after changing anything.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

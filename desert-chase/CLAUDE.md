# Desert Chase

A generative screensaver: a coyote stalks a roadrunner and fails every single time.

- Edit `src/scene.js` and rebuild with `node tools/build-savers.mjs desert-chase`, never the built `.html`. `src/models.js` is exported from Blender by `desert-chase/tools/export_rt.py`.
- The coyote must never catch the bird: the bird cuts away if the coyote's nose gets within 0.6 m.
- The frame is only about 6.6 m wide at the action line, so start every gag near the centre and keep its tumble short.
- A shader that links can still crash Windows at the first draw. After any shader change run `tools/test/hlsl.mjs` with `tools/test/fxc.py`, which compile the real HLSL.
- Avoid calling a bool-returning function and dropping its result inside a loop, and avoid indexed local arrays: both break the Windows compiler.
- `tools/test/episodes.mjs` captures each gag; `tools/test/monitors.mjs` drives the every-monitor flow.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

# bear-run-app

Bear Run as an Android app (Capacitor 8, not deployed).

- `npm run apk` stages `bear-run/` into `www/` with three.js bundled and the nav bar removed (the page gets `body.native`), syncs and builds `android/app/build/outputs/apk/debug/app-debug.apk`.
- Full screen, screen kept on, plays offline.
- Icon and splash are rendered from the game's bear by `scripts/make_icon.py`.
- See its README.
- The build offered on the game's start card is `bear-run-android/BearRun.apk`: copy a new `app-debug.apk` over it to update the download (it sits outside `bear-run/` so `tools/versions.mjs` does not keep a copy per version).

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

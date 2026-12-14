# Bear Run: the Android app

The app is the web game in `../bear-run` inside Capacitor 8. Nothing is rewritten: `scripts/stage.mjs`
copies the game into `www/`, swaps the three.js CDN import for a bundled copy (so it plays with no
connection) and takes the site's nav bar off. The page is marked `body.native`, which makes the game the
whole screen and keeps the HUD and touch controls clear of the camera cutout.

`android/.../MainActivity.java` hides the status and navigation bars, draws out to the short edges and
keeps the screen on. The launcher icon and splash screens are the game's own bear, rendered by
`scripts/make_icon.py` (Blender's Python: `pip install bpy pillow`).

## Build

Needs Node, a JDK 21 and the Android SDK (platform 36). Android Studio brings both; on its own, set
`ANDROID_HOME` or put `sdk.dir=...` in `android/local.properties`.

```
npm install
npm run apk          # stage, sync, build -> android/app/build/outputs/apk/debug/app-debug.apk
```

`npm run android` opens the project in Android Studio instead. After changing the game, `npm run apk`
again: staging always starts from the current `../bear-run`.

The debug APK is signed with the debug key of the machine that built it. A phone will not install a
build over one signed on another machine: uninstall first (best scores are kept in the app's storage
and go with it), or sign releases with one keystore of your own.

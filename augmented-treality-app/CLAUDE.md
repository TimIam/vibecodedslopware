# augmented-treality-app

Augmented Treality as native iPhone and Android apps (Capacitor 8, not deployed).

- `npm run stage` copies `augmented-treality/` into `www/` with three.js vendored from node_modules and the nav bar removed. iOS: `ios/App/App/ARViewerPlugin.swift` opens the USDZ in AR Quick Look locked to real size, registered by `MainViewController.swift`; build on a Mac with `npm run ios`.
- Android: `ARViewerPlugin.java` saves the GLB and opens `ArViewerActivity.kt`, an ARCore view on SceneView 2.3.0 (tap the floor to place, turn, move); `npm run apk` builds `android/app/build/outputs/apk/debug/app-debug.apk` here.
- See its README.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

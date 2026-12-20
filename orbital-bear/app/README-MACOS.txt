ORBITAL BEAR v1.1.0 — MAC QUICK START
===================================
Seven avatars, including Amanita and Signal. No application installer.

1. Install the current Node.js LTS (22 or newer) from https://nodejs.org/en/download
   and use Google Chrome. This package's local server was tested on an Apple
   Silicon Mac mini. The launch scripts are architecture-independent; Intel
   Mac, physical webcam, and OBS operation were not tested for this release.
2. Extract the entire ZIP using Finder. Open the OrbitalBear folder and
   double-click start.command. Keep its Terminal window open. Chrome opens
   when the server is ready. You can also open http://localhost:4848/ in Chrome.
   To stop Orbital Bear, press Control-C in that Terminal.
3. Pick an avatar, click Start camera, and allow localhost to use the camera.
   Look straight ahead, then choose Set neutral pose or Recenter. Start mic is
   optional. The tracking model downloads the first time you use it.
4. In OBS, add Sources → + → Browser. Enter http://localhost:4848/overlay
   and a square size such as 1080 × 1080. The overlay is transparent and
   follows the avatar selected in the studio. Leave the studio tab open.

CAMERA NOT WORKING? TWO QUICK CHECKS
• In Chrome, click the site controls next to localhost in the address bar.
  Allow Camera for this site, reload, and click Start camera again.
• If Chrome is blocked by macOS, use the optional Open Camera Settings.command
  shortcut, or go to System Settings → Privacy & Security → Camera. Enable the
  browser you are using, then quit and reopen it if macOS asks. An app normally
  appears in the list only after it requests access, so try Start camera once.
  The shortcut opens settings; it does not enable access.

If macOS displays a security warning, don't disable system protection. Open
the web demo at https://vibecodedslopware.com/orbital-bear/ instead.
If OBS is blank, first confirm the studio works locally and then refresh the
Browser Source. Webcam and microphone inputs stay on your computer.

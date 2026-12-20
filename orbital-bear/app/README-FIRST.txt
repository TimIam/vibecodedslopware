ORBITAL BEAR — WINDOWS QUICK START

1. Install Node.js LTS from https://nodejs.org/ if Node.js isn't installed yet.
2. Extract the entire ZIP. Open the OrbitalBear folder and run start.cmd.
   If Chrome opens before the local server is ready, wait a moment and refresh
   http://localhost:4848/.
3. Pick an avatar in the studio. Choose Start camera and allow browser access.
   Look straight ahead and use Set neutral pose or Recenter. Start mic is
   optional if you want the mouth to react to your voice. First-time camera
   setup needs internet access for the tracking model.
4. In OBS, add Sources > + > Browser. Use http://localhost:4848/overlay
   with a square canvas, for example 1080 x 1080. The background is
   transparent, and the same source follows your selected avatar.
5. Keep the studio tab and launcher open while streaming. They can be behind
   your game. If minimizing makes tracking choppy, leave the studio behind it.

If the avatar doesn't move, check the studio camera permission and device,
then recenter. If OBS is blank, confirm the studio works locally, then
refresh the Browser Source. Webcam and mic inputs stay on your computer.

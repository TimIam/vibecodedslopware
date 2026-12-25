// Face and body tracking, off the page's main thread. Chrome slows timers and video in a window
// that sits behind a game; a worker fed straight from the camera track keeps its full rate.
let face = null, pose = null, poseOn = true, slow = 0, count = 0, busy = false, stopReading = null, lastTs = 0;

async function init({ base, body }) {
  const mp = await import(base + 'vision_bundle.mjs');
  // A module worker cannot use importScripts, which is how the bundle would load this file itself.
  const { default: factory } = await import(base + 'vision_wasm_module_internal.js');
  const files = { wasmLoaderPath: '', wasmBinaryPath: base + 'vision_wasm_module_internal.wasm' };
  const make = async (Task, model, options) => {
    self.ModuleFactory = factory;
    try { return await Task.createFromOptions(files, { baseOptions: { modelAssetPath: base + model, delegate: 'GPU' }, runningMode: 'VIDEO', ...options }); }
    catch { self.ModuleFactory = factory; return Task.createFromOptions(files, { baseOptions: { modelAssetPath: base + model, delegate: 'CPU' }, runningMode: 'VIDEO', ...options }); }
  };
  face ||= await make(mp.FaceLandmarker, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  postMessage({ type: 'stage', stage: 'face' });
  if (body) pose ||= await make(mp.PoseLandmarker, 'pose_landmarker_full.task', { numPoses: 1 });
}

function detect(image) {
  const started = performance.now(), ts = Math.max(started, lastTs + 1); lastTs = ts;
  const out = { type: 'result', t: performance.timeOrigin + started, face: null };
  const f = face.detectForVideo(image, ts);
  const m = f.facialTransformationMatrixes?.[0]?.data, b = f.faceBlendshapes?.[0]?.categories;
  if (m && b) out.face = { matrix: Array.from(m), shapes: Object.fromEntries(b.map((c) => [c.categoryName, c.score])) };
  // body every other frame, less often if this computer is struggling
  if (pose && poseOn && count++ % (slow > 26 ? 4 : 2) === 0) {
    const p = pose.detectForVideo(image, ts).worldLandmarks?.[0];
    out.pose = p ? p.map((l) => [l.x, l.y, l.z, l.visibility ?? 0]) : null;
  }
  out.ms = performance.now() - started; slow += (out.ms - slow) * 0.05;
  postMessage(out);
}

async function read(stream) {
  const reader = stream.getReader(); let on = true;
  stopReading = () => { on = false; reader.cancel().catch(() => {}); };
  try {
    while (on) {
      const { value, done } = await reader.read();
      if (done) break;
      try { if (on) detect(value); } finally { value.close(); }
    }
  } catch (err) { if (on) postMessage({ type: 'error', message: String(err?.message || err) }); }
  if (on) postMessage({ type: 'ended' });
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') { await init(data); postMessage({ type: 'ready' }); }
    else if (data.type === 'stream') { stopReading?.(); read(data.stream); }
    else if (data.type === 'body') { if (poseOn && !data.on) postMessage({ type: 'result', keep: true, pose: null }); poseOn = data.on; }
    else if (data.type === 'stop') { stopReading?.(); stopReading = null; }
    else if (data.type === 'frame') { // browsers without MediaStreamTrackProcessor
      if (busy || !face) { data.frame.close(); return; }
      busy = true; try { detect(data.frame); } finally { data.frame.close(); busy = false; }
    }
  } catch (err) { postMessage({ type: 'error', message: String(err?.message || err), during: data.type }); }
};

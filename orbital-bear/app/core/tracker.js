// Camera in, tracking results out. The heavy work is in tracker-worker.js.
const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;

export function explain(err, what = 'camera') {
  const cap = what[0].toUpperCase() + what.slice(1);
  switch (err?.name) {
    case 'NotAllowedError': return `${cap} is blocked. Click the icon beside the address bar, allow the ${what}, then try again.`;
    case 'NotFoundError': case 'OverconstrainedError': return `No ${what} found. Plug one in or pick another, then try again.`;
    case 'NotReadableError': case 'AbortError': return `The ${what} is busy. Close other apps using it (OBS, Discord, Zoom), then try again.`;
    default: return `${cap} problem: ${err?.message || err}`;
  }
}

export function createTracker({ onResult, onStage, onLost }) {
  let worker = null, ready = null, stream = null, run = 0, pump = null;
  function boot(body) {
    if (worker && ready) return ready;
    worker = new Worker(new URL('./tracker-worker.js', import.meta.url), { type: 'module' });
    ready = new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.type === 'result') { if (stream) onResult(data); }
        else if (data.type === 'ready') resolve();
        else if (data.type === 'stage') onStage?.(data.stage);
        else if (data.type === 'error') { const e = new Error(data.message); if (data.during === 'init') reject(e); else if (stream) onLost?.(e); }
        else if (data.type === 'ended' && stream) onLost?.(new Error('the camera stopped'));
      };
      worker.onerror = (e) => reject(new Error(e.message || 'the tracker could not start'));
    });
    ready.catch(() => { worker?.terminate(); worker = null; ready = null; });
    worker.postMessage({ type: 'init', base: BASE, body });
    return ready;
  }
  function stop() {
    run++; clearInterval(pump); pump = null;
    worker?.postMessage({ type: 'stop' });
    stream?.getTracks().forEach((t) => t.stop()); stream = null;
  }
  async function start(deviceId, video) {
    stop(); const mine = run;
    const ask = (id) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : {}), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('this browser does not allow camera access here. Use Chrome on http://localhost');
    let got;
    try { got = await ask(deviceId); }
    catch (err) { if (deviceId && err.name === 'OverconstrainedError') got = await ask(''); else throw err; } // the saved camera is gone
    if (mine !== run) { got.getTracks().forEach((t) => t.stop()); return false; }
    const track = got.getVideoTracks()[0];
    try { await boot(true); } catch (err) { got.getTracks().forEach((t) => t.stop()); throw err; }
    if (mine !== run) { got.getTracks().forEach((t) => t.stop()); return false; }
    stream = got; body(wantBody);
    track.addEventListener('ended', () => { if (stream === got) onLost?.(new Error('the camera was unplugged')); });
    if (video) { video.srcObject = got; video.play().catch(() => {}); }
    if ('MediaStreamTrackProcessor' in self) {
      const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 });
      worker.postMessage({ type: 'stream', stream: readable }, [readable]);
    } else {
      const own = document.createElement('video'); own.muted = true; own.playsInline = true; own.srcObject = got; await own.play();
      let last = -1;
      pump = setInterval(async () => {
        if (own.readyState < 2 || own.currentTime === last) return; last = own.currentTime;
        try { const frame = await createImageBitmap(own); worker?.postMessage({ type: 'frame', frame }, [frame]); } catch {}
      }, 33);
    }
    return true;
  }
  let wantBody = true;
  const body = (on) => { wantBody = on; worker?.postMessage({ type: 'body', on }); }; // skip the body work when nothing on screen would use it
  return { start, stop, body, get running() { return !!stream; }, get label() { return stream?.getVideoTracks()[0]?.label || ''; } };
}

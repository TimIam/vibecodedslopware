// Frame clock for the studio's camera overlay. Browsers slow timers on a hidden tab to about one
// a second, and a streamer's studio tab is usually hidden behind the screen they share; a worker's
// timer keeps its pace. postMessage(ms) starts ticking every ms milliseconds, postMessage(0) stops.
let timer = null;
onmessage = (e) => {
  clearInterval(timer);
  timer = e.data > 0 ? setInterval(() => postMessage(0), e.data) : null;
};

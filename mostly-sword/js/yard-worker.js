import { measureTake, yardSample } from './yard.js';

self.onmessage = ({ data: { clip, armor, selected, myArmor, drill } }) => {
  // Store a bounded take once so dragging the timeline never runs physics on the UI thread.
  for (const weapon of [selected, (selected + 1) % 3, (selected + 2) % 3]) {
    const frames = [];
    const measurements = measureTake(
      clip,
      weapon,
      armor,
      (world) => {
        frames.push({ state: structuredClone(world), sample: yardSample(world) });
      },
      myArmor,
      drill
    );
    self.postMessage({ weapon, frames, ...measurements });
  }
};
self.postMessage({ ready: true });

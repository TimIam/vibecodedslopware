// One scan per third of race time. Position is measured along the storm's
// direction in chart pixels. The leading edge meets the circuit at lap w.lap.
export function scanWeather(track, lap, time) {
  const tick = Math.floor(time * 3);
  const rain = track.weather.filter((w) => w.wet);
  const clouds = rain.map((start) => {
    const dry = track.weather.find((w) => w.lap > start.lap && !w.wet);
    return { front: (lap - start.lap) * 70, back: dry ? (lap - dry.lap) * 70 : -Infinity };
  });
  const cover = Math.max(0, ...clouds.map((c) => Math.min(1, 1 + c.front / 115, 1 - c.back / 90)));
  return { tick, lap, clouds, cover };
}

// Light, air and water character of every location. Owner: sky. Read through ctx.sky.preset.
//
// For the water artist: deepColor / shallowColor are linear THREE.Color; waveScale = swell height multiplier (metres of
// amplitude is yours to decide, ~1 = calm inshore), choppiness 0..1, clarity = metres of water you can see through,
// foam 0..1, night 0..1. fogColor is the mean horizon colour and is overwritten from the real sky when the location
// loads, so read it in water.setLocation() or later (world.js calls sky.setLocation first). Per-direction horizon
// colour: `#include <fog_*>` chunks already do it, or call the GLSL in ctx.sky.fogGLSL / ctx.sky.horizonColor(dir).
//
// Angles in degrees. Azimuth 0 = +Z (straight out past the dock), + turns toward +X (screen LEFT when facing +Z).
import * as THREE from 'three';
const c = hex => new THREE.Color(hex);

export const PRESETS = {
  // Trade-wind noon: saturated zenith, bright milky horizon, crisp fair-weather cumulus, a few mare's tails.
  castaway: {
    id: 'castaway', night: 0,
    deepColor: c(0x05486b), shallowColor: c(0x3fd0c4), waveScale: 1.0, choppiness: 0.45, clarity: 14, foam: 0.6,
    fogColor: c(0xa9cfe6), fogDensity: 0.00042,
    exposure: 1.0,
    sun: { el: 50, az: 205, intensity: 3.9, warm: [1, 0.95, 0.86], disc: 1 },
    air: { mie: 0.75, mieG: 0.78, rayleigh: 1.0, ozone: 1.0, lum: 0.42, tint: [0.97, 1.0, 1.03], sat: 1.12 },
    clouds: { cover: 0.57, density: 1.0, base: 1150, thick: 2000, type: 0.85, scale: 1.0, detail: 1.25, seed: 3.1, wind: [7, 3], haze: 34, light: 1.3, ambient: 1.0, horizonBuild: 0.22 },
    cirrus: { cover: 0.34, density: 0.42, scale: 1.0, stretch: 3.2, height: 8500, ripple: 0.15 },
    env: 0.8, ground: [0.15, 0.19, 0.17],
  },
  // Golden hour in wet air: amber haze pooled between the trees, soft mackerel sky.
  mangrove: {
    id: 'mangrove', night: 0.06,
    deepColor: c(0x1a1c0c), shallowColor: c(0x6b5a24), waveScale: 0.25, choppiness: 0.1, clarity: 1.6, foam: 0.15,
    fogColor: c(0xd9a868), fogDensity: 0.0016, mist: { density: 0.0045, height: 5 },
    exposure: 1.0,
    sun: { el: 9, az: 30, intensity: 3.7, warm: [1, 0.66, 0.34], disc: 0.9 },
    air: { mie: 2.4, mieG: 0.74, rayleigh: 1.0, ozone: 0.9, lum: 0.36, tint: [1.2, 0.93, 0.74], sat: 1.15, max: 1.5, top: [0.98, 0.97, 1.0] },
    clouds: { cover: 0.56, density: 0.6, base: 2400, thick: 700, type: 0.25, scale: 0.55, detail: 1.2, seed: 11.7, wind: [4, -2], haze: 26, light: 1.5, ambient: 0.7, horizonBuild: 0.1, sheet: 0.9, color: [1, 0.74, 0.45] },
    cirrus: { cover: 0.55, density: 0.6, scale: 1.3, stretch: 1.6, height: 6500, ripple: 0.8 },
    env: 0.8, ground: [0.09, 0.07, 0.035],
  },
  // Clear, cold, early: a low pale sun, long lens clouds over the peaks, the last of the aurora in the dark half.
  frostfang: {
    id: 'frostfang', night: 0.12,
    deepColor: c(0x03090f), shallowColor: c(0x1d4a55), waveScale: 0.45, choppiness: 0.25, clarity: 6, foam: 0.3,
    fogColor: c(0xb7c6d8), fogDensity: 0.00065, mist: { density: 0.0022, height: 7 },
    exposure: 1.0,
    sun: { el: 10.5, az: -82, intensity: 3.6, warm: [1, 0.85, 0.72], disc: 1 },
    air: { mie: 0.55, mieG: 0.8, rayleigh: 0.95, ozone: 1.5, lum: 0.3, tint: [0.98, 0.97, 1.06], sat: 1.05, top: [0.86, 1.0, 1.1] },
    clouds: { cover: 0.4, density: 0.7, base: 2100, thick: 650, type: 0.12, scale: 1.5, detail: 0.5, seed: 23.3, wind: [9, 0], haze: 40, light: 1.1, ambient: 1.0, horizonBuild: 0.12, stretch: 2.6, sheet: 0.35 },
    cirrus: { cover: 0.5, density: 0.5, scale: 0.9, stretch: 4.5, height: 9000, ripple: 0.25 },
    aurora: { strength: 0.32, az: 140 }, stars: 0.3,
    env: 1.0, ground: [0.05, 0.07, 0.09],
  },
  // Blue hour sliding into night: ember line on the horizon, first stars, a big moon laying a path on the harbour.
  lantern: {
    id: 'lantern', night: 0.85,
    deepColor: c(0x030a1c), shallowColor: c(0x12384c), waveScale: 0.35, choppiness: 0.2, clarity: 4, foam: 0.2,
    fogColor: c(0x2c3a5e), fogDensity: 0.0009, mist: { density: 0.0012, height: 8 },
    exposure: 1.0,
    sun: { el: -5.4, az: 24, intensity: 0, warm: [1, 0.5, 0.3], disc: 0 },
    moon: { el: 23, az: -30, intensity: 0.85, color: [0.62, 0.75, 1.0], size: 1.15, glow: 1 },
    air: { mie: 0.6, mieG: 0.75, rayleigh: 1.0, ozone: 1.2, lum: 0.062, tint: [0.60, 0.84, 1.12], sat: 0.88, top: [0.42, 0.90, 1.15], knee: 0.16, max: 0.36 },
    clouds: { cover: 0.55, density: 0.55, base: 2600, thick: 620, type: 0.15, scale: 1.1, detail: 1.0, seed: 41.9, wind: [5, 2], haze: 30, light: 1.0, ambient: 0.8, horizonBuild: 0.1, stretch: 2.2, glow: [0.42, 0.17, 0.17], sheet: 0.8 },
    cirrus: { cover: 0.5, density: 0.45, scale: 1.0, stretch: 3.4, height: 8500, ripple: 0.3 },
    stars: 1, milky: 0.6,
    env: 1.2, ground: [0.012, 0.018, 0.035],
  },
  // The sun going down red through volcanic haze under a burning cloud deck.
  ember: {
    id: 'ember', night: 0.22,
    deepColor: c(0x0a1626), shallowColor: c(0x2a6a6c), waveScale: 0.9, choppiness: 0.5, clarity: 8, foam: 0.55,
    fogColor: c(0xc0573a), fogDensity: 0.00085, mist: { density: 0.0008, height: 14 },
    exposure: 1.0,
    sun: { el: 2.8, az: -16, intensity: 3.2, warm: [1, 0.42, 0.17], disc: 1 },
    air: { mie: 3.2, mieG: 0.76, rayleigh: 1.15, ozone: 1.3, lum: 0.25, tint: [1.32, 0.76, 0.66], sat: 1.15, max: 1.3, top: [0.95, 0.78, 0.95] },
    clouds: { cover: 0.66, density: 0.9, base: 2300, thick: 1100, type: 0.35, scale: 0.8, detail: 1.1, seed: 57.2, wind: [6, 4], haze: 38, light: 1.7, ambient: 0.75, horizonBuild: 0.1, stretch: 1.5, sheet: 0.9 },
    cirrus: { cover: 0.55, density: 0.55, scale: 1.1, stretch: 2.6, height: 8000, ripple: 0.4 },
    stars: 0.05,
    env: 1.25, ground: [0.05, 0.035, 0.035],
  },
  // Big weather: thunderheads standing on the horizon, shafts of light, hard blue between.
  open: {
    id: 'open', night: 0,
    deepColor: c(0x03283f), shallowColor: c(0x1f8a92), waveScale: 2.2, choppiness: 0.7, clarity: 18, foam: 0.75,
    fogColor: c(0xa8bccb), fogDensity: 0.00042,
    exposure: 1.0,
    sun: { el: 27, az: 38, intensity: 3.8, warm: [1, 0.90, 0.75], disc: 1 },
    air: { mie: 1.0, mieG: 0.78, rayleigh: 1.0, ozone: 1.1, lum: 0.42, tint: [0.98, 1.0, 1.02], sat: 1.08 },
    clouds: { cover: 0.55, density: 1.15, base: 1000, thick: 4200, type: 0.95, scale: 1.5, detail: 1.2, seed: 71.4, wind: [9, 5], haze: 46, light: 1.35, ambient: 0.95, horizonBuild: 0.2, rays: 1, clear: 0.5 },
    cirrus: { cover: 0.34, density: 0.38, scale: 1.0, stretch: 3.0, height: 9500, ripple: 0.2 },
    env: 0.8, ground: [0.03, 0.08, 0.12],
  },
};
export const presetFor = id => PRESETS[id] || PRESETS.castaway;

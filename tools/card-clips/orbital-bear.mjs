// The studio's own stage, filling the frame. There is no webcam here, so head, arms and mouth come through the app's `pose` hook
// (the one its tests use); reactions, looks and avatar changes are the app's real keys and buttons.
export default {
  viewport: [800, 450],
  poster: 2.2,
  css: `header,aside,.cover,.bar,.note{display:none!important}.view,#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;border-radius:0!important;margin:0!important}`,
  path: "/orbital-bear/app/",
  async setup(page) {
    await page.waitForFunction(() => window.__studio?.stage.id, null, { timeout: 30000 });
    await page.evaluate(() => dispatchEvent(new Event("resize")));
    await page.waitForTimeout(1500);
  },
  async play(page, clip) {
    let t0 = 0;
    const act = async (s, extra = {}) => {
      await clip.run(s, (f, t) => page.evaluate(([t, x]) => {
        const talk = Math.max(0, Math.sin(t * 11) * 0.55 + Math.sin(t * 17.3) * 0.35);
        const up = Math.min(1, Math.max(0, x.wave ? 1 : 0)), w = Math.sin(t * 9) * 0.45;
        window.__studio.pose({ live: 1, yaw: Math.sin(t * 1.7) * 0.5, pitch: Math.sin(t * 2.3) * 0.13, roll: Math.sin(t * 1.3) * 0.16, tYaw: Math.sin(t * 1.7) * 0.15, x: Math.sin(t * 1.7) * 0.1, y: Math.sin(t * 3.1) * 0.04, mouth: talk, gazeX: Math.sin(t * 1.7) * 0.5, blinkL: t % 2.4 < 0.12 ? 1 : 0, blinkR: t % 2.4 < 0.12 ? 1 : 0,
          limbs: up ? { RightArm: [0.55, -0.75, 0.2], RightForeArm: [0.35 + w, 0.9, 0.3], LeftArm: [-0.45, -0.85, 0.1], LeftForeArm: [-0.2, -0.95, 0.2] } : null });
      }, [t0 + t, extra]));
      t0 += s;
    };
    await act(1.6, { wave: 1 });
    await page.keyboard.press("1");
    await act(1.4, { wave: 1 });
    for (const [name, key] of [["Toon Bear", "3"], ["Layered Cub", "2"], ["Signal", "1"], ["Paper Bear", "5"]]) {
      await page.evaluate((n) => [...document.querySelectorAll("#models button")].find((b) => b.textContent.includes(n)).click(), name);
      await page.waitForTimeout(500);
      await clip.skip(0.4);
      await page.keyboard.press(key);
      await act(1.5, {});
    }
  },
};

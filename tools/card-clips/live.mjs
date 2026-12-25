// Slop TV's real watch page playing a real two-monitor stream from its real studio page, both in this browser.
// Stood in for, because the server is not contacted: /api/stream (below, in memory, one channel called "Demo channel",
// no chat and no other viewers) and the screen picker, which hands over two canvases: this site's own clip of
// The Endgame is Me, and that game's own source code scrolling by.
import crypto from "node:crypto";

const HANDLE = "demo_channel", NAME = "Demo channel";
const channel = { handle: HANDLE, display_name: NAME, bio: "", approved: true, banned: false };
let live = null;
const signals = new Map(), watching = new Set();
const answers = {
  config: () => ({ mode: "dev", users: [{ token: "demo", label: NAME }], relay: false, open: false, terms: "demo" }),
  me: () => ({ channel, key: null, live: null, terms: true, moderator: false }),
  live: () => ({ live: [] }),
  channel: () => ({ channel, live: live && { ...live, viewers: watching.size } }),
  chat: () => ({ messages: [], gone: [], live: !!live }),
  signal: (q) => ({ answer: signals.get(q.get("id"))?.answer ?? null }),
  "go-live": (b) => {
    const monitors = b.monitors.map((m, i) => ({ id: i + 1, label: m.label })), id = crypto.randomUUID();
    live = { id, title: b.title, mode: b.mode, monitors, audio: b.audio, transport: "p2p", cap: 8, started_at: new Date().toISOString() };
    return { live_id: id, handle: HANDLE, transport: "p2p", monitors, cap: 8 };
  },
  beat: () => { const waiting = [...signals].filter(([, s]) => !s.sent).map(([id, s]) => { s.sent = true; return { id, offer: s.offer }; }); return { viewers: watching.size, signals: waiting }; },
  watch: (b) => { const id = crypto.randomUUID(); signals.set(id, { offer: b.offer }); return { signal_id: id }; },
  answer: (b) => { signals.get(b.signal_id).answer = b.answer; return { ok: true }; },
  ping: (b) => { watching.add(b.viewer); return { live: true }; },
  end: () => { live = null; return { ok: true }; },
};

async function standIn(page) {
  // The two pages talk straight to each other inside this browser: no STUN or TURN server is asked.
  await page.addInitScript(() => { const Real = RTCPeerConnection; window.RTCPeerConnection = class extends Real { constructor(c) { super({ ...c, iceServers: [], iceTransportPolicy: "all" }); } }; });
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/stream") return route.fulfill({ json: {} });
    const b = route.request().method() === "POST" ? route.request().postDataJSON() : null, fn = answers[b ? b.action : url.searchParams.get("view")];
    return fn ? route.fulfill({ json: fn(b ?? url.searchParams) }) : route.fulfill({ status: 404, json: { error: "not in the stand-in" } });
  });
}

// Runs in the studio page: what the screen picker returns, first the game, then its code.
function screens() {
  let n = 0;
  const make = (draw) => { const c = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 }), g = c.getContext("2d"); setInterval(() => draw(g), 33); return c.captureStream(30); };
  navigator.mediaDevices.getDisplayMedia = async () => {
    if (n++ === 0) {
      const v = Object.assign(document.createElement("video"), { src: "/cards/the-endgame-is-me.mp4", muted: true, loop: true });
      await v.play();
      return make((g) => { g.imageSmoothingEnabled = false; g.drawImage(v, 0, 0, 1280, 720); });
    }
    const lines = (await (await fetch("/the-endgame-is-me/js/world.js")).text()).split("\n"), t0 = performance.now();
    return make((g) => {
      const y = (performance.now() - t0) / 1000 * 70, first = Math.floor(y / 38);
      g.fillStyle = "#15171a"; g.fillRect(0, 0, 1280, 720); g.font = "28px Consolas, monospace";
      for (let i = 0; i < 21; i++) {
        const k = first + i, s = lines[k % lines.length], yy = i * 38 - y % 38 + 20;
        g.fillStyle = "#59606a"; g.fillText(String(k % lines.length + 1).padStart(4), 14, yy);
        let x = 100;
        for (const p of s.split(/(\/\/.*$|'[^']*'|\b(?:const|let|function|return|if|else|for|of|export|import|from|new|class)\b|\b\d[\d.]*\b)/)) {
          if (!p) continue;
          g.fillStyle = p.startsWith("//") ? "#7f8a84" : p[0] === "'" ? "#d8b45a" : /^\d/.test(p) ? "#e07a52" : /^(const|let|function|return|if|else|for|of|export|import|from|new|class)$/.test(p) ? "#8fc46a" : "#ece8df";
          g.fillText(p, x, yy); x += g.measureText(p).width;
        }
      }
    });
  };
}

export default {
  viewport: [800, 450], clock: "real", crf: 28, poster: 7.5, path: "/live/legal/terms/",
  async setup(page, clip) {
    const studio = await page.context().newPage();
    await standIn(studio); await standIn(page);
    await studio.addInitScript(screens);
    await studio.goto(`${clip.origin}/live/studio/`);
    await studio.click("#dev-list button");
    await studio.click("#mode-multi");
    await studio.getByLabel("Name of monitor 1").fill("Game");
    await studio.getByLabel("Name of monitor 2").fill("Code");
    for (const i of [0, 1]) { await studio.locator(".mon").nth(i).locator("button").first().click(); await studio.waitForTimeout(500); }
    await studio.fill("#title", "Demo stream: The Endgame is Me");
    await studio.click("#go");
    await studio.locator("#end").waitFor({ timeout: 15000 });
    await page.bringToFront();
    await page.goto(`${clip.origin}/live/watch/?c=${HANDLE}`);
    // The player, its buttons and the title in one picture; the (empty) chat is below the fold.
    await page.addStyleTag({ content: `.site-topbar,#report-box,#chat,.legal,#bio{display:none!important}::-webkit-scrollbar{display:none}
      html,body{padding-top:0!important;margin-top:0!important}main{padding:6px 10px 0!important}.watch{display:block!important}.stage{height:350px!important;width:100%;aspect-ratio:auto!important}
      .controls{margin-top:6px!important}.row{flex-wrap:nowrap!important}#below{margin-top:4px}#title{font-size:17px!important;margin:0!important;white-space:nowrap}#below p{margin:0}#below .grow{display:flex;gap:16px;align-items:center}` });
    await page.locator("#curtain").waitFor({ state: "hidden", timeout: 40000 });
    await page.waitForFunction(() => [...document.querySelectorAll("#stage video")].every((v) => v.videoWidth), null, { timeout: 20000 });
    await page.waitForTimeout(6000);   // let the picture sharpen
  },
  async play(page, clip) {
    await clip.run(1.7); await page.locator("#switcher button").nth(1).click();
    await clip.run(1.6); await page.click("#lay-all");
    await clip.run(1.9); await page.locator("#switcher button").nth(0).click(); await page.click("#lay-pip");
    await clip.run(3.6);
  },
};

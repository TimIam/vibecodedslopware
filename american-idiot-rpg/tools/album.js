// Dev tool: plays the whole game headless. Chapters are walked by the field bot, every stage by
// its own auto(), and the ending and credits run themselves.
// Open /american-idiot-rpg/?seq=0, then in the console: await import('/american-idiot-rpg/tools/album.js'); await __albumRun()
// Progress and per-stage [win, score, rank] land in window.__album.
window.__albumRun = async function (opts = {}) {
  const ai = window.__air;
  const log = window.__album = { steps: [], errors: [], done: false, t0: performance.now() };
  addEventListener('error', e => log.errors.push(String(e.message)));
  ai.manual(true);
  ai.bot = true;
  let guard = 0, last = '', since = 0;
  while (guard++ < 400000) {
    const name = ai.scene(), sc = ai.cur();
    if (name !== last) { log.steps.push({ name, at: +ai.G.t.toFixed(1), lv: ai.data.party && ai.data.party.lv }); last = name; since = 0; if (opts.shots) await ai.save('album-' + log.steps.length + '-' + name.replace(':', '-')); }
    since++;
    try {
      if (name === 'credits' && sc) { ai.step(30); if (ai.scene() !== 'credits') { log.done = true; break; } continue; }
      if (name === 'title') { log.done = true; break; }
      if (name.startsWith('stage:')) {
        const ph = sc.phase;
        if (ph === 'card') { ai.step(30); ai.tap('a'); }
        else if (ph === 'result') {
          const r = sc.inst.result, cur = log.steps[log.steps.length - 1];
          (cur.results = cur.results || []).push([r.win, r.score]);
          ai.step(40); ai.tap('a'); ai.step(20);
        } else ai.step(20);
      } else ai.step(20);
    } catch (e) { log.errors.push(name + ': ' + e.message); break; }
    if (since > 6000) { log.errors.push('stuck in ' + name); break; }
    if (guard % 40 === 0) await new Promise(r => setTimeout(r, 0));
  }
  ai.bot = false;
  log.ms = Math.round(performance.now() - log.t0);
  log.party = ai.data.party; log.rank = ai.data.rank;
  return log;
};

// Dev tool: plays the whole album headless, cinemas advanced with A and every chamber by its bot.
// Open /36-chambers/?seq=0, then in the console: await import('/36-chambers/tools/album.js'); await __albumRun()
// Progress and per-chamber [win, score] land in window.__album.
window.__albumRun = async function ({ maxFails = 3 } = {}) {
  const log = window.__album = { steps: [], errors: [], done: false, t0: performance.now() };
  addEventListener('error', e => log.errors.push(String(e.message)));
  __wu.manual(true);
  let guard = 0, last = '', since = 0, fails = 0;
  while (guard++ < 400000) {
    const name = __wu.scene(), sc = __wu.cur();
    if (name !== last) { log.steps.push({ name, at: +__wu.G.t.toFixed(1) }); last = name; since = 0; fails = 0; }
    since++;
    try {
      if (name === 'credits') { log.done = true; break; }
      if (name.startsWith('cine:') || name === 'boot') { __wu.tap('a', 1); __wu.step(8); }
      else if (name.startsWith('stage:')) {
        const ph = sc.phase;
        __wu.bot = ph === 'play';
        if (ph === 'card') { __wu.step(30); __wu.tap('a'); }
        else if (ph === 'clear' || ph === 'end') {
          const r = sc.inst.result, cur = log.steps[log.steps.length - 1];
          if (cur.seen !== sc.inst) { cur.seen = sc.inst; (cur.results = cur.results || []).push([sc.round, r.win, r.score]); if (!r.win) fails++; }
          __wu.step(30);
        } else if (ph === 'result') {
          if (fails > maxFails) { log.errors.push('bot keeps failing ' + name); break; }
          __wu.bot = false; __wu.tap('a'); __wu.step(40);
        } else __wu.step(30);
      } else { __wu.step(30); }
    } catch (e) { log.errors.push(name + ': ' + e.message); break; }
    if (since > 40000) { log.errors.push('stuck in ' + name); break; }
    if (guard % 50 === 0) await new Promise(r => setTimeout(r, 0));
  }
  __wu.bot = false;
  log.ms = Math.round(performance.now() - log.t0);
  return log;
};

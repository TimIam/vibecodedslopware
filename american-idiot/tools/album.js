// Dev tool: plays the whole album headless, cinemas advanced with A and every stage by its bot.
// Open /american-idiot/?seq=0, then in the console: await import('/american-idiot/tools/album.js'); await __albumRun()
// (or run node american-idiot/tools/album.mjs, which does exactly that in headless Chrome).
// Progress and per-stage [win, score] land in window.__album.
window.__albumRun = async function () {
  const log = window.__album = { steps: [], errors: [], done: false, t0: performance.now() };
  addEventListener('error', e => log.errors.push(String(e.message)));
  __ai.manual(true);
  let guard = 0, last = '', since = 0;
  while (guard++ < 200000) {
    const name = __ai.scene(), sc = __ai.cur();
    if (name !== last) { log.steps.push({ name, at: +__ai.G.t.toFixed(1) }); last = name; since = 0; }
    since++;
    try {
      if (name === 'credits') { log.done = true; break; }
      if (name.startsWith('cine:') || name === 'boot') { __ai.tap('a', 1); __ai.step(8); }
      else if (name.startsWith('stage:')) {
        const ph = sc.phase;
        __ai.bot = ph === 'play';
        if (ph === 'card') { __ai.step(30); __ai.tap('a'); }
        else if (ph === 'result') {
          const r = sc.inst.result;
          const cur = log.steps[log.steps.length - 1];
          (cur.results = cur.results || []).push([r.win, r.score]);
          __ai.bot = false; __ai.tap('a'); __ai.step(40);
        } else __ai.step(30);
      } else { __ai.step(30); }
    } catch (e) { log.errors.push(name + ': ' + e.message); break; }
    if (since > 20000) { log.errors.push('stuck in ' + name); break; }
    if (guard % 50 === 0) await new Promise(r => setTimeout(r, 0));
  }
  log.ms = Math.round(performance.now() - log.t0);
  return log;
};

// Loads gem.wasm (the rules, stones, instruments and marking, shared with the Unreal game) and wraps its strings.
const text = new TextDecoder();
export async function loadRules(source) {
  const env = {}; for (const k of ['sin', 'cos', 'tan', 'asin', 'acos', 'exp', 'log', 'atan2', 'pow']) env[k] = Math[k];
  const bytes = source || await fetch(new URL('./gem.wasm', import.meta.url)).then(r => { if (!r.ok) throw new Error('gem.wasm ' + r.status); return r.arrayBuffer(); });
  const x = (await WebAssembly.instantiate(bytes, { env })).instance.exports; x.__wasm_call_ctors();
  const str = p => { const m = new Uint8Array(x.memory.buffer); let e = p; while (m[e]) e++; return text.decode(m.subarray(p, e)); };
  const g = {};
  for (const [k, f] of Object.entries(x)) if (typeof f === 'function') g[k] = f;
  for (const k of ['nameAt', 'nameWhole', 'read', 'hint', 'dial']) g[k] = (...a) => str(x[k](...a));
  for (const k of ['statics', 'state', 'submit', 'pick', 'windows', 'edges', 'facts', 'making']) g[k] = (...a) => JSON.parse(str(x[k](...a)));
  // the call may grow the memory, so it comes before the view of it
  g.scene = () => { const at = x.scene(); return new Float32Array(x.memory.buffer, at, x.sceneTexels() * 4); };
  return g;
}

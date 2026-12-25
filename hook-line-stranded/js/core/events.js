export function createEvents() {
  const map = new Map();
  return {
    on(name, fn) { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(fn); return () => map.get(name).delete(fn); },
    off(name, fn) { map.get(name)?.delete(fn); },
    emit(name, data = {}) { for (const fn of [...(map.get(name) || [])]) { try { fn(data); } catch (e) { console.error(`event ${name}`, e); } } },
  };
}

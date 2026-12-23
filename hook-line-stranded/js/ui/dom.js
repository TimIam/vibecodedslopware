// Tiny DOM helper and the icon set.
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (typeof props === 'string') e.className = props;
  else for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids); return e;
}
function add(e, kids) { for (const k of kids) { if (Array.isArray(k)) add(e, k); else if (k !== undefined && k !== null && k !== false) e.append(k); } }

const P = {
  rod: '<path d="M3 21 21 3"/><path d="M21 3c1.5 4-1 7-1 11"/><path d="M20 14v2.5a1.6 1.6 0 0 1-3.2 0"/><circle cx="9.2" cy="17" r="2"/>',
  reel: '<circle cx="11" cy="13" r="7"/><circle cx="11" cy="13" r="2.6"/><path d="M11 13 18 6h3"/><path d="M11 6v2.4M4 13h2.4M11 17.6V20M15.6 13H18"/>',
  bait: '<path d="M8 3v11a4.5 4.5 0 0 0 9 0v-2.6l-2.8 2.4"/><circle cx="8" cy="3.4" r="1.4"/>',
  boat: '<path d="M2.5 15h19l-2.6 5H5.6z"/><path d="M11 3v10M11 4l7 7.5h-7M9 6l-4.5 5.5H9"/>',
  fish: '<path d="M2 12c3.2-5 9.500-6 14-1.200L21.500 7v10L16 13.200C11.500 18 5.200 17 2 12z"/><circle cx="6.800" cy="11" r=".7" fill="currentColor"/>',
  cooler: '<path d="M4 10h16v9.500H4zM3 6h18v4H3zM8.500 6V3.500h7V6"/><path d="M10 13.500h4"/>',
  food: '<path d="M3 11h18c0 5-3.600 8.500-9 8.500S3 16 3 11z"/><path d="M8 8c-1.500-1.500 1-2.500 0-4.500M12.500 8c-1.500-1.500 1-2.500 0-4.500M17 8c-1.500-1.500 1-2.500 0-4.500"/>',
  check: '<path d="m4 12.500 5.200 5L20 6.500"/>',
  lock: '<path d="M5 11h14v9H5zM8 11V7.500a4 4 0 0 1 8 0V11"/>',
  book: '<path d="M12 6c-2.500-2-6-2-9-1.500V19c3-.5 6.500-.5 9 1.500 2.500-2 6-2 9-1.500V4.500C18 4 14.500 4 12 6zM12 6v14.500"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  wood: '<path d="M3 8h18v3.500H3zM3 14h14v3.500H3zM7 9.700h5M6 15.700h4"/>', metal: '<path d="m4 16 3-8h10l3 8zM4 16v2h16v-2"/>',
  cloth: '<path d="M5 4c4 2 10-2 14 0v14c-4-2-10 2-14 0zM5 9c4 2 10-2 14 0"/>', plastic: '<path d="M10 3h4v3l2.500 3v12h-9V9L10 6zM7.500 13h9"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.500c0 3 1.500 4.500 4 4.500M17 6h3.500c0 3-1.500 4.500-4 4.500M12 14v4M8 20.500h8"/>',
  left: '<path d="M15 4 6 12l9 8"/>', right: '<path d="m9 4 9 8-9 8"/>', close: '<path d="m5 5 14 14M19 5 5 19"/>',
};
export const icon = (name, cls = '') => h('span', { class: 'ico ' + cls, 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${P[name] || ''}</svg>` });
export const key = k => h('kbd', '', k);
export const isTouch = () => matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');

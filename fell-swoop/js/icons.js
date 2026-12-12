const shapes = {
  camera: 'M2 12Q12 -3 22 12Q12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  back: 'M20 12H4m7-7-7 7 7 7',
  saved: 'M6 18a5 5 0 0 1-1-9.9A7 7 0 0 1 18.4 8 5 5 0 1 1 19 18M8 14l3 3 5-6',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
  quiet: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  settings:
    'M9.5 4l.8-2h3.4l.8 2 2 .9 2-.8 2.4 2.4-.8 2 .9 2 2 .8v2.4l-2 .8-.9 2 .8 2-2.4 2.4-2-.8-2 .9-.8 2h-3.4l-.8-2-2-.9-2 .8-2.4-2.4.8-2-.9-2-2-.8v-2.4l2-.8.9-2-.8-2L5.5 4l2 .9zM16 12.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  coffee: 'M3 8h14v8q0 4-4 4H7q-4 0-4-4ZM17 9h2a3 3 0 0 1 0 6h-2M6 2v2m4-2v2m4-2v2',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 2v8M5 10h14M9 6v.5',
  tree: 'M12 2l-5 7h2l-4 5h3l-5 5h18l-5-5h3l-4-5h2zM12 19v3',
  view: 'M2 18 10 5l5 8 2-4 6 10H2ZM6 12l4 1 3-3M17 4a1.8 1.8 0 1 0 .01 0',
  axe: 'M3 19 16 3l3 2.5-13 16zM10 5l4.4-.2M17 8l5 6a13 13 0 0 1-8.5 4l-.5-6M6 19l1-1',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  up: 'M5 18l7-6 7 6M5 11l7-6 7 6',
  check: 'M4 12l5 5L20 6',
  x: 'M5 5l14 14M19 5 5 19',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 12h4m14 0h4M12 1v4m0 14v4',
  crew: 'M2 20q0-6 7-6t7 6M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7m1 4q5 0 5 5',
  power: 'M14 2 4 14h7l-1 8 10-13h-7z',
  speed: 'M3 18a10 10 0 1 1 18 0M12 14l5-6M4 13h2m1-5 1 1m4-4v2m6 6h2',
  layers: 'M2 7l10 5 10-5-10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
};
export const icon = (name) =>
  '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  shapes[name] +
  '"/></svg></i>';
for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon);

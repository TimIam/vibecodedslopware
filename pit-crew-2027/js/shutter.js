// One roller door design for the factory, trackside bays and 2D pit view.
export function shutter(g, x, y, width, height, stripe) {
  g.save();
  g.translate(x, y);
  g.scale(width / 320, height / 192);
  const box = (color, ...args) => { g.fillStyle = color; g.fillRect(...args); };
  const steel = g.createLinearGradient(0, 0, 320, 45);
  for (const [at, color] of [[0,'#353d54'],[.1,'#68758a'],[.39,'#9aaabd'],[.74,'#748396'],[1,'#414961']])
    steel.addColorStop(at, color);
  box('#111b2c', 0, 0, 320, 192);
  box(steel, 5, 3, 310, 182);
  for (let i = 5; i < 180; i += 15) {
    box('#d8e9fb88', 6, i, 308, 2);
    box('#19274699', 6, i + 12, 308, 3);
  }
  box('#18223999', 5, 3, 310, 21);
  box('#18223955', 5, 24, 310, 13);
  box(stripe, 5, 50, 310, 11);
  box('#172138', 5, 106, 310, 24);
  box('#586575', 6, 109, 308, 12);
  box('#d6deeb', 6, 109, 308, 3);
  for (const end of [13, 278]) {
    box('#131d2a', end, 99, 29, 32);
    box('#9aa7ba', end + 4, 105, 6, 6);
    box('#9aa7ba', end + 19, 119, 6, 6);
  }
  g.restore();
}

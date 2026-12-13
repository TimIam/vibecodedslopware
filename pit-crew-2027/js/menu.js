// Late-nineties console front end. The menu and the pit controls use the same
// logical 512 x 288 coordinates even on a high density display.
import { scenery } from './minigames/holiday.js';
const summer = [
  ['river', 'Cast into the rings. Strike on green.', 'SPACE OR CLICK   /   CAST'],
  ['arcade', 'Bring home a prize for the crew.', 'A / D   MOVE      SPACE   DROP      ESC   EXPLORE'],
  ['snooker', 'Play a frame or order at the bar.', 'T   TABLE      B   BAR      ARROWS   SPIN      HOLD SPACE   SHOOT'],
  ['jetski', 'Follow the wake through the bay.', 'W   THROTTLE      A / D   STEER      S   BRAKE'],
  ['hike', 'Walk the ridge to Lochview Point.', 'WASD   WALK      SPACE   FOLLOW      C   CAMERA      J   JOURNAL'],
];
export function menu(g, items, selection, mouse, ui, season, caption, t, vacation = false, progress = 0) {
  const grad = (y, h, ...cols) => {
    const f = g.createLinearGradient(0, y, 0, y + h);
    cols.forEach((c, i) => f.addColorStop(i / (cols.length - 1), c));
    return f;
  };
  const box = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const type = (s, x, y, size, color, bold = 900, ital = true, stretch = 1) => {
    g.save();
    g.translate(x, y);
    g.scale(stretch, 1);
    g.font = (ital ? 'italic ' : '') + bold + ' ' + size + 'px Arial, sans-serif';
    g.fillStyle = color;
    g.fillText(s, 0, 0);
    g.restore();
  };
  const panel = (x, y, w, h, c) => {
    g.beginPath();
    g.moveTo(x + 5, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w - 5, y + h);
    g.lineTo(x, y + h);
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  const hover = items.findIndex(
    (_, i) => mouse.x >= 22 && mouse.x < 160 && mouse.y >= 99 + i * 23 && mouse.y < 119 + i * 23,
  );
  const ix = hover >= 0 ? hover : selection;
  const trip = vacation && summer[ix];
  if (trip) {
    const im = scenery(trip[0]);
    if (im.naturalWidth) g.drawImage(im, 0, 0, 512, 288);
    box(0, 151, 512, 130, grad(151, 130, '#01031300', '#0208239c', '#04081c'));
    type('0' + (ix + 1) + '   /   05      SUMMER SHUTDOWN', 225, 192, 7.4, '#ffda41');
    type(items[ix][0], 224, 220, 27, '#ffffff', 1000, true, 0.94);
    type(trip[1], 226, 235, 9.4, '#e1efff', 700, false);
    type(trip[2], 226, 252, 7.7, '#ffd453');
  }
  const shade = g.createLinearGradient(0, 0, 285, 0);
  shade.addColorStop(0, '#010415f7');
  shade.addColorStop(0.43, '#000d39cb');
  shade.addColorStop(1, '#01092000');
  box(0, 0, 512, 288, shade);
  box(0, 0, 512, 12, grad(0, 12, '#020615', '#122049', '#070818'));
  box(0, 12, 512, 1, '#9cabd7');
  for (let i = 0; i < 12; i++) {
    g.save();
    g.transform(1, 0, -0.35, 1, 0, 0);
    box(
      8 + i * 5.3,
      2,
      4,
      8,
      i < progress ? ['#ff3516', '#ff9112', '#fbda24', '#3cde78'][Math.floor(i / 3)] : '#617195',
    );
    g.restore();
  }
  type('VCS   /   MOTORSPORT', 79, 9, 7, '#dee9ff');
  type(vacation ? 'FREE PLAY' : 'MAIN MENU', 445, 9, 7, '#f1f6ff');
  g.save();
  g.translate(25, 29);
  g.transform(1, -0.047, -0.145, 1, 0, 0);
  for (let i = 0; i < 5; i++) panel(-6 - i * 2, 11 + i * 4, 176 + i * 6, 2.5, '#2056d4');
  g.font = 'italic 1000 38px Arial';
  g.lineWidth = 3.6;
  g.strokeStyle = '#040928';
  g.strokeText('PIT CREW', 0, 35);
  g.lineWidth = 1.18;
  g.strokeStyle = '#cdddfb';
  g.strokeText('PIT CREW', 0, 34);
  g.fillStyle = grad(7, 28, '#ffffff', '#aab9df', '#ffffff', '#58678c', '#f7fcff');
  g.fillText('PIT CREW', 0, 34);
  panel(2, 38, 170, 4, '#eb120d');
  panel(0, 43, 127, 1.2, '#ffae07');
  type("'27", 142, 53, 22, '#010516');
  type("'27", 141, 52, 22, '#ffbc18');
  type('P I T   S T O P   R A C I N G', 7, 53, 7, '#e2ecff');
  g.restore();
  const over = hover;
  items.forEach(([label, fn], i) => {
    g.save();
    if (label === 'SUMMER SHUTDOWN') g.globalAlpha = Math.min(1, (t - 5) / 1.2);
    const y = 99 + i * 23,
      hot = i === selection,
      lit = hot || i === over;
    panel(23, y + 2, 136, 20, '#00051bc4');
    panel(22, y, 136, 20, grad(y, 20, lit ? '#fffbd7' : '#b6d9ff', lit ? '#ffa000' : '#3a659e', '#040c29'));
    panel(
      23,
      y + 1,
      134,
      18,
      grad(
        y + 1,
        18,
        ...(lit
          ? ['#fff4a7', '#ffbf00', '#fa8100', '#ffbd08']
          : ['#4273c9', '#163990', '#0b2262', '#1a3584']),
      ),
    );
    panel(28, y + 2, 15, 16, lit ? '#6f2209' : '#030e35');
    type('0' + (i + 1), 31, y + 12.5, 7, lit ? '#ffdc4b' : '#86b6ff');
    type(label, 48, y + 14, 10.7, lit ? '#110b12' : '#ffffff', 900, true, label.length > 13 ? 0.76 : 0.89);
    if (hot) type('▶', 12 + Math.sin(t * 6) * 1.4, y + 14, 11, '#ffd71d', 900, false);
    g.restore();
    ui.push({ x: 22, y, w: 138, h: 21, fn });
  });
  if (season || caption)
    type(season ? 'SHORT  6 RACES     LONG  12 RACES' : caption, 24, 249, 7.2, '#ffdb50');
  box(0, 253, 512, 35, grad(253, 35, '#03092000', '#020719cc', '#03071b'));
  box(0, 266, 512, 0.75, '#879be1');
  box(0, 267, 512, 21, '#030a24e8');
  type('▲ ▼', 16, 280, 8.4, '#ffc829', 900, false);
  type('SELECT', 38, 280, 7.3, '#f3f6ff', 700, false);
  type('ENTER', 83, 280, 7.4, '#ffcc19', 900, false);
  type('CONFIRM', 118, 280, 7.4, '#f3f6ff', 700, false);
  type('VIBE CODED SLOPWARE', 369, 280, 7.4, '#b2c8ff');
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 6; i++) if ((i + j) % 2 === 0) box(480 + i * 4, 271 + 4 * j, 4, 4, '#f0f4ff');
}

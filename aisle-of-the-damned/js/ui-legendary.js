// Original miniature illustrations for the First Market collection.
// One shared paint server and one symbol per relic. Even a full inventory
// only adds a <use> for each copy. Coordinates are on a 100-unit square.
import { LEGENDARIES } from './story.js';
import { SIEGE_GEAR } from './siege/art/gear/index.js';

const paint = {
  gold: ['#fffad2','#ffda70','#dc8524','#783115','#ffb334'],
  rim: ['#fffdcd','#f7b333','#9f4411','#ffcf64'],
  brass: ['#854110','#ffcf56','#fff3ac','#e79226','#772c11','#e68f28'],
  steel: ['#f9ffff','#99cbf1','#587baf','#26366a','#97cbea'],
  edge: ['#a6dffa','#fff','#aecfe9','#ffffff','#789aba'],
  ink: ['#565275','#26263f','#100d24','#312039'],
  hide: ['#f7914a','#aa4521','#67201b','#34111c'],
  velvet: ['#ffb57e','#ff3347','#a40034','#480827','#e3234b'],
  jade: ['#e0ffbc','#44e5a1','#058678','#102752'],
  azure: ['#f4ffff','#50ecff','#2074ec','#19247e'],
  violet: ['#ffdefe','#c785ff','#7431df','#34115f'],
  page: ['#fffecf','#fed783','#c17a33','#ffe899'],
};
const skies = {
  ruby: ['#ff9562','#b61841','#490c30','#120818'],
  ember: ['#ffbf53','#e84e15','#6f1020','#1b0713'],
  ocean: ['#71f6ff','#137ec8','#133875','#070d2c'],
  orchid: ['#f5aeff','#b243da','#46218e','#110829'],
  mint: ['#c3ff92','#00c8a0','#066359','#021a28'],
  sun: ['#fffcbc','#f5ab32','#a34118','#270d20'],
};
const ink = '#140c1f';
const fill = c => c.startsWith('#') || c === 'none' ? c : 'url(#relic-' + c + ')';
const group = (transform, body) => '<g transform="' + transform + '">' + body + '</g>';
const path = (d, c, w = 1.8, stroke = ink) => '<path d="' + d + '" fill="' + fill(c) + '" stroke="' + fill(stroke) + '" stroke-width="' + w + '"/>';
const line = (d, c = '#fff1a6', w = 1.5) => path(d, 'none', w, c);
const face = (d,c) => path(d,c,0);
const oval = (x,y,w,h,c,s=1.7) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + w + '" ry="' + h + '" fill="' + fill(c) + '" stroke="' + ink + '" stroke-width="' + s + '"/>';
const repeat = (n, draw) => Array.from({length:n},(_,i) => draw(i)).join('');
const mirror = body => body + group('translate(100 0) scale(-1 1)',body);
const star = (x,y,k=1) => group('translate('+x+' '+y+') scale('+k+')', face('M0 -11 Q1 -1 8 0 Q1 1 0 11 Q-1 1 -8 0 Q-1 -1 0 -11','#fffee2'));
const gem = (x,y,c,r=10) => group('translate('+x+' '+y+') scale('+r/10+')',
  path('M0-13 10 0 0 13 -10 0Z','rim') + path('M0-10 7 0 0 10 -7 0Z',c,1.2)
  + face('M0-9 -6 0 0-2 5 0Z','#fff') + face('M0-2 0 9 -6 0Z','#fff6'));
const handle = (y,end) =>
  path('M45 '+y+' H55 V'+end+' H45Z','hide',2.2) +
  repeat(Math.floor((end-y)/6), i => group('translate(0 '+(y+6*i)+')',
    line('M46 5 54 1','#31122e',2.8)+line('M46 4 54 0','#f5994d',1))) +
  group('translate(0 '+end+')',path('M43 -2 H57 L58 3 50 8 42 3Z','gold')+line('M44 0H55'));
const crown = path('M30 0 35 -10 44 -3 50 -15 56 -3 65 -10 70 0 64 6 H36Z','gold');

const art = {
  // A shield with the gate posts set into the rim.
  leg_velvet_rope: ['ruby', () =>
    path('M50 8 Q64 20 83 19 L80 48 Q76 76 50 91 Q24 76 20 48 L17 19 Q36 20 50 8Z','rim',3) +
    path('M50 16 Q64 25 76 25 Q76 64 50 82 Q24 64 24 25 Q36 25 50 16Z','velvet') +
    face('M50 18 V79 Q26 61 26 27Z','#ffb96144') +
    mirror(line('M30 31 Q41 30 48 25 M34 55 Q39 67 48 72','#ffb144',1.9)) +
    group('translate(0 39) scale(1 .78)',crown) + gem(50,39,'velvet',6) +
    mirror(path('M16 36 H24 L26 65 32 69 V74 H8 V69 L14 65Z','brass',2.2) +
      oval(20,30,9,9,'gold',2.4) + line('M16 27 19 25 M18 44 V63') +
      path('M12 37H28V43H12Z','gold')) +
    line('M23 42 Q50 73 77 42',ink,13) + line('M23 42 Q50 73 77 42','#8a052a',9) +
    line('M23 40 Q50 70 77 40','#ff3650',5) + line('M24 38 Q50 68 76 38','#ffaf83',1.7) +
    star(17,24,.8) + star(75,72,.6)],

  leg_final_cut: ['ember', () => group('translate(1 5) scale(.90) rotate(38 50 50)',
    handle(47,92) +
    path('M42 13 54 4 79 10 Q77 28 87 48 Q75 60 56 55 L51 48 44 53 37 44Z','ink',3) +
    path('M46 15 55 9 77 12 Q76 26 85 47 L74 52 Q61 40 46 39Z','steel',1.9) +
    face('M67 11 77 12 Q76 28 85 47 L77 51 Q67 37 67 11Z','edge') +
    face('M48 17 54 11 66 12 48 33Z','#fff6') +
    line('M49 35 Q64 36 74 47','#171c3b',2.4) +
    path('M40 6 49 10 46 39 54 46 50 55 38 47Z','brass',2) +
    oval(58,19,4.7,4.7,'ink') + line('M56 22 Q61 24 62 19') +
    path('M35 50 47 52 61 48 66 54 53 59 H42 L35 56Z','gold') +
    gem(49,53,'velvet',7) +
    face('M73 29 79 26 79 32 81 39 76 36 74 41Z','#be0e2e') +
    star(76,14,1.1))],

  leg_override_key: ['ocean', () => group('rotate(42 50 50)',
    path('M44 33 H56 V93 H44 L42 89 V83 H23 V74 H30 V78 H35 V72 H25 V65 H43Z','brass',2.8) +
    line('M47 49V89 M28 67H42 M26 76V79') +
    mirror(path('M40 23 Q27 22 22 15 Q18 32 33 37 L30 41 46 39Z','gold') +
      line('M24 25 36 32','#974b11',2)) +
    path('M50 1 61 10 70 13 68 25 72 35 59 42 50 49 40 42 28 35 32 25 30 13 39 10Z','gold',2.6) +
    oval(50,25,15,16,'ink') + gem(50,25,'azure',12) +
    path('M40 48 H60 L57 56 H43Z','gold') + line('M43 50H56') +
    star(60,14,.85) + star(37,72,.6))],

  leg_five_finger_discount: ['orchid', () =>
    face('M8 88 Q10 32 82 10 Q20 50 27 84Z','#ffc3fd77') +
    group('rotate(43 50 50)',
      handle(62,91) +
      path('M45 64 C22 34 54 27 50 -6 Q81 28 57 64Z','edge',2.5) +
      face('M51 0 C70 28 43 32 49 62 Q32 39 48 25Z','violet') +
      face('M52 0 Q72 28 53 59 Q75 34 52 0','#7f59d5') +
      line('M50 52 Q48 36 57 26','#fff6f9',1.7) +
      path('M26 48 Q37 62 49 56 L74 54 64 65 57 65 50 73 41 66 Q25 66 26 48Z','rim',2.5) +
      gem(50,62,'violet',9) +
      line('M54 75 Q67 78 65 90','#ffda67',2.4) + oval(65,91,5,6,'gold')) +
    star(73,28,.78) + star(25,33,.56)],

  leg_tagwell_price_gun: ['mint', () => group('rotate(-17 50 50)',
    path('M23 44 H52 L46 70 38 85 19 81 24 71 31 54Z','ink',2.8) +
    path('M28 51H42 L34 78 24 76Z','hide') +
    line('M30 58 38 60 M28 65 36 67 M26 71 34 73','#ffb447',2) +
    path('M45 48 H64 Q66 74 43 69 L45 62 Q56 65 56 48Z','gold') +
    path('M14 21 H62 L73 30 H87 V53 L64 57 H36 L14 45Z','jade',3) +
    path('M14 24 H76 L85 30 H41 L37 39 H14Z','gold') +
    path('M71 29H88V54H73Z','brass') + path('M79 32H92V51H79Z','ink') +
    path('M51 36H71V49H51Z','ink') + line('M55 40H58 M62 40H67 M55 45H65','#64ffe3',2.4) +
    oval(31,28,16,16,'rim',2.5) + oval(31,28,11,11,'page') +
    oval(31,28,5,5,'ink') +
    path('M71 54 H85 L87 78 83 75 79 78 75 75 71 78Z','page') +
    line('M75 58H81 M75 62H81 M75 65H81 M75 71H81',ink,1.6) + star(22,16,.8))],

  leg_first_morning_chime: ['ocean', () =>
    mirror(line('M23 19 Q12 28 14 42 M15 15 Q6 24 7 34','#b7feff',2.5)) +
    group('rotate(19 50 50)',
      oval(50,16,8,11,'gold',2.4) + oval(50,15,3,5,'ink') +
      path('M14 74 C34 53 16 22 50 22 C84 22 66 53 86 74Z','brass',3) +
      path('M22 60 Q50 55 78 60 L82 70 Q50 64 18 70Z','azure') +
      oval(50,75,37,10,'gold',2.8) + oval(50,76,31,5.7,'ink') +
      oval(50,81,9,8,'gold',2.6) +
      line('M31 49 Q32 32 43 29','#fffdc1',4) +
      path('M36 24 Q50 20 64 24 L61 30 Q50 27 39 30Z','gold') +
      gem(50,57,'azure',11) + star(35,34,.94) + star(77,72,.7))],

  leg_lost_and_found: ['mint', () =>
    path('M19 48 L13 31 Q39 7 76 14 L83 38Z','hide',3) +
    path('M21 43 20 32 Q39 16 70 19 L76 38Z','ink') +
    path('M12 48 67 38 88 48 83 78 33 88 14 74Z','hide',2.6) +
    path('M13 47 30 56 88 47 67 37Z','jade') +
    path('M30 56 88 46 83 79 33 88Z','jade',2.2) +
    line('M34 68 85 60 M34 79 82 71','#144453',1.7) +
    path('M10 44 31 53 91 43 89 53 30 63 10 53Z','gold') +
    path('M28 59 39 58 40 85 31 87Z M77 53 87 52 84 79 75 80Z','brass') +
    path('M49 55 67 52 67 68 57 76 49 71Z','gold') + oval(58,63,3.4,4,'ink',0) +
    face('M29 52 20 18 49 41 78 8 74 44Z','#76ffcf88') +
    path('M48 49 Q17 30 33 19 Q42 14 48 25 Q59 10 67 21 Q76 33 48 49Z','velvet',2.2) +
    line('M34 28 Q34 21 40 22','#fffde7',3) + star(64,21) + star(27,54,.65)],

  leg_corralbreaker: ['mint', () => group('translate(9 7) scale(.88) rotate(42 50 50)',
    handle(43,94) +
    path('M46 92 V36 H54 V92 L50 100Z','brass') +
    line('M48 85V61') +
    path('M43 45 Q22 35 33 6 Q35 25 45 26 L50 -6 56 26 Q68 23 68 6 Q78 36 57 45 L58 54 H42Z','edge',2.6) +
    face('M50 2 L50 38 55 28Z M33 16 Q33 38 49 38 L43 30Z M68 16 Q68 38 53 38 L58 30Z','steel') +
    path('M36 38 50 29 65 38 60 48 50 54 39 49Z','gold',2) +
    gem(50,40,'jade',9) +
    path('M44 55 Q28 50 20 66 Q15 74 5 69 L12 78 9 84 Q21 87 31 71 Q34 62 47 64Z','jade',2.2) +
    line('M39 57 Q27 60 26 67 Q20 78 14 78','#caff8b') +
    path('M41 51H60L57 59H43Z','gold') + star(47,34,.8))],

  leg_best_before: ['orchid', () => group('translate(4 5) scale(.92) rotate(35 50 50)',
    handle(47,93) + path('M45 97 42 46 H58 L55 97 50 102Z','ink') +
    line('M45 57 54 64 46 71 53 78 46 85 52 91','#eb9aff',2.6) +
    path('M50 -3 58 9 75 9 71 22 77 33 58 53 50 61 42 53 23 33 29 22 25 9 42 9Z','rim',2.8) +
    path('M31 14 69 14 66 27 70 33 50 51 30 33 34 27Z','ink') +
    path('M38 16H62Q61 26 54 28 Q61 32 62 39H38Q39 32 46 28 Q39 26 38 16Z','violet',1.6,'#eec0ff') +
    face('M41 20 H59L50 28Z M41 38 50 33 59 38Z','#fff2a3') + line('M50 26V36','#fffac1',1.8) +
    line('M36 14H64 M36 40H64','#fddc83',3) + gem(50,51,'violet',7) +
    star(31,12,.75) + star(60,35,.58))],

  leg_ledger_abridged: ['ruby', () => group('rotate(-14 50 50)',
    path('M18 14 Q18 9 28 9 H79 L84 80 H24 Q16 79 16 73Z','hide',3) +
    path('M18 72 80 68 82 80 71 86 25 86 Q15 84 18 72Z','page',2.5) +
    line('M30 79 74 78 M22 82H72','#c17a33',1.5) +
    path('M58 77H70L68 95 63 90 56 94Z','velvet') +
    path('M19 17 Q19 11 26 11 H81 V73 H25 L18 77Z','velvet',2.6) +
    path('M24 11H33V73H24Z','brass') +
    path('M34 15H76V68H34Z','ink',2,'#f8b649') +
    path('M67 11H81V25Z M66 73H81V59Z','gold') +
    line('M19 24H33 M19 58H33','#ffcd67',4) +
    group('translate(56 41)',
      line('M0 -13V14 M-8 15H8 M-16 -6L16 -10','#f7b63d',3.6) +
      line('M-13 -6 -19 6 H-7L-13 -6 M13 -10 7 2H19L13 -10','#fff3ad',1.5) +
      face('M-20 5H-6Q-13 17 -20 5 M6 1H20Q13 13 6 1','gold') +
      gem(0,-10,'velvet',5.2)) + star(72,15,.77))],

  leg_register_first_sale: ['ember', () =>
    path('M40 37V14 H63V31Z','brass') +
    path('M27 9 Q50 2 73 9 L74 26H26Z','gold',2.6) +
    path('M31 12Q50 7 69 12V22H31Z','ink') +
    line('M36 15H41V19H36Z M47 13H52V19H47Z M60 13V19 M57 19H64','#93ffce',1.8) +
    path('M15 63 22 36 Q24 28 33 28H70Q80 28 81 38L86 62Z','brass',2.7) +
    path('M25 42H75L81 62H19Z','ink') +
    path('M32 29 H69L65 38H35Z','jade') +
    repeat(2, j=>repeat(5, i=>oval(30+i*10,48+j*9,3.9,3.3,j?'gold':'page',1))) +
    path('M13 61H87V79L80 84H19L13 78Z','gold',2.6) +
    path('M19 68H81V79H19Z','hide') + path('M39 69H61L58 75H42Z','brass') +
    repeat(3,i=>oval(74,86-4*i,14,4.6,'gold',1.6)) +
    group('rotate(26 56 81)',oval(56,81,9,11,'gold') + gem(56,81,'jade',5)) + star(25,32,.9)],

  leg_bag_holding_on: ['ocean', () =>
    path('M33 30Q30 7 50 9Q70 7 67 30H59Q60 17 50 17Q40 17 41 30Z','brass',2.6) +
    path('M25 27 Q50 19 75 27 L84 72 76 86 Q50 94 24 86 L16 72Z','hide',3) +
    mirror(path('M14 48 29 43 32 79 14 81 9 69Z','hide')+
      path('M10 46 28 44 27 56 10 60Z','gold') + oval(18,54,3,3,'gold',1)) +
    path('M22 40H78V82 Q52 90 22 82Z','hide') +
    path('M18 30 Q50 17 82 30L77 53 50 67 23 53Z','velvet',2.6) +
    line('M22 35Q50 23 78 35 M25 49 50 62 75 49','#ffd171',2.6) +
    mirror(path('M27 25 36 23 34 84 27 81Z','brass') + line('M27 56H35 M27 67H35','#fff4a5',2)) +
    line('M40 57V49C40 35 60 35 60 49V57',ink,8) +
    line('M40 57V49C40 35 60 35 60 49V57','#ffdb70',4) +
    path('M35 52H65V70L50 80 35 70Z','gold',2.8) +
    oval(50,62,4.6,4.6,'ink',.7) + face('M49 63 46 71H54L51 63Z',ink) + star(38,52,.84)],

  leg_pocket_rocks: ['ocean', () =>
    line('M19 61 Q-1 17 38 19 Q80 18 70 55 Q64 89 32 79',ink,6) +
    line('M19 61 Q-1 17 38 19 Q80 18 70 55 Q64 89 32 79','#ffc469',3) +
    group('rotate(18 70 35)',
      path('M49 31 56 17 74 13 89 27 88 43 72 57 55 51Z','violet',2.6) +
      face('M50 31 68 24 74 14 56 18Z','#ffe8fc') +
      face('M68 24 84 28 74 15Z','#ea87ff') +
      face('M76 39 88 29 87 42 73 55 60 51Z','#3a1e71') +
      line('M50 29 58 38 74 42 87 34','#ffcd75',3.4) +
      gem(67,40,'violet',7)) +
    group('rotate(-20 35 65)',
      path('M12 64 20 44 38 37 54 48 61 72 48 86 24 86Z','jade',3) +
      face('M14 62 21 45 37 39 29 55Z','#dcfff8') +
      face('M29 55 38 39 53 49 47 58Z','#68e9ee') +
      face('M15 67 31 75 47 65 54 51 59 71 47 85 25 84Z','#134975') +
      line('M15 59 28 64 44 62 55 54','#ffd34e',4.5) +
      gem(35,63,'azure',9)) +
    star(21,42) + star(84,29,.8) + star(66,71,.73)],
};

function gradient(name, colors, radial) {
  const tag = radial ? 'radialGradient' : 'linearGradient';
  const axis = radial ? 'cx=".48" cy=".44" r=".63"' : name === 'brass' ? '' : 'x2=".22" y2="1"';
  return '<'+tag+' id="relic-'+name+'" '+axis+'>' + colors.map((c,i) =>
    '<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('') + '</'+tag+'>';
}
const rays = repeat(12,i=>group('rotate('+i*30+' 50 50)', face('M40 0 50 50 48 0Z','#fff2')));
const sparks = [[14,29],[8,54],[76,8],[69,88],[16,79],[86,13],[30,12],[87,62],[91,39],[49,84],[58,14],[84,77]]
  .map(([x,y],i) => oval(x,y,i % 3 ? .85 : 1.45,i % 3 ? .85 : 1.45,'#ffe09d',0)).join('');
const frame = path('M3 14 14 3H86L97 14V86L86 97H14L3 86Z','none',1.55,'rim') +
  repeat(4,i=>group('rotate('+i*90+' 50 50)',face('M2 2H17L10 5 5 10 2 17Z M9 9 12 8 9 12 7 12Z','gold')));
function symbol(id, [sky, draw]) {
  return '<symbol id="art-'+id+'" viewBox="0 0 100 100"><g stroke-linecap="round" stroke-linejoin="round">' +
    face('M0 0H100V100H0Z',sky) + rays + sparks +
    '<g filter="url(#relic-shadow)">'+draw()+'</g>'+frame+'</g></symbol>';
}
export function legendaryDefs() {
  return Object.entries(paint).map(([k,v])=>gradient(k,v,false)).join('') +
    Object.entries(skies).map(([k,v])=>gradient(k,v,true)).join('') +
    '<filter id="relic-shadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#090315" flood-opacity=".87"/></filter>' +
    Object.entries(art).map(([id,v])=>symbol(id,v)).join('');
}
const names = new Map(Object.entries(LEGENDARIES).map(([id,def])=>[def.name,id]));
export function legendaryIcon(id) {
  const key = names.get(id) || id;
  return Object.hasOwn(art,key) ? '<svg class="ic relic" viewBox="0 0 100 100" aria-hidden="true"><use href="#art-'+key+'"/></svg>' : '';
}
// The siege gear draws with the same brushes (js/siege/art/gear/<id>.js): { sky, icon(K) }.
export const relicKit = { paint, skies, ink, group, path, line, face, oval, repeat, mirror, star, gem, handle, crown };
export const relicSvg = (sky, body) => '<svg class="ic relic" viewBox="0 0 100 100" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' +
  face('M0 0H100V100H0Z', sky) + rays + sparks + '<g filter="url(#relic-shadow)">' + body + '</g>' + frame + '</g></svg>';
for (const p of Object.values(SIEGE_GEAR)) art[p.id] = [p.sky, () => p.icon(relicKit)];

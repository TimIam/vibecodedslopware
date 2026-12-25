// Same stations as the two-row arcade. Dimensions include the control deck.
export const CHANGE = 0,
  CLAW = 6,
  SODA = 7,
  BROKEN = 8;
export const stations = [
  { x: 12, z: 0, half: 32, front: 30, height: 122 },
  { x: -312, z: 0 },
  { x: -234, z: 0 },
  { x: -156, z: 0 },
  { x: -74, z: 214 },
  { x: 0, z: 214 },
  { x: 145, z: 0, half: 75, front: 70, height: 175 },
  { x: -413, z: 0, half: 36, front: 34, height: 141 },
  { x: -74, z: 0 },
].map((s) => ({ half: 35, front: 39, height: 155, ...s }));
export const names = ['TOBY', 'BIG LOU', 'PIP', 'LOCAL KID'];
export const inks = [
  '#ffd352',
  '#ff419e',
  '#27edff',
  '#ff8933',
  '#a67dff',
  '#60fca8',
  '#ff60cb',
  '#ff8924',
  '#a592ad',
];

export function patrons(player) {
  const [a, b] = [0, 1, 2].filter((id) => id !== player);
  return [
    { id: a, x: -316, z: 124, yaw: 0.94, scale: 0.93 },
    { id: b, x: -143, z: 121, yaw: -0.82, scale: 0.92 },
    { id: 3, x: 293, z: 192, yaw: -0.94, scale: 0.69 },
  ];
}
export function blocked(x, z, npcs) {
  // Keep the full aisle on screen even at the wide end of the perspective view.
  // The cabinet ends at x=220, the prize shelf starts at 282.
  const aisle=x>=238 && x<=264 && z>=-40;
  if ((!aisle && z < 59) || z > 337 || Math.abs(x) > 448 - 0.28 * z) return true;
  if (stations.some((s) => Math.abs(x - s.x) < s.half + 18 && z > s.z - 44 && z < s.z + s.front + 18)) return true;
  // Allow more room on the near side so the player doesn't hide the speaker.
  return npcs.some((n) => Math.hypot((x - n.x) / 39, (z - n.z) / (z > n.z ? 58 : 38)) < 1);
}

export const switchLines = [
  "Toby's repair manual, page one. Flip the switch off, then on. Try the claw now.",
  "That little switch? Off, count to two, back on. Let's see what she can lift.",
  "I know that relay. Cycle the power and the claw forgets to let go."
];
export function conversation(player, other) {
  const opener = [
    "I've carried four thousand tyres and I still can't carry this high score.",
    'Two weeks off and you came to a room full of things to carry.',
    'If Mags asks, I was at the gym.',
  ];
  if (other === 3) {
    const seen = ['dropped that wheel', 'dropped that car', 'set that car on fire'][player];
    const answer = [
      'And I caught it on the bounce. They cut that bit.',
      "That's how you get it off the jack, mate.",
      'And who put it out?',
    ][player];
    const reply = [
      'They showed the bounce. In slow motion.',
      'My dad made the exact same noise as your boss.',
      'The guy with the extinguisher?',
    ][player];
    return [
      [3, 'Hey, are you ' + names[player] + '? You ' + seen + ' on telly!'],
      [player, answer],
      [3, reply],
    ];
  }
  const replies = [
    ['', 'Try lifting it with both hands.', 'Have you tried setting it on fire?'],
    ['At least these tyres fit in my pocket.', '', "I'm here for the apricot soda."],
    ['How many reps on the claw machine?', 'That joystick must weigh a ton.', ''],
  ];
  return [
    [other, opener[other]],
    [player, replies[other][player]],
  ];
}

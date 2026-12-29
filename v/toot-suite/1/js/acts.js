// The three acts as data. x is distance along the stage, y is height; one unit is a bit over half of Willie.
// ground: [from, to]; props: [picture, x, scale, options]; things you can stand on give their top and width.
export const ACTS = [
  { name: "Act One: The Bank", length: 104, back: "pano", tune: "m_bank", voice: "toot1", water: true, light: 0xfff0d6,
    ground: [[-8, 19], [22.4, 41], [44.6, 63], [70.5, 86], [89.4, 116]],
    stand: [["crates", 10.5, 1.5], ["hay", 30, 1.35], ["crates", 37.5, 1.5], ["crates", 38.9, 2.5], ["hay", 52, 1.35], ["raft", 65.2, 0.5, { w: 2, move: [0, 1.6, 0.9] }], ["raft", 68.4, 1.4, { w: 1.8, move: [0.9, 0, 1.1] }], ["crates", 80, 1.5], ["raft", 87.7, 0.9, { w: 1.5 }]],
    foes: [["goat", 16], ["goat", 27], ["parrot", 34, 4.2], ["goat", 49], ["goat", 58.5], ["parrot", 74, 4.4], ["goat", 77.5], ["goat", 94]],
    bounce: [["pig", 47.2]], pots: [], checks: [24.6, 46, 72], minnie: 46,
    notes: [[5, 1, 4], [10.5, 2.9, 3], [19.2, 2.4, 4, 1], [29, 2.9, 4], [38.4, 3.9, 3], [41, 2.6, 4, 1], [46.6, 5, 3], [51, 2.9, 4], [57, 1, 4], [64.6, 3, 3], [68, 3.6, 3], [79.5, 2.9, 3], [86.2, 2.7, 4, 1], [96, 1, 5]],
    says: [[-2, "The boat's leaving! Run for it."], [8, "Space to jump. Notes play the tune, one at a time."], [13, "A goat! Press X and toot. It's only cardboard."], [31, "Parrot overhead. Hold ↓ to turn edge-on and let it miss."], [44.7, "That sow is springier than she looks."], [92, "There's the landing!"]],
    scene: [["sign", 99, 1.7], ["geese", 91.2, 1.1, { z: -1.4 }], ["cow", 33, 1, { z: -2.2 }], ["cow", 61, 1, { z: -2.2 }]] },
  { name: "Act Two: Below Decks", length: 112, back: "panels", tune: "m_boat", voice: "plink", sway: true, light: 0xffe6bd,
    ground: [[-8, 24], [27.4, 47], [56, 78], [81.6, 96], [99.4, 124]],
    stand: [["crates", 12, 1.5], ["barrel", 20.6, 1.5], ["crates", 33, 1.5], ["crates", 34.4, 2.5], ["bucket", 44.5, 1.1], ["crates", 62, 1.5], ["crates", 68, 1.5], ["crates", 69.4, 2.5], ["crates", 70.8, 3.5], ["raft", 79.8, 1, { w: 1.6 }], ["bucket", 85, 1.1], ["raft", 97.7, 0.8, { w: 1.6 }]],
    foes: [["goat", 16.5], ["parrot", 30, 4.4], ["goat", 40], ["spud", 47], ["parrot", 61, 4.6], ["goat", 65.4], ["goat", 75.5], ["spud", 96], ["parrot", 90, 4.2], ["goat", 104]],
    hooks: [[48.6, 55, 3.1]], bounce: [["pig", 59]], pots: [[6, 3.5, 0], [7.4, 3.5, 1], [8.8, 3.5, 2], [36.6, 5.2, 0], [59, 6, 1], [87.5, 3.7, 0], [88.9, 3.7, 1], [90.3, 3.7, 2], [101, 3.5, 2], [102.4, 3.5, 1], [103.8, 3.5, 0]],
    checks: [28.6, 57, 83], minnie: -1,
    notes: [[4, 1, 3], [12, 2.9, 3], [24.4, 2.4, 4, 1], [33.6, 4, 3], [42, 1, 3], [49.5, 4, 5], [59, 4.4, 3], [70.4, 5, 3], [78.4, 2.6, 4, 1], [85, 2.6, 3], [96.3, 2.5, 4, 1], [106, 1, 4]],
    says: [[-2, "Below decks. Mind the pots: they're in tune."], [42, "Potatoes loose! Hop them, or hold ↓."], [46, "Jump for the hook and hang on. Space lets go."], [103, "The wheelhouse is up those stairs."]],
    scene: [["ring", 3, 1.2, { z: -3.2, y: 5.4 }], ["brush", 53, 1, { z: -1.5 }], ["cow", 73.5, 1, { z: -2.3 }], ["geese", 93, 1.1, { z: -1.4 }]] },
  { name: "Act Three: The Wheelhouse", length: 16, back: "bridge", tune: "m_boss", voice: "honk", boss: true, light: 0xffdcae,
    ground: [[-8, 24]], stand: [], foes: [], bounce: [], pots: [], checks: [], minnie: -1, notes: [], scene: [],
    says: [[-9, "Dodge the captain edge-on or in the air. When he sees stars, toot him over."]] },
];

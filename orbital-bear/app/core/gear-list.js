// What the dress-up avatars can put on: one thing per slot, and any mix of slots.
// The state carries a number per slot, 0 = nothing. Add new pieces at the END of a slot, or saved
// choices change. The server keeps its own copy of the ids for /do/<id>; a test keeps the two equal.
export const SLOTS = [
  { id: 'hat', name: 'Hat', key: 'T', items: [['drover', 'Trail hat'], ['outlaw', 'Outlaw hat'], ['prospector', 'Prospector hat'], ['propeller', 'Propeller cap'], ['nosecone', 'Nose cone'], ['dish', 'Satellite dish']] },
  { id: 'prop', name: 'Face', key: 'G', items: [['mustache', 'Mustache'], ['wheat', 'Wheat stalk'], ['eyepatch', 'Eyepatch'], ['monocle', 'Monocle']] },
  { id: 'wear', name: 'Body', key: 'B', items: [['bandana', 'Bandana'], ['badge', 'Tin star'], ['poncho', 'Poncho'], ['jetpack', 'Soda-can jetpack']] },
];
export const findGear = (id) => { for (const s of SLOTS) { const n = s.items.findIndex(([i]) => i === id) + 1; if (n) return { slot: s.id, n }; } return null; };

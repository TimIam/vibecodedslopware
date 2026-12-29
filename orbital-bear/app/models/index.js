// Every avatar the studio can show. The folder name is the id.
// `does` lists which extra controls apply, so the studio only offers what works.
export const MODELS = [
  { id: '3d', name: 'Orbital Bear 3D', blurb: 'Full 3D bear. Head, face, arms, shoulders and legs follow you.', does: ['helmet', 'afk', 'body', 'frame'] },
  { id: 'puppet', name: 'Painted Bear', blurb: 'The realistic bust, with drawn mouth shapes, glances and springy ears.', does: ['helmet', 'afk', 'frame'] },
  { id: 'cub', name: 'Layered Cub', blurb: 'Clean cartoon built from separate layers. The most expressive face here.', does: ['helmet', 'afk', 'shades', 'frame'] },
  { id: 'toon', name: 'Toon Bear', blurb: 'Bold cartoon bust with a full drawing for every reaction.', does: ['helmet', 'afk', 'frame'] },
  { id: 'cutout', name: 'Paper Bear', blurb: 'Full-body cutout puppet. Arms and legs follow you.', does: ['helmet', 'afk', 'body', 'frame'] },
  { id: 'amanita', name: 'Amanita', blurb: 'A friendly red-capped mushroom.', does: ['afk', 'frame'] },
  { id: 'amanita2', name: 'Amanita 2', blurb: 'Big eyes on the cap, and the whole cap lifts off the gills when she talks.', does: ['afk', 'frame'] },
  { id: 'signal', name: 'Signal', blurb: 'A little robot with a glowing screen for a face. Dress him up.', does: ['helmet', 'gear', 'afk', 'body', 'frame'] },
  { id: 'fizz', name: 'Fizz', blurb: 'A backyard rocketeer with ear fins and one good tooth. Dress him up.', does: ['helmet', 'gear', 'afk', 'body', 'frame'] },
  { id: 'biscuit', name: 'Biscuit', blurb: 'A honey-colored bear cub in his own spacesuit. Dress him up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'ember', name: 'Ember', blurb: 'A fox who flies the mail, with goggles, a scarf and a very large tail. Dress her up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'puddle', name: 'Puddle', blurb: 'A frog in a yellow raincoat, with eyes on top and an enormous mouth. Dress him up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'chum', name: 'Chum', blurb: 'A shark on holiday, in a loud shirt with far too many teeth. Dress him up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'boggs', name: 'Boggs', blurb: 'A swamp frog raised on stream chat. Wonky eyes, rubber lips and an emote for everything.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'aggie', name: 'Aggie', blurb: 'A cartoon Amanita in dungarees, with huge eyes on her cap and a fly who lives there. Dress her up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'dill', name: 'Dill', blurb: 'A pickle in a foil-lined space helmet, with mismatched eyes and no plan for getting home. Dress him up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
  { id: 'kirk', name: 'Kirk', blurb: 'EVA pilot with a tracked face and limbs. Pick any skin color. H toggles the headlights.', does: ['skin', 'helmet', 'afk', 'body', 'frame'] },
  { id: 'tuber', name: 'Tuber', blurb: 'A purple potato in a burlap sack, dug up this morning, with sprouts for hair and a crooked grin. Dress him up.', does: ['helmet', 'gear', 'emotes', 'afk', 'body', 'frame'] },
];
export const renamed = (id) => ({ sprig: 'kirk' })[id] ?? id; // saved choices and OBS links may still use an old id
export const known = (id) => MODELS.some((m) => m.id === id);
export const DEFAULT = '3d';

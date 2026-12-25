// Everything gelt can buy. Prices are repeated in supabase/migrations/20261218120000_dreidel.sql
// (dreidel_price); the server's copy is the one that counts.
//
// Nothing here changes the odds: every dreidel lands on each letter a quarter of the time.

export const CATALOG = {
  dreidel: [
    { id: 'maple', name: 'Maple', price: 0, blurb: 'Turned from a maple offcut. Every family has one.',
      look: { kind: 'wood', base: '#d9b07a', grain: '#a97842', ink: '#6b2a14', rough: 0.55 } },
    { id: 'painted', name: 'Folk Painted', price: 400, blurb: 'Hand-painted blue and white, a little wonky.',
      look: { kind: 'painted', base: '#f3efe6', band: '#2a5db0', ink: '#1d3f86', rough: 0.4, clear: 0.6 } },
    { id: 'olive', name: 'Olive Wood', price: 1200, blurb: 'Swirling grain from the old country. Oiled smooth.',
      look: { kind: 'wood', base: '#c9a46a', grain: '#6e4a22', ink: '#2b1a0c', rough: 0.35, swirl: true, clear: 0.4 } },
    { id: 'ceramic', name: 'Glazed Ceramic', price: 2500, blurb: 'Crackle-glazed in cobalt. Clatters beautifully.',
      look: { kind: 'ceramic', base: '#2f5fa8', ink: '#f5ecd2', rough: 0.12, clear: 1 } },
    { id: 'brass', name: 'Brass', price: 5000, blurb: 'Heavy, warm, and it hums when it spins.',
      look: { kind: 'metal', base: '#c9a14a', ink: '#5a3d12', rough: 0.28, metal: 1 } },
    { id: 'silver', name: 'Sterling Silver', price: 10000, blurb: 'Filigree letters, polished to a mirror.',
      look: { kind: 'metal', base: '#d9dde2', ink: '#3a4048', rough: 0.14, metal: 1, filigree: true } },
    { id: 'glass', name: 'Blown Glass', price: 20000, blurb: 'Clear glass with gold letters floating inside.',
      look: { kind: 'glass', base: '#bfe3ff', ink: '#e8b64a', rough: 0.04 } },
    { id: 'lapis', name: 'Lapis & Gold', price: 40000, blurb: 'Deep blue stone with gold inlay. Fit for a Maccabee.',
      look: { kind: 'stone', base: '#1f3f9a', fleck: '#e6c25a', ink: '#f0c75a', rough: 0.22, clear: 1 } },
    { id: 'gold', name: 'Solid Gold', price: 80000, blurb: 'Completely unnecessary. Absolutely gorgeous.',
      look: { kind: 'metal', base: '#ffcf5a', ink: '#7a4b08', rough: 0.12, metal: 1 } },
    { id: 'lights', name: 'Festival of Lights', price: 150000, blurb: 'Glows from inside like a ninth candle.',
      look: { kind: 'glow', base: '#3b22a0', ink: '#ffd27a', glow: '#ffb347', rough: 0.2, clear: 1 } },
  ],
  menorah: [
    { id: 'clay', name: 'Clay Oil Lamps', price: 0, blurb: 'Nine little lamps on the sill. Humble and bright.', look: { kind: 'clay' } },
    { id: 'tin', name: 'Tin Menorah', price: 800, blurb: 'Stamped tin with a dented charm.', look: { kind: 'arms', metal: '#9aa3a8', rough: 0.4, arms: 'straight' } },
    { id: 'brass', name: 'Brass Menorah', price: 3000, blurb: 'Grandma\'s brass, polished for the holiday.', look: { kind: 'arms', metal: '#c99a3e', rough: 0.25, arms: 'curved' } },
    { id: 'silver', name: 'Silver Filigree', price: 9000, blurb: 'Curling silver arms and a tall shamash.', look: { kind: 'arms', metal: '#dfe3e8', rough: 0.12, arms: 'curved', ornate: true } },
    { id: 'crystal', name: 'Crystal', price: 25000, blurb: 'Cut crystal that throws little rainbows on the wall.', look: { kind: 'crystal' } },
    { id: 'gold', name: 'Gold Menorah', price: 60000, blurb: 'Gold arms, lion feet. The neighbors will notice.', look: { kind: 'arms', metal: '#ffcc55', rough: 0.15, arms: 'curved', ornate: true, tall: true } },
    { id: 'grand', name: 'The Grand Window', price: 150000, blurb: 'A huge electric menorah fills the whole window. Visible from space.', look: { kind: 'grand' } },
  ],
  table: [
    { id: 'pine', name: 'Pine Table', price: 0, blurb: 'The kitchen table, nicks and all.', look: { kind: 'wood', base: '#c79a62', grain: '#8a5c2e', rough: 0.6 } },
    { id: 'linen', name: 'Holiday Linen', price: 600, blurb: 'White linen with blue stripes, ironed for guests.', look: { kind: 'cloth', base: '#f2efe8', stripe: '#3b67b5', rough: 0.9 } },
    { id: 'walnut', name: 'Walnut', price: 2000, blurb: 'Dark walnut with a deep shine.', look: { kind: 'wood', base: '#6b4126', grain: '#3a2110', rough: 0.3, clear: 0.6 } },
    { id: 'velvet', name: 'Royal Velvet', price: 7000, blurb: 'Midnight blue velvet with a gold border.', look: { kind: 'cloth', base: '#18245a', stripe: '#d7aa45', rough: 1, sheen: true } },
    { id: 'marble', name: 'Marble', price: 20000, blurb: 'White marble. Dreidels sound amazing on it.', look: { kind: 'marble', base: '#eeeae4', vein: '#9a9590', rough: 0.15, clear: 1 } },
  ],
};

export const KINDS = [['dreidel', 'Dreidels'], ['menorah', 'Window Menorahs'], ['table', 'Tables']];
export const item = (kind, id) => CATALOG[kind].find(x => x.id === id) || CATALOG[kind][0];
export const priceOf = full => { const [k, id] = full.split(':'); const it = CATALOG[k] && CATALOG[k].find(x => x.id === id); return it ? it.price : null; };

// The Endgame is We: what each graphics style looks like flat: the colours and the lettering of the title, the menus
// and the anime. a, b: the two of you; sky: a close-up's backdrop; ink, paper, hot; tone: the screentone's shape;
// bit: what floats in the air.
export const FLAT = {
  storybook: { font: 'Lilita One', a: '#ff8f3c', b: '#3fa7d6', sky: ['#ffe9a8', '#ff9f6b'], ink: '#33221a', paper: '#fff6dd', hot: '#ff4f86', panel: '#3b2a20', tone: 'dot', bit: 'petal', logo: ['#fff3c4', '#ffb52e', '#b4491c'] },
  moonrise: { font: 'Cinzel Decorative', a: '#ffb45e', b: '#7fa2ff', sky: ['#2b3f86', '#0b1230'], ink: '#070b1c', paper: '#f4ead0', hot: '#ff7aa2', panel: '#111a38', tone: 'hatch', bit: 'star', logo: ['#fff6d8', '#ffc977', '#7d3f3a'] },
  ashen: { font: 'Metal Mania', a: '#e0632c', b: '#b9b1a6', sky: ['#6d1e1a', '#140d10'], ink: '#0b0809', paper: '#eadfcd', hot: '#ff5a48', panel: '#1b1416', tone: 'hatch', bit: 'ember', logo: ['#f7e3b8', '#c9793a', '#4a1613'] },
  sugar: { font: 'Chewy', a: '#ff7ec4', b: '#5fd0ec', sky: ['#ffe3f6', '#b9a0ff'], ink: '#5b2a7a', paper: '#fffafd', hot: '#ff3f9c', panel: '#6b3c97', tone: 'heart', bit: 'heart', logo: ['#ffffff', '#ffa6dc', '#a24fd6'] },
  storm: { font: 'Bangers', a: '#ffb224', b: '#38a9ff', sky: ['#57c4ff', '#143a96'], ink: '#101a3a', paper: '#fff8e2', hot: '#ff4a5a', panel: '#16285a', tone: 'dot', bit: 'spark', logo: ['#fffbe0', '#ffd23f', '#d8461f'] },
  choir: { font: 'Pirata One', a: '#b9c24a', b: '#c43a3a', sky: ['#5c5a34', '#0f0f0d'], ink: '#080807', paper: '#e6e1c4', hot: '#e0383c', panel: '#1a1a15', tone: 'splat', bit: 'ash', logo: ['#f1ecc8', '#a9b03f', '#2a2c14'] },
  dust: { font: 'Bungee', a: '#ffc93a', b: '#7ee07a', sky: ['#c79a52', '#4d3a20'], ink: '#1d1710', paper: '#f5e6bd', hot: '#ff6a3c', panel: '#2b2417', tone: 'scan', bit: 'dust', logo: ['#fff1b8', '#ffc22e', '#5f4a12'] },
  brass: { font: 'Rye', a: '#e0a04a', b: '#6fc3c6', sky: ['#c98d4e', '#3b2a22'], ink: '#1d1512', paper: '#f6e7c6', hot: '#ff7357', panel: '#2d211b', tone: 'gear', bit: 'steam', logo: ['#ffeec0', '#d99a45', '#59331c'] },
  real: { font: 'Cinzel', a: '#d99a5a', b: '#8fb3cf', sky: ['#8fa9bd', '#2c3742'], ink: '#0e1113', paper: '#f2ede2', hot: '#e8607a', panel: '#1d2226', tone: 'grain', bit: 'mote', logo: ['#ffffff', '#d8c7a6', '#5a4a38'] },
};
export const flat = id => FLAT[id] || FLAT.storybook;
export const FONTS = 'https://fonts.googleapis.com/css2?' + [...new Set(Object.values(FLAT).map(f => f.font))].map(f => 'family=' + f.replace(/ /g, '+') + (f.startsWith('Cinzel') ? ':wght@700' : '')).join('&') + '&family=Silkscreen:wght@400;700&display=swap';

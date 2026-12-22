// The Endgame is We: which file answers when a module asks for one. This game is built on the 3D game's renderer and
// the first game's rules without touching either: an import map sends a few of their imports to this game's own
// versions. A plain script, run before any module loads.
//
// The second half is what lets two graphics styles stand on one field. A module's address includes its query, so
// boss3d.js?p=dust is a second copy of boss3d.js with variables of its own; each style's copies are told, by scope, to
// import that style's copies, whose style3d.js and look3d.js are shims that always answer "Dustwave" (js/look/).
(() => {
  const E = '/the-endgame-is-me/js/', T = '/the-endgame-is-3d/js/', W = '/the-endgame-is-we/js/', O = location.origin;
  const imports = {
    three: '/the-endgame-is-3d/vendor/three/build/three.module.js',
    'three/addons/': '/the-endgame-is-3d/vendor/three/examples/jsm/',
    [E + 'world.js']: W + 'world.js', [E + 'props.js']: W + 'props.js', [E + 'tally.js']: W + 'stubs.js', [E + 'achievements.js']: W + 'stubs.js', [E + 'smoke.js']: W + 'smoke.js',
    [T + 'levels3d/index.js']: W + 'levels3d/index.js', [T + 'render3d.js']: W + 'render3d.js', [T + 'boss3d.js']: W + 'boss.js', [T + 'fx3d.js']: W + 'fx.js',
  };
  const scopes = {};
  for (const s of ['ashen', 'moonrise', 'storybook', 'sugar', 'storm', 'choir', 'dust', 'brass', 'real']) {
    const q = '?p=' + s, map = { [T + 'style3d.js']: W + 'look/style3d.js' + q, [T + 'look3d.js']: W + 'look/look3d.js' + q };
    for (const f of ['assets3d.js', 'woodcut.js', 'fur3d.js']) map[T + f] = T + f + q;
    for (const f of ['boss3d.js', 'assets3d.js', 'woodcut.js', 'fur3d.js']) scopes[O + T + f + q] = map;
  }
  const el = document.createElement('script');
  el.type = 'importmap'; el.textContent = JSON.stringify({ imports, scopes });
  document.head.append(el);
})();

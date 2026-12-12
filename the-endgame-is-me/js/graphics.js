// Both web games use the same picker. Only crossing the 2D/3D boundary
// navigates to another page. A failed save must leave the paused run intact.
const options = {
  pixel: ['Classic', '2D pixel art'],
  storybook: ['Storybook', '3D daylight'],
  moonrise: ['Moonrise', '3D woodcut'],
  sugar: ['Sugarbell', '3D pony cartoon'],
  ashen: ['Ashen Crown', '3D dark fantasy'],
  storm: ['Stormvale', '3D high fantasy'],
  choir: ['Iron Choir', '3D grimdark'],
};
const images = '/the-endgame-is-me/graphics/';

export function createGraphics({ current, apply, saveNow }, audio) {
  const url = new URL(location.href);
  let launch;
  if (url.searchParams.get('graphics') === current()) {
    launch = url.searchParams.get('resume') === '1' ? 'resume' : 'title';
    url.searchParams.delete('graphics');
    url.searchParams.delete('resume');
    history.replaceState(history.state, '', url);
  }
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = images + 'chooser.css';
  document.head.append(css);
  const dialog = document.createElement('dialog');
  dialog.id = 'graphics';
  dialog.setAttribute('aria-labelledby', 'graphicsTitle');
  dialog.innerHTML = `
    <h2 id="graphicsTitle">Graphics</h2>
    <div class="styles">
      ${Object.entries(options).map(([id, [name, caption]]) => `
        <button type="button" data-graphics="${id}">
          <img src="${images}${id}.webp" alt="" width="480" height="280" loading="lazy">
          <strong>${name}</strong><small>${caption}</small>
        </button>`).join('')}
    </div>
    <p role="status"></p>
    <button type="button" class="goBack">Back</button>`;
  document.body.append(dialog);
  const status = dialog.querySelector('p');
  const back = dialog.querySelector('.goBack');
  const choices = [...dialog.querySelectorAll('[data-graphics]')];
  let paused, busy = false;

  function open(fromPause) {
    paused = fromPause;
    const selected = current();
    for (const el of choices) el.setAttribute('aria-pressed', String(el.dataset.graphics === selected));
    status.textContent = paused ? 'Switch graphics and stay paused.' : 'All seven looks share your save.';
    dialog.showModal();
    choices.find(el => el.dataset.graphics === selected).focus({ preventScroll: true });
  }

  function close() {
    if (!busy) dialog.close();
  }
  back.addEventListener('click', close);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.addEventListener('click', async e => {
    const target = e.target.closest('[data-graphics]')?.dataset.graphics;
    if (!target || busy) return;
    if (target === current()) { close(); return; }
    audio.play('menuGo');
    if (target === 'pixel' || current() === 'pixel') {
      if (paused && !saveNow()) {
        status.textContent = 'Could not save. Your game is still paused here.';
        return;
      }
      const path = target === 'pixel' ? '/the-endgame-is-me/' : '/the-endgame-is-3d/';
      const next = path + '?graphics=' + target;
      if (paused) location.replace(next + '&resume=1');
      else location.assign(next);
      return;
    }
    busy = true;
    status.textContent = 'Loading ' + options[target][0] + '…';
    dialog.setAttribute('aria-busy', 'true');
    try {
      await apply(target);
      dialog.close();
    } catch (err) {
      console.warn(err);
      status.textContent = 'Could not load this style. Try again or choose another.';
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
    }
  });
  return { dialog, open, close, launch };
}

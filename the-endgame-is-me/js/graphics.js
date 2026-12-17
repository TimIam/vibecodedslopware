// Classic and Realism each use a different renderer and reload the page. A failed save must leave the paused run intact.
import { canPlay, remastered } from './edition.js';
const options = {
  storybook: ['Storybook', '3D daylight'],
  pixel: ['Classic', '2D pixel art'],
  moonrise: ['Moonrise', '3D woodcut'],
  sugar: ['Sugarbell', '3D pony cartoon'],
  ashen: ['Ashen Crown', '3D dark fantasy'],
  storm: ['Stormvale', '3D high fantasy'],
  choir: ['Iron Choir', '3D grimdark'],
  dust: ['Dustwave', '3D wasteland'],
  brass: ['Brasswick', '3D steampunk'],
  real: ['Realism', '3D stylized realism'],
};
const reloads = id => id === 'pixel' || id === 'real';
const images = '/the-endgame-is-me/graphics/';

export function createGraphics({ current, apply, saveNow, camera }, audio) {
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
        <button type="button" data-graphics="${id}" ${canPlay(id) ? '' : 'aria-disabled="true"'}>
          <img src="${images}${id}.webp" alt="" width="480" height="280" loading="lazy">
          <strong>${name}</strong><small>${canPlay(id) ? caption : '<span class="keyhole"></span>Remastered DLC'}</small>
        </button>`).join('')}
    </div>
    <div class="cameraModes" role="group" aria-label="3D camera" hidden></div>
    <p role="status"></p>
    <button type="button" class="goBack">Back</button>`;
  document.body.append(dialog);
  const status = dialog.querySelector('p');
  const back = dialog.querySelector('.goBack');
  const choices = [...dialog.querySelectorAll('[data-graphics]')];
  let paused, busy = false;

  const cameras = dialog.querySelector('.cameraModes');
  if (camera) {
    cameras.hidden = false;
    for (const [id, label] of Object.entries(camera.labels)) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.camera = id; button.textContent = label;
      button.addEventListener('click', () => {
        if (busy) return;
        camera.set(id); audio.play('menuGo'); showCamera();
      });
      cameras.append(button);
    }
  }
  function showCamera() {
    if (!camera) return;
    for (const el of cameras.children) el.setAttribute('aria-pressed', String(el.dataset.camera === camera.current()));
    status.textContent = camera.current() === 'overhead' ? 'Press T or V during a run to switch views.' :
      'WASD to move · Click for mouse look · ← → to turn · T or V to switch views';
  }

  function open(fromPause) {
    paused = fromPause;
    const selected = current();
    for (const el of choices) el.setAttribute('aria-pressed', String(el.dataset.graphics === selected));
    status.textContent = paused ? 'Switch graphics and stay paused.' : remastered ? 'All ten looks share your save. Choose a 3D style for camera controls.' : 'Storybook and Classic are free. Remastered unlocks eight more looks.';
    showCamera();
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
    if (!canPlay(target)) {
      status.textContent = options[target][0] + ' unlocks with the Remastered DLC. Storybook and Classic are free.';
      return;
    }
    if (target === current()) { close(); return; }
    audio.play('menuGo');
    if (reloads(target) || reloads(current())) {
      if (paused && !saveNow()) {
        status.textContent = 'Could not save. Your game is still paused here.';
        return;
      }
      const classic = window.slopDesktop ? '/index.html' : '/the-endgame-is-me/';
      const path = target === 'pixel' ? classic : '/the-endgame-is-3d/';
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

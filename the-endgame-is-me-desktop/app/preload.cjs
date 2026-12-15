// What the game can ask of the desktop shell: quitting (the title menu's Quit), fullscreen, and Steam achievements.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('slopDesktop', {
  platform: process.platform,
  quit: () => ipcRenderer.send('quit'),
  fullscreen: on => ipcRenderer.send('fullscreen', on),
  achieve: id => ipcRenderer.send('achieve', id),
  // the Remastered add-on (the 3D game): installed or not, which game this page is, and the title menu's switch
  // (no argument: the other one)
  has3d: (() => { try { return !!ipcRenderer.sendSync('has3d'); } catch { return false; } })(),
  hasRemastered: (() => { try { return !!ipcRenderer.sendSync('has-remastered'); } catch { return false; } })(),
  is3d: location.pathname.startsWith('/the-endgame-is-3d/'),
  mode: m => ipcRenderer.send('mode', m),
});

// Cloud saves. The game keeps everything (the run, best score, unlocks, settings, achievements) in localStorage, as on
// the website. That lives in Chromium's own database, which Steam can't sync safely, so a copy of all of it is kept in
// one plain file, cloud/save.json in the app's user data folder, and Steam Auto-Cloud syncs that file. The game itself
// knows nothing of this.
// On launch, before the game's scripts run: if the file is newer than what this machine last wrote or read (another
// computer played since, or this is a fresh install), it replaces localStorage. While playing, localStorage is copied
// to the file whenever it has changed (checked every few seconds, and on the way out).
const STAMP = '__cloudAt';
function snapshot() {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== STAMP) o[k] = localStorage.getItem(k); }
  return o;
}
let last = '';
try {
  const file = ipcRenderer.sendSync('cloud-load');   // { at, data } or null
  const mine = +localStorage.getItem(STAMP) || 0;
  if (file && file.data && typeof file.data === 'object' && file.at > mine) {
    localStorage.clear();
    for (const [k, v] of Object.entries(file.data)) if (typeof v === 'string') localStorage.setItem(k, v);
    localStorage.setItem(STAMP, String(file.at));
  }
  last = JSON.stringify(snapshot());
  if (!file && last !== '{}') last = '';   // nothing in the cloud yet but something here: write it straight away
} catch (e) { console.warn('cloud load', e.message); }
function flush(sync) {
  try {
    const now = JSON.stringify(snapshot());
    if (now === last) return;
    const at = Date.now(), msg = { at, json: now };
    if (sync) ipcRenderer.sendSync('cloud-save-sync', msg); else ipcRenderer.send('cloud-save', msg);
    localStorage.setItem(STAMP, String(at));
    last = now;
  } catch (e) { console.warn('cloud save', e.message); }
}
setInterval(() => flush(false), 4000);
window.addEventListener('DOMContentLoaded', () => flush(false));
window.addEventListener('beforeunload', () => flush(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(false); });

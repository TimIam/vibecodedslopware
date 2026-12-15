// The Endgame is Me, desktop (Steam) build: an Electron window around the browser game.
// The game is served from app://game/ (a standard, secure scheme), so its ES modules, localStorage and saves behave
// exactly as on the website, and saves live in this app's own user data folder.
const { app, BrowserWindow, protocol, net, shell, ipcMain, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const GAME = path.join(__dirname, 'game');
app.setName('The Endgame is Me');
// sound from the first frame: no "click to start" gate as in a browser
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Steam's Linux runtime can't keep chrome-sandbox setuid-root, and Electron refuses to start without it. The game only
// ever loads its own files from inside the app, so Chromium's sandbox is switched off there.
if (process.platform === 'linux') app.commandLine.appendSwitch('no-sandbox');
// Steam: achievements (and the overlay that shows them). Only when Steam itself launched the game (it sets SteamGameId /
// SteamAppId for whatever it starts), so the very same build run from Epic or itch never touches Steam; --steam forces
// it for testing. Anything that goes wrong just leaves the game without Steam: unlocks are still kept in the game's
// own save and handed over the next time Steam is there.
const STEAM_APP = 5629950;
let steam = null;
if (process.env.SteamGameId || process.env.SteamAppId || process.argv.includes('--steam')) {
  try {
    const sw = require('steamworks.js');
    steam = sw.init(STEAM_APP);
    sw.electronEnableSteamOverlay();
  } catch (e) { console.warn('Steam not available:', e.message); steam = null; }
}
// The Remastered add-on (the 3D game, a Steam DLC). It is not inside this app: Steam installs its folder, dlc3d/, next
// to the game for people who own it (see stage.mjs and the README). When the folder is there the title menu gains a
// Remastered / Classic item, and the game starts in whichever was played last. Both are served from app://game/, so
// they share one save. DLC3D_APP is the DLC's Steam app id: when Steam is running the game and the id is set, Steam
// is also asked whether the DLC is owned, so a copied folder is not enough.
const DLC3D_APP = 5866470;
function find3d() {
  const exe = path.dirname(process.execPath);
  // packaged: beside the executable (on a Mac, beside the .app); from source: beside app/
  const root = !app.isPackaged ? path.join(__dirname, '..') : process.platform === 'darwin' ? path.resolve(exe, '..', '..', '..') : exe;
  const dir = path.join(root, 'dlc3d');
  try { if (!fs.existsSync(path.join(dir, 'index.html'))) return null; } catch { return null; }
  if (steam && DLC3D_APP) { try { if (!steam.apps.isDlcInstalled(DLC3D_APP)) return null; } catch (e) { console.warn('DLC check:', e.message); } }
  return dir;
}
const DLC3D = process.argv.includes('--no-3d') ? null : find3d();
const FREE3D = path.join(__dirname, 'storybook');
const STORYBOOK = process.argv.includes('--no-3d') ? null :
  DLC3D || (fs.existsSync(path.join(FREE3D, 'index.html')) ? FREE3D : null);
const URL_2D = 'app://game/index.html', URL_3D = 'app://game/the-endgame-is-3d/index.html';
const is3d = url => String(url).startsWith('app://game/the-endgame-is-3d/');
// a file under one of the two roots, or null (never anything outside them)
const within = (root, rel) => { const f = path.normalize(path.join(root, rel)); return f === root || f.startsWith(root + path.sep) ? f : null; };
function fileFor(pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (p.startsWith('/the-endgame-is-3d/')) return STORYBOOK ? within(STORYBOOK, p.slice('/the-endgame-is-3d'.length)) : null;
  if (p.startsWith('/the-endgame-is-me/')) p = p.slice('/the-endgame-is-me'.length);   // the 3D game imports the rules from here
  return within(GAME, p);
}
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

// window settings (fullscreen or not, and the windowed size) kept beside the saves
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
function readPrefs() { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return { fullscreen: true, w: 1280, h: 760 }; } }
function writePrefs(p) { try { fs.writeFileSync(prefsFile(), JSON.stringify(p)); } catch {} }

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function create() {
  const prefs = readPrefs();
  win = new BrowserWindow({
    width: prefs.w, height: prefs.h, minWidth: 640, minHeight: 360, fullscreen: !!prefs.fullscreen,
    backgroundColor: '#0a0806', show: false, autoHideMenuBar: true, title: 'The Endgame is Me',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  const remember = () => { if (!win || win.isDestroyed()) return; const p = readPrefs(); p.fullscreen = win.isFullScreen(); if (!p.fullscreen && !win.isMaximized()) { const [w, h] = win.getSize(); p.w = w; p.h = h; } writePrefs(p); };
  win.on('enter-full-screen', remember); win.on('leave-full-screen', remember); win.on('resized', remember);
  // F11 and Alt+Enter toggle fullscreen (Cmd+Ctrl+F on a Mac comes from the app menu)
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11' || (i.key === 'Enter' && i.alt)) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
  });
  // links (the credits, say) open in the player's browser, never inside the game window
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  // which game is up is remembered (Remastered or Classic), so the next launch opens the same one
  win.webContents.on('did-navigate', (_e, url) => { if (!String(url).startsWith('app://game/')) return; const p = readPrefs(); const m = is3d(url) ? '3d' : '2d'; if (p.mode !== m) { p.mode = m; writePrefs(p); } });
  const want = process.argv.includes('--2d') ? '2d' : process.argv.includes('--3d') ? '3d' : prefs.mode ?? '3d';
  win.loadURL(STORYBOOK && want === '3d' ? (prefs.mode == null ? URL_3D + '?graphics=storybook' : URL_3D) : URL_2D);
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const u = new URL(req.url);
    let file = null;
    try { file = u.host === 'game' ? fileFor(u.pathname) : null; } catch { file = null; }
    if (!file) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('not found', { status: 404 }));
  });
  // a Mac needs an app menu for Cmd+Q, Cmd+H and fullscreen; elsewhere there is no menu bar at all
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'windowMenu' }]) : null);
  // cloud saves (see preload.cjs): one file Steam Auto-Cloud syncs, written whole to a temp file and renamed over the
  // old one, so a crash mid-write never leaves half a save
  const cloudFile = () => path.join(app.getPath('userData'), 'cloud', 'save.json');
  ipcMain.on('cloud-load', e => { try { const o = JSON.parse(fs.readFileSync(cloudFile(), 'utf8')); e.returnValue = o && o.data ? o : null; } catch { e.returnValue = null; } });
  const cloudWrite = m => {
    try {
      if (!m || typeof m.json !== 'string' || !Number.isFinite(m.at)) return;
      const f = cloudFile(), tmp = f + '.tmp';
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(tmp, `{"at":${m.at},"data":${m.json}}`);
      fs.renameSync(tmp, f);
    } catch (e) { console.warn('cloud write', e.message); }
  };
  ipcMain.on('cloud-save', (_e, m) => cloudWrite(m));
  ipcMain.on('cloud-save-sync', (e, m) => { cloudWrite(m); e.returnValue = true; });
  ipcMain.on('quit', () => app.quit());
  // the Remastered add-on: is it installed, and the title menu's switch between the 3D and the 2D game
  ipcMain.on('has3d', e => { e.returnValue = !!STORYBOOK; });
  ipcMain.on('has-remastered', e => { e.returnValue = !!DLC3D; });
  ipcMain.on('mode', (_e, m) => {
    if (!win || win.isDestroyed()) return;
    const to3d = m === '3d' || m === '2d' ? m === '3d' : !is3d(win.webContents.getURL());
    if (to3d && !STORYBOOK) return;
    win.loadURL(to3d ? URL_3D : URL_2D);
  });
  ipcMain.on('fullscreen', (_e, on) => win?.setFullScreen(on == null ? !win.isFullScreen() : !!on));
  // an achievement earned in the game (API names as in Steamworks); Steam itself ignores one it already has
  ipcMain.on('achieve', (_e, id) => { try { if (typeof id === 'string' && /^[A-Z0-9_]{1,64}$/.test(id)) steam?.achievement.activate(id); } catch (e) { console.warn('achievement', id, e.message); } });
  create();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

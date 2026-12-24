// Draws slop-files/logo.jpg: node tools/slop-files-logo.cjs   (needs playwright-core and Chrome or Edge)
const path = require('path');
const { chromium } = require('playwright-core');
const drip = (x, y, len, w) => `<path d="M${x - w} ${y} C${x - w / 3} ${y + 14} ${x - w / 2} ${y + len - w} ${x - w / 2} ${y + len} a${w / 2} ${w / 2} 0 0 0 ${w} 0 C${x + w / 2} ${y + len - w} ${x + w / 3} ${y + 14} ${x + w} ${y} Z"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs>
  <radialGradient id="fog" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#1d3326"/><stop offset=".55" stop-color="#0a110d"/><stop offset="1" stop-color="#000"/></radialGradient>
  <filter id="rough" x="-20%" y="-20%" width="140%" height="150%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="11" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="glow" x="-40%" y="-40%" width="180%" height="190%"><feGaussianBlur stdDeviation="16" result="b"/><feFlood flood-color="#8dffb0" flood-opacity=".75"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.6" fill="#000" opacity=".35"/></pattern>
</defs>
<rect width="1280" height="720" fill="url(#fog)"/>
<g filter="url(#glow)"><g filter="url(#rough)" fill="#eefcf0" font-family="'Courier New',monospace" font-weight="700">
  <text x="262" y="178" font-size="84" letter-spacing="14">THE</text>
  <text x="640" y="462" font-size="330" text-anchor="middle" font-family="'Bahnschrift','Arial Narrow',Impact,sans-serif" textLength="780" lengthAdjust="spacingAndGlyphs">SLOP</text>
  <text x="1030" y="592" font-size="108" letter-spacing="22" text-anchor="end">FILES</text>
  ${drip(290, 452, 120, 17)}${drip(505, 452, 62, 13)}${drip(770, 448, 34, 11)}${drip(905, 440, 46, 12)}
</g></g>
<rect width="1280" height="720" fill="url(#scan)"/>
</svg>`;
(async () => {
  let browser;
  try { browser = await chromium.launch({ channel: 'chrome' }); } catch { browser = await chromium.launch({ channel: 'msedge' }); }
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  await page.screenshot({ path: path.join(__dirname, '..', 'slop-files', 'logo.jpg'), type: 'jpeg', quality: 84 });
  await browser.close();
})();

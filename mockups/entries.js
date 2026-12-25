// The mockups, newest first: add a new entry to the TOP of ENTRIES. Each one carries the facts shown beside it: when
// it was made (and the time zone), the projects it covers, the prompt that asked for it, and the version current then.

const FULL_PROMPT_2026_12_07 = `Let's make some changes and lets try to be proactive when we can be.

On the Steam page, let's remove "Single-player. Keyboard and mouse." from under About This Game.
On the right sidebar, check the box that Steam Deck is supported. Indicate "full controller support" for Xbox controllers.

Create a mockup of appropriate Playstation controller controls in a new password-gated webpage, vibecodedslopware.com/mockups that I may select which one replaces the current 16-bit Level 6 track. Make the password 111111—it is not supposed to be secure, it's only to keep out webcrawlers. When adding new material to this page, put it at the top of the column, and put information on the side including date and time created, the time zone for the time, what projects it covers, what prompt was used, and what the then-current version was (these changes are, as usual, specifically for the desktop and website versions).

For the 16-bit music of Level 6, let's start over. Avoid using the Urban Renewal (Cello or 16-bit) track as a basis. Use your creativity to make 4 new tracks that fit the theme of destroying urban sprawl. Aim for an intensity between 8.0 and 9.0, an epicness between 5.0 and 8.0, a creepiness between 2.0 and 5.0, and a calmness between 0.6 and 3.0. Put these tracks up on /mockups like the controls mockup.`;

const ENDGAME = 'The Endgame is Me: desktop (Steam, Epic, itch) and website';
const VERSION = 'The Endgame is Me v36 on the website. The store builds of the same code: Steam build 27177921, Epic 35-win-1, itch 35';

const PROMPT_2026_12_08 = `when i said i wanted mockups of playstation controllers, I wanted to see what the button labels would look like in-game.

Also, go with Rezoned to Rubble for Level 6`;

function pitConcepts(el) {
  const root='./pit-crew-2027/';
  const shots=[
    ['crew','Brightwater Racing','Top row, from left • Mags, Toby, Big Lou and Dev. Bottom row • Pip, Nico (#7), Sanna (#11) and Hargreaves.'],
    ['river','01  /  Fly fishing','Follow the arc of Mags’s line to the trout. The bend in the rod echoes the casting meter.'],
    ['arcade','02  /  The arcade','Watch Toby, Big Lou and Pip through the glass as the claw closes on a tiny Brightwater.'],
    ['snooker','03  /  Snooker','Get down to table height with Hargreaves for the final aim.'],
    ['jetski','04  /  Jet skis','Chase Sanna through the buoys with the camera just above Nico’s wake.'],
    ['hike','05  /  Hiking','Look past Dev’s shoulder to pick out the path down to the loch.']
  ];
  el.innerHTML = '<p class="lede">Portrait and Summer Shutdown concepts. Select a still for the full-size image.</p>';
  for(const [key,title,caption] of shots){
    const box=document.createElement('div');
    box.className='pair';
    box.innerHTML='<h3>'+title+'</h3><figure><a href="'+root+key+'.png"><img loading="lazy" src="'+root+key+'.png" alt="'+caption+'"></a><figcaption>'+caption+'</figcaption></figure>';
    el.append(box);
  }
  const link=document.createElement('a');link.href=root+'prompts.txt';link.textContent='Image generation prompts';el.append(link);
}

const CROWD_PROMPT = `I think it should be like a Kanban board, but you're creative — figure out if that's a good one, or make two others you recommend that might be better.`;
const CROWD_FULL = `Can you spin up an agent to show me what kind of visual design you plan on going with? Have it orchestrate that part, and then I'll approve one of the three recommendations. ${CROWD_PROMPT}

Can you do some sort of slopification, where the design of the page should be AI slop, like the homepage or the slop, the ball mascot that we have.

(Spoken on a voice call, so this is a transcription. Crowd Slop: a public idea board where people sign in with Google, post game ideas and upvote them; Tim approves, rejects or bans; approved ideas go to Claude Code to build.)`;

const CROWD_LOOKS = [
  ['a', 'A · The slop line (the Kanban board)', 'Tim’s idea, slopified. Four tin vats with goo pouring over the rims, one per stage: Open (the hopper), Approved (ladled out), Building (on the stove) and Shipped (served), with Down the drain folded away at the end. Every vote button is the home page’s slop bucket, and it fills up as votes come in. Good for seeing everything at once. Weaker for voting: the ranking lives in one column, and on a phone you can only see one stage at a time (tabs).'],
  ['b', 'B · High slop scores (an arcade leaderboard)', 'An arcade high-score table on a green CRT. The default tab is a ranked list of open ideas (1ST, 2ND, 3RD), each with a ladle button (a bucket that fills with votes) and a Slop-o-meter that measures votes in litres. A strip of four bucket counters and a scrolling marquee show what is queued, bubbling and served. Recommended: voting and ranking are the whole point, a list works best on a phone, and the pipeline is still one glance away.'],
  ['c', 'C · The vat (ideas float in slop)', 'Open ideas are blobs floating in one big vat of goo. Each vote is a bubble of air, so the most-voted idea floats up to the surface, where Tim skims it off. The kitchen beside the vat follows it along: the ladle (queued for Claude), the stove (being built), served bowls (shipped) and the drain. The most charming of the three and very clear about which idea is on top, but the blob shapes give up some room for text.'],
];
function crowdBody(el) {
  const dir = './crowd-slop/';
  el.insertAdjacentHTML('beforeend', `<p class="sub">Three looks for Crowd Slop, the idea board coming at /crowd/. Each one is slopified: it borrows the home page’s slop bucket (same pixels, same goo palette) and makes the slop part of how you vote. Each mockup works: click the vote buttons, and use the <b>Preview as</b> switch in the corner to see it signed out, signed in, or as admin with the Approve, Reject and Ban buttons. The ideas and names are made up.</p>` +
    CROWD_LOOKS.map(([k, t, pitch]) => `<div class="pair"><h3>${t}</h3><div class="two">
      <figure><a href="${dir}shots/${k}-desktop.png"><img loading="lazy" src="${dir}shots/${k}-desktop.png" alt="${t}, desktop"></a><figcaption>Desktop, signed in · <a href="${dir}shots/${k}-desktop-admin.png">admin view</a></figcaption></figure>
      <figure><a href="${dir}shots/${k}-phone.png"><img loading="lazy" src="${dir}shots/${k}-phone.png" alt="${t}, phone" style="max-height:640px;object-fit:cover;object-position:top"></a><figcaption>Phone (390 wide)</figcaption></figure></div>
      <p class="note">${pitch} <a href="${dir}${k}.html">Open the live mockup →</a></p></div>`).join('') +
    `<p class="choice on">To pick one, tell Claude: <code>Use look A</code>, <code>B</code> or <code>C</code> for Crowd Slop. Mixing is fine too, for example “B, but with C’s vat for the open ideas”.</p>`);
}

const ENTRIES = [
  {
    id: 'crowd-slop-looks',
    title: 'Crowd Slop: three looks',
    created: '2026-12-17 07:08', zone: 'MST (Mountain Standard Time, UTC−7)',
    projects: 'Website',
    version: 'Crowd Slop is not built yet (the page at /crowd/ was being built alongside)',
    outcome: 'Tim picked B, High slop scores, on 2026-12-17. It became the real page at /crowd/.',
    prompt: CROWD_PROMPT,
    full: CROWD_FULL,
    body: crowdBody,
  },
  {
    id:'pit-crew-2027',title:'Pit Crew 2027 · Faces and days off',
    created:'2026-12-11 17:48',zone:'MST (Mountain Standard Time, UTC−7)',
    projects:'Pit Crew 2027 · Website',version:'v1, before the crew animation update',
    prompt:"Design a contact sheet for 3d avatars in the new style, based on the avatars of Pit Crew '26.",
    full:"Design a contact sheet for 3d avatars in the new style, based on the avatars of Pit Crew '26. Make some static images for midseason vacation minigame visual replacement ideas. Put these in vibecodedslopware.com/mockups",
    body:pitConcepts,
  },
  {
    id: 'endgame-ps-labels',
    title: 'The Endgame is Me: PlayStation button labels, in the game',
    created: '2026-12-08 01:52', zone: 'MST (Mountain Standard Time, UTC−7)',
    projects: ENDGAME,
    version: 'The Endgame is Me v36 on the website (v37, with Rezoned to Rubble on Level 6, was being released alongside). Store builds: Steam 27177921, Epic 35-win-1, itch 35',
    prompt: 'when i said i wanted mockups of playstation controllers, I wanted to see what the button labels would look like in-game.',
    full: PROMPT_2026_12_08,
    body: labelsBody,
  },
  {
    id: 'endgame-ps-controls',
    title: 'The Endgame is Me: PlayStation controller controls',
    created: '2026-12-07 06:58', zone: 'MST (Mountain Standard Time, UTC−7)',
    projects: ENDGAME, version: VERSION,
    prompt: 'Create a mockup of appropriate Playstation controller controls in a new password-gated webpage, vibecodedslopware.com/mockups',
    full: FULL_PROMPT_2026_12_07,
    body: controlsBody,
  },
  {
    id: 'endgame-level6',
    title: 'The Endgame is Me: four new 16-bit Level 6 tracks',
    created: '2026-12-07 06:52', zone: 'MST (Mountain Standard Time, UTC−7)',
    projects: ENDGAME, version: VERSION,
    prompt: 'For the 16-bit music of Level 6, let\'s start over. Avoid using the Urban Renewal (Cello or 16-bit) track as a basis. Use your creativity to make 4 new tracks that fit the theme of destroying urban sprawl. Aim for an intensity between 8.0 and 9.0, an epicness between 5.0 and 8.0, a creepiness between 2.0 and 5.0, and a calmness between 0.6 and 3.0.',
    full: FULL_PROMPT_2026_12_07,
    body: level6Body,
    outcome: 'Tim picked Rezoned to Rubble on 2026-12-08. It replaced Urban Renewal (16-bit) on Level 6 in v37.',
  },
];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function render(root) {
  root.innerHTML = '';
  for (const e of ENTRIES) {
    const sec = document.createElement('section');
    sec.className = 'entry'; sec.id = e.id;
    sec.innerHTML = `<div class="main"><h2>${esc(e.title)}</h2></div>
      <aside class="facts"><dl>
        <dt>Created</dt><dd>${esc(e.created)}</dd>
        <dt>Time zone</dt><dd>${esc(e.zone)}</dd>
        <dt>Projects</dt><dd>${esc(e.projects)}</dd>
        <dt>Version then</dt><dd>${esc(e.version)}</dd>${e.outcome ? `
        <dt>Outcome</dt><dd>${esc(e.outcome)}</dd>` : ''}
        <dt>Prompt</dt><dd><blockquote>${esc(e.prompt)}</blockquote>
          <details><summary>Whole prompt</summary><blockquote>${esc(e.full)}</blockquote></details></dd>
      </dl></aside>`;
    root.appendChild(sec);
    e.body(sec.querySelector('.main'));
  }
}

// ------------------------------------------------------------------------------------------------ PS labels in the game

// real screenshots of the game, Xbox names on the left, PlayStation names on the right (branch endgame-ps-labels)
const LABEL_SHOTS = [
  ['The ability bar, default buttons', 'hud', 'hud', 'What you see all game. The triggers and bumpers just change names: LT RT LB RB become L2 R2 L1 R1. R3 and L3 are the same on both.', true],
  ['The ability bar, with abilities moved onto the face buttons', 'faces-hud', 'faces-hud', 'Only if you rebind something onto them. The pixel font had no shapes for these, so ✕ ○ □ △ are new 5×5 glyphs in their usual colours.', true],
  ['In play', 'play', 'play', 'The same bar at the size it really is.'],
  ['Controls', 'controls', 'faces-controls', 'Every controller row uses the PlayStation names. New: a Button names choice (Automatic, Xbox, PlayStation). The notes under it say Create, not Select.'],
  ['Handbook', 'faces-handbook', 'faces-handbook', 'The key list follows whatever is bound. Here the face buttons are in use, to show the coloured symbols in the menus.'],
  ['Defeated', 'faces-over', 'faces-over', 'The hint at the bottom: “Reset is whenever you press ✕.”'],
];
function labelsBody(el) {
  const dir = './endgame-ps-labels/';
  el.insertAdjacentHTML('beforeend', `<p class="sub">Screenshots of the actual game, not drawings: the same moments with Xbox names on the left and PlayStation names on the right, from a build that has both. Nothing here is live: it is built and waiting on a branch.</p>` +
    LABEL_SHOTS.map(([t, x, p, note, small]) => `<div class="pair${small ? ' small' : ''}"><h3>${t}</h3><div class="two">
      <figure><img src="${dir}xbox-${x}.png" alt="${t}, Xbox names" loading="lazy"><figcaption>Xbox names</figcaption></figure>
      <figure><img src="${dir}ps-${p}.png" alt="${t}, PlayStation names" loading="lazy"><figcaption>PlayStation names</figcaption></figure></div>
      <p class="note">${note}</p></div>`).join('') +
    `<h3>How it picks</h3><ul class="how">
      <li><b>Automatic</b> (the default): PlayStation names when the controller says it is a Sony pad (vendor 054c, DualSense, DualShock), Xbox names for everything else.</li>
      <li><b>Under Steam</b>, Steam Input can hand the game a PlayStation pad dressed up as an Xbox one, and then Automatic shows Xbox names. That is why there is a manual choice; it has not been tried with a real DualSense yet.</li>
      <li>Create is Select (fullscreen), Options is Start (pause), and the PS button is left to the system. The touchpad is not used.</li>
      <li>Once it ships, the Steam store page can claim PlayStation controller support too.</li>
    </ul>
    <p class="choice on">To ship it, tell Claude: <code>Ship the PlayStation labels.</code> To change them first, say what to change.</p>`);
}

// ------------------------------------------------------------------------------------------------ Level 6 music

const TARGET = { intensity: [8, 9], epicness: [5, 8], creepiness: [2, 5], calmness: [0.6, 3] };
const PICK_KEY = 'slop.mockups.endgame-level6.pick';

async function level6Body(el) {
  const dir = 'endgame-level6/';
  const data = await fetch(dir + 'ratings.json').then(r => r.json());
  const picked = localStorage.getItem(PICK_KEY);
  const bars = r => Object.entries(TARGET).map(([q, [lo, hi]]) => `
    <div class="rate"><span>${q[0].toUpperCase() + q.slice(1)}</span>
      <div class="track" title="target ${lo} to ${hi}"><div class="band" style="left:${lo * 10}%;width:${(hi - lo) * 10}%"></div><div class="val" style="left:${r[q] * 10}%"></div></div>
      <b>${r[q].toFixed(1)}</b></div>`).join('');
  const players = id => `
    <div class="lbl">Exploring (two loops)</div><audio controls preload="none" src="${dir}${id}-explore.mp3"></audio>
    <div class="lbl">In a fight (the combat layer faded in)</div><audio controls preload="none" src="${dir}${id}-fight.mp3"></audio>`;
  el.insertAdjacentHTML('beforeend', `
    <p class="sub">Four new pieces for the 16-bit score's Level 6, written from scratch for tearing down urban sprawl. None of them uses Urban Renewal (cello or 16-bit). Each was rated by the game's own rater (tools/sfc-rate.mjs) with it in Level 6's place, so these are the numbers it would really get. The green band on each bar is the target; the tick is the score. All four land inside every band.</p>
    <div class="cands">
      ${data.candidates.map(c => `
        <article class="cand${picked === c.id ? ' picked' : ''}" data-id="${c.id}">
          <div>
            <h3>${esc(c.name)}</h3>
            <div class="meta">${esc(c.key)} · ${c.bpm} bpm · ${c.seconds.toFixed(1)} s loop</div>
            <p>${esc(c.desc)}</p>
            ${players(c.id)}
          </div>
          <div>${bars(c)}<button class="btn pick" type="button">${picked === c.id ? 'Picked for Level 6' : 'Pick for Level 6'}</button></div>
        </article>`).join('')}
      <article class="cand ref">
        <div>
          <h3>For comparison: Urban Renewal (16-bit), on Level 6 now</h3>
          <div class="meta">B minor · 186 bpm · the one being replaced</div>
          ${players('renewal')}
        </div>
        <div>${bars(data.current)}</div>
      </article>
    </div>
    <div class="choice" id="l6choice"></div>
    <p class="note">What changes with any of them: swapping Urban Renewal out moves every rating a little (the scores are relative to the whole score), and the rater then puts Climb on level 4 and The Figure in the Fog on level 5, the other way round from now. Levels 1 to 7 still get less calm every level, and none is calmer than 5. Wrath of the Old Stone stays on level 7.</p>`);
  const choice = el.querySelector('#l6choice');
  const say = id => {
    const c = data.candidates.find(x => x.id === id);
    choice.classList.toggle('on', !!c);
    if (c) choice.innerHTML = `Picked: <b>${esc(c.name)}</b>. Saved in this browser only, so tell Claude: <code>Use ${esc(c.name)} for Level 6.</code>`;
  };
  say(picked);
  el.querySelectorAll('.cand[data-id]').forEach(card => card.querySelector('.pick').addEventListener('click', () => {
    const id = card.dataset.id;
    localStorage.setItem(PICK_KEY, id);
    el.querySelectorAll('.cand[data-id]').forEach(o => { const on = o.dataset.id === id; o.classList.toggle('picked', on); o.querySelector('.pick').textContent = on ? 'Picked for Level 6' : 'Pick for Level 6'; });
    say(id);
  }));
  // one track at a time
  el.addEventListener('play', e => el.querySelectorAll('audio').forEach(a => { if (a !== e.target) a.pause(); }), true);
}

// ------------------------------------------------------------------------------------------------ PS controls

const PAD_SVG = `
<svg viewBox="0 0 900 430" role="img" aria-label="A PlayStation-style controller with each button labelled with what it does in The Endgame is Me">
  <g transform="translate(70,0)">
    <rect class="part" x="140" y="88" width="110" height="18" rx="9"/><text x="195" y="101" text-anchor="middle">L2</text>
    <rect class="part" x="140" y="110" width="110" height="14" rx="7"/><text x="195" y="121" text-anchor="middle" font-size="11">L1</text>
    <rect class="part" x="510" y="88" width="110" height="18" rx="9"/><text x="565" y="101" text-anchor="middle">R2</text>
    <rect class="part" x="510" y="110" width="110" height="14" rx="7"/><text x="565" y="121" text-anchor="middle" font-size="11">R1</text>
    <path class="shell" d="M200 128 Q380 108 560 128 Q640 138 662 210 Q692 322 652 362 Q615 392 580 352 L530 292 Q380 278 230 292 L180 352 Q145 392 108 362 Q68 322 98 210 Q120 138 200 128 Z"/>
    <rect class="part" x="300" y="128" width="160" height="70" rx="12"/><text x="380" y="168" text-anchor="middle" class="dim">touchpad</text>
    <rect class="part" x="262" y="140" width="22" height="10" rx="5"/><rect class="part" x="476" y="140" width="22" height="10" rx="5"/>
    <path class="part" d="M190 180 h20 v15 h15 v20 h-15 v15 h-20 v-15 h-15 v-20 h15 Z"/>
    <circle class="part" cx="560" cy="175" r="14"/><text x="560" y="180" text-anchor="middle">△</text>
    <circle class="part" cx="590" cy="205" r="14"/><text x="590" y="210" text-anchor="middle">○</text>
    <circle class="part" cx="560" cy="235" r="14"/><text x="560" y="240" text-anchor="middle">✕</text>
    <circle class="part" cx="530" cy="205" r="14"/><text x="530" y="210" text-anchor="middle">□</text>
    <circle class="part" cx="300" cy="262" r="28"/><circle class="part" cx="300" cy="262" r="16"/>
    <circle class="part" cx="460" cy="262" r="28"/><circle class="part" cx="460" cy="262" r="16"/>
    <circle class="part" cx="380" cy="252" r="9"/><text x="380" y="256" text-anchor="middle" font-size="9">PS</text>
  </g>
  <!-- left callouts -->
  <path class="lead" d="M10 62 H120 L213 97"/><circle class="dot" cx="213" cy="97" r="3"/><text x="10" y="56"><tspan font-weight="700">L2</tspan>  Swipe (hold to keep swiping)</text>
  <path class="lead" d="M10 132 H150 L213 117"/><circle class="dot" cx="213" cy="117" r="3"/><text x="10" y="126"><tspan font-weight="700">L1</tspan>  Stomp</text>
  <path class="lead" d="M10 172 H230 L343 146"/><circle class="dot" cx="343" cy="146" r="3"/><text x="10" y="166"><tspan font-weight="700">Create</tspan>  Fullscreen</text>
  <path class="lead" d="M10 212 H180 L262 205"/><circle class="dot" cx="262" cy="205" r="3"/><text x="10" y="206"><tspan font-weight="700">D-pad</tspan>  Move (and menus)</text>
  <path class="lead" d="M10 300 H250 L370 262"/><circle class="dot" cx="370" cy="262" r="3"/><text x="10" y="294"><tspan font-weight="700">L3</tspan> (press the stick)  Roar / Shake</text>
  <path class="lead" d="M10 340 H270 L360 285"/><circle class="dot" cx="360" cy="285" r="3"/><text x="10" y="334"><tspan font-weight="700">Left stick</tspan>  Move</text>
  <!-- right callouts -->
  <path class="lead" d="M890 62 H780 L687 97"/><circle class="dot" cx="687" cy="97" r="3"/><text x="890" y="56" text-anchor="end"><tspan font-weight="700">R2</tspan>  Fire Breath</text>
  <path class="lead" d="M890 132 H780 L687 117"/><circle class="dot" cx="687" cy="117" r="3"/><text x="890" y="126" text-anchor="end"><tspan font-weight="700">R1</tspan>  4th ability slot</text>
  <path class="lead" d="M890 172 H680 L557 146"/><circle class="dot" cx="557" cy="146" r="3"/><text x="890" y="166" text-anchor="end"><tspan font-weight="700">Options</tspan>  Pause</text>
  <path class="lead" d="M890 212 H700 L675 205"/><circle class="dot" cx="675" cy="205" r="3"/><text x="890" y="206" text-anchor="end"><tspan font-weight="700">✕</tspan> select  <tspan font-weight="700">○</tspan> back  <tspan class="dim">(menus)</tspan></text>
  <path class="lead" d="M890 252 H700 L628 205"/><text x="890" y="246" text-anchor="end"><tspan font-weight="700">□ △</tspan>  <tspan class="dim">free: bind anything to them</tspan></text>
  <path class="lead" d="M890 300 H650 L530 262"/><circle class="dot" cx="530" cy="262" r="3"/><text x="890" y="294" text-anchor="end"><tspan font-weight="700">R3</tspan> (press the stick)  5th ability</text>
  <path class="lead" d="M890 340 H630 L540 285"/><circle class="dot" cx="540" cy="285" r="3"/><text x="890" y="334" text-anchor="end"><tspan font-weight="700">Right stick</tspan>  Face / aim</text>
  <!-- centre -->
  <path class="lead" d="M450 24 V128"/><circle class="dot" cx="450" cy="128" r="3"/><text x="450" y="18" text-anchor="middle"><tspan font-weight="700">Touchpad press</tspan>  Pause too <tspan class="dim">(new)</tspan></text>
  <path class="lead" d="M450 262 V400"/><circle class="dot" cx="450" cy="262" r="3"/><text x="450" y="418" text-anchor="middle"><tspan font-weight="700">PS button</tspan>  <tspan class="dim">left to the system</tspan></text>
</svg>`;

function controlsBody(el) {
  const row = (ps, xb, what, note = '') => `<tr><td><span class="glyph">${ps}</span>${note}</td><td class="dim">${xb}</td><td>${what}</td></tr>`;
  el.insertAdjacentHTML('beforeend', `
    <p class="sub">The game already plays fully on a controller, with the same default layout on every pad. This is what it would look like on a PlayStation controller (DualSense or DualShock 4): the same buttons in the same places, but every label in the game written the PlayStation way (✕ ○ □ △, L1 R1 L2 R2, Create, Options) instead of A B X Y, LB RB LT RT, Select, Start.</p>
    <div class="pad">${PAD_SVG}</div>
    <table class="map">
      <tr><th>PlayStation</th><th>Shown now (Xbox names)</th><th>Does</th></tr>
      ${row('L2', 'LT', 'Swipe, slot 1 (hold to keep swiping)')}
      ${row('R2', 'RT', 'Fire Breath, slot 2')}
      ${row('L1', 'LB', 'Stomp, slot 3. Turns pages in the Humanstiary')}
      ${row('R1', 'RB', 'Slot 4: the first ability you buy. Turns pages in the Humanstiary')}
      ${row('R3', 'R3', 'Slot 5')}
      ${row('L3', 'L3', 'Roar, or Shake while a hero is in your fur')}
      ${row('Options', 'Start', 'Pause and resume; starts the game from the title')}
      ${row('Touchpad', 'none', 'Pause too, the way most PlayStation games use it', '<span class="new">NEW</span>')}
      ${row('Create', 'Select', 'Fullscreen (cannot be rebound)')}
      ${row('✕', 'A', 'Select in menus (cannot be rebound)')}
      ${row('○', 'B', 'Back in menus (cannot be rebound)')}
      ${row('□ △', 'X Y', 'Free by default: anything can be bound to them in Controls')}
      ${row('Left stick', 'Left stick', 'Move (or Turn and walk, in Controls). Walks the menus')}
      ${row('Right stick', 'Right stick', 'Face / aim, steers Lightning Beam. Also walks the menus')}
      ${row('D-pad', 'D-pad', 'Move, unless something is bound to it. Walks the menus')}
    </table>
    <h3>The ability bar, on a PlayStation controller</h3>
    <div class="hud">
      <div class="slot">Swipe<span>L2</span></div><div class="slot">Fire<br>Breath<span>R2</span></div><div class="slot">Stomp<span>L1</span></div>
      <div class="slot">Zoomies<span>R1</span></div><div class="slot">Ice<br>Floor<span>R3</span></div><div class="slot roar">Roar<span>L3</span></div>
    </div>
    <p class="note">Today the same bar reads LT, RT, LB, RB, R3 and L3 whichever controller is plugged in.</p>
    <h3>What building it would take</h3>
    <ul class="how">
      <li>Tell the pads apart by the name the browser gives them (Sony's vendor id 054c, or "DualSense", "DualShock", "Wireless Controller"), and show PlayStation names whenever one is in use. Rebinding, saves and the layout itself do not change.</li>
      <li>Add the touchpad press (button 17 on a PlayStation pad) as a second Pause.</li>
      <li>On Steam: Steam Input may hand the game a PlayStation pad dressed as an Xbox one, and then the game would show Xbox names. The game would need Steam's own controller-type check to name it right there, so that part wants a test on a real DualSense with Steam running.</li>
    </ul>`);
}

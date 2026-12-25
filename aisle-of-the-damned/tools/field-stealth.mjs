// node tools/multiplayer.mjs --simulate --field --stealth
// Two isolated clients. Walk via click-to-move and use the actual hotkeys.
import assert from 'node:assert/strict';

async function wait(p, predicate, arg, timeout = 8000) {
  await p.page.waitForFunction(predicate, arg, { timeout, polling: 65 }).catch(async () => {
    const detail = await p.page.evaluate(() => {
      const { G } = window.__ad;
      return { mode:G.mode, zone:G.zoneId, x:G.hero.x, z:G.hero.z, face:G.hero.face, hp:G.hero.hp,
        hidden:G.pvp?.hidden, fight:G.pvp?.active, message:document.querySelector('.duel-notice')?.textContent,
        nearby:document.querySelector('#pvp-nearby')?.innerText, info:document.querySelector('#combat-info')?.innerText };
    });
    throw Error(p.spec.name + ' timed out ' + predicate.toString().slice(0,110) + ' ' + JSON.stringify(detail));
  });
}
async function walk(p,x) {
  await p.page.evaluate(x => { window.__ad.G.moveTo = {x,z:0,range:.22}; },x);
  await wait(p,x => {
    const { G } = window.__ad;
    return !G.moveTo && Math.hypot(G.hero.x-x,G.hero.z)<.3 && G.pvp.canHide;
  },x,22000);
}
const invisible = (p,other) => wait(p,id => {
  const { G } = window.__ad;
  return !G.others.some(o=>o.id===id) && !G.pvp.fieldPeers().some(o=>o.id===id) &&
    !G.world.ents.some(e=>e.peerId===id) && !document.querySelector('[data-attack="'+id+'"]');
},other.id,4000);
const hp = (p,mine,theirs) => wait(p,([mine,theirs]) => {
  const { G } = window.__ad;
  return G.pvp.active && !G.pvp.hidden && G.hero.hp === mine && G.target?.hp === theirs &&
    document.querySelector('[data-pvp="backstab"] b')?.textContent === 'Garrote';
},[mine,theirs]);

export async function exercise(a,b,mark) {
  await Promise.all([walk(a,30),walk(b,32)]);
  await wait(a,id => document.querySelector('[data-attack="'+id+'"]') && window.__ad.G.others.some(o=>o.id===id && o.x>31.7),b.id);
  await wait(b,id => document.querySelector('[data-attack="'+id+'"]'),a.id);
  mark('stealth','Both players walked out of the safe plaza and can see and attack each other');
  await a.page.keyboard.press('2');
  await wait(a,id => window.__ad.G.pvp.aim?.id===id && document.querySelector('#skillbar [data-skill="Backstab"].rear-ready'),b.id);
  await invisible(b,a);
  await a.page.keyboard.press('1');
  await Promise.all([hp(a,100,76),hp(b,76,100)]);
  mark('stealth','Hidden opener disappeared from the other player’s world, then revealed on Backstab. Both see 100 vs 76 HP');
  const icon = await b.page.locator('[data-pvp="backstab"] i').evaluate(el=>el.firstElementChild.outerHTML);
  await b.page.keyboard.press('2');
  await wait(b,()=>window.__ad.G.pvp.hidden && document.querySelector('[data-pvp="ambush"] .duel-detail')?.textContent.includes('rear arc'));
  assert.notEqual(await b.page.locator('[data-pvp="ambush"] i').evaluate(el=>el.firstElementChild.outerHTML),icon);
  await invisible(a,b);
  await b.page.keyboard.press('1');
  await wait(b,()=>window.__ad.G.pvp.hidden && document.querySelector('.duel-notice')?.textContent.includes('behind'));
  await walk(b,28);
  await wait(b,()=>document.querySelector('[data-pvp="ambush"].rear-ready'));
  await b.page.keyboard.press('1');
  await Promise.all([hp(a,76,76),hp(b,76,76)]);
  mark('stealth','In combat, the other player hid, retained stealth on a frontal attempt, moved behind and hit for 24. Both see 76 vs 76 HP');
  await wait(a,()=>!document.querySelector('[data-pvp="backstab"]').disabled);
  await a.page.keyboard.press('1');
  await Promise.all([hp(a,76,60),hp(b,60,76)]);
  mark('stealth','Garrote returned on the same key after the shared cooldown. Both see 76 vs 60 HP');
  // Gathering gives a hidden player away at once, on every screen.
  // The other two stealth versions, as openers: the poison keeps its user hidden, the punch does not.
  await wait(a,()=>!window.__ad.G.pvp.active && !window.__ad.G.pvp.cooldown,null,40000);
  await wait(b,()=>!window.__ad.G.pvp.active,null,20000);
  await a.page.keyboard.press('2');
  await wait(a,()=>window.__ad.G.pvp.hidden);
  await invisible(b,a);
  assert.deepEqual(await a.page.evaluate(()=>{ const G=window.__ad.G, r=G.gather(G.zone.nodes.find(n=>n.kind==='mushroom' && G.nodeReady(n)).id); return [r.ok,G.hero.stealthed]; }),[true,false]);
  await wait(b,id=>window.__ad.G.others.some(o=>o.id===id && o.x!==null),a.id,3000);
  assert.equal(await a.page.evaluate(()=>window.__ad.G.pvp.hidden),false);
  mark('stealth','Picking a mushroom while hidden brought its picker back on the other player’s screen');
  await wait(a,()=>!window.__ad.G.pvp.cooldown,null,40000);
  await a.page.keyboard.press('2');
  await wait(a,id => window.__ad.G.pvp.aim?.id===id && document.querySelector('#skillbar [data-skill="Sweet Dreams"]:not(.locked)'),b.id);
  await a.page.keyboard.press('4');
  await wait(b,()=>window.__ad.G.pvp.active && window.__ad.G.hero.hp===100 && document.querySelector('.duel-feed')?.textContent.includes('Something sweet'));
  await wait(a,()=>window.__ad.G.pvp.hidden && document.querySelector('[data-pvp="sucker_punch"] b')?.textContent==='Sucker Punch');
  await invisible(b,a);
  await wait(a,()=>!document.querySelector('[data-pvp="basic"]').disabled);
  await a.page.keyboard.press('5');      // the ward after a stun keeps Sucker Punch off a sleeper
  await Promise.all([hp(a,100,87),hp(b,87,100)]);
  await wait(a,()=>document.querySelector('[data-pvp="sucker_punch"] b').textContent==='Express Jab' && document.querySelector('[data-pvp="expired_goods"] b').textContent==='Expired Goods');
  mark('stealth','Sweet Dreams opened the fight without revealing its user, Box Cutters then did. Both see 100 vs 87 HP and the open versions are back on their keys');
}

export async function removeTestCharacter(p, simulated) {
  // Return to the launcher before deletion. Freezing frames leaves the field
  // session polling a deleted character. The server also has a 12s combat lock.
  const started = Date.now();
  await p.page.reload({ waitUntil: 'domcontentloaded' });
  await p.page.waitForFunction(()=>window.__ad?.ready, null, { timeout:30000 });
  await p.page.waitForTimeout(Math.max(0, 13000 - (Date.now() - started)));
  await p.page.evaluate(async ({id,name,user,simulated})=>{
    const api=window.__ad.net._net(), auth=await api.signIn();
    if (!auth.is_anonymous || auth.id!==user || !/^(Dawn|Dusk)[a-z]{9}$/.test(name)) throw Error('Unexpected test identity');
    const { character:c }=await api.loadCharacter(id);
    if(c.id!==id || c.name!==name || c.class!=='shoplifter') throw Error('Unexpected character');
    if(!simulated && !(await api.characterRoster()).some(r=>r.serverCharacterId===id && r.name===name && r.level===c.level)) throw Error('Roster mismatch');
    await api.leaveServer();
    if((await api.deleteCharacter(id,name)).deleted!==id) throw Error('Deletion not confirmed');
    if(!simulated && (await api.characterRoster()).some(r=>r.serverCharacterId===id)) throw Error('Deleted character in roster');
  },{id:p.id,name:p.spec.name,user:p.user,simulated:!!simulated});
  p.removed=true;
}

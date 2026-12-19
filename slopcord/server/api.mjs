// What people can do, and who is allowed to do it.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const kdf = promisify(scrypt);
const now = () => Date.now();

export class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new Fail(status, message); };

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await kdf(pw, salt, 64)).toString("base64")}`;
}
async function checkPassword(pw, stored) {
  const [salt, key] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  return timingSafeEqual(await kdf(pw, salt, 64), key);
}

// --- reading what the browser sent ----------------------------------------------------------------
const text = (v, max, what, min = 0) => {
  if (v == null) v = "";
  if (typeof v !== "string") fail(400, `${what} should be text.`);
  v = v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (v.length < min) fail(400, min === 1 ? `${what} can't be empty.` : `${what} needs at least ${min} characters.`);
  if (v.length > max) fail(400, `${what} can be at most ${max.toLocaleString("en-US")} characters.`);
  return v;
};
const line = (v, max, what, min = 0) => text(v, max, what, min).replace(/\s+/g, " ");
const colour = (v) => (v == null || v === "" ? null : /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fail(400, "Colours look like #ff7a3d."));
const oneOf = (v, list, what) => (list.includes(v) ? v : fail(400, `Unknown ${what}.`));
const whole = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const username = (v) => {
  v = line(v, 24, "Username", 2).toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.]*$/.test(v)) fail(400, "Usernames use letters, numbers, dots and underscores.");
  if (v === "everyone" || v === "here") fail(400, "That username is taken.");
  return v;
};
const password = (v) => {
  if (typeof v !== "string" || v.length < 8) fail(400, "Passwords need at least 8 characters.");
  if (v.length > 200) fail(400, "That password is too long.");
  return v;
};

const MAX_BODY = 20_000, MAX_FILES = 20, ASSET_MAX = 25 * 1024 * 1024;
const IMAGE = /^image\/(png|jpeg|gif|webp|avif)$/, AUDIO = /^audio\//;

export function createApi(ctx) {
  const { db, live, newId } = ctx;

  // --- who can see and do what ----------------------------------------------------------------------
  const channel = (ctx.channel = (id) => (typeof id === "string" && db.get("SELECT * FROM channels WHERE id = ?", id)) || null);
  const roleIn = (uid, guild) => db.get("SELECT role FROM members WHERE guild = ? AND user = ?", guild, uid)?.role || null;
  const isMod = (role) => role === "owner" || role === "mod";
  const inDm = (uid, id) => !!db.get("SELECT 1 AS x FROM dm_members WHERE channel = ? AND user = ?", id, uid);
  const canSee = (ctx.canSee = (uid, ch) => {
    if (!ch.guild) return inDm(uid, ch.id);
    const r = roleIn(uid, ch.guild);
    return !!r && (!ch.private || isMod(r));
  });
  ctx.blocked = (a, b) => !!db.get("SELECT 1 AS x FROM blocks WHERE user = ? AND target = ?", a, b);
  const dmPeople = (id) => db.all("SELECT user FROM dm_members WHERE channel = ?", id).map((r) => r.user);
  const viewers = (ctx.viewers = (ch) => (ch.guild
    ? db.all("SELECT user, role FROM members WHERE guild = ?", ch.guild).filter((m) => !ch.private || isMod(m.role)).map((m) => m.user)
    : dmPeople(ch.id)));
  ctx.canPost = (uid, ch) => {
    if (!canSee(uid, ch)) return false;
    if (ch.guild) return !ch.locked || isMod(roleIn(uid, ch.guild));
    if (ch.grp) return true;
    const other = dmPeople(ch.id).find((u) => u !== uid);
    return !other || (!ctx.blocked(uid, other) && !ctx.blocked(other, uid));
  };
  // Everyone who shares a server or a direct message with this person, and the person.
  const peersOf = (ctx.peersOf = (uid) => [...new Set([uid,
    ...db.all("SELECT DISTINCT b.user FROM members a JOIN members b ON b.guild = a.guild WHERE a.user = ?", uid).map((r) => r.user),
    ...db.all("SELECT DISTINCT b.user FROM dm_members a JOIN dm_members b ON b.channel = a.channel WHERE a.user = ?", uid).map((r) => r.user)])]);
  const shareGuild = (a, b) => !!db.get("SELECT 1 AS x FROM members a JOIN members b ON b.guild = a.guild WHERE a.user = ? AND b.user = ?", a, b);

  const seeChannel = (uid, id) => { const ch = channel(id); return ch && canSee(uid, ch) ? ch : fail(404, "No such channel."); };
  const seeMessage = (uid, id) => {
    const m = whole(id) && db.get("SELECT * FROM messages WHERE id = ?", whole(id));
    const ch = m && channel(m.channel);
    return ch && canSee(uid, ch) ? { m, ch } : fail(404, "No such message.");
  };
  const needMod = (uid, guild) => { const r = roleIn(uid, guild); if (!r) fail(404, "No such server."); if (!isMod(r)) fail(403, "Only the owner and mods can do that."); return r; };
  const needMember = (uid, guild) => roleIn(uid, guild) || fail(404, "No such server.");

  ctx.canOpenFile = (uid, f) => {
    if (f.owner === uid || f.use === "asset") return true;
    if (f.use !== "message" || !f.message) return false;
    const ch = channel(db.get("SELECT channel FROM messages WHERE id = ?", f.message)?.channel);
    return !!ch && canSee(uid, ch);
  };
  // Any custom emoji, sticker or sound from any server you're in, used anywhere. Messages refer to them
  // by the id of their file, so they still show for people in other servers and after being deleted.
  const mayUseEmoji = (ctx.mayUseEmoji = (uid, file, kind) =>
    db.get("SELECT e.* FROM emoji e JOIN members m ON m.guild = e.guild WHERE e.file = ? AND e.kind = ? AND m.user = ?", file, kind, uid) || null);

  // --- how things look from outside -------------------------------------------------------------------
  const USER = "id, username, name, avatar, banner, bio, status, c1, c2, created";
  const user = (id) => db.get(`SELECT ${USER} FROM users WHERE id = ?`, id);
  const users = (ids) => Object.fromEntries([...new Set(ids)].map((id) => [id, user(id)]).filter(([, u]) => u));
  const lastIn = (id) => db.get("SELECT max(id) AS m FROM messages WHERE channel = ?", id).m || 0;
  const channelView = (c) => ({ id: c.id, guild: c.guild, type: c.type, name: c.name, topic: c.topic, category: c.category, pos: c.pos, private: !!c.private, locked: !!c.locked, last: lastIn(c.id) });

  const guildView = (id, uid) => {
    const g = db.get("SELECT id, name, icon FROM guilds WHERE id = ?", id), role = roleIn(uid, id);
    return {
      ...g, role,
      channels: db.all("SELECT * FROM channels WHERE guild = ? ORDER BY pos, created", id).filter((c) => !c.private || isMod(role)).map(channelView),
      members: db.all("SELECT user, role, nick, avatar, joined FROM members WHERE guild = ? ORDER BY joined", id),
      emoji: db.all("SELECT id, kind, name, file, by FROM emoji WHERE guild = ? ORDER BY name", id),
    };
  };
  const dmView = (ch) => ({ ...channelView(ch), group: !!ch.grp, people: dmPeople(ch.id) });

  ctx.pings = (uid, ch) => {
    const last = db.get("SELECT last FROM reads WHERE user = ? AND channel = ?", uid, ch.id)?.last || 0;
    return ch.guild
      ? db.get("SELECT count(*) AS n FROM mentions x JOIN messages m ON m.id = x.message WHERE x.user = ? AND m.channel = ? AND m.id > ?", uid, ch.id, last).n
      : db.get("SELECT count(*) AS n FROM messages WHERE channel = ? AND id > ? AND author <> ?", ch.id, last, uid).n;
  };

  ctx.hello = (uid) => {
    const guilds = db.all("SELECT guild FROM members WHERE user = ? ORDER BY joined", uid).map((r) => guildView(r.guild, uid));
    const dms = db.all("SELECT c.* FROM channels c JOIN dm_members d ON d.channel = c.id WHERE d.user = ?", uid).map(dmView);
    const all = [...guilds.flatMap((g) => g.channels), ...dms];
    const peers = peersOf(uid);
    return {
      t: "hello", me: uid, presence: db.get("SELECT presence FROM users WHERE id = ?", uid).presence, guilds, dms, users: users(peers),
      online: Object.fromEntries(peers.map((p) => [p, live.presenceOf(p)]).filter(([, p]) => p !== "offline")),
      reads: Object.fromEntries(db.all("SELECT channel, last FROM reads WHERE user = ?", uid).map((r) => [r.channel, r.last])),
      pings: Object.fromEntries(all.map((c) => [c.id, ctx.pings(uid, c)]).filter(([, n]) => n)),
      voice: Object.fromEntries(all.filter((c) => c.type !== "text").map((c) => [c.id, live.voiceView(c.id)]).filter(([, v]) => Object.keys(v).length)),
      blocks: db.all("SELECT target FROM blocks WHERE user = ?", uid).map((r) => r.target),
      ice: ctx.ice, maxUpload: Number.isFinite(ctx.maxUpload) ? ctx.maxUpload : null,
    };
  };

  const messageViews = (rows) => {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id), marks = ids.map(() => "?").join(",");
    const files = Map.groupBy(db.all(`SELECT id, message, name, type, size, w, h FROM files WHERE message IN (${marks}) ORDER BY created, id`, ...ids), (f) => f.message);
    const reacts = Map.groupBy(db.all(`SELECT message, emoji, user FROM reactions WHERE message IN (${marks}) ORDER BY at`, ...ids), (r) => r.message);
    return rows.map((r) => {
      const by = new Map();
      for (const x of reacts.get(r.id) || []) by.has(x.emoji) ? by.get(x.emoji).push(x.user) : by.set(x.emoji, [x.user]);
      const re = r.reply && db.get("SELECT id, author, body, channel FROM messages WHERE id = ?", r.reply);
      return {
        id: r.id, channel: r.channel, author: r.author, body: r.body, kind: r.kind, at: r.at, edited: r.edited, pinned: !!r.pinned,
        sticker: r.sticker ? JSON.parse(r.sticker) : null,
        reply: r.reply ? (re ? { id: re.id, author: re.author, body: re.body.slice(0, 200) } : { id: 0 }) : null,
        files: (files.get(r.id) || []).map(({ message, ...f }) => f),
        reactions: [...by].map(([emoji, people]) => ({ emoji, users: people })),
      };
    });
  };
  const messageView = (id) => messageViews(db.all("SELECT * FROM messages WHERE id = ?", id))[0];
  const withUsers = (list) => ({ messages: list, users: users(list.flatMap((m) => [m.author, m.reply?.author]).filter(Boolean)) });

  // --- telling people ---------------------------------------------------------------------------------
  const tellGuild = (id) => {                  // each member gets the server as they are allowed to see it
    const members = db.all("SELECT user FROM members WHERE guild = ?", id).map((r) => r.user);
    const people = users(members);
    for (const u of members) live.toUser(u, { t: "guild", guild: guildView(id, u), users: people });
  };
  const tellDm = (ch) => { const people = dmPeople(ch.id), ev = { t: "dm", dm: dmView(channel(ch.id)), users: users(people) }; live.toUsers(people, ev); };
  const tellMessage = (t, ch, id) => { const m = messageView(id); live.toChannel(ch, { t, message: m, users: withUsers([m]).users }); return m; };

  // --- files ------------------------------------------------------------------------------------------
  const takeAsset = (uid, id, test, what) => {
    if (id === null || id === "") return null;
    const f = typeof id === "string" && db.get("SELECT * FROM files WHERE id = ? AND owner = ?", id, uid);
    if (!f || f.got < f.size) fail(400, "That upload isn't finished.");
    if (!test.test(f.type)) fail(400, `${what} has to be ${test === AUDIO ? "a sound file" : "a PNG, JPEG, GIF, WebP or AVIF"}.`);
    if (f.size > ASSET_MAX) fail(400, `${what} can be at most 25 MB.`);
    if (f.use) fail(400, "That file is already in use. Upload it again.");
    db.run("UPDATE files SET use = 'asset' WHERE id = ?", id);
    return id;
  };
  // Replaced pictures go back to "nothing points at this" and the hourly sweep removes them.
  const releaseAsset = (id) => { if (id) db.run("UPDATE files SET use = NULL WHERE id = ?", id); };

  const filesIn = (ch) => db.all("SELECT id FROM files WHERE message IN (SELECT id FROM messages WHERE channel = ?)", ch).map((f) => f.id);
  const deleteChannel = (id) => {
    const gone = filesIn(id);
    db.run("DELETE FROM channels WHERE id = ?", id);
    gone.forEach(ctx.dropFile);
  };

  // --- membership ---------------------------------------------------------------------------------------
  const say = (ch, author, kind) => {
    const id = Number(db.run("INSERT INTO messages (channel, author, kind, at) VALUES (?,?,?,?)", ch.id, author, kind, now()).lastInsertRowid);
    tellMessage("message", ch, id);
  };
  const findInvite = (code) => {
    const i = typeof code === "string" && db.get("SELECT * FROM invites WHERE code = ?", code.trim());
    if (!i || (i.expires && i.expires < now()) || (i.max && i.uses >= i.max)) fail(404, "That invite has expired or never existed.");
    return i;
  };
  const addMember = (gid, uid) => {
    db.run("INSERT INTO members (guild, user, joined) VALUES (?,?,?)", gid, uid, now());
    for (const c of db.all("SELECT id FROM channels WHERE guild = ?", gid))     // history from before you came isn't "unread"
      db.run("INSERT OR REPLACE INTO reads (user, channel, last) VALUES (?,?,?)", uid, c.id, lastIn(c.id));
  };
  const arrived = (gid, uid) => {
    tellGuild(gid);
    for (const p of peersOf(uid)) {
      live.toUser(p, { t: "presence", user: uid, presence: live.presenceOf(uid) });
      live.toUser(uid, { t: "presence", user: p, presence: live.presenceOf(p) });
    }
    for (const c of db.all("SELECT * FROM channels WHERE guild = ? AND type = 'voice'", gid)) if (canSee(uid, c)) live.toUser(uid, { t: "voice", channel: c.id, people: live.voiceView(c.id) });
    const first = db.get("SELECT * FROM channels WHERE guild = ? AND type = 'text' AND private = 0 ORDER BY pos, created LIMIT 1", gid);
    if (first) say(first, uid, "join");
  };
  const joinByInvite = (inv, uid) => db.tx(() => {
    if (db.get("SELECT 1 AS x FROM bans WHERE guild = ? AND user = ?", inv.guild, uid)) fail(403, "You're banned from that server.");
    if (roleIn(uid, inv.guild)) return false;
    db.run("UPDATE invites SET uses = uses + 1 WHERE code = ?", inv.code);
    addMember(inv.guild, uid);
    return true;
  });
  const gone = (gid, uid) => {
    live.toUser(uid, { t: "guild-gone", guild: gid });
    tellGuild(gid);
    for (const c of db.all("SELECT id FROM channels WHERE guild = ?", gid)) live.recheckVoice(c.id);
  };

  const makeInvite = (gid, uid, { code, max = null, hours = null } = {}) => {
    if (code) {
      code = line(code, 32, "Invite code", 3);
      if (!/^[\w-]+$/.test(code)) fail(400, "Invite codes use letters, numbers, dashes and underscores.");
      const old = db.get("SELECT * FROM invites WHERE code = ?", code);
      if (old && (old.guild === gid || !old.expires || old.expires > now())) fail(409, "That invite code is taken.");
      db.run("DELETE FROM invites WHERE code = ?", code);
    } else code = newId(8);
    db.run("INSERT INTO invites (code, guild, by, max, expires, created) VALUES (?,?,?,?,?,?)", code, gid, uid, whole(max), whole(hours) ? now() + whole(hours) * 3600_000 : null, now());
    return db.get("SELECT * FROM invites WHERE code = ?", code);
  };

  // --- message text ------------------------------------------------------------------------------------
  const mentionsIn = (body, uid, ch, reply) => {
    const can = new Set(viewers(ch)), hit = new Set();
    for (const [, id] of body.matchAll(/<@([\w-]+)>/g)) hit.add(id);
    if (reply) hit.add(reply.author);
    if (/(^|\s)@(everyone|here)\b/.test(body) && (!ch.guild || isMod(roleIn(uid, ch.guild)))) for (const u of can) hit.add(u);
    hit.delete(uid);
    return [...hit].filter((u) => can.has(u) && !ctx.blocked(u, uid));
  };
  const reactionKey = (uid, v, messageId) => {
    if (typeof v !== "string" || !v || v.length > 80) fail(400, "That isn't an emoji.");
    const m = /^<:(\w+):([\w-]+)>$/.exec(v);
    if (m) {                                   // joining a reaction that's already there is always fine
      if (db.get("SELECT 1 AS x FROM reactions WHERE message = ? AND emoji = ?", messageId, v)) return v;
      const e = mayUseEmoji(uid, m[2], "emoji") || fail(403, "You're not in the server that emoji is from.");
      return `<:${e.name}:${e.file}>`;
    }
    if (!/^[\p{Emoji}\p{Emoji_Component}‍️]+$/u.test(v) || /^[\d#*]+$/.test(v) || v.length > 40) fail(400, "That isn't an emoji.");
    return v;
  };

  // --- routes --------------------------------------------------------------------------------------------
  // open = no sign-in needed. Everything else gets the signed-in user's id as `me`.
  const routes = [];
  const on = (method, pattern, fn, open = false) => routes.push({ method, open, fn, re: new RegExp("^/api" + pattern.replace(/:\w+/g, "([^/]+)") + "$") });

  // Accounts
  on("GET", "/start", ({ req }) => {
    const s = ctx.sessionOf(req), fresh = !db.get("SELECT 1 AS x FROM users LIMIT 1");
    return { signedIn: !!s, fresh, here: fresh && ctx.atTheKeyboard(req) };
  }, true);

  on("POST", "/register", async ({ req, res, body }) => {
    ctx.limit("reg:" + ctx.clientIp(req), 10, 3600_000);
    const u = username(body.username), pw = password(body.password), name = line(body.name || body.username, 40, "Name", 1);
    const first = () => !db.get("SELECT 1 AS x FROM users LIMIT 1");
    const gate = () => {
      if (!first()) return findInvite(body.invite);
      if (!ctx.atTheKeyboard(req)) fail(403, "The first account has to be made on the computer that runs Slopcord.");
      return null;
    };
    gate();
    const pass = await hashPassword(pw), id = newId();
    let inv;
    db.tx(() => {
      inv = gate();                            // things may have changed while the password was hashing
      if (db.get("SELECT 1 AS x FROM users WHERE username = ?", u)) fail(409, "That username is taken.");
      db.run("INSERT INTO users (id, username, name, pass, created) VALUES (?,?,?,?,?)", id, u, name, pass, now());
      if (inv) joinByInvite(inv, id);
    });
    if (inv) arrived(inv.guild, id);
    ctx.startSession(req, res, id);
    return { id, guild: inv?.guild || null };
  }, true);

  const DUMMY = hashPassword("nobody has this password");
  on("POST", "/login", async ({ req, res, body }) => {
    const name = String(body.username || "").trim().toLowerCase().slice(0, 40), ip = ctx.clientIp(req);
    ctx.limit("login:" + ip, 30, 600_000);
    ctx.limit(`login:${ip}:${name}`, 8, 600_000);
    const u = db.get("SELECT id, pass FROM users WHERE username = ?", name);
    const ok = await checkPassword(String(body.password || "").slice(0, 200), u?.pass || (await DUMMY));   // same work either way
    if (!u || !ok) fail(401, "That username and password don't match.");
    ctx.startSession(req, res, u.id);
    return { id: u.id };
  }, true);

  on("POST", "/logout", ({ req, res }) => {
    const s = ctx.sessionOf(req);
    if (s) { db.run("DELETE FROM sessions WHERE hash = ?", s.hash); live.dropSession(s.user, (h) => h === s.hash); }
    ctx.clearCookie(res);
  }, true);

  on("POST", "/me/password", async ({ me, session, body }) => {
    ctx.limit("pw:" + me, 8, 600_000);
    const next = password(body.next);
    if (!(await checkPassword(String(body.current || "").slice(0, 200), db.get("SELECT pass FROM users WHERE id = ?", me).pass))) fail(403, "Your current password isn't right.");
    db.run("UPDATE users SET pass = ? WHERE id = ?", await hashPassword(next), me);
    db.run("DELETE FROM sessions WHERE user = ? AND hash <> ?", me, session.hash);
    live.dropSession(me, (h) => h !== session.hash);
  });

  on("PATCH", "/me", ({ me, body }) => {
    const old = db.get("SELECT * FROM users WHERE id = ?", me), n = { ...old };
    if ("name" in body) n.name = line(body.name, 40, "Name", 1);
    if ("bio" in body) n.bio = text(body.bio, 4000, "About me");
    if ("status" in body) n.status = line(body.status, 140, "Status");
    if ("c1" in body) n.c1 = colour(body.c1);
    if ("c2" in body) n.c2 = colour(body.c2);
    if ("presence" in body) n.presence = oneOf(body.presence, ["online", "idle", "dnd", "invisible"], "presence");
    db.tx(() => {
      for (const k of ["avatar", "banner"]) if (k in body && body[k] !== old[k]) { n[k] = takeAsset(me, body[k], IMAGE, k === "avatar" ? "An avatar" : "A banner"); releaseAsset(old[k]); }
      db.run("UPDATE users SET name=?, bio=?, status=?, c1=?, c2=?, presence=?, avatar=?, banner=? WHERE id=?", n.name, n.bio, n.status, n.c1, n.c2, n.presence, n.avatar, n.banner, me);
    });
    live.toUsers(peersOf(me), { t: "user", user: user(me) });
    if (n.presence !== old.presence) { live.toUser(me, { t: "my-presence", presence: n.presence }); live.announce(me); }
  });

  on("PUT", "/blocks/:id", ({ me, p }) => {
    if (p[0] === me || !user(p[0])) fail(404, "No such person.");
    db.run("INSERT OR IGNORE INTO blocks (user, target) VALUES (?,?)", me, p[0]);
    live.toUser(me, { t: "block", user: p[0], on: true });
  });
  on("DELETE", "/blocks/:id", ({ me, p }) => {
    db.run("DELETE FROM blocks WHERE user = ? AND target = ?", me, p[0]);
    live.toUser(me, { t: "block", user: p[0], on: false });
  });

  // Uploads: say what's coming, send it in pieces (app.mjs), then use its id in a message or a profile.
  on("POST", "/uploads", async ({ me, body }) => {
    const size = Number(body.size);
    if (!Number.isSafeInteger(size) || size < 0) fail(400, "How big is it?");
    if (size > ctx.maxUpload) fail(413, `This server's owner set the limit at ${Math.round(ctx.maxUpload / 1024 ** 3 * 100) / 100} GB a file.`);
    const st = await fs.promises.statfs(ctx.dir);
    const owed = db.get("SELECT coalesce(sum(size - got), 0) AS n FROM files").n;    // space promised to uploads still arriving
    if (st.bavail * st.bsize - owed - size < ctx.minFree) fail(507, "The server's disk doesn't have room for that.");
    const id = newId(16);
    const type = /^[\w.+-]+\/[\w.+-]+$/.test(body.type || "") ? body.type.toLowerCase() : "application/octet-stream";
    await fs.promises.writeFile(path.join(ctx.filesDir, id), "");
    db.run("INSERT INTO files (id, owner, name, type, size, w, h, created) VALUES (?,?,?,?,?,?,?,?)", id, me, line(body.name, 255, "File name") || "file", type, size, whole(body.w), whole(body.h), now());
    return { id };
  });
  on("GET", "/uploads/:id", ({ me, p }) => db.get("SELECT id, size, got FROM files WHERE id = ? AND owner = ?", p[0], me) || fail(404, "No such upload."));
  on("DELETE", "/uploads/:id", ({ me, p }) => {
    if (!db.get("SELECT 1 AS x FROM files WHERE id = ? AND owner = ? AND use IS NULL", p[0], me)) fail(404, "No such upload.");
    ctx.dropFile(p[0]);
  });

  // Servers
  on("POST", "/guilds", ({ me, body }) => {
    const name = line(body.name, 80, "Server name", 1), id = newId();
    db.tx(() => {
      db.run("INSERT INTO guilds (id, name, icon, created) VALUES (?,?,?,?)", id, name, body.icon ? takeAsset(me, body.icon, IMAGE, "An icon") : null, now());
      db.run("INSERT INTO members (guild, user, role, joined) VALUES (?,?,'owner',?)", id, me, now());
      [["text", "general"], ["voice", "Hangout"]].forEach(([type, n], i) => db.run("INSERT INTO channels (id, guild, type, name, pos, created) VALUES (?,?,?,?,?,?)", newId(), id, type, n, i, now()));
    });
    tellGuild(id);
    return { id };
  });
  on("PATCH", "/guilds/:id", ({ me, p, body }) => {
    needMod(me, p[0]);
    const g = db.get("SELECT * FROM guilds WHERE id = ?", p[0]);
    db.tx(() => {
      const name = "name" in body ? line(body.name, 80, "Server name", 1) : g.name;
      let icon = g.icon;
      if ("icon" in body && body.icon !== g.icon) { icon = takeAsset(me, body.icon, IMAGE, "An icon"); releaseAsset(g.icon); }
      db.run("UPDATE guilds SET name = ?, icon = ? WHERE id = ?", name, icon, g.id);
    });
    tellGuild(g.id);
  });
  on("DELETE", "/guilds/:id", ({ me, p }) => {
    if (needMember(me, p[0]) !== "owner") fail(403, "Only the owner can delete a server.");
    const members = db.all("SELECT user, avatar FROM members WHERE guild = ?", p[0]);
    const chans = db.all("SELECT id FROM channels WHERE guild = ?", p[0]);
    db.tx(() => {
      for (const c of chans) deleteChannel(c.id);
      for (const e of db.all("SELECT file FROM emoji WHERE guild = ?", p[0])) releaseAsset(e.file);
      for (const m of members) releaseAsset(m.avatar);
      releaseAsset(db.get("SELECT icon FROM guilds WHERE id = ?", p[0]).icon);
      db.run("DELETE FROM guilds WHERE id = ?", p[0]);
    });
    for (const c of chans) live.recheckVoice(c.id);
    live.toUsers(members.map((m) => m.user), { t: "guild-gone", guild: p[0] });
  });
  on("POST", "/guilds/:id/leave", ({ me, p }) => {
    if (needMember(me, p[0]) === "owner") fail(400, "Hand the server to someone else first, or delete it.");
    db.run("DELETE FROM members WHERE guild = ? AND user = ?", p[0], me);
    gone(p[0], me);
  });
  on("PATCH", "/guilds/:id/members/:user", ({ me, p, body }) => {
    const [gid, uid] = p, mine = needMember(me, gid), theirs = roleIn(uid, gid) || fail(404, "They're not in this server.");
    const m = db.get("SELECT * FROM members WHERE guild = ? AND user = ?", gid, uid);
    db.tx(() => {
      if ("role" in body) {
        if (mine !== "owner" || uid === me) fail(403, "Only the owner can change roles.");
        const r = oneOf(body.role, ["owner", "mod", "member"], "role");
        if (r === "owner") db.run("UPDATE members SET role = 'mod' WHERE guild = ? AND user = ?", gid, me);
        db.run("UPDATE members SET role = ? WHERE guild = ? AND user = ?", r, gid, uid);
      }
      if ("nick" in body) {
        if (uid !== me && !(isMod(mine) && theirs === "member") && mine !== "owner") fail(403, "You can't rename them.");
        db.run("UPDATE members SET nick = ? WHERE guild = ? AND user = ?", line(body.nick, 40, "Nickname") || null, gid, uid);
      }
      if ("avatar" in body && body.avatar !== m.avatar) {
        if (uid !== me) fail(403, "That's their picture, not yours.");
        const a = takeAsset(me, body.avatar, IMAGE, "An avatar");
        releaseAsset(m.avatar);
        db.run("UPDATE members SET avatar = ? WHERE guild = ? AND user = ?", a, gid, uid);
      }
    });
    tellGuild(gid);
    for (const c of db.all("SELECT id FROM channels WHERE guild = ? AND private = 1", gid)) live.recheckVoice(c.id);
  });
  on("DELETE", "/guilds/:id/members/:user", ({ me, p, url }) => {
    const [gid, uid] = p, mine = needMod(me, gid), theirs = roleIn(uid, gid) || fail(404, "They're not in this server.");
    if (theirs === "owner" || uid === me || (theirs === "mod" && mine !== "owner")) fail(403, "You can't remove them.");
    db.tx(() => {
      db.run("DELETE FROM members WHERE guild = ? AND user = ?", gid, uid);
      if (url.searchParams.has("ban")) db.run("INSERT OR IGNORE INTO bans (guild, user) VALUES (?,?)", gid, uid);
    });
    gone(gid, uid);
  });
  on("GET", "/guilds/:id/bans", ({ me, p }) => { needMod(me, p[0]); return { users: db.all("SELECT u.id, u.name, u.username FROM bans b JOIN users u ON u.id = b.user WHERE b.guild = ?", p[0]) }; });
  on("DELETE", "/guilds/:id/bans/:user", ({ me, p }) => { needMod(me, p[0]); db.run("DELETE FROM bans WHERE guild = ? AND user = ?", p[0], p[1]); });

  // Invites
  on("GET", "/guilds/:id/invites", ({ me, p }) => { needMod(me, p[0]); return { invites: db.all("SELECT i.*, u.name AS byName FROM invites i JOIN users u ON u.id = i.by WHERE guild = ? ORDER BY i.created DESC", p[0]) }; });
  on("POST", "/guilds/:id/invites", ({ me, p, body }) => {
    const r = needMember(me, p[0]);
    if (body.code && !isMod(r)) fail(403, "Only the owner and mods can pick the code.");
    ctx.limit("inv:" + me, 30, 3600_000);
    return makeInvite(p[0], me, body);
  });
  on("DELETE", "/invites/:code", ({ me, p }) => {
    const i = db.get("SELECT * FROM invites WHERE code = ?", p[0]) || fail(404, "No such invite.");
    if (i.by !== me) needMod(me, i.guild);
    db.run("DELETE FROM invites WHERE code = ?", p[0]);
  });
  on("GET", "/invites/:code", ({ req, p }) => {
    ctx.limit("peek:" + ctx.clientIp(req), 60, 600_000);
    const i = findInvite(p[0]), s = ctx.sessionOf(req);
    const g = db.get("SELECT id, name, icon FROM guilds WHERE id = ?", i.guild);
    return { ...g, members: db.get("SELECT count(*) AS n FROM members WHERE guild = ?", i.guild).n, by: user(i.by)?.name, joined: !!s && !!roleIn(s.user, i.guild) };
  }, true);
  on("POST", "/invites/:code", ({ me, p }) => {
    const i = findInvite(p[0]);
    if (joinByInvite(i, me)) arrived(i.guild, me);
    return { guild: i.guild };
  });

  // Channels
  const channelName = (v, type) => {
    const n = line(v, 60, "Channel name", 1);
    return type === "text" ? n.toLowerCase().replace(/[\s#]+/g, "-") : n;
  };
  on("POST", "/guilds/:id/channels", ({ me, p, body }) => {
    needMod(me, p[0]);
    const type = oneOf(body.type, ["text", "voice"], "channel type"), id = newId();
    const pos = (db.get("SELECT max(pos) AS m FROM channels WHERE guild = ?", p[0]).m ?? -1) + 1;
    db.run("INSERT INTO channels (id, guild, type, name, topic, category, pos, private, locked, created) VALUES (?,?,?,?,?,?,?,?,?,?)",
      id, p[0], type, channelName(body.name, type), line(body.topic, 500, "Topic"), line(body.category, 40, "Category"), pos, body.private ? 1 : 0, body.locked ? 1 : 0, now());
    tellGuild(p[0]);
    return { id };
  });
  on("PATCH", "/channels/:id", ({ me, p, body }) => {
    const c = seeChannel(me, p[0]);
    if (!c.guild) {
      if (!c.grp) fail(400, "Only group messages have a name.");
      db.run("UPDATE channels SET name = ? WHERE id = ?", line(body.name, 60, "Name"), c.id);
      return void tellDm(c);
    }
    needMod(me, c.guild);
    db.run("UPDATE channels SET name=?, topic=?, category=?, private=?, locked=? WHERE id=?",
      "name" in body ? channelName(body.name, c.type) : c.name, "topic" in body ? line(body.topic, 500, "Topic") : c.topic,
      "category" in body ? line(body.category, 40, "Category") : c.category, "private" in body ? +!!body.private : c.private, "locked" in body ? +!!body.locked : c.locked, c.id);
    tellGuild(c.guild);
    live.recheckVoice(c.id);
  });
  on("PUT", "/guilds/:id/order", ({ me, p, body }) => {     // channel ids top to bottom
    needMod(me, p[0]);
    if (!Array.isArray(body.channels) || body.channels.length > 2000) fail(400, "Send the channels in order.");
    db.tx(() => body.channels.forEach((id, i) => db.run("UPDATE channels SET pos = ? WHERE id = ? AND guild = ?", i, String(id), p[0])));
    tellGuild(p[0]);
  });
  on("DELETE", "/channels/:id", ({ me, p }) => {
    const c = seeChannel(me, p[0]);
    if (!c.guild) fail(400, "Direct messages can't be deleted.");
    needMod(me, c.guild);
    db.tx(() => deleteChannel(c.id));
    live.recheckVoice(c.id);
    tellGuild(c.guild);
  });

  // Direct messages
  on("POST", "/dms", ({ me, body }) => {
    const others = [...new Set(Array.isArray(body.users) ? body.users.map(String) : [])].filter((u) => u !== me);
    if (!others.length || others.length > 24) fail(400, "Pick between 1 and 24 people.");
    if (others.length === 1) {
      const old = db.get("SELECT c.id FROM channels c JOIN dm_members a ON a.channel = c.id AND a.user = ? JOIN dm_members b ON b.channel = c.id AND b.user = ? WHERE c.type = 'dm' AND c.grp = 0", me, others[0]);
      if (old) return { id: old.id };
    }
    for (const u of others) if (!shareGuild(me, u) || ctx.blocked(u, me)) fail(403, "You can only message people you share a server with.");
    ctx.limit("dm:" + me, 30, 3600_000);
    const id = newId();
    db.tx(() => {
      db.run("INSERT INTO channels (id, type, name, grp, created) VALUES (?,'dm',?,?,?)", id, others.length > 1 ? line(body.name, 60, "Name") : "", others.length > 1 ? 1 : 0, now());
      for (const u of [me, ...others]) db.run("INSERT INTO dm_members (channel, user) VALUES (?,?)", id, u);
    });
    tellDm({ id });
    return { id };
  });
  on("POST", "/dms/:id/people", ({ me, p, body }) => {
    const c = seeChannel(me, p[0]), u = String(body.user);
    if (c.guild || !c.grp) fail(400, "Start a group message to add more people.");
    if (inDm(u, c.id)) fail(409, "They're already here.");
    if (dmPeople(c.id).length >= 25) fail(400, "A group message holds 25 people. Make a server instead.");
    if (!shareGuild(me, u) || ctx.blocked(u, me)) fail(403, "You can only add people you share a server with.");
    db.run("INSERT INTO dm_members (channel, user) VALUES (?,?)", c.id, u);
    tellDm(c);
    live.toUser(u, { t: "voice", channel: c.id, people: live.voiceView(c.id) });
  });
  on("POST", "/dms/:id/leave", ({ me, p }) => {
    const c = seeChannel(me, p[0]);
    if (c.guild || !c.grp) fail(400, "You can only leave group messages.");
    db.run("DELETE FROM dm_members WHERE channel = ? AND user = ?", c.id, me);
    live.recheckVoice(c.id);
    live.toUser(me, { t: "dm-gone", channel: c.id });
    if (dmPeople(c.id).length) tellDm(c); else db.tx(() => deleteChannel(c.id));
  });

  // Messages
  on("GET", "/channels/:id/messages", ({ me, p, url }) => {
    const c = seeChannel(me, p[0]), n = 50, q = (k) => whole(url.searchParams.get(k));
    let rows;
    if (q("around")) {
      rows = [...db.all("SELECT * FROM messages WHERE channel = ? AND id <= ? ORDER BY id DESC LIMIT 25", c.id, q("around")).reverse(),
        ...db.all("SELECT * FROM messages WHERE channel = ? AND id > ? ORDER BY id LIMIT 25", c.id, q("around"))];
    } else if (q("after")) rows = db.all("SELECT * FROM messages WHERE channel = ? AND id > ? ORDER BY id LIMIT ?", c.id, q("after"), n);
    else rows = db.all("SELECT * FROM messages WHERE channel = ? AND id < ? ORDER BY id DESC LIMIT ?", c.id, q("before") || Number.MAX_SAFE_INTEGER, n).reverse();
    const a = rows[0]?.id, z = rows.at(-1)?.id;
    return {
      ...withUsers(messageViews(rows)),
      older: !!a && !!db.get("SELECT 1 AS x FROM messages WHERE channel = ? AND id < ? LIMIT 1", c.id, a),
      newer: !!z && !!db.get("SELECT 1 AS x FROM messages WHERE channel = ? AND id > ? LIMIT 1", c.id, z),
    };
  });

  on("POST", "/channels/:id/messages", ({ me, p, body }) => {
    const c = seeChannel(me, p[0]);
    if (!ctx.canPost(me, c)) fail(403, c.guild ? "Only mods can post in this channel." : "You can't message this person.");
    ctx.limit("msg:" + me, 12, 10_000);
    const words = text(body.body, MAX_BODY, "A message");
    const files = Array.isArray(body.files) ? [...new Set(body.files.map(String))] : [];
    if (files.length > MAX_FILES) fail(400, `At most ${MAX_FILES} files in one message.`);
    const st = body.sticker ? mayUseEmoji(me, String(body.sticker), "sticker") || fail(403, "You're not in the server that sticker is from.") : null;
    if (!words && !files.length && !st) fail(400, "Say something first.");
    const reply = whole(body.reply) && db.get("SELECT id, author FROM messages WHERE id = ? AND channel = ?", whole(body.reply), c.id);
    const id = db.tx(() => {
      const r = Number(db.run("INSERT INTO messages (channel, author, body, sticker, reply, at) VALUES (?,?,?,?,?,?)",
        c.id, me, words, st ? JSON.stringify({ name: st.name, file: st.file }) : null, reply?.id || null, now()).lastInsertRowid);
      for (const f of files) {
        if (!db.run("UPDATE files SET use = 'message', message = ? WHERE id = ? AND owner = ? AND use IS NULL AND got = size", r, f, me).changes) fail(400, "One of those files hasn't finished uploading.");
      }
      for (const u of mentionsIn(words, me, c, reply)) db.run("INSERT INTO mentions (message, user) VALUES (?,?)", r, u);
      db.run("INSERT INTO reads (user, channel, last) VALUES (?,?,?) ON CONFLICT DO UPDATE SET last = excluded.last", me, c.id, r);
      return r;
    });
    const m = messageView(id), pinged = new Set(db.all("SELECT user FROM mentions WHERE message = ?", id).map((r) => r.user)), people = withUsers([m]).users;
    const nonce = typeof body.nonce === "string" ? body.nonce.slice(0, 40) : undefined;
    for (const u of viewers(c)) live.toUser(u, { t: "message", message: m, users: people, ping: pinged.has(u), ...(u === me && { nonce }) });
    return { id };
  });

  on("PATCH", "/messages/:id", ({ me, p, body }) => {
    const { m, ch } = seeMessage(me, p[0]);
    if (m.author !== me || m.kind !== "msg") fail(403, "You can only edit your own messages.");
    if (!ctx.canPost(me, ch)) fail(403, "You can't post here any more.");
    const words = text(body.body, MAX_BODY, "A message");
    if (!words && !m.sticker && !db.get("SELECT 1 AS x FROM files WHERE message = ?", m.id)) fail(400, "Say something, or delete it instead.");
    db.tx(() => {
      db.run("UPDATE messages SET body = ?, edited = ? WHERE id = ?", words, now(), m.id);
      db.run("DELETE FROM mentions WHERE message = ?", m.id);
      const re = m.reply && db.get("SELECT author FROM messages WHERE id = ?", m.reply);
      for (const u of mentionsIn(words, me, ch, re)) db.run("INSERT INTO mentions (message, user) VALUES (?,?)", m.id, u);
    });
    tellMessage("edit", ch, m.id);
  });

  on("DELETE", "/messages/:id", ({ me, p }) => {
    const { m, ch } = seeMessage(me, p[0]);
    if (m.author !== me && !(ch.guild && isMod(roleIn(me, ch.guild)))) fail(403, "You can only delete your own messages.");
    const files = db.all("SELECT id FROM files WHERE message = ?", m.id);
    db.run("DELETE FROM messages WHERE id = ?", m.id);
    for (const f of files) ctx.dropFile(f.id);
    live.toChannel(ch, { t: "delete", channel: ch.id, id: m.id });
  });

  on("PUT", "/messages/:id/pin", ({ me, p, body }) => {
    const { m, ch } = seeMessage(me, p[0]);
    if (ch.guild) needMod(me, ch.guild);
    db.run("UPDATE messages SET pinned = ? WHERE id = ?", body.on ? 1 : 0, m.id);
    tellMessage("edit", ch, m.id);
  });
  on("GET", "/channels/:id/pins", ({ me, p }) => withUsers(messageViews(db.all("SELECT * FROM messages WHERE channel = ? AND pinned = 1 ORDER BY id DESC LIMIT 200", seeChannel(me, p[0]).id))));

  on("PUT", "/messages/:id/react", ({ me, p, body }) => {
    const { m, ch } = seeMessage(me, p[0]);
    ctx.limit("react:" + me, 30, 10_000);
    if (body.on) {
      if (!ch.guild && !ctx.canPost(me, ch)) fail(403, "You can't message this person.");
      const e = reactionKey(me, body.emoji, m.id);
      const kinds = db.all("SELECT DISTINCT emoji FROM reactions WHERE message = ?", m.id);
      if (kinds.length >= 50 && !kinds.some((k) => k.emoji === e)) fail(400, "That message has enough reactions.");
      db.run("INSERT OR IGNORE INTO reactions (message, emoji, user, at) VALUES (?,?,?,?)", m.id, e, me, now());
    } else db.run("DELETE FROM reactions WHERE message = ? AND emoji = ? AND user = ?", m.id, String(body.emoji), me);
    live.toChannel(ch, { t: "reactions", channel: ch.id, id: m.id, reactions: messageView(m.id).reactions });
  });

  on("GET", "/search", ({ me, url }) => {
    ctx.limit("search:" + me, 40, 10_000);
    const q = (k) => url.searchParams.get(k) || "";
    const words = q("q").slice(0, 200).match(/[\p{L}\p{N}_]+/gu) || [];
    if (!words.length) return { messages: [], users: {} };
    const where = q("channel") ? [seeChannel(me, q("channel")).id]
      : q("guild") ? (needMember(me, q("guild")), db.all("SELECT * FROM channels WHERE guild = ?", q("guild")).filter((c) => canSee(me, c)).map((c) => c.id))
      : db.all("SELECT channel FROM dm_members WHERE user = ?", me).map((r) => r.channel);
    if (!where.length) return { messages: [], users: {} };
    const from = q("from"), marks = where.map(() => "?").join(",");
    const rows = db.all(`SELECT m.* FROM messages_fts f JOIN messages m ON m.id = f.rowid WHERE messages_fts MATCH ? AND m.channel IN (${marks}) ${from ? "AND m.author = ?" : ""} ORDER BY m.id DESC LIMIT 50`,
      words.map((w) => `"${w}"*`).join(" "), ...where, ...(from ? [from] : []));
    return withUsers(messageViews(rows));
  });

  // Custom emoji, stickers and sounds
  on("POST", "/guilds/:id/emoji", ({ me, p, body }) => {
    needMod(me, p[0]);
    const kind = oneOf(body.kind, ["emoji", "sticker", "sound"], "kind");
    const name = line(body.name, 32, "Name", 2).replace(/[^\w]+/g, "_");
    const id = newId();
    db.tx(() => {
      if (db.get("SELECT 1 AS x FROM emoji WHERE guild = ? AND kind = ? AND name = ?", p[0], kind, name)) fail(409, `There's already one called ${name}.`);
      const f = takeAsset(me, body.file || fail(400, "Upload a file first."), kind === "sound" ? AUDIO : IMAGE, kind === "sound" ? "A sound" : "The picture");
      db.run("INSERT INTO emoji (id, guild, kind, name, file, by) VALUES (?,?,?,?,?,?)", id, p[0], kind, name, f, me);
    });
    tellGuild(p[0]);
    return { id };
  });
  on("DELETE", "/emoji/:id", ({ me, p }) => {
    const e = db.get("SELECT * FROM emoji WHERE id = ?", p[0]) || fail(404, "No such emoji.");
    needMod(me, e.guild);
    db.run("DELETE FROM emoji WHERE id = ?", e.id);
    // Old messages still show it, so the picture stays on disk.
    tellGuild(e.guild);
  });

  return {
    canOpenFile: ctx.canOpenFile,
    async dispatch(req, res, url, body) {
      let wrongMethod = false;
      for (const r of routes) {
        const m = r.re.exec(url.pathname);
        if (!m) continue;
        if (r.method !== req.method) { wrongMethod = true; continue; }
        const session = r.open ? null : ctx.sessionOf(req) || fail(401, "Sign in first.");
        return r.fn({ req, res, url, body, session, me: session?.user, p: m.slice(1).map(decodeURIComponent) });
      }
      fail(wrongMethod ? 405 : 404, "No such thing.");
    },
  };
}

// HTTP: cookies, origin checks, routing, the static client, uploads and downloads.
// What each route is allowed to do lives in api.mjs; live events and calls live in live.mjs.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { openDb, newId } from "./db.mjs";
import { createLive } from "./live.mjs";
import { createApi, Fail } from "./api.mjs";

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; " +
  "media-src 'self' blob: mediastream:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// The only types a browser is allowed to open in place. Anything else is a download, so nobody can
// upload a web page and have it run as this site.
const INLINE = /^(image\/(png|jpeg|gif|webp|avif|bmp)|video\/(mp4|webm|quicktime|ogg)|audio\/(mpeg|mp4|aac|ogg|webm|wav|x-wav|flac|x-m4a))$/;

export const CHUNK = 8 * 1024 * 1024;          // uploads arrive in pieces, so proxies with body limits don't matter
const DAY = 86_400_000, SESSION_DAYS = 180;
const sha = (s) => createHash("sha256").update(s).digest("hex");

export function createApp({ dir, env = {}, log = () => {} }) {
  const db = openDb(dir);
  const filesDir = path.join(dir, "files");
  const ctx = {
    db, dir, filesDir, env, log, newId,
    minFree: Number(env.SLOPCORD_MIN_FREE_GB ?? 5) * 1024 ** 3,
    maxUpload: env.SLOPCORD_MAX_UPLOAD_GB ? Number(env.SLOPCORD_MAX_UPLOAD_GB) * 1024 ** 3 : Infinity,
    ice: iceServers(env),
  };

  // --- who is asking -----------------------------------------------------------------------------
  const local = (req) => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || "");
  // Only a proxy on this same machine (Tailscale, cloudflared, Caddy) is believed about addresses.
  const clientIp = (req) => {
    const fwd = local(req) && req.headers["x-forwarded-for"];
    return fwd ? String(fwd).split(",").pop().trim() : req.socket.remoteAddress || "?";
  };
  // Someone sitting at this computer, not someone arriving through a tunnel.
  const atTheKeyboard = (req) => local(req) && !req.headers["x-forwarded-for"] && !req.headers["x-forwarded-host"] &&
    !req.headers["cf-connecting-ip"] && !req.headers["forwarded"] && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || "");
  const secure = (req) => local(req) && String(req.headers["x-forwarded-proto"] || "").startsWith("https");

  const sameOrigin = (req) => {
    const o = req.headers.origin;
    if (o) { try { return new URL(o).host === req.headers.host; } catch { return false; } }
    const s = req.headers["sec-fetch-site"];
    return !s || s === "same-origin" || s === "none";
  };
  const token = (req) => /(?:^|;\s*)slop_sid=([\w-]+)/.exec(req.headers.cookie || "")?.[1];
  const sessionOf = (req) => {
    const t = token(req);
    if (!t) return null;
    return db.get("SELECT hash, user FROM sessions WHERE hash = ? AND created > ?", sha(t), Date.now() - SESSION_DAYS * DAY) || null;
  };
  ctx.startSession = (req, res, user) => {
    const t = randomBytes(32).toString("base64url");
    db.run("INSERT INTO sessions (hash, user, agent, created) VALUES (?,?,?,?)", sha(t), user, String(req.headers["user-agent"] || "").slice(0, 200), Date.now());
    res.setHeader("Set-Cookie", `slop_sid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure(req) ? "; Secure" : ""}`);
  };
  ctx.clearCookie = (res) => res.setHeader("Set-Cookie", "slop_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
  Object.assign(ctx, { clientIp, atTheKeyboard, sameOrigin, sessionOf });

  // Sliding-window rate limit, in memory.
  const hits = new Map();
  ctx.limit = (key, max, ms) => {
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => t > now - ms);
    if (list.length >= max) throw new Fail(429, "Too fast. Give it a moment and try again.");
    list.push(now);
    hits.set(key, list);
  };

  const live = (ctx.live = createLive(ctx));
  const api = createApi(ctx);

  // --- plumbing ----------------------------------------------------------------------------------
  const json = (res, status, body) => {
    const s = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(s) });
    res.end(s);
  };
  async function readBody(req, max) {
    const parts = [];
    let n = 0;
    for await (const c of req) {
      if ((n += c.length) > max) throw new Fail(413, "That is too big.");
      parts.push(c);
    }
    return Buffer.concat(parts);
  }

  function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel === "/" || /^\/(invite|c)\/[^/]+$/.test(rel)) rel = "/index.html";   // addresses the client handles itself
    const file = path.join(PUBLIC, path.normalize(rel));
    let st;
    try { st = file.startsWith(PUBLIC + path.sep) ? fs.statSync(file) : null; } catch { st = null; }
    if (!st?.isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    const head = { ETag: etag, "Cache-Control": rel.startsWith("/fonts/") ? "public, max-age=31536000, immutable" : "no-cache" };
    if (req.headers["if-none-match"] === etag) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Content-Length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }

  async function serveFile(req, res, url) {
    const id = url.pathname.split("/")[2];
    const s = sessionOf(req);
    const f = s && db.get("SELECT * FROM files WHERE id = ?", id);
    if (!f || f.got < f.size || !api.canOpenFile(s.user, f)) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const inline = INLINE.test(f.type) && !url.searchParams.has("download");
    const head = {
      "Content-Type": inline ? f.type : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
      "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, max-age=604800, immutable",
      "Accept-Ranges": "bytes",
    };
    let start = 0, end = f.size - 1, status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (m && (m[1] || m[2])) {                 // seeking in video needs ranges
      if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, f.size - +m[2]);
      if (start > end) { res.writeHead(416, { "Content-Range": `bytes */${f.size}` }); return res.end(); }
      status = 206;
      head["Content-Range"] = `bytes ${start}-${end}/${f.size}`;
    }
    res.writeHead(status, { ...head, "Content-Length": end - start + 1 });
    if (req.method === "HEAD" || !f.size) return res.end();
    await pipeline(fs.createReadStream(path.join(filesDir, f.id), { start, end }), res).catch(() => {});
  }

  const busy = new Set();
  async function receiveChunk(req, res, url) {
    const s = sessionOf(req);
    if (!s) throw new Fail(401, "Sign in first.");
    const id = url.pathname.split("/")[3];
    const f = db.get("SELECT * FROM files WHERE id = ? AND owner = ?", id, s.user);
    if (!f) throw new Fail(404, "No such upload.");
    if (busy.has(id)) throw new Fail(409, "That upload is already receiving a piece.");
    busy.add(id);
    try {
      const buf = await readBody(req, CHUNK);
      // The client says where it thinks it is; when a retry disagrees, the reply tells it where to resume.
      if (Number(url.searchParams.get("at")) !== f.got) return json(res, 409, { error: "Out of step", got: f.got });
      if (f.got + buf.length > f.size) throw new Fail(400, "More data than promised.");
      const fh = await fs.promises.open(path.join(filesDir, id), "r+");      // made empty when the upload began
      try { for (let n = 0; n < buf.length;) n += (await fh.write(buf, n, buf.length - n, f.got + n)).bytesWritten; } finally { await fh.close(); }
      db.run("UPDATE files SET got = ? WHERE id = ?", f.got + buf.length, id);
      json(res, 200, { got: f.got + buf.length, done: f.got + buf.length === f.size });
    } finally { busy.delete(id); }
  }

  async function handle(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", CSP);
    res.setHeader("X-Robots-Tag", "noindex");
    const url = new URL(req.url, "http://x");
    const read = req.method === "GET" || req.method === "HEAD";
    if (!url.pathname.startsWith("/api/")) {
      if (!read) { res.writeHead(405); return res.end(); }
      return url.pathname.startsWith("/f/") ? serveFile(req, res, url) : serveStatic(req, res, url);
    }
    if (!read && !sameOrigin(req)) throw new Fail(403, "Wrong origin.");
    if (req.method === "PUT" && /^\/api\/uploads\/[\w-]+$/.test(url.pathname)) return receiveChunk(req, res, url);
    const raw = read ? null : await readBody(req, 512 * 1024);
    let body = {};
    if (raw?.length) {
      if (!/^application\/json/.test(req.headers["content-type"] || "")) throw new Fail(415, "Send JSON.");
      try { body = JSON.parse(raw); } catch { throw new Fail(400, "That was not JSON."); }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Fail(400, "Send an object.");
    }
    json(res, 200, (await api.dispatch(req, res, url, body)) ?? { ok: true });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      if (res.headersSent) return res.destroy();
      if (e instanceof Fail) return json(res, e.status, { error: e.message });
      if (e instanceof URIError) return json(res, 400, { error: "Bad address." });
      log(e);
      json(res, 500, { error: "Something broke on the server." });
    });
  });
  server.requestTimeout = 10 * 60_000;         // a slow uplink may need a while for one 8 MB piece
  live.attach(server);

  // Uploads nobody ever sent, replaced avatars, old sessions, stale rate-limit entries.
  const sweep = () => {
    for (const f of db.all("SELECT id FROM files WHERE use IS NULL AND created < ?", Date.now() - DAY)) ctx.dropFile(f.id);
    db.run("DELETE FROM sessions WHERE created < ?", Date.now() - SESSION_DAYS * DAY);
    for (const [k, l] of hits) if (l.at(-1) < Date.now() - 3600_000) hits.delete(k);
  };
  ctx.dropFile = (id) => {
    db.run("DELETE FROM files WHERE id = ?", id);
    fs.rm(path.join(filesDir, id), { force: true }, () => {});
  };
  sweep();
  const timer = setInterval(sweep, 3600_000);
  timer.unref();

  return {
    server, ctx, sweep,
    close: () => new Promise((done) => {
      clearInterval(timer);
      live.close();
      server.close(() => { db.close(); done(); });
      server.closeAllConnections();
    }),
  };
}

function iceServers(env) {
  const list = [{ urls: (env.SLOPCORD_STUN || "stun:stun.cloudflare.com:3478,stun:stun.l.google.com:19302").split(",").map((s) => s.trim()) }];
  if (env.SLOPCORD_TURN_URL) list.push({ urls: env.SLOPCORD_TURN_URL.split(",").map((s) => s.trim()), username: env.SLOPCORD_TURN_USER || "", credential: env.SLOPCORD_TURN_PASS || "" });
  return list;
}

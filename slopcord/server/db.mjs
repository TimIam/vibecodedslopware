// The database: one SQLite file. Everything Slopcord knows is in here, except uploads, which are
// plain files in <data>/files. Copy the data folder and you have a complete backup.
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SCHEMA = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  pass TEXT NOT NULL,
  avatar TEXT, banner TEXT,
  bio TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  c1 TEXT, c2 TEXT,
  presence TEXT NOT NULL DEFAULT 'online',
  created INTEGER NOT NULL
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent TEXT, created INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user);
CREATE TABLE guilds (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT,
  created INTEGER NOT NULL
);
CREATE TABLE members (
  guild TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','mod','member')),
  nick TEXT, avatar TEXT, joined INTEGER NOT NULL,
  PRIMARY KEY (guild, user)
);
CREATE INDEX members_user ON members(user);
CREATE TABLE bans (
  guild TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (guild, user)
);
CREATE TABLE blocks (
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (user, target)
);
-- type: text and voice live in a guild; dm has no guild and its people are in dm_members.
CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  guild TEXT REFERENCES guilds(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('text','voice','dm')),
  name TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  pos INTEGER NOT NULL DEFAULT 0,
  private INTEGER NOT NULL DEFAULT 0,  -- only the owner and mods can see it
  locked INTEGER NOT NULL DEFAULT 0,   -- only the owner and mods can post
  grp INTEGER NOT NULL DEFAULT 0,      -- a group DM, as opposed to one to one
  created INTEGER NOT NULL
);
CREATE INDEX channels_guild ON channels(guild);
CREATE TABLE dm_members (
  channel TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (channel, user)
);
CREATE INDEX dm_members_user ON dm_members(user);
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'msg',
  sticker TEXT, reply INTEGER,
  pinned INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL, edited INTEGER
);
CREATE INDEX messages_channel ON messages(channel, id);
CREATE INDEX messages_pinned ON messages(channel) WHERE pinned = 1;
CREATE TABLE mentions (
  message INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (user, message)
) WITHOUT ROWID;
CREATE INDEX mentions_message ON mentions(message);
CREATE TABLE reactions (
  message INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  PRIMARY KEY (message, emoji, user)
);
CREATE TABLE reads (
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  last INTEGER NOT NULL,
  PRIMARY KEY (user, channel)
);
-- use: NULL while nothing points at the file, 'message' (who may open it follows the message's
-- channel) or 'asset' (avatars, emoji and the like: anyone signed in).
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, type TEXT NOT NULL,
  size INTEGER NOT NULL, got INTEGER NOT NULL DEFAULT 0,
  w INTEGER, h INTEGER,
  use TEXT, message INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  created INTEGER NOT NULL
);
CREATE INDEX files_message ON files(message);
CREATE TABLE emoji (
  id TEXT PRIMARY KEY,
  guild TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('emoji','sticker','sound')),
  name TEXT NOT NULL, file TEXT NOT NULL, by TEXT NOT NULL,
  UNIQUE (guild, kind, name)
);
CREATE TABLE invites (
  code TEXT PRIMARY KEY COLLATE NOCASE,
  guild TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uses INTEGER NOT NULL DEFAULT 0, max INTEGER, expires INTEGER,
  created INTEGER NOT NULL
);
CREATE VIRTUAL TABLE messages_fts USING fts5(body, content='messages', content_rowid='id', tokenize='unicode61');
CREATE TRIGGER messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(rowid, body) VALUES (new.id, new.body);
END;
CREATE TRIGGER messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, body) VALUES ('delete', old.id, old.body);
END;
CREATE TRIGGER messages_au AFTER UPDATE OF body ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, body) VALUES ('delete', old.id, old.body);
  INSERT INTO messages_fts(rowid, body) VALUES (new.id, new.body);
END;
`;

// Later versions append their changes here; user_version counts how many have run.
const MIGRATIONS = [SCHEMA];

export function openDb(dir) {
  fs.mkdirSync(path.join(dir, "files"), { recursive: true });
  const raw = new DatabaseSync(path.join(dir, "slopcord.db"));
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 3000;");

  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = raw.prepare(sql)));
    return s;
  };
  let depth = 0;
  const db = {
    get: (sql, ...a) => stmt(sql).get(...a),
    all: (sql, ...a) => stmt(sql).all(...a),
    run: (sql, ...a) => stmt(sql).run(...a),
    tx(fn) {                       // fn must not await: the whole server shares this connection
      if (depth) return fn();
      raw.exec("BEGIN IMMEDIATE");
      depth++;
      try { const r = fn(); raw.exec("COMMIT"); return r; }
      catch (e) { raw.exec("ROLLBACK"); throw e; }
      finally { depth--; }
    },
    close: () => raw.close(),
  };

  let v = raw.prepare("PRAGMA user_version").get().user_version;
  for (; v < MIGRATIONS.length; v++) db.tx(() => { raw.exec(MIGRATIONS[v]); raw.exec(`PRAGMA user_version = ${v + 1}`); });
  return db;
}

export const newId = (bytes = 9) => randomBytes(bytes).toString("base64url");

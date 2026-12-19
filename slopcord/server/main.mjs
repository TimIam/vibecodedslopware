// node server/main.mjs                        start Slopcord on http://localhost:4747
// node server/main.mjs reset <username>       give someone who forgot their password a new one
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createApp } from "./app.mjs";
import { openDb } from "./db.mjs";
import { hashPassword } from "./api.mjs";

const env = process.env;
// Outside the code on purpose: updating, moving or deleting this folder never touches anyone's messages.
const dir = path.resolve(env.SLOPCORD_DATA || path.join(os.homedir(), "slopcord-data"));

if (process.argv[2] === "reset") {
  const db = openDb(dir), name = process.argv[3] || "";
  const u = db.get("SELECT id FROM users WHERE username = ?", name);
  if (!u) { console.error(name ? `There's no account called "${name}".` : "Usage: node server/main.mjs reset <username>"); process.exit(1); }
  const pw = randomBytes(9).toString("base64url");
  db.run("UPDATE users SET pass = ? WHERE id = ?", await hashPassword(pw), u.id);
  db.run("DELETE FROM sessions WHERE user = ?", u.id);
  db.close();
  console.log(`${name}'s new password is ${pw}\nThey can change it under Settings.`);
} else {
  const app = createApp({ dir, env, log: (e) => console.error(new Date().toISOString(), e) });
  const port = Number(env.PORT) || 4747, host = env.HOST || "127.0.0.1";
  app.server.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? `Port ${port} is taken. Is Slopcord already running?` : e); process.exit(1); });
  app.server.listen(port, host, () => {
    console.log(`Slopcord is running at http://localhost:${port}`);
    console.log(`Everything is stored in ${dir}`);
    if (!app.ctx.db.get("SELECT 1 AS x FROM users LIMIT 1")) console.log("Open that address on this computer to make the first account.");
    if (host === "127.0.0.1") console.log(`To let friends in: tailscale funnel ${port}   (see README.md)`);
  });
  let stopping = false;
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { if (stopping) process.exit(1); stopping = true; app.close().then(() => process.exit(0)); });
}

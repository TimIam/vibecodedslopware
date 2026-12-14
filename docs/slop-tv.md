# Slop TV (live streaming)

Live streams of people vibe coding, at **vibecodedslopware.com/live/**. A streamer shares one monitor
or up to four from a browser tab; a viewer picks a monitor, watches them all at once, or keeps one
big with the rest in the corner. The home page shows whoever is live in a small corner window.

| Page | What |
|---|---|
| `/live/` | Who is live now |
| `/live/watch/?c=<handle>` | The player. Number keys switch monitors, `A` or `0` shows all |
| `/live/studio/` | Sign in, channel, stream key, go live. Moderators also get the moderation table here |
| `/live/window.js` | The corner window; any page can add it with one `<script>` tag |

## How it works

- **Accounts** are Supabase Auth (email and password, confirmed by email) in the forageAIv2 project,
  the same one the storefront dashboard uses. A person is a streamer once they save a channel
  (handle, display name, bio).
- **A new channel cannot stream until a moderator approves it.** Moderators are the storefront
  dashboard's members (`storefront.members`). They approve, suspend, and end streams from the
  studio page. Set `STREAM_OPEN_SIGNUP=1` to let new channels stream without approval.
- **Stream keys** (`slop_live_…`, 256 random bits) let a browser broadcast without a sign-in. One
  active key per channel, shown once, stored only as a SHA-256 hash, replaced or revoked from the
  studio. A key can start, feed and stop that channel's stream and nothing else: it cannot read or
  change the account. Suspending a channel revokes its key.
- **A stream** is one video track per monitor and at most one sound track (whatever audio the shared
  screens carry plus the microphone, mixed in the browser). Viewers always receive every monitor,
  which is why switching is instant.
- **Liveness** is a heartbeat from the studio every few seconds. A stream with no heartbeat for
  45 seconds is closed. The heartbeat also carries a 320×180 snapshot of monitor 1 every 20 seconds,
  which is what the directory and the home-page window show.

### Getting the video to viewers: two transports

The server picks one when a stream starts.

| | `p2p` (default) | `sfu` (when the relay is configured) |
|---|---|---|
| Path | The streamer's browser sends to each viewer | The streamer sends once to Cloudflare Realtime; viewers pull from it |
| Audience | Capped (`STREAM_P2P_VIEWERS`, default 8). Every viewer costs the streamer upload | Limited by Cloudflare, not by the streamer |
| Addresses | With the site's TURN relay (production) both sides use only the relay, so neither learns the other's address | Nobody connects to anybody but Cloudflare |
| Cost | TURN egress | SFU egress. TURN and SFU share 1,000 GB free a month, then $0.05/GB |
| Tested | Yes: `tools/stream/e2e.mjs` runs it in two browser profiles | **Not yet run against Cloudflare.** Written from the API docs; needs the app id and secret |

To turn the relay on: Cloudflare dashboard → Realtime → SFU → create an app, then set
`CLOUDFLARE_SFU_APP_ID` and `CLOUDFLARE_SFU_APP_SECRET` on the Vercel project and redeploy. Streams
started after that use it. Try a stream with two browsers before relying on it.

## Security

- The `stream` schema is not exposed through Supabase's REST API, every table has RLS on with no
  policies, and the only door is `public.slop_stream(op, a)`, executable by `service_role` alone.
  A browser's public key or a signed-in user's token reaches nothing. `tools/stream.test.mjs`
  checks that as the `anon` and `authenticated` roles.
- `api/stream.js` works out who is calling (Supabase checks the token on every request; a stream key
  is looked up by hash) and passes the verified user id to the database. Nothing a browser sends
  says who it is.
- Requests from other sites are refused (`Origin` / `Sec-Fetch-Site`). Watching, viewer pings,
  reports, key replacement, channel edits, going live and wrong stream keys are rate limited per
  address. Addresses are never stored, only a keyed hash.
- Names, titles and bios are stored as plain text with control and direction-override characters
  removed, and every page writes them with `textContent`. Snapshots are accepted only if they are
  JPEGs and are served as `image/jpeg` with `nosniff`.
- `/live/` pages are sent with a Content-Security-Policy that allows only this site's own scripts and
  styles and connections to this site and Supabase, forbids framing, and limits screen capture and
  the microphone to this origin (`LIVE_HEADERS` in `tools/versions.mjs`, which writes `vercel.json`).
- The sign-in session and a pasted stream key live in `sessionStorage`: they end with the tab.
- Viewers can report a stream; reports show in the moderation table.

## Going live in production

1. Apply `supabase/migrations/20261214120000_stream.sql` to forageAIv2, on its own.
2. Nothing new is needed in Vercel: the API reuses `STOREFRONT_SUPABASE_URL`,
   `STOREFRONT_SUPABASE_PUBLISHABLE_KEY` and `STOREFRONT_SUPABASE_SECRET_KEY` (override with
   `STREAM_SUPABASE_*` to move it to another project). Those are set for Production only, so preview
   deployments show "not switched on" and no corner window.
3. In Supabase → Authentication → URL Configuration, add
   `https://vibecodedslopware.com/live/studio/` to the redirect URLs, or the confirmation and
   password-reset emails will land on ForageAI's site instead of the studio.
4. Sign up at `/live/studio/`, save your channel, and approve it from the moderation table (you must
   be a `storefront.members` owner or admin to see it).

Things to know:

- The Auth project is shared with ForageAI: a ForageAI account can sign in here, emails come from
  that project's templates, and its password rules and sign-up rate limits apply.
- Streaming needs a desktop browser (`getDisplayMedia`). Phones can watch but not broadcast.
- Each monitor is a separate screen-share prompt; pick "Entire screen" and a different display each
  time. Tick "share audio" on one of them to send system sound.
- OBS is not supported yet. It would need a WHIP endpoint in front of the relay.
- There is no chat and no recording.

## Local development

```bash
echo STREAM_DEV=pglite >> .env.local
npm run dev                                   # http://localhost:3131/live/studio/
npm run test:stream                           # the API against PGlite and the real migration
node tools/stream/e2e.mjs                     # two browsers: go live, watch, switch monitors
```

`STREAM_DEV=pglite` swaps Supabase for an in-memory Postgres with three fixture accounts (a
moderator, an approved streamer, a new account). It only works off Vercel and on localhost. Add
`?fake` to the studio URL to share moving test cards instead of real screens.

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

## Chat

One room per channel, beside the stream and in the streamer's studio (`live/chat.js`). People chat
under their channel handle, so chatting needs an account, the terms agreed to, and a handle; anyone
can read. Chat is open while the channel is live. Messages are plain text (300 characters), fetched
by polling `?view=chat` every 2.5 seconds (CDN-cached for 2), kept for 24 hours, limited to five per
ten seconds per person. The streamer, and site moderators, can remove a message, mute its author for
ten minutes, or ban them from that chat; the studio lists the muted and banned with a way back in.

## Streaming from OBS

`api/whip.js` is a WHIP endpoint. In OBS: Settings → Stream → Service **WHIP**, Server
`https://vibecodedslopware.com/api/whip`, Bearer Token = the stream key. The offer is handed to the
Cloudflare relay and viewers pull from it, so **OBS works only when the relay is configured**
(`CLOUDFLARE_SFU_APP_ID` / `CLOUDFLARE_SFU_APP_SECRET`); without it the endpoint answers 503 and the
studio says so. The same gates apply as in the browser (approved channel, terms, not suspended).

- An OBS stream is one picture (one video track, plus sound). Multi-monitor streams come from the
  browser studio, or from composing the monitors in an OBS scene.
- The title comes from "Title for streams from OBS" in the studio.
- OBS sends no heartbeat. Whenever somebody looks at the directory, a channel or their own account,
  the server asks the relay about OBS streams it has not checked for 15 seconds and closes those whose
  publisher is gone (`tend()` in `lib/stream/server.js`). Stopping OBS also sends a DELETE.
- OBS streams have no snapshot, so the home page window and directory show them without a picture.
- Tested against a pretend relay only (`tools/stream-whip.test.mjs`). It has not run against
  Cloudflare or a real OBS yet.

## Terms and legal pages

`live/legal/` holds the Terms of Service, Community Guidelines, Privacy Policy and Copyright (DMCA)
Policy; every Slop TV page links them in its footer. After signing in, a person must tick "I am 18 or
older" and "I agree" before they can pick a handle, make a key, chat or stream. The server records
who agreed to which version and when (`stream.accepts`) and refuses those actions without it.
Changing `TERMS_VERSION` in `lib/stream/core.js` asks everyone again.

Moderators can give a channel a copyright strike from the moderation table: it ends the stream, and
the third suspends the channel (the repeat-infringer policy the DMCA page promises).

Before relying on these pages:

- They were drafted without a lawyer. Have one read them, in particular the dispute section (Colorado
  law and courts were assumed) and whether you want an arbitration clause.
- `legal@vibecodedslopware.com` is used throughout as the contact and copyright agent address. That
  mailbox must exist and be read.
- DMCA safe harbor needs a designated agent registered with the U.S. Copyright Office
  (https://www.copyright.gov/dmca-directory/, a small fee, renewed every three years), with a name,
  postal address, phone and email.
- U.S. law requires reporting apparent child sexual abuse material to NCMEC's CyberTipline.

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
- There is no recording.

## Local development

```bash
echo STREAM_DEV=pglite >> .env.local
npm run dev                                   # http://localhost:3131/live/studio/
npm run test:stream                           # the API (and OBS ingest) against PGlite and the real migration
node tools/stream/e2e.mjs                     # three browsers: go live, watch, switch monitors, chat, agree to terms
```

`STREAM_DEV=pglite` swaps Supabase for an in-memory Postgres with three fixture accounts (a
moderator, an approved streamer, a new account). It only works off Vercel and on localhost. Add
`?fake` to the studio URL to share moving test cards instead of real screens.

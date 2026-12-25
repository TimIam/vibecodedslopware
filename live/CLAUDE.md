# Slop TV

Slop TV, live streaming: `/live/` lists who is live, `/live/watch/?c=<handle>` is the player (one video per monitor: pick one, all at once, or picture in picture), `/live/studio/` is where a streamer signs in, sets up a channel, manages the stream key and goes live with one to four screens.

- `window.js` is the little corner window on the home page.
- `rtc.js` holds both transports (browser to viewers, or through Cloudflare's relay); the server is `api/stream.js` + `lib/stream/` and the database is the `stream` schema.
- Start with `docs/slop-tv.md`.
- Tests: `npm run test:stream`, and `node tools/stream/e2e.mjs` against `STREAM_DEV=pglite npm run dev`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.

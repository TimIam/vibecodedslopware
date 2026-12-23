# Getting people together

`js/net.js` (its header is the API), `supabase/migrations/20261222200000_snowbodys_safe.sql` (the matchmaker),
`vendor/realtime/supabase.js` (supabase-js 2.101.1, unchanged, loaded only when going online).

## The path of a player

1. `createNet` makes up a secret uuid and calls `snow_enter`. The answer is a seat (room id, host, roster) or a place in the queue.
2. Seated: it listens on its own Realtime channel, `snow:<room id>:<my public id>`. Only members know the room id.
3. A guest sends the host an offer (with the addresses found in the first 300 ms inside it), the host answers, two data channels
   open: `u` (unordered, no retransmits) and `r` (reliable, ordered). Nothing of the game passes through Supabase.
4. `snow_beat` keeps the seat: every 5 s for a guest, 2 s for a host, 3 s in the queue, about 0.5 s while looking for a new host.

Messages go to one listener each, sent over Realtime's HTTP endpoint, so a new line costs about 4 small messages. (One shared
channel would deliver each to all sixteen; a host change would then pass the project's limit of 500 a second.)

## Matchmaker rules

- 10 rooms at once, private ones included; 16 seats each. The fullest public room with a free seat first.
- One queue, in order of arrival. Someone who cannot use what is free (wants a private room, avoids the only one with a seat)
  keeps their place and does not block the others. Coming back within 40 s because the room could not be reached keeps the place too.
- A player silent for 17 s is gone, an empty room goes with its last player. Every call cleans up first, so there is no cron job.
- `PROTO` in net.js: raise it when old and new pages cannot play together. They then never share a room, and a code from the other
  version says "reload".
- Host replaced when: it leaves; silent 12 s; silent 4.5 s and one player has lost it; at least two others and more than half of them
  have lost it; it asks (`net.resign()`). Next is whoever has been seated longest and is still calling; ex-hosts go last.
  A single complaint about a host that keeps calling does nothing.
- Caps: 40 calls per player and 600 per address in ten seconds; 40 seats and 3 private rooms per address (stored as a salted hash,
  gone within a minute); names 16 characters without markup or invisible characters. Still put names on the page with `textContent`.
- Everything is under one advisory lock. A call takes 1 to 3 ms with a full house; 160 players make about 40 a second.

What it does not stop: a player in a room can send its members false signalling (they know the room id), and a cheating host can cheat.

## When things go wrong

| | |
|---|---|
| Host leaves or closes the tab | goodbye on the line and `snow_leave`: everyone on the new host in 0.5 to 1.2 s |
| Host's computer dies | no bytes at all for about 3 s, then reports: 2.5 to 4.5 s in all; up to about 5.5 s with one guest |
| Host's page is stuck (loading a level) | its browser still acknowledges pings, so it is not dropped until 9 s |
| Guest cannot open a line in 12 s | leaves, enters again avoiding that room; a friend's room gets a second 12 s, then `no_line` |
| One line drops | that guest calls again at once |
| Matchmaker unreachable during a game | the game goes on; a non-fatal `offline`; the seat is taken up again later, the lines too, or are made again if the matchmaker had forgotten us (17 s) |
| Tab hidden | timers run in a worker (`ticker`). A phone that freezes the page loses the seat after 17 s and enters again when it wakes |

## Local mode

`local: true` (`?net=local`): the same rules in localStorage under a Web Lock, signalling by BroadcastChannel, real WebRTC between tabs of one
browser profile with host addresses only. Stuck? `localStorage.removeItem('snow-net-local')`.
The rules exist twice (SQL and `rpcLocal`): change both.

## Checks

- `node snowbodys-safe/tools/net-db-check.mjs`: the SQL on PGlite (`npm install`, or `SNOW_PGLITE=<package folder>`).
- `node snowbodys-safe/tools/net-check.mjs`: real Chrome pages in local mode. `--net`: real Realtime and STUN with the SQL in PGlite, two
  browsers, one of them killed. `--live`: all real, once the migration is applied (takes real seats).
- Race between real connections, 2026-12-22, on a throwaway Postgres 17: 300 `snow_enter` from 100 connections gave ten rooms of exactly 16
  and 140 waiting; then 4,580 mixed calls (beat with false reports, enter, private, leave) with never more than 10 rooms or 16 seats,
  never a room without a host, no deadlock.

To remove it all: `drop schema snow cascade; drop function public.snow_enter, public.snow_beat, public.snow_leave, public.snow_status;`

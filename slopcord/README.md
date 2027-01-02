# Slopcord

Chat, voice and screen sharing on a server you run yourself. It does what Discord does for a group of
friends, and the things Discord charges for are on for everyone, because there's nobody to charge.

| Discord sells | Here |
|---|---|
| Bigger uploads | No limit but the server's disk. Uploads resume if the connection drops |
| Custom and animated emoji and stickers anywhere | Anyone in a server can use its emoji in every server and message |
| HD and 4K streaming at 60 fps | Up to 4K or the screen's own size, up to 120 fps and 50 Mbps. You choose |
| Better voice quality | Up to 384 kbps |
| Animated avatars, banners, profile colours | All on |
| Long messages | 20,000 characters |
| Custom themes | Seven, plus a mixer for your own |
| Soundboard anywhere | Any server's sounds in any call |
| A custom invite link | Pick your own code |

It also has roles (owner, mod, member), private and read-only channels, categories, replies, reactions,
pins, search, mentions, unread tracking, group messages, blocking, kicks and bans, per-person volume and
push to talk.

## Start it

You need [Node.js](https://nodejs.org) 22.13 or newer. On Windows, double-click `start.cmd`. Anywhere else:

```
npm install
npm start
```

Open http://localhost:4747 **on that computer** and make the first account. Everyone after you needs an
invite link. Slopcord is up while that window is open and the computer is awake.

To start it with Windows, press Win+R, open `shell:startup`, and put a shortcut to `start.cmd` there.

## Let friends in

Out of the box only your own computer can reach it. It needs an https address for others, partly because
browsers refuse microphones without one. With [Tailscale](https://tailscale.com) (free) installed:

```
tailscale funnel --bg 4747
```

It prints an address like `https://your-pc.something.ts.net` that works for anyone, with nothing to
install on their side. The first time, it may ask you to allow Funnel for your account. Open Slopcord at
that address yourself, then make invites there so the links point to it. `tailscale funnel reset` takes
it off the internet again.

A Cloudflare Tunnel or any reverse proxy works too. It has to pass WebSockets, keep the `Host` header,
and set `X-Forwarded-For` and `X-Forwarded-Proto`.

Anyone with an invite link can make an account, so treat links like keys. They last a week unless you
choose otherwise.

## Looking after it

- **Backups:** everything is in `slopcord-data` in your home folder. Stop Slopcord and copy the folder.
- **Forgotten password:** there's no email, so you reset it: `start.cmd reset <username>`, or
  `node server/main.mjs reset <username>`.
- **Updates:** replace the code and restart. The database upgrades itself.

Settings are environment variables:

| Name | Default | What |
|---|---|---|
| `PORT` | 4747 | |
| `HOST` | 127.0.0.1 | Use `0.0.0.0` to allow your local network. Calls still need https |
| `SLOPCORD_DATA` | `~/slopcord-data` | Where everything is kept |
| `SLOPCORD_MAX_UPLOAD_GB` | no limit | Largest single file |
| `SLOPCORD_MIN_FREE_GB` | 5 | Uploads are refused when the disk would drop below this |
| `SLOPCORD_TURN_URL`, `_USER`, `_PASS` | none | A TURN relay for calls, see below |

## What it doesn't do

- **Calls are for small groups.** Callers connect straight to each other, so each person uploads one copy
  per listener. Voice is comfortable for around ten; cameras for four or five. Screens only go to people
  who press Watch.
- **Some pairs of people can't connect directly,** usually because of a strict router or phone network.
  Their tile says so. A TURN relay fixes it; [coturn](https://github.com/coturn/coturn) is the usual one.
- **People in a call can learn each other's internet address,** which comes with connecting directly.
- **No notifications once it's closed.** It has to be open in a tab or installed from the browser's menu.
- **Messages aren't end-to-end encrypted.** Whoever runs the server can read its database. Calls are
  encrypted between callers.
- No bots, threads or link previews, and no import from Discord.

## How it's built

`server/` is plain Node with one dependency (`ws`). `app.mjs` is HTTP and files, `api.mjs` is every rule
about who can do what, `live.mjs` is events and call signalling, `db.mjs` is the SQLite schema.
`public/` is the client: ES modules, no build step, no outside requests. `js/state.js` holds what the
client knows, `js/voice.js` the calls, `js/markdown.js` the message format.

```
npm test                 # permissions, uploads, calls signalling, text parsing
npm run test:browser     # the real client in Chrome, three people, including a three-way call
```

The browser test needs `playwright-core` (the parent repository has it) and Chrome. Add `-- --shots` to
save screenshots in `test/shots`. `tools/emoji.mjs` and `tools/art.mjs` rebuild the emoji list and artwork.

Fonts: Atkinson Hyperlegible Next and Bricolage Grotesque (SIL Open Font License, in `public/fonts`).
Emoji names: unicode-emoji-json and emojilib (MIT).

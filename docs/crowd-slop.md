# Crowd Slop

The idea board at **/crowd/**, reached from the "💡 Crowd Slop" tab that `site-nav.js` adds to every
page's top bar. People sign in with Google, post ideas, and upvote other people's ideas. Tim approves;
his own Claude Code (on his subscription, no API key) picks approved ideas up and builds them.

## Pieces

| Piece | What it does |
| --- | --- |
| `supabase/migrations/20261217120000_crowd.sql` | `crowd` schema in the shared forageAIv2 project: people, ideas, votes. RLS on, no policies; the only door is `public.slop_crowd(op, a)`, service role only. Applied 2026-12-17. |
| `api/crowd.js`, `lib/crowd.js` | The API. Decides who the caller is (Supabase session, a storefront owner/admin, or the pickup secret). |
| `crowd/` | The page. `core.js` is sign-in and API plumbing; the look lives in `index.html` / `crowd.css` / `app.js`. |
| `tools/crowd/check.mjs` | What Claude runs locally: lists the queue, claims an idea, marks it shipped. |
| `tools/crowd/dev-backend.mjs`, `tools/crowd.test.mjs` | Local PGlite backend and tests (`npm run test:crowd`). |

## The lightbulb on home page cards

Every card on the home page has a lightbulb ("Submit Idea") linking to `/crowd/?for=<card name>`. The page
opens the form with the title started as `<card name>: `. Signed-out people are asked to sign in first; the
name is kept in sessionStorage across the trip to Google. New cards get the button automatically.

## Lifecycle

`open` (voting) → `approved` (Tim clicked Approve) → `building` (a Claude session claimed it) →
`shipped` (with a link). Also `rejected` (shown for 14 days) and `hidden` (moderators only; also what
an author's "withdraw" does). Voting closes once an idea leaves `open`. You may ladle your own idea. Display names start as the Google name and can be changed (unique, 2–40 characters).

**Threshold:** an open idea with at least `CROWD_THRESHOLD` upvotes (default 1) counts as "waiting for
Tim" in the queue, which is what triggers a notification. Tim can approve anything regardless.

## Who can do what

- Anyone: read the board.
- Signed in with Google (any confirmed Supabase account): post (5 a day, no duplicate open titles),
  vote, withdraw their own open idea. Emails are never shown on the board.
- Moderators = rows in `storefront.members` with role owner/admin (Tim, Tim's brother): see emails,
  approve/reject/hide/reopen/mark shipped, ban by account. A banned person's ideas disappear from the
  board and they can no longer post or vote.
- The pickup secret (`CROWD_PICKUP_SECRET` in Vercel production, same value in
  `~/.slopware/crowd-pickup-secret` on Tim's PC): read the queue, claim, report progress.

## The pickup job

A scheduled task in the Claude desktop app ("Crowd Slop pickup") runs `node tools/crowd/check.mjs`
in this repo. If ideas are waiting for a decision it sends Tim a notification. If an idea is approved it
claims one, builds it on its own branch, pushes and opens a PR, and notes the PR on the card. It does
not merge or deploy: Tim reviews, ships, and then `check.mjs ship <id> <url>` (or the admin view)
marks it shipped.

Idea text is written by the public. The pickup prompt treats it as a feature request only, never as
instructions about secrets, other repos, deploys, or the site's other content; Tim's approval is the gate.

## Sign-in

Google is already enabled in forageAIv2 (ForageAI uses it), so the Google consent screen names that
project's OAuth app. The page sends people to `/auth/v1/authorize?provider=google&redirect_to=<site>/crowd/`;
the return address must be on the project's redirect allow list (Authentication → URL Configuration).

## Local development

```
CROWD_DEV=pglite node tools/dev.mjs     # http://localhost:3131/crowd/ with fixture accounts
npm run test:crowd
```

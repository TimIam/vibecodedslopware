Keep It Real v1.1.0 - a Tarnished Undermine Real tracker for WoW Forever.

Dungeon bosses pay Tarnished Undermine Reals once per day, and it is easy to
forget which ones you already did. Keep It Real writes down every boss that
pays you (per character), and shows:

  - Today: each dungeon you went to, the bosses that paid, and when.
  - Yesterday, and a line for each of the five days before.
  - A countdown to the daily reset.
  - In a dungeon: every boss there, ticked if you looted it since the reset,
    with how many Reals the rest still owe you.
  - Dungeons: the same checklist for every dungeon that drops Reals.
  - Characters: Reals held and today's and yesterday's runs for each alt.

On login it says in chat where you went yesterday and how long until the
reset, and on entering a dungeon what is already looted there.

In a party or raid, each time you pick up Reals it tells the group, like:

  [Keep It Real addon] Picked up 1 Tarnished Undermine Real from Lord
  Incendius (Blackrock Depths). Today: 5 of 86+ possible. Daily reset in
  6h 12m.

"Possible" is what every listed boss pays in a day ("+" while some counts
are unconfirmed). Turn it off with /reals group off.

Commands
  /reals                      open or close the window (or click the minimap coin)
  /reals today | yesterday    where your Reals came from, in chat
  /reals here                 what is looted in the dungeon you are in
  /reals mode daily | 24h     lockout ends at the daily reset (default), or
                              24 hours after each loot
  /reals announce on | off    the chat lines
  /reals group on | off       tell your party or raid each time you pick up
                              Reals (on by default)
  /reals minimap              show or hide the minimap button
  /reals forget <name>        drop a character you no longer play

Click a boss on a checklist to mark it looted by hand (for kills from before
you installed the addon); click again to clear the mark.

How it knows which boss paid: when Reals arrive it looks at the loot window's
corpse, then at the boss you killed most recently in the same dungeon. A boss
that pays you but is not on the built-in list is learned and added.

The built-in boss list and counts come from Method.gg's WoW Forever guide
(27 Nov 2026), which is still a work in progress; "?" means unconfirmed. If a
boss pays twice in one day the addon says so in chat, since that would mean
the lockout works differently from what the guides say.

Made by Vibe Coded Slopware - https://vibecodedslopware.com

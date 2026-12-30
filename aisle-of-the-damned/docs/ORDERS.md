# Marks and orders

Tim: "with middle mouse click, you should be able to open up like a circular menu when you're holding middle mouse and have like attack or CC marks and stuff like that. So you can tell your party or suggest them actions to take."

## The wheel

| Way in | How |
|---|---|
| Middle button | Hold it still for 0.2 s. Move 6 px first and the press is the camera's until it is let go. |
| Middle click | Let go within 0.33 s, no wheel: on an enemy (its figure or nameplate) the order is Attack; anywhere else everybody moves to that spot and you walk there too. It never falls back on your target. It calls off your own Attack mark. Once all are there, or you walk on, companions follow you again instead of holding the flag. Alone, you just walk. |
| Mouse look (pointer taken) | The middle button opens it at once, at the crosshair: the camera needs no button there. |
| Shift+E or 0 (rebindable, `orders`) | Hold, move, let go. A tap leaves it open for a click, the arrow keys and Enter. |
| Phone | Hold a finger on an enemy or a spot (0.42 s), or the Orders button, which is about your target. |

`HOLD`, `REST` and `STILL` in `js/cam-input.js` are the feel. REST: a pointer that is creeping is about to turn, so the wheel waits until it has lain still for 70 ms. Distance is measured from where the button went down, not along the way, because a hand shakes. While the wheel is up the camera does not turn.

It is about what was under the pointer when the button went down, else your target. It never changes your target or your attack. Let go in the middle, or Esc: nothing happens.

Slices, clockwise from the top: Attack, Crowd control, Interrupt, Leave alone, Gather here, Fall back to me, Defend (the friend under the pointer or targeted, else you), Clear marks (this enemy's if it has one, else all), What now? (no order: the plan below; it is never sent). Commands: `/mark attack|cc|leave|interrupt|off`, `/gather`, `/fallback`, `/defend`.

## Marks

- One Attack mark, up to five each of Crowd control and Leave alone, one mark an enemy. Interrupt lasts 12 s and stands beside a mark. A gather flag fades after 20 s, one a player.
- They go when the enemy dies or walks home, when you change place, when whoever made them leaves the group, and when the group ends.
- Shown over the nameplate (never hidden or shrunk), in the target frame and on the minimap. Each has its own shape.

## Between players

Event `order` on the group's channel (`js/social.js`): `{ v: 1, o: order, s: place, i: number, k: enemy, m: monster id, f: friend, x, z, q: quiet, a: age }`. No text is sent; every client writes the line from its own names. `readOrder` refuses anything else, and `hear` takes orders only from members of your own group whom you do not ignore, 5 in a row and then 0.8 a second. Nothing is stored and the database is not involved. A mark's maker repeats it quietly every 8 s for whoever came late or missed it.

An enemy is named by its number in a dungeon (`nid`), and in the field by camp and place in the camp, because zones are built alike everywhere. The monster itself is each player's own in the field, so when the maker's falls, the mark goes for all. Nothing about agents is sent.

For a real player it is a word and a symbol. Companions obey their own player; in a shared dungeon also the other members' attack, crowd control, leave alone, interrupt and defend. Gather and fall back move only your own.

## Companions (`G.orders.guide`)

- Attack: everybody on it, up to 45 m from you, whatever you hit.
- Crowd control: whoever can do it soonest, again before it runs out. A snare does not count: it holds nobody. All skills that could hold it are kept for it, no area skill goes off beside it, their pets stay off. If you hit it yourself once nothing else is left, they join in.
- Whoever is held by a mez, sleep or root is spared without a mark too, until you hit it yourself or mark it Attack (`js/control.js`).
- Leave alone: never touched, even if you attack it.
- Interrupt: the best one waits in reach with the skill ready.
- Defend: tanks and healers first; taunt, heal, stand by them. 25 s.
- Gather, Fall back: they walk there out of the fight. A spot on a cliff or in a tree means the ground beside it.
- If nobody can, one says so. Entities with `puppet` are left to their own game.

## The plan (`js/group-plan.js`, `G.plan`)

Tim: members should not stand about. "They should engage attack immediately on the enemies when you get to them. They shouldn't wait for you to say, hey, attack this."

- **Plan.** By default your pinned quest's step, else the nearest one, never shop work, and never through the portal to a siege or up to a keep unless you pinned that quest. Or what you pick: hunt until one or two levels are gained, guard me while I chop, mine, pick herbs or harvest (only skills you have learned), find us a quest, do my quests, just follow me. Pick it on the card, in the social window (U, Group plan), on the wheel (What now?), with `/plan`, or by saying it in `/p`. It ends with the group and is not saved.
- **Showing the way.** After 14 s idle (3 s when you chose the plan) one member, the tank if there is one, walks up to 11 m along the real path, in the picture, and names the quest. Come along and they keep 7 m ahead (5 in a dungeon). Stay, and they are back after 12 s and try again after 90 s, then 4 min, then 10. Going elsewhere or an order: 60 s of peace. "Not now": 8 min. A window you open on the way makes them wait, up to 30 s. Nobody at the keys for 3 min: no more prodding. They stay 18 m from a boss.
- **Round the enemies (`js/lead-way.js`).** Every half second they look 60 m ahead for whoever would notice you there: its own notice distance (`noticeR` in `js/threat.js`, the one the monsters go by) and 3 m more, 7 m for the strong ones; livestock, fish and whoever a cliff separates from you do not count. The way is bent round them if that is at most 1.6 times as long and 30 m more. The search runs in slices, so no step of the game is long. Where they stand and wait is out of everybody's sight too.
- **No way round.** They stop short and ask: "That pack is in the way, shall we clear it?" Yes: the button, "yes" in `/p`, hitting one, or stepping up beside them. Then the group clears that pack by the roles below. No: another way up to three times as long, or none. A pack that is too strong or too many is never suggested.
- **Attacked on the way.** Leading stops. Whoever is attacked more than 14 m from you brings it back to you first, a tank takes it off the others. Afterwards there is time to pick things up, everybody gets well (25 s at most), and then it goes on from where you are.
- **Crowd control.** An enemy held by something a blow would break is not hit, not started on and no attacker until it is free; the rest of its pack is fought. One function, `held` in `js/group-plan.js`, which asks `G.control.mayHit` (`js/control.js`) when that is there.
- **Starting the fight.** Only while you follow, for 20 s after a fight that served the plan, or when you chose hunting. A tank first, else a damage member; if you are the tank, 3.5 s after you could have. A healer never: they say so and heal. Never bosses; rares, elites, livestock and the far too weak only when the quest names them; nothing over 2 levels above you, nothing somebody else fights, no camp with an elite or a "leave alone" in it. Not with you below 60% health, a member below 50%, or you or a healer below 30% mana, not while you hide or walk away, and not once you have done nothing for 40 s, so nobody levels asleep.
- **Guarding.** They stay round you, go first for whatever is on you, and take what stands near enough to notice you. "Next tree" leads you to one. No work for 4 min: done, and what next?
- **How bold.** A bar in the social window (U, Group plan) with five steps, `NERVE`: Careful, Cautious, Balanced (the numbers in this file), Bold, Reckless. It sets how wide they go round enemies, how far and how high above your level they pick a fight, how well everybody has to be first, how soon the next one follows, and from Bold on they clear a pack in the way without asking. Never bosses, whatever it says. A setting of this browser (`partyNerve`).
- **The question.** With no quest to do, one member asks, at most every 7 min. The card is where invitations are, takes no keyboard and hides in a fight.
- **Real players.** Each client moves only its own members, and only the group leader's client has a plan. The members of the others follow and fight as before.
- Settings, Game, "Group takes the lead" turns the uninvited part off; a plan you choose still works.

## Waypoints

Tim: "be able to add waypoints to the map that are group visible and also visible on your mini-map when a waypoint on your local map is added."

- Local map: a click or tap anywhere in the zone sets one, in the mist too (it lifts none of it). Click your own to remove it, drag it to move it; "Clear mine" takes all of yours, in every zone. A click on a groupmate's does nothing. Dragging the map, two fingers, or a second click within 0.4 s never sets or removes one.
- Five a player, all zones together; a sixth takes the place of the oldest (`WAY.most`).
- A pin has the colour of its owner's place in the group, the same on every screen. Yours has a flag in it, the others' a first letter. Beyond the frame of the local map it waits at the edge (a click looks there), beyond the minimap at its rim, tip outward. In another zone it is a pin on the world map, with the names in the tooltip, and the line in the chat names the zone.
- Alone, yours goes when you come within 4 m, once you have been 8 m away. In a group nobody's arrival removes one: the others may still be on their way.
- Yours are saved with the character (`flags.waypoints`), so a reload or leaving the group keeps them. The others' are never saved: they go when their owner leaves the group, or after 3 minutes without a word from them.

Event `way` on the group's channel: `{ v: 1, w: [[zone, number, x, z], ...], q: 1 tell me yours, f: 1 one is new }`. Always the sender's whole list, sent at a change, repeated every 10 s and asked for on joining. `readWay` refuses anything else; `hear` takes it only from members you do not ignore, 10 in a row and then 2 a second. No text is sent. Places outside the zone are not shown.

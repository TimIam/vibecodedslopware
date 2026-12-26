HEAL PIE (RETAIL)
A circular 5-man party health meter for World of Warcraft: Midnight.


INSTALL

1. Exit World of Warcraft.

2. Unzip the download. You get a folder called PartyHealthPie.

3. Move that folder into your retail AddOns folder:

     Windows:  C:\Program Files (x86)\World of Warcraft\_retail_\Interface\AddOns
     Mac:      /Applications/World of Warcraft/_retail_/Interface/AddOns

   If you installed the game somewhere else, look there instead.

   When you are done, this file should exist:
     ...\_retail_\Interface\AddOns\PartyHealthPie\PartyHealthPie.toc

4. Start the game. On the character select screen, click AddOns and make
   sure Heal Pie is ticked.


FIRST USE

/php        opens the settings (also under Options > AddOns)
/php demo   previews a sample party; type it again to stop
/php demo raid  previews a sample raid, laid out as your raid settings say
/php debuffs  lists each member's debuffs and why one has no countdown

Drag the circle to move it. Hover a wedge to see that player's tooltip, and
press a heal key to cast on them or their pet. Middle and side mouse buttons
work too, if they're bound to an action bar slot, spell, item or macro.
Left-click a wedge to target them.

A small pop-up by the pointer lists the debuffs you can dispel on them and your
own heals over time, with time left. A member too far away to heal has their
wedge grayed out. Both can be turned off under Mouseover Healing.
While someone casts a resurrection on a dead member, their role symbol turns
into an angel.
Your Prayer of Mending shows as a pink icon near the rim of whoever has it, pets
included, with the charges left, and moves as it jumps. Its color can be changed
under Role Symbols. If it doesn't show, type
/php mending to see whether the game is hiding it from addons. The game hides every
buff from addons in combat, so there the game draws the icon itself: the addon
puts one of the game's own aura frames on every wedge and has it show only your
Mending. A single charge left shows without a number.

You can drag it in combat too. The game won't let it follow the cursor then, so
faint discs show where it will go, and it moves when you let go. Turn this off
under Mouseover Healing in the settings.

Each wedge shows a tank, healer or DPS symbol for that player's role in the
group. Someone with no role set gets no symbol.

When a player has a debuff you can dispel, the symbol takes the debuff's color
and glows, the glow fades as it runs out, and a countdown shows the seconds
left. If several qualify, it shows the one ending soonest. The debuff's own
icon is laid over the symbol, so you can see what it is at a glance; untick
"Show the debuff's own icon" under Role Symbols to keep just the colored symbol.

"Space between wedges" under Size and Transparency pushes the wedges apart,
each with its own rim and sides. Hovering the space between them does nothing.
Changes made in combat wait for it to end.

Under Losing Health you choose how lost health looks. Shrink, the default,
moves the wedge's edge in. Bites eats the lost health out of the wedge a bite
at a time, and what is left is still that player's share of health. You also
choose where it is lost from: the outside in, as before, or the inside out.
The big raid pie's wedges are too thin for bites, so they keep the clean edge.

Under Mana and Energy you choose where mana, energy and rage sit: in the
middle of the pie, as before, or in a band around the outside edge that fills
from one side of the wedge to the other. The big raid pie keeps them in the
middle. Under Shields and Incoming Heals you choose where a shield starts: at
the wide end of the wedge, growing toward the middle, as before, or at the
narrow end, growing toward the rim. Whichever way health drains, a shield
starts where you put it.

Christmas mode, under Christmas in the settings, trims every pie for the
season: a string of twinkling lights around the outside, a wreath in place of
the border, or both. It is off until you tick it.

In a raid you get a pie for each raid group, with your own group first, laid
out in rows you can size. Or switch to one big pie with a wedge for everyone.
Both are under Raids in the settings, where you can also hide groups. Changes
to the layout wait until combat ends.

On first login the addon turns on the game's Mouseover Cast option so hovering
works. You can change that under Options > Combat, or turn off Mouseover
Healing in the addon's settings.

Classes with a secondary resource (combo points, holy power, soul shards,
chi, arcane charges, essence, runes) can show it in place of their main power.
Tick Secondary next to the class in the settings.


TROUBLESHOOTING

Not in the AddOns list?
  Check for a doubled folder, like AddOns\PartyHealthPie\PartyHealthPie\...
  The .toc file must be one level inside AddOns\PartyHealthPie.
  Make sure it is in the _retail_ folder, not _classic_ or _forever_.

Listed but marked out of date?
  Tick "Load out of date AddOns" on the same screen.


UPDATING

Exit the game, delete the old PartyHealthPie folder, and follow the install
steps again. Your settings are kept.

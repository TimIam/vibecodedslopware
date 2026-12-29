> Carried over from Gem Dandy, whose design this is. Names, looks and money differ here: see `CLAUDE.md` two folders up.

# Gem Dandy: who builds what, and how the parts fit

## The game

A cartoon jewelry shop (Godot 4.6.3, GL Compatibility, web export without threads). The player is the
cashier. Customers walk in to **buy** a piece from the counters, to **sell** the shop a stone, or to have a
stone **appraised**. For stones the player looks through a loupe, looks up what they see in the handbook on
the right, names the stone, and then buys, offers, refuses or appraises. Sales are rung up at the register.
Right calls earn money and stars; wrong ones cost them. The first days are tutorials, then normal days
with upgrades bought between them.

Tim asked for: cartoony, nice to look at, translucent gems; characters in the style of his golf game's stubby
people, moving with wobbly physics; beautiful jewelry counters all round; the register facing the cashier,
the cashier behind the counter; learning by doing; a handbook on the right with **two example pictures from
different angles for every feature**; works with mouse and on a phone. It is a simpler cousin of the realistic
`gemstone-inspection/` game. The gem facts stay true: they are in `data/gems.gd` (read it first).

## Files and owners (never edit another owner's file)

| Owner | Files |
| --- | --- |
| lead | `project.godot`, `main.gd`, `main.tscn`, `core/`, `data/`, `ui/style.gd`, `web/`, `export_presets.cfg`, `tests/check.gd`, `../godot.mjs`, `../run.ps1` |
| art | `../build_assets.py`, `assets/` |
| shop | `shop/` |
| inspect | `inspect/` |
| flow | `flow/`, `tests/play.gd` |

If you need a change in a lead file, say so in your final report (or make your own helper in your folder).
You may add files inside your own folder.

## Rules for everyone

- **Tim is playing a game on this PC right now** and memory is tight. No windowed Godot, no Blender renders,
  no browsers, no recordings, no long loops. Godot only through `node gem-dandy/tools/godot.mjs <check|import|test|script>`
  (headless, low priority, one at a time). Blender only headless through `gem-dandy/tools/run.ps1`. Never stop a
  process you did not start. Do not commit; the lead does.
- UI sizes are logical pixels. An upright phone is 430 wide and about 850 tall; a desktop window is 720 tall and
  at least 760 wide (less width when the handbook is open). Build every screen with containers/anchors so both
  work; react to `resized`. Buttons at least 46 tall. Use `ui/style.gd` for panels, labels and buttons.
- The built-in font only: use Latin-1 text. No emoji, no arrows or star characters; draw icons (`_draw`,
  Polygon2D) instead.
- Full-screen Controls that are only layout must use `mouse_filter = MOUSE_FILTER_IGNORE`.
- Scripts refer to each other with `preload("res://...")`, not `class_name`. Autoloads: `Game`, `Sfx`.
- Everything is made in code or comes from `assets/`. No downloads, no photos, no fonts, no audio files.
- Keep it light: web, no threads, phones. Few draw calls, no real-time shadows from many lights, no textures
  larger than 512.

## Screen layout (main.gd)

Layers back to front: 3D shop, `main.under` (HUD, speech), `inspect`, `main.over` (forms), `handbook`,
`main.top` (title, day summary, hints, toasts). `main.portrait()` and `main.screen_size()` are available.
`under`, `inspect`, `over` cover the part of the screen the handbook leaves free; `handbook` is the right side
(about 37% wide on a desktop, 95% on an upright phone). The flow's dialog box stays within the bottom 30% of its
area on a desktop and 36% on a phone, and its top bar within 70 px; the shop camera keeps the counter, customer
and cashier clear of those bands.

## World units (shop and art)

Metres, Y up. Characters are the golfer: 1.02 tall, waist 0.37, facing **+Z** in their own frame.
The room is about x -3.2..3.2, z -2.6..1.6. The **front counter runs along X at z = 0**, top at y = 0.48,
depth 0.42, from x = -1.8 to 1.8 (three modules of 1.2). **Customers stand on the -Z side** (z about -0.55)
facing +Z. **The cashier stands on the +Z side** (z about 0.5) facing -Z, near the register at x about +0.75.
The door is in the back wall (-Z). The default camera is behind and above the cashier (+Z) looking toward the
door. The register's keys and screen face **+Z** (the cashier); its customer display faces **-Z**.

## assets/ (art owns, shop uses)

GLB, one top-level object per name, no textures, materials named so the game can recolour by surface
material name. Origins at floor/bottom centre unless noted. Fronts face +Z. `assets/manifest.json` lists
each object's bounds and materials, plus `anchors`.

- `golfer.glb` + `golfer.json`: copied from `par-for-the-curse/assets/` (never change the golf game).
  Nodes: head eyes stache hat_cap hat_bucket hat_beanie hat_viking hat_tophat hat_crown hat_visor torso hips
  upper_arm forearm hand_l hand_r thigh shin shoe_l shoe_r. See golfer.json for joints.
- `wardrobe.glb`: same local frame as the golfer part it rides on.
  On head: hair_bob hair_bun hair_long hair_curly hair_pony glasses_round glasses_square earrings_hoop beard.
  On torso: apron bowtie pearls scarf. On hips: skirt. Held in a hand (origin at the handle, hangs -Y):
  handbag shopping_bag briefcase. Materials: hair glasses lens gold apron apron_trim bow pearl scarf skirt bag bag_trim.
- `shop.glb`:
  counter_main (1.2 x 0.48 x 0.42 glass display counter with a velvet bed inside to show jewelry; materials
  wood wood_trim glass velvet gold), counter_end, case_wall (tall vitrine 1.2 x 1.15 x 0.3), case_round
  (little pedestal case), register, register_drawer (separate, slides toward +Z), card_reader,
  ring_gold ring_silver ring_box necklace_stand bracelet_cushion earring_stand tiara_stand watch_cushion
  (jewelry: the gem surfaces use material `stone`), stone_brilliant stone_oval stone_step stone_cushion
  (loose stones about 0.07 wide, material `stone`), stone_tray (velvet tray, material velvet), banknote,
  door_frame, door (origin at its hinge), window_big, rug, plant_big, plant_small, lamp_floor, chandelier
  (origin at the top), sign_board (the shop puts text on it), shelf, stool, bell, awning, painting, clock,
  floor_trim, pillar.
- anchors: `counter_main.slots` (6 places on the velvet bed, inside the glass), `counter_main.top`,
  `register.screen` and `register.display` (centre, normal, width, height), `case_wall.slots`, `case_round.slots`.

The shop must run even if an asset is missing (use a plain primitive), so both can be built at once.

## shop/shop.gd (shop owns)  `extends Node3D`

Signals: `customer_arrived(id)`, `customer_left(id)`, `item_clicked(item_id)`, `register_clicked`, `stone_clicked`.
Functions (keep these names; the stub shows signatures):
- `set_screen_area(area: Rect2, screen: Vector2)`: frame the shop for this free area (logical pixels).
- `set_view("counter"|"door"|"register"|"case"|"title", instant)`: "door" looks from the customers' side at the cashier.
- `set_stock(items)`: items `{id, kind: "ring"|"necklace"|"bracelet"|"earrings"|"tiara", species, name, price}` (price in cents; up to 12),
  shown in the front counter and cases, each clickable or tappable. `highlight_items(ids)` makes them impossible to
  miss. `take_item(id)` hops that piece up onto the counter by the register.
- `spawn_customer(look) -> id`: look `{name, skin: Color, hair: "hair_bob"|..., hair_color: Color, shirt: Color,
  pants: Color, hat: ""|"hat_cap"|..., glasses: ""|"glasses_round"|..., stache: bool, extras: ["handbag", ...]}`.
  Walks in from the door, stops at the counter, emits `customer_arrived`. Physics gives the wobble.
- `customer_emote(id, "happy"|"sad"|"angry"|"think"|"wave")`, `customer_talk(id, seconds)`,
  `customer_leave(id, happy)` (emits `customer_left` once out, then frees), `clear_customers()`,
  `customer_screen_position(id) -> Vector2` (logical pixels, above the head).
- `put_stone(stone)` (dict from `Gems.make_stone`: lies on the velvet tray on the counter, emits `stone_clicked`),
  `put_item(item)`, `clear_counter()`.
- `show_register_total(text)`, `open_drawer(open)`, `spawn_money(amount, to_customer)` (cents; physics bills and coins
  that tidy themselves away), `cashier_gesture("nod"|"wave"|"reach"|"cheer"|"shrug")`,
  `set_upgrades(ids)` with ids `plants`, `rug`, `chandelier`, `goldsign`, `sidecases`, `awning`.

## inspect/inspect.gd (inspect owns)  `extends Control`

The loupe view: a SubViewport with a big translucent cartoon gem. Drag (mouse or finger) turns it, wheel or
pinch zooms. Buttons for the tools in `Gems.TOOLS` that suit the species, "Handbook", "Make the call", and close.
Signals: `closed`, `verdict_requested`, `handbook_requested`, `tool_used(tool)`, `turned`, `seen(feature)` (the
player tapped on that feature in the stone; circle it, do not name it).
- `open(stone, tools: Array)`: tools allowed today (empty = all that suit). `close()`, `is_open()`.
- `use_tool(tool)` (same as pressing its button; "side" and "immersion" toggle), `look_at_feature(feature)`
  (turns the stone so the feature faces the player, and counts it as seen; for tests and hints),
  `feature_screen_position(feature) -> Vector2`.

## inspect/handbook.gd (inspect owns)  `extends Control`

Docked on the right. Tabs: `basics` (how to use the bench, tools, what the strength words mean, laboratory),
`diamond`, `ruby`, `emerald`, `sapphire`. Each species tab: the price list for its answers, then every entry of
`Gems.features_of(species)` with name, strength, **two pictures from different angles rendered from the game's own
gem**, "What you see" and "What it tells you"; the diamond tab also explains the tester.
Signals: `toggled(open)`, `viewed(tab)`. Functions: `open(tab := "")` (empty = where it was left), `close()`,
`toggle()`, `is_open()`, `show_tab(tab)`, `scroll_to(feature)`, `entry_screen_position(feature) -> Vector2`,
`scroll_position()`, `set_scroll_position(y)`. **Closing and reopening returns to the same tab and scroll
position** (store in `Game.handbook_tab` / `Game.handbook_scroll`, then `Game.save_game()`). Pictures are made
when first needed, a few per frame, never all at start. It must not crash headless (no renderer).

## flow/flow.gd (flow owns)  `extends Node`

`setup(main)`: main has `shop`, `inspect`, `handbook`, `under`, `over`, `top`, `portrait()`, `screen_size()`.
Title screen, HUD (day, money, stars, handbook button, sound), customers and jobs, speech and choices, register
(ring up the price, take payment, give change), the verdict form, buy/offer/refuse, the laboratory, results that
say which clue mattered, day summary, upgrades, tutorial days with pointers, saving through `Game`.
- `dev_command(string) -> String` (JSON), localhost only: at least `state`, `new`, `day:N`, `skip` (finish the
  current step correctly), `loupe:<case>`, `loupe:<case>:<tool>`, `handbook:<tab>`, `view:<name>`, `customer:buy`,
  `customer:sell:<case>`, `customer:appraise:<case>`, `verdict:<answer>`, `close`.
- `tests/play.gd`: a headless play-through (SceneTree script) that loads `res://main.tscn`, plays the tutorial days
  and a normal day by calling the same functions the buttons call, makes one right and one wrong call and checks
  money/stars, buys, sells and uses the register, and checks the handbook reopens on the same tab and scroll.
  Exit code 0 only if all pass; print a short pass/fail list.

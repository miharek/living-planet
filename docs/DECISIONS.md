# Decisions

The code came from `miharek/living-world` at commit `fffe5d0` (17 December 2026), copied
without its history.

## P0, a new home, 17 December 2026

- The owner: "use my private account miharek". The repository is `miharek/living-planet`,
  served at https://miharek.github.io/living-planet/.
- The Vite base stays relative (`./`): one build serves at `/living-planet/` on Pages and at
  `/` in the preview the e2e tests use.
- Renamed for this game: the package, page title, manifest, IndexedDB name, localStorage keys
  and service worker cache. `tests/sim/oldnames.test.ts` fails if the old name comes back.
- The save version starts again at 1. The newest sample of the old game became the version 1
  sample; the old migrations and the other samples are gone. A save from the old game has a
  higher version and is refused as from a newer game, and its keys differ anyway.

## The owner's update to the brief, 17 December 2026

The owner asked: "Update docs/PLANET.md, log it in docs/DECISIONS.md, then carry on with the
goal. Where the file already says this, leave it."

- Section 6 now says a recipe needs parts, materials that earlier levels make, and tools and
  a place built for the job. The recipe book shows all three and what is missing.
- Already in the brief, so left as they were: rule 5 and the trouble line in section 3, all
  of section 13, and the Conflict ideas in section 19. The brief has no peaceful world or
  peaceful question at the start to remove; "leave in peace" and "make peace" stay.

## P1, walk the planet: the plan

1. A wrapped map drawn curved, as the brief proposes. A true sphere was not clearly better:
   cells, rules and tests stay square and integer, and the bend and the globe give the look.
2. Sim: 3D noise sampled on the sphere at each cell's longitude and latitude, continents with
   the old local detail inside them, ice at the poles, a seeded temperate start; the
   character's place and facing in the state, moved by a `walk` action; explored chunks.
3. Render: ground drawn in a window of cells around the character, bent in the vertex shader
   by distance squared over 2R, hazed at the window's rim; a perspective camera behind the
   character; thumb stick, one action button, WASD; a globe at the far end of the zoom.
4. Tests: wrap and seam, walking east around the world arrives home, water and ice stop a
   walker, explored chunks fill in, a v1 save moves onto the planet.
5. P1a keeps building on revealed land as before; P1b moves the town's rules onto walking.

## P1a, decisions along the way

- Around a start the land keeps the old island's grain (ponds, groves, outcrops every few
  cells), but ponds now gather in lake country, so it holds about 12% water and 48% grass
  where the island had 20% and 38%. The share test measures around starts, with new targets.
- Rivers follow the middle line of a noise, not the slope (a `shortcut:` in planet.ts). They
  wind across the lowland and stop at the mountains; tracing real flow comes when water
  matters to play.
- Until boats come, the test that walks east around the world carries the walker over the sea
  where it stops them, and checks that the ends meet and every chunk on the way is mapped.
- A start now also needs room for a town: 14 open cells in sight, two cells beside each of
  forest, water and rock, 4 water cells, and land on 70% of the cells within 10. Starts on a
  sea coast or a lake shore left scouts too little land and the scripted players too few
  places to build.
- The balance bot (the old insights arc, which P2 replaces with recipes) runs on seeds 2 to 9.
  The planet put every seed on new land; on seed 1 bricks come a few minutes past two hours.

## The owner's direction, 17 December 2026

The owner: "its the same game a before just roudn world? i wanted totaly different conpect
and gameplay". Asked how to change course, the owner chose "New core first": the character's
loop becomes the game from now on. Walk out, find parts at ruins, wrecks and caves, complete
recipes, build a bike and ride further. Recipes and parts (P2) and the bike (P3) come right
after the walk; the old idle economy shrinks to a small home base, without insights, scouts
or gather-tapping. P1b is folded into that work.

## The new core, as the owner chose it, 17 December 2026

The owner: "the game sitll has like gathering resources theme. i wanted different style game?
... more like minecraft of sort?" Asked which parts, the owner chose: craft from what you
mine, survive the night, a free sandbox, and in their words "i want similar style as
gathering manually resources and building nad finiding recepices etc,, build machinery that
automates stuff". The look stays low-poly.

What that makes the game, replacing the idle town economy:

1. **Gather by hand.** The explorer chops trees, breaks rocks, picks plants and digs ore.
   Nothing comes in on its own until the player builds something that brings it.
2. **An inventory, not stores.** What the player carries is a row of things with counts. The
   bar at the top becomes that row, so screen rule 4 (the resource bar stays) still holds.
3. **Craft and find recipes.** Simple recipes are known from the start; others are found in
   ruins, wrecks and caves, or worked out at a bench. Recipes need parts, materials, and a
   tool or place (docs/PLANET.md section 6).
4. **Build by hand.** The player places what they craft anywhere they stand: a campfire,
   walls, a shelter, a bench, a furnace.
5. **Machines that automate.** A drill that digs on its own, a furnace that smelts what is fed
   to it, belts that carry between them. Machines work while the player is away.
6. **Survive the night.** The explorer has warmth and food. Nights are dark and cold; a fire
   and a roof keep them safe, and food keeps them going. Running out makes the explorer slow
   and sends them home to wake by the fire, never loses what they built (hard rule 4).
   Nothing hunts a player who did it no wrong (section 13), so the danger of the night is the
   cold and the dark, not monsters.
7. **A free sandbox.** No goals are pushed. The book shows what could be made next, and the
   planet holds what to find.

Corrected the same day. The owner: "what no, i want economy and ehkpers". The helpers and the
town's economy stay. The new core is added to them, not put in their place:

- The explorer gathers by hand from the first minute and carries what they gather home to the
  town's stores, so the resource bar keeps its place.
- Helpers arrive as homes are built, and work buildings as they do now. Hand gathering is how
  the start goes; helpers and then machines take the work over as the town grows.
- Crafting, recipes, the night and the machines come on top of that economy.

## Buildings you walk into, 17 December 2026

The owner: "and building can get large so we can walk and explroe them inside right". Yes, as
a planned step after the first hand-gathering step. Buildings grow from one cell to several
as they are improved, drawn at the explorer's scale, with a door. Walking through the door
fades the roof and the near walls away, so the inside shows from the same camera: rooms,
the helpers at work, machines running. The first to get an inside is the home; the workshop
and the long hall follow. Small first buildings (a hut, a woodcutter) stay one cell.

## Step 1, gather by hand: the plan, 17 December 2026

1. A `gather` action reaches only what stands within `VIEW.reach` of the explorer. Walking
   out is how more is reached: the old rule that land must be explored by scouts first goes,
   as the explorer is standing beside it.
2. Chop a tree (wood), break a rock (stone), fish at water (food), pick on grass (food). What
   it gives goes to the town's stores, up to their room, as before.
3. A gathered cell is spent until it grows back, `REGROW` game seconds later by its terrain.
   The state keeps `spent`, a list of cells and the time each was spent, pruned of what has
   grown back on every gather and never longer than `SPENT_MOST` (the oldest grows back
   first). It replaces the once-a-day `gathered` list. Save version 3 drops that list and
   starts with nothing spent: a tile resting from yesterday's tap is ready again, nothing lost.
4. The one button names the verb of the nearest thing: Look closer for a building, plan or
   find, then Chop, Break or Fish for the nearest cell in reach, and Pick for grass only when
   nothing else is in reach (otherwise the grass underfoot would always win). E does the same.
   A pop says what was gained. The tile sheet loses its Gather button: gathering is done on
   foot.
5. Spent trees are drawn as stumps and spent rocks smaller, from the same instance batches, so
   the drawing budget does not grow.
6. Balance: a new world starts with no wood and no stone, so the first hut (15 wood) is
   chopped by hand, a few minutes' work. A chop gives 3 wood, a rock 2 stone. A sawmill makes
   more wood a minute than every tree within reach can give, so buildings take over.
7. Test bots step the explorer beside the cell they gather: they measure the economy, not the
   walking.

Tests that prove it:

- A chop, a break, a fish and a pick each give their amount, only within reach.
- A spent cell cannot be gathered until its regrow time has passed, then it can.
- `spent` is pruned of what has grown back and never holds more than `SPENT_MOST`.
- A full store is not offered as the nearest thing to gather; the verb table names each kind.
- The first hut stands within three minutes of honest walking and chopping, on seeds 1 to 10.
- A sawmill outmakes every tree in reach.
- A version 2 save loads into version 3 with nothing spent.
- E2E: standing by a tree the button says Chop, pressing it adds wood and the tree is spent.

Along the way:

- The test build takes `?wood=` and the like for a fresh world's stock. The e2e helper opens
  worlds with the old start's 60 wood and 10 stone, as those tests are about later play.
- The balance bot now searches a find before it gathers: with cells growing back in minutes
  a gather was nearly always open, and finds left last were never searched.
- Trunks are drawn from both sides, so a stump's open top shows its inside. A closed trunk
  cost too many triangles for the drawing budget.
- `npm run shots` phone plan already timed out before this step; it is left as it was.

## Step 2, crafting and recipes: the plan, 17 December 2026

1. Recipes are a data table, `src/sim/recipes.ts`, with their materials in `balance.ts`
   (`RECIPE_NUMBERS`). Each has a name, a sentence, what it makes (a tool or a building), the
   parts it needs, the place it needs (a workbench close by, or none: by hand) and whether it
   is known from the start (docs/PLANET.md section 6: parts, materials, tools and a place).
2. Known from the start: a stone axe and a campfire by hand, a workbench by hand, and a
   pickaxe at the workbench. Found: a fishing rod, a sickle and a handcart, all at the
   workbench, each needing one or two parts.
3. Tools make a gather give more: `TOOLS` in `balance.ts` names a factor by terrain for each
   tool, and step 1's gather multiplies by every tool carried (an axe chops 6 wood, not 3).
4. Parts have a name and a sentence ("A cracked gear: brass teeth, worn but true.") and a
   hint of where they lie. Searching ruins, a cairn or a cove gives, besides what it gave
   before, one part or one recipe from that kind's list (`LOOT`): which one is chosen from the
   seed and the cell, skipping a recipe already known. A toast says what was found.
5. The explorer carries `pack` (tools and parts, as ids; a part may be carried more than once)
   and knows `recipes` (the found ones). Materials stay in the town's stores. Save version 4
   adds both, empty, with a migration and samples.
6. A `craft` action makes a tool from the stores, using up its parts, or sets a crafted
   building down on a cell within reach. A crafted building (workbench, campfire) is a
   building like any other once it stands, but the build menu does not offer it and the
   `build` action refuses it: it comes from the recipe book.
7. The recipe book is its own panel, opened from a Recipes button above the one button (a
   fifth tab would not fit the world panel at 390 px). For each known recipe it shows what it makes, and for what is not yet there a list
   ("4 more wood", "A cracked gear, in old ruins", "A workbench close by"), never a message
   that the player cannot afford it. With nothing missing it shows Make or Set down. The parts
   carried are listed with their sentences.

Tests that prove it:

- The start knows the axe, pickaxe, workbench and campfire, and no found recipe.
- Crafting the axe takes its materials from the stores and puts it in the pack; a chop then
  gives twice the wood.
- With materials short, `missing` lists each shortfall and the craft is refused.
- The pickaxe needs a workbench within reach; once one is set down close by, it can be made.
- A workbench is set down only within reach and on open ground, and the `build` action
  refuses it.
- A found recipe is not craftable until learned; searching a find whose loot is that recipe
  teaches it, and its parts are listed as missing until found, then used up.
- Loot is the same for the same seed and cell, skips known recipes, and over seeds 1 to 10
  every part and found recipe lies at some ruins or cairn within 40 cells.
- A version 3 save loads into version 4 with an empty pack and no found recipes.
- E2E: the recipe book lists what is missing on a fresh world; with stock in, the player makes
  an axe and sets down a workbench from the book.

Along the way:

- A made thing is said in a pop over the explorer; a part or recipe found is said in a toast,
  as it carries a sentence.
- The buildings test now expects the twenty-two buildings of SPEC section 11 and the two
  crafted ones; the per-building table tests stay as they were.

## Step 3, the night: the plan, 17 December 2026

1. The explorer has a `body`: `warmth` and `fullness`, each from 0 (run out) to 1 (whole). It
   sits beside `me` in the state, so the many places that set `me` keep working. Save version 5
   adds it, whole, with a migration and samples.
2. A new module, `src/sim/night.ts`, with `live(state, seconds)`: the explorer's own clock,
   run by the app after `advance` on each tick of play. All its numbers are in `NIGHT` in
   `balance.ts`.
3. Cold is by the explorer's local hour (the hour where they stand on the planet, as the sky
   is drawn): in the cold phases (dusk and night) warmth falls, by day it slowly comes back.
   Near warmth it rises fast at any hour. Warmth is a data table, `NIGHT.warmBy`: a radius in
   cells for each building that gives it (a campfire, the homes and the camp, lit at night,
   the long hall, a lantern, the kiln).
4. Fullness falls slowly, emptying in about two game days. Near warmth (home or a campfire)
   the explorer eats a meal from the town's food when fullness is below `NIGHT.eatBelow`. An
   `eat` action eats a meal anywhere; its button shows only when a meal can be eaten.
5. With warmth or fullness at 0 the explorer is worn out: not hurt, nothing lost, they walk at
   `NIGHT.wornPace`. At the next local dawn a worn-out explorer wakes by the nearest campfire,
   or at home when none stands, with warmth and fullness back to `NIGHT.wake`. A toast says so.
6. Away (a gap of `AWAY_REPORT_MIN_SECONDS` or more, as the away report counts it) the
   explorer counts as resting at home: nothing drains, and they come back whole where they
   stood.
7. Shown small on the title card as words and two thin bars (warm, cold; fed, hungry), no
   numbers in the resource bar. A worn-out explorer's line says they walk slower.
8. The night is darker: the night sky and ambient light are dimmed, and a dark vignette (a CSS
   layer over the scene, no draw call) closes in around the explorer at night. The warm pools
   at campfires and lit windows are drawn as wide as the warmth they give, from the same
   instanced pool mesh, so the drawing budget does not grow. Everything that gives warmth is
   seen as warm light.

Tests that prove it:

- A new world starts warm and full; a version 4 save loads into version 5 whole.
- At night away from any warmth, warmth falls; by day it does not fall.
- Near a campfire or a hut at night warmth rises; past its radius it falls.
- The cold follows the explorer's local hour: walked half a world away it is day at home's night.
- Fullness falls slowly; near warmth below `eatBelow` a meal is eaten from the town's food, and
  with no food none is.
- The `eat` action eats a meal from the town's food anywhere, and is refused when full or with
  no food to eat.
- Worn out, a walk goes `wornPace` as far; nothing in the stores, pack or buildings changes.
- A worn-out explorer at dawn wakes by the nearest campfire, or at home with none, at `wake`.
- A gap of `AWAY_REPORT_MIN_SECONDS` or more drains nothing and leaves the explorer whole.
- E2E: at night away from warmth the title card says the explorer is cold and warmth falls;
  a campfire set down beside them warms them up again; a hungry explorer eats with the Eat
  button.

## Step 4, machines that automate: the plan, 17 December 2026

1. Two new resources join the bar's list: `ore` and `metal`. Ore shows once the explorer has
   mined some; metal once the first furnace stands, as bricks do with the kiln. Save version 6
   adds both, at 0, to the stores and the lifetime totals, with a migration and samples.
2. Ore lies in veins on rock from the seed alone (`ORE` in `balance.ts`): a copper vein or an
   iron vein, each with a name and a sentence. Both give ore for now; they are kept apart in
   the table so later recipes can tell them apart. Veins are drawn as a tinted boulder from
   the existing rock batch, so the drawing budget does not grow.
3. With a pickaxe carried, the one button says Mine on a vein, and a mine gives ore (`GATHER`
   gains `ore`, `REGROW` too). Without one a vein is rock like any other and gives stone.
4. Three recipes, known from the start, set down like a campfire: a furnace (smelts ore with
   wood into metal), a drill (set on a vein only; digs ore and burns wood), and a belt (one
   cell of carrying). Their numbers live in `RECIPE_NUMBERS`; what each burns, uses and makes
   a minute lives in the building's own `machine` entry in `BUILDING_NUMBERS`, so a machine is
   a row in a table.
5. Machines take no helpers. A machine works only when it is linked to the stores: within
   `MACHINES.reach` cells of home (where the explorer began) or of a store building, or of a
   belt that is linked; belts link to each other within `MACHINES.belt` cells. Each minute it
   takes what it uses and burns from the stores and puts what it makes in, as far as the stores
   hold it and as far as its fuel and inputs go: a partial share when short, nothing lost.
6. `sim/machines.ts` runs them in `advance` after the town's own work, in steps of at most
   `MACHINES.step` seconds while any machine stands, so time away runs them as play does,
   within store capacity. The away report says what the machines made.
7. The tile sheet of a machine says in one line whether it runs, and if not what it waits for
   (wood to burn, ore to smelt, room in the stores, a link to the stores).
8. Drawn low-poly: a stone furnace with a chimney and a glowing mouth (lit at night, with smoke),
   a timber drill tower over a vein with a turning bit, and a plank belt on rollers. The bit
   turns in the shared moving-things mesh, by the drawing clock, so it moves only while the page
   shows and stills with reduced motion. No new draw call for motion.

Tests that prove it:

- Veins lie only on rock, from the seed; over seeds 1 to 10 one lies within 12 cells of home.
- With a pickaxe a vein mines for ore and says Mine; without one it breaks for stone.
- A drill can be set down only on a vein within reach; the book lists what is missing.
- A linked drill with wood makes ore and burns wood at its table rates; one out of reach of
  any store makes nothing until a chain of belts links it, then it works.
- A furnace turns ore and wood into metal; with no ore it makes nothing and loses nothing.
- Without wood a machine makes nothing; with too little it makes its share.
- A machine stops at the store's cap and takes nothing more.
- Machines need no helpers: with no homes at all a drill works.
- Eight hours away run the machines within capacity, and the away report counts their ore.
- Metal is known once a furnace stands.
- A version 5 save loads into version 6 with no ore or metal; a version 6 sample keeps them.
- E2E: with metal in, the player sets down a furnace from the book and it shows; a vein says
  Mine with a pickaxe; a drill set down on a vein makes ore over time.

## Step 5, buildings you walk into: the plan, 17 December 2026

1. Homes (the hut and its upgrades, the stone house, the brick house) and the long hall are
   walled: a room with a door in the middle of the front wall. Which way a building faces is a
   quarter turn from the seed and its cell, now worked out in `sim/rooms.ts` so the walls the
   walker meets and the walls drawn are the same. Walled buildings stand square, without the
   small wobble other buildings have.
2. The sizes are one table, `ROOMS` in `balance.ts`: half a room's width, half a door's width,
   and for each walled building the level from which it covers two cells (a cottage, any stone
   or brick house, the long hall).
3. A building that reaches that level takes the cell beside it along its length, if that cell is
   free, unbuilt and unplanned, holds no find, and is ground the building may stand on. Taking
   it is written into the building as `wide: true`, so a later neighbour can never take it back
   and nothing shrinks. The building keeps its own cell; nothing moves. If the cell is not free
   it stays one cell, and grows when it is next improved. A cell a building covers cannot be
   built on, planned or gathered.
4. Walking: a step that would go from outside a room to inside it, or out of it, passes only
   through the door. Along a wall the walker slides, as along a shore. Nothing else changes;
   helpers, homes, storage and every rate are as before.
5. Save version 7 adds `wide`. The migration widens, in build order, every walled building that
   has reached its level and has a free cell beside it, so an old cottage grows on loading;
   every building keeps its place. The old test that a "version 7" save is refused as from a
   newer game now asks that the old game's save shape is refused as unreadable, which it is:
   it has no planet, explorer or pack.
6. Drawing: each walled building gets a model with an inside at the explorer's scale: a floor,
   walls with a door, a bed, a table and a hearth in a home, benches and a long table in the
   hall. Its walls and roof are drawn apart from its floor and furniture only for the one
   building the explorer stands in: there the walls are drawn cut low and the roof not at all,
   so the inside shows from the same camera. Walking out brings them back. That costs one draw
   while inside. Helpers at home or asleep are drawn inside their home, at its furniture.

Tests that prove it:

- A walker going at a hut's side wall stops at the wall; one going in at the door ends in the
  room, and walks out the same way.
- A woodcutter does not stop a walker.
- A hut stays one cell; upgraded to a cottage it covers two cells with the free one beside it,
  keeping its own cell. That cell cannot then be built on or gathered.
- A cottage whose next cell is planned stays one cell, and nothing about it is lost.
- A stone house and the long hall cover two cells as soon as they stand.
- Homes give the same helpers and the stores hold the same, one cell or two.
- A version 6 save loads into version 7 with every building where it was; an upgraded hut in it
  grows into its free next cell; a version 7 sample keeps `wide`, and a `wide` that is not true
  is refused.
- E2E: the explorer walks into a hut through its door, the screen hook reports them inside and
  the roof is gone, and walking out brings it back; within the drawing budget.

## Fixes after the review of steps 1 to 5

Plan: fix the confirmed review findings with the least new code, most severe first.

1. The one button orders its targets: a find in reach, then gathering a cell other than grass,
   then a building or plan, then grass. A crafted bench or fire beside the trees, the home the
   explorer stands in, or a drill on a vein no longer hides Chop or Mine. Cells on screen are
   offered first, so the button acts on what can be seen.
2. The button says what comes in, without a number ("Chop for wood"): the bar keeps the
   numbers (CLAUDE.md screen rule 4, and the e2e check that nothing else on the main screen is
   a number). The review asked for "Chop a tree for 3 wood"; the number is left to the pop.
3. E acts once a press (key repeats are ignored) and never while a tile sheet, card or dialog
   is open.
4. A cell with a building or plan on it cannot be cleared (a drill on rock kept its vein).
5. A full store: a toast when gathering fills it, and the button says "Wood storage is full"
   when nothing else in reach can be gathered.
6. The tile sheet scrolls within the screen on a phone, and "Still to learn" starts closed;
   a long dialog keeps its Close button in view.
7. Words: the build cards say wood and stone come by hand first; the intro speaks of empty
   hands, the button and Recipes; the title card says a campfire or hut warms you when cold;
   the bench and fire are set down "beside you"; the furnace and drill say within how many
   cells of home or a storehouse they work. The warmth and fullness bars show an empty track.
8. The recipe book is ranked once as it opens, so a button never slides under the finger.

Left as they are: the default phone camera keeps the brief's framing (the character a twelfth
of the screen high), so a campfire set down beside you can still land just off a phone screen;
the button now prefers cells on screen instead. Placing a machine beyond the stores' reach is
still allowed: its sheet says why it stands idle, and a belt can link it later.

Tests that prove it:

- Sim: clearing a drill's cell is refused with "Something is built here" and the rock stays;
  `yieldOf` says what a gather gives, tools included, and gathering gives just that.
- E2E: after a campfire is set down from the book the button still says Chop; the button
  reads "Chop for wood"; holding E gathers once; with full stores the button says the storage
  is full and a hut beside brings Look closer; on a 390 px phone a tapped tile sheet lies
  wholly on screen with its Close button in view.

## P1b, the town on the planet: the plan, 17 December 2026

What stopped the town working out on the planet: land counted as explored only where a scout
had been, and a new world reveals three cells. A player who walked out could gather there but
not build, plan, clear or search a find: the sheet said "Unknown land" and offered a scout.

1. Walking explores. When the explorer stands where no reveal reaches at least `WALK.revealGap`
   cells past them, the walk action adds a reveal of `WALK.sees` cells around where they stand.
   Reveals are already in the save, so the save format does not change. Building, plans,
   clearing, finds, the stores' reach, seasons and research all read the same explored land,
   so all of them work wherever the explorer has been. Scouts stay, as a way to see further.
2. A place first seen on foot goes into the journal as found by you, on that day, with a toast
   ("You found the Heron Stones in the forest."), as a scout's finds do.
3. The explored set is rebuilt from the reveals once per list of reveals, not on every call,
   as walking makes the list long. Near the far side of the planet from home, where east and
   west meet in game cells, each explored cell is also known by its twin a world away, so the
   land is not hazed on one side of that line.

Tests that prove it:

- Sim: walking east around the whole world (8192 cells, by walk actions of the longest
  stride) arrives home, and explores land along the way: a cell beside the path half a world
  away can take a hut.
- Sim: before walking, a hut 12 cells east cannot be planned ("Explore this land first"); after
  walking there it can, and a find reached on foot can be searched and is in the journal as
  found by you. Walking over land a scout saw adds nothing to the journal.
- Sim: a scripted new player, by actions only, walks to the trees, gathers by hand, builds a
  hut and a woodcutter, and within five minutes of game time a helper works the woodcutter
  and wood comes in.
- E2E: at the place where east and west meet, a screenshot across that line shows no seam:
  the colour change between the pixel columns on either side of it is no larger than between
  neighbouring columns elsewhere.
- E2E: the explorer walks out past the start's land, taps a cell there, and the sheet offers
  to build instead of "Unknown land"; a hut built there brings a helper.
- E2E: the drawing budget holds (the existing test).

## P2, recipes and parts: the plan, 17 December 2026

Step 2 gave the recipe book, tools, the workbench and finds that hold a part or a recipe. What
P2 adds (docs/PLANET.md sections 6, 10 and 17):

1. **Levels.** Each recipe has a level. Level 1: the fishing rod, sickle and handcart, the
   bike (a frame, wheels and a chain, made at a new workshop) and the cottage. Level 2: the
   house and the logging camp. Recipes with no parts, known from the start, have no level.
2. **Placed by the seed.** Every part, and every recipe that is found rather than known, lies
   at one find chosen from the seed: a level 1 thing within `LEVELS[1]` cells of home (a short
   walk), a level 2 thing between `LEVELS[2].from` and `LEVELS[2].to`. Only finds the explorer
   can walk to from home count (a flood over land that is not water or ice), and a thing goes
   to a find of the kind it prefers if one is in its band, otherwise to any find there. So
   there is no dead end on any seed. The old per-kind loot lists go: a find holds its one
   placed thing or nothing, besides its stores. Searched finds and carried parts in old saves
   are kept as they are.
3. **Hints.** For a missing part, or a part of a recipe not found yet, the book says the kind
   of place and the way to go from where the explorer stands, never the cell: "Old ruins, a
   short walk to the north-east", "A stone cairn, far to the west".
4. **Bike.** Known from the start, made at a workshop (a crafted building, like the
   workbench) from its three parts and some wood. Made, it is carried; riding it is P3.
5. **Helpers improve their own buildings (section 10).** The cottage, house and logging camp
   are improvement recipes: made once, at the workbench, from their parts. From then on every
   helper whose hut (or woodcutter) is below that level starts a work of their own to bring it
   up, one level at a time. Each building's helper has a pace from the seed and the cell:
   eager (starts the day they hear), steady (a day later) or slow (three days later),
   `PACES`. A work costs what raising does today and lives in its own list, `works`, which
   fills only from what is left after every plan the player placed still has what it needs.
   Done, the building's level goes up, as raising does. Cancelling a work leaves the building
   as it is for good (`asIs`). A work whose building is gone or already raised by the player
   is dropped and gives back what it held. Helpers never place, move or remove a building.
6. Save version 8 adds `works` (empty) and `made` (the improvements made, with the time),
   with a migration and samples.

Tests that prove it:

- No dead ends, 40 seeds: every level 1 and 2 recipe has its parts, and its recipe if found,
  at a find reached on foot from home; level 1 within `LEVELS[1].to` cells, level 2 farther
  than `LEVELS[1].to`. Searching the find gives the thing, and with them and the materials
  each recipe can be made.
- Hints name a kind of place and one of the eight ways, and no number or cell.
- A scripted player on seeds 1 to 3, by walk, search and craft actions only, follows the
  bike's hints to its three parts, walks home, sets down a workshop and makes the bike.
- Helpers: with the cottage made and two huts of different paces, and a player's plan
  waiting for wood, no work gets wood while the plan waits; the plan fills first; the eager
  helper's hut becomes a cottage days before the slow one's.
- Cancelling a work gives back what it held and the helper leaves that hut as it is.
- A version 7 save loads into version 8 with no works and nothing made.
- E2E: the book shows the bike with its hints; a cottage made from a held part sets a helper
  to work, which the tile sheet shows.

Along the way:

- An improvement takes only its parts, no materials: each helper's work pays for their own
  building, as raising it would, so the town is not charged twice.
- `raiseCost` moved from `actions.ts` to `buildings.ts`, as the works need it and actions
  already import the works; `actions.ts` still exports it.
- Placing the stash floods about 40,000 cells once per seed (about a tenth of a second); it is
  kept for the session.
- The e2e test "the clock runs" fails on this machine with or without this step's changes
  (the first frame comes after the three real seconds it allows); it is left as it was.

## P3a, the bike: the plan, 17 December 2026

P2 made the bike, carried. P3a lets the explorer ride it (docs/PLANET.md sections 7 and 17):

1. **Where it stands.** A vehicle is a thing in the world, not in the pack. The state keeps
   `vehicles`, each vehicle's id and the place it was left, and `riding`, the id of the one
   the explorer is on or null. Making the bike leaves it standing where the explorer is. It
   stays where it is left, for ever: nothing moves or takes it. The explorer woken at home
   after a worn-out night (step 3) comes home on it if they were riding.
2. **Ride / Get off.** One action, `ride`: on the bike, it gets off and leaves the bike where
   the explorer stands; off it, with the bike within `VEHICLES.bike.reach` cells, it gets on.
   One button says Ride or Get off, shown only when it can be pressed.
3. **Riding.** A walk on the bike goes `VEHICLES.bike.pace` (3) times as far. Water and ice
   stop it as they stop a walker, and so does rock, the mountains (`VEHICLES.bike.barred`):
   along a mountainside it slides as along a shore. To cross a mountain, get off and walk.
4. **Drawn.** A low-poly bike, a frame and two wheels, under the explorer while ridden, its
   wheels turning with the distance gone; left behind, standing where it was left.
5. Save version 9 adds `vehicles` and `riding`. A version 8 save that carries a made bike
   finds it standing where the explorer stands.

Tests that prove it:

- Making the bike at a workshop leaves it standing at the explorer, with nobody on it.
- Ride gets on only with the bike in reach; Get off leaves it where the explorer stands, and
  it is still there after days of the world running.
- Riding goes three times as far as walking in the same time, and stops at water and at rock
  where a walker would climb on.
- Seeds 1 to 3: a scripted player searches for the bike's parts, makes the workshop and the
  bike, and rides to a level 2 part along land the bike can cross, gets off and searches it.
  The same way on foot takes at least two and a half times as long, and more than two game
  hours one way: too far to be worth walking.
- A version 8 save loads into version 9: with the bike in the pack it stands at the explorer.
- E2E: with a bike beside them, the player presses Ride, rides with W, sees it go faster than
  walking, presses Get off, and the bike stays where it was left. The drawing budget test
  includes a parked bike.

Along the way:

- The bike is drawn in the animals' mesh, which is rebuilt on the CPU as things move, rather
  than as meshes of its own: the drawing budget test stood at exactly 40 draw calls, and a
  frame and wheels of their own cost four with their shadows. That mesh gained a turn about
  a shape's own axis, for the wheels. It casts no shadow, as the animals do not.
- The bike stays in the pack as well as standing in the world, so the recipe book still says
  it is made, and the vehicle's place in `vehicles` follows the rider on every walk.

## P3b, car, van, roads and deliveries: the plan, 17 December 2026

P3a rode the bike. P3b adds the rest of the wheels of level 2 (docs/PLANET.md sections 6, 7
and 17):

1. **Roads.** A road is a crafted building, known from the start, a little stone a cell, laid
   flat on grass or sand. Only the player lays one: from the recipe book, or with a Lay road
   button while on a vehicle, which lays it on the cell underfoot. On a road every vehicle goes
   `ROADS.pace` times faster. Roads are drawn into the ground's colour, joined to the roads
   beside them, so however many are laid they cost no draw call.
2. **The garage and the car.** A garage is a crafted building (wood, stone and metal from the
   furnace). The car is a level 2 recipe, known from the start, made at a garage from an engine
   and a steering wheel, with metal. It goes `VEHICLES.car.pace` (4) times walking, more on
   roads, and rock stops it as it stops the bike.
3. **The van** is a level 2 recipe found in ruins, made at a garage from a gearbox and a cargo
   bed. It goes 3 times walking and carries up to `VEHICLES.van.carries` of goods: `cargo` in
   the state, what the van holds now.
4. **Far plans.** A plan farther than `DELIVERY.far` (30) cells from home and every store
   building is far, past the level 1 band, the town's short walk: the stores do not fill it on their own. Its sheet says so and says how to fill it.
   It fills in either of two ways:
   - **Driven.** With the van (ridden, or standing within reach) near the stores, one button,
     Load the van, fills it with what the far plans still need, in plan order, up to what it
     carries. Near a far plan, Unload gives the plan what it needs from the cargo; what it does
     not need stays in the van. Near the stores with nothing to load, Unload puts the cargo
     back in the stores. Nothing in the van is ever lost.
   - **Sent along a road.** Once the van is made, a far plan with a road from within
     `DELIVERY.near` of the stores to within `DELIVERY.near` of it (road cells joined cell to
     cell, diagonals too) fills from the stores as a near plan does: the van is sent along it.
5. Vehicles and their cargo are saved. Save version 10 adds `cargo`, empty. A version 9 save
   keeps its bike; a find searched before where a new level 2 part now lies gives it now, as
   the version 8 migration did.
6. Removing a crafted building gives back half of its recipe, not of a cost grown by how many
   stand: with many roads the old rule would have given back far more than a road cost.

Tests that prove it:

- A road is set down only on open ground in reach; the build action refuses it; on a road a
  ridden vehicle goes `ROADS.pace` times as far, a walker no farther.
- The car is level 2, made at a garage with metal from its two parts; it goes four times
  walking, and the van three.
- A plan near home fills from the stores; a far plan does not, however long the world runs.
- Driven: the van loads what the far plan needs at the stores, is driven out, unloads, and
  the plan becomes its building. Cargo it does not need stays in the van.
- Sent: a far plan linked to home by a line of roads fills from the stores once a van is
  made, and not before; a gap in the road stops it.
- Vehicles and the cargo survive a save and days of the world running, parked where they were
  left; a version 9 save loads into version 10 with an empty van.
- No dead ends (40 seeds) still holds with the new level 2 parts and the van's recipe.
- E2E: the player gets in the car, lays a road with the button, drives it with the keys, and
  the car goes faster on the road than off it. The van loads, drives to a far plan and unloads,
  and the plan stands. The drawing budget holds with a car, a van and roads.

Along the way:

- `DELIVERY.far` is 30, not the 10 first tried: at 10 most existing tests' towns, and the
  town P1b lets the explorer build wherever they walk, would have stopped filling before a
  van can be made (level 2). Past the level 1 band is where the bike is for.
- The far sites test (cove at 40 cells, seam at 60) now brings the plan's materials by van,
  as a player must; what it checks, the site's boost, is unchanged. The levels test supplies
  metal with the wood and stone, as the car and van need it.
- A kind of building that stands four times or fewer is drawn in the rooms' merged mesh, not
  as instances of its own: a garage would have cost two draw calls (itself and its shadow)
  over the budget of 40. The budget test now has a car, a van, a garage and a road.
- The van's load is one `cargo` in the state, as there is one van. A second carrier would
  need a load each.

## P3c, the first neighbouring town: the plan, 17 December 2026

P3a and P3b gave the player wheels. P3c puts the first other people on the planet, a bike ride
from home (docs/PLANET.md sections 10, 13 and 17):

1. **Where.** The seed places one town: a grass cell `NEIGHBOUR.from` to `NEIGHBOUR.to` cells
   from home (45 to 70, past the level 1 band), reached from home over land a bike crosses (not
   water, ice or rock), with no find within its `NEIGHBOUR.radius`. The same seed always gives
   the same place. Its name ("Hazelwick") and its one sentence come from the seed.
2. **Found.** The first time the explorer walks or rides within `NEIGHBOUR.meet` cells of it,
   the town is met: `neighbour.met` keeps the game time, and a toast gives its name and its
   sentence, as every find has. Until then the world panel says smoke rises that way, a bike
   ride off.
3. **Its people and its look.** Its homes are round, under cone roofs, in its own colours: a
   look no building of the player's has. Its first few homes each have a named person with a
   card in the town's panel: name, work, and a sentence of their own. They stand by their
   doors. Only the town places its buildings, from its level and the seed; the player cannot
   build, plan or set anything down within its radius.
4. **Its level moves with the player's.** The player's level is 1, and 2 once the bike is made
   (the level 1 vehicle, `NEIGHBOUR.opens`); `reached` keeps the game time each level was
   reached. The town has a lead of 0 or 1 and a lag of 1 to 3 days from the seed: its level is
   1 + lead + each player level reached at least the lag ago. A town looks its level: it has
   `NEIGHBOUR.homes[level]` homes. When it grows, the news says so.
5. **Trade.** In town (within `NEIGHBOUR.near` of its centre), it offers up to
   `NEIGHBOUR.holds` things the player lacks, parts and found recipes of its level or below,
   in an order from the seed, each for a fair price in stores by the thing's level
   (`NEIGHBOUR.price`). The panel lists what is still to get, never that the player cannot
   afford it. Action `trade` with the thing.
6. **Standing (section 13).** Starts friendly (`NEIGHBOUR.standing.start`); each fair trade
   raises it, up to 1. The panel says how they see the player and why.
7. **Teaching.** Once they think warmly of the player (`NEIGHBOUR.standing.teach`, two trades),
   they teach one found recipe the player does not know, free, once. Action `learn`. That
   recipe is never among the offers.
8. Save version 11 adds `neighbour` (met, standing, trades, taught) and `reached`. A version
   10 save starts unmet and friendly; one with the bike made reached level 2 at its save time.

Tests that prove it:

- Seeds 1 to 40: the town lies 45 to 70 cells from home, on grass, reached from home over land
  a bike crosses, with no find within its radius; the same seed gives the same place.
- Seeds 1 to 3: walking (riding where the bike goes) from home to the town along that land
  meets it on arrival and not before; it has a name and a sentence.
- A trade for a part: in town, with the price in the stores, the part goes to the pack, the
  stores pay, standing rises; the part is no longer offered. Out of town, or short of stores,
  it is refused. A level 2 thing costs more than a level 1 thing, and every price fits the
  first stores' room.
- The neighbour's level changes over time: with the bike made, it is one more after the lag
  than before it, and a level 1 player's neighbour stays at 1 + lead however long time runs.
  More level, more homes.
- Teaching: refused at the starting standing, given after two fair trades, once.
- The player cannot build or craft-set within the town's radius.
- A version 10 save loads into version 11, unmet and friendly; with the bike made it has
  reached level 2.
- E2E: the explorer walks into the town, the toast names it, Visit opens its panel with its
  people's cards, a trade for a part puts it in the pack; the drawing budget holds standing in
  the town.

Along the way:

- The town's homes stand on open ground two or three cells from its hall, nearest first, so a
  town that grows keeps every home it had; the seed's town must have room for its most homes.
- Its hearths warm the explorer at night as a home does: a guest is not left in the cold.
- A part traded for still lies at its find; searching there later gives a second one, as a
  part may be carried more than once. Nothing is lost either way.
- Its people are drawn standing by their doors in the town's one merged mesh, and their cards
  are in its panel, not tapped on the map: the people list the scene walks is the player's.
- The phone thumb test now waits until the walk has gone a cell, as the W test does, instead
  of a fixed 1.2 seconds: on seed 1 home sits against the water, the walk slides along it, and
  under a loaded test run it fell just short. What it checks is unchanged.

## P3 review fixes (17 December 2026)

The review of P3a to P3c found one broken rule and a set of screen faults. Plan, most severe
first:

1. **The town never stands on the player's things.** Saves of versions 8 to 10 could build or
   plan anywhere explored, so a hut may already stand where the neighbour's homes go. The town
   stays where the seed puts it (moving it would need a new save field for an edge case), but
   its hall and homes skip every cell the player's buildings cover or plans hold, and take the
   next open cells instead. Nothing of the player's moves or is lost.
2. **The van's button is cheap.** The roads a van can follow from the stores are worked out
   once per set of buildings, not once per plan per tick, and the walk over them keeps a set.
3. **Townsfolk spots** (`NEIGHBOUR.door`, `NEIGHBOUR.aside`) and the **town's walls**
   (`NEIGHBOUR.walls`) live in balance.ts. The hall and homes stop walking and riding, as the
   player's walls do; anyone already inside may walk out.
4. **A find's thing is said at once.** Its toast goes to the front of the queue. Places first
   seen on the way stand aside: one not yet shown is dropped when newer ones come, and a line
   already waiting is not queued twice. Toasts with more behind them show for half as long.
5. **Town trades stay put.** The offers are fixed as the panel opens; one traded says so in its
   place, so the next Trade button never slides under the finger. Each offer names the recipe
   that uses the part.
6. **Far plans are said before and after.** A build card on far land says the van brings what
   it needs; a far plan with no van yet says it waits until one is made.
7. **Ride says what**: "Ride the van". The nearest one is taken; stepping closer to another
   chooses it.
8. **The side buttons stack** in one column from the bottom and wrap to a second column on a
   short screen, so none leaves the screen in phone landscape.
9. **The bike is in sight**: the book lists the vehicles not yet made right after what can be
   made now, and the intro says a bike's parts lie out there.
10. Toasts on a phone start below the title card, pops made one after another stack upward, the
    first panel tab reads "World", and nothing peeks out under a panel's sticky Close button.

Left: vehicles still go through forest. Barring forest would move every seed's town (its site
is found over land a bike crosses) and the rides the tests take; hiding crowns around the rider
needs the tree instances redrawn as they move. Both are larger than this fix.

Tests that prove it:

- Seeds 1 to 3: a hut on a cell where a town home would stand, saved as version 10 and loaded,
  is kept, and no town home or hall stands on any cell a player building covers or a plan
  holds; the town still has its full count of homes.
- Walking into a town home from outside stops at its wall; walking out of one from inside does
  not.
- The van's haul button over 300 road cells takes less than a few milliseconds.
- Townsfolk stand `NEIGHBOUR.door` from their home toward the hall.
- E2E: the trade list keeps its order after a trade, with "Traded" where the offer was; Ride
  names the vehicle; the side buttons are all on screen at 844 by 390.

## Run 1, cycle 1: the shipyard and the boat (17 December 2026)

Plan:

1. Sim: `seaDepth` in planet.ts and `shallowAt` in world.ts; sea within `PLANET.shallow`
   (0.008 of continent noise, about 10 to 25 cells off a coast) is shallow, and so is every
   lake and river.
2. A `shipyard` (crafted, beside water) and a level 2 `boat` from hull planks, oars and a
   rudder, appended last so the stash keeps every earlier thing where it lay.
3. `VEHICLES.boat` (pace 2, `on: 'shallow'`): it moves only over shallow water; a step onto
   land sets the rider down on that cell and leaves the boat moored. Save version 12 gives a
   boat part at a find a save already searched.
4. Render: deep-sea beds lie lower and their water is drawn darker, the shallows paler; a boat
   model in the animals' mesh, a shipyard in the merged mesh.

Tests that prove it: `shallowAt` is fixed by the seed, true on the first sea cell off a coast
and false out past the shallows; the shipyard is refused away from water with one reason; the
boat is made at a shipyard and moored on shallow water beside it; it rows at twice walking pace,
stops where the sea turns deep, and puts its rider ashore with the boat moored; the no-dead-ends
test covers the boat's parts on seeds 1 to 40; on seeds 1 to 3 every earlier part and recipe lies
where it did before (`tests/sim/stash-before-boat.json`); a version 11 save gets a part at a
find it searched; e2e: set down a shipyard, make the boat, ride it out over the water.

Decided along the way:

1. **Boarding steps into the boat**: the explorer is moved onto it. **Get off** shows only with
   land within reach and steps onto the nearest land cell; far out the button is not shown,
   and rowing into any shore sets the rider down there.
2. **A worn-out night leaves the boat afloat** where it was; the explorer wakes at home or the
   nearest campfire as before, not riding.
3. **Shallow beds keep their old depth**; only deep-sea beds were lowered, so the drawn ground
   under water costs no more triangles. The drawing budget stands at 40 draw calls and about
   599,600 of the 600,000 triangles with a shipyard and a boat added to the test.
4. The levels test stands the explorer where a shipyard can go when home has no water beside
   it: the test was written for places that stand anywhere.

## Run 1, cycle 2: wrecks and reefs out on the shallows (17 December 2026)

Plan:

1. Sim: find kinds `wreck` and `reef`, only on shallow water with water all around, past
   `FIND_MIN_DISTANCE`, from their own salt; every water cell held no find before, so land
   finds stay where they are.
2. `LEVELS[3]` and `onBoat(land)`: the shallows a boat rows from the nearest coast that holds
   enough wrecks. Level 3 things lie only at wrecks and reefs there, placed after levels 1, 2.
3. The ship recipe (keel, sail, compass, at a shipyard), known from the start, appended last;
   it cannot be ridden yet. A find on water is searched only from a boat within its reach.
4. Render: a wreck and a reef, merged into the sights' mesh (no new draw call); the one button
   reads Look closer from the boat, and the toast names the find and what it held.

Tests that prove it: on seeds 1 to 40 every level 3 part lies at a wreck or reef in `onBoat`
and none on land; levels 1 and 2 lie where they did (`tests/sim/stash-before-ship.json`); a
wreck is refused on foot and gives its part from the boat; every new find has a name and a
sentence; e2e: row to the wreck that holds the keel on seed 1 and look closer.

Decided along the way:

1. **Big lakes hold wrecks too.** Seed 1's home lies far inland: no sea within 90 cells, only
   lakes and rivers, so sea-only wrecks left level 3 nowhere to lie.
2. **`onBoat` is one water**: the nearest water beside land reached on foot whose shallows hold
   a wreck or reef for each level 3 thing. One boat cannot be carried to another water.
3. **The town never sells level 3**: it trades only levels it has a price for.
4. **The finds tests now look at land finds**, and the levels 1 and 2 test at levels 1 and 2:
   seed 3's nearest find is now a wreck, which is searched from a boat. The boat's snapshot
   test compares only the things it knew, as the ship's parts came after it.
5. **Triangles**: wreck 48 and reef 28 triangles. The drawing budget stands at 40 draw calls
   and 599,997 of the 600,000 triangles: the next thing drawn needs room made first.
6. The sheet of a find on water leaves out "Look closer before you build", as nothing is
   built on water, and says why it cannot be searched yet.

## Run 1, cycle 3: the ship, the signs of land and the first landfall (17 December 2026)

Plan:

1. Sim: `VEHICLES.ship` (pace 4, `on: 'water'`), sailed over any water with the boat's shore
   rules, made at a shipyard by the open sea; `sea.ts` labels landmasses on the chunk grid
   (continent noise at each chunk's middle, cached by seed): `landmassOf`, `nearestUnseen`.
2. `nearestUnseen` searches the sea chunk by chunk from the explorer to the nearest land of a
   landmass not home's and not landed on, and gives its way; `signOf` says it by the hour.
3. State `landfalls: { x, y, day }[]`, one per landmass, added on stepping ashore there; save 13.
4. UI: the sign line in the title card while afloat, a landfall toast and journal entry, a
   How it works card on the ship; render a ship with a mast and sail, landfalls on the globe.

Tests that prove it: the ship crosses deep water and the boat cannot; on seeds 1 to 10 a ship
following the sign's way from home's coast lands on another landmass within a bounded number
of steps; the sign names the terns at dusk and the clouds by day; the landfall is recorded once
with the day and survives a save and load; a version 12 save loads with no landfalls; e2e: on
a fixed seed, sail out, see the sign line, and arrive at a landfall toast.

Decided along the way:

1. **A landmass is read by chunks**: land chunks joined side by side, from the continent noise
   at each chunk's middle (as the globe draws it). Most of a planet is one great landmass with
   islands of tens to hundreds of chunks round it; any landmass not home's counts as another
   land. Islands smaller than a chunk are no landmass and make no landfall.
2. **The ship is launched on the open sea**: a shipyard needs, within 32 cells by water, a sea
   whose shores reach a land besides home's. Seed 1's nearest sea is an inland one, so its
   ship is made at a coast farther off. The book says "A shipyard on the open sea close by".
3. **The sign points along a route**, not straight at the land: the sea is searched chunk by
   chunk, and the way is to the farthest of the next three chunks in sight over water a berth
   wide, or round the cape cell by cell when none is. Following it reaches another land on
   seeds 1 to 10 with no dead end.
4. **One landfall a landmass**, made by stepping ashore from a boat or ship (rowing into the
   shore or Get off). The sign then points to the next land not landed on.
5. **The ship carries nothing yet**: a vehicle that carries is the van to the deliveries code,
   so goods by sea wait for the harbour.
6. **Drawing budget**: car and van wheels have six sides, not eight, to make room for the
   ship (44 triangles): 40 draw calls and 599,977 triangles with a ship in the test world.
7. The drawn ridden vehicle now follows a jump of more than six cells too, not only a glide.

## Run 1, cycle 4: a second people across the sea (18 December 2026)

Plan:

1. Balance: a `TOWNS` table, one row a town (placement rule, lead, lags, prices by level, the
   level from which they teach, look lines, work, salt); `neighbour.ts` and `town.ts` take a
   town index, 0 the first neighbour, 1 across the sea, with no new branches elsewhere.
2. Town 1 stands on grass of the landmass nearest home over the sea, a short walk from water
   that joins the open sea, with room for its homes and no find in its radius.
3. State: `neighbour` stays for town 0; `towns` holds town 1's met, standing, trades and
   taught. Save 14, old saves get town 1 unmet and friendly.
4. Town 1 trades levels 2 to 4 at its own prices and teaches sooner: a bow saw (level 4, a
   found recipe and its spring steel) is held only there. Render: square flat-roofed homes and
   a market under awnings in the same merged town mesh. UI: Visit, toast, journal and world
   panel for either town.

Tests that prove it: on seeds 1 to 40 town 1 stands off home's landmass, on grass, near water
of the open sea, with room and no finds; meeting it records it once; a trade with it moves its
standing, not town 0's; town 0's place and offers are unchanged on seeds 1 to 3; a version 13
save loads with town 1 unmet; e2e: land by the far town, meet it, trade once.

## Run 1, end-of-run fix: what a new reader found (18 December 2026)

Plan:

1. Night: a moonlit key (brighter hemisphere and moon) and a softer vignette, so land, shore
   and white walls read on a phone.
2. The big button is the real next step: Visit in a met town, Ride beside a vehicle; the
   nearest cell moves to the small buttons. Riding, only fishing by hand; no full-store button.
3. A compass on the title card, turned by the view's yaw, so "west" can be found on screen.
4. On a wide screen the card goes under the bar, which ran over it; trades, learning and
   vehicles made get toasts; the town panel lists trade and teaching before its people.

Tests that prove it: e2e `review.spec`: beside a bike with full stores the big button says
Ride the bike and, riding, never Chop or storage full; in a met town it says Visit and opens
the town; the compass's north starts at the first view's turn and changes when the view turns.

Findings left, and why:

- "The book's direction changed between visits": a hint is said from where the explorer
  stands, so it changes as they move. The compass makes it readable.
- "Food 299/150 falling 44/min": the screenshot world was given 300 food over a 150 cap by
  the review script; the fall is fifty-nine helpers eating. Not a game fault.
- Toast timing, a carried-parts list, the build sheet on a phone, build cards at sea and the
  book staying open over a new shipyard are real but smaller; left for a later cycle.
- Section 16 check: a new world offers gather by hand, the recipe book (campfire or axe) and
  walking out, with the choice of which recipe first; a late world offers chopping, the
  shipyard in the book, rowing out to the wrecks, and the choice of which way to sail.
- Drawing budget unchanged: 40 draw calls, 599,977 triangles.

## Run 2, cycle 1: standing with a cause, and each town's own ground (18 December 2026)

Plan:

1. Each town keeps `acts` (day, cause, delta), the last `NEIGHBOUR.acts`; save 15 gives `[]`.
2. A ground of `NEIGHBOUR.ground` cells round each hall, named "the Beech Wood of Elderwick".
3. Gather, clear or search inside it: allowed, standing down `wrong`, the cause kept and
   toasted; a trade keeps "A fair trade."; the sheet warns first; boundary stones in the town mesh.
4. Standing's why is the newest cause; the world panel lists each met town's last three.

Tests that prove it: `tests/sim/standing.test.ts` (seeds 1 to 20: no start cell in a ground,
every home inside; a wrong lowers only that town and names cause and day; outside changes
nothing; clear and search are wrongs; a trade is kept; the list is capped; the why is the
newest cause), `save.test.ts` (a v14 save opens with no causes; v15 keeps them), and e2e
`standing.spec` (walk into the ground, see the sheet's line, chop, see the toast and the
Standing entry).

Decided along the way:

- A wrong counts whether or not the town has been met: the stones and the sheet say whose
  ground it is either way.
- Fishing, picking and mining in the ground are wrongs too, each with its own words; a
  search names the find ("You searched the Heron Walls in the Beech Wood.").
- The old why ("You have traded fairly with them once.") gave way to the newest cause, so
  the e2e checks in `neighbour.spec` and `fartown.spec` now look for "A fair trade.", and
  `neighbour.test` checks both trades are kept rather than the word "twice".

## Run 2, cycle 2: the first steps of trouble, and amends (18 December 2026)

Plan:

1. `troubleOf` (none, complaint, closed) from standing against `wary` and a new `cold`; each
   bond keeps `told`, the step last announced, so each step is said once (save 16, `told: 0`).
2. A step reached is kept as an act ("Hazelwick complains: you felled trees in the Alder
   Wood."), toasted, shown on the town's journal line, and listed in the away report.
3. Under a complaint prices rise by `complaintPrice`; closed refuses trade and teaching with
   the cause and names the way back.
4. A new `amends` action at the town: a gift the town names, priced per point of standing
   lost to wrongs since the last amends; it lifts standing to `friendly`, keeps "Amends made."

Tests that prove it: `tests/sim/trouble.test.ts` (none to complaint to closed, each said once
with the cause; dearer prices; trade refused when closed; amends scale, reopen and are kept;
new wrongs price from zero; the other town untouched; a complaint shows in the away report),
`save.test.ts` (v15 opens with `told: 0`), e2e `trouble.spec` (chop until closed, make amends,
trade again).

Decided along the way:

- `cold` (0.1) is a new threshold under `wary`; from the start of 0.5, seven wrongs bring a
  complaint and nine close the market.
- A step said is kept as an act with delta 0, so the toast, the journal, the Standing list
  and the away report read the one record. `NEIGHBOUR.acts` went from 8 to 24 so the wrongs
  since the last amends are all still kept to price them.
- The town sheet's "why" is left out while there is trouble, as the trouble line says it;
  closed, the Teaching line says "They will show you once amends are made."
- The amends act's delta is what it takes to reach `friendly`, so the Standing list shows
  the rise. No shut awning on the market: the drawing is unchanged (40 draw calls,
  599,977 triangles).
- `smoke.spec` "the clock runs" is flaky on this machine, at the base commit too: alone it
  can take more than its three real seconds to open and dismiss the intro, yet it passed in
  the full run. Firefox's "people walk to work" failed once in a full run and passed alone.
  Both left as they were.

## Run 2, cycle 3: each person's standing with the player (18 December 2026)

Plan:

1. `people` on the state (save 17, `{}` before): a standing and its causes by the cell of a
   helper's home or workplace, moved through the one `remember` the towns use.
2. "Do this first" on their work, raising, stopping their work and pulling down move it;
   a pulled-down home's standing moves to the next free home, or stays.
3. Words from `PEOPLE.standing` thresholds: the card line, a toast on each change of word,
   the Standing section (lowest first), and a count in the ledger.
4. Restless or worse stand about by their door by day: drawing only.

Tests that prove it: `tests/sim/people.test.ts` (each act moves only that entry with its
cause; rehome or stay; thresholds; lowest of home and work; deterministic; nothing while
away; v16 opens with `{}`), `save.test.ts` (v16 and v17 samples), e2e `people.spec` (tap a
restless helper at their door, the card, the Standing list, the ledger count, two toasts).

Decided along the way:

- `first` only moved plans; it now also moves a helper's own work to the front of the
  works, which do take stock in order, and the work note has a "Do this first" button.
- People sharing a home share its standing; a person's standing is the lowest kept for
  their home and their workplace. A workplace pulled down keeps its standing on the empty
  cell, named for whoever would live there (`personAt(seed + 1, x, y)`): the worker has
  moved on, so it no longer colours their card. Good enough until people have identities.
- Standing about uses the walkers' existing idle pose for restless and unhappy people
  (section 11 says restless people stand about); no new mesh, so the drawing budget is
  unchanged. What they make is unchanged too: no strike until a Society run.

## Run 2, cycle 4: the watchtower, and the guard as a job (18 December 2026)

Plan:

1. A watchtower in the buildings and recipe tables, last, from two level 1 parts (a lookout
   platform and a ladder) placed by the seed; save 18 gives one lying at a find already searched.
2. `guards` ("x,y") and a `guard` action that posts or calls down; `staffed` hands out one helper
   fewer per guard; posting maps a ring of chunks (`WATCH.sight`) around the tower.
3. `pilfer(state, seconds)` in `live`: a step as long as an away report sets `homeSince`; after a
   full day home, at night, once a night, a closed town may take `WATCH.share` of one store,
   kept in `pilfers` with its cause, unless a guard is posted. Amends stop it.
4. A tall timber tower, merged with the few-standing kinds, a guard figure on top when posted.

Tests that prove it: `tests/sim/watch.test.ts` (parts on foot on 40 seeds; a guard takes a
worker; a friendly town never pilfers in 30 days; a closed one only at night, after a day home,
once a night, only stores, with the cause; a guard stops it; amends stop it; nothing while
away; buildings unchanged; v17 loads), e2e `watch.spec` (make the tower, post a guard).

Decided along the way:

- Pilfering lives in `live`, the explorer's clock, not in `advance`: only there is a step
  known to be a return from away. `homeSince` is set by any step as long as an away report,
  and by save 18 to the save's time, so an old world gets its day of grace too.
- Pilfers are kept apart from a town's `acts`, so they never push the wrongs that price
  amends out of the last 24. At most once a night across all towns; the night is the home
  clock's, keyed by `nights()`. The line names the cause the town keeps ("They have not
  forgiven you: you felled trees in the Alder Wood.").
- Any posted guard stops every town: one tower is enough for this first defence. A guard
  needs someone living in a home; posting when all hands work takes one off the last
  building in build order, which the sheet says before the tap.
- The town may now offer the tower's parts like any level 1 thing, so on seeds 1 and 3 the
  first neighbour's three offers changed (`fartown.test` updated with the reason). The levels
  test now sets a crafted building down where it can stand, as the watchtower is the first
  levelled recipe that makes a building. Everything placed before still lies where it did
  (`wrecks.test`).
- Drawing: the tower is merged with the few-standing kinds, with its guard on the platform;
  no new draw call. To make room under 600,000 triangles the helper's head and hair use
  fewer segments (8 by 6 and 8 by 4), which no one can see at that size: the budget world
  with a guarded tower is 40 draw calls and 592,992 triangles, down from 599,977.
- A pilfer that happened this night as the game opened is toasted too; one from an earlier
  night is only in the journal.

## Run 2, end-of-run fix: what a new reader found (18 December 2026)

Plan:

1. Trees round a saved explorer far from home drew only after the first chop: the land was
   laid out before the view knew where the explorer stood. Set the explorer first, and lay
   trees round the drawn window's centre so they stay put until it moves on.
2. A wrong's toast says "They are still friendly with you." while the word holds, so it
   never reads as a reward; "Now they are wary with you." when it changes.
3. "Still to get" is said in whole units (it showed 29.685694444444444 more wood).
4. Small: a restless helper's card says an upgrade wins them back; a place found is toasted
   with its sentence too; the hut's line no longer says "two helpers" beside a cottage's 4.

Tests that prove it: `trouble.test` (a shortfall on fractional stores is whole); e2e
`standing.spec` (the triangles as a far save opens are near those after a tree is felled,
and the toast says "still friendly"); `people.spec` (the card's way back).

Findings left, and why:

- "Fed bar full while food is 0": Fed is the explorer's own fullness, not the town's stores.
  Stores over their caps and "48k next to +47850" come from the review script's world,
  given stores past its caps.
- "Elderwick panel says cold the same day": that shot is a different world the script set
  up already wary; the toast wording (2) was the real fault. "Make amends has no button":
  by screen rule 2 it shows what is still to get instead.
- "2 restless with 1 helper": a hut keeps two places; the ledger counts both. Left.
- Toasts lingering across shots: the shots are under a second apart; a toast shows 6
  seconds. Watchtower placement feedback, camera angles, the away report's length, the
  build sheet's sideways scroll (the cut card is the cue; "Still to learn" is a closed
  disclosure) and the intro's first pointer are left for a later cycle.
- Section 16 check: a new world offers fishing, chopping the trees in sight and the book
  (campfire or axe), with the choice of which first; a late world in Elderwick's wood offers
  chopping, the book and visiting, with the choice of felling their wood or trading.
- Drawing: laying trees round the explorer, not round home, showed that standing in the
  grown town cost 670,406 triangles, over the 600,000 bar (the budget test had measured the
  town with home's trees). Trees now stand 21 cells out, not 24, still inside the haze
  (whole at 28): home 40 draw calls and 527,424 triangles, the town 34 and 567,638.

## Run 3, cycle 1: cave mouths and the cave below (18 December 2026)

Plan:

1. `sim/caves.ts`: a mouth is a cave sight with walkable ground beside it (share `CAVES.mouth`);
   `openAt(land, depth, x, y)` opens a disc round each mouth and noise out to a window.
2. `me.depth` (save 19, absent on the surface); `go-in` and `go-out` within `CAVES.reach` of a
   mouth; walking below keeps to open cells; moves that reach the surface say "Go out first".
3. A cave scene drawn instead of the surface: round floor stones, rock lumps, a lantern light.
4. The big button says Go in / Go out; the title card names the cave and its depth.

Tests that prove it: `tests/sim/caves.test.ts` (a bike-reachable mouth in the level 2 band on
40 seeds; same cave for the same seed, another for another; a joined open area of at least
`CAVES.minOpen`; go-in only at a mouth, open floor only, out onto the mouth cell; a ridden bike
left outside), `save.test` (v18 loads with the explorer on the surface, v19 keeps the depth),
e2e `caves.spec` (Go in, the cave drawn with far fewer draw calls, Go out).

Decided along the way:

- The mouth is the cave sight the world already had (on rock, 30 cells out), not a new kind:
  every seed has some 80 in the level 2 band, so no seed lacks one, its name and sentence
  were already there and the journal already records it. `CAVES.mouth` is 1, so every cave
  sight with walkable ground beside it opens: a cave you see but cannot enter would puzzle.
  The sentence "Your scouts did not go in." became "A cave mouth: cold air breathes out of a
  crack in the hill." (same place in the list, so each cave keeps its line).
- `openAt` takes the land, not only the seed: the mouths depend on where home is. It is
  recomputed, not stored: a mouth search over the window is a few hundred hashes, as each
  cell's first check is the sight's own roll.
- Below, the explorer sees nothing above and meets no town; the dawn after a worn-out night
  still brings them up to the fire or home. A vehicle is left where its rider stood, as
  getting off does; riding, hauling and laying road are not offered below.
- Drawing: the cave is its own scene, so the surface costs nothing while below: 4 draw calls
  (floor, rock, the explorer's body and limbs) and 68,496 triangles. Beside a mouth on the
  surface: 29 draw calls and 489,496 triangles. The arch is part of the cave sight's model,
  so no new draw call; the drawing budget world is unchanged at 40 and 527,424. The cave's
  material is bent like the land, so its dark is measured from the explorer, not the camera.
- Review at 390 px and desktop, midday and night: the floor stones first flickered where they
  overlapped (now a hair apart in height), gaps showed the void (now a dark bed under all),
  and lit rock tops read as floor (now darker and lower). The surface's own night shade is at
  full in the cave at any hour.

## Run 3, cycle 2: what lies only below, and digging a cell at a time (18 December 2026)

Plan:

1. `sim/caves.ts`: `seamAt` (copper, iron, tin on solid cells), `sightBelow` (one named sight a
   cave), `oldWorkingAt` (one a cave, 1 to 3 solid cells from its open floor).
2. `dug` and the `dig` action (pickaxe, below, solid, beside open ground, in reach); tin a new
   resource; save version 20. Mine works on a seam; searching a working gives its part.
3. The safety lamp (level 4, wire gauze and an oil font, learned with its first part): level 4
   below goes only to workings of caves a bike reaches; the bow saw's steel stays traded.
4. Drawn: seams as coloured lumps, the sight and the props as one merged mesh, dug cells open.

Tests that prove it: `caves.test` (workings 1 to 3 cells from the open floor; a sight with a
name and a sentence in every cave; dig needs the pickaxe and open ground beside, a dug cell is
walkable; the working gives wire gauze; Mine on a seam), `levels.test` no-dead-ends over 40
seeds with level 4 below, `save.test` (v19 loads at 20), e2e `dig.spec`.

Decided along the way:

- A sight's kind comes from its own cell, not its mouth: mouths that share a cave found the
  same floor cell for it and named it differently, and the journal noted it three times.
- Searched workings go in `found` as "depth:x,y"; the lasting find bonus and the "searched"
  insight skip them. Spent seams are kept as "depth:x,y" too, so the surface cell above stays
  as it was.
- The dig waits in the UI, not the sim: the button says "Digging" for `CAVES.digTime`, then
  the `dig` action opens the cell at once, so the sim stays free of timers.
- Old tests changed for the new resource and parts, none weakened: the starting stores, caps,
  the away report and the landmark bonus now list tin at 0; the stash test that keeps every
  earlier part in place lists the lamp's parts as added later; the levels test tells the
  traded level 4 (market) from level 4 below (old working).
- Drawing: in a cave, 5 draw calls (the sights and props are one merged mesh) and about
  72,000 triangles; the drawing budget world is unchanged at 40 and 527,424.
- Review at 390 px and desktop, midday and night: a pale tin lump lit by the lantern read as
  floor, so tin is a darker grey.

## Run 3, cycle 3: the mine, which works while you are away (18 December 2026)

Plan:

1. `mine` in the buildings table, crafted, `onSeam`: set down below on a seam cell in reach;
   `Placed.depth` (absent is the surface), save version 21. It digs its seam's ore or tin.
2. `linked()`: a mine is linked when open or dug floor joins it to a mouth, and that mouth on
   the surface is within reach of home, a store or a linked belt; its sheet says which is not.
3. The away report names the cave: "The mine in the Grey Hollow sent up 40 tin."
4. Drawn: props, windlass and cart in the cave's merged mesh; a headframe over a mouth with a
   linked mine, in the sights' merged mesh.

Tests that prove it: `mine.test` (placed only on a seam below; linked through the floor with
the mouth by a store makes ore a minute; cut off by rock makes nothing and says why; digging
the gap links it; 8 hours away adds ore, names the cave, loses nothing), `save.test` (v20
loads with no depth, v21 keeps it), e2e `mine.spec`.

Decided along the way:

- The mine is known from the start with no parts: it lets the player do something new (work
  a seam below while away), so it counts by section 6, and finding a cave and a seam is the
  search. It is a producer, the first since the drill, well inside one in five.
- A mine's table makes `ore: 2`; `makesOf` gives its seam's own thing (ore from copper or
  iron, tin from tin) at that rate, so the table stays the one place for the number.
- Mouths that share a cave all count: a mine is linked if any mouth its way reaches lies
  within reach of the stores, and the headframe and the report's name go to the nearest
  such mouth. With only the first mouth, a storehouse by the mouth the player came in at
  could fail to link, and the headframe stood over a different arch.
- `Placed.depth` follows the explorer's own `me.depth`: save version 21 with a migration that
  changes nothing, as version 19 did, and a v21 sample with a mine below. A mine covers no
  surface cell; building lookups by cell (remove, rest, raise, the sheet) match the depth.
- Old tests that list every building and every known recipe now list the mine too, and the
  away report's expected shape has `mined: []`; none weakened.
- Drawing: the mine is merged into the cave's things mesh (cave still 5 draw calls, about
  71,600 triangles); the headframe is a sight kind in the sights' merged mesh, so a mouth with
  one costs the same draw calls as without (36 beside it). The drawing budget world is
  unchanged at 40 and 527,424.
- Review at 390 px and desktop, midday, dusk and night: the headframe reads over the arch at
  dusk; the book's line for the mine was too long and was cut; the sheet's working line now
  says the mine sends up the mouth to the stores.

## Run 3, cycle 4: the safety lamp and the level below (18 December 2026)

Plan:

1. `downAt(land, mouth)`: one floor cell of each depth 1 cave, 2 to `CAVES.downTo` from its
   mouth, leads down; depth 2 is `openAt` with its own salt, always open round that cell.
2. Actions `go-down` and `go-up` there. Without the safety lamp, the first try notes the
   firedamp in the journal and every try says so; nothing moves. With it, depth 2.
3. Depth 2 has the Crystal Hall (from the sights table) and seams `CAVES.richer` times as
   common; a mine there links up through the down cell and out through the mouth.
4. Drawn in the same cave view: cooler walls, white lamp light, pale crystal prisms merged.

Tests that prove it: `caves.test` (every cave has a down cell, depth 2 round it open and
joined; go-down without the lamp stays and logs firedamp once; with it goes down; go-up
returns), `levels.test` (the 40 seeds' scripted player goes down and sees the Crystal Hall),
`mine.test` (a mine at depth 2 links through the down cell and the mouth), e2e `deep.spec`.

Decided along the way:

- No save change: `me.depth`, `Placed.depth` and journal depths already allow any depth from
  1, and the firedamp is a journal entry at depth 1 on the way down, named Firedamp there.
- The first try without the lamp succeeds as a move (it writes the journal, which toasts);
  every later one is refused with the same sentence, which the app toasts. Both open the
  way's sheet, so the cause and the parts needed are on screen each time.
- Go down is taken standing on the hole (`CAVES.downReach` 0.75), not from the mouth's 1.6:
  with the wider reach the big button said Go down on the cells round it and took Dig here
  away (the dig e2e caught it). Go up uses the same reach.
- Depth 1 sights are picked among the depth 1 kinds only, so adding the Crystal Hall to the
  table changes no cave's sight already noted in a journal.
- The UX review was done by this cycle's own agent, as no fresh subagent could be started
  here. Fixed: depth 2's floor read flat grey under the white lamp, so it is darker and
  cooler; the way's sheet said the parts twice, now once as a list; the Go down reach above.
- Section 16 in a cave by the way down: Dig here, Mine for tin and Go down are the three
  things to do; the choice is to set a mine on the seam at hand or carry the lamp down to
  richer seams.
- Drawing: at the Crystal Hall, 5 draw calls and 71,712 triangles; the budget world is
  unchanged at 40 and 527,424.

## Run 3, end-of-run fix: caves you can see and tap

Plan: (1) light caves wider, (2) every cell below opens a sheet with a name, a sentence and
its one move, and phone taps on the thumb stick's side count, (3) a cave mouth is never
cleared to grass and its sheet offers Go in. Tests: `caves.test` (clearing a mouth is refused,
"A cave opens here"), e2e `tapbelow.spec` (the mouth's sheet has Go in and no Clear; below, a
rock cell and the way out name themselves; a quick touch on the stick side opens a sheet).

Decided along the way:

- Lantern 7 cells (was 4.5), ambient 1.1 (was 0.35), walls lighter, the night's edge at half
  below (was full), and no fog below: the cave's fog thickened with the camera's distance, so
  pinching out (the reader's shots were pinched out) turned the whole cave black, the Crystal
  Hall's wide view too. Now the wide view shows the floor, the seams, the way down and the
  sight to walk toward. Render only; no draw calls added.
- Taps below meet the floor where it bends, as the land does; `window.screenOf` below no
  longer adds the surface's height, which put test taps a cell off.
- A touch on the stick's side let go within 350 ms without moving is a tap. That is why the
  reader's taps on the wild mouth, the seam and the props did nothing on a phone: all three
  stood on the left of the screen.
- A mouth's sheet names the mine whose headframe stands over it. The "Rock" sheet in the
  headframe shot was the rock cell beside the mouth: that one is still clearable, rightly.
- Left as found: the resource bar's "500/150" and the food drain came from the review's
  made-up save (resources set over their caps, a hundred buildings); not the game's own
  state. The cave names follow the mouth's own sight name, which differs by mouth when
  mouths share a cave; worth a later cycle. The book staying open after placing a mine, the
  Digging progress, and the first goal pointer are left for the next run.
- Section 16, new world: Chop for wood, tap the ground for a Hut, and Recipes are three
  things; the choice is Hut or Woodcutter on the cleared ground. Late world by a cave: Go in,
  Mine for tin, Dig here; the choice is a mine on the seam or the lamp and the level below.
  Both hold.

## The owner asks for a new look, 22 December 2026

The owner, with a recording of an advert for a strategy game: "i want the game to have this level
of textrues and 3d models...". This replaces "the look stays low-poly".

- The advert is a pre-rendered film of a model town. What makes its look is materials with
  relief, timber-framed gabled houses, ragged leaves, grass, a low warm sun, muted colours and
  shallow focus. Those are built here; its amount of detail per figure is not possible live on
  a phone.
- Skins are drawn by a shader at the start, not image files or bought models: no download, no
  dependency, nothing to license. A lost graphics context draws them again.
- Detail comes from the skins, not triangles. Trees past the shadows' reach no longer draw into
  them, trunks are drawn with their crowns, and the flat glints on the water are gone.
- The budget world: 38 draw calls and 569,380 triangles (was 40 and 527,424); in the neighbour
  town 32 and 545,147 (was 34 and 567,854). The limits stay 40 and 600,000.
- Cloud shadows are laid before the haze: they had darkened it far out.
- The shallow focus is a CSS blur over the top of the scene, which costs no render pass.

## Run 4, society, cycle 1: wishes and walking together, 22 December 2026

The owner: "keep fixing. I also want to improve game mechanics. Currently they are still to
similar as the original game". This comes before the Discovery run that was next.

The likeness was in how a town grows: place a producer, wait, place a better one. People were a
number in the bar. Aim of the run: after it, the player gets on by who they know and what they
do for them, not by adding producers.

Plan: (1) a wish for everyone, (2) one person walks along, (3) places answer wishes, (4) five
callings that change how exploring goes, (5) save version 22. Tests: `wishes.test`, `save.test`,
e2e `wishes.spec`.

Decided along the way:

- One companion at a time. Bringing all five would leave nothing to choose.
- A place counts only 10 cells or more from the wisher's home. On seed 1 a wish to touch
  something old came true on the doorstep.
- A search over 40 seeds finds a place for each of the old, far and deep wishes within 128 cells
  on home's own land. The nearest town and the night sky are always there.
- Wishes are kept by home and place in it, as standing is kept by building. Nothing is stored
  until someone comes along.
- The explorer shows through roofs and trees in flat, cooler colours. Mountains have spurs,
  gullies and snow instead of being plain cones.

## Run 5, by hand: cutting, crossing, carrying, making, 23 December 2026

The owner: "I still dont like game mechanics. Its still a idle game that i wait and gather
resources... no exploring", then, on the player's screen, "i mean i have resource count and like
interface", and after five rounds of drawings, "Everything needs to be properly thought out and
smart" and "I want finished game so i can enjoy it".

The idea of the run: things work because of what they are, not because a recipe says so. Each
cycle is playable on its own: (1) cutting by blows and crossing water, (2) a bag to carry and a
camp to keep things at, (3) making by pushing things together, (4) machines worked by hand first.

Cycle 1, decided along the way:

- A tree becomes a bridge only if it reaches the far side. At first any tree by the water fell in,
  and a wide lake ate the wood for nothing.
- The button offers the tree ahead that would bridge before a nearer one, or nobody would find it.
- Four ways to fall, not eight: a walker crosses cells side to side, so a slanted trunk could not
  be walked.
- Stones and trunks are for good, as nothing the player built is lost.
- The raft needs no found part. The rowing boat and the ship still do, and are 2.5 and 5 times as
  fast.
- Checked on seeds 1 to 4 within 30 cells of home: 63, 19, 2 and 21 places a tree makes a bridge.
- Caps, rates and helpers left the bar for the ledger. The tests that read them there now read
  them in the ledger; none was dropped.
- Save version 23: `cut`, `drops` and `crossings`, empty in an older world.

Cycles 2 and 3, the bag, the blanket and the furnace, decided along the way:

- The owner liked the blanket and the circle, wants stacks, and "dtorage thst i can bring a llong
  and other storage that is tixed". The circle waits: the blanket does its work on one screen.
- Gathering by a camp goes on the pile at once, or home would be nothing but putting down.
- A yard is a camp. Without that a ship on a far coast could never be built: 80 wood and 20 metal
  are more than six places hold. A workbench is not one, or a camp would cost next to nothing.
- Full hands do not stop a bridge, as it gives nothing to carry.
- The blanket asks for the kinds of thing, not how many, so trying is quick; what is short is said.
- Prices in a neighbouring town still come from the stores wherever the explorer is.
- A furnace linked to the stores still runs on its own, as older worlds count on it. By hand is
  many times faster, uses half the wood, and works anywhere.
- Tests that made things far from camp now carry what they use; those that counted a gather in the
  stores count what is carried too. None was dropped.
- Save version 24: `bag`, empty in an older world.

Cycle 4, a tap does the thing. The owner, 23 December 2026: "i click on a tile and it opens a menu
where i can cut grass?"

- Taken as the first thing that annoyed them. The sheet of buildings and "Clear to grass" was the
  town builder's answer to a tap; now the explorer goes and does it.
- The mist is walked to as well, as "Unknown land" was one more menu. Scouts are sent from Look at the land.
- Buildings, finds and people keep their sheets: there is something to read or decide there.
- Tests that choose land look at the land first. None was dropped.

Cycle 5, one place for each question. The owner, 23 December 2026: "whole user interface is not
propely thought out..."

- Every feature had added its own button: up to eleven beside the big one. Now the big button and the
  world answer "what can I do here", the pack "what have I got and what can I make of it", and the
  card at the top "how is the town".
- Thing first, then place: a building is picked, then put down. Place first made every tap a menu.
- At most three other moves are shown. Eating shows once half hungry; before that it is in the pack.
- The counts open the pack, not the ledger: they are what the pack holds.
- A tap finds the way round water and houses. Before, the explorer walked up to the shore and stood
  there. With no way round, a felled tree, stones or a raft are named: the water is the puzzle.
- A building or a find under the finger comes before a tree whose crown reaches over it.

Run 5, cycle 6: the world waits, and the mouse points at things (2026-12-23)

- The owner: "its still idle game … when i come back i gat resoureces". The world now stands
  still while the player is away. Before, up to 8 hours ran at once and a report listed what was
  made. The report, its modal and their tests are gone, as there is nothing to report. `advance`
  still takes long steps, and its tests still hold. Saves are unchanged. The explorer still comes
  back rested, with a fresh day of grace.
- Helpers still work while the game is played. Changing that changes what a town is for, so it is
  the owner's call.
- The owner: "i cannot clicck on tree and chop it". A press that slid over 6 px counted as a
  drag; it is 12 now. The ring marked the ground behind a tree; now the tree or rock itself gets a
  rim, with a word for what a click does. Hover and click use one rule (`propUnder`, `aimed`).
- The tree clicked is the one that falls. Which of a patch's stumps show is not saved.

# Living Planet: game spec

Version 0.1 of the spec, 16 December 2026, carried over from the game this one was copied
from.

> **Direction, 17 December 2026.** `docs/PLANET.md` is the brief for this game and wins
> where the two disagree. Each section here is updated to match as the step that changes it
> lands.

## 1. Summary

Living Planet is a game about finding out what is out there and building your way to it.
The player is a person on a planet like Earth that they walk in a third-person view. Recipes
for buildings and vehicles are made of parts that lie in the world, and each vehicle reaches
the places that hold parts for the next: on foot, then a bike, a car, a boat, a plane and a
rocket to other planets without end, each unique. The town keeps working while the player
is away, and its people have purposes, improve their own buildings, vote, can rebel and can
leave to found towns of their own. It runs in the browser on desktop and phone from one
codebase, with no server and no AI.

Step P1a put the town on a planet the character walks (`docs/PLANET.md` sections 4 and 5,
`src/sim/planet.ts`, `src/render/camera.ts`, `src/render/globe.ts`). The town rules in
sections 3 onwards still hold around home; where they speak of the island, the mist or the
fixed view, read the planet, the hazed land not yet explored, and the follow camera.

Step P1b made the town work wherever the explorer walks (section 14): land the explorer
walks to is explored, so building, plans, clearing and finds work there as around home.

## 2. Hard rules

These apply to every version (`docs/PLANET.md` section 3).

1. No payments, ads, premium currency, energy timers, analytics or tracking.
2. No network calls after load. No AI runs in the game.
3. Only the player places new buildings, vehicles and roads in their own town. Helpers may
   improve the building they live or work in. Other peoples build their own towns.
4. Nothing the player built is lost for good. Things can be damaged and repaired. People
   can leave.
5. While the player is away, moods may shift and a rebellion may begin, and the away report
   says so. Nobody attacks and nobody leaves for good until the player has been back for a
   full game day.
6. Every save of this game loads in every later version.

## 3. Goals and non-goals for 0.1

Goals, in order of what the player should see and do most (`docs/REWORK.md`
section 1):

1. Wandering and discovering: scouts walk into the mist and come back with
   named places and stories.
2. Building freely: placing plans that complete as materials arrive, never
   refused for cost.
3. Watching it live: helpers walk and carry, animals wander, the land and
   weather move with the day and season.
4. Growing an economy: it stays, but in fourth place on the screen, with stock
   shown in the world and the numbers in a ledger.

Also:

- Playable on a phone, at a public URL.
- Endless exploration from a seeded world.
- A look that holds up: a floating island of smooth land, not a board of
  tiles, with soft lighting and a clean modern UI.

Non-goals for 0.1:

- No server, accounts, multiplayer or cloud saves.
- No AI calls of any kind.
- No piece-by-piece construction until step R5, which needs the owner's
  go-ahead.
- No character to walk around with, no tool hotbar, no combat.
- No downloaded art packs. All models are built in code.
- Until steps R1 to R4 are done: no new resources, caps, percentage bonuses,
  multipliers or balance rules, and no new building or insight whose only
  effect is a number.

## 4. Player experience

First ten minutes:

1. The player sees a small slab of land floating in a soft sky: grass, a few
   trees, a river or pond, a rock outcrop. A short intro explains two things:
   tap land to build, tap the faded edge to explore.
2. They tap grass and build a hut. Two helpers move in.
3. They build a woodcutter next to forest and a fishing dock next to water.
   Numbers start ticking up.
4. They tap a faded tile at the edge and spend supplies to reveal more land.
   The slab grows.
5. Dusk comes. Windows light up.
6. A toast appears: "Your people learned to build on water." A new building is
   available.

A return visit:

1. A report shows how long they were away and what was produced.
2. They spend the stockpile on new buildings and on exploring.
3. The title shows the age their world has earned, for example "Day 14, the Age
   of Reeds".

## 5. Tech stack

- Language: TypeScript, strict mode.
- Build: Vite.
- Rendering: Three.js with the WebGL 2 renderer. WebGPU is a later option.
- UI overlay: Preact with signals. Plain CSS, no CSS framework.
- Tests: Vitest for the simulation, Playwright for a smoke test and screenshots.
- Lint and format: ESLint and Prettier.
- PWA: vite-plugin-pwa, so the game installs and runs offline.
- Deploy: GitHub Pages through a GitHub Actions workflow on every push to main.
- Font: the system UI font stack. No web font requests.

Use the latest stable versions. Do not add other runtime dependencies without a
reason written in the pull request or commit message.

## 6. Repository layout

```
/
  CLAUDE.md
  SPEC.md
  PROMPTS.md
  README.md
  package.json
  index.html
  vite.config.ts
  src/
    sim/        pure game rules, no DOM, no Three.js
    render/     Three.js scene, meshes, lighting, camera, picking
    ui/         Preact components and styles
    save/       save format, migrations, storage, export and import
    app.ts      wires sim, render, ui and save together
    balance.ts  every tunable number in one file
  tests/
    sim/        unit and property tests
    e2e/        Playwright smoke test and screenshot script
  screenshots/  output of the screenshot script, git-ignored
  .github/workflows/
    ci.yml      typecheck, lint, test, build
    deploy.yml  build and publish to GitHub Pages
  docs/
    DECISIONS.md  short log of decisions made while building
```

A `server/` folder is added in a later phase. Do not create it now.

## 7. Architecture

Four layers with one direction of dependency: `ui` and `render` read from `sim`;
`sim` imports nothing from them.

- **sim** holds the whole game state in one plain object and exposes pure
  functions: `newWorld(seed)`, `advance(state, seconds)`, `build`, `remove`,
  `gather`, `explore`, `rates(state)`, `canBuild(state, type, x, y)`.
  It is deterministic. It never reads the clock and never calls `Math.random`.
  All randomness comes from the seed through a hash function.
  Every player move is a plain action object, such as
  `{ type: 'build', building: 'hut', x: 2, y: 1 }`, applied with
  `apply(state, action)`, which returns the result or one clear reason. The UI
  changes game state only this way. Moves are then easy to save, test and
  replay, and a later co-op server can run the same rules (section 23).
- **render** draws the state. It keeps its own caches and rebuilds instance
  buffers only when the revealed land or the buildings change.
- **ui** shows resources, sheets, toasts and modals, and calls sim functions
  through `app.ts`.
- **save** turns state into a versioned JSON object and back.

`app.ts` owns the loop. It measures real elapsed time, calls `advance`, saves,
and asks the renderer to draw. Rendering is on demand: draw when the state, the
camera or the lighting changed, not every frame. Lighting updates about twice a
second. When the tab is hidden, stop drawing. On return, advance by the time
that passed.

## 8. World

### Coordinates

The world is a square grid of tiles with integer coordinates `(x, y)`. The
start tile is `(0, 0)`. The world is unbounded in every direction.

### Generation

Terrain is a pure function of the seed and the coordinates.

- Value noise from a 2D integer hash, smoothed with smoothstep.
- Elevation `e = 0.55 n(x/9, y/9) + 0.30 n(x/4, y/4) + 0.15 n(x/2, y/2)`.
- Moisture `m` uses the same formula with a different seed offset.

| Terrain | Rule | Target share |
| --- | --- | --- |
| water | `e < 0.36` | about 20% |
| sand | `0.36 <= e < 0.40` | about 5% |
| rock | `e > 0.66` | about 12% |
| forest | otherwise, `m > 0.55` | about 25% |
| grass | otherwise | about 38% |

Tune the thresholds in `balance.ts` until a sample of 100,000 tiles lands within
5 percentage points of each target. A test enforces this.

### Start position

Search outward from the noise origin for the nearest grass tile that has, within
radius 3, at least 3 forest tiles, 2 water tiles and 1 rock tile, and for each of
forest, water and rock a grass or sand tile next to it, so a woodcutter, a
fishing dock and a quarry can all be built. Radius 3 is also what a new world
reveals, so all of them are in sight from the start.
Store the offset in the state so that this tile becomes `(0, 0)`.

### Revealed land

- A new world reveals all tiles within radius 3 of the start.
- Revealed land is stored as a list of reveal operations `[x, y, radius]`, not
  as a list of tiles. The set of revealed tiles is rebuilt from that list.
- A frontier tile is an unrevealed tile with at least one revealed neighbour in
  the four main directions.

### World name

Built from the seed out of two word lists, for example "Riverbend",
"Mossford", "Heronreach".

## 9. Time

- One game day lasts 8 real minutes.
- A new world starts at 08:00 on day 1.
- Phases by hour: night before 5, dawn before 7.5, morning before 11, midday
  before 14, afternoon before 17, golden hour before 19, dusk before 20.5, then
  night.
- The count of nights passed is tracked for insights.
- Time also advances while the player is away.

## 10. Resources and storage

Four resources: wood, stone, food, supplies.

- Starting amounts: wood 0, stone 0, food 30, supplies 12. The first hut is
  chopped for by hand (section 13). (Wood was 40 in 0.1 and 60 until step 1,
  gather by hand.)
- Each resource has its own storage cap: 150 to start, plus what its storage
  buildings hold (section 11). Food keeps apart: only granaries and smokehouses
  raise it, so a winter stockpile is built on purpose. Storehouses and the tower
  hold wood, stone and supplies.
- Each producer also keeps 2 hours of its own output at its table rate (a
  woodcutter adds 960 to the wood cap), except food. Each storehouse adds 30
  minutes more of every producer's output, and the tower 2 hours a level, on top
  of their own amounts. So storage is how a player sets their time away: a town
  at minute 120 with its stores emptied fills wood in about 2 to 3 hours, about
  2 hours later with 6 more storehouses, and about 2 more with 12 (Review 15).
  The sheet says it: "Holds 200 more wood, stone and supplies, and 30 min more
  of what producers make".
- Production stops at the cap. Nothing is lost when a storehouse is removed, but
  production stays stopped until the amount is under the cap.
- Lifetime totals produced are tracked separately for insights.
- Stock is drawn where it is kept (REWORK R2): log stacks, stone blocks, baskets
  of food and crates of supplies beside storehouses, granaries, smokehouses, the
  tower, and each producer for what it makes. A pile has five sizes, from empty
  to full, by how much of the cap is in store. Buildings on the water keep none.
  The amounts, caps and rates are in the ledger (section 17).

## 11. Buildings

A building occupies one tile. "Nearby" means any of the 8 surrounding tiles.

| Building | Cost | Placed on | Needs nearby | Effect | Worker |
| --- | --- | --- | --- | --- | --- |
| Hut | 15 wood | grass, sand | none | Home for 2 helpers | none |
| Woodcutter | 10 wood | grass, sand | forest | 8 wood a minute | 1 |
| Quarry | 20 wood | grass, sand | rock | 5 stone a minute | 1 |
| Fishing dock | 15 wood | grass, sand | water | 6 food a minute | 1 |
| Farm | 10 wood, 5 stone | grass | none | 5 food a minute | 1 |
| Explorer camp | 20 wood, 20 food | grass, sand | none | 3 supplies a minute | 1 |
| Storehouse | 30 wood, 15 stone | grass, sand | none | Holds 200 more wood, stone and supplies | none |
| Stilt house | 30 wood | water | revealed land | Home for 3 helpers | none |
| Sawmill | 40 wood, 30 stone | grass, sand | forest | 20 wood a minute | 1 |
| Stone house | 50 stone, 20 wood | grass, sand | none | Home for 4 helpers | none |
| Mason's yard | 80 wood, 60 stone | grass, sand | rock | 12 stone a minute | 1 |
| Orchard | 60 wood, 30 stone | grass | forest | 6 food and 3 wood a minute; 50% more in autumn, a quarter in winter | 1 |
| Lantern | 5 wood, 5 stone | grass, sand | none | A light at night | none |
| Smokehouse | 30 wood, 15 stone | grass, sand | water | 4 food a minute, the same in winter; holds 150 more food | 1 |
| Granary | 60 wood, 40 stone | grass, sand | none | Holds 400 more food | none |
| Harbour | 80 wood, 40 stone | water | revealed land | 10 food and 2 supplies a minute, half in winter | 2 |
| Lighthouse | 400 wood, 400 stone, 150 supplies | grass, sand | water | 6 supplies a minute; a landmark | 1 |
| Long hall | 600 wood, 300 stone, 400 food | grass, sand | none | Home for 8 helpers; a landmark | none |
| Stone tower | 700 stone, 300 wood | grass, sand | none | Holds 500 more wood, stone and supplies; a landmark | none |

Stilt house, sawmill, stone house and lantern are locked until their insight is
discovered (section 15). Smokehouse, granary and harbour came after 0.1, in M8,
and are locked the same way. The three landmarks came in M9: great works
unlocks them, and only one of each may stand in a world.

Rules:

- One building per tile. Forest and rock tiles cannot be built on, but they
  can be cleared to grass first (section 11a).
- `canBuild` returns either ok or one clear reason about the place, never the
  cost, such as "A fishing dock needs water beside it" or "A farm goes on
  grass". The UI shows that reason in the normal text colour.
- Plans (REWORK R2): `build` never fails for cost. It places a plan on the cell,
  drawn as the building, faint, rising inside a scaffold of poles as materials
  come in. Stock moves into plans in the order they were placed, each resource
  to the first plan that still needs it, after every move and every step of
  time, in play and while away. A plan whose cost is met becomes the building,
  at the end of the build order; with the stock in store that happens at once,
  so building with enough stock is as before.
- A plan's cost is what the next of its kind would cost, counting the plans of
  its kind ahead of it. A plan holds its cell, and a landmark's plan counts as
  its one, but a plan is no building for any other rule: no helpers, homes,
  storage, output or insights. The forest or rock a plan was placed beside
  cannot be cleared, as for a building.
- Food and wood go into plans a little at a time only while more is made than
  eaten and burned; otherwise only all at once, when the store holds all the
  plan still needs, as paying did before. So a plan never empties the food or
  firewood people live on bit by bit.
- `{ type: 'first', x, y }` moves a plan to the front. `{ type: 'cancel', x,
  y }` drops it and gives back everything delivered, even past the cap.
- The plan's sheet says what it will be, when it would be ready at the current
  rates ("Ready in about 3 minutes", or "Ready once stone comes in. A quarry
  cuts it."), what it has so far as icons ("8/15 wood"), and Do this first and
  Cancel buttons.
- Raising a landmark, clearing rock and exploring still take their cost at
  once. Short of it, the button waits and says when it would be ready, never
  that the player cannot afford it. A raise whose cost is more than the stores
  can hold says "Needs room for 2800 stone" and which discovered buildings hold
  more of it.
- A landmark that already stands gives "Only one can be built" on every tile,
  and its card leaves the build row. Building one is told in a toast, from its
  `news` in the buildings table: "The lighthouse is lit. Its light reaches far
  over the water."
- `{ type: 'raise', x, y }` raises a landmark one level, a use for the late
  surplus. Each level costs twice the last, from its building cost (a tower's
  second level is 1,400 stone and 600 wood), and adds what the first level does
  once more: a level 2 tower holds 1,000 more, a long hall houses 16, a
  lighthouse makes 12 supplies a minute. Each level above the first also makes
  the whole island make more: the tower 10% more stone, the lighthouse 10% more
  supplies, the long hall 5% more of everything (Review 15: a raise that only
  repeated its own effect was worth little late). The sheet says it: "Level 2 ·
  Home for 16 helpers, and 5% more of everything across the island", and under
  the raise button "Each level adds what the first one does, and 5% more of
  everything across the island." A raised landmark stands a little taller. The level is saved as an optional `level` (2 or more; absent means 1),
  so older saves load unchanged. A raise does not count as another building for
  insights, and removing a raised landmark refunds half its building cost only.
  The sheet shows "Level 2 · ...", a "Raise to level 3 · 2800 stone, 1200 wood"
  button, and the reason when it cannot be done.
- Upgrades (the owner, 17 December 2026: "no upgrading nothing"). The same
  `raise` action upgrades any other building in place, twice, except a lantern
  ("A lantern stays as it is"). Each level has its own name (hut, cottage,
  house; woodcutter, logging camp, lumber yard; the table `GROWN` in
  `sim/buildings.ts`), does the table effect once more (homes, output,
  storage) and needs its helpers once more. A landmark's helpers never grow.
  An upgrade costs the building's price times 3 for level 2 and times 9 for
  level 3 (`UPGRADE` in `balance.ts`). Like a raise, it waits for the whole
  price, and the sheet says calmly when it will be there. An upgraded building
  stands 30% taller and 8% wider each level. At level 3 the button is gone and
  "A house is as grown as it gets". Removing one refunds half its building
  cost only. Saves already keep `level`, so nothing changes in the format.
- Costs rise: each building of a kind already standing makes the next one of
  that kind cost 15% more, rounded. The table gives the first one's cost. The
  tenth woodcutter costs 35 wood. This keeps something worth saving for at any
  size, and gives storage a purpose.
- Removing a building refunds half of what the last one of its kind cost,
  rounded down, and lowers the next price again.
- Each build card says its cost as small icons, and what the building is for:
  what it would make a minute on that tile, "Home for 2", "Holds 400 food", or
  "Landmark". Short of stock, it says when it would be ready.
- A building's sheet leads with one plain sentence of what it does and who
  works there: "Cuts wood in the forest beside it. A helper works here." Rates
  and bonuses are under a Details control, closed by default.

## 11b. Materials and bricks (docs/LOOP.md, cycle 1)

- Resources are one list in `sim/state.ts`, `RESOURCES`. A material is added there alone:
  empty stocks, caps and saves come from the list. The four basics (wood, stone, food,
  supplies) are always known. A material is known once the player has some, has ever made
  some, or has a building that makes it.
- The resource bar shows the basics, then each known material. On a phone the
  bar is a grid five cells wide, so materials make a second row. On a screen 720 px or wider
  every cell sits in one row.
- Bricks are the first material. The kiln (40 wood, 20 stone, one helper, on grass or sand
  with water beside it) makes 4 bricks a minute. It upgrades to a double kiln and a
  brickworks. The brick house (40 bricks, 20 wood) is home for 5, and upgrades to a brick
  terrace and a townhouse. Both are drawn in red brick; the house has a slate roof, a lit
  window at night, and the kiln's fire mouth glows.
- Both are learned three ways: Clay when 3 fishing docks stand, Kilns when a mason's yard
  stands, or the study Pottery (60 knowledge). Bricks keep their base cap and the kiln's
  own store; storehouses do not hold them.
- Save version 7 adds bricks to the stores and to what was made, both 0.

## 11a. Clearing land

The player can clear a forest or rock tile to grass, to make room for building,
for example to grow a town into the woods or level a rock outcrop.

| Clearing | Costs | Gives |
| --- | --- | --- |
| Forest | nothing | 10 wood |
| Rock | 30 wood | 20 stone |

- Only explored forest and rock can be cleared. The tile becomes grass for good;
  there is no undo.
- What clearing gives stops at the cap, as gathering does, and counts as made
  for insights.
- An unsearched find must be searched first: "Search here first".
- A building keeps the last tile it was placed beside: clearing the only forest
  next to a woodcutter gives "The woodcutter next to it needs this forest".
- Cleared tiles are saved as a list of "x,y" keys. Finds stay where the world
  first put them; clearing never moves or makes one.

## 12. Helpers and jobs

- Total helpers is the sum of homes.
- Each building that needs a worker takes one helper, in the order the
  buildings were built.
- A building without a helper is idle. It produces nothing and is marked idle in
  the scene and in its sheet with the text "Needs a helper". The sheet adds "or
  rest another building" when another building has a helper to free.
- The player can rest any building that needs workers, and send it back to work.
  A resting building takes no helpers and makes nothing, so its helpers go to
  the next building in line; outside winter they eat nothing. Resting is chosen,
  so it is not idle: no marker, not counted as idle in the top bar or the away
  report. It keeps its place in the build order when it goes back to work.
- Helpers have no names or needs in 0.1.
- A building that needs a terrain nearby works faster with more of it around:
  25% more for each explored tile of it beyond the first, at most 75% (four
  tiles). A woodcutter in a clearing makes 8 wood a minute; one with forest on
  four sides makes 14. Buildings that need only land, or nothing, are not
  affected. Clearing a tile lowers what the buildings beside it make.
- A tile is shared (Review 16): beside several buildings that need its
  terrain, of any kind, it counts 1/n for each. Two woodcutters on the same
  four forests count three each, so spreading producers out pays and packing
  them together does not. Only the bonus is shared; no building ever makes less
  than its base. The build card counts the new building as if it stood there.
  A building's sheet says "12.5% more for the rock it shares", or "nothing more
  for the forest it shares" when sharing leaves no bonus. A build card also
  says what the buildings beside it would lose: "16 wood a minute here, 3.5
  wood less from those beside it", so the player sees the net gain. Added because Review
  16 found producers packed side by side all counted the same tiles; the
  scripted player, which does not spread out, makes 6 to 10% less over 4
  hours, with 7 to 9 buildings sharing.
- Each build card says what the building would make a minute on that tile,
  before season and hunger: "12 wood a minute here". A building's sheet says
  its bonus apart from the season's.
- Helpers go about their day (REWORK R4, drawing only; section 18a).

### 12a. Wishes, callings and walking together (22 December 2026)

- Everyone in a home has a name and one wish, from the seed: to touch something old, to see far
  from a height, to meet another people, to go below, or to spend a night under the stars.
  Housemates wish for different things. The home's sheet and the person's card say it.
- Within 6 cells of their home the explorer can ask one person along. They walk behind, are one
  less hand at work, and eat as a worker does. Someone restless or unhappy will not come.
- The title card says which way to try. The wish comes true at any place that answers it, at
  least 10 cells from their home. That is kept with the place and the day, and lifts the
  standing of their home by 0.2.
- From then on they have a calling, which works only while they walk along. A reader of old
  marks tells the way to the nearest thing for a recipe. A pathfinder opens land 10 cells
  around instead of 6. An envoy wins twice the goodwill from a trade. A delver tells the way to
  a cave's old working. A firekeeper keeps the cold off.
- No calling makes a rate faster. Whom to bring is the choice.
- A calling is never lost: when a home is pulled down it moves to a free place in another home,
  or waits where the home stood.

## 13. Gathering, production and time away

Gathering by hand (step 1 and run 5, docs/DECISIONS.md): the explorer gathers
what is within reach (`VIEW.reach`), so the player can never get stuck. Fishing
and picking go into the town's stores at once. Trees, rocks and veins are cut:

- Pressing the button (or E) strikes a blow, and holding it strikes on. A cell
  holds three pieces (`CUT`); a tree takes 5 blows by hand and 3 with an axe.
- A piece that comes down leaves its bits on the ground, and walking over them
  picks them up. What a full store refuses stays where it lies.
- The table gives what one piece gives. The cell is spent once all are down.

| Cell | Verb | Gives | Grows back after |
| --- | --- | --- | --- |
| forest | Chop | 3 wood | 180 s |
| rock | Break | 2 stone | 300 s |
| water | Fish | 2 food | 60 s |
| grass | Pick | 1 food | 90 s |

- The one button at the lower right (and E) names the nearest thing, in this
  order: Look closer at a find in reach; the verb and what comes in for the
  nearest cell in reach ("Chop for wood"), cells on screen first; Look closer at
  a building or plan in reach; picking grass. A building set down beside trees
  never takes the place of chopping them. No number is on the button; a pop
  says what came in. E acts once a press, never while a sheet or dialog is open.
- A store filled by hand is said once in a toast ("Wood storage is full. A
  storehouse holds more."); when the only cells in reach wait on a full store,
  the button says so and opens that cell's sheet.
- The big button is the real next step: in a met town it says Visit (name); beside
  a vehicle not ridden, Ride the (vehicle). The nearest cell's verb then moves to
  the small buttons above it. While riding, only fishing is offered by hand, and a
  full store is never the button.
- The title card carries a compass whose N turns with the view, so a hint's "west"
  can be found on screen. On a wide screen the card sits under the resource bar.
- A trade, a recipe learned from a town and a vehicle made each get a toast in words;
  the town panel keeps a learned line, and lists trade and teaching before its people.
- A cell a building or plan stands on cannot be cleared.
- Crossing water by hand (run 5, `sim/cross.ts`). Water stops a walker, and there
  are three ways over it that need no recipe found:
  - A tree falls away from whoever cuts it. One at the water's edge that reaches
    dry ground on the far side, over at most 3 cells, lies there as a bridge and
    leaves no wood. The button then says "Fell it over the water". A tree that
    would not reach gives its wood as any other.
  - 4 stone fill the shallow cell ahead, from "Drop stones to step on".
  - A raft (12 wood, by hand, at the edge of the shallows) floats at 0.8x walking.
  Trunks and stones stay for good and carry a walker, not wheels. Boats pass.
- A gathered cell is spent until it grows back: a stump for a tree, a low stone
  for a rock. The state keeps at most 64 spent cells, forgetting what has grown
  back.
- A full store is not gathered; asked anyway, it says "Wood storage is full".
- Hand gathering starts the town; a sawmill makes more wood a minute than every
  tree in reach can give, so buildings carry the economy later.

### 13f. The bag, the camp, the blanket and the furnace (run 5, docs/DECISIONS.md)

- The explorer carries six places (`BAG`), each a stack of 10 of one thing, and
  four more with a handcart. What is gathered goes into the bag; within 4 cells of a
  camp it goes on the pile there first. What fits nowhere stays on the ground.
- A camp is home, a store building, a workshop, a garage or a shipyard. Only there
  can the stores be used. Making and stepping stones take from the bag first. Plans
  and buildings take from the stores, as before. A meal comes from the bag if it can.
- The bar shows the stores at camp ("Camp") and what is carried elsewhere ("On you").
- The pack's Carry tab is the blanket: what is carried, the pile if at camp, and a middle. Things
  dragged onto each other, or tapped, go into the middle, which shows every known recipe
  made of exactly those kinds, the ones that can be made now first, and says if something
  more would make another. A drag between bag and pile moves a stack. "Put it all
  down" does what it says.
- "Work the furnace", beside one: each press of the bellows raises the heat, which falls
  on its own. Held in the gold for 3 seconds, 2 ore and 1 wood become 1 metal
  (`SMELT`). Outside it nothing melts and nothing is lost. It needs no store near.

### 13b. Crafting and recipes (step 2, docs/DECISIONS.md)

Recipes are a data table (`src/sim/recipes.ts`, materials in `RECIPE_NUMBERS`).
Each has parts, materials from the town's stores, and a place (docs/PLANET.md
section 6):

| Recipe | Makes | Takes | Place | Known |
| --- | --- | --- | --- | --- |
| Stone axe | tool: chops give 2x wood | 4 wood, 3 stone | by hand | start |
| Workbench | building | 20 wood, 6 stone | by hand | start |
| Campfire | building | 8 wood, 6 stone | by hand | start |
| Pickaxe | tool: breaks give 2x stone | 6 wood, 6 stone | workbench | start |
| Fishing rod | tool: fishing gives 2x food | 8 wood, a bone hook | workbench | found |
| Sickle | tool: picking gives 2x food | 4 wood, 6 stone, a whetstone | workbench | found |
| Handcart | tool: every gather 1.5x | 40 wood, 10 stone, a cracked gear, a wooden axle | workbench | found |
| Workshop | building | 30 wood, 12 stone | by hand | start |
| Bike | ridden: 3x walking on land | 12 wood, a bike frame, a pair of wheels, a chain | workshop | start |
| Cottage | helpers raise their huts to cottages | a carved lintel | workbench | start |
| House | helpers raise their cottages to houses | a pane of glass, an iron hinge | workbench | found |
| Logging camp | helpers raise their woodcutters | a saw blade | workbench | start |
| Road | building, laid flat: vehicles 1.5x on it | 2 stone | by hand | start |
| Garage | building | 40 wood, 20 stone, 8 metal | by hand | start |
| Car | ridden: 4x walking on land | 10 wood, 20 metal, an engine, a steering wheel | garage | start |
| Van | ridden: 3x walking, carries 120 | 30 wood, 25 metal, a gearbox, a cargo bed | garage | found |
| Shipyard | building, beside water | 40 wood, 12 stone | by hand | start |
| Raft | floats: 0.8x walking, shallow water only | 12 wood | by hand, at the water | start |
| Boat | rowed: 2x walking, shallow water only | 24 wood, hull planks, a pair of oars, a rudder | shipyard | start |
| Ship | sailed: 4x walking, any water | 80 wood, 20 metal, a ship's keel, a sail, a compass | shipyard on the open sea | start |
| Bow saw | tool: 2x wood again | 10 wood, 4 metal, a strip of spring steel | workbench | found, across the sea |

- The explorer carries a pack of tools and parts (`state.pack`) and knows the
  recipes found (`state.recipes`). Materials stay in the stores.
- Levels (P2, docs/PLANET.md section 6). Recipes with parts have a level: the
  fishing rod, sickle, handcart, bike and cottage level 1, the house and logging
  camp level 2. Every part, and every found recipe, lies at one find chosen from
  the seed (`stash`): level 1 within `LEVELS[1]` (5 to 28 cells) of home, level 2
  within `LEVELS[2]` (40 to 120 cells), only at finds reached on foot from home,
  at a kind it prefers when one is free in its band. Searching that find gives it;
  other finds give only their stores. A toast gives its name and sentence: "A
  cracked gear: brass teeth, worn but true.", at once, ahead of any toast
  waiting. Places first seen on the way stand aside: one not yet shown gives
  way to newer ones, and a toast with more behind it shows for 3 seconds, not 6. A test checks over 40 seeds that
  every level 1 and 2 recipe can be completed.
- Hints: for a missing part the book names the kind of place and the way from
  where the explorer stands, never the cell: "A bike frame, at old ruins, a
  short walk to the east".
- Improvements (docs/PLANET.md section 10): made once, from their parts. Then
  each helper whose building is below that level starts a work of their own
  (`state.works`) to raise it one level, for what raising costs, at a pace from
  the seed and the cell (`PACES`: eager the same day, steady a day later, slow
  three days later). Works fill only from what no plan of the player's still
  waits for. The tile sheet says who is rebuilding what, and "Leave it as it is"
  calls the work off for good, giving back what it held. A work whose building
  is gone or raised by the player is dropped and gives back what it held.
- The bike (P3a, docs/PLANET.md section 7). Made at a workshop, it stands where
  the explorer is (`state.vehicles`). The Ride button ("Ride the bike", naming the
  nearest vehicle, which it takes), shown with the bike within
  `VEHICLES.bike.reach` cells, gets on; Get off leaves it where the explorer
  stands, and it stays there for good. Ridden, a walk goes `VEHICLES.bike.pace`
  (3) times as far; water, ice and rock (the mountains) stop it, and along them
  it slides as a walker does along a shore. Drawn low-poly under the explorer,
  its wheels turning with the ground, in the animals' mesh so it costs no draw
  call. A rider woken at home after a worn-out night comes home on it. A test
  rides to a level 2 part on seeds 1 to 3 in a third of the time on foot.
- Car, van, roads and deliveries (P3b). The car and the van are level 2 recipes
  made at a garage with metal from the furnace; ridden like the bike, at
  `VEHICLES.car.pace` (4) and `VEHICLES.van.pace` (3) times walking, rock
  stopping both. A road is a crafted building on grass or sand, laid from the
  book or with Lay road, which shows while on a vehicle and lays it on the cell
  underfoot; only the player lays roads. On a road every vehicle goes
  `ROADS.pace` (1.5) times faster. Roads are drawn into the ground's colour,
  joined to the roads beside them, at no draw call. Taking one up gives back half
  of its recipe (every crafted building's refund is half its recipe, however many
  stand).
- The shipyard and the boat (run 1, the seas). Sea whose continent noise lies
  within `PLANET.shallow` (0.008) under the sea level is shallow (`shallowAt`),
  and so is every lake and river; past it the sea is deep, drawn darker over a
  deeper bed, the shallows paler. The shipyard is crafted beside water. The boat
  is a level 2 recipe from hull planks, oars and a rudder (at driftwood and
  coves), made at a shipyard and moored on the shallow cell beside it nearest the
  explorer. Ride steps into it; it moves at `VEHICLES.boat.pace` (2) times
  walking and only over shallow water, stopping where the sea turns deep. A step
  onto land sets the rider down on that cell and leaves the boat moored where it
  floated; Get off shows only with land within reach. A worn-out night leaves the
  boat afloat. Its parts were added last to the tables, so every earlier part
  and recipe lies where it did. Save version 12 gives a boat part at a find a
  save already searched.
- Wrecks and reefs (run 1, the seas): find kinds that lie only on shallow water
  with water on all eight sides, past `FIND_MIN_DISTANCE`, on `SEA_FIND_CHANCE`
  (3%) of such cells from their own salt. No water cell held a find before, so
  every land find stays. Each has a name and a sentence. A find on water is
  searched only from a boat within its reach (1.5 cells); on foot its sheet says
  "Row out to it in a boat". Level 3 (`LEVELS[3]`, 20 to 160 cells) lies at
  wrecks and reefs in `onBoat`: the shallows of the nearest water beside land
  reached on foot that hold enough of them, one water only, as a boat is not
  carried between waters. The ship (keel, sail, compass, at a shipyard) is known
  from the start and placed last, so levels 1 and 2 lie where they did; it
  cannot be sailed yet. Hints say "at a wreck, far out to the south-west". The
  neighbouring town never sells level 3. Searching a find says, in a toast, the
  place's name and what it held. Wrecks and reefs share the sights' mesh, so they
  cost no draw call.
- The ship and the lands across the sea (run 1, the seas): the ship sails any
  water at four times walking pace, with the boat's shore rules, and is made at
  a shipyard beside the open sea: sea joined, by water within `SEA.near` (32)
  cells, to a sea whose shores reach a land besides home's. `sim/sea.ts` reads
  the planet by chunks (continent noise at each chunk's middle, as the globe),
  labels the landmasses and the seas, and caches them by seed. `nearestUnseen`
  searches the sea chunk by chunk from the explorer to the nearest landmass not
  home's and not landed on, and points along that route as far as open water
  shows, rounding capes cell by cell. While afloat the title card says "Land
  lies to the east" and the sign, by the hour where the explorer is: clouds
  standing over land by day, terns flying home at dusk and out at dawn, the
  swell rolling back from land at night. The ship's recipe has a How it works
  card on these Polynesian ways of finding land. The first step ashore on a
  landmass not home's is a landfall (`state.landfalls`, save version 13): a
  toast with the land's name and sentence, an entry in the journal with the
  day, and a white dot on the globe. Islands smaller than a chunk are no
  landmass and make no landfall.
- A plan farther than `DELIVERY.far` (30) cells from home and every store
  building is far: the stores do not fill it, and its sheet says it fills by van,
  or, with no van made yet, that it waits for one. A build card on far land says
  so before it is placed.
  With the van ridden or within reach near the stores, Load the van takes what
  the far plans still need, in plan order, up to `VEHICLES.van.carries` (120),
  into `state.cargo`. Beside a far plan, Unload gives it what it needs; the rest
  stays in the van, and at the stores with nothing to load Unload puts it back.
  Once a van is made, a far plan with a road from within `DELIVERY.near` (3)
  cells of the stores to within `DELIVERY.near` of it, each road cell within
  `DELIVERY.step` (1.5) of the next, fills from the stores like a near plan: the
  van is sent along the road. Nothing in the van is lost.
- The first neighbouring town (P3c, docs/PLANET.md sections 10 and 13). The
  seed places it on grass `NEIGHBOUR.from` to `NEIGHBOUR.to` (45 to 70) cells
  from home, reached over land a bike crosses, with no find within
  `NEIGHBOUR.radius` (4). Its name and sentence come from the seed. Walking or
  riding within `NEIGHBOUR.meet` (6) cells meets it (`state.neighbour.met`), told
  in a toast with its name and sentence; the world panel says which way it lies
  before and after. Its hall and homes are round under plum cone roofs, drawn in
  one merged mesh with its people by their doors and its doors lit at night.
  Nobody but it builds within its radius, and its hearths warm a guest at night.
  Its hall and homes never stand on a cell the player's buildings cover or plans
  hold (saves from before it could build there): they take the next open cells.
  They stop walking and riding at `NEIGHBOUR.walls`, as the player's walls do,
  and anyone already inside may walk out.
- The player's level is 1, and 2 once the bike is made (`NEIGHBOUR.opens`);
  `state.reached` keeps when. The town's level is 1, plus a lead of 0 or 1 from
  the seed, plus each player level reached at least its lag (1 to 3 days, from
  the seed) ago. It has `NEIGHBOUR.homes[level]` homes, and the news says when it
  grows. `NEIGHBOUR.folk` (4) of its people have cards in its panel: a name,
  their work and a sentence.
- Within `NEIGHBOUR.near` (6) cells, Visit opens its panel. It offers up to
  `NEIGHBOUR.holds` (3) parts and found recipes of its level or below that the
  player lacks, each for `NEIGHBOUR.price[level]` from the stores:
  `{ type: 'trade', loot }`. Each fair trade raises its standing
  (`state.neighbour.standing`, 0 to 1, starting friendly at 0.5) by 0.1. From
  0.7 (warm) it teaches its one found recipe, free and once:
  `{ type: 'learn' }`. The panel says how they see the player and why. Each part
  offered says which recipes it goes into. The offers are fixed as the panel
  opens: one traded says "Traded" in its place, so no button slides under the
  finger.
- The second people, across the sea (run 1, cycle 4). Every town is a row of
  `TOWNS` (balance.ts): its placement, lead, lags, prices by level, the standing
  from which it teaches, its look lines, its people's work and a temper line;
  every town function takes its index (0 the first). Town 1 stands on the land
  across the sea nearest home (chunk steps through home's land and the sea): on
  grass, or sand on a land with no grass that fits, within `TOWNS[1].coast` (10)
  steps on foot of water joined to the open sea, with room for every home and no
  find within its radius. It leads the player by 3 levels, so it has all its
  homes. Its homes are square and white under flat roofs, round a market of four
  stalls under red and blue awnings, in the same merged town mesh. It trades
  level 3 and 4 things only, at its own higher prices, and teaches from 0.6
  standing (after one fair trade); `state.towns[0]` keeps its met, standing,
  trades and taught (save version 14; older saves have it unmet and friendly).
  Trade and learn name it: `{ type: 'trade', loot, town: 1 }`, `{ type: 'learn',
  town: 1 }`. Meeting it is told in a toast and kept in the journal; the world
  panel tells of it, before it is met, as a market people across the sea.
- Each town's own ground (run 2, cycle 1): within `NEIGHBOUR.ground` (9) cells
  of its hall, named for its trees, "the Beech Wood of Elderwick" (`groundName`).
  A ring of up to `NEIGHBOUR.stones` (16) small grey boundary stones stands just
  outside it, on land, merged into the town mesh. Gathering, clearing or
  searching a find inside it is allowed, but lowers that town's standing by
  `NEIGHBOUR.standing.wrong` (0.05, never below 0) and keeps the cause with its
  day: "You felled trees in the Beech Wood.", "You searched the Heron Walls in
  the Beech Wood.". A fair trade keeps "A fair trade.". Each town keeps its last
  `NEIGHBOUR.acts` (24 since run 2, cycle 2) causes in `acts` (save version 15; older saves have none).
  The tile sheet says "This is the Beech Wood of Elderwick. They will not like it
  felled." before anything is done; a wrong is said in a toast with the town's
  word for the player: "They are still friendly with you." while the word holds,
  "Now they are wary with you." when it changes. How a town sees the player and why is its newest
  cause, or "Every people starts out friendly."; the world panel's Standing
  section lists each met town's word and its last three causes, each with its day.
- Trouble and amends (run 2, cycle 2): `troubleOf` is derived from standing:
  below `NEIGHBOUR.standing.wary` (0.2) the town complains, below `cold` (0.1)
  its market is closed. Each step is said once as it is reached, kept as an act
  with no delta ("Elderwick complains: you felled trees in the Beech Wood.",
  "Elderwick's market is closed to you: you felled trees in the Beech Wood."),
  toasted, shown on the town's journal line and listed in the away report;
  `told` (save version 16, older saves 0) holds the step last said, and a step
  back down is noted silently. Under a complaint its prices are multiplied by
  `NEIGHBOUR.complaintPrice` (1.5, rounded up) and the town sheet says so. Closed,
  trade and teaching are refused with that line's reason, and the sheet names the
  way back. While there is trouble the sheet's Make amends section shows the
  gift the town names (`TOWNS[t].gift`) priced at `NEIGHBOUR.amends` (200 wood
  and 100 food) per point of standing lost to wrongs since the last amends,
  rounded up, with what is still to get in whole units ("Still to get: 30 more wood"). The `amends` action, at the town, takes
  it, lifts standing to at least `friendly` and keeps "Amends made.".
- Each person's standing (run 2, cycle 3): `people` (save version 17, older saves
  `{}`) keeps a standing 0 to 1 with its causes, by the cell "x,y" of the building
  a helper lives or works in, made when first moved at `PEOPLE.standing.start`
  (0.5), clamped and capped at `NEIGHBOUR.acts` causes by the same `remember` the
  towns use. "Do this first" on a helper's own work (the tile sheet's work note;
  it moves that work to the front of the works) adds `first` (0.05), "You put
  their work first."; raising their building adds `raise` (0.15), "You raised
  their home to a cottage." ("workplace" for a building nobody lives in);
  stopping their own work takes `cancel` (0.15), "You stopped the work on their
  home."; pulling it down takes `remove` (0.3), "You pulled down their home.". A
  pulled-down home's standing moves to the first home in build order with none
  kept yet, or stays on its cell if none is free. A person's standing is the
  lowest kept for their home and their work; its word is warm from `warm` (0.6),
  content from `content` (0.4), restless from `restless` (0.2), else unhappy.
  Their card says "Mira is restless with you: you stopped the work on their
  home." and, restless or unhappy, "Upgrading their home or workplace wins them
  back."; restless or unhappy people stand about by their door by day instead of
  going to work (drawing only: what they make is unchanged). A toast says each
  change of word with its cause; the world panel's Standing section lists people
  moved, lowest first, with the newest cause and its day; the ledger counts
  "People: 3 content, 2 restless, 0 unhappy.". Only the player's acts move it:
  nothing changes while away.
- The watchtower (run 2, cycle 4): a recipe known from the start, `level: 1`, set
  down by hand like a shipyard, costing 30 wood and 6 stone and two level 1 parts
  placed by the seed last in the table: a lookout platform (ruins, cairns) and a
  long ladder (ruins, driftwood). Its sheet has "Post a guard" / "Call the guard
  down" (the `guard` action) under "A guard makes nothing: one less hand at
  work."; `guards` (save version 18, older saves `[]`) holds the towers' cells
  "x,y". Each guard is one hand fewer in `staffed` and counts as used in
  `helpers`; posting needs a home with someone in it, and maps every chunk within
  `WATCH.sight` (44) cells of the tower. Pulling the tower down calls its guard
  down. Drawn as a tall timber tower, merged with the few-standing kinds, with a
  helper standing on the platform while guarded.
- Pilfering, the one hostile act (run 2, cycle 4): only a town whose market is
  closed to the player, only once `WATCH.home` (a game day) has passed since
  `homeSince` (the game time of the last step as long as an away report; save 18
  sets it to the save's time), only at night by the home clock, at most once a
  night, only on a night whose seeded roll (seed, night, town) falls under
  `WATCH.chance` (0.6), and never while any guard is posted. It takes
  `WATCH.share` (a tenth, rounded down, at least 1) of one store chosen by the
  seed, never parts, vehicles or buildings, and keeps it in `pilfers` (the last
  `WATCH.kept`, 12): "At night people from Hazelwick took 12 wood. They have not
  forgiven you: you felled trees in the Alder Wood.". A toast and the journal say
  it. Amends end it, as the market opens. Nothing is taken while away, so the
  away report never has one.
- Caves (run 3, cycle 1): every cave sight with walkable ground beside it whose
  seeded roll falls under `CAVES.mouth` (1: all of them) is a cave mouth, drawn
  as a dark arch in its mound of rock; its sentence is one of "A cave mouth: cold
  air breathes out of a crack in the hill." or "A dark opening in the rock. Cold
  air breathes out of it. It goes deeper.". Every seed has one a bike reaches in
  the level 2 band. `openAt(land, depth, x, y)` says from the seed alone whether
  a cave cell is open: within `CAVES.core` (2.5) of a mouth always, and out to
  `CAVES.window` (10) where value noise of `CAVES.scale` cells, less `CAVES.fade`
  toward the rim, is over `CAVES.threshold`; at least `CAVES.minOpen` (20) joined
  cells round each mouth. Nothing of a cave is stored but `me.depth` (save
  version 19; absent on the surface). `go-in`, within `CAVES.reach` (1.6) of a
  mouth on the surface, sets the explorer on the mouth's cell at depth 1, and a
  vehicle ridden is left where it stood; `go-out`, within reach of a mouth below,
  sets them on its cell on the surface. Below, walking keeps to open cells and
  explores nothing above; gathering, searching, clearing, riding, hauling and
  crafting something set down say "Go out first". A worn-out night still wakes
  them at dawn by the fire or at home, up on the surface. The big button says
  "Go in" or "Go out", before a vehicle; the title card says "The Heron Cave:
  below the hill, depth 1". The cave is drawn instead of the surface: overlapping
  round floor stones on a dark bed, low round rock lumps on closed cells, a warm
  lantern on the explorer that is gone in a few cells, and daylight at the mouth.
- What lies only below (run 3, cycle 2): every solid cave cell is a seam by the
  seed, by `CAVES.seams` (copper 0.06, iron 0.05, tin 0.05), drawn as its wall lump
  in the ore's colour; each has a name and a sentence. With the pickaxe the big
  button says "Mine for ore" or "Mine for tin" on the seam ahead: copper and iron
  give ore, tin gives tin, a new resource found only below (save version 20). A
  mined seam is spent as a surface vein is, kept as "depth:x,y". Every cave (one a
  mouth, by the seed) has a sight on its floor at least `CAVES.sightFrom` from the
  mouth, one of the Drip Hall, the Organ Pipes and the Frost Throat, each with a
  sentence, drawn as a cluster of pale stone icicles; coming within `CAVES.sees`
  notes it in the journal once, with a toast. Every cave has an old working: a
  sealed cell 1 to 3 solid cells from its open floor (`CAVES.workingFrom` to
  `workingTo` steps), within `CAVES.workingWithin` of its mouth, drawn with timber
  props over a patch of floor. `dig` (x, y): with the pickaxe, below, on a solid
  cell beside open or dug floor, within reach; it opens for good (`dug`, as
  "depth:x,y", save version 20). The button says "Dig here" on the cell ahead,
  "Digging" for `CAVES.digTime` (1.2 s) and then it opens. Once a working has open
  floor beside it, the button says "Look closer": searching it gives
  `CAVES.workingGives` and what it holds, said "The old working held ...".
- The safety lamp (level 4, found below): wire gauze and an oil font, made at a
  workbench; it is carried for a level deeper (next cycle). Its parts lie only in
  the old workings of caves whose mouths are walked to in the level 4 band
  (`LEVELS[4]`, 40 to 120 cells: where the bike goes), one each, and are never
  sold; the recipe is learned with the first part found. The book's hint for its
  parts: "in an old working, under a hill". The bow saw's level 4 things stay in
  the market across the sea.
- The mine (run 3, cycle 3; a producer, the first since the drill; known from
  the start, no parts; 30 wood, 10 stone, 6 metal, by hand): set down from the
  book only below, on a seam cell in reach that no mine stands on (`onSeam`;
  `Placed.depth`, absent on the surface, save version 21). Up on the surface no
  crafted thing is set down from below. A mine is a machine: it burns 1 wood a
  minute for props and digs 2 a minute of its seam's ore (copper, iron) or tin.
  It is linked when open or dug floor joins it to a cave mouth (any it reaches)
  and that mouth lies within `MACHINES.reach` of home, a store or a linked belt.
  Its sheet says "Working · 2 tin a minute up the mouth to the stores, using 1
  wood", or why not: "Solid rock lies between it and the cave mouth: dig a way
  through." or "The mouth is too far from your stores: set a store or a belt near
  it." It runs while away in the machines' 30-second steps; the away report says
  "The mine in the Willow Cave sent up 40 tin." (its share of what linked
  machines made, by the mouth it sends up through). A timber headframe stands
  over that mouth on the surface, in the sights' merged mesh; the mine is drawn
  in the cave as props, a windlass and a cart, in the cave's merged mesh. Below,
  the button says Look closer at a mine in reach, and its seam is not mined by
  hand.
- The level below (run 3, cycle 4): each depth 1 cave has one way down
  (`downAt`), a floor cell `CAVES.downFrom` to `CAVES.downTo` from its mouth that
  is no mouth and not the sight, drawn as a dark hole with a timber collar and a
  ladder. There the big button says Go down. Without the safety lamp the
  explorer stays, the toast says "The lantern flame leaps tall and blue:
  firedamp, a gas that burns. You turn back." every time, the journal notes
  Firedamp once, and the sheet "A way down" lists the lamp's parts, each "you
  carry it" or its hint. With the lamp (made at a workbench from wire gauze and
  an oil font; it counts, as it reaches somewhere new) Go down moves the
  explorer to depth 2 on the same cell, and Go up there brings them back. Depth
  2 is `openAt` with its own salt, always open within `CAVES.core` of each way
  down; its cave is the floor joined to the way down. Its sight is the Crystal
  Hall ("White beams of gypsum longer than a man, grown in hot water over half
  a million years."), drawn as pale prisms; its seams are `CAVES.richer` times
  as common. A mine at depth 2 links up through the way down and on through the
  mouth. Drawn in the same cave view with cooler walls and the lamp's whiter
  light, no daylight, and no added draw calls. No save change: depths 1 and up
  were already allowed.
- Caves, end-of-run fix (run 3): a cave mouth is never cleared to grass
  ("A cave opens here"); its sheet offers Go in when in reach, or says to walk up
  to it, and names the mine whose headframe stands over it. Below, a tapped cell
  opens a sheet with a name and a sentence and its one move: the way out (Go out),
  a sight, an old working (Look closer), a seam (Mine for tin or ore), cave floor,
  or rock (Dig here). Caves are lit wider: a lantern of 7 cells, a warmer ambient,
  lighter walls, no fog, and the night's edge at half. A quick touch on the thumb
  stick's side is a tap.
- The bow saw (level 4, found): a strip of spring steel in a sprung frame, made
  at a workbench; every tree felled gives twice the wood again. Its recipe and
  its spring steel lie at no find: only the people across the sea hold them, and
  the book's hint says "in a market across the sea".
- `{ type: 'craft', recipe, x?, y? }` makes a tool, using up its parts, or sets
  a crafted building down on open ground within reach. A workbench is "close by"
  within 2.5 cells. The build menu never offers a crafted building and `build`
  refuses it.
- The recipe book (the Recipes button, lower right) lists every known recipe,
  what can be made now first, then the vehicles still to make:
  what it takes, and what is still to get as a list ("4 more wood", "A bone
  hook, at a stone cairn, far to the west", "A workbench close by"); with nothing missing,
  Make or Set down. Never a message that the player cannot afford it.

### 13c. The night (step 3, docs/DECISIONS.md)

- The explorer has `body`: warmth and fullness, each 0 to 1, shown on the title
  card as a word and a thin bar each (Warm, Cool, Cold, Frozen through; Fed,
  Peckish, Hungry, Faint with hunger). No numbers in the resource bar.
- `live(state, seconds)` (sim/night.ts) runs after `advance` on each tick of
  play. By the explorer's local hour (the hour where they stand, as the sky is
  drawn), dusk and night are cold: warmth falls away from warmth and empties in
  under a night. By day it slowly comes back. Within `NIGHT.warmBy` of a
  campfire, a home, the camp, the long hall, a lantern or the kiln it rises at
  any hour.
- Fullness empties in about two game days. Near warmth the explorer eats a meal
  (4 food for 0.4) from the town's food when below 0.6. `{ type: 'eat' }` eats a
  meal anywhere; the Eat button shows only when it can.
- With warmth or fullness at 0 the explorer is worn out: not hurt, nothing lost,
  they walk at half pace. At the next local dawn a worn-out explorer wakes by
  the nearest campfire, or at home, at half warmth and fullness, and a toast
  says so. Nothing attacks.
- A gap of a minute or more (time away, as the away report counts it) is rest
  at home: nothing drains and the explorer comes back whole where they stood.
- At night the land is moonlit, not black (land, shore and white walls still read
  on a phone), a soft vignette closes in around the explorer,
  and the warm pools of fires and lit windows are drawn as wide as the warmth
  they give, from the one pool mesh.

### 13d. Machines that automate (step 4, docs/DECISIONS.md)

- Ore and metal are resources. Ore shows in the bar once some is mined; metal
  once a furnace stands.
- Copper and iron veins lie on rock from the seed alone (`ORE` in balance.ts,
  sim/ore.ts), each with a name and a sentence, drawn as a stained boulder.
  With a pickaxe the one button says Mine on a vein and gives ore; without one
  a vein is rock and gives stone.
- Three recipes known from the start, set down from the book: a furnace (20
  stone, 10 wood), a drill (20 wood, 10 stone, 6 metal; on a vein only) and a
  belt (3 wood, 1 metal). A machine's `machine` entry in `BUILDING_NUMBERS`
  says what it uses and makes a minute: the drill burns 1 wood for 4 ore, the
  furnace 2 wood and 2 ore for 1 metal. Each adds a hopper to its output's cap.
- Machines take no helpers. One works only while linked: within 3 cells of
  home or a store building, or of a belt that is; belts link within 1.5 cells.
  It takes what it uses from the stores and puts what it makes in, as far as
  stores, fuel and inputs go, a share when short. `runMachines` runs in
  `advance`, in steps of at most 30 seconds while a machine stands, so time
  away runs them within store capacity. The away report says what they made.
- A machine's sheet says whether it works or what it waits for. The drill's bit
  turns, the furnace smokes and glows at night and warms 1.5 cells.

### 13e. Buildings you walk into (step 5, docs/DECISIONS.md)

- Walled buildings (`ROOMS.walled` in balance.ts, sim/rooms.ts): the hut and its
  upgrades, the stone house, the brick house and the long hall. Each is a room
  0.76 cells square with a door 0.2 wide in the middle of its front wall. It
  faces one of four ways from the seed and its cell, square to the cells.
- A cottage (a hut at level 2), a stone or brick house and the long hall take the
  next cell along their length when it is free ground they may stand on, with no
  building, plan or find; the room is then a cell longer. This is kept as
  `wide: true` on the building and never undone. A building keeps its own cell.
  A covered cell cannot be built on, planned or gathered.
- Walking into or out of a room is stopped by its walls except through the door;
  along a wall the walker slides. Helpers, homes, storage and rates are the same
  for one cell or two.
- Drawn at the explorer's scale. Closed, a room shows walls, a door and a roof.
  The room the explorer stands in is drawn open: no roof, walls cut low, and its
  beds, table, hearth or benches, with the helpers who are home. All rooms are
  one merged mesh, so they cost one draw.

Production:

- `rates(state)` returns the per-minute rate for each resource from all working
  buildings.
- `advance(state, seconds)` adds `rate / 60 * seconds`, clamps to the cap,
  advances the clock, counts nights, and checks insights.
- With the Irrigation insight, a farm with water within radius 2 produces 50%
  more.

Time away:

- On load, compute the seconds since the last save, capped at 8 hours, and call
  the same `advance` function once. While plans wait, it runs in steps of 30
  seconds and moves stock into plans after each, so plans finish while away in
  the order they would in play.
- Show a report: what happened first (time away and nights, plans finished,
  things learned, seasons turned, idle buildings, what was eaten), then the
  amount gained per resource under "In the stores".
- A property test checks that one large `advance` call gives the same result as
  many small ones, within rounding. To keep that true, `advance` runs each part
  up to the next season or dawn on its own and brings insights up to date after
  each, so a boost found at dawn (fish racks) counts from dawn in a long absence
  too.

### 13a. Seasons and upkeep (added after 0.1, milestone M6)

A gentle survival layer. Hard rule 4 still holds: nothing is ever lost.

- A year has four seasons of 3 game days each: spring from day 1, then summer,
  autumn and winter. A season starts at midnight.
- Farms make 25% more in summer and a quarter as much in winter. Fishing docks
  make half as much in winter.
- Each working helper eats 0.75 food a minute. Helpers without work find their
  own food, so homes cost nothing to keep. In winter there is nothing to
  find: everyone living in a home eats from the store, three times as much
  (2.25 a minute). A big town has to stock food before winter, or build a
  smokehouse in autumn. The resource
  bar shows food after eating, so it can fall.
- When the food store is empty and people eat more than is made, other work
  slows to the share of food they get, never below half. Food buildings keep
  working at full speed. Work speeds up again as soon as there is food.
- Firewood (Review 16): in winter everyone living in a home also burns 2 wood a
  minute from the store. When the wood store is empty and less is cut than
  burned, other work slows to the share of firewood people get, never below
  half, the same way as hunger; the slower of the two counts. Woodcutters and
  food buildings never slow for the cold. Added because Review 16 found a town
  could ignore winter and that wood piled up with no use: the scripted player
  burns 720 to 910 wood in its first winter and 1,680 in its second, and is
  never cold, so a town that keeps its woodcutters loses nothing.
- A well-fed winter: if the food and firewood never run out during a winter, everyone works
  25% faster the whole next spring (every producer, food too). The first spring
  has no winter behind it, so no bonus. The save keeps `hungryWinter`, the year
  of the latest winter the food ran out in; an older save without it counts as
  never hungry, so it may get one generous spring. The autumn toast says how to
  earn it, the spring toast and the away report say whether it was earned, and
  a working building's sheet adds "25% more after a well-fed winter". Added in
  Review 15, which found that going hungry in winter cost too little to notice;
  the scripted player earns it on 14 of 16 springs over 4 hours, and misses the
  first on 2 of 8 worlds.
- `advance` runs each season's part separately and splits at the moment food
  or firewood runs out, so one large step still equals many small ones.
- The title card shows the season, and "Out of food", "Out of firewood" or
  "Out of food and firewood" with the work speed. A toast says when a season
  starts; the autumn and winter ones say that everyone eats from the store and
  burns firewood in winter. The away report says how much was eaten and
  burned, whether either ran out, how many winters came, and which season it
  is now. Its food and wood figures are what was made less what was used, so
  they can be negative.
- Once a season, when the food will run out within 3 minutes, a toast says how
  many minutes are left and what helps: in winter a smokehouse, once known.
  The same goes for firewood, which points to a woodcutter.
- The world changes colour with the season: blossom in spring, red and gold
  trees in autumn, snow in winter.

## 14. Exploring

On foot (P1b):

- The explorer explores as they walk. When no reveal reaches 3 cells past where they
  stand (`WALK.revealGap`), the walk adds a reveal of 6 cells around them (`WALK.sees`).
  Everything that reads explored land (building, plans, clearing, finds, a building's
  surroundings) works there as it does around home. The save format does not change.
- A place first seen on foot goes into the journal as found by "You", on that day, with a
  toast: "You found the Heron Stones in the forest."
- Half a world from home, where game cells wrap from east to west, an explored cell also
  counts under its twin a world away, so the land there shows no seam.
- Scouts stay, as a way to see further without walking.

Scouts (REWORK R3):

- Tapping a frontier tile offers "Send a scout" with its cost, and names who
  would go. `{ type: 'explore', x, y }` puts a trip in a scout's queue.
- Scouts live at explorer camps, one each, or at the start cell while no camp
  stands. The nearest scout with room goes. Each holds up to 3 trips; a
  fourth is refused ("Every scout has 3 trips to make").
- A trip sets out when its scout is home and the supplies are in, taken then.
  Short of supplies it waits in the queue, like a plan, and the sheet says when
  it will be ready. Plans leave the supplies a waiting trip needs.
- The scout walks a cell a second over land, four ways, to the place and back
  the same way. Water stops them, except within 6 cells of a harbour. If the
  place cannot be reached, they go to the nearest cell that can. The way is
  found at departure, within 8 cells around the start and the place.
- As they walk, the land within the explore radius of each cell they reach is
  revealed (radius 2, 3 with Map making): the mist rolls back along their way.
  A lookout rock lets them see 2 cells farther.
- A trip that reaches its place counts as one exploration for insights. Trips
  go on while the player is away, in steps of 30 seconds.
- A trip waiting can be called off with `cancel` at its place; one under way
  goes on. The scout is drawn walking, at twice a helper's size.
- Cost in supplies: `4 + 2 * floor(distance from the start / 4)`.

Places:

- Every find and sight has a name and a sentence from word lists, fixed by the
  seed and the place: "The Heron Stones. Seven stones in a ring, older than
  the forest around them." A find's sheet leads with them; its button says
  "Look closer", and what it gives is under Details.
- When a scout comes upon a place, a toast says so: "Mira found the Heron
  Stones in the forest." The journal tab of the world panel lists every place,
  newest first, with the day and the finder, and a Show button that goes
  there. Places found before scouts are listed after, without a day.
- Sights give nothing; they are worth seeing. On about 7% of the cells at least
  5 out that hold no find, where one fits: a great tree in forest 10 or more
  out; a waterfall grove on grass or forest below rock (3 or more rock cells
  around); a deer meadow on grass ringed by forest (5 or more); heron
  shallows on sand beside water (2 or more); an old bridge on water with land
  on two opposite sides; a lookout rock among rock (all 8 around); a hot
  spring on rock 20 or more out; a cave mouth on rock 30 or more out. About
  four in ten places are sights.
- A sight 15 or more cells out shows faintly through the mist within 5 cells
  of the edge, something to walk towards.

### 14a. Finds (added after 0.1, milestone M7)

- About 5% of land tiles at least 5 tiles from the start hold a find, chosen
  by the seed: old ruins on grass, a berry thicket in forest, driftwood on
  sand, a stone cairn on rock. A gold marker floats above each.
- `{ type: 'search', x, y }` searches a find once, on explored land. It gives
  its resources, plus 10% for each tile of distance beyond the first 5, up to
  40 tiles out (4.5 times at most), up to the cap. Past 40 a find gives no more,
  while exploring keeps costing more, so going ever farther does not pay for
  itself many times over. Supplies never grow with distance: ruins hold 4,
  a cairn 8 and standing stones 10 (Review 16 found finds paid for exploring
  many times over, 76 to 90 supplies per explore with star paths against a cost
  of 20 to 58, so explorer camps stopped mattering). An explore's finds now give
  back less than it costs at every distance, about 10 supplies against 10 to 34. A full store never blocks a search: what does not fit is left
  behind, and the sheet says so first ("The stone store is full, so that part
  would be left behind."). The lasting bonus counts either way. A store already
  above its cap from an older save keeps what it has.
- Rare and far out: a ring of standing stones lies on about 0.8% of the land
  tiles at least 15 from the start that hold no other find. It gives 60 wood,
  stone and food before the distance bonus, and 10 supplies, so it makes every
  resource faster. It never takes another find's place, so no searched find
  changes kind in an old save.
- A far site: a clear spring lies on about 0.6% of the grass tiles at least 25
  from the start that hold no other find or stones (checked after them, so no
  find already there changes kind). It gives 60 food before the distance bonus.
  Once searched, a farm built on that very tile makes twice as much, which gives
  a reason to build an outpost far from home. Its sheet says so before and
  after it is searched ("A farm here makes twice as much."), a searched spring
  stays drawn as a small pool until something is built on it, and the farm's
  sheet names the reason ("100% more on a clear spring"). An older save may
  hold a building where a spring now lies; the building wins and no spring
  shows.
- Two farther sites came in Review 15, since finds stop growing 40 tiles out: a
  seam of good stone on grass or sand next to rock, 40 or more out (3% of the
  tiles left; it gives 60 stone, and a mason's yard on it makes twice as much),
  and a sheltered cove on sand next to water, 60 or more out (3%; 40 food and 20
  wood, and a fishing dock on it makes twice as much). Each lies only where its
  building can stand, and the sites are checked in a fixed order after
  everything else, so no find already there changes kind. On 40 sampled worlds
  each has 5 to 22 seams within 60 tiles and 6 to 20 coves within 80.
- A find blocks building on its tile until it is searched.
- Each find searched also makes each resource it gives faster to make, for
  good. The first adds 3%, and each later one a little less, so the total for a
  resource levels off at +100%: `1 − (1 − 0.03)^n`. About 23 finds of a kind
  give +50%. This keeps exploring worth its supplies without letting output run
  away. The bonus follows from `found`, so the save does not change. The find's
  sheet says what this find would add, and the world panel lists what finds
  gave so far.
- The save keeps the searched tiles as `found`. Save version 2 adds it; a
  version 1 save loads with nothing searched.

## 15. Insights

Insights replace a preset tech tree. The player is never shown a list of what
exists. Each insight fires once, when its condition first becomes true, and
shows a toast. The toast, the world panel and the away report add what the
insight does, worked out from its effect: "New to build: stilt house.",
"Farms near water make 50% more." or "Exploring now shows land 3 tiles
around."

| Insight | Condition | Unlocks | Toast | Hint before it fires |
| --- | --- | --- | --- | --- |
| Stilts | 2 fishing docks stand | Stilt house | Your people learned to build on water. | Your people keep looking at the water. |
| Saw blades | 300 wood produced in total | Sawmill | A better way to cut wood has been found. | The woodcutters are tired of their axes. |
| Masonry | 120 stone produced in total | Stone house | Your people learned to shape stone. | Loose stones are piling up. |
| Irrigation | 3 farms stand | Farms near water grow 50% more | Channels now carry water to the fields. | The farmers are digging little channels. |
| Lanterns | 1 night has passed | Lantern | Someone has made a light that lasts the night. | The nights are very dark. |
| Map making | 6 explorations | Exploring reveals radius 3 | Your explorers started drawing maps. | Someone is scratching lines in the sand. |
| Preserving | 6 nights have passed (the first autumn) | Smokehouse | Your people learned to smoke and dry food for the cold months. | Your people worry about the cold months. |
| Old stories | 3 finds searched | Exploring reveals radius 4 | The old finds tell of lands farther out. Explorers now see more. | The old things your people found keep them talking at night. |
| Granaries | 1,500 food made in total | Granary | Your people learned to keep grain dry and safe. | There is more food than there are baskets. |
| Shipwrights | 12 explorations | Harbour | Your people learned to build boats that go farther out. | The explorers want to cross the water. |
| Great works | 25 buildings stand (lanterns do not count) | Lighthouse, long hall, stone tower | Your people want to build something that will last. | Your people sketch tall shapes in the dirt. |
| Fish racks | 12 nights have passed (after the first winter) | Smokehouses beside a fishing dock make 50% more | After a winter of smoked fish, your people dry the catch where it lands. | The smokehouse fires smell of the sea. |
| Timber yards | 28 buildings stand (lanterns do not count) | Sawmills within 2 tiles of a woodcutter make 25% more | Logs now go straight from the axe to the saw. | Logs pile up between the woodcutters and the sawmills. |
| Star paths | A ring of standing stones searched | Exploring reveals radius 5 | The standing stones line up with the stars. Your explorers can find their way farther. | Travellers tell of rings of tall stones, far out past the edge of the map. |
| Stonecutters | 5,000 stone made | Unlocks mason's yard | Your quarry workers learned to cut stone in clean blocks. | So much stone has passed through your hands. |
| Grafting | 5,500 food made | Unlocks orchard | Your people learned to graft fruit trees at the forest edge. | The wild apples by the forest are small but sweet. |

Preserving, old stories, granaries and shipwrights came after 0.1, in M8;
great works in M9. Fish racks and timber yards came after the depth review
(Review 13), so placement keeps mattering after the first hour: a boost can
name a building nearby as well as a terrain. Star paths gives exploring a
destination: standing stones lie only 15 or more tiles out, at least 3 within
25 tiles on each of 40 sampled worlds. Stonecutters and grafting came after
Review 15, which found nothing new after minute 95: they come in the third
hour (the scripted player meets them between minutes 95 and 240). The mason's
yard eases stone, the late bottleneck; the orchard's autumn harvest helps fill
the store before winter. Both count toward the age (mason's yard 2 to stone,
orchard 2 to growth).

The world panel shows discovered insights and one hint for an undiscovered one.

Insights are data. Adding one must not need changes outside `sim/insights.ts`
and `balance.ts`.

## 15a. Schools and research (docs/EVOLVE.md, E2)

- The insight Letters fires when 8 buildings stand that house, work or store (any homes,
  not only huts), and unlocks the school: 50 wood, 25 stone, one helper, on grass or sand.
  It upgrades to a college and a university like any building (section 11).
- A working school teaches 3 knowledge a minute, times its level, times any placement
  boost, and slowed by hunger and cold like other work. Knowledge is not a resource: it has
  no cap, no pile and no cell in the resource bar. It waits in a pool until studied.
- Studies are insights with a knowledge cost, in the same table (`sim/insights.ts`), so their
  effects (unlock, boost, scouting radius) work as insights do. Nine for now: apprentices,
  crop rotation, cartography, carpentry, stonework; then seafaring after cartography,
  husbandry after crop rotation, forestry after carpentry, engineering after carpentry and
  stonework. Costs are in `RESEARCH` in `balance.ts`.
- `{ type: 'study', project }` chooses what the pool goes to. One study at a time; knowledge
  goes into it as it is taught. Choosing another keeps what was put into the first. A learned
  study is no longer studied; the next is the player's choice. Saved as `knowledge`,
  `studying` and `progress` (save version 6).
- A building unlocked by both an insight and a study is learned by either. "Still to learn"
  says both: "Learned after 300 wood made. 0 so far. Or study carpentry at a school."
- A placement boost "beside" a building never counts the building itself.
- The world panel has a Research tab: each study with its name, a sentence, what it does,
  a progress bar and its cost; open ones first, then waiting ones, then learned. A school's
  sheet has "Choose what to study", which opens it. The title card says "Studying carpentry"
  with a thin bar, or "Choose what to study" while schools teach and nothing is chosen: words,
  not numbers, under screen rule 2.
- The balance bot builds a school and always studies the first open study. Its first study
  comes within 30 minutes, and all nine within 4 hours.

## 16. World lean and age names

Three scores describe what the player has built:

- water: fishing docks and smokehouses, plus 2 for each harbour, plus 3 for the
  lighthouse
- growth: farms and granaries, plus 0.5 for each woodcutter, plus 3 for the
  long hall
- stone: quarries, plus 2 for each sawmill, plus 3 for the stone tower

Homes do not count (Review 15): stilt houses went where water was, so the age
followed where houses fit rather than a plan.

The highest score names the age: "the Age of Reeds" for water, "the Age of
Orchards" for growth, "the Age of Chisels" for stone. The first days last until
one lean reaches 3; after that a lean must lead the current age's lean by at
least 3 to take its place, so changing the age is a commitment. Ties keep the previous age. With nothing that leans left, the age is
"the First Days" again.

The age appears in the title card. It is a description of what happened, never
a gate, but it rewards leaning one way: the buildings of the age's lean make
30% more (in the Age of Chisels, quarries and sawmills). Landmarks count toward
the lean like any building. Each age also meets winter its own way: in the Age
of Reeds docks and harbours keep their whole catch, in the Age of Orchards
farms make half rather than a quarter, and in the Age of Chisels stone homes
need half the firewood. (Until Review 16 Chisels people ate a third less, which
on top of the stone bonus made it the easiest age in every way; with firewood,
its perk is on a resource its own bonus does not help.) The winter toast
names it. The world panel says what the age gives, naming
only buildings already discovered and leaving out the one-of-a-kind landmarks,
and so does the toast when it changes while playing: "Your world has entered
the Age of Chisels. Quarries, sawmills and mason's yards make 30% more. In
winter stone homes need half the firewood." A building's sheet
names the bonus apart from its place and the season. The place bonus is named
reason by reason ("75% more for the water around it, 50% more beside a fishing
dock"), so the player sees what moving or removing a neighbour would cost.

## 17. UI and controls

Mobile first. Every control is at least 44 px. There is no persistent toolbar
of tools.

Controls:

- Drag to pan. Pinch or mouse wheel to zoom between 0.5 and 2.5.
- Turn the view with a two-finger twist, or Q and E, about the middle of the
  screen. It turns in eighths of a full turn: a twist settles on the nearest
  eighth when the fingers lift.
- A tap does the thing tapped (run 5). A tree, rock or vein: the explorer walks
  up and cuts it down, blow after blow, then goes over its pieces. Water: they
  walk to it and fish. Bare land or the mist: they walk there, round
  water and houses (`wayTo`); with no way on foot, what would get them over is said.
  A ring marks the
  thing being worked. Walking, another tap, the button, a sheet or building ends it.
  On a town's own ground a tap only says they will not like it.
- A tap on a building, a plan, a find, a named place, a cave mouth or a person
  opens its sheet or card. Below, a tap opens the cell's sheet as before.
- Building is chosen in the pack, thing first: a tap then puts it there, or says why
  it cannot stand there. "Look at the land" there makes a tap open the cell's sheet
  instead: what fits, clearing land, and on the mist sending a scout. "Done
  building" ends either.
- The tap picks the frontmost tree under it, else the cell on the ground as drawn,
  hills included. A drag longer than 6 px is not a tap.
- A world with buildings opens with the middle of its buildings in the middle
  of the screen.
- After exploring, the tile sheet closes and the view moves only as far as
  needed to put the new land well inside the screen.

Components:

- **Title card**, top left: the compass, day, season and phase, and thin bars for
  how warm and fed the explorer is. The world's name and age are in the world panel,
  which tapping it opens. When food or firewood has run out it says "Out of
  food: work is slower". Toasts carry no numbers.
- **Resource bar**, top: what can be used here, as icons and counts. A tap opens the
  pack. Caps, rates, helpers and plans are in the world panel's ledger.
- **The one button**, bottom right: the next step here. A town to visit, a cave
  mouth, a vehicle, a furnace, then the nearest thing.
- **Pack**, above it, the one place for what the player has and can do with it:
  Carry (the blanket, a meal, who walks along), Make (the recipes) and Build.
- **What else can be done here**, above the pack: at most three, in this order: ride or
  get off, load or unload, lay road, put it all down, drop stones, eat (once half
  hungry), the furnace, the nearest thing.
- **Tile sheet**, a bottom sheet that appears on selection. From 1024 px wide it
  is a panel at the bottom right instead, with the buildings in two columns so
  every card shows at once:
  - Unknown land: who would go, and Send a scout with its cost; or who will go
    and when, with Call off; or that the scout is on the way.
  - A plan: what it will be, when it would be ready, what it has so far, and
    Do this first and Cancel.
  - Empty tile: terrain name (gathering is done on foot with the one button,
    section 13), and a horizontal row of
    buildings that fit this terrain, each with cost and, if blocked, the reason.
  - A find: its name and a search button that says what it gives as gains,
    "Search · +30 stone, +4 supplies", so it does not read like a price.
  - Building: name, one plain sentence, a Details control with status and
    rates, a rest or back-to-work button for buildings with workers, Open the
    ledger for storage buildings, and a remove button.
- **Toasts** for insights.
- **Away report**, a modal on return. When stores filled, it says about when,
  from the rates at leaving: "The wood store was full about 37 min after you
  left. A storehouse makes room for more." When food filled, it names granaries
  and smokehouses instead.
- **Intro**, a modal on first run, three short lines.
- **World panel**: two tabs. Your world: lean bars, discovered insights, one
  hint. Ledger: each resource's amount, cap and rate a minute, helpers at work
  out of all, and the plans in line with when each would be ready. The title
  card opens it on Your world; a storage building's sheet opens it on the
  ledger.
- **Menu**: export save, import save, new world, with a built-in confirm step.

Text is sentence case, plain and short. The browser's alert, confirm and prompt
are never used. Respect the reduced-motion setting.

With a mouse, the cell under the pointer shows a faint ring and a pointer
cursor, buttons show a hover state, and only the main button selects. The
second click of a double click never confirms a removal. With a keyboard, the
arrow keys or WASD look around, + and - zoom, Q and E turn the view, Enter
and Escape close dialogs, and Escape closes the tile sheet. Tab gives the map
focus; then the arrows move a ring from cell to cell and Enter opens the
ringed cell.

## 18. Art direction

The look is a hand-built model world, photographed: shingles, thatch, timber
frames, dressed stone, leaves and blades of grass, under a low warm sun, with
far land softly out of focus. The grid is in the rules, never on the screen.

Every surface wears a skin (`src/render/skins.ts`): plaster, shingle, wood,
plank, masonry, brick, rock, leaf, bough, straw, grass, dirt or cobble. The
skins are drawn once by the graphics chip at the start, so nothing is
downloaded. A model's colour picks its skin; new models get theirs with no
extra work.

Camera and scene:

- Orthographic camera, pitch about 35 degrees. It opens at the classic
  isometric yaw of 45 degrees and turns in eighths. The sun turns with the
  view, so every view is lit alike.
- One cell is one unit. The ground is one smooth surface, sampled four times
  along each side of a cell. Each cell keeps the class the rules give it at its
  centre; heights and colours blend between centres. Water lies on a sea bed,
  sand is a low beach, grass and forest roll gently, and rock rises in faceted
  crags. Cleared rock lies at grass height. Hills stay low enough to hide no
  building.
- The island's edge is a smooth, irregular outline with no straight tile
  edge: a grass lip, a soil band and a stone band, with stone roots below.
- One water surface at sea level, pale where shallow, with ripples that drift.
  Water at the island's edge spills over as a waterfall with running stripes.
- The frontier is a soft bank of mist with no outlined tiles.
- Three or four trees to a forest cell at jittered places and sizes, a few
  leaning past the cell's edge. Peaks stand on the summits of rock, boulders
  lower down.
- A building stands at its cell's centre on a flattened pad, turned by a
  seeded quarter turn and a few degrees; a dock faces the water. A building on
  water stands at the old waterline.
- The selected cell shows a soft ring on the ground.

Models, all built in code from simple geometry:

- Leafy round trees, pines in ragged tiers, rocks and small peaks with a snow
  cap, and tufts of grass near the explorer.
- Houses timber-framed on a stone footing, under a gabled roof with windows and
  a chimney. Stilt house on four posts.
- People in belted tunics and hoods.
- Woodcutter hut with a log pile, sawmill with a wheel, quarry with cut blocks.
- Dock as a plank with a small boat, farm as a striped field, camp as a tent
  with a flag, storehouse as a wide barn, lantern as a post with a light.
- Idle buildings show a small grey marker.

Lighting:

- One directional sun that moves across the sky with the game clock, plus soft
  ambient light. Shadows on by default, with a setting to turn them off.
- Dawn and dusk tint warm. Night is a dim blue, with warm lights at homes,
  camps and lanterns.
- The sky is a vertical gradient that follows the time of day.

Palette:

| Use | Colour |
| --- | --- |
| Grass | `#8C9A4C`, `#7E8E44`, `#A3A65A` |
| Grass lip | `#75803C` |
| Sand | `#D2BC8A` |
| Water | `#3E86A6`, highlights `#A9CFD6` |
| Soil | `#84603F`, `#644630` |
| Stone | `#98938A`, `#78736B` |
| Tree | `#5F7A36`, highlight `#7E9646`, pine `#3F6440` |
| Trunk and wood | `#6E4B31`, plank `#AD8252` |
| Walls | `#E9D8B4`, shade `#DCC79E` |
| Roofs | `#A25A3E`, `#C9A052`, `#5F7488` |
| Rock | `#B0AA9E`, shade `#8D877C`, snow `#FFFFFF` |
| Light | `#FFD66B` |
| Day sky | `#A9C8D8` to `#EFE6D2` |
| Night tint | `#1B2A6B` |
| UI ink | `#14222B`, secondary text `#4A5B66` |
| UI surface | white at 88 to 95% opacity, radius 16 px, soft shadow |

UI style: light glass cards over the scene, dark primary buttons with white
text, outlined secondary buttons.

### 18a. A living world (REWORK R4)

All of this is drawing only. It follows from the state and the clock, is never
saved, and changes nothing the rules compute (`src/render/life.ts`).

- Each helper lives in a home: huts first, in the order built. Their name comes
  from their home and place in it. Those with a job walk there over land at
  dawn (setting out between 6:00 and 7:30), work by day at the building's
  spot, and walk home from 18:00 to 19:30. At night they are indoors. A helper
  without work sits by their door by day.
- A worker carries what they make to the nearest building that stores it, then
  walks back: one load of 4 every 40 to 120 seconds, faster for a busier
  building. A crate shows over their head.
- Paths wear into the ground along every way people walk: a sandy line, part of
  the land's colour.
- Tapping a person, when the tap is nearer them than the middle of the tile
  under it, opens their card: name, what they are doing ("Carrying wood to the
  storehouse."), where they live and work.
- Deer graze in deer meadows and on grass by the forest by day (up to 6). Six
  birds circle over the island by day, except in winter. Three fish jump from
  the water now and then. A fox trots along the forest's edge from 18:00 to
  21:00.
- Trees sway, smoke rises from up to 10 homes, cloud shadows drift over the
  ground by day, and crops grow through spring, stand in summer, turn gold in
  autumn and are gone in winter.
- Rain falls by day on half the days of spring and snow on most days of winter;
  never in summer or autumn.
- Reduced motion stops the water, the sway, the smoke, the weather and the
  cloud shadows. People, scouts and animals still walk.
- At most 150 moving things: 100 people, 20 animals and 30 puffs of smoke.

Performance of the scene:

- Instanced meshes, one per prop type. The ground, the island's sides and the
  water are one mesh each, built in chunks of 8 by 8 cells; a change rebuilds
  only the chunks whose cells changed.
- People, their loads, animals and crops are one mesh, rebuilt as they move.
  An instanced mesh with nothing in it is not drawn.
- Pick cells by walking the tap ray down over the land's height, as drawn, to
  the first point under the ground or water inside the island. A ray that
  misses the island meets the mist at height 0. Do not raycast against
  meshes.

## 19. Saving

- Local first. Store the save in IndexedDB, falling back to localStorage.
- The save is a versioned JSON object: version, seed, start offset, reveal
  operations, buildings in build order, plans in order with what each was
  given (version 4), scouts' trips, explorations and the journal (version 5),
  resources, lifetime totals, insights, game clock, and the real time of the
  last save. Version 4 of this game adds the explorer's pack and found recipes;
  version 5 adds the explorer's warmth and fullness; version 6 adds ore and metal;
  version 7 marks homes and halls grown to two cells (`wide`); version 8 adds
  helpers' works, the improvements made, and buildings left as they are (`asIs`),
  and gives any thing now placed at a find already searched; version 9 adds the
  vehicles and where each stands (`vehicles`) and the one ridden (`riding`), a
  bike made before standing where the explorer stands; version 10 adds the van's
  load (`cargo`), empty, and gives the car's and van's things now placed at a
  find already searched.
- Autosave every 5 seconds when something changed, and when the page is hidden.
- Each version change adds a migration function and a test with a sample save
  of the old version. Old saves must always load.
- Export gives the save as a text string with a copy button. Import accepts
  that string. This is how a player moves between phone and desktop in 0.1.
- Device settings (shadows, reduced motion, camera, intro seen) are stored
  apart from the world save. Export and import move the world only.

## 20. Quality bars

- 60 frames a second on a mid-range phone at default zoom, with 2,000 revealed
  tiles and 100 buildings.
- First load under 3 seconds on a fast connection. JavaScript under 350 kB
  gzipped.
- An idle game must be light on battery: draw on demand, and for moving
  water at most 30 frames a second while the page shows; with reduced motion,
  only on demand. Shadows are drawn again only when something changes. Stop
  when hidden.
- Works in current Chrome, Safari, Firefox and Edge, including Safari on iOS.

## 21. Testing

Simulation tests with Vitest:

- The same seed always gives the same terrain.
- Terrain shares fall inside the target ranges.
- The start position meets its guarantees for 200 random seeds.
- Every row of the buildings table: cost, placement, nearby rule, effect.
- Worker assignment and idle buildings.
- Caps, and production stopping at the cap.
- One large `advance` equals many small ones.
- Each insight fires once, at its condition.
- Save round trip, and loading a sample of every older save version.

A balance bot: a scripted player with a simple strategy plays headless. It must
discover the first six insights within 60 simulated minutes of active play and
all of them within 120, except those that wait on a far find (star paths), which
are destinations beyond that arc, and stonecutters and grafting, which it must
discover between minutes 95 and 240. It must never reach a state where no useful
action is possible. This guards
against soft locks when numbers change.

End-to-end with Playwright:

- A smoke test: the page loads, the canvas is not blank, tapping the centre
  opens the tile sheet, building a hut changes the helper count.
- A screenshot script, `npm run shots`, that saves the game at phone size and
  desktop size, at midday and at night, into `screenshots/`. Look at these
  after every visual change.

## 22. Milestones

Build in this order. Each milestone ends deployed and playable.

**M0. Skeleton**

- Repository, tooling, CI and the deploy workflow.
- A scene with a fixed small slab, the camera, and the day and night lighting
  driven by a debug time slider.
- Done when: all scripts pass, and the deployed URL shows the slab on a phone.

**M1. World and camera**

- Terrain generation, start position, revealed land, the slab look, frontier
  tiles.
- Pan, zoom and tile picking with a selection highlight.
- Done when: the generation tests pass, and the player can pan around a
  generated start area and select tiles on desktop and phone.

**M2. Building and economy**

- Resources, the first seven buildings, helpers, production, gathering.
- Resource bar and tile sheet.
- Done when: the building and production tests pass, and a player can grow from
  the starting resources to ten buildings.

**M3. Exploring and time away**

- Exploring with supplies, saving, the away report.
- Done when: the slab grows by exploring, a reload keeps everything, and
  reopening after a pause shows a correct report.

**M4. Insights and identity**

- Insights with toasts and unlocks, lean and age names, the world panel, the
  intro.
- Done when: the insight tests and the balance bot pass.

**M5. Polish**

- Night lights, waterfalls, idle markers, export and import, PWA install and
  offline play, a performance pass, reduced motion.
- Done when: the quality bars in section 20 are met and the screenshots look
  right at both sizes, day and night.

**M6. Seasons and upkeep** (after 0.1)

- Seasons, food upkeep and hunger as section 13a describes, with the seasonal
  look.
- Done when: the balance bot still finds all six insights within 60 simulated
  minutes and is never stuck, one large `advance` equals many small ones across
  seasons and hunger, and the screenshots look right in every season.

**M7. Finds** (after 0.1)

- Finds, searching and the save change as section 14a describes.
- Done when: finds are deterministic and as rare as set, version 1 saves load,
  and the balance bot still passes.

**M8. Second insights** (after 0.1)

- Preserving, old stories, granaries and shipwrights, with the smokehouse,
  granary and harbour, as sections 11 and 15 describe.
- Done when: the balance bot finds the first six insights within 60 minutes
  and all ten within 120 on 8 worlds, and is never stuck.

**M9. Great works** (after 0.1)

- The great works insight and the three landmarks, as sections 11 and 15
  describe, so the stores have a use once everything else is built.
- Done when: the balance bot builds all three landmarks within 120 minutes on
  8 worlds.

**The direction change** (`docs/REWORK.md`)

Built in this order after M9. Each step ends deployed, and work stops after
each one until the owner has tried it on a phone.

**R1. The land**

- The same worlds drawn as smooth land: rolling ground, curved coasts, one
  water surface, scattered trees, rock rising into the terrain, a mist bank
  for the frontier, buildings on pads, a soft selection ring, and camera
  rotation.
- Done when: the same seed and save show the same layout as before; phone and
  desktop screenshots show no straight tile edge on land, coast or frontier;
  the section 20 bars hold at 2,000 revealed cells; and a test shows picking
  selects the right cell on sloped ground.

**R2. Numbers into the world**

- Stock drawn at stores, a ledger tab instead of the resource bar, plans that
  complete as materials arrive instead of refusals, and sheets that lead with a
  sentence.
- Done when: with nothing selected the only number on screen is the day; no
  string says "not enough" or shows a cost in red; and a plan placed short of
  stock completes on its own, in play and while away, in order.

**R3. Scouts and finds**

- Scouts who walk out and reveal land along their path, helper names, finds as
  named places with a sentence, eight sights that give no resources, and a
  journal.
- Done when: a new player can send a scout within five minutes and watch the
  mist roll back; at least one in three finds is a sight; and trips, queues and
  reveals are tested, including time away.

**R4. A living world**

- Drawing only: helpers walking and carrying, worn paths, animals, sway, smoke,
  cloud shadows, crops and weather, at most 150 moving things.
- Done when: a minute of video of an untouched town shows people walking,
  carrying and going home at dusk, and the frame rate holds on the reference
  phone.

**R5. Building with pieces** (only with the owner's go-ahead)

- R5a free pieces: paths, fences, bridges, piers and more, placed as plans.
- R5b the player's own buildings from floors, walls and roofs, with
  blueprints. A design note is agreed first.

## 23. Later phases, not part of 0.1

Do not build these yet. They are here so that 0.1 does not close doors.

- **Pieces and blueprints.** Buildings are assembled from floors, walls, roofs
  and doors on a finer grid. Any build can be saved as a blueprint.
- **Helpers with character.** Names, traits, likes, routines, and requests the
  player can accept or decline. Rule-based, no AI.
- **Layers.** Underground as a cave layer, then air, space and other planets.
  Each planet is a new seed.
- **Things as data.** Every building and machine becomes a definition that
  picks behaviours from a fixed library, such as store, produce, convert, give
  power, need power, shelter, give light.
- **Shared discoveries.** A server with Spring Boot, PostgreSQL and Redis keeps
  a registry. A combination of ingredients is generated once by a small AI
  model, checked, saved forever and served to every player. The first finder
  is credited.
- **Co-op worlds.** Friends and coworkers play in the same world. Its creator
  gets an invite link; whoever opens it joins with a chosen name, with no
  accounts. A small server owns each shared world, runs the same `src/sim`
  code, applies moves in the order they arrive and passes them to everyone.
  The world has one shared stockpile, and each building shows who built it.
  The owner can rename the world, reset the invite link, remove a player and
  delete the world. Solo play stays fully offline. Sign-in with Google or
  Slack can come later.
- **Generated art.** The kit of 3D pieces is produced with AI tools, and each
  discovery is assembled from the kit by a look recipe.
- **AI-written mechanics.** New behaviours written by a coding agent, tested in
  a sandbox, trialled in one world, then promoted for everyone.

What this means for 0.1:

- Keep buildings and insights as data tables, not as code branches.
- Keep the simulation pure and deterministic.
- Keep ids stable. A building type id written into a save must never change
  meaning.
- Send every player move through `apply(state, action)` as a plain action
  object.
- Keep device settings out of the world state.

## 24. Open decisions

- The game's name.
- Whether 0.1 should already place pieces instead of whole buildings. This spec
  says whole buildings, to be playable sooner.
- Whether sound belongs in 0.1. This spec leaves it out.
- The server stack for later phases. Section 23 names Spring Boot for shared
  discoveries, but co-op worlds would rather run the TypeScript `src/sim` on
  the server, for example on Cloudflare Workers with Durable Objects.

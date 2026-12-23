# Living Planet

You are a person on a planet like Earth. Walk it, find the parts of recipes out there, and
build your way to a bike, a car, a boat, a plane and a rocket, and on to other planets, each
unlike any other. Your town keeps working while you are away, and its people want things of
their own. For the browser on phone and desktop.

`docs/PLANET.md` is the brief and the log, `SPEC.md` describes the game as built, `CLAUDE.md`
says how to work on it, and `docs/DECISIONS.md` what was decided along the way.

Play it at https://miharek.github.io/living-planet/

## What works so far

- A planet of 8,192 by 4,096 cells that wraps east to west: continents and seas, mountains,
  lakes, rivers, dry belts and forests from noise sampled on a sphere, ice at the poles.
- A character in a third-person view. Phone: put the left thumb down anywhere to walk, drag
  to look, pinch to zoom, double tap to walk there. Desktop: W A S D or the arrows, drag,
  the wheel. The ground bends away like a planet's and fades into haze; the sun's hour
  follows how far east you are.
- Zoom out past the farthest view for the globe: the whole planet, what you have explored
  bright, home lit at night.
- Tap a tree, a rock or water and you walk over and work it; tap the ground to walk there.
  To build, pick it in the Pack, then tap where it goes.
- Gather by hand: or hold the one button (or E) to cut trees, break rock and mine, blow by blow;
  the pieces fall to the ground, and walking over them picks them up. Fish at water and pick
  on grass for food. A cut tree stands as a stump until it grows back. "Look closer" opens a
  building, plan or find within reach.
- Cross water your own way: a tree felled at the water's edge that reaches the far side is a
  bridge, stones fill the shallows to step on, and logs make a raft.
- Carry and keep: six places of ten on you, more with a handcart. Home, stores and yards are
  camps, where the rest is kept. Away from them you use only what you carry.
- Make: "Pack" opens a blanket. Push things together, two or more, and see what they could be.
  Beside a furnace, pump the bellows and hold the heat to melt ore.
- The bar shows only what you can use where you stand; a tap on it opens the Pack. The town's numbers
  are in the card below it.
- Craft: Make, in the Pack, is the recipe book. A stone axe, a pickaxe, a workbench and
  a campfire are known from the start; a fishing rod, a sickle and a handcart are found in
  ruins and under cairns, with the parts they need. Each recipe lists what is still to get.
  Tools make gathering give more; the workbench and campfire are set down beside you.
- Parts and levels: every part lies at one find the seed chose, level 1 a short walk from
  home, level 2 farther out. For each missing part the book says the kind of place and the
  way to go ("A bike frame, at old ruins, a short walk to the east"). The bike is known from
  the start: find its frame, wheels and chain, set down a workshop, and make it.
- The bike: made, it stands beside you. Press Ride to get on and Get off to leave it where
  you are; it stays there. Riding is three times as fast as walking, but water and the
  mountains stop it: get off and walk to cross a mountain. The level 2 parts, out past a
  long walk, are a short ride.
- Helpers improve their own homes: find the carved lintel and show your helpers the cottage
  at a workbench. Each brings their own hut up to a cottage at their own pace, some the same
  day, some days later, only from what your own plans leave. Tap a hut to see who is
  rebuilding it, or tell them to leave it as it is.
- The night: the title card shows how warm and fed the explorer is. Nights are dark and
  cold; a campfire, a lit home or the town keeps you warm, and near them you eat from the
  town's food (or press Eat). Run out and you walk slower, then wake by the nearest campfire
  or at home at dawn, with nothing lost. Nothing attacks, and nothing drains while you are
  away.
- Machines: copper and iron veins lie on rock. With a pickaxe the one button says Mine and
  gives ore. From the recipe book set down a furnace (ore and wood into metal), a drill on a
  vein (digs ore on its own, burning wood) and belts that link a far machine to the stores.
  Machines need no helpers, keep working while you are away within store room, and the away
  report says what they made.
- Buildings you walk into: a hut, a stone house, a brick house and the long hall have walls,
  a door on the front and room inside, with beds, a table and a hearth (benches and a long
  table in the hall). Walls stop you; walk in through the door and the roof and walls come
  off so you see inside, with the helpers who are home. Walk out and they come back. A
  cottage, a stone or brick house and the long hall cover two cells when the cell beside
  them is free.

- Car, van and roads: the car (an engine and a steering wheel) and the van (its recipe
  and parts lie in level 2 ruins) are made at a garage with metal from the furnace. The car
  goes four times as fast as walking. Lay roads from the book, or with Lay road while
  driving; on a road every vehicle goes half as fast again.
- The boat: set down a shipyard by the water and make a boat there from hull planks, oars
  and a rudder (they lie at level 2 driftwood and coves). Ride it to row the pale shallows
  at twice walking pace; it stops where the sea darkens into deep water, and puts you ashore
  on any land it touches, moored where you left it.
- Wrecks and reefs out on the shallows: row to one and Look closer from the boat. The parts
  of a ship (a keel, a sail and a compass) lie only there; the book shows the ship and where
  each part lies.
- The ship: made at a shipyard by the open sea from the keel, sail and compass. It sails
  any water at four times walking pace. Out on the water the title card says where land lies
  and by what sign (clouds by day, terns at dusk), and the recipe's How it works card tells
  how Polynesian navigators read them. The first step on another land is a landfall: a toast
  with its name, a journal entry with the day, and a dot on the globe.
- Deliveries: a plan more than 30 cells from home and every storehouse waits for the van.
  Load the van at the stores, drive it to the plan and Unload, or lay a road from the stores
  to it and the van takes what it needs along the road on its own.

- The first neighbouring town: a bike ride from home (45 to 70 cells, placed by the seed),
  round houses under plum cone roofs. Walk or ride into it and it is met, with its name and
  a sentence. Visit it to meet its people, trade your stores for parts and recipes you lack,
  and, once they think warmly of you after two fair trades, learn the one recipe they teach.
  Its level follows yours a few days behind (or a level ahead), and it grows more homes as
  it does. Only they build in it; its hearths keep you warm at night.
  Its homes never stand on anything you built before it was there, and its walls stop you
  as your own do. Each part it offers says what it goes into.
- A second people across the sea: sail to the land nearest home over the sea and a
  market town stands near its shore, white square houses under flat roofs round stalls
  under red and blue awnings. Its people bargain hard (level 3 and 4 things, at higher
  prices) but teach after one fair trade. Only they hold the spring steel and the recipe
  of the bow saw, which doubles your wood again. Its standing with you is its own.
- Each town has its own ground, a named wood ringed by grey boundary stones. You may take
  from it, but the sheet warns you first, the town hears of it and thinks less of you; a fair
  trade wins it back. The world panel's Standing section says how each town sees you and
  the last three reasons why, each with its day.
- Wrong a town often enough and it complains, and its prices rise by half; keep on and it
  closes its market and will not teach. The toast, the journal, the town's sheet and the
  away report say why. Make amends at its hall with the gift it names, priced by the harm,
  and its market opens again.
- Each helper has a standing with you too. Put their work first or raise their home and
  they warm to you; stop their work or pull their home down and they grow restless, stand
  about by their door, and their card, a toast and the Standing section say why; the card
  says an upgrade wins them back. The ledger counts who is content, restless and unhappy.
- A place you come upon is toasted with its name and its sentence. A game opened far from
  home draws the trees around you at once.
- Make a watchtower from a lookout platform and a ladder found nearby, and post a guard
  on it: they see far, so more of the planet is mapped, but make nothing. A town whose
  market is closed to you may take a tenth of one store at night, after you have been
  home a full day, and says why; a guard on a tower, or amends, stops it.
- Cave mouths: a dark arch in a hill, out where the bike goes. Stand beside one and tap Go
  in: you stand in a cave below, lit by your own lantern, and walk its open floor. Tap Go
  out at the mouth and you are back on the surface where you went in; a bike is left
  outside.
- Below, with the pickaxe: walls glint with copper, iron and tin (found only below), and
  Mine takes from them. Dig here opens a cell of rock beside open floor. Each cave has a
  named sight to come upon, and an old working sealed behind a few cells of rock, its
  timber props showing; dig through and Look closer for wire gauze or an oil font, the
  parts of the safety lamp.

- The mine, from the book, set down below on a seam: it digs ore or tin on its own, burning
  wood, and sends it up the mouth to the stores while you are anywhere, even away, if the
  way to the mouth is open and a storehouse or belt stands near the mouth. A timber
  headframe stands over the mouth, and the away report names the cave.

- The safety lamp and the level below: each cave has a way down. Without the lamp the
  firedamp turns you back and the sheet says what the lamp needs; make it at a workbench
  from wire gauze and an oil font, Go down to depth 2, find the Crystal Hall, and set a
  mine on its richer seams.
- Tap anything below to learn what it is: a seam, an old working, a sight, rock, or the
  way out. A cave mouth's sheet offers Go in, never clearing it.

Next: more of the world past the first neighbour. The town below
is the one this game was copied from, and it shrinks to a home base as that lands:

- A world generated from a seed: grass, sand, water, forest and rock, with a start area
  that always has room for a woodcutter, a quarry and a fishing dock. The first visit makes a new
  random world, and it is saved on this device.
- Tap a tile to open its sheet: build one of seven buildings (hut,
  woodcutter, quarry, fishing dock, farm, explorer camp, storehouse), and four more once
  discovered (stilt house, sawmill, stone house, lantern). A building that cannot go on a
  tile says why, calmly. Each card shows its cost as small icons, what the building is for,
  and what it would make on that tile.
- Nothing is refused for cost: a building you cannot pay for yet becomes a plan, a faint
  scaffold that rises as materials come in, in the order you placed them, even while you are
  away. Tap it to see when it will be ready, move it to the front, or cancel it for
  everything back.
- Tap a building for one plain sentence of what it does and who works there; the numbers
  are under Details. Remove it for half its price back.
- Where you build matters: a building that needs forest, rock or water nearby makes up to
  75% more with more of it around.
- Each building of a kind costs 15% more than the one before, so there is always something
  to save for and bigger stores matter.
- Helpers live in huts and work in buildings in the order they were built. A building
  without one is idle. Rest a building to free its helpers for the next in line, and send
  it back to work when you want it again.
- Stock is drawn in the world: log stacks, stone blocks, baskets and crates beside the
  stores and producers, growing from empty to full. The ledger in the world panel has the
  amounts, caps, rates, helpers and plans. With nothing selected, the only number on screen
  is the day. Production runs on a real clock: one day lasts 8 minutes.
- Walking explores: land within a few cells of where you walk lifts out of the haze, and you
  can build, plan, clear and search finds there as at home. A place you come upon is in the
  journal as found by you. Walk east around the whole world and you arrive home.
- Tap the mist at the edge to send a scout. They walk out from the nearest explorer camp
  and back, and the mist rolls back around them. Each scout takes up to three trips in turn,
  and trips wait for supplies like plans. Water stops them until a harbour stands.
- Every find and sight has a name and a story. Scouts come upon ruins, thickets and
  standing stones, and places that are only worth seeing: great trees, waterfalls, deer
  meadows, herons, old bridges, lookouts, hot springs and caves. The journal in the world
  panel lists them all, with who found each and a way there.
- Bricks: a kiln by the water fires them, and brick houses are home for five. Learned with
  3 fishing docks, a mason's yard, or the study of pottery. New materials join the resource
  bar once you have them.
- Schools (learned once 8 buildings stand) teach knowledge. In the world panel's Research tab
  you choose what your people study: nine studies so far, each opening buildings sooner or
  rewarding where things stand, like farms beside farms. A school grows into a college and a
  university.
- Every building but a lantern can be upgraded twice in place: a hut grows into a cottage and
  then a house, a woodcutter into a logging camp and a lumber yard. Each level does its work
  once more and needs a helper more. Under the build row, "Still to learn" lists the
  buildings your people don't know yet and how they learn them.
- The world lives on its own. Helpers walk to work at dawn, carry what they make to the
  stores and walk home at dusk, wearing paths into the ground; tap one to see who they are.
  Deer graze, birds circle, fish jump, a fox comes out at dusk, trees sway, chimneys smoke,
  crops grow through the year, and it rains in spring and snows in winter.
- Your people learn as you play: two docks teach them to build on water, enough wood and
  stone bring the sawmill and the stone house, three farms dig channels for irrigation, the
  first night brings lanterns, and six explorations bring maps. A toast says when.
- The title card names the age your world is in, after what you build most: reeds, orchards
  or chisels. The age's producers make 30% more and each age meets winter its own way, so leaning one way pays. Tap it for the world panel: what your world leans to, what your people have
  learned, and a hint.
- A short intro greets you on your first visit.
- At night homes, camps and lanterns glow. Water spills over the edge of the island. A
  building without a helper carries a grey marker.
- The world panel also has settings (shadows, less motion) and lets you copy your save to
  another device, load one, or start a new world.
- After one visit the game works offline, and it can be installed to the home screen.
- Seasons turn every three game days. Working helpers eat; in winter everyone eats from the
  store, more than usual, while farms and docks make less, so autumn is for storing food. A
  toast warns a few minutes before it runs out. If it does, work slows down until there is
  food again, and nothing is ever lost.
- Explored land holds finds, marked in gold: old ruins, berry thickets, driftwood and stone
  cairns, and far out a rare ring of standing stones. Search each once: the farther out, the
  more it gives, and each find makes what it gives a little faster for good, up to twice as
  fast. A find can always be searched; the sheet says first what a full store would leave
  behind.
- Four more things to learn later on: preserving in the first autumn (the smokehouse),
  old stories after three finds (explorers see farther), granaries once food piles up, and
  shipwrights after twelve explorations (the harbour).
- Great works once 25 buildings stand: a lighthouse, a long hall and a stone tower, one of
  each per world, each told in a toast when it is built.
- Two late lessons reward building side by side: after the first winter, smokehouses
  beside a fishing dock make 50% more; at 28 buildings, sawmills near a woodcutter make
  25% more.
- Each resource has its own store. Food keeps apart, in granaries and smokehouses, so a
  winter stockpile is built on purpose. If the food lasts all winter, everyone works 25%
  faster the next spring. Every producer keeps 2 hours of its own output, and
  each storehouse adds 30 minutes more, so storage sets how long you can be away.
- In the third hour, stonecutters and grafting unlock the mason's yard and the orchard.
- Landmarks can be raised level by level, each costing twice the last and doing its work once
  more, so a big island's surplus has somewhere to go.
- Past 40 tiles, seams of good stone make a mason's yard twice as good; past 60, sheltered
  coves do the same for a fishing dock.
- Farther out, past 25 tiles, clear springs lie on the grass: once searched, a farm on one
  makes twice as much, a reason to build an outpost far from home.
- Far out, past 15 tiles, lie rings of standing stones. Searching one teaches star paths:
  exploring then shows land 5 tiles around.
- Helpers stand at their workplaces by day and go home at dusk.
- Clear forest or rock to grass to make room for a town. The sheet says first what the
  buildings beside it would lose.
- The world saves itself on this device every few seconds and when you leave. Time keeps
  passing while you are away, up to 8 hours, and a report says what was made.
- The island floats in a soft sky as smooth land, with no tile edges: a sea bed under the
  water, low beaches, rolling grass and forest, rock rising in crags to snowy peaks, and a
  curving coast with a grass lip, soil and stone on its sides. Water ripples and spills off
  the edge in waterfalls. A bank of mist around it hides the land you can explore later.
- Drag to pan, pinch or use the mouse wheel to zoom, twist two fingers or press Q and E to
  turn the view, and tap the ground to select the cell there.
- Day and night lighting: a sun that crosses the sky with shadows, warm dawn and dusk, a dim
  blue night, and a sky gradient that follows the time of day.
- A title card shows the world's name, the day and the time of day.
- Time belongs to the game: it can't be set or stopped. Only the test build that
  `npm run e2e` and `npm run shots` make has `?hour=20` (start at 20:00) and `?still` (stop
  time), for steady screenshots.
- The scene is drawn on demand, except moving water: at most 30 frames a second while the
  page shows, and not at all with reduced motion.

## Run

Needs Node 24 or later.

```sh
npm install
npm run dev
```

Open the URL Vite prints. To try it on a phone on the same network, run `npm run dev -- --host`
and open the network URL.

## Commands

| Command             | Does                               |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Start the dev server               |
| `npm run typecheck` | TypeScript, no emit                |
| `npm run lint`      | ESLint and Prettier check          |
| `npm test`          | Vitest, simulation tests           |
| `npm run e2e`       | Playwright smoke test              |
| `npm run shots`     | Save screenshots to `screenshots/` |
| `npm run build`     | Production build into `dist/`      |
| `npm run format`    | Rewrite files with Prettier        |

## Test

```sh
npm test                          # simulation tests
npx playwright install chromium webkit firefox   # once, before the first e2e run
npm run e2e        # builds, serves and runs the smoke test in Chrome, Safari's engine and Firefox
npm run shots                     # phone and desktop, midday and night, into screenshots/
```

Look at the screenshots after every visual change.

## Deploy

Every push to `main` runs two workflows:

- `ci.yml`: typecheck, lint, test and build.
- `deploy.yml`: builds and publishes `dist/` to GitHub Pages.

One-time setup on GitHub: repository Settings, Pages, Source set to GitHub Actions. The site
then appears at `https://<user>.github.io/<repository>/`.

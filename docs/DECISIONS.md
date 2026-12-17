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

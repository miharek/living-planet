# Living Planet: the brief

17 December 2026.

Living Planet is a new game in its own repository. It starts from a copy of
`miharek/living-world` as it stands today (commit `fffe5d0` or later) and then
changes shape. Living World goes its own way and is not touched by this
brief. The owner's words: "Can this be seperate repo game so other is going
its own way."

In this repository this brief is the direction. Where it disagrees with
`SPEC.md`, this brief wins, and `SPEC.md` is updated as each step lands.

## 1. Why

The owner played Living World, a town on a floating slab, and said:

- "Currently i just watch for resources to gather."
- "I add building to just speed up gathering."
- "I would rather have it a globe which i can walk as a character and do same
  stuff but like earth then i can dig to find what underneath, explore seas
  also other planets."
- "We gather parts of recipes so we open new building, vehicles."
- "We have different level of this so as we advance we find more advanced
  stuff."
- "Like first a bike, car, van etc, planes, rockets, different planets have
  different civilizations."
- "And npcs take care of their building so when i progress other can to some
  faster some a little late."
- "Other can rebeel ane i get notified, we have election each npc has a
  purpose. We can work together some can seperate and become their own tbing."
- "Real world with infinity plannet each one uniwue."

Asked to choose, the owner picked: a medium planet, about an hour to walk
around; a third-person view, pulled back; digging at chosen spots; helpers who
improve their own buildings and other peoples with towns of their own.

**These are examples, not the full list.** The owner's words: "I am giving
you examples of what i want. I want you to also do what else we can add to
improve each cicle. So we go in different directions from time to time,
sometimes more educational, sometiem more combat, sometime more discorey."
Claude Code is expected to invent, within this brief, and to change direction
from time to time (sections 12 and 18).

## 2. The game in one paragraph

You are a person on a planet like Earth. You walk it, and what you find out
there lets you build more. Buildings and vehicles are recipes. A recipe is
made of parts, and the parts lie in the world. Each vehicle reaches places
that hold parts for the next one: on foot, then a bike, a car, a van, a boat,
a plane, a rocket. Below the ground are caves, in the seas are wrecks, and
there is no end of other planets, each unlike any other, many with peoples of
their own. The world waits for you: it stands
still while you are away. Its people want
things, look after their own buildings, vote, can rebel, and can leave to
found towns of their own. The world behaves like a real one.

The point of the game: find out what is out there and build my way to it.
Judge every addition by whether it serves that.

## 3. What is kept from Living World and what changes

Kept:

- `src/sim` as pure, deterministic rules: resources, buildings, plans, helpers,
  seasons, research, saving, the scripted test player.
- Cells. Buildings still stand on integer cells.
- The art style, the models, day and night, the people who walk and carry.
- The resource bar, open details, upgrades that say what they change.

Changes:

- The floating slab and its mist become a planet.
- The fixed view from above becomes a camera that follows a character.
- Exploring means walking there yourself.
- "Still to learn" becomes a recipe book filled by parts found in the world.
- Vehicles, the underground, the seas and other planets are new.
- People have purposes, improve their own buildings, vote, rebel and leave.
- Trouble follows from how the player acts (section 13).

The rules that hold from now on. They replace the hard rules in `SPEC.md`
section 2 and the matching never-break rules in `CLAUDE.md`:

1. No payments, ads, premium currency, energy timers, analytics or tracking.
2. No network calls after load. No AI runs in the game.
3. Only the player places new buildings, vehicles and roads in their own
   town. Helpers may improve the building they live or work in. Other peoples
   build their own towns.
4. Nothing the player built is lost for good. Things can be damaged and
   repaired. People can leave.
5. Nothing happens while the player is away. Nobody attacks and nobody leaves
   for good until the player has been back for a full game day.
6. Every save of this game loads in every later version.

## 4. The home planet

Shape:

- A planet is a map of cells that wraps east to west. The home planet is
  8,192 by 4,096 cells. North and south end in ice that cannot be crossed.
- The land comes from noise sampled on a sphere at each cell's longitude and
  latitude, so the map joins without a seam and looks right as a globe.
- Like Earth: several continents, islands, deep and shallow sea, plains,
  forest, hills, mountains, rivers that run from high ground to the sea.
  Latitude sets the climate: ice, cold forest, temperate land, dry land, warm
  forest.
- Walking speed is about 2.2 cells a second, so a walk around the world takes
  about an hour. All of these numbers live in `balance.ts`.

Drawing:

- Draw the ground in chunks around the character and bend it down with
  distance in the vertex shader, so the horizon curves like a planet of radius
  width / 2π. Far land fades into haze.
- A globe view shows the same map on a sphere: your towns as lights on the
  night side, and the parts you have explored. It is the map screen, and
  later what you see from a plane and a rocket.
- The sun's hour follows longitude in the drawing, so it is night on the far
  side. The rules keep one clock, at home.

This is a wrapped map drawn curved, not a true sphere. It was chosen because
the rules, the cells and the tests stay as they are. If a true sphere is
clearly better, say why in the plan for P1 before building.

What was explored is stored compactly, by chunk. Nothing is hidden by mist:
what you can see, you can see. The map fills in where you have been.

## 5. The character

- One person, drawn in the style of the helpers, a little larger.
- Their place, facing, layer and vehicle are part of the state and change only
  through actions. The drawing smooths between them.
- View: from above and behind, pulled back, with the character about a
  twelfth of the screen high. Pinch or wheel zooms from close to far, then out
  to the globe. Drag turns the view.
- Phone: a thumb stick appears where the left thumb lands. One button at the
  lower right does the nearest thing and names it: "Look closer", "Ride",
  "Dig here", "Go in". Tapping a building or the ground opens its sheet as
  today. Double tapping the ground walks there.
- Desktop: WASD or arrows, drag to turn, wheel to zoom, E for the nearest
  thing.
- The character cuts trees, breaks rock and mines by hand, blow by blow, and
  makes their own way over water (the owner, 22 December 2026: "no exploring no
  like minecraft style cutting trees"). Helpers keep the town going besides.
- Plans can be placed anywhere on screen.
- While the player is away the whole world stands still: nothing is made, eaten or lost (the
  owner, 2026-12-23: "its still idle game … when i come back i gat resoureces").

## 6. Recipes, parts and levels

- Every building and every vehicle is a recipe. A recipe has two to five
  parts. With all its parts, it can be built for materials, as a plan.
- A part has a name and a sentence, like a find. Parts lie at finds: ruins,
  wrecks, caves, camps, and with other peoples. The seed decides where.
- The recipe book replaces "Still to learn". It shows each known recipe, the
  parts held, and for each missing part a hint of the kind of place it lies:
  "in old stone, somewhere cold".
- The first recipes are known from the start: the buildings a new world has
  today.
- Today's insights stay as parts your people work out by doing. A study at
  the school can work out one missing part of a recipe already half found.
- Scouts keep working. They walk out, add to the map, and mark what they see
  with a question mark for you to visit. They cannot pick up parts.
- Other towns hold parts too, and trade them (section 10).

Knowing a recipe is not enough to build it. A recipe needs three things:

- **Parts:** all of them, found or traded.
- **Materials:** what it is made of. Higher levels need materials that only
  earlier levels make. A car needs metal. A plane needs fuel. A rocket needs
  alloys and fuel from works the player has built.
- **Tools and a place:** a building made for the job, which is a recipe
  itself: a workshop for a bike, a garage for a car, a shipyard, a hangar, a
  launch site.

The recipe book shows all three for every recipe, and what is still missing.
A rocket recipe traded for early stays a drawing until the rest exists.

Levels. Parts of each level lie where the vehicle before it can reach:

| Level | Where its parts lie | Reached | Opens, for example |
| --- | --- | --- | --- |
| 1 | A short walk from home | On foot | First buildings, bike |
| 2 | Across the home continent | Bike | Car, van, roads, workshop, boat |
| 3 | The seas and other continents | Boat, ship | Metal, engines, diving gear |
| 4 | Underground, high mountains, the ice | Shafts, car, ship | Electricity, plane |
| 5 | The sky and orbit | Plane | Rocket |
| 6 and up | Other planets | Rocket | What their peoples know |

Rules:

- No dead ends. On every seed, every part of a level can be reached with what
  the level before opens. A test checks this over many seeds.
- Two worlds differ in where things lie and in what order they are found.
- A recipe counts only if it lets the player do something new, reach
  somewhere new, or change how the world looks or lives. A building whose main
  effect is a faster rate does not count. At most one new recipe in five may
  be a producer or a store.

## 7. Vehicles and travel

| Vehicle | Goes | Speed, times walking | Carries |
| --- | --- | --- | --- |
| Bike | Land | 2 | A little |
| Car | Land, best on roads | 4 | Some |
| Van | Land, best on roads | 3 | A lot |
| Boat | Shallow water | 2 | Some |
| Ship | Any water | 4 | A lot |
| Plane | Air, lands on an airstrip | 12 | Some |
| Rocket | Other planets | | A lot |

- A vehicle is built at a building made for it, from its recipe, as a plan.
- Plans far from any store wait for a delivery. The player brings materials
  by vehicle, or lays a road to link the place. This is what carrying is for.
- A vehicle never strands the player. Out of fuel, it still moves slowly.
- Helpers may drive along roads the player laid, as drawing only.

## 8. Under the ground and the seas

Underground:

- The player digs only at dig sites: cave mouths, and shafts they build on
  rock or hills.
- A site leads down to a cave level under the same cells, with a depth of 1,
  2, 3 and so on. The seed decides which cells are open.
- In a cave the view is cut away from above. The player may dig into a solid
  cell beside an open one, a cell at a time.
- Deeper levels hold ore, crystals, lakes, ruins, heat. Mines are buildings
  placed there.

Seas:

- A boat is boarded at a dock. Wrecks and reefs are finds on the water.
- Diving gear opens the sea floor at dive sites, as a level like a cave.

## 9. Every planet is unique

There is no end of planets. A star map lists the systems seen. A system has
two to six planets and is made from the seed when first reached.

Each planet draws from the seed along separate lines:

- **Body:** size (ten minutes to two hours to walk around), pull (how high a
  jump goes, how vehicles handle), length of day, tilt (how strong the
  seasons are), moons, rings, the colour of its sun or suns.
- **Surface:** how much sea and what the sea is (water, ice, something
  stranger), the pattern of land (one great continent, a thousand islands, a
  world of canyons), where the climates lie, the style of its ground (mesas,
  spires, craters, dunes).
- **Life:** none, plants only, or creatures. Species are put together from
  kits of bodies, legs, heads, patterns and habits, so each planet has its
  own, with a field guide to fill.
- **People:** none, ruins only, one people or several. Their level may be far
  ahead of the player or far behind. Their temper, their look, what they
  value and how they run themselves all differ (sections 10 and 11).
- **Sky and weather:** colours, kinds of storm, lights in the sky.
- **One wonder:** something that exists only there, with a name: a canyon
  that sings in the wind, a forest that glows, a sea that freezes each night.
- **Its gift:** parts and materials found nowhere else. The reason to go.
- **Its trouble:** one thing that makes it hard, such as cold, storms or thin
  air. Getting ready for it is a recipe to complete first.

Rules:

- A test makes 1,000 planets and checks that no two share the same
  combination of the main lines.
- A sheet of twelve planets seen from orbit must look clearly different from
  one another. Look at it whenever the planet maker changes.
- Everything about a planet comes from its seed, so it is the same on every
  visit.

## 10. People who look after their own

Helpers in the player's town:

- When the player completes the recipe for a better level of a building, each
  helper who lives or works in one brings their own up to it, by themselves.
- Each helper has a pace from the seed: eager, steady or slow to change. Some
  start the same day, some many days later. So the town changes bit by bit,
  and not evenly.
- A helper's improvement is a plan like any other. It fills only after every
  plan the player placed, so it never takes what the player is saving for.
- The player can do it at once with "do this first", or tell the helper to
  leave the building as it is.
- Helpers never place a new building, never move one and never remove one.
- Their card says what they are doing and why: "Mira is rebuilding her hut as
  a cottage. She started as soon as she heard."

Other peoples:

- Other towns stand in the world from the start: one a bike ride from home,
  more on other continents, and on many other planets.
- Each people has a name, a look for its buildings, things it values and
  parts it holds. All of it comes from the seed and word lists.
- Their towns move forward as the player does. Each has its own lead or lag:
  some are a level ahead of the player, some reach a level days after the
  player did. Their level follows from the seed, the clock and the player's
  own progress, so it stays deterministic and costs almost nothing to run.
- A town looks its level. Coming back after a while, the player sees that it
  has changed.
- Towns ahead of the player hold parts the player lacks, and trade them for
  what they value. Towns behind can be taught a part, which speeds them up
  and makes them a better partner. Whom to trade with and whom to teach is
  the player's choice.
- Their towns are theirs. The player cannot build in them or remove them.
- They have speakers, elections and splits of their own (section 11), told to
  the player as news.

## 11. Purposes, elections, rebellion

Purposes:

- Every person has a purpose from the seed, in plain words: to see the sea,
  to build something tall, to raise a family somewhere quiet, to learn how
  the stars move. Purposes tie to what the game is about: exploring,
  building, learning, trading, settling.
- A person is content, restless or unhappy. It follows from their purpose,
  their home and work, and whether the town kept its promises. Their card
  says which, and why. The town panel says how many are each.
- Mood shows in the world: content people gather and decorate, restless ones
  stand about, unhappy ones stay away from work.

Elections:

- From 12 people on, the town holds an election every game year.
- Two or three people stand. Each makes one promise that comes from their
  purpose and that the player could keep: "A harbour before winter", "A
  school", "Leave the old forest standing".
- People vote by their own purposes. The player has one voice: back one
  candidate, or stay out.
- The winner is the town's speaker for the year. Their promise is what the
  town now wishes for. Keeping it makes people content. Breaking it makes
  them restless.
- The player is told when an election is called, who stands and who won.

Rebellion:

- When enough people have been unhappy for long enough, a group forms around
  one of them, with a name and one demand.
- The player is told at once.
- A rebellion starts as a strike. The group stops work and gathers in the
  open with banners. Their buildings stand idle.
- It ends when the player meets the demand, talks the leader round (a choice
  with different results), calls an early election, or lets them go.
- Left unsettled for a set number of days, the group leaves.

Leaving:

- A group that leaves walks to a place of its own and founds a town. It
  becomes one of the other peoples, with its own name, a look that grew out
  of the home town's, and its own pace.
- The buildings they left stay where they are, empty until others move in.
- People can also ask to leave in peace and settle somewhere new. The player
  may send them off with a load of supplies.
- The new town remembers how it left. One sent off well trades gladly. One
  that left in anger trades poorly for a while, and may turn against the
  player if things get worse (section 13).

Working together:

- Any two towns can join in one shared work: a bridge, a road between them,
  a ship, a rocket. Each side brings parts or materials. It is done sooner
  together, and both may use it.
- The player proposes it to a town's speaker, who agrees or not by what
  their people value and how the towns stand with each other.

News:

- A news tab lists what happened in the world: elections, rebellions, towns
  founded, towns reaching a level, shared works finished.

## 12. Directions

The game grows in more than one direction, and the direction changes from
time to time. Ten directions:

| Direction | What a run in it adds |
| --- | --- |
| Discovery | Places, creatures and sights to find and record |
| Society | How people live together: purposes, votes, laws, festivals |
| Learning | True things about the real world, learned by doing |
| Conflict | Danger, defence and fighting |
| Nature | Animals, plants, weather and land that act like real ones |
| Trade | Markets, routes, prices, deals between towns |
| Making | Freer building, crafts, the player's own designs |
| Travel | More ways to move and more reasons to go |
| Mystery | A story told in pieces across places and planets |
| Beauty | Things made only to be looked at or shown |

How directions are used is in section 18. The owner can name the next
direction at any time, for example "more combat next".

## 13. Conflict

The owner's words: "i would make it as you go, no peacufull mode, i mean as
world evolves.. so if you are good everythign is fine, otherwise some will
rrebel." And: "so you need t osetup defence and offeicnse for examplke, keep
roder."

There is no peaceful switch and no fixed enemy. Trouble comes from how the
player acts as the world evolves.

Standing:

- Every person and every town keeps a standing with the player.
- It rises when the player keeps promises, trades fairly, shares what they
  know, sends people off well and leaves what others hold dear alone.
- It falls when the player breaks promises, takes without giving, ignores
  what people lack, or spoils what a town voted to protect.
- Peoples differ in temper, from the seed. Some are patient, some quick to
  take offence. None starts as an enemy.
- A standing page shows how each town and person sees the player, and why.

If the player is good, everything is fine: no rebellion, no raid, open
markets, help when asked.

If not, trouble comes in steps, each one announced with its cause:

1. Words: people grow restless, a speaker warns, a town sends a complaint.
2. A strike or a rebellion in the player's own town (section 11).
3. People leave. Another town closes its market, then its roads.
4. Raids, and fighting.

- The news and the person's card always name the cause: "The promise of a
  harbour was not kept."
- Every step can be turned around by what the player then does. Standing is
  won back by acts.
- Nothing attacks a player who has done it no wrong. An animal defends its
  den only when the player goes in.
- Other towns can fall out with one another by the same rules. The player
  may be asked to take a side or to make peace.

Defence, offence and order are the player's to set up:

- **Defence:** walls, gates, watchtowers and guard posts, placed by the
  player. A town without them is easy prey once someone has cause.
- **Offence:** the player can raise a company from people whose purpose is
  to guard or to adventure, equip it from recipes, and lead it or send it:
  to break a blockade, to drive off raiders, or to strike first. Striking a
  town that did no wrong is allowed. Every town hears of it, and standing
  falls with all of them.
- **Order:** wardens keep order inside the town. A strike can be answered
  fairly, by meeting the demand, talking or calling a vote, or by force.
  Force works at once and costs standing with the whole town. Used often, it
  brings a larger rebellion.
- A guard or a warden is a job like any other. A person on guard makes
  nothing, so safety is paid for in working hands. How many to post is a
  real choice.
- A town cannot be wiped out, the player's or anyone's. It can be beaten,
  and it remembers.

When it comes to fighting:

- It is short and readable. On a phone it uses the thumb stick and the one
  button. Gear such as a shield or a bow is a recipe. Helpers whose purpose
  is to guard can come along.
- The player defends a town with what they build: walls, a watchtower,
  guards.
- A character who is beaten wakes at home or the nearest camp. What they
  carried stays where they fell, to be fetched.
- A damaged building stands idle until repaired, as a plan. It is never
  removed.
- There is always another way out: talking, trading, making amends.

These are starting rules. Shape the rest as the world evolves. Each Conflict
run may add to them, and logs why.

## 14. Learning

The owner asked for the game to be educational at times. The starting rules:

- Recipes follow real things. A bike's parts are a frame, wheels, a chain and
  pedals. A kiln's are a firebox, a chamber and a chimney. Each part's
  sentence says what it really does.
- The world follows simple real rules where it can: seasons from the planet's
  tilt, tides from its moons, water running downhill, rock in layers with
  real minerals, animals that eat one another, stars that turn overnight.
- The player learns by doing. For example: measuring a shadow in two towns
  at noon gives the size of the planet, as Eratosthenes did, and opens the
  globe view.
- Anything stated as true about the real world must be true, simple and well
  established. Invented things, such as another people's machines, are told
  as invented.
- A recipe can carry a short "How it works" card.

## 15. A new home

Step P0 sets the repository up. It changes nothing in how the game plays.

- Copy the files of `miharek/living-world` at its latest commit into this
  repository. Its history is not needed.
- Never push to `miharek/living-world` or change it from here.
- Rename everything that names the old game: the package, the page title,
  the manifest, the IndexedDB name, the localStorage keys and the service
  worker's cache name. Both games are served from the same origin,
  `miharek.github.io`, so shared names would make them overwrite each other's
  saves and caches. A test checks that no source file holds an old name.
- Set the Vite base path and the Pages deploy for this repository's address.
- Saves from Living World are not read. The save version starts again at 1,
  and the old migrations and their samples go.
- Remove `docs/REWORK.md`, `docs/LOOP.md` and `docs/EVOLVE.md`. Start
  `docs/DECISIONS.md` and `docs/PLAYTEST.md` afresh, each with one line
  saying which commit the code came from.
- Rewrite `README.md`, the summary of `SPEC.md` and the Direction and Pace
  sections of `CLAUDE.md` for this game, and put the rules from section 3 in
  place of the old hard rules.

## 16. Rules for everything

What things are for:

- Resources are a means. They buy abilities, places and a better town.
- Something worth saving for is always in sight: the next vehicle, the next
  site, the next recipe.

Always something to do:

- At any moment there are at least three things the player can do now without
  waiting, and one real choice where picking one thing gives up another.
  Check at minutes 5, 20, 60 and 180 of a new world.

Review the UX before anything ships, on a phone at 390 px, then desktop,
with screenshots:

- Find: can a player who was not told find it, and in how many taps?
- What: before they act, does the screen say what will happen?
- Why: when something waits, does the screen say why, right there?
- Next: is the next step clear?
- Fit: no cut-off text, touch targets at least 44 px, the thumb stick and the
  button never cover a sheet.
- Look: same style as the rest.

The owner should never have to ask where something is, what it does or why
something is happening.

Quality:

- 60 frames a second on a mid-range phone while walking through a town of 100
  buildings. Say the draw calls and triangles for each step.
- No straight tile edges. No message that the player cannot afford something.
  Every find has a name and a sentence. The resource bar stays.

## 17. Foundation

Four steps, in order. Each ends deployed, with a line telling the owner what
to try on a phone. Do not wait between them.

**P0. A new home.**

- Everything in section 15.
- Done when: typecheck, lint, tests and build pass in this repository's CI;
  the copy deploys at this repository's address and loads on a phone; the
  old-names test passes.

**P1. Walk the planet.** Deploy twice: first the walk alone, then the town.

- P1a: the planet's land, the bent ground, the character, the camera, the
  controls on phone and desktop, the globe view, the map that fills in.
- P1b: everything the town does today works on the planet: building, plans,
  helpers, stores, seasons, research, finds reached on foot, scouts.
- Done when: a test walks east around the world and arrives home; the map has
  no seam in a screenshot at the wrap; a new player can walk, build a hut and
  see helpers work within five minutes; frame rate holds.

**P2. Recipes and parts.**

- The recipe book, parts at finds, hints, levels 1 and 2 placed by the seed.
- Helpers improve their own buildings, each at their own pace (section 10).
- Done when: the no-dead-ends test passes on 40 seeds; the scripted player
  completes a level 1 recipe by walking; a test shows helpers' plans filling
  only after the player's, at different times.

**P3. Wheels and neighbours.**

- Bike, car, van, roads, deliveries to far plans.
- The first neighbouring town, a bike ride away: its people, its look, trade,
  teaching, and its level moving with the player's.
- Done when: a test builds a bike from its parts and reaches a level 2 part
  too far to be worth walking; a far plan fills after a delivery; a test
  trades for a part and sees the neighbour's level change over time.

## 18. The loop

After the foundation the game grows in runs.

A run:

- A run is three to five cycles with one aim, said in one line at its start:
  "After this run the player can sail to another continent."
- Runs alternate. A **frontier run** opens the next place on the list in
  section 19. A **direction run** deepens the world in one direction from
  section 12.
- Take the directions in turn. Do not repeat one until all ten have had a
  run, unless the owner names one.

At the start of a run, think of what else:

- Write ten ideas for it. At least five must be new: not in this file and not
  from the owner's examples. Draw on the real world, on history and science,
  and on what the game already has that could meet in a new way.
- Pick the three to five that best serve the point of the game. Put the rest
  under section 19.

A cycle:

1. Read this file, the last five log lines and any new message from the owner.
2. Plan in five lines or fewer, with the tests that will prove it.
3. Build the smallest version a player would notice. Tests first.
4. Review the UX as section 16 says, with screenshots.
5. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e` and
   `npm run build`, and show the result of each.
6. Commit, push to main, check the deploy, and say how you checked.
7. Update `SPEC.md` and `docs/DECISIONS.md`, add a log line (section 21) and
   print the count: `grep -c '^- \[shipped\]' docs/PLANET.md`

One cycle ships one addition: a new thing to build, a place or thing to find,
a way to travel, or a way the world lives. A change that is only a number, a
refactor or a document gets no log line.

At the end of a run:

- A full UX pass: play the real UI by taps as a new player, then on a late
  world. Give only the screenshots to a fresh subagent that has not seen the
  code. Ask what each screen is, what it would tap next and what it does not
  understand. Fix the top three findings.
- Check "always something to do" and the quality bars.
- Write three lines for the owner under section 20: what the game can do now
  that it could not before, what to try on a phone, and what comes next.

When things go wrong:

- A message from the owner comes first. Do it next and quote it in
  `docs/DECISIONS.md`.
- If an addition cannot ship in one cycle, cut it smaller.
- If the checks cannot be made to pass, revert, log `- [dropped]` with the
  reason, and take something else. After three in a row, stop and report.

Not for the loop. Write two lines under section 20 and take something else:

- Sound and music.
- Any server, account, shared world, or AI running in the game.
- A new runtime dependency.
- A change to the overall art style, or removing a feature.

## 19. Ideas to start from

A starting list, not an order and not a limit. Keep it current.

Frontier, in this order, then keep going:

1. The seas: boat, ship, wrecks, reefs, other continents and their towns.
2. Under the ground: dig sites, cave levels, mines.
3. The sky: plane, airstrip, the globe from the air.
4. Other planets: rocket, a second planet, the star map.
5. The sea floor, a station in orbit, a second star system, and on.

Discovery:

- A field guide the player fills by meeting each plant and creature.
- Things that happen rarely and can be missed: an eclipse, a comet, a great
  migration.
- Old roads under the grass that lead to buried towns.
- A bottle on the shore with a map to another shore.
- A record of firsts: first to cross the sea, first into a cave, with the day.
- Whales that pass the coast in one season, on a route the seed draws. Follow
  them and they lead to their feeding grounds, far out at sea.
- Bats that pour out of a cave mouth at dusk in a long dark ribbon, seen from
  far off: a sign of a cave, as clouds and birds were signs of land.
- A cairn that points: as the Inuit built inuksuit, a stone figure whose arm
  shows the way to the next one, and the last to water, a pass or a cave.
- Fossil beds where rock meets the sea: an ammonite, a trilobite, a fern
  pressed in coal, each told as what it was on Earth, on a field guide page
  for things long gone.
- Lights in the sky on clear winter nights, seen only past the cold forest:
  the walk north is the way to see them.

Society:

- Section 11 comes first.
- Laws the town votes on, each with a cost: protect the old forest, and no
  one may clear it.
- Festivals that follow from what the town did that year.
- Families, children who grow up with purposes of their own, people who
  move between towns.
- Towns that join in a league, with a shared speaker.
- An apprentice: someone with a calling teaches it to a housemate over a season.
- A town meeting at the long hall, where two neighbours want one field for different things and
  the player settles it, as village moots did.
- A shared meal at a campfire: whoever walks along tells a story that names a real place.
- Keepsakes: each person brings one thing home from their journey, shown in their house.
- Two people who fell out, mended by walking somewhere together.
- A yearly vote with promises, a strike over a broken one, and people leaving to found a town
  (section 11) are the next cycles of this run.
- An envoy: a helper who goes to live in another town for a season. While
  they stay, its standing cannot fall below wary, and they come home with its
  news.

Learning:

- Simple machines as the first recipes: lever, wheel, pulley, each used.
- Finding the way by the stars, then by a compass the player makes.
- Other peoples' words, learned a few at a time. Knowing more gets better
  trades.
- Locks in ruins that open with a little logic or arithmetic.
- A weather station that lets the player read tomorrow's sky.
- A lead line with tallow in its foot: a sounding reads the depth and brings
  up the sea bed, sand, shell or mud, and marks it on the chart.
- Tally sticks: a debt or a promise notched on a stick split in two, one half
  for each side, so neither can change it alone. The standing page shows them.
- Rock in layers: each cave level's walls show a real stratum, sandstone,
  limestone, a coal seam, granite, with a card on how it was laid down. Coal
  burns hotter than wood in the furnace.
- Stars by latitude: walk south and the pole star sinks and new stars rise,
  as sailors read how far north they were from its height.
- Gossan: a rust-red crust on the ground where water has weathered the ore
  below. Prospectors read it to know where to sink a shaft, and so can the
  player.

Conflict:

- A town the player wronged closes its market, then blocks the road, and can
  be won back.
- Two other towns fall out, and each asks the player to take its side.
- A beast that defends its den when the player goes in. It can be fought,
  fed or slipped past.
- A town that left in anger and can be made a friend again.
- An old machine in a ruin that wakes when its part is taken.
- A sparring ground where guards and the player practise.
- Laws on what wardens may do, voted by the town.
- A company that returns with stories, and with people changed by them.
- Word travels at the pace of a rider or a ship: a wrong done to one town
  reaches the others days later, by how far off they are, and amends sent
  first soften it.
- Watchtowers in sight of one another as a beacon chain: a fire lit at the
  far one carries a warning home in moments, and maps the land between.
- A ditch and bank dug round the town from cleared cells, as the old hill
  forts were: the cheapest first wall.

Nature:

- Animals with habits: herds that move with the seasons, hunters that follow.
- Forests that spread and burn and grow back. Rivers that flood in spring.
- Riding: a tamed animal before the bike.
- Land that answers what is done to it: fell the forest and the deer go.
- A volcano that warns for days before it wakes.
- Tides set by the moon. At low water a causeway or a wreck's ribs show on
  the flats, to be reached on foot before the sea comes back.
- A reef that gives fish and shell, and fades if it is fished too hard.
- A cave lake with blind white fish and pale crickets, things that live only
  in the dark, for the field guide.

Trade:

- A market in each town where prices follow what that town lacks.
- Routes the player sets, driven by helpers along roads and sea lanes.
- A town that grows known for one thing, by what the player chose to make.
- Deals with a speaker that last a year and can be kept or broken.
- A harbour on another continent, built from goods the ship carries there:
  the first plan the player places away from home's land.
- A fair day in each town when the market peace holds: no grievance is
  pressed, and amends cost half.

Making:

- Paths, fences, bridges, gardens and lamps placed at any angle.
- A home of the character's own to furnish.
- Canals and tunnels dug along a line the player draws.
- A monument the player designs from pieces, which the town remembers.
- A pump for the flooded deep levels. The first steam engines, Newcomen's of
  1712, were built to pump water out of mines; one here does the same.

Travel:

- A train on rails the player lays. A cable car up a mountain.
- Signposts and a compass. A lighthouse that guides ships home.
- Stations the player has built, between which travel is quick.
- An airship that drifts with the wind.
- Currents and trade winds the seed lays across the seas. A boat going with
  them goes faster; a bottle dropped in one comes ashore where it leads.
- An underground river, followed through the dark, that comes out at a
  spring on the far side of a mountain: a way through, not over.

Mystery:

- An older people left traces on many planets. Each planet adds a piece.
- A signal that repeats in the night sky, traced to its source.
- Cave paintings that show a place the player has not found yet.
- A song a neighbour town sings that names three places in order. Walk them
  in that order and a fourth, on no map, is there.

Beauty:

- A way to take a picture of the world as a postcard to keep or share.
- Weather with moods: a low golden evening, a clear night after rain.
- A garden that changes through the year.
- A glory from a lookout: with the sun low behind and cloud below, the
  player's own shadow stands in a ring of colour, the Brocken spectre.

## 20. For the owner

Run 1, the seas (18 December 2026):
- New: a shipyard, a boat on the shallows, wrecks and reefs with parts found only at sea, a ship for deep water, signs of land to sail by, landfalls, and a second people across the sea.
- Try on a phone: make the boat at a shipyard, row to a gold marker over a wreck, then make the ship and sail the way the compass sign points until the Landfall toast shows.
- Next: a Conflict run (section 13): standing with each town, and what follows when it falls.

Run 2, conflict (18 December 2026):
- New: each town has its own named ground inside boundary stones, a standing with you that moves with what you do and always names the cause, complaints and a closed market when you wrong it, amends to win it back, each helper's own standing, and a watchtower with a guard as a job.
- Try on a phone: ride to the neighbour town, chop a tree inside its stones and read the toast, open the World panel's Standing, then tap Visit and Make amends.
- Next: run 3, under the ground, then a Discovery run.

Run 3, under the ground (18 December 2026):
- New: cave mouths and lantern-lit caves, digging a cell at a time, ore seams and tin found only below, old workings with level 4 parts, a mine that works while you are away, and a safety lamp that opens a deeper level past the firedamp.
- Try on a phone: ride to a dark arch on a grey hill, tap Go in, dig through to the timber props and Look closer for the wire gauze, then make the safety lamp and go down to the Crystal Hall.
- Next: a Discovery run: a field guide, rare sights and a record of firsts.

## 21. Log

One line for each shipped step or cycle, newest last, in this form:

`- [shipped] date · P0, or run and direction · what the owner can try · commit`
- [shipped] 2026-12-17 · P0 · open miharek.github.io/living-planet on a phone: the old island game loads under its new name, with saves of its own · 9f9d7f2
- [shipped] 2026-12-17 · P1a · open miharek.github.io/living-planet on a phone: walk the explorer with your left thumb, drag to look, pinch all the way out to see the whole planet · b7b9917
- [shipped] 2026-12-17 · New core 1, gather by hand · walk to trees and tap Chop for wood until your first hut goes up; come back later to see the stumps grown back · c924d3f
- [shipped] 2026-12-17 · New core 2, crafting · tap Recipes, make a stone axe and see a chop bring twice the wood, then set down a workbench · 3e2ffdf
- [shipped] 2026-12-17 · New core 3, the night · stay out until dusk and watch Warm turn Cold; set down a campfire and stand by it, press Eat when hungry · 95c2bf9
- [shipped] 2026-12-17 · New core 4, machines · with a pickaxe, Mine a rust-stained boulder, set down a furnace near home and a drill on the vein, leave and read the away report · 77ac7d6
- [shipped] 2026-12-17 · New core 5, homes you walk into, with review fixes · upgrade a hut to a cottage, walk in by the door and see the roof come off, the beds and the hearth · ee8088f, 13e6a0d
- [shipped] 2026-12-17 · P1b · walk 10 to 15 cells from home and tap the ground: you can build there, and the journal says "Found by you" · 1f38438
- [shipped] 2026-12-17 · P2 · open Recipes, read the bike's hints and walk the way they point to find its frame, wheels and chain · ab14c40
- [shipped] 2026-12-17 · P3a, the bike · make the bike at a workshop, tap Ride and feel the speed, get off at a mountain and walk on · bc73a94
- [shipped] 2026-12-17 · P3b, car, van, roads · make a garage and a car, tap Lay road while driving, then load the van and drive it to a far plan · 0d23446
- [shipped] 2026-12-17 · P3c, the first neighbour town, with review fixes · ride the way the smoke rises until a toast names the town, tap Visit and trade twice · 9092e39, 4a05fa0
- [shipped] 2026-12-18 · Run 1 seas, cycle 1 · set down a shipyard on the shore, make the boat, tap Ride the boat and row out until the water turns dark · 0bd7c33
- [shipped] 2026-12-18 · Run 1 seas, cycle 2 · row to a gold marker over a broken hull or a pale reef and tap Look closer for a part found only at sea · 95fe74a
- [shipped] 2026-12-18 · Run 1 seas, cycle 3 · make the ship, sail the way the sign under the title card points until the Landfall toast shows · 9f5e228
- [shipped] 2026-12-18 · Run 1 seas, cycle 4, with the end-of-run fixes · walk inland on the new land to the white town, tap Visit and trade for the spring steel · 629a169, 25c1986
- [shipped] 2026-12-18 · Run 2 conflict, cycle 1 · ride to the neighbour town, chop a tree inside its ring of grey stones, read the toast, then open the World panel's Standing · 58b6564
- [shipped] 2026-12-18 · Run 2 conflict, cycle 2 · keep chopping in its ground until its market closes, then tap Visit, read why and tap Make amends · 6ff97ae
- [shipped] 2026-12-18 · Run 2 conflict, cycle 3 · raise a hut, then pull down the woodcutter, and read who turned warm or restless and why on their cards · 010762b
- [shipped] 2026-12-18 · Run 2 conflict, cycle 4, with the end-of-run fixes · find the lookout platform and ladder, set down a watchtower and post a guard on it · af54242, b05eda5
- [shipped] 2026-12-18 · Run 3 underground, cycle 1 · ride to a dark arch on a grey hill, tap Go in and walk the lantern-lit cave, then Go out · c7abe40
- [shipped] 2026-12-18 · Run 3 underground, cycle 2 · in a cave with a pickaxe, Dig here through to the timber props and Look closer for the wire gauze; Mine a glinting wall for tin · 49f1f9f
- [shipped] 2026-12-18 · Run 3 underground, cycle 3 · by a glinting wall, open Recipes and set down a mine, then come back later and read the away report · d60e39b
- [shipped] 2026-12-18 · Run 3 underground, cycle 4, with the end-of-run fixes · make the safety lamp, stand on the hole with the ladder, tap Go down and walk to the Crystal Hall · 7d95c29, 1fd7409
- [shipped] 2026-12-22 · The owner asks for a new look · open the game on a phone and walk round your town: shingled roofs, timber frames, leaves and grass, then zoom in on a house and a villager · 1c2208c
- [shipped] 2026-12-22 · Run 4 society, cycle 1 · tap a home, ask someone along, and walk the way the title card says until their wish comes true · f930733
- [shipped] 2026-12-23 · Run 5 by hand, cycle 1 · hold the button at a tree by a river till it says Fell it over the water, then walk across the trunk; drop stones or make a raft where it is too wide · 3641d92
- [shipped] 2026-12-23 · Run 5 by hand, cycle 2 · walk away from home, fill your hands, tap Pack and push wood onto stone; back at camp tap Put it all down · e0355e3
- [shipped] 2026-12-23 · Run 5 by hand, cycle 3 · set down a furnace, carry ore and wood to it, tap Work the furnace and hold the heat in the gold · c82c8de
- [shipped] 2026-12-23 · Run 5 by hand, cycle 4 · tap a tree across the water and watch the way round, tap the ground to walk there · a7554f8
- [shipped] 2026-12-23 · Run 5 by hand, cycle 5 · open Pack, choose Build, pick the hut, then tap where it goes · a7554f8
- [shipped] 2026-12-23 · Run 5 by hand, cycle 6 · point the mouse at a tree and click it, then close the game and come back: nothing has moved · 0f25010

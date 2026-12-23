import { people, whoAt } from './render/life';
import { computed, effect, signal } from '@preact/signals';
import { h, render } from 'preact';
import {
  BAG,
  BUILDING_NUMBERS,
  AUTOSAVE_SECONDS,
  PLAY_GAP_SECONDS,
  CAVES,
  CUT,
  CUTTING,
  DAY_SECONDS,
  START_HOUR,
  LOW_FOOD_MINUTES,
  PEOPLE,
  SIGHT_GLIMPSE,
  TOWNS,
  VEHICLES,
  VIEW,
} from './balance';
import { createScene, type Find } from './render/scene';
import { fromSave, toSave } from './save/format';
import { keepUnreadable, readSave, writeSave, writeSaveNow } from './save/storage';
import {
  apply,
  cannotRide,
  cannotSearch,
  cannotSearchBelow,
  vehicleNear,
  type Action,
} from './sim/actions';
import { advance, effectiveRates, wellFed } from './sim/economy';
import { resume } from './sim/away';
import { cannotEat, dawnCame, localHour, worn } from './sim/night';
import { glowAt } from './render/lighting';
import { newWorld, type State } from './sim/state';
import { clock, nights, season } from './sim/time';
import {
  disc,
  frontier,
  key,
  natural,
  revealed,
  revealedTiles,
  terrain,
  worldName,
} from './sim/world';
import { atCamp, places, stacks } from './sim/bag';
import { bridgeAhead, crossed, fallsOver, stepAhead } from './sim/cross';
import { cannotStrike, cutAt, cuttable } from './sim/cut';
import { wayTo } from './sim/way';
import { residents, WISHES } from './sim/wishes';
import {
  article,
  BUILDINGS,
  builtAt,
  canBuild,
  caps,
  idle,
  nameOf,
  type BuildingId,
} from './sim/buildings';
import { farOff, planAt, planCost } from './sim/plans';
import { findAt, findHere, placeAt, sightAt, siteOf } from './sim/finds';
import {
  cannotGather,
  HAND,
  isSpent,
  kindAt,
  nearestGather,
  spentNow,
  yieldOf,
} from './sim/gather';
import { craftSpot, lootAt, lootLine, missing, RECIPES, type RecipeId } from './sim/recipes';
import { haulVerb } from './sim/roads';
import { outletOf, veinAt, VEINS } from './sim/machines';
import {
  below,
  caveMouthAt,
  cannotDig,
  cannotGoIn,
  cannotGoOut,
  cannotGoUp,
  downNear,
  FIREDAMP,
  cavesNear,
  depthOf,
  mouthNear,
  openAt,
  seamAt,
  sightBelowAt,
  WORKING,
} from './sim/caves';
import {
  bondOf,
  groundNote,
  homesOf,
  standingOf,
  stonesOf,
  townLevel,
  townLine,
  townName,
  townsfolk,
  visiting,
} from './sim/neighbour';
import { foundLine, landName, personAt, placeLine, placeName } from './sim/names';
import { wordOf } from './sim/people';
import { landmassOf } from './sim/sea';
import { INSIGHTS, unlocked } from './sim/insights';
import { AGE_NAMES, type Age } from './sim/lean';
import { RESOURCES, type Placed, type Resource } from './sim/state';
import { loadSettings, saveSettings } from './save/settings';
import { exportText } from './save/transfer';
import { Game } from './ui/Game';
import type { Placing } from './ui/Pack';
import type { Pop } from './ui/Pops';
import { ageText, capital, effectText, listOf, seasonNews } from './ui/text';
import './ui/style.css';

const params = new URLSearchParams(location.search);
// Time belongs to the game. Only the test build (VITE_TEST_HOOKS=1, never deployed) lets
// screenshots and tests open a fresh world with ?seed=, start its clock at ?hour= and stop
// time with ?still.
const hooks = import.meta.env.VITE_TEST_HOOKS === '1';
const still = hooks && params.has('still');
const fresh = hooks && params.has('seed');

function freshWorld(): State {
  const seed = fresh ? Number(params.get('seed')) : crypto.getRandomValues(new Uint32Array(1))[0]!;
  const startHour = hooks && params.has('hour') ? Number(params.get('hour')) : START_HOUR;
  const world = newWorld(seed);
  // Tests about later play may open a world with stock in, as ?wood=60&stone=10.
  for (const res of RESOURCES)
    if (hooks && params.has(res)) world.resources[res] = Number(params.get(res));
  // And tests about the night may open with the explorer cold or hungry, as ?warmth=0.2.
  for (const part of ['warmth', 'fullness'] as const)
    if (hooks && params.has(part)) world.body[part] = Number(params.get(part));
  return advance(world, ((((startHour - START_HOUR) % 24) + 24) % 24) * (DAY_SECONDS / 24));
}

/** The saved world as it was left, or a fresh one, and what to tell the player. */
async function load(): Promise<{ world: State; notice: string | null }> {
  const raw = fresh ? null : await readSave();
  if (raw == null) return { world: freshWorld(), notice: null };
  try {
    const saved = fromSave(raw);
    return { world: resume(saved.state, (Date.now() - saved.savedAt) / 1000), notice: null };
  } catch (e) {
    keepUnreadable(raw);
    const notice = `${(e as Error).message}. A new world has begun, and the old save is kept.`;
    return { world: freshWorld(), notice };
  }
}

const loaded = await load();
const state = signal(loaded.world);
const selected = signal<{ x: number; y: number } | null>(null);
/** What a tap on land places, or 'look' to open its sheet; null when a tap does the thing tapped. */
const placing = signal<Placing | null>(null);
/** The tree, rock or water tapped, walked to and worked until it is down; null when done. */
const job = signal<{ x: number; y: number } | null>(null);
/** A person tapped on the map, by their place in the list of people. */
const who = signal<number | null>(null);
const notice = signal<string | null>(null);
const toasts = signal<string[]>(loaded.notice ? [loaded.notice] : []);
const pops = signal<Pop[]>([]);
const settings = signal(loadSettings());
effect(() => saveSettings(settings.value));
const intro = signal(!settings.peek().introSeen && !still);
effect(() => {
  if (!intro.value && !settings.peek().introSeen)
    settings.value = { ...settings.peek(), introSeen: true };
});
effect(() => {
  const motion = settings.value.reducedMotion;
  const reduce = motion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.toggle('reduce-motion', reduce);
});

let popId = 0;
/** How far above the last a pop made right after it stands, in pixels. */
const POP_STACK = 26;

function popAt(at: { x: number; y: number }, text: string) {
  // Kept on screen, as a cell in reach may lie just past its edge.
  const x = Math.min(Math.max(at.x, 110), innerWidth - 110);
  // One made right after another stacks above it rather than over it.
  const y = Math.max(at.y, 140);
  const under = pops.value.filter((p) => Math.abs(p.x - x) < 120 && p.y > y - 120).length;
  const pop = { id: ++popId, text, x, y: y - under * POP_STACK };
  pops.value = [...pops.value, pop];
  setTimeout(() => (pops.value = pops.value.filter((p) => p !== pop)), 1400);
}

/** What a move brought in: "+3 wood", or nothing. */
const gained = (before: State, after: State) =>
  RESOURCES.filter((r) => after.produced[r] > before.produced[r])
    .map((r) => `+${Math.round(after.produced[r] - before.produced[r])} ${r}`)
    .join(' ');

/** Says once that a store was just filled by hand. */
function sayFull(before: State, after: State) {
  const cap = caps(after);
  const filled = RESOURCES.filter(
    (r) => after.resources[r] >= cap[r] && before.resources[r] < cap[r],
  );
  if (filled.length)
    toasts.value = [
      ...toasts.peek(),
      `${capital(listOf(filled))} storage is full.${filled.every((r) => r in BUILDING_NUMBERS.storehouse.storage) ? ' A storehouse holds more.' : ''}`,
    ];
}

/** Whether every place in the bag holds a full stack. */
const laden = (s: State) =>
  stacks(s.bag).reduce((n, { n: held }) => n + held, 0) >= places(s) * BAG.stack;

/** Says once that nothing more can be carried, and what to do about it. */
function sayHands(before: State, after: State) {
  if (laden(after) && !laden(before) && !atCamp(after))
    toasts.value = [...toasts.peek(), 'Your hands are full. Carry it back to camp.'];
}

/** Says what the explorer picked up off the ground on a walk or with a blow. */
function pickedUp(before: State, after: State) {
  const got = gained(before, after);
  if (!got) return;
  popAt(view.screenOf(after.me.x, after.me.y), got);
  sayFull(before, after);
  sayHands(before, after);
}

/** The only way the game state changes on a player's move. */
function act(action: Action) {
  const before = state.value;
  const result = apply(before, action);
  // Saved at once, so a move is kept even if the page closes right after it.
  if (result.ok) {
    state.value = result.state;
    saveNow();
  }
  notice.value = result.ok ? null : result.reason;
  // The button pressed may be gone once the sheet redraws; focus goes back to the map
  // rather than the page, so the keyboard carries on from the tile it was on.
  requestAnimationFrame(() => {
    if (document.activeElement === document.body)
      document.querySelector<HTMLElement>('#scene canvas')?.focus({ preventScroll: true });
  });
  // New land is the reward for exploring: close the sheet so it shows.
  if (result.ok && action.type === 'explore') selected.value = null;
  // Turned back by firedamp: said every time, and the sheet there says what the way needs
  // (run 3, cycle 4). The first time the journal's toast says it.
  if (action.type === 'go-down' && depthOf(state.value) === 1) {
    if (!result.ok && result.reason === FIREDAMP.said)
      toasts.value = [FIREDAMP.said, ...toasts.peek().filter((t) => t !== FIREDAMP.said)];
    const d = downNear(before, before.me.x, before.me.y);
    if (d) selected.value = d;
  }
  if (
    result.ok &&
    (action.type === 'gather' ||
      action.type === 'search' ||
      action.type === 'clear' ||
      action.type === 'craft')
  ) {
    const { x: cx, y: cy } = action.type === 'craft' ? before.me : action;
    const at = view.screenOf(cx, cy);
    const text =
      action.type === 'craft'
        ? 'grow' in RECIPES[action.recipe].makes
          ? 'Your helpers know it now'
          : `${RECIPES[action.recipe].name} made`
        : gained(before, result.state);
    popAt(at, text);
  }
  // A store filled by hand is said once, as the button then moves on to other cells.
  if (result.ok && action.type === 'gather') {
    sayFull(before, result.state);
    sayHands(before, result.state);
  }
  // A part or a recipe found has its name and its sentence (docs/PLANET.md section 16).
  const loot = result.ok && action.type === 'search' && lootAt(before, action.x, action.y);
  // It is said now, before anything waiting, as it is the moment's news.
  if (loot) {
    // Said with the place it lay in: "The Heron Wreck held a ship's keel: ...".
    const { x: lx, y: ly } = action as { x: number; y: number };
    const where = depthOf(before)
      ? 'The old working'
      : placeName(before, findAt(before, lx, ly)!, lx, ly);
    const told = lootLine(loot);
    const line = `${where} held ${told[0]!.toLowerCase()}${told.slice(1)}`;
    toasts.value = [line, ...toasts.peek().filter((t) => t !== line)];
  }
  // An old working with nothing more in it is still named and told of (screen rule 3).
  if (result.ok && action.type === 'search' && depthOf(before) && !loot)
    toasts.value = [`${WORKING.name}. ${WORKING.said}`, ...toasts.peek()];
  // A wrong done in a town's ground is said with its cause, once a move (run 2, cycle 1), and
  // so is each step of trouble it brings, and amends made (run 2, cycle 2).
  if (result.ok)
    TOWNS.forEach((_, t) => {
      const fresh = bondOf(result.state, t).acts.filter((a) => !bondOf(before, t).acts.includes(a));
      const name = townName(before, t);
      const word = standingOf(result.state, t).word;
      const wrong = fresh.findLast((a) => a.delta < 0);
      const lines = [
        ...(wrong
          ? [
              // "Still" when the wrong did not change their word, so it never reads as a reward.
              `${wrong.cause} ${name} will hear of it. ${standingOf(before, t).word === word ? `They are still ${word} with you.` : `Now they are ${word} with you.`}`,
            ]
          : []),
        ...fresh.filter((a) => a.delta === 0).map((a) => a.cause),
        ...fresh
          .filter((a) => a.cause === 'Amends made.')
          .map(() => `Amends made. ${name} is ${word} with you again.`),
      ];
      for (const line of lines) toasts.value = [line, ...toasts.peek().filter((l) => l !== line)];
    });
  // A helper whose word for the player changes says so, with the cause (run 2, cycle 3).
  if (result.ok) {
    const after = result.state;
    // A home pulled down moves its people's standing to their new home.
    const gone = Object.keys(before.people).find((k) => !after.people[k]);
    for (const [at, n] of Object.entries(after.people)) {
      if (n === before.people[at]) continue;
      const from = before.people[at] || !gone ? at : gone;
      const was = before.people[from];
      const word = wordOf(n.standing);
      if (wordOf(was?.standing ?? PEOPLE.standing.start) === word) continue;
      const cause = n.acts.at(-1)!.cause;
      const line = `${whoAt(before, from)} is ${word} with you: ${cause[0]!.toLowerCase()}${cause.slice(1)}`;
      toasts.value = [line, ...toasts.peek().filter((l) => l !== line)];
    }
  }
  // Big moments are said in words, not only by a section going (end-of-run review).
  const said = result.ok && bigMoment(before, result.state, action);
  if (said) toasts.value = [said, ...toasts.peek()];
}

/** A line for a trade, a recipe learned or a vehicle made, or null. */
function bigMoment(before: State, after: State, action: Action): string | null {
  if (action.type === 'trade') return `Traded. ${lootLine(action.loot)}`;
  const learned = after.recipes.find((r) => !before.recipes.includes(r)) as RecipeId | undefined;
  if (action.type === 'learn' && learned)
    return `You learned the ${RECIPES[learned].name.toLowerCase()}. It is in your recipes now.`;
  const made = action.type === 'craft' && RECIPES[action.recipe].makes;
  if (made && 'tool' in made && made.tool in VEHICLES)
    return `Your ${RECIPES[action.recipe].name.toLowerCase()} is ready beside you. Tap Ride to get on.`;
  return null;
}

/** Set once this world is being replaced, so nothing saves over the new one. */
let leaving = false;
function save(now = Date.now()) {
  if (leaving) return;
  void writeSave(toSave(state.value, now));
}
function saveNow() {
  if (leaving) return;
  const snapshot = toSave(state.value, Date.now());
  writeSaveNow(snapshot);
  void writeSave(snapshot);
}

/** Puts another world in this one's place, in both stores, and starts it. */
async function replace(next: { state: State; savedAt: number } | 'new') {
  leaving = true;
  const world = next === 'new' ? { state: freshWorld(), savedAt: Date.now() } : next;
  const snapshot = toSave(world.state, world.savedAt);
  writeSaveNow(snapshot);
  await writeSave(snapshot);
  location.replace(location.pathname);
}

const view = createScene(
  document.getElementById('scene')!,
  state.value.seed,
  state.value.origin,
  (tile, prop) => tapped(tile, prop),
  // Stopped time in tests stops the water too, so frames come only when something changes.
  !still,
  (i) => {
    who.value = i;
    selected.value = null;
  },
  (down) => press(down),
  (tile, prop) => aimWord(tile, prop),
);
// Escape closes the tile sheet; an open dialog handles its own Escape.
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) selected.value = null;
});
// Screenshots and tests make moves through the same door as the UI, find tiles on screen,
// and read the world, which the main screen no longer counts out.
if (hooks)
  Object.assign(window, {
    act,
    screenOf: view.screenOf,
    zoom: view.zoom,
    props: view.props,
    peek: () => state.peek(),
  });

// A landmark is a moment: said when it stands, however its plan was finished.
const buildings = computed(() => state.value.buildings);
let standing = new Set(buildings.peek().map((b) => b.type));
effect(() => {
  const now = buildings.value;
  const news = now.filter((b) => !standing.has(b.type)).map((b) => BUILDINGS[b.type].news);
  standing = new Set(now.map((b) => b.type));
  const told = news.filter((n): n is string => n !== undefined);
  if (told.length) toasts.value = [...toasts.peek(), ...told];
});

// Each insight gets a toast as it is found; only
// what it unlocks is said with it: numbers stay off the main screen (screen rule 2).
const insights = computed(() => state.value.insights);
let known = insights.peek();
effect(() => {
  const now = insights.value;
  const fresh = INSIGHTS.filter((i) => now.includes(i.id) && !known.includes(i.id));
  known = now;
  if (fresh.length)
    toasts.value = [
      ...toasts.peek(),
      ...fresh.map((i) => ('unlock' in i.effect ? `${i.toast} ${effectText(i.effect)}` : i.toast)),
    ];
});

// The neighbouring towns (P3c, run 1 cycle 4): each met once, with its name and its sentence,
// as every find is; and news when one grows, once met.
// Joined into a string, so an effect runs only when one changes.
const met = computed(() =>
  TOWNS.map((_, t) => (bondOf(state.value, t).met === null ? '0' : '1')).join(''),
);
let metBefore = met.peek();
effect(() => {
  const s = state.peek();
  const now = met.value;
  const fresh = TOWNS.flatMap((_, t) => (now[t] === '1' && metBefore[t] !== '1' ? [t] : []));
  if (fresh.length)
    toasts.value = [
      ...toasts.peek(),
      ...fresh.map((t) => `You found ${townName(s, t)}. ${townLine(s, t)}`),
    ];
  metBefore = now;
});
const townGrown = computed(() => TOWNS.map((_, t) => townLevel(state.value, t)).join());
let grownBefore = townGrown.peek().split(',').map(Number);
effect(() => {
  const s = state.peek();
  const grown = townGrown.value.split(',').map(Number);
  const news = grown.flatMap((level, t) =>
    level > grownBefore[t]! && bondOf(s, t).met !== null
      ? [`${townName(s, t)} has grown: new homes stand around its hall.`]
      : [],
  );
  if (news.length) toasts.value = [...toasts.peek(), ...news];
  grownBefore = grown;
  view.setTown(
    TOWNS.map((_, t) => ({
      look: t,
      homes: homesOf(s, t),
      folk: townsfolk(s, t),
      stones: stonesOf(s, t),
    })),
  );
});
/** The town the explorer is in, for the Visit button, or null (P3c). */
const visit = computed(() => {
  const s = state.value;
  const t = depthOf(s) ? null : visiting(s);
  return t === null ? null : { town: t, name: townName(s, t) };
});

// The first step on a land across the sea: its name and its sentence (run 1, the seas).
const landfalls = computed(() => state.value.landfalls);
let landed = landfalls.peek().length;
effect(() => {
  const now = landfalls.value;
  const s = state.peek();
  const lines = now.slice(landed).map((l) => {
    const { name, line } = landName(s.seed, landmassOf(s, l.x, l.y) ?? 0);
    return `Landfall: ${name}. ${line}`;
  });
  landed = now.length;
  if (lines.length) toasts.value = [...lines, ...toasts.peek()];
});

// Stores taken at night by a wronged town, said with the cause (run 2, cycle 4). None can be
// taken while away, so these only come in play.
const pilfers = computed(() => state.value.pilfers);
// One taken this very night, as the game opened, is said too.
let pilfered = nights(state.peek()) - 1;
effect(() => {
  const fresh = pilfers.value.filter((p) => p.night > pilfered);
  pilfered = pilfers.value.at(-1)?.night ?? pilfered;
  if (fresh.length) toasts.value = [...fresh.map((p) => p.line), ...toasts.peek()];
});

// A toast for each place a scout comes upon, naming who found it (REWORK R3).
const passing = new Set<string>();
const journal = computed(() => state.value.journal);
let noted = journal.peek().length;
effect(() => {
  const now = journal.value;
  const fresh = now.slice(noted);
  noted = now.length;
  if (!fresh.length) return;
  // Places seen on the way stand aside: one not yet shown gives way to newer ones, and a line
  // already waiting is not queued twice, so a long ride leaves no backlog.
  const s = state.peek();
  // Every find has a name and a sentence (docs/PLANET.md section 16).
  const lines = fresh.slice(-3).map((e) => {
    // A sight below is named from the cave (run 3, cycle 2).
    const deep = e.depth && sightBelowAt(s, e.depth, e.x, e.y);
    if (deep === FIREDAMP) return FIREDAMP.said;
    if (deep)
      return `You found ${deep.name.replace(/^The /, 'the ')}, deep in the cave. ${deep.said}`;
    return `${foundLine(s, e)} ${placeLine(s, placeAt(s, e.x, e.y)!, e.x, e.y)}`;
  });
  const queue = toasts.peek().filter((t, i) => i === 0 || !passing.has(t));
  lines.forEach((l) => passing.add(l));
  toasts.value = [...queue, ...new Set(lines.filter((l) => !queue.includes(l)))];
});

// A toast as each helper starts on their own building (docs/PLANET.md section 10).
const works = computed(() => state.value.works);
let begun = new Set(works.peek().map((w) => `${w.x},${w.y},${w.to}`));
effect(() => {
  const now = works.value;
  const s = state.peek();
  const fresh = now.filter((w) => !begun.has(`${w.x},${w.y},${w.to}`));
  begun = new Set(now.map((w) => `${w.x},${w.y},${w.to}`));
  const lines = fresh.flatMap((w) => {
    const b = s.buildings.find((o) => o.x === w.x && o.y === w.y);
    if (!b) return [];
    const into = article(nameOf({ ...b, level: w.to })).toLowerCase();
    return [
      `${personAt(s.seed, b.x, b.y)} is rebuilding the ${nameOf(b).toLowerCase()} as ${into}.`,
    ];
  });
  if (lines.length) toasts.value = [...toasts.peek(), ...lines.slice(-3)];
});

// Who walks along, for their button and to be drawn behind the explorer (sim/wishes.ts).
const mate = computed(() => {
  const list = state.value.companion ? people(state.value) : [];
  const i = list.findIndex((p) => p.along);
  return i < 0 ? null : { name: list[i]!.name, i };
});
const along = computed(() => state.value.companion?.at ?? '');
effect(() => {
  view.setMate(along.value !== '');
  view.setPeople(people(state.peek()));
});
// The first people to live here say so, and a wish come true is a moment: both in words.
const settled = computed(() => residents(state.value).length > 0);
let empty = !settled.peek();
effect(() => {
  if (!settled.value || !empty) return;
  empty = false;
  const [a, b] = residents(state.peek());
  toasts.value = [
    ...toasts.peek(),
    `${listOf([a, b].flatMap((r) => (r ? [r.name] : [])))} live here now, each with a wish. Tap their home to ask one along.`,
  ];
});
const callings = computed(() => state.value.callings);
let answered = callings.peek();
effect(() => {
  const now = callings.value;
  const fresh = Object.values(now).filter((c) => !Object.values(answered).includes(c));
  answered = now;
  const lines = fresh.map((c) => {
    const w = WISHES[c.wish];
    return `${c.name}'s wish came true at ${c.place}. Now they are ${w.calling}. ${w.gift}`;
  });
  if (lines.length) toasts.value = [...lines, ...toasts.peek()];
});

// Scouts under way walk on the map; the scene carries them on between ticks.
const walking = computed(() =>
  state.value.trips
    .filter((t) => t.left !== undefined)
    .map((t) => `${t.left} ${t.path!.map((c) => c.join(',')).join(';')}`)
    .join('|'),
);
effect(() => {
  const list = walking.value
    .split('|')
    .filter(Boolean)
    .map((line) => {
      const [left, cells] = line.split(' ');
      return {
        left: +left!,
        path: cells!.split(';').map((c) => c.split(',').map(Number) as [number, number]),
      };
    });
  view.setWalkers(list, state.peek().time);
});

// A toast when the age changes while playing.
const age = computed(() => state.value.age);
let lastAge = age.peek();
effect(() => {
  const next = age.value;
  if (next !== lastAge)
    toasts.value = [
      ...toasts.peek(),
      `Your world has entered ${AGE_NAMES[next as Age]}. ${ageText(state.peek(), true)}`.trim(),
    ];
  lastAge = next;
});

// Whether this season's food and firewood warnings have been given; the season turning resets them.
let warned = false;
let warnedWood = false;
// A toast when the season turns.
const now = computed(() => season(state.value));
let lastSeason = now.peek();
effect(() => {
  const next = now.value;
  if (next !== lastSeason)
    toasts.value = [
      ...toasts.peek(),
      seasonNews(next, wellFed(state.peek()), state.peek().age as Age),
    ];
  if (next !== lastSeason) warned = warnedWood = false;
  lastSeason = next;
});

// Once a season, a nudge a few minutes before the food runs out, with time to act.
const minutesOfFood = computed(() => {
  const s = state.value;
  const rate = effectiveRates(s).food;
  return rate < 0 && s.resources.food > 0 ? s.resources.food / -rate : Infinity;
});
effect(() => {
  const left = minutesOfFood.value;
  if (left > LOW_FOOD_MINUTES || warned) return;
  warned = true;
  const s = state.peek();
  const help =
    season(s) !== 'winter'
      ? 'A fishing dock or a farm makes more.'
      : unlocked(s, 'smokehouse')
        ? 'In winter a smokehouse makes as much as in summer.'
        : 'When it runs out, work slows until there is food again.';
  toasts.value = [...toasts.peek(), `Food is running low. ${help}`];
});

// The same nudge for firewood, which only burns in winter.
const minutesOfWood = computed(() => {
  const s = state.value;
  const rate = effectiveRates(s).wood;
  return rate < 0 && s.resources.wood > 0 ? s.resources.wood / -rate : Infinity;
});
effect(() => {
  const left = minutesOfWood.value;
  if (left > LOW_FOOD_MINUTES || warnedWood) return;
  warnedWood = true;
  toasts.value = [...toasts.peek(), 'Firewood is running low. A woodcutter cuts more.'];
});

const reveals = computed(() => state.value.reveals);
// Spent cells change when one is gathered or grows back, not on every tick.
const spent = computed(() => spentNow(state.value).join(' '));
// Trees and rocks part of the way down, by their pieces: a blow alone does not lay the land again.
const cut = computed(() =>
  Object.entries(state.value.cut)
    .filter(([k, c]) => c.down && !k.includes(':'))
    .map(([k, c]) => `${k} ${c.down}`)
    .join('|'),
);
const cleared = computed(() => state.value.cleared);
// Plans rise as materials come in, in fifths, so they are drawn again a few times, not on
// every tick.
const plans = computed(() =>
  state.value.plans
    .map((p, i) => {
      const cost = Object.values(planCost(state.value, i)).reduce((a, n) => a + n, 0);
      const given = Object.values(p.delivered).reduce((a, n) => a + n, 0);
      return `${p.type} ${p.x} ${p.y} ${Math.floor((given / cost) * 5) / 5}`;
    })
    .join('|'),
);
// The towers with a guard posted, drawn with the guard on top (run 2, cycle 4).
const guards = computed(() => state.value.guards.join(' '));
// Idle depends only on the buildings, so this runs when they or the plans change, not on
// every tick. Before the land, so the land's first drawing already has the buildings' pads.
effect(() => {
  const list = plans.value
    .split('|')
    .filter(Boolean)
    .map((line) => {
      const [type, x, y, progress] = line.split(' ');
      return { type: type as Placed['type'], x: +x!, y: +y!, progress: +progress! };
    });
  // A mine below is drawn in the cave, not up here (run 3, cycle 3).
  const off = idle(state.peek());
  const up = buildings.value.flatMap((b, i) => (b.depth ? [] : [[b, off[i]!] as const]));
  view.setBuildings(
    up.map(([b]) => b),
    up.map(([, i]) => i),
    list,
    guards.value.split(' ').filter(Boolean),
  );
  view.setPeople(people(state.peek()));
});
// People walk by the game clock (REWORK R4).
effect(() => view.setTime(state.value.time));
// Stock is drawn where it is kept, in five sizes from empty to full (REWORK R2).
const stock = computed(() => {
  const s = state.value;
  const cap = caps(s);
  return RESOURCES.map((res) =>
    s.resources[res] < 1 ? 0 : Math.min(4, Math.ceil((4 * s.resources[res]) / cap[res])),
  ).join(' ');
});
effect(() => {
  const sizes = stock.value.split(' ').map(Number);
  view.setStock(
    Object.fromEntries(RESOURCES.map((res, i) => [res, sizes[i]!])) as Record<Resource, number>,
  );
});
// Where the character stands comes first: the land's trees are laid out around it.
effect(() => view.setMe(state.value.me));
// The land is drawn in a disc around the character, moved on in steps as they walk; the town
// can build on what it has explored (docs/PLANET.md, P1a).
const windowAt = computed(() => {
  const { x, y } = state.value.me;
  return `${Math.round(x / VIEW.step) * VIEW.step},${Math.round(y / VIEW.step) * VIEW.step}`;
});
effect(() => {
  const { seed, origin } = state.peek();
  const land = { seed, origin, reveals: reveals.value, cleared: cleared.value };
  const known = revealed(land);
  const [cx, cy] = windowAt.value.split(',').map(Number) as [number, number];
  const tiles = disc(cx, cy, VIEW.radius).map(([x, y]) => ({ x, y, terrain: terrain(land, x, y) }));
  const down = cut.value.split('|').map((c) => c.split(' '));
  view.setLand(
    tiles,
    frontier(land, known),
    now.value,
    known,
    new Set(spent.value.split(' ')),
    new Map(down.map(([k, n]) => [k!, Number(n)])),
  );
});
// Vehicles where they stand; the one ridden goes with the character, so only getting on or
// off, or making one, redraws them (P3a, P3b).
const riding = computed(() => state.value.riding);
const parked = computed(() =>
  Object.entries(state.value.vehicles)
    .map(([id, at]) => (id === riding.value ? id : `${id} ${at.x},${at.y}`))
    .join(' '),
);
effect(() => {
  void parked.value;
  view.setVehicles(state.peek().vehicles, riding.value);
});
// Below, the cave is drawn round the explorer instead of the surface, moved on in steps as
// they walk (run 3, caves).
const caveAt = computed(() => {
  const s = state.value;
  const d = depthOf(s);
  if (!d) return '';
  const { x, y } = s.me;
  // What is dug, and a mine set down, redraws it too (run 3, cycles 2 and 3).
  const mines = s.buildings.filter((b) => b.depth).length;
  return `${d} ${Math.round(x / VIEW.step) * VIEW.step} ${Math.round(y / VIEW.step) * VIEW.step} ${s.dug.length} ${mines}`;
});
const crossings = computed(() => state.value.crossings);
const drops = computed(() => state.value.drops);
effect(() => {
  const depth = +(caveAt.value.split(' ')[0] || 0);
  // Below, the river overhead is out of sight.
  view.setCrossings(depth ? {} : crossings.value);
  view.setDrops(drops.value.filter((d) => (d.depth ?? 0) === depth));
});
effect(() => {
  if (!caveAt.value) return view.setCave(null);
  const [d, cx, cy] = caveAt.value.split(' ').map(Number) as [number, number, number];
  const s = state.peek();
  const r = CAVES.view + VIEW.step;
  const cells = disc(cx, cy, r);
  // Each cave's working and sight in view, and the cells dug (run 3, cycle 2).
  const caves = cavesNear(s, d, cx, cy, r + CAVES.window);
  const workings = caves.flatMap((c) => (c.working ? [c.working] : []));
  const works = new Set(workings.map((w) => key(w.x, w.y)));
  const open = new Set(
    cells.filter(
      ([x, y]) => openAt(s, d, x, y) || s.dug.includes(below(d, x, y)) || works.has(key(x, y)),
    ),
  );
  const floor = new Set([...open].map(([x, y]) => key(x, y)));
  view.setCave({
    open: [...open],
    rock: cells.filter((c) => !open.has(c)).map(([x, y]) => [x, y, seamAt(s, d, x, y)]),
    // Below depth 1 no daylight falls in; the ways down show at both depths (run 3, cycle 4).
    mouth: d === 1 ? mouthNear(s, s.me.x, s.me.y, CAVES.window) : null,
    sights: caves.flatMap((c) => (c.sight ? [c.sight] : [])),
    depth: d,
    downs: cavesNear(s, 1, cx, cy, r + CAVES.window).flatMap((c) => (c.down ? [c.down] : [])),
    lamp: s.pack.includes('safety-lamp'),
    workings,
    // Each mine faces the open floor beside it (run 3, cycle 3).
    mines: s.buildings
      .filter((b) => b.depth === d && Math.hypot(b.x - cx, b.y - cy) <= r)
      .map((b) => {
        const [dx, dy] = [
          [0, 1],
          [1, 0],
          [-1, 0],
          [0, -1],
        ].find(([dx, dy]) => floor.has(key(b.x + dx!, b.y + dy!))) ?? [0, 1];
        return { x: b.x, y: b.y, turn: Math.atan2(dx!, dy!) };
      }),
  });
});
/**
 * Go in at a cave mouth, Go out of the cave, Go down the way to depth 2 (tried with or without
 * the lamp) or Go up it, for the big button, or null (run 3, caves and cycle 4).
 */
const cave = computed(() => {
  const s = state.value;
  if (!cannotGoIn(s)) return 'Go in';
  if (depthOf(s) === 1 && downNear(s, s.me.x, s.me.y)) return 'Go down';
  if (!cannotGoUp(s)) return 'Go up';
  return cannotGoOut(s) ? null : 'Go out';
});
/** Load the van or Unload, for its button, or null (P3b). */
const haulWord = computed(() => (depthOf(state.value) ? null : haulVerb(state.value)));
/** Lay road, while on a vehicle where a road can be laid underfoot, or null (P3b). */
const lay = computed(() => {
  const s = state.value;
  if (!s.riding || depthOf(s) || missing(s, 'road').length) return null;
  const at = craftSpot(s, 'road');
  return at && at.x === Math.round(s.me.x) && at.y === Math.round(s.me.y) ? at : null;
});
/** The shallow water ahead that stones would fill, for its button, or null (cross.ts). */
const step = computed(() => stepAhead(state.value));
/** Ride or Get off, for the button, or null when neither can be done here. */
const ride = computed(() => {
  const s = state.value;
  if (depthOf(s) || cannotRide(s)) return null;
  return s.riding ? 'Get off' : `Ride the ${vehicleNear(s)}`;
});
const mapped = computed(() => state.value.mapped);
effect(() => {
  const { origin } = state.peek();
  const falls = landfalls.value.map((l) => ({ x: origin.x + l.x, y: origin.y + l.y }));
  view.setMap(mapped.value, origin, falls);
});

/** The nearest thing, the button's word for it, and the move it makes if not a sheet. */
type Near = { x: number; y: number; verb: string; gather: boolean; act?: Action; blow?: true };

/**
 * The nearest thing to the character and the button's word for it. A find in reach comes
 * first, then gathering by hand, then a building or a plan; picking grass comes after those,
 * or the grass underfoot would always win. Cells off screen are left out where any are on it,
 * so the button acts on what the player can see.
 */
const nearest = computed((): Near | null => {
  const s = state.value;
  if (depthOf(s)) return nearBelow(s);
  const { x, y } = s.me;
  const inReach = (t: { x: number; y: number }) => Math.hypot(t.x - x, t.y - y) <= VIEW.reach;
  const closest = (list: { x: number; y: number }[]) =>
    list
      .filter(inReach)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  const look = (t: { x: number; y: number } | undefined) =>
    t && { x: t.x, y: t.y, verb: 'Look closer', gather: false };
  const find = closest(
    disc(Math.round(x), Math.round(y), 2)
      .filter(([fx, fy]) => findHere(s, fx, fy) && !cannotSearch(s, fx, fy))
      .map(([fx, fy]) => ({ x: fx, y: fy })),
  );
  if (find) return look(find)!;
  const onScreen = (cx: number, cy: number) => {
    const p = view.screenOf(cx, cy);
    return p.x >= 0 && p.x <= innerWidth && p.y >= 0 && p.y <= innerHeight;
  };
  // Riding, only fishing is done from the seat: no chopping from a boat or a bike.
  const seat = (cx: number, cy: number) => !s.riding || kindAt(s, cx, cy) === 'water';
  const bridge = s.riding ? null : bridgeAhead(s);
  const cell =
    (bridge && { ...bridge, kind: 'forest' as const }) ??
    nearestGather(s, (cx, cy) => seat(cx, cy) && onScreen(cx, cy)) ??
    nearestGather(s, seat);
  const hand = cell && {
    x: cell.x,
    y: cell.y,
    // What comes in, without a number: numbers stay in the bar (screen rule 4).
    verb:
      cell.kind === 'forest' && fallsOver(s, cell.x, cell.y).length
        ? 'Fell it over the water'
        : `${HAND[cell.kind]} for ${listOf(Object.keys(yieldOf(s, cell.x, cell.y)))}`,
    gather: true,
    ...(cuttable(cell.kind) && { blow: true as const }),
  };
  if (hand && cell.kind !== 'grass') return hand;
  // Roads lie underfoot: the button passes over them (P3b).
  const built = look(closest([...s.buildings.filter((b) => !BUILDINGS[b.type].laid), ...s.plans]));
  if (built || hand) return built ?? hand;
  // A full store is said on the button, so a cell in reach does not quietly stop.
  if (s.riding) return null;
  for (const [cx, cy] of disc(Math.round(x), Math.round(y), Math.ceil(VIEW.reach))) {
    const why = cannotGather(s, cx, cy);
    if (why?.endsWith('full')) return { x: cx, y: cy, verb: why, gather: false };
  }
  return null;
});
/** A dig under way: the cell, until it opens a short while after the press (run 3). */
const digging = signal<{ x: number; y: number } | null>(null);

/**
 * Below, the nearest thing (run 3, cycle 2): an old working dug through to, then the cell
 * ahead in reach, mined if it is a seam that gives now, or else dug.
 */
function nearBelow(s: State): Near | null {
  const d = depthOf(s);
  const { x, y, facing } = s.me;
  const dig = digging.value;
  if (dig) return { ...dig, verb: 'Digging', gather: false };
  const working = cavesNear(s, d, x, y, CAVES.workingWithin + VIEW.reach)
    .map((c) => c.working)
    .find((w) => w && !cannotSearchBelow(s, w.x, w.y));
  if (working)
    return { ...working, verb: 'Look closer', gather: false, act: { type: 'search', ...working } };
  const [ax, ay] = [x + Math.sin(facing) * 0.8, y + Math.cos(facing) * 0.8];
  // A mine in reach opens its sheet (run 3, cycle 3).
  const mine = (cx: number, cy: number) =>
    builtAt(s, cx, cy) >= 0 && Math.hypot(cx - x, cy - y) <= VIEW.reach;
  const [cell] = disc(Math.round(x), Math.round(y), 2)
    .filter(([cx, cy]) => mine(cx, cy) || !cannotGather(s, cx, cy) || !cannotDig(s, cx, cy))
    .sort((a, b) => Math.hypot(a[0] - ax, a[1] - ay) - Math.hypot(b[0] - ax, b[1] - ay));
  if (!cell) return null;
  const [cx, cy] = cell;
  if (mine(cx, cy)) return { x: cx, y: cy, verb: 'Look closer', gather: false };
  if (!cannotGather(s, cx, cy))
    return {
      x: cx,
      y: cy,
      verb: `Mine for ${listOf(Object.keys(yieldOf(s, cx, cy)))}`,
      gather: true,
      blow: true,
    };
  return { x: cx, y: cy, verb: 'Dig here', gather: false, act: { type: 'dig', x: cx, y: cy } };
}

/** The nearest thing, unless a sheet, a card or a dialog is open over the world. */
const target = () =>
  selected.peek() || who.peek() !== null || document.querySelector('[role="dialog"]')
    ? null
    : nearest.peek();

/** The blow lands this long after the arm starts to swing, in milliseconds. */
const LANDS = 170;
let swinging: ReturnType<typeof setInterval> | undefined;
let lastBlow = -Infinity;

/** One blow at the tree, rock or vein in reach (sim/cut.ts); false when there is none. */
function blow(): boolean {
  const t = target();
  if (!t?.blow) return false;
  // Tapping fast is a little quicker than holding, not without end.
  if (performance.now() - lastBlow >= CUTTING.every * 600) strikeAt(t.x, t.y);
  return true;
}

/** Swings at (x, y); the blow lands a moment later. */
function strikeAt(x: number, y: number) {
  lastBlow = performance.now();
  const kind = kindAt(state.peek(), x, y);
  const { pack } = state.peek();
  const tool = !cuttable(kind) || !CUT[kind].tools.some((t) => pack.includes(t as never));
  view.swing(tool ? null : kind === 'forest' ? 'axe' : 'pick');
  setTimeout(() => {
    const before = state.peek();
    const result = apply(before, { type: 'strike', x, y });
    if (!result.ok) return;
    const fells = cutAt(before, x, y).down !== cutAt(result.state, x, y).down;
    view.strike(x, y, kind, fells);
    state.value = result.state;
    // A blow is kept by the autosave, as walking is; a piece brought down is saved at once.
    if (fells) saveNow();
    pickedUp(before, result.state);
  }, LANDS);
}

/** A tap opens a sheet where there is something to read or manage: not on bare land. */
const hasSheet = (s: State, x: number, y: number) => {
  // What lies in the mist is not told by a tap: it is walked to.
  if (!revealed(s).has(key(x, y))) return false;
  const b = s.buildings[builtAt(s, x, y)];
  return (
    (b && !BUILDINGS[b.type].laid) ||
    planAt(s, x, y) >= 0 ||
    !!findHere(s, x, y) ||
    !!placeAt(s, x, y) ||
    !!caveMouthAt(s, x, y)
  );
};

/**
 * A tap on the world (docs/DECISIONS.md, run 5): the explorer goes and does it. A tree or a rock
 * is cut down, water is fished, anywhere else is walked to. Below, and while building, a tap
 * chooses the cell as before.
 */
type Cell = { x: number; y: number };

/** The cell a click is for: a building or a find comes before a tree or a rock in front of it. */
function aimed(s: State, tile: Cell | null, prop: Cell | null): Cell | null {
  const thing = tile && hasSheet(s, tile.x, tile.y);
  return placing.peek() || depthOf(s) || thing ? tile : (prop ?? tile);
}

/** What a click would do, said by the mouse; null when nothing need be said. */
function aimWord(tile: Cell | null, prop: Cell | null): string | null {
  const s = state.peek();
  const at = aimed(s, tile, prop);
  if (!at || depthOf(s) || selected.peek()) return null;
  const what = placing.peek();
  if (what)
    return what === 'look'
      ? 'Look'
      : (canBuild(s, what, at.x, at.y) ?? `Put the ${BUILDINGS[what].name.toLowerCase()} here`);
  if (hasSheet(s, at.x, at.y)) {
    const b = s.buildings[builtAt(s, at.x, at.y)];
    return b && !BUILDINGS[b.type].laid ? BUILDINGS[b.type].name : 'Look closer';
  }
  if (s.riding) return 'Ride here';
  const kind = kindAt(s, at.x, at.y);
  if (isSpent(s, at.x, at.y) || groundNote(s, at.x, at.y, kind)) return 'Walk here';
  if (kind === 'water') return crossed(s, at.x, at.y) ? 'Walk here' : 'Fish';
  return kind === 'forest' ? 'Chop' : cuttable(kind) ? 'Break' : 'Walk here';
}

function tapped(tile: Cell | null, prop: Cell | null) {
  who.value = null;
  notice.value = null;
  job.value = null;
  view.goTo([]);
  const s = state.peek();
  const what = placing.peek();
  if (what && what !== 'look' && !depthOf(s)) {
    if (tile) put(what, tile.x, tile.y);
    return;
  }
  const at = aimed(s, tile, prop);
  if (!at || placing.peek() || depthOf(s) || hasSheet(s, at.x, at.y)) {
    selected.value = at;
    return;
  }
  // A tap beside an open sheet only closes it.
  if (selected.peek()) {
    selected.value = null;
    return;
  }
  if (s.riding) return view.goTo([at]);
  const kind = kindAt(s, at.x, at.y);
  const { path, short } = wayTo(s, at.x, at.y);
  view.goTo(path);
  // What stands in the way is said, with what would get them over.
  if (short > VIEW.reach && kind !== 'water')
    return toast('Water lies in the way. Fell a tree over it, drop stones, or make a raft.');
  const vein = veinAt(s, at.x, at.y);
  if (vein && kind === 'rock') toast(`${VEINS[vein].name}. ${VEINS[vein].said}`);
  if (!cuttable(kind) && (kind !== 'water' || crossed(s, at.x, at.y))) return;
  if (isSpent(s, at.x, at.y)) return;
  // On a town's own ground it is only said: cutting there takes a press of the button.
  const wrong = groundNote(s, at.x, at.y, kind);
  if (wrong) toast(wrong);
  else job.value = at;
}

/** Puts a building where the player tapped, or says why it cannot stand there. */
function put(type: BuildingId, x: number, y: number) {
  const why = canBuild(state.peek(), type, x, y);
  if (why) return toast(`${why}.`);
  act({ type: 'build', building: type, x, y });
  const s = state.peek();
  const planned = planAt(s, x, y) >= 0;
  popAt(
    view.screenOf(x, y),
    planned ? `${BUILDINGS[type].name} planned` : `${BUILDINGS[type].name} built`,
  );
  if (planned && farOff(s, { x, y }))
    toast('That is far from camp, so it waits for a van to bring what it needs.');
  // A landmark stands once.
  if (BUILDINGS[type].unique) placing.value = null;
}

/** Says a line now, once. */
const toast = (line: string) => {
  toasts.value = [line, ...toasts.peek().filter((t) => t !== line)];
};

/** Goes on with the job tapped: nothing while on the way, then blow after blow in reach. */
function work() {
  const at = job.peek();
  if (!at) return;
  const s = state.peek();
  const stop = (why?: string | null) => {
    job.value = null;
    if (why) toast(`${why}.`);
  };
  const { dx, dy } = view.intent();
  const steered = (dx || dy) && !view.going();
  if (
    steered ||
    placing.peek() ||
    s.riding ||
    depthOf(s) ||
    selected.peek() ||
    document.querySelector('[role="dialog"]')
  )
    return stop();
  const wet = kindAt(s, at.x, at.y) === 'water';
  if (wet) {
    // The first water in reach on the way there is as good as the spot tapped.
    const near = nearestGather(s, (x, y) => kindAt(s, x, y) === 'water');
    if (near) {
      view.goTo([]);
      stop();
      return act({ type: 'gather', x: near.x, y: near.y });
    }
  }
  const why = wet ? cannotGather(s, at.x, at.y) : cannotStrike(s, at.x, at.y);
  if (why === 'Too far to reach') return view.going() ? undefined : stop();
  if (why) {
    // Down, or nothing more to be had: over to where it stood, for the pieces.
    const full = why.endsWith('full');
    view.goTo(full ? [] : [at]);
    return stop(full ? why : null);
  }
  view.goTo([]);
  if (performance.now() - lastBlow >= CUTTING.every * 1000) strikeAt(at.x, at.y);
}

/** The one button or E goes down or up: held, it strikes blow after blow. */
function press(down: boolean) {
  clearInterval(swinging);
  if (!down) return;
  job.value = null;
  if (!blow()) return doNearest();
  swinging = setInterval(() => blow() || clearInterval(swinging), CUTTING.every * 1000);
}

/** Does the nearest thing once. */
function doNearest() {
  const t = target();
  if (!t) return;
  if (t.blow) return void blow();
  if (t.gather) return act({ type: 'gather', x: t.x, y: t.y });
  // A dig opens the cell a short while after the press; the button says so meanwhile.
  if (t.act?.type === 'dig') {
    const a = t.act;
    digging.value = { x: a.x, y: a.y };
    setTimeout(() => {
      digging.value = null;
      act(a);
    }, CAVES.digTime * 1000);
    return;
  }
  if (t.act) return act(t.act);
  selected.value = { x: t.x, y: t.y };
  who.value = null;
}

// Walking: while the player asks to walk, a walk action every tick. Not saved each time, as
// it comes many times a second; the autosave keeps it.
let stuck = 0;
setInterval(() => {
  work();
  const { dx, dy } = view.intent();
  if (!dx && !dy) return;
  const result = apply(state.peek(), { type: 'walk', dx, dy, seconds: VIEW.tick });
  if (!result.ok) return;
  const before = state.peek();
  state.value = result.state;
  // Sent to a place there is no way straight to, they stop rather than push at the shore.
  const went = Math.hypot(result.state.me.x - before.me.x, result.state.me.y - before.me.y);
  stuck = went < 0.02 ? stuck + 1 : 0;
  if (stuck > 4 && view.going()) view.goTo([]);
  pickedUp(before, result.state);
}, VIEW.tick * 1000);
effect(() => view.setHour(clock(state.value).hour));
// The dark closes in around the explorer at night, by the hour where they stand.
// Below, it is night at every hour (run 3, caves).
effect(() =>
  document.documentElement.style.setProperty(
    '--night',
    (depthOf(state.value) ? 0.5 : glowAt(localHour(state.value))).toFixed(2),
  ),
);
/** Whether the explorer can eat a meal now, for the Eat button. */
const canEat = computed(() => cannotEat(state.value) === null);
// Finds still to search on explored land, and searched springs not yet built on; changes only
// when land is explored, a find searched or something built.
const found = computed(() => state.value.found);
// The mouths a linked mine sends up through, as "x,y": a headframe stands over each (run 3).
const headframes = computed(() => {
  const s = state.value;
  if (!s.buildings.some((b) => b.depth)) return '';
  return s.buildings
    .map((b) => outletOf(s, b))
    .flatMap((m) => (m ? [key(m.x, m.y)] : []))
    .join(' ');
});
effect(() => {
  const { seed, origin } = state.peek();
  const land = { seed, origin, reveals: reveals.value, found: found.value };
  const frames = new Set(headframes.value.split(' '));
  // An older save may hold a building where a spring now lies: the building wins.
  const taken = new Set(buildings.value.filter((b) => !b.depth).map((b) => key(b.x, b.y)));
  const tiles = revealed(land);
  const list = revealedTiles(land, tiles).flatMap((t): Find[] => {
    if (taken.has(key(t.x, t.y))) return [];
    const kind = findHere(land, t.x, t.y);
    if (kind) return [{ x: t.x, y: t.y, kind }];
    const site = siteOf(findAt(land, t.x, t.y));
    if (site) return [{ x: t.x, y: t.y, kind: site.kind, searched: true }];
    // A wreck or a reef stays out on the water once searched.
    const sea = findAt(land, t.x, t.y);
    if (sea && natural(land, t.x, t.y) === 'water')
      return [{ x: t.x, y: t.y, kind: sea, searched: true }];
    // A sight has nothing to search, so no marker.
    const sight = sightAt(land, t.x, t.y);
    const shown = sight === 'cave' && frames.has(key(t.x, t.y)) ? 'headframe' : sight;
    return shown ? [{ x: t.x, y: t.y, kind: shown, searched: true }] : [];
  });
  // Far sights show faintly through the mist near the edge, something to walk towards.
  const glimpsed = new Set<string>();
  for (const [fx, fy] of frontier(land, tiles))
    for (const [x, y] of disc(fx, fy, SIGHT_GLIMPSE.within)) {
      const k = key(x, y);
      if (glimpsed.has(k) || tiles.has(k) || Math.hypot(x, y) < SIGHT_GLIMPSE.from) continue;
      glimpsed.add(k);
      const sight = sightAt(land, x, y);
      if (sight) list.push({ x, y, kind: sight, searched: true, faint: true });
    }
  view.setFinds(list);
});
effect(() => view.setShadows(settings.value.shadows));
effect(() => {
  const lit = view.work(job.value);
  view.select(selected.value ?? (lit ? null : job.value));
});

// The loop: production and the clock about twice a second, a save every few seconds. While
// the tab is hidden nothing runs and the world stands still, as it does while the page is closed.
let last = Date.now();
let lastSave = last;
setInterval(() => {
  if (document.hidden || still) return;
  const now = Date.now();
  const seconds = (now - last) / 1000;
  last = now;
  const before = state.value;
  state.value = resume(before, seconds);
  // A worn-out night ends at dawn, rested by the fire or at home.
  if (seconds <= PLAY_GAP_SECONDS && worn(before) && dawnCame(state.value, seconds)) {
    const { me } = state.value;
    const byFire = me.x !== 0 || me.y !== 0;
    toasts.value = [
      ...toasts.peek(),
      `You wake ${byFire ? 'by the campfire' : 'at home'} at dawn, rested. Nothing was lost.`,
    ];
  }
  if (now - lastSave >= AUTOSAVE_SECONDS * 1000) {
    lastSave = now;
    save(now);
  }
}, 500);
if (!still) {
  document.addEventListener('visibilitychange', () => document.hidden && saveNow());
  addEventListener('pagehide', saveNow);
}

render(
  h(Game, {
    name: worldName(state.value.seed),
    state,
    selected,
    placing,
    who,
    notice,
    toasts,
    pops,
    intro,
    settings,
    exportSave: () => exportText(state.value, Date.now()),
    replace,
    act,
    nearest,
    doNearest,
    press,
    canEat,
    ride,
    haul: haulWord,
    lay,
    step,
    visit,
    cave,
    mate,
  }),
  document.getElementById('ui')!,
);

// Offline play once installed or visited (SPEC section 19). Only built pages have the worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);

import { DAY_SECONDS, DAYS_PER_SEASON, START_HOUR } from '../balance';
import { hash2 } from '../sim/hash';
import { clock, season, untilNextSeason } from '../sim/time';
import type { Tile } from '../sim/world';
import { BUILDINGS, level, staffed, workersOf, type BuildingId } from '../sim/buildings';
import { personAt } from '../sim/names';
import { standingFor } from '../sim/people';
import { residentAt } from '../sim/wishes';
import { route } from '../sim/scouts';
import type { Resource, State } from '../sim/state';

/**
 * People going about their day (REWORK R4). Drawing only: it follows from the state and the
 * clock, is never saved, and changes nothing the rules compute.
 */
export const LIFE = {
  /** Cells a game second, as scouts walk. */
  speed: 1,
  /** Hours they set out for work, and for home, plus up to `spread` hours each. */
  leave: 6,
  quit: 18,
  spread: 1.5,
  /** What they carry in one load, against the building's rate a minute. */
  load: 4,
  /** Seconds between loads, at the fastest and slowest. */
  carry: [40, 120] as const,
  /** People, animals and puffs of smoke drawn at most: 150 moving things in all. */
  most: 100,
  animals: 20,
  smoke: 30,
};

type Cell = [number, number];

export interface Person {
  /** Their home and place in it, "x,y,k" (sim/wishes.ts). */
  at: string;
  name: string;
  home: Cell;
  homeType: BuildingId;
  /** Index of their job in state.buildings, and which of its workers they are. */
  job?: number;
  slot: number;
  /** Home to work, and work to the nearest store of what they make; cell by cell. */
  toWork: Cell[];
  toStore: Cell[];
  store?: BuildingId;
  makes?: Resource;
  /** 0 to 1: staggers when each one sets out. */
  rest: number;
  /** Seconds from one load to the next. */
  carry: number;
  /** Restless or worse with the player: by day they stand about by their door (run 2, cycle 3). */
  sulk?: true;
  /** Walking with the explorer, who is drawn with them; they do no work (sim/wishes.ts). */
  along?: true;
}

export type Doing =
  'with you' | 'asleep' | 'home' | 'idle' | 'to work' | 'working' | 'carrying' | 'back' | 'to home';

export interface Pose {
  doing: Doing;
  x: number;
  z: number;
  facing: number;
  carrying?: Resource;
}

/** The way from a to b over land, starting at a and ending at b. */
function way(state: State, a: Cell, b: Cell): Cell[] {
  const path = route(state, a, b);
  if (path[0]?.[0] !== a[0] || path[0]?.[1] !== a[1]) path.unshift(a);
  const last = path.at(-1)!;
  if (last[0] !== b[0] || last[1] !== b[1]) path.push(b);
  return path;
}

/** Everyone who lives on the island, with where they live, work and carry to. */
export function people(state: State): Person[] {
  const working = staffed(state);
  const jobs = state.buildings.flatMap((b, i) =>
    working[i] ? Array.from({ length: workersOf(b) }, (_, slot) => ({ i, slot })) : [],
  );
  const homes = state.buildings.flatMap((b) =>
    Array.from({ length: BUILDINGS[b.type].homes * level(b) }, (_, k) => ({ b, k })),
  );
  let hired = 0;
  return homes.slice(0, LIFE.most).map(({ b: h, k }) => {
    const home: Cell = [h.x, h.y];
    // Named from their home and place in it, so a name stays when others come and go.
    const { at, name } = residentAt(state, h.x, h.y, k);
    const along = state.companion?.at === at ? { along: true as const } : {};
    const rest = ((((h.x * 7 + h.y * 13 + k * 5) % 10) + 10) % 10) / 10;
    const job = along.along ? undefined : jobs[hired++];
    const w = job && state.buildings[job.i]!;
    const keys = [`${h.x},${h.y}`, ...(w ? [`${w.x},${w.y}`] : [])];
    const word = standingFor(state, keys).word;
    const sulk = word === 'restless' || word === 'unhappy' ? { sulk: true as const } : {};
    if (!job || !w)
      return {
        at,
        ...along,
        name,
        home,
        homeType: h.type,
        slot: 0,
        toWork: [home],
        toStore: [],
        rest,
        carry: 0,
        ...sulk,
      };
    const work: Cell = [w.x, w.y];
    const def = BUILDINGS[w.type];
    const makes = (Object.keys(def.produces) as Resource[]).find((r) => (def.produces[r] ?? 0) > 0);
    const store = makes
      ? state.buildings
          .filter((s) => s !== w && (BUILDINGS[s.type].storage[makes] ?? 0) > 0)
          .sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0]
      : undefined;
    const toStore = store ? way(state, work, [store.x, store.y]) : [];
    const rate = makes ? (def.produces[makes] ?? 1) : 1;
    const walk = (2 * (toStore.length - 1)) / LIFE.speed;
    const carry = Math.max(
      walk + 20,
      Math.min(LIFE.carry[1], Math.max(LIFE.carry[0], (60 * LIFE.load) / rate)),
    );
    return {
      at,
      name,
      home,
      homeType: h.type,
      job: job.i,
      slot: job.slot,
      toWork: way(state, home, work),
      toStore,
      store: store?.type,
      makes,
      rest,
      carry,
      ...sulk,
    };
  });
}

/** Where along a path a walker is after `d` cells, facing the way they go. */
function along(path: Cell[], d: number, back = false): { x: number; z: number; facing: number } {
  const last = path.length - 1;
  const at = Math.max(0, Math.min(last, d));
  const k = Math.min(Math.max(0, last - 1), Math.floor(at));
  const [ax, az] = path[k]!;
  const [bx, bz] = path[Math.min(last, k + 1)]!;
  const f = at - k;
  return {
    x: ax + (bx - ax) * f,
    z: az + (bz - az) * f,
    facing: Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0),
  };
}

/** The cells "x,y" of the buildings a person lives and works in, where their standing is kept. */
export const keysOf = (state: State, p: Person) => [
  `${p.home[0]},${p.home[1]}`,
  ...(p.job === undefined ? [] : [`${state.buildings[p.job]!.x},${state.buildings[p.job]!.y}`]),
];

/** The name of someone who lives or works in the building on cell "x,y", or who lived there. */
export function whoAt(state: State, at: string): string {
  const p = people(state).find((o) => keysOf(state, o).includes(at));
  const [x, y] = at.split(',').map(Number) as [number, number];
  return p?.name ?? personAt(state.seed + 1, x, y);
}

/** What a person is doing at game time `time`, and where. */
export function pose(p: Person, time: number): Pose {
  const H = DAY_SECONDS / 24;
  const hour = (((START_HOUR + time / H) % 24) + 24) % 24;
  const dawn = time - hour * H;
  const leave = dawn + (LIFE.leave + LIFE.spread * p.rest) * H;
  const quit = dawn + (LIFE.quit + LIFE.spread * p.rest) * H;
  const [hx, hz] = p.home;
  if (p.along) return { doing: 'with you', x: hx, z: hz, facing: 0 };
  const indoors: Pose = {
    doing: hour < 5 || hour >= 21 ? 'asleep' : 'home',
    x: hx,
    z: hz,
    facing: 0,
  };
  if (p.job === undefined || p.sulk)
    // No work yet, or put out with the player: by day they stay by their door.
    return time >= leave && time < quit
      ? { doing: 'idle', x: hx + 0.32, z: hz + 0.38, facing: 0 }
      : indoors;
  const walk = (p.toWork.length - 1) / LIFE.speed;
  if (time < leave || time >= quit + walk) return indoors;
  if (time < leave + walk)
    return { doing: 'to work', ...along(p.toWork, (time - leave) * LIFE.speed) };
  if (time >= quit)
    return { doing: 'to home', ...along(p.toWork, (quit + walk - time) * LIFE.speed, true) };
  const [wx, wz] = p.toWork.at(-1)!;
  const working: Pose = { doing: 'working', x: wx, z: wz, facing: 0 };
  const s = (p.toStore.length - 1) / LIFE.speed;
  if (s <= 0) return working;
  // A load to the store now and then, the last one done before they set out home.
  const since = time - (leave + walk);
  const phase = since % p.carry;
  const out = p.carry - 2 * s;
  if (phase < out || time + (p.carry - phase) > quit) return working;
  const d = (phase - out) * LIFE.speed;
  return d < s * LIFE.speed
    ? { doing: 'carrying', carrying: p.makes, ...along(p.toStore, d) }
    : { doing: 'back', ...along(p.toStore, 2 * s * LIFE.speed - d, true) };
}

/**
 * The steps people walk, as keys of unit steps between cells: `x,y,h` from (x, y) to (x+1, y)
 * and `x,y,v` from (x, y) to (x, y+1). The ground wears along them.
 */
export function worn(list: Person[]): Set<string> {
  const steps = new Set<string>();
  for (const p of list)
    for (const path of [p.toWork, p.toStore])
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1]!;
        const [bx, by] = path[i]!;
        if (ay === by && Math.abs(ax - bx) === 1) steps.add(`${Math.min(ax, bx)},${ay},h`);
        else if (ax === bx && Math.abs(ay - by) === 1) steps.add(`${ax},${Math.min(ay, by)},v`);
      }
  return steps;
}

/** Where animals live, chosen once from the land: fixed by the seed, like everything else. */
export interface Habitat {
  deer: Cell[];
  fish: Cell[];
  den?: Cell;
  centre: Cell;
}

export function habitats(seed: number, tiles: Tile[], meadows: Cell[]): Habitat {
  const kind = new Map(tiles.map((t) => [`${t.x},${t.y}`, t.terrain]));
  const near = (t: Tile, k: string) =>
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].filter(([dx, dy]) => kind.get(`${t.x + dx!},${t.y + dy!}`) === k).length;
  const ranked = (list: Tile[], salt: number) =>
    list
      .map((t) => ({ t, h: hash2(seed + salt, t.x, t.y) }))
      .sort((a, b) => a.h - b.h)
      .map(({ t }) => [t.x, t.y] as Cell);
  const edge = tiles.filter((t) => t.terrain === 'grass' && near(t, 'forest') >= 1);
  const deer = [...meadows.flatMap((m) => [m, m]), ...ranked(edge, 31)].slice(0, 6);
  const fish = ranked(
    tiles.filter((t) => t.terrain === 'water' && near(t, 'water') >= 1),
    37,
  ).slice(0, 3);
  const n = Math.max(1, tiles.length);
  const centre: Cell = [
    tiles.reduce((m, t) => m + t.x, 0) / n,
    tiles.reduce((m, t) => m + t.y, 0) / n,
  ];
  return { deer, fish, den: ranked(edge, 41)[0], centre };
}

export interface Creature {
  kind: 'deer' | 'bird' | 'fish' | 'fox';
  x: number;
  z: number;
  /** Height above the ground or water under it. */
  lift: number;
  facing: number;
}

/** The animals out at game time `time`: deer by day, birds by day but not in winter, fish
 * jumping now and then, and a fox at dusk. */
export function creatures(h: Habitat, time: number): Creature[] {
  const { hour } = clock({ time });
  const day = hour >= 6 && hour < 20;
  const out: Creature[] = [];
  if (day)
    h.deer.forEach(([x, z], j) => {
      // Grazing: a slow drift round the meadow.
      const a = time * 0.04 + j * 2.1;
      out.push({
        kind: 'deer',
        x: x + 0.28 * Math.cos(a),
        z: z + 0.28 * Math.sin(a),
        lift: 0,
        facing: -a,
      });
    });
  if (day && season({ time }) !== 'winter')
    for (let k = 0; k < 6; k++) {
      const a = time * 0.12 + k * 0.22;
      const r = 2.6 + 0.35 * Math.sin(k * 1.7);
      out.push({
        kind: 'bird',
        x: h.centre[0] + r * Math.cos(a),
        z: h.centre[1] + r * Math.sin(a),
        lift: 2.2 + 0.12 * Math.sin(time * 1.5 + k),
        facing: -a,
      });
    }
  if (day)
    h.fish.forEach(([x, z], f) => {
      const phase = (time + f * 3.1) % 9;
      if (phase >= 0.9) return;
      const u = phase / 0.9;
      out.push({
        kind: 'fish',
        x: x - 0.15 + 0.3 * u,
        z,
        lift: 0.25 * Math.sin(Math.PI * u),
        facing: Math.PI / 2,
      });
    });
  if (h.den && hour >= 18 && hour < 21) {
    // A fox trots up and down the forest's edge at dusk.
    const s = (time * 0.35) % 4.8;
    const along = s < 2.4 ? s - 1.2 : 3.6 - s;
    out.push({
      kind: 'fox',
      x: h.den[0] + along,
      z: h.den[1],
      lift: 0,
      facing: s < 2.4 ? Math.PI / 2 : -Math.PI / 2,
    });
  }
  return out.slice(0, LIFE.animals);
}

/** Rain on some spring days, snow on most winter days, by day; never in summer or autumn. */
export function weather(seed: number, time: number): 'rain' | 'snow' | null {
  const { day, hour } = clock({ time });
  if (hour < 8 || hour >= 17) return null;
  const s = season({ time });
  const roll = hash2(seed + 53, day, 0);
  if (s === 'spring') return roll < 0.5 ? 'rain' : null;
  if (s === 'winter') return roll < 0.7 ? 'snow' : null;
  return null;
}

/** How tall the crops stand, 0 to 1, and whether they are ripe: they grow through spring,
 * stand in summer, ripen in autumn, and the soil is bare in winter. */
export function growth(time: number): { height: number; ripe: boolean } {
  const length = DAYS_PER_SEASON * DAY_SECONDS;
  const done = 1 - untilNextSeason({ time }) / length;
  switch (season({ time })) {
    case 'spring':
      return { height: 0.15 + 0.85 * done, ripe: false };
    case 'summer':
      return { height: 1, ripe: false };
    case 'autumn':
      return { height: 1, ripe: true };
    default:
      return { height: 0, ripe: false };
  }
}

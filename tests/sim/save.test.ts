import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fromSave, SAVE_VERSION, toSave } from '../../src/save/format';
import { exportText, importText } from '../../src/save/transfer';
import { advance } from '../../src/sim/economy';
import { chunkOf } from '../../src/sim/planet';
import { stash } from '../../src/sim/recipes';
import { findStart } from '../../src/sim/world';
import { grow } from './player';

const sample = (version: number) =>
  JSON.parse(readFileSync(new URL(`./saves/v${version}.json`, import.meta.url), 'utf8'));

describe('save', () => {
  it('round-trips a world through JSON', () => {
    const { state } = grow(4, ['hut', 'woodcutter', 'quarry', 'farm']);
    const world = advance(state, 1234.5);
    const text = JSON.stringify(toSave(world, 1_700_000_000_000));
    expect(fromSave(JSON.parse(text))).toEqual({ state: world, savedAt: 1_700_000_000_000 });
  });

  it('loads a sample of every save version there has been', () => {
    for (let version = 1; version <= SAVE_VERSION; version++) {
      const { state, savedAt } = fromSave(sample(version));
      expect(state.seed, `v${version}`).toBe(1);
      expect(state.buildings.length, `v${version}`).toBe(3);
      expect(savedAt, `v${version}`).toBe(1_800_000_000_000);
    }
  });

  it('keeps plans, trips, journal and study from a version 1 world', () => {
    const { state } = fromSave(sample(1));
    expect(state.found).toEqual(['5,-2']);
    expect(state.cleared).toEqual(['2,1']);
    // Version 3 gathers by hand: yesterday's resting tile is ready again.
    expect(state.spent).toEqual([]);
    expect(state.plans).toEqual([{ type: 'quarry', x: 2, y: 0, delivered: { wood: 6 } }]);
    expect(state.trips[1]).toEqual({ x: -4, y: 0, home: [0, 0] });
    expect(state.journal).toEqual([{ x: 5, y: -2, day: 2, by: 'Mira' }]);
    expect([state.knowledge, state.studying]).toEqual([12.5, 'carpentry']);
    expect([state.resources.bricks, state.produced.bricks]).toEqual([7, 9]);
  });

  it('moves a version 1 world onto the planet, its town around a new start', () => {
    const { state } = fromSave(sample(1));
    expect(state.origin).toEqual(findStart(1));
    expect(state.buildings).toEqual(sample(1).buildings);
    expect(state.me).toEqual({ x: 0, y: 0, facing: 0 });
    expect(state.mapped).toContain(chunkOf(state.origin.x, state.origin.y));
    expect(fromSave(sample(2)).state.me).toEqual({ x: 1.5, y: -0.25, facing: 1 });
  });

  it('keeps the cells a version 3 world has spent, and refuses a spent cell with no time', () => {
    expect(fromSave(sample(3)).state.spent).toEqual([['0,1', 900]]);
    const odd = sample(3);
    odd.spent = [['0,1']];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 3 world with an empty pack, and keeps what a version 4 one carries', () => {
    expect(fromSave(sample(3)).state.pack).toEqual([]);
    expect(fromSave(sample(3)).state.recipes).toEqual([]);
    expect(fromSave(sample(4)).state.pack).toEqual(['stone-axe', 'cracked-gear']);
    expect(fromSave(sample(4)).state.recipes).toEqual(['handcart']);
    const odd = sample(4);
    odd.pack = ['a-dragon'];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('brings a version 4 explorer in warm and full, and keeps a version 5 one as it was', () => {
    expect(fromSave(sample(4)).state.body).toEqual({ warmth: 1, fullness: 1 });
    expect(fromSave(sample(5)).state.body).toEqual({ warmth: 0.4, fullness: 0.75 });
    const odd = sample(5);
    odd.body.warmth = 2;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 5 world with no ore or metal, and keeps what a version 6 one holds', () => {
    const v5 = fromSave(sample(5)).state;
    expect([v5.resources.ore, v5.resources.metal, v5.produced.ore, v5.produced.metal]).toEqual([
      0, 0, 0, 0,
    ]);
    const v6 = fromSave(sample(6)).state;
    expect([v6.resources.ore, v6.resources.metal, v6.produced.ore]).toEqual([12, 3, 40]);
    const odd = sample(6);
    delete odd.resources.ore;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 6 world with every building where it was, a cottage grown into its free cell', () => {
    const old = sample(6);
    old.buildings[0].level = 2;
    const { state } = fromSave(old);
    expect(state.buildings.map(({ type, x, y }) => ({ type, x, y }))).toEqual(sample(6).buildings);
    expect(state.buildings[0]).toMatchObject({ type: 'hut', level: 2, wide: true });
    expect(state.buildings.slice(1).some((b) => b.wide)).toBe(false);
    expect(fromSave(sample(6)).state.buildings.some((b) => 'wide' in b)).toBe(false);
  });

  it('keeps a wide building from a version 7 world, and refuses a wide that is not true', () => {
    const save = sample(7);
    save.buildings[0].level = 2;
    save.buildings[0].wide = true;
    expect(fromSave(save).state.buildings[0]!.wide).toBe(true);
    save.buildings[0].wide = 'yes';
    expect(() => fromSave(save)).toThrow('This save could not be read');
  });

  it('opens a version 7 world with no works and nothing made, and parts placed where it searched', () => {
    const { state } = fromSave(sample(7));
    expect(state.works).toEqual([]);
    expect(state.made).toEqual({});
    // What the pack held is kept; a searched find where a thing now lies gives it now.
    expect(state.pack.slice(0, 2)).toEqual(['stone-axe', 'cracked-gear']);
    const placed = stash(state).get('5,-2');
    if (placed && 'part' in placed) expect(state.pack).toContain(placed.part);
  });

  it("keeps helpers' works and the improvements made, and refuses a broken work", () => {
    const { state } = fromSave(sample(8));
    expect(state.works).toEqual([{ x: 1, y: 0, to: 2, since: 900, delivered: { wood: 12 } }]);
    expect(state.made).toEqual({ cottage: 880 });
    const odd = sample(8);
    odd.works[0].to = 'two';
    expect(() => fromSave(odd)).toThrow('This save could not be read');
    const bad = sample(8);
    bad.made = { castle: 3 };
    expect(() => fromSave(bad)).toThrow('This save could not be read');
  });

  it('opens a version 8 world with its made bike standing where the explorer stands', () => {
    expect(fromSave(sample(8)).state).toMatchObject({ vehicles: {}, riding: null });
    const save = sample(8);
    save.pack.push('bike');
    save.me = { x: 2.5, y: -1, facing: 0 };
    const { state } = fromSave(save);
    expect(state.vehicles).toEqual({ bike: { x: 2.5, y: -1 } });
    expect(state.riding).toBeNull();
  });

  it('keeps a version 9 rider on their bike, and refuses a vehicle that is not one', () => {
    const { state } = fromSave(sample(9));
    expect(state.vehicles).toEqual({ bike: { x: 3, y: -2 } });
    expect(state.riding).toBe('bike');
    const odd = sample(9);
    odd.vehicles = { horse: { x: 0, y: 0 } };
    expect(() => fromSave(odd)).toThrow('This save could not be read');
    const off = sample(9);
    off.vehicles = {};
    expect(() => fromSave(off)).toThrow('This save could not be read');
  });

  it('opens a version 9 world with an empty van, and gives new parts at finds searched', () => {
    const { state } = fromSave(sample(9));
    expect(state.cargo).toEqual({});
    expect(state.vehicles).toEqual({ bike: { x: 3, y: -2 } });
    // A find searched before the car's engine was placed there gives it now, and nothing else
    // already used up is given back.
    const old = sample(9);
    const engine = [...stash(old)].find(([, loot]) => 'part' in loot && loot.part === 'engine')!;
    old.found.push(engine[0]);
    const frame = [...stash(old)].find(([, loot]) => 'part' in loot && loot.part === 'frame')!;
    old.found.push(frame[0]);
    expect(fromSave(old).state.pack).toEqual(['stone-axe', 'cracked-gear', 'bike', 'engine']);
  });

  it('keeps a version 10 van where it was left, with its load', () => {
    const { state } = fromSave(sample(10));
    expect(state.vehicles.van).toEqual({ x: -1.5, y: 0.5 });
    expect(state.cargo).toEqual({ wood: 12, stone: 4 });
    const odd = sample(10);
    odd.cargo = { gold: 3 };
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 10 world unmet by its neighbour, friendly, at the level its bike gives', () => {
    const { state } = fromSave(sample(10));
    expect(state.neighbour).toEqual({
      met: null,
      standing: 0.5,
      trades: 0,
      taught: false,
      acts: [],
      told: 0,
    });
    // The sample made its bike before it was saved: level 2 was reached by then.
    expect(state.reached).toEqual([960]);
    const none = sample(10);
    none.pack = ['stone-axe'];
    none.vehicles = {};
    none.riding = null;
    expect(fromSave(none).state.reached).toEqual([]);
  });

  it('keeps a version 11 neighbour as it was, and refuses a standing past 1', () => {
    const { state } = fromSave(sample(11));
    expect(state.neighbour).toEqual({
      met: 700,
      standing: 0.7,
      trades: 2,
      taught: true,
      acts: [],
      told: 0,
    });
    expect(state.reached).toEqual([600]);
    const odd = sample(11);
    odd.neighbour.standing = 1.5;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 13 world with the people across the sea unmet and friendly', () => {
    const { state } = fromSave(sample(13));
    expect(state.towns).toEqual([
      { met: null, standing: 0.5, trades: 0, taught: false, acts: [], told: 0 },
    ]);
    expect(state.neighbour).toEqual({ ...sample(13).neighbour, acts: [], told: 0 });
  });

  it('keeps a version 14 far town as it was, and refuses one missing or past 1', () => {
    const { state } = fromSave(sample(14));
    expect(state.towns).toEqual([
      { met: 3600, standing: 0.6, trades: 1, taught: false, acts: [], told: 0 },
    ]);
    const odd = sample(14);
    odd.towns[0].standing = 1.5;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
    const none = sample(14);
    none.towns = [];
    expect(() => fromSave(none)).toThrow('This save could not be read');
  });

  it('opens a version 14 world with no causes yet, and keeps a version 15 one as it was', () => {
    const { state } = fromSave(sample(14));
    expect(state.neighbour.acts).toEqual([]);
    expect(state.towns[0]!.acts).toEqual([]);
    expect(fromSave(sample(15)).state.neighbour.acts).toEqual(sample(15).neighbour.acts);
    const odd = sample(15);
    odd.neighbour.acts = [{ day: 1, cause: 7, delta: 0 }];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 15 world with no trouble said yet, and refuses a step past closed', () => {
    const { state } = fromSave(sample(15));
    expect(state.neighbour.told).toBe(0);
    expect(state.towns.map((n) => n.told)).toEqual([0]);
    expect(state.neighbour.acts).toEqual(sample(15).neighbour.acts);
    const odd = { ...toSave(state, 1), neighbour: { ...state.neighbour, told: 3 } };
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 16 world with no one moved yet, and keeps a version 17 one as it was', () => {
    expect(fromSave(sample(16)).state.people).toEqual({});
    expect(fromSave(sample(17)).state.people).toEqual(sample(17).people);
    const odd = sample(17);
    odd.people['1,0'].acts = [{ day: 1, cause: 7, delta: 0 }];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 18 world with the explorer on the surface, and keeps a version 19 cave', () => {
    const { state } = fromSave(sample(18));
    expect(state.me).toEqual(sample(18).me);
    expect(state.me.depth ?? 0).toBe(0);
    expect(fromSave(sample(19)).state.me.depth).toBe(1);
    const odd = sample(19);
    odd.me.depth = 0.5;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 19 world at 20 with nothing dug and no tin, and keeps what is dug', () => {
    const { state } = fromSave(sample(19));
    expect(state.dug).toEqual([]);
    expect(state.resources.tin).toBe(0);
    expect(state.produced.tin).toBe(0);
    expect(state.me.depth).toBe(1);
    const dug = toSave({ ...state, dug: ['1:4,-7'] }, 0);
    expect(fromSave(dug).state.dug).toEqual(['1:4,-7']);
    expect(() => fromSave({ ...dug, dug: ['4,-7'] })).toThrow('This save could not be read');
    const noted = toSave({ ...state, journal: [{ x: 1, y: 2, day: 3, by: 'You', depth: 0 }] }, 0);
    expect(() => fromSave(noted)).toThrow('This save could not be read');
  });

  it('opens a version 20 world at 21 with every building on the surface, and keeps a mine below', () => {
    expect(fromSave(sample(20)).state.buildings.some((b) => 'depth' in b)).toBe(false);
    expect(fromSave(sample(21)).state.buildings[2]).toEqual({
      type: 'mine',
      x: 4,
      y: -6,
      depth: 1,
    });
    for (const bad of [0, 1.5, '1']) {
      const odd = sample(21);
      odd.buildings[2].depth = bad;
      expect(() => fromSave(odd), String(bad)).toThrow('This save could not be read');
    }
  });

  it('opens a version 21 world with nobody along, and keeps a companion and a calling', () => {
    expect(fromSave(sample(21)).state).toMatchObject({ companion: null, callings: {} });
    const { state } = fromSave(sample(22));
    expect(state.companion).toEqual({ at: '1,0,1', goal: { x: 9, y: -14 } });
    expect(state.callings['1,0,0']).toMatchObject({ name: 'Mira', wish: 'old' });
    const odd = sample(22);
    odd.callings['1,0,0'].wish = 'gold';
    expect(() => fromSave(odd)).toThrow('This save could not be read');
    const lost = sample(22);
    lost.companion.goal = { x: 1 };
    expect(() => fromSave(lost)).toThrow('This save could not be read');
  });

  it('opens a version 22 world with nothing half cut, and keeps cuts and what lies about', () => {
    expect(fromSave(sample(22)).state).toMatchObject({ cut: {}, drops: [] });
    const { state } = fromSave(sample(23));
    expect(state.cut).toEqual({ '2,-3': { down: 1, blows: 2 } });
    expect(state.drops).toEqual([{ x: 1.5, y: -2.25, res: 'wood', n: 2 }]);
    const odd = sample(23);
    odd.drops[0].res = 'gold';
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('opens a version 23 world with an empty bag, and keeps what is carried', () => {
    expect(fromSave(sample(23)).state.bag).toEqual({});
    expect(fromSave(sample(24)).state.bag).toEqual({ wood: 7, stone: 3 });
    const odd = sample(24);
    odd.bag.gold = 1;
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('refuses a character with no place, or a map that is not chunks', () => {
    const save = sample(2);
    delete save.me.x;
    expect(() => fromSave(save)).toThrow('This save could not be read');
    const odd = sample(2);
    odd.mapped = [1.5];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it("refuses the old game's saves, numbered past this game's first versions", () => {
    // This test once asked that a version 7 save be refused as newer. This game reached version
    // 7 at step 5, so an old game's save of that number is refused as unreadable instead: it
    // has no planet, explorer or pack.
    expect(() => fromSave({ ...sample(1), version: 7 })).toThrow('This save could not be read');
  });

  it('refuses a trip half under way, or a journal entry with no finder', () => {
    const save = sample(1);
    delete save.trips[0].path;
    expect(() => fromSave(save)).toThrow('This save could not be read');
    const other = sample(1);
    delete other.journal[0].by;
    expect(() => fromSave(other)).toThrow('This save could not be read');
  });

  it('refuses a plan of an unknown kind, or one given something that is not stock', () => {
    const save = sample(1);
    save.plans[0].type = 'castle';
    expect(() => fromSave(save)).toThrow('This save could not be read');
    const odd = sample(1);
    odd.plans[0].delivered = { gold: 3 };
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('refuses what is not a save, and saves from a newer game', () => {
    expect(() => fromSave('nope')).toThrow('This save could not be read');
    expect(() => fromSave({ ...sample(1), buildings: 'x' })).toThrow('This save could not be read');
    expect(() => fromSave({ ...sample(1), version: SAVE_VERSION + 1 })).toThrow(
      'This save is from a newer version of the game',
    );
  });

  it('refuses unknown building types', () => {
    const save = sample(1);
    save.buildings[0].type = 'castle';
    expect(() => fromSave(save)).toThrow('This save could not be read');
  });

  it('keeps a resting building, and refuses a resting mark that is not true', () => {
    // Older saves have no resting mark at all, which means working: no migration is needed.
    expect(fromSave(sample(SAVE_VERSION)).state.buildings.some((b) => 'resting' in b)).toBe(false);
    const save = sample(SAVE_VERSION);
    save.buildings[0].resting = true;
    expect(fromSave(save).state.buildings[0]!.resting).toBe(true);
    save.buildings[0].resting = 'yes';
    expect(() => fromSave(save)).toThrow('This save could not be read');
  });

  it('keeps a raised landmark, and refuses a level that is not a whole number above 1', () => {
    // Older saves have no level, which means level 1: no migration is needed.
    expect(fromSave(sample(SAVE_VERSION)).state.buildings.some((b) => 'level' in b)).toBe(false);
    const save = sample(SAVE_VERSION);
    save.buildings[0].level = 3;
    expect(fromSave(save).state.buildings[0]!.level).toBe(3);
    for (const bad of [1, 0, 2.5, '3', -2]) {
      save.buildings[0].level = bad;
      expect(() => fromSave(save), String(bad)).toThrow('This save could not be read');
    }
  });
});

describe('export and import', () => {
  it('carry a world as one line of text', () => {
    const { state } = grow(2, ['hut', 'dock']);
    const text = exportText(state, 1_700_000_000_000);
    expect(text).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(importText(`  ${text}\n`)).toEqual({ state, savedAt: 1_700_000_000_000 });
    expect(importText(JSON.stringify(toSave(state, 5))).state).toEqual(state);
  });

  it('refuse text that is not a save', () => {
    expect(() => importText('hello')).toThrow('This save could not be read');
    expect(() => importText('')).toThrow('This save could not be read');
  });
});

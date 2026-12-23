import { describe, expect, it } from 'vitest';
import { GATHER, RECIPE_NUMBERS, TOOLS, TOWNS, VIEW } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { canBuild } from '../../src/sim/buildings';
import { findAt } from '../../src/sim/finds';
import {
  craftSpot,
  knows,
  hint,
  LEVELLED,
  lootAt,
  missing,
  PARTS,
  RECIPES,
  type RecipeId,
} from '../../src/sim/recipes';
import { newWorld, noResources, type State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';
import { must, rich, spot, laden, owned } from './helpers';

const standOn = (state: State, x: number, y: number): State => ({
  ...state,
  me: { x, y, facing: 0 },
});
const ids = Object.keys(RECIPES) as RecipeId[];

/** A rich world with a workbench set down beside the explorer at home. */
function withBench(state = rich(1, 100)): State {
  const at = craftSpot(state, 'workbench')!;
  return must(state, { type: 'craft', recipe: 'workbench', ...at });
}

describe('recipes', () => {
  it('start with the tools, workbench, campfire, machines, workshop, bike, improvements, roads, garage, car, shipyard, boat, ship, watchtower, mine and raft known', () => {
    const fresh = newWorld(1);
    expect(ids.filter((id) => knows(fresh, id)).sort()).toEqual(
      [
        ...['campfire', 'pickaxe', 'raft', 'stone-axe', 'workbench', 'furnace', 'drill', 'belt'],
        ...['workshop', 'bike', 'cottage', 'logging-camp'],
        ...['road', 'garage', 'car', 'shipyard', 'boat', 'ship', 'watchtower', 'mine'],
      ].sort(),
    );
    expect(fresh.pack).toEqual([]);
    expect(fresh.recipes).toEqual([]);
  });

  it('give every recipe and part a name and a sentence', () => {
    for (const id of ids) expect(RECIPES[id].name && RECIPES[id].does, id).toBeTruthy();
    for (const p of Object.values(PARTS)) expect(p.name && p.said).toBeTruthy();
    // Each part lies at a kind of find, or is held in a market (run 1, cycle 4).
    for (const [id, p] of Object.entries(PARTS)) {
      const level = Object.values(RECIPES).find((r) => (r.parts as string[]).includes(id))?.level;
      expect(p.at.length || TOWNS.some((t) => level! in t.price), id).toBeTruthy();
    }
  });

  it('make an axe from the stores, and a chop with it gives twice the wood', () => {
    const state = rich(1, 100);
    const after = must(state, { type: 'craft', recipe: 'stone-axe' });
    expect(after.pack).toEqual(['stone-axe']);
    expect(state.resources.wood - after.resources.wood).toBe(RECIPE_NUMBERS['stone-axe'].wood);
    expect(state.resources.stone - after.resources.stone).toBe(RECIPE_NUMBERS['stone-axe'].stone);
    const tree = spot(after, (_x, _y, t) => t === 'forest');
    const chopped = must(standOn(after, tree.x, tree.y), { type: 'gather', ...tree });
    expect(owned(chopped, 'wood') - owned(after, 'wood')).toBe(
      GATHER.forest.wood * TOOLS['stone-axe'].forest,
    );
    expect(apply(after, { type: 'craft', recipe: 'stone-axe' })).toEqual({
      ok: false,
      reason: 'You carry one already',
    });
  });

  it('list each shortfall rather than saying it cannot be afforded', () => {
    const poor = newWorld(1);
    expect(missing(poor, 'stone-axe')).toEqual([
      `${RECIPE_NUMBERS['stone-axe'].wood} more wood`,
      `${RECIPE_NUMBERS['stone-axe'].stone} more stone`,
    ]);
    const result = apply(poor, { type: 'craft', recipe: 'stone-axe' });
    expect(result.ok).toBe(false);
    expect(
      missing({ ...poor, resources: { ...noResources(), wood: 100, stone: 100 } }, 'stone-axe'),
    ).toEqual([]);
  });

  it('make the pickaxe only with a workbench close by', () => {
    const state = rich(1, 100);
    expect(missing(state, 'pickaxe')).toEqual(['A workbench close by']);
    const benched = withBench(state);
    expect(missing(benched, 'pickaxe')).toEqual([]);
    expect(must(benched, { type: 'craft', recipe: 'pickaxe' }).pack).toEqual(['pickaxe']);
    const far = laden(standOn(benched, 0, VIEW.reach + 6));
    expect(missing(far, 'pickaxe')).toEqual(['A workbench close by']);
  });

  it('set a workbench down only within reach and on open ground, never through build', () => {
    const state = rich(1, 100);
    const at = craftSpot(state, 'workbench')!;
    expect(Math.hypot(at.x - state.me.x, at.y - state.me.y)).toBeLessThanOrEqual(VIEW.reach);
    const benched = must(state, { type: 'craft', recipe: 'workbench', ...at });
    expect(benched.buildings).toEqual([{ type: 'workbench', ...at }]);
    expect(apply(state, { type: 'craft', recipe: 'workbench', x: 9, y: 9 })).toEqual({
      ok: false,
      reason: 'Too far to reach',
    });
    expect(apply(state, { type: 'craft', recipe: 'workbench' }).ok).toBe(false);
    expect(canBuild(state, 'workbench', at.x, at.y)).toBe('Made from the recipe book');
    const water = spot(state, (_x, _y, t) => t === 'water');
    expect(
      apply(standOn(state, water.x, water.y), { type: 'craft', recipe: 'workbench', ...water }).ok,
    ).toBe(false);
  });

  it('keep a found recipe from being made until learned, and its parts until found', () => {
    const benched = withBench();
    expect(knows(benched, 'fishing-rod')).toBe(false);
    expect(apply(benched, { type: 'craft', recipe: 'fishing-rod' })).toEqual({
      ok: false,
      reason: 'Not known yet',
    });
    const learned = { ...benched, recipes: ['fishing-rod'] };
    expect(missing(learned, 'fishing-rod')).toEqual([
      `${PARTS['bone-hook'].name}, ${hint(learned, { part: 'bone-hook' })}`,
    ]);
    const held = { ...learned, pack: ['bone-hook', 'bone-hook'] };
    const made = must(held, { type: 'craft', recipe: 'fishing-rod' });
    expect(made.pack.sort()).toEqual(['bone-hook', 'fishing-rod']);
  });

  it('teach a recipe or give a part when a find is searched', () => {
    for (const seed of [1, 2, 3]) {
      const state = { ...rich(seed, 100), reveals: [[0, 0, 40]] as [number, number, number][] };
      const at = disc(0, 0, 40).find(([x, y]) => lootAt(state, x, y))!;
      const loot = lootAt(state, at[0], at[1])!;
      const after = must(state, { type: 'search', x: at[0], y: at[1] });
      if ('part' in loot) expect(after.pack).toEqual([loot.part]);
      else expect(after.recipes).toEqual([loot.recipe]);
    }
  });

  it('choose loot from the seed and cell, skipping a recipe already known', () => {
    const state = newWorld(1);
    const cells = disc(0, 0, 40).filter(([x, y]) => lootAt(state, x, y));
    for (const [x, y] of cells) {
      expect(lootAt(newWorld(1), x, y)).toEqual(lootAt(state, x, y));
      const loot = lootAt(state, x, y)!;
      if (!('recipe' in loot)) continue;
      const after = lootAt({ ...state, recipes: [loot.recipe] }, x, y);
      expect(after).not.toEqual(loot);
    }
  });

  it('leave no dead end: every level 1 part and found recipe lies at some find within 40 cells', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const state = newWorld(seed);
      const got = new Set(
        disc(0, 0, 40)
          .filter(([x, y]) => terrain(state, x, y) !== 'water' && findAt(state, x, y))
          .map(([x, y]) => JSON.stringify(lootAt(state, x, y)))
          .filter((l) => l !== 'null'),
      );
      for (const { loot } of LEVELLED.filter((l) => l.level === 1))
        expect(got.has(JSON.stringify(loot)), `seed ${seed}, ${JSON.stringify(loot)}`).toBe(true);
    }
  });
});

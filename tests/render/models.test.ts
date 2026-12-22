import type { BufferGeometry } from 'three';
import { expect, test } from 'vitest';
import * as models from '../../src/render/models';
import { SKIN } from '../../src/render/skins';

// Merged meshes need the same attributes on every part, and a skin that is not a number would
// draw as black: every model must carry a finite place on a skin that exists.
const all: Record<string, () => BufferGeometry> = {
  ...models.buildingModels,
  ...models.findModels,
  ...models.animals,
  ...Object.fromEntries(
    (['hut', 'stone-house', 'brick-house', 'long-hall'] as const).flatMap((type) =>
      [false, true].flatMap((wide) =>
        (['open', 'closed'] as const).map((k) => [
          `${type} ${wide} ${k}`,
          () => models.roomModel(type, wide)[k],
        ]),
      ),
    ),
  ),
  crown: models.crown,
  pine: models.pineCrown,
  stump: models.stump,
  tuft: models.tuft,
  helper: () => models.helper(),
  explorer: () => models.explorer().body,
  limb: () => models.explorer().limb,
  townHome: models.townHome,
  townHall: models.townHall,
  farHome: models.farHome,
  farMarket: models.farMarket,
};

test.each(Object.entries(all))('%s wears skins that exist', (_, model) => {
  const g = model();
  const count = g.getAttribute('position').count;
  const layers = new Set(Object.values(SKIN) as number[]);
  for (const name of ['normal', 'color', 'skin']) {
    expect(g.getAttribute(name).count).toBe(count);
    expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
  }
  const skin = g.getAttribute('skin');
  for (let i = 0; i < count; i++) expect(layers.has(skin.getZ(i))).toBe(true);
});

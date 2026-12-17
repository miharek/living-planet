import { ORE } from '../balance';
import { hash2 } from './hash';
import { terrain, type Land } from './world';

/** Kinds of ore vein. Ids are not saved: veins come from the seed. */
export type VeinId = keyof typeof ORE;

/** Every vein has a name and a sentence (screen rule 3). */
export const VEINS: Record<VeinId, { name: string; said: string }> = {
  copper: {
    name: 'A copper vein',
    said: 'Green-stained rock with a red glint where it breaks.',
  },
  iron: {
    name: 'An iron vein',
    said: 'Rust-brown streaks run deep into the stone here.',
  },
};

const VEIN_SALT = 0x2545f491;

/** The vein on (x, y), from the seed alone: only on rock, so clearing the rock clears it. */
export function veinAt(land: Land, x: number, y: number): VeinId | null {
  return terrain(land, x, y) === 'rock' ? veinKind(land.seed, x, y) : null;
}

/** The vein a rock cell holds, by the seed alone; for drawing, which knows the terrain. */
export function veinKind(seed: number, x: number, y: number): VeinId | null {
  let r = hash2(seed ^ VEIN_SALT, x, y);
  for (const [id, share] of Object.entries(ORE) as [VeinId, number][]) {
    if (r < share) return id;
    r -= share;
  }
  return null;
}

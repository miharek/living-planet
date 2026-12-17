import { useState } from 'preact/hooks';
import { RECIPE_NUMBERS, VEHICLES } from '../balance';
import type { Action } from '../sim/actions';
import {
  carried,
  craftSpot,
  knows,
  missing,
  PARTS,
  RECIPES,
  type PartId,
  type RecipeId,
} from '../sim/recipes';
import type { State } from '../sim/state';
import { listOf } from './text';

const ids = Object.keys(RECIPES) as RecipeId[];

/** What a recipe takes, said in one line: "4 wood, 3 stone and a bone hook, at a workbench". */
function takes(id: RecipeId): string {
  const r = RECIPES[id];
  const things = [
    ...Object.entries(RECIPE_NUMBERS[id]).map(([res, n]) => `${n} ${res}`),
    ...r.parts.map((p) => PARTS[p].name.toLowerCase()),
  ];
  const where = r.at ? `at a ${r.at}` : 'by hand';
  return things.length ? `${listOf(things)}, ${where}.` : `nothing, ${where}.`;
}

/**
 * The recipe book (docs/PLANET.md section 6, step 2): every known recipe with its parts,
 * materials and place, what is still missing as a list, and the parts carried.
 */
export function RecipeBook({ state: s, act }: { state: State; act: (a: Action) => void }) {
  const known = ids.filter((id) => knows(s, id));
  const ready = (id: RecipeId) => missing(s, id).length === 0;
  const has = (id: RecipeId) => {
    const m = RECIPES[id].makes;
    return ('tool' in m && s.pack.includes(m.tool)) || id in s.made;
  };
  // What can be made now first, then the vehicles still to make (the next thing worth saving
  // for), then what waits on something, then what is carried; ranked
  // once as the book opens, so a button never slides under the finger that just made a thing.
  const vehicle = (id: RecipeId) => {
    const m = RECIPES[id].makes;
    return 'tool' in m && m.tool in VEHICLES;
  };
  const rank = (id: RecipeId) => (has(id) ? 3 : ready(id) ? 0 : vehicle(id) ? 1 : 2);
  const [order] = useState(() => [...ids].sort((a, b) => rank(a) - rank(b)));
  const hidden = ids.length - known.length;
  const parts = [...new Set(s.pack)].filter((p): p is PartId => p in PARTS);
  return (
    <>
      <p>
        Made from the town's stores, with parts you carry.
        {hidden > 0 &&
          ` ${hidden} more ${hidden === 1 ? 'recipe lies' : 'recipes lie'} out there, in old ruins and under cairns.`}
      </p>
      <ul class="projects recipes" data-testid="recipe-book">
        {order
          .filter((id) => known.includes(id))
          .map((id) => {
            const r = RECIPES[id];
            const left = missing(s, id);
            const building = 'building' in r.makes;
            return (
              <li key={id} class={has(id) ? 'is-done' : left.length ? 'is-later' : ''}>
                <strong>{r.name}</strong>
                <span class="does">{r.does}</span>
                {r.how && (
                  <details class="how">
                    <summary>How it works</summary>
                    <p>{r.how}</p>
                  </details>
                )}
                <span>Takes {takes(id)}</span>
                {has(id) ? (
                  <span class="note">
                    {'grow' in r.makes
                      ? 'Your helpers know it.'
                      : 'tool' in r.makes && r.makes.tool in VEHICLES
                        ? 'Made: it stands where you left it.'
                        : 'Carried.'}
                  </span>
                ) : left.length ? (
                  <>
                    <span class="note">Still to get:</span>
                    <ul class="missing">
                      {left.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <button
                    class="primary"
                    onClick={() =>
                      act({
                        type: 'craft',
                        recipe: id,
                        ...(building && 'building' in r.makes
                          ? craftSpot(s, r.makes.building)
                          : {}),
                      })
                    }
                  >
                    {building
                      ? `Set down a ${r.name.toLowerCase()}`
                      : 'grow' in r.makes
                        ? `Show your helpers the ${r.name.toLowerCase()}`
                        : `Make a ${r.name.toLowerCase()}`}
                  </button>
                )}
              </li>
            );
          })}
      </ul>
      {parts.length > 0 && (
        <>
          <h3>Parts you carry</h3>
          <ul class="projects">
            {parts.map((p) => (
              <li key={p}>
                <strong>
                  {PARTS[p].name}
                  {carried(s, p) > 1 && ` ×${carried(s, p)}`}
                </strong>
                <span>{PARTS[p].said}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

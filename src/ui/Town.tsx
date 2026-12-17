import { TOWNS } from '../balance';
import type { Action } from '../sim/actions';
import { article } from '../sim/buildings';
import {
  cannotLearn,
  cannotTrade,
  offers,
  standingOf,
  teaches,
  townLevel,
  townLine,
  townsfolk,
} from '../sim/neighbour';
import { useState } from 'preact/hooks';
import { lootLine, RECIPES, type Loot, type RecipeId } from '../sim/recipes';
import type { State } from '../sim/state';
import { Cost } from './Cost';
import { listOf } from './text';

/** What a part goes into, so a trade can be weighed: "It goes into a bike." */
function usedFor(loot: Loot): string | null {
  if (!('part' in loot)) return null;
  const into = (Object.keys(RECIPES) as RecipeId[])
    .filter((id) => (RECIPES[id].parts as string[]).includes(loot.part))
    .map((id) => article(RECIPES[id].name).toLowerCase());
  return into.length ? `It goes into ${listOf(into)}.` : null;
}

/**
 * The neighbouring town's panel (P3c): what it is, how it sees the player and why, its people,
 * what it trades and what it can teach.
 */
export function Town({
  state: s,
  town: t,
  act,
}: {
  state: State;
  town: number;
  act: (a: Action) => void;
}) {
  const { word, why } = standingOf(s, t);
  const taught = teaches(s, t);
  const learnWhy = cannotLearn(s, t);
  // Fixed as the panel opens, so a Trade button never slides under the finger that just traded.
  const [list] = useState(() => offers(s, t));
  const now = offers(s, t).map((o) => JSON.stringify(o.loot));
  return (
    <div data-testid="town">
      <p>{townLine(s, t)}</p>
      <p class="status">
        A level {townLevel(s, t)} town. They are {word} with you. {why} {TOWNS[t]!.temper}
      </p>
      <h3>Its people</h3>
      <ul class="projects folk">
        {townsfolk(s, t).map((p) => (
          <li key={p.name} class="person">
            <strong>{p.name}</strong>
            <span>{p.work}</span>
            <span class="does">“{p.says}”</span>
          </li>
        ))}
      </ul>
      <h3>Trade</h3>
      {list.length ? (
        <ul class="projects">
          {list.map(({ loot, price }) => {
            const traded = !now.includes(JSON.stringify(loot));
            const left = traded ? null : cannotTrade(s, loot, t);
            return (
              <li key={JSON.stringify(loot)}>
                <span class="does">
                  {lootLine(loot)} {usedFor(loot)}
                </span>
                <span>
                  For <Cost cost={price} /> from your stores.
                </span>
                {traded ? (
                  <span class="note">Traded</span>
                ) : left ? (
                  <span class="note">{left}</span>
                ) : (
                  <button class="primary" onClick={() => act({ type: 'trade', loot, town: t })}>
                    Trade
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>They hold nothing you lack just now. As they grow, they will have more.</p>
      )}
      {taught && (
        <>
          <h3>Teaching</h3>
          <p>
            They know how to make a {RECIPES[taught].name.toLowerCase()}.{' '}
            {learnWhy ? `${learnWhy}.` : 'They will show you, as a friend.'}
          </p>
          {!learnWhy && (
            <button class="primary" onClick={() => act({ type: 'learn', town: t })}>
              Learn the {RECIPES[taught].name.toLowerCase()}
            </button>
          )}
        </>
      )}
    </div>
  );
}

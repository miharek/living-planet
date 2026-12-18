import { NEIGHBOUR, TOWNS } from '../balance';
import type { Action } from '../sim/actions';
import { article } from '../sim/buildings';
import {
  amendsOf,
  cannotAmend,
  cannotLearn,
  cannotTrade,
  offers,
  standingOf,
  teaches,
  townLevel,
  townLine,
  townsfolk,
  troubleLine,
  troubleOf,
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
  // Fixed as the panel opens too, so learning says so rather than the section just going.
  const [taught] = useState(() => teaches(s, t));
  const learned = taught !== null && s.recipes.includes(taught);
  const learnWhy = cannotLearn(s, t);
  // Fixed as the panel opens, so a Trade button never slides under the finger that just traded.
  const [list] = useState(() => offers(s, t));
  const live = offers(s, t);
  const now = live.map((o) => JSON.stringify(o.loot));
  const trouble = troubleOf(s, t);
  // Fixed as the panel opens, so the amends stay said after they are made.
  const [wronged] = useState(() => trouble !== 'none');
  const amendsWhy = cannotAmend(s, t);
  return (
    <div data-testid="town">
      <p>{townLine(s, t)}</p>
      {trouble !== 'none' && (
        <p class="trouble" data-testid="trouble">
          {troubleLine(s, t)}{' '}
          {trouble === 'complaint'
            ? `Their prices are ${NEIGHBOUR.complaintPrice} times what they were until you make amends.`
            : 'Make amends to open it again.'}
        </p>
      )}
      <p class="status">
        A level {townLevel(s, t)} town. They are {word} with you. {trouble === 'none' && why}{' '}
        {TOWNS[t]!.temper}
      </p>
      {wronged && (
        <>
          <h3>Make amends</h3>
          {trouble === 'none' ? (
            <p class="note">Amends made. They are {word} with you again.</p>
          ) : (
            <ul class="projects">
              <li>
                <span class="does">They ask a gift: {TOWNS[t]!.gift}</span>
                <span>
                  <Cost cost={amendsOf(s, t)} /> from your stores, for the harm done.
                </span>
                {amendsWhy ? (
                  <span class="note">{amendsWhy}</span>
                ) : (
                  <button class="primary" onClick={() => act({ type: 'amends', town: t })}>
                    Make amends
                  </button>
                )}
              </li>
            </ul>
          )}
        </>
      )}
      <h3>Trade</h3>
      {trouble === 'closed' ? (
        <p class="note">Their market is closed to you.</p>
      ) : list.length ? (
        <ul class="projects">
          {list.map(({ loot, price: was }) => {
            const traded = !now.includes(JSON.stringify(loot));
            // The price as asked now: it rises with a complaint and falls with amends.
            const price =
              live.find((o) => JSON.stringify(o.loot) === JSON.stringify(loot))?.price ?? was;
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
                  <span class="note">Traded: it is yours now.</span>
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
          {learned ? (
            <p class="note">
              You learned the {RECIPES[taught].name.toLowerCase()}. It is in your recipes now.
            </p>
          ) : (
            <p>
              They know how to make a {RECIPES[taught].name.toLowerCase()}.{' '}
              {trouble === 'closed'
                ? 'They will show you once amends are made.'
                : learnWhy
                  ? `${learnWhy}.`
                  : 'They will show you, as a friend.'}
            </p>
          )}
          {!learned && !learnWhy && (
            <button class="primary" onClick={() => act({ type: 'learn', town: t })}>
              Learn the {RECIPES[taught].name.toLowerCase()}
            </button>
          )}
        </>
      )}
      {/* The things to do first, then who lives here (end-of-run review). */}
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
    </div>
  );
}

import type { Signal } from '@preact/signals';
import type { Action } from '../sim/actions';
import { BUILDINGS, type BuildingId } from '../sim/buildings';
import { depthOf } from '../sim/caves';
import { helpers } from '../sim/economy';
import { unlocked } from '../sim/insights';
import { cannotEat } from '../sim/night';
import { nextCost } from '../sim/plans';
import type { State } from '../sim/state';
import { Blanket } from './Blanket';
import { Cost } from './Cost';
import { Modal } from './Modal';
import { RecipeBook } from './RecipeBook';

export type PackTab = 'Carry' | 'Make' | 'Build';
/** What a tap on land places: a building, or 'look' to open the land's own sheet. */
export type Placing = BuildingId | 'look';

/**
 * The one place for what the player has and what they can do with it (docs/DECISIONS.md, run 5):
 * the blanket, the recipes and what can be built. Before, each was a button of its own.
 */
export function Pack(props: {
  state: State;
  tab: Signal<PackTab>;
  act: (a: Action) => void;
  /** Starts choosing where a building goes. */
  place: (what: Placing) => void;
  mate: { name: string; show: () => void } | null;
  close: () => void;
}) {
  const { state: s, act, mate } = props;
  // Nothing is built from the list below: a mine is made there, from its recipe.
  const tabs: PackTab[] = depthOf(s) ? ['Carry', 'Make'] : ['Carry', 'Make', 'Build'];
  const tab = tabs.includes(props.tab.value) ? props.tab.value : 'Carry';
  return (
    <Modal title="Your pack" action="Close" close={props.close}>
      <div class="tabs" role="group" aria-label="Pack">
        {tabs.map((t) => (
          <button
            key={t}
            class="tab"
            aria-pressed={t === tab}
            onClick={() => (props.tab.value = t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'Carry' && (
        <>
          <Blanket state={s} act={act} />
          {(!cannotEat(s) || mate) && (
            <div class="menu">
              {!cannotEat(s) && (
                <button class="secondary" onClick={() => act({ type: 'eat' })}>
                  Eat a meal
                </button>
              )}
              {mate && (
                <button class="secondary" onClick={mate.show}>
                  With {mate.name}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {tab === 'Make' && <RecipeBook state={s} act={act} />}
      {tab === 'Build' && <BuildList state={s} place={props.place} />}
    </Modal>
  );
}

/** Every building the town knows: what it does and takes, and a tap to choose where it goes. */
function BuildList({ state: s, place }: { state: State; place: (what: Placing) => void }) {
  const ids = (Object.keys(BUILDINGS) as BuildingId[]).filter(
    (id) =>
      !BUILDINGS[id].crafted &&
      unlocked(s, id) &&
      !(BUILDINGS[id].unique && s.buildings.some((b) => b.type === id)),
  );
  const crew = helpers(s);
  return (
    <>
      <p>Pick one, then tap where it goes. It rises as materials reach camp.</p>
      <ul class="build-list" data-testid="build-list">
        {ids.map((id) => {
          const cost = nextCost(s, id);
          return (
            <li key={id}>
              <button onClick={() => place(id)}>
                <strong>{BUILDINGS[id].name}</strong>
                <Cost cost={cost} />
                <span class="does">{BUILDINGS[id].does}</span>
                {BUILDINGS[id].workers > crew.total - crew.used && (
                  <span class="note">Needs a helper: a hut brings two.</span>
                )}
              </button>
            </li>
          );
        })}
        <li>
          <button onClick={() => place('look')}>
            <strong>Look at the land</strong>
            <span class="does">
              Tap any place to see what fits there, clear it, or send a scout.
            </span>
          </button>
        </li>
      </ul>
    </>
  );
}

/** What is said while choosing where a building goes. */
export const placingLine = (what: Placing) =>
  what === 'look'
    ? 'Tap a place to see what fits there'
    : `Tap where the ${BUILDINGS[what].name.toLowerCase()} goes: on ${BUILDINGS[what].placedOn.join(' or ')}`;

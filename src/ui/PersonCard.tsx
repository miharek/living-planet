import type { Signal } from '@preact/signals';
import { keysOf, people, pose } from '../render/life';
import { article, BUILDINGS, nameOf } from '../sim/buildings';
import type { Placed, State } from '../sim/state';
import { workAt } from '../sim/works';
import { standingFor } from '../sim/people';
import type { Action } from '../sim/actions';
import { residents } from '../sim/wishes';
import { Wish } from './Residents';

/** A person tapped on the map: who they are, where they live and work, and what they're doing. */
export function PersonCard({
  state,
  who,
  act,
}: {
  state: Signal<State>;
  who: Signal<number | null>;
  act: (a: Action) => void;
}) {
  if (who.value === null) return null;
  const s = state.value;
  const p = people(s)[who.value];
  if (!p) return null;
  const q = pose(p, s.time);
  const name = (type: keyof typeof BUILDINGS) => BUILDINGS[type].name.toLowerCase();
  const job = p.job === undefined ? null : nameOf(s.buildings[p.job]!).toLowerCase();
  const home = s.buildings.find((b) => b.x === p.home[0] && b.y === p.home[1]);
  const store = p.store ? name(p.store) : null;
  const r = residents(s).find((o) => o.at === p.at);
  const doing = {
    'with you': 'Walking with you.',
    asleep: 'Asleep at home.',
    home: 'At home.',
    idle: p.sulk
      ? 'Standing about by the door instead of going to work.'
      : 'Sitting by the door. There is no work for them yet.',
    'to work': `Walking to the ${job}.`,
    working: `At work at the ${job}.`,
    carrying: `Carrying ${q.carrying} to the ${store}.`,
    back: `Walking back from the ${store}.`,
    'to home': 'Walking home.',
  }[q.doing];
  // Their own improvement of their home or work, if one is under way (docs/PLANET.md section 10).
  const mine = [home, p.job === undefined ? undefined : s.buildings[p.job]];
  const work = mine
    .map((b) => b && ([b, s.works[workAt(s, b.x, b.y)]?.to] as const))
    .find((w): w is readonly [Placed, number] => !!w && w[1] !== undefined);
  const { word, why } = standingFor(s, keysOf(s, p));
  return (
    <section class="card tile-sheet" aria-label={p.name} data-person={who.value}>
      <header>
        <h2>{p.name}</h2>
        <button class="close" aria-label="Close" onClick={() => (who.value = null)}>
          ×
        </button>
      </header>
      <p class="status">{doing}</p>
      {r && (
        <div class="wish" data-testid="wish">
          <Wish s={s} r={r} act={act} />
        </div>
      )}
      <p
        class={word === 'restless' || word === 'unhappy' ? 'trouble' : 'status'}
        data-testid="person-standing"
      >
        {p.name} is {word} with you{why ? `: ${why[0]!.toLowerCase()}${why.slice(1)}` : '.'}
      </p>
      {(word === 'restless' || word === 'unhappy') && (
        <p class="why" data-testid="person-mend">
          Upgrading their home or workplace wins them back.
        </p>
      )}
      {work && (
        <p class="status">
          Rebuilding the {nameOf(work[0]).toLowerCase()} as{' '}
          {article(nameOf({ ...work[0], level: work[1] })).toLowerCase()}, in their own time.
        </p>
      )}
      <p class="why">
        Lives in the {home ? nameOf(home).toLowerCase() : name(p.homeType)}.{' '}
        {job ? `Works at the ${job}.` : p.along ? 'Their work waits.' : 'Has no work yet.'}
      </p>
    </section>
  );
}

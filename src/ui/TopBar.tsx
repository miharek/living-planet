import type { Signal } from '@preact/signals';
import { idle as idleOf } from '../sim/buildings';
import { caps, effectiveRates, helpers, hunger, warmth } from '../sim/economy';
import { AGE_NAMES, type Age } from '../sim/lean';
import { needOf } from '../sim/plans';
import { PROJECTS, teaching } from '../sim/research';
import { BASICS, known, RESOURCES, type Resource, type State } from '../sim/state';
import { clock, phaseAt, season } from '../sim/time';
import { Icon } from './Cost';
import { capital, num, short } from './text';

/**
 * The title card and the resource bar (SPEC section 17). The owner wants everything at a
 * glance: each store's amount, cap and rate a minute, and helpers at work with the idle ones.
 * The title card opens the world panel; the bar opens the ledger.
 */
export function TopBar(props: {
  name: string;
  state: Signal<State>;
  open: () => void;
  ledger: () => void;
}) {
  const s = props.state.value;
  const { day, hour } = clock(s);
  const cap = caps(s);
  const rate = effectiveRates(s);
  const fed = hunger(s);
  const warm = warmth(s);
  const out = fed < 1 && warm < 1 ? 'food and firewood' : fed < 1 ? 'food' : 'firewood';
  const crew = helpers(s);
  // Buildings that need a helper and have none: said here so they are never missed.
  const idle = idleOf(s).filter(Boolean).length;
  const study = PROJECTS.find((p) => p.id === s.studying);
  const cell = (res: Resource) => {
    const amount = Math.floor(s.resources[res]);
    // An empty store that plans are taking from is filling them, not idle: say so.
    const toPlans =
      amount < 1 && rate[res] > 0 && s.plans.some((_, i) => (needOf(s, i)[res] ?? 0) > 0);
    return (
      <span
        key={res}
        class={amount >= cap[res] ? 'cell is-full' : 'cell'}
        data-testid={`stock-${res}`}
      >
        <span class="label">
          <Icon res={res} />
          {capital(res)}
        </span>
        <span class="amount">
          {short(amount)}
          <small>/{short(cap[res])}</small>
        </span>
        <span class={rate[res] < 0 ? 'rate is-falling' : 'rate'}>
          {toPlans
            ? 'into plans'
            : rate[res]
              ? `${rate[res] > 0 ? '+' : '−'}${num(Math.abs(rate[res]))}/min`
              : '\u00a0'}
        </span>
      </span>
    );
  };
  return (
    <header class="top">
      <button
        class="card title-card"
        onClick={props.open}
        aria-label={`${props.name}, world panel`}
      >
        <strong>{props.name}</strong>
        <span>
          Day {day} · {season(s)} · {phaseAt(hour)}
        </span>
        <span class="age">{capital(AGE_NAMES[s.age as Age])}</span>
        {study && (
          // Words and a bar, no number: the main screen keeps its numbers to the bar.
          <span class="study" data-testid="title-study">
            Studying {study.name.toLowerCase()}
            <i
              style={{
                width: `${Math.min(100, (100 * (s.progress[study.id] ?? 0)) / study.when.study)}%`,
              }}
            />
          </span>
        )}
        {!study && teaching(s) > 0 && (
          <span class="study is-idle" data-testid="title-study">
            Choose what to study
          </span>
        )}
        {Math.min(fed, warm) < 1 && <span class="hungry">Out of {out}: work is slower</span>}
      </button>
      {/* No label, so a screen reader reads the amounts themselves. */}
      <button class="card resource-bar" onClick={props.ledger}>
        {BASICS.map(cell)}
        <span class="cell">
          <span class="label">Helpers</span>
          <span class="amount" data-testid="bar-helpers">
            {crew.used}
            <small>/{crew.total}</small>
          </span>
          <span class="rate is-falling" data-testid="bar-idle">
            {idle ? `${idle} idle` : '\u00a0'}
          </span>
        </span>
        {/* Materials join the grid, five to a row, once the player knows them. */}
        {RESOURCES.filter((res) => !BASICS.includes(res) && known(s, res)).map(cell)}
      </button>
    </header>
  );
}

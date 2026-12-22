import type { Signal } from '@preact/signals';
import { idle as idleOf } from '../sim/buildings';
import { caps, effectiveRates, helpers, hunger, warmth } from '../sim/economy';
import { AGE_NAMES, type Age } from '../sim/lean';
import { needOf } from '../sim/plans';
import { PROJECTS, teaching } from '../sim/research';
import { BASICS, known, RESOURCES, type Resource, type State } from '../sim/state';
import { clock, phaseAt, season } from '../sim/time';
import { cold, nearWarmth, worn } from '../sim/night';
import { signOf } from '../sim/sea';
import { saying } from '../sim/wishes';
import { CAVES, VEHICLES } from '../balance';
import { depthOf, mouthNear } from '../sim/caves';
import { placeName } from '../sim/names';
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
  const sign = s.riding && VEHICLES[s.riding].on ? signOf(s) : null;
  // Below, the card names the cave and how deep the explorer is (run 3, caves).
  const depth = depthOf(s);
  const mouth = depth ? mouthNear(s, s.me.x, s.me.y, CAVES.window) : null;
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
        {/* Turns with the view, so "west" in a hint can be found on screen. */}
        <span class="compass" aria-hidden="true" data-testid="compass">
          <b>N</b>
        </span>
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
        {saying(s) && (
          // What the one walking along says of the way on (sim/wishes.ts).
          <span class="sign" data-testid="title-companion">
            {saying(s)}
          </span>
        )}
        {sign && (
          // Out on the water, the sea tells where land lies (run 1, the seas).
          <span class="sign" data-testid="title-sign">
            Land lies to the {sign.way}. {sign.line}.
          </span>
        )}
        {depth > 0 && (
          <span class="sign" data-testid="title-cave">
            {mouth ? `${placeName(s, 'cave', mouth.x, mouth.y)}: below` : 'Below'} the hill, depth{' '}
            {depth}
          </span>
        )}
        <Body state={s} />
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

/** A word for each quarter of warmth and of fullness, from run out to whole. */
const WARMTH = ['Frozen through', 'Cold', 'Cool', 'Warm'];
const FULLNESS = ['Faint with hunger', 'Hungry', 'Peckish', 'Fed'];
const word = (words: string[], n: number) => words[n <= 0 ? 0 : Math.min(3, Math.ceil(n * 4) - 1)]!;

/** The explorer's warmth and fullness, as words and thin bars: no numbers on the main screen. */
function Body({ state }: { state: State }) {
  const { warmth, fullness } = state.body;
  return (
    <span class="body" data-testid="title-body">
      <span class="feel" data-warmth={warmth.toFixed(3)}>
        {word(WARMTH, warmth)}
        <i class="is-warm" style={{ width: `${100 * warmth}%` }} />
      </span>
      <span class="feel" data-fullness={fullness.toFixed(3)}>
        {word(FULLNESS, fullness)}
        <i class="is-full" style={{ width: `${100 * fullness}%` }} />
      </span>
      {worn(state) ? (
        <span class="hungry">
          Worn out: walking slower until a fire or dawn. A campfire is in the recipes.
        </span>
      ) : (
        warmth < 0.5 &&
        cold(state) &&
        !nearWarmth(state) && (
          <span class="hungry">Cold out here: a campfire or a hut warms you. See the recipes.</span>
        )
      )}
    </span>
  );
}

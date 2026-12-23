import type { Signal } from '@preact/signals';
import { atCamp } from '../sim/bag';
import { caps, hunger, warmth } from '../sim/economy';
import { PROJECTS, teaching } from '../sim/research';
import { BASICS, known, RESOURCES, type State } from '../sim/state';
import { clock, phaseAt, season } from '../sim/time';
import { cold, nearWarmth, worn } from '../sim/night';
import { signOf } from '../sim/sea';
import { saying } from '../sim/wishes';
import { CAVES, VEHICLES } from '../balance';
import { depthOf, mouthNear } from '../sim/caves';
import { placeName } from '../sim/names';
import { Icon } from './Cost';
import { capital, short } from './text';

/**
 * What the player sees of themselves (the owner, 22 December 2026): what they can use here as icons
 * and counts, which open the pack; then the compass, the day, and how warm and fed they are, which
 * open the world panel: the town, its amounts and rates, its studies, and the journal.
 */
export function TopBar(props: {
  name: string;
  state: Signal<State>;
  open: () => void;
  /** Opens the pack, where all of it can be used. */
  pack: () => void;
}) {
  const s = props.state.value;
  const { day, hour } = clock(s);
  const cap = caps(s);
  // At camp what is kept there, elsewhere what is carried: what can be used here (run 5).
  const camp = atCamp(s);
  const shown = RESOURCES.filter((res) =>
    camp ? BASICS.includes(res) || known(s, res) : (s.bag[res] ?? 0) >= 1,
  );
  const fed = hunger(s);
  const warm = warmth(s);
  const out = fed < 1 && warm < 1 ? 'food and firewood' : fed < 1 ? 'food' : 'firewood';
  const study = PROJECTS.find((p) => p.id === s.studying);
  const sign = s.riding && VEHICLES[s.riding].on ? signOf(s) : null;
  // Below, the card names the cave and how deep the explorer is (run 3, caves).
  const depth = depthOf(s);
  const mouth = depth ? mouthNear(s, s.me.x, s.me.y, CAVES.window) : null;
  return (
    <header class="top">
      {/* No label, so a screen reader reads the amounts themselves. */}
      <button class="resource-bar" onClick={props.pack}>
        <span class="where">{camp ? 'Camp' : 'On you'}</span>
        {shown.map((res) => {
          const amount = Math.floor(camp ? s.resources[res] : s.bag[res]!);
          const full = camp && amount >= cap[res];
          return (
            <span
              key={res}
              class={full ? 'cell is-full' : 'cell'}
              data-testid={`${camp ? 'stock' : 'bag'}-${res}`}
            >
              <Icon res={res} />
              <span class="sr-only">{capital(res)} </span>
              <span class="amount">{short(amount)}</span>
              {full && <span class="sr-only"> full</span>}
            </span>
          );
        })}
      </button>
      <button class="title-card" onClick={props.open} aria-label={`${props.name}, world panel`}>
        {/* Turns with the view, so "west" in a hint can be found on screen. */}
        <span class="compass" aria-hidden="true" data-testid="compass">
          <b>N</b>
        </span>
        <span class="day">
          Day {day} · {season(s)} · {phaseAt(hour)}
        </span>
        <Body state={s} />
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
        <span class="meter">
          <i class="is-warm" style={{ width: `${100 * warmth}%` }} />
        </span>
      </span>
      <span class="feel" data-fullness={fullness.toFixed(3)}>
        {word(FULLNESS, fullness)}
        <span class="meter">
          <i class="is-fed" style={{ width: `${100 * fullness}%` }} />
        </span>
      </span>
      {worn(state) ? (
        <span class="hungry">
          Worn out: walking slower until a fire or dawn. Make a campfire from your pack.
        </span>
      ) : (
        warmth < 0.5 &&
        cold(state) &&
        !nearWarmth(state) && (
          <span class="hungry">
            Cold out here: a campfire or a hut warms you. Your pack can make a fire.
          </span>
        )
      )}
    </span>
  );
}

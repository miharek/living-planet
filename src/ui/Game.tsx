import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import type { Settings } from '../save/settings';
import type { importText } from '../save/transfer';
import type { Action } from '../sim/actions';
import type { AwayReport } from '../sim/explore';
import { atCamp, stacks } from '../sim/bag';
import { byFurnace } from '../sim/smelt';
import { NIGHT } from '../balance';
import type { Age } from '../sim/lean';
import type { State } from '../sim/state';
import { AwayModal } from './AwayModal';
import { Furnace } from './Furnace';
import { Intro } from './Intro';
import { Modal } from './Modal';
import { Pack, placingLine, type PackTab, type Placing } from './Pack';
import { PersonCard } from './PersonCard';
import { Pops, type Pop } from './Pops';
import { TileSheet } from './TileSheet';
import { Toasts } from './Toasts';
import { Town } from './Town';
import { TopBar } from './TopBar';
import { WorldPanel } from './WorldPanel';

interface Props {
  name: string;
  state: Signal<State>;
  selected: Signal<{ x: number; y: number } | null>;
  /** What a tap on land places, while choosing where to build, or null. */
  placing: Signal<Placing | null>;
  who: Signal<number | null>;
  notice: Signal<string | null>;
  report: Signal<AwayReport | null>;
  toasts: Signal<string[]>;
  pops: Signal<Pop[]>;
  intro: Signal<boolean>;
  settings: Signal<Settings>;
  exportSave: () => string;
  replace: (next: ReturnType<typeof importText> | 'new') => void;
  act: (action: Action) => void;
  /** The nearest thing and the button's word for it, or null. */
  nearest: ReadonlySignal<{
    x: number;
    y: number;
    verb: string;
    gather: boolean;
    blow?: true;
  } | null>;
  doNearest: () => void;
  /** The button held down or let go: held at a tree or a rock, it strikes blow after blow. */
  press: (down: boolean) => void;
  /** Whether the explorer can eat a meal now, from the town's food. */
  canEat: ReadonlySignal<boolean>;
  /** "Ride the bike" or Get off, when a vehicle can be got on or off here, or null (P3a). */
  ride: ReadonlySignal<string | null>;
  /** The shallow water ahead that stones would fill, or null (sim/cross.ts). */
  step: ReadonlySignal<{ x: number; y: number } | null>;
  /** Load the van or Unload, when the van can do either here, or null (P3b). */
  haul: ReadonlySignal<'Load the van' | 'Unload' | null>;
  /** The cell underfoot a road can be laid on while riding, or null (P3b). */
  lay: ReadonlySignal<{ x: number; y: number } | null>;
  /** The neighbouring town the explorer is in, by index and name, or null (P3c). */
  visit: ReadonlySignal<{ town: number; name: string } | null>;
  /** Go in at a cave mouth in reach, or Go out at it from below, or null (run 3, caves). */
  cave: ReadonlySignal<keyof typeof CAVE_MOVES | null>;
  /** Who walks along: their name and place in the list of people, or null. */
  mate: ReadonlySignal<{ name: string; i: number } | null>;
}

/** The world panel, open on one of its tabs, or closed. */
const panel = signal<'world' | 'ledger' | 'research' | 'pack' | 'furnace' | 'town' | null>(null);

/** The pack's tab, kept while it is closed. */
const packTab = signal<PackTab>('Carry');

/** Everything on top of the scene. One modal at a time: intro, then away report, then panel. */

/** The cave button's word and the move it makes (run 3, caves and cycle 4). */
const CAVE_MOVES = {
  'Go in': 'go-in',
  'Go out': 'go-out',
  'Go down': 'go-down',
  'Go up': 'go-up',
} as const;

/** The one button. At a tree or a rock it strikes as it is pressed, and on while it is held. */
function Do(props: { verb: string; go: () => void; press?: (down: boolean) => void }) {
  const struck = useRef(false);
  return (
    <button
      class={props.press ? 'do card is-blow' : 'do card'}
      onPointerDown={() => {
        struck.current = !!props.press;
        if (!props.press) return;
        const { press } = props;
        press(true);
        const up = () => {
          press(false);
          removeEventListener('pointerup', up);
          removeEventListener('pointercancel', up);
        };
        addEventListener('pointerup', up);
        addEventListener('pointercancel', up);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // The press already struck; a key or a screen reader comes only as a click.
        if (!struck.current) props.go();
        struck.current = false;
      }}
    >
      {props.verb}
    </button>
  );
}

export function Game(props: Props) {
  const { name, state, selected, notice, report, toasts, pops, intro, act } = props;
  let modal = null;
  if (intro.value) modal = <Intro name={name} close={() => (intro.value = false)} />;
  else if (report.value)
    modal = (
      <AwayModal
        report={report.value}
        age={state.value.age as Age}
        land={state.value}
        close={() => (report.value = null)}
      />
    );
  else if (panel.value === 'furnace')
    modal = (
      <Modal title="The furnace" action="Done" close={() => (panel.value = null)}>
        <Furnace state={state.value} act={act} />
      </Modal>
    );
  else if (panel.value === 'pack')
    modal = (
      <Pack
        state={state.value}
        tab={packTab}
        act={act}
        place={(what) => {
          panel.value = null;
          props.placing.value = what;
        }}
        mate={
          props.mate.value && {
            name: props.mate.value.name,
            show: () => {
              panel.value = null;
              props.who.value = props.mate.value!.i;
            },
          }
        }
        close={() => (panel.value = null)}
      />
    );
  else if (panel.value === 'town' && props.visit.value)
    modal = (
      <Modal title={props.visit.value.name} action="Close" close={() => (panel.value = null)}>
        <Town state={state.value} town={props.visit.value.town} act={act} />
      </Modal>
    );
  else if (panel.value && panel.value !== 'town')
    modal = (
      <WorldPanel
        key={panel.value}
        tab={panel.value}
        act={act}
        name={name}
        state={state.value}
        settings={props.settings}
        exportSave={props.exportSave}
        replace={props.replace}
        close={() => (panel.value = null)}
        show={(tile) => {
          panel.value = null;
          selected.value = tile;
        }}
      />
    );
  // The big button is the real next step: visiting a town or getting on a vehicle beats the
  // nearest cell, which then joins the small buttons (end-of-run review).
  const visit = props.visit.value;
  const boarding = props.ride.value?.startsWith('Ride') ? props.ride.value : null;
  const near = props.nearest.value;
  // A cave mouth in reach is the way on: it beats the vehicle and the nearest cell.
  const cave = props.cave.value;
  const furnace = byFurnace(state.value);
  const lead = visit ? 'visit' : cave ? 'cave' : boarding ? 'ride' : furnace ? 'furnace' : 'near';
  const main =
    lead === 'visit'
      ? { verb: `Visit ${visit!.name}`, go: () => (panel.value = 'town') }
      : lead === 'cave'
        ? { verb: cave!, go: () => act({ type: CAVE_MOVES[cave!] }) }
        : lead === 'ride'
          ? { verb: boarding!, go: () => act({ type: 'ride' }) }
          : lead === 'furnace'
            ? { verb: 'Work the furnace', go: () => (panel.value = 'furnace') }
            : near && { verb: near.verb, go: props.doNearest };
  const chip = (name: string, verb: string, go: () => void) => (
    <button key={name} class={`${name} card`} onClick={go}>
      {verb}
    </button>
  );
  const { ride, haul, lay, step, canEat } = props;
  const also = [
    ride.value && lead !== 'ride' && chip('ride', ride.value, () => act({ type: 'ride' })),
    haul.value && chip('haul', haul.value, () => act({ type: 'haul' })),
    lay.value &&
      chip('lay', 'Lay road', () => act({ type: 'craft', recipe: 'road', ...lay.value! })),
    atCamp(state.value) &&
      stacks(state.value.bag).length > 0 &&
      chip('stow', 'Put it all down', () => act({ type: 'stow' })),
    step.value &&
      chip('step', 'Drop stones to step on', () => act({ type: 'drop', ...step.value! })),
    // Only once hungry: before that a meal is in the pack.
    canEat.value &&
      state.value.body.fullness <= NIGHT.askBelow &&
      chip('eat', 'Eat', () => act({ type: 'eat' })),
    furnace &&
      lead !== 'furnace' &&
      chip('smelt', 'Work the furnace', () => (panel.value = 'furnace')),
    // A full store is only worth the big button, when nothing else is there.
    near &&
      lead !== 'near' &&
      !near.verb.endsWith('full') &&
      chip('near', near.verb, props.doNearest),
  ].filter(Boolean);
  const free = !selected.value && props.who.value === null && !modal;
  return (
    <>
      <TopBar
        name={name}
        state={state}
        open={() => {
          selected.value = null;
          panel.value = 'world';
        }}
        pack={() => {
          selected.value = null;
          packTab.value = 'Carry';
          panel.value = 'pack';
        }}
      />
      <Toasts toasts={toasts} />
      <Pops pops={pops} />
      <TileSheet
        state={state}
        tile={selected}
        notice={notice}
        act={act}
        close={() => (selected.value = null)}
        ledger={() => {
          selected.value = null;
          panel.value = 'ledger';
        }}
        research={() => {
          selected.value = null;
          panel.value = 'research';
        }}
      />
      <PersonCard state={state} who={props.who} act={act} />
      {/* The one button: never over a sheet, a card or a dialog (docs/PLANET.md section 16). */}
      {/* Choosing where a building goes is a moment of its own: nothing else is offered. */}
      {free && props.placing.value && (
        <>
          <p class="placing card">{placingLine(props.placing.value)}</p>
          <button class="do card" onClick={() => (props.placing.value = null)}>
            Done building
          </button>
        </>
      )}
      {/* The one button: never over a sheet, a card or a dialog (docs/PLANET.md section 16). */}
      {free && !props.placing.value && main && (
        <Do
          verb={main.verb}
          go={main.go}
          press={lead === 'near' && near!.blow ? props.press : undefined}
        />
      )}
      {free && !props.placing.value && (
        <button class="pack-button card" onClick={() => (panel.value = 'pack')}>
          Pack
        </button>
      )}
      {/* What else can be done right here, the most telling first; three at most. */}
      {free && !props.placing.value && <div class="side">{also.slice(0, 3)}</div>}
      {modal}
    </>
  );
}

import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import type { Settings } from '../save/settings';
import type { importText } from '../save/transfer';
import type { Action } from '../sim/actions';
import type { AwayReport } from '../sim/explore';
import { atCamp, stacks } from '../sim/bag';
import { byFurnace } from '../sim/smelt';
import type { Age } from '../sim/lean';
import type { State } from '../sim/state';
import { AwayModal } from './AwayModal';
import { Blanket } from './Blanket';
import { Furnace } from './Furnace';
import { Intro } from './Intro';
import { Modal } from './Modal';
import { PersonCard } from './PersonCard';
import { RecipeBook } from './RecipeBook';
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
const panel = signal<'world' | 'ledger' | 'research' | 'book' | 'pack' | 'furnace' | 'town' | null>(
  null,
);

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
  else if (panel.value === 'book')
    modal = (
      <Modal title="Recipe book" action="Close" close={() => (panel.value = null)}>
        <RecipeBook state={state.value} act={act} />
      </Modal>
    );
  else if (panel.value === 'furnace')
    modal = (
      <Modal title="The furnace" action="Done" close={() => (panel.value = null)}>
        <Furnace state={state.value} act={act} />
      </Modal>
    );
  else if (panel.value === 'pack')
    modal = (
      <Modal title="Your pack" action="Close" close={() => (panel.value = null)}>
        <Blanket state={state.value} act={act} />
      </Modal>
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
  const lead = visit ? 'visit' : cave ? 'cave' : boarding ? 'ride' : 'near';
  const main =
    lead === 'visit'
      ? { verb: `Visit ${visit!.name}`, go: () => (panel.value = 'town') }
      : lead === 'cave'
        ? { verb: cave!, go: () => act({ type: CAVE_MOVES[cave!] }) }
        : lead === 'ride'
          ? { verb: boarding!, go: () => act({ type: 'ride' }) }
          : near && { verb: near.verb, go: props.doNearest };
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
        ledger={() => {
          selected.value = null;
          panel.value = 'ledger';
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
      {main && free && (
        <Do
          verb={main.verb}
          go={main.go}
          press={lead === 'near' && near!.blow ? props.press : undefined}
        />
      )}
      {free && (
        <button class="book card" onClick={() => (panel.value = 'book')}>
          Recipes
        </button>
      )}
      {free && (
        <button class="pack-button card" onClick={() => (panel.value = 'pack')}>
          Pack
        </button>
      )}
      {/* The side buttons, stacked from the bottom; a short screen wraps them leftward. */}
      {free && (
        <div class="side">
          {/* A full store is only worth the big button, when nothing else is there. */}
          {near && lead !== 'near' && !near.verb.endsWith('full') && (
            <button class="near card" onClick={props.doNearest}>
              {near.verb}
            </button>
          )}
          {props.mate.value && (
            <button class="mate card" onClick={() => (props.who.value = props.mate.value!.i)}>
              With {props.mate.value.name}
            </button>
          )}
          {props.canEat.value && (
            <button class="eat card" onClick={() => act({ type: 'eat' })}>
              Eat
            </button>
          )}
          {props.ride.value && lead !== 'ride' && (
            <button class="ride card" onClick={() => act({ type: 'ride' })}>
              {props.ride.value}
            </button>
          )}
          {props.haul.value && (
            <button class="haul card" onClick={() => act({ type: 'haul' })}>
              {props.haul.value}
            </button>
          )}
          {atCamp(state.value) && stacks(state.value.bag).length > 0 && (
            <button class="stow card" onClick={() => act({ type: 'stow' })}>
              Put it all down
            </button>
          )}
          {byFurnace(state.value) && (
            <button class="smelt card" onClick={() => (panel.value = 'furnace')}>
              Work the furnace
            </button>
          )}
          {props.step.value && (
            <button class="step card" onClick={() => act({ type: 'drop', ...props.step.value! })}>
              Drop stones to step on
            </button>
          )}
          {props.lay.value && (
            <button
              class="lay card"
              onClick={() => act({ type: 'craft', recipe: 'road', ...props.lay.value! })}
            >
              Lay road
            </button>
          )}
        </div>
      )}
      {modal}
    </>
  );
}

import { TOWNS } from '../balance';
import {
  bondOf,
  standingOf,
  townLevel,
  townLine,
  townName,
  townWay,
  troubleLine,
} from '../sim/neighbour';
import { townAt } from '../sim/town';
import { standingFor } from '../sim/people';
import { keysOf, people, whoAt, type Person } from '../render/life';
import type { Signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { Settings } from '../save/settings';
import { importText } from '../save/transfer';
import { BUILDINGS, idle, type BuildingId } from '../sim/buildings';
import { caps, effectiveRates, helpers } from '../sim/economy';
import { blocked, needOf, planReady } from '../sim/plans';
import { Icon } from './Cost';
import { findBonus, placeAt } from '../sim/finds';
import { landName, placeLine, placeName } from '../sim/names';
import { landmassOf } from '../sim/sea';
import { sightBelowAt } from '../sim/caves';
import type { Action } from '../sim/actions';
import { hunger, warmth } from '../sim/economy';
import { INSIGHTS, learnedWhen, nextHint, unlocked } from '../sim/insights';
import { PROJECTS, studyable, teaching } from '../sim/research';
import { AGE_NAMES, lean, type Age } from '../sim/lean';
import { known, RESOURCES, type Entry, type State } from '../sim/state';
import { clock } from '../sim/time';
import { key, revealedTiles, worldName } from '../sim/world';
import { Modal } from './Modal';
import { ageText, capital, effectText, listOf, num, readyText, short } from './text';

const LEANS = [
  ['water', 'Water'],
  ['growth', 'Growth'],
  ['stone', 'Stone'],
] as const;

interface Props {
  /** The tab it opens on. */
  tab: 'world' | 'ledger' | 'research';
  /** Applies a player move: choosing a study. */
  act: (action: Action) => void;
  name: string;
  state: State;
  settings: Signal<Settings>;
  close: () => void;
  exportSave: () => string;
  /** Replaces this world with another and starts it. */
  replace: (next: ReturnType<typeof importText> | 'new') => void;
  /** Closes the panel and shows a place on the map. */
  show: (tile: { x: number; y: number }) => void;
}

type View = 'main' | 'ledger' | 'journal' | 'research' | 'export' | 'import' | 'new';

/**
 * Lean bars, insights, one hint, settings and the save menu (SPEC section 17), and the ledger
 * of amounts, caps and rates (REWORK R2).
 */
export function WorldPanel(props: Props) {
  const [view, setView] = useState<View>(props.tab === 'world' ? 'main' : props.tab);
  return (
    <Modal title={props.name} action="Close" close={props.close}>
      {(view === 'main' || view === 'ledger' || view === 'journal' || view === 'research') && (
        <div class="tabs" role="group" aria-label="Panel">
          <button class="tab" aria-pressed={view === 'main'} onClick={() => setView('main')}>
            World
          </button>
          <button class="tab" aria-pressed={view === 'ledger'} onClick={() => setView('ledger')}>
            Ledger
          </button>
          <button class="tab" aria-pressed={view === 'journal'} onClick={() => setView('journal')}>
            Journal
          </button>
          <button
            class="tab"
            aria-pressed={view === 'research'}
            onClick={() => setView('research')}
          >
            Research
          </button>
        </div>
      )}
      {view === 'ledger' && <Ledger {...props} />}
      {view === 'research' && <Research {...props} />}
      {view === 'journal' && <Journal {...props} />}
      {view === 'main' && <Overview {...props} />}
      {view === 'main' && <Menu {...props} go={setView} />}
      {view === 'export' && <Export {...props} back={() => setView('main')} />}
      {view === 'import' && <Import {...props} back={() => setView('main')} />}
      {view === 'new' && <NewWorld {...props} back={() => setView('main')} />}
    </Modal>
  );
}

const rank = (s: State, id: string) =>
  s.insights.includes(id) ? 2 : studyable(s, id) === null ? 0 : 1;

/**
 * What the schools' knowledge goes to (docs/EVOLVE.md, E2): every study with its name, a
 * sentence and what it does, the one being studied, and what each waits on.
 */
function Research({ state: s, act }: Props) {
  const rate = teaching(s) * Math.min(hunger(s), warmth(s));
  const schools = s.buildings.some((b) => BUILDINGS[b.type].teaches > 0);
  return (
    <>
      <p>
        {schools
          ? `Your schools teach ${num(rate)} knowledge a minute. ${
              s.studying ? 'It goes to what you study.' : 'Choose what it goes to.'
            }`
          : unlocked(s, 'school')
            ? 'Build a school, and what its children learn goes to what you choose here.'
            : `Schools come later. ${learnedWhen(s, 'school')}`}
        {s.knowledge >= 1 && ` ${num(Math.floor(s.knowledge))} knowledge waits for a study.`}
      </p>
      <ul class="projects">
        {/* What can be studied first, then what waits on another, then what is learned. */}
        {[...PROJECTS]
          .sort((a, b) => rank(s, a.id) - rank(s, b.id))
          .map((p) => {
            const done = s.insights.includes(p.id);
            const why = studyable(s, p.id);
            const have = Math.floor(s.progress[p.id] ?? 0);
            const now = s.studying === p.id;
            return (
              <li key={p.id} class={done ? 'is-done' : why ? 'is-later' : now ? 'is-now' : ''}>
                <strong>{p.name}</strong>
                <span>{p.hint}</span>
                <span class="does">{p.does}</span>
                {done ? (
                  <span class="note">Learned.</span>
                ) : why ? (
                  <span class="note">{why}.</span>
                ) : (
                  <>
                    <progress value={have} max={p.when.study} aria-label={`${p.name} studied`} />
                    <button
                      class={now ? 'primary' : 'secondary'}
                      aria-pressed={now}
                      onClick={() => act({ type: 'study', project: p.id })}
                    >
                      {now ? 'Studying' : 'Study'} · {have}/{p.when.study} knowledge
                    </button>
                  </>
                )}
              </li>
            );
          })}
      </ul>
    </>
  );
}

/**
 * Every place you or the scouts came upon, newest first: name, sentence, day and finder, and a way there
 * (REWORK R3). Places found before the journal was kept follow, without a day.
 */
function Journal({ state: s, show }: Props) {
  const noted = new Set(s.journal.filter((e) => !e.depth).map((e) => key(e.x, e.y)));
  const older = revealedTiles(s)
    .filter((t) => !noted.has(key(t.x, t.y)) && placeAt(s, t.x, t.y))
    .map((t): Entry => ({ x: t.x, y: t.y, day: 0, by: '' }));
  const list = [...[...s.journal].reverse(), ...older];
  // The neighbouring towns, once met, head the journal (P3c, run 1 cycle 4).
  const town = TOWNS.flatMap((_, t) => {
    const met = bondOf(s, t).met;
    if (met === null) return [];
    return [
      <li key={`town ${t}`}>
        <strong>{townName(s, t)}</strong>
        <span>{townLine(s, t)}</span>
        <span class="note">
          Met on day {clock({ time: met }).day}. They are {standingOf(s, t).word} with you.
        </span>
        {troubleLine(s, t) && <span class="note">{troubleLine(s, t)}</span>}
        <button class="secondary" onClick={() => show(townAt(s, t))}>
          Show
        </button>
      </li>,
    ];
  });
  // Stores taken at night by a wronged town, newest first, each with its cause (run 2, cycle 4).
  const taken = [...s.pilfers].reverse().map((p) => (
    <li key={`pilfer ${p.night}`}>
      <strong>Stores taken in the night</strong>
      <span>{p.line}</span>
      <span class="note">
        The night of day {p.day}. A guard on a watchtower, or amends, stops it.
      </span>
    </li>
  ));
  // Each land across the sea, landed on, follows (run 1, the seas).
  const lands = [...s.landfalls].reverse().map((l) => {
    const { name, line } = landName(s.seed, landmassOf(s, l.x, l.y) ?? 0);
    return (
      <li key={`land ${l.x},${l.y}`}>
        <strong>{name}</strong>
        <span>{line}</span>
        <span class="note">Landfall on day {l.day}.</span>
        <button class="secondary" onClick={() => show(l)}>
          Show
        </button>
      </li>
    );
  });
  if (!list.length && !town.length && !lands.length && !taken.length)
    return (
      <p>Nothing yet. Walk out or send a scout into the mist, and what is found is written here.</p>
    );
  return (
    <ul class="journal">
      {town}
      {taken}
      {lands}
      {list.map((e) => {
        // A sight below is named from its cave, and is not shown on the map (run 3, cycle 2).
        const deep = e.depth && sightBelowAt(s, e.depth, e.x, e.y);
        if (deep)
          return (
            <li key={`below ${e.depth}:${e.x},${e.y}`}>
              <strong>{deep.name}</strong>
              <span>{deep.said}</span>
              <span class="note">Found by you on day {e.day}, deep in a cave.</span>
            </li>
          );
        const kind = placeAt(s, e.x, e.y)!;
        return (
          <li key={key(e.x, e.y)}>
            <strong>{placeName(s, kind, e.x, e.y)}</strong>
            <span>{placeLine(s, kind, e.x, e.y)}</span>
            <span class="note">
              {e.by
                ? `Found by ${e.by === 'You' ? 'you' : e.by} on day ${e.day}.`
                : 'Found before the journal was kept.'}
            </span>
            <button class="secondary" onClick={() => show(e)}>
              Show
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** What is said of each town before it is met, by its index in TOWNS. */
const UNMET = [
  'Smoke rises far to the {way}: the town of another people, a bike ride away.',
  'Sailors tell of a market people across the sea, far to the {way}.',
];

function Overview({ state: s }: Props) {
  const score = lean(s);
  const top = Math.max(1, ...Object.values(score));
  const found = INSIGHTS.filter((i) => s.insights.includes(i.id));
  const hint = nextHint(s);
  return (
    <>
      <p>
        Day {clock(s).day}, {AGE_NAMES[s.age as Age]}. {ageText(s)}
      </p>
      <h3>Neighbours</h3>
      <div data-testid="neighbours">
        {TOWNS.map((_, t) => (
          <p key={t}>
            {bondOf(s, t).met === null
              ? UNMET[t]!.replace('{way}', townWay(s, t))
              : `${townName(s, t)}, to the ${townWay(s, t)}: a level ${townLevel(s, t)} town. They are ${standingOf(s, t).word} with you.`}
          </p>
        ))}
      </div>
      {(TOWNS.some((_, t) => bondOf(s, t).met !== null) || Object.keys(s.people).length > 0) && (
        <>
          <h3>Standing</h3>
          <ul class="standing" data-testid="standing">
            {Object.entries(s.people)
              .sort(([, a], [, b]) => a.standing - b.standing)
              .map(([at, n]) => {
                const { word, why } = standingFor(s, [at]);
                return (
                  <li key={at} data-testid="person-standing-row">
                    <strong>
                      {whoAt(s, at)}: {word}
                    </strong>
                    <span class="note">
                      Day {n.acts.at(-1)?.day}: {why}
                    </span>
                  </li>
                );
              })}
            {TOWNS.map((_, t) => {
              const { met, acts } = bondOf(s, t);
              if (met === null) return null;
              return (
                <li key={t}>
                  <strong>
                    {townName(s, t)}: {standingOf(s, t).word}
                  </strong>
                  {acts.length ? (
                    acts
                      .slice(-3)
                      .reverse()
                      .map((a, i) => (
                        <span key={i} class="note">
                          Day {a.day}: {a.cause}
                        </span>
                      ))
                  ) : (
                    <span class="note">{standingOf(s, t).why}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h3>What your world leans to</h3>
      <ul class="leans">
        {LEANS.map(([kind, label]) => (
          <li key={kind}>
            <span>{label}</span>
            <span class="bar">
              <span style={{ width: `${(score[kind] / top) * 100}%` }} />
            </span>
            <span class="score">{num(score[kind])}</span>
          </li>
        ))}
      </ul>
      <h3>What your people have learned</h3>
      {found.length ? (
        <ul class="learned">
          {found.map((i) => (
            <li key={i.id}>
              <strong>{i.name}.</strong> {i.toast} {effectText(i.effect)}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing yet.</p>
      )}
      <h3>What your finds gave for good</h3>
      <p>{lastingText(s)}</p>
      <p class="hint">{hint ? capital(hint.hint) : whatNext(s)}</p>
    </>
  );
}

/** Amounts, caps and rates of every resource, the helpers, and the plans in line. */
function Ledger({ state: s }: Props) {
  const cap = caps(s);
  const rate = effectiveRates(s);
  const crew = helpers(s);
  const waiting = idle(s).filter(Boolean).length;
  const folk = people(s);
  return (
    <>
      <table class="ledger">
        <thead>
          <tr>
            <th />
            <th>In store</th>
            <th>Holds</th>
            <th>A minute</th>
          </tr>
        </thead>
        <tbody>
          {RESOURCES.filter((res) => known(s, res)).map((res) => (
            <tr key={res}>
              <th>
                <Icon res={res} /> {capital(res)}
              </th>
              <td class="amount">{short(Math.floor(s.resources[res]))}</td>
              <td>{short(cap[res])}</td>
              <td>{rate[res] ? `${rate[res] > 0 ? '+' : '−'}${num(Math.abs(rate[res]))}` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Helpers at work <strong data-testid="helpers">{`${crew.used}/${crew.total}`}</strong>
        {waiting > 0 && <span data-testid="idle">{`, ${waiting} idle`}</span>}
      </p>
      {folk.length > 0 && <p data-testid="moods">People: {moods(s, folk)}</p>}
      {s.plans.length > 0 && (
        <>
          <h3>Plans, in the order they get materials</h3>
          <ol class="plans">
            {s.plans.map((p, i) => (
              <li key={`${p.x},${p.y}`}>
                {BUILDINGS[p.type].name}:{' '}
                {readyText(planReady(s, i), blocked(s, needOf(s, i), i)) ?? 'ready now'}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}

/** "4 content, 1 restless, 0 unhappy" (docs/PLANET.md section 11). */
function moods(s: State, folk: Person[]): string {
  const words = folk.map((p) => standingFor(s, keysOf(s, p)).word);
  const n = (w: string[]) => words.filter((x) => w.includes(x)).length;
  return `${n(['warm', 'content'])} content, ${n(['restless'])} restless, ${n(['unhappy'])} unhappy.`;
}

/** "Stone and supplies 6% faster, from 2 finds." */
function lastingText(s: State): string {
  const bonus = findBonus(s);
  const kinds = RESOURCES.filter((res) => bonus[res]);
  if (!kinds.length)
    return 'Nothing yet. Each find you search makes what it gives faster, for good.';
  const parts = kinds.map((res) => `${res} ${num(bonus[res]! * 100)}%`);
  return `${capital(listOf(parts))} faster, from ${s.found.length} ${s.found.length === 1 ? 'find' : 'finds'}.`;
}

/** Once every insight is found: a landmark still to build, or the land still to explore. */
function whatNext(s: State): string {
  const waiting = (Object.keys(BUILDINGS) as BuildingId[]).find(
    (id) => BUILDINGS[id].unique && !s.buildings.some((b) => b.type === id),
  );
  if (waiting) return `The ${BUILDINGS[waiting].name.toLowerCase()} still waits to be built.`;
  return 'Everything is learned. The land farther out holds richer finds.';
}

function Menu({ settings, go }: Props & { go: (v: View) => void }) {
  const set = (patch: Partial<Settings>) => (settings.value = { ...settings.value, ...patch });
  const reduced =
    settings.value.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <>
      <h3>Settings</h3>
      <label class="toggle">
        <input
          type="checkbox"
          checked={settings.value.shadows}
          onChange={(e) => set({ shadows: e.currentTarget.checked })}
        />
        Shadows
      </label>
      <label class="toggle">
        <input
          type="checkbox"
          checked={reduced}
          onChange={(e) => set({ reducedMotion: e.currentTarget.checked })}
        />
        Less motion
      </label>
      <h3>Your world</h3>
      <div class="menu">
        <button class="secondary" onClick={() => go('export')}>
          Copy save
        </button>
        <button class="secondary" onClick={() => go('import')}>
          Load a save
        </button>
        <button class="secondary" onClick={() => go('new')}>
          New world
        </button>
      </div>
    </>
  );
}

function Export({ exportSave, back }: Props & { back: () => void }) {
  const [text] = useState(exportSave);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <h3>Copy save</h3>
      <p>Paste this text into Load a save on another device to carry on there.</p>
      <textarea
        readOnly
        value={text}
        aria-label="Save text"
        onFocus={(e) => e.currentTarget.select()}
      />
      <div class="menu">
        <button
          class="secondary"
          onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true))}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button class="secondary" onClick={back}>
          Back
        </button>
      </div>
    </>
  );
}

function Import({ name, replace, back }: Props & { back: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<ReturnType<typeof importText> | null>(null);
  if (found) {
    const other = worldName(found.state.seed);
    return (
      <>
        <h3>Load {other}?</h3>
        <p>
          {other} takes the place of {name} on this device.
        </p>
        <div class="menu">
          <button class="secondary danger" onClick={() => replace(found)}>
            Load {other}
          </button>
          <button class="secondary" onClick={back}>
            Keep {name}
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <h3>Load a save</h3>
      <textarea
        value={text}
        placeholder="Paste a save here"
        aria-label="Save text"
        onInput={(e) => setText(e.currentTarget.value)}
      />
      {error && <p class="why">{error}</p>}
      <div class="menu">
        <button
          class="secondary"
          disabled={!text.trim()}
          onClick={() => {
            try {
              setFound(importText(text));
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Read save
        </button>
        <button class="secondary" onClick={back}>
          Back
        </button>
      </div>
    </>
  );
}

function NewWorld({ name, replace, back }: Props & { back: () => void }) {
  return (
    <>
      <h3>Start a new world?</h3>
      <p>A new island takes the place of {name}. Copy its save first if you may want it back.</p>
      <div class="menu">
        <button class="secondary danger" onClick={() => replace('new')}>
          Start a new world
        </button>
        <button class="secondary" onClick={back}>
          Keep {name}
        </button>
      </div>
    </>
  );
}

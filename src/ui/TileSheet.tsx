import type { Signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { CLEAR, FINDS, MACHINES, WELL_FED } from '../balance';
import {
  cannotClear,
  cannotRaise,
  cannotSearch,
  leftBehind,
  raiseCost,
  type Action,
} from '../sim/actions';
import {
  BUILDINGS,
  builtAt,
  canBuild,
  costOf,
  article,
  GROWN,
  level,
  nameOf,
  staffed,
  surroundings,
  type BuildingId,
} from '../sim/buildings';
import {
  awaitsVan,
  farOff,
  hasVan,
  blocked,
  needOf,
  nextCost,
  planAt,
  planCost,
  planReady,
  readyIn,
} from '../sim/plans';
import { Residents } from './Residents';
import { Cost } from './Cost';
import { cannotGoIn, caveMouthAt, depthOf, downNear, FIREDAMP, mouthNear } from '../sim/caves';
import { BelowSheet, belowTitle } from './BelowSheet';
import { hint, PARTS, RECIPES } from '../sim/recipes';
import { exploreCost } from '../sim/explore';
import { cannotSend, scoutFor, tripTo } from '../sim/scouts';
import { personAt, placeLine, placeName } from '../sim/names';
import { groundNote } from '../sim/neighbour';
import { cannotGuard } from '../sim/watch';
import { kindAt } from '../sim/gather';
import { paceOf, workAt, type Pace } from '../sim/works';
import { boost, learnedWhen, unlocked } from '../sim/insights';
import { teachesAt } from '../sim/research';
import { AGE_NAMES, ageBoost, type Age } from '../sim/lean';
import { caps, helpers, hunger, rates, seasonFactor, warmth, wellFed } from '../sim/economy';
import {
  findAt,
  findBonus,
  findGifts,
  findHere,
  placeAt,
  siteBoost,
  siteOf,
  type Site,
} from '../sim/finds';
import { season, type Season } from '../sim/time';
import { RESOURCES, type Resource, type State } from '../sim/state';
import { key, revealed, terrain } from '../sim/world';
import { linked, machineWhy, makesOf, outletOf, veinAt, VEINS } from '../sim/machines';
import {
  amounts,
  capital,
  crowding,
  duration,
  gains,
  listOf,
  num,
  placeReasons,
  readyText,
  roomHint,
} from './text';

type Tile = { x: number; y: number };

interface Props {
  state: Signal<State>;
  tile: Signal<Tile | null>;
  /** Why the last move was refused, if it was. */
  notice: Signal<string | null>;
  act: (action: Action) => void;
  close: () => void;
  /** Opens the ledger: amounts, caps and rates. */
  ledger: () => void;
  /** Opens the world panel on its research tab. */
  research: () => void;
}

/** The bottom sheet for the selected tile (SPEC section 17). */
export function TileSheet({ state, tile, notice, act, close, ledger, research }: Props) {
  const t = tile.value;
  if (!t) return null;
  const s = state.value;
  const land = revealed(s);
  const index = builtAt(s, t.x, t.y);
  const planned = planAt(s, t.x, t.y);
  let title: string;
  let body;
  // A mine below is shown whatever lies over it (run 3, cycle 3).
  const below = index >= 0 && !!s.buildings[index]!.depth;
  // The way down to depth 2, and what it needs (run 3, cycle 4).
  const down = depthOf(s) === 1 ? downNear(s, t.x, t.y, 0) : null;
  if (down) {
    title = 'A way down';
    const lit = s.pack.includes('safety-lamp');
    const parts = RECIPES['safety-lamp'].parts;
    body = lit ? (
      <>
        <p class="status">
          A narrow shaft drops into the dark. Inside its gauze your safety lamp burns small and
          steady: the way down is open.
        </p>
        <button class="primary" onClick={() => act({ type: 'go-down' })}>
          Go down
        </button>
      </>
    ) : (
      <>
        <p class="status">A narrow shaft drops into the dark. {FIREDAMP.said}</p>
        <p class="note">A safety lamp burns safe in it. Make one at a workbench from:</p>
        <ul class="missing">
          {parts.map((p) => (
            <li key={p}>
              {PARTS[p].name}:{' '}
              {s.pack.includes(p) ? 'you carry it' : `not found yet, ${hint(s, { part: p })}`}
            </li>
          ))}
        </ul>
      </>
    );
  } else if (depthOf(s) && !below) {
    // A cell below names itself, and offers its one move (end-of-run fix, run 3).
    title = belowTitle(s, depthOf(s), t);
    body = <BelowSheet s={s} depth={depthOf(s)} t={t} act={act} />;
  } else if (!below && !land.has(key(t.x, t.y))) {
    title = 'Unknown land';
    const cost = { supplies: exploreCost(t.x, t.y) };
    // Short of supplies is said as when it will be ready, never as a refusal (REWORK R2).
    const short = s.resources.supplies < cost.supplies;
    const wait = short ? readyText(readyIn(s, cost), blocked(s, cost)) : null;
    const trip = s.trips[tripTo(s, t.x, t.y)];
    if (trip) {
      const who = personAt(s.seed, ...trip.home);
      // Behind another trip of the same scout, or waiting for supplies.
      const behind = s.trips.some(
        (o) =>
          o !== trip &&
          o.home.join() === trip.home.join() &&
          s.trips.indexOf(o) < s.trips.indexOf(trip),
      );
      body =
        trip.left !== undefined ? (
          <p class="status">{who} is on the way. The mist rolls back as they walk.</p>
        ) : (
          <>
            <p class="status">
              {who} will go here{behind ? ' after the trip before it' : ''}. {!behind && wait}
            </p>
            <button class="secondary" onClick={() => act({ type: 'cancel', ...t })}>
              Call off
            </button>
          </>
        );
    } else {
      const why = cannotSend(s, t.x, t.y);
      const home = scoutFor(s, t.x, t.y);
      body = (
        <>
          <p class="status">
            Mist. Walk here to see it and build on it
            {home ? `, or ${personAt(s.seed, ...home)} can go and look.` : '.'}
          </p>
          <button
            class="primary"
            disabled={why !== null}
            onClick={() => act({ type: 'explore', ...t })}
          >
            Send a scout <Cost cost={cost} />
          </button>
          {why ? (
            <p class="why">{why}</p>
          ) : (
            wait && <p class="note">{wait} The trip waits until then.</p>
          )}
        </>
      );
    }
  } else if (!below && planned >= 0) {
    const plan = s.plans[planned]!;
    title = `${BUILDINGS[plan.type].name}, planned`;
    const need = needOf(s, planned);
    const far = awaitsVan(s, planned);
    const ready = far
      ? 'Waiting for a delivery'
      : readyText(planReady(s, planned), blocked(s, need, planned));
    // Stock arrives in fractions; what the button promises is said in whole amounts.
    const given = Object.fromEntries(
      Object.entries(plan.delivered)
        .filter(([, n]) => n >= 1)
        .map(([res, n]) => [res, Math.floor(n)]),
    ) as Partial<Record<Resource, number>>;
    body = (
      <>
        <p class="status">
          {BUILDINGS[plan.type].does}{' '}
          {far ? (
            // P3b: the stores do not reach a far plan.
            hasVan(s) ? (
              'It is far from the stores, so it fills only by van: load the van at the stores and drive it here, or lay a road from the stores to it.'
            ) : (
              'It is far from the stores, so it waits for a van to bring what it needs. Until you make one, cancel it and plan nearer home, where the stores reach.'
            )
          ) : (
            <>
              Materials go to it as they come in
              {planned > 0 ? ', after the plans before it' : ''}.
            </>
          )}
        </p>
        <p class="why">{ready ?? 'Ready now'}</p>
        <p class="note">
          Has <Cost cost={plan.delivered} of={planCost(s, planned)} />
        </p>
        <div class="menu">
          {planned > 0 && (
            <button class="secondary" onClick={(e) => e.detail < 2 && act({ type: 'first', ...t })}>
              Do this first
            </button>
          )}
          <button class="secondary" onClick={(e) => e.detail < 2 && act({ type: 'cancel', ...t })}>
            {Object.keys(given).length ? (
              <>
                Cancel and get back <Cost cost={given} />
              </>
            ) : (
              'Cancel plan'
            )}
          </button>
        </div>
      </>
    );
  } else if (index >= 0) {
    const type = s.buildings[index]!.type;
    title = nameOf(s.buildings[index]!);
    body = (
      <>
        <WorkNote state={s} at={index} act={act} />
        <BuildingInfo
          key={key(t.x, t.y)}
          type={type}
          working={staffed(s)[index]!}
          resting={s.buildings[index]!.resting === true}
          // Resting another only helps if another has a helper to free.
          others={staffed(s).some(
            (on, i) => on && i !== index && BUILDINGS[s.buildings[i]!.type].workers > 0,
          )}
          factor={
            boost(s, s.buildings[index]!) *
            surroundings(s, type, t.x, t.y, land) *
            siteBoost(s, s.buildings[index]!)
          }
          place={placeReasons(s, s.buildings[index]!, land)}
          now={season(s)}
          seasonal={seasonFactor(s, type)}
          foodShare={hunger(s)}
          fireShare={warmth(s)}
          refund={costOf(s, type, s.buildings.filter((b) => b.type === type).length - 1)}
          lasting={findBonus(s)}
          age={ageBoost(s, type)}
          fed={wellFed(s) ? WELL_FED : 1}
          ageName={AGE_NAMES[s.age as Age]}
          level={level(s.buildings[index]!)}
          raise={
            BUILDINGS[type].unique || GROWN[type]
              ? {
                  cost: raiseCost(s.buildings[index]!),
                  why: cannotRaise(s, t.x, t.y),
                  hint: roomHint(s, cannotRaise(s, t.x, t.y)),
                }
              : null
          }
          tile={t}
          act={act}
          ledger={ledger}
          research={research}
          teaches={teachesAt(s, s.buildings[index]!) * Math.min(hunger(s), warmth(s))}
          wait={(cost) => readyText(readyIn(s, cost), blocked(s, cost))}
          machine={machineLine(s, index)}
          guard={
            BUILDINGS[type].watch
              ? { posted: s.guards.includes(key(t.x, t.y)), why: cannotGuard(s, t.x, t.y) }
              : null
          }
        />
      </>
    );
  } else if (findHere(s, t.x, t.y)) {
    const find = findHere(s, t.x, t.y)!;
    // A name and a sentence before any number (screen rule 4).
    title = placeName(s, find, t.x, t.y);
    // A full store does not block searching; the sheet says first what it would leave behind.
    const full = leftBehind(s, t.x, t.y);
    // Each find adds a little less than the last, so say what this one would add.
    const now = findBonus(s);
    const next = findBonus({ ...s, found: [...s.found, key(t.x, t.y)] });
    const more = (Object.keys(FINDS[find].gives) as Resource[]).map((res) => ({
      res,
      pct: num(((next[res] ?? 0) - (now[res] ?? 0)) * 100),
    }));
    body = (
      <>
        <p class="status">
          {placeLine(s, find, t.x, t.y)}
          {/* Nothing is built on water, so a wreck or a reef only asks to be looked at. */}
          {terrain(s, t.x, t.y) !== 'water' && ' Look closer before you build.'}
        </p>
        <button
          class="primary"
          disabled={cannotSearch(s, t.x, t.y) !== null}
          onClick={() => act({ type: 'search', ...t })}
        >
          Look closer
        </button>
        {cannotSearch(s, t.x, t.y) && <p class="why">{cannotSearch(s, t.x, t.y)}.</p>}
        {full.length > 0 && (
          <p class="why">
            The {listOf(full)} {full.length > 1 ? 'stores are' : 'store is'} full, so part of what
            lies here would be left behind.
          </p>
        )}
        <details class="details" open>
          <summary>Details</summary>
          <p class="note">
            Gives {gains(findGifts(find, t.x, t.y))}. And for good:{' '}
            {new Set(more.map((m) => m.pct)).size === 1
              ? `${listOf(more.map((m) => m.res))} made ${more[0]!.pct}% faster.`
              : `${listOf(more.map((m) => `${m.res} ${m.pct}%`))} faster.`}
            {siteOf(find) && ` ${siteText(siteOf(find)!)}`}
          </p>
        </details>
      </>
    );
  } else {
    const kind = terrain(s, t.x, t.y);
    // A sight, or a find already looked at, keeps its name and its story.
    const place = placeAt(s, t.x, t.y);
    const vein = veinAt(s, t.x, t.y);
    title = place ? placeName(s, place, t.x, t.y) : vein ? VEINS[vein].name : capital(kind);
    // What has been discovered, and no landmark that already stands.
    const fits = (Object.keys(BUILDINGS) as BuildingId[]).filter(
      (id) =>
        BUILDINGS[id].placedOn.includes(kind) &&
        !BUILDINGS[id].crafted &&
        unlocked(s, id) &&
        !(BUILDINGS[id].unique && s.buildings.some((b) => b.type === id)),
    );
    // What could stand here later, and how it is learned (the owner, 17 December 2026).
    const later = (Object.keys(BUILDINGS) as BuildingId[]).filter(
      (id) => BUILDINGS[id].placedOn.includes(kind) && !unlocked(s, id),
    );
    const site = s.found.includes(key(t.x, t.y)) ? siteOf(findAt(s, t.x, t.y)) : undefined;
    body = (
      <>
        {!place && vein && (
          <p class="note">
            {VEINS[vein].said} Mine it with a pickaxe for ore, or set a drill on it.
          </p>
        )}
        {place && (
          <p class="note">
            {placeLine(s, place, t.x, t.y)}
            {site && ` ${siteText(site)}`}
          </p>
        )}
        {caveMouthAt(s, t.x, t.y) && <MouthNote s={s} t={t} act={act} />}
        {(kind === 'forest' || kind === 'rock') && !caveMouthAt(s, t.x, t.y) && (
          <ClearButton
            cost={CLEAR[kind].cost}
            gives={CLEAR[kind].gives}
            why={
              cannotClear(s, t.x, t.y)?.startsWith('Waiting for')
                ? readyText(readyIn(s, CLEAR[kind].cost), blocked(s, CLEAR[kind].cost))
                : cannotClear(s, t.x, t.y)
            }
            note={clearingNote(s, kind, t)}
            onClear={() => act({ type: 'clear', ...t })}
          />
        )}
        {fits.length > 0 && (
          <ul class="build-row" aria-label="Buildings">
            {byReach(fits.map((id) => ({ id, why: canBuild(s, id, t.x, t.y, land) }))).map(
              ({ id, why }) => {
                // A building that needs a helper when none is free is allowed, but said.
                const crew = helpers(s);
                const lonely = !why && BUILDINGS[id].workers > crew.total - crew.used;
                const cost = nextCost(s, id);
                // Too little stock never blocks: the plan waits, and the card says how long.
                // P3b: far from the stores, a plan fills only by van, so the wait is not said.
                const far = !why && farOff(s, t);
                const wait = why || far ? null : readyText(readyIn(s, cost), blocked(s, cost));
                return (
                  <li key={id}>
                    <button
                      class="build"
                      disabled={why !== null}
                      onClick={() => act({ type: 'build', building: id, ...t })}
                    >
                      <strong>{BUILDINGS[id].name}</strong>
                      <Cost cost={cost} />
                      {what(id) && <span class="here">{what(id)}</span>}
                      {!why && Object.keys(BUILDINGS[id].produces).length > 0 && (
                        <span class="here">{yieldHere(s, id, t, land)}</span>
                      )}
                      {why && <span class="why">{why}</span>}
                      {wait && <span class="why">{wait}</span>}
                      {lonely && <span class="heads-up">Will stand idle: no free helper</span>}
                      {far && (
                        <span class="heads-up">
                          {hasVan(s)
                            ? 'Far from the stores: the van brings what it needs'
                            : 'Far from the stores: waits for a van'}
                        </span>
                      )}
                    </button>
                  </li>
                );
              },
            )}
          </ul>
        )}
        {later.length > 0 && (
          <details class="details later">
            <summary>Still to learn</summary>
            <ul>
              {later.map((id) => (
                <li key={id}>
                  <strong>{BUILDINGS[id].name}</strong> {BUILDINGS[id].does} {learnedWhen(s, id)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  }
  // A town's own ground is said before anything is done in it (run 2, cycle 1).
  const open = !depthOf(s) && land.has(key(t.x, t.y)) && planned < 0 && index < 0;
  const ground =
    open && groundNote(s, t.x, t.y, findHere(s, t.x, t.y) ? 'search' : kindAt(s, t.x, t.y));
  return (
    <section class="card tile-sheet" aria-label={title} data-tile={key(t.x, t.y)}>
      <header>
        <h2>{title}</h2>
        <button class="close" aria-label="Close" onClick={close}>
          ×
        </button>
      </header>
      {ground && (
        <p class="note" data-testid="ground">
          {ground}
        </p>
      )}
      {index >= 0 && !below && <Residents s={s} x={t.x} y={t.y} act={act} />}
      {body}
      <p class="note" aria-live="polite">
        {notice.value}
      </p>
    </section>
  );
}

/**
 * A cave mouth on the surface: go in when it is in reach, and the mine that sends up through it
 * (end-of-run fix, run 3). Never cleared: that would bury the cave.
 */
function MouthNote({ s, t, act }: { s: State; t: Tile; act: (action: Action) => void }) {
  const here = mouthNear(s, s.me.x, s.me.y);
  const reach = !cannotGoIn(s) && here?.x === t.x && here.y === t.y;
  const mines = s.buildings.filter(
    (b) => b.depth && outletOf(s, b)?.x === t.x && outletOf(s, b)?.y === t.y,
  );
  return (
    <>
      {mines.length > 0 && (
        <p class="note">
          A headframe stands over it: your mine below winds{' '}
          {listOf([...new Set(mines.flatMap((b) => Object.keys(makesOf(s, b))))])} up here to the
          stores.
        </p>
      )}
      {reach ? (
        <button class="primary" onClick={() => act({ type: 'go-in' })}>
          Go in
        </button>
      ) : (
        <p class="why">Walk up to it to go in. A lantern lights the way.</p>
      )}
    </>
  );
}

/** A machine's status line (step 4): what it makes a minute, or what it waits for. */
function machineLine(s: State, index: number): string | null {
  const type = s.buildings[index]!.type;
  if (type === 'belt')
    return linked(s)[index]
      ? 'Linked to the stores: machines within reach of it work'
      : `Not linked yet: lay it within ${MACHINES.reach} cells of home, a storehouse or a linked belt`;
  const m = BUILDINGS[type].machine;
  if (!m) return null;
  const makes = makesOf(s, s.buildings[index]!);
  // A mine sends what it digs up the mouth (run 3, cycle 3).
  const up = BUILDINGS[type].onSeam ? ' up the mouth to the stores' : '';
  return (
    machineWhy(s, index) ?? `Working · ${amounts(makes)} a minute${up}, using ${amounts(m.uses)}`
  );
}

/** What a building that makes nothing is for, said on its card: "Home for 2". */
function what(id: BuildingId): string | null {
  const def = BUILDINGS[id];
  if (Object.keys(def.produces).length) return def.unique ? 'Landmark' : null;
  const does = def.homes
    ? `Home for ${def.homes}`
    : Object.keys(def.storage).length
      ? `Holds ${holds(def.storage)}${keeps(def.keeps)}`
      : 'A light at night';
  return def.unique ? `Landmark · ${does}` : does;
}

/** What a building would make a minute on this tile, before season and hunger: "12 wood here". */
function yieldHere(s: State, id: BuildingId, t: Tile, land: Set<string>): string {
  const factor =
    boost(s, { type: id, ...t }, () => land) *
    surroundings(s, id, t.x, t.y, land) *
    siteBoost(s, { type: id, ...t }) *
    ageBoost(s, id);
  const lasting = findBonus(s);
  const made = Object.fromEntries(
    Object.entries(BUILDINGS[id].produces).map(([res, n]) => [
      res,
      num(n * factor * (1 + (lasting[res as Resource] ?? 0))),
    ]),
  );
  const lost = crowding(s, { type: id, ...t });
  const less = Object.fromEntries(Object.entries(lost).map(([res, n]) => [res, num(n)]));
  const shared = Object.keys(less).length ? `, ${amounts(less)} less from those beside it` : '';
  return `${amounts(made)} a minute here${shared}`;
}

/** The build row's order: what can be planned here first, then the rest, each in table order. */
function byReach<T extends { why: string | null }>(cards: T[]): T[] {
  return [...cards].sort((a, b) => Number(a.why !== null) - Number(b.why !== null));
}

/** Clearing forest or rock to grass, to make room for building (SPEC section 11a). */
function ClearButton(props: {
  cost: Partial<Record<Resource, number>>;
  gives: Partial<Record<Resource, number>>;
  why: string | null;
  note: string;
  onClear: () => void;
}) {
  return (
    <>
      <button class="secondary" disabled={props.why !== null} onClick={props.onClear}>
        Clear to grass {Object.keys(props.cost).length > 0 && <Cost cost={props.cost} />} · +
        {amounts(props.gives)}
      </button>
      <p class="why">{props.why ?? props.note}</p>
    </>
  );
}

/** What clearing this tile would cost besides its price: output beside it, a full store. */
function clearingNote(s: State, kind: 'forest' | 'rock', t: Tile): string {
  const notes = ['Makes room to build. It cannot be undone.'];
  const before = rates(s);
  const after = rates({ ...s, cleared: [...s.cleared, key(t.x, t.y)] });
  const lost = RESOURCES.filter((res) => before[res] - after[res] > 0.01).map(
    (res) => `${num(before[res] - after[res])} ${res}`,
  );
  if (lost.length) notes.push(`Buildings beside it will make ${lost.join(', ')} a minute less.`);
  const full = (Object.keys(CLEAR[kind].gives) as Resource[]).filter(
    (res) => s.resources[res] >= caps(s)[res],
  );
  if (full.length) notes.push(`${capital(full[0]!)} storage is full, so it gives nothing.`);
  return notes.join(' ');
}

/** What each pace says of when a helper began (docs/PLANET.md section 10). */
const PACE_LINES: Record<Pace, string> = {
  eager: 'They started as soon as they heard.',
  steady: 'They thought it over for a day first.',
  slow: 'They took their time to come round to it.',
};

/**
 * A helper's own improvement of this building, if one is under way: who, into what, what it
 * has so far, and the choice to leave the building as it is.
 */
function WorkNote({ state: s, at, act }: { state: State; at: number; act: (a: Action) => void }) {
  const b = s.buildings[at]!;
  const w = s.works[workAt(s, b.x, b.y)];
  if (!w) return null;
  const into = nameOf({ ...b, level: w.to }).toLowerCase();
  return (
    <div class="work">
      <p class="status">
        {personAt(s.seed, b.x, b.y)} is rebuilding the {nameOf(b).toLowerCase()} as{' '}
        {article(into).toLowerCase()}. {PACE_LINES[paceOf(s.seed, b)]}
      </p>
      <p class="note">
        Has <Cost cost={w.delivered} of={raiseCost(b)} />, from what your own plans leave.
      </p>
      {s.works[0] !== w && (
        <button
          class="secondary"
          onClick={(e) => e.detail < 2 && act({ type: 'first', x: b.x, y: b.y })}
        >
          Do this first
        </button>
      )}
      <button onClick={() => act({ type: 'cancel', x: b.x, y: b.y })}>Leave it as it is</button>
    </div>
  );
}

function BuildingInfo(props: {
  type: BuildingId;
  working: boolean;
  resting: boolean;
  others: boolean;
  factor: number;
  place: string[];
  now: Season;
  /** How fast work goes for want of food, and of firewood (woodcutters never slow for it). */
  foodShare: number;
  fireShare: number;
  refund: Partial<Record<Resource, number>>;
  lasting: Partial<Record<Resource, number>>;
  age: number;
  /** How the season changes this building's output, with the age's winter. */
  seasonal: number;
  /** How much faster everyone works after a well-fed winter; 1 at other times. */
  fed: number;
  ageName: string;
  /** A landmark's level; 1 for everything else. */
  level: number;
  /** What raising a landmark costs and why it cannot be raised now; null if not a landmark. */
  raise: {
    cost: Partial<Record<Resource, number>>;
    why: string | null;
    hint: string | null;
  } | null;
  tile: Tile;
  act: Props['act'];
  ledger: () => void;
  /** Opens the research tab, for a school. */
  research: () => void;
  /** Knowledge a minute it teaches while working, with hunger and cold; 0 if not a school. */
  teaches: number;
  /** When a cost would be in the stores, said calmly; null if it is there now. */
  wait: (cost: Partial<Record<Resource, number>>) => string | null;
  /** A machine's line: running, or what it waits for; null for anything else. */
  machine: string | null;
  /** A watchtower's guard: posted or not, and why one cannot be; null for anything else. */
  guard: { posted: boolean; why: string | null } | null;
}) {
  const { type, working, tile, act, now, foodShare, fireShare } = props;
  const pace = (res: Resource) =>
    res === 'food' ? 1 : res === 'wood' ? foodShare : Math.min(foodShare, fireShare);
  const seasonal = props.seasonal;
  const factor = props.factor * seasonal * props.age * props.level * props.fed;
  const def = BUILDINGS[type];
  // Helpers grow with each upgrade; a landmark's stay the same (SPEC section 11).
  const crew = def.workers * (def.unique ? 1 : props.level);
  /** What an upgrade would make of it: "Cottage"; null if it can grow no further. */
  const grownTo = def.unique ? null : (GROWN[type]?.[props.level - 1] ?? null);
  const [sure, setSure] = useState(false);
  const refund = Object.fromEntries(
    Object.entries(props.refund).map(([res, n]) => [res, Math.floor(n / 2)]),
  );
  let status: string;
  /** What it makes a minute at a level, with every bonus it has now. */
  const makes = (at: number) =>
    Object.fromEntries(
      Object.entries(def.produces).map(([res, n]) => [
        res,
        num(
          ((n * factor) / props.level) *
            at *
            (1 + (props.lasting[res as Resource] ?? 0)) *
            pace(res as Resource),
        ),
      ]),
    );
  const made = makes(props.level);
  // What an upgrade changes, said before it is done (the owner: "i dont see what happens").
  const next = props.level + 1;
  const grownLine = !grownTo
    ? null
    : def.homes
      ? `${article(grownTo)} is home for ${def.homes * next} helpers instead of ${def.homes * props.level}.`
      : def.teaches
        ? `${article(grownTo)} teaches ${num((props.teaches / props.level) * next)} knowledge a minute instead of ${num(props.teaches)}, with ${def.workers * next} helpers instead of ${crew}.`
        : Object.keys(def.produces).length
          ? `${article(grownTo)} makes ${amounts(makes(next))} a minute instead of ${amounts(made)}` +
            (def.workers ? `, with ${def.workers * next} helpers instead of ${crew}.` : '.')
          : Object.keys(def.storage).length
            ? `${article(grownTo)} holds ${holds(def.storage, next)} instead of ${holds(def.storage, props.level)}.`
            : null;
  if (props.machine) status = props.machine;
  else if (crew && props.resting)
    status = `Resting · its ${crew > 1 ? 'helpers are' : 'helper is'} free for other work`;
  else if (crew) {
    status = working
      ? `Working · ${def.teaches ? `${num(props.teaches)} knowledge` : amounts(made)} a minute`
      : `Needs a helper: build a home${props.others ? ', or rest another building' : ''}`;
    // Each bonus is said apart, so none hides another and the player sees what moving costs.
    if (working) for (const why of props.place) status += `, ${why}`;
    // Age, season and a well-fed winter change what is made, not what is taught.
    if (working && !def.teaches && props.age > 1)
      status += `, ${num((props.age - 1) * 100)}% more in ${props.ageName}`;
    if (working && !def.teaches && props.fed > 1)
      status += `, ${num((props.fed - 1) * 100)}% more after a well-fed winter`;
    if (working && !def.teaches && seasonal !== 1)
      status += `, ${num(Math.abs(seasonal - 1) * 100)}% ${seasonal > 1 ? 'more' : 'less'} in ${now}`;
    const slowed = (Object.keys(def.produces) as Resource[]).some((res) => pace(res) < 1);
    if (working && slowed && !def.produces.food) {
      const cold = fireShare < 1 && Object.keys(def.produces).some((res) => res !== 'wood');
      const out =
        foodShare < 1 && cold ? 'food and firewood are' : foodShare < 1 ? 'food is' : 'firewood is';
      status += `. Slower while ${out} out`;
    }
  } else if (def.homes) status = `Home for ${def.homes * props.level} helpers`;
  else if (Object.keys(def.storage).length)
    status = `Holds ${holds(def.storage, props.level, ' more')}${keeps(def.keeps * props.level, ' more')}`;
  else if (props.guard)
    status = props.guard.posted
      ? 'A guard keeps watch: no one takes from the stores at night'
      : 'No guard posted';
  else status = 'A light at night';
  if (props.raise && def.unique) status = `Level ${props.level} · ${status}`;
  if (props.level > 1 && def.unique) status += `, and ${island(def.raised, props.level - 1)}`;
  // The sheet leads with what the building does and who works there; numbers wait under
  // Details (REWORK R2).
  const helper = crew > 1 ? `${crew} helpers` : 'a helper';
  const who = !crew
    ? ''
    : props.resting
      ? ` Resting: ${helper === 'a helper' ? 'its helper is' : 'its helpers are'} free for other work.`
      : working
        ? ` ${capital(helper)} ${crew > 1 ? 'work' : 'works'} here.`
        : ` It waits for ${helper}: build a home${props.others ? ', or rest another building' : ''}.`;
  const raiseWhy = props.raise?.why?.startsWith('Waiting for')
    ? props.wait(props.raise.cost)
    : props.raise?.why;
  return (
    <>
      <p class="status">
        {def.does}
        {who}
      </p>
      <details class="details" open>
        <summary>Details</summary>
        <p class="note">{status}</p>
        {props.raise && def.unique && (
          <p class="note">Each level adds what the first one does, and {island(def.raised, 1)}.</p>
        )}
      </details>
      {props.raise && (def.unique || grownTo) && (
        <>
          {grownLine && <p class="upgrade-what">{grownLine}</p>}
          <button
            class="primary"
            disabled={props.raise.why !== null}
            onClick={(e) => e.detail < 2 && act({ type: 'raise', ...tile })}
          >
            {def.unique
              ? `Raise to level ${props.level + 1}`
              : `Upgrade to ${grownTo!.toLowerCase()}`}{' '}
            <Cost cost={props.raise.cost} />
          </button>
          {raiseWhy && <p class="why">{[raiseWhy, props.raise.hint].filter(Boolean).join('. ')}</p>}
        </>
      )}
      {props.guard && (
        <>
          <p class="upgrade-what">A guard makes nothing: one less hand at work.</p>
          <button
            class="primary"
            disabled={props.guard.why !== null}
            onClick={(e) => e.detail < 2 && act({ type: 'guard', ...tile })}
          >
            {props.guard.posted ? 'Call the guard down' : 'Post a guard'}
          </button>
          {props.guard.why && <p class="why">{props.guard.why}</p>}
        </>
      )}
      <div class="menu">
        {def.teaches > 0 && (
          <button class="secondary" onClick={(e) => e.detail < 2 && props.research()}>
            Choose what to study
          </button>
        )}
        {(Object.keys(def.storage).length > 0 || def.keeps > 0) && (
          <button class="secondary" onClick={(e) => e.detail < 2 && props.ledger()}>
            Open the ledger
          </button>
        )}
        {def.workers > 0 && (
          <button class="secondary" onClick={(e) => e.detail < 2 && act({ type: 'rest', ...tile })}>
            {props.resting ? 'Back to work' : 'Rest'}
          </button>
        )}
        {sure ? (
          // The second click of a double click is not a choice: the button just moved under it.
          <button
            class="secondary"
            onClick={(e) => e.detail < 2 && act({ type: 'remove', ...tile })}
          >
            Remove and get back {amounts(refund)}
          </button>
        ) : (
          <button class="secondary" onClick={(e) => e.detail < 2 && setSure(true)}>
            Remove
          </button>
        )}
      </div>
    </>
  );
}

/** "200 wood, stone and supplies", "400 food": storage said the short way when amounts match. */
function holds(storage: Partial<Record<Resource, number>>, times = 1, more = ''): string {
  const list = (Object.entries(storage) as [Resource, number][]).map(
    ([res, n]) => [res, n * times] as [Resource, number],
  );
  return new Set(list.map(([, n]) => n)).size === 1
    ? `${list[0]![1]}${more} ${listOf(list.map(([res]) => res))}`
    : listOf(list.map(([res, n]) => `${n}${more} ${res}`));
}

/** What a landmark's levels add to the whole island: "10% more stone across the island". */
function island(raised: Partial<Record<Resource, number>>, levels: number): string {
  const list = Object.entries(raised) as [Resource, number][];
  const pct = `${num(list[0]![1] * levels * 100)}%`;
  const what =
    list.length === RESOURCES.length ? 'of everything' : listOf(list.map(([res]) => res));
  return `${pct} more ${what} across the island`;
}

/** The time of output a store keeps besides its own amount: ", and 30 minutes of what producers make". */
function keeps(minutes: number, more = ''): string {
  return minutes ? `, and ${duration(minutes * 60)}${more} of what producers make` : '';
}

/** What a far site is for, said on its tile: "A farm here makes twice as much." */
const siteText = (site: Site) =>
  `A ${BUILDINGS[site.building].name.toLowerCase()} here makes ${
    site.factor === 2 ? 'twice' : `${site.factor} times`
  } as much.`;

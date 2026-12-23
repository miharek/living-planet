import { useRef, useState } from 'preact/hooks';
import type { Action } from '../sim/actions';
import { atCamp, places, room, stacks } from '../sim/bag';
import {
  carried,
  craftSpot,
  fits,
  missing,
  PARTS,
  RECIPES,
  type PartId,
  type RecipeId,
  type Thing,
} from '../sim/recipes';
import { RESOURCES, type Resource, type State } from '../sim/state';
import { Icon } from './Cost';
import { capital } from './text';

/** The move that makes a recipe where the explorer stands. */
export const craftOf = (s: State, id: RecipeId): Action => {
  const { makes } = RECIPES[id];
  return {
    type: 'craft',
    recipe: id,
    ...('building' in makes ? craftSpot(s, makes.building) : {}),
  };
};

const isPart = (t: Thing): t is PartId => t in PARTS;
const nameOf = (t: Thing) => (isPart(t) ? PARTS[t].name : capital(t));

/** Where a dragged thing is let go. */
type Zone = 'mix' | 'bag' | 'camp';

/**
 * The explorer's blanket (docs/DECISIONS.md, run 5): what they carry, what the camp keeps if it
 * is close by, and a middle to put things together in. A tap puts a thing in the middle or takes
 * it out; a drag does the same, or moves it between the bag and the camp.
 */
export function Blanket({ state: s, act }: { state: State; act: (a: Action) => void }) {
  const [mix, setMix] = useState<Thing[]>([]);
  const [drag, setDrag] = useState<{ thing: Thing; x: number; y: number } | null>(null);
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const camp = atCamp(s);
  const has = (t: Thing) =>
    isPart(t) ? s.pack.includes(t) : (s.bag[t] ?? 0) >= 1 || (camp && s.resources[t] >= 1);
  // What was used up or left behind is no longer in the middle.
  const things = mix.filter(has);
  const { makes, more } = fits(s, things);
  // What is made already is not offered again.
  const open = makes.filter((id) => {
    const m = RECIPES[id].makes;
    return !(id in s.made) && !('tool' in m && s.pack.includes(m.tool));
  });
  const ready = open.filter((id) => !missing(s, id).length);
  const later = open.filter((id) => missing(s, id).length);
  const together = (t: Thing, and?: Thing) =>
    setMix([...new Set([...things, t, ...(and ? [and] : [])])]);
  const toggle = (t: Thing) =>
    setMix(things.includes(t) ? things.filter((x) => x !== t) : [...things, t]);

  /** Lets a thing go over a zone, or over another thing, which puts the two together. */
  function drop(t: Thing, origin: Zone, x: number, y: number) {
    const over = document.elementFromPoint(x, y);
    const other = over?.closest<HTMLElement>('[data-thing]')?.dataset.thing as Thing | undefined;
    const zone = over?.closest<HTMLElement>('[data-zone]')?.dataset.zone as Zone | undefined;
    if (zone === 'mix') return together(t);
    if (zone && zone !== origin && !isPart(t))
      return act(zone === 'camp' ? { type: 'stow', res: t } : { type: 'carry', res: t });
    if (other && other !== t) together(t, other);
  }

  function tile(t: Thing, n: number, origin: Zone, key: string) {
    return (
      <button
        key={key}
        class={isPart(t) ? 'thing is-part' : 'thing'}
        data-thing={t}
        aria-pressed={things.includes(t)}
        onPointerDown={(e) => {
          from.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const f = from.current;
          if (!f) return;
          f.moved ||= Math.hypot(e.clientX - f.x, e.clientY - f.y) > 8;
          if (f.moved) setDrag({ thing: t, x: e.clientX, y: e.clientY });
        }}
        onPointerUp={(e) => {
          setDrag(null);
          if (from.current?.moved) drop(t, origin, e.clientX, e.clientY);
        }}
        onPointerCancel={() => {
          setDrag(null);
          from.current = null;
        }}
        onClick={() => {
          // A drag ends in a click too; it has done its work already.
          const dragged = from.current?.moved;
          from.current = null;
          if (!dragged) toggle(t);
        }}
      >
        {isPart(t) ? <span class="part-name">{PARTS[t].name}</span> : <Icon res={t} />}
        {(!isPart(t) || n > 1) && <b>{Math.floor(n)}</b>}
        {!isPart(t) && <span class="sr-only"> {t}</span>}
      </button>
    );
  }

  const held = stacks(s.bag);
  const parts = [...new Set(s.pack)].filter((p): p is PartId => p in PARTS);
  const kept = RESOURCES.filter((r) => s.resources[r] >= 1);
  const one = things.length === 1 && !isPart(things[0]!) ? (things[0] as Resource) : null;
  return (
    <div class="blanket" data-testid="blanket">
      <h3>You carry</h3>
      <div class="things is-bag" data-zone="bag">
        {held.map(({ res, n }, i) => tile(res, n, 'bag', `${res}${i}`))}
        {Array.from({ length: Math.max(0, places(s) - held.length) }, (_, i) => (
          <span key={i} class="thing is-empty" />
        ))}
      </div>
      {parts.length > 0 && (
        <div class="things" data-zone="bag">
          {parts.map((p) => tile(p, carried(s, p), 'bag', p))}
        </div>
      )}
      <div class={drag ? 'middle is-open' : 'middle'} data-zone="mix">
        {things.length ? (
          <div class="things">
            {things.map((t) => (
              <button key={t} class="thing is-mixed" onClick={() => toggle(t)}>
                {isPart(t) ? <span class="part-name">{PARTS[t].name}</span> : <Icon res={t} />}
                <span class="sr-only">Take {nameOf(t).toLowerCase()} out</span>
              </button>
            ))}
          </div>
        ) : (
          <p>Push things together here, and see what they could be.</p>
        )}
        {ready.map((id) => (
          <div key={id} class="could is-ready">
            <strong>{RECIPES[id].name}</strong>
            <button class="primary" onClick={() => act(craftOf(s, id))}>
              Make it
            </button>
          </div>
        ))}
        {later.length > 0 && (
          // Open by itself when there is nothing better to show.
          <details class="later" key={things.join()} open={!ready.length}>
            <summary>What else they could be</summary>
            {later.map((id) => (
              <p key={id}>
                <strong>{RECIPES[id].name}.</strong> Still to get: {missing(s, id).join('; ')}
              </p>
            ))}
          </details>
        )}
        {things.length > 0 && !open.length && (
          <p>
            {more
              ? 'These belong together, with something more.'
              : makes.length
                ? 'You have made all these can be.'
                : 'These do not go together.'}
          </p>
        )}
        {camp && one && (
          <div class="moves">
            {s.resources[one] >= 1 && room(s, one) >= 1 && (
              <button onClick={() => act({ type: 'carry', res: one })}>Take some {one}</button>
            )}
            {(s.bag[one] ?? 0) > 0 && (
              <button onClick={() => act({ type: 'stow', res: one })}>Put the {one} down</button>
            )}
          </div>
        )}
      </div>
      {camp ? (
        <>
          <h3>At camp</h3>
          <div class="things" data-zone="camp">
            {kept.length ? (
              kept.map((r) => tile(r, s.resources[r], 'camp', r))
            ) : (
              <p>Nothing yet. What you put down here stays here.</p>
            )}
          </div>
        </>
      ) : (
        <p class="note">What is at camp stays there until you are back.</p>
      )}
      {drag && (
        <span class="thing is-dragged" style={{ left: `${drag.x}px`, top: `${drag.y}px` }}>
          {isPart(drag.thing) ? (
            <span class="part-name">{PARTS[drag.thing].name}</span>
          ) : (
            <Icon res={drag.thing} />
          )}
        </span>
      )}
    </div>
  );
}

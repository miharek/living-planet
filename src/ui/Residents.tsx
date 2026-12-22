import type { Action } from '../sim/actions';
import type { State } from '../sim/state';
import { cannotInvite, residents, WISHES, type Resident } from '../sim/wishes';

/** What someone wishes for, or what they have become, and the way to bring them along. */
export function Wish({ s, r, act }: { s: State; r: Resident; act: (a: Action) => void }) {
  const { wish, calling, gift } = WISHES[r.wish];
  const here = s.companion?.at === r.at;
  const why = here ? null : cannotInvite(s, r.at);
  const c = s.callings[r.at];
  return (
    <>
      <span class="does">
        {c ? `Is ${calling}, since ${c.place} on day ${c.day}. ${gift}` : `Wishes ${wish}.`}
      </span>
      {why ? (
        <span class="note">{why}.</span>
      ) : (
        <button
          class={here ? 'secondary' : 'primary'}
          onClick={(e) =>
            e.detail < 2 && act(here ? { type: 'part' } : { type: 'invite', at: r.at })
          }
        >
          {here ? `Send ${r.name} home` : `Ask ${r.name} along`}
        </button>
      )}
    </>
  );
}

/** Who lives in the home on (x, y), each with their wish. */
export function Residents(props: { s: State; x: number; y: number; act: (a: Action) => void }) {
  const { s, x, y, act } = props;
  const all = residents(s).filter((r) => r.x === x && r.y === y);
  if (!all.length) return null;
  return (
    <>
      <ul class="projects" data-testid="residents" aria-label="Who lives here">
        {all.map((r) => (
          <li key={r.at}>
            <strong>{r.name}</strong>
            <Wish s={s} r={r} act={act} />
          </li>
        ))}
      </ul>
      <p class="note">Whoever walks with you is one less hand at work.</p>
    </>
  );
}

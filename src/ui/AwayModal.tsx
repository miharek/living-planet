import type { Age } from '../sim/lean';
import type { AwayReport } from '../sim/explore';
import { INSIGHTS } from '../sim/insights';
import { RESOURCES, type Resource, noResources, type Resources } from '../sim/state';
import { Modal } from './Modal';
import { BUILDINGS } from '../sim/buildings';
import { foundLine } from '../sim/names';
import type { Land } from '../sim/world';
import { duration, effectText, listOf, seasonNews } from './text';

/**
 * What happened while the player was away (SPEC section 13): what happened first, plans
 * finished, things learned, seasons turned; the amounts after (REWORK R2).
 */
export function AwayModal({
  report,
  age,
  land,
  close,
}: {
  report: AwayReport;
  age: Age;
  /** The world, to name the places scouts found. */
  land: Land;
  close: () => void;
}) {
  // Food is said after eating and wood after burning, so the headline is what the store
  // actually gained or lost.
  const used: Resources = {
    ...noResources(),
    food: report.eaten,
    wood: report.burned,
    ore: report.smelted,
  };
  const machined = Object.entries(report.machined) as [Resource, number][];
  const change = (res: Resource) => Math.round(report.gained[res] - used[res]);
  const gains = RESOURCES.filter((res) => change(res) !== 0);
  const nights =
    report.nights === 0
      ? ''
      : report.nights === 1
        ? ', and a night passed'
        : `, and ${report.nights} nights passed`;
  const built = report.finished.map((id) => BUILDINGS[id].name.toLowerCase());
  return (
    <Modal title="While you were away" close={close} action="Carry on">
      <p>
        {duration(report.seconds)} went by{nights}.
      </p>
      {built.length > 0 && (
        <p>
          {built.length === 1
            ? `The ${built[0]} you planned was finished.`
            : `The ${listOf(built)} you planned were finished.`}
        </p>
      )}
      {report.discovered.map((e) => (
        <p key={`${e.x},${e.y}`}>{foundLine(land, e)}</p>
      ))}
      {report.complaints.map((line) => (
        <p key={line} class="trouble">
          {line} Make amends at their hall.
        </p>
      ))}
      {INSIGHTS.filter((i) => report.learned.includes(i.id)).map((i) => (
        <p key={i.id} class="hint">
          {i.toast} {effectText(i.effect)}
        </p>
      ))}
      {report.winters > 0 && (
        <p>
          {report.winters === 1
            ? 'A winter came while you were away.'
            : `${report.winters} winters came while you were away.`}
        </p>
      )}
      {report.season && <p>{seasonNews(report.season, report.fed, age)}</p>}
      {report.idle.length > 0 && (
        <p>
          Your {listOf(report.idle.map((id) => BUILDINGS[id].name.toLowerCase()))}{' '}
          {report.idle.length > 1
            ? 'stood idle: they need helpers.'
            : 'stood idle: it needs a helper.'}{' '}
          A hut houses two.
        </p>
      )}
      {report.eaten >= 1 && (
        <p>
          Your people ate {Math.floor(report.eaten)} food
          {report.burned >= 1 && ` and burned ${Math.floor(report.burned)} wood`}
          {report.hungry || report.cold
            ? `. The ${report.hungry && report.cold ? 'food and firewood' : report.hungry ? 'food' : 'firewood'} ran out, so work is slower until there is more.`
            : '.'}
        </p>
      )}
      {report.mined.map((m) => (
        <p key={`${m.cave} ${m.res}`}>
          The mine in {m.cave.replace(/^The /, 'the ')} sent up {Math.floor(m.n)} {m.res}.
        </p>
      ))}
      {machined.length > 0 && (
        <p>
          Your machines made {listOf(machined.map(([res, n]) => `${Math.floor(n)} ${res}`))}, with
          no helper at them.
        </p>
      )}
      <h3>In the stores</h3>
      {gains.length ? (
        <ul class="gains">
          {gains.map((res) => (
            <li key={res}>
              <strong class={change(res) < 0 ? 'is-falling' : undefined}>
                {change(res) > 0 ? '+' : '−'}
                {Math.abs(change(res))}
              </strong>{' '}
              {res}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing was made. Buildings with a helper keep working while you are away.</p>
      )}
      {report.full.length > 0 && (
        <p>
          The {listOf(report.full)} {report.full.length > 1 ? 'stores were' : 'store was'}{' '}
          {filled(report.filledAfter ?? 0)}. {roomFor(report.full)}
        </p>
      )}
    </Modal>
  );
}

/** When the stores filled, said so the player sees what more storage would have kept. */
function filled(seconds: number): string {
  if (seconds === 0) return 'already full when you left';
  if (seconds < 60) return 'full within a minute of you leaving';
  return `full about ${duration(seconds)} after you left`;
}

/** Which buildings would have kept more: food has its own stores. */
function roomFor(full: Resource[]): string {
  const food = full.includes('food');
  const rest = full.some((res) => res !== 'food');
  if (food && rest) return 'Storehouses and granaries make room for more.';
  return food
    ? 'Granaries and smokehouses make room for more food.'
    : 'A storehouse makes room for more.';
}

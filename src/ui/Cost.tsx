import type { Resource, Resources } from '../sim/state';

/** Small drawn icons for each resource, the same things the world piles up (REWORK R2). */
const ICONS: Record<Resource, preact.JSX.Element> = {
  // The end of a log.
  wood: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="#9a6a3c" />
      <circle cx="8" cy="8" r="4.3" fill="#e0b57a" />
      <circle cx="8" cy="8" r="1.6" fill="#9a6a3c" />
    </>
  ),
  // A cut block of stone.
  stone: (
    <>
      <path d="M2 6 L8 3 L14 6 L14 12 L8 14.5 L2 12 Z" fill="#8f979e" />
      <path d="M2 6 L8 3 L14 6 L8 8.6 Z" fill="#c3c9ce" />
    </>
  ),
  // A basket of food.
  food: (
    <>
      <path d="M4 7 C4 2.5 12 2.5 12 7" fill="none" stroke="#8a6338" stroke-width="1.4" />
      <path d="M1.5 7 H14.5 L12.5 14 H3.5 Z" fill="#c8a165" />
      <path d="M2.4 10 H13.6" stroke="#8a6338" stroke-width="1" />
    </>
  ),
  // A crate of supplies.
  supplies: (
    <>
      <rect x="2" y="3" width="12" height="11" rx="1" fill="#b98c55" />
      <path d="M2.5 3.5 L13.5 13.5 M13.5 3.5 L2.5 13.5" stroke="#8a6338" stroke-width="1.2" />
    </>
  ),
  // Two bricks, one laid on the other.
  bricks: (
    <>
      <rect x="1.5" y="8.5" width="13" height="5" rx="0.6" fill="#b5523b" />
      <rect x="3.5" y="3" width="10" height="5" rx="0.6" fill="#cf6a4f" />
      <path d="M8 8.5 V13.5" stroke="#8c3a28" stroke-width="1" />
    </>
  ),
};

export function Icon({ res }: { res: Resource }) {
  return (
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
      {ICONS[res]}
    </svg>
  );
}

/**
 * A cost as icons and amounts, read out as "15 wood, 5 stone". With `of`, what has come
 * so far of the whole: "8/15 wood".
 */
export function Cost({ cost, of }: { cost: Partial<Resources>; of?: Partial<Resources> }) {
  const list = Object.entries(of ?? cost) as [Resource, number][];
  return (
    <span class="cost">
      {list.map(([res, n], i) => (
        <span key={res} class="cost-item">
          <Icon res={res} />
          {of ? `${Math.floor(cost[res] ?? 0)}/${n}` : n}
          <span class="sr-only">
            {` ${res}`}
            {i < list.length - 1 ? ',' : ''}
          </span>
        </span>
      ))}
    </span>
  );
}

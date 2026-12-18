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
  // A lump of ore with a glint.
  ore: (
    <>
      <path d="M2 10 L4.5 4 L10 2.5 L14 7 L12.5 13 L5.5 14 Z" fill="#9c5a3c" />
      <path d="M4.5 4 L10 2.5 L9 7 Z" fill="#c77b4a" />
      <circle cx="10.5" cy="9.5" r="1.2" fill="#e0b080" />
    </>
  ),
  // A bar of metal.
  metal: (
    <>
      <path d="M1.5 11 L4 6 H14.5 L12 11 Z" fill="#d8dee4" />
      <path d="M1.5 11 H12 V13.5 H1.5 Z" fill="#8f9aa5" />
      <path d="M12 11 L14.5 6 V8.5 L12 13.5 Z" fill="#aeb8c2" />
    </>
  ),
  // A pale lump of tin ore (run 3, cycle 2).
  tin: (
    <>
      <path d="M2 10 L4.5 4 L10 2.5 L14 7 L12.5 13 L5.5 14 Z" fill="#8e989e" />
      <path d="M4.5 4 L10 2.5 L9 7 Z" fill="#c9d1d6" />
      <circle cx="10.5" cy="9.5" r="1.2" fill="#eef2f4" />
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

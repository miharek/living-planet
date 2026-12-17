/** A pointer that moved further than this, in pixels, is a drag and not a tap (SPEC section 17). */
const TAP_SLOP = 6;

export interface InputHandlers {
  pan(dx: number, dy: number): void;
  zoomAt(factor: number, px: number, py: number): void;
  /** Two fingers turning by `angle` radians, clockwise on screen. */
  twist(angle: number): void;
  /** The fingers lifted after a twist. */
  twistEnd(): void;
  tap(px: number, py: number): void;
  /** A mouse moving with no button down, or leaving (null): for a hover highlight. */
  hover(px: number, py: number): void;
  leave(): void;
}

/**
 * Drag to pan, pinch or wheel to zoom, twist two fingers to turn, tap to select. Positions are
 * relative to `el`.
 */
export function attachInput(el: HTMLElement, on: InputHandlers): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let travel = 0;
  let pinched = false;
  const local = (e: PointerEvent | WheelEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  el.addEventListener('pointerdown', (e) => {
    // Only the main button: a right click opens the browser's menu, not a tile.
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      start = { ...p };
      travel = 0;
      pinched = false;
    } else pinched = true;
  });

  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (!pointers.size && e.pointerType === 'mouse') on.hover(local(e).x, local(e).y);
      return;
    }
    const next = local(e);
    if (pointers.size === 1) {
      on.pan(next.x - p.x, next.y - p.y);
      travel = Math.max(travel, Math.hypot(next.x - start.x, next.y - start.y));
      if (travel > TAP_SLOP) el.style.cursor = 'grabbing';
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find((q) => q !== p)!;
      const before = Math.hypot(p.x - other.x, p.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      on.pan((next.x - p.x) / 2, (next.y - p.y) / 2);
      if (before > 0) on.zoomAt(after / before, (next.x + other.x) / 2, (next.y + other.y) / 2);
      const turn =
        Math.atan2(next.y - other.y, next.x - other.x) - Math.atan2(p.y - other.y, p.x - other.x);
      // Wrapped into a half turn either way, so crossing the ±π seam is not a full turn.
      on.twist(Math.atan2(Math.sin(turn), Math.cos(turn)));
    }
    p.x = next.x;
    p.y = next.y;
  });

  const end = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    el.style.cursor = '';
    if (pointers.size === 1) on.twistEnd();
    if (e.type === 'pointerup' && pointers.size === 0 && !pinched && travel <= TAP_SLOP) {
      const p = local(e);
      on.tap(p.x, p.y);
    }
  };
  el.addEventListener('pointerleave', on.leave);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = local(e);
      on.zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );
}

/** A pointer that moved further than this, in pixels, is a drag and not a tap (SPEC section 17). */
const TAP_SLOP = 12;
/** Two taps this close in time and place are a double tap. */
const DOUBLE_MS = 320;
const DOUBLE_PX = 30;
/** A touch on the stick's side let go sooner than this, unmoved, is a tap. */
const TAP_MS = 350;
/** The thumb stick's reach, in pixels: pushed this far, it walks at full speed. */
const STICK_REACH = 44;
/** A touch that lands on this share of the screen from the left starts the thumb stick. */
const STICK_SIDE = 0.45;

export interface InputHandlers {
  /** The thumb stick pushed to (x, y), each from -1 to 1, up the screen negative; 0, 0 when let go. */
  stick(x: number, y: number): void;
  /** A drag of (dx, dy) pixels: turns and tilts the view. */
  turn(dx: number, dy: number): void;
  /** Pinch or wheel: more than 1 is closer. */
  zoom(factor: number): void;
  tap(px: number, py: number): void;
  /** Two quick taps in one place. */
  doubleTap(px: number, py: number): void;
  /** A mouse moving with no button down, or leaving (null): for a hover highlight. */
  hover(px: number, py: number): void;
  leave(): void;
}

/**
 * Phone: a thumb stick where the left thumb lands, a drag elsewhere turns the view, two fingers
 * pinch to zoom. Desktop: drag to turn, wheel to zoom. A tap selects, a double tap walks there
 * (docs/PLANET.md section 5). Positions are relative to `el`.
 */
export function attachInput(el: HTMLElement, on: InputHandlers): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let travel = 0;
  let pinched = false;
  let lastTap = { t: -Infinity, x: 0, y: 0 };
  // The thumb stick: which touch holds it, where it began, and its drawing.
  let stickId: number | null = null;
  let stickAt = { x: 0, y: 0 };
  let stickTravel = 0;
  let stickT = 0;
  const base = document.createElement('div');
  base.className = 'stick';
  const knob = document.createElement('div');
  knob.className = 'stick-knob';
  base.append(knob);
  base.hidden = true;
  el.parentElement?.append(base);

  const local = (e: PointerEvent | WheelEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const drawStick = (dx: number, dy: number) => {
    base.style.left = `${stickAt.x}px`;
    base.style.top = `${stickAt.y}px`;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  // A press anywhere else between two taps (a button, a sheet) makes them two single taps.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target !== el) lastTap = { t: -Infinity, x: 0, y: 0 };
    },
    true,
  );

  el.addEventListener('pointerdown', (e) => {
    // Only the main button: a right click opens the browser's menu, not a tile.
    if (e.button !== 0) return;
    // A pointer the browser no longer tracks cannot be captured; the drag still works.
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Nothing to capture.
    }
    const p = local(e);
    if (e.pointerType === 'touch' && stickId === null && p.x < el.clientWidth * STICK_SIDE) {
      stickId = e.pointerId;
      stickAt = p;
      stickTravel = 0;
      stickT = e.timeStamp;
      base.hidden = false;
      drawStick(0, 0);
      return;
    }
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      start = { ...p };
      travel = 0;
      pinched = false;
    } else pinched = true;
  });

  el.addEventListener('pointermove', (e) => {
    const next = local(e);
    if (e.pointerId === stickId) {
      let [dx, dy] = [next.x - stickAt.x, next.y - stickAt.y];
      const len = Math.hypot(dx, dy);
      stickTravel = Math.max(stickTravel, len);
      if (len > STICK_REACH) [dx, dy] = [(dx / len) * STICK_REACH, (dy / len) * STICK_REACH];
      drawStick(dx, dy);
      on.stick(dx / STICK_REACH, dy / STICK_REACH);
      return;
    }
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (!pointers.size && e.pointerType === 'mouse') on.hover(next.x, next.y);
      return;
    }
    if (pointers.size === 1) {
      travel = Math.max(travel, Math.hypot(next.x - start.x, next.y - start.y));
      if (travel > TAP_SLOP) {
        on.turn(next.x - p.x, next.y - p.y);
        el.style.cursor = 'grabbing';
      }
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find((q) => q !== p)!;
      const before = Math.hypot(p.x - other.x, p.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      if (before > 0) on.zoom(after / before);
    }
    p.x = next.x;
    p.y = next.y;
  });

  const end = (e: PointerEvent) => {
    if (e.pointerId === stickId) {
      stickId = null;
      base.hidden = true;
      on.stick(0, 0);
      // A quick touch on the stick's side that never moved is a tap, so things there can be tapped.
      // By when the finger moved, not when a busy page got to it.
      const quick = e.timeStamp - stickT < TAP_MS;
      if (e.type === 'pointerup' && quick && stickTravel <= TAP_SLOP) tapAt(local(e));
      return;
    }
    if (!pointers.delete(e.pointerId)) return;
    el.style.cursor = '';
    if (e.type !== 'pointerup' || pointers.size || pinched || travel > TAP_SLOP) return;
    tapAt(local(e));
  };
  /** A tap, or the second of two quick ones in one place: a double tap. */
  const tapAt = (p: { x: number; y: number }) => {
    const now = performance.now();
    if (now - lastTap.t < DOUBLE_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < DOUBLE_PX) {
      lastTap = { t: -Infinity, x: 0, y: 0 };
      on.doubleTap(p.x, p.y);
    } else {
      lastTap = { t: now, ...p };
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
      on.zoom(Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
}

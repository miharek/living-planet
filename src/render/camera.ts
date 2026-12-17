import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';

/** The view's first turn: the classic isometric angle (SPEC section 18). */
export const START_YAW = Math.PI / 4;
const PITCH = (35 * Math.PI) / 180;
/** From the look-at point towards the camera, for a turn of `yaw` about the vertical. */
export function viewDir(yaw: number, out = new Vector3()): Vector3 {
  return out.set(Math.sin(yaw) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(yaw) * Math.cos(PITCH));
}
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
/** At zoom 1 the shorter side of the screen spans this many world units. */
const UNITS_ON_SHORT_SIDE = 10;
/**
 * But never fewer pixels than this to a world unit, so a tile is at least 44 px tall, the
 * touch target rule: 78 by 45 px on a 390 px phone, where the start island still fits but
 * for its outermost tips.
 */
const MIN_UNIT_PX = 55;
/** How far past the revealed land the view centre may be dragged, in tiles. */
const PAN_MARGIN = 2;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The orthographic camera with pan, zoom about a point, turning, and rays for picking. */
export function createCamera() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const target = new Vector3();
  const back = new Vector3();
  let yaw = START_YAW;
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  let width = 1;
  let height = 1;
  let bounds: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

  function place() {
    target.x = Math.min(Math.max(target.x, bounds.minX - PAN_MARGIN), bounds.maxX + PAN_MARGIN);
    target.z = Math.min(Math.max(target.z, bounds.minY - PAN_MARGIN), bounds.maxY + PAN_MARGIN);
    camera.position.copy(target).addScaledVector(viewDir(yaw, back), 60);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  /** The point on the ground plane under a pixel of the canvas. */
  function groundAt(px: number, py: number, out = new Vector3()): Vector3 {
    raycaster.setFromCamera(ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2), camera);
    return raycaster.ray.intersectPlane(GROUND, out) ?? out.copy(target);
  }

  const a = new Vector3();
  const b = new Vector3();
  place();

  return {
    camera,
    setBounds(next: Bounds) {
      bounds = next;
      place();
    },
    resize(w: number, h: number) {
      width = w;
      height = h;
      const unit = Math.max(Math.min(w, h) / UNITS_ON_SHORT_SIDE, MIN_UNIT_PX);
      camera.left = -w / 2 / unit;
      camera.right = w / 2 / unit;
      camera.top = h / 2 / unit;
      camera.bottom = -h / 2 / unit;
      camera.updateProjectionMatrix();
    },
    /** Moves the view so the ground follows a drag of (dx, dy) pixels. */
    pan(dx: number, dy: number) {
      groundAt(width / 2, height / 2, a);
      groundAt(width / 2 - dx, height / 2 - dy, b);
      target.add(b.sub(a));
      place();
    },
    /** Zooms by `factor`, keeping the ground under the pixel (px, py) in place. */
    zoomAt(factor: number, px: number, py: number) {
      groundAt(px, py, a);
      camera.zoom = Math.min(Math.max(camera.zoom * factor, MIN_ZOOM), MAX_ZOOM);
      camera.updateProjectionMatrix();
      groundAt(px, py, b);
      target.add(a.sub(b));
      place();
    },
    /** The view's turn about the vertical, in radians. */
    get yaw() {
      return yaw;
    },
    /** Turns the view about the point at the middle of the screen. */
    setYaw(next: number) {
      groundAt(width / 2, height / 2, a);
      yaw = next;
      target.copy(a);
      place();
    },
    /** The ray through a pixel of the canvas: where it starts and which way it points. */
    rayAt(px: number, py: number) {
      raycaster.setFromCamera(ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2), camera);
      return { from: raycaster.ray.origin.clone(), dir: raycaster.ray.direction.clone() };
    },
    /** The pixel of the canvas where a point of the world shows. */
    screenOf(x: number, y: number, h = 0): { x: number; y: number } {
      const p = a.set(x, h, y).project(camera);
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
    },
  };
}

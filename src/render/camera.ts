import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { W } from '../sim/planet';

/** The view's first turn, as before the planet: from the south-east. */
export const START_YAW = Math.PI / 4;
/** How much the ground bends down with distance: 1 / 2R, for a planet of radius width / 2π. */
export const BEND = Math.PI / W;
const FOV = 40;
/** How high the view looks down, and the most and least it may. */
const PITCH = (32 * Math.PI) / 180;
const MIN_PITCH = (12 * Math.PI) / 180;
const MAX_PITCH = (75 * Math.PI) / 180;
/**
 * Distance from the character to the camera. The first view has the character about a twelfth
 * of the screen high (docs/PLANET.md section 5); zooming out past the farthest opens the globe.
 */
export const CHARACTER_HEIGHT = 0.21;
const START_DISTANCE = (CHARACTER_HEIGHT * 12) / (2 * Math.tan((FOV * Math.PI) / 360));
const MIN_DISTANCE = 1.2;
export const MAX_DISTANCE = 30;
/** The point looked at is this far above the character's feet. */
const LOOK_HEIGHT = 0.12;

/** From the look-at point towards the camera, for a turn of `yaw` and a tilt of `pitch`. */
export function viewDir(yaw: number, out = new Vector3(), pitch = PITCH): Vector3 {
  return out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}

/** A perspective camera behind the character, with turning, tilting, zoom and rays for picking. */
export function createCamera() {
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 400);
  const target = new Vector3();
  const back = new Vector3();
  let yaw = START_YAW;
  let pitch = PITCH;
  let distance = START_DISTANCE;
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  let width = 1;
  let height = 1;

  function place() {
    camera.position.copy(target).addScaledVector(viewDir(yaw, back, pitch), distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  place();
  const a = new Vector3();

  return {
    camera,
    resize(w: number, h: number) {
      width = w;
      height = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    /** Looks at the character standing at (x, h, z). */
    follow(x: number, h: number, z: number) {
      target.set(x, h + LOOK_HEIGHT, z);
      place();
    },
    /** The point looked at. */
    get target() {
      return target;
    },
    /** Turns and tilts the view for a drag of (dx, dy) pixels. */
    turn(dx: number, dy: number) {
      yaw -= (dx / width) * Math.PI * 1.2;
      pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, pitch + (dy / height) * Math.PI * 0.6));
      place();
    },
    /** Zooms by `factor`, more than 1 closer. False once it would pass the farthest view. */
    zoom(factor: number): boolean {
      const next = distance / factor;
      if (next > MAX_DISTANCE && distance >= MAX_DISTANCE - 1e-6) return false;
      distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, next));
      place();
      return true;
    },
    get distance() {
      return distance;
    },
    /** The view's turn about the vertical, in radians. */
    get yaw() {
      return yaw;
    },
    setYaw(next: number) {
      yaw = next;
      place();
    },
    /** The ray through a pixel of the canvas: where it starts and which way it points. */
    rayAt(px: number, py: number) {
      raycaster.setFromCamera(ndc.set((px / width) * 2 - 1, 1 - (py / height) * 2), camera);
      return { from: raycaster.ray.origin.clone(), dir: raycaster.ray.direction.clone() };
    },
    /** The pixel of the canvas where a point of the world shows, bent with the ground. */
    screenOf(x: number, y: number, h = 0): { x: number; y: number } {
      const drop = ((x - target.x) ** 2 + (y - target.z) ** 2) * BEND;
      const p = a.set(x, h - drop, y).project(camera);
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
    },
  };
}

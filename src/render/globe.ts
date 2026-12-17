import {
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { PLANET } from '../balance';
import { broadTerrain, H, W } from '../sim/planet';
import type { Terrain } from '../sim/world';

/**
 * The globe (docs/PLANET.md section 4): the planet's map on a sphere, one pixel to a chunk.
 * What the player has explored shows bright, the rest faded; home shines on the night side.
 */

const COLORS: Record<Terrain, string> = {
  water: '#2F6E9C',
  sand: '#E0CF9C',
  grass: '#8FC267',
  forest: '#4E8649',
  rock: '#9C968E',
  ice: '#F1F5F7',
};
/** Unexplored land is drawn this much toward the haze. */
const UNEXPLORED = 0.55;
const HAZE = new Color('#C8D3DA');
const MIN_DISTANCE = 1.7;
const MAX_DISTANCE = 9;

/** The point on the unit sphere for a planet cell, matching the sphere's texture. */
export function globePoint(cx: number, cy: number, out = new Vector3()): Vector3 {
  const phi = (cx / W) * 2 * Math.PI;
  const theta = (cy / H) * Math.PI;
  return out.set(
    -Math.cos(phi) * Math.sin(theta),
    Math.cos(theta),
    Math.sin(phi) * Math.sin(theta),
  );
}

export function createGlobe(seed: number) {
  const C = PLANET.chunk;
  const [w, h] = [W / C, H / C];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);
  // Each chunk's colour, read once at its middle: the map is a pure function of the seed.
  const base = new Uint8ClampedArray(w * h * 3);
  const c = new Color();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      c.set(COLORS[broadTerrain(seed, x * C + C / 2, y * C + C / 2)]);
      base.set([c.r * 255, c.g * 255, c.b * 255], (y * w + x) * 3);
    }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.05, 50);
  const sphere = new Mesh(new SphereGeometry(1, 96, 64), new MeshLambertMaterial({ map: texture }));
  const sun = new DirectionalLight('#FFF6E8', 2.2);
  scene.add(sphere, sun, new AmbientLight('#B8C8E4', 0.9));
  const dot = (color: string, size: number) => {
    const m = new Mesh(
      new SphereGeometry(size, 12, 8),
      new MeshBasicMaterial({ color, transparent: true, blending: AdditiveBlending }),
    );
    scene.add(m);
    return m;
  };
  const town = dot('#FFD27A', 0.012);
  const glow = dot('#FFB54A', 0.035);
  (glow.material as MeshBasicMaterial).opacity = 0.35;
  const me = dot('#FF5A4F', 0.014);
  /** A flag-white dot on each land landed on across the sea (run 1, the seas). */
  const falls: Mesh[] = [];
  (me.material as MeshBasicMaterial).blending = 1;

  let lon = 0;
  let lat = 0;
  let distance = 3;
  function place() {
    camera.position.set(
      -Math.cos(lon) * Math.cos(lat) * distance,
      Math.sin(lat) * distance,
      Math.sin(lon) * Math.cos(lat) * distance,
    );
    camera.lookAt(0, 0, 0);
  }

  return {
    scene,
    camera,
    resize(width: number, height: number) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    /** Shows the chunks explored bright and the rest faded. */
    setMapped(mapped: number[]) {
      const seen = new Uint8Array(w * h);
      for (const k of mapped) seen[k] = 1;
      for (let i = 0; i < w * h; i++) {
        const t = seen[i] ? 0 : UNEXPLORED;
        image.data[i * 4] = base[i * 3]! + (HAZE.r * 255 - base[i * 3]!) * t;
        image.data[i * 4 + 1] = base[i * 3 + 1]! + (HAZE.g * 255 - base[i * 3 + 1]!) * t;
        image.data[i * 4 + 2] = base[i * 3 + 2]! + (HAZE.b * 255 - base[i * 3 + 2]!) * t;
        image.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      texture.needsUpdate = true;
    },
    /** Marks each landfall, in planet cells. */
    setLandfalls(points: { x: number; y: number }[]) {
      while (falls.length < points.length) {
        const m = dot('#FFFFFF', 0.011);
        (m.material as MeshBasicMaterial).blending = 1;
        falls.push(m);
      }
      falls.forEach((m, i) => {
        m.visible = i < points.length;
        if (m.visible) globePoint(points[i]!.x, points[i]!.y, m.position).multiplyScalar(1.005);
      });
    },
    /** Where home and the character are, in planet cells, and the hour at home. */
    setPlaces(home: { x: number; y: number }, at: { x: number; y: number }, hour: number) {
      globePoint(home.x, home.y, town.position).multiplyScalar(1.004);
      glow.position.copy(town.position);
      globePoint(at.x, at.y, me.position).multiplyScalar(1.006);
      // The sun stands over the place where it is noon.
      globePoint(home.x + ((12 - hour) / 24) * W, H / 2, sun.position).multiplyScalar(5);
      // Home lights show after dusk there.
      const night = hour < 6.5 || hour > 19;
      town.visible = glow.visible = night;
    },
    /** Opens the globe facing a planet cell. */
    face(cx: number, cy: number) {
      lon = (cx / W) * 2 * Math.PI;
      lat = Math.PI / 2 - (cy / H) * Math.PI;
      // Far enough that the whole globe fits the narrower side of the screen.
      const half = Math.min(
        camera.fov / 2,
        (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * 180) / Math.PI,
      );
      distance = Math.min(MAX_DISTANCE, 1.12 / Math.sin((half * Math.PI) / 180));
      place();
    },
    /** Turns the globe for a drag of (dx, dy) pixels. */
    turn(dx: number, dy: number) {
      lon -= dx * 0.006;
      lat = Math.min(1.4, Math.max(-1.4, lat + dy * 0.006));
      place();
    },
    /** Zooms by `factor`; false once it would pass the closest, which leaves the globe. */
    zoom(factor: number): boolean {
      const next = distance / factor;
      if (next < MIN_DISTANCE) return false;
      distance = Math.min(MAX_DISTANCE, next);
      place();
      return true;
    },
  };
}

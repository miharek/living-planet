import { Color, Vector3 } from 'three';

/** Sky, sun and ambient colours for one moment of the day. */
export interface Lighting {
  skyTop: Color;
  skyBottom: Color;
  sun: Color;
  sunIntensity: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
}

type Key = [string, string, string, number, string, string, number];

// Moonlit, not black: land, shore and white walls must still read on a phone (end-of-run review).
const NIGHT: Key = ['#101C48', '#263A7A', '#B4C4F2', 0.9, '#7084C4', '#2C3560', 0.95];
// Low warm sun over soft cool shade, as on a model town lit in a studio.
const DAY: Key = ['#A9C8D8', '#EFE6D2', '#FFE6BE', 3.4, '#D6E2EC', '#8E8262', 1.25];

// Keyframes by game hour: sky top, sky bottom, sun colour and intensity, hemisphere sky, ground, intensity.
const KEYS: [number, Key][] = [
  [0, NIGHT],
  [4.6, NIGHT],
  [5.9, ['#6F8DC9', '#F2B48C', '#FFB07A', 1.4, '#C8B0CC', '#6A5A62', 1.3]],
  [7.3, ['#A3C4D8', '#F4DDBC', '#FFD9A6', 2.8, '#E6EEF6', '#8C8F70', 1.15]],
  [9, DAY],
  [16, DAY],
  [17.8, ['#9FBFD4', '#F6D9A4', '#FFC07A', 2.8, '#F0E4D0', '#9A8C6A', 1.1]],
  [19.2, ['#5D6FAE', '#F3A27F', '#FF9A66', 1.0, '#A890B8', '#4A3A4A', 0.95]],
  [20.6, NIGHT],
  [24, NIGHT],
];

const SUNRISE = 5.5;
const SUNSET = 19.5;
const MAX_ELEVATION = (50 * Math.PI) / 180;
/** Share of a half turn the sun's arc is rotated by: 0 rises at +x and peaks over +z. */
const AZIMUTH_TURN = 0.2;
const MOON = new Vector3(-0.35, 0.8, 0.5).normalize();

const out: Lighting = {
  skyTop: new Color(),
  skyBottom: new Color(),
  sun: new Color(),
  sunIntensity: 0,
  hemiSky: new Color(),
  hemiGround: new Color(),
  hemiIntensity: 0,
};
const a = new Color();
const b = new Color();

/** Lighting at a game hour, interpolated between keyframes. Returns a shared object. */
export function lightingAt(hour: number): Lighting {
  const h = ((hour % 24) + 24) % 24;
  const i = KEYS.findIndex(([k]) => k > h);
  const [h0, k0] = KEYS[i - 1]!;
  const [h1, k1] = KEYS[i]!;
  const t = (h - h0) / (h1 - h0);
  const mix = (target: Color, j: 0 | 1 | 2 | 4 | 5) =>
    target.lerpColors(a.set(k0[j]), b.set(k1[j]), t);
  mix(out.skyTop, 0);
  mix(out.skyBottom, 1);
  mix(out.sun, 2);
  mix(out.hemiSky, 4);
  mix(out.hemiGround, 5);
  out.sunIntensity = (k0[3] + (k1[3] - k0[3]) * t) * sunFade(h);
  out.hemiIntensity = k0[6] + (k1[6] - k0[6]) * t;
  return out;
}

/** Direction towards the light: the sun by day (east to south to west), the moon by night. */
export function lightDirection(hour: number, target: Vector3): Vector3 {
  const h = ((hour % 24) + 24) % 24;
  const t = (h - SUNRISE) / (SUNSET - SUNRISE);
  if (t <= 0 || t >= 1) return target.copy(MOON);
  const elevation = Math.max(0.12, Math.sin(Math.PI * t) * MAX_ELEVATION);
  // The arc is turned towards the camera so both visible sides of the slab get some sun at noon.
  const azimuth = Math.PI * (t - AZIMUTH_TURN);
  return target.set(
    Math.cos(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.sin(azimuth) * Math.cos(elevation),
  );
}

/** Dims the light near sunrise and sunset, so the switch between sun and moon does not pop. */
function sunFade(h: number): number {
  const d = Math.min(Math.abs(h - SUNRISE), Math.abs(h - SUNSET));
  return Math.min(1, d / 0.4);
}

/** How strongly lights at homes, camps and lanterns glow: 0 by day, 1 at night. */
export function glowAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7 && h < 18) return 0;
  if (h >= 18 && h < 20) return (h - 18) / 2;
  if (h >= 5 && h < 7) return 1 - (h - 5) / 2;
  return 1;
}

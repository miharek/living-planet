/** Settings of this device, kept apart from the world save (SPEC section 19). */
export interface Settings {
  shadows: boolean;
  /** Null follows the device's own reduced-motion setting. */
  reducedMotion: boolean | null;
  introSeen: boolean;
}

const KEY = 'living-planet.settings';
const DEFAULTS: Settings = { shadows: true, reducedMotion: null, introSeen: false };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Settings simply won't be remembered on this device.
  }
}

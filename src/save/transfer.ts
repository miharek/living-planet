import { fromSave, toSave } from './format';
import type { State } from '../sim/state';

/** The world as one line of text, to copy to another device (SPEC section 19). */
export function exportText(state: State, now: number): string {
  const bytes = new TextEncoder().encode(JSON.stringify(toSave(state, now)));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Reads exported text, or a raw JSON save. Throws an error that can be shown to the player. */
export function importText(text: string): ReturnType<typeof fromSave> {
  const trimmed = text.trim();
  let raw: unknown;
  try {
    raw = trimmed.startsWith('{')
      ? JSON.parse(trimmed)
      : JSON.parse(
          new TextDecoder().decode(Uint8Array.from(atob(trimmed), (c) => c.charCodeAt(0))),
        );
  } catch {
    throw new Error('This save could not be read');
  }
  return fromSave(raw);
}

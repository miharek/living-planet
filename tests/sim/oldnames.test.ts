import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Both games share the origin miharek.github.io, so a shared name would mix their saves and caches.
const OLD = new RegExp(['living', '[- _.]?', 'world'].join(''), 'i');
const ROOT = new URL('../../', import.meta.url).pathname;
const PLACES = ['src', 'public', 'tests', 'index.html', 'package.json', 'vite.config.ts'];

function files(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((name) => files(join(path, name)));
}

describe('a new home', () => {
  it('leaves no old name in any source file', () => {
    const found = PLACES.flatMap((p) => files(join(ROOT, p)))
      .filter((f) => !/\.(png|jpg)$/.test(f))
      .filter((f) => OLD.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length));
    expect(found).toEqual([]);
  });
});

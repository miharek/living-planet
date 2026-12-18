import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base: one build serves at miharek.github.io/living-planet/ and in the local preview.
  base: './',
  // Three.js alone is over Vite's 500 kB raw warning; our budget is 350 kB gzipped (SPEC section 20).
  build: { chunkSizeWarningLimit: 1200 },
  // A shared CI runner reads each seed's sea chart about ten times slower than a laptop.
  test: { include: ['tests/sim/**/*.test.ts', 'tests/render/**/*.test.ts'], testTimeout: 30_000 },
});

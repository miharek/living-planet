# Decisions

The code came from `miharek/living-world` at commit `fffe5d0` (17 December 2026), copied
without its history.

## P0, a new home, 17 December 2026

- The owner: "use my private account miharek". The repository is `miharek/living-planet`,
  served at https://miharek.github.io/living-planet/.
- The Vite base stays relative (`./`): one build serves at `/living-planet/` on Pages and at
  `/` in the preview the e2e tests use.
- Renamed for this game: the package, page title, manifest, IndexedDB name, localStorage keys
  and service worker cache. `tests/sim/oldnames.test.ts` fails if the old name comes back.
- The save version starts again at 1. The newest sample of the old game became the version 1
  sample; the old migrations and the other samples are gone. A save from the old game has a
  higher version and is refused as from a newer game, and its keys differ anyway.

## The owner's update to the brief, 17 December 2026

The owner asked: "Update docs/PLANET.md, log it in docs/DECISIONS.md, then carry on with the
goal. Where the file already says this, leave it."

- Section 6 now says a recipe needs parts, materials that earlier levels make, and tools and
  a place built for the job. The recipe book shows all three and what is missing.
- Already in the brief, so left as they were: rule 5 and the trouble line in section 3, all
  of section 13, and the Conflict ideas in section 19. The brief has no peaceful world or
  peaceful question at the start to remove; "leave in peace" and "make peace" stay.

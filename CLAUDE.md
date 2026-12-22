# Living Planet: instructions for Claude Code

Read `SPEC.md` before any work. It is the source of truth for what the game is.
This file says how to work in this repository.

## What this is

A game about walking a planet, finding the parts of recipes and building your way
to vehicles and other planets, in the browser on desktop and phone. TypeScript,
Vite, Three.js, Preact, Vitest, Playwright. No server and no AI.

## Direction

`docs/PLANET.md` is the brief. Where it and `SPEC.md` disagree, the brief wins,
and `SPEC.md` is updated as each step lands. The point of the game: find out
what is out there and build my way to it. Judge every addition by whether it
serves that.

Screen rules, from `docs/PLANET.md` section 16:

1. No straight tile edges.
2. No message that says the player cannot afford something.
3. Every find has a name and a sentence.
4. The resource bar stays.
5. At any moment there are three things to do now and one real choice.

Review the UX before anything ships: phone at 390 px, then desktop, with
screenshots, asking find, what, why, next, fit and look (section 16).

## Pace

Steps P0 to P3 (`docs/PLANET.md` section 17) in order, without waiting between
them, each deployed with a line for the owner on what to try on a phone. Then
the loop in section 18: runs of three to five cycles, alternating a frontier
run and a direction run, ten ideas written at the start of each run, one
addition and one log line per cycle. The owner's messages come first.

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run typecheck` | TypeScript, no emit |
| `npm run lint` | ESLint and Prettier check |
| `npm test` | Vitest, simulation tests |
| `npm run e2e` | Playwright smoke test |
| `npm run shots` | Save screenshots to `screenshots/` |
| `npm run build` | Production build |

Create these scripts in milestone M0 and keep them working.

## Rules that must never be broken

1. No payments, ads, premium currency, energy timers, analytics or tracking.
2. No network calls after load. No AI runs in the game.
3. Only the player places new buildings, vehicles and roads in their own town.
   Helpers may improve the building they live or work in. Other peoples build
   their own towns.
4. Nothing the player built is lost for good. Things can be damaged and
   repaired. People can leave.
5. While the player is away, moods may shift and a rebellion may begin, and the
   away report says so. Nobody attacks and nobody leaves for good until the
   player has been back for a full game day.
6. Every save of this game loads in every later version. A change to the save
   format adds a migration and a test with a sample of the old format.
7. `src/sim` imports nothing from `src/render`, `src/ui`, the DOM or Three.js.
8. `src/sim` is deterministic: no `Math.random`, no `Date.now`, no timers.
   Randomness comes from the seed. Time comes in as an argument.
9. Every tunable number lives in `src/balance.ts`.
10. Building, part and recipe ids written into saves never change meaning.
11. Never push to `miharek/living-world` or change it from here. No source
    file may hold that game's name: the two share an origin, and so their
    saves and caches.

## How to work

- Work one step or cycle at a time, as `docs/PLANET.md` sections 17 and 18 say.
- Before writing code for a milestone, write a short plan and list the tests
  that will prove it done.
- Write simulation tests first, then the code.
- Before each commit run `npm run typecheck`, `npm run lint` and `npm test`.
  Do not commit with failures.
- After any visual change run `npm run shots` and look at the images at phone
  size and desktop size, at midday and at night. Fix what looks wrong before
  calling the work done.
- Keep commits small, with a message that says what changed and why.
- Ask before adding a runtime dependency. Say what it is for and what it costs
  in bundle size.
- If the spec is unclear or wrong, choose the option that fits the rest of the
  spec best and keep going. Record the choice and the reason in
  `docs/DECISIONS.md` and update `SPEC.md` in the same commit. Stop and ask only
  if the choice changes what the game is about.
- Do not weaken or delete a test to make it pass. If a test is wrong, say why.

## Code conventions

- TypeScript strict mode. No `any` unless a comment explains it.
- Game state is one plain serializable object. No classes in `src/sim`.
- Simulation functions take the state and return results. Keep them small.
- Every player move is an action object applied with `apply(state, action)`.
  The UI never changes game state another way.
- Buildings and insights are data tables. Adding one must not need new
  branches elsewhere.
- Rendering uses instanced meshes and redraws on demand. The one exception is
  moving water: at most 30 frames a second while the page shows, never with
  reduced motion.
- UI text is sentence case, plain and short. No `alert`, `confirm` or `prompt`.
- Touch targets are at least 44 px. Test at 390 px wide.

## Definition of done for a milestone

- Its acceptance line in `SPEC.md` is met.
- Typecheck, lint, tests and build pass in CI.
- The deployed site works on a phone.
- `README.md` says how to run, test and deploy, and what works so far.
- A short entry in `docs/DECISIONS.md` lists anything decided along the way.

# Prompts for Claude Code

Paste these one at a time. Wait for each milestone to be deployed and tried on
a phone before sending the next.

## Before the first prompt

1. Create an empty GitHub repository.
2. Add `SPEC.md`, `CLAUDE.md` and `PROMPTS.md` to its root.
3. Open the repository in Claude Code.

After M0, turn on GitHub Pages once: repository Settings, Pages, Source set to
GitHub Actions.

## Prompt 1: set up the repository and build M0

```
Read SPEC.md and CLAUDE.md in full before doing anything.

Set up this repository as SPEC.md sections 5 and 6 describe, then build
milestone M0 from section 22.

Specifically:
1. Scaffold the Vite, TypeScript, Three.js and Preact project with the folder
   layout in section 6.
2. Add the scripts listed in CLAUDE.md and make every one of them work.
3. Add the CI workflow and the GitHub Pages deploy workflow.
4. Build the M0 scene: a small fixed slab of land with the camera, palette and
   day and night lighting from section 18, driven by a debug time slider.
5. Add the screenshot script and look at its output at phone and desktop size,
   at midday and at night. Fix what looks wrong.
6. Write README.md with how to run, test and deploy.

Start with a short plan and the list of tests. Do not build anything from
later milestones. Tell me the manual steps I need to do on GitHub, if any.
```

## Prompt 2: M1, world and camera

```
Build milestone M1 from SPEC.md section 22, following CLAUDE.md.

Cover SPEC.md section 8 (world) and the camera and picking parts of sections
17 and 18. Write the generation tests from section 21 first. Tune the terrain
thresholds in balance.ts until the share test passes.

Finish by running the screenshot script and checking a generated start area
at both sizes.
```

## Prompt 3: M2, building and economy

```
Build milestone M2 from SPEC.md section 22, following CLAUDE.md.

Cover sections 10 to 13: resources, the first seven buildings, helpers,
production and gathering, with the resource bar and tile sheet from section
17. Buildings must be a data table. Write the building and production tests
first.
```

## Prompt 4: M3, exploring and time away

```
Build milestone M3 from SPEC.md section 22, following CLAUDE.md.

Cover section 14 (exploring), section 19 (saving, without export and import
yet) and the time-away rules in section 13, with the away report. Include the
property test that one large advance equals many small ones, and the save
round-trip test.
```

## Prompt 5: M4, insights and identity

```
Build milestone M4 from SPEC.md section 22, following CLAUDE.md.

Cover sections 15 and 16: insights as a data table with toasts and unlocks,
the four locked buildings, lean and age names, the world panel and the intro.
Add the balance bot from section 21 and adjust balance.ts until it passes.
Tell me which numbers you changed and why.
```

## Prompt 6: M5, polish

```
Build milestone M5 from SPEC.md section 22, following CLAUDE.md.

Add night lights, waterfalls, idle markers, export and import of saves, PWA
install and offline play, reduced-motion support and a shadows setting. Then
measure against the quality bars in section 20 and fix what misses. Report
the numbers you measured.
```

## Useful follow-ups

```
Run the screenshot script and tell me honestly what looks weak compared with
SPEC.md section 18. Propose three improvements, then make the best one.
```

```
Play the game headless with the balance bot for 30 simulated minutes and
report how long each insight took. Suggest balance changes if any wait is
longer than 10 minutes.
```

```
Review src/sim for anything that breaks the rules in CLAUDE.md, and fix it.
```

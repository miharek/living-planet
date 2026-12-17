# Playtest log

The code came from `miharek/living-world` at commit `fffe5d0` (17 December 2026).

Each review follows `docs/PLANET.md` section 16: phone at 390 px, then desktop, with
screenshots, asking find, what, why, next, fit and look.

## P1a, the walk, 17 December 2026

Phone at 390 px, then desktop at 1280 by 800, on fresh worlds.

- Find: the intro says how to walk (left thumb, or W A S D), to drag to look, and to pinch
  out for the planet. The thumb stick appears under the thumb; the globe opens by zooming
  out, with no button for it yet.
- What: "Look closer" shows only when something is within reach, and opens its sheet.
- Why: land the town has not explored is drawn a little hazed, so where it can build shows
  without a word; nothing waits in this step.
- Next: walking is the next step; the town is still the old one until the new core lands.
- Fit: the stick is drawn only while a thumb holds it; the button hides while a sheet, a card
  or a dialog is open. A cell in front of the character is over 44 px at the first view.
- Look: the same models, palette and light; the haze takes the sky's lower colour.
- Drawing: 20 draw calls and about 194,000 triangles while walking at the first view, from
  ground drawn 32 cells around and trees and rocks within 24.

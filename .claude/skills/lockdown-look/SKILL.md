---
name: lockdown-look
description: Visual rules for Lockdown NYC. Use before adding or changing any 3D model, effect, HUD element, menu, label or colour in web/.
---

# The look

The game reads as a printed technical drawing of a dark, frozen city.

- **Inks:** `#0b0b0c`, dim grey, ash, bone `#ece7d9`, and one red `#f54052`. Add no other colour. The
  shader in `web/src/dither.ts` turns every scene brightness into these inks.
- **Red** means "act here" or "danger". Enemies, live values and the camera outline use it. Decoration does not.
- **Light is information.** Tile brightness comes from fog of war. Never light a tile the player cannot see.
- **Shapes:** a few plain boxes and cones. If it does not read as a silhouette at normal zoom, simplify it.
- **Always findable:** anything the player commands needs a marker that shows through buildings.
- **Interface:** Departure Mono only. Labels are lowercase `name: value` with the value in red, on a thin red
  line. No panels with rounded corners, shadows, gradients, icon grids or emoji.
- **Words:** say what happens ("End round"), not how it works.
- **Motion:** use it to show a change, such as a block rising when it is uncovered. Respect
  `prefers-reduced-motion`.

Check your work in a screenshot at 1440 x 860 and at 1024 x 768, at closest and farthest zoom.

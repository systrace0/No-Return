---
name: lockdown-look
description: Visual rules for Lockdown NYC. Use before adding or changing any 3D model, effect, HUD element, menu, label or colour in web/.
---

# The look

A real, frozen New York at night, seen through a printed dot pattern. The world is believable; the dither is an
overlay and never an excuse for blocky or untextured models.

- **Colour:** cold moonlight, warm lamps and windows, both muted by the grade in `web/src/dither.ts`. Interface
  colours are `#0b0b0c`, ash, bone `#ece7d9` and one red `#f54052`.
- **Red** means "act here" or "danger". Enemies, live values and the camera outline use it. Decoration does not.
- **Light is information.** Tile brightness comes from fog of war. Never light a tile the player cannot see.
- **No visible tiles.** Streets, blocks, shores and parks run across tile edges. Tiles show only as the reach
  outline of a selected squad. Never place one object per tile in a regular pattern.
- **Depth is geometry.** Windows sit behind real piers and sills, roofs carry uneven snow. Do not paint relief
  onto a flat wall except in the unseen city.
- **Buildings** come from real New York types (`web/src/buildings.ts`): stoops, cornices, fire escapes, water tanks,
  setbacks. Every surface uses a textured material from `web/src/materials.ts` at world scale, with snow where it
  would settle. Only unseen city stays a plain outline, because detail there would leak information.
- **Always findable:** anything the player commands needs a marker that shows through buildings.
- **Interface:** Departure Mono only. Labels are lowercase `name: value` with the value in red, on a thin red
  line. No panels with rounded corners, shadows, gradients, icon grids or emoji.
- **Words:** say what happens ("End round"), not how it works.
- **Motion:** use it to show a change, such as a block rising when it is uncovered. Respect
  `prefers-reduced-motion`.

Check your work in a screenshot at 1440 x 860 and at 1024 x 768, at closest and farthest zoom.

---
name: playtest
description: How to playtest Lockdown NYC in a real browser and report what is broken or not fun. Use after a gameplay or interface change.
---

# Playtest

1. In `sim/`: `blood test`. In `web/`: `npm run sim`, then start the `game` server from `.claude/launch.json`.
2. Play as a new player would: menu, 1 bot and 4 bots, at least five rounds each.
3. Try to break it: click water, unseen tiles, occupied tiles and the interface edges; end rounds quickly; drag
   while a squad is selected; resize the window; start several matches.
4. Look for hidden information on screen or in `sim.view()`. Any leak is a serious bug.
5. Read the browser console. Any error is a bug.

A background browser pane limits its own frame rate. Measure time per frame callback instead of frames
per second.

Report each problem with the steps, what happened, what should have happened, and a screenshot if it is
visual. Separately, name the one thing that was most confusing and the one that was least fun. Say what
you did not test.

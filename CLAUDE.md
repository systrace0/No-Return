# Lockdown NYC

Turn-based strategy in the browser. Read `docs/GAME_DESIGN.md` before changing a rule and
`docs/ROADMAP.md` before starting a milestone.

## Layout

- `sim/`: every rule, in Blood. No rendering, no clock, no host access.
- `sim/wasm.blood` and `web/src/sim.ts`: the two halves of the browser boundary. Change them together.
- `web/`: three.js, UI and input. It shows state and sends commands. It never decides a rule.
- `web/src/layout.ts`: the street plan. It may use only public geography (land, water, bridges, boroughs), so
  the drawn city never hints at what a hidden tile contains.

## Rules that must hold

1. A player's view contains only what that player may know. Filter in `sim/`, never in `web/`.
2. The same seed and the same commands give the same match. All randomness goes through `next_random`.
3. Every command is checked in `sim/` and leaves the match unchanged when refused.
4. Bots play through the same functions and the same fog as people.
5. Blood is pre-alpha. This project uses 0.0.25; upgrade in its own pull request.

## Before a pull request

In `sim/`: `blood test`, `blood check`, `blood lint`. In `web/`: `npm run build`. Then play the change
in the browser. A `try_with_box` closure cannot write to the caller's buffer: return owned bytes and
use `copy_out`.

## Team

One feature at a time, on its own branch:

1. Agree on the boundary change (exports and byte layout) first.
2. `sim-implementer` and `web-implementer` work in parallel, each only in its own folder. The
   boundary files belong to `sim-implementer` (`wasm.blood`) and `web-implementer` (`sim.ts`).
3. `code-reviewer` and `qa-tester` check the result in parallel.
4. The implementers fix what was found, then `pr-agent` opens the pull request. The user merges.

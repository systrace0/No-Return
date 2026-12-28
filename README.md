# Lockdown NYC (working title)

A turn-based strategy game in the browser. New York is sealed off in a winter blackout, and up to
five sides fight over it from hidden bases. The rules are written in [Blood](https://blood-lang.org)
and run as WebAssembly. three.js draws the city.

## Run it

Needs Blood 0.0.25, Clang with `wasm-ld`, and Node 22 or newer.

```sh
cd web
npm install
npm run sim    # Blood -> web/public/sim.wasm, run again after changing sim/
npm run dev
```

Test the rules with `blood test` inside `sim/`.

| Control | Does |
|---|---|
| Click squad, click marked tile | Move |
| Space | End round |
| W A S D, or left-drag | Move the camera |
| Right-drag, mouse wheel | Rotate, zoom |
| Click or drag the minimap | Jump the camera |

- [Game design](docs/GAME_DESIGN.md)
- [Roadmap](docs/ROADMAP.md)

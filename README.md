# Wildwake: Echoes of the Forgotten

A free browser-playable 2.5D wilderness survival story project for GitHub Pages.

## Play

[Open Wildwake](https://yeoldmutantcarp.github.io/Wildwake/)

## Current development status

Wildwake is an in-progress playable vertical slice, not a finished AAA game. The current build uses Three.js, stylised procedural materials and hand-built scene geometry. It is not yet near-photorealistic and does not yet match the visual fidelity of commercial survival simulators. This README deliberately distinguishes working gameplay from roadmap ideas.

The Field Guide inside the game marks each catalogue entry as Available or Roadmap. There are 81 item entries, 12 main-story chapters, 88 individually authored side expeditions and 100 feature/roadmap catalogue entries. Catalogue size is not a claim that every planned system is already implemented.

## Working systems in this build

- Fixed-angle orthographic 2.5D camera with smooth tracking and wheel zoom.
- Isometric WASD movement, sprint, jump and collision against registered world obstacles.
- Terrain height sampling, instanced grass, tree and rock scatter, lake and a terrain-following creek surface.
- Local resources, inventory stacks, crafting recipes and placeable campfire, lean-to, workbench and rain collector. Rest at a campfire or lean-to for 30 in-game minutes to recover stamina and warmth, with modest health recovery when adequately supplied.
- Hunger, hydration, health, warmth and stamina simulation.
- Clear, overcast and rain weather states, day/night lighting and simple wandering deer/rabbit behaviour.
- Twelve sequential story objectives, distinct side expeditions, landmark discovery, map and journal.
- Physical one-time interactions for the damaged emergency radio, ranger field map and relay console.
- Browser-local saves, including inspected story props and rain collector water.

## Known limitations

- The environment is currently stylised and largely assembled from primitive or shared geometry; it is not a high-poly photorealistic asset set.
- Procedural canvas materials are not a substitute for a professionally authored library of licensed PBR textures.
- Fishing, cooking stations, advanced building placement, detailed wildlife AI, dynamic water physics, waterfalls, enterable caves, shelter-specific rain blocking and several equipment effects remain incomplete or unimplemented.
- The 100-entry feature list includes roadmap ideas; only entries marked Available describe systems currently present.
- The current source is well below the requested 12,500 meaningful lines. No duplicate code has been added to inflate that number.

## Controls

| Input | Action |
|---|---|
| WASD | Move relative to the fixed camera |
| Mouse wheel | Zoom the camera |
| Shift | Sprint |
| Space | Jump |
| E | Interact / gather / inspect |
| I | Inventory |
| J | Journal and quests |
| C | Crafting |
| B | Building |
| M | Map |
| Esc | Pause / close panels |

## Hosting and technology

- Static site; no backend, paid API, account or subscription is required.
- Three.js is loaded from jsDelivr at a pinned version.
- Save data stays in browser localStorage on the device where the game is played.
- GitHub Actions validates the project and runs a headless Chromium gameplay smoke test before Pages deployment.
- The CI workflow uploads title/gameplay screenshots as a downloadable artifact.

## Run locally

From the repository root, start a local static server with `py -m http.server 8000` and open `http://localhost:8000`. ES modules do not reliably work from a `file://` URL.

## Story

A storm destroys an expedition aircraft over the remote Greywake wilderness. You awaken beside the wreckage with a damaged radio and an incomplete emergency transmission. Explore the valley, inspect the ranger's trail map, rebuild the signal network and uncover why the northern survey beacon was shut down.

---

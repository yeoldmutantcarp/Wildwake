# Wildwake: Echoes of the Forgotten

A browser-playable, cinematic 2.5D isometric wilderness survival story built for GitHub Pages.

## Play

Once GitHub Pages is enabled with **GitHub Actions** as its deployment source, the game will be available at:

`https://yeoldmutantcarp.github.io/Wildwake/`

## Enable GitHub Pages once

The deployment workflow is already included. GitHub's connected app cannot turn on the repository's Pages setting by itself, so do this one-time setup:

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions → Deploy Wildwake to GitHub Pages** and re-run the latest workflow.

After that, pushes to `main` deploy the game automatically.

## Current build

Wildwake is a free, dependency-light browser game. It uses Three.js from a pinned public CDN and stores save data locally in your browser. No paid services, account, API key, or backend are required.

The game is designed around:
- A fixed-angle orthographic 2.5D camera with smooth follow and wheel zoom; the view never spins.
- Textured terrain, dense grass, layered trees, ferns, a lake, landmarks, a ranger cabin, and a day/night cycle.
- Screen-relative isometric movement, jumping, stamina, and collision with world geometry.
- Gathering, inventory, crafting, building, and survival needs.
- Wildlife, weather, story chapters, side quests, discoveries, and a journal.
- A data-driven catalogue of more than 250 items, quests, and gameplay features.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse wheel | Zoom the fixed camera |
| Shift | Sprint |
| Space | Jump |
| E | Interact / gather |
| I | Inventory |
| J | Journal and quests |
| C | Crafting |
| B | Build |
| M | Map |
| Esc | Pause / close menus |

Click **Enter Wilderness** to begin. The camera stays at a steady isometric angle; use the mouse wheel to zoom without rotating the world.

## Run locally

Open the repository with a local static web server (ES modules do not reliably run from a `file://` URL). For example, with Python installed:

```powershell
py -m http.server 8000
```

Then open `http://localhost:8000`.

## Project notes

- No build step is required.
- The game is static and compatible with GitHub Pages.
- Save data is stored in browser localStorage on the device where you play.
- Three.js is loaded from jsDelivr at a pinned version.

## Story premise

A storm destroys the small research aircraft carrying you over the remote Greywake wilderness. You awaken beside the wreckage with a damaged radio and a cryptic message from a missing ranger. Explore the valley, rebuild a way to communicate, uncover what happened to the abandoned outposts, and decide what the wilderness should become.

---

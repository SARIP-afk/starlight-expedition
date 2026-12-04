# starlight-expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/SARIP-afk/starlight-expedition/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/SARIP-afk/starlight-expedition/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Starlight Expedition is a top-down space exploration game that runs in a desktop browser
from plain static files — no libraries, no network requests, no build step. You fly a survey
ship out from Haven Station across a charted star system: scan 7 named worlds, mine
Titanium, Helium-3, Xenocrystal, Water Ice and Salvage, dodge drifting asteroids, and find
the Ancient Beacon. Sell your cargo at the station for credits, keep an eye on fuel and
hull, and bring the riches home.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

## How to play

- **WASD / Arrow keys** — thrust the ship (fuel burns while thrusting).
- **Mouse click** — set an autopilot target; clicking a planet or the station flies you to
  a hold point just off its edge. Any thrust key cancels the autopilot.
- **Fly close to a world** — an automatic scan starts (2.5 s); charted worlds reveal their
  resource and what is left to mine.
- **E (hold)** — mine a charted world in range; the hold carries 80 units.
- **S** — thrust down, and while docked at Haven Station it sells all cargo for credits.
  Docking also refuels the ship and repairs the hull.
- **P** — pause. **M** — mute the WebAudio bleeps. **Space / click** — start or restart.

Win by charting all 7 worlds and finding the Ancient Beacon. Run out of fuel away from the
station and you are stranded; lose the hull to asteroids and the ship is destroyed.

`?seed=N` fixes the starfield and asteroid scatter, so a run is reproducible.
`?shot=start|play|discover|end&seed=1` stages one of the four screenshot scenes instead of
running the game loop. The four screenshots in `screenshots/` are real renders of this code.

## Layout

- `game/index.html` — the page (1280×720 canvas, scaled to the window).
- `game/src/config.js` — every tuning number, colour and the ten bodies of the star chart.
- `game/src/random.js` — seeded RNG (mulberry32).
- `game/src/world.js` — the rules: flight, scanning, mining, selling, fuel, hull, the log.
- `game/src/render.js` — canvas drawing: HUD, discovery log, screens.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/shots.js` — the four screenshot scenes, flown by an autopilot that plays the
  real rules from a fresh world.
- `game/src/main.js` — boot, the fixed-step loop, screens, WebAudio sound.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` (verify with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>

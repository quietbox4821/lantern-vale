# lantern-vale

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/quietbox4821/lantern-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/quietbox4821/lantern-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Vale** — an original open-world adventure that plays offline in a desktop browser.
Cross one big vale of meadow, pinewood, desert and snow on foot, on horseback (Biscuit)
and by boat. Follow the gold route on the map through a five-task story: gather the five
star shards, carry them to Gull Lighthouse, ride to the Shrine of First Light and hold
the beacon against the gloom slimes. Nine landmarks, six villagers to talk to, a day/night
cycle with a lantern, sprint stamina, sword combat and a minimap with a live route line.

## Play it

Open `game/index.html` in a desktop browser — no build step, no network.

- **WASD / arrows** move · **Shift** sprint / gallop
- **E** talk, ride Biscuit, sail Wren's boat, light the shrine
- **Space / click** swing your sword

## Run the entry program

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
with the vendored make.fun library.

## Layout

- `game/index.html` — the page shell
- `game/src/world.js` — geography: biomes, roads, river, landmarks, seeded decoration
- `game/src/quests.js` — the five-task story chain, villagers, star shards
- `game/src/render.js` — canvas painting: terrain, landmarks, characters, minimap, HUD
- `game/src/main.js` — game state, input, update loop
- `screenshots/` — real captures of the game
- `main.ts` + `vendor/makefun-game.ts` — the make.fun hand-in program

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>

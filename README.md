[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhaozilong180/panda-post-kart-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zhaozilong180/panda-post-kart-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

# Panda Post Kart Grand Prix 🐼📦🏁

An original, fully offline kart racer with a Chengdu storybook flavor: you are
**Mei the panda mail carrier**, racing 3 laps around **Chengdu Hollow Circuit**
against 7 animal rivals to deliver parcels. Everything — art, sound, track — is
generated in code. No external assets, no libraries, no network requests.

## How to run

Option A — just open the file:

- Open `game/index.html` in desktop Chrome. That's it.

Option B — local static server (Node standard library only):

```
node --experimental-strip-types serve.ts   # Node 22+
# or: npx tsx serve.ts
```

Then visit http://localhost:8080/ (default port 8080, override with `PORT`).

## How to play

- Race **3 laps**. Pass every checkpoint gate in order — there is a bamboo
  shortcut, but cutting checkpoints does not count.
- Grab floating **parcel boxes** for items (press **E** / **Enter** / click):
  - 🌶 **Chili Dash** — a big speed burst
  - 🛡 **Bamboo Shield** — blocks the next hit (spins, oil, parcels)
  - ☕ **Tea Oil Slick** — dropped behind you; rivals spin out
  - 📦 **Parcel Seeker** — spins the rival ahead of you (unless shielded)
- Getting hit spins you one full turn, then a short invulnerability — no
  chain punishment.
- **Drift** (hold Space/Shift while turning) to charge a **mini-turbo**;
  orange boost pads on the track give free speed. Grass and shallow water
  slow you down.

## Controls

| Key | Action |
| --- | --- |
| W A S D / Arrow keys | Throttle / brake / steer |
| Space / Shift | Drift (hold to charge mini-turbo) |
| E / Enter / mouse click | Use item |
| P / Esc | Pause |
| M | Mute |
| R | Restart race |

## Screenshot states (for judging)

Real, rendered game states via URL parameter:

- `game/index.html?shot=grid` — 8 karts on the starting grid, countdown at 3
- `game/index.html?shot=race` — mid-race, multiple karts, item boxes visible
- `game/index.html?shot=item` — player holding an item with boost effects
- `game/index.html?shot=finish` — finish standings / podium panel

`window.__kart` exposes live state (`phase`, `lap`, `rank`, `speed`, …) and
`start()` / `useItem()` / `give(kind)` helpers for automated testing.

## Code layout

```
main.ts              Make.fun packaging entry (copies game/ + screenshots/, builds dossier)
serve.ts             zero-dependency static server (port 8080)
game/index.html      shell: canvas + menu/finish overlays
game/src/config.js   constants, roster, item tables
game/src/track.js    circuit geometry, checkpoints, shortcut, surfaces, decoration layout
game/src/entities.js kart physics, drift/mini-turbo, AI, items, collisions, ranking
game/src/input.js    keyboard + mouse
game/src/audio.js    procedural WebAudio engine + SFX (starts only after a click)
game/src/render.js   pre-rendered world layer, dynamic sprites, big HUD, minimap
game/src/main.js     state machine, fixed-step loop, camera, screenshot modes
```

## License

MIT — see `LICENSE`.

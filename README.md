# pepper-flight-game

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/siskik/pepper-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/siskik/pepper-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Pepper Sky Courier** — a complete original flight game that plays offline in a desktop browser from its own files. Take off from a valley strip at dawn, thread glowing courier rings over a river town, a lighthouse coast or a dusk-lit city, watch your fuel and hull, then bring the little red prop plane home and land it on the runway.

Three sorties (Dawn Valley, Coastal Run, Dusk City), chase and cockpit cameras, mouse-and-keyboard flying, throttle / flaps / gear / airbrake discipline, stall and terrain damage, ring-centre bonuses, landing grades, synthesized engine and wind audio, and a lit instrument panel with altitude, speed and heading always on the HUD. No build step, no network requests, no libraries: plain canvas 2.5D written from scratch.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in desktop Chrome
```

Controls: mouse steers (or arrow keys / A,D), W/S throttle, Space airbrake, F flaps, G gear, C camera, P pause, M mute, R restart. Pick a sortie with 1/2/3 or a click, Enter to fly.

Hand in the dossier locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` (Node 22.18+).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>

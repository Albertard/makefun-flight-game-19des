[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Albertard/makefun-flight-game-19des/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Albertard/makefun-flight-game-19des/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# Senja Archipelago — Lantern Run

An original browser flight game built for the make.fun "best flight game"
bounty (best-flight-game-20261219-1200). At dusk, the lantern keepers of a
volcanic archipelago light a course of glowing rings between their islands.
You fly **Kunyit**, a cream-and-turmeric taildragger, through the rings —
minding throttle, stall, crosswind gusts, fuel and hull — then land her
northbound on the lantern-lit strip at Teluk Pulang.

## Play

Serve the folder statically and open `game/index.html`, or from the repo root:

```
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No network requests, no
build step, no libraries — plain canvas and WebAudio synthesis.

## Controls

| Input | Action |
|---|---|
| ← → or A / D | Bank and turn |
| ↑ / ↓ | Climb / descend |
| Mouse | Steer toward the pointer; hold button for throttle |
| W / S | Throttle up / down |
| F or Shift | Flaps (lower stall speed, more drag) |
| Space or B | Air brake |
| C | Chase view ⇄ cockpit view |
| P | Pause |
| M | Sound on/off |
| R | Restart the sortie |
| 1–3 (title/end) | Choose mission |
| Enter / click | Take off / fly again |

## Missions

1. **Lantern Run** — all 8 rings, full tank, gentle breeze.
2. **Dusk Delivery** — 6 rings on a lean tank in a freshening crosswind.
3. **Bara Storm** — all 8 rings in volcanic gusts; hull and fuel both matter.

Centred rings score more and build a combo; a missed ring goes dark and
costs hull. Landing needs the course finished, heading north, slow, level
and gentle — silk landings, spare fuel, an intact hull and a fast time all
pay bonus points. Ditching, terrain, a sideways or too-hot touchdown, or
landing before the lanterns are lit ends the sortie.

## What's in the sky

- Chase and cockpit views over ten named islands: two smoking volcanoes,
  rice-terrace lowlands, beaches, palm and pine groves, lit villages,
  sailboats, a sweeping lighthouse, clouds and swifts.
- Lit instruments: airspeed, altimeter, heading, climb, fuel, hull and
  throttle, plus stall / low-fuel / gear lamps, a compass tape, an
  artificial horizon, a chart with the course, and a guidance arrow.
- Procedural sound: engine putter tied to throttle, wind rush tied to
  airspeed, ring chimes that rise with your combo, stall warning, landing
  bells. No audio files.
- Flight model with banked turns, energy trading, stall, flap and brake
  drag, crosswind gusts and fuel burn that grows with throttle.

## Layout

- `game/index.html` — page shell
- `game/src/world.js` — islands, ring course, runway, terrain, scatter
- `game/src/flight.js` — flight model, missions, scoring, landing rules
- `game/src/render.js` — sky, terrain projection, plane, rings, HUD, screens
- `game/src/sound.js` — synthesised engine, wind and chimes
- `game/src/main.js` — loop, input, mission flow, screenshot poses
- `main.ts` — hands `game/` and `screenshots/` to `/output` with the dossier
- `screenshots/` — title, mid-course, home-safe and sortie-lost renders

Screenshot poses are built in: `game/index.html?shot=start|play|win|loss`
freezes a composed scene rendered by the game's own code.

## License

MIT — see `LICENSE`.

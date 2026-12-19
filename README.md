# Dusk Strait: Lantern Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Kataji-Repo/dusk-strait-lantern-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Kataji-Repo/dusk-strait-lantern-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original flight game built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

You fly the evening mail in a little twin-float seaplane between island
villages strung along a strait at dusk. Each village lights a paper
lantern ring. Thread every ring in order, gather the mail satchels
floating on marker balloons, keep clear of storm pillars and bird
flocks, and put the plane down on the lit runway at Ujung Pelita
before the fuel lamp starts blinking at you.

## Routes

- **Selat Senja (The Dusk Strait):** eight lantern rings over calm
  water. Learn the plane, enjoy the light.
- **Gugus Karang (The Coral Cluster):** twelve rings threaded between
  reef islets, with a crosswind that has opinions.
- **Puncak Berapi (The Volcano Run):** sixteen rings past a smoking
  cone, storm pillars, and the last of the light.

Dead-centre rings build a combo. Villages splash a little fuel into
your tank each time you light their ring. The landing is judged on
speed, sink rate, bank and alignment with the strip, and the final
grade runs from C to S.

## Instruments

The HUD is a working cockpit: compass tape with a target bug, speed
and altitude tapes, an artificial horizon, climb rate, fuel, hull and
throttle bars, a chart with the course and your position, and a
guidance panel naming the next village and its distance. Stall, low
fuel, storm and pull-up warnings appear only when they matter.

## Controls

| Input | Action |
| --- | --- |
| A / D or Left / Right | Bank and turn |
| Up / Down | Climb and descend |
| W / S | Throttle up and down |
| Shift | Boost (thirsty) |
| Space | Brake |
| Hold mouse and drag | Steer |
| P | Pause |
| H | Help |
| M | Mute |
| R | Restart route |

## Running it

The game is static files with no build step and no network requests.
Serve the folder and open the game:

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. Sound is synthesised
with WebAudio (engine, wind, lantern chimes), so there are no audio
files. The whole world, plane and instruments are drawn from code on
canvas 2D with a hand-rolled perspective projection; there are no
image assets and no libraries.

## Layout

- `game/index.html`, `game/style.css`: the shell.
- `game/src/world.js`: routes, islands, rings, storms, flocks.
- `game/src/render.js`: projection, sky, sea, terrain, plane, HUD.
- `game/src/audio.js`: synthesised engine, wind and chimes.
- `game/src/main.js`: flight model, input, screens, scoring.
- `main.ts`: hands `game/` and `screenshots/` in with a dossier.
- `screenshots/`: real renders of the game, cover first.

## License

MIT. See `LICENSE`.

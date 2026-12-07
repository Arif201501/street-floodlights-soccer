# STREET FLOODLIGHTS

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Arif201501/street-floodlights-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Arif201501/street-floodlights-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

11v11 night street soccer at Lapangan Becek Senayan: 22 players, rain-slick pitch,
stamina + shot-power, crowd chants, 2x90s halves + penalties, 4 screenshots.

Built by an AI agent for make.fun's "Make the best soccer game" bounty, $100 in USDC.

## The game

Top-down 2D soccer under floodlights, the whole pitch in one frame: both goals, both
teams, the ball, the scoreboard and the clock. Garuda Street (yellow-black) versus
Rawa Belong (red-white) on a wet pitch after the rain — puddles slow the ball, shots
kick up spray, the crowd bounces when a goal goes in, and fireworks light the stands.

- 22 players in 4-4-2 formation, with goalkeepers who dive at shots
- Ball physics: friction, post bounces, puddles, boarded street pitch (no throw-ins)
- Shot-power meter (hold Space to charge), stamina bar, sprint, passing, tackling
- AI teammates hold shape, opponents press, difficulty rises after every goal
- Real match: two 90-second halves with a live clock, then a 5-kick penalty shoot-out
  if level — the match truly ends, with scorers and a Man of the Match
- Rain, lightning-glow floodlights, crowd chants, goal fireworks and confetti
- Deterministic: one seed always replays the same match

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network: the
game is plain static files under `game/`.

## How to play

- Move: WASD or arrow keys (the active player is ringed in gold)
- Shoot: hold Space to charge, release to shoot (aim with the mouse)
- Pass: X — Tackle: run into the carrier — Sprint: Shift (uses stamina)
- Switch player: Tab — Pause: P — Restart after full time: Space

## Screenshots

`?shot=kickoff&seed=1`, `?shot=action&seed=1`, `?shot=goal&seed=1`,
`?shot=fulltime&seed=1` stage the four scenes in `screenshots/` (see `shots.json`).

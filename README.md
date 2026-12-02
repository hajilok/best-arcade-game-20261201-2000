[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?ref=41fw6r6c)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/hajilok/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?ref=41fw6r6c)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/hajilok/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?ref=41fw6r6c)

# Ember Drift — Catch the Shards, Shoot the Void

Pilot a solar skiff through the Ember Belt. Catch glowing ember shards for points, shoot the spinning void spikes with twin solar bolts, and thread the gap for a near-miss bonus. Shards drifting close to a spike pay x2.5 — fly close, score big. Every pickup builds a combo multiplier up to x5; one hit breaks the chain and costs a hull. Shot spikes drop powerups: a shield that eats one hit, and a magnet that pulls embers in. Every fifth wave the Void Leviathan takes the top of the field — a crowned boss with an HP bar that spits radial spike bursts and pays out big when it falls. Three hulls, escalating waves, comets from wave 3, armoured spikes from wave 4, and a game over that shows your final score.

- **Steer:** WASD / arrow keys, or hold the mouse — the skiff follows it.
- **Fire:** hold SPACE / J (or the mouse) — twin bolts fly up-screen from the wing tips.
- **Restart:** R, instantly, any time. **Pause:** P.
- **Sound:** fully synthesized with WebAudio — no audio files, no network.

The game is plain static files under `game/` (Canvas 2D, no library, no network request) and plays from `game/index.html`. `main.ts` hands it in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.

Play it locally with `node serve.ts`, then open http://localhost:8080.

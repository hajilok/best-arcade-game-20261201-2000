// Ember Drift — boot, fixed-step loop, screen state machine, HUD wiring.
// The game is a static page: index.html loads only this module and its siblings
// under game/, nothing over the network, no library.
import { FIELD, STEP, PALETTE } from './config.js';
import { createWorld, EVENT_PICKUP, EVENT_RISKY, EVENT_HIT, EVENT_WAVE, EVENT_OVER, EVENT_NEAR_MISS, EVENT_SHOOT, EVENT_EXPLODE, EVENT_POWERUP, EVENT_BOSS_DOWN, EVENT_SHIELD } from './world.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_PAUSE } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

// Debug/test hook: the live state, for automated play-tests. Read-only.
window.__emberState = () => ({
  screen,
  score: world.state.score,
  hull: world.state.hull,
  wave: world.state.wave,
  combo: world.state.combo,
  shield: world.state.shield,
  magnet: world.state.magnetTimer,
  bossHp: world.state.boss ? world.state.boss.hp : null,
  spikesShot: world.state.spikesShot,
});

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const world = createWorld(shotName ? 1337 : undefined);
const input = createInput(canvas);
const audio = createAudio();
const particles = createParticles();

let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(window.localStorage.getItem('ember-drift-best') || 0) || 0;
} catch {
  best = 0;
}

let scale = 1;
let offsetX = 0;
let offsetY = 0;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w;
  canvas.height = h;
  scale = Math.min(w / FIELD.width, h / FIELD.height);
  offsetX = (w - FIELD.width * scale) / 2;
  offsetY = (h - FIELD.height * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

function saveBest() {
  try {
    window.localStorage.setItem('ember-drift-best', String(best));
  } catch {
    // A hosted entry may not set storage; the best score is a nicety, not the game.
  }
}

// A screenshot scene renders once, synchronously, from the staged world —
// the same code path the live game draws every frame.
if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  best = Math.max(best, world.state.score);
  particles.clear();
  // Freeze the blink phase on: the staged frame must show its call to action.
  world.state.time = Math.floor(world.state.time) + 0.25;
  drawFrame();
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      tick();
    }
    drawFrame();
  }
  requestAnimationFrame(frame);
}

function tick() {
  const state = world.state;
  input.poll(scale, offsetX, offsetY);
  if (input.consumePause() && (screen === SCREEN_PLAY || screen === SCREEN_PAUSE)) {
    screen = screen === SCREEN_PLAY ? SCREEN_PAUSE : SCREEN_PLAY;
  }
  if (input.consumeRestart() && screen !== SCREEN_TITLE) {
    restart();
    return;
  }
  if (screen === SCREEN_TITLE) {
    world.step(STEP, { x: 0, y: 0 }, true);
    if (input.consumeLaunch()) launch();
    return;
  }
  if (screen === SCREEN_PAUSE) return;
  if (screen === SCREEN_OVER) {
    if (input.consumeLaunch()) restart();
    return;
  }

  // Live steering: keys, or the pointer when held.
  let steer = { x: input.steerX, y: input.steerY, fire: input.fireHeld };
  if (input.steerToPointer) steer = { tx: input.targetX, ty: input.targetY, fire: input.fireHeld };
  const events = world.step(STEP, steer, false);
  particles.step(STEP);

  // Engine trail while the skiff moves.
  const skiff = state.skiff;
  if (skiff.thrust > 0.25) {
    particles.trail(skiff.x, skiff.y + 14, '#ff9a3c');
  }

  if (events & EVENT_PICKUP) {
    const p = state.lastPickup;
    audio.pickup(state.combo);
    particles.burst(p.x, p.y, '#ffb347', 14, 160);
    particles.floatText(p.x, p.y - 14, `+${p.value}`, '#ffe9a8', false);
  }
  if (events & EVENT_RISKY) {
    audio.risky();
    particles.floatText(state.lastPickup.x, state.lastPickup.y - 36, 'RISKY!', '#ff4d6d', true);
  }
  if (events & EVENT_NEAR_MISS) {
    particles.floatText(state.lastNearMiss.x, state.lastNearMiss.y, 'NEAR MISS +25', '#7ef0ff', false);
  }
  if (events & EVENT_HIT) {
    const h = state.lastHit;
    audio.hit();
    particles.burst(h.x, h.y, '#b14bff', 26, 260);
    particles.burst(h.x, h.y, '#ff4d6d', 16, 200);
    particles.addShake(12);
    particles.floatText(h.x, h.y - 34, 'HULL DOWN!', '#ff4d6d', true);
  }
  if (events & EVENT_SHOOT) audio.shoot();
  if (events & EVENT_EXPLODE) {
    const e = state.lastExplode;
    audio.explode();
    particles.burst(e.x, e.y, '#b14bff', 22, 280);
    particles.burst(e.x, e.y, '#ffb347', 14, 200);
    particles.floatText(e.x, e.y - 26, `+${e.value}`, '#7ef0ff', false);
  }
  if (events & EVENT_POWERUP) {
    const u = state.lastPowerup;
    audio.powerup();
    particles.burst(u.x, u.y, u.kind === 'shield' ? '#35e0ff' : '#ffb347', 18, 180);
    particles.floatText(u.x, u.y - 30, u.kind === 'shield' ? 'SHIELD UP!' : 'MAGNET!', u.kind === 'shield' ? '#35e0ff' : '#ffb347', true);
  }
  if (events & EVENT_SHIELD) {
    audio.powerup();
    particles.burst(state.lastHit.x, state.lastHit.y, '#35e0ff', 26, 240);
    particles.addShake(6);
    particles.floatText(state.lastHit.x, state.lastHit.y - 38, 'SHIELD BLOCK!', '#35e0ff', true);
  }
  if (events & EVENT_BOSS_DOWN) {
    audio.bossDown();
    particles.addShake(16);
    particles.floatText(FIELD.width / 2, 250, 'LEVIATHAN DOWN!', '#ffe9a8', true);
  }
  if (events & EVENT_WAVE) {
    const w = state.lastWaveBonus;
    audio.waveClear();
    particles.floatText(FIELD.width / 2, FIELD.height / 2 - 90, `WAVE ${w.wave} CLEAR +${w.bonus}`, '#ffe9a8', true);
  }
  if (events & EVENT_OVER) {
    audio.gameOver();
    particles.burst(skiff.x, skiff.y, '#ffe9a8', 40, 320);
    particles.burst(skiff.x, skiff.y, '#ff7a1a', 30, 240);
    particles.addShake(16);
    if (state.score > best) {
      best = state.score;
      saveBest();
    }
    screen = SCREEN_OVER;
    status.textContent = `Game over. Final score ${state.score}. Wave ${state.wave}.`;
  }
}

function launch() {
  audio.ensure();
  audio.launch();
  audio.startDrone();
  world.reset();
  particles.clear();
  screen = SCREEN_PLAY;
  status.textContent = 'Playing Ember Drift. Catch embers, shoot spikes, dodge the void.';
}

function restart() {
  audio.ensure();
  audio.launch();
  world.reset();
  particles.clear();
  screen = SCREEN_PLAY;
  status.textContent = 'Playing Ember Drift. Catch embers, shoot spikes, dodge the void.';
}

function drawFrame() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.bgTop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  if (particles.shake > 0.5) {
    const sx = (Math.random() - 0.5) * particles.shake;
    const sy = (Math.random() - 0.5) * particles.shake;
    ctx.translate(sx, sy);
  }
  render(ctx, world.state, screen, particles, best);
}

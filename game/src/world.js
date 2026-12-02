// The simulation: skiff, embers, spikes, comets, waves, combo, lives.
// DOM-free on purpose — node can step it headless for tests and screenshot staging.
// Events are a bitmask the loop reads each step; the world never draws or sounds.
import { FIELD, SKIFF, EMBER, SPIKE, COMET, COMBO, wavePlan } from './config.js';
import { makeRng, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_RISKY = 2;
export const EVENT_HIT = 4;
export const EVENT_WAVE = 8;
export const EVENT_OVER = 16;
export const EVENT_NEAR_MISS = 32;

export function createWorld(seed) {
  const world = {
    rng: makeRng(seed == null ? (Date.now() % 2147483647) : seed),
    state: null,
  };

  world.reset = function reset(seed) {
    world.rng = makeRng(seed == null ? (Date.now() % 2147483647) : seed);
    world.state = {
      time: 0,
      score: 0,
      best: 0,
      hull: SKIFF.hull,
      wave: 1,
      combo: 1,
      comboTimer: 0,
      nearMissed: new Set(),
      skiff: {
        x: FIELD.width / 2, y: FIELD.height - 110,
        vx: 0, vy: 0, angle: -Math.PI / 2,
        invuln: 0, thrust: 0,
      },
      embers: [],
      spikes: [],
      comets: [],
      stars: [],
      banner: '',
      bannerTimer: 0,
      lastKiller: '',
      hitFlash: 0,
      nearFlash: 0,
      embersCaught: 0,
      waveEmbersLeft: 0,
      spawnTimer: 0,
      cometTimer: 0,
      over: false,
    };
    for (let i = 0; i < 180; i += 1) {
      world.state.stars.push({
        x: world.rng() * FIELD.width,
        y: world.rng() * FIELD.height,
        size: 0.8 + world.rng() * 2.2,
        speed: 12 + world.rng() * 30,
        twinkle: world.rng() * Math.PI * 2,
      });
    }
    startWave(world.state, world.rng, 1);
  };

  // Begin a wave: clear the field, announce it, seed its first drops.
  function startWave(state, rng, wave) {
    const plan = wavePlan(wave);
    state.wave = wave;
    state.waveEmbersLeft = plan.embers;
    state.embers.length = 0;
    state.spikes.length = 0;
    state.comets.length = 0;
    state.spawnTimer = 0.4;
    state.cometTimer = 2.5;
    state.banner = `WAVE ${wave}`;
    state.bannerTimer = 1.6;
    for (let i = 0; i < Math.min(4, plan.embers); i += 1) spawnEmber(state, rng, -rng() * 200);
    for (let i = 0; i < Math.min(3, plan.spikes); i += 1) spawnSpike(state, rng, -rng() * 150);
  }

  function spawnEmber(state, rng, y) {
    const plan = wavePlan(state.wave);
    const nearSpike = state.spikes.length > 0 && rng() < 0.35;
    let x = 30 + rng() * (FIELD.width - 60);
    if (nearSpike) {
      const spike = state.spikes[Math.floor(rng() * state.spikes.length)];
      x = Math.min(FIELD.width - 30, Math.max(30, spike.x + (rng() - 0.5) * 120));
    }
    state.embers.push({
      x, y: y == null ? -20 : y,
      speed: range(rng, EMBER.fallMin, EMBER.fallMax) * plan.fallScale,
      phase: rng() * Math.PI * 2,
      wobble: range(rng, 8, EMBER.wobble),
      risky: nearSpike,
      active: true,
    });
  }

  function spawnSpike(state, rng, y) {
    const plan = wavePlan(state.wave);
    state.spikes.push({
      x: 30 + rng() * (FIELD.width - 60),
      y: y == null ? -30 : y,
      speed: range(rng, SPIKE.fallMin, SPIKE.fallMax) * plan.fallScale,
      phase: rng() * Math.PI * 2,
      pulse: range(rng, SPIKE.pulseMin, SPIKE.pulseMax),
      rot: rng() * Math.PI * 2,
      rotSpeed: (rng() - 0.5) * 1.6,
      active: true,
    });
  }

  function spawnComet(state, rng) {
    const fromLeft = rng() < 0.5;
    state.comets.push({
      x: fromLeft ? -20 : FIELD.width + 20,
      y: 80 + rng() * (FIELD.height - 220),
      vx: (fromLeft ? 1 : -1) * range(rng, COMET.speedMin, COMET.speedMax),
      active: true,
    });
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Advance the world one fixed step. `steer` is {x, y} in [-1, 1] or a pointer
  // target {tx, ty}; `ambient` runs the starfield without spawning or scoring,
  // for the title screen behind the menu.
  world.step = function step(dt, steer, ambient) {
    const state = world.state;
    let events = EVENT_NONE;
    state.time += dt;
    for (const star of state.stars) {
      star.y += star.speed * dt;
      star.twinkle += dt * 3;
      if (star.y > FIELD.height) {
        star.y = -2;
        star.x = world.rng() * FIELD.width;
      }
    }
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt * 1.1);
    // The near-miss callout lingers so a staged frame can catch it.
    if (state.nearFlash > 0) state.nearFlash = Math.max(0, state.nearFlash - dt * 0.45);
    // Ambient drift for the title screen: embers and spikes fall, comets
    // cross, the skiff never moves and nothing scores or dies — the menu
    // sits over a living field instead of an empty backdrop.
    if (ambient) {
      for (const ember of state.embers) {
        if (!ember.active) continue;
        ember.phase += dt * 2;
        ember.y += ember.speed * dt;
        ember.x += Math.sin(ember.phase) * ember.wobble * dt;
        if (ember.y > FIELD.height + 24) {
          ember.y = -20;
          ember.x = 30 + world.rng() * (FIELD.width - 60);
        }
      }
      for (const spike of state.spikes) {
        if (!spike.active) continue;
        spike.y += spike.speed * dt;
        spike.rot += spike.rotSpeed * dt;
        if (spike.y > FIELD.height + 40) {
          spike.y = -30;
          spike.x = 30 + world.rng() * (FIELD.width - 60);
        }
      }
      for (const comet of state.comets) {
        if (!comet.active) continue;
        comet.x += comet.vx * dt;
        if (comet.x < -40) comet.x = FIELD.width + 40;
        if (comet.x > FIELD.width + 40) comet.x = -40;
      }
      return events;
    }

    const skiff = state.skiff;
    if (skiff.invuln > 0) skiff.invuln -= dt;

    // Steering: thrust toward the keys, or toward the pointer target.
    let ax = 0;
    let ay = 0;
    if (steer && steer.tx != null) {
      const dx = steer.tx - skiff.x;
      const dy = steer.ty - skiff.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 6) {
        ax = (dx / d) * SKIFF.accel;
        ay = (dy / d) * SKIFF.accel;
        skiff.angle = Math.atan2(dy, dx);
      }
    } else if (steer) {
      ax = steer.x * SKIFF.accel;
      ay = steer.y * SKIFF.accel;
      if (steer.x !== 0 || steer.y !== 0) skiff.angle = Math.atan2(steer.y, steer.x);
    }
    skiff.vx += ax * dt;
    skiff.vy += ay * dt;
    const drag = Math.exp(-SKIFF.drag * dt);
    skiff.vx *= drag;
    skiff.vy *= drag;
    const speed = Math.sqrt(skiff.vx * skiff.vx + skiff.vy * skiff.vy);
    if (speed > SKIFF.maxSpeed) {
      skiff.vx = (skiff.vx / speed) * SKIFF.maxSpeed;
      skiff.vy = (skiff.vy / speed) * SKIFF.maxSpeed;
    }
    skiff.x = Math.min(FIELD.width - SKIFF.radius, Math.max(SKIFF.radius, skiff.x + skiff.vx * dt));
    skiff.y = Math.min(FIELD.height - SKIFF.radius, Math.max(SKIFF.radius + 40, skiff.y + skiff.vy * dt));
    skiff.thrust = Math.min(1, speed / SKIFF.maxSpeed);

    // Combo decays when the chain goes cold.
    if (state.combo > 1) {
      state.comboTimer += dt;
      if (state.comboTimer > COMBO.decayAfterSec) {
        state.combo = 1;
        state.comboTimer = 0;
      }
    }

    const plan = wavePlan(state.wave);

    // Spawning keeps the field full until the wave's ember quota is out.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.waveEmbersLeft > 0) {
      spawnEmber(state, world.rng);
      state.waveEmbersLeft -= 1;
      if (state.spikes.length < plan.spikes && world.rng() < 0.75) spawnSpike(state, world.rng);
      state.spawnTimer = plan.spawnGap;
    }
    if (plan.comets > 0) {
      state.cometTimer -= dt;
      if (state.cometTimer <= 0 && state.comets.length < plan.comets) {
        spawnComet(state, world.rng);
        state.cometTimer = 1.8 + world.rng() * 1.6;
      }
    }

    // Embers drift down with a sine wobble; collecting one pays value x combo.
    for (const ember of state.embers) {
      if (!ember.active) continue;
      ember.phase += dt * 2;
      ember.y += ember.speed * dt;
      ember.x += Math.sin(ember.phase) * ember.wobble * dt;
      if (ember.y > FIELD.height + 24) { ember.active = false; continue; }
      if (dist(skiff.x, skiff.y, ember.x, ember.y) < SKIFF.radius + EMBER.radius) {
        ember.active = false;
        state.embersCaught += 1;
        const value = Math.round((ember.risky ? EMBER.riskValue : EMBER.value) * state.combo);
        state.score += value;
        state.combo = Math.min(COMBO.max, state.combo + COMBO.step);
        state.comboTimer = 0;
        events |= EVENT_PICKUP;
        if (ember.risky) events |= EVENT_RISKY;
        state.lastPickup = { x: ember.x, y: ember.y, value };
      }
    }

    // Spikes drift and spin; a touch costs a hull and clears the field briefly.
    for (const spike of state.spikes) {
      if (!spike.active) continue;
      spike.y += spike.speed * dt;
      spike.rot += spike.rotSpeed * dt;
      if (spike.y > FIELD.height + 40) { spike.active = false; continue; }
      const d = dist(skiff.x, skiff.y, spike.x, spike.y);
      if (d < SKIFF.radius + SPIKE.radius + COMBO.nearMissRadius
        && d >= SKIFF.radius + SPIKE.radius
        && !state.nearMissed.has(spike)) {
        state.nearMissed.add(spike);
        state.score += COMBO.nearMissBonus;
        state.combo = Math.min(COMBO.max, state.combo + 0.5);
        state.nearFlash = 1;
        events |= EVENT_NEAR_MISS;
        state.lastNearMiss = { x: skiff.x, y: skiff.y - 30 };
      }
      if (d < SKIFF.radius + SPIKE.radius - 2 && skiff.invuln <= 0) {
        spike.active = false;
        state.hull -= 1;
        state.combo = 1;
        state.lastKiller = 'void spike';
        state.hitFlash = 1;
        skiff.invuln = 1.6;
        events |= EVENT_HIT;
        state.lastHit = { x: skiff.x, y: skiff.y };
        if (state.hull <= 0) {
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }

    // Comets cross fast; same cost as a spike.
    for (const comet of state.comets) {
      if (!comet.active) continue;
      comet.x += comet.vx * dt;
      if (comet.x < -40 || comet.x > FIELD.width + 40) { comet.active = false; continue; }
      if (dist(skiff.x, skiff.y, comet.x, comet.y) < SKIFF.radius + COMET.radius - 2 && skiff.invuln <= 0) {
        comet.active = false;
        state.hull -= 1;
        state.combo = 1;
        state.lastKiller = 'comet';
        state.hitFlash = 1;
        skiff.invuln = 1.6;
        events |= EVENT_HIT;
        state.lastHit = { x: skiff.x, y: skiff.y };
        if (state.hull <= 0) {
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }

    // A wave ends when its quota is spawned and nothing collectible is left.
    const embersLeft = state.embers.some((e) => e.active);
    if (state.waveEmbersLeft <= 0 && !embersLeft && !state.over) {
      const bonus = 50 * state.wave;
      state.score += bonus;
      state.lastWaveBonus = { wave: state.wave, bonus };
      events |= EVENT_WAVE;
      startWave(state, world.rng, state.wave + 1);
    }

    return events;
  };

  world.reset(seed);
  return world;
}

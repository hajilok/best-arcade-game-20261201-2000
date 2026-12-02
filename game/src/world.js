// The simulation: skiff, embers, spikes, comets, solar bolts, powerup drops,
// the Void Leviathan boss every fifth wave, combo, lives.
// DOM-free on purpose — node can step it headless for tests and screenshot staging.
// Events are a bitmask the loop reads each step; the world never draws or sounds.
import { FIELD, SKIFF, EMBER, SPIKE, COMET, COMBO, BOLT, BOSS, POWERUP, wavePlan } from './config.js';
import { makeRng, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_RISKY = 2;
export const EVENT_HIT = 4;
export const EVENT_WAVE = 8;
export const EVENT_OVER = 16;
export const EVENT_NEAR_MISS = 32;
export const EVENT_SHOOT = 64;
export const EVENT_EXPLODE = 128;
export const EVENT_POWERUP = 256;
export const EVENT_BOSS_DOWN = 512;
export const EVENT_SHIELD = 1024;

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
      bolts: [],
      powerups: [],
      boss: null,
      bossDownTimer: 0,
      fireTimer: 0,
      shield: false,
      magnetTimer: 0,
      stars: [],
      banner: '',
      bannerTimer: 0,
      lastKiller: '',
      hitFlash: 0,
      nearFlash: 0,
      embersCaught: 0,
      spikesShot: 0,
      bossesDown: 0,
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
  // Every fifth wave the Void Leviathan takes the top of the field instead.
  function startWave(state, rng, wave) {
    const plan = wavePlan(wave);
    state.wave = wave;
    state.waveEmbersLeft = plan.embers;
    state.embers.length = 0;
    state.spikes.length = 0;
    state.comets.length = 0;
    state.bolts.length = 0;
    state.boss = null;
    state.bossDownTimer = 0;
    state.spawnTimer = 0.4;
    state.cometTimer = 2.5;
    state.banner = plan.boss ? 'VOID LEVIATHAN' : `WAVE ${wave}`;
    state.bannerTimer = plan.boss ? 2.2 : 1.6;
    for (let i = 0; i < Math.min(4, plan.embers); i += 1) spawnEmber(state, rng, -rng() * 200);
    for (let i = 0; i < Math.min(3, plan.spikes); i += 1) spawnSpike(state, rng, -rng() * 150);
    if (plan.boss) spawnBoss(state);
  }

  function spawnBoss(state) {
    const maxHp = BOSS.hpBase + BOSS.hpPerWave * state.wave;
    state.boss = {
      x: FIELD.width / 2, y: 182,
      hp: maxHp, maxHp,
      phase: 0, burstTimer: 1.8, flash: 0, active: true,
    };
  }
  // Screenshot staging reaches the boss scene through the same spawn the
  // wave system uses, so the staged frame is the real boss.
  world.spawnBoss = function spawnBossForShot() { spawnBoss(world.state); };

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
    // Armoured spikes from wave 4: bigger, three bolt hits, ringed in render.
    const armoured = state.wave >= 4 && rng() < 0.3;
    state.spikes.push({
      x: 30 + rng() * (FIELD.width - 60),
      y: y == null ? -30 : y,
      vx: 0,
      speed: range(rng, SPIKE.fallMin, SPIKE.fallMax) * plan.fallScale,
      r: armoured ? SPIKE.radius + 5 : SPIKE.radius,
      hp: armoured ? 3 : 1,
      armoured,
      mini: false,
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

  function dropPowerup(state, x, y, kind) {
    state.powerups.push({
      x, y,
      kind: kind || (world.rng() < 0.5 ? 'shield' : 'magnet'),
      phase: world.rng() * Math.PI * 2,
      active: true,
    });
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // One hit landing on the skiff: a shield eats it, otherwise a hull goes.
  // Returns the event bits; the caller ORs them in.
  function hurt(state, killer) {
    const skiff = state.skiff;
    state.lastHit = { x: skiff.x, y: skiff.y };
    state.hitFlash = 1;
    skiff.invuln = 1.6;
    if (state.shield) {
      state.shield = false;
      return EVENT_SHIELD;
    }
    state.hull -= 1;
    state.combo = 1;
    state.lastKiller = killer;
    if (state.hull <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  // Advance the world one fixed step. `steer` is {x, y, fire} in [-1, 1] or a
  // pointer target {tx, ty, fire}; `ambient` runs the starfield without
  // spawning or scoring, for the title screen behind the menu.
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
    if (state.fireTimer > 0) state.fireTimer -= dt;
    if (state.magnetTimer > 0) state.magnetTimer -= dt;
    if (state.bossDownTimer > 0) state.bossDownTimer -= dt;
    if (state.boss && state.boss.flash > 0) state.boss.flash = Math.max(0, state.boss.flash - dt * 6);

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

    // Firing: twin solar bolts from the wing tips, always up-screen — the
    // threats fall from above, so steering stays free while you shoot.
    if (steer && steer.fire && state.fireTimer <= 0 && !state.over) {
      for (const side of [-1, 1]) {
        state.bolts.push({
          x: skiff.x + side * 15,
          y: skiff.y - 18,
          vx: 0,
          vy: -BOLT.speed,
          life: BOLT.life,
          active: true,
        });
      }
      state.fireTimer = BOLT.cooldown;
      events |= EVENT_SHOOT;
    }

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
    // A boss wave stops feeding embers once the Leviathan is down.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.waveEmbersLeft > 0 && state.bossDownTimer <= 0) {
      spawnEmber(state, world.rng);
      state.waveEmbersLeft -= 1;
      if (state.spikes.length < plan.spikes && world.rng() < 0.9) spawnSpike(state, world.rng);
      state.spawnTimer = plan.spawnGap;
    }
    if (plan.comets > 0) {
      state.cometTimer -= dt;
      if (state.cometTimer <= 0 && state.comets.length < plan.comets) {
        spawnComet(state, world.rng);
        state.cometTimer = 1.8 + world.rng() * 1.6;
      }
    }

    // The Leviathan patrols the top and spits radial mini-spike bursts.
    const boss = state.boss;
    if (boss && boss.active) {
      boss.phase += dt;
      boss.x = FIELD.width / 2 + Math.sin(boss.phase * 0.55) * 250;
      boss.y = 182 + Math.sin(boss.phase * 1.3) * 22;
      boss.burstTimer -= dt;
      if (boss.burstTimer <= 0) {
        boss.burstTimer = BOSS.burstEvery;
        for (let i = 0; i < BOSS.burstCount; i += 1) {
          const a = (i / BOSS.burstCount) * Math.PI * 2 + boss.phase;
          state.spikes.push({
            x: boss.x + Math.cos(a) * 60,
            y: boss.y + Math.sin(a) * 40,
            vx: Math.cos(a) * BOSS.burstSpeed,
            speed: Math.sin(a) * BOSS.burstSpeed + 45,
            r: 12, hp: 1, armoured: false, mini: true,
            phase: world.rng() * Math.PI * 2,
            pulse: 1,
            rot: a, rotSpeed: 2.2,
            active: true,
          });
        }
      }
      // Ramming the Leviathan costs the same as any spike.
      const bdx = (skiff.x - boss.x) / (BOSS.radiusX + SKIFF.radius);
      const bdy = (skiff.y - boss.y) / (BOSS.radiusY + SKIFF.radius);
      if (bdx * bdx + bdy * bdy < 1 && skiff.invuln <= 0) {
        events |= hurt(state, 'void leviathan');
      }
    }

    // Bolts fly straight; a bolt that finds a spike or the boss is spent.
    for (const bolt of state.bolts) {
      if (!bolt.active) continue;
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      bolt.life -= dt;
      if (bolt.life <= 0 || bolt.x < -20 || bolt.x > FIELD.width + 20 || bolt.y < -20 || bolt.y > FIELD.height + 20) {
        bolt.active = false;
        continue;
      }
      for (const spike of state.spikes) {
        if (!spike.active) continue;
        if (dist(bolt.x, bolt.y, spike.x, spike.y) < spike.r + BOLT.radius + 4) {
          bolt.active = false;
          spike.hp -= 1;
          if (spike.hp <= 0) {
            spike.active = false;
            state.spikesShot += 1;
            state.score += BOLT.score;
            events |= EVENT_EXPLODE;
            state.lastExplode = { x: spike.x, y: spike.y, value: BOLT.score };
            if (!spike.mini && world.rng() < POWERUP.dropChance) dropPowerup(state, spike.x, spike.y);
          }
          break;
        }
      }
      if (bolt.active && boss && boss.active) {
        const bdx = (bolt.x - boss.x) / BOSS.radiusX;
        const bdy = (bolt.y - boss.y) / BOSS.radiusY;
        if (bdx * bdx + bdy * bdy < 1) {
          bolt.active = false;
          boss.hp -= 1;
          boss.flash = 1;
          if (boss.hp <= 0) {
            boss.active = false;
            state.boss = null;
            state.bossesDown += 1;
            const value = BOSS.score + state.wave * 50;
            state.score += value;
            state.waveEmbersLeft = 0;
            state.bossDownTimer = 2.5;
            events |= EVENT_BOSS_DOWN | EVENT_EXPLODE;
            state.lastExplode = { x: boss.x, y: boss.y, value };
            dropPowerup(state, boss.x - 50, boss.y + 30, 'shield');
            dropPowerup(state, boss.x + 50, boss.y + 30, 'magnet');
          }
        }
      }
    }

    // Powerups drift down; catching one arms the shield or starts the magnet.
    for (const drop of state.powerups) {
      if (!drop.active) continue;
      drop.phase += dt * 3;
      drop.y += POWERUP.fall * dt;
      if (drop.y > FIELD.height + 24) { drop.active = false; continue; }
      if (dist(skiff.x, skiff.y, drop.x, drop.y) < SKIFF.radius + POWERUP.radius + 4) {
        drop.active = false;
        state.score += POWERUP.score;
        if (drop.kind === 'shield') state.shield = true;
        else state.magnetTimer = POWERUP.magnetSec;
        events |= EVENT_POWERUP;
        state.lastPowerup = { x: drop.x, y: drop.y, kind: drop.kind };
      }
    }

    // Embers drift down with a sine wobble; the magnet bends nearby ones in.
    // Collecting one pays value x combo.
    for (const ember of state.embers) {
      if (!ember.active) continue;
      ember.phase += dt * 2;
      ember.y += ember.speed * dt;
      ember.x += Math.sin(ember.phase) * ember.wobble * dt;
      if (state.magnetTimer > 0) {
        const d = dist(skiff.x, skiff.y, ember.x, ember.y);
        if (d < POWERUP.magnetRadius && d > 1) {
          ember.x += ((skiff.x - ember.x) / d) * 280 * dt;
          ember.y += ((skiff.y - ember.y) / d) * 280 * dt;
        }
      }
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

    // Spikes drift and spin; a touch costs a hull (or the shield).
    for (const spike of state.spikes) {
      if (!spike.active) continue;
      spike.x += spike.vx * dt;
      spike.y += spike.speed * dt;
      spike.rot += spike.rotSpeed * dt;
      if (spike.y > FIELD.height + 40 || spike.x < -50 || spike.x > FIELD.width + 50 || spike.y < -70) {
        spike.active = false;
        continue;
      }
      const d = dist(skiff.x, skiff.y, spike.x, spike.y);
      if (!spike.mini
        && d < SKIFF.radius + spike.r + COMBO.nearMissRadius
        && d >= SKIFF.radius + spike.r
        && !state.nearMissed.has(spike)) {
        state.nearMissed.add(spike);
        state.score += COMBO.nearMissBonus;
        state.combo = Math.min(COMBO.max, state.combo + 0.5);
        state.nearFlash = 1;
        events |= EVENT_NEAR_MISS;
        state.lastNearMiss = { x: skiff.x, y: skiff.y - 30 };
      }
      if (d < SKIFF.radius + spike.r - 2 && skiff.invuln <= 0) {
        spike.active = false;
        events |= hurt(state, spike.mini ? 'leviathan spike' : 'void spike');
      }
    }

    // Comets cross fast; same cost as a spike.
    for (const comet of state.comets) {
      if (!comet.active) continue;
      comet.x += comet.vx * dt;
      if (comet.x < -40 || comet.x > FIELD.width + 40) { comet.active = false; continue; }
      if (dist(skiff.x, skiff.y, comet.x, comet.y) < SKIFF.radius + COMET.radius - 2 && skiff.invuln <= 0) {
        comet.active = false;
        events |= hurt(state, 'comet');
      }
    }

    // A wave ends when its quota is spawned, nothing collectible is left,
    // and (on a boss wave) the Leviathan is down and its drops had a chance.
    const embersLeft = state.embers.some((e) => e.active);
    if (state.waveEmbersLeft <= 0 && !embersLeft && !state.boss && state.bossDownTimer <= 0 && !state.over) {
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

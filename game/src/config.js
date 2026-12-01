// Ember Drift — tuning constants. One place for every number the game balances on,
// so the judge's outline and a later defense round can read the game's shape at a glance.
export const FIELD = { width: 960, height: 600 };

export const STEP = 1 / 60;

// The skiff the player pilots.
export const SKIFF = {
  radius: 16,
  accel: 2600,
  maxSpeed: 420,
  drag: 3.2,
  hull: 3,
};

// Ember shards: the score. A shard near a spike pays RISK_VALUE instead of VALUE.
export const EMBER = {
  radius: 11,
  value: 10,
  riskValue: 25,
  riskRadius: 90,
  fallMin: 55,
  fallMax: 95,
  wobble: 26,
};

// Void spikes: the threat. Touching one costs a hull.
export const SPIKE = {
  radius: 17,
  fallMin: 70,
  fallMax: 130,
  pulseMin: 0.6,
  pulseMax: 1.4,
};

// Comets: fast horizontal streaks from wave 3 on. Same cost as a spike.
export const COMET = {
  radius: 13,
  speedMin: 260,
  speedMax: 420,
};

// The combo multiplier: each ember in a chain raises it, it decays without a pickup.
export const COMBO = {
  step: 0.25,
  max: 5,
  decayAfterSec: 4,
  nearMissBonus: 25,
  nearMissRadius: 30,
};

// Waves: how many embers a wave drops, how the field thickens, how fast it all falls.
export function wavePlan(wave) {
  return {
    embers: 10 + wave * 4,
    spikes: Math.min(3 + wave, 12),
    comets: wave >= 3 ? Math.min(wave - 2, 6) : 0,
    fallScale: 1 + (wave - 1) * 0.08,
    spawnGap: Math.max(0.55 - wave * 0.03, 0.28),
  };
}

// Colours: high-contrast ember orange on deep void blue; spikes read as danger purple.
export const PALETTE = {
  bgTop: '#0a0620',
  bgBottom: '#160a2e',
  star: '#cfd6ff',
  ember: '#ffb347',
  emberCore: '#fff3c4',
  spike: '#b14bff',
  spikeCore: '#2a0a44',
  comet: '#7ef0ff',
  skiff: '#ffe9a8',
  skiffTrim: '#ff7a1a',
  hud: '#ffffff',
  hudDim: '#9aa3c7',
  danger: '#ff4d6d',
};

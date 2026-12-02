// All sound is synthesized with WebAudio at run time — no audio files, no network.
// A pickup blip climbs in pitch with the combo; a hit is a low thud; a wave clear
// is a short arpeggio; a quiet drone hums under play. Muted until the first gesture.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    drone: null,
  };

  audio.ensure = function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.35;
      audio.master.connect(audio.ctx.destination);
    } catch {
      audio.ctx = null;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  audio.pickup = function pickup(combo) {
    const base = 520 + Math.min(combo, 5) * 70;
    tone(base, 0.12, 'sine', 0.5, base * 1.6);
    tone(base * 2, 0.08, 'triangle', 0.18);
  };
  audio.risky = function risky() {
    tone(880, 0.1, 'square', 0.16, 1320);
  };
  audio.hit = function hit() {
    tone(160, 0.35, 'sawtooth', 0.55, 45);
    tone(70, 0.3, 'sine', 0.6, 35);
  };
  audio.waveClear = function waveClear() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.18, 'triangle', 0.35), i * 70);
    });
  };
  audio.gameOver = function gameOver() {
    [392, 311, 233, 175].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.3, 'triangle', 0.3), i * 130);
    });
  };
  audio.shoot = function shoot() {
    tone(1180, 0.09, 'square', 0.10, 520);
  };
  audio.explode = function explode() {
    tone(320, 0.22, 'sawtooth', 0.32, 60);
    tone(90, 0.25, 'sine', 0.4, 40);
  };
  audio.powerup = function powerup() {
    [659, 880, 1319].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.14, 'triangle', 0.3), i * 55);
    });
  };
  audio.bossDown = function bossDown() {
    [196, 262, 392, 587, 784].forEach((freq, i) => {
      setTimeout(() => tone(freq, 0.3, 'triangle', 0.38), i * 90);
    });
    tone(65, 0.7, 'sine', 0.55, 32);
  };
  audio.launch = function launch() {
    tone(220, 0.25, 'sawtooth', 0.25, 880);
  };

  audio.startDrone = function startDrone() {
    if (!audio.ctx || audio.drone) return;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 55;
    gain.gain.value = 0.05;
    const lfo = audio.ctx.createOscillator();
    const lfoGain = audio.ctx.createGain();
    lfo.frequency.value = 0.15;
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start();
    lfo.start();
    audio.drone = { osc, lfo };
  };

  return audio;
}

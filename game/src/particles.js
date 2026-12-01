// Particles, floating score text and screen shake — the juice layer.
// Pure data: the world pushes events in, render draws them out, nothing here
// touches the score, lives or waves.
export function createParticles() {
  const particles = {
    list: [],
    texts: [],
    shake: 0,
  };

  particles.burst = function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const vel = speed * (0.3 + Math.random() * 0.7);
      particles.list.push({
        x, y,
        vx: Math.cos(angle) * vel,
        vy: Math.sin(angle) * vel,
        life: 0.5 + Math.random() * 0.4,
        age: 0,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  };

  particles.trail = function trail(x, y, color) {
    particles.list.push({
      x, y,
      vx: (Math.random() - 0.5) * 20,
      vy: 40 + Math.random() * 30,
      life: 0.35, age: 0,
      size: 2 + Math.random() * 2,
      color,
    });
  };

  particles.floatText = function floatText(x, y, text, color, big) {
    particles.texts.push({ x, y, text, color, big: !!big, life: 0.9, age: 0 });
  };

  particles.addShake = function addShake(amount) {
    particles.shake = Math.min(particles.shake + amount, 18);
  };

  particles.step = function step(dt) {
    for (let i = particles.list.length - 1; i >= 0; i -= 1) {
      const p = particles.list[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
      if (p.age >= p.life) particles.list.splice(i, 1);
    }
    for (let i = particles.texts.length - 1; i >= 0; i -= 1) {
      const t = particles.texts[i];
      t.age += dt;
      t.y -= 42 * dt;
      if (t.age >= t.life) particles.texts.splice(i, 1);
    }
    particles.shake = Math.max(0, particles.shake - 40 * dt);
  };

  particles.clear = function clear() {
    particles.list.length = 0;
    particles.texts.length = 0;
    particles.shake = 0;
  };

  return particles;
}

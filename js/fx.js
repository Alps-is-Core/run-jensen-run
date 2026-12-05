// Particle bursts from one fixed pool of sprites, so effects never allocate mid-run.
import * as THREE from 'three';
import { canvasTex } from './builder.js?v=1796445676';

const tex = {
  spark: canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }),
  star: canvasTex(64, 64, (g) => {
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 12 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.fill();
  }),
  square: canvasTex(16, 16, (g) => { g.fillStyle = '#fff'; g.fillRect(2, 4, 12, 8); }),
};

export class Fx {
  constructor(scene, size = 160) {
    this.pool = [];
    for (let i = 0; i < size; i++) {
      const m = new THREE.SpriteMaterial({ map: tex.spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.pool.push({ s, m, life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, size: 1, spin: 0, orbit: null });
    }
    this.i = 0;
  }
  get() { const p = this.pool[this.i]; this.i = (this.i + 1) % this.pool.length; return p; }
  spawn(x, y, z, o) {
    const p = this.get();
    p.s.position.set(x, y, z);
    p.m.map = tex[o.tex ?? 'spark'];
    p.m.blending = o.tex === 'square' ? THREE.NormalBlending : THREE.AdditiveBlending;
    p.m.color.set(o.color ?? '#9cff2e');
    p.m.rotation = Math.random() * 6;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0; p.g = o.g ?? 0;
    p.life = p.max = o.life ?? 0.5; p.size = o.size ?? 0.4; p.spin = o.spin ?? 0; p.orbit = o.orbit ?? null;
    p.s.visible = true;
    p.m.needsUpdate = true;
  }
  burst(x, y, z, n, o = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = (o.speed ?? 4) * (0.4 + Math.random() * 0.8);
      this.spawn(x, y, z, { ...o, vx: Math.cos(a) * sp, vy: (o.up ?? 2) + Math.random() * (o.upVar ?? 3), vz: Math.sin(a) * sp, color: Array.isArray(o.color) ? o.color[k % o.color.length] : o.color });
    }
  }
  // cartoon stars circling a point (a dizzy head)
  dizzy(target, n = 5, life = 2.2) {
    for (let k = 0; k < n; k++) this.spawn(0, 0, 0, { tex: 'star', color: '#ffd84a', life, size: 0.32, orbit: { target, a: (k / n) * Math.PI * 2, r: 0.55, y: 0 } });
  }
  confetti(x, y, z) {
    this.burst(x, y, z, 70, { tex: 'square', color: ['#76b900', '#ffd400', '#ff3fd2', '#19d3ff', '#ffffff', '#ff6a2b'], speed: 6, up: 6, upVar: 5, g: -9, life: 2.4, size: 0.22, spin: 8 });
  }
  update(dt) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      const k = p.life / p.max;
      if (p.orbit) {
        const o = p.orbit; o.a += dt * 5;
        const t = o.target;
        p.s.position.set(t.x + Math.cos(o.a) * o.r, t.y + o.y + Math.sin(o.a * 2) * 0.05, t.z + Math.sin(o.a) * o.r);
      } else {
        p.vy += p.g * dt;
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
        p.vx *= 0.98; p.vz *= 0.98;
      }
      p.m.rotation += p.spin * dt;
      p.m.opacity = Math.min(1, k * 2.5);
      p.s.scale.setScalar(p.size * (p.orbit ? 1 : 0.5 + k * 0.7));
    }
  }
}

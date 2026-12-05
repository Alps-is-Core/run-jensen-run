// Tiny WebAudio synth: every sound is generated, nothing is downloaded.
// Nothing is created until the first tap/key, and `?mute` keeps it silent.
export class Sfx {
  constructor(muted) { this.muted = muted; this.ctx = null; this.musicTimer = null; }

  unlock() {
    if (this.muted || this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
      this.startMusic();
    } catch { this.ctx = null; }
  }
  setMuted(m) {
    this.muted = m;
    if (m) { if (this.ctx) this.master.gain.value = 0; }
    else if (this.ctx) this.master.gain.value = 0.45;
    else this.unlock();
  }
  get on() { return !this.muted && this.ctx; }

  tone(freq, dur, type = 'square', vol = 0.15, slideTo = 0, delay = 0) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.2, freq = 1000) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t);
  }
  coin() { this.tone(1318, 0.06, 'square', 0.07); this.tone(1976, 0.1, 'square', 0.07, 0, 0.05); }
  jump() { this.tone(260, 0.18, 'square', 0.08, 620); }
  slide() { this.noise(0.25, 0.12, 900); }
  turn() { this.tone(520, 0.08, 'triangle', 0.12, 880); }
  lane() { this.tone(380, 0.04, 'triangle', 0.05); }
  hit() { this.tone(140, 0.3, 'sawtooth', 0.22, 45); this.noise(0.22, 0.25, 500); }
  smash() { this.noise(0.3, 0.3, 2500); this.tone(90, 0.25, 'square', 0.15, 40); }
  power() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.12, 'square', 0.08, 0, i * 0.07)); }
  fall() { this.tone(700, 0.9, 'sawtooth', 0.12, 60); }
  caught() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.22, 'square', 0.1, 0, i * 0.16)); }

  gold() { [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.09, 'square', 0.07, 0, i * 0.05)); }
  combo(m) { [523, 659, 784, 1046, 1318].slice(0, m + 1).forEach((f, i) => this.tone(f * 1.5, 0.07, 'square', 0.06, 0, i * 0.04)); }
  chip(rarity) {
    const n = { common: 2, rare: 3, epic: 5, legendary: 8 }[rarity] ?? 2;
    for (let i = 0; i < n; i++) this.tone(660 * 2 ** (i / 4), 0.1, 'triangle', 0.1, 0, i * 0.06);
    if (rarity === 'legendary') this.tone(1760, 0.8, 'sine', 0.1, 2640, n * 0.06);
  }
  bonk() { this.tone(900, 0.12, 'square', 0.2, 120); this.tone(200, 0.35, 'sine', 0.3, 60, 0.02); this.noise(0.12, 0.2, 3000); [1200, 1500, 1200, 1500].forEach((f, i) => this.tone(f, 0.06, 'sine', 0.05, 0, 0.3 + i * 0.08)); }
  whistle() { this.tone(2600, 0.5, 'sine', 0.12, 2900); this.tone(2650, 0.5, 'sine', 0.08, 2950, 0.01); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, i === 5 ? 0.5 : 0.14, 'square', 0.08, 0, i * 0.13)); }
  star(i) { this.tone(880 * 2 ** (i * 4 / 12), 0.25, 'triangle', 0.14); }
  tick() { this.tone(1400, 0.03, 'square', 0.05); }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const bass = [55, 55, 65.4, 55, 73.4, 55, 65.4, 49];
    const arp = [440, 523, 659, 523, 587, 698, 880, 698];
    let step = 0, next = this.ctx.currentTime + 0.1;
    const spb = 0.14;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.paused) { next = this.ctx ? this.ctx.currentTime + 0.1 : 0; return; }
      while (next < this.ctx.currentTime + 0.25) {
        const d = next - this.ctx.currentTime;
        if (step % 2 === 0) this.tone(bass[(step >> 2) % 8], 0.22, 'sawtooth', 0.05, 0, d);
        if (step % 4 === 2) this.tone(arp[(step >> 1) % 8], 0.08, 'square', 0.022, 0, d);
        if (step % 4 === 0) this.tone(120, 0.08, 'sine', 0.12, 50, d);
        step++; next += spb;
      }
    }, 60);
  }
}

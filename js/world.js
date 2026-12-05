// Endless data-center track: straight segments that end in a left, right or
// T junction. Each segment is built once into a few merged meshes.
import * as THREE from 'three';
import { Builder, MAT, canvasTex } from './builder.js';

export const W = 7, HALF = 3.5, LANE = 2.1;
const GREEN = '#76b900';
// heading index: 0 north (-Z), 1 east (+X), 3 west (-X). We never head south,
// so the track can never loop back over itself.
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const THETA = [0, -Math.PI / 2, Math.PI, Math.PI / 2];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------- shared textures and meshes ----------
const floorTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#15191d'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b2026'; g.fillRect(14, 14, w - 28, h - 28);
  g.strokeStyle = '#262d34'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = '#2f5a12';
  for (const [x, y] of [[14, 14], [w - 22, 14], [14, h - 22], [w - 22, h - 22]]) g.fillRect(x, y, 8, 8);
  g.strokeStyle = '#20262c'; g.lineWidth = 2;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(40, 40 + i * 44); g.lineTo(w - 40, 40 + i * 44); g.stroke(); }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
const floorMat = new THREE.MeshLambertMaterial({ map: floorTex });

const bannerCache = new Map();
function bannerMat(text) {
  if (!bannerCache.has(text)) {
    const tex = canvasTex(512, 96, (g, w, h) => {
      g.fillStyle = '#ffd400'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#111';
      g.save(); g.beginPath(); g.rect(0, 0, 54, h); g.rect(w - 54, 0, 54, h); g.clip();
      for (let x = -h; x < w; x += 28) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 14, h); g.lineTo(x + 14 + h, 0); g.lineTo(x + h, 0); g.fill(); }
      g.restore();
      let fs = 54;
      do { g.font = `900 ${fs}px system-ui, -apple-system, Segoe UI, sans-serif`; fs -= 2; } while (g.measureText(text).width > w - 130);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 3);
    });
    bannerCache.set(text, new THREE.MeshBasicMaterial({ map: tex }));
  }
  return bannerCache.get(text);
}
const BANNERS = ['EXPORT BAN', 'SOLD OUT', 'RED TAPE', 'ANTITRUST', 'OUT OF STOCK', 'NEW REGULATION', 'TARIFFS'];

const arrowCache = new Map();
function arrowMat(turn) {
  if (!arrowCache.has(turn)) {
    const tex = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.shadowColor = '#9cff2e'; g.shadowBlur = 24;
      g.fillStyle = '#9cff2e';
      const chev = (cx, dir) => {
        for (let k = 0; k < 2; k++) {
          const x = cx + dir * k * 38;
          g.beginPath();
          g.moveTo(x + dir * 30, 128 - 62); g.lineTo(x - dir * 34, 128); g.lineTo(x + dir * 30, 128 + 62);
          g.lineTo(x + dir * 52, 128 + 62); g.lineTo(x - dir * 12, 128); g.lineTo(x + dir * 52, 128 - 62);
          g.closePath(); g.fill();
        }
      };
      if (turn === 'L') chev(96, 1);
      else if (turn === 'R') chev(160, -1);
      else { chev(70, 1); chev(186, -1); }
    });
    arrowCache.set(turn, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  }
  return arrowCache.get(turn);
}
const PLANE = new THREE.PlaneGeometry(1, 1);

// GPU collectible: one instanced mesh per segment
const gpuGeo = (() => {
  const b = new Builder();
  b.box(1.0, 0.38, 0.2, 0, 0, 0, '#1b1c1e');
  b.box(1.02, 0.06, 0.22, 0, 0.19, 0, '#c2c8ce');
  b.box(1.02, 0.06, 0.22, 0, -0.19, 0, '#c2c8ce');
  b.box(1.02, 0.07, 0.23, 0, 0.13, 0, GREEN);
  for (const z of [-0.11, 0.11]) for (const x of [-0.26, 0.26]) {
    b.cyl(0.15, 0.03, x, -0.02, z, '#2f3236', Math.PI / 2, 0, 0);
    b.cyl(0.05, 0.035, x, -0.02, z, '#8a9096', Math.PI / 2, 0, 0);
  }
  b.box(0.22, 0.12, 0.24, 0.5, -0.06, 0, '#c9a227');
  return b.geometry();
})();
const gpuMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0b1a00' });

const POWER = {
  jacket: { emoji: '🧥', ring: '#76b900' },
  rocket: { emoji: '🚀', ring: '#ff9a2e' },
  deal: { emoji: '🤝', ring: '#ffd400' },
  magnet: { emoji: '🧲', ring: '#ff4d6d' },
  chip: { emoji: '🎁', ring: '#b36bff' },
};
const powerMats = {};
for (const [k, v] of Object.entries(POWER)) {
  const tex = canvasTex(128, 128, (g) => {
    g.fillStyle = 'rgba(8,10,12,0.85)'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill();
    g.lineWidth = 9; g.strokeStyle = v.ring; g.shadowColor = v.ring; g.shadowBlur = 14; g.stroke();
    g.shadowBlur = 0; g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v.emoji, 64, 70);
  });
  powerMats[k] = new THREE.SpriteMaterial({ map: tex, depthWrite: false });
}

// ---------- world ----------
export class World {
  constructor(scene) {
    this.scene = scene;
    this.segments = new Set();
    this.lastPowerD = 0; this.lastChipD = 0;
    this.theme = { accent: '#76b900', rack: '#1d2127', led: '#3fa9ff', dim: '#20380f' };
    this.bias = 0; this.goldChance = 0.02; this.powerGap = 320;
    this._c = new THREE.Color();
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  setTheme(th) { Object.assign(this.theme, th); }

  reset() {
    for (const s of [...this.segments]) this.dispose(s);
    this.lastPowerD = 0; this.lastChipD = 120 + Math.random() * 200;
    const first = this.make(0, 0, 0, 0, true);
    this.ensureChildren(first);
    return first;
  }

  make(dir, sx, sz, D0, first = false) {
    const [dx, dz] = DIRS[dir];
    const seg = {
      dir, theta: THETA[dir], d: { x: dx, z: dz }, r: { x: -dz, z: dx }, S: { x: sx, z: sz },
      L: first ? 95 : Math.round(rand(55, 92)), D0, first,
      turn: dir === 0 ? pick(['L', 'R', 'T']) : dir === 1 ? 'L' : 'R',
      obs: [], gaps: [], items: [], powers: [], banners: [], children: null, side: null, geos: [],
    };
    this.fill(seg);
    this.build(seg);
    this.segments.add(seg);
    return seg;
  }

  ensureChildren(seg) {
    if (seg.children) return;
    const ex = seg.S.x + seg.d.x * seg.L, ez = seg.S.z + seg.d.z * seg.L;
    const sides = seg.turn === 'T' ? ['L', 'R'] : [seg.turn];
    seg.children = sides.map((side) => {
      const c = this.make((seg.dir + (side === 'R' ? 1 : 3)) % 4, ex, ez, seg.D0 + seg.L);
      c.side = side;
      return c;
    });
  }

  // world position of a local (s, x) point on a segment
  point(seg, s, x, out) {
    out.x = seg.S.x + seg.d.x * s + seg.r.x * x;
    out.z = seg.S.z + seg.d.z * s + seg.r.z * x;
    return out;
  }

  // ---------- content ----------
  fill(seg) {
    const L = seg.L;
    let s = seg.first ? 42 : 17;
    const end = L - HALF - 13;
    while (s < end) {
      const D = seg.D0 + s;
      const diff = Math.min(1, (D + this.bias) / 2600);
      const lane = pick([-1, 0, 1]);
      if (D - this.lastChipD > 380 && Math.random() < 0.35) {
        this.lastChipD = D + Math.random() * 250;
        seg.powers.push({ s, x: lane * LANE, kind: 'chip', taken: false });
        this.coinLine(seg, s - 9, 0.9, lane, 4, 2.2);
        s += 14;
        continue;
      }
      if (D - this.lastPowerD > this.powerGap && Math.random() < 0.4) {
        this.lastPowerD = D;
        seg.powers.push({ s, x: lane * LANE, kind: pick(['jacket', 'rocket', 'deal', 'magnet']), taken: false });
        this.coinLine(seg, s - 9, 0.9, lane, 4, 2.2);
        s += 14;
        continue;
      }
      const r = Math.random();
      if (r < 0.2) {                       // jump barrier
        seg.obs.push({ type: 'low', s0: s, s1: s + 0.6 });
        this.coinArc(seg, s + 0.3, lane);
      } else if (r < 0.38) {               // slide under banner
        seg.obs.push({ type: 'high', s0: s, s1: s + 0.5, text: pick(BANNERS) });
        this.coinLine(seg, s - 4, 0.55, lane, 5, 2);
      } else if (r < 0.58) {               // one lane blocked
        const bl = pick([-1, 0, 1]);
        seg.obs.push({ type: 'block', s0: s, s1: s + 0.9, lanes: [bl] });
        this.coinLine(seg, s - 6, 0.9, pick([-1, 0, 1].filter((l) => l !== bl)), 6, 2);
      } else if (r < 0.74) {               // two lanes blocked
        const free = lane;
        seg.obs.push({ type: 'block', s0: s, s1: s + 0.9, lanes: [-1, 0, 1].filter((l) => l !== free) });
        this.coinLine(seg, s - 6, 0.9, free, 6, 2);
      } else if (r < 0.88 && D + this.bias > 160) {    // gap in the floor
        const len = 3.4 + diff * 1.3;
        seg.gaps.push([s, s + len]);
        seg.obs.push({ type: 'gap', s0: s, s1: s + len });
        this.coinArc(seg, s + len / 2, lane);
        s += len;
      } else if (diff > 0.25 && r < 0.95) { // block then barrier combo
        const bl = pick([-1, 0, 1]);
        seg.obs.push({ type: 'block', s0: s, s1: s + 0.9, lanes: [bl] });
        seg.obs.push({ type: 'low', s0: s + 10, s1: s + 10.6 });
        this.coinArc(seg, s + 10.3, pick([-1, 0, 1].filter((l) => l !== bl)));
        s += 10;
      } else {
        this.coinLine(seg, s - 4, 0.9, lane, 8, 2);
      }
      s += 21 - diff * 8 + Math.random() * 4;
    }
    seg.obs.sort((a, b) => a.s0 - b.s0);
  }
  coinLine(seg, s, y, lane, n, step) {
    for (let i = 0; i < n; i++) seg.items.push({ s: s + i * step, x: lane * LANE, y, taken: false, gold: Math.random() < this.goldChance });
  }
  coinArc(seg, mid, lane) {
    for (let i = -3; i <= 3; i++) {
      const k = i / 3;
      seg.items.push({ s: mid + i * 1.6, x: lane * LANE, y: 0.9 + 1.35 * (1 - k * k), taken: false, gold: Math.random() < this.goldChance });
    }
  }

  // ---------- meshes ----------
  build(seg) {
    const GREEN = this.theme.accent, RACK = this.theme.rack;
    const b = new Builder(), g = new Builder();
    const L = seg.L, a0 = seg.first ? -18 : HALF, a1 = L + HALF;
    const hasL = seg.turn !== 'R', hasR = seg.turn !== 'L';

    // floor pieces between gaps
    const pieces = [];
    let a = a0;
    for (const [g0, g1] of seg.gaps) { pieces.push([a, g0]); a = g1; }
    pieces.push([a, a1]);
    const fp = [], fn = [], fu = [];
    for (const [p0, p1] of pieces) {
      const len = p1 - p0, mid = -(p0 + p1) / 2;
      b.box(W, 0.9, len, 0, -0.451, mid, '#0e1114');
      const q = [[-HALF, -p0], [HALF, -p0], [HALF, -p1], [-HALF, -p0], [HALF, -p1], [-HALF, -p1]];
      for (const [x, z] of q) { fp.push(x, 0, z); fn.push(0, 1, 0); fu.push(x / 3.5, -z / 3.5); }
      const eL = hasL ? Math.min(p1, L - HALF) : p1, eR = hasR ? Math.min(p1, L - HALF) : p1;
      if (eL > p0) g.box(0.14, 0.05, eL - p0, -HALF + 0.07, 0.025, -(p0 + eL) / 2, GREEN);
      if (eR > p0) g.box(0.14, 0.05, eR - p0, HALF - 0.07, 0.025, -(p0 + eR) / 2, GREEN);
      g.box(0.05, 0.012, len, -LANE / 2, 0.006, mid, this.theme.dim);
      g.box(0.05, 0.012, len, LANE / 2, 0.006, mid, this.theme.dim);
    }
    g.box(W, 0.05, 0.14, 0, 0.025, -(L + HALF - 0.07), GREEN);
    for (const [g0, g1] of seg.gaps) {
      g.box(W, 0.07, 0.14, 0, 0.035, -(g0 + 0.07), '#ff5a1f');
      g.box(W, 0.07, 0.14, 0, 0.035, -(g1 - 0.07), '#ff5a1f');
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    fg.computeBoundingSphere();

    // server racks along the walls
    const wallEnd = L - HALF - 0.6;
    for (let s = a0 + 0.7; s < wallEnd; s += 1.25) {
      this.rack(b, g, -(HALF + 0.75), s, -1);
      this.rack(b, g, HALF + 0.75, s, 1);
    }
    // corner walls
    for (let x = -HALF - 0.9; x <= HALF + 0.95; x += 1.25) this.rackFar(b, g, x, L + HALF + 0.75);
    if (!hasR) for (let s = L - HALF - 0.1; s < L + HALF + 0.2; s += 1.25) this.rack(b, g, HALF + 0.75, s, 1);
    if (!hasL) for (let s = L - HALF - 0.1; s < L + HALF + 0.2; s += 1.25) this.rack(b, g, -(HALF + 0.75), s, -1);
    // arches
    for (let s = a0 + 9; s < L - HALF - 2; s += 18) {
      b.box(0.7, 5.4, 0.7, -(HALF + 0.6), 2.7, -s, '#262b33');
      b.box(0.7, 5.4, 0.7, HALF + 0.6, 2.7, -s, '#262b33');
      b.box(W + 2.1, 0.6, 0.8, 0, 5.4, -s, '#262b33');
      g.box(W + 1.2, 0.07, 0.32, 0, 5.08, -s, GREEN);
      g.box(0.08, 4.6, 0.08, -(HALF + 0.23), 2.6, -s, GREEN);
      g.box(0.08, 4.6, 0.08, HALF + 0.23, 2.6, -s, GREEN);
    }

    // obstacles
    for (const o of seg.obs) {
      if (o.type === 'low') {
        const z = -(o.s0 + 0.3), n = 10, w = (W - 0.5) / n;
        b.box(W - 0.5, 0.72, 0.6, 0, 0.36, z, '#30353d');
        for (let i = 0; i < n; i++) b.box(w, 0.16, 0.02, -(W - 0.5) / 2 + w * (i + 0.5), 0.58, -o.s0 + 0.011, i % 2 ? '#111' : '#f5c400');
        for (const x of [-2.4, 0, 2.4]) g.box(0.14, 0.08, 0.14, x, 0.76, z, '#ff3b3b');
      } else if (o.type === 'high') {
        const z = -(o.s0 + 0.25);
        b.box(0.4, 2.7, 0.4, -(HALF - 0.25), 1.35, z, '#2a2f37');
        b.box(0.4, 2.7, 0.4, HALF - 0.25, 1.35, z, '#2a2f37');
        b.box(W, 0.9, 0.5, 0, 1.7, z, '#2a2f37');
        g.box(W - 0.8, 0.05, 0.52, 0, 1.25, z, '#ff3b3b');
        seg.banners.push({ text: o.text, s: o.s0 });
      } else if (o.type === 'block') {
        for (const l of o.lanes) {
          const x = l * LANE, z = -(o.s0 + 0.45);
          b.box(1.75, 2.3, 0.9, x, 1.15, z, '#2b2f36');
          b.box(1.77, 0.08, 0.92, x, 2.3, z, '#3a4049');
          for (let k = 0; k < 5; k++) g.box(1.4, 0.05, 0.02, x, 0.45 + k * 0.36, -o.s0 + 0.011, k % 2 ? '#ff8a1f' : '#ff3b3b');
          g.box(0.3, 0.12, 0.3, x, 2.4, z, '#ff2a2a');
        }
      }
    }

    const group = new THREE.Group();
    group.position.set(seg.S.x, 0, seg.S.z);
    group.rotation.y = seg.theta;
    const solid = b.geometry(), glow = g.geometry();
    seg.geos.push(solid, glow, fg);
    group.add(new THREE.Mesh(fg, floorMat), new THREE.Mesh(solid, MAT.solid), new THREE.Mesh(glow, MAT.glow));

    for (const bn of seg.banners) {
      const m = new THREE.Mesh(PLANE, bannerMat(bn.text));
      m.scale.set(W - 1.1, 0.72, 1);
      m.position.set(0, 1.7, -bn.s + 0.012);
      group.add(m);
    }
    const sign = new THREE.Mesh(PLANE, arrowMat(seg.turn));
    sign.scale.set(3.2, 3.2, 1);
    sign.position.set(0, 2.2, -(L + HALF + 0.12));
    const floorArrow = new THREE.Mesh(PLANE, arrowMat(seg.turn));
    floorArrow.scale.set(3.6, 3.6, 1);
    floorArrow.rotation.x = -Math.PI / 2;
    floorArrow.position.set(0, 0.02, -(L - HALF - 7));
    group.add(sign, floorArrow);

    if (seg.items.length) {
      const inst = new THREE.InstancedMesh(gpuGeo, gpuMat, seg.items.length);
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.frustumCulled = false;
      seg.items.forEach((it, i) => inst.setColorAt(i, it.gold ? this._c.setRGB(3.2, 2.3, 0.35) : this._c.setRGB(1, 1, 1)));
      inst.instanceColor.needsUpdate = true;
      group.add(inst);
      seg.inst = inst;
    }
    for (const p of seg.powers) {
      const sp = new THREE.Sprite(powerMats[p.kind]);
      sp.scale.setScalar(p.kind === 'chip' ? 1.7 : 1.4);
      sp.position.set(p.x, 1.2, -p.s);
      group.add(sp);
      p.sprite = sp;
    }
    seg.group = group;
    this.scene.add(group);
  }

  rack(b, g, x, s, side) {
    const GREEN = this.theme.accent, RACK = this.theme.rack;
    const h = 2.4 + Math.random() * 0.9;
    b.box(1.0, h, 1.15, x, h / 2, -s, RACK);
    b.box(1.02, 0.06, 1.17, x, h, -s, '#2b3038');
    const face = x - side * 0.505;
    for (let k = 0; k < 4; k++) {
      if (Math.random() < 0.7) g.box(0.02, 0.045, 0.14, face, 0.45 + k * 0.5 + Math.random() * 0.1, -s + (Math.random() - 0.5) * 0.6,
        pick([GREEN, GREEN, this.theme.led, '#ffffff']));
    }
    if (Math.random() < 0.3) g.box(0.02, h - 0.4, 0.03, face, h / 2, -s - 0.5, this.theme.dim);
  }
  rackFar(b, g, x, s) {
    const GREEN = this.theme.accent, RACK = this.theme.rack;
    const h = 2.6 + Math.random() * 0.8;
    b.box(1.15, h, 1.0, x, h / 2, -s, RACK);
    for (let k = 0; k < 4; k++) if (Math.random() < 0.7) g.box(0.14, 0.045, 0.02, x + (Math.random() - 0.5) * 0.6, 0.45 + k * 0.5, -s + 0.505, pick([GREEN, this.theme.led, '#ffffff']));
  }

  takeItem(seg, i) {
    seg.items[i].taken = true;
    if (seg.inst) { seg.inst.setMatrixAt(i, this.zero); seg.inst.instanceMatrix.needsUpdate = true; }
  }
  takePower(p) { p.taken = true; p.sprite.visible = false; }

  // spin GPUs, bob power-ups
  tick(t, segs) {
    const { _m, _q, _e, _p, _s } = this;
    _s.set(1, 1, 1);
    for (const seg of segs) {
      if (!seg || !seg.inst) continue;
      const items = seg.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.taken) continue;
        _e.set(0, t * 2.6 + i * 0.5, 0);
        _q.setFromEuler(_e);
        _s.setScalar(it.gold ? 1.35 : 1);
        _m.compose(_p.set(it.x, it.y + Math.sin(t * 4 + i) * 0.08, -it.s), _q, _s);
        seg.inst.setMatrixAt(i, _m);
      }
      seg.inst.instanceMatrix.needsUpdate = true;
      for (const p of seg.powers) if (!p.taken) p.sprite.position.y = 1.2 + Math.sin(t * 3) * 0.15;
    }
  }

  dispose(seg) {
    if (!this.segments.has(seg)) return;
    this.segments.delete(seg);
    this.scene.remove(seg.group);
    for (const g of seg.geos) g.dispose();
    if (seg.inst) seg.inst.dispose();
  }
}

import * as THREE from 'three';
import { World, HALF, LANE } from './world.js';
import { makeCast } from './cast.js';
import { Sfx } from './audio.js';

const qs = new URLSearchParams(location.search);
let BOT = qs.has('bot');
const sfx = new Sfx(qs.has('mute') || localStorage.getItem('rjr-mute') === '1');

// ---------- renderer ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#06090c');
scene.fog = new THREE.Fog('#06090c', 30, 108);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 140);
scene.add(new THREE.HemisphereLight('#bcd0e0', '#20242a', 1.9));
const sun = new THREE.DirectionalLight('#ffffff', 1.5);
sun.position.set(3, 10, 4);
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 78 : 62;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const world = new World(scene);
const cast = await makeCast(scene);
const { jensen, trump, elon, liz } = cast;

// ---------- game state ----------
const GRAV = 30, JUMP_V = 10.2, MAX_SPEED = 28;
const G = {
  state: 'menu', seg: null, prev: null, s: 0, x: 0, lane: 0, y: 0, vy: 0, grounded: true, slideT: 0,
  D: 0, speed: 13, gpus: 0, stumbleT: 0, slowT: 0, introT: 0, bossGap: 30, shake: 0,
  pw: { jacket: 0, rocket: 0, deal: 0, magnet: 0 }, dieT: 0, reason: '', falling: false,
  hist: [], t: 0, banterT: 9, ph: 0, yawCam: 0,
};
const tmp = { x: 0, z: 0 };
const camPos = new THREE.Vector3(0, 3, 8), camLook = new THREE.Vector3();
const jPos = new THREE.Vector3();

function newGame(showMenu) {
  G.seg = world.reset(); G.prev = null;
  Object.assign(G, { s: 0, x: 0, lane: 0, y: 0, vy: 0, grounded: true, slideT: 0, D: 0, speed: 13, gpus: 0,
    stumbleT: 0, slowT: 0, introT: 0, bossGap: 30, shake: 0, dieT: 0, reason: '', falling: false, banterT: 10, yawCam: 0 });
  for (const k in G.pw) G.pw[k] = 0;
  G.hist.length = 0;
  for (let d = -40; d <= 0; d += 0.5) G.hist.push({ D: d, cx: 0, cz: -d, rx: 1, rz: 0, x: 0, y: 0, yaw: 0 });
  jPos.set(0, 0, 0);
  G.state = showMenu ? 'menu' : 'play';
}

function startRun() {
  sfx.unlock();
  newGame(false);
  G.introT = 3; G.bossGap = 4.6;
  ui.menu.hidden = true; ui.over.hidden = true; ui.hud.hidden = false;
  say('jensen', 'The more you buy, the more you save!');
  setTimeout(() => G.state === 'play' && say('liz', 'Come back here, Jensen! I have a plan for that!'), 1700);
}

// ---------- lines ----------
const WHO = {
  jensen: ['Jensen', '#76b900'], trump: ['Trump', '#ff5252'], elon: ['Elon', '#8fd3ff'], liz: ['Liz', '#5b8cff'],
};
const BANTER = {
  trump: ['Tremendous GPUs. The best GPUs, everybody says so.', 'Nobody runs like Jensen. Nobody!', 'Big, beautiful chips. Beautiful!',
    'We are winning so much on GPUs.', 'Liz? Low energy. Very low energy. Keep running!'],
  elon: ['This run is extremely hardcore.', 'Ship it. We can iterate later.', 'Need more GPUs. Like 100,000 more.',
    'Running is just walking at scale.', 'Liz is not a fan of rockets, apparently.'],
};
const LIZ = ['I have a plan for that!', 'Break up Big Chip!', 'Those GPUs belong to the people!', 'Stop right there, Jensen!',
  'I am drafting a strongly worded letter!'];
const POWER_LINE = {
  jacket: ['jensen', 'Leather jacket: activated.'], rocket: ['elon', 'Hop on, we are going to orbit!'],
  deal: ['trump', 'Great deal. Double GPUs. Very fair!'], magnet: ['jensen', 'CUDA cores, assemble!'],
};
const pick = (a) => a[(Math.random() * a.length) | 0];
let sayTimer = 0;
function say(who, text, dur = 2.8) {
  const [name, color] = WHO[who];
  ui.toastName.textContent = name; ui.toastName.style.color = color;
  ui.toastText.textContent = text;
  ui.toast.classList.add('show');
  sayTimer = dur;
}

// ---------- actions ----------
function inTurnZone() { return G.s >= G.seg.L - HALF - 6 && G.s <= G.seg.L + HALF; }
function childFor(side) { return G.seg.children?.find((c) => c.side === side); }

function steer(side) {
  if (G.state !== 'play') return;
  const c = inTurnZone() && childFor(side);
  if (c) { doTurn(c); return; }
  const nl = Math.max(-1, Math.min(1, G.lane + (side === 'L' ? -1 : 1)));
  if (nl !== G.lane) { G.lane = nl; sfx.lane(); }
}
function doTurn(child) {
  const seg = G.seg;
  world.point(seg, G.s, G.x, tmp);
  const px = tmp.x - child.S.x, pz = tmp.z - child.S.z;
  G.s = Math.max(0, px * child.d.x + pz * child.d.z);
  G.x = Math.max(-LANE, Math.min(LANE, px * child.r.x + pz * child.r.z));
  G.lane = Math.round(G.x / LANE);
  for (const c of seg.children) if (c !== child) world.dispose(c);
  if (G.prev) world.dispose(G.prev);
  G.prev = seg; G.seg = child;
  world.ensureChildren(child);
  sfx.turn();
}
function jump() {
  if (G.state !== 'play' || G.pw.rocket > 0) return;
  if (G.grounded) { G.vy = JUMP_V; G.grounded = false; G.slideT = 0; sfx.jump(); }
}
function slide() {
  if (G.state !== 'play' || G.pw.rocket > 0) return;
  if (!G.grounded) G.vy = Math.min(G.vy, -16);
  if (G.slideT <= 0) sfx.slide();
  G.slideT = 0.75;
}

function stumble() {
  if (G.stumbleT > 0) { caught(); return; }
  G.stumbleT = 7; G.slowT = 1.2; G.shake = 0.45; G.introT = 0;
  sfx.hit();
  say('liz', pick(LIZ));
}
function caught() {
  G.state = 'dying'; G.reason = 'caught'; G.dieT = 1.5; G.falling = false;
  sfx.caught();
  say('liz', 'Gotcha! I have a plan for that.');
}
function fall(reason) {
  G.state = 'dying'; G.reason = reason; G.dieT = 1.3; G.falling = true;
  if (G.vy > 0) G.vy = 0;
  sfx.fall();
}

function collect(i) {
  world.takeItem(G.seg, i);
  const before = G.gpus;
  G.gpus += G.pw.deal > 0 ? 2 : 1;
  sfx.coin();
  if (Math.floor(G.gpus / 100) > Math.floor(before / 100)) say('jensen', `${Math.floor(G.gpus / 100) * 100} GPUs! The more you buy, the more you save!`);
}
function power(p) {
  world.takePower(p);
  G.pw[p.kind] = { jacket: 8, rocket: 5, deal: 10, magnet: 10 }[p.kind];
  sfx.power();
  say(...POWER_LINE[p.kind]);
}

// ---------- bot (?bot) ----------
function bot() {
  const seg = G.seg, v = G.speed;
  if (G.pw.rocket > 0) return;
  if (G.s >= seg.L - 1.2 && seg.children) { doTurn(pick(seg.children)); return; }
  for (const o of seg.obs) {
    const dd = o.s0 - G.s;
    if (dd < -1.2 || dd > v * 0.8) continue;
    if (o.type === 'low' && dd > 0 && dd < v * 0.3 && G.grounded) jump();
    if (o.type === 'gap' && dd > 0 && dd < v * 0.1 + 0.6 && G.grounded) jump();
    if (o.type === 'high' && dd > 0 && dd < v * 0.2 + 0.5 && G.slideT <= 0) slide();
    if (o.type === 'block' && o.lanes.includes(G.lane)) {
      const free = [-1, 0, 1].filter((l) => !o.lanes.includes(l)).sort((a, b) => Math.abs(a - G.lane) - Math.abs(b - G.lane));
      G.lane = free[0];
    }
  }
}

// ---------- update ----------
function updatePlay(dt) {
  const p = G.pw;
  for (const k in p) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  if (G.slowT > 0) G.slowT -= dt;
  if (G.slideT > 0) G.slideT -= dt;

  const target = Math.min(MAX_SPEED, 13 + G.D / 110) * (G.slowT > 0 ? 0.72 : 1) * (p.rocket > 0 ? 1.2 : 1);
  G.speed += (target - G.speed) * Math.min(1, dt * 3);
  const ds = G.speed * dt;
  G.s += ds; G.D += ds; G.ph += ds * 0.85;

  if (BOT) bot();
  G.x += (G.lane * LANE - G.x) * Math.min(1, dt * 16);

  const seg = G.seg;
  const overGap = seg.gaps.some(([a, b]) => G.s > a + 0.25 && G.s < b - 0.25);
  if (p.rocket > 0) {
    G.y += (4.3 - G.y) * Math.min(1, dt * 3); G.vy = 0; G.grounded = false; G.slideT = 0;
    if (p.rocket < 0.05 && overGap) p.rocket = 0.3;
    if (G.s >= seg.L - 0.5 && seg.children) { doTurn(pick(seg.children)); return; }
  } else {
    G.vy -= GRAV * dt; G.y += G.vy * dt;
    if (G.y <= 0) {
      if (overGap) { fall('void'); return; }
      G.y = 0; G.vy = 0; G.grounded = true;
    }
  }
  if (G.s > seg.L + HALF - 0.25) { fall('turn'); return; }

  for (const o of seg.obs) {
    if (o.hit || o.type === 'gap' || G.s + 0.35 < o.s0 || G.s - 0.35 > o.s1) continue;
    let hit = false;
    if (o.type === 'low') hit = G.y < 0.72;
    else if (o.type === 'high') hit = G.slideT <= 0 && G.y < 2.6;
    else if (o.type === 'block') hit = G.y < 2.35 && o.lanes.some((l) => Math.abs(G.x - l * LANE) < 1.15);
    if (hit) {
      o.hit = true;
      if (p.jacket > 0 || p.rocket > 0) { sfx.smash(); G.shake = 0.2; }
      else { stumble(); if (G.state !== 'play') return; }
    }
  }
  const mag = p.magnet > 0 || p.rocket > 0;
  const items = seg.items;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.taken) continue;
    const d = it.s - G.s;
    if (d < -1 || d > 7) continue;
    if (mag ? d < 6.5 : (Math.abs(d) < 0.9 && Math.abs(it.x - G.x) < 0.95 && Math.abs(it.y - G.y - 0.9) < 1.2)) collect(i);
  }
  for (const pw of seg.powers) {
    if (!pw.taken && Math.abs(pw.s - G.s) < 1 && Math.abs(pw.x - G.x) < 1.1 && G.y < 2.5) power(pw);
  }

  // Liz: close at the start and after a stumble, far away otherwise
  let gapT = 40;
  if (G.introT > 0) { G.introT -= dt; gapT = 4.6 + (3 - G.introT) * 6; }
  if (G.stumbleT > 0) { G.stumbleT -= dt; gapT = 4.4 + (1 - G.stumbleT / 7) * 10; }
  G.bossGap += (gapT - G.bossGap) * Math.min(1, dt * (gapT < G.bossGap ? 6 : 1.2));

  if (G.prev && G.s > 30) { world.dispose(G.prev); G.prev = null; }

  G.banterT -= dt;
  if (G.banterT <= 0) { G.banterT = 13 + Math.random() * 9; const w = Math.random() < 0.5 ? 'trump' : 'elon'; say(w, pick(BANTER[w])); }
}

function updateDying(dt) {
  G.dieT -= dt;
  if (G.falling) { G.vy -= GRAV * dt; G.y += G.vy * dt; G.s += G.speed * 0.4 * dt; }
  else G.bossGap += (1.3 - G.bossGap) * Math.min(1, dt * 7);
  if (G.dieT <= 0) gameOver();
}

function pushHistory() {
  const seg = G.seg;
  world.point(seg, G.s, 0, tmp);
  G.hist.push({ D: G.D, cx: tmp.x, cz: tmp.z, rx: seg.r.x, rz: seg.r.z, x: G.x, y: G.y, yaw: seg.theta });
  while (G.hist.length > 2 && G.hist[1].D < G.D - 60) G.hist.shift();
}
function sample(D) {
  const h = G.hist;
  let lo = 0, hi = h.length - 1;
  if (D <= h[0].D) return h[0];
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (h[m].D <= D) lo = m; else hi = m - 1; }
  return h[lo];
}

const lerpK = (rate, dt) => 1 - Math.exp(-rate * dt);
function angLerp(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }

function place(ch, delay, off, dt, mode) {
  const e = sample(G.D - delay);
  const lx = Math.max(-2.9, Math.min(2.9, e.x + off));
  const tx = e.cx + e.rx * lx, tz = e.cz + e.rz * lx;
  const r = ch.root;
  const k = lerpK(14, dt);
  r.position.x += (tx - r.position.x) * k;
  r.position.z += (tz - r.position.z) * k;
  r.position.y = e.y;
  r.rotation.y = angLerp(r.rotation.y, e.yaw, lerpK(10, dt));
  ch.pose(mode ?? (e.y > 0.25 ? 'jump' : 'run'), G.ph - delay * 0.85, G.t);
}

function updateCast(dt) {
  const t = G.t;
  if (G.state === 'menu') {
    jensen.root.position.set(0, 0, 0); jensen.root.rotation.y = 0;
    trump.root.position.set(-1.6, 0, 0.3); trump.root.rotation.y = 0.15;
    elon.root.position.set(1.6, 0, 0.3); elon.root.rotation.y = -0.15;
    liz.root.position.set(0, 0, 9); liz.root.visible = false;
    jensen.pose('cross', 0, t); trump.pose('idle', 0, t + 1); elon.pose('idle', 0, t + 2); liz.pose('boss', 0, t);
    jensen.setFx(null);
    return;
  }
  // Jensen
  world.point(G.seg, G.s, G.x, tmp);
  jPos.x += (tmp.x - jPos.x) * lerpK(25, dt);
  jPos.z += (tmp.z - jPos.z) * lerpK(25, dt);
  jPos.y = G.y;
  jensen.root.position.copy(jPos);
  jensen.root.rotation.y = angLerp(jensen.root.rotation.y, G.seg.theta, lerpK(14, dt));
  let mode = 'run';
  if (G.state === 'dying') mode = G.falling ? 'fall' : 'caught';
  else if (G.pw.rocket > 0) mode = 'ride';
  else if (G.slideT > 0 && G.grounded) mode = 'slide';
  else if (!G.grounded) mode = 'jump';
  jensen.pose(mode, G.ph, t);
  jensen.setFx(G.pw.rocket > 0 ? 'rocket' : G.pw.jacket > 0 ? 'jacket' : null, t);

  place(trump, 0.9, -1.5, dt);
  place(elon, 0.9, 1.5, dt);
  liz.root.visible = G.bossGap < 24;
  if (liz.root.visible) place(liz, G.bossGap, 0, dt, 'gavel');
}

function updateCamera(dt) {
  let pos, look;
  if (G.state === 'menu') {
    pos = new THREE.Vector3(Math.sin(G.t * 0.3) * 1.6, 2.6, 6.2);
    look = new THREE.Vector3(0, 1.4, -6);
  } else {
    G.yawCam = angLerp(G.yawCam, G.seg.theta, lerpK(G.state === 'dying' ? 2 : 6, dt));
    const fx = -Math.sin(G.yawCam), fz = -Math.cos(G.yawCam);
    const y = Math.max(-1, jPos.y);
    pos = new THREE.Vector3(jPos.x - fx * 6.6, 3.7 + y * 0.45, jPos.z - fz * 6.6);
    look = new THREE.Vector3(jPos.x + fx * 7, 1.1 + y * 0.55, jPos.z + fz * 7);
  }
  const k = lerpK(G.state === 'menu' ? 3 : 9, dt);
  camPos.lerp(pos, k); camLook.lerp(look, k);
  camera.position.copy(camPos);
  if (G.shake > 0) {
    G.shake -= dt;
    camera.position.x += (Math.random() - 0.5) * G.shake;
    camera.position.y += (Math.random() - 0.5) * G.shake;
  }
  camera.lookAt(camLook);
}

function update(dt) {
  G.t += dt;
  if (G.state === 'play') { updatePlay(dt); pushHistory(); }
  else if (G.state === 'dying') { updateDying(dt); pushHistory(); }
  if (sayTimer > 0 && (sayTimer -= dt) <= 0) ui.toast.classList.remove('show');
  world.tick(G.t, [G.seg, G.prev, ...(G.seg?.children ?? [])]);
  updateCast(dt);
  updateCamera(dt);
}

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const ui = {
  hud: $('hud'), score: $('score'), gpus: $('gpus'), dist: $('dist'), powers: $('powers'), warn: $('warn'),
  menu: $('menu'), over: $('over'), toast: $('toast'), toastName: $('toastName'), toastText: $('toastText'),
  pause: $('pauseMenu'), best: $('best'), mute: $('mute'),
};
const score = () => Math.floor(G.D) + G.gpus * 10;
let lastHud = '';
function hud() {
  if (G.state !== 'play' && G.state !== 'dying') return;
  const pw = Object.entries(G.pw).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${Math.ceil(v)}`).join(',');
  const key = `${score()}|${G.gpus}|${Math.floor(G.D)}|${pw}|${G.bossGap < 10}`;
  if (key === lastHud) return;
  lastHud = key;
  ui.score.textContent = score().toLocaleString();
  ui.gpus.textContent = G.gpus;
  ui.dist.textContent = `${Math.floor(G.D)} m`;
  const icon = { jacket: '🧥', rocket: '🚀', deal: '🤝 2x', magnet: '🧲' };
  ui.powers.innerHTML = Object.entries(G.pw).filter(([, v]) => v > 0)
    .map(([k, v]) => `<span class="chip">${icon[k]} ${Math.ceil(v)}s</span>`).join('');
  ui.warn.classList.toggle('show', G.bossGap < 10 && G.state === 'play');
}

function gameOver() {
  G.state = 'over';
  const s = score();
  const best = Math.max(s, +(localStorage.getItem('rjr-best') || 0));
  localStorage.setItem('rjr-best', best);
  const why = {
    caught: ['Liz caught you!', '“I have a plan for that.”'],
    void: ['You fell into the void.', 'Should have jumped.'],
    turn: ['You missed the turn.', 'Even Jensen can’t run through server racks.'],
  }[G.reason];
  $('overTitle').textContent = why[0];
  $('overSub').textContent = why[1];
  $('overScore').textContent = s.toLocaleString();
  $('overGpus').textContent = G.gpus;
  $('overDist').textContent = `${Math.floor(G.D)} m`;
  $('overBest').textContent = best.toLocaleString();
  ui.over.hidden = false; ui.hud.hidden = true;
  ui.toast.classList.remove('show');
}

function setPaused(p) {
  if (p && G.state === 'play') { G.state = 'paused'; ui.pause.hidden = false; sfx.paused = true; }
  else if (!p && G.state === 'paused') { G.state = 'play'; ui.pause.hidden = true; sfx.paused = false; last = performance.now(); }
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  if (G.state === 'menu' || G.state === 'over') { if (k === 'enter' || k === ' ') startRun(); return; }
  if (k === 'p' || k === 'escape') { setPaused(G.state === 'play'); return; }
  if (k === 'm') { toggleMute(); return; }
  if (k === 'arrowleft' || k === 'a') steer('L');
  else if (k === 'arrowright' || k === 'd') steer('R');
  else if (k === 'arrowup' || k === 'w' || k === ' ') jump();
  else if (k === 'arrowdown' || k === 's') slide();
});
let touch = null;
canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; touch = { x: t.clientX, y: t.clientY, done: false }; }, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touch || touch.done) return;
  const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.hypot(dx, dy) < 28) return;
  touch.done = true;
  if (Math.abs(dx) > Math.abs(dy)) steer(dx < 0 ? 'L' : 'R'); else if (dy < 0) jump(); else slide();
}, { passive: true });
canvas.addEventListener('touchend', () => { touch = null; }, { passive: true });

function toggleMute() {
  sfx.setMuted(!sfx.muted);
  localStorage.setItem('rjr-mute', sfx.muted ? '1' : '0');
  ui.mute.textContent = sfx.muted ? '🔇' : '🔊';
}
ui.mute.textContent = sfx.muted ? '🔇' : '🔊';
ui.mute.addEventListener('click', toggleMute);
$('play').addEventListener('click', startRun);
$('again').addEventListener('click', startRun);
$('resume').addEventListener('click', () => setPaused(false));
$('pauseBtn').addEventListener('click', () => setPaused(true));
$('share').addEventListener('click', async () => {
  const url = location.origin + location.pathname;
  const text = `I ran ${Math.floor(G.D)} m and grabbed ${G.gpus} GPUs in Run Jensen Run. Liz got me. 🏃‍♂️💚`;
  try {
    if (navigator.share) await navigator.share({ title: 'Run Jensen Run', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('share').textContent = 'Copied!'; }
  } catch { /* cancelled */ }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
ui.best.textContent = (+(localStorage.getItem('rjr-best') || 0)).toLocaleString();

// ---------- loop ----------
newGame(true);
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.state !== 'paused') {
    while (dt > 0) { const step = Math.min(dt, 1 / 60); update(step); dt -= step; }
  }
  hud();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// test hooks: __sim(seconds) runs the game in simulated time, __bot(true) turns on autopilot
window.__game = G;
window.__sim = (sec) => { for (let i = 0; i < sec * 60; i++) { if (G.state === 'paused') break; update(1 / 60); } hud(); renderer.render(scene, camera); return { state: G.state, D: Math.floor(G.D), gpus: G.gpus, reason: G.reason }; };
window.__bot = (on = true) => { BOT = on; };
window.__start = startRun;
document.body.classList.add('ready');

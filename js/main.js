import * as THREE from 'three';
import { World, HALF, LANE } from './world.js';
import { makeCast } from './cast.js';
import { Sfx } from './audio.js';
import { Fx } from './fx.js';
import * as Meta from './meta.js';

const qs = new URLSearchParams(location.search);
let BOT = qs.has('bot');
const sfx = new Sfx(qs.has('mute') || localStorage.getItem('rjr-mute') === '1');
const save = Meta.load();
const $ = (id) => document.getElementById(id);
const vib = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
const QUALITY = [1.75, 1.35, 1, 0.8];
let qi = 0;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#06090c');
scene.fog = new THREE.Fog('#06090c', 30, 108);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 140);
scene.add(new THREE.HemisphereLight('#bcd0e0', '#20242a', 1.9));
const sun = new THREE.DirectionalLight('#ffffff', 1.5);
sun.position.set(3, 10, 4);
scene.add(sun);
let portrait = false;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  portrait = w / h < 0.8;
  camera.fov = portrait ? 76 : w / h < 1.2 ? 68 : 62;
  camera.updateProjectionMatrix();
}
const setQuality = (i) => { qi = i; renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY[i])); resize(); };
window.addEventListener('resize', resize);
setQuality(0);

const world = new World(scene);
const fx = new Fx(scene);
const cast = await makeCast(scene, (p) => { $('loadBar').style.width = `${Math.round(p * 100)}%`; });
const { jensen, trump, elon, ace, liz, boss } = cast;
const allies = [trump, elon, ace];

// ---------- state ----------
const GRAV = 30, JUMP_V = 10.2;
const G = {
  state: 'menu', level: Meta.LEVELS[0], seg: null, prev: null, s: 0, x: 0, lane: 0, y: 0, vy: 0, grounded: true, slideT: 0,
  D: 0, speed: 13, gpus: 0, points: 0, combo: 0, comboT: 0, mult: 1, stumbleT: 0, slowT: 0, introT: 0, bossGap: 40, shake: 0,
  pw: { jacket: 0, rocket: 0, deal: 0, magnet: 0 }, revives: 0, pending: null, cut: null, stumbleAnim: 0, reviveT: 0,
  hist: [], t: 0, banterT: 9, ph: 0, yawCam: 0, catcher: 'liz', stats: null, cleanFrom: 0, missionShown: new Set(),
};
const tmp = { x: 0, z: 0 };
const camPos = new THREE.Vector3(0, 3, 8), camLook = new THREE.Vector3(), jPos = new THREE.Vector3();
const headPos = new THREE.Vector3();

function newStats() { return { gpus_run: 0, dist_run: 0, jumps: 0, slides: 0, powers: 0, golds: 0, chips: 0, combo: 1, clean: 0, turns: 0, stumbles: 0 }; }

function applyLevel(level) {
  G.level = level;
  world.setTheme(level.theme);
  world.bias = level.bias;
  world.goldChance = 0.02 + 0.008 * save.up.luck;
  scene.background.set(level.fog);
  scene.fog.color.set(level.fog);
  document.documentElement.style.setProperty('--accent', level.theme.accent);
}

function newGame(showMenu) {
  G.seg = world.reset(); G.prev = null;
  Object.assign(G, { s: 0, x: 0, lane: 0, y: 0, vy: 0, grounded: true, slideT: 0, D: 0, speed: G.level.base, gpus: 0, points: 0,
    combo: 0, comboT: 0, mult: 1, stumbleT: 0, slowT: 0, introT: 0, bossGap: 40, shake: 0, revives: 0, pending: null, cut: null,
    stumbleAnim: 0, banterT: 10, yawCam: 0, cleanFrom: 0, stats: newStats(), missionShown: new Set() });
  for (const k in G.pw) G.pw[k] = 0;
  G.hist.length = 0;
  for (let d = -40; d <= 0; d += 0.5) G.hist.push({ D: d, cx: 0, cz: -d, rx: 1, rz: 0, x: 0, y: 0, yaw: 0 });
  jPos.set(0, 0, 0);
  G.state = showMenu ? 'menu' : 'play';
}

function startRun(levelN) {
  sfx.unlock();
  applyLevel(levelN ? Meta.LEVELS[levelN - 1] : Meta.ENDLESS);
  newGame(false);
  G.introT = 3; G.bossGap = 5;
  G.catcher = G.level.chasers[0];
  hideOverlays();
  ui.hud.hidden = false;
  ui.levelBar.hidden = !levelN;
  ui.levelName.textContent = levelN ? `Level ${levelN} · ${G.level.name}` : 'Endless';
  banner(levelN ? `LEVEL ${levelN}` : 'ENDLESS', levelN ? G.level.name : 'How far can you go?');
  say('jensen', 'The more you buy, the more you save!');
  setTimeout(() => G.state === 'play' && chaserLine(), 1800);
}

// ---------- lines ----------
const WHO = {
  jensen: ['Jensen', '#76b900'], trump: ['Trump', '#ff5252'], elon: ['Elon', '#8fd3ff'], ace: ['Ace', '#ffffff'],
  liz: ['Liz', '#5b8cff'], boss: ['The Boss', '#c38bff'],
};
const BANTER = {
  trump: ['Tremendous GPUs. The best GPUs, everybody says so.', 'Nobody runs like Jensen. Nobody!', 'Big, beautiful chips. Beautiful!',
    'We are winning so much on GPUs.', 'Liz? Low energy. Very low energy. Keep running!'],
  elon: ['This run is extremely hardcore.', 'Ship it. We can iterate later.', 'Need more GPUs. Like 100,000 more.',
    'Running is just walking at scale.', 'Next level: Mars.'],
  ace: ['Right behind you, Jensen!', 'Gold GPU ahead, grab it!', 'Keep that combo going!', 'We got this. Lean into the turns!',
    'Those mystery chips are calling.'],
};
const CHASE = {
  liz: ['I have a plan for that!', 'Break up Big Chip!', 'Those GPUs belong to the people!', 'Stop right there, Jensen!',
    'I am drafting a strongly worded letter!'],
  boss: ["Time's up, Jensen!", 'Pick up the pace!', 'Lap time: terrible!', 'I am counting every second!', 'Ten more laps!'],
};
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
  ui.toastImg.src = `assets/fronts/${who}.webp`;
  ui.toast.classList.add('show');
  sayTimer = dur;
}
function chaserLine() { const w = G.catcher; say(w, pick(CHASE[w])); }

function pop(text, color = '#fff', big = false) {
  const el = document.createElement('div');
  el.className = 'pop' + (big ? ' big' : '');
  el.textContent = text;
  el.style.color = color;
  ui.pops.appendChild(el);
  while (ui.pops.children.length > 4) ui.pops.firstChild.remove();
  setTimeout(() => el.remove(), big ? 1400 : 1000);
}
function banner(title, sub) {
  ui.banner.querySelector('b').textContent = title;
  ui.banner.querySelector('span').textContent = sub;
  ui.banner.classList.remove('show'); void ui.banner.offsetWidth; ui.banner.classList.add('show');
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
  G.stats.turns++;
  sfx.turn();
}
function jump() {
  if (G.state !== 'play' || G.pw.rocket > 0) return;
  if (G.grounded) { G.vy = JUMP_V; G.grounded = false; G.slideT = 0; G.stats.jumps++; sfx.jump(); }
}
function slide() {
  if (G.state !== 'play' || G.pw.rocket > 0) return;
  if (!G.grounded) G.vy = Math.min(G.vy, -16);
  if (G.slideT <= 0) { sfx.slide(); G.stats.slides++; }
  G.slideT = 0.75;
}

function stumble() {
  G.stats.stumbles++;
  G.stats.clean = Math.max(G.stats.clean, G.D - G.cleanFrom);
  G.cleanFrom = G.D;
  G.combo = 0; G.mult = 1;
  if (G.stumbleT > 0) { die('caught'); return; }
  G.stumbleT = 7; G.slowT = 1.2; G.shake = 0.45; G.introT = 0; G.stumbleAnim = 0.4;
  sfx.hit(); vib(60);
  fx.burst(jPos.x, 2.2, jPos.z, 6, { tex: 'star', color: '#ffd84a', speed: 2, up: 2, life: 0.7, size: 0.35, g: -6 });
  chaserLine();
}

function addGpus(n, gold, wx, wy, wz) {
  const amount = n * (G.pw.deal > 0 ? 2 : 1);
  G.gpus += amount;
  G.combo++; G.comboT = 1.5;
  const m = G.combo >= 100 ? 5 : G.combo >= 50 ? 4 : G.combo >= 25 ? 3 : G.combo >= 10 ? 2 : 1;
  if (m > G.mult) { pop(`x${m} COMBO!`, '#ffd400', true); sfx.combo(m); vib(20); }
  G.mult = m;
  G.stats.combo = Math.max(G.stats.combo, m);
  G.points += 10 * amount * m;
  if (gold) {
    G.stats.golds++;
    pop(`+${amount} GOLD`, '#ffd400');
    sfx.gold();
    fx.burst(wx, wy, wz, 14, { color: '#ffd400', speed: 3, up: 1, upVar: 2, life: 0.6, size: 0.45, g: -4 });
  } else {
    sfx.coin();
    fx.burst(wx, wy, wz, 4, { color: G.level.theme.accent, speed: 2, up: 1, upVar: 1.5, life: 0.35, size: 0.35 });
  }
  const before = G.gpus - amount;
  if (Math.floor(G.gpus / 250) > Math.floor(before / 250)) say('jensen', `${Math.floor(G.gpus / 250) * 250} GPUs! The more you buy, the more you save!`);
}

function power(p, wx, wz) {
  world.takePower(p);
  G.stats.powers++;
  if (p.kind === 'chip') { openChip(wx, wz); return; }
  givePower(p.kind);
}
function givePower(kind) {
  G.pw[kind] = Meta.duration(save, kind);
  sfx.power(); vib(25);
  say(...POWER_LINE[kind]);
}
function openChip(wx, wz) {
  const r = Meta.rollChip(save);
  G.stats.chips++;
  const R = Meta.RARITY[r.rarity];
  G.gpus += r.gpus;
  G.points += r.gpus * 10;
  pop(`${R.label}! +${r.gpus} GPUs`, R.color, true);
  sfx.chip(r.rarity); vib(r.rarity === 'legendary' ? [40, 40, 80] : 30);
  fx.burst(wx, 1.5, wz, r.rarity === 'legendary' ? 60 : 25, { color: [R.color, '#ffffff'], speed: 5, up: 3, upVar: 4, life: 1, size: 0.5, g: -6 });
  if (r.power) givePower(r.power);
  if (r.rarity === 'legendary') say('ace', 'LEGENDARY chip! Jackpot!');
  else if (r.rarity === 'epic') say('trump', 'Epic deal. Maybe the best deal ever.');
}

// ---------- death, revive, cutscenes ----------
const reviveCost = () => 250 * 2 ** G.revives;
function die(reason) {
  if (G.state !== 'play') return;
  vib([80, 40, 80]);
  if (G.revives < 2 && save.bank >= reviveCost() && !BOT) {
    G.state = 'revive'; G.pending = reason; G.reviveT = 5;
    ui.reviveCost.textContent = reviveCost().toLocaleString();
    ui.reviveBank.textContent = save.bank.toLocaleString();
    ui.revive.hidden = false;
    return;
  }
  startCut(reason);
}
function revive() {
  if (G.state !== 'revive') return;
  save.bank -= reviveCost(); Meta.persist(save);
  G.revives++;
  ui.revive.hidden = true;
  const r = G.pending;
  if (r === 'caught') { G.stumbleT = 0; G.bossGap = 40; }
  else if (r === 'void') { const gp = G.seg.gaps.find(([a, b]) => G.s > a - 1 && G.s < b + 1); if (gp) G.s = gp[1] + 0.5; }
  else if (r === 'turn') { doTurn(G.seg.children[0]); G.s = Math.max(G.s, 2); }
  G.y = 0; G.vy = 0; G.grounded = true;
  G.pw.jacket = Math.max(G.pw.jacket, 3);
  G.state = 'play';
  say('jensen', 'Second chance. Jacket on.');
  sfx.power();
}
function declineRevive() { if (G.state !== 'revive') return; ui.revive.hidden = true; G.state = 'play'; startCut(G.pending); }

function startCut(type) {
  G.state = 'cut';
  G.cut = { type, t: 0, step: 0 };
  ui.toast.classList.remove('show');
  if (type === 'caught') sfx.caught();
  else if (type === 'win') sfx.fanfare();
  else { sfx.fall(); if (G.vy > 0) G.vy = 0; }
}

function updateCut(dt) {
  const c = G.cut;
  c.t += dt;
  const th = G.seg.theta, fx_ = -Math.sin(th), fz_ = -Math.cos(th), rx = G.seg.r.x, rz = G.seg.r.z;
  const at = (ch, side, back, y = 0) => { ch.root.visible = true; ch.root.position.set(jPos.x + rx * side - fx_ * back, y, jPos.z + rz * side - fz_ * back); };
  if (c.type === 'caught') {
    const ch = cast[G.catcher];
    at(ch, 0.45, c.t > 0.55 ? 1.0 : 1.0 + (0.55 - c.t) * 6);
    at(trump, -1.9, 0.6); at(elon, 1.9, 0.6); at(ace, -2.9, 1.6);
    liz.root.visible = G.catcher === 'liz'; boss.root.visible = G.catcher === 'boss';
    const hit = 1.45;
    if (c.t < 0.55) { jensen.pose('stumble', 0, G.t); ch.pose('gavel', G.t * 12, G.t); }
    else if (c.t < hit) { jensen.pose('idle', 0, G.t); ch.pose(G.catcher === 'liz' ? 'windup' : 'idle', 0, G.t); }
    else { jensen.pose('dizzy', 0, G.t); ch.pose(G.catcher === 'liz' ? (c.t < 2 ? 'bonk' : 'laugh') : 'gotcha', 0, G.t); }
    if (c.step === 0 && c.t >= hit) {
      c.step = 1; G.shake = 0.7; vib([60, 30, 120]);
      pop(G.catcher === 'liz' ? 'BONK!' : 'TWEEEET!', '#ffd84a', true);
      if (G.catcher === 'liz') sfx.bonk(); else sfx.whistle();
      headPos.set(jPos.x, 1.45, jPos.z);
      fx.burst(jPos.x, 1.6, jPos.z, 16, { tex: 'star', color: '#ffd84a', speed: 4, up: 3, life: 0.8, size: 0.35, g: -8 });
      fx.dizzy(headPos, 5, 2.4);
      say(G.catcher, G.catcher === 'liz' ? 'Gotcha! I have a plan for that.' : 'Gotcha! Laps until sunrise!');
    }
    allies.forEach((a, i) => a.pose(c.t < hit ? 'idle' : a === elon ? 'facepalm' : 'shock', 0, G.t + i));
    jensen.root.position.copy(jPos);
    if (c.t > 3.4) gameOver();
  } else if (c.type === 'win') {
    at(trump, -1.6, 0.5); at(elon, 1.6, 0.5); at(ace, -2.9, 1.2);
    liz.root.visible = false; boss.root.visible = false;
    [jensen, trump, elon, ace].forEach((ch, i) => ch.pose(c.t < 0.5 ? 'run' : 'cheer', G.ph, G.t + i * 0.3));
    if (c.step === 0 && c.t > 0.5) { c.step = 1; fx.confetti(jPos.x, 3, jPos.z); vib(50); pop('LEVEL COMPLETE!', '#9cff2e', true); }
    if (c.step === 1 && c.t > 1.6) { c.step = 2; fx.confetti(jPos.x - fx_ * 2, 3.5, jPos.z - fz_ * 2); }
    jensen.root.position.copy(jPos);
    if (c.t > 3.2) levelWon();
  } else {
    // fell into a gap, or crashed into the wall at a missed turn
    if (c.type === 'void') { G.vy -= GRAV * dt; G.y += G.vy * dt; G.s += G.speed * 0.35 * dt; jensen.pose('fall', 0, G.t); }
    else {
      if (c.step === 0) { c.step = 1; G.shake = 0.6; headPos.set(jPos.x, 1.45, jPos.z); fx.dizzy(headPos, 5, 1.8); sfx.bonk(); pop('THUD!', '#ff6a2b', true); }
      jensen.pose('dizzy', 0, G.t);
    }
    world.point(G.seg, G.s, G.x, tmp);
    jPos.set(tmp.x, G.y, tmp.z);
    jensen.root.position.copy(jPos);
    allies.forEach((a) => a.pose('run', 0, G.t));
    if (c.t > 1.9) gameOver();
  }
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

// ---------- play update ----------
let missionCheck = 0;
function updatePlay(dt) {
  const p = G.pw;
  for (const k in p) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  if (G.slowT > 0) G.slowT -= dt;
  if (G.slideT > 0) G.slideT -= dt;
  if (G.stumbleAnim > 0) G.stumbleAnim -= dt;
  if (G.comboT > 0 && (G.comboT -= dt) <= 0) { G.combo = 0; G.mult = 1; }

  const L = G.level;
  const target = Math.min(L.max, L.base + G.D / 110) * (G.slowT > 0 ? 0.72 : 1) * (p.rocket > 0 ? 1.2 : 1);
  G.speed += (target - G.speed) * Math.min(1, dt * 3);
  const ds = G.speed * dt;
  G.s += ds; G.D += ds; G.ph += ds * 0.85;
  G.stats.dist_run = G.D;

  if (G.D >= L.goal) { startCut('win'); return; }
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
      if (overGap) { die('void'); return; }
      G.y = 0; G.vy = 0; G.grounded = true;
    }
  }
  if (G.s > seg.L + HALF - 0.25) { G.s = seg.L + HALF - 0.6; die('turn'); return; }

  for (const o of seg.obs) {
    if (o.hit || o.type === 'gap' || G.s + 0.35 < o.s0 || G.s - 0.35 > o.s1) continue;
    let hit = false;
    if (o.type === 'low') hit = G.y < 0.72;
    else if (o.type === 'high') hit = G.slideT <= 0 && G.y < 2.6;
    else if (o.type === 'block') hit = G.y < 2.35 && o.lanes.some((l) => Math.abs(G.x - l * LANE) < 1.15);
    if (hit) {
      o.hit = true;
      if (p.jacket > 0 || p.rocket > 0) {
        sfx.smash(); G.shake = 0.25; pop('SMASH!', '#9cff2e');
        fx.burst(jPos.x, 1, jPos.z, 18, { tex: 'square', color: ['#555', '#888', '#ff3b3b'], speed: 5, up: 3, g: -14, life: 0.8, size: 0.25 });
      } else { stumble(); if (G.state !== 'play') return; }
    }
  }
  const mag = p.magnet > 0 || p.rocket > 0;
  const items = seg.items;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.taken) continue;
    const d = it.s - G.s;
    if (d < -1 || d > 7) continue;
    if (mag ? d < 6.5 : (Math.abs(d) < 0.9 && Math.abs(it.x - G.x) < 0.95 && Math.abs(it.y - G.y - 0.9) < 1.2)) {
      world.takeItem(seg, i);
      world.point(seg, it.s, it.x, tmp);
      addGpus(it.gold ? 25 : 1, it.gold, tmp.x, it.y, tmp.z);
    }
  }
  for (const pw of seg.powers) {
    if (!pw.taken && Math.abs(pw.s - G.s) < 1.1 && Math.abs(pw.x - G.x) < 1.2 && G.y < 2.5) { world.point(seg, pw.s, pw.x, tmp); power(pw, tmp.x, tmp.z); }
  }

  // chasers: close at the start and after a stumble, far away otherwise
  let gapT = 40;
  if (G.introT > 0) { G.introT -= dt; gapT = 4.6 + (3 - G.introT) * 6; }
  if (G.stumbleT > 0) { G.stumbleT -= dt; gapT = 4.4 + (1 - G.stumbleT / 7) * 10; }
  G.bossGap += (gapT - G.bossGap) * Math.min(1, dt * (gapT < G.bossGap ? 6 : 1.2));
  if (G.stumbleT <= 0 && G.level.chasers.length > 1) G.catcher = G.D % 600 < 300 ? 'liz' : 'boss';

  if (G.prev && G.s > 30) { world.dispose(G.prev); G.prev = null; }

  G.stats.gpus_run = G.gpus;
  G.stats.clean = Math.max(G.stats.clean, G.D - G.cleanFrom);
  if ((missionCheck -= dt) <= 0) {
    missionCheck = 0.5;
    for (const m of Meta.wouldComplete(save, G.stats, G.missionShown)) {
      G.missionShown.add(m);
      pop(`✓ ${Meta.missionText(m)}  +${m.reward}`, '#9cff2e', true);
      sfx.chip('rare');
    }
  }
  G.banterT -= dt;
  if (G.banterT <= 0) { G.banterT = 12 + Math.random() * 9; const w = pick(['trump', 'elon', 'ace']); say(w, pick(BANTER[w])); }
}

function pushHistory() {
  const seg = G.seg;
  world.point(seg, G.s, 0, tmp);
  G.hist.push({ D: G.D, cx: tmp.x, cz: tmp.z, rx: seg.r.x, rz: seg.r.z, x: G.x, y: G.y, yaw: seg.theta });
  while (G.hist.length > 2 && G.hist[1].D < G.D - 60) G.hist.shift();
}
function sample(D) {
  const h = G.hist;
  if (D <= h[0].D) return h[0];
  let lo = 0, hi = h.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (h[m].D <= D) lo = m; else hi = m - 1; }
  return h[lo];
}
const lerpK = (rate, dt) => 1 - Math.exp(-rate * dt);
function angLerp(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }

function place(ch, delay, off, dt, mode) {
  const e = sample(G.D - delay);
  const lx = Math.max(-2.9, Math.min(2.9, e.x + off));
  const r = ch.root, k = lerpK(14, dt);
  r.position.x += (e.cx + e.rx * lx - r.position.x) * k;
  r.position.z += (e.cz + e.rz * lx - r.position.z) * k;
  r.position.y = e.y;
  ch.pose(mode ?? (e.y > 0.25 ? 'jump' : 'run'), G.ph - delay * 0.85, G.t);
}

let aceOff = 2.4;
function updateCast(dt) {
  const t = G.t;
  if (G.state === 'menu') {
    jensen.root.position.set(0, 0, 0);
    trump.root.position.set(-1.6, 0, 0.3); elon.root.position.set(1.6, 0, 0.3); ace.root.position.set(-2.8, 0, 1.4);
    liz.root.visible = boss.root.visible = false;
    for (const ch of [jensen, trump, elon, ace]) { ch.root.visible = true; ch.pose('run', t * 9 + ch.root.position.x, t); }
    jensen.setFx(null);
    return;
  }
  if (G.state === 'cut' || G.state === 'won' || G.state === 'over') return;
  world.point(G.seg, G.s, G.x, tmp);
  jPos.x += (tmp.x - jPos.x) * lerpK(25, dt);
  jPos.z += (tmp.z - jPos.z) * lerpK(25, dt);
  jPos.y = G.y;
  jensen.root.position.copy(jPos);
  let mode = 'run';
  if (G.pw.rocket > 0) mode = 'ride';
  else if (G.stumbleAnim > 0) mode = 'stumble';
  else if (G.slideT > 0 && G.grounded) mode = 'slide';
  else if (!G.grounded) mode = 'jump';
  jensen.pose(mode, G.ph, t);
  jensen.setFx(G.pw.rocket > 0 ? 'rocket' : G.pw.jacket > 0 ? 'jacket' : null, t);

  place(trump, 0.9, -1.5, dt);
  place(elon, 0.9, 1.5, dt);
  aceOff += ((G.x > 0.5 ? -2.4 : 2.4) - aceOff) * lerpK(3, dt);
  place(ace, 2.0, aceOff, dt);
  const show = G.bossGap < 24;
  const both = G.level.chasers.length > 1;
  for (const [ch, name, off] of [[liz, 'liz', both ? -0.9 : 0], [boss, 'boss', both ? 0.9 : 0]]) {
    ch.root.visible = show && G.level.chasers.includes(name);
    if (ch.root.visible) place(ch, G.bossGap + (name === G.catcher ? 0 : 1.2), off, dt, 'gavel');
  }
}

function updateCamera(dt) {
  let pos, look, rate = 9;
  const back = portrait ? 7.4 : 6.6, up = portrait ? 4.3 : 3.7;
  const cutFront = G.cut && (G.cut.type === 'caught' || G.cut.type === 'win') && ['cut', 'over', 'won'].includes(G.state) && G.cut.t > 0.15;
  if (G.state === 'menu') {
    pos = new THREE.Vector3(Math.sin(G.t * 0.3) * 1.6, 2.6, portrait ? 8.4 : 6.2);
    look = new THREE.Vector3(0, 1.4, -6);
    rate = 3;
  } else if (cutFront) {
    const th = G.seg.theta, fx_ = -Math.sin(th), fz_ = -Math.cos(th), rx = G.seg.r.x, rz = G.seg.r.z;
    const d = portrait ? 7 : 5.4;
    pos = new THREE.Vector3(jPos.x + fx_ * d + rx * 0.4, 1.9, jPos.z + fz_ * d + rz * 0.4);
    look = new THREE.Vector3(jPos.x - fx_ * 0.6, 1.25, jPos.z - fz_ * 0.6);
    rate = 4;
  } else {
    G.yawCam = angLerp(G.yawCam, G.seg.theta, lerpK(G.state === 'cut' ? 2 : 6, dt));
    const fx_ = -Math.sin(G.yawCam), fz_ = -Math.cos(G.yawCam);
    const y = Math.max(-1, jPos.y);
    pos = new THREE.Vector3(jPos.x - fx_ * back, up + y * 0.45, jPos.z - fz_ * back);
    look = new THREE.Vector3(jPos.x + fx_ * 7, 1.1 + y * 0.55, jPos.z + fz_ * 7);
  }
  const k = lerpK(rate, dt);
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
  if (G.state === 'play') { updatePlay(dt); if (G.state === 'play') pushHistory(); }
  else if (G.state === 'cut') updateCut(dt);
  else if (G.state === 'revive') {
    G.reviveT -= dt;
    ui.reviveRing.style.setProperty('--p', Math.max(0, G.reviveT / 5));
    if (G.reviveT <= 0) declineRevive();
  } else if (G.state === 'won' || G.state === 'over') {
    // keep the end-scene characters animating behind the results card
    if (G.cut?.type === 'win') [jensen, trump, elon, ace].forEach((ch, i) => ch.pose('cheer', 0, G.t + i * 0.3));
    else if (G.cut?.type === 'caught') { jensen.pose('dizzy', 0, G.t); cast[G.catcher].pose(G.catcher === 'liz' ? 'laugh' : 'gotcha', 0, G.t); }
  }
  if (sayTimer > 0 && (sayTimer -= dt) <= 0) ui.toast.classList.remove('show');
  world.tick(G.t, [G.seg, G.prev, ...(G.seg?.children ?? [])]);
  updateCast(dt);
  updateCamera(dt);
  fx.update(dt);
}

// ---------- UI ----------
const ui = {
  hud: $('hud'), score: $('score'), gpus: $('gpus'), dist: $('dist'), powers: $('powers'), warn: $('warn'), combo: $('combo'),
  levelBar: $('levelBar'), levelName: $('levelName'), levelFill: $('levelFill'),
  menu: $('menu'), over: $('over'), win: $('win'), toast: $('toast'), toastName: $('toastName'), toastText: $('toastText'), toastImg: $('toastImg'),
  pause: $('pauseMenu'), mute: $('mute'), pops: $('pops'), banner: $('banner'),
  revive: $('revive'), reviveCost: $('reviveCost'), reviveBank: $('reviveBank'), reviveRing: $('reviveRing'),
  daily: $('daily'),
};
const score = () => Math.floor(G.D) + G.points;
function hideOverlays() { for (const id of ['menu', 'over', 'win', 'pauseMenu', 'revive', 'daily']) $(id).hidden = true; }

let lastHud = '';
function hud() {
  if (!['play', 'cut', 'revive'].includes(G.state)) return;
  const pw = Object.entries(G.pw).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${Math.ceil(v * 4)}`).join(',');
  const key = `${score()}|${G.gpus}|${Math.floor(G.D)}|${pw}|${G.bossGap < 10}|${G.mult}|${G.combo}|${G.catcher}`;
  if (key === lastHud) return;
  lastHud = key;
  ui.score.textContent = score().toLocaleString();
  ui.gpus.textContent = G.gpus.toLocaleString();
  ui.dist.textContent = `${Math.floor(G.D)} m`;
  if (G.level.n) ui.levelFill.style.width = `${Math.min(100, (G.D / G.level.goal) * 100)}%`;
  ui.powers.innerHTML = Object.entries(G.pw).filter(([, v]) => v > 0).map(([k, v]) =>
    `<span class="chip"><i>${Meta.UPGRADES[k].icon}</i><s style="--p:${v / Meta.duration(save, k)}"></s></span>`).join('');
  ui.combo.hidden = G.combo < 3;
  ui.combo.textContent = `x${G.mult} · ${G.combo} combo`;
  ui.warn.classList.toggle('show', G.bossGap < 10 && G.state === 'play');
  ui.warn.textContent = `⚠ ${G.catcher === 'liz' ? 'LIZ' : 'THE BOSS'} IS RIGHT BEHIND YOU`;
}

function finishRun() {
  G.stats.gpus_run = G.gpus;
  const done = Meta.trackMissions(save, G.stats);
  save.bank += G.gpus;
  save.runs++;
  const s = score();
  const newBest = s > save.best;
  if (newBest) save.best = s;
  localStorage.setItem('rjr-best', save.best);
  Meta.persist(save);
  return { s, newBest, done };
}
function resultsHtml(r) {
  return `<div class="earned">+${G.gpus.toLocaleString()} GPUs banked · Bank 💚 ${save.bank.toLocaleString()}</div>` +
    r.done.map((m) => `<div class="mdone">✓ ${Meta.missionText(m)} <b>+${m.reward}${m.jackpot ? ' JACKPOT' : ''}</b></div>`).join('');
}

function gameOver() {
  G.state = 'over';
  const r = finishRun();
  const type = G.cut?.type ?? 'void';
  const caught = type === 'caught';
  const why = {
    caught: G.catcher === 'liz' ? ['Liz bonked you!', '“I have a plan for that.”'] : ['The Boss caught you!', '“Laps until sunrise!”'],
    void: ['You fell into the void.', 'Should have jumped.'],
    turn: ['You ran into the wall.', 'Even Jensen can’t run through server racks.'],
  }[type];
  const art = $('overArt');
  const scene = caught && G.catcher === 'liz';
  art.onerror = () => { art.onerror = null; art.className = 'over-art'; art.src = `assets/fronts/${G.catcher || 'liz'}.webp`; };
  art.src = scene ? 'assets/scenes/caught.webp' : `assets/fronts/${caught ? G.catcher : 'jensen'}.webp`;
  art.className = scene ? 'scene' : 'over-art';
  $('overTitle').textContent = why[0];
  $('overSub').textContent = why[1];
  $('overScore').textContent = r.s.toLocaleString();
  $('overGpus').textContent = G.gpus.toLocaleString();
  $('overDist').textContent = `${Math.floor(G.D)} m`;
  $('overBest').textContent = save.best.toLocaleString();
  $('newBest').hidden = !r.newBest;
  $('overResults').innerHTML = resultsHtml(r);
  $('again').textContent = G.level.n ? `RETRY LEVEL ${G.level.n}` : 'RUN AGAIN';
  ui.over.hidden = false; ui.hud.hidden = true;
  if (r.newBest) { sfx.fanfare(); fx.confetti(jPos.x, 3, jPos.z); }
  renderMenu();
}

function levelWon() {
  G.state = 'won';
  const L = G.level;
  const gotGpus = G.gpus >= L.gpuGoal, clean = G.stats.stumbles === 0;
  const stars = 1 + (gotGpus ? 1 : 0) + (clean ? 1 : 0);
  const prev = save.stars[L.n] ?? 0;
  save.stars[L.n] = Math.max(prev, stars);
  save.unlocked = Math.max(save.unlocked, Math.min(Meta.LEVELS.length, L.n + 1));
  const bonus = 100 * L.n + Math.max(0, stars - prev) * 50 * L.n;
  G.gpus += bonus;
  const r = finishRun();
  $('winTitle').textContent = `Level ${L.n} complete!`;
  $('winSub').textContent = L.name;
  $('winStars').innerHTML = [0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}" style="--d:${0.3 + i * 0.35}s">★</i>`).join('');
  $('winHints').innerHTML = `<span class="ok">★ Finish</span><span class="${gotGpus ? 'ok' : ''}">★ ${L.gpuGoal} GPUs</span><span class="${clean ? 'ok' : ''}">★ No stumbles</span>`;
  $('winResults').innerHTML = `<div class="earned">Level bonus +${bonus}</div>` + resultsHtml(r);
  const next = $('next');
  next.hidden = L.n >= Meta.LEVELS.length;
  next.textContent = `LEVEL ${L.n + 1} ▶`;
  ui.win.hidden = false; ui.hud.hidden = true;
  [0, 1, 2].forEach((i) => i < stars && setTimeout(() => { sfx.star(i); vib(25); }, 350 * i + 300));
  renderMenu();
}

let last = performance.now();
function setPaused(p) {
  if (p && G.state === 'play') { G.state = 'paused'; ui.pause.hidden = false; sfx.paused = true; }
  else if (!p && G.state === 'paused') { G.state = 'play'; ui.pause.hidden = true; sfx.paused = false; last = performance.now(); }
}
function toMenu() { hideOverlays(); ui.hud.hidden = true; applyLevel(Meta.LEVELS[0]); newGame(true); renderMenu(); ui.menu.hidden = false; }

// ---------- menu ----------
let tab = 'play';
function renderMenu() {
  $('bank').textContent = save.bank.toLocaleString();
  $('streak').textContent = save.streak || 1;
  $('best').textContent = save.best.toLocaleString();
  const nextLevel = Math.min(save.unlocked, Meta.LEVELS.length);
  $('playLevel').innerHTML = `PLAY<small>Level ${nextLevel} · ${Meta.LEVELS[nextLevel - 1].name}</small>`;
  $('playLevel').dataset.level = nextLevel;
  const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  $('starCount').textContent = `${totalStars}/${Meta.LEVELS.length * 3}`;
  $('levels').innerHTML = Meta.LEVELS.map((L) => {
    const locked = L.n > save.unlocked, s = save.stars[L.n] ?? 0;
    return `<button class="lvl${locked ? ' locked' : ''}" data-level="${L.n}" style="--a:${L.theme.accent}" ${locked ? 'disabled' : ''}>
      <b>${locked ? '🔒' : L.n}</b><span>${L.name}</span><em>${'★'.repeat(s)}${'☆'.repeat(3 - s)}</em></button>`;
  }).join('');
  $('missions').innerHTML = save.missions.map((m) => `<div class="mission">
      <div><b>${Meta.missionText(m)}</b><small>Reward 💚 ${m.reward}${m.jackpot ? ' <i>3x JACKPOT</i>' : ''}</small></div>
      <div class="bar"><s style="width:${Math.min(100, (m.progress / m.target) * 100)}%"></s></div>
      <span>${Math.floor(Math.min(m.progress, m.target)).toLocaleString()}/${m.target.toLocaleString()}</span></div>`).join('') +
    `<p class="hint">${save.missionsDone} missions done. Rewards are random, and some are 3x jackpots.</p>`;
  $('shop').innerHTML = Object.entries(Meta.UPGRADES).map(([k, u]) => {
    const lv = save.up[k], cost = Meta.UPGRADE_COST[lv], max = lv >= 5;
    return `<div class="upg"><i>${u.icon}</i><div><b>${u.name}</b><small>${u.what}${u.base ? ` · ${Meta.duration(save, k).toFixed(1)}s` : ''}</small>
      <div class="pips">${[0, 1, 2, 3, 4].map((i) => `<s class="${i < lv ? 'on' : ''}"></s>`).join('')}</div></div>
      <button data-buy="${k}" ${max || save.bank < cost ? 'disabled' : ''}>${max ? 'MAX' : `💚 ${cost.toLocaleString()}`}</button></div>`;
  }).join('');
  for (const t of document.querySelectorAll('.tabs button')) t.classList.toggle('on', t.dataset.tab === tab);
  for (const p of document.querySelectorAll('.panel')) p.hidden = p.dataset.panel !== tab;
}
document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; renderMenu(); } });
$('levels').addEventListener('click', (e) => { const b = e.target.closest('[data-level]'); if (b && !b.disabled) startRun(+b.dataset.level); });
$('shop').addEventListener('click', (e) => {
  const b = e.target.closest('[data-buy]');
  if (!b) return;
  const k = b.dataset.buy, cost = Meta.UPGRADE_COST[save.up[k]];
  if (save.bank < cost) return;
  save.bank -= cost; save.up[k]++; Meta.persist(save);
  sfx.unlock(); sfx.power(); vib(30);
  renderMenu();
});
$('playLevel').addEventListener('click', () => startRun(+$('playLevel').dataset.level));
$('endless').addEventListener('click', () => startRun(0));

// daily streak + free chip with a slot-machine reveal
function showDaily(d) {
  $('dailyDay').textContent = `Day ${d.day} streak 🔥`;
  $('dailyGpus').textContent = `+${d.gpus} GPUs`;
  $('dailyDots').innerHTML = [1, 2, 3, 4, 5, 6, 7].map((i) => `<s class="${i <= Math.min(d.day, 7) ? 'on' : ''}">${i}</s>`).join('');
  $('dailyReveal').textContent = '?';
  $('dailyReveal').style.color = '';
  $('dailyOpen').hidden = false; $('dailyClose').hidden = true;
  ui.daily.hidden = false;
}
$('dailyOpen').addEventListener('click', () => {
  sfx.unlock();
  $('dailyOpen').hidden = true;
  const r = Meta.rollChip(save);
  const order = ['common', 'rare', 'epic', 'legendary'];
  const el = $('dailyReveal');
  let i = 0, delay = 50;
  const spin = () => {
    const R = Meta.RARITY[order[i++ % 4]];
    el.textContent = R.label; el.style.color = R.color;
    sfx.tick();
    delay *= 1.17;
    if (delay < 420) { setTimeout(spin, delay); return; }
    const F = Meta.RARITY[r.rarity];
    el.textContent = `${F.label}! +${r.gpus} GPUs`; el.style.color = F.color;
    el.classList.remove('land'); void el.offsetWidth; el.classList.add('land');
    save.bank += r.gpus; Meta.persist(save); renderMenu();
    sfx.chip(r.rarity); vib(40);
    $('dailyClose').hidden = false;
  };
  spin();
});
$('dailyClose').addEventListener('click', () => { ui.daily.hidden = true; });

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  if (G.state === 'revive') { if (k === 'enter' || k === ' ') revive(); if (k === 'escape') declineRevive(); return; }
  if (G.state === 'menu') { if (k === 'enter' && ui.daily.hidden) startRun(+$('playLevel').dataset.level); return; }
  if (G.state === 'over') { if (k === 'enter' || k === ' ') $('again').click(); return; }
  if (G.state === 'won') { if (k === 'enter' || k === ' ') $(G.level.n < Meta.LEVELS.length ? 'next' : 'winMenu').click(); return; }
  if (k === 'p' || k === 'escape') { setPaused(G.state === 'play'); return; }
  if (k === 'm') { toggleMute(); return; }
  if (k === 'arrowleft' || k === 'a') steer('L');
  else if (k === 'arrowright' || k === 'd') steer('R');
  else if (k === 'arrowup' || k === 'w' || k === ' ') jump();
  else if (k === 'arrowdown' || k === 's') slide();
});
let touch = null;
canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; touch = { x: t.clientX, y: t.clientY, done: false, at: performance.now() }; }, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touch || touch.done) return;
  const t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
  if (Math.hypot(dx, dy) < 24) return;
  touch.done = true;
  if (Math.abs(dx) > Math.abs(dy)) steer(dx < 0 ? 'L' : 'R'); else if (dy < 0) jump(); else slide();
}, { passive: true });
canvas.addEventListener('touchend', () => {
  // a quick tap (no swipe) also jumps: easier than swiping up on small phones
  if (touch && !touch.done && performance.now() - touch.at < 250 && G.state === 'play') jump();
  touch = null;
}, { passive: true });

function toggleMute() {
  sfx.setMuted(!sfx.muted);
  localStorage.setItem('rjr-mute', sfx.muted ? '1' : '0');
  ui.mute.textContent = sfx.muted ? '🔇' : '🔊';
}
ui.mute.textContent = sfx.muted ? '🔇' : '🔊';
ui.mute.addEventListener('click', toggleMute);
$('again').addEventListener('click', () => startRun(G.level.n));
$('overMenu').addEventListener('click', toMenu);
$('winMenu').addEventListener('click', toMenu);
$('next').addEventListener('click', () => startRun(G.level.n + 1));
$('resume').addEventListener('click', () => setPaused(false));
$('quit').addEventListener('click', toMenu);
$('pauseBtn').addEventListener('click', () => setPaused(true));
$('reviveYes').addEventListener('click', revive);
$('reviveNo').addEventListener('click', declineRevive);
for (const id of ['share', 'winShare']) $(id).addEventListener('click', async () => {
  const url = location.origin + location.pathname;
  const text = G.state === 'won'
    ? `I beat Level ${G.level.n} of Run Jensen Run with ${G.gpus} GPUs and Liz never caught me. 🏃‍♂️💚`
    : `I ran ${Math.floor(G.D)} m and grabbed ${G.gpus} GPUs in Run Jensen Run before Liz got me. 🏃‍♂️💚`;
  try {
    if (navigator.share) await navigator.share({ title: 'Run Jensen Run', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $(id).textContent = 'Copied!'; }
  } catch { /* cancelled */ }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

// ---------- loop ----------
applyLevel(Meta.LEVELS[0]);
newGame(true);
renderMenu();
const daily = Meta.checkDaily(save);
if (daily && !BOT) showDaily(daily);
let slowFor = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  let dt = Math.min(0.05, raw);
  last = now;
  // drop resolution if the device can't hold ~45 fps while running
  if (G.state === 'play' && !document.hidden) {
    slowFor = raw > 1 / 45 && raw < 0.2 ? slowFor + raw : Math.max(0, slowFor - raw * 0.5);
    if (slowFor > 2 && qi < QUALITY.length - 1) { setQuality(qi + 1); slowFor = 0; }
  }
  if (G.state !== 'paused') {
    while (dt > 0) { const step = Math.min(dt, 1 / 60); update(step); dt -= step; }
  }
  hud();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// test hooks: __sim(seconds) runs in simulated time, __bot(true) autopilot, __start(level)
window.__game = G;
window.__save = save;
window.__sim = (sec) => { for (let i = 0; i < sec * 60; i++) { if (G.state === 'paused') break; update(1 / 60); } hud(); renderer.render(scene, camera); return { state: G.state, D: Math.floor(G.D), gpus: G.gpus, cut: G.cut?.type ?? '' }; };
window.__bot = (on = true) => { BOT = on; };
window.__start = startRun;
window.__die = (r) => { if (r === 'caught') { G.stumbleT = 1; stumble(); } else die(r); };
document.body.classList.add('ready');

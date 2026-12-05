import * as THREE from 'three';
import { World, HALF, LANE, CABLE_Y, ZIP_Y } from './world.js';
import { makeCast } from './cast.js';
import { Sfx } from './audio.js';
import { Fx } from './fx.js';
import * as Meta from './meta.js';

const qs = new URLSearchParams(location.search);
let BOT = qs.has('bot');
const sfx = new Sfx(qs.has('mute') || localStorage.getItem('rjr-mute') === '1');
const save = Meta.load();

// ---------- play counter ----------
// Anonymous counts only (no ids, no personal data), so we know how many people
// open and play. Read them with tools/stats.sh. Skipped on localhost and for ?bot.
const COUNT_NS = 'run-jensen-run-alps';
const COUNT_OFF = BOT || /^(localhost|127\.|\[::1\])/.test(location.hostname) || qs.has('nocount');
function count(key) {
  if (COUNT_OFF) return;
  try { fetch(`https://abacus.jasoncameron.dev/hit/${COUNT_NS}/${key}`, { keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}
function countOnce(key) {
  const k = `rjr-counted-${key}`;
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, '1');
  count(key);
}
count('opens');
countOnce('visitors');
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
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 175);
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

// ---------- sky: a painted panorama around the camera, above the racks ----------
const SKY_R = 120;
const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, color: '#ffffff' });
const sky = new THREE.Mesh(new THREE.CylinderGeometry(SKY_R, SKY_R, 160, 64, 1, true), skyMat);
sky.position.y = 3 + 80 - 0.56 * 160;   // the painted horizon sits just above eye level sky.renderOrder = -1; sky.visible = false;
scene.add(sky);
const skyTex = {}, skyTop = {}, skyFog = {};
function loadSky(name) {
  if (skyTex[name]) return Promise.resolve(skyTex[name]);
  return new Promise((res) => new THREE.TextureLoader().load(`assets/sky/${name}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    // one wrap around the world; the seam faces south, and the track never heads south
    // the colour of the top rows fills the sky above the panorama
    const c = document.createElement('canvas'); c.width = 8; c.height = 2;
    const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, t.image.width, 6, 0, 0, 8, 2);
    const d = g.getImageData(0, 0, 8, 2).data; let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    skyTop[name] = new THREE.Color(r / 16 / 255, gg / 16 / 255, b / 16 / 255).convertSRGBToLinear();
    // horizon colour (just above the tree line) tints the fog so the track fades into the view
    g.drawImage(t.image, 0, t.image.height * 0.55, t.image.width, t.image.height * 0.1, 0, 0, 8, 2);
    const h = g.getImageData(0, 0, 8, 2).data; let hr = 0, hg = 0, hb = 0;
    for (let i = 0; i < h.length; i += 4) { hr += h[i]; hg += h[i + 1]; hb += h[i + 2]; }
    skyFog[name] = new THREE.Color(hr / 16 / 255, hg / 16 / 255, hb / 16 / 255).multiplyScalar(0.55).convertSRGBToLinear();
    skyTex[name] = t; res(t);
  }, undefined, () => res(null)));
}
let skyName = null;
async function setSky(name) {
  skyName = name;
  const t = await loadSky(name);
  if (skyName !== name) return;
  sky.visible = !!t;
  if (t) { skyMat.map = t; skyMat.needsUpdate = true; scene.background = skyTop[name]; scene.fog.color.copy(skyFog[name]); }
}
const SKIES = ['dusk', 'night', 'day'];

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
  hist: [], t: 0, banterT: 9, tut: false, tutWait: null, zip: false, meter: 0, meterFull: false, headUntil: 0, headOffer: 0, scoreMult: 1, gemsRun: 0, lastTap: 0, ph: 0, yawCam: 0, catcher: 'liz', stats: null, cleanFrom: 0, missionShown: new Set(),
};
const tmp = { x: 0, z: 0 };
const camPos = new THREE.Vector3(0, 3, 8), camLook = new THREE.Vector3(), jPos = new THREE.Vector3();
const headPos = new THREE.Vector3();

function newStats() { return { gpus_run: 0, dist_run: 0, jumps: 0, slides: 0, powers: 0, golds: 0, chips: 0, combo: 1, clean: 0, turns: 0, stumbles: 0, zips: 0, meter: 0 }; }

function applyLevel(level) {
  G.level = level;
  world.setTheme(level.theme);
  world.bias = level.bias;
  world.goldChance = 0.02 + 0.008 * save.up.luck;
  world.valueLv = save.up.value;
  scene.fog.color.set(level.fog);
  setSky(level.n ? SKIES[(level.n - 1) % 3] : 'dusk');
  document.documentElement.style.setProperty('--accent', level.theme.accent);
}

function newGame(showMenu) {
  G.seg = world.reset(G.tut); G.prev = null;
  Object.assign(G, { s: 0, x: 0, lane: 0, y: 0, vy: 0, grounded: true, slideT: 0, D: 0, speed: G.level.base, gpus: 0, points: 0,
    combo: 0, comboT: 0, mult: 1, stumbleT: 0, slowT: 0, introT: 0, bossGap: 40, shake: 0, revives: 0, pending: null, cut: null,
    stumbleAnim: 0, banterT: 10, yawCam: 0, cleanFrom: 0, stats: newStats(), missionShown: new Set(),
    zip: false, meter: 0, meterFull: false, headUntil: 0, headOffer: 0, gemsRun: 0, bumpX: 0 });
  for (const k in G.pw) G.pw[k] = 0;
  G.hist.length = 0;
  for (let d = -40; d <= 0; d += 0.5) G.hist.push({ D: d, cx: 0, cz: -d, rx: 1, rz: 0, x: 0, y: 0, yaw: 0 });
  jPos.set(0, 0, 0);
  G.state = showMenu ? 'menu' : 'play';
}

function startRun(levelN) {
  sfx.unlock();
  applyLevel(levelN ? Meta.LEVELS[levelN - 1] : Meta.ENDLESS);
  G.tut = (!save.tutorialDone && !BOT) || qs.has('tutorial');
  G.tutWait = null; hideTut();
  newGame(false);
  count('plays'); countOnce('players');
  G.introT = 3; G.bossGap = 5;
  G.catcher = G.level.chasers[0];
  G.scoreMult = Meta.multiplier(save);
  G.headOffer = !G.tut && save.heads + save.megas > 0 ? 4.5 : 0;
  hideOverlays();
  ui.hud.hidden = false;
  ui.levelBar.hidden = !levelN;
  ui.levelName.textContent = levelN ? `Level ${levelN} · ${G.level.name}` : 'Endless';
  banner(levelN ? `LEVEL ${levelN}` : 'ENDLESS', levelN ? G.level.name : 'How far can you go?');
  if (G.tut) { G.banterT = 60; say('ace', 'First run? Follow my lead, Jensen!'); return; }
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

// During a run: one slim line at the top, replaced by the next message.
// Big centre text is only for cutscenes (BONK!, THUD!, LEVEL COMPLETE).
let noticeT = 0;
function notice(text, color = '#fff') {
  const n = $('notice');
  n.textContent = text; n.style.color = color;
  n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
  clearTimeout(noticeT); noticeT = setTimeout(() => n.classList.remove('show'), 1800);
}
function pop(text, color = '#fff', big = false) {
  if (G.state !== 'cut') { notice(text, color); return; }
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

// ---------- first-run tutorial ----------
// The run freezes in front of each move until the player does it, like Temple Run's first run.
const TOUCH = matchMedia('(hover: none)').matches;
const TUT = {
  jump: ['⬆️', TOUCH ? 'Swipe UP to jump' : 'Press ↑ (or Space) to jump', 'tut-up'],
  slide: ['⬇️', TOUCH ? 'Swipe DOWN to slide' : 'Press ↓ to slide', 'tut-down'],
  lane: ['➡️', TOUCH ? 'Swipe RIGHT to change lanes' : 'Press → to change lanes', 'tut-right'],
  turnL: ['↩️', TOUCH ? 'Swipe LEFT to turn' : 'Press ← to turn', 'tut-left'],
  turnR: ['↪️', TOUCH ? 'Swipe RIGHT to turn' : 'Press → to turn', 'tut-right'],
  meter: ['⚡', TOUCH ? 'Power meter full! DOUBLE-TAP to use it' : 'Power meter full! Press E to use it', 'tut-tap'],
};
function showTut(key) {
  const [icon, text, cls] = TUT[key];
  const el = $('tut');
  el.className = cls; el.querySelector('i').textContent = icon; el.querySelector('b').textContent = text;
  el.hidden = false;
}
function hideTut() { $('tut').hidden = true; }
function tutAsk(step) { G.tutWait = step; showTut(step === 'turn' ? (G.seg.children.some((c) => c.side === 'L') ? 'turnL' : 'turnR') : step); sfx.tick(); }
function tutDone(step) {
  if (G.tutWait !== step) return;
  G.tutWait = null; hideTut(); sfx.coin(); vib(15);
  if (step === 'meter') { save.meterTaught = true; Meta.persist(save); }
  if (step === 'turn') {
    G.tut = false; save.tutorialDone = true; Meta.persist(save); count('tutorials');
    notice("✓ You're ready! Grab GPUs and outrun Liz", '#9cff2e');
    G.banterT = 6; G.introT = 0;
  }
}
// called every frame of a tutorial run: stop in front of the next move
function tutCheck() {
  const seg = G.seg;
  if (G.tutWait) return;
  for (const o of seg.obs) {
    if (!o.tut || o.asked) continue;
    const trig = o.tut === 'jump' ? G.speed * 0.28 : o.tut === 'slide' ? G.speed * 0.2 + 0.6 : 6;
    if (o.s0 - G.s <= trig) { o.asked = true; tutAsk(o.tut); return; }
  }
  if (seg.first && seg.children && !seg.turnAsked && G.s >= seg.L - HALF - 0.6) { seg.turnAsked = true; tutAsk('turn'); }
}

// ---------- actions ----------
function childFor(side) { return G.seg.children?.find((c) => c.side === side); }

// Turns and walls, Subway Surfers / Temple Run style: every swipe acts at once.
// At the corner opening a swipe turns you on the spot. Swipe toward the turn a
// moment too early and you smack the wall: a stumble, so Liz closes in. Swiping
// into a wall from an edge lane anywhere does the same.
const OPEN_GRACE = 12;    // metres before the opening that still count as the corner (very forgiving)
const EARLY = 4;          // metres before that where a turn swipe hits the wall
function steer(side) {
  if (G.state !== 'play') return;
  if (G.tutWait && G.tutWait !== 'turn' && G.tutWait !== 'lane') return;
  if (G.tutWait === 'lane') { if (side !== 'R') return; G.lane = 1; sfx.lane(); tutDone('lane'); return; }
  if (G.tutWait === 'turn' && !childFor(side)) return;
  const seg = G.seg, c = !G.zip && childFor(side);
  const open = seg.L - HALF - OPEN_GRACE;
  if (c && G.s >= open && G.s <= seg.L + HALF) { doTurn(c); return; }
  const dir = side === 'L' ? -1 : 1;
  if ((c && !G.zip && G.s >= open - EARLY) || G.lane === dir) { bumpWall(dir); return; }
  G.lane += dir; sfx.lane();
}
function bumpWall(dir) {
  // a wall bump never ends the run: it only brings the chaser closer
  if (G.zip || G.tut || G.pw.jacket > 0 || G.pw.rocket > 0 || G.headUntil > G.D) { G.bumpX = dir * 0.35; sfx.lane(); return; }
  G.bumpX = dir * 0.9;      // jolt toward the wall, then spring back
  G.stats.stumbles++;
  G.combo = 0; G.mult = 1;
  G.stumbleT = Math.max(G.stumbleT, 5); G.slowT = 0.8; G.shake = 0.35; G.introT = 0; G.stumbleAnim = 0.35;
  sfx.hit(); vib(40);
  fx.burst(jPos.x + dir * 0.6, 1.6, jPos.z, 5, { tex: 'star', color: '#ffd84a', speed: 2, up: 2, life: 0.6, size: 0.3, g: -6 });
  if (Math.random() < 0.5) chaserLine();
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
  tutDone('turn');
  G.bumpX = 0;
  // come out of the corner centred: middle lane, wherever you swiped from
  G.lane = 0;
  world.ensureChildren(child);
  G.stats.turns++;
  sfx.turn();
}
function jump() {
  if (G.state !== 'play' || G.pw.rocket > 0 || G.zip) return;
  if (G.tutWait && G.tutWait !== 'jump') return;
  if (G.grounded) { G.vy = JUMP_V; G.grounded = false; G.slideT = 0; G.stats.jumps++; sfx.jump(); tutDone('jump'); }
}
function slide() {
  if (G.state !== 'play' || G.pw.rocket > 0 || G.zip) return;
  if (G.tutWait && G.tutWait !== 'slide') return;
  tutDone('slide');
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
  if (m > G.mult) sfx.combo(m);
  G.mult = m;
  G.stats.combo = Math.max(G.stats.combo, m);
  G.points += 10 * amount * m;
  if (gold) {
    G.stats.golds++;
    sfx.gold();
    fx.burst(wx, wy, wz, 14, { color: '#ffd400', speed: 3, up: 1, upVar: 2, life: 0.6, size: 0.45, g: -4 });
  } else {
    sfx.coin();
    fx.burst(wx, wy, wz, 4, { color: G.level.theme.accent, speed: 2, up: 1, upVar: 1.5, life: 0.35, size: 0.35 });
  }
  if (!G.meterFull && G.headUntil <= G.D) {
    G.meter = Math.min(1, G.meter + 1 / Meta.meterNeed(save));
    if (G.meter >= 1) {
      G.meterFull = true; G.stats.meter++;
      if (!save.meterTaught && !BOT) { tutAsk('meter'); return; }
      notice(`${Meta.ABILITIES[save.ability].icon} Power ready · double-tap`, '#19d3ff');
      sfx.chip('epic'); vib(30);
    }
  }

}

function power(p, wx, wz) {
  world.takePower(p);
  if (p.kind === 'gem') {
    save.gems++; G.gemsRun++; Meta.persist(save);
    pop('+1 💎 GEM', '#19d3ff', true); sfx.gold(); vib(30);
    fx.burst(wx, (p.y0 ?? 1.2), wz, 24, { color: ['#19d3ff', '#ffffff'], speed: 4, up: 2, upVar: 3, life: 0.8, size: 0.45, g: -5 });
    return;
  }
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
  if (r.gems) { save.gems += r.gems; G.gemsRun += r.gems; Meta.persist(save); pop(`+${r.gems} 💎`, '#19d3ff', true); }
  if (r.rarity === 'legendary') say('ace', 'LEGENDARY chip! Jackpot!');
  else if (r.rarity === 'epic') say('trump', 'Epic deal. Maybe the best deal ever.');
}

function useMeter() {
  if (G.state !== 'play' || !G.meterFull) return;
  tutDone('meter');
  G.meterFull = false; G.meter = 0;
  givePower(save.ability);
  fx.burst(jPos.x, 1.4, jPos.z, 30, { color: ['#19d3ff', '#ffffff'], speed: 5, up: 2, upVar: 3, life: 0.7, size: 0.4, g: -4 });
}
function useHead(kind) {
  if (G.state !== 'play' || G.headOffer <= 0) return;
  const key = kind === 'mega' ? 'megas' : 'heads';
  if (save[key] <= 0) return;
  save[key]--; Meta.persist(save);
  G.headOffer = 0;
  G.headUntil = G.D + (kind === 'mega' ? 2500 : 1000);
  G.introT = 0; G.bossGap = 40;
  pop(kind === 'mega' ? 'MEGA HEAD START!' : 'HEAD START!', '#ff9a2e', true);
  say('elon', 'Hold on, we are skipping ahead!');
  sfx.power(); vib(40);
}

// ---------- death, revive, cutscenes ----------
const reviveCost = () => Meta.saveMeCost(G.revives);
function die(reason) {
  if (G.state !== 'play') return;
  vib([80, 40, 80]);
  if (G.revives < 4 && save.gems >= reviveCost() && !BOT) {
    G.state = 'revive'; G.pending = reason; G.reviveT = 5;
    ui.reviveCost.textContent = reviveCost().toLocaleString();
    ui.reviveBank.textContent = save.gems.toLocaleString();
    const ri = ui.reviveRing.querySelector('img'); if (!ri.src) ri.src = ri.dataset.src;
    ui.revive.hidden = false;
    return;
  }
  startCut(reason);
}
function revive() {
  if (G.state !== 'revive') return;
  save.gems -= reviveCost(); Meta.persist(save);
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
  // nothing may stand between the front camera and the cast
  if (type === 'caught' || type === 'win') for (const sg of [G.seg, G.prev, ...(G.seg.children ?? [])]) if (sg?.obsGroup) sg.obsGroup.visible = false;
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
  if (G.meterFull) useMeter();
  if (G.zip) {
    // lean toward the next GPU on the cables
    const it = seg.items.find((i) => !i.taken && i.s > G.s + 1 && i.s < G.s + 12);
    if (it) G.lane = Math.round(it.x / LANE);
    return;
  }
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
  if (G.headOffer > 0) G.headOffer -= dt;
  const head = G.headUntil > G.D;
  if (head) p.rocket = Math.max(p.rocket, 0.6);
  const target = Math.min(L.max, L.base + G.D / 110) * (G.slowT > 0 ? 0.72 : 1) * (p.rocket > 0 ? 1.2 : 1) * (head ? 2.3 : 1) * (G.zip ? 1.2 : 1);
  G.speed += (target - G.speed) * Math.min(1, dt * 3);
  const ds = G.speed * dt;
  G.s += ds; G.D += ds; G.ph += ds * 0.85;
  G.stats.dist_run = G.D;

  if (G.D >= L.goal) { startCut('win'); return; }
  if (BOT) bot();
  G.x += (G.lane * LANE - G.x) * Math.min(1, dt * 16);
  if (G.bumpX) { G.bumpX *= Math.exp(-dt * 9); if (Math.abs(G.bumpX) < 0.01) G.bumpX = 0; }

  const seg = G.seg;
  const overGap = seg.gaps.some(([a, b]) => G.s > a + 0.25 && G.s < b - 0.25);
  const z = seg.zip;
  if (z && !G.zip && p.rocket <= 0 && G.s >= z.s0 - 1.4 && G.s < z.s1) {
    G.zip = true; G.slideT = 0; G.stats.zips++; save.totals.zips++;
    pop('ZIPLINE!', '#ffd400', true); sfx.jump(); vib(25);
    say(pick(['trump', 'elon', 'ace']), pick(['Everybody grab on!', 'Hold on tight!', 'Wheee! Lean for the GPUs!']));
  }
  if (G.zip && (!z || G.s >= z.s1)) { G.zip = false; G.vy = -1; G.grounded = false; sfx.slide(); }
  if (G.zip) {
    G.y += (ZIP_Y - G.y) * Math.min(1, dt * 9); G.vy = 0; G.grounded = false;
  } else if (p.rocket > 0) {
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
        sfx.smash(); G.shake = 0.25;
        fx.burst(jPos.x, 1, jPos.z, 18, { tex: 'square', color: ['#555', '#888', '#ff3b3b'], speed: 5, up: 3, g: -14, life: 0.8, size: 0.25 });
      } else if (!G.tut) { stumble(); if (G.state !== 'play') return; }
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
      addGpus(it.val ?? 1, it.gold, tmp.x, it.y, tmp.z);
    }
  }
  for (const pw of seg.powers) {
    if (!pw.taken && Math.abs(pw.s - G.s) < 1.1 && Math.abs(pw.x - G.x) < 1.2 && Math.abs((pw.y0 ?? 1.2) - 1.2 - G.y) < 1.6) { world.point(seg, pw.s, pw.x, tmp); power(pw, tmp.x, tmp.z); }
  }

  // chasers: always on screen, head and shoulders peeking at the bottom of the frame;
  // right on Jensen's heels (whole body in view) at the start and after a stumble
  const PEEK = 4.0;
  let gapT = PEEK;
  if (G.introT > 0) { G.introT -= dt; gapT = 2.4 + (3 - G.introT) / 3 * (PEEK - 2.4); }
  if (G.zip || head) gapT = 40;
  if (G.stumbleT > 0) { G.stumbleT -= dt; gapT = 2.0 + Math.max(0, 1 - G.stumbleT / 5) * (PEEK - 2.0); }
  G.bossGap += (gapT - G.bossGap) * Math.min(1, dt * (gapT < G.bossGap ? 6 : 1.2));
  if (G.stumbleT <= 0 && G.level.chasers.length > 1) G.catcher = G.D % 600 < 300 ? 'liz' : 'boss';

  if (G.prev && G.s > 30) { world.dispose(G.prev); G.prev = null; }

  G.stats.gpus_run = G.gpus;
  G.stats.clean = Math.max(G.stats.clean, G.D - G.cleanFrom);
  if ((missionCheck -= dt) <= 0) {
    missionCheck = 0.5;
    for (const m of Meta.wouldComplete(save, G.stats, G.missionShown)) {
      G.missionShown.add(m);
      notice(`✓ Objective complete · ${Meta.missionText(m)}`, '#9cff2e');
      sfx.chip('rare');
    }
  }
  G.banterT -= dt;
  if (G.banterT <= 0) { G.banterT = 24 + Math.random() * 14; const w = pick(['trump', 'elon', 'ace']); say(w, pick(BANTER[w])); }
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

let aceOff = 2.4, chaseOff = 1.15;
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
  world.point(G.seg, G.s, G.x + (G.bumpX || 0), tmp);
  jPos.x += (tmp.x - jPos.x) * lerpK(25, dt);
  jPos.z += (tmp.z - jPos.z) * lerpK(25, dt);
  jPos.y = G.y;
  jensen.root.position.copy(jPos);
  let mode = 'run';
  if (G.zip) { mode = 'hang'; jPos.y = CABLE_Y - jensen.hangH() * 0.96; jensen.root.position.y = jPos.y; }
  else if (G.pw.rocket > 0) mode = 'ride';
  else if (G.stumbleAnim > 0) mode = 'stumble';
  else if (G.slideT > 0 && G.grounded) mode = 'slide';
  else if (!G.grounded) mode = 'jump';
  jensen.pose(mode, G.ph, t);
  jensen.setFx(G.pw.rocket > 0 ? 'rocket' : G.pw.jacket > 0 ? 'jacket' : null, t);

  if (G.zip) {
    // the whole team hangs on Jensen's cable, one after another
    // Trump and Elon take the two other cables beside Jensen, Ace rides just ahead on his
    const free = [-1, 0, 1].filter((l) => l !== G.lane);
    [[ace, 2.6, G.x], [trump, 1.0, free[0] * LANE], [elon, 1.0, free[1] * LANE]].forEach(([ch, ahead, cx], i) => {
      const sa = G.s + ahead, end = G.seg.zip?.s1 ?? 0;
      world.point(G.seg, Math.min(sa, end + 1), cx, tmp);
      const r = ch.root, k = lerpK(10, dt);
      r.position.x += (tmp.x - r.position.x) * k; r.position.z += (tmp.z - r.position.z) * k;
      const hy = sa < end ? CABLE_Y - ch.hangH() * 0.96 : 0;
      r.position.y += (hy - r.position.y) * lerpK(8, dt);
      ch.pose(sa < end ? 'hang' : 'run', i * 1.7, t);
    });
  } else {
    place(trump, 0.9, -1.5, dt);
    place(elon, 0.9, 1.5, dt);
    aceOff += ((G.x > 0.5 ? -2.4 : 2.4) - aceOff) * lerpK(3, dt);
    place(ace, 2.0, aceOff, dt);
  }
  const show = G.bossGap < 24;
  const both = G.level.chasers.length > 1;
  // never straight behind Jensen (she'd hide him): one step to the side, toward the middle
  chaseOff += ((G.x > 0.3 ? -1.15 : 1.15) - chaseOff) * lerpK(3, dt);
  for (const [ch, name, off] of [[liz, 'liz', both ? -1.25 : chaseOff], [boss, 'boss', both ? 1.25 : chaseOff]]) {
    ch.root.visible = show && G.level.chasers.includes(name);
    if (ch.root.visible) place(ch, G.bossGap + (name === G.catcher ? 0 : 0.6), off, dt, 'gavel');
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
    if (G.zip) {
      // ride just under the cable, looking down the line of riders
      pos = new THREE.Vector3(jPos.x - fx_ * (back + 1.5), CABLE_Y - 0.5, jPos.z - fz_ * (back + 1.5));
      look = new THREE.Vector3(jPos.x + fx_ * 8, 2.6, jPos.z + fz_ * 8);
    } else {
      // flying on the rocket: rise above the ceiling arches (they top out at 5.7)
      const cy = y > 2.5 ? Math.max(up + y * 0.45, y + 2.6) : up + y * 0.45;
      pos = new THREE.Vector3(jPos.x - fx_ * back, cy, jPos.z - fz_ * back);
      look = new THREE.Vector3(jPos.x + fx_ * 7, 1.1 + y * 0.55, jPos.z + fz_ * 7);
    }
  }
  const k = lerpK(rate, dt);
  camPos.lerp(pos, k); camLook.lerp(look, k);
  camera.position.copy(camPos);
  sky.position.x = camPos.x; sky.position.z = camPos.z;
  if (G.shake > 0) {
    G.shake -= dt;
    camera.position.x += (Math.random() - 0.5) * G.shake;
    camera.position.y += (Math.random() - 0.5) * G.shake;
  }
  camera.lookAt(camLook);
}

function update(dt) {
  G.t += dt;
  if (G.state === 'play' && G.tutWait) { /* frozen until the player does the move */ }
  else if (G.state === 'play') { updatePlay(dt); if (G.state === 'play') { pushHistory(); if (G.tut) tutCheck(); } }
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
  hud: $('hud'), score: $('score'), gpus: $('gpus'), dist: $('dist'), powers: $('powers'), warn: $('warn'),
  levelBar: $('levelBar'), levelName: $('levelName'), levelFill: $('levelFill'), mult: $('multBadge'),
  meter: $('meter'), meterFill: $('meterFill'), meterIcon: $('meterIcon'), heads: $('heads'),
  menu: $('menu'), over: $('over'), win: $('win'), toast: $('toast'), toastName: $('toastName'), toastText: $('toastText'), toastImg: $('toastImg'),
  pause: $('pauseMenu'), pops: $('pops'), banner: $('banner'), sheet: $('sheet'),
  revive: $('revive'), reviveCost: $('reviveCost'), reviveBank: $('reviveBank'), reviveRing: $('reviveRing'),
};
const score = () => (Math.floor(G.D) + G.points) * G.scoreMult;
function hideOverlays() { for (const id of ['menu', 'over', 'win', 'pauseMenu', 'revive', 'sheet']) $(id).hidden = true; }

let lastHud = '';
function hud() {
  if (!['play', 'cut', 'revive'].includes(G.state)) return;
  const pw = Object.entries(G.pw).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${Math.ceil(v * 4)}`).join(',');
  const heads = G.headOffer > 0 && G.state === 'play';
  const key = `${score()}|${G.gpus}|${Math.floor(G.D)}|${pw}|${G.stumbleT > 0}|${G.mult}|${G.combo}|${G.catcher}|${Math.round(G.meter * 40)}|${G.meterFull}|${heads}`;
  if (key === lastHud) return;
  lastHud = key;
  ui.score.textContent = score().toLocaleString();
  ui.mult.textContent = `x${G.scoreMult}`;
  ui.gpus.textContent = G.gpus.toLocaleString();
  ui.dist.textContent = `${Math.floor(G.D)} m`;
  ui.meterFill.style.width = `${G.meter * 100}%`;
  ui.meter.classList.toggle('full', G.meterFull);
  ui.meterIcon.textContent = Meta.ABILITIES[save.ability].icon;
  ui.heads.hidden = !heads;
  if (heads) {
    $('useHead').hidden = save.heads <= 0; $('headN').textContent = `x${save.heads}`;
    $('useMega').hidden = save.megas <= 0; $('megaN').textContent = `x${save.megas}`;
  }
  if (G.level.n) ui.levelFill.style.width = `${Math.min(100, (G.D / G.level.goal) * 100)}%`;
  ui.powers.innerHTML = Object.entries(G.pw).filter(([, v]) => v > 0 && !(G.headUntil > G.D)).map(([k, v]) =>
    `<span class="chip"><i>${Meta.UPGRADES[k].icon}</i><s style="--p:${v / Meta.duration(save, k)}"></s></span>`).join('');
  ui.warn.classList.toggle('show', G.stumbleT > 0 && G.state === 'play');
  ui.warn.textContent = `⚠ ${G.catcher === 'liz' ? 'LIZ' : 'THE BOSS'} IS RIGHT BEHIND YOU`;
}

function finishRun() {
  G.stats.gpus_run = G.gpus;
  const before = save.missions.map((m) => ({ ...m, live: m.progress }));
  const done = Meta.trackMissions(save, G.stats);
  save.bank += G.gpus;
  save.runs++;
  save.totals.runs++; save.totals.gpus += G.gpus; save.totals.dist += Math.floor(G.D);
  const s = score();
  const newBest = s > save.best;
  if (newBest) save.best = s;
  localStorage.setItem('rjr-best', save.best);
  Meta.persist(save);
  return { s, newBest, done, before };
}
function resultsHtml(r) {
  return `<div class="earned">+${G.gpus.toLocaleString()} GPUs banked · Bank 💚 ${save.bank.toLocaleString()}${G.gemsRun ? ` · +${G.gemsRun} 💎` : ''}</div>`;
}
// Objectives list: what this run finished (checked) and what's still open
function objHtml(done = []) {
  const rows = done.map((m) => `<div class="obj done"><i>✓</i><div><b>${Meta.missionText(m)}</b><small>+${m.reward} GPUs${m.jackpot ? ' · JACKPOT' : ''}</small></div></div>`);
  for (const m of save.missions) {
    const pct = Math.min(100, (m.progress / m.target) * 100);
    rows.push(`<div class="obj"><i>${m.jackpot ? '★' : '○'}</i><div><b>${Meta.missionText(m)}</b><small>💚 ${m.reward}${m.jackpot ? ' · 3x JACKPOT' : ''}</small>
      <span class="bar"><s style="width:${pct}%"></s></span></div><em>${Math.floor(Math.min(m.progress, m.target)).toLocaleString()}/${m.target.toLocaleString()}</em></div>`);
  }
  const m = Meta.multiplier(save);
  rows.push(`<p class="hint">Score multiplier <b>x${m}</b> · every objective you finish adds +1</p>`);
  return rows.join('');
}
// live objective progress for the pause screen (this run counted in)
function liveObjHtml() {
  return save.missions.map((m) => {
    const v = G.stats?.[m.type] ?? 0;
    const prog = ['gpus_run', 'dist_run', 'combo', 'clean'].includes(m.type) ? Math.max(m.progress, v) : m.progress + v;
    const pct = Math.min(100, (prog / m.target) * 100);
    return `<div class="obj${pct >= 100 ? ' done' : ''}"><i>${pct >= 100 ? '✓' : '○'}</i><div><b>${Meta.missionText(m)}</b><span class="bar"><s style="width:${pct}%"></s></span></div><em>${Math.floor(Math.min(prog, m.target)).toLocaleString()}/${m.target.toLocaleString()}</em></div>`;
  }).join('');
}

function gameOver() {
  G.state = 'over';
  ui.toast.classList.remove('show'); sayTimer = 0;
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
  countUp($('overScore'), r.s);
  $('overMult').textContent = G.scoreMult > 1 ? `x${G.scoreMult} multiplier` : '';
  $('overGpus').textContent = G.gpus.toLocaleString();
  $('overDist').textContent = `${Math.floor(G.D)} m`;
  $('overBest').textContent = save.best.toLocaleString();
  $('newBest').hidden = !r.newBest;
  $('overResults').innerHTML = resultsHtml(r);
  $('overObj').innerHTML = objHtml(r.done);
  $('again').textContent = G.level.n ? `RETRY LEVEL ${G.level.n}` : 'RUN AGAIN';
  ui.over.hidden = false; ui.hud.hidden = true;
  if (r.newBest) { sfx.fanfare(); fx.confetti(jPos.x, 3, jPos.z); }
  if (r.done.length) setTimeout(() => { sfx.chip('epic'); vib(30); }, 500);
  renderMenu();
}
function countUp(el, to) {
  const t0 = performance.now(), dur = Math.min(1200, 300 + to / 50);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function levelWon() {
  G.state = 'won';
  const ws = $('winScene'); if (!ws.getAttribute('src')) ws.src = 'assets/scenes/win.webp';
  ui.toast.classList.remove('show'); sayTimer = 0;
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
  $('winResults').innerHTML = `<div class="earned">Level bonus +${bonus}</div>` + resultsHtml(r) +
    r.done.map((m) => `<div class="mdone">✓ ${Meta.missionText(m)} <b>+${m.reward}${m.jackpot ? ' JACKPOT' : ''}</b></div>`).join('');
  const next = $('next');
  next.hidden = L.n >= Meta.LEVELS.length;
  next.textContent = `LEVEL ${L.n + 1} ▶`;
  ui.win.hidden = false; ui.hud.hidden = true;
  [0, 1, 2].forEach((i) => i < stars && setTimeout(() => { sfx.star(i); vib(25); }, 350 * i + 300));
  renderMenu();
}

let last = performance.now();
function setPaused(p) {
  if (p && G.state === 'play') { G.state = 'paused'; $('pauseObj').innerHTML = liveObjHtml(); ui.pause.hidden = false; sfx.paused = true; }
  else if (!p && G.state === 'paused') { G.state = 'play'; ui.pause.hidden = true; sfx.paused = false; last = performance.now(); }
}
function toMenu() { hideOverlays(); ui.hud.hidden = true; applyLevel(Meta.LEVELS[0]); newGame(true); renderMenu(); ui.menu.hidden = false; }

// ---------- main menu + sheets ----------
function renderMenu() {
  $('bank').textContent = save.bank.toLocaleString();
  $('gems').textContent = save.gems.toLocaleString();
  $('best').textContent = save.best.toLocaleString();
  const m = Meta.multiplier(save);
  $('menuMult').textContent = `x${m}`;
  $('menuMultNext').textContent = `Finish an objective for x${m + 1}`;
  $('objBadge').textContent = save.missions.length;
  if (!ui.sheet.hidden) renderSheet();
}

let sheet = null, storeTab = 'powerups';
function openSheet(name) { sheet = name; ui.sheet.hidden = false; renderSheet(); }
function renderSheet() {
  const title = { store: 'Store', objectives: 'Objectives', levels: 'Levels', stats: 'Stats', help: 'How to play', settings: 'Settings' }[sheet];
  $('sheetTitle').textContent = title;
  $('sBank').textContent = save.bank.toLocaleString();
  $('sGems').textContent = save.gems.toLocaleString();
  $('storeTabs').hidden = sheet !== 'store';
  for (const t of $('storeTabs').children) t.classList.toggle('on', t.dataset.tab === storeTab);
  const body = $('sheetBody');
  const buy = (key, label, cost, disabled = false, gem = false) =>
    `<button data-buy="${key}" ${disabled || (gem ? save.gems : save.bank) < cost ? 'disabled' : ''}>${label}</button>`;
  if (sheet === 'store' && storeTab === 'powerups') {
    body.innerHTML = `<p class="hint">Upgrade power-ups so they last longer.</p>` + Object.entries(Meta.UPGRADES).map(([k, u]) => {
      const lv = save.up[k], cost = Meta.UPGRADE_COST[lv], max = lv >= 5;
      return `<div class="upg"><i>${u.icon}</i><div><b>${u.name}</b><small>${u.what}${u.base ? ` · ${Meta.duration(save, k).toFixed(1)}s` : ''}</small>
        <div class="pips">${[0, 1, 2, 3, 4].map((i) => `<s class="${i < lv ? 'on' : ''}"></s>`).join('')}</div></div>
        ${buy(`up:${k}`, max ? 'MAX' : `💚 ${cost.toLocaleString()}`, cost, max)}</div>`;
    }).join('');
  } else if (sheet === 'store' && storeTab === 'abilities') {
    const lv = save.meterUp, cost = Meta.METER_UP_COST[lv], max = lv >= 5;
    body.innerHTML = `<p class="hint">Grab GPUs to fill the power meter, then double-tap (or press E) to fire your ability.</p>` +
      Object.entries(Meta.ABILITIES).map(([k, a]) => {
        const own = save.abilities.includes(k), on = save.ability === k;
        return `<div class="upg${on ? ' sel' : ''}"><i>${a.icon}</i><div><b>${a.name}</b><small>${a.what}</small></div>
          ${own ? `<button data-buy="ab:${k}" ${on ? 'disabled' : ''}>${on ? 'SELECTED' : 'SELECT'}</button>` : buy(`ab:${k}`, `💚 ${a.cost.toLocaleString()}`, a.cost)}</div>`;
      }).join('') +
      `<div class="upg"><i>⚡</i><div><b>Power Meter</b><small>Fills faster · ${Meta.meterNeed(save)} GPUs to fill</small>
        <div class="pips">${[0, 1, 2, 3, 4].map((i) => `<s class="${i < lv ? 'on' : ''}"></s>`).join('')}</div></div>
        ${buy('meter', max ? 'MAX' : `💚 ${cost.toLocaleString()}`, cost, max)}</div>`;
  } else if (sheet === 'store') {
    body.innerHTML = Object.entries(Meta.UTILITIES).map(([k, u]) => {
      const have = k === 'gem' ? save.gems : k === 'head' ? save.heads : save.megas;
      return `<div class="upg"><i>${u.icon}</i><div><b>${u.name}</b><small>${u.what}</small><small class="own">You have ${have}</small></div>
        ${buy(`ut:${k}`, `💚 ${u.cost.toLocaleString()}`, u.cost)}</div>`;
    }).join('');
  } else if (sheet === 'objectives') {
    body.innerHTML = objHtml();
  } else if (sheet === 'levels') {
    const totalStars = Object.values(save.stars).reduce((a, b) => a + b, 0);
    body.innerHTML = `<p class="hint">Beat each level's distance. Stars: finish, grab the GPU target, no stumbles. <b>${totalStars}/${Meta.LEVELS.length * 3}</b></p><div class="levels">` +
      Meta.LEVELS.map((L) => {
        const locked = L.n > save.unlocked, st = save.stars[L.n] ?? 0;
        return `<button class="lvl${locked ? ' locked' : ''}" data-level="${L.n}" style="--a:${L.theme.accent}" ${locked ? 'disabled' : ''}>
          <b>${locked ? '🔒' : L.n}</b><span>${L.name}</span><em>${'★'.repeat(st)}${'☆'.repeat(3 - st)}</em></button>`;
      }).join('') + '</div>';
  } else if (sheet === 'stats') {
    const T = save.totals;
    body.innerHTML = `<div class="stats grid2">
      <div><small>High score</small><b>${save.best.toLocaleString()}</b></div><div><small>Multiplier</small><b>x${Meta.multiplier(save)}</b></div>
      <div><small>Runs</small><b>${T.runs.toLocaleString()}</b></div><div><small>Total distance</small><b>${T.dist.toLocaleString()} m</b></div>
      <div><small>GPUs grabbed</small><b>${T.gpus.toLocaleString()}</b></div><div><small>Ziplines ridden</small><b>${T.zips.toLocaleString()}</b></div>
      <div><small>Objectives</small><b>${save.missionsDone}</b></div><div><small>Level stars</small><b>${Object.values(save.stars).reduce((a, b) => a + b, 0)}</b></div></div>`;
  } else if (sheet === 'settings') {
    body.innerHTML = `<div class="upg"><i>${sfx.muted ? '🔇' : '🔊'}</i><div><b>Sound</b><small>Music and effects</small></div><button data-buy="mute">${sfx.muted ? 'TURN ON' : 'TURN OFF'}</button></div>`;
  } else {
    body.innerHTML = `<div class="help">
      <p><kbd>←</kbd><kbd>→</kbd> or swipe: turn at junctions, change lanes, lean on ziplines</p>
      <p><kbd>↑</kbd> or swipe up / tap: jump barriers and gaps</p>
      <p><kbd>↓</kbd> or swipe down: slide under banners</p>
      <p><kbd>E</kbd> or double-tap: fire your ability when the power meter is full</p>
      <p>Stumble once and Liz closes in. Stumble again before she drops back and she bonks you.</p>
      <p>Finish objectives to raise your score multiplier. Spend 💎 gems to save yourself after a crash.</p></div>`;
  }
}
$('sheetClose').addEventListener('click', () => { ui.sheet.hidden = true; sheet = null; });
$('storeTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { storeTab = b.dataset.tab; renderSheet(); } });
for (const b of document.querySelectorAll('[data-sheet]')) b.addEventListener('click', () => { sfx.unlock(); openSheet(b.dataset.sheet); });
$('multCard').addEventListener('click', () => openSheet('objectives'));
$('settingsBtn').addEventListener('click', () => openSheet('settings'));
$('sheetBody').addEventListener('click', (e) => {
  const lv = e.target.closest('[data-level]');
  if (lv && !lv.disabled) { startRun(+lv.dataset.level); return; }
  const b = e.target.closest('[data-buy]');
  if (!b || b.disabled) return;
  const [kind, k] = b.dataset.buy.split(':');
  sfx.unlock();
  if (kind === 'mute') { toggleMute(); renderSheet(); return; }
  if (kind === 'up') { const c = Meta.UPGRADE_COST[save.up[k]]; if (save.bank < c) return; save.bank -= c; save.up[k]++; }
  else if (kind === 'meter') { const c = Meta.METER_UP_COST[save.meterUp]; if (save.bank < c) return; save.bank -= c; save.meterUp++; }
  else if (kind === 'ab') {
    if (!save.abilities.includes(k)) { const c = Meta.ABILITIES[k].cost; if (save.bank < c) return; save.bank -= c; save.abilities.push(k); }
    save.ability = k;
  } else if (kind === 'ut') {
    const c = Meta.UTILITIES[k].cost; if (save.bank < c) return; save.bank -= c;
    if (k === 'gem') save.gems++; else if (k === 'head') save.heads++; else save.megas++;
  }
  Meta.persist(save);
  sfx.power(); vib(30);
  renderMenu(); renderSheet();
});
$('playBtn').addEventListener('click', () => startRun(0));

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
  if (G.state === 'revive') { if (k === 'enter' || k === ' ') revive(); if (k === 'escape') declineRevive(); return; }
  if (G.state === 'menu') { if (k === 'enter' && ui.sheet.hidden) startRun(0); if (k === 'escape') ui.sheet.hidden = true; return; }
  if (G.state === 'over') { if (k === 'enter' || k === ' ') $('again').click(); return; }
  if (G.state === 'won') { if (k === 'enter' || k === ' ') $(G.level.n < Meta.LEVELS.length ? 'next' : 'winMenu').click(); return; }
  if (k === 'p' || k === 'escape') { setPaused(G.state === 'play'); return; }
  if (k === 'm') { toggleMute(); return; }
  if (k === 'e' || k === 'shift') { useMeter(); return; }
  if (k === 'h') { useHead(save.megas > 0 ? 'mega' : 'head'); return; }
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
  if (touch && !touch.done && performance.now() - touch.at < 250 && G.state === 'play') {
    const now = performance.now();
    if (G.tutWait === 'meter' || (G.meterFull && now - G.lastTap < 320)) useMeter(); else jump();
    G.lastTap = now;
  }
  touch = null;
}, { passive: true });

function toggleMute() {
  sfx.setMuted(!sfx.muted);
  localStorage.setItem('rjr-mute', sfx.muted ? '1' : '0');
  $('pauseMute').textContent = sfx.muted ? 'Sound: off' : 'Sound: on';
}
$('pauseMute').textContent = sfx.muted ? 'Sound: off' : 'Sound: on';
$('pauseMute').addEventListener('click', toggleMute);
$('meter').addEventListener('click', useMeter);
$('useHead').addEventListener('click', () => useHead('head'));
$('useMega').addEventListener('click', () => useHead('mega'));
$('overStore').addEventListener('click', () => { toMenu(); storeTab = 'powerups'; openSheet('store'); });
$('again').addEventListener('click', () => startRun(G.level.n));
$('overMenu').addEventListener('click', toMenu);
$('winMenu').addEventListener('click', toMenu);
$('next').addEventListener('click', () => startRun(G.level.n + 1));
$('resume').addEventListener('click', () => setPaused(false));
$('quit').addEventListener('click', toMenu);
$('pauseBtn').addEventListener('click', () => setPaused(true));
$('reviveYes').addEventListener('click', revive);
$('reviveNo').addEventListener('click', declineRevive);
const shareText = () => G.state === 'won'
  ? `I beat Level ${G.level.n} of Run Jensen Run with ${score().toLocaleString()} points and ${G.gpus} GPUs, and Liz never caught me. 🏃‍♂️💚 Beat that:`
  : `I scored ${score().toLocaleString()} in Run Jensen Run: ${Math.floor(G.D).toLocaleString()} m and ${G.gpus} GPUs${G.cut?.type === 'caught' ? ` before ${G.catcher === 'boss' ? 'The Boss' : 'Liz'} got me` : ''}. 🏃‍♂️💚 Beat that:`;
for (const id of ['xShare', 'winX']) $(id).addEventListener('click', () => {
  const url = location.origin + location.pathname;
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(shareText())}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
  count('xshares');
});
for (const id of ['share', 'winShare']) $(id).addEventListener('click', async () => {
  const url = location.origin + location.pathname;
  const text = shareText();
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
window.__sheet = openSheet;
window.__tut = () => G.tutWait;
window.__die = (r) => { if (r === 'caught') { G.stumbleT = 1; stumble(); } else die(r); };
document.body.classList.add('ready');

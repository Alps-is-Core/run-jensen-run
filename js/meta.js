// Progression and rewards: levels, stars, GPU bank, missions, upgrades,
// mystery chips, power meter, gems and head starts. Saved in localStorage.

const KEY = 'rjr-save-v1';
const today = () => new Date().toISOString().slice(0, 10);
const rand = (a, b) => Math.round(a + Math.random() * (b - a));
const pick = (a) => a[(Math.random() * a.length) | 0];

// ---------- levels ----------
const NAMES = ['Garage Startup', 'Data Center', 'Server Farm', 'Chip Fab', 'Crypto Mine', 'Supercomputer',
  'Keynote Stage', 'Neon City', 'Cloud Region', 'Quantum Lab', 'Mars Colony', 'The Trillion Club'];
const THEMES = [
  ['#76b900', '#1d2127', '#3fa9ff', '#20380f', '#06090c'],
  ['#19d3ff', '#1b2229', '#76b900', '#0e3340', '#05090d'],
  ['#c6ff00', '#20241c', '#ff8a1f', '#34400a', '#07090a'],
  ['#ffc400', '#24211a', '#ffffff', '#3d3008', '#0b0906'],
  ['#ff8a1f', '#261d18', '#ffc400', '#3d2008', '#0c0705'],
  ['#9b5cff', '#1f1b29', '#19d3ff', '#28183f', '#08060d'],
  ['#ff3fd2', '#261a24', '#ffffff', '#3d0f33', '#0c050b'],
  ['#00ffb3', '#172420', '#ff3fd2', '#06402e', '#040a08'],
  ['#bfefff', '#1b2228', '#76b900', '#26363d', '#06090c'],
  ['#ff3b3b', '#271a1a', '#19d3ff', '#400c0c', '#0d0505'],
  ['#ff6a2b', '#2c1a14', '#ffd9a0', '#45180a', '#120604'],
  ['#ffd700', '#22201a', '#76b900', '#3d3500', '#0a0904'],
];
export const LEVELS = NAMES.map((name, i) => ({
  n: i + 1, name,
  theme: { accent: THEMES[i][0], rack: THEMES[i][1], led: THEMES[i][2], dim: THEMES[i][3] },
  fog: THEMES[i][4],
  goal: 600 + i * 300,
  base: 12.5 + i * 0.6,
  max: Math.min(31, 22 + i * 0.8),
  bias: i * 230,
  chasers: i < 3 ? ['liz'] : i < 6 ? ['boss'] : ['liz', 'boss'],
  gpuGoal: Math.round((600 + i * 300) * 0.11),
}));
export const ENDLESS = {
  n: 0, name: 'Endless', theme: LEVELS[0].theme, fog: LEVELS[0].fog, goal: Infinity,
  base: 13, max: 30, bias: 0, chasers: ['liz', 'boss'], gpuGoal: 0,
};

// ---------- upgrades ----------
export const UPGRADES = {
  jacket: { icon: '🧥', name: 'Leather Jacket', what: 'Smash through everything', base: 7 },
  rocket: { icon: '🚀', name: "Elon's Rocket", what: 'Fly over the track', base: 4.5 },
  deal: { icon: '🤝', name: "Trump's Deal", what: '2x GPUs', base: 9 },
  magnet: { icon: '🧲', name: 'CUDA Magnet', what: 'Pull in every GPU', base: 9 },
  luck: { icon: '🍀', name: 'Lucky Chips', what: 'More golden GPUs, better chips', base: 0 },
  value: { icon: '💠', name: 'GPU Value', what: 'Red GPUs worth 2, blue GPUs worth 3', base: 0 },
  score: { icon: '✖️', name: 'Score Boost', what: '+1 score multiplier per level', base: 0 },
};
export const UPGRADE_COST = [300, 750, 1600, 3200, 6500];

// ---------- power meter abilities, utilities, gems ----------
// The power meter fills as you grab GPUs; when full, double-tap (or E) fires the chosen ability.
export const ABILITIES = {
  jacket: { icon: '🧥', name: 'Leather Jacket', what: 'Smash through everything', cost: 0 },
  magnet: { icon: '🧲', name: 'CUDA Magnet', what: 'Pull in every GPU', cost: 0 },
  deal: { icon: '🤝', name: "Trump's Deal", what: 'Double GPUs', cost: 2500 },
  rocket: { icon: '🚀', name: "Elon's Rocket", what: 'Fly over everything', cost: 6000 },
};
export const METER_UP_COST = [500, 1200, 2600, 5000, 9000];
export const meterNeed = (save) => Math.round(60 * (1 - 0.1 * save.meterUp)); // GPUs to fill the meter
export const UTILITIES = {
  head: { icon: '🚀', name: 'Head Start', what: 'Blast off 1,000 m at the start of a run', cost: 1000 },
  mega: { icon: '☄️', name: 'Mega Head Start', what: 'Blast off 2,500 m', cost: 2500 },
  gem: { icon: '💎', name: 'Gem', what: 'Spend gems to save yourself after a crash', cost: 750 },
};
// Save Me costs 1, 2, 4, 8... gems within one run
export const saveMeCost = (n) => 2 ** n;
// Score multiplier: +1 for every objective completed (and +1 per Score Boost upgrade)
export const multiplier = (save) => 1 + save.missionsDone + save.up.score;
export const objectivesToNext = () => 1;
export const duration = (save, k) => UPGRADES[k].base * (1 + 0.25 * save.up[k]);

// ---------- missions ----------
const MISSIONS = [
  { type: 'gpus_run', tiers: [60, 120, 220, 350, 500], text: (n) => `Grab ${n} GPUs in one run` },
  { type: 'dist_run', tiers: [500, 1000, 1800, 3000, 4500], text: (n) => `Run ${n} m in one run` },
  { type: 'jumps', tiers: [20, 50, 100, 200, 350], text: (n) => `Jump ${n} times` },
  { type: 'slides', tiers: [15, 40, 80, 150, 250], text: (n) => `Slide ${n} times` },
  { type: 'powers', tiers: [3, 8, 15, 25, 40], text: (n) => `Grab ${n} power-ups` },
  { type: 'golds', tiers: [3, 8, 15, 30, 50], text: (n) => `Grab ${n} golden GPUs` },
  { type: 'chips', tiers: [2, 5, 10, 20, 35], text: (n) => `Open ${n} mystery chips` },
  { type: 'combo', tiers: [2, 3, 4, 5, 5], text: (n) => `Reach a x${n} combo` },
  { type: 'clean', tiers: [300, 700, 1300, 2000, 3000], text: (n) => `Run ${n} m without stumbling` },
  { type: 'turns', tiers: [10, 25, 50, 90, 150], text: (n) => `Make ${n} turns` },
  { type: 'zips', tiers: [2, 5, 10, 20, 35], text: (n) => `Ride ${n} ziplines` },
  { type: 'meter', tiers: [2, 5, 10, 20, 35], text: (n) => `Fill the power meter ${n} times` },
];
// "best in one run" missions track a max; the rest add up across runs
const PER_RUN = new Set(['gpus_run', 'dist_run', 'combo', 'clean']);

function newMission(save, avoid = []) {
  const opts = MISSIONS.filter((m) => !avoid.includes(m.type));
  const m = pick(opts);
  const tier = Math.min(4, save.missionTier[m.type] ?? 0);
  const target = m.tiers[tier];
  // variable reward: a random amount, sometimes a big one
  let reward = rand(120, 260) * (tier + 1);
  let jackpot = false;
  if (Math.random() < 0.15) { reward *= 3; jackpot = true; }
  return { type: m.type, target, tier, progress: 0, reward, jackpot };
}
export const missionText = (ms) => MISSIONS.find((m) => m.type === ms.type).text(ms.target);

// ---------- mystery chips (variable rewards) ----------
export const RARITY = {
  common: { label: 'Common', color: '#cfd6dd' },
  rare: { label: 'Rare', color: '#3fa9ff' },
  epic: { label: 'Epic', color: '#b36bff' },
  legendary: { label: 'LEGENDARY', color: '#ffc400' },
};
export function rollChip(save) {
  const luck = save.up.luck;
  const r = Math.random() * 100;
  const leg = 2 + luck * 0.8, epic = 10 + luck * 2, rare = 28 + luck * 2;
  if (r < leg) return { rarity: 'legendary', gpus: rand(900, 1500), power: null, gems: 1 };
  if (r < leg + epic) return { rarity: 'epic', gpus: rand(220, 450), power: pick(['jacket', 'rocket', 'magnet']) };
  if (r < leg + epic + rare) return Math.random() < 0.5
    ? { rarity: 'rare', gpus: rand(70, 140), power: null }
    : { rarity: 'rare', gpus: rand(20, 50), power: pick(['jacket', 'rocket', 'deal', 'magnet']) };
  return { rarity: 'common', gpus: rand(10, 45), power: null };
}

// ---------- save ----------
export function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { s = {}; }
  const save = {
    bank: 0, best: +(localStorage.getItem('rjr-best') || 0), unlocked: 1, stars: {}, runs: 0,
    up: { jacket: 0, rocket: 0, deal: 0, magnet: 0, luck: 0, value: 0, score: 0 },
    missions: [], missionTier: {}, missionsDone: 0,
    streak: 0, lastDay: '', gems: 3, ability: 'jacket', abilities: ['jacket', 'magnet'], meterUp: 0, heads: 0, megas: 0,
    totals: { runs: 0, gpus: 0, dist: 0, zips: 0 }, ...s,
  };
  save.totals = { runs: 0, gpus: 0, dist: 0, zips: 0, ...save.totals };
  // people who already played before the tutorial existed don't need it
  if (save.tutorialDone === undefined) save.tutorialDone = save.runs > 0;
  save.up = { jacket: 0, rocket: 0, deal: 0, magnet: 0, luck: 0, value: 0, score: 0, ...save.up };
  while (save.missions.length < 3) save.missions.push(newMission(save, save.missions.map((m) => m.type)));
  return save;
}
export function persist(save) { localStorage.setItem(KEY, JSON.stringify(save)); }

// Feed run stats into missions; returns the missions finished just now.
export function trackMissions(save, stats) {
  const done = [];
  save.missions = save.missions.map((m) => {
    const v = stats[m.type] ?? 0;
    m.progress = PER_RUN.has(m.type) ? Math.max(m.progress, v) : m.progress + v;
    if (m.progress >= m.target) {
      done.push(m);
      save.bank += m.reward;
      save.missionsDone++;
      save.missionTier[m.type] = (save.missionTier[m.type] ?? 0) + 1;
      return null;
    }
    return m;
  }).filter(Boolean);
  while (save.missions.length < 3) save.missions.push(newMission(save, save.missions.map((m) => m.type)));
  persist(save);
  return done;
}
// Live check during a run (does not save): which missions would complete with these stats?
export function wouldComplete(save, stats, shown) {
  return save.missions.filter((m) => !shown.has(m) && (PER_RUN.has(m.type) ? Math.max(m.progress, stats[m.type] ?? 0) : m.progress + (stats[m.type] ?? 0)) >= m.target);
}

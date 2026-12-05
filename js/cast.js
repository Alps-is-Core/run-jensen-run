// The six characters as camera-facing sprites drawn with ChatGPT.
// Each has: root (Object3D), pose(mode, phase, t), setFx(kind, t), has(frame).
import * as THREE from 'three';
import { Builder, MAT, canvasTex } from './builder.js';

const CORE = ['runA', 'runB', 'jump', 'slide'];
const EXTRA = {
  jensen: ['dizzy', 'cheer', 'stumble', 'fall'],
  trump: ['shock', 'cheer'],
  elon: ['facepalm', 'cheer'],
  ace: ['cheer', 'shock'],
  liz: ['windup', 'bonk', 'laugh'],
  boss: ['gotcha'],
};
export const NAMES = Object.keys(EXTRA);
// optional frames that live with the core sprites
const HANG = ['hangA', 'hangB'];
const SWING = { jensen: 0, ace: 1.7, trump: 3.1, elon: 4.6 };   // each rider swings out of step
const HEIGHT = { jensen: 2.2, trump: 2.0, elon: 2.05, ace: 1.95, liz: 2.45, boss: 2.35 };
// frame height relative to the character's standing height
const REL = { hangA: 1.18, hangB: 1.1, front: 1, cheer: 1.08, shock: 1, facepalm: 1, dizzy: 0.62, stumble: 0.95, fall: 1.02, windup: 1.3, bonk: 1.05, laugh: 1, gotcha: 1.08 };
// if a frame is missing, use the next one that exists
const FALLBACK = {
  jump: ['runA'], slide: ['runA'], runB: ['runA'],
  hangA: ['jump'], hangB: ['hangA', 'jump'],
  cheer: ['front', 'jump'], shock: ['front', 'runA'], facepalm: ['front', 'runA'], dizzy: ['jump'], stumble: ['jump'],
  fall: ['jump'], windup: ['front', 'runA'], bonk: ['front', 'runA'], laugh: ['front', 'runA'], gotcha: ['front', 'runA'], front: ['runA'],
};

const loader = new THREE.TextureLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

const shadowMat = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }),
  transparent: true, depthWrite: false,
});
const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2);

function makeRocket() {
  const b = new Builder();
  b.cyl(0.28, 1.8, 0, 0, 0, '#eef0f2', Math.PI / 2, 0, 0);
  b.cone(0.28, 0.6, 0, 0, -1.2, '#d0142f', -Math.PI / 2, 0, 0);
  b.box(0.04, 0.5, 0.4, 0, 0.3, 0.75, '#d0142f');
  b.box(0.5, 0.04, 0.4, 0, -0.05, 0.75, '#d0142f');
  b.box(0.3, 0.06, 0.6, 0, 0.27, -0.2, '#202226');
  const g = new THREE.Group();
  g.add(new THREE.Mesh(b.geometry(), MAT.solid));
  const fb = new Builder();
  fb.cone(0.22, 0.9, 0, 0, 1.3, '#ffb21f', Math.PI / 2, 0, 0);
  fb.cone(0.12, 0.6, 0, 0, 1.2, '#fff3a8', Math.PI / 2, 0, 0);
  const flame = new THREE.Mesh(fb.geometry(), MAT.glow);
  g.add(flame);
  g.userData.flame = flame;
  return g;
}
function makeShield() {
  return new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2),
    new THREE.MeshBasicMaterial({ color: '#76b900', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
}

async function spriteChar(name, scene, later) {
  const H = HEIGHT[name];
  // Only the first running frame blocks loading. The second running frame is the first
  // one mirrored (except Liz, whose gavel must stay in one hand), and everything else
  // streams in the background while the menu is up; missing frames fall back meanwhile.
  const runA = await load(`assets/sprites/${name}-runA.webp`);
  const baseH = runA.image.height;
  const frames = {};
  const add = (f, t, h) => {
    t.colorSpace = THREE.SRGBColorSpace;
    frames[f] = { mat: new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.08 }), w: h * t.image.width / t.image.height, h };
  };
  add('runA', runA, H);
  // mirror the picture itself (a negative sprite scale gets culled by the renderer, so the
  // runner would vanish on every other step)
  const mir = runA.clone();
  mir.repeat.x = -1; mir.offset.x = 1; mir.needsUpdate = true;
  frames.runB = { ...frames.runA, mat: new THREE.SpriteMaterial({ map: mir, transparent: true, alphaTest: 0.08 }) };
  const core = name === 'liz' ? ['runB', 'jump', 'slide'] : ['jump', 'slide'];
  later.hi.push(...core.map((f) => () => load(`assets/sprites/${name}-${f}.webp`).then((t) => add(f, t, H * t.image.height / baseH), () => {})));
  later.lo.push(
    () => load(`assets/fronts/${name}.webp`).then((t) => add('front', t, H * (REL.front ?? 1)), () => {}),
    ...(name === 'liz' || name === 'boss' ? [] : HANG.map((f) => () => load(`assets/sprites/${name}-${f}.webp`).then((t) => add(f, t, H * (REL[f] ?? 1)), () => {}))),
    ...EXTRA[name].map((f) => () => load(`assets/anim/${name}-${f}.webp`).then((t) => add(f, t, H * (REL[f] ?? 1)), () => {})),
  );
  const resolve = (f) => {
    if (frames[f]) return f;
    for (const alt of FALLBACK[f] ?? []) if (frames[alt]) return alt;
    return 'runA';
  };

  const root = new THREE.Group();
  const sprite = new THREE.Sprite(frames.runA.mat);
  sprite.center.set(0.5, 0.02);
  root.add(sprite);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  scene.add(root, shadow);
  let cur = null, rocket = null, shield = null;
  const show = (f) => {
    f = resolve(f);
    if (cur === f) return;
    cur = f;
    sprite.material = frames[f].mat;
    sprite.scale.set(frames[f].w, frames[f].h, 1);
  };
  show('runA');
  return {
    name, root, sprite, H,
    has: (f) => !!frames[f],
    // height of the hanging frame: hands are at the top of the sprite
    hangH: () => frames[resolve('hangA')].h,
    pose(mode, ph, t) {
      let f = mode, bob = 0, squash = 1;
      if (mode === 'run' || mode === 'gavel') {
        const s = Math.sin(ph * 1.3);
        f = s > 0 ? 'runA' : 'runB';
        bob = Math.abs(s) * 0.07;
        squash = 1 - Math.abs(Math.cos(ph * 1.3)) * 0.03;
      } else if (mode === 'ride' || mode === 'caught') f = 'jump';
      else if (mode === 'hang') f = 'hangA';   // one pose; the swing comes from rotation, so the legs never jump
      else if (mode === 'idle') { f = 'front'; bob = Math.abs(Math.sin(t * 2)) * 0.03; }
      else if (mode === 'cheer') { bob = Math.abs(Math.sin(t * 7)) * 0.35; }
      else if (mode === 'laugh') { squash = 1 + Math.sin(t * 16) * 0.025; }
      else if (mode === 'dizzy') { sprite.material.rotation = Math.sin(t * 5) * 0.06; }
      show(f);
      if (mode !== 'dizzy') sprite.material.rotation = mode === 'stumble' ? Math.sin(t * 30) * 0.05 : 0;
      const fr = frames[cur];
      if (mode === 'hang') {
        // pendulum: pivot at the hands (top of the sprite), slow sway plus a soft bounce on the cable
        sprite.center.set(0.5, 0.97);
        // swing on the clock only (never the run phase, which races ahead and makes them shake)
        const k = SWING[name] ?? 0;
        sprite.material.rotation = Math.sin(t * 2.1 + k) * 0.085 + Math.sin(t * 3.7 + k * 2) * 0.015;
        sprite.position.y = fr.h * 0.97 + Math.sin(t * 4.2 + k) * 0.025;
        sprite.scale.set(fr.w, fr.h, 1);
      } else {
        sprite.center.set(0.5, 0.02);
        sprite.position.y = bob + (mode === 'ride' ? 0.3 : 0);
        sprite.scale.set(fr.w * (2 - squash), fr.h * squash, 1);
      }
      const p = root.position;
      shadow.position.set(p.x, 0.03, p.z);
      shadow.visible = p.y > -0.2 && root.visible && mode !== 'hang';
      shadow.scale.setScalar((H / 2) / (1 + Math.max(0, p.y + bob) * 0.3));
    },
    setFx(kind, t = 0) {
      if (kind === 'rocket' && !rocket) { rocket = makeRocket(); rocket.position.set(0, 0.25, 0); root.add(rocket); }
      if (kind === 'jacket' && !shield) { shield = makeShield(); shield.position.y = 1.0; root.add(shield); }
      if (rocket) { rocket.visible = kind === 'rocket'; rocket.userData.flame.scale.z = 0.8 + Math.sin(t * 40) * 0.25; }
      if (shield) { shield.visible = kind === 'jacket'; shield.scale.setScalar(1 + Math.sin(t * 6) * 0.05); }
    },
  };
}

export async function makeCast(scene, onProgress) {
  let done = 0;
  const later = { hi: [], lo: [] };
  const list = await Promise.all(NAMES.map((n) => spriteChar(n, scene, later).then((c) => { onProgress?.(++done / NAMES.length); return c; })));
  // stream the rest: run frames first, then portraits, rope and cutscene frames
  const queue = [...later.hi, ...later.lo];
  let i = 0;
  const worker = async () => { while (i < queue.length) await queue[i++](); };
  for (let k = 0; k < 6; k++) worker();
  return Object.fromEntries(list.map((c) => [c.name, c]));
}

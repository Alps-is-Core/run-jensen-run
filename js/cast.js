// The four characters, each with: root (Object3D), pose(mode, phase, t), setFx(kind, t).
import * as THREE from 'three';
import { makeJensen, makeTrump, makeElon, makeLiz, pose, makeRocket, makeShield } from './characters.js';
import { canvasTex } from './builder.js';

const shadowMat = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }),
  transparent: true, depthWrite: false,
});
const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2);

function wrap(ch, scene) {
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  scene.add(ch.root, shadow);
  let rocket = null, shield = null;
  return {
    root: ch.root,
    pose(mode, ph, t) {
      pose(ch, mode, ph, t);
      const p = ch.root.position;
      shadow.position.set(p.x, 0.03, p.z);
      shadow.visible = p.y > -0.2 && ch.root.visible;
      const s = 1 / (1 + Math.max(0, p.y) * 0.3);
      shadow.scale.setScalar(s * ch.root.scale.x);
    },
    setFx(kind, t = 0) {
      if (kind === 'rocket' && !rocket) { rocket = makeRocket(); rocket.position.set(0, 0.2, 0); ch.root.add(rocket); }
      if (kind === 'jacket' && !shield) { shield = makeShield(); shield.position.y = 1.1; ch.root.add(shield); }
      if (rocket) { rocket.visible = kind === 'rocket'; rocket.userData.flame.scale.z = 0.8 + Math.sin(t * 40) * 0.25; }
      if (shield) { shield.visible = kind === 'jacket'; shield.scale.setScalar(1 + Math.sin(t * 6) * 0.05); }
    },
  };
}

// ---------- sprite cast (ChatGPT art) ----------
const FRAMES = ['runA', 'runB', 'jump', 'slide'];
const HEIGHT = { jensen: 2.2, trump: 2.0, elon: 2.05, liz: 2.45 };
const loader = new THREE.TextureLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

async function spriteChar(name, scene) {
  const texs = await Promise.all(FRAMES.map((f) => load(`assets/sprites/${name}-${f}.webp`)));
  const baseH = texs[0].image.height;
  const frames = {};
  FRAMES.forEach((f, i) => {
    const t = texs[i];
    t.colorSpace = THREE.SRGBColorSpace;
    const h = HEIGHT[name] * (t.image.height / baseH);
    frames[f] = { mat: new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.08 }), w: h * t.image.width / t.image.height, h };
  });
  const root = new THREE.Group();
  const sprite = new THREE.Sprite(frames.runA.mat);
  sprite.center.set(0.5, 0.02);
  root.add(sprite);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  scene.add(root, shadow);
  let cur = null, rocket = null, shield = null;
  const show = (f) => {
    if (cur === f) return;
    cur = f;
    sprite.material = frames[f].mat;
    sprite.scale.set(frames[f].w, frames[f].h, 1);
  };
  show('runA');
  return {
    root,
    pose(mode, ph, t) {
      let f = 'runA', bob = 0;
      if (mode === 'run' || mode === 'gavel') { const s = Math.sin(ph * 1.3); f = s > 0 ? 'runA' : 'runB'; bob = Math.abs(s) * 0.07; }
      else if (mode === 'jump' || mode === 'ride' || mode === 'fall' || mode === 'caught') f = 'jump';
      else if (mode === 'slide') f = 'slide';
      else if (mode === 'boss' || mode === 'idle' || mode === 'cross') bob = Math.abs(Math.sin(t * 2)) * 0.03;
      show(f);
      sprite.position.y = bob + (mode === 'ride' ? 0.3 : 0);
      const p = root.position;
      shadow.position.set(p.x, 0.03, p.z);
      shadow.visible = p.y > -0.2 && root.visible;
      shadow.scale.setScalar((name === 'liz' ? 1.4 : 1.1) / (1 + Math.max(0, p.y) * 0.3));
    },
    setFx(kind, t = 0) {
      if (kind === 'rocket' && !rocket) { rocket = makeRocket(); rocket.position.set(0, 0.25, 0); root.add(rocket); }
      if (kind === 'jacket' && !shield) { shield = makeShield(); shield.position.y = 1.0; root.add(shield); }
      if (rocket) { rocket.visible = kind === 'rocket'; rocket.userData.flame.scale.z = 0.8 + Math.sin(t * 40) * 0.25; }
      if (shield) { shield.visible = kind === 'jacket'; shield.scale.setScalar(1 + Math.sin(t * 6) * 0.05); }
    },
  };
}

export async function makeCast(scene) {
  if (!new URLSearchParams(location.search).has('blocky')) {
    try {
      const [jensen, trump, elon, liz] = await Promise.all(['jensen', 'trump', 'elon', 'liz'].map((n) => spriteChar(n, scene)));
      return { jensen, trump, elon, liz };
    } catch (e) { console.warn('sprite cast failed, using blocky cast', e); }
  }
  return {
    jensen: wrap(makeJensen(), scene),
    trump: wrap(makeTrump(), scene),
    elon: wrap(makeElon(), scene),
    liz: wrap(makeLiz(), scene),
  };
}

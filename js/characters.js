// Low-poly cartoon caricatures built from boxes. No photos, no downloads:
// every character is a handful of merged meshes, so all four cost very little.
import * as THREE from 'three';
import { Builder, MAT } from './builder.js';

const F = -0.236; // front face of the head (characters face -Z)

function mesh(b) { return new THREE.Mesh(b.geometry(), MAT.solid); }

function eyes(b, opt = {}) {
  const h = opt.h ?? 0.06, y = opt.y ?? 0.32;
  b.box(0.08, h + 0.02, 0.02, -0.11, y, F, '#f4f1ea');
  b.box(0.08, h + 0.02, 0.02, 0.11, y, F, '#f4f1ea');
  b.box(0.05, h, 0.03, -0.11, y, F - 0.004, '#1b1b1b');
  b.box(0.05, h, 0.03, 0.11, y, F - 0.004, '#1b1b1b');
}
function glasses(b, frame, bottom) {
  b.box(0.46, 0.035, 0.02, 0, 0.375, F - 0.02, frame);
  for (const sx of [-1, 1]) {
    b.box(0.17, 0.016, 0.02, sx * 0.11, 0.265, F - 0.02, bottom);
    b.box(0.016, 0.11, 0.02, sx * 0.195, 0.32, F - 0.02, bottom);
    b.box(0.016, 0.11, 0.02, sx * 0.025, 0.32, F - 0.02, bottom);
    b.box(0.02, 0.03, 0.42, sx * 0.255, 0.36, -0.04, frame);
  }
}

function makeChar(cfg) {
  const c = cfg.colors;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // torso
  const t = new Builder();
  t.box(0.66, 0.74, 0.36, 0, 1.22, 0, c.top);
  t.box(0.67, 0.08, 0.37, 0, 0.88, 0, c.belt ?? c.pants);
  cfg.torso?.(t);
  body.add(mesh(t));

  const limbs = {};
  for (const side of [-1, 1]) {
    const leg = new Builder();
    if (cfg.leg) cfg.leg(leg, side);
    else leg.box(0.24, 0.82, 0.26, 0, -0.41, 0, c.pants);
    leg.box(0.26, 0.14, 0.38, 0, -0.8, -0.05, c.shoes);
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.86, 0);
    hip.add(mesh(leg));
    body.add(hip);

    const arm = new Builder();
    arm.box(0.18, 0.6, 0.22, 0, -0.28, 0, c.sleeve ?? c.top);
    arm.box(0.15, 0.15, 0.16, 0, -0.64, 0, c.skin);
    cfg.arm?.(arm, side);
    const sh = new THREE.Group();
    sh.rotation.order = 'YXZ';
    sh.position.set(side * 0.42, 1.5, 0);
    sh.add(mesh(arm));
    body.add(sh);
    limbs[side] = { hip, sh };
  }

  const h = new Builder();
  h.box(0.18, 0.12, 0.18, 0, 0.03, 0, c.skin);
  h.box(0.5, 0.52, 0.46, 0, 0.32, 0, c.skin);
  h.box(0.06, 0.13, 0.1, -0.27, 0.3, 0.02, c.skin);
  h.box(0.06, 0.13, 0.1, 0.27, 0.3, 0.02, c.skin);
  h.box(0.08, 0.11, 0.07, 0, 0.25, F - 0.03, c.nose ?? c.skin);
  cfg.head(h);
  const neck = new THREE.Group();
  neck.position.set(0, 1.6, 0);
  neck.add(mesh(h));
  body.add(neck);

  root.scale.setScalar(cfg.scale ?? 1);
  return { root, body, neck, hipL: limbs[-1].hip, hipR: limbs[1].hip, shL: limbs[-1].sh, shR: limbs[1].sh, name: cfg.name };
}

export function makeJensen() {
  const skin = '#d9a37e';
  return makeChar({
    name: 'jensen',
    colors: { skin, top: '#151516', pants: '#1c1c1f', shoes: '#0b0b0b', nose: '#cf9673' },
    torso(b) {
      b.box(0.62, 0.035, 0.3, 0, 1.585, 0, '#2e2e31');            // leather sheen
      b.box(0.44, 0.12, 0.38, 0, 1.6, 0, '#0f0f10');              // stand collar
      b.box(0.035, 0.68, 0.02, 0.05, 1.23, -0.186, '#c9ced3');    // zipper
      b.box(0.2, 0.025, 0.02, -0.17, 1.12, -0.186, '#aeb3b8', 0, 0, 0.35);
      b.box(0.2, 0.025, 0.02, 0.19, 1.12, -0.186, '#aeb3b8', 0, 0, -0.35);
      b.box(0.04, 0.4, 0.02, -0.25, 1.3, -0.186, '#2a2a2d');
      b.box(0.04, 0.4, 0.02, 0.25, 1.3, -0.186, '#2a2a2d');
    },
    arm(b, side) { b.box(0.03, 0.5, 0.23, side * 0.08, -0.28, 0, '#2b2b2e'); b.box(0.2, 0.05, 0.24, 0, -0.55, 0, '#c9ced3'); },
    head(b) {
      eyes(b, { h: 0.045, y: 0.32 });
      glasses(b, '#1f1f22', '#5e6166');
      b.box(0.2, 0.06, 0.02, 0, 0.145, F, '#7a2f2a');               // big grin
      b.box(0.16, 0.03, 0.025, 0, 0.155, F - 0.003, '#f6f2ea');
      b.box(0.12, 0.025, 0.02, -0.12, 0.2, F, '#c88d68');           // smile lines
      b.box(0.12, 0.025, 0.02, 0.12, 0.2, F, '#c88d68');
      b.box(0.12, 0.03, 0.02, -0.11, 0.41, F, '#8d9298');           // brows
      b.box(0.12, 0.03, 0.02, 0.11, 0.41, F, '#8d9298');
      // silver swept-back hair
      b.box(0.54, 0.14, 0.5, 0, 0.6, 0.02, '#c3c7cc');
      b.box(0.5, 0.13, 0.13, 0.03, 0.58, -0.2, '#dfe2e5', 0.25, 0, -0.06);
      b.box(0.22, 0.09, 0.34, -0.13, 0.68, -0.02, '#eceef0');
      b.box(0.06, 0.26, 0.38, -0.275, 0.45, 0.05, '#8f959b');
      b.box(0.06, 0.26, 0.38, 0.275, 0.45, 0.05, '#8f959b');
      b.box(0.54, 0.38, 0.09, 0, 0.42, 0.245, '#a4aab0');
    },
  });
}

export function makeTrump() {
  const navy = '#1d2c50';
  return makeChar({
    name: 'trump', scale: 1.04,
    colors: { skin: '#eb9f6d', top: navy, pants: navy, shoes: '#111', nose: '#e08f5c' },
    torso(b) {
      b.box(0.24, 0.34, 0.02, 0, 1.43, -0.186, '#f5f5f5');
      b.box(0.11, 0.66, 0.025, 0, 1.17, -0.2, '#d0142f');           // long red tie
      b.box(0.13, 0.08, 0.03, 0, 1.53, -0.2, '#a80f25');
      b.box(0.1, 0.32, 0.02, -0.15, 1.42, -0.19, '#16233f', 0, 0, -0.3);
      b.box(0.1, 0.32, 0.02, 0.15, 1.42, -0.19, '#16233f', 0, 0, 0.3);
      b.box(0.06, 0.04, 0.02, -0.22, 1.43, -0.195, '#c8102e');      // flag pin
      b.box(0.025, 0.02, 0.025, -0.24, 1.44, -0.197, '#1b3b8f');
      b.box(0.78, 0.1, 0.4, 0, 1.56, 0, navy);                       // broad shoulders
    },
    head(b) {
      eyes(b, { h: 0.025, y: 0.31 });
      b.box(0.13, 0.04, 0.02, -0.11, 0.38, F, '#d8b25b');
      b.box(0.13, 0.04, 0.02, 0.11, 0.38, F, '#d8b25b');
      b.box(0.12, 0.06, 0.035, 0, 0.14, F - 0.01, '#b6604a');        // pursed lips
      b.box(0.08, 0.03, 0.02, -0.15, 0.18, F, '#d98a5a');
      b.box(0.08, 0.03, 0.02, 0.15, 0.18, F, '#d98a5a');
      // the hair
      b.box(0.58, 0.16, 0.56, 0, 0.62, 0.02, '#f0cf72');
      b.box(0.6, 0.15, 0.22, 0.04, 0.6, -0.22, '#f8e3a0', 0.15, 0, -0.08);
      b.box(0.3, 0.1, 0.2, 0.18, 0.66, -0.26, '#fbe9b4', 0.3, 0, -0.2);
      b.box(0.09, 0.3, 0.46, -0.29, 0.46, 0.03, '#e3b856');
      b.box(0.09, 0.3, 0.46, 0.29, 0.46, 0.03, '#e3b856');
      b.box(0.58, 0.36, 0.1, 0, 0.44, 0.26, '#e3b856');
    },
  });
}

export function makeElon() {
  return makeChar({
    name: 'elon', scale: 1.07,
    colors: { skin: '#e8c0a3', top: '#18181a', pants: '#18181a', shoes: '#0c0c0c', nose: '#dcae8e' },
    torso(b) {
      b.box(0.22, 0.32, 0.02, 0, 1.43, -0.186, '#f3f3f3');
      b.box(0.06, 0.5, 0.025, 0, 1.3, -0.2, '#0a0a0a');
      b.box(0.1, 0.3, 0.02, -0.14, 1.42, -0.19, '#101012', 0, 0, -0.3);
      b.box(0.1, 0.3, 0.02, 0.14, 1.42, -0.19, '#101012', 0, 0, 0.3);
      b.box(0.08, 0.08, 0.02, 0.2, 1.38, -0.19, '#d9d9d9', 0, 0, 0.78); // tiny X pin
    },
    head(b) {
      eyes(b, { h: 0.04, y: 0.31 });
      b.box(0.13, 0.03, 0.02, -0.11, 0.39, F, '#4a3426', 0, 0, 0.08);
      b.box(0.13, 0.03, 0.02, 0.11, 0.39, F, '#4a3426', 0, 0, -0.08);
      b.box(0.14, 0.03, 0.02, 0.02, 0.14, F, '#8a4a3e', 0, 0, 0.1);  // smirk
      b.box(0.52, 0.1, 0.5, 0, 0.6, 0.01, '#4a3426');
      b.box(0.5, 0.1, 0.1, 0, 0.56, -0.21, '#5a4031');
      b.box(0.045, 0.2, 0.4, -0.27, 0.47, 0.04, '#3e2b1f');
      b.box(0.045, 0.2, 0.4, 0.27, 0.47, 0.04, '#3e2b1f');
      b.box(0.5, 0.3, 0.07, 0, 0.44, 0.24, '#3e2b1f');
    },
  });
}

export function makeLiz() {
  const blue = '#1f63d8';
  return makeChar({
    name: 'liz', scale: 1.32,
    colors: { skin: '#efc5aa', top: blue, pants: '#f4f4f4', shoes: '#d0142f', nose: '#e3b398' },
    torso(b) {
      b.box(0.2, 0.32, 0.02, 0, 1.43, -0.186, '#111');
      b.box(0.92, 0.14, 0.42, 0, 1.57, 0, blue);                     // giant shoulder pads
      b.box(0.11, 0.11, 0.03, -0.19, 1.4, -0.2, '#f2c230', 0, 0, 0.785); // sheriff star
      b.box(0.11, 0.11, 0.03, -0.19, 1.4, -0.2, '#ffd84a');
      b.box(0.68, 0.06, 0.38, 0, 0.94, 0, '#ff7ab8');                // pink tutu
      b.box(0.8, 0.07, 0.48, 0, 0.88, 0, '#ff9acb');
    },
    leg(b) {                                                          // candy-stripe pants
      for (let i = 0; i < 6; i++) b.box(0.25, 0.137, 0.27, 0, -0.07 - i * 0.137, 0, i % 2 ? '#f4f4f4' : '#e0263f');
    },
    arm(b, side) {
      if (side === 1) {                                               // the gavel
        b.box(0.05, 0.05, 0.62, 0, -0.66, -0.3, '#7a4a22');
        b.box(0.36, 0.17, 0.17, 0, -0.66, -0.62, '#5e3518');
        b.box(0.04, 0.18, 0.18, -0.12, -0.66, -0.62, '#f2c230');
        b.box(0.04, 0.18, 0.18, 0.12, -0.66, -0.62, '#f2c230');
      }
    },
    head(b) {
      eyes(b, { h: 0.06, y: 0.31 });
      glasses(b, '#a9aeb3', '#a9aeb3');
      b.box(0.13, 0.035, 0.02, -0.11, 0.41, F, '#8a7a5a', 0, 0, -0.3); // angry brows
      b.box(0.13, 0.035, 0.02, 0.11, 0.41, F, '#8a7a5a', 0, 0, 0.3);
      b.box(0.13, 0.09, 0.02, 0, 0.14, F, '#5a1f1f');                  // shouting
      // ash blonde bob
      b.box(0.54, 0.12, 0.52, 0, 0.6, 0.02, '#d8cba8');
      b.box(0.5, 0.1, 0.08, 0, 0.53, -0.235, '#e2d7b8');
      b.box(0.08, 0.36, 0.48, -0.285, 0.38, 0.02, '#c9b98f');
      b.box(0.08, 0.36, 0.48, 0.285, 0.38, 0.02, '#c9b98f');
      b.box(0.54, 0.4, 0.08, 0, 0.38, 0.255, '#c9b98f');
      // oversized sheriff hat
      b.box(0.92, 0.04, 0.76, 0, 0.69, 0, '#8a5a2b');
      b.box(0.14, 0.04, 0.74, -0.48, 0.74, 0, '#8a5a2b', 0, 0, 0.55);
      b.box(0.14, 0.04, 0.74, 0.48, 0.74, 0, '#8a5a2b', 0, 0, -0.55);
      b.box(0.5, 0.26, 0.44, 0, 0.83, 0, '#a06a34');
      b.box(0.51, 0.06, 0.45, 0, 0.74, 0, '#3b2412');
      b.box(0.1, 0.1, 0.02, 0, 0.84, -0.225, '#f2c230', 0, 0, 0.785);
    },
  });
}

// Poses. `ph` is the run cycle phase, `t` is time.
export function pose(ch, mode, ph, t) {
  const { body, hipL, hipR, shL, shR, neck } = ch;
  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  neck.rotation.set(0, 0, 0);
  const sw = Math.sin(ph);
  switch (mode) {
    case 'run':
    case 'gavel':
      hipL.rotation.x = sw * 0.95; hipR.rotation.x = -sw * 0.95;
      shL.rotation.set(-sw * 0.85, 0, 0); shR.rotation.set(sw * 0.85, 0, 0);
      body.position.y = Math.abs(Math.cos(ph)) * 0.09;
      body.rotation.x = -0.14;
      if (mode === 'gavel') shR.rotation.set(2.5 + Math.sin(t * 9) * 0.5, 0, 0);
      break;
    case 'jump':
      hipL.rotation.x = 1.1; hipR.rotation.x = 0.25;
      shL.rotation.set(2.4, 0, -0.2); shR.rotation.set(2.1, 0, 0.2);
      body.rotation.x = -0.2;
      break;
    case 'slide':
      body.rotation.x = 1.22; body.position.set(0, 0.2, -0.95);
      hipL.rotation.x = 0.4; hipR.rotation.x = 0.3;
      shL.rotation.set(0.5, 0, 0); shR.rotation.set(0.5, 0, 0);
      neck.rotation.x = -0.6;
      break;
    case 'ride':
      hipL.rotation.x = 1.2; hipR.rotation.x = 1.2;
      body.position.y = -0.35; body.rotation.x = -0.25;
      shL.rotation.set(1.3, 0, 0); shR.rotation.set(2.8 + Math.sin(t * 6) * 0.3, 0, 0);
      break;
    case 'cross':
      hipL.rotation.x = 0; hipR.rotation.x = 0;
      shR.rotation.set(1.42, 0.78, 0); shL.rotation.set(1.28, -0.78, 0);
      body.position.y = Math.sin(t * 2) * 0.01;
      neck.rotation.set(Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.6) * 0.15, 0.06);
      break;
    case 'idle':
      hipL.rotation.x = 0; hipR.rotation.x = 0;
      shL.rotation.set(Math.sin(t * 2) * 0.08, 0, -0.12); shR.rotation.set(-Math.sin(t * 2) * 0.08, 0, 0.12);
      neck.rotation.y = Math.sin(t * 0.7 + 1) * 0.2;
      break;
    case 'boss':
      hipL.rotation.x = 0.25; hipR.rotation.x = -0.25;
      shL.rotation.set(0.3, 0, -0.5); shR.rotation.set(2.6 + Math.sin(t * 5) * 0.35, 0, 0);
      break;
    case 'fall':
      hipL.rotation.x = Math.sin(t * 18) * 0.6; hipR.rotation.x = -Math.sin(t * 18) * 0.6;
      shL.rotation.set(2.9 + Math.sin(t * 20) * 0.4, 0, -0.4); shR.rotation.set(2.9 - Math.sin(t * 20) * 0.4, 0, 0.4);
      break;
    case 'caught':
      hipL.rotation.x = 0; hipR.rotation.x = 0;
      shL.rotation.set(3.0, 0, -0.3); shR.rotation.set(3.0, 0, 0.3);
      break;
  }
}

// Elon's rocket (power-up) and Jensen's leather-jacket shield bubble.
export function makeRocket() {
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

export function makeShield() {
  return new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.25, 2),
    new THREE.MeshBasicMaterial({ color: '#76b900', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
}

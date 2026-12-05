// Merges many small vertex-coloured shapes into one geometry, so a whole
// track segment or body part is a single draw call. This is what keeps the
// game fast on phones.
import * as THREE from 'three';

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Matrix3();

const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).toNonIndexed();
const CONE = new THREE.ConeGeometry(0.5, 1, 10).toNonIndexed();
const BALL = new THREE.IcosahedronGeometry(0.5, 1).toNonIndexed();

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }

  add(geo, color, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
    _n.getNormalMatrix(_m);
    _c.set(color);
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    const e = _m.elements, ne = _n.elements;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      this.p.push(
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = N[i], b = N[i + 1], c = N[i + 2];
      const nx = ne[0] * a + ne[3] * b + ne[6] * c;
      const ny = ne[1] * a + ne[4] * b + ne[7] * c;
      const nz = ne[2] * a + ne[5] * b + ne[8] * c;
      const l = Math.hypot(nx, ny, nz) || 1;
      this.n.push(nx / l, ny / l, nz / l);
      this.c.push(_c.r, _c.g, _c.b);
    }
    return this;
  }
  box(w, h, d, x, y, z, color, rx, ry, rz) { return this.add(BOX, color, x, y, z, w, h, d, rx, ry, rz); }
  cyl(r, h, x, y, z, color, rx, ry, rz) { return this.add(CYL, color, x, y, z, r * 2, h, r * 2, rx, ry, rz); }
  cone(r, h, x, y, z, color, rx, ry, rz) { return this.add(CONE, color, x, y, z, r * 2, h, r * 2, rx, ry, rz); }
  ball(r, x, y, z, color, sx = 1, sy = 1, sz = 1) { return this.add(BALL, color, x, y, z, r * 2 * sx, r * 2 * sy, r * 2 * sz); }
  get empty() { return this.p.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

export const MAT = {
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

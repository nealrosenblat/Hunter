// Builds one merged mesh out of many boxes, beams and quads, so detailed scenery costs a single draw call.
import * as THREE from 'three';

const v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.t = []; }
  quad(a, b, c, d, n, uv, col, t = null) {
    for (const [i, k] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) {
      this.p.push(i.x, i.y, i.z); this.n.push(n.x, n.y, n.z); this.u.push(uv[k][0], uv[k][1]); this.c.push(col.r, col.g, col.b);
      if (t) this.t.push(...t[k]);
    }
  }
  /** Box with its base centre at (x, y, z), turned by yaw. uv(w, h) gives the texture size for each side; no bottom. */
  box(x, y, z, yaw, w, h, d, col, uv = null, top = true) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (lx, ly, lz) => new THREE.Vector3(x + c * lx + s * lz, y + ly, z - s * lx + c * lz);
    const N = (lx, ly, lz) => new THREE.Vector3(c * lx + s * lz, ly, -s * lx + c * lz);
    const a = w / 2, b = d / 2;
    const side = (p0, p1, len, n) => { const [u0, v0, u1, v1] = uv ? uv(len, h) : [0, 0, len / 5, h / 5]; this.quad(P(p0[0], 0, p0[1]), P(p1[0], 0, p1[1]), P(p1[0], h, p1[1]), P(p0[0], h, p0[1]), n, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], col); };
    side([-a, b], [a, b], w, N(0, 0, 1)); side([a, -b], [-a, -b], w, N(0, 0, -1));
    side([a, b], [a, -b], d, N(1, 0, 0)); side([-a, -b], [-a, b], d, N(-1, 0, 0));
    if (top) this.quad(P(-a, h, b), P(a, h, b), P(a, h, -b), P(-a, h, -b), new THREE.Vector3(0, 1, 0), [[0, 0], [w / 5, 0], [w / 5, d / 5], [0, d / 5]], col);
  }
  /** Thin beam between two points. */
  beam(a, b, r, col) {
    const d = v.subVectors(b, a), len = d.length(); d.divideScalar(len);
    const x = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize(), z = new THREE.Vector3().crossVectors(d, x);
    const k = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => new THREE.Vector3().addScaledVector(x, i * r).addScaledVector(z, j * r));
    for (let i = 0; i < 4; i++) {
      const p = k[i], q = k[(i + 1) % 4], n = new THREE.Vector3().addVectors(p, q).normalize();
      this.quad(a.clone().add(q), a.clone().add(p), b.clone().add(p), b.clone().add(q), n, [[0, 0], [0.1, 0], [0.1, len / 5], [0, len / 5]], col);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.t.length) g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 3));
    return g;
  }
  get empty() { return !this.p.length; }
}

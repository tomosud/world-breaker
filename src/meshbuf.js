// 建物メッシュ用の可変長頂点バッファ（ワーカーと破壊処理で共用）
export class MeshBuf {
  constructor(nv = 4096, ni = 8192) {
    this.nv = 0; this.ni = 0; this._alloc(nv); this.idx = new Uint32Array(ni);
    this.r = this.g = this.b = 200; this.style = 0; this.seed = 0; this.kind = 0; this.fac = 0; this.trim = 255; // trim: 差し色（赤3・緑3・青2ビット）
  }
  _alloc(n) {
    const g = (T, k, o) => { const a = new T(n * k); if (o) a.set(o); return a; };
    this.pos = g(Float32Array, 3, this.pos); this.nor = g(Int8Array, 4, this.nor);
    this.col = g(Uint8Array, 4, this.col); this.uv = g(Float32Array, 2, this.uv);
    this.info = g(Uint8Array, 4, this.info); this.cap = n;
  }
  reset() { this.nv = 0; this.ni = 0; }
  color(r, g, b) { this.r = r; this.g = g; this.b = b; }
  v(x, y, z, nx, ny, nz, u, v) {
    if (this.nv >= this.cap) this._alloc(this.cap * 2);
    const i = this.nv++, a = i * 3, b = i * 4, c = i * 2;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z;
    this.nor[b] = nx * 127; this.nor[b + 1] = ny * 127; this.nor[b + 2] = nz * 127;
    this.col[b] = this.r; this.col[b + 1] = this.g; this.col[b + 2] = this.b; this.col[b + 3] = this.trim;
    this.uv[c] = u; this.uv[c + 1] = v;
    this.info[b] = this.style; this.info[b + 1] = this.seed; this.info[b + 2] = this.kind; this.info[b + 3] = this.fac;
    return i;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const o = this.idx; this.idx = new Uint32Array(o.length * 2); this.idx.set(o); }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  // 辺 a→b を外向きの壁として立てる（外周は x,z 平面で正の面積）
  wall(ax, az, bx, bz, ya0, yb0, ya1, yb1, u0, u1, vOff) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4) return;
    const nx = dz / l, nz = -dx / l;
    const p = this.v(ax, ya0, az, nx, 0, nz, u0, ya0 - vOff), q = this.v(ax, ya1, az, nx, 0, nz, u0, ya1 - vOff);
    const r = this.v(bx, yb1, bz, nx, 0, nz, u1, yb1 - vOff), s = this.v(bx, yb0, bz, nx, 0, nz, u1, yb0 - vOff);
    this.tri(p, r, s); this.tri(p, q, r);
  }
  box(cx, cz, hx, hz, y0, y1, c, s) {
    const P = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => [cx + a * c - b * s, cz + a * s + b * c]);
    for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) & 3]; this.wall(a[0], a[1], b[0], b[1], y0, y0, y1, y1, 0, 1, y0); }
    const i = P.map(p => this.v(p[0], y1, p[1], 0, 1, 0, p[0], p[1]));
    this.tri(i[0], i[2], i[1]); this.tri(i[0], i[3], i[2]);
  }
  out() {
    const n = this.nv;
    return { pos: this.pos.slice(0, n * 3), nor: this.nor.slice(0, n * 4), col: this.col.slice(0, n * 4), uv: this.uv.slice(0, n * 2), info: this.info.slice(0, n * 4), idx: this.idx.slice(0, this.ni) };
  }
}
export const hash = (a, b = 0, c = 0) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 88);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
};
export function inPoly(rings, x, z) { // rings: [Float32Array xzxz…]
  let c = false;
  for (const p of rings) for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2)
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}

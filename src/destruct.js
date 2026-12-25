// 建物を「割れ目の入った柱×階層」のかたまりに分解し、欠けさせ、支えを失えば崩落させる
import { PULL, tug } from './pull.js';
import * as THREE from '../vendor/three.module.min.js';
import earcut from '../vendor/earcut.min.js';
import { MeshBuf, hash, inPoly } from './meshbuf.js';
import { buildGeo } from './world.js';
import { Lumps } from './lump.js';
import { buildingMat, simple } from './shaders.js';

const PRICE = [85e3, 105e3, 165e3, 45e3, 160e3, 3e5, 21e4, 26e4, 12e4, 21e4]; // 1m³ あたりの被害額（円）。種類ごとのざっくりした再建費
const mb = new MeshBuf(40000, 60000);

function clip(poly, px, pz, qx, qz, tag) { // poly: [x,z,tag]… 半平面で切る。tag は「その頂点から出る辺」の素性
  const o = [], n = poly.length, dx = qx - px, dz = qz - pz, L = Math.hypot(dx, dz);
  for (let i = 0; i < n; i += 3) {
    const j = (i + 3) % n, ax = poly[i], az = poly[i + 1], bx = poly[j], bz = poly[j + 1], da = (dx * (az - pz) - dz * (ax - px)) / L, db = (dx * (bz - pz) - dz * (bx - px)) / L;
    if (da >= 0) o.push(ax, az, poly[i + 2]);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push(ax + (bx - ax) * t, az + (bz - az) * t, da >= 0 ? tag : poly[i + 2]); }
  }
  return o;
}
const area3 = p => { let s = 0; for (let i = 0, n = p.length, j = n - 3; i < n; j = i, i += 3) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s / 2; };

// 頂点 [x,y,z,nx,ny,nz,u,v] の多角形を平面で切る。g が 0 以上の側を残す
function cut(P, g) { const o = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], p = g(a), q = g(b); if (p >= 0) o.push(a); if ((p >= 0) !== (q >= 0)) { const t = p / (p - q); o.push(a.map((v, k) => v + (b[k] - v) * t)); } } return o; }

export class Broken {
  constructor(w, c, i) {
    this.w = w; const m = c.meta, o = i * 16; this.key = w.bkey(c, i); this.ox = c.ox; this.oz = c.oz; this.gy = m[o + 1]; this.y0 = m[o + 2]; this.y1 = m[o + 3]; this.cx = m[o + 4]; this.cz = m[o + 5]; this.rad = m[o + 6];
    this.C = [m[o + 11] >> 16 & 255, m[o + 11] >> 8 & 255, m[o + 11] & 255]; this.style = m[o + 12]; this.seed = m[o + 13] & 255; const ge = c.mesh?.geometry; this.fac = ge ? ge.attributes.aInfo.array[ge.index.array[m[o + 7]] * 4 + 3] || 0 : 0; this.trim = ge ? ge.attributes.aCol.array[ge.index.array[m[o + 7]] * 4 + 3] : 255; const sk = this.sk = w.skin(c, i); this.mh = m[o + 15]; const ar = Math.max(4, m[o + 14]);
    this.R = w.rings(c, i).map(r => r.slice()); this.base = this.mh ? this.y0 : this.gy; const H = this.y1 - this.base, r = this.R[0];
    let bl = 0, ang = 0; for (let k = 0; k < r.length; k += 2) { const j = (k + 2) % r.length, a = r[j] - r[k], b = r[j + 1] - r[k + 1], l = a * a + b * b; if (l > bl) { bl = l; ang = Math.atan2(b, a); } }
    const cs = this.cs = Math.cos(ang), sn = this.sn = Math.sin(ang); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < r.length; k += 2) { const a = r[k] * cs + r[k + 1] * sn, b = -r[k] * sn + r[k + 1] * cs; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    let S = Math.min(13, Math.max(2.4, Math.sqrt(ar) / 5.2)); while (Math.ceil((a1 - a0) / S) * Math.ceil((b1 - b0) / S) > 420) S *= 1.15;
    const nx = this.nx = Math.max(1, Math.round((a1 - a0) / S)), nz = this.nz = Math.max(1, Math.round((b1 - b0) / S)); this.a0 = a0; this.b0 = b0; this.sa = (a1 - a0) / nx; this.sb = (b1 - b0) / nz; this.S = S;
    let lh = Math.min(12, Math.max(2.6, S * .85)); if (H / lh * nx * nz > 2600) lh = H * nx * nz / 2600; const nl = this.nl = Math.max(1, Math.round(H / lh)); this.lh = H / nl;
    const sd = this.key % 9973, G = (i, j) => { // 割れ目が直線にならないよう格子点をずらす
      const a = a0 + (i === 0 ? -1 : i === nx ? nx * this.sa + 1 : (i + (hash(i, j, sd) - .5) * .62) * this.sa), b = b0 + (j === 0 ? -1 : j === nz ? nz * this.sb + 1 : (j + (hash(i, j, sd + 7) - .5) * .62) * this.sb); return [a * cs - b * sn, a * sn + b * cs];
    };
    // 外周の頂点に辺番号を付けておく（窓模様の連続性のため）
    this.E = []; const T = this.R.map(r => { const p = []; let u = 0; for (let k = 0; k < r.length; k += 2) { const j = (k + 2) % r.length; p.push(r[k], r[k + 1], this.E.length); this.E.push([r[k], r[k + 1], u]); u += Math.hypot(r[j] - r[k], r[j + 1] - r[k + 1]); } return p; });
    this.cols = new Array(nx * nz).fill(null); this.list = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const Q = [G(i, j), G(i + 1, j), G(i + 1, j + 1), G(i, j + 1)], P = []; let A = 0;
      for (const t of T) { let p = t; for (let e = 0; e < 4 && p.length; e++) p = clip(p, ...Q[e], ...Q[(e + 1) & 3], -1 - e); if (p.length >= 9) { const q = area3(p); if (Math.abs(q) > .05) { P.push(p); A += q; } } }
      if (A < .4) continue; const flat = [], ho = []; let sx = 0, sz = 0, n = 0; for (const p of P) { if (flat.length) ho.push(flat.length / 2); for (let e = 0; e < p.length; e += 3) { flat.push(p[e], p[e + 1]); if (p === P[0]) { sx += p[e]; sz += p[e + 1]; n++; } } }
      const col = { i, j, P, A, flat, tri: null, ho, cx: sx / n, cz: sz / n, n: this.list.length }; this.cols[j * nx + i] = col; this.list.push(col);
    }
    this.nc = this.list.length; this.alive = new Uint8Array(this.nc * nl).fill(1); this.ln = new Array(nl).fill(this.nc);
    if (sk) { // 表面より上のかたまりは最初から無いものとし、元の表面を割れ目に沿って切り分けておく
      this.ln.fill(0); for (const q of this.list) { let t = sk.at(q.cx, q.cz); for (let e = 0; e < q.flat.length; e += 2) t = Math.max(t, sk.at(q.flat[e] * .8 + q.cx * .2, q.flat[e + 1] * .8 + q.cz * .2)); q.top = 0; for (let k = 0; k < nl; k++) if (k && this.base + (k + .12) * this.lh > t) this.alive[q.n * nl + k] = 0; else { this.ln[k]++; q.top = k; } }
      this.sf = new Map(); const g = sk.g.attributes, A = (n, v, k) => g[n].array[v * g[n].itemSize + k], X = (i, j) => { const p = G(i, j); if (i > 0 && i < nx && j > 0 && j < nz) return p; const a = i === 0 ? a0 - 60 : i === nx ? a1 + 60 : a0 + (i + (hash(i, j, sd) - .5) * .62) * this.sa, b = j === 0 ? b0 - 60 : j === nz ? b1 + 60 : b0 + (j + (hash(i, j, sd + 7) - .5) * .62) * this.sb; return [a * cs - b * sn, a * sn + b * cs]; };
      const own = (i, j) => { let c = this.cols[j * nx + i]; if (c) return c; let bd = 1e9; for (const q of this.list) { const d = (q.i - i) ** 2 + (q.j - j) ** 2; if (d < bd) { bd = d; c = q; } } return c; };
      for (let q = 0; q < sk.idx.length; q += 3) {
        const v = [sk.idx[q], sk.idx[q + 1], sk.idx[q + 2]], T = v.map(e => [A('position', e, 0), A('position', e, 1), A('position', e, 2), A('normal', e, 0) / 127, A('normal', e, 1) / 127, A('normal', e, 2) / 127, A('aUv', e, 0), A('aUv', e, 1)]), h = [A('aCol', v[0], 0), A('aCol', v[0], 1), A('aCol', v[0], 2), A('aInfo', v[0], 0), A('aInfo', v[0], 1), A('aInfo', v[0], 2), A('aInfo', v[0], 3), A('aCol', v[0], 3)];
        const u = T.map(p => (p[0] * cs + p[2] * sn - a0) / this.sa), s = T.map(p => (-p[0] * sn + p[2] * cs - b0) / this.sb), lim = (v, n) => Math.max(0, Math.min(n - 1, v)); for (let j = lim(Math.floor(Math.min(...s) - .35), nz), j1 = lim(Math.floor(Math.max(...s) + .35), nz); j <= j1; j++) for (let i = lim(Math.floor(Math.min(...u) - .35), nx), i1 = lim(Math.floor(Math.max(...u) + .35), nx); i <= i1; i++) {
          const Q = [X(i, j), X(i + 1, j), X(i + 1, j + 1), X(i, j + 1)]; let p = T; for (let e = 0; e < 4 && p.length > 2; e++) { const a = Q[e], b = Q[(e + 1) & 3], dx = b[0] - a[0], dz = b[1] - a[1]; p = cut(p, w => dx * (w[2] - a[1]) - dz * (w[0] - a[0])); } if (p.length < 3) continue;
          const c = own(i, j); if (!c) continue; let lo = 1e9, hi = -1e9; for (const w of p) { lo = Math.min(lo, w[1]); hi = Math.max(hi, w[1]); } const K = v => Math.max(0, Math.min(nl - 1, Math.floor((v - this.base) / this.lh)));
          for (let k = K(lo + .001), k1 = K(hi - .001); k <= k1; k++) { let f = p; if (k > 0) { const y = this.base + k * this.lh; f = cut(f, w => w[1] - y); } if (k < nl - 1 && f.length > 2) { const y = this.base + (k + 1) * this.lh; f = cut(f, w => y - w[1]); } if (f.length < 3) continue; const id = c.n * nl + Math.min(k, c.top), L = this.sf.get(id); L ? L.push([f, h]) : this.sf.set(id, [[f, h]]); }
        }
      }
      this.org = this.alive.slice(); sk.g = null;
    }
    this.total = this.left = this.alive.reduce((a, v) => a + v, 0); this.mesh = null; this.counted = false; this.dirty = true; this.used = 0;
  }
  dispose() { if (this.lump) this.w.lumps.free(this, false); if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh = null; } }
  ly(k, x, z) { if (this.sk) return k <= 0 ? this.y0 : Math.max(this.y0, Math.min(this.base + k * this.lh, this.sk.at(x, z) - .12)); return k <= 0 ? this.y0 : k >= this.nl ? this.y1 : this.base + (k + (hash(Math.round(x * 16), Math.round(z * 16), k) - .5) * .5) * this.lh; }
  nb(c, e) { const i = c.i + (e === 1 ? 1 : e === 3 ? -1 : 0), j = c.j + (e === 2 ? 1 : e === 0 ? -1 : 0); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? null : this.cols[j * this.nx + i]; }
  cap(c, k, up, kind) {
    if (!c.tri) { c.tri = earcut(c.flat, c.ho.length ? c.ho : undefined); const f = c.flat, T = c.tri; for (let i = 0; i < T.length; i += 3) { const [a, b, d] = [T[i], T[i + 1], T[i + 2]]; if ((f[b * 2 + 1] - f[a * 2 + 1]) * (f[d * 2] - f[a * 2]) - (f[b * 2] - f[a * 2]) * (f[d * 2 + 1] - f[a * 2 + 1]) < 0) { T[i + 1] = d; T[i + 2] = b; } } }
    mb.kind = kind; const f = c.flat, b = mb.nv; for (let i = 0; i < f.length; i += 2) mb.v(f[i], this.ly(k, f[i], f[i + 1]), f[i + 1], 0, up ? 1 : -1, 0, f[i], f[i + 1]);
    for (let i = 0; i < c.tri.length; i += 3) up ? mb.tri(b + c.tri[i], b + c.tri[i + 1], b + c.tri[i + 2]) : mb.tri(b + c.tri[i], b + c.tri[i + 2], b + c.tri[i + 1]);
  }
  geo(M, rubble) {
    mb.reset(); const nl = this.nl, O = this.org;
    if (O) for (const [id, L] of this.sf) if (M[id]) for (const [f, h] of L) { mb.color(h[0], h[1], h[2]); mb.style = h[3]; mb.seed = h[4]; mb.kind = h[5]; mb.fac = h[6]; mb.trim = h[7]; const b = mb.nv; for (const v of f) mb.v(...v); for (let e = 1; e + 1 < f.length; e++) mb.tri(b, b + e, b + e + 1); }
    mb.style = this.style; mb.seed = this.seed; mb.fac = this.fac; mb.trim = this.trim;
    for (const c of this.list) for (let k = 0; k < nl; k++) {
      if (!M[c.n * nl + k]) continue;
      for (const p of c.P) for (let e = 0, n = p.length; e < n; e += 3) {
        const t = p[e + 2], j = (e + 3) % n, ax = p[e], az = p[e + 1], bx = p[j], bz = p[j + 1];
        if (t >= 0) { if (O) continue; mb.kind = 0; mb.color(...this.C); const E = this.E[t], u = E[2] + Math.hypot(ax - E[0], az - E[1]); mb.wall(ax, az, bx, bz, this.ly(k, ax, az), this.ly(k, bx, bz), this.ly(k + 1, ax, az), this.ly(k + 1, bx, bz), u, u + Math.hypot(bx - ax, bz - az), this.gy); }
        else { const q = this.nb(c, -1 - t); if (!q || M[q.n * nl + k] || (O && !O[q.n * nl + k])) continue; mb.kind = 2; const u = ax * this.cs + az * this.sn + ax; mb.wall(ax, az, bx, bz, this.ly(k, ax, az), this.ly(k, bx, bz), this.ly(k + 1, ax, az), this.ly(k + 1, bx, bz), u, u + Math.hypot(bx - ax, bz - az), this.gy); }
      }
      if (O && (k === nl - 1 || !O[c.n * nl + k + 1])) { } else if (k === nl - 1) { mb.color(...this.C.map(v => v * .4 + 85)); this.cap(c, k + 1, true, 1); } else if (!M[c.n * nl + k + 1]) this.cap(c, k + 1, true, 2);
      if (k > 0 ? !M[c.n * nl + k - 1] : this.mh || !rubble) this.cap(c, k, false, 2);
    }
    if (rubble && !this.sunk && !this.mh && this.style !== 4) { // 瓦礫の山
      const hr = Math.min(3, .5 + (this.y1 - this.gy) * .034), g = this.gy;
      for (const c of this.list) if (!M[c.n * nl]) {
        const f = c.P[0], lim = nl > 1 && M[c.n * nl + 1] ? Math.max(.3, this.lh * .4) : 99, /* 上の階が残る所では、天井を突き抜けない高さに */ hy = (x, z) => g + .1 + Math.min(lim * .6, hash(Math.round(x * 16), Math.round(z * 16), 3) * hr * .7), top = g + Math.min(lim, hr * (.5 + hash(c.n, 5) * .9)); mb.kind = 2; mb.color(...this.C);
        for (let e = 0; e < f.length; e += 3) { const j = (e + 3) % f.length, ax = f[e], az = f[e + 1], bx = f[j], bz = f[j + 1], ya = hy(ax, az), yb = hy(bx, bz); mb.wall(ax, az, bx, bz, this.y0, this.y0, ya, yb, 0, 1, g);
          const ux = bx - ax, uy = yb - ya, uz = bz - az, vx = c.cx - ax, vy = top - ya, vz = c.cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = -Math.sign(ny || 1) * -1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
          const a = mb.v(ax, ya, az, nx, ny, nz, ax, az), b = mb.v(bx, yb, bz, nx, ny, nz, bx, bz), d = mb.v(c.cx, top, c.cz, nx, ny, nz, c.cx, c.cz); mb.tri(a, d, b); }
      }
    }
    return buildGeo(mb.out());
  }
  remesh() {
    if (this.lump) this.w.lumps.free(this); this.at = performance.now() / 1000; this.dirty = false; const g = this.geo(this.alive, true); if (!this.mesh) { this.mesh = new THREE.Mesh(g, buildingMat); this.mesh.position.set(this.ox, 0, this.oz); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.updateMatrix(); this.mesh.matrixAutoUpdate = false; this.w.scene.add(this.mesh); } else { this.mesh.geometry.dispose(); this.mesh.geometry = g; }
    this.mesh.visible = g.index.count > 0;
  }
  colAt(x, z) { const a = x * this.cs + z * this.sn - this.a0, b = -x * this.sn + z * this.cs - this.b0, i = Math.floor(a / this.sa), j = Math.floor(b / this.sb); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? null : this.cols[j * this.nx + i]; }
  solid(x, y, z, A = this.alive) { if (y < this.y0 || y > this.y1) return false; const c = this.colAt(x, z); if (!c) return false; const k = Math.max(0, Math.min(this.nl - 1, Math.floor((y - this.base) / this.lh))); return !!A[c.n * this.nl + k] && (!this.sk || y <= this.sk.at(x, z)) && inPoly(this.R, x, z); }
  topUnder(x, y, z) { const c = this.colAt(x, z); if (!c || !inPoly(this.R, x, z)) return -1e9; for (let k = Math.min(this.nl - 1, Math.floor((y - this.base) / this.lh)); k >= 0; k--) if (this.alive[c.n * this.nl + k]) return this.sk ? Math.min(this.base + (k + 1) * this.lh, this.sk.at(x, z)) : this.base + (k + 1) * this.lh; return this.sunk ? -1e9 : this.heap(x, z, c); }
  heap(x, z, c) { // 見えている瓦礫の山の高さ。geo() の形に合わせ、山の上を歩けるようにする
    if (this.mh || this.style === 4) return this.gy + .1; const hr = Math.min(3, .5 + (this.y1 - this.gy) * .034), t = Math.min(1, Math.hypot(x - c.cx, z - c.cz) / (Math.max(this.sa, this.sb) * .6)); return this.gy + Math.min(this.nl > 1 && this.alive[c.n * this.nl + 1] ? Math.max(.3, this.lh * .4) : 99, hr * ((.5 + hash(c.n, 5) * .9) * (1 - t) + .4 * t)) + .08;
  }
  ray(x, y, z, d, T, A) { // A: 落下中のかたまりを調べるときの残りマス
    if (!A && !this.left) return T; const qx = this.cx - x, qz = this.cz - z, dh = Math.hypot(d.x, d.z), st = Math.min(this.S, this.lh) * .3; let t0 = 0, t1 = T;
    if (dh > .01) { const tc = (qx * d.x + qz * d.z) / dh / dh, h = this.rad / dh; t0 = Math.max(0, tc - h); t1 = Math.min(T, tc + h); }
    if (Math.abs(d.y) > 1e-4) { const a = (this.y0 - y) / d.y, b = (this.y1 - y) / d.y; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (y < this.y0 || y > this.y1) return T;
    for (let t = t0; t < t1; t += st) if (this.solid(x + d.x * t, y + d.y * t, z + d.z * t, A)) return t; return T;
  }
  hit(x, y, z, r, out, A = this.alive) { // 球で削る。座標はセル相対
    let n = 0; const nl = this.nl, R = r + this.S * .3;
    for (const c of this.list) { const dx = c.cx - x, dz = c.cz - z, h = dx * dx + dz * dz; if (h > R * R) continue; for (let k = 0; k < nl; k++) { const q = c.n * nl + k; if (!A[q]) continue; const yy = this.base + (k + .5) * this.lh, dy = Math.max(0, Math.abs(yy - y) - this.lh * .4), D = Math.sqrt(h + dy * dy); if (D < R * (.72 + .36 * hash(q, 77))) { A[q] = 0; n++; out.push(c, k); } } }
    if (n && A === this.alive) { this.left -= n; this.dirty = true; } return n;
  }
  slice(o, d0, d1, n, len, out, A = this.alive) { // d0→d1 に振った光線の面が通るかたまりだけを抜く。o はセル相対
    let k0 = 0; const nl = this.nl, S = Math.max(this.sa, this.sb), hs = S * .5, hn = n ? .5 * (S * Math.hypot(n.x, n.z) + this.lh * Math.abs(n.y)) * .92 : 0, tol = hs * .9;
    for (const c of this.list) { const x = c.cx - o.x, z = c.cz - o.z; for (let k = 0; k < nl; k++) {
      const q = c.n * nl + k; if (!A[q]) continue; const y = this.base + (k + .5) * this.lh - o.y, a1 = x * d1.x + y * d1.y + z * d1.z; if (a1 < 0 || a1 > len + hs) continue;
      if (n) { const h = x * n.x + y * n.y + z * n.z; if (Math.abs(h) > hn) continue; const s0 = (d0.y * z - d0.z * y) * n.x + (d0.z * x - d0.x * z) * n.y + (d0.x * y - d0.y * x) * n.z, s1 = (y * d1.z - z * d1.y) * n.x + (z * d1.x - x * d1.z) * n.y + (x * d1.y - y * d1.x) * n.z; if (s0 < -tol || s1 < -tol) continue; }
      else { const ex = x - d1.x * a1, ey = y - d1.y * a1, ez = z - d1.z * a1; if (Math.hypot(ex, ez) > hs || Math.abs(ey) > this.lh * .52 + hs * .1) continue; }
      A[q] = 0; k0++; out.push(c, k); } }
    if (k0 && A === this.alive) { this.left -= k0; this.dirty = true; } return k0;
  }
  worth() { let a = 0; for (const c of this.list) a += c.A; return a * this.lh * (this.total / this.nc) * PRICE[this.style]; }
  unsupported() { // 支えを失った部分を連結成分ごとに返す
    const nl = this.nl, A = this.alive, N = A.length, S = new Uint8Array(N), Q = [], pit = !this.mh && this.w.cgrid.size; for (const c of this.list) if (A[c.n * nl] && !(pit && this.w.off(this.ox + c.cx, this.oz + c.cz) < -1.5)) { // 足元が掘れた柱は支えにならない
      S[c.n * nl] = 1; Q.push(c.n * nl); }
    const need = this.style === 4 ? .15 : .34; let lost = nl;
    for (let k = 0; k < nl; k++) { // 下の階から順に、柱→はり出し（2 マスまで）で支持を伝える
      if (k) for (const c of this.list) { const q = c.n * nl + k; if (A[q] && S[q - 1]) S[q] = 1; }
      for (let s = 0; s < 2; s++) { const add = []; for (const c of this.list) { const q = c.n * nl + k; if (A[q] && !S[q]) for (let e = 0; e < 4; e++) { const b = this.nb(c, e); if (b && S[b.n * nl + k]) { add.push(q); break; } } } for (const q of add) S[q] = 1; }
      let n = 0; for (const c of this.list) n += S[c.n * nl + k]; if (n < this.ln[k] * need && k < nl - 1) { lost = k; break; }
    }
    if (lost < nl) for (const c of this.list) for (let k = lost + 1; k < nl; k++) S[c.n * nl + k] = 0;
    const seen = new Uint8Array(N), comps = [];
    for (let s = 0; s < N; s++) {
      if (!A[s] || S[s] || seen[s]) continue; const q = [s], L = []; seen[s] = 1;
      while (q.length) { const v = q.pop(); L.push(v); const c = this.list[v / nl | 0], k = v % nl, t = p => { if (A[p] && !S[p] && !seen[p]) { seen[p] = 1; q.push(p); } }; if (k) t(v - 1); if (k < nl - 1) t(v + 1); for (let e = 0; e < 4; e++) { const b = this.nb(c, e); if (b) t(b.n * nl + k); } }
      comps.push(L);
    }
    return comps;
  }
}

const V = () => new THREE.Vector3(), t1 = V(), t2 = V(), q1 = new THREE.Quaternion(), FMAX = 22; // FMAX: 同時に落ちる大きなかたまりの上限
class Falling { // 落下中のかたまり。落ちている間も削れ、切れ、離れた部分は別々に落ちる
  constructor(B, L, P) { // P: 割れる前のかたまり（空中で割れたとき）
    this.B = B; this.M = new Uint8Array(B.alive.length); const nl = B.nl; let x = 0, z = 0, y = 1e9; for (const q of L) { this.M[q] = 1; if (!P) B.alive[q] = 0; const c = B.list[q / nl | 0]; x += c.cx; z += c.cz; y = Math.min(y, q % nl); }
    this.n = L.length; x /= L.length; z /= L.length; this.px = x; this.pz = z; this.py = B.base + y * B.lh; this.q0 = new THREE.Quaternion(); this.ang = 0; this.vx = this.vz = this.sx = this.sz = 0; this.t = 0; this.dirty = false; this.at = 0; this.ms = 2;
    this.g = new THREE.Group(); this.mesh = new THREE.Mesh(undefined, buildingMat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.position.set(-x, -this.py, -z); this.g.add(this.mesh); B.w.scene.add(this.g); let dx, dz;
    if (P) { // 見た目の位置と向き、落ちる勢いを引き継ぐ
      P.world(x, this.py, z, this.g.position); this.q0.copy(P.g.quaternion); this.drop = P.drop; this.v = P.v * (.55 + hash(L[0], y) * .4); this.t = P.t; this.sx = P.sx; this.sz = P.sz; dx = x - P.px; dz = z - P.pz; const l = Math.hypot(dx, dz) || 1, s = 2 + hash(y, L[0]) * 3; this.vx = P.vx + dx / l * s; this.vz = P.vz + dz / l * s;
    } else {
      B.left -= L.length; B.dirty = true; let sx = 0, sz = 0, n = 0; for (const c of B.list) if (B.alive[c.n * nl + Math.max(0, y - 1)]) { sx += c.cx; sz += c.cz; n++; }
      dx = n ? x - sx / n : hash(L.length, y) - .5; dz = n ? z - sz / n : hash(y, L.length) - .5; this.v = this.drop = 0; this.g.position.set(B.ox + x, this.py, B.oz + z);
    }
    const l = Math.hypot(dx, dz) || 1; this.ax = new THREE.Vector3(dz / l, 0, -dx / l); this.lean = Math.min(.05, l / B.rad * .12) + (P ? .05 : .006); this.max = P ? .75 : .42; this.x0 = this.g.position.x; this.z0 = this.g.position.z; this.s0 = this.sx; this.r0 = this.sz; this.y0 = this.g.position.y + this.drop; this.g.quaternion.copy(this.q0); this.build();
  }
  build() { // 見た目を作り直す。続けて削られても、かかった時間に応じて間隔をあける
    const t = performance.now(), B = this.B, nl = B.nl; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, e = 1e9, f = -1e9; for (const q of B.list) for (let k = 0; k < nl; k++) if (this.M[q.n * nl + k]) { a = Math.min(a, q.cx); b = Math.max(b, q.cx); c = Math.min(c, q.cz); d = Math.max(d, q.cz); e = Math.min(e, k); f = Math.max(f, k + 1); }
    this.cx = (a + b) / 2; this.cz = (c + d) / 2; this.cy = B.base + (e + f) / 2 * B.lh; this.r = Math.hypot(b - a, d - c, (f - e) * B.lh) / 2 + B.S; this.mesh.geometry.dispose(); this.mesh.geometry = B.geo(this.M, false); this.dirty = false; this.at = t; this.ms = performance.now() - t;
  }
  world(x, y, z, o) { return o.set(x - this.px, y - this.py, z - this.pz).applyQuaternion(this.g.quaternion).add(this.g.position); }
  local(p, o) { return o.copy(p).sub(this.g.position).applyQuaternion(q1.copy(this.g.quaternion).invert()).add(t2.set(this.px, this.py, this.pz)); }
  far(p) { return this.world(this.cx, this.cy, this.cz, t1).distanceTo(p) - this.r; }
  ray(o, d, T) {
    const c = this.world(this.cx, this.cy, this.cz, t1).sub(o), a = c.dot(d), h = c.lengthSq() - a * a; if (h > this.r * this.r || a < -this.r || a - this.r > T) return T;
    const l = this.local(o, V()), u = d.clone().applyQuaternion(q1.copy(this.g.quaternion).invert()); return this.B.ray(l.x, l.y, l.z, u, T, this.M);
  }
  hit(p, r, kick, out) {
    if (this.far(p) > r) return 0; const l = this.local(p, V()), n = this.B.hit(l.x, l.y, l.z, r, out, this.M); if (!n) return 0; this.n -= n; this.dirty = true;
    const c = this.world(this.cx, this.cy, this.cz, t1).sub(p), s = kick * Math.min(9, r * .5) * Math.min(1, r / this.r) / (c.length() || 1); this.vx += c.x * s; this.vz += c.z * s; this.v = Math.max(-3, this.v - Math.max(0, c.y * s) - Math.abs(kick) * 1.5); this.lean = Math.min(.5, this.lean + .05 * Math.abs(kick)); return n;
  }
  slice(u, out) {
    const c = this.world(this.cx, this.cy, this.cz, t1).sub(u.o), a = Math.max(0, c.dot(u.d1)); if (a > u.len + this.r || c.lengthSq() - a * a > (this.r + a * u.d0.distanceTo(u.d1)) ** 2) return 0;
    const l = this.local(u.o, V()), R = v => v && v.clone().applyQuaternion(q1.copy(this.g.quaternion).invert()), n = this.B.slice(l, R(u.d0), R(u.d1), R(u.N), u.len, out, this.M); this.n -= n; if (n) this.dirty = true; return n;
  }
  split(D) { // つながりが切れた部分を分ける。小さいものは破片、大きいものは別のかたまりにする
    const { B, M } = this, nl = B.nl, seen = new Uint8Array(M.length), P = [];
    for (let s = 0; s < M.length; s++) { if (!M[s] || seen[s]) continue; const q = [s], L = []; seen[s] = 1; while (q.length) { const v = q.pop(); L.push(v); const c = B.list[v / nl | 0], k = v % nl, t = p => { if (M[p] && !seen[p]) { seen[p] = 1; q.push(p); } }; if (k) t(v - 1); if (k < nl - 1) t(v + 1); for (let e = 0; e < 4; e++) { const b = B.nb(c, e); if (b) t(b.n * nl + k); } } P.push(L); }
    P.sort((a, b) => b.length - a.length); const g = []; let made = 0;
    P.forEach((L, i) => { if (L.length < 5) for (const q of L) { M[q] = 0; g.push(B.list[q / nl | 0], q % nl); } else if (i && made < 3 && D.fall.length + D.born.length < FMAX) { for (const q of L) M[q] = 0; made++; D.born.push(new Falling(B, L, this)); } else return; this.n -= L.length; });
    if (g.length) { this.world(this.cx, this.cy, this.cz, t1); D.debris(B, g, t1.x, t1.y, t1.z, .35, this); }
  }
  step(dt, D) {
    const B = this.B, nl = B.nl; this.t += dt; this.v += 17 * dt; this.drop += this.v * dt; this.lean *= 1 + dt * 1.1; this.ang = Math.min(this.max, this.ang + this.lean * dt); const gone = [], lim = B.S * 2.5; this.vx *= 1 - dt * .5; this.vz *= 1 - dt * .5; this.sx = Math.max(-lim, Math.min(lim, this.sx + this.vx * dt)); this.sz = Math.max(-lim, Math.min(lim, this.sz + this.vz * dt));
    for (const c of B.list) {
      let k = 0; const o = c.n * nl; while (k < nl && !this.M[o + k]) k++; if (k === nl) continue; let s = k - 1; while (s >= 0 && !B.alive[o + s]) s--;
      let gap = B.base + k * B.lh - (s >= 0 ? B.base + (s + 1) * B.lh : B.gy); if (B.mh && s < 0) gap = B.y0 - B.gy + k * B.lh;
      while (k < nl && this.drop > gap) { if (this.M[o + k]) { this.M[o + k] = 0; this.n--; gone.push(c, k); if (s >= 0 && hash(o + k, this.n) < .8) { B.alive[o + s] = 0; B.left--; B.dirty = true; gone.push(c, s); s--; while (s >= 0 && !B.alive[o + s]) s--; } } k++; gap += B.lh; }
    }
    if (gone.length) { this.v = Math.max(5, this.v * .9); this.dirty = true; D.crushed(B, gone, this); }
    this.g.position.set(this.x0 + this.sx - this.s0, this.y0 - this.drop, this.z0 + this.sz - this.r0); this.g.quaternion.setFromAxisAngle(this.ax, this.ang).multiply(this.q0); return this.n > 0 && this.t < 30;
  }
  end() { this.g.removeFromParent(); this.mesh.geometry.dispose(); }
}

import { FIX } from './tier.js';
const ND = FIX.debris;
export class Destruction {
  constructor(w, fx, audio) {
    this.w = w; this.fx = fx; this.audio = audio; this.q = []; this.fall = []; this.born = []; this.at = new THREE.Vector3(); this.dirty = new Set(); this.check = new Set(); this.time = 0; this.shake = 0; this.score = { cells: 0, blds: 0, yen: 0, trees: 0 }; this.onBreak = () => { }; this.onBlast = () => { }; this.onCrush = () => { }; this.onGas = () => { }; this.gas = []; this.gain = 0; this.onDent = () => { };
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (.7 + hash(x * 9, y * 9, z * 9) * .6), y * (.6 + hash(y * 9, z * 9, x * 9) * .7), z * (.7 + hash(z * 9, x * 9, y * 9) * .6)); } g.computeVertexNormals();
    this.im = new THREE.InstancedMesh(g, simple({}, 'float n=vn(vWP.xz*3.+vWP.y*2.); diffuseColor.rgb*=.65+.6*n;', 'debris'), ND); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ND * 3), 3); this.im.instanceMatrix.array.fill(0); this.im.frustumCulled = false; this.im.receiveShadow = true; w.scene.add(this.im);
    this.dp = new Float32Array(ND * 3); this.dv = new Float32Array(ND * 3); this.da = new Float32Array(ND * 4); this.ds = new Float32Array(ND * 3); this.dw = new Float32Array(ND); this.dg = new Float32Array(ND); this.on = new Uint8Array(ND); this.head = 0; this.tg = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; this.m4 = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3();
  }
  reset() { this.q.length = this.gas.length = 0; for (const f of this.fall) f.end(); this.fall.length = this.born.length = 0; this.dirty.clear(); this.check.clear(); this.on.fill(0); this.im.instanceMatrix.array.fill(0); this.im.instanceMatrix.needsUpdate = true; }
  cost(y) { this.score.yen += y; this.gain += y; this.gainT = 1.8; }
  wake(x, z, r, k) { const { dp, dv, ds, on, dw } = this; for (let i = 0; i < ND; i++) { const a = i * 3; if (on[i] || !ds[a] || Math.random() > k || (dp[a] - x) ** 2 + (dp[a + 2] - z) ** 2 > r * r) continue; on[i] = 1; dv[a + 1] = 6 + Math.random() * 8; dw[i] = (Math.random() - .5) * 8; } } // 積もった破片を舞い上げる
  kick(x, z, r) { const { dp, dv, ds, on, dw } = this; for (let i = 0; i < ND; i++) { const a = i * 3; if (on[i] || !ds[a] || !this.im.instanceMatrix.array[i * 16 + 15]) continue; const X = dp[a] - x, Z = dp[a + 2] - z, d = Math.hypot(X, Z); if (d > r) continue; const s = (1 - d / r) * 9; on[i] = 1; dv[a] = X / (d + 1) * s; dv[a + 1] = s * (.6 + Math.random()); dv[a + 2] = Z / (d + 1) * s; dw[i] = (Math.random() - .5) * 8; } }
  ray(o, d, max) { let T = max; for (const f of this.fall) if (f.n) T = f.ray(o, d, T); return T < max ? { t: T } : null; } // 落下中のかたまりへの当たり
  pos(B, c, k, f) { const y = B.base + (k + .5) * B.lh; return f ? f.world(c.cx, y, c.cz, this.at) : this.at.set(B.ox + c.cx, y, B.oz + c.cz); }
  slice(o, d0, d1, len) { // レーザー：前フレームとの間を隙間なく面で切る
    const n = new THREE.Vector3().crossVectors(d0, d1), ang = n.length(), N = ang > 2e-4 ? n.divideScalar(ang) : null, mid = d0.clone().add(d1).normalize(), s = this.w.k / 65536; if (this.fall.length) this.q.push({ at: this.time, f: 1, cut: { o: o.clone(), d0, d1, N, len } });
    for (const c of this.w.cells.values()) {
      if (!c.n) continue; const px = c.ox + s / 2 - o.x, pz = c.oz + s / 2 - o.z, cr = s * .71 + c.maxR, dh = Math.hypot(mid.x, mid.z) || 1e-6, a = (px * mid.x + pz * mid.z) / dh; if (a < -cr || a > len + cr || Math.abs(px * mid.z - pz * mid.x) / dh > cr + Math.max(0, a) * ang) continue; const m = c.meta;
      for (let i = 0; i < c.n; i++) {
        const q = i * 16, x = m[q + 4] + c.ox - o.x, z = m[q + 5] + c.oz - o.z, r = m[q + 6], b = c.broken[i]; if (b && !b.left) continue; const t = (x * mid.x + z * mid.z) / dh; if (t < -r || t > len + r || Math.abs(x * mid.z - z * mid.x) / dh > r + Math.max(0, t) * ang * .6 + 1) continue; const y = o.y + mid.y / dh * t, sl = Math.abs(mid.y / dh) * r + Math.max(0, t) * ang + 3; if (y + sl < m[q + 2] || y - sl > m[q + 3]) continue;
        if (!b) { const K = Math.min(9, 1 + Math.ceil(ang * Math.max(t, 1) / 2.5)); let ok = false; for (let j = 0; j <= K && !ok; j++) { const v = d0.clone().lerp(d1, j / K).normalize(); ok = this.w.rayB(c, i, o.x - c.ox, o.y, o.z - c.oz, v, len) < len; } if (!ok) continue; }
        this.q.push({ c, i, at: this.time + Math.max(0, t) / 2500, cut: { o: o.clone(), d0, d1, N, len } });
      }
    }
  }
  chunk(x, y, z, vx, vy, vz, s, c) {
    const i = this.head; this.head = (i + 1) % ND; const a = i * 3; this.dp[a] = x; this.dp[a + 1] = y; this.dp[a + 2] = z; this.dv[a] = vx; this.dv[a + 1] = vy; this.dv[a + 2] = vz; const r = Math.random; this.ds[a] = s * (.5 + r()); this.ds[a + 1] = s * (.25 + r() * .6); this.ds[a + 2] = s * (.5 + r() * .9);
    this.v1.set(r() - .5, r() - .5, r() - .5).normalize(); this.da.set([this.v1.x, this.v1.y, this.v1.z, r() * 6], i * 4); this.dw[i] = (r() - .5) * 9; this.dg[i] = this.w.heightAt(x + vx * .8, z + vz * .8); this.on[i] = 1; const k = .75 + r() * .4; this.im.instanceColor.array.set([Math.pow(c[0] / 255, 2.2) * k, Math.pow(c[1] / 255, 2.2) * k, Math.pow(c[2] / 255, 2.2) * k], a); this.im.instanceColor.needsUpdate = true;
  }
  get(c, i) { let B = c.broken[i]; if (!B) { B = new Broken(this.w, c, i); c.broken[i] = B; this.w.broken.set(B.key, B); B.remesh(); if (c.mesh) this.w.hide(c, i); } B.used = this.time; return B; }
  blast(p, r, o = {}) { // 半径 r の爆発。距離に応じて波のように伝わる
    const L = this.w.near(p.x, p.z, r * 1.15 + 2); for (const [c, i] of L) { const m = c.meta, a = i * 16; if (p.y - r * 1.15 > m[a + 3] || p.y + r * 1.15 < m[a + 2]) continue; const d = Math.hypot(m[a + 4] + c.ox - p.x, m[a + 5] + c.oz - p.z) - m[a + 6]; this.q.push({ c, i, x: p.x, y: p.y, z: p.z, r, at: this.time + Math.max(0, d) / 260, k: o.kick ?? 1 }); }
    if (this.fall.length) this.q.push({ at: this.time, f: 1, p: p.clone(), r, k: o.kick ?? 1 }); this.onBlast(p, r, o); if (r > 2.5) this.w.fellTrees(p.x, p.z, r * .9, (x, y, z) => { if (y < p.y - r || y > p.y + r) return; this.score.trees++; this.cost(3e5); const a = Math.atan2(z - p.z, x - p.x), s = 12 + Math.random() * 14; for (let j = 0; j < 2; j++) this.chunk(x, y + 2 + j * 2, z, Math.cos(a) * s, 8 + Math.random() * 10, Math.sin(a) * s, 1.1, j ? [70, 104, 48] : [96, 74, 52]); });
  }
  debris(B, gone, x, y, z, kick, f) {
    const nl = B.nl, n = gone.length / 2, lim = Math.min(n, 46), st = n / lim; let vol = 0; for (let i = 0; i < gone.length; i += 2) vol += gone[i].A * B.lh; this.score.cells += n; this.cost(vol * PRICE[B.style]);
    for (let q = 0; q < lim; q++) { const i = Math.floor(q * st) * 2, c = gone[i], k = gone[i + 1], { x: cx, y: cy, z: cz } = this.pos(B, c, k, f); let dx = cx - x, dy = cy - y, dz = cz - z; const l = Math.hypot(dx, dy, dz) || 1, pc = n < 12 ? 3 : 1; for (let j = 0; j < pc; j++) { const s = kick * (7 + Math.random() * 20), J = () => (Math.random() - .5) * 9; this.chunk(cx + J() * .15 * B.S * .5, cy + J() * .1 * B.lh * .4, cz + J() * .15 * B.S * .5, dx / l * s + J(), dy / l * s + 4 + Math.random() * 9 * kick, dz / l * s + J(), Math.min(4.2, B.S * (.25 + Math.random() * .3)), Math.random() < .5 ? B.C : [122, 116, 108]); } }
    const pf = Math.min(9, 2 + n / 12); for (let q = 0; q < pf; q++) { const i = Math.floor(Math.random() * n) * 2, p = this.pos(B, gone[i], gone[i + 1], f); this.fx.dust(p.x, p.y, p.z, B.S * 1.3 + 2, B.C); }
    this.tally(B);
  }
  cutFx(B, out, f) { let vol = 0; const n = out.length / 2; for (let i = 0; i < out.length; i += 2) vol += out[i].A * B.lh; this.score.cells += n; this.cost(vol * PRICE[B.style]); for (let j = 0; j < Math.min(5, n); j++) { const i = Math.floor(Math.random() * n) * 2, { x, y, z } = this.pos(B, out[i], out[i + 1], f), r = () => (Math.random() - .5) * 9; this.chunk(x, y, z, r(), 2 + Math.random() * 4, r(), Math.min(1.6, B.S * .22), [255, 150, 70]); this.fx.puff(x, y, z, r() * .3, 1, r() * .3, B.S * .5, 1, .45, 9, 3.2, 1.2, .8, 1); if (j < 2) this.fx.puff(x, y, z, r() * .3, 3, r() * .3, B.S * .4, 1.6, 1.8, .2, .19, .18, .4); } this.tally(B); }
  undermine(x, z, r) { // 足元の地面を失った建物は穴へ崩れ落ちる
    const w = this.w; for (const [c, i] of w.near(x, z, r)) { const m = c.meta, a = i * 16; if (m[a + 12] === 5 || c.broken[i]?.sunk) continue; const X = m[a + 4], Z = m[a + 5], g = w.rings(c, i)[0], y0 = m[a + 2]; let s = 0, n = 0; const hole = (px, pz) => { n++; if (w.heightAt(px + c.ox, pz + c.oz) < y0 - 9) s++; }; hole(X, Z); const st = Math.max(2, Math.ceil(g.length / 16) * 2); for (let q = 0; q < g.length; q += st) { hole(X + (g[q] - X) * .85, Z + (g[q + 1] - Z) * .85); hole(X + (g[q] - X) * .45, Z + (g[q + 1] - Z) * .45); }
      if (s / n < .34) continue; const T = this.get(c, i), L = []; T.sunk = T.dirty = true; this.dirty.add(T); for (let q = 0; q < T.alive.length; q++) if (T.alive[q]) L.push(q); if (L.length) { T.gy = Math.min(T.gy, w.heightAt(X + c.ox, Z + c.oz)); this.fall.push(new Falling(T, L)); this.dirty.add(T); this.check.add(T); } }
  }
  above(B) { // 上に載っている別棟（塔の上層など）も、下を失えば落ちる
    if (B.style === 4) return; const X = B.ox + B.cx, Z = B.oz + B.cz;
    for (const [c, i] of this.w.near(X, Z, B.rad)) {
      const m = c.meta, a = i * 16, y0 = m[a + 2]; if (m[a + 15] < 2 || m[a + 12] === 4 || y0 < B.y0 || y0 > B.y1 + 4) continue; const b = c.broken[i]; if (b && (b === B || !b.left)) continue;
      const x = m[a + 4], z = m[a + 5], r = this.w.rings(c, i)[0]; let s = +this.w.solidAt(x + c.ox, y0 - 1, z + c.oz), n = 1; const st = Math.max(2, Math.ceil(r.length / 12) * 2); for (let q = 0; q < r.length; q += st) { n++; s += +this.w.solidAt(x + (r[q] - x) * .8 + c.ox, y0 - 1, z + (r[q + 1] - z) * .8 + c.oz); }
      if (s / n > .3) continue; const T = this.get(c, i), L = []; for (let q = 0; q < T.alive.length; q++) if (T.alive[q]) L.push(q); if (L.length) { this.fall.push(new Falling(T, L)); this.dirty.add(T); this.check.add(T); }
    }
  }
  tally(B) { if (!B.counted && B.left < B.total * .35) { B.counted = true; if (B.style !== 4 && this.onBreak(B) !== false) this.score.blds++; } }
  crushed(B, gone, f) {
    let y = 1e9, vol = 0; for (let i = 0; i < gone.length; i += 2) { y = Math.min(y, B.base + gone[i + 1] * B.lh); vol += gone[i].A * B.lh; } y = Math.max(B.gy, y - f.drop); const n = gone.length / 2; this.score.cells += n; this.cost(vol * PRICE[B.style]);
    const lim = Math.min(26, n * 2); for (let q = 0; q < lim; q++) { const c = gone[Math.floor(Math.random() * n) * 2], a = Math.atan2(c.cz - B.cz, c.cx - B.cx) + (Math.random() - .5) * 1.4, s = 5 + Math.random() * Math.min(24, 8 + B.rad * .4); this.chunk(B.ox + c.cx + f.sx, y + Math.random() * B.lh, B.oz + c.cz + f.sz, Math.cos(a) * s, 3 + Math.random() * 9, Math.sin(a) * s, Math.min(4, B.S * (.25 + Math.random() * .35)), Math.random() < .5 ? B.C : [126, 120, 112]); }
    const pf = Math.min(12, 2 + n / 8); for (let q = 0; q < pf; q++) { const c = gone[Math.floor(Math.random() * n) * 2], a = Math.atan2(c.cz - B.cz, c.cx - B.cx), s = 5 + Math.random() * 14 + Math.min(10, B.rad * .2); this.fx.dust(B.ox + c.cx + f.sx, y + 2, B.oz + c.cz + f.sz, Math.min(26, B.S * 1.7 + 3 + B.rad * .12), B.C, Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s); }
    const d = Math.hypot(B.ox + B.cx - this.w.eye.x, B.oz + B.cz - this.w.eye.z); this.shake = Math.max(this.shake, Math.min(1, vol / 2500) * 60 / (60 + d)); this.audio.crush(Math.min(1, vol / 3000), d); if (y < B.gy + 12) this.onCrush(B.ox + B.cx, B.gy, B.oz + B.cz, B.rad, vol); this.tally(B); if (!B.dent && (B.style < 4 || B.style > 5) && B.left < B.total * .15) { B.dent = 1; this.onDent(B.ox + B.cx, B.oz + B.cz, B.rad); }
  }
  step(dt) {
    this.time += dt; const t0 = performance.now(); let n = 0; this.w.busy = 0;
    if (this.q.length) { this.q.sort((a, b) => a.at - b.at); while (this.q.length && this.q[0].at <= this.time && performance.now() - t0 < 6) {
      const q = this.q.shift(); let { c, i } = q;
      if (q.f) { for (const f of this.fall) { if (!f.n) continue; const out = []; if (q.cut) { if (f.slice(q.cut, out)) this.cutFx(f.B, out, f); } else if (f.hit(q.p, q.r, q.k, out)) this.debris(f.B, out, q.p.x, q.p.y, q.p.z, q.k, f); } continue; } if (c.dead) { const k = this.w.bkey(c, i), b = this.w.broken.get(k); if (!b) continue; c = null; q.B = b; }
      if (q.cut) { const B = q.B || this.get(c, i), u = q.cut, out = []; if (B.left && B.slice({ x: u.o.x - B.ox, y: u.o.y, z: u.o.z - B.oz }, u.d0, u.d1, u.N, u.len, out)) { this.dirty.add(B); this.check.add(B); this.cutFx(B, out); } continue; }
      if (c && !c.broken[i] && !this.touches(c, i, q)) continue; const B = q.B || this.get(c, i); if (!B.left) continue; const out = []; if (!B.hit(q.x - B.ox, q.y, q.z - B.oz, q.r, out)) continue; this.dirty.add(B); this.check.add(B); this.debris(B, out, q.x, q.y, q.z, q.k);
      if (!B.gas && B.style < 4 && !B.sk && this.gas.length < 3) { B.gas = 1; if (Math.random() < .035) { const j = Math.floor(Math.random() * out.length / 2) * 2, c = out[j]; this.gas.push({ t: .5 + Math.random() * 1.4, B, x: B.ox + c.cx, y: B.base + (out[j + 1] + .5) * B.lh, z: B.oz + c.cz, r: Math.min(26, 9 + B.S * 1.3) }); } } // まれに屋内で誘爆
    } }
    this.gas = this.gas.filter(g => { if ((g.t -= dt) > 0) return true; this.onGas(g, g.r); return false; });
    for (const B of this.check) { if (performance.now() - t0 > 6 && n) break; n++; this.check.delete(B); this.above(B); if (!B.left) continue; for (const L of B.unsupported()) { if (L.length < 4) { const g = []; for (const q of L) { B.alive[q] = 0; g.push(B.list[q / B.nl | 0], q % B.nl); } B.left -= L.length; B.dirty = true; this.debris(B, g, B.ox + B.cx, B.y1 + 20, B.oz + B.cz, .25); } else { this.fall.push(new Falling(B, L)); if (L.length > 60) this.audio.groan(Math.hypot(B.ox + B.cx - this.w.eye.x, B.oz + B.cz - this.w.eye.z)); } this.dirty.add(B); } }
    this.fall = this.fall.filter(f => { if (f.step(Math.min(dt, .05), this)) { if (f.B.dirty) this.dirty.add(f.B); return true; } f.end(); this.dirty.add(f.B); this.check.add(f.B); return false; });
    let fn = 0; if (this.fall.length) { const T = performance.now(); for (const f of this.fall.filter(f => f.dirty && T - f.at > Math.max(80, f.ms * 14)).sort((a, b) => a.at - b.at)) { if (fn && performance.now() - t0 > 6) break; fn++; f.split(this); if (f.n > 0) f.build(); } if (this.born.length) { this.fall.push(...this.born); this.born.length = 0; } } // 作り直しは 1 フレームの持ち時間内だけ
    { const T = performance.now(); let dn = 0; for (const B of this.dirty) { if (dn && performance.now() - t0 > 7) break; if (B.dirty && T < (B.next || 0)) continue; this.dirty.delete(B); if (B.dirty) { dn++; B.remesh(); const e = performance.now(); B.next = e + Math.min(220, Math.max(80, (e - T) * 14)); } } } /* 続けて撃たれている建物は、重い物ほど間隔をあけて作り直す */
    if (this.w.broken.size > 700) { let o = null; for (const b of this.w.broken.values()) if (b.mesh && !this.fall.some(f => f.B === b) && (!o || b.used < o.used)) o = b; if (o && o.used < this.time - 20) { o.alive.fill(0); o.left = 0; o.dispose(); } }
    this.w.busy = performance.now() - t0; if (this.w.busy < 4) (this.w.lumps ||= new Lumps(this.w)).step(dt); this.stepDebris(dt);
  }
  touches(c, i, q) {
    const m = c.meta, a = i * 16, x = q.x - c.ox, z = q.z - c.oz, dy = Math.max(m[a + 2] - q.y, 0, q.y - m[a + 3]); if (dy > q.r) return false; const r2 = q.r * q.r - dy * dy, R = this.w.rings(c, i); if (inPoly(R, x, z)) return true;
    for (const r of R) for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) { const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * ex + (z - r[j + 1]) * ez) / (ex * ex + ez * ez || 1))), fx = r[j] + ex * t - x, fz = r[j + 1] + ez * t - z; if (fx * fx + fz * fz < r2) return true; } return false;
  }
  stepDebris(dt) {
    const { dp, dv, da, ds, dw, dg, on } = this; let any = 0, lo = ND, hi = 0; const M = this.im.instanceMatrix.array;
    for (let i = 0; i < ND; i++) {
      if (!on[i]) continue; any = 1; const a = i * 3; let tk = 0; if (PULL.length) { const g = this.tg; g.x = dp[a]; g.y = dp[a + 1]; g.z = dp[a + 2]; g.vx = dv[a]; g.vy = dv[a + 1]; g.vz = dv[a + 2]; tk = tug(g, dt); if (tk) { dv[a] = g.vx; dv[a + 1] = g.vy; dv[a + 2] = g.vz; } if (tk === 2) { on[i] = 0; ds[a] = ds[a + 1] = ds[a + 2] = 0; } } if (!tk) dv[a + 1] -= 17 * dt; const dr = 1 - dt * .12; dv[a] *= dr; dv[a + 2] *= dr;
      dp[a] += dv[a] * dt; dp[a + 1] += dv[a + 1] * dt; dp[a + 2] += dv[a + 2] * dt; da[i * 4 + 3] += dw[i] * dt; const h = ds[a + 1] * .3;
      if (dp[a + 1] < dg[i] + h) { const g = this.w.heightAt(dp[a], dp[a + 2]); dg[i] = g; if (dp[a + 1] < g + h) { dp[a + 1] = g + h; const v = -dv[a + 1]; if (v > 14 && Math.random() < .3) this.fx.dust(dp[a], g + .5, dp[a + 2], ds[a] * 1.4 + .8, [150, 142, 130]); if (v < 2.2) { on[i] = 0; } dv[a + 1] = v * .3; dv[a] *= .62; dv[a + 2] *= .62; dw[i] *= .5; } }
      this.v1.set(dp[a], dp[a + 1], dp[a + 2]); this.v2.set(da[i * 4], da[i * 4 + 1], da[i * 4 + 2]); this.qt.setFromAxisAngle(this.v2, da[i * 4 + 3]); this.v3.set(ds[a], ds[a + 1], ds[a + 2]); this.m4.compose(this.v1, this.qt, this.v3).toArray(M, i * 16); lo = Math.min(lo, i); hi = i;
    }
    if (any) { this.im.instanceMatrix.clearUpdateRanges(); this.im.instanceMatrix.addUpdateRange(lo * 16, (hi - lo + 1) * 16); this.im.instanceMatrix.needsUpdate = true; }
  }
}

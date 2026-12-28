import { FIX } from './tier.js';
import * as THREE from '../vendor/three.module.min.js';
import { buildingMat, groundMat, bedMat, U, simple } from './shaders.js';
import { hash, inPoly } from './meshbuf.js';
import { ready as weReady, rel } from './wealth.js';

export const C = 40075016.686, N = 48, M = N + 1;
export const toM = (lat, lon) => [lon / 360 + .5, .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)];
export const toLL = (x, y) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, (((x % 1) + 1) % 1) * 360 - 180];
const STRONG = /attraction|museum|castle|stadium|theatre|cinema|town_hall|railway|station|hospital|university|college|school|kindergarten|lodging|hotel|office|company|government|embassy|library|place_of_worship|monument|art_gallery|police|fire_station|courthouse|community_centre|zoo|aquarium|tower|department_store|mall|supermarket|post$|post_office|prison|nursing_home/;
const tkey = (z, x, y) => (y * 2 ** z + x) * 32 + z;

/* ---------- ワーカープール ---------- */
export class Pool {
  constructor(n, tiles) {
    this.id = 0; this.cb = new Map();
    this.w = Array.from({ length: n }, () => { // 読み込みに失敗したら、頼んだ仕事ごとやり直す
      const w = { busy: 0, sent: new Map(), n: 0, postMessage(m) { if (!w.up && m.id) w.sent.set(m.id, m); w.k.postMessage(m); } };
      const on = ({ data }) => { w.up = true; w.sent.clear(); if (data.forms) { this.onForms?.(...data.forms); return; } w.busy--; const c = this.cb.get(data.id); this.cb.delete(data.id); data.err ? c[1](new Error(data.err)) : c[0](data.r); };
      const start = () => { const k = w.k = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); k.onmessage = on; k.onerror = e => { if (w.up || w.n > 5) { console.error('worker', e.message, e.lineno); return; } k.terminate(); setTimeout(start, 300 * 2 ** w.n++); }; k.postMessage({ op: 'init', tiles }); for (const m of w.sent.values()) k.postMessage(m); }; start(); return w;
    });
  }
  pick(z, x, y) { const d = Math.max(0, z - 14); return this.w[((x >> d) + (y >> d)) % this.w.length]; }
  call(w, q) { w.busy++; const id = ++this.id; return new Promise((a, b) => { this.cb.set(id, [a, b]); w.postMessage({ ...q, id }); }); }
}

const gIdx = (() => {
  const a = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * M + i; a.push(p, p + M, p + 1, p + 1, p + M, p + M + 1); }
  const e = (s, i) => s === 0 ? i : s === 1 ? i * M + N : s === 2 ? N * M + N - i : (N - i) * M;
  for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) { const p = e(s, i), q = e(s, i + 1), P = M * M + s * M + i, Q = P + 1; a.push(p, q, P, q, Q, P); }
  return new THREE.BufferAttribute(new Uint16Array(a), 1);
})();
export function buildGeo(g) {
  const b = new THREE.BufferGeometry(), A = (n, a, s, nm) => b.setAttribute(n, new THREE.BufferAttribute(a, s, nm));
  A('position', g.pos, 3); A('normal', g.nor, 4, true); A('aCol', g.col, 4, true); A('aInfo', g.info, 4); A('aUv', g.uv, 2); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); return b;
}

/* ---------- 箱ではない建物の表面。三角形から「真上から見た高さ」の格子を作り、足場・当たり判定・破壊で共用する ---------- */
export class Skin {
  constructor(c, i) {
    const g = c.mesh.geometry, m = c.meta, I = g.index.array, a = m[i * 16 + 7], n = m[i * 16 + 8], P = g.attributes.position.array; this.g = g; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let q = a; q < a + n; q++) { const v = I[q] * 3; x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); }
    const N = this.N = 44, e = this.e = Math.max(x1 - x0, z1 - z0, 1) / (N - 1), H = this.H = new Float32Array(N * N).fill(-1e9); this.x0 = x0; this.z0 = z0; this.idx = I.slice(a, a + n);
    for (let q = 0; q < n; q += 3) {
      const [A, B, C] = [this.idx[q] * 3, this.idx[q + 1] * 3, this.idx[q + 2] * 3], ax = (P[A] - x0) / e, az = (P[A + 2] - z0) / e, bx = (P[B] - x0) / e, bz = (P[B + 2] - z0) / e, cx = (P[C] - x0) / e, cz = (P[C + 2] - z0) / e, D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-6) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)), j1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz) + .5)); j <= j1; j++) for (let k = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), k1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) + .5)); k <= k1; k++) { const u = ((bz - cz) * (k - cx) + (cx - bx) * (j - cz)) / D, v = ((cz - az) * (k - cx) + (ax - cx) * (j - cz)) / D, w = 1 - u - v; if (u < -.02 || v < -.02 || w < -.02) continue; const y = u * P[A + 1] + v * P[B + 1] + w * P[C + 1]; if (y > H[j * N + k]) H[j * N + k] = y; }
    }
  }
  at(x, z) { const N = this.N, u = Math.max(0, Math.min(N - 1.001, (x - this.x0) / this.e)), v = Math.max(0, Math.min(N - 1.001, (z - this.z0) / this.e)), i = u | 0, j = v | 0, f = u - i, g = v - j, H = this.H, p = j * N + i; let s = 0, w = 0; for (const [q, k] of [[p, (1 - f) * (1 - g)], [p + 1, f * (1 - g)], [p + N, (1 - f) * g], [p + N + 1, f * g]]) if (H[q] > -1e8) { s += H[q] * k; w += k; } return w > 1e-3 ? s / w : -1e9; }
}

/* ---------- 木 ---------- */
function palmGeo() { // ヤシ：曲がった幹と垂れる葉
  const P = [], K = [], Q = [], t = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { K.push(...k); Q.push(0, 1, 0); } }, H = 7.2, bend = y => .9 * (y / H) ** 2, T = [.19, .15, .10], tr = (y, r, i) => [bend(y) + Math.cos(i * 1.2566) * r, y, Math.sin(i * 1.2566) * r];
  for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) { const y0 = H * s / 3, y1 = H * (s + 1) / 3, r0 = .24 - s * .04, r1 = .2 - s * .04; t(tr(y0, r0, i), tr(y1, r1, i), tr(y1, r1, i + 1), T); t(tr(y0, r0, i), tr(y1, r1, i + 1), tr(y0, r0, i + 1), T); }
  for (let i = 0; i < 9; i++) { const a = i * .698 + (i % 2) * .2, c = Math.cos(a), s = Math.sin(a), L = 2.9 + (i % 3) * .3, up = i % 2 ? .9 : .35, at = (u, w, d) => [bend(H) + c * L * u - s * w, H + up * Math.sin(u * 2.4) * 1.1 - 1.9 * u * u + d, s * L * u + c * w], k = [.06, .12 + (i % 3) * .015, .035]; for (const e of [-1, 1]) { const f = [at(0, 0, .05), at(.45, 0, .05), at(1, 0, 0)], g = [at(.12, e * .28, -.12), at(.55, e * .5, -.28)]; const o = e > 0 ? (a, b, c) => { t(a, c, b, k); t(a, b, c, k); } : (a, b, c) => { t(a, b, c, k); t(a, c, b, k); }; o(f[0], f[1], g[0]); o(f[1], g[1], g[0]); o(f[1], f[2], g[1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); return g;
}
function treeGeo(con, low) {
  const P = [], K = [], Q = []; const add = (g, r, gg, b, y, jit) => { if (g.index) g = g.toNonIndexed(); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), j = 1 + (hash(x * 97, yy * 97, z * 97) - .5) * jit; P.push(x * j, yy * j + y, z * j); if (con < 0) Q.push(0, 0, 0); else { const l = Math.hypot(x, yy * (con ? .5 : 1) + .4, z) || 1; Q.push(x / l, (yy * (con ? .5 : 1) + .4) / l, z / l); } const s = .68 + .4 * Math.min(1, Math.max(0, (yy + y) / 8)); K.push(r * s, gg * s, b * s); } };
  add(new THREE.CylinderGeometry(.14, .24, 2.6, 5, 1, true), .13, .085, .05, 1.3, 0);
  if (con) { add(new THREE.ConeGeometry(1.9, 3.6, 7), .04, .075, .042, 3.2, .3); add(new THREE.ConeGeometry(1.45, 3.1, 7), .045, .085, .046, 5.1, .3); add(new THREE.ConeGeometry(.9, 2.6, 6), .05, .095, .05, 7, .3); }
  else { add(new THREE.IcosahedronGeometry(low ? 2.05 : 1.95, low ? 1 : 2), .085, .125, .042, 4.5, .5); add(new THREE.IcosahedronGeometry(1.35, low ? 0 : 1).translate(1.15, 0, .5), .10, .145, .05, 5.3, .5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); return g;
}
const clampI = v => Math.max(0, Math.min(3, Math.floor(v)));
const CG = 64, ckey = (x, z) => (Math.floor(x / CG) + 4e4) * 1e5 + Math.floor(z / CG) + 4e4;
const segD = (c, x, z) => { if (!c.s) return Math.hypot(x - c.x, z - c.z); const ex = c.x2 - c.x, ez = c.z2 - c.z, t = Math.max(0, Math.min(1, ((x - c.x) * ex + (z - c.z) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - c.x - ex * t, z - c.z - ez * t); };
const treeG = [treeGeo(0), treeGeo(1), palmGeo()], treeL = [treeGeo(0, 1), treeG[1], treeG[2]], treeT = v => v < 0 ? 1 : v > 5 ? 2 : 0, treeS = v => Math.abs(v > 5 ? v - 10 : v), treeMat = simple({ vertexColors: true }, `float leaf=step(.09,max(vColor.g-vColor.r,0.)*3.+step(vColor.r,vColor.g)*.1), dd=length(cameraPosition-vWP), nr=1.-smoothstep(30.,140.,dd);
  float q=vn(vWP.xy*4.3+vWP.z*3.1)*.6+vn(vWP.zy*8.7+vWP.x*5.)*.4; if(leaf>.5&&nr>0.&&q<(1.-smoothstep(.0,.75,abs(dot(N,V))))*.72*nr) discard;
  diffuseColor.rgb*=(.7+.6*vn(vWP.xz*.21))*mix(1.,.45+1.05*q,leaf*(.35+.65*nr));  totalEmissiveRadiance+=diffuseColor.rgb*pow(max(dot(-V,uSun),0.),4.)*1.2*smoothstep(0.,.1,uSun.y);`, 'tree');

export class World {
  constructor(scene, pool) {
    this.scene = scene; this.pool = pool; this.formed = new Set(); pool.onForms = (x, y, ch) => { const tk = y * 16384 + x; this.formed.add(tk); for (const c of this.cells.values()) if (c.tk === tk && ch.includes((c.x & 3) + 4 * (c.y & 3)) && !c.tg) c.stale = true; }; this.epoch = 0; this.tiles = new Map(); this.cells = new Map(); this.broken = new Map(); this.places = new Map(); this.install = []; this.craters = []; this.cgrid = new Map(); this.dm = 0;
    this.quality = 1; this.group = new THREE.Group(); scene.add(this.group); this.ox = .5; this.oy = .5; this.k = C; this.frame = 0;
  }
  reset(lat, lon) {
    this.epoch++; [this.ox, this.oy] = toM(lat, lon); this.k = C * Math.cos(lat * Math.PI / 180); this.lat = lat;
    for (const t of this.tiles.values()) this.freeTile(t); for (const c of this.cells.values()) this.freeCell(c); for (const b of this.broken.values()) b.dispose();
    this.tiles.clear(); this.cells.clear(); this.broken.clear(); this.places.clear(); this.install.length = 0; this.craters.length = 0; this.cgrid.clear();
  }
  freeTile(t) { if (t.bm) { t.bm.geometry.dispose(); t.bm = null; } if (t.pm) { t.pm.geometry.dispose(); t.pm = null; } if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.map.dispose(); t.glow.dispose(); t.map.image?.close?.(); t.glow.image?.close?.(); t.mesh.material.dispose(); t.mesh = null; } }
  freeCell(c) { this.cc = null; if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); } for (const t of c.trees || []) { this.group.remove(t); t.dispose(); } c.mesh = null; c.trees = null; c.dead = true; }
  xz(lat, lon) { const [a, b] = toM(lat, lon); let d = a - this.ox; d -= Math.round(d); return [d * this.k, (b - this.oy) * this.k]; }
  ll(x, z) { return toLL(this.ox + x / this.k, this.oy + z / this.k); }

  /* 地形 LOD（四分木） */
  treeLod(cam) { // 遠い木は簡単な形にし、影は届く範囲だけ
    for (const c of this.cells.values()) if (c.trees) for (const im of c.trees) { const b = im.boundingSphere, d = Math.hypot(b.center.x + c.ox - cam.x, b.center.y - cam.y, b.center.z + c.oz - cam.z) - b.radius, g = d < 45 ? treeG[im.kind] : d > 60 ? treeL[im.kind] : im.geometry; if (im.geometry !== g) im.geometry = g; im.castShadow = d < 230 * Math.max(1, this.alt / 100); }
  }
  update(cam, dirX, dirZ) {
    if (this.eye) this.treeLod(this.eye);
    this.frame++; const k = this.k, want = [], show = new Set(), mx = this.ox + cam.x / k, my = this.oy + cam.z / k, alt = Math.max(0, cam.y - this.heightAt(cam.x, cam.z)); this.alt = alt;
    const now = this.frame, rec = (z, x, y) => {
      const s = k / 2 ** z, x0 = (x / 2 ** z - this.ox) * k, z0 = (y / 2 ** z - this.oy) * k, dx = Math.max(x0 - cam.x, 0, cam.x - x0 - s), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - s), d = Math.hypot(dx, dz, alt * .9);
      const key = tkey(z, x, y); let t = this.tiles.get(key); const split = z < 16 && d < s * (z === 15 ? .75 : 1.05) * this.quality;
      if (t) t.used = now;
      if (split) {
        const c = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) c.push([z + 1, x * 2 + i, y * 2 + j]);
        const res = c.map(a => rec(...a)), L = res.flatMap(r => r[1]); if (res.every(r => r[0])) return [true, L];
        if (t && t.mesh) { if (z < 13 && L.some(q => q.z > z && cam.x >= q.x0 && cam.z >= q.z0 && cam.x < q.x0 + q.size && cam.z < q.z0 + q.size)) { t.low = now; return [true, [...L, t]]; } /* 足元がもう細かいなら戻さず、粗い地面は下に沈めて隙間だけ埋める */ return [true, [t]]; } if (!t && z < 12) want.push({ z, x, y, key, d: d + s * .35 }); return [false, L];
      }
      if (t && t.mesh) return [true, [t]]; if (!t) want.push({ z, x, y, key, d: d * .8 }); return [false, []];
    };
    const z = 9, n = 2 ** z, cx = Math.floor(mx * n), cy = Math.floor(my * n);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (cy + j >= 0 && cy + j < n) { for (const t of rec(z, cx + i, cy + j)[1]) show.add(t); }
    for (const [key, t] of this.tiles) { if (t.mesh) { t.mesh.visible = show.has(t); if (t.bm) t.bm.visible = U.uUnder.value > 0; const y = t.low === now ? -30 : 0; if (t.mesh.position.y !== y) { t.mesh.position.y = y; t.mesh.updateMatrix(); t.mesh.updateMatrixWorld(true); } } if (now - t.used > (t.z > 13 ? 240 : 900) && !show.has(t) && !t.busy) { this.freeTile(t); this.tiles.delete(key); } }
    // 建物セル
    const R0 = 1150 * this.quality, R1 = (3000 + Math.min(1500, alt * 2)) * (this.far || this.quality), s = k / 65536, gx = Math.floor(mx * 65536), gy = Math.floor(my * 65536), r = Math.ceil(R1 / s), eye = this.eye || cam, ex = cam.x - eye.x, ez = cam.z - eye.z, go = this.go, gl = go ? Math.hypot(go.x, go.z) : 0, fast = Math.min(1, gl / 600), fx = gl > 60 ? go.x / gl : dirX, fz = gl > 60 ? go.z / gl : dirZ; let front = R1 + Math.hypot(ex, ez); // front: 進む先で、まだ街ができていない一番近い所までの距離
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = gx + i, y = gy + j, wx = (x + .5) / 65536, wz = (y + .5) / 65536, X = (wx - this.ox) * k - cam.x, Z = (wz - this.oy) * k - cam.z, d = Math.hypot(X, Z) - s * .5; if (d > R1 || y < 0 || y > 65535) continue;
      const lv = d < R0 && alt < 1800 ? 1 : 0, key = y * 65536 + x, c = this.cells.get(key); if (c) { c.used = now; c.d = d; } if ((!c || c.busy) && gl > 20) { const a = X + ex, b = Z + ez, l = Math.hypot(a, b); if (l < front && (a * go.x + b * go.z) > l * gl * .8) front = l; }
      if (!c || ((c.level < lv || (c.stale && !c.busy)) && !c.up)) { const f = fast > .3 ? ((X + ex) * fx + (Z + ez) * fz) / (Math.hypot(X + ex, Z + ez) + 1) : (X * dirX + Z * dirZ) / (Math.hypot(X, Z) + 1); if (fast > .5 && f < -.2 && d > 500) continue; /* 速いときは進む先を優先し、後ろは読まない */ want.push({ cell: 1, x, y, key, level: c ? Math.max(lv, c.level) : lv, old: c, d: Math.max(0, d) * (1.25 + fast * .6 - f * (.35 + fast * .6)) + (c ? c.stale ? 40 : 250 : 60) }); }
    }
    for (const [key, c] of this.cells) { if (now - c.used > 200 && !c.up) { if (c.busy) continue; this.freeCell(c); this.cells.delete(key); this.cc = null; } else if (c.trees) for (const t of c.trees) t.visible = c.d < 900 * this.quality && alt < 900; if (c.mesh) c.mesh.visible = c.d < R1 + 400; }
    this.front = Math.hypot(Math.max(0, front - s * .7), alt * .9); want.sort((a, b) => a.d - b.d); this.pending = want.length;
    for (const q of want) { const w = this.pool.pick(q.cell ? 16 : q.z, q.x, q.y); if (w.busy >= 5) continue; q.cell ? this.reqCell(w, q) : this.reqTile(w, q); }
  }
  flush() {
    const t0 = performance.now(); while (this.install.length && performance.now() - t0 < 5) { this.install.shift()(); this.cc = null; }
    if (this.dug) this.digAll();
  }
  async reqTile(w, { z, x, y, key }) {
    const t = { z, x, y, busy: true, used: this.frame }, ep = this.epoch; this.tiles.set(key, t); const n = 2 ** z; let r;
    try { r = await this.pool.call(w, { op: 'ground', z, x: ((x % n) + n) % n, y, k: this.k, res: z >= 16 ? FIX.ground : 512 }); } catch (e) { console.warn('ground', z, x, y, e.message); setTimeout(() => { if (this.tiles.get(key) === t) this.tiles.delete(key); }, 4000); return; }
    if (ep !== this.epoch) { r.bmp.close(); r.gl.close(); return; }
    this.install.push(() => {
      if (ep !== this.epoch) return; t.busy = false; t.hs = r.hs; t.bed = r.bed; t.wm = r.wm; t.wet = r.wet; const g = new THREE.BufferGeometry(); g.setIndex(gIdx);
      g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(r.uv, 2));
      const T = b => { const q = new THREE.Texture(b); q.flipY = false; q.generateMipmaps = true; q.minFilter = THREE.LinearMipmapLinearFilter; q.needsUpdate = true; return q; };
      t.map = T(r.bmp); t.map.colorSpace = THREE.SRGBColorSpace; t.map.anisotropy = 8; t.glow = T(r.gl); t.mesh = new THREE.Mesh(g, groundMat(t.map, t.glow)); t.size = this.k / n; t.x0 = (x / n - this.ox) * this.k; t.z0 = (y / n - this.oy) * this.k;
      if (t.bed) this.bedMesh(t); t.mesh.position.set(t.x0, 0, t.z0); t.mesh.receiveShadow = true; t.mesh.visible = false; t.mesh.updateMatrixWorld(); t.mesh.matrixAutoUpdate = false; this.group.add(t.mesh); if (this.craters.length) { t.cq = new Set(this.craters); this.dug = 1; } for (const p of r.places) this.places.set(p.n + p.c, p); if (this.places.size > 6000) this.places.clear();
    });
  }
  async reqCell(w, { x, y, key, level, old, d }) {
    const c = { x, y, level, busy: true, used: this.frame, d: 0, n: 0 }, ep = this.epoch; if (old) old.up = true; else this.cells.set(key, c); let r;
    await weReady; if (ep !== this.epoch) return; const we = rel(...toLL((x + .5) / 65536, (y + .5) / 65536));
    try { r = await this.pool.call(w, { op: 'cell', we, x: ((x % 65536) + 65536) % 65536, y, k: this.k, level, d, fast: this.go && Math.hypot(this.go.x, this.go.z) > 120 }); } catch (e) { console.warn('cell', x, y, e.message); setTimeout(() => { if (old) old.up = false; else if (this.cells.get(key) === c) this.cells.delete(key); }, 4000); return; }
    if (ep !== this.epoch) return;
    this.install.push(() => {
      if (ep !== this.epoch) return; c.busy = false; c.meta = r.meta; c.n = r.meta.length / 16; c.ri = r.ri; c.pts = r.pts; c.pois = r.pois; c.tg = r.tg; c.skins = []; c.ox = (x / 65536 - this.ox) * this.k; c.oz = (y / 65536 - this.oy) * this.k; c.broken = new Array(c.n); c.used = this.frame; c.maxR = 0; c.top = -1e9; c.tk = (y >> 2) * 16384 + (x >> 2); c.stale = !r.tg && this.formed.has(c.tk);
      for (let i = 0; i < c.n; i++) { c.maxR = Math.max(c.maxR, c.meta[i * 16 + 6]); c.top = Math.max(c.top, c.meta[i * 16 + 3]); }
      if (r.geo.idx.length) {
        c.mesh = new THREE.Mesh(buildGeo(r.geo), buildingMat); c.mesh.position.set(c.ox, 0, c.oz); c.mesh.castShadow = c.mesh.receiveShadow = true; c.mesh.updateMatrixWorld(); c.mesh.matrixAutoUpdate = false; this.group.add(c.mesh);
        for (let i = 0; i < c.n; i++) { const b = this.broken.get(this.bkey(c, i)); if (b) { c.broken[i] = b; this.hide(c, i); } }
      }
      if (r.trees.length) {
        c.trees = []; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
        const G = new Map(), sq = this.k / 65536 / 2; for (let i = 0; i < r.trees.length; i += 4) { const g = treeT(r.trees[i + 3]) * 1e4 + clampI(r.trees[i] / sq) * 10 + clampI(r.trees[i + 2] / sq); G.has(g) ? G.get(g).push(i) : G.set(g, [i]); } // 約 250m 四方ごとに分け、見えない分と遠い分を省く
        for (const [g, L] of G) {
          const type = Math.floor(g / 1e4);
          const im = new THREE.InstancedMesh(treeG[type], treeMat, L.length); L.forEach((i, j) => { const a = treeS(r.trees[i + 3]); im.setMatrixAt(j, m4.compose(p.set(r.trees[i], r.trees[i + 1] - .2, r.trees[i + 2]), q.setFromAxisAngle(Y, i), s.set(a, a * (.9 + hash(i) * .3), a))); });
          im.position.set(c.ox, 0, c.oz); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.kind = type; im.updateMatrix(); im.matrixAutoUpdate = false; this.group.add(im); c.trees.push(im);
        }
      }
      if (old) { this.freeCell(old); } this.cells.set(key, c);
    });
  }
  skin(c, i) { return c.meta[i * 16 + 13] > 255 && c.mesh ? c.skins[i] ||= new Skin(c, i) : null; }
  topOf(c, i, x, z) { const s = this.skin(c, i); return s ? s.at(x, z) : c.meta[i * 16 + 3]; }
  rayB(c, i, x, y, z, d, T) { // まだ壊れていない建物へのレイ
    const m = c.meta, a = i * 16, y0 = m[a + 2], y1 = m[a + 3], R = this.rings(c, i), h = this.rayPrism(R, y0, y1, x, y, z, d, T), s = h < T && this.skin(c, i); if (!s) return h;
    const st = Math.max(.35, s.e * .6), end = Math.min(T, h + m[a + 6] * 2 + (y1 - y0)); for (let t = h + .02; t < end; t += st) { const X = x + d.x * t, Y = y + d.y * t, Z = z + d.z * t; if (Y < y0 || Y > y1 + st) return T; if (Y <= s.at(X, Z) && inPoly(R, X, Z)) return Math.max(h, t - st * .5); } return T;
  }
  bkey(c, i) { return c.tk * 8388608 + c.meta[i * 16]; }
  hide(c, i) { const ix = c.mesh.geometry.index, a = c.meta[i * 16 + 7], n = c.meta[i * 16 + 8]; ix.array.fill(0, a, a + n); ix.addUpdateRange(a, n); ix.needsUpdate = true; }
  rings(c, i) { const o = c.meta[i * 16 + 9], n = c.meta[i * 16 + 10], R = []; for (let r = 0; r < n; r++) { const s = c.ri[(o + r) * 2], l = c.ri[(o + r) * 2 + 1]; R.push(c.pts.subarray(s * 2, (s + l) * 2)); } return R; }

  /* 地面の凹み：触れた格子だけ細かく割り直し、すり鉢状に掘り下げる */
  crater(x, z, R, dep, x2, z2) { // x2,z2 を渡すと溝になる
    let c = null; const s = x2 !== undefined; if (!s) for (const q of this.cgrid.get(ckey(x, z)) || []) if (!q.s && Math.hypot(q.x - x, q.z - z) < q.R * .4 && R > q.R * .45 && R < q.R * 1.5) { c = q; break; }
    if (c) { if (c.dep > 4000) return; c.dep += dep * .9; c.R = Math.min(c.R * 1.012, c.R0 * 1.8); if (c.R * 1.75 > c.L) this.reg(c, c.R * 2.2); } // 同じ場所を撃つほど深くなる
    else { c = { x, z, R, R0: R, dep, s, x2, z2, p: Math.random() * 6.3, q: Math.random() * 6.3 }; this.craters.push(c); this.reg(c, R * 1.75); }
    for (const t of this.tiles.values()) if (t.mesh && t.z > 13) (t.cq ||= new Set()).add(c); this.dug = 1;
  }
  digAll() { // 穴の形の作り直しは、見えている地面だけ、升目ごとに 1 コマ 3 ミリ秒まで。隠れている分は、見えたときに直す。当たり判定は off() がすぐ反映する
    const t0 = performance.now(), end = t0 + 3; if (t0 < (this.digT || 0) || (this.busy > 4 && (this.skipD = !this.skipD))) return; /* 建物の崩れで忙しいコマの次は、1 回おきに休む */ let left = 0;
    for (const t of this.tiles.values()) { if (!t.mesh?.visible) continue; if (t.cq) { this.mark(t, t.cq); t.cq = null; } if (t.todo?.size) { if (performance.now() < end) this.patch(t, end); left += t.todo.size; } } if (!left) this.digT = t0 + 120;
  }
  reg(c, L) { // 影響する範囲を格子に登録する。穴が広がったら登録し直す
    const { x, z, x2, z2, s } = c, again = c.L > 0; c.L = L; const a0 = Math.floor((Math.min(x, x2 ?? x) - L) / CG), a1 = Math.floor((Math.max(x, x2 ?? x) + L) / CG), b0 = Math.floor((Math.min(z, z2 ?? z) - L) / CG), b1 = Math.floor((Math.max(z, z2 ?? z) + L) / CG);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { if (s && segD(c, (a + .5) * CG, (b + .5) * CG) > L + CG * .71) continue; const k = (a + 4e4) * 1e5 + b + 4e4, g = this.cgrid.get(k); if (!g) this.cgrid.set(k, [c]); else if (!again || !g.includes(c)) g.push(c); }
  }
  off(x, z) { // 凹みの深さ。this.dm に土の露出度を返す
    this.dm = 0; const L = this.cgrid.get(ckey(x, z)); if (!L) return 0; let s = 0, tr = 0, dm = 0;
    for (const c of L) {
      if (!c.s) { const X = x - c.x, Z = z - c.z, m = c.R * 1.75; if (X * X + Z * Z >= m * m) continue; } let q = segD(c, x, z) / c.R; if (q >= 1.75) continue; if (c.s) { if (q < 1) tr = Math.min(tr, -c.dep * Math.min(1, (1 - q) * 1.7)); dm = Math.max(dm, q < .75 ? 1 : Math.max(0, 1.15 - q) * 1.4); continue; }
      const a = Math.atan2(z - c.z, x - c.x); q /= .88 + .07 * Math.sin(a * 3 + c.p) + .05 * Math.sin(a * 7 + c.q); if (q >= 1.75) continue; const asp = c.dep / c.R, u = asp > .5 ? Math.max(0, 1 - q ** (2 + Math.min(6, (asp - .5) * 2.4))) : Math.max(0, 1 - q * q), e = (q - 1.06) / .24; s += -c.dep * u * (.55 + .45 * u) + Math.min(1.5, c.dep * .2) * Math.exp(-e * e) * Math.min(1, (1.75 - q) * 4); dm = Math.max(dm, Math.min(1, (1.7 - q) * 1.35));
    }
    this.dm = s < -20 ? 1 + (-s - 20) / 1000 : dm; if (s < -6000) s = -6000; return Math.min(s, 2.4) + tr;
  }
  mark(t, C) { // 穴がかかる升目を、作り直しの待ち行列に入れる
    const st = t.size / N, set = t.todo ||= new Set(), x1 = t.x0 + t.size, z1 = t.z0 + t.size;
    for (const c of C) { const L = c.R * 1.75, m = L + st * .71; if (Math.max(c.x, c.x2 ?? c.x) + m < t.x0 || Math.min(c.x, c.x2 ?? c.x) - m > x1 || Math.max(c.z, c.z2 ?? c.z) + m < t.z0 || Math.min(c.z, c.z2 ?? c.z) - m > z1) continue; const lo = (v, w, o) => Math.max(0, Math.floor((Math.min(v, w ?? v) - L - o) / st)), hi = (v, w, o) => Math.min(N - 1, Math.floor((Math.max(v, w ?? v) + L - o) / st)); for (let j = lo(c.z, c.z2, t.z0), j1 = hi(c.z, c.z2, t.z0); j <= j1; j++) for (let i = lo(c.x, c.x2, t.x0), i1 = hi(c.x, c.x2, t.x0); i <= i1; i++) if (segD(c, t.x0 + (i + .5) * st, t.z0 + (j + .5) * st) < m) set.add(j * N + i); }
  }
  patch(t, end) { // 待っている升目を、end の時刻まで少しずつ作る
    const st = t.size / N, n = 8, V = n + 1, vn = V * V, set = [], g0 = t.mesh.geometry, P0 = g0.attributes, h = t.hs, K = Math.max(6, Math.min(60, Math.round((end - performance.now()) / (this.cms ||= .12)))), T0 = performance.now(); for (const p of t.todo) { set.push(p); t.todo.delete(p); if (set.length >= K) break; }
    if (!t.slot) { t.slot = new Map(); t.cap = 0; g0.setIndex(gIdx.clone()); } const ix = g0.index; let fresh = 0;
    for (const p of set) if (!t.slot.has(p)) { t.slot.set(p, t.slot.size); ix.array.fill(0, p * 6, p * 6 + 6); fresh = 1; const j = p / N | 0, i = p % N, cut = (s, k) => { const o = (N * N + s * N + k) * 6; ix.array.fill(0, o, o + 6); }; if (!j) cut(0, i); if (i === N - 1) cut(1, j); if (j === N - 1) cut(2, N - 1 - i); if (!i) cut(3, N - 1 - j); } // 継ぎ目隠しの縁も、穴にかかる所は消す
    if (fresh) ix.needsUpdate = true;
    if (t.slot.size > t.cap) { // 容量を倍にして作り直す
      const cap = t.cap = Math.min(N * N, Math.max(64, t.slot.size, t.cap * 2)), g = new THREE.BufferGeometry(), o = t.pm?.geometry; for (const [k, s, T, nm] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['aUv', 2, Float32Array], ['aDm', 1, Float32Array]]) { const a = new T(cap * vn * s); if (o) a.set(o.attributes[k].array); g.setAttribute(k, new THREE.BufferAttribute(a, s, nm)); }
      const I = new Uint32Array(cap * n * n * 6); let q = 0; for (let s = 0; s < cap; s++) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const p = s * vn + b * V + a; I[q++] = p; I[q++] = p + V; I[q++] = p + 1; I[q++] = p + 1; I[q++] = p + V; I[q++] = p + V + 1; } g.setIndex(new THREE.BufferAttribute(I, 1));
      if (o) { o.dispose(); t.pm.geometry = g; } else { t.pm = new THREE.Mesh(g, t.mesh.material); t.pm.receiveShadow = true; t.pm.frustumCulled = false; t.pm.matrixAutoUpdate = false; t.pm.matrixWorldNeedsUpdate = true; t.mesh.add(t.pm); t.pm.updateMatrixWorld(); }
    }
    const A = t.pm.geometry.attributes, po = A.position.array, no = A.normal.array, uv = A.aUv.array, dm = A.aDm.array, e = st / n, F = this.F ||= new Float32Array(121), n0 = P0.normal.array;
    for (const p of set) {
      const s = t.slot.get(p), i = p % N, j = (p / N) | 0, v0 = s * vn, c = j * M + i, X = t.x0 + i * st, Z = t.z0 + j * st; for (let b = -1; b <= V; b++) for (let a = -1; a <= V; a++) { F[(b + 1) * 11 + a + 1] = this.off(X + a * e, Z + b * e); if (a >= 0 && b >= 0 && a < V && b < V) dm[v0 + b * V + a] = this.dm; }
      for (let b = 0; b < V; b++) for (let a = 0; a < V; a++) {
        const v = v0 + b * V + a, f = a / n, g = b / n, y = f + g < 1 ? h[c] + (h[c + 1] - h[c]) * f + (h[c + M] - h[c]) * g : h[c + M + 1] + (h[c + M] - h[c + M + 1]) * (1 - f) + (h[c + 1] - h[c + M + 1]) * (1 - g), k = (b + 1) * 11 + a + 1, w = [(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g], B = q => n0[c * 4 + q] * w[0] + n0[c * 4 + 4 + q] * w[1] + n0[(c + M) * 4 + q] * w[2] + n0[(c + M) * 4 + 4 + q] * w[3], ny = B(1) || 1;
        po[v * 3] = i * st + a * e; po[v * 3 + 1] = y + F[k]; po[v * 3 + 2] = j * st + b * e; const nx = B(0) / ny - (F[k + 1] - F[k - 1]) / (2 * e), nz = B(2) / ny - (F[k + 11] - F[k - 11]) / (2 * e), l = 1 / Math.hypot(nx, 1, nz); no[v * 3] = nx * l; no[v * 3 + 1] = l; no[v * 3 + 2] = nz * l; uv[v * 2] = (i + f) / N; uv[v * 2 + 1] = (j + g) / N;
      }
      for (const k in A) A[k].addUpdateRange(v0 * A[k].itemSize, vn * A[k].itemSize);
    }
    for (const k in A) A[k].needsUpdate = true; t.pm.geometry.setDrawRange(0, t.slot.size * n * n * 6); this.cms = Math.max(.02, Math.min(.5, this.cms * .8 + (performance.now() - T0) / set.length * .2)); /* 1 升にかかる時間を覚えて、次の数を決める */
  }
  bedMesh(t) { // 海底。海の中にいるときだけ描く
    t.mesh.material.side = THREE.DoubleSide; const P = new Float32Array(M * M * 3), I = [], b = t.bed, hs = t.hs, dp = n => b[n] - hs[n], e = t.size / N; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const n = j * M + i; P[n * 3] = i * e; P[n * 3 + 1] = b[n]; P[n * 3 + 2] = j * e; if (i < N && j < N && Math.min(dp(n), dp(n + 1), dp(n + M), dp(n + M + 1)) < -.6) I.push(n, n + M, n + 1, n + 1, n + M, n + M + 1); }
    if (!I.length) { t.bed = null; return; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); t.bm = new THREE.Mesh(g, bedMat); t.bm.receiveShadow = true; t.bm.visible = U.uUnder.value > 0; t.bm.matrixAutoUpdate = false; t.bm.matrixWorldNeedsUpdate = true; t.mesh.add(t.bm);
  }
  bed(x, z) { // 水の上なら水底の高さ、それ以外は null。水面の高さは base() と同じ
    const mx = this.ox + x / this.k, my = this.oy + z / this.k; for (let q = 16; q >= 9; q--) { const n = 2 ** q, a = mx * n, b = my * n, i = Math.floor(a), j = Math.floor(b), t = this.tiles.get(tkey(q, i, j)); if (!t || !t.hs) continue; if (!t.bed || !t.wm[((b - j) * 128 | 0) * 128 + ((a - i) * 128 | 0)]) return null; const u = (a - i) * N, v = (b - j) * N, I = Math.min(N - 1, u | 0), J = Math.min(N - 1, v | 0), f = u - I, g = v - J, p = J * M + I, at = h => f + g < 1 ? h[p] + (h[p + 1] - h[p]) * f + (h[p + M] - h[p]) * g : h[p + M + 1] + (h[p + M] - h[p + M + 1]) * (1 - f) + (h[p + 1] - h[p + M + 1]) * (1 - g); return Math.min(at(t.bed), at(t.hs) - 2.3); } return null;
  }
  under(x, y, z, m = .3) { return y < this.base(x, z) - m && this.bed(x, z) !== null; } // 水の中か
  floor(x, y, z) { if (y < this.base(x, z) - .3) { const b = this.bed(x, z); if (b !== null) return b; } const h = this.heightAt(x, z); return this.deck ? Math.max(h, this.deck(x, y, z)) : h; } // その高さから見た足元
  wet(x, z) { return this.kind(x, z) === 1; }
  kind(x, z) { // 0 舗装など 1 水 2 緑 3 砂や土。 地面の絵の色から水面かどうかを調べる
    const mx = this.ox + x / this.k, my = this.oy + z / this.k; for (let q = 16; q >= 12; q--) { const n = 2 ** q, a = mx * n, b = my * n, t = this.tiles.get(tkey(q, Math.floor(a), Math.floor(b))); if (!t?.mesh) continue; if (!t.wet) { const c = this.wc ||= new OffscreenCanvas(128, 128).getContext('2d', { willReadFrequently: true }); c.drawImage(t.map.image, 0, 0, 128, 128); const d = c.getImageData(0, 0, 128, 128).data, o = t.wet = new Uint8Array(16384), l = v => (v / 255) ** 2.2; for (let i = 0; i < 16384; i++) { const r = l(d[i * 4]), G = l(d[i * 4 + 1]), b = l(d[i * 4 + 2]); o[i] = b - Math.max(r, G) * 1.25 > .25 ? 1 : G > r * 1.12 && G > b * 1.25 ? 2 : r > b * 1.45 && r > .1 ? 3 : 0; } } return t.wet[(((b - Math.floor(b)) * 128) | 0) * 128 + (((a - Math.floor(a)) * 128) | 0)]; } return 0;
  }
  groundRay(o, d, T) {
    if (this.under(o.x, o.y, o.z)) { const sy = this.base(o.x, o.z); // 海中から：海底か、海面か、岸に当たるまで
      for (let t = 0, p = 0; t < T; p = t, t += Math.max(.6, Math.min(12, t * .02 + .6))) { const y = o.y + d.y * t; if (y > sy) return T; const b = this.bed(o.x + d.x * t, o.z + d.z * t); if (b === null || y < b) return p; } return T;
    }
    const dh = Math.hypot(d.x, d.z), hole = this.cgrid.size > 0; let t = 0, pt = 0; while (t < T) { const X = o.x + d.x * t, Z = o.z + d.z * t, g0 = this.base(X, Z), cut = hole ? this.off(X, Z) : 0, h = o.y + d.y * t - g0 - cut; if (h < 0) { let a = pt, b = t; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; o.y + d.y * m < this.heightAt(o.x + d.x * m, o.z + d.z * m) ? b = m : a = m; } return b; } pt = t; const hb = h + cut; t += cut < -4 && hb < 6 ? Math.max(.5, Math.min(h * .6, 1.2 / (dh + .02))) : Math.max(1.5, Math.min(h, hb > 0 ? hb : 1) * .6, t * .01); /* 穴の中は壁を突き抜けないよう細かく進む */ if (d.y > 0 && h > 3000) break; } return T; }

  heightAt(x, z) { const h = this.base(x, z); return this.cgrid.size ? h + this.off(x, z) : h; }
  base(x, z) {
    const mx = this.ox + x / this.k, my = this.oy + z / this.k;
    for (let q = 16; q >= 9; q--) {
      const n = 2 ** q, a = mx * n, b = my * n, i = Math.floor(a), j = Math.floor(b), t = this.tiles.get(tkey(q, i, j)); if (!t || !t.hs) continue;
      const u = (a - i) * N, v = (b - j) * N, I = Math.min(N - 1, u | 0), J = Math.min(N - 1, v | 0), f = u - I, g = v - J, h = t.hs, p = J * M + I;
      return f + g < 1 ? h[p] + (h[p + 1] - h[p]) * f + (h[p + M] - h[p]) * g : h[p + M + 1] + (h[p + M] - h[p + M + 1]) * (1 - f) + (h[p + 1] - h[p + M + 1]) * (1 - g);
    }
    return 0;
  }
  solidAt(x, y, z) { for (const [c, i] of this.near(x, z, 0)) { const a = i * 16, m = c.meta; if (y < m[a + 2] || y > m[a + 3]) continue; const b = c.broken[i]; if (b ? b.solid(x - c.ox, y, z - c.oz) : inPoly(this.rings(c, i), x - c.ox, z - c.oz) && y <= this.topOf(c, i, x - c.ox, z - c.oz)) return true; } return false; }
  cand(x, z) { // 64 m 四方ごとに、関わる区画だけを覚えておく。区画が増減したら忘れる（this.cc = null）
    const C = this.cc ||= new Map(), a = Math.floor(x / 64), b = Math.floor(z / 64), k = a * 1e6 + b; let L = C.get(k); if (L) return L; if (C.size > 3000) C.clear(); L = []; const s = this.k / 65536, X = a * 64, Z = b * 64; for (const c of this.cells.values()) { if (!c.n) continue; const m = c.maxR + 25; if (X + 64 > c.ox - m && X < c.ox + s + m && Z + 64 > c.oz - m && Z < c.oz + s + m) L.push(c); } C.set(k, L); return L;
  }
  *cellsIn(x, z, r) { const s = this.k / 65536; for (const c of r < 25 ? this.cand(x, z) : this.cells.values()) { if (!c.n) continue; const m = c.maxR + r; if (x > c.ox - m && x < c.ox + s + m && z > c.oz - m && z < c.oz + s + m) yield c; } }
  near(x, z, r) { const o = [], s = this.k / 65536; for (const c of r < 25 ? this.cand(x, z) : this.cells.values()) { if (!c.n) continue; const w = c.maxR + r; if (x <= c.ox - w || x >= c.ox + s + w || z <= c.oz - w || z >= c.oz + s + w) continue; const m = c.meta, X = x - c.ox, Z = z - c.oz; for (let i = 0; i < c.n; i++) { const a = i * 16, dx = m[a + 4] - X, dz = m[a + 5] - Z, q = m[a + 6] + r; if (dx * dx + dz * dz < q * q) o.push([c, i]); } } return o; }

  cam(o, d, max, skipGround) { return this.ray(o, d, max, skipGround); }
  ray(o, d, max, skipGround) { // 建物と地形へのレイキャスト
    let T = max, hit = null; const s = this.k / 65536, dh = d.x * d.x + d.z * d.z;
    for (const c of this.cells.values()) {
      if (!c.n) continue; const cr = s * .71 + c.maxR, px = c.ox + s / 2 - o.x, pz = c.oz + s / 2 - o.z, tc = dh > 1e-9 ? Math.max(0, Math.min(T, (px * d.x + pz * d.z) / dh)) : 0, ex = px - d.x * tc, ez = pz - d.z * tc; if (ex * ex + ez * ez > cr * cr) continue; if (d.y >= 0 && o.y > c.top) continue;
      const m = c.meta, X = o.x - c.ox, Z = o.z - c.oz;
      for (let i = 0; i < c.n; i++) {
        const a = i * 16, qx = m[a + 4] - X, qz = m[a + 5] - Z, r = m[a + 6], t = dh > 1e-9 ? Math.max(0, Math.min(T, (qx * d.x + qz * d.z) / dh)) : 0, fx = qx - d.x * t, fz = qz - d.z * t; if (fx * fx + fz * fz > r * r) continue;
        const b = c.broken[i]; let h;
        if (b) h = b.ray(X, o.y, Z, d, T); else h = this.rayB(c, i, X, o.y, Z, d, T);
        if (h < T) { T = h; hit = { c, i, b }; }
      }
    }
    if (!skipGround) { const g = this.groundRay(o, d, T); if (g < T) { T = g; hit = { ground: 1 }; } }
    return hit ? { t: T, ...hit } : null;
  }
  rayPrism(R, y0, y1, x, y, z, d, T) {
    let best = T; const chk = (t) => { const Y = y + d.y * t; return t >= 0 && t < best && Y >= y0 && Y <= y1; };
    for (const r of R) for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) { const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], q = d.x * ez - d.z * ex; if (Math.abs(q) < 1e-9) continue; const wx = r[j] - x, wz = r[j + 1] - z, t = (wx * ez - wz * ex) / q, u = (wx * d.z - wz * d.x) / q; if (u >= 0 && u <= 1 && chk(t)) best = t; }
    if (Math.abs(d.y) > 1e-6) for (const Y of [y1, y0]) { const t = (Y - y) / d.y; if (t >= 0 && t < best && inPoly(R, x + d.x * t, z + d.z * t)) best = t; }
    if (best === T && y > y0 && y < y1 && inPoly(R, x, z)) best = 0; return best;
  }
  fellTrees(x, z, r, cb) {
    const m4 = new THREE.Matrix4(), s = this.k / 65536; for (const c of this.cells.values()) if (c.trees && x > c.ox - r && x < c.ox + s + r && z > c.oz - r && z < c.oz + s + r) for (const im of c.trees) { const a = im.instanceMatrix.array; let ch = 0; for (let i = 0; i < im.count; i++) { const q = i * 16; if (!a[q + 5]) continue; const dx = a[q + 12] + c.ox - x, dz = a[q + 14] + c.oz - z; if (dx * dx + dz * dz < r * r) { cb(a[q + 12] + c.ox, a[q + 13], a[q + 14] + c.oz); a.fill(0, q, q + 12); a[q + 5] = 0; ch = 1; } } if (ch) im.instanceMatrix.needsUpdate = true; }
  }
  poiIn(R, ox, oz, cx, cz, rad) { // 建物の輪郭の内側にある施設から代表名を選ぶ
    let best = null, bs = 1e9; const s = this.k / 65536;
    for (const c of this.cells.values()) {
      if (!c.pois?.length || cx + rad < c.ox || cx - rad > c.ox + s || cz + rad < c.oz || cz - rad > c.oz + s) continue;
      for (const p of c.pois) { const x = p.x + c.ox - ox, z = p.z + c.oz - oz; if (!inPoly(R, x, z)) continue; const strong = STRONG.test(p.c) || STRONG.test(p.s), q = (strong ? 0 : 1000) + Math.min(900, p.r); if (q < bs) { bs = q; best = { n: p.n, strong }; } }
    }
    return best;
  }
  placeName(x, z) {
    const mx = this.ox + x / this.k, my = this.oy + z / this.k; let a = null, da = 1e9, b = null, db = 1e9;
    for (const p of this.places.values()) { const d = Math.hypot(p.x - mx, p.y - my); if (/city|town/.test(p.c)) { const q = d * (p.c === 'city' ? .12 + Math.min(p.r, 12) * .03 : 1); if (q < db) { db = q; b = p; } } else if (/village|suburb|quarter|neigh|hamlet|island/.test(p.c) && d < da) { da = d; a = p; } }
    return [a && da * this.k < 6000 ? a.n : '', b && db * this.k < 60000 ? b.n : ''];
  }
}

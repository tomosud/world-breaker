import * as THREE from '../vendor/three.module.min.js';
import { buildingMat, groundMat, simple } from './shaders.js';
import { hash, inPoly } from './meshbuf.js';

export const C = 40075016.686, N = 48, M = N + 1;
export const toM = (lat, lon) => [lon / 360 + .5, .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI)];
export const toLL = (x, y) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, (((x % 1) + 1) % 1) * 360 - 180];
const STRONG = /attraction|museum|castle|stadium|theatre|cinema|town_hall|railway|station|hospital|university|college|school|kindergarten|lodging|hotel|office|company|government|embassy|library|place_of_worship|monument|art_gallery|police|fire_station|courthouse|community_centre|zoo|aquarium|tower|department_store|mall|supermarket|post$|post_office|prison|nursing_home/;
const tkey = (z, x, y) => (y * 2 ** z + x) * 32 + z;

/* ---------- ワーカープール ---------- */
export class Pool {
  constructor(n, tiles) {
    this.id = 0; this.cb = new Map();
    this.w = Array.from({ length: n }, () => {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.busy = 0; w.postMessage({ op: 'init', tiles });
      w.onmessage = ({ data }) => { w.busy--; const c = this.cb.get(data.id); this.cb.delete(data.id); data.err ? c[1](new Error(data.err)) : c[0](data.r); }; w.onerror = e => console.error('worker', e.message, e.lineno); return w;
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

/* ---------- 木 ---------- */
function treeGeo(con) {
  const P = [], K = [], Q = []; const add = (g, r, gg, b, y, jit) => { if (g.index) g = g.toNonIndexed(); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), j = 1 + (hash(x * 97, yy * 97, z * 97) - .5) * jit; P.push(x * j, yy * j + y, z * j); if (con < 0) Q.push(0, 0, 0); else { const l = Math.hypot(x, yy * (con ? .5 : 1) + .4, z) || 1; Q.push(x / l, (yy * (con ? .5 : 1) + .4) / l, z / l); } const s = .68 + .4 * Math.min(1, Math.max(0, (yy + y) / 8)); K.push(r * s, gg * s, b * s); } };
  add(new THREE.CylinderGeometry(.14, .24, 2.6, 5, 1, true), .13, .085, .05, 1.3, 0);
  if (con) { add(new THREE.ConeGeometry(1.9, 3.6, 7), .04, .075, .042, 3.2, .3); add(new THREE.ConeGeometry(1.45, 3.1, 7), .045, .085, .046, 5.1, .3); add(new THREE.ConeGeometry(.9, 2.6, 6), .05, .095, .05, 7, .3); }
  else { add(new THREE.IcosahedronGeometry(1.95, 2), .085, .125, .042, 4.5, .5); add(new THREE.IcosahedronGeometry(1.35, 1).translate(1.15, 0, .5), .10, .145, .05, 5.3, .5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); return g;
}
const treeG = [treeGeo(0), treeGeo(1)], treeMat = simple({ vertexColors: true }, `float leaf=step(.09,max(vColor.g-vColor.r,0.)*3.+step(vColor.r,vColor.g)*.1), dd=length(cameraPosition-vWP), nr=1.-smoothstep(30.,140.,dd);
  float q=vn(vWP.xy*4.3+vWP.z*3.1)*.6+vn(vWP.zy*8.7+vWP.x*5.)*.4; if(leaf>.5&&nr>0.&&q<(1.-smoothstep(.0,.75,abs(dot(N,V))))*.72*nr) discard;
  diffuseColor.rgb*=(.7+.6*vn(vWP.xz*.21))*mix(1.,.45+1.05*q,leaf*(.35+.65*nr));  totalEmissiveRadiance+=diffuseColor.rgb*pow(max(dot(-V,uSun),0.),4.)*1.2*smoothstep(0.,.1,uSun.y);`, 'tree');

export class World {
  constructor(scene, pool) {
    this.scene = scene; this.pool = pool; this.epoch = 0; this.tiles = new Map(); this.cells = new Map(); this.broken = new Map(); this.places = new Map(); this.install = [];
    this.quality = 1; this.group = new THREE.Group(); scene.add(this.group); this.ox = .5; this.oy = .5; this.k = C; this.frame = 0;
  }
  reset(lat, lon) {
    this.epoch++; [this.ox, this.oy] = toM(lat, lon); this.k = C * Math.cos(lat * Math.PI / 180); this.lat = lat;
    for (const t of this.tiles.values()) this.freeTile(t); for (const c of this.cells.values()) this.freeCell(c); for (const b of this.broken.values()) b.dispose();
    this.tiles.clear(); this.cells.clear(); this.broken.clear(); this.places.clear(); this.install.length = 0;
  }
  freeTile(t) { if (t.mesh) { this.group.remove(t.mesh); t.mesh.geometry.dispose(); t.map.dispose(); t.glow.dispose(); t.map.image?.close?.(); t.glow.image?.close?.(); t.mesh.material.dispose(); t.mesh = null; } }
  freeCell(c) { if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); } for (const t of c.trees || []) { this.group.remove(t); t.dispose(); } c.mesh = null; c.trees = null; c.dead = true; }
  ll(x, z) { return toLL(this.ox + x / this.k, this.oy + z / this.k); }

  /* 地形 LOD（四分木） */
  update(cam, dirX, dirZ) {
    this.frame++; const k = this.k, want = [], show = new Set(), mx = this.ox + cam.x / k, my = this.oy + cam.z / k, alt = Math.max(0, cam.y - this.heightAt(cam.x, cam.z)); this.alt = alt;
    const now = this.frame, rec = (z, x, y) => {
      const s = k / 2 ** z, x0 = (x / 2 ** z - this.ox) * k, z0 = (y / 2 ** z - this.oy) * k, dx = Math.max(x0 - cam.x, 0, cam.x - x0 - s), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - s), d = Math.hypot(dx, dz, alt * .9);
      const key = tkey(z, x, y); let t = this.tiles.get(key); const split = z < 16 && d < s * (z === 15 ? .75 : 1.05) * this.quality;
      if (t) t.used = now;
      if (split) {
        const c = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) c.push([z + 1, x * 2 + i, y * 2 + j]);
        const res = c.map(a => rec(...a)), L = res.flatMap(r => r[1]); if (res.every(r => r[0])) return [true, L];
        if (t && t.mesh) return [true, [t]]; if (!t && z < 12) want.push({ z, x, y, key, d: d + s * .35 }); return [false, L];
      }
      if (t && t.mesh) return [true, [t]]; if (!t) want.push({ z, x, y, key, d: d * .8 }); return [false, []];
    };
    const z = 9, n = 2 ** z, cx = Math.floor(mx * n), cy = Math.floor(my * n);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (cy + j >= 0 && cy + j < n) { for (const t of rec(z, cx + i, cy + j)[1]) show.add(t); }
    for (const [key, t] of this.tiles) { if (t.mesh) t.mesh.visible = show.has(t); if (now - t.used > (t.z > 13 ? 240 : 900) && !show.has(t) && !t.busy) { this.freeTile(t); this.tiles.delete(key); } }
    // 建物セル
    const R0 = 1150 * this.quality, R1 = (3000 + Math.min(1500, alt * 2)) * this.quality, s = k / 65536, gx = Math.floor(mx * 65536), gy = Math.floor(my * 65536), r = Math.ceil(R1 / s);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const x = gx + i, y = gy + j, wx = (x + .5) / 65536, wz = (y + .5) / 65536, X = (wx - this.ox) * k - cam.x, Z = (wz - this.oy) * k - cam.z, d = Math.hypot(X, Z) - s * .5; if (d > R1 || y < 0 || y > 65535) continue;
      const lv = d < R0 && alt < 1800 ? 1 : 0, key = y * 65536 + x, c = this.cells.get(key); if (c) { c.used = now; c.d = d; }
      if (!c || (c.level < lv && !c.up)) { const f = (X * dirX + Z * dirZ) / (Math.hypot(X, Z) + 1); want.push({ cell: 1, x, y, key, level: lv, old: c, d: Math.max(0, d) * (1.25 - f * .35) + (c ? 250 : 60) }); }
    }
    for (const [key, c] of this.cells) { if (now - c.used > 200 && !c.up) { if (c.busy) continue; this.freeCell(c); this.cells.delete(key); } else if (c.trees) for (const t of c.trees) t.visible = c.d < 900 * this.quality && alt < 900; if (c.mesh) c.mesh.visible = c.d < R1 + 400; }
    want.sort((a, b) => a.d - b.d); this.pending = want.length;
    for (const q of want) { const w = this.pool.pick(q.cell ? 16 : q.z, q.x, q.y); if (w.busy >= 5) continue; q.cell ? this.reqCell(w, q) : this.reqTile(w, q); }
  }
  flush() {
    const t0 = performance.now(); while (this.install.length && performance.now() - t0 < 5) this.install.shift()();
  }
  async reqTile(w, { z, x, y, key }) {
    const t = { z, x, y, busy: true, used: this.frame }, ep = this.epoch; this.tiles.set(key, t); const n = 2 ** z; let r;
    try { r = await this.pool.call(w, { op: 'ground', z, x: ((x % n) + n) % n, y, k: this.k, res: z >= 16 ? 1024 : 512 }); } catch (e) { console.warn('ground', z, x, y, e.message); setTimeout(() => { if (this.tiles.get(key) === t) this.tiles.delete(key); }, 4000); return; }
    if (ep !== this.epoch) { r.bmp.close(); r.gl.close(); return; }
    this.install.push(() => {
      if (ep !== this.epoch) return; t.busy = false; t.hs = r.hs; const g = new THREE.BufferGeometry(); g.setIndex(gIdx);
      g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(r.uv, 2));
      const T = b => { const q = new THREE.Texture(b); q.flipY = false; q.generateMipmaps = true; q.minFilter = THREE.LinearMipmapLinearFilter; q.needsUpdate = true; return q; };
      t.map = T(r.bmp); t.map.colorSpace = THREE.SRGBColorSpace; t.map.anisotropy = 8; t.glow = T(r.gl); t.mesh = new THREE.Mesh(g, groundMat(t.map, t.glow)); t.size = this.k / n; t.x0 = (x / n - this.ox) * this.k; t.z0 = (y / n - this.oy) * this.k;
      t.mesh.position.set(t.x0, 0, t.z0); t.mesh.receiveShadow = true; t.mesh.visible = false; t.mesh.updateMatrixWorld(); t.mesh.matrixAutoUpdate = false; this.group.add(t.mesh); for (const p of r.places) this.places.set(p.n + p.c, p); if (this.places.size > 6000) this.places.clear();
    });
  }
  async reqCell(w, { x, y, key, level, old }) {
    const c = { x, y, level, busy: true, used: this.frame, d: 0, n: 0 }, ep = this.epoch; if (old) old.up = true; else this.cells.set(key, c); let r;
    try { r = await this.pool.call(w, { op: 'cell', x: ((x % 65536) + 65536) % 65536, y, k: this.k, level }); } catch (e) { console.warn('cell', x, y, e.message); setTimeout(() => { if (old) old.up = false; else if (this.cells.get(key) === c) this.cells.delete(key); }, 4000); return; }
    if (ep !== this.epoch) return;
    this.install.push(() => {
      if (ep !== this.epoch) return; c.busy = false; c.meta = r.meta; c.n = r.meta.length / 16; c.ri = r.ri; c.pts = r.pts; c.pois = r.pois; c.ox = (x / 65536 - this.ox) * this.k; c.oz = (y / 65536 - this.oy) * this.k; c.broken = new Array(c.n); c.used = this.frame; c.maxR = 0; c.top = -1e9; c.tk = (y >> 2) * 16384 + (x >> 2);
      for (let i = 0; i < c.n; i++) { c.maxR = Math.max(c.maxR, c.meta[i * 16 + 6]); c.top = Math.max(c.top, c.meta[i * 16 + 3]); }
      if (r.geo.idx.length) {
        c.mesh = new THREE.Mesh(buildGeo(r.geo), buildingMat); c.mesh.position.set(c.ox, 0, c.oz); c.mesh.castShadow = c.mesh.receiveShadow = true; c.mesh.updateMatrixWorld(); c.mesh.matrixAutoUpdate = false; this.group.add(c.mesh);
        for (let i = 0; i < c.n; i++) { const b = this.broken.get(this.bkey(c, i)); if (b) { c.broken[i] = b; this.hide(c, i); } }
      }
      if (r.trees.length) {
        c.trees = []; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
        for (let type = 0; type < 2; type++) {
          const L = []; for (let i = 0; i < r.trees.length; i += 4) if ((r.trees[i + 3] < 0) === !!type) L.push(i); if (!L.length) continue;
          const im = new THREE.InstancedMesh(treeG[type], treeMat, L.length); L.forEach((i, j) => { const a = Math.abs(r.trees[i + 3]); im.setMatrixAt(j, m4.compose(p.set(r.trees[i], r.trees[i + 1] - .2, r.trees[i + 2]), q.setFromAxisAngle(Y, i), s.set(a, a * (.9 + hash(i) * .3), a))); });
          im.position.set(c.ox, 0, c.oz); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); c.trees.push(im);
        }
      }
      if (old) { this.freeCell(old); } this.cells.set(key, c);
    });
  }
  bkey(c, i) { return c.tk * 8388608 + c.meta[i * 16]; }
  hide(c, i) { const ix = c.mesh.geometry.index, a = c.meta[i * 16 + 7], n = c.meta[i * 16 + 8]; ix.array.fill(0, a, a + n); ix.addUpdateRange(a, n); ix.needsUpdate = true; }
  rings(c, i) { const o = c.meta[i * 16 + 9], n = c.meta[i * 16 + 10], R = []; for (let r = 0; r < n; r++) { const s = c.ri[(o + r) * 2], l = c.ri[(o + r) * 2 + 1]; R.push(c.pts.subarray(s * 2, (s + l) * 2)); } return R; }

  heightAt(x, z) {
    const mx = this.ox + x / this.k, my = this.oy + z / this.k;
    for (let q = 16; q >= 9; q--) {
      const n = 2 ** q, a = mx * n, b = my * n, i = Math.floor(a), j = Math.floor(b), t = this.tiles.get(tkey(q, i, j)); if (!t || !t.hs) continue;
      const u = (a - i) * N, v = (b - j) * N, I = Math.min(N - 1, u | 0), J = Math.min(N - 1, v | 0), f = u - I, g = v - J, h = t.hs, p = J * M + I;
      return f + g < 1 ? h[p] + (h[p + 1] - h[p]) * f + (h[p + M] - h[p]) * g : h[p + M + 1] + (h[p + M] - h[p + M + 1]) * (1 - f) + (h[p + 1] - h[p + M + 1]) * (1 - g);
    }
    return 0;
  }
  solidAt(x, y, z) { for (const [c, i] of this.near(x, z, 0)) { const a = i * 16, m = c.meta; if (y < m[a + 2] || y > m[a + 3]) continue; const b = c.broken[i]; if (b ? b.solid(x - c.ox, y, z - c.oz) : inPoly(this.rings(c, i), x - c.ox, z - c.oz)) return true; } return false; }
  *cellsIn(x, z, r) { const s = this.k / 65536; for (const c of this.cells.values()) { if (!c.n) continue; const m = c.maxR + r; if (x > c.ox - m && x < c.ox + s + m && z > c.oz - m && z < c.oz + s + m) yield c; } }
  near(x, z, r) { const o = []; for (const c of this.cellsIn(x, z, r)) { const m = c.meta, X = x - c.ox, Z = z - c.oz; for (let i = 0; i < c.n; i++) { const a = i * 16, dx = m[a + 4] - X, dz = m[a + 5] - Z, q = m[a + 6] + r; if (dx * dx + dz * dz < q * q) o.push([c, i]); } } return o; }

  ray(o, d, max, skipGround) { // 建物と地形へのレイキャスト
    let T = max, hit = null; const s = this.k / 65536, dh = d.x * d.x + d.z * d.z;
    for (const c of this.cells.values()) {
      if (!c.n) continue; const cr = s * .71 + c.maxR, px = c.ox + s / 2 - o.x, pz = c.oz + s / 2 - o.z, tc = dh > 1e-9 ? Math.max(0, Math.min(T, (px * d.x + pz * d.z) / dh)) : 0, ex = px - d.x * tc, ez = pz - d.z * tc; if (ex * ex + ez * ez > cr * cr) continue; if (d.y >= 0 && o.y > c.top) continue;
      const m = c.meta, X = o.x - c.ox, Z = o.z - c.oz;
      for (let i = 0; i < c.n; i++) {
        const a = i * 16, qx = m[a + 4] - X, qz = m[a + 5] - Z, r = m[a + 6], t = dh > 1e-9 ? Math.max(0, Math.min(T, (qx * d.x + qz * d.z) / dh)) : 0, fx = qx - d.x * t, fz = qz - d.z * t; if (fx * fx + fz * fz > r * r) continue;
        const b = c.broken[i]; let h;
        if (b) h = b.ray(X, o.y, Z, d, T); else h = this.rayPrism(this.rings(c, i), m[a + 2], m[a + 3], X, o.y, Z, d, T);
        if (h < T) { T = h; hit = { c, i, b }; }
      }
    }
    if (!skipGround) { let t = 0, pt = 0; while (t < T) { const h = o.y + d.y * t - this.heightAt(o.x + d.x * t, o.z + d.z * t); if (h < 0) { let a = pt, b = t; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; o.y + d.y * m < this.heightAt(o.x + d.x * m, o.z + d.z * m) ? b = m : a = m; } if (b < T) { T = b; hit = { ground: 1 }; } break; } pt = t; t += Math.max(1.5, h * .6, t * .01); if (d.y > 0 && h > 3000) break; } }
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

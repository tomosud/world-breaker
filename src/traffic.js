// 道路データの上を走る車と、歩道を歩く人。爆発や倒壊が近づくと逃げ、巻き込まれると吹き飛ぶ
import { ready as weReady, rel } from './wealth.js';
import * as THREE from '../vendor/three.module.min.js';
import { patch } from './shaders.js';
import { PULL, tug } from './pull.js';

const R = Math.random;
const LEFT = [[24, 46, 122.5, 146], [49.8, 61, -11, 1.9], [-48, -10, 112, 179], [6, 30, 68, 89], [-11, 20.5, 97.3, 119.5], [22.1, 22.57, 113.83, 114.45], [-35, 5, 16, 42], [17.5, 18.6, -78.5, -76], [35.8, 36.1, 14.1, 14.6]];
const leftDrive = (a, o) => LEFT.some(b => a > b[0] && a < b[1] && o > b[2] && o < b[3]);

export function build(parts, extra = []) { // [中心x,y,z, 幅,高さ,奥行, 色, 種別, 上面の縮み]
  const P = [], N = [], C = [], K = [], F = [[0, 1, 2, 3, 0, 0, 1], [5, 4, 7, 6, 0, 0, -1], [1, 5, 6, 2, 1, 0, 0], [4, 0, 3, 7, -1, 0, 0], [3, 2, 6, 7, 0, 1, 0], [4, 5, 1, 0, 0, -1, 0]];
  for (const [x, y, z, w, h, d, c, k = 0, t = 0] of parts) {
    const V = [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]].map(([a, b, e]) => [x + a * w / 2 * (b > 0 ? 1 - t * .5 : 1), y + b * h / 2, z + e * d / 2 * (b > 0 ? 1 - t : 1)]);
    for (const f of F) for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...V[f[i]]); N.push(f[4], f[5], f[6]); C.push(...c); K.push(k); }
  }
  for (let [q, c, k = 0] of extra) { if (q.index) q = q.toNonIndexed(); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) { C.push(...c); K.push(k); } }
  const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', P, 3); A('normal', N, 3); A('color', C, 3); A('aK', K, 1); return g;
}
const W = [1, 1, 1], G = [.025, .032, .042], T = [.018, .018, .02], L = [.9, .88, .8], RD = [.45, .02, .02];
const wheels = (x, z, r) => [[-x, r, z], [x, r, z], [-x, r, -z], [x, r, -z]].map(p => [...p, .24, r * 2, r * 2, T, 5]);
const lamps = (w, y, l) => [[-w, y, l, .36, .17, .06, L, 1], [w, y, l, .36, .17, .06, L, 1], [-w, y, -l, .34, .16, .06, RD, 2], [w, y, -l, .34, .16, .06, RD, 2]];
const CARS = [
  { n: 200, l: 4.4, g: build([[0, .6, 0, 1.76, .56, 4.3, W, 0, .04], [0, 1.09, -.2, 1.56, .5, 2.5, G, 3, .24], [0, 1.35, -.2, 1.2, .05, 1.75, W], ...wheels(.8, 1.35, .32), ...lamps(.62, .68, 2.14)]) },
  { n: 36, l: 6.4, g: build([[0, 1.65, -.75, 2.1, 2.2, 4.4, [.86, .86, .84]], [0, 1.2, 2.2, 2, 1.5, 1.5, W, 0, .1], [0, 1.55, 2.5, 1.86, .6, 1.02, G, 3, .1], ...wheels(.92, 1.95, .42), ...lamps(.75, .75, 2.98)]) },
  { n: 16, l: 11, g: build([[0, 1.7, 0, 2.45, 2.7, 10.8, W], [0, 2.05, 0, 2.5, .95, 10.2, G, 3], [0, 2, 5.38, 2.2, 1.3, .1, G, 3], ...wheels(1.1, 3.4, .5), ...lamps(.95, .75, 5.42)]) },
  { n: 5, l: 10.6, g: build([[0, 1.55, 4.1, 2.3, 2.3, 1.9, W, 0, .06], [0, 2.05, 4.75, 2.1, .8, .72, G, 3, .1], [0, .75, -.6, 1.1, .35, 9, T], [0, 1.95, -1.05, 2.42, .3, 7.5, [.62, .05, .03]], [1.06, 2, -5, .5, .5, .06, [.95, .55, .02], 7], [0, 1.1, -5, 1.6, .5, .08, [.9, .75, .05]], [0, 3.2, -1, .7, .2, 5, [.4, .42, .44]], ...wheels(1.05, 3.4, .5), ...wheels(1.05, 2.2, .5).slice(2), ...lamps(.9, .8, 5.08)], [[new THREE.CylinderGeometry(1.2, 1.2, 7.6, 16).rotateX(Math.PI / 2).translate(0, 2, -1.05), [.8, .82, .85], 3]]) } // タンクローリー：当たると大爆発
];
const CN = CARS.length;
// 街角の爆発物：0=赤いドラム缶の山、1=ガスタンク
const RC = [.62, .05, .03], drum = (x, y, z) => [[x, y + .45, z, .56, .9, .4, RC], [x, y + .45, z, .4, .9, .56, RC], [x, y + .5, z, .6, .1, .6, [.85, .7, .1]], [x, y + .91, z, .44, .03, .44, T]];
const PROP = [
  { n: 60, r: 12, g: build([...drum(-.35, 0, 0), ...drum(.35, 0, .1), ...drum(0, 0, .72), ...drum(0, .93, .25), [0, 1.9, .25, .1, .06, .1, RD, 2]]) },
  { n: 40, r: 21, g: build([[0, 1.25, 0, 1.5, 1.1, 4, [.82, .82, .8]], [0, 1.25, 0, 1.1, 1.5, 4, [.82, .82, .8]], [0, 1.25, 0, 1, 1, 4.7, [.75, .75, .73]], [0, 1.25, 0, 1.54, .28, 3, RC], [0, .3, 1.3, 1.2, .6, .3, T], [0, .3, -1.3, 1.2, .6, .3, T], [0, 2.12, 0, .3, .26, .3, RC], [0, 2.28, 0, .12, .08, .12, RD, 2]]) }
];
const PAL = [[.75, .76, .78], [.82, .82, .8], [.03, .032, .04], [.22, .23, .25], [.42, .44, .47], [.3, .03, .035], [.03, .08, .24], [.09, .16, .13], [.42, .33, .22]], BUS = [[.7, .72, .68], [.12, .32, .2], [.55, .12, .08], [.1, .22, .45]];
const NP = 260, SHIRT = [[.65, .65, .63], [.05, .06, .09], [.12, .2, .38], [.42, .08, .08], [.5, .4, .2], [.15, .3, .2], [.3, .3, .32], [.6, .35, .4]], SK = [[.62, .4, .28], [.72, .5, .37], [.33, .19, .12], [.5, .31, .2]];

const carDef = (key, vPos = '') => patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key, vPos, vHead: 'attribute float aK; varying float vK;', vMain: 'vK=aK;', head: 'varying float vK;',
  body: `vec3 Rf=reflect(-V,N); Rf.y=abs(Rf.y); float fr=.05+.6*pow(1.-max(dot(V,N),0.),4.); float dead=step(vColor.r+vColor.g+vColor.b,.034);
  if(vK<4.5) totalEmissiveRadiance+=skyCol(Rf)*(vK>2.5?fr+.14:fr*.6)*(1.-dead);
  if(vK>3.5&&vK<4.5) totalEmissiveRadiance+=vec3(1.25,1.05,.72)*uNight; if(vK>.5&&vK<1.5) totalEmissiveRadiance+=vec3(5.,4.4,3.2)*uNight; if(vK>1.5&&vK<2.5) totalEmissiveRadiance+=vec3(2.6,.08,.04)*uNight; if(vK>6.5) totalEmissiveRadiance+=vColor.rgb*(vColor.r>.4?12.*step(.5,fract(uTime*1.5)):2.);`
});
export const carMat = carDef('car'), trainMat = carDef('train', 'if(aK>.2) vColor.rgb=color.rgb;'); // 列車は帯や車体だけに色をつける
const manMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key: 'man', vHead: 'attribute float aK; attribute vec4 iA; attribute vec3 iS; attribute vec3 iC; varying vec3 vT;', vMain: 'vT=aK<2.5?iC*.3+.02:aK<4.5?iC:aK<5.5?iS:aK<6.5?vec3(.03,.022,.018):iC;',
  vPos: `float sg=mod(aK,2.)<.5?1.:-1.; if(aK<4.5){ float leg=step(aK,2.5), pv=mix(1.42,.86,leg), an=sin(iA.x)*sg*iA.y*mix(-.8,1.,leg)+(1.-leg)*iA.z*(2.75+sin(iA.x*1.7+sg)*.3); float c=cos(an),s=sin(an); vec2 q=transformed.yz-vec2(pv,0.); transformed.yz=vec2(pv,0.)+vec2(c*q.x+s*q.y,-s*q.x+c*q.y); }`,
  head: 'varying vec3 vT;', body: 'diffuseColor.rgb=vT;'
});
const manGeo = build([[-.1, .43, 0, .15, .86, .17, W, 1], [.1, .43, 0, .15, .86, .17, W, 2], [-.26, 1.16, 0, .1, .58, .12, W, 3], [.26, 1.16, 0, .1, .58, .12, W, 4], [0, 1.16, 0, .4, .62, .23, W, 8, -.08], [0, 1.6, 0, .19, .23, .2, W, 5], [0, 1.7, -.02, .21, .1, .23, W, 6]]);

export class Traffic {
  constructor(w, fx, audio, pool) {
    this.w = w; this.fx = fx; this.audio = audio; this.pool = pool; this.tiles = new Map(); this.cars = []; this.men = []; this.t = 0; this.stat = { cars: 0, near: 0, crowd: 0 }; this.boomQ = [];
    this.im = CARS.map(c => { const m = new THREE.InstancedMesh(c.g, carMat, c.n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c.n * 3), 3); return m; });
    const g = manGeo; this.iA = new THREE.InstancedBufferAttribute(new Float32Array(NP * 4), 4); this.iS = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3); this.iC = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3); g.setAttribute('iA', this.iA); g.setAttribute('iS', this.iS); g.setAttribute('iC', this.iC); this.im.push(new THREE.InstancedMesh(g, manMat, NP));
    this.im.push(...PROP.map(p => { const m = new THREE.InstancedMesh(p.g, carMat, p.n); return m; })); this.props = []; this.gone = new Set(); this.boom = this.mega = () => { }; this.cost = () => { };
    for (const m of this.im) { m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; w.scene.add(m); }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(1, 1, 1);
  }
  reset(lat, lon) { this.tiles.clear(); this.cars.length = this.men.length = this.boomQ.length = this.props.length = 0; this.gone.clear(); this.left = leftDrive(lat, lon); this.road = null; this.we = 0; const g = this.wt = (this.wt || 0) + 1; weReady.then(() => { if (g === this.wt) this.we = rel(lat, lon); }); }
  /* 道路の読み込み */
  load(x, z) {
    const w = this.w, n = 16384, mx = (w.ox + x / w.k) * n, my = (w.oy + z / w.k) * n, q = 450 / (w.k / n), ep = w.epoch, keep = new Set();
    for (let j = Math.floor(my - q); j <= my + q; j++) for (let i = Math.floor(mx - q); i <= mx + q; i++) {
      const k = i + '/' + j; keep.add(k); if (this.tiles.has(k) || j < 0 || j >= n) continue; const xi = ((i % n) + n) % n, wk = this.pool.pick(14, xi, j); if (wk.busy > 5) continue; const t = { L: [] }; this.tiles.set(k, t);
      this.pool.call(wk, { op: 'roads', x: xi, y: j, k: w.k }).then(r => { if (ep !== w.epoch) return; const ox = (i / n - w.ox) * w.k, oz = (j / n - w.oy) * w.k; for (let a = 0; a < r.info.length; a += 6) { const [s, c, wd, cls, ow, len] = r.info.subarray(a, a + 6), p = r.pts.slice(s * 3, (s + c) * 3), S = new Float32Array(c); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let b = 0; b < c; b++) { p[b * 3] += ox; p[b * 3 + 1] += oz; x0 = Math.min(x0, p[b * 3]); x1 = Math.max(x1, p[b * 3]); z0 = Math.min(z0, p[b * 3 + 1]); z1 = Math.max(z1, p[b * 3 + 1]); if (b) S[b] = S[b - 1] + Math.hypot(p[b * 3] - p[b * 3 - 3], p[b * 3 + 1] - p[b * 3 - 2]); } t.L.push({ p, S, n: c, w: wd, c: cls, ow, len: S[c - 1], x0, x1, z0, z1 }); } this.road = null; }, () => setTimeout(() => this.tiles.delete(k), 4000));
    }
    for (const k of this.tiles.keys()) if (!keep.has(k)) { this.tiles.delete(k); this.road = null; }
  }
  gather(x, z) {
    const r = 430, C = [], P = [], E = this.ends = new Map(); let lc = 0, lp = 0; this.gx = x; this.gz = z;
    for (const t of this.tiles.values()) for (const l of t.L) {
      if (l.x0 > x + r || l.x1 < x - r || l.z0 > z + r || l.z1 < z - r) continue; const br = l.p[2] > -9000;
      if (l.c < 7) { const wt = l.len * [2.4, 2.2, 2, 1.6, 1.1, .5, .12][l.c]; lc += wt; C.push([lc, l]); for (const e of [0, l.n - 1]) { const k = Math.round(l.p[e * 3] / 2) + ',' + Math.round(l.p[e * 3 + 1] / 2); E.has(k) ? E.get(k).push([l, e]) : E.set(k, [[l, e]]); } }
      if (l.c > 0 && l.c < 8 && !br) { const wt = l.len * (l.c === 7 ? .7 : l.c === 6 ? .3 : 1); lp += wt; P.push([lp, l]); }
    }
    this.road = { C, P, lc, lp }; const old = new Map(this.props.map(p => [p.k, p])), o = {}; this.props = []; const cnt = [0, 0]; // 場所は道路の座標から決めるので、離れて戻っても同じ所にある
    for (const [, l] of P) {
      if (l.c < 2 || l.c > 6 || l.len < 45) continue; for (let j = 0; j < Math.min(3, l.len / 160); j++) {
        const h = q => { const v = Math.sin(l.len * 12.9898 + j * 78.233 + q * 37.719) * 43758.5453; return v - Math.floor(v); }; if (h(1) > .2) continue; const s = l.len * (.15 + .7 * h(2)), ty = h(3) < .66 ? 0 : 1; this.at(l, s, o); const sd = h(4) < .5 ? 1 : -1, of = sd * (l.w / 2 + (ty ? 2.6 : 1.7)), px = o.x - o.dz * of, pz = o.z + o.dx * of, k = [l.len.toFixed(1), l.n, j].join('/');
        if (this.gone.has(k) || cnt[ty] >= PROP[ty].n) continue; if (old.has(k)) { this.props.push(old.get(k)); cnt[ty]++; continue; } const y = this.w.heightAt(px, pz); if (this.w.solidAt(px, y + 1, pz)) continue; cnt[ty]++; this.props.push({ k, x: px, y, z: pz, yaw: Math.atan2(o.dx, o.dz), ty, t: null });
      }
    }
  }
  pickRoad(A, tot) { const v = R() * tot; let a = 0, b = A.length - 1; while (a < b) { const m = (a + b) >> 1; A[m][0] < v ? a = m + 1 : b = m; } return A[b]?.[1]; }
  at(l, s, o) { let a = 0, b = l.n - 1; s = Math.max(0, Math.min(l.len, s)); while (b - a > 1) { const m = (a + b) >> 1; l.S[m] <= s ? a = m : b = m; } const p = l.p, i = a * 3, d = l.S[b] - l.S[a] || 1, t = (s - l.S[a]) / d; o.dx = (p[i + 3] - p[i]) / d; o.dz = (p[i + 4] - p[i + 1]) / d; o.x = p[i] + (p[i + 3] - p[i]) * t; o.z = p[i + 1] + (p[i + 4] - p[i + 1]) * t; o.y = p[i + 2] > -9000 ? p[i + 2] + (p[i + 5] - p[i + 2]) * t : null; return o; }
  coat() { const c = PAL[R() * PAL.length | 0], k = Math.max(0, -this.we) * R() * .6; return k ? c.map((v, i) => v + ([.36, .33, .29][i] - v) * k) : c; } // 車の塗装の古さ
  spawn(P, first) {
    const D = this.road, o = {}; if (!D) return; const alt = P.y - this.w.heightAt(P.x, P.z), nc = Math.min(150, D.lc / 85 * (1 + this.we * .3)), nk = this.cars.filter(c => c.park).length, np = alt > 260 ? 0 : Math.min(NP, D.lp / 26);
    for (let i = 0; i < (first ? 60 : 5) && this.cars.length - nk < nc; i++) {
      const l = this.pickRoad(D.C, D.lc), s = R() * l.len; this.at(l, s, o); const d = Math.hypot(o.x - P.x, o.z - P.z); if (d > 420 || (d < 90 && !first) || d < 12) continue; const v = R(), ty = l.c > 5 ? 0 : v < .75 ? 0 : v < .91 ? 1 : v < .97 ? 2 : 3; if (this.cars.filter(c => c.ty === ty).length >= CARS[ty].n || this.cars.some(c => c.l === l && Math.abs(c.s - s) < 14)) continue;
      const dir = l.ow === 1 ? 1 : l.ow === -1 ? -1 : R() < .5 ? 1 : -1; this.cars.push({ l, s, dir, ty, lane: l.ow ? (R() < .5 ? -.24 : .24) * (l.w > 8) : .25, v: 0, vm: [25, 19, 15, 13, 11, 8, 4][l.c] * (.8 + R() * .35), c: ty === 3 ? [.85, .86, .88] : ty === 2 ? BUS[R() * 4 | 0] : this.coat(), st: 0, pn: 0, x: o.x, y: 0, z: o.z, yaw: null, pt: 0, chk: R() });
    }
    for (let i = 0, k = nk; i < (first ? 90 : 2) && k < Math.min(60, D.lc / 200 * (1 + this.we * .4)) && alt < 260; i++) { // 路上駐車
      const l = this.pickRoad(D.C, D.lc), s = R() * l.len; if (l.c < 3 || l.p[2] > -9000) continue; this.at(l, s, o); const sd = R() < .5 ? 1 : -1, of = sd * (l.w / 2 + .7), x = o.x - o.dz * of, z = o.z + o.dx * of, d = Math.hypot(x - P.x, z - P.z); if (d > 230 || d < (first ? 7 : 80) || this.cars.some(c => Math.hypot(c.x - x, c.z - z) < 5.5) || [-2, 0, 2].some(q => this.w.solidAt(x + o.dx * q - o.dz * sd, this.w.heightAt(x, z) + 1, z + o.dz * q + o.dx * sd))) continue; k++;
      this.cars.push({ park: 1, l, s: -1e9, dir: 0, ty: 0, lane: 9, v: 0, vm: 0, c: this.coat(), st: 0, pn: 0, x, y: this.w.heightAt(x, z), z, yaw: Math.atan2(o.dx, o.dz) + (R() < .5 ? Math.PI : 0), pt: 0, chk: 0 });
    }
    for (let i = 0; i < (first ? 90 : 8) && this.men.length < np; i++) {
      const l = this.pickRoad(D.P, D.lp), s = R() * l.len; this.at(l, s, o); const d = Math.hypot(o.x - P.x, o.z - P.z); if (d > 190 || (d < 35 && !first) || d < 4) continue; const sd = R() < .5 ? 1 : -1, off = l.c === 7 ? (R() - .5) * 2 : sd * (l.w / 2 + .8 + R() * 1.6); this.men.push({ l, s, dir: R() < .5 ? 1 : -1, off, v: 1 + R() * .7, st: 0, pn: 0, ph: R() * 6, x: o.x - o.dz * off, y: 0, z: o.z + o.dx * off, yaw: 0, sh: SHIRT[R() * SHIRT.length | 0], sk: SK[R() * SK.length | 0], h: .9 + R() * .18, chk: R() });
    }
  }
  look() { return { sh: SHIRT[R() * SHIRT.length | 0], sk: SK[R() * SK.length | 0], h: .9 + R() * .18 }; }
  /* 爆発・倒壊の影響 */
  blast(p, r) {
    const fear = r * 5 + 45; let scr = 0; for (const q of this.props) if (q.t === null && Math.hypot(q.x - p.x, q.y + 1 - p.y, q.z - p.z) < r + 2) q.t = .06 + R() * .35;
    for (const c of this.cars) { const dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z, d = Math.hypot(dx, dy, dz); if (d < (r > 3 ? r * 1.3 + 5 : r + 2.5)) this.fling(c, dx, dz, d, r); else if (d < fear && !c.st) c.pn = 9; }
    for (const m of this.men) { const dx = m.x - p.x, dy = m.y - p.y, dz = m.z - p.z, d = Math.hypot(dx, dy, dz); if (d < r + 1.5 && m.st < 2) { const s = 9 + R() * 12, h = Math.hypot(dx, dz) || 1; m.st = 2; m.vx = dx / h * s; m.vz = dz / h * s; m.vy = 8 + R() * 10; m.rx = 0; m.w = 4 + R() * 7; m.t = 0; scr++; } else if (d < fear && m.st < 2) { if (!m.st) scr++; m.st = 1; m.pn = 9 + R() * 9; const a = Math.atan2(dz, dx) + (R() - .5) * .9; m.dx = Math.cos(a); m.dz = Math.sin(a); m.v = 4.2 + R() * 2.6; } }
    if (scr) this.scream(p, scr);
  }
  crush(x, y, z, rad, vol) { if (vol < 60) return; const r = rad + 3; this.blast({ x, y: y + 1, z }, Math.min(60, r)); }
  scream(p, n) { const e = this.w.eye; let best = [], k = Math.min(6, 1 + n / 5); for (const m of this.men) if (m.st) { const d = Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z); if (d < 260) best.push([d, m]); } best.sort((a, b) => a[0] - b[0]); for (let i = 0; i < k && i < best.length; i++) { const [d, m] = best[Math.floor(R() * Math.min(best.length, k * 3))]; this.audio.scream(d, this.pan(m), i * .09 + R() * .25); } }
  pan(m) { const e = this.w.eye, f = this.fwd || { x: 0, z: -1 }, dx = m.x - e.x, dz = m.z - e.z, l = Math.hypot(dx, dz) || 1; return Math.max(-1, Math.min(1, (dx * -f.z + dz * f.x) / l)) * .8; }
  fling(c, dx, dz, d, r) { if (c.st === 1 && c.t < .3) return; const e = this.w.eye, ex = c.x - e.x, ez = c.z - e.z, el = Math.hypot(ex, ez) || 1; if (r > 1) { dx += ex / el * 1.8 + R() - .5; dz += ez / el * 1.8 + R() - .5; } /* 撃った向きへも飛ばす */ const h = Math.hypot(dx, dz) || 1, near = Math.max(.35, 1 - d / (r * 1.6 + 9)), pw = r < 1 ? .5 : (.75 + Math.min(.75, r / 24)) * near / (c.ty + 1) ** .4, s = (17 + R() * 15) * pw; if (!c.paid) { c.paid = 1; this.cost([2.8e6, 7.5e6, 2.6e7, 4.5e7][c.ty]); } if (c.ty === 3 && !c.lit) { c.lit = 1; this.boomQ.push({ c, t: .12 + R() * .3 }); } const hot = c.ty !== 3 && c.st !== 2 && r > 4 && R() < .16; /* 誘爆するのはまれ */ c.st = 1; c.vx = dx / h * s; c.vz = dz / h * s; c.vy = (14 + R() * 11) * pw; c.rx = c.pt || 0; c.rz = 0; c.wx = (R() < .5 ? -1 : 1) * (3 + R() * 6) * pw; c.wz = (R() < .5 ? -1 : 1) * (3 + R() * 7) * pw; c.wy = (R() - .5) * 5 * pw; c.t = 0; c.hb = 0; if (hot && this.boomQ.length < 12) this.boomQ.push({ c, t: .15 + R() * 1.1 }); }
  step(dt, P, pv, cam) {
    this.t += dt; const w = this.w, ps = pv.length(), o = this.o ||= {}; this.fwd = cam; if ((this.lt = (this.lt || 0) - dt) < 0) { this.lt = .7; this.load(P.x, P.z); } if (!this.road || Math.hypot(P.x - this.gx, P.z - this.gz) > 70) { const first = !this.road && !this.cars.length; this.gather(P.x, P.z); if (first) this.spawn(P, true); } this.spawn(P);
    let near = 0, crowd = 0, honk = 0;
    this.cars = this.cars.filter(c => {
      if (c.dead) return false;
      const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > (c.st ? 600 : 470)) return false; if (d < 160) near++;
      if (c.park && !c.st) { c.y = w.heightAt(c.x, c.z); if (ps > 16 && d < 3 && Math.abs(P.y + .8 - c.y) < 2.6) { this.fling(c, pv.x, pv.z, 0, 6 + ps * .06); this.audio.crush(.4, 5); } }
      else if (c.st === 0) {
        c.pn = Math.max(0, c.pn - dt); let v = c.vm * (c.pn ? 1.7 : 1), gap = 1e9; for (const b of this.cars) if (b !== c && b.l === c.l && (b.st || (b.dir === c.dir && b.lane === c.lane))) { const g = (b.s - c.s) * c.dir; if (g > 0 && g < gap) gap = g - (CARS[b.ty].l + CARS[c.ty].l) / 2; }
        if (d < 26 && Math.abs(P.y - c.y) < 3 && c.yaw !== null) { const f = (P.x - c.x) * Math.sin(c.yaw) + (P.z - c.z) * Math.cos(c.yaw), sd = Math.abs((P.x - c.x) * Math.cos(c.yaw) - (P.z - c.z) * Math.sin(c.yaw)); if (f > 0 && sd < 1.8) { gap = Math.min(gap, f - CARS[c.ty].l / 2 - .5); if (gap < 7 && R() < dt * .9) honk = c; } }
        if (gap < 30) v = Math.min(v, Math.max(0, (gap - 3) * .7)); c.v += Math.max(-14 * dt, Math.min(5 * dt, v - c.v)); c.s += c.v * dt * c.dir;
        if (c.s < 0 || c.s > c.l.len) { const e = c.s < 0 ? 0 : c.l.n - 1, k = Math.round(c.l.p[e * 3] / 2) + ',' + Math.round(c.l.p[e * 3 + 1] / 2), L = (this.ends?.get(k) || []).filter(([l, q]) => l !== c.l && !(l.ow === 1 && q) && !(l.ow === -1 && !q) && (l.p[2] > -9000) === (c.l.p[2] > -9000) || (l !== c.l && l.c < 5 && !(l.ow === 1 && q) && !(l.ow === -1 && !q))); if (!L.length) return false; const [l, q] = L[R() * L.length | 0]; c.l = l; c.dir = q ? -1 : 1; c.s = q ? l.len : 0; c.lane = l.ow ? (R() < .5 ? -.24 : .24) * (l.w > 8) : .25; }
        this.at(c.l, c.s, o); const hx = o.dx * c.dir, hz = o.dz * c.dir, off = c.l.ow ? c.lane * c.l.w : (this.left ? -1 : 1) * .25 * c.l.w, x = o.x - hz * off, z = o.z + hx * off, ty = Math.atan2(hx, hz), H = o.y ?? w.heightAt(x, z), e = 1 - Math.exp(-dt * 7); if (c.yaw === null) { c.yaw = ty; c.x = x; c.z = z; c.y = H; }
        let dy = ty - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * e; c.x += (x - c.x) * Math.min(1, e * 2.2); c.z += (z - c.z) * Math.min(1, e * 2.2); c.y += (H - c.y) * Math.min(1, e * 2); const ha = o.y ?? w.heightAt(x + hx * 2, z + hz * 2), hb = o.y ?? w.heightAt(x - hx * 2, z - hz * 2); c.pt = -Math.atan2(ha - hb, 4);
        if (o.y !== null && (c.chk -= dt) < 0) { c.chk = .4; const sol = d >= 350 || w.solidAt(c.x, c.y - .8, c.z), fell = !sol && [...w.broken.values()].some(b => b.style === 4 && b.left < b.total && Math.hypot(b.ox + b.cx - c.x, b.oz + b.cz - c.z) < b.rad + 4); if (fell) { c.st = 1; c.vx = hx * c.v; c.vz = hz * c.v; c.vy = 0; c.rx = c.pt; c.rz = 0; c.wx = .7; c.wz = (R() - .5) * 2; c.t = 0; if (R() < .16) this.boomQ.push({ c, t: 1.4 }); } } // 橋が落ちた
        if (ps > 16 && d < 3.2 && Math.abs(P.y + .8 - c.y) < 2.6) { this.fling(c, pv.x, pv.z, 0, 6 + ps * .06); this.audio.crush(.4, 5); this.blast({ x: P.x, y: P.y, z: P.z }, .5); }
      } else if (c.st === 1) { c.t += dt; const tk = PULL.length ? tug(c, dt) : 0; if (tk === 2) return false; if (!tk) c.vy -= 19 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.wx * dt; c.rz += c.wz * dt; c.yaw = (c.yaw || 0) + (c.wy || 0) * dt; const g = w.heightAt(c.x, c.z), hv = Math.hypot(c.vx, c.vz); if (!tk && hv > 5 && (c.hb = (c.hb || 0) - dt) < 0) { c.hb = .06; if (w.solidAt(c.x + c.vx / hv * 2.2, c.y + 1, c.z + c.vz / hv * 2.2)) { c.x -= c.vx * dt; c.z -= c.vz * dt; if (hv > 13) { c.hb = .3; this.smash?.({ x: c.x + c.vx / hv * 2.6, y: c.y + 1, z: c.z + c.vz / hv * 2.6 }, 2.6 + c.ty * .7); } c.vx *= -.3; c.vz *= -.3; c.wx *= -.7; this.audio.crush(.4, d); } } if (c.y < g + .1) { c.y = g + .1; if (c.vy < -7) { this.fx.dust(c.x, g + .5, c.z, 2, [130, 124, 116]); this.audio.crush(.35, d); } c.vy = Math.abs(c.vy) > 4 ? -c.vy * .36 : 0; c.vx *= .72; c.vz *= .72; c.wx *= .7; c.wz *= .7; c.wy = (c.wy || 0) * .6; if (!c.vy) { c.st = 2; const q = Math.round(c.rz / Math.PI); c.rz = q * Math.PI + (R() - .5) * .3; c.rx = Math.round(c.rx / Math.PI) * Math.PI + (R() - .5) * .15; c.up = Math.cos(c.rz) * Math.cos(c.rx) < 0 ? 1.45 + c.ty * .8 : 0; c.y = g; } } }
      else if (d < 200 && c.fire > 0) { c.fire -= dt; if (R() < dt * 5) { this.fx.puff(c.x, c.y + 1.3, c.z, (R() - .5), 3, (R() - .5), 1, 1.5, .5, 8, 4, 2, .7, 1); this.fx.puff(c.x, c.y + 2, c.z, 1, 3.4, .4, 1.3, 1.5, 3, .05, .05, .05, .5); } }
      return true;
    });
    for (const q of this.props) { if (q.t === null) { if (ps > 16 && Math.hypot(q.x - P.x, q.y + 1 - P.y, q.z - P.z) < 3) q.t = 0; continue; } if ((q.t -= dt) <= 0) { q.out = 1; this.gone.add(q.k); } }
    const pop = this.props.filter(q => q.out); if (pop.length) { this.props = this.props.filter(q => !q.out); for (const q of pop) this.boom({ x: q.x, y: q.y + 1.2, z: q.z }, PROP[q.ty].r); }
    this.boomQ = this.boomQ.filter(b => { if ((b.t -= dt) > 0) return true; const c = b.c; if (c.ty === 3) { c.dead = 1; this.mega({ x: c.x, y: c.y + 1.5, z: c.z }, 38, 'タンクローリー'); return false; } c.c = [.008, .008, .009]; c.fire = 14; const p = { x: c.x, y: c.y + .8, z: c.z }, d = Math.hypot(p.x - w.eye.x, p.y - w.eye.y, p.z - w.eye.z); this.boom(p, 7); if (c.st === 2) { c.st = 1; c.vy = 5 + R() * 4; c.vx = R() * 4 - 2; c.vz = R() * 4 - 2; c.wx = R() * 5 - 2.5; c.wz = R() * 5 - 2.5; c.y += c.up || 0; } return false; });
    this.men = this.men.filter(m => {
      const d = Math.hypot(m.x - P.x, m.z - P.z); if (d > 230) return false; if (d < 70) crowd++;
      if (m.st === 0) { m.s += m.v * dt * m.dir; if (m.s < 0 || m.s > m.l.len) { m.dir *= -1; m.s = Math.max(0, Math.min(m.l.len, m.s)); } this.at(m.l, m.s, o); const x = o.x - o.dz * m.off, z = o.z + o.dx * m.off, e = 1 - Math.exp(-dt * 5); m.x += (x - m.x) * e; m.z += (z - m.z) * e; const ty = Math.atan2(o.dx * m.dir, o.dz * m.dir); let dy = ty - m.yaw; m.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * e; m.y = w.heightAt(m.x, m.z); m.ph += dt * m.v * 4.6; if (ps > 40 && d < 25 && Math.abs(P.y - m.y) < 15) { m.st = 1; m.pn = 6; m.dx = (m.x - P.x) / d; m.dz = (m.z - P.z) / d; m.v = 5; } }
      else if (m.st === 1) { m.pn -= dt; if (m.pn < 0) { m.v = Math.max(.9, m.v - dt * 2); } if ((m.chk -= dt) < 0) { m.chk = .25; if (d < 120 && w.solidAt(m.x + m.dx * 1.6, m.y + 1, m.z + m.dz * 1.6)) { const s = R() < .5 ? 1 : -1, a = m.dx; m.dx = -m.dz * s; m.dz = a * s; } } m.x += m.dx * m.v * dt; m.z += m.dz * m.v * dt; m.y = w.heightAt(m.x, m.z); m.yaw = Math.atan2(m.dx, m.dz); m.ph += dt * m.v * 3.1; if (m.pn < -12 && d > 60) return false; if (m.pn > 0 && d < 90 && R() < dt * .05) this.audio.scream(d, this.pan(m), 0); }
      else if (m.st === 3) { // UFO の光で宙に浮く。光が消えたら、ふわりと降りて逃げる
        m.t += dt; if (m.b && PULL.includes(m.b)) { const b = m.b, X = m.x - b.x, Z = m.z - b.z, r = Math.hypot(X, Z), a = Math.atan2(Z, X) + dt * .9, q = r + (Math.min(r, 34) - r) * Math.min(1, dt * .35); m.x = b.x + Math.cos(a) * q; m.z = b.z + Math.sin(a) * q; m.vy += (42 - m.vy) * Math.min(1, dt * 1.1); m.y += m.vy * dt; m.rx += m.w * dt * .5; m.yaw += dt; m.ph += dt * 9; if (m.y > b.y - 2) { b.n++; return false; } }
        else { m.b = null; m.vy += (-13 - m.vy) * Math.min(1, dt * 1.6); m.y += m.vy * dt; m.rx = Math.atan2(Math.sin(m.rx), Math.cos(m.rx)) * Math.exp(-dt * 2); m.ph += dt * 8; const g = w.heightAt(m.x, m.z); if (m.y < g) { const a = R() * 6.283; m.y = g; m.st = 1; m.pn = 10; m.dx = Math.cos(a); m.dz = Math.sin(a); m.v = 5; m.rx = 0; } } }
      else { const tk = PULL.length ? tug(m, dt) : 0; if (tk === 2) return false; m.t += tk ? 0 : dt; if (m.t > 6) return false; if (tk && m.vy === null) m.vy = 4; if (m.vy !== null) { if (!tk) m.vy -= 17 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; m.rx -= m.w * dt; const g = w.heightAt(m.x, m.z); if (m.y < g + .15 && m.vy < 0) { m.y = g + .15; m.vy = null; m.rx = -Math.PI / 2; } } }
      return true;
    });
    if (honk) this.audio.horn(Math.hypot(honk.x - w.eye.x, honk.z - w.eye.z), this.pan(honk)); this.stat = { cars: this.cars.length, near, crowd }; this.draw();
  }
  draw() {
    const n = CARS.map(() => 0), { m4, q, e, a, b } = this; b.set(1, 1, 1);
    for (const c of this.cars) { const im = this.im[c.ty], i = n[c.ty]++; e.set(c.st ? c.rx : c.pt, c.yaw || 0, c.st ? c.rz : 0); m4.compose(a.set(c.x, c.y + (c.st === 2 ? c.up || 0 : .02), c.z), q.setFromEuler(e), b).toArray(im.instanceMatrix.array, i * 16); im.instanceColor.array.set(c.c, i * 3); }
    for (let t = 0; t < CN; t++) { const im = this.im[t]; im.count = n[t]; im.visible = n[t] > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    const pn = [0, 0]; for (const p of this.props) { const im = this.im[CN + 1 + p.ty]; e.set(0, p.yaw, 0); m4.compose(a.set(p.x, p.y, p.z), q.setFromEuler(e), b).toArray(im.instanceMatrix.array, pn[p.ty]++ * 16); } for (let t = 0; t < 2; t++) { const im = this.im[CN + 1 + t]; im.count = pn[t]; im.visible = pn[t] > 0; im.instanceMatrix.needsUpdate = true; }
    const im = this.im[CN], A = this.iA.array; let i = 0; for (const m of this.men) { e.set(m.st >= 2 ? m.rx : 0, m.yaw, 0); b.setScalar(m.h * (m.st === 3 ? 1 + Math.min(1.6, m.t * .5) : 1)); m4.compose(a.set(m.x, m.y, m.z), q.setFromEuler(e), b).toArray(im.instanceMatrix.array, i * 16); A[i * 4] = m.ph; A[i * 4 + 1] = m.st === 1 ? .95 : m.st === 2 ? .5 : .5; A[i * 4 + 2] = m.st === 1 && m.pn > 0 ? 1 : m.st >= 2 ? .8 : 0; this.iS.array.set(m.sk, i * 3); this.iC.array.set(m.sh, i * 3); i++; }
    im.count = i; im.visible = i > 0; for (const x of [im.instanceMatrix, this.iA, this.iS, this.iC]) x.needsUpdate = true;
  }
}

// 地図タイルの取得・解析・地面の描画・建物メッシュ生成をすべてここで行う
import earcut from '../vendor/earcut.min.js';
import { culture, look, climate, soft, ready as regions } from './culture.js';
import { MeshBuf, hash, inPoly } from './meshbuf.js';
import { SITES, inSite } from './sites.js';
import { cityAt, CLEAR } from './cities.js';
import { pick, shape, frame, tags, parts, grow } from './forms.js';

let TILES = '';
/* 標高データの傷を消す：まわりを崖のような段差で囲まれた小さな塊は、周囲の高さで埋める */
function despike(f, px) {
  const T = Math.max(40, px * 1.6), W = 256; let bad = 0; for (let i = 0; i < 65535 && !bad; i++) if (((i & 255) < 255 && Math.abs(f[i] - f[i + 1]) > T) || (i < 65280 && Math.abs(f[i] - f[i + W]) > T)) bad = 1; if (!bad) return 0;
  const id = new Int32Array(65536).fill(-1), q = new Int32Array(65536), sz = []; const nb = (i, k) => k === 0 ? ((i & 255) < 255 ? i + 1 : -1) : k === 1 ? ((i & 255) > 0 ? i - 1 : -1) : k === 2 ? (i < 65280 ? i + W : -1) : i >= W ? i - W : -1;
  for (let s = 0; s < 65536; s++) { if (id[s] >= 0) continue; const c = sz.length; let a = 0, b = 0; q[b++] = s; id[s] = c; while (a < b) { const i = q[a++]; for (let k = 0; k < 4; k++) { const j = nb(i, k); if (j >= 0 && id[j] < 0 && Math.abs(f[j] - f[i]) <= T) { id[j] = c; q[b++] = j; } } } sz.push(b); }
  let b = 0, n = 0; const ok = new Uint8Array(65536), big = Math.max(...sz) * .25; for (let i = 0; i < 65536; i++) if (sz[id[i]] >= Math.min(big, 9000)) ok[i] = 1; else n++; if (!n) return 0;
  for (let i = 0; i < 65536; i++) if (ok[i]) for (let k = 0; k < 4; k++) { const j = nb(i, k); if (j >= 0 && !ok[j]) { q[b++] = i; break; } }
  for (let a = 0; a < b; a++) { const i = q[a]; for (let k = 0; k < 4; k++) { const j = nb(i, k); if (j >= 0 && !ok[j]) { ok[j] = 1; f[j] = f[i]; q[b++] = j; } } } return n;
}
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const EXT = 4096, N = 48;

/* ---------- 取得とキャッシュ ---------- */
class LRU {
  constructor(n) { this.n = n; this.m = new Map(); }
  get(k, make) {
    let v = this.m.get(k);
    if (v) { this.m.delete(k); this.m.set(k, v); return v; }
    v = make(); this.m.set(k, v);
    v.catch(() => this.m.delete(k));
    if (this.m.size > this.n) this.m.delete(this.m.keys().next().value);
    return v;
  }
}
async function grab(url, kind) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 404 || r.status === 204 || r.status === 403) return null;
      if (!r.ok) throw new Error(r.status);
      return await r[kind]();
    } catch (e) { if (i >= 3) throw e; await new Promise(f => setTimeout(f, 500 * 2 ** i)); }
  }
}
const vt = new LRU(28), dem = new LRU(48), demReady = new Map();
const vector = (z, x, y) => vt.get(`${z}/${x}/${y}`, async () => {
  const b = await grab(TILES.replace('{z}', z).replace('{x}', x).replace('{y}', y), 'arrayBuffer');
  return b ? decode(new Uint8Array(b)) : {};
});
const dcv = new OffscreenCanvas(256, 256), dctx = dcv.getContext('2d', { willReadFrequently: true });
const demTile = (z, x, y) => dem.get(`${z}/${x}/${y}`, async () => {
  const f = new Float32Array(65536), n = 1 << z;
  if (y >= 0 && y < n) {
    const b = await grab(`${DEM}/${z}/${((x % n) + n) % n}/${y}.png`, 'blob').catch(() => null);
    if (b) {
      const im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      dctx.clearRect(0, 0, 256, 256); dctx.drawImage(im, 0, 0); im.close();
      const d = dctx.getImageData(0, 0, 256, 256).data;
      for (let i = 0; i < 65536; i++) f[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      despike(f, 156543 / n * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / n)))));
      // 元データに混じる針のような異常値を、周囲の中央値で置き換える
      const lim = 150 * 2 ** Math.max(0, 12 - z), g = f.slice(), at = (x, y) => g[Math.min(255, Math.max(0, y)) * 256 + Math.min(255, Math.max(0, x))];
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const v = g[y * 256 + x]; if (Math.abs(v - (at(x - 3, y) + at(x + 3, y) + at(x, y - 3) + at(x, y + 3)) / 4) < lim * .6) continue;
        const a = []; for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) a.push(at(x + i, y + j)); a.sort((p, q) => p - q); if (Math.abs(v - a[12]) > lim) f[y * 256 + x] = a[12];
      }
    }
  }
  return f;
});

/* ---------- MVT デコーダ ---------- */
const td = new TextDecoder();
function decode(b) {
  const want = { building: 1, building_part: 1, water: 1, waterway: 1, landcover: 1, landuse: 1, transportation: 1, aeroway: 1, place: 1, poi: 1, transportation_name: 1 };
  const out = {}, dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 0;
  const vi = () => { let r = 0, s = 1, x; do { x = b[p++]; r += (x & 127) * s; s *= 128; } while (x & 128); return r; };
  const skip = w => { if (w === 0) vi(); else if (w === 2) { const l = vi(); p += l; } else if (w === 5) p += 4; else p += 8; };
  while (p < b.length) {
    const t = vi(); if (t !== 26) { skip(t & 7); continue; }
    const end = vi() + p; let name = ''; const fs = [], keys = [], vals = [];
    while (p < end) {
      const k = vi();
      if (k === 10) { const l = vi(); name = td.decode(b.subarray(p, p + l)); p += l; if (!want[name]) { p = end; break; } }
      else if (k === 18) { const l = vi(); fs.push(p, p + l); p += l; }
      else if (k === 26) { const l = vi(); keys.push(td.decode(b.subarray(p, p + l))); p += l; }
      else if (k === 34) {
        const e = vi() + p; let v = null;
        while (p < e) {
          const q = vi(), f = q >> 3;
          if (f === 1) { const l = vi(); v = td.decode(b.subarray(p, p + l)); p += l; }
          else if (f === 2) { v = dv.getFloat32(p, true); p += 4; }
          else if (f === 3) { v = dv.getFloat64(p, true); p += 8; }
          else if (f === 6) { const n = vi(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
          else v = vi();
        }
        vals.push(v);
      } else skip(k & 7);
    }
    if (!want[name]) continue;
    if (name === 'transportation_name') { out._n = vals.filter(v => typeof v === 'string' && v.length > 3); p = end; continue; } // 道の名前だけ使う（形は読まない）
    const L = out[name] = [];
    for (let i = 0; i < fs.length; i += 2) {
      p = fs[i]; const e = fs[i + 1], f = { type: 0, p: {}, g: [] };
      while (p < e) {
        const k = vi();
        if (k === 18) { const q = vi() + p; while (p < q) { const a = keys[vi()], v = vals[vi()]; f.p[a] = v; } }
        else if (k === 24) f.type = vi();
        else if (k === 34) {
          const q = vi() + p; let x = 0, y = 0, cur = null;
          while (p < q) {
            const c = vi(), cmd = c & 7, n = c >> 3;
            if (cmd === 7) continue;
            for (let j = 0; j < n; j++) {
              const a = vi(), d = vi(); x += (a >>> 1) ^ -(a & 1); y += (d >>> 1) ^ -(d & 1);
              if (cmd === 1) f.g.push(cur = []);
              cur.push(x, y);
            }
          }
        } else skip(k & 7);
      }
      L.push(f);
    }
    p = end; // 地物の解析で動かした位置を次のレイヤーの先頭へ戻す
  }
  return out;
}
const areaOf = r => { let s = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return s / 2; };

/* ---------- 標高 ---------- */
const ready = async (z, x0, y0, x1, y1, raw) => { // ピクセル範囲
  const jobs = [], T = {};
  for (let ty = Math.floor(y0 / 256); ty <= Math.floor(y1 / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor(x1 / 256); tx++)
    jobs.push(demTile(z, tx, ty).then(f => { T[tx + ',' + ty] = f; }));
  await Promise.all(jobs);
  let lk = '', lt = null, lx = NaN, ly = NaN;
  const px = (x, y) => { const tx = x >> 8, ty = y >> 8; if (tx !== lx || ty !== ly) { lx = tx; ly = ty; lt = T[tx + ',' + ty]; } return lt ? lt[(y & 255) * 256 + (x & 255)] : 0; };
  const bil = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    return (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b;
  };
  if (raw) return bil; return (x, y) => {
    const c = bil(x, y); let h = c;
    if (z === 12) { // 市街地では DEM に建物が写り込むので均す
      let lo = c, hi = c, s = c;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) { const v = bil(x + i * 3.5, y + j * 3.5); s += v; if (v < lo) lo = v; if (v > hi) hi = v; }
      let w = (hi - lo - 70) / 80; w = w < 0 ? 0 : w > 1 ? 1 : w; w = w * w * (3 - 2 * w);
      h = c * w + (s / 9 * 0.55 + lo * 0.45) * (1 - w);
    }
    return h > -30 && h < 1 ? 1 : h;
  };
};

/* ---------- 地面の描画 ---------- */
const arid = (lat, lon) => climate(lat, lon).dry;
const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const WATER = 'rgb(0,0,255)';
const ROAD = { motorway: 20, trunk: 17, primary: 15, secondary: 12, tertiary: 9.5, minor: 7, service: 4, busway: 7, raceway: 12, track: 3, path: 2.4, rail: 4.5, transit: 4.5, pier: 5 };
const ORDER = ['pier', 'path', 'track', 'service', 'minor', 'busway', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway', 'raceway', 'rail', 'transit'];
const lonlat = (z, x, y) => { const n = 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180]; };

function source(z, x, y) { const d = Math.max(0, z - 14); return [z - d, x >> d, y >> d, d]; }
let VB = null; // 描く範囲（タイル座標）。外にあるものは描かない
function seen(f, i, w) { // i 番目の輪郭・線が範囲にかかるか
  if (!VB) return true; const B = f.bb ||= f.g.map(r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }), q = B[i]; return q[2] > VB[0] - w && q[0] < VB[2] + w && q[3] > VB[1] - w && q[1] < VB[3] + w;
}
const any = f => { if (!VB) return true; for (let i = 0; i < f.g.length; i++) if (seen(f, i, 0)) return true; return false; };
function pathOf(c, f, close) {
  c.beginPath(); if (!any(f)) return;
  for (const r of f.g) { c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); if (close) c.closePath(); }
}
function view(c, res, z, x, y, zs, xs, ys, d) {
  const s = res * 2 ** d / EXT, e = EXT / 2 ** d, vx = (x - xs * 2 ** d) * e, vy = (y - ys * 2 ** d) * e; c.setTransform(s, 0, 0, s, -(x - xs * 2 ** d) * res, -(y - ys * 2 ** d) * res); VB = [vx, vy, vx + e, vy + e];
}
function landColors(lat, lon) {
  const q = climate(lat, lon), a = q.dry, w = Math.max(0, Math.min(1, (q.cold - 12) / 8)), cold = Math.max(0, Math.min(1, (-q.cold - 9) / 14)), g2 = (a0, b0) => mixc(a0, b0, w); // 熱帯は濃い緑と赤土、寒冷地は褪せた色へ
  const m = (g, s) => css(mixc(mixc(g, s, Math.min(1, a * 1.15)), [205, 212, 216], cold * 0.6));
  return {
    base: m(g2([138, 142, 98], [128, 128, 72]), mixc([206, 184, 140], [204, 160, 112], w)), city: cityAt(lat, lon, .3) ? '#74736f' : m([158, 154, 146], [176, 165, 146]),
    grass: m(g2([112, 142, 70], [96, 142, 56]), [164, 152, 94]), wood: m(mixc(g2([62, 92, 50], [40, 84, 38]), [52, 78, 58], cold), [112, 116, 70]), farm: m([156, 156, 92], [168, 158, 98]),
    sand: css([222, 200, 150]), rock: css([142, 132, 120]), ice: css([236, 242, 248]), wet: m([98, 124, 84], [140, 140, 96])
  };
}
function paintLand(c, V, C, base) {
  for (const f of V.landuse || []) {
    if (f.type !== 3) continue; const k = f.p.class;
    c.fillStyle = /residential|suburb|neighbourhood|quarter|commercial|retail/.test(k) ? C.city : /industrial|railway|garages/.test(k) ? '#918d86' :
      /pitch|playground|track|stadium/.test(k) ? '#7fae62' : /cemetery|park|zoo|theme_park/.test(k) ? C.grass : /quarry/.test(k) ? C.rock : /school|university|college|hospital|bus_station/.test(k) ? '#a9a390' : 'rgba(0,0,0,0)';
    pathOf(c, f, 1); c.fill();
  }
  for (const f of V.landcover || []) {
    if (f.type !== 3) continue; const k = f.p.class;
    c.fillStyle = k === 'wood' ? C.wood : k === 'grass' ? C.grass : k === 'farmland' ? C.farm : k === 'sand' ? C.sand : k === 'rock' ? C.rock : k === 'ice' ? C.ice : k === 'wetland' ? C.wet : C.base;
    pathOf(c, f, 1); c.fill();
  }
}
function lines(c, fs, w, col, dash) {
  c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []);
  let n = 0; c.beginPath(); for (const f of fs) for (let q = 0; q < f.g.length; q++) { if (!seen(f, q, w)) continue; const r = f.g[q]; n++; c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); }
  if (n) c.stroke(); c.setLineDash([]);
}
const roadsBy = (V, zs, xs, ys, k) => {
  if (V._r) return V._r; const m = {}, S = sitesIn(xs, ys, k, 2 ** zs).filter(q => q[0].br), u = k / 2 ** zs / EXT, off = r => { for (let i = 2; i < r.length; i += 2) for (const e of [.25, .5, .75]) if (S.some(([s, X, Y]) => inSite(s, (r[i - 2] + (r[i] - r[i - 2]) * e - X) * u, (r[i - 1] + (r[i + 1] - r[i - 1]) * e - Y) * u))) return true; return false; };
  for (let f of V.transportation || []) { if (f.type !== 2 || f.p.brunnel === 'tunnel') continue; if (S.length && f.p.brunnel === 'bridge') f = { ...f, g: f.g.filter(r => !off(r)) }; /* 名所の橋の道は、水面には描かない */ const k = String(f.p.class).replace('_construction', ''); if (ROAD[k]) (m[k] ||= []).push(f); }
  return V._r = m;
};
function paint(c, res, z, x, y, V, k) {
  const [zs, xs, ys, d] = source(z, x, y), [lat, lon] = lonlat(z, x + .5, y + .5), C = landColors(lat, lon);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const dense = (V.building || []).length > 150 || z < 12 && false;
  c.fillStyle = dense ? C.city : C.base; c.fillRect(0, 0, res, res);
  c.save(); view(c, res, z, x, y, zs, xs, ys, d);
  const m = EXT / (k / 2 ** zs), px = EXT / (res * 2 ** d); // 1m, 1px をタイル座標で
  paintLand(c, V, C); c.lineCap = 'round'; c.lineJoin = 'round';
  c.fillStyle = WATER; for (const f of V.water || []) if (f.type === 3 && f.p.brunnel !== 'tunnel') { pathOf(c, f, 1); c.fill(); }
  lines(c, (V.waterway || []).filter(f => f.type === 2 && f.p.class === 'river' && f.p.brunnel !== 'tunnel'), Math.max(8 * m, px * .8), WATER);
  lines(c, (V.waterway || []).filter(f => f.type === 2 && f.p.class !== 'river' && f.p.brunnel !== 'tunnel'), Math.max(2.5 * m, px * .4), WATER);
  for (const f of V.aeroway || []) {
    if (f.type === 3) { c.fillStyle = '#8b8b8b'; pathOf(c, f, 1); c.fill(); }
    else if (f.type === 2) { const w = f.p.class === 'runway' ? 45 : 16; lines(c, [f], w * m, '#5d5e61'); if (w === 45) lines(c, [f], 1 * m, '#eee', [30 * m, 20 * m]); }
  }
  const R = roadsBy(V, zs, xs, ys, k), min = z < 12 ? .5 : .9;
  if (z >= 14) for (const q of ORDER) if (R[q] && ROAD[q] >= 7 && q !== 'motorway') lines(c, R[q], (ROAD[q] + 5) * m, '#aaa69d');
  for (const q of ORDER) if (R[q]) {
    const col = q === 'path' ? '#b9b0a0' : q === 'track' ? '#a5936f' : q === 'pier' ? '#9b8d78' : q === 'rail' || q === 'transit' ? '#6f655c' : '#56575b';
    lines(c, R[q], Math.max(ROAD[q] * m, z < 14 ? px * min : 0), col);
    if ((q === 'path' || q === 'track') && (V.water || []).some(f => f.p.class === 'ocean')) { c.fillStyle = WATER; for (const f of V.water) if (f.type === 3 && f.p.class === 'ocean') { pathOf(c, f, 1); c.fill(); } const b = R[q].filter(f => f.p.brunnel === 'bridge'); if (b.length) lines(c, b, ROAD[q] * m, col); } /* 干潟の道は、海の上に線で出さない */
  }
  if (z >= 15) {
    for (const q of ['tertiary', 'secondary', 'primary', 'trunk', 'motorway']) if (R[q]) {
      c.lineCap = 'butt'; lines(c, R[q], .35 * m, '#e9e6da', q === 'tertiary' ? [5 * m, 5 * m] : null);
    }
    for (const q of ['rail', 'transit']) if (R[q]) { lines(c, R[q], 2.6 * m, '#4a433d', [.5 * m, .7 * m]); lines(c, R[q], .3 * m, '#a9a7a4'); }
    c.strokeStyle = 'rgba(20,20,30,.16)'; c.fillStyle = 'rgba(20,20,30,.25)';
    c.beginPath(); for (const f of V.building || []) if (f.type === 3 && !f.p.render_min_height) for (let q = 0; q < f.g.length; q++) if (seen(f, q, 7 * m)) { const r = f.g[q]; c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); c.closePath(); }
    for (const w of [7, 3]) { c.lineWidth = w * m; c.stroke(); }
  }
  c.restore();
}
function glow(c, res, z, x, y, V, k) {
  const [zs, xs, ys, d] = source(z, x, y);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, res, res);
  c.save(); view(c, res, z, x, y, zs, xs, ys, d); c.lineCap = 'round';
  const m = EXT / (k / 2 ** zs), px = EXT / (res * 2 ** d), R = roadsBy(V, zs, xs, ys, k);
  c.fillStyle = z < 13 ? '#161616' : '#121212'; for (const f of V.landuse || []) if (f.type === 3 && /residential|commercial|retail|suburb|neighbourhood|quarter|industrial/.test(f.p.class)) { pathOf(c, f, 1); c.fill(); }
  for (const [w, a] of [[3.2, .16], [2, .25], [1.1, .5]]) for (const q of ORDER) if (R[q] && ROAD[q] >= 4 && q !== 'rail' && q !== 'transit') lines(c, R[q], Math.max(ROAD[q] * w * m, px), `rgba(255,255,255,${a * (ROAD[q] > 8 ? 1 : .55)})`);
  c.restore();
}

const cvs = {}, ctxOf = (n, r) => { const e = cvs[n + r] ||= (() => { const c = new OffscreenCanvas(r, r); return [c, c.getContext('2d', { willReadFrequently: n === 'mask' })]; })(); return e; };
/* 水面の細かい地図（128×128）と水底。海・湖・川のどれでも、岸から少しずつ深くなる */
const WM = 128;
async function water(V, z, x, y, k, sea, hs) {
  if (z < 10) return [null, null]; const F = (V.water || []).filter(f => f.type === 3 && f.p.brunnel !== 'tunnel'), L = (V.waterway || []).filter(f => f.type === 2 && f.p.class === 'river' && f.p.brunnel !== 'tunnel'); if (!F.length && !L.length) return [null, null];
  const [zz, xx, yy, d] = source(z, x, y), [, q] = ctxOf('mask', WM), m = EXT / (k / 2 ** zz), px = EXT / (WM * 2 ** d); q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, WM, WM); q.save(); view(q, WM, z, x, y, zz, xx, yy, d); q.fillStyle = '#fff'; for (const f of F) { pathOf(q, f, 1); q.fill(); } q.lineCap = 'round'; lines(q, L, Math.max(8 * m, px * .8), '#fff'); q.restore();
  const D = q.getImageData(0, 0, WM, WM).data, wm = new Uint8Array(WM * WM), S = new Int32Array((WM + 1) ** 2); let any = 0; for (let j = 0; j < WM; j++) for (let i = 0, r = 0; i < WM; i++) { const v = +(D[(j * WM + i) * 4] > 127); any |= v; wm[j * WM + i] = v; r += v; S[(j + 1) * (WM + 1) + i + 1] = S[j * (WM + 1) + i + 1] + r; } if (!any) return [null, null];
  const M = N + 1, bed = new Float32Array(M * M), cl = v => Math.max(0, Math.min(WM, Math.round(v))), cov = (u, v, r) => { const a = cl(u - r), b = cl(u + r), c = cl(v - r), e = cl(v + r), n = (b - a) * (e - c); return n ? (S[e * (WM + 1) + b] - S[c * (WM + 1) + b] - S[e * (WM + 1) + a] + S[c * (WM + 1) + a]) / n : 0; };
  const Q = 256 * 2 ** (10 - z), a0 = x * Q - .5, b0 = y * Q - .5, H = sea ? await ready(10, a0 - 2, b0 - 2, a0 + Q + 2, b0 + Q + 2, true) : null, far = Math.max(3, Math.min(20, 45 / (k / 2 ** z / WM)));
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const n = j * M + i, u = i / N * WM, v = j / N * WM; if (!cov(u, v, 3)) { bed[n] = hs[n] - .2; continue; } const X = a0 + i / N * Q, Y = b0 + j / N * Q, w = Math.sin(X * 2.1 + Math.sin(Y * 1.3) * 2) * Math.sin(Y * 1.7 + 1) * 1.6 + Math.sin(X * 7.3 + Y * 3.1) * Math.sin(Y * 8.9 - X * 2.2) * .9, c = cov(u, v, far), t = Math.max(0, (c - .45) / .55), deep = (sea && sea[n * 4] > 128 ? Math.max(-H(X, Y), 7) : 6.5) + w; bed[n] = hs[n] - (2.6 + Math.max(0, deep - 2.6) * t * t); }
  return [bed, wm];
}
// 地面の絵の色から 0 舗装など 1 水 2 緑 3 砂や土 を決める（128×128）。画面側で読み戻すと 60 ミリ秒ほど止まるので、ここで済ませる
function kinds(c) { const [, q] = ctxOf('mask', 128); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(c, 0, 0, 128, 128); const d = q.getImageData(0, 0, 128, 128).data, o = new Uint8Array(16384), l = LIN; for (let i = 0; i < 16384; i++) { const r = l[d[i * 4]], g = l[d[i * 4 + 1]], b = l[d[i * 4 + 2]]; o[i] = b - Math.max(r, g) * 1.25 > .25 ? 1 : g > r * 1.12 && g > b * 1.25 ? 2 : r > b * 1.45 && r > .1 ? 3 : 0; } return o; }
const LIN = Float64Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
async function ground({ z, x, y, k, res }) {
  const [zs, xs, ys] = source(z, x, y), dz = Math.min(12, Math.max(0, z - 2)), sc = 256 * 2 ** (dz - z);
  const X0 = x * sc - .5, Y0 = y * sc - .5;
  const [V, H] = await Promise.all([vector(zs, xs, ys), ready(dz, X0 - 8, Y0 - 8, X0 + sc + 8, Y0 + sc + 8)]);
  const [c, g] = ctxOf('main', res); paint(g, res, z, x, y, V, k); const wet = z >= 12 ? kinds(c) : null, bmp = c.transferToImageBitmap();
  const [c2, g2] = ctxOf('glow', 256); glow(g2, 256, z, x, y, V, k); const gl = c2.transferToImageBitmap();
  // 海の高さを 0 に揃える
  let sea = null; const oc = (V.water || []).filter(f => f.p.class === 'ocean');
  const M = N + 1;
  if (oc.length) {
    const [, q] = ctxOf('mask', M); const [zz, xx, yy, d] = source(z, x, y);
    q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, M, M); view(q, M, z, x, y, zz, xx, yy, d); q.fillStyle = '#fff';
    for (const f of oc) { pathOf(q, f, 1); q.fill(); } sea = q.getImageData(0, 0, M, M).data;
  }
  const size = k / 2 ** z, st = size / N, hs = new Float32Array(M * M), nv = M * M + 4 * M;
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    let h = H(X0 + i / N * sc, Y0 + j / N * sc);
    if (sea) { if (h < 1) h = 1; h *= 1 - sea[(j * M + i) * 4] / 255; }
    hs[j * M + i] = h;
  }
  const e = Math.max(sc / N, .5), em = e / sc * size * 2;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const n = j * M + i, a = X0 + i / N * sc, b = Y0 + j / N * sc; let nx = 0, nz = 0;
    if (!sea || sea[n * 4] < 128) { nx = (H(a - e, b) - H(a + e, b)) / em; nz = (H(a, b - e) - H(a, b + e)) / em; }
    const l = 127 / Math.hypot(nx, 1, nz);
    pos[n * 3] = i * st; pos[n * 3 + 1] = hs[n]; pos[n * 3 + 2] = j * st; nor[n * 4] = nx * l; nor[n * 4 + 1] = l; nor[n * 4 + 2] = nz * l; uv[n * 2] = i / N; uv[n * 2 + 1] = j / N;
  }
  let q = M * M; const drop = size * .04 + 4;
  for (let s = 0; s < 4; s++) for (let i = 0; i < M; i++) {
    const n = s === 0 ? i : s === 1 ? i * M + N : s === 2 ? N * M + N - i : (N - i) * M;
    for (let a = 0; a < 3; a++) pos[q * 3 + a] = pos[n * 3 + a]; pos[q * 3 + 1] -= drop;
    for (let a = 0; a < 4; a++) nor[q * 4 + a] = nor[n * 4 + a]; uv[q * 2] = uv[n * 2]; uv[q * 2 + 1] = uv[n * 2 + 1]; q++;
  }
  const [bed, wm] = await water(V, z, x, y, k, sea, hs);
  return [{ bmp, gl, hs, bed, wm, wet, pos, nor, uv, places: z >= 10 ? places(V, zs, xs, ys) : [] }, [...(bed ? [bed.buffer, wm.buffer] : []), ...(wet ? [wet.buffer] : []), bmp, gl, hs.buffer, pos.buffer, nor.buffer, uv.buffer]];
}
function places(V, z, x, y) {
  const n = 2 ** z, o = [];
  for (const f of V.place || []) if (f.type === 1 && f.g[0]) {
    const nm = f.p['name:ja'] || f.p.name; if (nm) o.push({ n: nm, l: f.p['name:latin'] || f.p.name, c: f.p.class, r: f.p.rank || 99, x: (x + f.g[0][0] / EXT) / n, y: (y + f.g[0][1] / EXT) / n });
  }
  return o;
}

/* ---------- 建物 ---------- */
const colCtx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
const colMemo = {};
function parseColor(s) {
  if (s in colMemo) return colMemo[s];
  colCtx.fillStyle = '#010203'; colCtx.fillStyle = String(s).replace(/_/g, ''); if (colCtx.fillStyle === '#010203') return colMemo[s] = null;
  colCtx.fillRect(0, 0, 1, 1); const d = colCtx.getImageData(0, 0, 1, 1).data;
  // 原色は街並みから浮くので少し落ち着かせる
  const g = (d[0] + d[1] + d[2]) / 3; return colMemo[s] = [0, 1, 2].map(i => Math.min(232, Math.max(46, d[i] * .58 + g * .42)));
}
const hex = s => s.split(' ').map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const TOWER = hex('#9fb1bf #7f95a8 #b9c4cc #8c9298 #c9ccce #6e8496 #a9a7a2 #5e7182 #cfd6da #94a5a2');
const LANDMARKS = [
  { lat: 35.65858, lon: 139.74543, rot: .1, clear: 60, step: 7, band: 42, col: [[214, 84, 44], [214, 84, 44], [232, 228, 220]], dcol: [226, 224, 218], prof: [[0, 44, 10], [40, 30, 8], [80, 20, 6.5], [110, 14.5, 5.5], [125, 12.5, 0], [180, 7.5, 0], [250, 4, 0], [270, 1.6, 0], [333, .7, 0]], deck: [[143, 154, 14], [247, 254, 7]] },
  { lat: 48.85826, lon: 2.29450, rot: .785, clear: 75, step: 7, band: 1e4, col: [[128, 104, 78]], dcol: [118, 96, 74], prof: [[0, 62, 13], [28, 48, 11.5], [57, 35, 9.5], [90, 23, 7.5], [115, 17.5, 6.5], [130, 14, 0], [180, 8.5, 0], [276, 4.2, 0], [300, 2, 0], [330, .8, 0]], deck: [[57, 62, 36], [115, 120, 19.5], [274, 280, 7.5]] },
  { lat: 35.71006, lon: 139.81070, rot: .3, clear: 50, step: 14, band: 1e4, col: [[205, 216, 224]], dcol: [186, 200, 212], prof: [[0, 34, 0], [100, 22, 0], [300, 14, 0], [350, 12, 0], [480, 7, 0], [500, 3.4, 0], [634, 1.8, 0]], deck: [[340, 357, 19], [440, 453, 14]] }
];
function slim(r, e) { // ほぼ一直線に並ぶ点を省く。見た目は変わらず、壁の枚数と読み込みが軽くなる
  if (r.length < 10) return r; const o = [], n = r.length; let px = r[n - 2], py = r[n - 1]; for (let i = 0; i < n; i += 2) { const x = r[i], y = r[i + 1], j = (i + 2) % n, dx = r[j] - px, dy = r[j + 1] - py, l = Math.hypot(dx, dy); if (l > .01 && Math.abs((x - px) * dy - (y - py) * dx) / l < e && (x - px) * dx + (y - py) * dy > 0 && (r[j] - x) * dx + (r[j + 1] - y) * dy > 0 || Math.hypot(x - px, y - py) < e * .7) continue; o.push(x, y); px = x; py = y; }
  return o.length >= 6 ? o : r;
}
function sitesIn(tx, ty, k, n = 16384) { // このタイルにかかる名所と、タイル内での中心の位置
  const m = k / n / EXT, o = []; if (tx < 0) return o; for (const s of SITES) { const X = ((s.lon / 360 + .5) * n - tx) * EXT, Y = ((.5 - Math.log(Math.tan(Math.PI / 4 + s.lat * Math.PI / 360)) / (2 * Math.PI)) * n - ty) * EXT, r = (s.r + 40) / m; if (X > -r && Y > -r && X < EXT + r && Y < EXT + r) o.push([s, X, Y]); } return o;
}
function buildings(V, zs, k, tx, ty) { // タイル単位で 1 度だけ整形
  if (V._b) return V._b;
  const m = k / 2 ** zs / EXT, B = [], HO = V._o = []; let n = 0;
  for (const f of V.building || []) {
    if (f.type !== 3) continue; const hide = f.p.hide_3d; let cur = null;
    for (const r0 of f.g) {
      const r = hide ? r0 : slim(r0, .22 / m), a = areaOf(r);
      if (a > 0) {
        n++; cur = null; if (a * m * m < 6 || r.length < 6) continue;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ar = a * m * m; if (cx < 0 || cy < 0 || cx >= EXT || cy >= EXT) continue;
        if (hide) { HO.push({ rings: [r], bx: cx, by: cy, ar, h: f.p.render_height || 0, mh: 0, cell: 0 }); continue; }
        let h = f.p.render_height ?? 5, mh = f.p.render_min_height || 0; const q = hash(n, cx, cy);
        if (h === 5 && !mh) h = ar < 40 ? 3 + q * 2 : ar < 180 ? 5.5 + q * 4 : ar < 2500 ? 7 + q * q * 17 : 7 + q * 6; // 高さ不明の建物
        if (h < 2.5) h = 2.5; if (mh >= h) mh = Math.max(0, h - 1.5);
        B.push(cur = { n, bx: cx, by: cy, rings: [r], h, mh, ar, known: f.p.render_height > 0 && f.p.render_height !== 5, col: f.p.colour, cell: Math.min(3, cx >> 10) + 4 * Math.min(3, cy >> 10), big: h >= 25 || ar > 2500, q });
      } else if (cur && -a * m * m > 4) { cur.rings.push(r); cur.ar += a * m * m; }
    }
  }
  // 橋・高架は細切れの板として建物扱いにする（壊せる・乗れる）
  for (const f of V.transportation || []) {
    if (f.type !== 2 || f.p.brunnel !== 'bridge') continue; const w = ROAD[f.p.class]; if (!w || w < 4.4 || f.p.class === 'pier') continue;
    const lay = Math.max(1, Math.min(4, f.p.layer || 1)), hw = (w / 2 + .6) / m;
    for (const r of f.g) {
      let tot = 0; for (let i = 2; i < r.length; i += 2) tot += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
      let s = 0; const E = [r[0], r[1], r[r.length - 2], r[r.length - 1]];
      for (let i = 2; i < r.length; i += 2) {
        const ax = r[i - 2], ay = r[i - 1], dx = r[i] - ax, dy = r[i + 1] - ay, l = Math.hypot(dx, dy); if (l < .5) continue;
        const c = Math.max(1, Math.round(l * m / 24)), ux = dx / l, uy = dy / l, ov = .4 / m;
        for (let j = 0; j < c; j++) {
          const a = l * j / c - ov, b = l * (j + 1) / c + ov, p0x = ax + ux * a, p0y = ay + uy * a, p1x = ax + ux * b, p1y = ay + uy * b, cx = (p0x + p1x) / 2, cy = (p0y + p1y) / 2; n++;
          if (cx < 0 || cy < 0 || cx >= EXT || cy >= EXT) continue;
          const cell = Math.min(3, cx >> 10) + 4 * Math.min(3, cy >> 10), t = (s + (a + b) / 2) / tot;
          const quad = (h0, h1, L, W) => { const X0 = cx - ux * L, Y0 = cy - uy * L, X1 = cx + ux * L, Y1 = cy + uy * L; return { rings: [[X0 + uy * W, Y0 - ux * W, X1 + uy * W, Y1 - ux * W, X1 - uy * W, Y1 + ux * W, X0 - uy * W, Y0 + ux * W]], h: h1, mh: h0 }; };
          const top = lay * 6 + 1; B.push({ n: n * 2 + 1e6, ...quad(top - 1.6, top, (b - a) / 2, hw), ar: (b - a) * hw * 2 * m * m, cell, big: w > 11, q: .5, br: E, t });
          if (w > 6 && j % 2 === 0) B.push({ n: n * 2 + 1e6 + 1, ...quad(0, top - 1.5, 1.1 / m, Math.min(hw * .6, 3 / m)), ar: 14, cell, big: false, q: .5, br: E, t, pil: 1 });
        }
        s += l;
      }
    }
  }
  for (const [la, lo, r] of CLEAR) { const X = ((lo / 360 + .5) * 16384 - tx) * EXT, Y = ((.5 - Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) / (2 * Math.PI)) * 16384 - ty) * EXT; if (X > -400 && Y > -400 && X < EXT + 400 && Y < EXT + 400) for (let i = B.length - 1; i >= 0; i--) if (!B[i].br && Math.hypot(B[i].bx - X, B[i].by - Y) * m < r) B.splice(i, 1); }
  for (const [s, X, Y] of sitesIn(tx, ty, k)) for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; if (b.br && !s.br) continue; let x = 0, y = 0; const r = b.rings[0]; for (let j = 0; j < r.length; j += 2) { x += r[j]; y += r[j + 1]; } if (inSite(s, (x / r.length * 2 - X) * m, (y / r.length * 2 - Y) * m) || (!b.br && inPoly(b.rings, X, Y))) B.splice(i, 1); } // 名所の専用の形が建つ所は、地図の建物をどける
  for (const T of LANDMARKS) { // 鉄塔は箱を積むと別物になるので専用形状に差し替える
    const [mx, my] = [T.lon / 360 + .5, .5 - Math.log(Math.tan(Math.PI / 4 + T.lat * Math.PI / 360)) / (2 * Math.PI)].map(v => v * 16384); if (Math.floor(mx) !== tx || Math.floor(my) !== ty) continue;
    const X = (mx - tx) * EXT, Y = (my - ty) * EXT, cell = Math.min(3, X >> 10) + 4 * Math.min(3, Y >> 10), cs = Math.cos(T.rot), sn = Math.sin(T.rot);
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; if (b.br) continue; let x = 0, y = 0; const r = b.rings[0]; for (let j = 0; j < r.length; j += 2) { x += r[j]; y += r[j + 1]; } if (Math.hypot(x / r.length * 2 - X, y / r.length * 2 - Y) * m < T.clear && (b.mh > 0 || b.h > 40)) B.splice(i, 1); }
    const sq = (ox, oy, hw, h0, h1, col) => { const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => { const u = (ox + a * hw) / m, v = (oy + b * hw) / m; return [X + u * cs - v * sn, Y + u * sn + v * cs]; }); B.push({ n: 3e6 + B.length, rings: [P], h: h1, mh: h0, ar: hw * hw * 4, cell, big: true, q: .4, lm: 1, rgb: col }); };
    for (let i = 1; i < T.prof.length; i++) {
      const [h0, w0, l0] = T.prof[i - 1], [h1, w1, l1] = T.prof[i], st = Math.max(1, Math.round((h1 - h0) / T.step));
      for (let s = 0; s < st; s++) { const t = (s + .5) / st, a = h0 + (h1 - h0) * s / st, b = h0 + (h1 - h0) * (s + 1) / st, w = w0 + (w1 - w0) * t, l = l0 + (l1 - l0) * t, c = T.col[Math.floor(a / T.band) % T.col.length]; if (l > 0) for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) sq(p * (w - l), q * (w - l), l, a, b, c); else sq(0, 0, w, a, b, c); }
    }
    for (const [h0, h1, w] of T.deck) sq(0, 0, w, h0, h1, T.dcol), B.at(-1).lm = 2;
  }
  // 施設の種別（宗教・遺跡・城など）を、その場所にある建物へ結びつける
  for (const f of V.poi || []) {
    const c = f.p.class; if (!/^(place_of_worship|castle|attraction|monument|stadium|museum)$/.test(c) || !f.g[0]) continue; const [x, y] = f.g[0], p = { c, s: f.p.subclass, n: f.p['name:ja'] || f.p.name || '', in: 1 }, near = c === 'place_of_worship' ? 28 / m : 0; let best = null, bd = 1e9;
    for (const o of HO) if (inPoly(o.rings, x, y) && (!o.poi || c === 'place_of_worship' || c === 'castle')) o.poi = p;
    for (const b of B) { if (b.br || b.lm) continue; const d = Math.hypot(b.bx - x, b.by - y); if (d > 260 / m) continue; if (inPoly(b.rings, x, y)) { if (b.mh < 1) { best = b; bd = -1; break; } } else if (d - Math.sqrt(b.ar) / m / 2 < near && b.h < 20 && b.mh < 1 && b.ar > 30 && b.ar < 3000) { const q = d - Math.sqrt(b.ar) / m; if (q < bd) { bd = q; best = b; } } }
    if (best && (!best.poi || (best.poi.c !== 'place_of_worship' && c === 'place_of_worship') || (c === 'castle' && best.poi.c !== 'place_of_worship'))) best.poi = bd < 0 ? p : { ...p, in: 0 };
  }
  for (const b of B) if (!b.known && b.mh < 1 && b.poi?.in && b.poi.s === 'ruins') { const F = frame(b.rings[0]), a = b.ar / (m * m); if (!(F.W / F.L > .78 && a / (4 * F.W * F.L) > .6 && F.W * m > 9)) b.h = 2.6 + b.q * 3.4; } // 高さ不明の遺跡は、四角くまとまった基壇（段状ピラミッド）を除いて低い壁とみなす
  return V._b = B;
}
function context(V, b) { // 部品が属する建物全体の種別。{rel, old} または undefined
  const L = V._c ||= [...V._o, ...V._b.filter(o => o.mh < 1 && !o.br && !o.lm && (/worship|castle/.test(o.poi?.c) || /church|cathedral|basilica|mosque|temple|castle|palace|religious/.test(o.tg?.b)))];
  for (const o of L) {
    if (o === b || !o.poi && !o.tg || o.ar < b.ar * .9 || !inPoly(o.rings, b.bx, b.by)) continue; const t = o.tg || {}, p = o.poi || {}, rel = t.rel || (p.c === 'place_of_worship' && p.s) || (/church|cathedral|basilica|chapel/.test(t.b) ? 'christian' : /mosque/.test(t.b) ? 'muslim' : t.b === 'religious' ? 'any' : ''), old = p.s === 'ruins' || /ruins|archaeological|temple|tomb/.test(t.hist || '') || /ruins|temple/.test(t.b || ''); if (!rel && !old && p.c !== 'castle' && !/castle|palace|monument/.test((t.b || '') + (t.hist || ''))) continue;
    const r = b.rings[0]; return { x: { rel: rel || '', old: old && !/christian|muslim/.test(rel) }, top: !V._b.some(q => q !== b && q.mh >= b.h - 1.5 && Math.hypot(q.bx - b.bx, q.by - b.by) < 400 && inPoly(b.rings, q.bx, q.by)), round: r.length >= 16 };
  }
}
/* 追加の属性（屋根の形、建物の種類）が届いたら建物に結びつけ、変わったセルを作り直してもらう */
const tagQ = []; let tagBusy = 0;
function wantTags(V, x, y, k, d) { // 近いタイルから順に取りに行く
  if (V._t === 0) { const e = tagQ.find(e => e[0] === V); if (e) e[4] = d; return; } if (V._t) return; V._t = 0; tagQ.push([V, x, y, k, d]); tagQ.sort((a, b) => b[4] - a[4]); if (tagQ.length > 8) tagQ.shift()[0]._t = undefined; setTimeout(nextTags, 60);
}
async function nextTags() {
  if (tagBusy > 1 || !tagQ.length) return; tagBusy++; const [V, x, y, k] = tagQ.pop();
  try { const T = await tags(x, y, decode); { V._t = 1; const ch = applyTags(V, T, k); V._c = null; V._tr?.(); if (ch.length) postMessage({ forms: [x, y, ch] }); } } catch (e) { V._tn = (V._tn || 0) + 1; V._t = undefined; V._tr?.(); if (V._tn < 4) setTimeout(() => wantTags(V, x, y, k, 0), 15000 * V._tn); else console.warn('forms', e.message); }
  setTimeout(() => { tagBusy--; nextTags(); }, 30);
}
function applyTags(V, T, k) {
  const B = [...buildings(V, 14, k, -1, -1), ...V._o], m = k / 16384 / EXT, ch = new Set(), gr = new Map(), note = b => { if (!V._o.includes(b)) ch.add(b.cell); else for (const q of V._b) if (inPoly(b.rings, q.bx, q.by)) ch.add(q.cell); }; for (const b of B) if (!b.br && !b.lm) { const q = b.rings[0]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } b.bx = (x0 + x1) / 2; b.by = (y0 + y1) / 2; const g = (b.bx >> 6) * 1000 + (b.by >> 6); gr.has(g) ? gr.get(g).push(b) : gr.set(g, [b]); }
  for (const t of T) {
    const x = t.x * EXT, y = t.y * EXT, gx = x >> 6, gy = y >> 6; let best = null, bs = 6; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const b of gr.get((gx + i) * 1000 + gy + j) || []) { const d = Math.hypot(b.bx - x, b.by - y) * m; if (d > 5) continue; const s = d + (t.h ? Math.min(4, Math.abs(t.h - b.h)) : 0) + Math.min(5, Math.abs(t.mh - b.mh)) * .9; if (s < bs) { bs = s; best = b; } }
    if (best) { best.tg = { ...t, rel: t.rel || best.tg?.rel, rc: t.rc && soft(parseColor(t.rc) || [120, 120, 122]) }; note(best); }
  }
  return [...ch];
}
const NOPOI = /bus|parking|bicycle|waste|bench|gate|bollard|toilet|recycling|drinking|telephone|post_box|atm|entrance|information|picnic|swimming|pitch|playground|garden|park$|stile|cycle_barrier|lift_gate|motorcycle|charging|vending|shelter/;
function pois(V, k) { // 名前のある施設（壊した建物の名前に使う）
  if (V._p) return V._p; const m = k / 16384 / EXT, o = [];
  for (const f of V.poi || []) {
    const n = f.p['name:ja'] || f.p.name; if (!n || !f.g[0] || NOPOI.test(f.p.class) || NOPOI.test(f.p.subclass)) continue; const [x, y] = f.g[0]; if (x < 0 || y < 0 || x >= EXT || y >= EXT) continue;
    o.push({ n, l: f.p.name, c: f.p.class, s: f.p.subclass, r: f.p.rank || 999, x: (x & 1023) * m, z: (y & 1023) * m, cell: (x >> 10) + 4 * (y >> 10) });
  }
  return V._p = o;
}
const KIND = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path'];
async function roads({ x, y, k }) { // 車と歩行者が通る線（z14 タイル単位、メートル）
  const V = await vector(14, x, y), sc = 64, X0 = x * sc - .5, Y0 = y * sc - .5, H0 = await ready(12, X0 - 8, Y0 - 8, X0 + sc + 8, Y0 + sc + 8), m = k / 16384 / EXT, H = (a, b) => H0(X0 + a / 64, Y0 + b / 64), info = [], pts = [], SB = sitesIn(x, y, k);
  for (const f of V.transportation || []) {
    const rl = f.p.class === 'rail' ? 8 : f.p.class === 'transit' ? 9 : 0, c = rl || KIND.indexOf(f.p.class); if (f.type !== 2 || c < 0 || (rl && (f.p.service || /subway|funicular/.test(f.p.subclass) && f.p.brunnel !== 'bridge')) || f.p.brunnel === 'tunnel' || f.p.indoor || f.p.layer < 0 || f.p.level < 0) continue; const br = f.p.brunnel === 'bridge'; if (br && (c > 5 && !rl || SB.some(([s, X, Y]) => s.br && f.g.some(r => { const i = r.length >> 2 << 1; return inSite(s, (r[i] - X) * m, (r[i + 1] - Y) * m); })))) continue; // 名所の橋は高さが違うので、車を通さない
    const lay = Math.max(1, Math.min(4, f.p.layer || 1));
    for (const r of f.g) {
      let len = 0; for (let i = 2; i < r.length; i += 2) len += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); if (len * m < 12) continue; const n = r.length, a = br && H(r[0], r[1]), b = br && H(r[n - 2], r[n - 1]); let s = 0; info.push(pts.length / 3, n / 2, ROAD[f.p.class], c, f.p.oneway || 0, len * m);
      for (let i = 0; i < n; i += 2) { if (i) s += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); pts.push(r[i] * m, r[i + 1] * m, br ? Math.max(H(r[i], r[i + 1]), a + (b - a) * s / len) + lay * 6 + 1 : -1e4); }
    }
  }
  const I = Float32Array.from(info), P = Float32Array.from(pts); return [{ info: I, pts: P }, [I.buffer, P.buffer]];
}
const mb = new MeshBuf(60000, 120000), r8 = r => r.length > 8 && r.length <= 28;
async function cell({ x, y, k, level, d = 0, fast, we = 0 }) { // z16 セル
  const xs = x >> 2, ys = y >> 2, dz = 12, sc = 256 / 16, X0 = x * sc - .5, Y0 = y * sc - .5;
  const V = await vector(14, xs, ys); const hasOcean = (V.water || []).some(f => f.p.class === 'ocean');
  const all = buildings(V, 14, k, xs, ys), id = (x & 3) + 4 * (y & 3), L = all.filter(b => b.cell === id && (level || b.big)); L.sort((a, b) => b.big - a.big);
  if (level) { wantTags(V, xs, ys, k, d); if (!fast && !V._t && !V._tn && (V._w ||= performance.now()) > performance.now() - 1600) await Promise.race([V._tp ||= new Promise(r => { V._tr = r; }), new Promise(r => setTimeout(r, 1600))]); } // 届くまで少しだけ待つと作り直しが減る
  const m = k / 2 ** 14 / EXT, ox = (x & 3) * 1024, oy = (y & 3) * 1024, px = 16 * 1 / 1024;
  const H0 = await ready(dz, X0 - 40, Y0 - 40, X0 + sc + 40, Y0 + sc + 40), H = (tx, ty) => { const h = H0(X0 + (tx - ox) * px, Y0 + (ty - oy) * px); return hasOcean && h < 1 ? 1 : h; };
  const [lat, lon] = lonlat(16, x, y);
  const cu = culture(V, lat, lon, all, m); mb.reset(); const meta = new Float32Array(L.length * 16), ri = [], pts = [];
  for (let bi = 0; bi < L.length; bi++) {
    const b = L[bi], out = b.rings[0]; let cx = 0, cz = 0, lo = 1e9; const nn = out.length / 2;
    for (let i = 0; i < out.length; i += 2) { cx += out[i]; cz += out[i + 1]; } cx /= nn; cz /= nn;
    let gy;
    if (b.br) { const a = H(b.br[0], b.br[1]), c = H(b.br[2], b.br[3]); const g = H(cx, cz); gy = Math.max(g, a + (c - a) * b.t); if (b.pil) lo = g; else lo = gy; if (hasOcean && b.pil) lo -= 30; }
    else { gy = H(cx, cz); const st = Math.max(2, Math.ceil(nn / 6) * 2); for (let i = 0; i < out.length; i += st) lo = Math.min(lo, H(out[i], out[i + 1])); }
    const lk0 = !b.br && !b.lm ? look(cu, b) : null, y0 = b.mh ? gy + b.mh : Math.min(lo, gy) - 1.5, y1 = gy + b.h, seed = Math.floor(b.q * 255), h2 = hash(b.n, 7), h3 = hash(b.n, 13), ht = b.h - b.mh * 0;
    let style, C, RC, lk = null, fac = 0; const wk = we * (.55 + .45 * hash(b.n, 77)); mb.fac = 0; mb.trim = 255; const hk = i => hash(b.n, i, 41);
    if (b.br) { style = 4; C = [168, 166, 160]; RC = [92, 93, 96]; }
    else if (b.lm) { style = b.lm === 1 ? 5 : 2; C = b.rgb; RC = b.rgb.map(v => v * .8); }
    else {
      lk = lk0; style = lk.T ? (lk.T.f === 37 ? 1 : 0) : b.h > 22 && hash(b.n, 23) < lk.res ? 0 : b.h > 55 ? (h2 < .55 ? 2 : 1) : b.h > 22 ? (h2 < .3 ? 1 : h2 < .4 ? 2 : 0) : b.ar > (lk.up >= 17 ? 6000 : 1800) ? 3 : h2 < .12 && b.h > 10 ? 1 : 0;
      C = lk.T ? lk.w || cu.own[Math.floor(h3 * cu.own.length)].col : style === 2 || (style === 1 && h3 < .5) ? TOWER[Math.floor(h3 * TOWER.length)] : lk.w || cu.own[Math.floor(h3 * cu.own.length)].col; if (typeof C === 'string') C = soft(parseColor(C) || [205, 198, 186]);
      const pc = b.col != null && parseColor(b.col); if (pc) C = soft(pc); else { const j = .92 + h2 * .16; C = C.map(v => Math.min(245, v * j)); if (we) C = tend(C, wk); } if (C[2] < C[1] * .72 && C[0] > C[1] * .9 && C[1] > C[0] * .82) C = [C[0], C[0] * .82, C[2]]; // 黄色は日陰で黄緑に転ぶので山吹寄りに
      if (lk.T) { mb.trim = lk.a; } fac = lk.T ? lk.T.f : style === 0 ? (b.h < 12 && b.ar < 420 ? lk.lo : lk.mid) : style === 1 && lk.tw[0] > 3 && lk.u < .6 ? 9 : 0; RC = lk.T ? lk.r.map(v => Math.min(245, v * (.93 + h3 * .14))) : b.h < lk.up + 2 && b.ar < (lk.up >= 17 ? 1700 : 900) && lk.t !== 2 ? lk.r : b.h < 14 && b.ar < 500 ? mixc(lk.r, [165, 162, 156], .35) : mixc([150, 148, 144], [118, 120, 122], h2); { const m = Math.max(...RC); if (m < 74) RC = RC.map(v => v + 74 - m); } // 真っ黒な屋根は穴に見えるので少し持ち上げる
     
    }
    const i0 = mb.ni, rs = ri.length / 2; mb.style = style; mb.seed = seed; mb.kind = 0; mb.color(...C); let rad = 0;
    const R = b.rings.map(r0 => {
      const r = level || b.br ? r0 : slim(r0, .8 / m), a = new Float32Array(r.length); for (let i = 0; i < r.length; i += 2) { a[i] = (r[i] - ox) * m; a[i + 1] = (r[i + 1] - oy) * m; }
      ri.push(pts.length / 2, a.length / 2); for (const v of a) pts.push(v); return a;
    });
    const wx = (cx - ox) * m, wz = (cz - oy) * m; let topY = y1, shaped = 0;
    if (!b.br && !b.lm) { // 種別や屋根の属性から、箱ではない形を組み立てる
      const F = frame(R[0]), q = { ...b, W: F.W, L: F.L, fill: Math.min(1, b.ar / (4 * F.W * F.L || 1)), holes: R.length > 1, own: b.col != null && parseColor(b.col) }, cx_ = context(V, b); if (cx_) { q.ctx = cx_.x; q.top = cx_.top; q.round = cx_.round; } let f = pick(q, lat, lon);
      if (f && !b.known && !b.tg?.h && !b.mh) q.h = /eaves|hall/.test(f.f) ? Math.min(15, Math.max(3.6, F.W * .75 + 2.6)) : f.f === 'church' ? Math.max(6, Math.min(22, F.W * 1.1 + 3)) : f.f === 'mosque' || f.f === 'domed' ? Math.max(6, Math.min(26, F.W * 1.3 + 3)) : f.f === 'shikhara' ? Math.max(6, Math.min(34, F.W * 2.3)) : f.f === 'pagoda' ? Math.max(14, F.W * 5) : q.h; // 高さ不明なら幅から見積もる
      mb.fac = fac;
      if (!f && !b.mh && R.length === 1 && lk.t !== 2 && b.h < lk.up && b.ar > 25 && b.ar < (lk.up >= 17 ? 1700 : 900) && R[0].length <= 40 && q.fill > (lk.up >= 17 ? .62 : .7)) { const g = q.fill > .8, X = lk.T?.x || '', rh = Math.min(b.known ? b.h * (lk.T ? .5 : .42) : 7, Math.max(.9, F.W * lk.p)); f = { f: 'roof', ov: X.includes('e') ? Math.min(1.3, F.W * .3) : 0, hut: lk.t === 5 ? (lk.p < .6 ? 2 : 1) : 0, rs: lk.t === 3 ? 'mansard' : (lk.t === 0 || lk.t === 4) && g ? 'gabled' : 'hipped', rh: lk.t === 3 ? Math.min(rh, 4.6) : rh, step: lk.t === 4 }; if (!b.known) q.h += f.rh; }
      else if (!f && !b.mh && b.h > 38 && style < 3 && R.length === 1 && R[0].length <= 48 && q.fill > .72 && F.W > 7 && !V._o.some(o => o.ar > b.ar * .5 && inPoly(o.rings, b.bx, b.by))) { const T = lk.tw, s = T[0] + T[1] + T[2] + T[3] + T[4]; let u = hash(b.n, 19) * 14; if (u < s) { let i = 0; while ((u -= T[i]) >= 0) i++; f = { f: 'tower', i }; } } // 高層ビルの輪郭にも変化をつける
      if (f) { const s = shape(mb, f, R, q, y0, gy, C, RC, h2, style) || (q.ctx && q.ctx.rel !== 'any' ? (q.ctx.old ? 'stone' : 'plain') : false); if (s === 'stone') { style = mb.style = 8; if (!q.own) { C = mixc([176, 162, 136], [150, 144, 132], h2); mb.color(...C); } RC = C; } else if (s === 'hall') { style = mb.style = 7; } else if (s === 'plain') { style = mb.style = 9; if (!q.own) { C = mixc([222, 208, 180], [196, 184, 164], h2); RC = mixc([150, 152, 150], [168, 150, 128], h2); } } else if (s) { shaped = 256; topY = -1e9; if (lk.T?.x && f.f === 'roof' && !f.st && !f.hut && level) { const rh = Math.max(.5, Math.min(f.rh, q.h)), yt = gy + q.h; parts(mb, F, R, lk.T.x, hk, yt - rh, yt, C, RC, lk.a, b.ar, f.rs === 'mansard'); mb.color(...C); } if (f.f !== 'tower' && (f.st !== 0 || f.f !== 'roof')) { const v = mb.idx[i0] * 4; C = [mb.col[v], mb.col[v + 1], mb.col[v + 2]]; } for (let i = i0; i < mb.ni; i++) { const v = mb.idx[i]; topY = Math.max(topY, mb.pos[v * 3 + 1]); rad = Math.max(rad, Math.hypot(mb.pos[v * 3] - wx, mb.pos[v * 3 + 2] - wz)); } style = f.f === 'tower' || (f.f === 'roof' && !f.st) ? style : /pyramid|step|mastaba|shikhara/.test(f.f) ? 8 : /eaves|tenshu|pagoda/.test(f.f) ? 7 : 6; } }
      mb.kind = 0; mb.seed = seed; if (!shaped) mb.color(...C); mb.style = style; mb.fac = style === 0 || style === 1 ? fac : 0;
    }
    if (!shaped) {
    for (const r of R) {
      let u = 0; const n = r.length;
      for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); mb.wall(r[i], r[i + 1], r[j], r[j + 1], y0, y0, y1, y1, u, u + l, gy); u += l; rad = Math.max(rad, Math.hypot(r[i] - wx, r[i + 1] - wz)); }
    }
    // 屋根
    const cor = lk?.T && !shaped && lk.T.x.includes('p') && R.length === 1 && R[0].length <= 24 ? grow(R[0], .22) : null; if (cor) { mb.style = 6; mb.color(...C.map(v => Math.min(245, v * 1.06))); for (let i = 0, n = cor.length; i < n; i += 2) { const j = (i + 2) % n; mb.wall(cor[i], cor[i + 1], cor[j], cor[j + 1], y1 - .55, y1 - .55, y1 + .35, y1 + .35, 0, 1, y1); } mb.style = style; } // 屋上の縁
    const r = R[0], yR = cor ? y1 + .35 : y1; mb.kind = 1; mb.color(...RC); let gable = false;
    if (!b.br && !b.lm && !b.mh && r.length === 8 && b.ar < 420 && b.h < Math.min(13, lk.up) && b.ar > 25 && lk.t !== 2 && R.length === 1) {
      const e = [0, 1, 2, 3].map(i => Math.hypot(r[(i * 2 + 2) % 8] - r[i * 2], r[(i * 2 + 3) % 8] - r[i * 2 + 1])), o = e[0] + e[2] > e[1] + e[3] ? 0 : 1, s = (e[1 - o] + e[3 - o]) / 2;
      if (Math.abs(e[0] - e[2]) < e[0] * .3 && s > 3) {
        gable = true; shaped = 256; topY = y1 + s * (.22 + h3 * .16); const p = i => [r[((i + o) & 3) * 2], r[((i + o) & 3) * 2 + 1]], A = p(0), B_ = p(1), C_ = p(2), D = p(3), rh = s * (.22 + h3 * .16), yr = y1 + rh;
        const M1 = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2], M2 = [(B_[0] + C_[0]) / 2, (B_[1] + C_[1]) / 2];
        const slope = (a, bb, c, d) => { const dx = bb[0] - a[0], dz = bb[1] - a[1], l = Math.hypot(dx, dz) || 1, q = Math.hypot(rh, s / 2), nx = dz / l * rh / q, nz = -dx / l * rh / q, ny = s / 2 / q; const i = mb.v(a[0], y1, a[1], nx, ny, nz, 0, 0), j = mb.v(d[0], yr, d[1], nx, ny, nz, 0, q), kk = mb.v(c[0], yr, c[1], nx, ny, nz, l, q), n = mb.v(bb[0], y1, bb[1], nx, ny, nz, l, 0); mb.tri(i, kk, n); mb.tri(i, j, kk); };
        mb.seed = 254; slope(A, B_, M2, M1); slope(C_, D, M1, M2); mb.seed = seed;
        mb.kind = 1; mb.color(...C);
        for (const [a, c, t] of [[B_, C_, M2], [D, A, M1]]) { const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l; mb.tri(mb.v(a[0], y1, a[1], nx, 0, nz, 0, 0), mb.v(t[0], yr, t[1], nx, 0, nz, l / 2, rh), mb.v(c[0], y1, c[1], nx, 0, nz, l, 0)); }
      }
    }
    if (!gable) {
      const flat = [], holes = []; for (const q of cor ? [cor] : R) { if (flat.length) holes.push(flat.length / 2); for (const v of q) flat.push(v); }
      const T = earcut(flat, holes.length ? holes : undefined), base = mb.nv; for (let i = 0; i < flat.length; i += 2) mb.v(flat[i], yR, flat[i + 1], 0, 1, 0, flat[i], flat[i + 1]);
      for (let i = 0; i < T.length; i += 3) { const a = T[i], c = T[i + 1], d = T[i + 2], s = (flat[c * 2 + 1] - flat[a * 2 + 1]) * (flat[d * 2] - flat[a * 2]) - (flat[c * 2] - flat[a * 2]) * (flat[d * 2 + 1] - flat[a * 2 + 1]); s > 0 ? mb.tri(base + a, base + c, base + d) : mb.tri(base + a, base + d, base + c); }
      if (b.mh && T.length < 300) { const b2 = mb.nv; for (let i = 0; i < flat.length; i += 2) mb.v(flat[i], y0, flat[i + 1], 0, -1, 0, flat[i], flat[i + 1]); for (let i = 0; i < T.length; i += 3) { const j = mb.idx, q = mb.ni; mb.tri(b2 + T[i], b2 + T[i + 1], b2 + T[i + 2]); const a = T[i], c = T[i + 1], d = T[i + 2], s = (flat[c * 2 + 1] - flat[a * 2 + 1]) * (flat[d * 2] - flat[a * 2]) - (flat[c * 2] - flat[a * 2]) * (flat[d * 2 + 1] - flat[a * 2 + 1]); if (s > 0) { mb.idx[q + 1] = b2 + d; mb.idx[q + 2] = b2 + c; } } }
      // 屋上の室外機・塔屋
      if (lk?.T) { if (level && R.length === 1 && (lk.T.x || b.ar > 420)) parts(mb, frame(r), R, lk.T.x, hk, yR, yR, C, RC, lk.a, b.ar); }
      else if (!b.br && !b.lm && style < 6 && b.h > (lk.tank ? 4 : 9) && b.ar > 90 && level) {
        const e = Math.atan2(r[3] - r[1], r[2] - r[0]), c = Math.cos(e), s = Math.sin(e), cnt = Math.min(5, 1 + Math.floor(b.ar / 260)); mb.style = 4;
        for (let t = 0, d = 0; t < 14 && d < cnt; t++) {
          const a = hash(b.n, t, 1), f = hash(b.n, t, 2), g = hash(b.n, t, 3), x = wx + (a - .5) * rad * 1.3, z = wz + (f - .5) * rad * 1.3, hs = 1 + g * Math.min(3, rad * .16);
          if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inPoly(R, x + i * hs * 1.5, z + j * hs * 1.5))) continue; d++;
          mb.kind = 1; mb.color(...(g < .5 ? [176, 178, 178] : C)); mb.box(x, z, hs * (1 + f * .5), hs, y1, y1 + 1.4 + g * 2.6, c, s);
        }
      }
    }
    }
    meta.set([b.n, gy, y0, topY, wx, wz, rad, i0, mb.ni - i0, rs, R.length, (C[0] << 16) | (C[1] << 8) | C[2], style, seed + shaped, b.ar, b.mh], bi * 16);
  }
  const geo = mb.out(), trees = level ? plant(V, x, y, k, m, H, ox, oy, lat, lon, we) : new Float32Array(0), RI = Int32Array.from(ri), PT = Float32Array.from(pts);
  return [{ geo, meta, ri: RI, pts: PT, trees, pois: pois(V, k).filter(p => p.cell === id), tg: V._t === 1 }, [geo.pos.buffer, geo.nor.buffer, geo.col.buffer, geo.uv.buffer, geo.info.buffer, geo.idx.buffer, meta.buffer, RI.buffer, PT.buffer, trees.buffer]];
}
const tend = (c, e) => { const g = (c[0] + c[1] + c[2]) / 3, k = Math.abs(e); return e < 0 ? c.map((v, i) => (v + (g * [1.02, .97, .88][i] - v) * .34 * k) * (1 - .13 * k)) : c.map(v => v + (Math.min(246, v * 1.12 + 10) - v) * .6 * k); }; // 塗り替えの間隔の差。古い塗装はくすみ、新しい塗装は明るい
function plant(V, x, y, k, m, H, ox, oy, lat, lon, we = 0) {
  const { dry, cold } = climate(lat, lon), S = 112, [, c] = ctxOf('mask', S), w = 1 / m;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, S, S); view(c, S, 16, x, y, 14, x >> 2, y >> 2, 2); c.lineCap = 'round';
  for (const f of V.landcover || []) if (f.type === 3 && /wood|grass/.test(f.p.class)) { c.fillStyle = f.p.class === 'wood' ? '#a00' : '#180000'; pathOf(c, f, 1); c.fill(); }
  const R = roadsBy(V, 14, x >> 2, y >> 2, k);
  for (const q of ['tertiary', 'secondary', 'primary', 'trunk']) if (R[q]) lines(c, R[q], (ROAD[q] + 9) * w, '#500000');
  for (const q of ORDER) if (R[q]) lines(c, R[q], (ROAD[q] + 1.5) * w, '#000');
  c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 4 * w; c.beginPath(); for (const f of V.building || []) if (f.type === 3) for (let q = 0; q < f.g.length; q++) if (seen(f, q, 4 * w)) { const r = f.g[q]; c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); c.closePath(); } c.fill(); c.stroke(); // まとめて 1 回で塗る
  for (const f of V.water || []) if (f.type === 3) { pathOf(c, f, 1); c.fill(); }
  const d = c.getImageData(0, 0, S, S).data, st = 1024 / S, o = [];
  const cand = []; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = d[(j * S + i) * 4]; if (v > 8 && hash(i + x * S, j + y * S) < v / 400 * (v > 60 && v < 110 ? 1 + we * .6 : 1)) cand.push(i, j); }
  const keep = Math.min(1, 480 / (cand.length / 2)) * (1 - dry * .55);
  for (let q = 0; q < cand.length; q += 2) {
    const i = cand[q], j = cand[q + 1]; if (hash(i, j, 5) > keep) continue; const tx = ox + (i + hash(i, j, 6)) * st, ty = oy + (j + hash(i, j, 7)) * st, h = H(tx, ty);
    const con = Math.max(cold < 14 && h > 1100 ? .75 : 0, Math.max(.0, Math.min(.85, (3 - cold) / 9)), cold < 14 ? .12 : 0), pa = Math.max(0, Math.min(.75, (cold - 11) / 9 + dry * .25)), s = .7 + hash(i, j, 8) * .7, u = hash(i, j, 9); o.push((tx - ox) * m, h, (ty - oy) * m, u < con ? -s : u > 1 - pa ? s + 10 : s); // 負=針葉樹, 10 以上=ヤシ
  }
  return Float32Array.from(o);
}

/* ---------- 世界地図用タイル ---------- */
async function map({ z, x, y, res }) {
  const V = await vector(z, x, y), [lat] = lonlat(z, x, y + .5), k = 40075016.7 * Math.cos(lat * Math.PI / 180), [c, g] = ctxOf('map', res);
  const s = res / EXT; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#26323f'; g.fillRect(0, 0, res, res); g.setTransform(s, 0, 0, s, 0, 0); g.lineCap = 'round';
  const px = EXT / res;
  for (const f of V.landcover || []) if (f.type === 3) { const q = f.p.class; g.fillStyle = q === 'wood' ? '#28433d' : q === 'ice' ? '#7d90a3' : q === 'sand' ? '#4a4840' : '#2b413f'; pathOf(g, f, 1); g.fill(); }
  g.fillStyle = '#0d1722'; for (const f of V.water || []) if (f.type === 3) { pathOf(g, f, 1); g.fill(); }
  const R = roadsBy(V, z, x, y, k), m = EXT / (k / 2 ** z);
  for (const q of ORDER) if (R[q] && (ROAD[q] > 6 || z > 12)) lines(g, R[q], Math.max(ROAD[q] * m, px * (ROAD[q] > 14 ? 1.3 : .7)), ROAD[q] > 14 ? '#8b7a58' : '#4a5a6b');
  if (z >= 13) { g.fillStyle = '#46586a'; for (const f of V.building || []) if (f.type === 3) { pathOf(g, f, 1); g.fill(); } }
  const bmp = c.transferToImageBitmap(); return [{ bmp, places: places(V, z, x, y) }, [bmp]];
}

const API = { ground, cell, map, roads };
onmessage = async ({ data: q }) => {
  if (q.op === 'init') { TILES = q.tiles; return; }
  try { await regions; const [r, t] = await API[q.op](q); postMessage({ id: q.id, r }, t); }
  catch (e) { postMessage({ id: q.id, err: String(e && e.stack || e) }); }
};

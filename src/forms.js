// 建物の「形」：輪郭を高さに応じて縮めながら積み上げる一つの仕組みで、屋根・塔・ドーム・ピラミッドを作る。
// どの形にするかは、名所ごとの指定ではなく、地図の種別（宗教・遺跡など）、屋根の属性、寸法、地域から決める。
import earcut from '../vendor/earcut.min.js';
import { inPoly } from './meshbuf.js';

const PYR = /pyramid|ピラミッド|pir[aá]mide|هرم/i, PAGODA = /pagoda|[五三七九]重塔|[五三七九]重の塔|多宝塔|宝塔|寶塔/i, STUPA = /stupa|chedi|dagoba|ストゥーパ|仏塔|เจดีย์/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;

/* ---------- 種別から形を選ぶ ---------- */
export function pick(b, lat, lon) { // b: {h,mh,ar,W,L,fill,holes,poi:{c,s,n,in},tg:{b,am,rel,rs,rh,hist,mat,rc,g}}
  const t = b.tg || {}, p = b.poi || {}, h = b.h - b.mh, sq = b.W / b.L, bt = t.b || '', nm = (p.n || '') + ' ' + (t.n || '');
  if (b.holes || b.br || b.lm || h < 1.2) return b.holes && (old(b, t, p) || b.ctx?.old) ? { f: 'stone' } : b.holes && b.ctx?.rel && b.ctx.rel !== 'any' && h >= 1.2 ? { f: 'plain' } : null;
  const ancient = old(b, t, p), rs = t.rs, rh = t.rh ? Math.min(t.rh, h) : 0, east = lon > 73 && lon < 150 && lat > 21, jp = lon > 128 && lat > 24 && lon < 150, desert = lat > 12 && lat < 38 && lon > -18 && lon < 62;
  const x = b.ctx; if (x && !(rs && rs !== 'flat') && !(x.rel === 'any' && east)) { // 部品の積み重ねで描かれた宗教施設・遺跡：全体の種別から部品の形を補う
    const isl = /muslim/.test(x.rel), slim = b.W < 4.2 && b.h > 14 && sq > .7; if (slim) return { f: 'roof', rs: 'cone', rh: Math.min(h * .3, b.W * 5), st: 6 };
    if (x.old) return { f: b.top && sq > .75 && h > 4 && !b.round ? 'spire' : 'stone' }; if (b.top && b.round) return { f: 'roof', rs: 'dome', rh: Math.min(h, b.W * (isl ? .95 : 1.05)), st: 9 };
    return b.top && sq > .8 && b.W < 7 && b.h > 18 && !isl ? { f: 'roof', rs: 'pyramidal', rh: Math.min(h * .5, b.W * 2.6), st: 9 } : { f: 'plain' };
  }
  if (b.mh > 1 || t.part) return rs && rs !== 'flat' ? { f: 'roof', rs, rh: rh || (/dome|onion|cone|round|pyram|tent/.test(rs) ? Math.min(h, b.W * (rs === 'onion' ? 2.4 : /cone|tent/.test(rs) ? 3 : 1)) : Math.min(h, b.W * .6)), st: 6 } : null;
  const solid = PYR.test(nm + bt) || (rs === 'pyramidal' && (ancient || h > b.W * .7) && sq > .8 && b.L > 12) || (ancient && !rs && sq > .78 && b.fill > .6 && h > 11 && h < b.W * 2.4 && b.W > 9);
  if (solid && sq > .55) return { f: lon < -30 || lon > 95 ? 'step' : 'pyramid' };
  let rel = t.rel || (p.c === 'place_of_worship' && p.s || ''); if (!rel && bt === 'religious') rel = /camii|mosque|masjid|モスク|مسجد/i.test(nm) ? 'muslim' : /church|kirche|église|chiesa|iglesia|教会|cathedral/i.test(nm) ? 'christian' : east ? 'buddhist' : desert ? 'muslim' : lon > 68 && lon < 90 && lat < 32 ? 'hindu' : lon > 90 && lat < 24 ? 'buddhist' : 'christian';
  const holy = !!rel || /temple|shrine|pagoda|stupa|church|cathedral|chapel|basilica|mosque|synagogue|monastery/.test(bt);
  if (/pagoda/.test(bt) || (PAGODA.test(nm) && sq > .7 && b.ar < 700)) return { f: 'pagoda', n: '五三七九'.includes(nm.match(/([五三七九])重/)?.[1] || 'x') ? { 三: 3, 五: 5, 七: 7, 九: 9 }[nm.match(/([五三七九])重/)[1]] : 0 };
  if (STUPA.test(nm + bt) && sq > .6) return { f: 'stupa' };
  if (rs && rs !== 'flat' && !(holy && /gabled|hipped/.test(rs))) return { f: 'roof', rs, rh, st: ancient ? 8 : holy ? 6 : 0 };
  if (holy && b.ar > 14 && b.ar < 26000) {
    if (/mosque/.test(bt) || /muslim|islam/.test(rel)) return { f: 'mosque' };
    if (/church|cathedral|chapel|basilica/.test(bt) || /christian/.test(rel)) return h > 30 && h > b.W * 3 ? { f: 'roof', rs: 'pyramidal', rh: h * .34, st: 9 } : { f: 'church' };
    if (/jewish|sikh/.test(rel) || /synagogue/.test(bt)) return { f: 'domed' };
    if (/hindu|jain/.test(rel) || (/buddhist/.test(rel) && lat < 21) || (/temple/.test(bt) && lat < 21 && lon > 65)) return ancient || lat < 21 || /hindu|jain/.test(rel) ? { f: lat < 21 && lon > 95 && !ancient && h < 14 ? 'eaves' : 'shikhara' } : { f: 'eaves' };
    if (/buddhist|shinto|taoist|confucian|tenrikyo/.test(rel) || /temple|shrine|monastery/.test(bt)) return east ? (h > 14 && h > b.W * 1.9 && b.ar > 200 ? null : sq > .82 && b.ar < 190 && h > 14 ? { f: 'pagoda' } : { f: 'eaves', shinto: /shinto/.test(rel) || /shrine/.test(bt) }) : { f: ancient ? 'stone' : 'domed' };
  }
  if (/gatehouse/.test(bt) && east) return { f: 'eaves' };
  if ((/castle|palace/.test(bt) || (p.c === 'castle' && p.s !== 'ruins') || t.hist === 'castle') && b.ar > 60) return east ? { f: h > 11 && sq > .5 ? 'tenshu' : 'eaves', castle: 1 } : { f: 'castle' };
  if (/silo|storage_tank|water_tower/.test(bt)) return { f: 'roof', rs: 'dome', rh: Math.min(h * .25, b.W * .35), st: 6 };
  if ((/stadium/.test(bt) || p.c === 'stadium') && b.ar > 6000 && sq > .55) return { f: 'bowl' };
  if (ancient) return desert && h < 16 && b.fill > .8 ? { f: 'mastaba' } : { f: 'stone' };
  return null;
}
const old = (b, t, p) => !!(/tomb|ruins|archaeological|temple|pyramid|mausoleum/.test(t.hist || '') || /ruins|tomb|pyramid|mausoleum/.test(t.b || '') || (p.in && (p.s === 'ruins' || p.s === 'archaeological_site')) || (p.in && PYR.test(p.n || '')));

/* ---------- 輪郭の寸法 ---------- */
export function frame(r) { // 最長辺に合わせた外接長方形
  let bl = 0, a = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, x = r[j] - r[i], z = r[j + 1] - r[i + 1], l = x * x + z * z; if (l > bl) { bl = l; a = Math.atan2(z, x); } }
  let cs = Math.cos(a), sn = Math.sin(a), u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < r.length; i += 2) { const u = r[i] * cs + r[i + 1] * sn, v = -r[i] * sn + r[i + 1] * cs; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  let L = (u1 - u0) / 2, W = (v1 - v0) / 2; const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, x = cu * cs - cv * sn, z = cu * sn + cv * cs; if (W > L) { [L, W] = [W, L];[cs, sn] = [-sn, cs]; }
  return { x, z, cs, sn, L, W };
}
const at = (F, u, v) => [F.x + u * F.cs - v * F.sn, F.z + u * F.sn + v * F.cs];
const rect = (F, u0, v0, hu, hv, n = 1) => { const c = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]], o = []; for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) { const a = c[i], b = c[(i + 1) & 3], t = k / n; o.push(...at(F, u0 + mix(a[0], b[0], t), v0 + mix(a[1], b[1], t))); } return o; };
const ngon = (x, z, r, n) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; o.push(x + Math.cos(a) * r, z + Math.sin(a) * r); } return o; };

/* ---------- 積み上げ ---------- */
// prof: [縮尺, 高さ, 面の設定]… 面の設定は、その段から次の段までの面に使う
function loft(mb, P, F, r, prof, o = {}) {
  const n = P.length / 2, B = [], per = [0], fin = i => { const [s, y] = prof[i]; return B.map(b => [b[0] + b[2] * s, y + (s > 1 && o.lift ? o.lift * b[4] ** 4 : 0), b[1] + b[3] * s]); };
  for (let i = 0; i < n; i++) { const x = P[i * 2], z = P[i * 2 + 1], u = clamp((x - F.x) * F.cs + (z - F.z) * F.sn, -r, r), [a, b] = at(F, u, 0), du = Math.abs((x - F.x) * F.cs + (z - F.z) * F.sn) / F.L, dv = Math.abs(-(x - F.x) * F.sn + (z - F.z) * F.cs) / F.W; B.push([a, b, x - a, z - b, Math.min(1, du * dv)]); const j = (i + 1) % n; per.push(per[i] + Math.hypot(P[j * 2] - x, P[j * 2 + 1] - z)); }
  let A = fin(0), sl = 0; const seed = mb.seed;
  for (let k = 0; k + 1 < prof.length; k++) {
    const D = fin(k + 1), [s0, y0, m = {}] = prof[k], [s1, y1] = prof[k + 1], roof = m.k === 1; mb.kind = m.k || 0; mb.style = m.st ?? 6; mb.seed = m.sd ?? seed; if (m.c) mb.color(...m.c); let ds = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = A[i], b = A[j], c = D[j], d = D[i], ex = P[j * 2] - P[i * 2], ez = P[j * 2 + 1] - P[i * 2 + 1], el = Math.hypot(ex, ez); if (el < .02) continue;
      const nx = ez / el, nz = -ex / el, mx = (d[0] + c[0] - a[0] - b[0]) / 2, mz = (d[2] + c[2] - a[2] - b[2]) / 2, dR = mx * nx + mz * nz, dY = y1 - y0, hl = Math.hypot(dR, dY); if (hl < .01) continue; ds = Math.max(ds, hl);
      const u0 = per[i], u1 = per[i + 1], v0 = roof ? sl : a[1] - o.gy, v1 = roof ? sl + hl : d[1] - o.gy;
      const N = (q, w) => { // 滑らかな面は頂点ごと、角張った面は面ごとの法線
        if (!o.smooth) return [nx * dY / hl, -dR / hl, nz * dY / hl]; const e = B[q], l = Math.hypot(e[2], e[3]) || 1, p0 = prof[Math.max(0, w - 1)], p1 = prof[Math.min(prof.length - 1, w + 1)], R = (p1[0] - p0[0]) * l, Y = p1[1] - p0[1], g = Math.hypot(R, Y) || 1; return [e[2] / l * Y / g, -R / g, e[3] / l * Y / g];
      };
      const p = mb.v(...a, ...N(i, k), u0, v0), q = s1 > 1e-3 || r > 0 ? mb.v(...d, ...N(i, k + 1), u0, v1) : -1, t = mb.v(...c, ...N(j, k + 1), q < 0 ? (u0 + u1) / 2 : u1, v1), w = mb.v(...b, ...N(j, k), u1, v0);
      if (q >= 0) mb.tri(p, q, t); if (s0 > 1e-3 || r > 0) mb.tri(p, t, w);
    }
    if (roof) sl += ds; else sl = 0; A = D;
  }
  const [s, , m = {}] = prof[prof.length - 1]; if (s > .01 && !m.none) { // 平らな天面
    mb.kind = 1; mb.style = m.st ?? 6; mb.seed = m.sd ?? 0; if (m.c) mb.color(...m.c); const f = A.flatMap(a => [a[0], a[2]]), T = earcut(f), b = mb.nv; for (const a of A) mb.v(a[0], a[1], a[2], 0, 1, 0, a[0], a[2]);
    for (let i = 0; i < T.length; i += 3) { const [a, c, d] = [T[i], T[i + 1], T[i + 2]], w = (f[c * 2 + 1] - f[a * 2 + 1]) * (f[d * 2] - f[a * 2]) - (f[c * 2] - f[a * 2]) * (f[d * 2 + 1] - f[a * 2 + 1]); w > 0 ? mb.tri(b + a, b + c, b + d) : mb.tri(b + a, b + d, b + c); }
  }
  mb.seed = seed;
}
const dome = (y, h, m, bulge = 0, n = 7) => { const o = []; for (let i = 0; i <= n; i++) { const a = i / n, s = bulge ? (a < .3 ? 1 + bulge * Math.sin(a / .3 * Math.PI * .5) : (1 + bulge) * Math.pow(Math.max(0, 1 - ((a - .3) / .7) ** 1.5), 1.05)) : Math.cos(a * Math.PI / 2); o.push([i === n ? 0 : s, y + h * (bulge ? a : Math.sin(a * Math.PI / 2)), m]); } return o; };
const spin = (mb, F, x, z, R, prof, gy, n = 14) => loft(mb, ngon(x, z, R, n), { ...F, x, z, L: R, W: R }, 0, prof, { smooth: 1, gy });
const SAND = [[206, 178, 132], [190, 166, 128], [214, 190, 148]], STONE = [[168, 158, 140], [150, 144, 132], [182, 170, 148]];

/* ---------- 形ごとの組み立て ---------- */
export function shape(mb, f, R, b, y0, gy, C, RC, q, wst) { // 戻り値 false なら通常の箱にする
  const r = R[0], F = frame(r), top = gy + b.h, base = b.mh ? gy + b.mh : gy, H = top - base, { L, W } = F, O = { gy }, tc = b.tg?.rc, box = b.fill > .8, own = !!b.own, pal = a => a[Math.floor(q * a.length) % a.length];
  const wall = (c = C, st = 6) => ({ k: 0, st, c }), tile = (c, st = 6) => ({ k: 1, st, c, sd: 254 }), cap = (c, st = 6) => ({ k: 1, st, c, sd: 0 }), P = box ? rect(F, 0, 0, L, W) : [...r], hip = Math.max(0, L - W), inside = (u, v) => inPoly(R, ...at(F, u, v));
  if (W < 1) return false;
  const eave = (S, F2, hr, wt, rh, sBody, cw, cr, ov, prev) => { // 反りのある軒：壁→軒裏→軒先→曲面の屋根
    const e = 1 + ov / F2.W, d = Math.max(.25, Math.min(.6, rh * .1)), pr = [[sBody, prev, wall(cw, 7)], [sBody, wt, cap([92, 62, 44])], [e, wt - .15, cap(cr)], [e, wt + d, tile(cr)]]; for (let i = 1; i <= 5; i++) { const t = i / 5; pr.push([e * (1 - t), wt + d + (rh - d) * t ** 1.45, tile(cr)]); } loft(mb, S, F2, hr, pr, { gy, lift: Math.min(1.1, ov * .42) });
  };
  if (f.f === 'pyramid' || f.f === 'step' || f.f === 'mastaba' || f.f === 'stone') {
    const box = b.fill > .6, P = box ? rect(F, 0, 0, L, W) : r, c = own ? C : pal(f.f === 'pyramid' || f.f === 'mastaba' ? SAND : STONE), m = wall(c, 8), t = cap(c, 8);
    if (f.f === 'pyramid') { loft(mb, P, F, 0, [[1, y0, m], [1, gy + .2, m], [0, top, m]], O); return true; }
    if (f.f === 'mastaba') { loft(mb, P, F, hip, [[1.02, y0, m], [.9, top, t]], O); return true; }
    if (f.f === 'stone') return 'stone';
    const n = clamp(Math.round(H * .86 / 3), 4, 10), hb = H * .84, pr = []; for (let i = 0; i < n; i++) { const s = mix(1, .34, i / (n - 1)), a = i ? gy + hb * i / n : y0; pr.push([s, a, m], [s - .025, gy + hb * (i + 1) / n, t]); } loft(mb, P, F, 0, pr, O);
    loft(mb, rect(F, 0, 0, L * .2, W * .2), F, 0, [[1, gy + hb, m], [1, top, t]], O); const sw = Math.min(W * .16, 5); for (const [u, v] of [[0, -1], [0, 1]]) { const Q = [at(F, -sw, v * W), at(F, sw, v * W), at(F, sw, v * W * .3), at(F, -sw, v * W * .3)]; if (v > 0) Q.reverse(); ramp(mb, Q, v > 0, gy, gy + hb, c); } return true;
  }
  if (f.f === 'plain') return 'plain';
  if (f.f === 'spire') { const c = own ? C : pal(STONE), m = wall(c, 8), t = cap(c, 8), pr = [], yb = b.mh ? base : y0, n = 7; for (let i = 0; i < n; i++) { const s = 1 - (i / n) ** 1.7 * .8; pr.push([s, i ? mix(yb, top, i / n) : yb, m], [s * .95, mix(yb, top, (i + .85) / n), t]); } pr.push([0, top, t]); loft(mb, [...r], F, 0, pr, O); return true; }
  if (f.f === 'eaves' || f.f === 'tenshu' || f.f === 'pagoda') {
    if (b.fill < .55) return 'hall'; const cr = tc || (f.castle ? [84, 96, 98] : f.shinto ? pal([[96, 74, 56], [84, 104, 92], [92, 92, 92]]) : pal([[74, 80, 86], [88, 90, 92], [70, 76, 80]])), cw = own ? C : f.castle ? [232, 228, 216] : f.shinto ? pal([[186, 78, 52], [150, 112, 78]]) : pal([[150, 104, 70], [172, 84, 56], [128, 96, 72]]);
    if (f.f === 'eaves') {
      const two = H > 13 && W > 6, ov = clamp(W * .22, .7, 3.4), rh = clamp(two ? H * .4 : H * .52, 1.6, W * 1.25), hr = Math.max(0, L - W * .62), sb = clamp(1 - ov * .7 / W, .72, .95), wt = top - rh, S = rect(F, 0, 0, L, W, 4);
      if (two) { const y = gy + (wt - gy) * .52, e = 1 + ov / W; loft(mb, S, F, hr, [[sb, y0, wall(cw, 7)], [sb, y, cap([92, 62, 44])], [e, y - .15, cap(cr)], [e, y + .3, tile(cr)], [mix(e, sb, .5), y + rh * .16, tile(cr)], [sb * .86, y + rh * .4, wall(cw, 7)]], { gy, lift: ov * .3 }); eave(S, F, hr, wt, rh, sb * .86, cw, cr, ov * .7, y + rh * .3); }
      else eave(S, F, hr, wt, rh, sb, cw, cr, ov, y0);
      if (hr > .8) loft(mb, rect(F, 0, 0, hr + .25, Math.min(.4, W * .07)), F, hr, [[1, top - .5, cap(cr)], [1, top + Math.min(.55, W * .07), cap(cr)]], O);
      return true;
    }
    const pg = f.f === 'pagoda', n = pg ? f.n || clamp(Math.round(H / 7.5) | 1, 3, 9) : clamp(Math.round(H / 7), 2, 5), sp = pg ? H * .22 : 0, hh = (H - sp) / (n + .35), S = rect(F, 0, 0, L, W, 4); let y = gy;
    if (!pg) { loft(mb, S, F, 0, [[1.08, y0, wall([148, 146, 138], 8)], [1, gy + hh * .35, cap([140, 138, 130])]], O); y = gy + hh * .35; }
    for (let i = 0; i < n; i++) {
      const s = pg ? .74 * (1 - i * .055) : .92 * (1 - i * (.62 / n)), s2 = pg ? .74 * (1 - (i + 1) * .055) : .92 * (1 - (i + 1) * (.62 / n)), last = i === n - 1, F2 = { ...F, L: L * s, W: W * s }, ov = pg ? W * .3 : clamp(W * .13, .8, 2.4), hr = Math.max(0, (L - W * .7) * s), S2 = rect(F2, 0, 0, L * s, W * s, 4), wt = y + hh * .58;
      if (last) eave(S2, F2, pg ? 0 : hr, wt, hh * (pg ? .7 : .75), 1, cw, cr, ov, i ? y - .1 : y0); else { const e = 1 + ov / F2.W; loft(mb, S2, F2, hr, [[1, i ? y - .1 : y0, wall(cw, 7)], [1, wt, cap([92, 62, 44])], [e, wt - .1, cap(cr)], [e, wt + .3, tile(cr)], [mix(e, s2 / s, .55), wt + hh * .17, tile(cr)], [s2 / s, y + hh, cap(cr)]], { gy, lift: ov * .3 }); } y += hh;
    }
    if (pg) spin(mb, F, F.x, F.z, clamp(W * .07, .16, .5), [[1, y + hh * .2, cap([120, 104, 70])], [1.9, y + hh * .3, cap([120, 104, 70])], [.8, y + hh * .5, cap([120, 104, 70])], [1.2, y + (top - y) * .7, cap([120, 104, 70])], [0, top, cap([120, 104, 70])]], gy, 7); return true;
  }
  if (f.f === 'stupa') { const c = own ? C : pal([[232, 226, 210], [214, 178, 92]]), m = wall(c, 6); loft(mb, P, F, 0, [[1, y0, m], [1, gy + H * .1, cap(c)], [.86, gy + H * .1, m], [.86, gy + H * .18, cap(c)]], O); spin(mb, F, F.x, F.z, W * .78, [...dome(gy + H * .18, H * .44, m).slice(0, 7), [.12, gy + H * .66, m], [.1, gy + H * .8, m], [0, top, m]], gy, 20); return true; }
  if (f.f === 'shikhara') {
    const c = own ? C : pal([[196, 158, 116], [178, 150, 118], [204, 186, 156], [168, 128, 96]]), m = wall(c, 8), t = cap(c, 8), wy = gy + H * .28, tw = Math.min(W, L * .55), big = L > W * 1.5; if (L > 45 && b.fill < .7) return 'stone';
    loft(mb, P, F, hip, [[1, y0, m], [1, gy + H * .05, t], [.93, gy + H * .05, m], [.93, wy, t]], O); const u0 = big ? L - tw * 1.05 : 0, T = { ...F, x: at(F, u0, 0)[0], z: at(F, u0, 0)[1], L: tw, W: tw }, S = rect(T, 0, 0, tw * .82, tw * .82), pr = [], n = 9; for (let i = 0; i < n; i++) { const a = i / n, s = .98 * (1 - a ** 2.1 * .72), y = mix(wy, gy + H * .88, a), yy = mix(wy, gy + H * .88, (i + 1) / n); pr.push([s, y, m], [s * .97, mix(y, yy, .82), t]); } loft(mb, S, T, 0, pr, O);
    spin(mb, F, T.x, T.z, tw * .3, [[.7, gy + H * .86, m], [1, gy + H * .89, m], [.7, gy + H * .93, m], [.2, gy + H * .95, m], [0, top, m]], gy, 12); if (big) for (let u = -L + tw * .7; u < u0 - tw * 1.1; u += tw * 1.25) if (inside(u, 0)) { const [x, z] = at(F, u, 0); loft(mb, rect(F, u, 0, tw * .55, tw * .6), { ...F, x, z, L: tw * .55, W: tw * .6 }, 0, [[1, wy, m], [.8, wy + H * .1, t], [.6, wy + H * .1, m], [.3, wy + H * .24, t]], O); } return true;
  }
  if (f.f === 'mosque' || f.f === 'domed') {
    const c = own ? C : pal([[222, 212, 190], [206, 194, 170], [232, 226, 212]]), dc = tc || (f.f === 'domed' ? pal([[196, 170, 100], [120, 140, 136]]) : pal([[122, 138, 146], [92, 138, 124], [206, 186, 128], [214, 210, 198]])), m = wall(c, 9), ds = { ...cap(dc) };
    const Rd = Math.min(W * .62, L * .62, 17), by = top - Rd * 1.12 - H * .1, wy = Math.max(gy + H * .32, Math.min(gy + H * .62, by)), h2 = top - wy; loft(mb, P, F, 0, [[1, y0, m], [1, wy, cap(c)]], O); if (!inside(0, 0)) return true;
    const R1 = Math.min(Rd, h2 * .95); spin(mb, F, F.x, F.z, R1, [[1.03, wy, m], [1.03, wy + h2 * .18, cap(c)], ...dome(wy + h2 * .18, h2 * .74, ds, f.f === 'mosque' ? .04 : 0), [.03, wy + h2 * .92, ds], [0, wy + h2, ds]], gy, 22);
    if (b.ar > 300) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = u * Math.min(L * .68, L - R1 * .3), e = v * (W * .7), rr = R1 * .32; if (inside(a, e) && W > R1 * 1.25) { const [x, z] = at(F, a, e); spin(mb, F, x, z, rr, [[1.05, wy, m], [1.05, wy + rr * .5, cap(c)], ...dome(wy + rr * .5, rr, ds, 0, 5)], gy, 12); } }
    if (f.f === 'mosque' && b.ar > 90) { let k = 0; const mx = b.ar > 1400 ? 4 : b.ar > 420 ? 2 : 1, mr = clamp(W * .07, .7, 2.1), mt = gy + Math.max(H * 1.5, 13); for (const [u, v] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { if (k >= mx) break; const a = u * (L - mr * 1.5), e = v * (W - mr * 1.5); if (!inside(a, e)) continue; k++; const [x, z] = at(F, a, e), D = mt - gy; spin(mb, F, x, z, mr, [[1.25, y0, wall(c)], [1.15, gy + D * .3, wall(c)], [.95, gy + D * .66, cap(c)], [1.6, gy + D * .69, wall(c)], [1.6, gy + D * .72, cap(c)], [.8, gy + D * .72, wall(c)], [.75, gy + D * .84, ds], [0, mt, ds]], gy, 10); } } return true;
  }
  if (f.f === 'church') {
    const c = own ? C : pal([[206, 192, 164], [188, 176, 154], [222, 214, 196], [168, 122, 98]]), cr = tc || pal([[104, 110, 118], [146, 92, 70], [92, 98, 100]]), m = wall(c, 9), tall = H > 26, nh = tall ? H * .5 : H, rh = Math.min(nh * .42, W * 1.1), wt = gy + nh - rh, tw = clamp(W * .42, 1.3, 7), tt = tall ? top : gy + H * (b.ar > 220 ? 1.75 : 1.4), gab = box && r.length <= 12;
    loft(mb, P, F, gab ? L : Math.max(0, L - W * .8), [[1, y0, m], [1, wt, gab ? wall(c, 6) : tile(cr)], [0, gy + nh, tile(cr)]], O); if (gab) slab(mb, F, L + .25, W + .35, wt - .15, gy + nh + .12, tile(cr));
    let s = 0; for (const e of [-1, 1]) if (inside(e * (L - tw * 1.1), 0) && !s) s = e; if (!s) return true; const two = b.ar > 1500 && W > 11, vs = two ? [-(W - tw * 1.05), W - tw * 1.05] : [0];
    for (const v of vs) { const u = s * (L - tw * 1.02); if (two && !inside(u, v)) continue; const [x, z] = at(F, u, v), T = { ...F, x, z, L: tw, W: tw }, sh = (tt - gy) * .36, dm = q > .72; loft(mb, rect(T, 0, 0, tw, tw), T, 0, [[1, y0, m], [1, tt - sh, cap(c)], [1.08, tt - sh, wall(c)], [1.08, tt - sh + .4, cap(cr)], ...(dm ? [[.9, tt - sh + .4, cap(cr)]] : [[1, tt - sh + .4, tile(cr)], [0, tt, tile(cr)]])], O); if (dm) spin(mb, F, x, z, tw * .8, [...dome(tt - sh + .4, sh * .62, cap(cr), .12), [.06, tt - sh * .34, cap(cr)], [0, tt, cap(cr)]], gy, 12); } return true;
  }
  if (f.f === 'castle') { const c = own ? C : pal(STONE), m = wall(c, 9), t = cap(c, 8), cr = tc || [92, 98, 110]; loft(mb, P, F, hip, [[1, y0, m], [1, gy + H * .72, t], [.94, gy + H * .72, tile(cr)], [.3, top, cap(cr)]], O); const tr = clamp(W * .24, 1.6, 6); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const a = u * (L - tr), e = v * (W - tr); if (inside(a, e)) { const [x, z] = at(F, a, e); spin(mb, F, x, z, tr, [[1.05, y0, wall(c, 8)], [1, gy + H, cap(c)], [1.18, gy + H + .1, wall(c, 8)], [1.18, gy + H * 1.08, cap(cr)], [1.18, gy + H * 1.08 + .05, cap(cr)], [0, gy + H * 1.08 + tr * 2.3, cap(cr)]], gy, 14); } } return true; }
  if (f.f === 'bowl') { const m = wall(C, 9), t = cap([188, 188, 184]), g = cap([92, 132, 66]); loft(mb, P, F, hip, [[1, y0, m], [1, top, t], [.9, top + .5, t], [.6, gy + 1.5, g]], O); return true; }
  if (f.f === 'tower') { // 高層ビル：段々・先細り・冠・基壇・尖塔
    const m = wall(C, wst), t = cap(RC, 4), e = .72 + q * .14, h1 = gy + H * (.5 + q * .2), pr = [[1, y0, m]];
    if (f.i === 0 || f.i === 4) { pr.push([1, h1, t], [e, h1, m]); const h2 = mix(h1, top, .55); pr.push([e, h2, t], [e * .8, h2, m], [e * .8, top, t]); }
    else if (f.i === 1) for (let i = 1; i <= 6; i++) pr.push([1 - (.22 + q * .2) * (i / 6) ** 1.8, gy + H * i / 6, i < 6 ? m : t]);
    else if (f.i === 2) { const h2 = top - Math.min(9, H * .1); pr.push([1, h2, t], [.88, h2, m], [.88, top - 1.6, wall(C.map(v => v * .75), 6)], [.93, top, t]); }
    else { const h2 = gy + Math.min(18, H * .22); pr.push([1, h2, t], [.8, h2, m], [.8, top, t]); }
    loft(mb, [...r], F, hip * .6, pr, O); if (f.i === 4) spin(mb, F, F.x, F.z, Math.min(2.2, W * .16), [[1, top, cap([150, 156, 162])], [.6, top + H * .06, cap([150, 156, 162])], [0, top + H * .2, cap([150, 156, 162])]], gy, 6); return true;
  }
  if (f.f === 'roof') {
    const rs = f.rs, cr = tc || (f.st === 8 ? C : RC), m = wall(C, f.st || wst), md = cap(cr); let rh = f.rh; if (!rh) rh = /dome|onion|cone|conical|tent/.test(rs) ? Math.min(H * .75, W * (/onion|cone|conical|tent/.test(rs) ? 1.6 : 1)) : Math.min(H * .45, W * (/pyram/.test(rs) ? .8 : .6)); rh = clamp(rh, .5, H); const wt = top - rh, y = b.mh ? base : y0, pre = wt > y + .2 ? [[1, y, m]] : [];
    if (f.hut && L < 9) { const Q = ngon(F.x, F.z, Math.min(L, W * 1.25) * .98, 10), t = tile(cr), yurt = f.hut === 2; loft(mb, Q, { ...F, L: W, W }, 0, [[1, y, m], ...(yurt ? [[1, wt, t], [.6, wt + rh * .66, t], [.16, top, md]] : [[1, wt, cap([92, 70, 48])], [1.24, wt - .3, t], [.5, wt + rh * .56, t], [0, top, t]])], O); return true; } // 丸い小屋と天幕
    if (/dome|onion|round$|cone|conical|tent|pyram/.test(rs)) { const pr = /dome/.test(rs) || (rs === 'round' && W / L > .75) ? dome(wt, rh, md) : /onion/.test(rs) ? dome(wt, rh, md, .16, 9) : rs === 'round' ? null : [[1, wt, /pyram|tent/.test(rs) ? tile(cr) : md], [0, top, md]]; if (pr) { loft(mb, [...r], F, 0, [...pre, ...pr], { gy, smooth: r.length >= 16 && !/pyram/.test(rs) }); return true; } const p2 = dome(wt, rh, md).map(e => [e[0], e[1], md]); loft(mb, P, F, L, [...pre, ...p2], O); return true; }
    if (/skillion|lean_to/.test(rs)) return false; const ov = f.ov || 0, dp = ov * rh / W, gab = /gabled|saltbox|gambrel/.test(rs), hr = gab ? L : /half/.test(rs) ? L - W * .4 : hip; if (gab && !box) return false;
    if (/mansard/.test(rs)) { if (pre.length) loft(mb, P, F, hr, [...pre, [1, wt, { none: 1 }]], O); band(mb, P, inset(P, Math.min(1.1, W * .32)), wt, top, { ...tile(cr), sd: rh > 1.9 ? 253 : 254 }, md); return true; } // 急な斜面（屋根窓は模様で描く）と平らな上面
    if (!gab && !box && bent(P, F, hr)) { if (pre.length) loft(mb, P, F, hr, [...pre, [1, wt, cap([96, 72, 52])]], O); loft(mb, rect(F, 0, 0, L, W), F, hr, [[1 + ov / W, wt - dp, tile(cr)], [0, top, tile(cr)]], O); return true; } // 凹んだ輪郭は、屋根だけ長方形でかぶせる
    const steep = /mansard|gambrel/.test(rs) ? [[.78, wt + rh * .72, gab ? { ...m, st: 6 } : tile(cr)]] : []; loft(mb, P, F, hr, [...pre, ...(ov && !gab ? [[1, wt, cap([96, 72, 52])], [1 + ov / W, wt - dp, tile(cr)]] : [[1, wt, gab ? { ...m, st: 6 } : tile(cr)]]), ...steep, [0, top, tile(cr)]], O); if (gab) slab(mb, F, f.step ? L - .3 : L + .2 + ov * .6, W + .3 + ov, wt - .1 - dp, top + .1, tile(cr), steep.length ? [.78, wt + rh * .72 + .1] : 0);
    if (f.step) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = W * (1 - i / 4) + .1, a = wt + rh * i / 4 - .2, u = s * (L - .2), [x, z] = at(F, u, 0); loft(mb, rect(F, u, 0, .22, w), { ...F, x, z, L: .22, W: w }, 0, [[1, a, { ...m, st: 6 }], [1, a + rh / 4 + .5, cap([214, 206, 190])]], O); } return true; // 段つきの破風
  }
  return false;
}
const bent = (P, F, r) => { const n = P.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, dx = P[j] - P[i], dz = P[j + 1] - P[i + 1], l = Math.hypot(dx, dz), x = (P[i] + P[j]) / 2, z = (P[i + 1] + P[j + 1]) / 2; if (l < .3) continue; const u = clamp((x - F.x) * F.cs + (z - F.z) * F.sn, -r, r), [a, b] = at(F, u, 0); if (((a - x) * dz - (b - z) * dx) / l > .02) return true; } return false; }; // 棟へ寄せると裏返る辺があるか
function inset(P, d) { // 内側へ縮める。狭い所で辺が裏返るなら縮め幅を減らす
  const n = P.length; for (let k = 0; k < 4; k++, d *= .5) { const Q = grow(P, -d); let ok = true; for (let i = 0; i < n && ok; i += 2) { const j = (i + 2) % n, x = P[j] - P[i], z = P[j + 1] - P[i + 1], a = Q[j] - Q[i], b = Q[j + 1] - Q[i + 1], l = Math.hypot(x, z); if (l > .05 && (a * x + b * z < l * .02 || ((P[i] - Q[i]) * z - (P[i + 1] - Q[i + 1]) * x) / l < d * .3)) ok = false; } if (ok) return Q; }
  return P.slice();
}
function band(mb, P, Q, y0, y1, m, c) { // 輪郭 P から内側の Q へ立ち上がる斜面と、平らな上面
  const n = P.length, sd = mb.seed; mb.kind = 1; mb.style = m.st; mb.seed = m.sd; mb.color(...m.c); let u = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, dx = P[j] - P[i], dz = P[j + 1] - P[i + 1], l = Math.hypot(dx, dz); if (l < .05) continue; const w = Math.max(.1, ((P[i] - Q[i]) * dz - (P[i + 1] - Q[i + 1]) * dx) / l), h = Math.hypot(w, y1 - y0), k = (y1 - y0) / h, a = [dz / l * k, w / h, -dx / l * k]; const p = mb.v(P[i], y0, P[i + 1], ...a, u, 0), q = mb.v(Q[i], y1, Q[i + 1], ...a, u, h), r = mb.v(Q[j], y1, Q[j + 1], ...a, u + l, h), s = mb.v(P[j], y0, P[j + 1], ...a, u + l, 0); mb.tri(p, q, r); mb.tri(p, r, s); u += l; }
  mb.color(...c.c); mb.seed = 0; const T = earcut(Q), b = mb.nv; for (let i = 0; i < n; i += 2) mb.v(Q[i], y1, Q[i + 1], 0, 1, 0, Q[i], Q[i + 1]); for (let i = 0; i < T.length; i += 3) { const [a, e, d] = [T[i], T[i + 1], T[i + 2]], w = (Q[e * 2 + 1] - Q[a * 2 + 1]) * (Q[d * 2] - Q[a * 2]) - (Q[e * 2] - Q[a * 2]) * (Q[d * 2 + 1] - Q[a * 2 + 1]); w > 0 ? mb.tri(b + a, b + e, b + d) : mb.tri(b + a, b + d, b + e); } mb.seed = sd;
}
function slab(mb, F, L, W, y0, y1, m, mid) { // 切妻の屋根板
  mb.kind = 1; mb.style = m.st; mb.color(...m.c); const s = mb.seed; mb.seed = 254; const S = mid ? [[1, y0], mid, [0, y1]] : [[1, y0], [0, y1]];
  for (const e of [-1, 1]) for (let i = 0; i + 1 < S.length; i++) { const [a, ya] = S[i], [b, yb] = S[i + 1], dr = W * (a - b), dy = yb - ya, l = Math.hypot(dr, dy), nx = -F.sn * e * dy / l, nz = F.cs * e * dy / l, ny = dr / l, p = [at(F, -L * e, e * W * a), at(F, -L * e, e * W * b), at(F, L * e, e * W * b), at(F, L * e, e * W * a)], y = [ya, yb, yb, ya], uv = [[0, 0], [0, l], [L * 2, l], [L * 2, 0]], v = p.map((q, k) => mb.v(q[0], y[k], q[1], nx, ny, nz, ...uv[k])); mb.tri(v[0], v[2], v[1]); mb.tri(v[0], v[3], v[2]); }
  mb.seed = s;
}
function ramp(mb, Q, flip, y0, y1, c) { // 段状ピラミッドの正面階段
  mb.kind = 1; mb.style = 8; mb.color(...c.map(v => Math.min(245, v * 1.08))); const s = mb.seed; mb.seed = 254; const o = flip ? [Q[3], Q[2], Q[1], Q[0]] : Q, dx = o[2][0] - o[1][0], dz = o[2][1] - o[1][1], l = Math.hypot(dx, dz), dy = y1 - y0, h = Math.hypot(l, dy), n = [-dx / l * dy / h, l / h, -dz / l * dy / h], Y = [y0, y0, y1, y1], v = o.map((q, i) => mb.v(q[0], Y[i] + .35, q[1], ...n, i === 1 || i === 2 ? 1 : 0, i > 1 ? h : 0));
  const a = o[0], b = o[1], d = o[2], w = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]); if (w > 0) { mb.tri(v[0], v[1], v[2]); mb.tri(v[0], v[2], v[3]); } else { mb.tri(v[0], v[2], v[1]); mb.tri(v[0], v[3], v[2]); } mb.seed = s;
}

/* ---------- 地図の追加属性（Overture Maps の建物タイル）。届かなくても遊べる ---------- */
const BKT = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/', CACHE = 'wb-forms-2'; let arc = null; const leaves = new Map();
const range = async (u, o, l) => { const r = await fetch(u, { headers: { Range: `bytes=${o}-${o + l - 1}` } }); if (r.status !== 206) throw new Error('range ' + r.status); return new Uint8Array(await r.arrayBuffer()); };
const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
function dir(b) { // PMTiles のタイル索引
  let p = 0; const vi = () => { let r = 0, s = 1, x; do { x = b[p++]; r += (x & 127) * s; s *= 128; } while (x & 128); return r; }, n = vi(), e = []; let id = 0;
  for (let i = 0; i < n; i++) e.push({ id: id += vi() }); for (const x of e) x.run = vi(); for (const x of e) x.len = vi(); for (let i = 0; i < n; i++) { const v = vi(); e[i].off = v === 0 && i ? e[i - 1].off + e[i - 1].len : v - 1; } return e;
}
async function open() { // 古い版は消えるので、いま置かれている中で一番新しい版を使う
  const t = await (await fetch(BKT + '?list-type=2&prefix=tiles/&delimiter=/')).text(), v = [...t.matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)].map(m => m[1]).sort().pop(); if (!v) throw new Error('no release');
  const url = `${BKT}tiles/${v}/buildings.pmtiles`, h = await range(url, 0, 16384), d = new DataView(h.buffer), u = q => Number(d.getBigUint64(q, true)); if (h[7] !== 3 || h[97] !== 2 || h[101] < 14) throw new Error('pmtiles'); return { url, root: dir(await gunzip(h.subarray(u(8), u(8) + u(16)))), leaf: u(40), data: u(56) };
}
function tileId(z, x, y) { let a = (4 ** z - 1) / 3; for (let s = 2 ** z / 2; s >= 1; s /= 2) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; a += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } else { x &= s - 1; y &= s - 1; } [x, y] = [y, x]; } } return a; }
export async function tags(x, y, decode) { // z14 タイル 1 枚ぶんの、形の手がかりになる建物だけを返す
  const key = `https://wb.invalid/${x}/${y}`, C = globalThis.caches && await caches.open(CACHE).catch(() => null), hit = C && await C.match(key).catch(() => null); if (hit) return hit.json();
  const A = await (arc ||= open().catch(e => { arc = null; throw e; })), id = tileId(14, x, y); let D = A.root, t = null;
  for (let k = 0; k < 4; k++) { let a = 0, b = D.length - 1, e = null; while (a <= b) { const m = (a + b) >> 1; if (D[m].id <= id) { e = D[m]; a = m + 1; } else b = m - 1; } if (!e) break; if (e.run) { if (id < e.id + e.run) t = e; break; } let l = leaves.get(e.off); if (!l) { l = dir(await gunzip(await range(A.url, A.leaf + e.off, e.len))); leaves.set(e.off, l); if (leaves.size > 12) leaves.delete(leaves.keys().next().value); } D = l; }
  const o = []; if (t && t.len < 5e6) {
    const V = decode(await gunzip(await range(A.url, A.data + t.off, t.len))), num = v => parseFloat(v) || 0;
    for (const l of ['building', 'building_part']) for (const f of V[l] || []) {
      const q = f.p, rs = q.roof_shape && q.roof_shape !== 'flat' ? q.roof_shape : undefined, c = q.class, holy = q.subtype === 'religious', n = q['@name'] || ''; if (f.type !== 3 || !(rs || holy || /silo|storage_tank|stadium|castle|palace|monastery|digester|glasshouse|greenhouse/.test(c) || PYR.test(n) || PAGODA.test(n) || STUPA.test(n))) continue;
      const r = f.g[0]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
      o.push({ x: (x0 + x1) / 8192, y: (y0 + y1) / 8192, part: l === 'building' ? 0 : 1, b: c || (holy ? 'religious' : undefined), rs, rh: num(q.roof_height), h: num(q.height), mh: num(q.min_height), rc: q.roof_color, n: n || undefined });
    }
  }
  C?.put(key, new Response(JSON.stringify(o))).catch(() => { }); return o;
}

/* ---------- 屋根まわりの小さな部品（1 棟あたり数十頂点まで） ---------- */
export function grow(r, d) { // 輪郭を外へ d だけ広げる
  const n = r.length, o = new Float32Array(n), N = i => { const j = (i + 2) % n, x = r[j] - r[i], z = r[j + 1] - r[i + 1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; }; for (let i = 0; i < n; i += 2) { const a = N((i + n - 2) % n), b = N(i), k = d / Math.max(.35, 1 + a[0] * b[0] + a[1] * b[1]); o[i] = r[i] + (a[0] + b[0]) * k; o[i + 1] = r[i + 1] + (a[1] + b[1]) * k; } return o;
}
const spike = (mb, x, z, w, y, h, cs, sn) => { const p = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, b]) => [x + a * cs - b * sn, z + a * sn + b * cs]); for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) & 3], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l; mb.tri(mb.v(a[0], y, a[1], nx * .9, .4, nz * .9, 0, 0), mb.v(x, y + h, z, nx * .9, .4, nz * .9, 0, h), mb.v(b[0], y, b[1], nx * .9, .4, nz * .9, l, 0)); } };
export function parts(mb, F, R, x, h, yw, yt, C, RC, ac, ar, man) { // x: 部品の文字、yw: 壁の上端、yt: 棟
  const { L, W, cs, sn } = F, has = c => x.includes(c), I = (u, v, s) => [[-s, -s], [s, -s], [s, s], [-s, s]].every(([a, b]) => inPoly(R, ...at(F, u + a, v + b))), box = (u, v, a, b, y0, y1, c) => { const [X, Z] = at(F, u, v); mb.color(...c); mb.box(X, Z, a, b, y0, y1, cs, sn); }, sd = mb.seed, flat = yt <= yw + .1, e = h(51) < .5 ? -1 : 1, g = h(52) < .5 ? -1 : 1; mb.style = 6; mb.kind = 1; mb.seed = 0;
  const lerpY = v => man ? yt : yw + (yt - yw) * (1 - Math.min(1, Math.abs(v) / W)), dim = (c, k) => c.map(v => Math.min(245, v * k));
  if (has('c') && !flat && h(53) < .8 && W > 1.6) { const c = h(54) < .6 ? [142, 82, 64] : dim(C, .9), u = e * (L - .75), v = g * W * .22; if (I(u, v, .3)) box(u, v, .32, .42, lerpY(v) - .4, yt + .7, c); if (L > 6 && h(55) < .5 && I(-u, v, .3)) box(-u, v, .32, .42, lerpY(v) - .4, yt + .7, c); }
  if (has('d') && !man && !flat && W > 2.6 && yt - yw > 1.8) for (let i = 0, n = L > 7 ? 2 : 1; i < n; i++) { const u = n > 1 ? (i ? .45 : -.45) * L : 0, v = g * W * .72, y = lerpY(v); if (!I(u, v * .9, .5)) continue; box(u, v - g * W * .16, .72, W * .2, y - .3, y + 1.35, dim(C, .96)); const q = v + g * (W * .04 + .02), a = at(F, u - .46, q), b = at(F, u + .46, q), m = g < 0 ? [a, b] : [b, a]; mb.kind = 1; mb.color(34, 42, 50); mb.wall(...m[0], ...m[1], y + .2, y + .2, y + 1.15, y + 1.15, 0, 1, y); }
  if (!flat) { if (has('s') && h(56) < .5 && W > 2.4) box(L * .3 * e, 0, .75, .4, yt - .15, yt + .5, [214, 216, 214]); if (has('t') && h(57) < .3) box(L * .3 * e, 0, .5, .5, yt - .3, yt + 1, [38, 40, 44]); if (has('b') && h(58) < .3) spin(mb, F, F.x, F.z, Math.min(W * .4, 2), [[1, yt - .6, { k: 1, c: RC, sd: 0 }], [.7, yt + .7, { k: 1, c: RC, sd: 0 }], [0, yt + 1.4, { k: 1, c: RC, sd: 0 }]], yt, 7); mb.seed = sd; return; }
  const r = R[0], y = yw, S = Math.min(W, L);
  if (has('k') && r.length <= 14) for (let i = 0; i < r.length; i += 2) { const dx = F.x - r[i], dz = F.z - r[i + 1], l = Math.hypot(dx, dz) || 1; mb.color(...dim(C, 1.04)); spike(mb, r[i] + dx / l * .5, r[i + 1] + dz / l * .5, .42, y, 1.15, cs, sn); }
  if (has('w') && h(59) < .55 && S > 2.8) { const u = e * L * .5, v = g * W * .3; if (I(u, v, 1.2)) { box(u, v, 1.1, 1.1, y, y + 3.6 + h(60) * 2, dim(C, 1.02)); } }
  if (has('b') && h(61) < .42 && S > 2.2) { const d = { k: 1, c: h(62) < .5 ? dim(C, 1.08) : RC, sd: 0 }, q = Math.min(S * .62, 3.4), [X, Z] = at(F, L > W * 1.7 ? e * L * .4 : 0, 0); if (I(L > W * 1.7 ? e * L * .4 : 0, 0, q * .7)) spin(mb, F, X, Z, q, [[1, y, d], [.86, y + q * .5, d], [.5, y + q * .87, d], [0, y + q, d]], y, 9); }
  if (has('r') && h(63) < .6) { mb.color(150, 146, 138); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = a * (L - .35), v = b * (W - .35); if (h(64 + a + b * 2) < .8 && I(u, v, .2)) { const [X, Z] = at(F, u, v); spike(mb, X, Z, .17, y, 1.5 + h(66) * 1.6, cs, sn); } } }
  if (has('s') && h(67) < .6 && S > 1.8) { const u = -e * L * .35, v = g * W * .25; if (I(u, v, .9)) { box(u, v, .85, .32, y + .7, y + 1.3, [222, 224, 222]); const p = [[-.85, .3, .9], [.85, .3, .9], [.85, 1.7, .1], [-.85, 1.7, .1]].map(([a, b, q]) => { const [X, Z] = at(F, u + a, v - g * b); return mb.v(X, y + q, Z, 0, .87, 0, a, b); }); mb.color(30, 44, 74); for (const i of p) { mb.col[i * 4] = 30; mb.col[i * 4 + 1] = 44; mb.col[i * 4 + 2] = 74; } mb.tri(p[0], g > 0 ? p[1] : p[2], g > 0 ? p[2] : p[1]); mb.tri(p[0], g > 0 ? p[2] : p[3], g > 0 ? p[3] : p[2]); } }
  if (has('t') && h(68) < .7 && S > 1.6) { const u = e * L * .45, v = -g * W * .3; if (I(u, v, .7)) box(u, v, .62, .62, y + .1, y + 1.7, h(69) < .6 ? [36, 38, 42] : h(69) < .8 ? [60, 104, 150] : [196, 198, 196]); }
  if (has('v') && S > 2.6) { const u = e * L * .32, v = g * W * .18, q = Math.min(S * .34, 3.2); if (I(u, v, q)) box(u, v, q, q * .8, y, y + 2.7, dim(C, .98)); }
  if (has('l') && S > 2.4) for (const k of [-1, 1]) { const u = k * L * .42, v = -g * W * .45, q = Math.min(S * .24, 2.2); if (h(70 + k) < .75 && I(u, v, q)) box(u, v, q * 1.3, q * .6, y, y + .9 + h(72 + k) * .9, h(74 + k) < .5 ? [70, 104, 52] : [92, 124, 60]); }
  if (ar > 420 && x.length < 2) { const u = -e * L * .3, v = -g * W * .2; if (I(u, v, 1.2)) box(u, v, 1.4, 1, y, y + 1.8, [176, 178, 178]); } mb.seed = sd;
}

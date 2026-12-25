// 世界の名所。実物の大きさで本当の場所に建ち、かたまりごとに欠け、傾き、支えを失うと崩れ落ちる。形の本体は近づいてから読む
import * as THREE from '../vendor/three.module.min.js';
import { SITES } from './sites.js';
const V3 = THREE.Vector3, hyp = Math.hypot, sleep = t => new Promise(f => setTimeout(f, t)), down = new V3(0, -1, 0), o1 = new V3(), d1 = new V3();
const offs = (s, d) => { const a = s.sp * Math.PI / 180, k = 111320; return [s.lat + Math.cos(a) * d / k, s.lon + Math.sin(a) * d / k / Math.cos(s.lat * Math.PI / 180)]; };
export class Monuments {
  static spots = { '名所': SITES.map(s => [s.name, ...offs(s, s.sd || Math.max(45, s.r * 1.25, Math.min(420, s.h * 1.5))).map(v => +v.toFixed(5)), (180 - s.sp + 360) % 360]) };
  static notes = SITES.map(s => [s.name, s.lat, s.lon, s.note]);
  constructor(ctx) {
    this.c = ctx; this.L = []; this.t = 0; this.tok = 0; this.near = []; this.kt = 0; this.bud = this.puffs = 0; this.pp = new V3(1e9, 0, 0); const { w, P } = ctx, dk = w.deck, cam = w.cam.bind(w), hf = P.hitFall;
    w.deck = (x, y, z) => { let h = dk ? dk.call(w, x, y, z) : -1e9; if (this.L.length) h = Math.max(h, this.deck(x, y, z)); return h; };
    w.cam = (o, d, m, s) => { const h = cam(o, d, m, s); if (!this.L.length) return h; const k = this.hit(o, d, h ? h.t : m, true); return k ? { t: k.t } : h; };
    P.hitFall = (o, d, m) => { const h = hf?.(o, d, m) || null; if (!this.L.length) return h; const k = this.hit(o, d, h ? h.t : m); return k ? { t: k.t } : h; };
    const sl = ctx.D.slice; ctx.D.slice = (o, d0, dd, len) => { sl.call(ctx.D, o, d0, dd, len); if (this.L.length) this.laser(o, dd, len); };
  }
  reset() { this.tok++; for (const m of this.L) m.end(); this.L.length = 0; this.near = null; this.kt = 0; this.busy = 0; this.pp.x = 1e9; }
  hit(o, d, T, all) { let b = null; for (const m of this.L) { const h = m.ray(o, d, b ? b.t : T, all); if (h) b = h; } return b; }
  deck(x, y, z) { let h = -1e9; o1.set(x, y + .82, z); for (const m of this.L) if (m.m.visible && hyp(x - m.x, z - m.z) < m.o.r + 6 && y < m.base + m.H + 3) { const k = m.ray(o1, down, 90, true); if (k) h = Math.max(h, y + .82 - k.t); } return h; }
  ray(o, d, T) { const h = this.L.length ? this.hit(o, d, T) : null; return h ? { t: h.t, extra: 1, name: h.m.o.name } : null; }
  blast(p, r, o) { if (!this.L.length || r < .6) return; if (this.own) return; for (const m of this.L) if (m.m.visible && hyp(p.x - m.x, p.z - m.z) < m.o.r * 1.1 + r + (m.bodies.length ? 200 : 0)) m.blast(p, r, o); }
  laser(o, d, len) { const h = this.hit(o, d, len); if (!h || !(this.t > (this.lt || 0))) return; this.lt = this.t + .05; h.m.blast(o.clone().addScaledVector(d, h.t), 3.4, { kick: .3 }); }
  land(m, p, r, b) { // 落ちた所の街を巻き込む
    if ((m.lb || 0) > this.t) return; m.lb = this.t + .13; const { D } = this.c, q = p.clone(), out = hyp(p.x - m.x, p.z - m.z) > m.o.r * .5; this.c.shake(Math.min(.35, .08 + r * .02) * 90 / (90 + (m.d || 0))); if (!out) return; this.own = 1; try { D.blast(q, Math.min(24, 4 + r * 1.7), { kick: .7, dig: .15 }); } finally { this.own = 0; }
  }
  async open(s) { this.busy++; s.wait = 1; const tk = this.tok; try { const { parse, Monument } = await import('./monuments/core.js'), F = await parse(new URL(`./monuments/${s.id}.bin`, import.meta.url)); if (tk === this.tok) { await sleep(0); if (tk === this.tok) this.L.push(new Monument(this, s, F)); } } catch (e) { console.warn('monument', s.id, e.message); s.ng = performance.now() + 2e4; } s.wait = 0; if (tk === this.tok) this.busy--; }
  tick(p) { // 1 秒に 1 回：近い順に読み込み、遠いものは捨てる
    const w = this.c.w; if (!this.near) this.near = SITES.map(s => { const [x, z] = w.xz(s.lat, s.lon); return { s, x, z, d: 0 }; }); let c = this.cand ||= []; c.length = 0;
    for (const q of this.near) { q.d = hyp(q.x - p.x, q.z - p.z); const s = q.s, rg = s.far ||= Math.max(1300, Math.min(4800, Math.max(s.h, s.r) * 17)); if (q.d < rg) { q.k = q.d / Math.max(s.h, s.r); c.push(q); } } if (!c.length && !this.L.length) return; c.sort((a, b) => a.k - b.k); if (c.length > 5) c.length = 5;
    this.L = this.L.filter(m => { const q = this.near.find(q => q.s === m.o); m.d = q.d; if (q.d < Math.min(6000, m.o.far * 1.25) && (c.includes(q) || c.length < 5)) return true; m.end(); return false; });
    for (const q of c) if (!this.busy && !q.s.wait && !(q.s.ng > performance.now()) && !this.L.some(m => m.o === q.s)) this.open(q.s);
    let tri = 0; this.L.sort((a, b) => a.d / a.R - b.d / b.R); this.L.forEach((m, i) => { m.m.visible = i < 5; if (m.wm) m.wm.visible = m.m.visible && m.d < 1500 + m.R; m.lod(tri > 21000 && m.d > m.R * 1.3 ? 9e9 : Math.max(0, m.d - m.R)); if (!m.far) tri += m.h.t; m.m.castShadow = i < 2 && m.d < m.R + 500; if (!m.touched) m.seat(); let g = -1e9; for (let k = 0; k < 8; k++) g = Math.max(g, w.heightAt(m.x + Math.sin(k * .785) * m.H * .8, m.z + Math.cos(k * .785) * m.H * .8)); m.top0 = Math.max(g, m.base) + 25; });
  }
  step(dt, P) {
    this.t += dt; if ((this.kt -= dt) <= 0) { this.kt = 1; this.tick(P); } if (!this.L.length) return; this.bud = 34; this.puffs = 5; for (const m of this.L) if (m.touched) m.step(dt); this.wall(P);
  }
  wall(p) { // 立っている壁にはめり込まない
    const o = this.pp, X = p.x - o.x, Z = p.z - o.z, l = hyp(X, Z), y = p.y; if (l > .002 && l < 2.5) for (const h of [.95, 1.6]) { o1.set(o.x, y + h, o.z); d1.set(X / l, 0, Z / l); const k = this.hit(o1, d1, l + .5, true); if (!k) continue; const m = k.m; let a = k.x * m.cs - k.z * m.sn, b = k.x * m.sn + k.z * m.cs; const e = hyp(a, b); if (e < 1e-6 || Math.abs(k.y) > e * 2) continue; a /= e; b /= e; if (a * d1.x + b * d1.z > 0) { a = -a; b = -b; } const into = -(a * d1.x + b * d1.z), dep = l - (k.t - .45 / Math.max(.3, into)); if (dep <= 0) continue; const s = Math.min(dep * into, l * into + .2), v = this.c.P.v, vn = v.x * a + v.z * b; p.x += a * s; p.z += b * s; if (vn < 0) { v.x -= vn * a; v.z -= vn * b; } }
    o.copy(p);
  }
}

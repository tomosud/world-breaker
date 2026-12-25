// 街の外の楽しみ：土地に合った巨大生物と、ぽつんとある施設。重い部分は、近くに来て初めて読み込む
import * as THREE from '../vendor/three.module.min.js';
import { climate } from './culture.js';
import { hash } from './meshbuf.js';
const V3 = THREE.Vector3, R = Math.random, { sin, cos, hypot, atan2, max, min, abs } = Math;
const SPOT = [['サハラ砂漠（サンドワーム）', 31.1300, -4.0100, 0, 'worm'], ['ゴビ砂漠（サンドワーム）', 43.7600, 102.2500, 0, 'worm'], ['アマゾン（ティラノサウルス）', -3.9500, -62.8000, 0, 'rex'], ['コンゴの森（ブラキオサウルス）', .7000, 16.9000, 0, 'neck'], ['ヒマラヤ（イエティ）', 27.9300, 86.7200, 0, 'yeti'], ['アイスランドの氷原（イエティ）', 64.4500, -17.2000, 0, 'yeti'], ['沖縄の海（クラーケン）', 26.2300, 127.4000, 0, 'kraken'], ['ノルウェー沖（クラーケン）', 67.8000, 12.8000, 0, 'kraken'], ['モンゴル草原（マンモス）', 47.5000, 106.3000, 0, 'mammoth'], ['セレンゲティ（巨大ゾウ）', -2.4500, 34.9000, 0, 'mammoth'], ['パタゴニア（マンモス）', -50.3000, -71.6000, 0, 'mammoth'], ['出雲の山（八岐大蛇）', 35.1700, 133.0500, 0, 'orochi']];
const LINE = { worm: '地響きが近づいてくる。爆発の音に引き寄せられる', kraken: '海が盛り上がった。触手は 1 本ずつ倒せる', orochi: '八つの首は 1 本ずつ倒せる。額の赤い光をねらえ', rex: '胸の赤い光が弱点', neck: '胸の赤い光が弱点', mammoth: '額の赤い光が弱点', yeti: '胸の赤い光が弱点。投げる岩は撃ち落とせる' };
const G = 2100, DIRS = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'], dirOf = (dx, dz) => DIRS[Math.round((atan2(dx, -dz) / 6.2832 + 1) * 8) % 8];
export class Titans {
  static spots = { '巨大生物の出る場所': SPOT.map(s => s.slice(0, 4)) };
  static notes = [
    ['サンドワーム', 43.76, 102.25, 'ゴビ砂漠には、砂にひそむ虫「オルゴイコルコイ」の言い伝えがある。'], ['クラーケン', 67.8, 12.8, '北欧の海の怪物。ダイオウイカの姿がもとになったとされる。'], ['八岐大蛇', 35.17, 133.05, '出雲神話の大蛇。スサノオが酒で酔わせて退治し、尾から剣を得た。'], ['イエティ', 27.93, 86.72, 'ヒマラヤの山に住むと、シェルパの人々に語り継がれてきた。'],
    ['マンモス', 71.2, -179.5, '北極海のウランゲリ島では、約4000年前まで生き残っていた。'], ['ティラノサウルス', null, null, '約6600万年前まで北アメリカにいた。全長は約12m。'], ['ブラキオサウルス', null, null, '前足が後ろ足より長く、高い木の葉を食べていた。'],
    ['ポンプジャッキ', null, null, '井戸の中の棒を上下させ、地下の原油をくみ上げる機械。'], ['太陽熱発電所', null, null, '鏡で日光を塔の上に集め、その熱で発電する。'], ['電波望遠鏡', null, null, '目に見えない電波を集めて宇宙を調べる。'], ['灯台', null, null, '光の色と点滅の間隔は、灯台ごとに決まっている。']];
  constructor(ctx) {
    this.c = Object.assign(Object.create(ctx), ctx, { tint: (x, z) => this.tint(x, z), sea: (P, a, b) => this.sea(P, a, b), call: k => this.call(k) }); this.L = []; this.tok = 0; this.next = 60; this.et = 0; this.wild = false; this.grid = new Map(); this.F = null; this.id = 0; this.cb = new Map(); this.o = new V3();
  }
  form(k, s) { // 形はワーカーで作る。使わなくなったら終わらせる
    if (!this.wk) { const w = this.wk = new Worker(new URL('./titans/form.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const c = this.cb.get(data.id); this.cb.delete(data.id); data.err ? c?.[1](new Error(data.err)) : c?.[0](data.r); if (!this.cb.size) { clearTimeout(this.wt); this.wt = setTimeout(() => { if (!this.cb.size) { this.wk?.terminate(); this.wk = null; } }, 15000); } }; w.onerror = e => { console.error('titans', e.message); this.wk = null; w.terminate(); for (const c of this.cb.values()) c[1](new Error('worker')); this.cb.clear(); }; }
    const id = ++this.id; return new Promise((a, b) => { this.cb.set(id, [a, b]); this.wk.postMessage({ id, k, s }); });
  }
  reset(lat, lon) {
    this.tok++; this.clear(); this.F?.reset(); this.grid.clear(); this.wild = false; this.et = 1; this.busy = false; this.said = new Set(); this.want = null; this.next = 40 + R() * 50; if (lat === undefined) return; const s = SPOT.find(q => abs(q[1] - lat) < .003 && abs(q[2] - lon) < .003); if (s) { this.want = s[4]; this.next = 9; } this.home = s?.[4];
  }
  clear() { for (const b of [...this.L].reverse()) b.dispose(); this.L.length = 0; }
  get on() { return this.L.length > 0; }
  /* ---------- 土地を見て、出るものを選ぶ ---------- */
  land(P) {
    const w = this.c.w, h = w.heightAt(P.x, P.z), [lat, lon] = w.ll(P.x, P.z); let wet = 0, sand = 0, green = 0, lo = 1e9, hi = -1e9; for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 60 + i * 22, k = w.kind(P.x + cos(a) * r, P.z + sin(a) * r), y = w.heightAt(P.x + cos(a) * r, P.z + sin(a) * r); k === 1 ? wet++ : k === 3 ? sand++ : k === 2 && green++; lo = min(lo, y); hi = max(hi, y); }
    if (this.home && (this.home !== 'kraken' || this.sea(P, 50, 260))) return this.home; const c = climate(lat, lon); if (wet > 9 && this.sea(P, 50, 260)) return 'kraken'; if (h > this.c.U.uSnow.value - 100 || h > 3600 || abs(lat) > 68) return 'yeti'; if (lat > 30 && lat < 42 && lon > 129.5 && lon < 141.5 && hi - lo > 40) return 'orochi'; if (c.dry > .55 || sand > 12 && c.dry > .35) return 'worm'; if (c.cold > 15 && (green > 6 || abs(lat) < 12) && c.dry < .3) return R() < .6 ? 'rex' : 'neck'; if (c.cold < -14 && hi - lo > 120) return 'yeti'; return 'mammoth';
  }
  sea(P, a, b) { const w = this.c.w; for (let i = 0; i < 26; i++) { const t = R() * 6.283, r = a + (b - a) * (i / 26), x = P.x + cos(t) * r, z = P.z + sin(t) * r; let ok = w.wet(x, z); for (let j = 0; j < 6 && ok; j++) ok = w.wet(x + cos(j * 1.047) * 45, z + sin(j * 1.047) * 45); if (ok) return { x, z }; } return null; } // まわりまで水のある所
  tint(x, z) { // 足元の地面の色
    const w = this.c.w, X = w.ox + x / w.k, Y = w.oy + z / w.k; for (let q = 16; q >= 11; q--) { const n = 2 ** q, a = X * n, b = Y * n, t = w.tiles.get((Math.floor(b) * n + Math.floor(a)) * 32 + q); if (!t?.map?.image) continue; try { const c = this.cx ||= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), m = t.map.image, s = m.width; c.drawImage(m, (a - Math.floor(a)) * (s - 4), (b - Math.floor(b)) * (s - 4), 4, 4, 0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; const o = [0, 1, 2].map(i => (d[i] / 255) ** 2.2 * .95), l = Math.min(.6, (o[0] + o[1] + o[2]) / 3 + .08); return o[1] > o[0] * .97 ? [l * 1.25, l, l * .7] : o; /* 草地の下は土の色 */ } catch { break; } } return [.36, .28, .18];
  }
  async call(k) { // 巨大生物を呼ぶ。1 度に 1 組だけ
    if (this.busy) return false; this.clear(); this.busy = true; const tok = this.tok, P = this.c.P.p, w = this.c.w; k ||= this.land(P); try {
      const [m, B] = await Promise.all([this.form(k), import('./titans/beasts.js')]); if (tok !== this.tok) return false; const f = this.c.P.dir, a0 = atan2(f.x, f.z); let at = null; if (k === 'kraken') { const q = this.sea(P, 100, 150) || this.sea(P, 40, 420); if (!q) { this.next = 40; return false; } at = [q.x, q.z]; }
      else for (let i = 0; i < 14; i++) { const a = a0 + (R() - .5) * (.7 + i * .4), r = (k === 'worm' ? 420 : 380) - i * 8, x = P.x + sin(a) * r, z = P.z + cos(a) * r; at = [x, z]; if (!w.wet(x, z) && !w.near(x, z, 30).length) break; }
      const [lat, lon] = w.ll(P.x, P.z), hot = k === 'mammoth' && climate(lat, lon).cold > 9, o = hot ? { name: '巨大ゾウ', tint: [1.05, 1.3, 1.65] } : {}, b = B.spawn(this.c, m, k, o), yaw = atan2(P.x - at[0], P.z - at[1]); b.gc = this.tint(...at); b.place(at[0], at[1], yaw); this.L.push(b); if (k === 'mammoth') for (const s of [-1, 1]) { const q = B.spawn(this.c, m, k, { ...o, geo: b.geo, kid: 1, scale: .5, hp: .25, name: hot ? '大きな子ゾウ' : '大きな子マンモス' }); q.gc = b.gc; q.place(at[0] + cos(yaw) * s * 60 - sin(yaw) * 30, at[1] - sin(yaw) * s * 60 - cos(yaw) * 30, yaw); this.L.push(q); }
      this.name = b.name; this.c.log(`${b.name}が現れた（${dirOf(at[0] - P.x, at[1] - P.z)}）`, 2, 0); this.c.hint(LINE[k]); b.roar(1, 3); return true;
    } catch (e) { console.error('titans', e); this.next = 60; return false; } finally { if (tok === this.tok) this.busy = false; }
  }
  /* ---------- 施設：緯度経度の格子ごとに 0 か 1 つ。場所から決まるので、戻っても同じ所にある ---------- */
  sites(P) {
    const w = this.c.w, X = w.ox + P.x / w.k, Y = w.oy + P.z / w.k, n = Math.round(w.k / G), gx = Math.floor(X * n), gy = Math.floor(Y * n); let left = 1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = gx + i, b = gy + j, k = a * 1e6 + b; if (this.grid.has(k)) continue; const cx = ((a + .5) / n - w.ox) * w.k, cz = ((b + .5) / n - w.oy) * w.k; if (hypot(cx - P.x, cz - P.z) > 1900 || !left) continue; const r = this.spot(a, b, n); if (r === undefined) continue; left--; this.grid.set(k, r); if (r) this.put(r); }
  }
  spot(a, b, n) { // 建物も道も無く、平らな所を探す。まだ読み込めていなければ undefined
    const w = this.c.w, h = i => hash(a, b, i), cell = w.k / n; if (h(1) > .82) return null; const at = (u, v) => [((a + u) / n - w.ox) * w.k, ((b + v) / n - w.oy) * w.k]; { const [x, z] = at(.5, .5); if (![...w.tiles.values()].some(t => t.z > 13 && t.mesh && x >= t.x0 && z >= t.z0 && x < t.x0 + t.size && z < t.z0 + t.size) || w.pending > 60) return undefined; }
    let sea = 0, shore = null, flat = null; for (let i = 0; i < 9; i++) { const [x, z] = at(.2 + .6 * h(10 + i), .2 + .6 * h(30 + i)); if (hypot(x, z) < 330 || w.near(x, z, 260).length > 1) continue; let wet = 0, lo = 1e9, hi = -1e9, pave = 0, side = 0; for (let q = 0; q < 12; q++) { const r = q < 6 ? 50 : 105, t = q * 1.047 + (q > 5 ? .5 : 0), X = x + cos(t) * r, Z = z + sin(t) * r, y = w.heightAt(X, Z), k = w.kind(X, Z); if (k === 1) { wet++; side += 0; } else if (k === 0) pave++; lo = min(lo, y); hi = max(hi, y); } if (wet === 12 && w.kind(x, z) === 1) { sea = [x, z]; } else if (wet > 2 && wet < 10) shore ||= [x, z]; else if (!wet && hi - lo < 13 && (pave < 3 || pave > 10) && !flat) flat = [x, z]; }
    const [lat, lon] = w.ll(...at(.5, .5)), c = climate(lat, lon), u = h(2), of = L => L[Math.floor(u * L.length)]; if (shore) { let [x, z] = shore, g = [0, 0]; for (let q = 0; q < 16; q++) if (w.wet(x + cos(q * .3927) * 90, z + sin(q * .3927) * 90)) { g[0] += cos(q * .3927); g[1] += sin(q * .3927); } const l = hypot(...g) || 1, k = u < .5 ? 'light' : 'wreck', wt = w.wet(x, z), s = wt ? -1 : 1; for (let q = 0; q < 24 && w.wet(x, z) === wt; q++) { x += g[0] / l * 6 * s; z += g[1] / l * 6 * s; } const e = k === 'light' ? -26 : 12; return { k, x: x + g[0] / l * e, z: z + g[1] / l * e, yaw: atan2(g[0], g[1]), s: h(3) }; }
    if (sea && !flat) { const d = w.base(...sea) - (w.bed(...sea) ?? w.base(...sea)); return u < .55 && d > 4 ? { k: 'rig', x: sea[0], z: sea[1], yaw: h(4) * 6.28, s: h(3) } : u > .8 ? { k: 'wreck', x: sea[0], z: sea[1], yaw: h(4) * 6.28, s: h(3) } : null; } if (!flat) return null;
    const k = c.dry > .5 ? of(['oil', 'solar', 'launch', 'base', 'ruin', 'plane', 'oil', 'scope']) : c.cold < -8 ? of(['base', 'scope', 'wind', 'plane', 'launch']) : c.cold > 15 ? of(['ruin', 'plane', 'launch', 'base', 'ruin', 'wind']) : of(['wind', 'scope', 'base', 'ruin', 'launch', 'wind', 'plane']); return { k, x: flat[0], z: flat[1], yaw: Math.floor(h(4) * 8) * .7854, s: h(3) };
  }
  async put(r) { const tok = this.tok; try { this.S ||= import('./titans/sites.js'); const { Sites } = await this.S; if (tok !== this.tok) return; this.F ||= new Sites(this.c, (k, s) => this.form(k, s)); return this.F.add(r); } catch (e) { console.error('titans', e); } }
  async site(k) { const P = this.c.P.p, f = this.c.P.dir, l = hypot(f.x, f.z) || 1; let x = P.x + f.x / l * 260, z = P.z + f.z / l * 260; if (k === 'rig') { const q = this.sea(P, 200, 500); if (q) ({ x, z } = q); } return this.put({ k, x, z, yaw: atan2(-f.x, -f.z), s: R(), now: 1 }); } // 確認用
  /* ---------- 毎フレーム ---------- */
  step(dt, P, v) {
    if ((this.et -= dt) < 0) { this.et = 1.7; const n = this.c.playing() ? this.c.w.near(P.x, P.z, 330).length : 99; this.wild = n < 26; if (n < 60 && this.c.playing()) this.sites(P); }
    const c = this.c; if (!this.L.length) { if (this.wild && c.playing() && !c.UFO.on && !globalThis.__wb?.DOG?.on && (this.next -= dt) < 0 && !this.busy) { this.next = 30; if (P.y - c.w.heightAt(P.x, P.z) < 700 && v.length() < 220) { const k = this.want; this.want = null; this.call(k); } } }
    else { let gone = false; for (const b of this.L) { if (!b.dead || b.rk.length) b.tick(dt, v); if (b.gone) gone = true; } if (gone && !this.L[0].dead) this.c.log(`${this.name}は去っていった`, 1); if (gone || this.L.every(b => b.dead && !b.rk.length)) { this.clear(); this.next = 110 + R() * 130; } }
    if (this.F) this.F.step(dt, P, v); const bm = c.fx.beam; if (bm.visible && (this.L.length || this.F?.L.length) && c.playing()) { const d = c.P.dir, o = this.o.copy(c.cam.position).addScaledVector(d, c.P.camD + .3), far = bm.children[0].scale.z + 25; let b = null, T = far; for (const q of this.L) { const h = q.ray(o, d, T); if (h) { T = h.t; b = q; } } const s = this.F?.ray(o, d, T); if (s) this.F.laser(s, dt); else b?.laser(o, d, dt); }
  }
  blast(p, r, o) { for (const b of this.L) { b.shotRock(p, r); b.blast(p, r, o); } this.F?.blast(p, r, o); }
  ray(o, d, T) { let h = null; for (const b of this.L) { const q = b.ray(o, d, T); if (q) { T = q.t; h = q; } } return this.F?.ray(o, d, T) || h; }
}

// 国の中の経済差。wealth(緯度,経度) → { v: 0..1 世界での水準, rel: -1..1 自国の平均との差, nat, src }
// 表は wealth.bin.gz（約 99 KB、作成は build_wealth.py）。画面に「貧しい／裕福」とは出さず、街の手入れや物の選び方にだけ使う
let D = null;
const vi = (b, o) => { let r = 0, s = 1, x; do { x = b[o.p++]; r += (x & 127) * s; s *= 128; } while (x & 128); return r; };
export function decode(u8) { // 展開ずみのバイト列 → 表
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), S = []; for (let p = 0; p < u8.length;) { const l = dv.getUint32(p, true); S.push(u8.subarray(p + 4, p + 4 + l)); p += 4 + l; }
  const nat = JSON.parse(new TextDecoder().decode(S[0])), g = new Uint8Array(S[1].length); for (let y = 0, i = 0; y < 360; y++) for (let x = 0, a = 0; x < 720; x++, i++) g[i] = a = (a + S[1][i]) & 255;
  const n = S[4].length, la = new Float32Array(n), lo = new Float32Array(n), a = { p: 0 }, b = { p: 0 }, B = new Map(); let band = 0, x = 0;
  for (let i = 0; i < n; i++) { const d = vi(S[2], a); if (d) { band += d; x = 0; } x += vi(S[3], b); la[i] = (band * 10 + S[4][i]) / 100 - 90; lo[i] = x / 100 - 180; const k = Math.floor(la[i]) * 1000 + Math.floor(lo[i]); let q = B.get(k); q ? q.push(i) : B.set(k, [i]); }
  return D = { nat, g, la, lo, v: S[5], B };
}
export async function load(url) { const r = await fetch(url || new URL('./wealth.bin.gz', import.meta.url)); if (!r.ok) throw new Error(r.status); return decode(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); }
const PT = /^(US|JP)$/;
// cc = その場所の国（'JP' など）。ccAt を渡すと、国境のそばで隣の国の値が混ざらない（culture.js の regionAt(la,lo)?.[0] でよい）
export function wealth(lat, lon, cc, ccAt) {
  if (!D) return null; const { nat, g, la, lo, v, B } = D; let rel = null, src = 'none', near = 0;
  if (!cc || PT.test(cc)) { // 市区町村・郵便番号区域の点：近い 3 点を距離で混ぜる
    const c = Math.cos(lat / 57.29578), T = [[9, 0], [9, 0], [9, 0]]; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const q of B.get((Math.floor(lat) + j) * 1000 + Math.floor(lon) + i) || []) { const d = (la[q] - lat) ** 2 + ((lo[q] - lon) * c) ** 2; if (d < .01) near++; if (d < T[2][0]) { T[2] = [d, v[q]]; if (d < T[1][0]) { T[2] = T[1]; T[1] = [d, v[q]]; if (d < T[0][0]) { T[1] = T[0]; T[0] = [d, v[q]]; } } } }
    if (T[0][0] < .3) { let s = 0, w = 0; for (const [d, q] of T) if (d < 9) { const k = 1 / (d + 1e-5); s += k * (q - 16) / 15; w += k; } rel = s / w; src = 'municipal'; }
  }
  if (rel === null) { // 30 分角の格子：同じ国のマスだけで補間
    const X = (lon + 180) * 2 - .5, Y = (90 - lat) * 2 - .5, x0 = Math.floor(X), y0 = Math.floor(Y); let s = 0, w = 0; for (const R of [0, 2]) { for (let j = -R; j < 2 + R; j++) for (let i = -R; i < 2 + R; i++) { const y = y0 + j, x = (x0 + i + 720) % 720; if (y < 0 || y > 359) continue; const q = g[y * 720 + x]; if (!q || cc && ccAt && ccAt(90 - (y + .5) / 2, (x + .5) / 2 - 180) !== cc) continue; const k = R ? 1 / ((X - x0 - i) ** 2 + (Y - y) ** 2) : Math.max(1e-4, (1 - Math.abs(X - x0 - i)) * (1 - Math.abs(Y - y))); s += k * (q - 16) / 15; w += k; } if (w) break; } if (w) { rel = s / w; src = 'grid30'; }
  }
  const n = nat[cc] === undefined ? .5 : nat[cc] / 100; if (rel === null) rel = 0; return { v: Math.max(0, Math.min(1, n + rel * .3)), rel, nat: n, src };
}
// 近隣の補正（通信なし）。f は読み込みずみタイルから半径 450 m ほどで数えた値：
// n 建物の数, med 建築面積の中央値 m², dens 1ha あたりの棟数, green 緑地の割合, golf, pool プールの数, un 未舗装の割合, foot 歩道だけの道の割合, poi, lux（ホテル・画廊・大使館・銀行・カフェなどの割合）
const cl = (x, a = -1, b = 1) => x < a ? a : x > b ? b : x;
const REF = { JP: [80, 32] }; // [ふつうの家の建築面積, 詰んで見え始める棟数/ha]。日本の住宅地は小さく詰んだ家がふつうなので基準を変える
export function hood(f, cc) {
  const [m0, p0] = REF[cc] || [130, 14];
  const c = f.n / (f.n + 15), size = cl(Math.log((f.med || m0) / m0) / 1.4), pack = cl((f.dens - p0) / 26, 0), town = cl(f.road / 90, 0); // 棟数が少ない所は地図の抜けが多いので信用を下げる
  return { h: cl(c * (.45 * size - .5 * pack * (f.med < 110 ? 1 : .4)) + .35 * cl(f.pool / (2 + f.n * .08), 0) + .25 * cl(f.golf * 4, 0) + .25 * f.green - .35 * f.un * town - .25 * pack * f.foot + .35 * (f.lux - .15) * f.poi / (f.poi + 10)), conf: Math.max(c, f.poi / (f.poi + 30)) };
}
export function refine(w, q, n = 99) { // n 半径内の棟数。鉱山や油田の州は GDP だけ高く出るので、家のまばらな所では高い値を信じすぎない
  const k = (w.src === 'municipal' ? .35 : .7) * q.conf, b = w.src === 'grid30' && w.rel > 0 && n < 40 ? w.rel * .35 : w.rel, rel = cl(b + k * q.h); return { ...w, rel, v: cl(w.nat + rel * .3, 0) }; }

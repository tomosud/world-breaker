// 吸い寄せる力の場。車・人・小物・破片が同じ場に従う（ブラックホール＝渦を巻く円盤、UFO の光＝上へ）
export const PULL = [];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function tug(o, dt) { // 0=影響なし 1=引かれている 2=飲み込まれた
  for (const p of PULL) {
    if (p.k !== 'hole') continue; const x = p.x - o.x, z = p.z - o.z, h = Math.hypot(x, z) || 1; if (h > p.r) continue;
    const y = p.y - x * p.tx - z * p.tz - o.y; if (h < p.eat && Math.abs(y) < p.eat * 1.3) return 2;
    const c = 1 - h / p.r, vr = 12 + 62 * c * c + 14 * c, vt = 24 + 58 * c, vy = clamp(y * 1.3, -46, 46) * (.35 + c), k = 1 - Math.exp(-dt * (.7 + 3.4 * c)), ux = x / h, uz = z / h;
    o.vx += (ux * vr - uz * vt - o.vx) * k; o.vz += (uz * vr + ux * vt - o.vz) * k; o.vy += (vy - o.vy) * k; return 1;
  }
  return 0;
}

// 街の看板・名所・自然現象・巨大生物をまとめる接続口。どれかが失敗しても、ほかは動き続ける
import { Neon } from './neon.js';
import { Monuments } from './monuments.js';
import { Nature } from './nature.js';
import { Titans } from './titans.js';
import { Notes } from './notes.js';
const ALL = [Neon, Monuments, Nature, Titans, Notes];
export const SPOTS = {}; for (const C of ALL) for (const k in C.spots || {}) (SPOTS[k] ||= []).push(...C.spots[k]);
export class Extra {
  constructor(ctx) { this.L = []; for (const C of ALL) this.safe(C.name, () => this.L.push(this[C.name.toLowerCase()] = new C(ctx))); for (const C of ALL) this.notes?.place(C.notes); }
  safe(n, f, d) { try { return f(); } catch (e) { const m = n + e.message; if (!(this.seen ||= new Set()).has(m)) { this.seen.add(m); console.error('extra', n, e); } return d; } }
  reset(lat, lon) { for (const o of this.L) this.safe(o.constructor.name, () => o.reset(lat, lon)); }
  step(dt, P, v, look) { for (const o of this.L) this.safe(o.constructor.name, () => o.step(dt, P, v, look)); }
  blast(p, r, o) { for (const q of this.L) this.safe(q.constructor.name, () => q.blast?.(p, r, o || {})); }
  ray(o, d, T) { let h = null; for (const q of this.L) { const a = q.ray && this.safe(q.constructor.name, () => q.ray(o, d, T), null); if (a && a.t < T) { T = a.t; h = a; } } return h; }
}

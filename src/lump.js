// 壊れて落ち着いた建物を、近所ごとに 1 つの形へつなげて 1 回で描く。また壊されたら、その 1 棟だけ取り出して元の描き方に戻す
import * as THREE from '../vendor/three.module.min.js';
import { buildingMat } from './shaders.js';

const G = 130, REST = 2.5, MAXV = 90000; // 区画の広さ m、落ち着いたとみなす秒数、1 つにつなげる頂点の上限
const low = B => B.left < B.total * .15; // ほとんど崩れて、影が目立たない瓦礫
export class Lumps {
  constructor(w) { this.w = w; this.t = 0; this.L = new Set(); }
  step(dt) {
    const now = performance.now() / 1000;
    if ((this.t -= dt) > 0) return; this.t = .3; const R = new Map(), e = this.w.eye, far = Math.max(320, (e.y - this.w.base(e.x, e.z)) * 1.6), near = (x, z) => Math.hypot(x - e.x, z - e.z) < far; // 影は、瓦礫と遠くの物では省く
    for (const l of this.L) l.mesh.castShadow = !l.low && near(l.x, l.z);
    for (const B of this.w.broken.values()) { if (!B.mesh || B.lump) continue; B.mesh.castShadow = !low(B) && near(B.ox + B.cx, B.oz + B.cz); if ( B.dirty || !B.at || now - B.at < REST || !B.mesh.visible) continue; const k = `${B.ox},${B.oz},${Math.floor(B.cx / G)},${Math.floor(B.cz / G)},${low(B)}`, q = R.get(k); if (q) { q.L.push(B); q.at = Math.min(q.at, B.at); } else R.set(k, { k, L: [B], at: B.at }); }
    let b = null; for (const q of R.values()) if ((q.L.length > 7 || (q.L.length > 1 && now - q.at > 6)) && (!b || q.L.length > b.L.length)) b = q; // 1 回に 1 区画だけ
    if (b) { const S = []; for (const l of this.L) if (l.k === b.k && l.nv < MAXV / 3) S.push(l); if (S.length > 2) for (const l of S) for (const B of [...l.m.keys()]) { this.free(B, false); b.L.push(B); } this.join(b.k, b.L); } // 小さな塊が増えたら、つなげ直す
  }
  join(k, list) {
    const L = []; let nv = 0, ni = 0; for (const B of list) { const g = B.mesh.geometry, v = g.attributes.position.count; if (nv && nv + v > MAXV) { if (!B.mesh.parent) this.w.scene.add(B.mesh); continue; } L.push(B); nv += v; ni += g.index.count; }
    const g = new THREE.BufferGeometry(), I = new Uint32Array(ni), l = { k, nv, m: new Map(), mesh: null, low: low(L[0]), x: L[0].ox + (Math.floor(L[0].cx / G) + .5) * G, z: L[0].oz + (Math.floor(L[0].cz / G) + .5) * G }, A = L[0].mesh.geometry.attributes;
    for (const n in A) { const s = A[n].itemSize, a = new A[n].array.constructor(nv * s); let o = 0; for (const B of L) { const q = B.mesh.geometry.attributes[n]; a.set(q.array.subarray(0, q.count * s), o); o += q.count * s; } g.setAttribute(n, new THREE.BufferAttribute(a, s, A[n].normalized)); }
    let v = 0, o = 0; for (const B of L) { const q = B.mesh.geometry, a = q.index.array, n = q.index.count; for (let i = 0; i < n; i++) I[o + i] = a[i] + v; l.m.set(B, [o, n]); B.lump = l; o += n; v += q.attributes.position.count; B.mesh.removeFromParent(); q.dispose(); }
    g.setIndex(new THREE.BufferAttribute(I, 1)); const m = l.mesh = new THREE.Mesh(g, buildingMat); m.position.set(L[0].ox, 0, L[0].oz); m.receiveShadow = true; m.castShadow = !l.low; m.updateMatrix(); m.matrixAutoUpdate = false; this.w.scene.add(m); this.L.add(l);
  }
  free(B, show = true) { // 塊から 1 棟を抜く。show なら 1 棟だけの描き方に戻す
    const l = B.lump; if (!l) return; B.lump = null; const [a, n] = l.m.get(B), ix = l.mesh.geometry.index; l.m.delete(B); if (show) this.w.scene.add(B.mesh);
    if (!l.m.size) { l.mesh.removeFromParent(); l.mesh.geometry.dispose(); this.L.delete(l); return; } ix.array.fill(0, a, a + n); ix.addUpdateRange(a, n); ix.needsUpdate = true;
  }
}

// 空を行くもの：ときどき通る旅客機と、鳥の群れ。どちらも撃ち落とせる
import * as THREE from '../vendor/three.module.min.js';
import { build, carMat } from './traffic.js';
import { patch } from './shaders.js';
const R = Math.random, J = s => (R() - .5) * s, V3 = THREE.Vector3;
const W = [.9, .91, .92], G = [.03, .04, .055], M = [.5, .52, .55], LIV = [[.62, .05, .06], [.04, .12, .42], [.04, .34, .3], [.75, .38, .04]];
const tube = (r0, r1, l, x, y, z, c, k = 0) => [new THREE.CylinderGeometry(r0, r1, l, 14, 1).rotateX(Math.PI / 2).translate(x, y, z), c, k];
export const wing = (s, y, z, span, c0, c1, sweep, up, c) => { // 後退翼：s は左右
  const a = [0, y, z + c0 / 2], b = [0, y, z - c0 / 2], e = [s * span, y + up, z - sweep + c1 / 2], d = [s * span, y + up, z - sweep - c1 / 2], P = [], q = (...L) => { for (const i of s > 0 ? L : [L[0], L[2], L[1], L[3], L[5], L[4]]) P.push(...i); }, t = p => [p[0], p[1] + .28, p[2]];
  q(t(a), t(e), t(b), t(b), t(e), t(d)); q(a, b, e, b, d, e); q(a, e, t(a), t(a), e, t(e)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return [g, c, 0];
};
const plane = c => build([[0, 6.1, -17.2, .34, 6.6, 4.4, c, 0, .5], [0, 5.2, -14.6, .3, 3.4, 3.4, c, 0, .7], [0, 2.75, 16.5, 2.5, .62, 1.7, G, 3, .3], [2.02, 2.1, 0, .06, .42, 26, G, 3], [-2.02, 2.1, 0, .06, .42, 26, G, 3], [0, 9.5, -18.6, .2, .2, .3, [.9, .05, .05], 7], [0, -.1, 0, .4, .2, .4, [.9, .05, .05], 7]],
  [tube(2.05, 2.05, 30, 0, 1.7, 0, W), tube(.55, 2.05, 4.6, 0, 1.45, 17.3, W), tube(2.05, .5, 8, 0, 2.2, -19, W), wing(1, 1, 1, 18, 6.4, 1.8, 8, 1.7, M), wing(-1, 1, 1, 18, 6.4, 1.8, 8, 1.7, M), wing(1, 3, -18.4, 6.6, 3.4, 1.4, 2.8, .5, M), wing(-1, 3, -18.4, 6.6, 3.4, 1.4, 2.8, .5, M), tube(1.15, .95, 4.4, 6.4, .1, 1.6, c), tube(1.15, .95, 4.4, -6.4, .1, 1.6, c)]);
const birdMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'bird', vHead: 'attribute float aK; attribute vec2 iF;', vPos: 'if(aK>.5){ float a=sin(iF.x)*iF.y*(aK<1.5?.75:1.25); float w=abs(transformed.x); transformed.y+=w*sin(a); transformed.x*=cos(a); }' });
const birdGeo = () => { const P = [], C = [], K = [], t = (a, b, c, k, col) => { for (const [p, q] of [[a, k[0]], [b, k[1]], [c, k[2]]]) { P.push(...p); K.push(q); C.push(...col); } }, D = [1, 1, 1], E = [.35, .35, .38]; t([0, 0, .5], [-.1, .02, -.1], [.1, .02, -.1], [0, 0, 0], D); t([0, 0, .5], [.1, .02, -.1], [0, -.12, 0], [0, 0, 0], D); t([0, 0, .5], [0, -.12, 0], [-.1, .02, -.1], [0, 0, 0], D); t([-.1, .02, -.1], [.1, .02, -.1], [0, 0, -.5], [0, 0, 0], E); for (const s of [-1, 1]) { t([0, .02, .2], [s * .5, .02, .22], [0, .02, -.16], [0, 1, 0], D); t([s * .5, .02, .22], [s * .5, .02, -.1], [0, .02, -.16], [1, 1, 0], D); t([s * .5, .02, .22], [s * 1.1, .02, -.08], [s * .5, .02, -.1], [1, 2, 1], E); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.computeVertexNormals(); return g; };
const NB = 54, FEATHER = [[.92, .92, .9], [.06, .06, .07], [.42, .4, .38]];

export class Sky {
  constructor(w, fx, audio) {
    this.w = w; this.fx = fx; this.audio = audio; this.planes = []; this.flocks = []; this.tp = 14; this.tb = 3; this.mega = this.chunk = this.cost = this.log = () => { }; this.cast = () => null;
    this.geo = LIV.map(plane); const g = birdGeo(); this.iF = new THREE.InstancedBufferAttribute(new Float32Array(NB * 2), 2); g.setAttribute('iF', this.iF); this.im = new THREE.InstancedMesh(g, birdMat, NB); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3), 3); this.im.frustumCulled = false; this.im.count = 0; this.im.visible = false; w.scene.add(this.im);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.a = new V3(); this.s = new V3();
  }
  reset() { for (const p of this.planes) p.m.removeFromParent(); this.planes.length = this.flocks.length = 0; this.tp = 10 + R() * 14; this.tb = 2; }
  addPlane(P) { // 近くを横切る航路を選ぶ
    const a = R() * 6.283, s = R() < .5 ? 1 : -1, off = 120 + R() * 380, dx = Math.sin(a), dz = Math.cos(a), D = 2600, m = new THREE.Mesh(this.geo[R() * LIV.length | 0], carMat), x = P.x - dx * D + dz * off * s, z = P.z - dz * D - dx * off * s; m.castShadow = true; m.rotation.order = 'YXZ'; m.scale.setScalar(1.25); this.w.scene.add(m);
    this.planes.push({ m, p: new V3(x, Math.max(this.w.heightAt(P.x, P.z), this.w.heightAt(x, z)) + 250 + R() * 190, z), v: new V3(dx * 105, 0, dz * 105), yaw: a, st: 0, t: 0, sm: 0, hp: 1, near: 0 });
  }
  addFlock(P) { const a = R() * 6.283, d = 70 + R() * 150, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, n = 8 + (R() * 11 | 0), h = R() * 6.283, c = FEATHER[R() * 3 | 0], y = this.w.heightAt(x, z) + 28 + R() * 45; this.flocks.push({ x, y, z, h, v: 9 + R() * 4, t: 0, B: Array.from({ length: n }, (_, i) => ({ ox: J(1) * 13, oy: J(5), oz: -Math.abs(i - n / 2) * 1.5 + J(5), ph: R() * 6.3, st: 0, x, y, z, vx: 0, vy: 0, vz: 0, r: 0, c, sc: 1.25 + R() * .5 })) }); }
  shoot(o) { if (o.st) return; o.st = 1; o.t = 0; const p = o.p; this.fx.explode(p, 13, 0, p.distanceTo(this.w.eye)); this.audio.boom(16, p.distanceTo(this.w.eye)); this.cost(1.6e10); this.log('旅客機'); o.w = new V3(.25 + R() * .3, J(.5), (R() < .5 ? -1 : 1) * (.9 + R())); for (let i = 0; i < 12; i++) this.chunk(p.x + J(16), p.y + J(4), p.z + J(16), o.v.x * .6 + J(50), J(40), o.v.z * .6 + J(50), 1 + R() * 1.6, i % 3 ? [200, 202, 206] : [70, 74, 82]); }
  drop(b, f) { if (b.st) return; b.st = 1; b.vx = Math.sin(f.h) * f.v * .6 + J(6); b.vz = Math.cos(f.h) * f.v * .6 + J(6); b.vy = 2 + R() * 3; const c = b.c; for (let i = 0; i < 3; i++) this.fx.puff(b.x, b.y, b.z, J(3), J(2), J(3), .25, .5, 1.2 + R(), .35 + c[0] * .5, .35 + c[1] * .5, .35 + c[2] * .5, .7); }
  blast(p, r) { for (const o of this.planes) if (o.p.distanceTo(p) < r + 17) this.shoot(o); for (const f of this.flocks) for (const b of f.B) { const d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z); if (d < r + 1.5) this.drop(b, f); else if (d < r * 5 + 50) f.pn = Math.max(f.pn || 0, 4 + R() * 2); } }
  ray(o, d, max) { // 照準・弾の当たり
    let best = null, t0 = max; const test = (x, y, z, r, k) => { const lx = x - o.x, ly = y - o.y, lz = z - o.z, t = lx * d.x + ly * d.y + lz * d.z; if (t < 0 || t - r > t0) return; if (lx * lx + ly * ly + lz * lz - t * t < r * r) { t0 = Math.max(0, t - r * .5); best = k; } };
    for (const p of this.planes) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); for (let i = -2; i <= 2; i++) { test(p.p.x + s * i * 9, p.p.y + 2, p.p.z + c * i * 9, 5.5, { plane: p }); test(p.p.x + c * i * 9 - s * Math.abs(i) * 4, p.p.y + 2, p.p.z - s * i * 9 - c * Math.abs(i) * 4, 5, { plane: p }); } }
    for (const f of this.flocks) for (const b of f.B) if (!b.st) test(b.x, b.y, b.z, 1.3, { bird: b, f }); return best ? { t: t0, sky: best } : null;
  }
  touch(k) { if (k.plane) this.shoot(k.plane); else this.drop(k.bird, k.f); } // レーザーと体当たり
  step(dt, P, pv, night) {
    const sp = pv.length(), w = this.w; if ((this.tp -= dt) < 0) { this.tp = 38 + R() * 50; if (this.planes.length < 2) this.addPlane(P); } if ((this.tb -= dt) < 0) { this.tb = 9 + R() * 12; if (this.flocks.length < 3 && night < .6) this.addFlock(P); }
    this.planes = this.planes.filter(o => {
      const d = Math.hypot(o.p.x - P.x, o.p.y - P.y, o.p.z - P.z); if (!o.st) { if (d < 800 && !o.near) { o.near = 1; this.audio.jet(d); } if (sp > 30 && d < 13) { this.shoot(o); this.audio.crush(1, 5); } }
      else { o.t += dt; o.v.y -= 17 * dt; o.v.x *= 1 - dt * .08; o.v.z *= 1 - dt * .08; o.m.rotation.x += o.w.x * dt * .8; o.m.rotation.z += o.w.z * dt; o.yaw += o.w.y * dt; if ((o.sm -= dt) < 0) { o.sm = d > 500 ? .09 : .045; const k = d > 500 ? 1.7 : 1; this.fx.puff(o.p.x + J(4), o.p.y + J(4), o.p.z + J(4), o.v.x * .1, 3, o.v.z * .1, 4 * k, 5 * k, 2.6, .09, .085, .08, .8); this.fx.puff(o.p.x + J(5), o.p.y + J(3), o.p.z + J(5), o.v.x * .4, o.v.y * .4, o.v.z * .4, 4 * k, 3, .4, 8, 4, 1.8, .9, 1); } }
      const l = o.v.length(), u = this.a.copy(o.v).divideScalar(l || 1), g = w.heightAt(o.p.x, o.p.z), h = o.p.y < g + 260 || o.st ? this.cast(o.p, u, l * dt + 12) : null; o.p.addScaledVector(o.v, dt); if (h || o.p.y < g + 5) { const c = h ? o.p.clone() : new V3(o.p.x, g + 3, o.p.z); o.m.removeFromParent(); if (!o.st) this.cost(1.6e10); this.mega(c, 44, '旅客機の墜落'); return false; }
      if (!o.st && d > 3400) { o.m.removeFromParent(); return false; } o.m.position.copy(o.p); o.m.rotation.y = o.yaw; return true;
    });
    let n = 0; const M = this.im.instanceMatrix.array, F = this.iF.array, C = this.im.instanceColor.array, { m4, q, e, a, s } = this;
    this.flocks = this.flocks.filter(f => {
      f.t += dt; f.pn = Math.max(0, (f.pn || 0) - dt); const sc = f.pn > 0, dx = f.x - P.x, dz = f.z - P.z, d = Math.hypot(dx, dz); if (d > 420) return false; let turn = Math.sin(f.t * .31 + f.v) * .35; if (d > 210) { const to = Math.atan2(-dx, -dz) - f.h; turn = Math.atan2(Math.sin(to), Math.cos(to)) * .5; } f.h += turn * dt; const v = f.v * (sc ? 1.9 : 1); f.x += Math.sin(f.h) * v * dt; f.z += Math.cos(f.h) * v * dt; const gy = w.heightAt(f.x, f.z) + 30; f.y += ((f.y < gy ? 5 : 0) + (sc ? 7 : 0) + Math.sin(f.t * .5) * .8) * dt; const cs = Math.cos(f.h), sn = Math.sin(f.h), k = 1 - Math.exp(-dt * 2.2), sw = sc ? 3.2 : 1;
      f.B = f.B.filter(b => {
        let rx = 0, rz = 0; if (!b.st) { const ox = b.ox * sw + Math.sin(f.t * .9 + b.ph) * 1.6, oz = b.oz * sw + Math.cos(f.t * .7 + b.ph) * 1.6, X = f.x + ox * cs + oz * sn, Z = f.z - ox * sn + oz * cs, Y = f.y + b.oy * sw + Math.sin(f.t * 1.1 + b.ph) * 1.2; b.x += (X - b.x) * k; b.y += (Y - b.y) * k; b.z += (Z - b.z) * k; b.ph += 0; b.r += dt * (sc ? 17 : 9 + b.sc); rz = -turn * 1.2; if (sp > 25 && Math.hypot(b.x - P.x, b.y - P.y - 1, b.z - P.z) < 2.6) this.drop(b, f); else if (sp > 25 && d < 45) f.pn = 3; }
        else { b.vy -= 13 * dt; b.vx *= 1 - dt * .5; b.vz *= 1 - dt * .5; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.sp = (b.sp || 0) + dt * 7; rx = b.sp; rz = b.sp * .7; if (b.y < w.heightAt(b.x, b.z)) return false; }
        if (n >= NB) return true; e.set(rx, f.h, rz); s.setScalar(b.sc); m4.compose(a.set(b.x, b.y, b.z), q.setFromEuler(e), s).toArray(M, n * 16); F[n * 2] = b.r; F[n * 2 + 1] = b.st ? .3 : 1; C.set(b.c, n * 3); n++; return true;
      }); return f.B.length > 0;
    });
    this.im.count = n; this.im.visible = n > 0; if (n) { this.im.instanceMatrix.needsUpdate = this.iF.needsUpdate = this.im.instanceColor.needsUpdate = true; }
  }
}

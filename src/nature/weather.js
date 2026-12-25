// 竜巻とオーロラ
import * as THREE from '../../vendor/three.module.min.js';
import { U, COMMON } from '../shaders.js';
import { PULL } from '../pull.js';
const V3 = THREE.Vector3, R = Math.random, J = s => (R() - .5) * s;
const auMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, k: { value: 0 } }, vertexShader: 'attribute vec3 aQ; varying vec3 q; void main(){ q=aQ; vec3 p=position; p.xz+=vec2(sin(aQ.x*9.+aQ.z*4.+uTime*.11),cos(aQ.x*7.+aQ.z*2.-uTime*.09))*900.; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.); }'.replace('void main', 'uniform float uTime; void main'),
  fragmentShader: COMMON + 'uniform float k; varying vec3 q; void main(){ float u=q.x*26.+q.z*17., t=uTime*.12, r=vn(vec2(u*2.6+t,t*.7))*.6+vn(vec2(u*9.-t*2.,3.+t))*.4, w=smoothstep(.28,.7,vn(vec2(u*.33-t*.5,q.z*5.+t*.3))), top=.45+.55*r, a=smoothstep(0.,.07,q.y)*pow(max(0.,1.-q.y/top),1.7)*(.25+.95*r)*w*smoothstep(0.,.08,q.x)*smoothstep(1.,.92,q.x)*k; if(a<.012) discard; vec3 c=mix(vec3(.13,.36,.38),vec3(.27,.17,.46),smoothstep(.08,.42,q.y)); gl_FragColor=vec4(c*a*.46,1.); }' });
export class Weather {
  constructor(N) { this.N = N; this.c = N.c; this.w = N.c.w; }
  reset() { this.end(); if (this.au) { this.au.removeFromParent(); this.au.geometry.dispose(); this.au.material.dispose(); this.au = null; } }
  /* オーロラ：遠くの空に垂れる 3 枚の帯 */
  aurora(dt, P, on) {
    if (!this.au) { if (!on) return; const V = [], Q = [], I = [], n = 48, s = this.N.ll[0] < 0 ? 1 : -1; for (let b = 0; b < 3; b++) for (let i = 0; i <= n; i++) { const u = i / n, a = (u - .5) * (2.3 - b * .3) + (b - 1) * .35, d = 9000 + b * 3600 + Math.sin(u * 8 + b * 2) * 1200, x = Math.sin(a) * d, z = Math.cos(a) * d * s, y = 2300 + b * 700; V.push(x, y, z, x, y + 4200, z); Q.push(u, 0, b, u, 1, b); if (i) { const o = (b * (n + 1) + i) * 2; I.push(o - 2, o, o - 1, o - 1, o, o + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); this.au = new THREE.Mesh(g, auMat()); this.au.frustumCulled = false; this.au.renderOrder = 2; this.w.scene.add(this.au); }
    const k = this.au.material.uniforms.k; k.value += ((on ? 1 : 0) - k.value) * Math.min(1, dt * .7); this.au.position.set(P.x, 0, P.z); this.au.visible = k.value > .02;
  }
  /* 竜巻：車や小物を渦に巻き込みながら、近くをうろつく。根元を大きく吹き飛ばすと消える */
  twist(P, x, z) {
    if (this.tw) return false; const w = this.w; if (x === undefined) { const a = R() * 6.283, d = 420 + R() * 260; x = P.x + Math.cos(a) * d; z = P.z + Math.sin(a) * d; } const y = w.heightAt(x, z), f = { k: 'hole', x, y: y + 40, z, r: 95, eat: 4, tx: 0, tz: 0 }; PULL.push(f);
    this.tw = { x, z, a: Math.atan2(P.z - z, P.x - x), t: 0, T: 65 + R() * 35, f, n: 0, s: 0, hp: 1, c: this.N.cols.add({ x, y, z, h: 430, w0: 9, w1: 125, k: 3, c: [.30, .285, .27], a: 0 }), d: this.N.cols.add({ x, y, z, h: 46, w0: 24, w1: 42, k: 0, c: [.40, .33, .25], a: 0, v: 9 }) }; this.c.log('竜巻', 2, 0); this.c.hint?.('竜巻が発生した。根元を大きく爆破すると消える'); return true;
  }
  end() { const t = this.tw; if (!t) return; const i = PULL.indexOf(t.f); if (i >= 0) PULL.splice(i, 1); this.N.cols.del(t.c); this.N.cols.del(t.d); this.tw = null; }
  blast(p, r) { const t = this.tw; if (t && r > 9 && Math.hypot(p.x - t.x, p.z - t.z) < r + 22 && (t.hp -= r / 75) <= 0 && t.T > t.t + 2) { t.T = t.t + 2; this.c.log('竜巻を吹き消した', 2, 0); } }
  ray(o, d, T) { const t = this.tw, l = d.x * d.x + d.z * d.z; if (!t || l < 1e-5) return null; const u = ((t.x - o.x) * d.x + (t.z - o.z) * d.z) / l, y = o.y + d.y * u - t.c.y; if (u < 0 || u > T || y < 0 || y > 420) return null; const r = 9 + 116 * (y / 430) ** 2.2; return (o.x + d.x * u - t.x) ** 2 + (o.z + d.z * u - t.z) ** 2 < r * r ? { t: u, extra: 1, name: '竜巻' } : null; }
  step(dt, P, pv) {
    const t = this.tw; if (!t) return; t.t += dt; const w = this.w, k = Math.min(1, t.t / 3) * Math.min(1, Math.max(0, (t.T - t.t) / 2.5)); if (t.t > t.T) return this.end(); const d = Math.hypot(P.x - t.x, P.z - t.z); if (d > 2600) return this.end();
    const to = Math.atan2(P.z - t.z, P.x - t.x) - t.a; t.a += (Math.atan2(Math.sin(to), Math.cos(to)) * (d > 160 ? .35 : .04) + Math.sin(t.t * .5) * .35) * dt; t.x += Math.cos(t.a) * 15 * dt; t.z += Math.sin(t.a) * 15 * dt; const y = w.heightAt(t.x, t.z); t.c.x = t.d.x = t.f.x = t.x; t.c.z = t.d.z = t.f.z = t.z; t.c.y += (y - 3 - t.c.y) * Math.min(1, dt * 4); t.d.y = y - 2; t.f.y = y + 40; t.f.r = 95 * k; t.c.a = k; t.d.a = k * .8; const L = t.f.r;
    if ((t.n -= dt) < 0) { t.n = .35; const a = R() * 6.283, q = R() * 26, x = t.x + Math.cos(a) * q, z = t.z + Math.sin(a) * q; this.c.D.blast(new V3(x, w.heightAt(x, z) + 3 + R() * 9, z), 9, { kick: -.35, dig: 0, foe: 1, nat: 1 }); this.c.D.wake(t.x, t.z, L * .8, .3); if (w.kind(x, z) > 1) this.c.D.chunk(x, y + 2, z, J(20), 14, J(20), .5 + R(), [120, 98, 72]); const { TR, ST } = this.c; for (const c of TR.cars) if (c.st !== 1 && (c.x - t.x) ** 2 + (c.z - t.z) ** 2 < L * L * .3) { TR.fling(c, t.z - c.z, c.x - t.x, 0, 3); c.vy = 9 + R() * 9; } for (const o of ST.L) if (o.st !== 1 && o.t === null && !o.s.b && (o.x - t.x) ** 2 + (o.z - t.z) ** 2 < L * L * .3) ST.fling(o, t.z - o.z, o.x - t.x, 6, 9 + R() * 6); }
    if ((t.s -= dt) < 0) { t.s = 1.1; if (d < 1200 && this.c.audio.c) { const v = .55 * k / (1 + d / 200); this.c.audio.noise(v, 160, 420, 1.6, 0, 'bandpass'); this.c.audio.noise(v * .8, 120, 60, 1.6); } }
    if (d < 75 && P.y < y + 300 && k > .5) { const q = 1 - d / 75, X = (t.x - P.x) / (d || 1), Z = (t.z - P.z) / (d || 1); pv.x += (X * 30 - Z * 60) * q * dt * 1.6; pv.z += (Z * 30 + X * 60) * q * dt * 1.6; pv.y += 62 * q * dt; if (d < 20 && !(t.h > t.t)) { t.h = t.t + 2.5; this.c.hurt(new V3(-Z * 26, 34, X * 26), .8); this.c.log('竜巻に巻き上げられた', 1, 0); } }
  }
}

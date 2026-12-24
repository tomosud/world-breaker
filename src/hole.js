// ブラックホール：傾いた降着円盤が街を広く巻き込み、最後に潰れて爆発する
import * as THREE from '../vendor/three.module.min.js';
import { U, COMMON } from './shaders.js';
import { PULL } from './pull.js';
const V3 = THREE.Vector3, R = Math.random, TX = .3, TZ = -.2, LIFE = 6.6, VR = 150, CORE = 13;
const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const diskMat = new THREE.ShaderMaterial({ ...blend, uniforms: { ...U, t: { value: 0 } }, vertexShader: 'varying vec2 q; varying vec3 w; void main(){ q=position.xz; w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
  fragmentShader: COMMON + `uniform float t; varying vec2 q; varying vec3 w; void main(){ float r=length(q); if(r>1.||r<.07) discard; float a=atan(q.y,q.x), s=log(r)*3.4, A=a+s-t*3.2, B=a+s*1.5-t*5.; // 渦の腕。内へ流れ込む
    float n=vn(vec2(cos(A),sin(A))*3.2+vec2(r*15.+t*3.,r*4.))*.62+vn(vec2(cos(B),sin(B))*7.5+vec2(r*34.+t*8.,3.))*.38, th=mix(.05,.62,pow(r,.9)), d=smoothstep(th,th+.13,n)*smoothstep(1.,.86,r+n*.1); if(d<.1) discard;
    vec3 c=mix(vec3(1.75,1.35,.95),vec3(1.5,.52,.13),smoothstep(.08,.3,r)); c=mix(c,vec3(.52,.13,.62),smoothstep(.28,.62,r)); c=mix(c,vec3(.13,.08,.26),smoothstep(.6,1.,r)); c*=(.35+1.1*n)*(1.+.35*sin(a+.6)); gl_FragColor=vec4(atmos(c,w)*d,d*.96); }` });
const haloMat = new THREE.ShaderMaterial({ ...blend, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xy; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); m.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*m; }',
  fragmentShader: `uniform float t; varying vec2 q; void main(){ float r=length(q)*2.4, a=atan(q.y,q.x), e=.5+.5*sin(a*3.+t*4.)*.4; float k=exp(-pow((r-1.16)/.05,2.))*1.7+exp(-pow((r-1.42-.05*e)/.12,2.))*.8; if(k<.1) discard; gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.4,1.2,.95),clamp(k-.5,0.,1.))*k,min(1.,k)); }` });
export class Holes {
  constructor(w, fx, audio, D, S) { this.w = w; this.fx = fx; this.audio = audio; this.D = D; this.S = S; this.L = []; this.end = () => { }; const g = new THREE.RingGeometry(.06, 1, 72, 6).rotateX(-Math.PI / 2); this.dg = g; this.hg = new THREE.PlaneGeometry(2, 2); this.sg = new THREE.SphereGeometry(1, 28, 20); this.sm = new THREE.MeshBasicMaterial({ color: 0 }); }
  add(q, lk) { // 同時に 1 つ
    if (this.L.length) return false; const g = this.w.heightAt(q.x, q.z), p = new V3(q.x, Math.max(q.y + 14, g + 58), q.z), m = new THREE.Group(), s = new THREE.Mesh(this.sg, this.sm), d = new THREE.Mesh(this.dg, diskMat), h = new THREE.Mesh(this.hg, haloMat); s.scale.setScalar(CORE); h.scale.setScalar(CORE * 2.4); d.scale.setScalar(VR); d.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(TX, 1, TZ).normalize()); h.renderOrder = 7; d.renderOrder = 8; d.frustumCulled = h.frustumCulled = false; m.add(s, h, d); m.position.copy(p); this.w.scene.add(m);
    const k = Math.max(.75, lk), f = { k: 'hole', x: p.x, y: p.y, z: p.z, r: 1, eat: CORE * 1.4, tx: TX, tz: TZ }; PULL.push(f); this.L.push({ m, p, d, t: 0, k, f, n: 0, b: 0, g: 0, tr: 0 }); this.audio.hole(p.distanceTo(this.w.eye)); return true;
  }
  drop(h) { PULL.splice(PULL.indexOf(h.f), 1); h.m.removeFromParent(); }
  reset() { for (const h of this.L) this.drop(h); this.L.length = 0; }
  grab(h) { // 立っている物を、近い所から順に巻き上げる
    const { TR, ST, CL } = this.S, { x, z } = h.p, r = h.f.r, o2 = o => (o.x - x) ** 2 + (o.z - z) ** 2, r2 = r * r; for (const c of TR.cars) if (c.st !== 1 && o2(c) < r2 && R() < .4) { TR.fling(c, z - c.z, c.x - x, 0, 3); c.vy = 9 + R() * 8; }
    let sc = 0; for (const m of TR.men) if (m.st < 2 && o2(m) < r2 && R() < .4) { m.st = 2; m.vx = m.vz = 0; m.vy = 7 + R() * 8; m.rx = 0; m.w = 3 + R() * 5; m.t = 0; sc++; } if (sc) TR.scream(h.p, sc);
    for (const o of ST.L) if (o.st !== 1 && o.t === null && !o.s.b && o2(o) < r2 && R() < .3) ST.fling(o, z - o.z, o.x - x, 6, 8 + R() * 7);
    let n = 0; for (const c of CL.cells.values()) { if (n > 22) break; const X = c.cx * 20 + 10 - x, Z = c.cz * 20 + 10 - z; if (Math.hypot(X, Z) > r + 14) continue; const k = c.L.length; c.L = c.L.filter(o => { if (n > 22 || o.K.flat || o.K.id === '入口' || o2(o) > r2 || R() > .3) return true; n++; CL.fling(o, 0, 8 + R() * 8, 0); return false; }); if (c.L.length !== k) CL.dirty = true; }
    this.D.wake(x, z, r, .25);
  }
  step(dt) {
    diskMat.uniforms.t.value = haloMat.uniforms.t.value = U.uTime.value % 600;
    this.L = this.L.filter(h => {
      h.t += dt; const { p, k, f } = h, t = h.t, grow = 1 - Math.exp(-t * 1.6), end = Math.max(0, (t - LIFE + .55) / .55), s = Math.max(.02, grow * (1 - end * end)); h.d.scale.setScalar(VR * (.35 + .65 * k) * s); const cs = s * (1 + .5 * t / LIFE); h.m.children[0].scale.setScalar(CORE * cs); h.m.children[1].scale.setScalar(CORE * 2.4 * cs); f.r = 300 * k * Math.min(1, .12 + t / 3.2);
      if (!h.fl || h.fl.t <= 0 || !this.fx.flashes.includes(h.fl)) { this.fx.flash(p, 75, [2.2, 1.1, 1.7]); h.fl = this.fx.flashes[(this.fx.fi + 3) % 4]; } h.fl.t = 1; if (t > LIFE - .3) h.fl.t = .3;
      this.D.shake = Math.max(this.D.shake, .14); if ((h.g -= dt) < 0) { h.g = .12; this.grab(h); }
      if ((h.n -= dt) < 0 && t < LIFE - .5) { h.n = .4; this.D.blast(p, (22 + 74 * Math.min(1, t / 5)) * k, { kick: -.35, dig: .1 }); if (t - h.tr > 1) { h.tr = t; this.w.fellTrees(p.x, p.z, f.r * .7, (x, y, z) => { this.D.score.trees++; for (let j = 0; j < 2; j++) this.D.chunk(x, y + 2 + j * 2, z, 0, 9 + R() * 8, 0, 1.2, j ? [70, 104, 48] : [96, 74, 52]); }); } }
      if ((h.b -= dt) < 0 && t > .5 && t < LIFE - .6) { h.b = .15; const L = this.w.near(p.x, p.z, f.r * .72); if (L.length) { const [c, i] = L[R() * L.length | 0], M = c.meta, a = i * 16; if (M[a + 12] !== 4) this.D.blast(new V3(M[a + 4] + c.ox + (R() - .5) * M[a + 6], M[a + 2] + (M[a + 3] - M[a + 2]) * (.3 + R() * .7), M[a + 5] + c.oz + (R() - .5) * M[a + 6]), 10 + R() * 6, { kick: -.3, dig: 0 }); } } // 離れた建物からも、かじり取るように引きはがす
      if (R() < dt * 16) { const a = R() * 6.283, q = f.r * (.35 + R() * .45), c = Math.cos(a), n = Math.sin(a), x = p.x + c * q, z = p.z + n * q; this.fx.puff(x, this.w.heightAt(x, z) + 5 + R() * 20, z, -c * 40 + n * 45, 9, -n * 40 - c * 45, 6, -1, 1.5, .34, .29, .27, .45); }
      if (t < LIFE) return true; this.drop(h); this.end(p, 62 * k); return false;
    });
  }
}

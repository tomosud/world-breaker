// 巨大 UFO の墜落：街を数 km にわたって消し飛ばす超大爆発。
// 1 棟ずつ砕かず、衝撃の輪が届いた建物を消して瓦礫の山に置き換えるので、何千棟でも止まらない
import * as THREE from '../vendor/three.module.min.js';
import { U, COMMON, simple } from './shaders.js';
const V3 = THREE.Vector3, R = Math.random, J = s => (R() - .5) * s, NR = 7000, SP = 430;
export const RAD = 2300;
class Razed { // 跡形もなく消えた建物。ほかの処理からは「全部壊れた建物」に見える
  constructor(w, c, i) { const m = c.meta, o = i * 16; Object.assign(this, { key: w.bkey(c, i), ox: c.ox, oz: c.oz, gy: m[o + 1], y0: m[o + 2], y1: m[o + 3], cx: m[o + 4], cz: m[o + 5], rad: m[o + 6], style: m[o + 12], base: m[o + 2], left: 0, total: 1, counted: true, sunk: true, used: 0, mesh: null, alive: new Uint8Array(0), list: [], nl: 1, lh: 1, S: 4, C: [120, 114, 106] }); }
  hit() { return false; } slice() { return false; } solid() { return false; } topUnder() { return -1e9; } ray(x, y, z, d, T) { return T; } unsupported() { return []; } remesh() { } dispose() { }
}
export class Nova {
  constructor(w, fx, audio, D) {
    this.w = w; this.fx = fx; this.audio = audio; this.D = D; this.on = null; this.reach = () => { }; this.arrive = () => { }; this.white = () => { };
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .5 * Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 21.7)); p.setXYZ(i, x * k, Math.max(-.15, y) * k, z * k); } g.computeVertexNormals();
    this.im = new THREE.InstancedMesh(g, simple({ flatShading: true }, 'float n=vn(vWP.xz*.9+vWP.y), m=vn(vWP.xz*.21+3.); diffuseColor.rgb=mix(vec3(.05,.045,.042),vec3(.30,.275,.25),n*.6+m*.35); totalEmissiveRadiance+=vec3(1.9,.42,.05)*pow(vn(vWP.xz*1.3+vWP.y*1.7+uTime*.12),9.)*1.6;', 'rubble'), NR); this.im.frustumCulled = false; this.im.count = 0; this.im.visible = false; this.im.receiveShadow = true; w.scene.add(this.im); this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.a = new V3(); this.b = new V3(); this.Y = new V3(0, 1, 0);
    // 地を這って広がる土煙と炎の壁。板 1 枚の輪で、透かさず穴をあけて描く
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 160, 10, true).translate(0, .5, 0), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, k: { value: 0 }, rr: { value: 1 }, sd: { value: 0 } }, vertexShader: COMMON + 'uniform float rr,k; varying vec3 w; varying vec2 q; void main(){ float a=atan(position.z,position.x); q=vec2(a,uv.y); vec3 p=position; float b=vn(vec2(a*14.,k*7.+uv.y*2.))+vn(vec2(a*37.,k*11.))*.5; p.xz*=1.+(sin(uv.y*3.1)*.05-uv.y*.09)+(b-.7)*.045; p.y*=.55+b*.75; vec4 m=modelMatrix*vec4(p,1.); w=m.xyz; gl_Position=projectionMatrix*viewMatrix*m; }', fragmentShader: COMMON + 'uniform float rr,k; varying vec3 w; varying vec2 q; void main(){ vec2 p=vec2(q.x*rr/42.,w.y/42.-k*9.); float n=vn(p)*.5+vn(p*2.3+4.)*.3+vn(p*5.1-2.)*.2; float e=n+.55-q.y*.75-smoothstep(.55,1.,k)*1.05; if(e<.35||distance(cameraPosition,w)<90.+n*330.) discard; vec3 N=normalize(cross(dFdx(w),dFdy(w))); if(dot(N,cameraPosition-w)<0.) N=-N; float li=max(dot(N,uSun),0.)*.6+.4, day=smoothstep(-.12,.1,uSun.y); vec3 c=mix(vec3(.10,.085,.075),vec3(.46,.40,.34),smoothstep(.25,.8,n))*(li*day*1.2+.25); float h=smoothstep(.62,.2,q.y+n*.35)*(1.-smoothstep(.15,.8,k)); c=mix(c,mix(vec3(1.1,.16,.02),vec3(1.7,.85,.25),smoothstep(.45,.75,n)),h); gl_FragColor=vec4(atmos(c,w),1.); }' })); this.wall.frustumCulled = false; this.wall.visible = false; w.scene.add(this.wall);
  }
  reset() { this.on = null; this.im.count = 0; this.im.visible = this.wall.visible = false; U.uBurn.value.set(0, 0, 0, 0); }
  go(c) {
    const g = this.w.heightAt(c.x, c.z), p = new V3(c.x, g, c.z), eye = p.distanceTo(this.w.eye), L = [];
    for (const [k, i] of this.w.near(c.x, c.z, RAD)) { const m = k.meta, a = i * 16, d = Math.hypot(m[a + 4] + k.ox - c.x, m[a + 5] + k.oz - c.z); const f = d / RAD; if (f > .78 && R() < (f - .78) / .22) continue; L.push([d + J(50), k, i]); } L.sort((a, b) => a[0] - b[0]);
    this.on = { p, L, i: 0, r: 60, T: 0, n: 0, fx: 0, tr: 0, me: 0, yen: 0, bl: 0 }; this.white(eye); this.audio.mega(eye * .3); this.audio.nova?.(eye); this.D.shake = Math.max(this.D.shake, 1.5);
    this.fx.grand(new V3(p.x, g + 5, p.z), 1150, 0, 20); this.fx.ring(p, RAD * 1.25, [3, 2, 1.1], 5.5); this.fx.ring(p, RAD * .8, [1.2, 1.6, 3], 3.2); this.fx.flash(new V3(p.x, g + 300, p.z), 4200, [9, 5, 2.4]);
    U.uBurn.value.set(p.x, p.z, 60, 0); this.wall.position.set(p.x, g - 45, p.z); this.wall.visible = true;
  }
  raze(c, i) {
    const w = this.w, o = this.on, m = c.meta, a = i * 16; if (c.dead) return; const old = c.broken[i]; if (old && !old.left) return; if (old) { old.alive.fill(0); old.left = 0; old.dispose(); this.D.dirty.delete(old); } else { const b = new Razed(w, c, i); c.broken[i] = b; w.broken.set(b.key, b); if (c.mesh) w.hide(c, i); }
    const x = m[a + 4] + c.ox, z = m[a + 5] + c.oz, h = m[a + 3] - m[a + 2], s = m[a + 6]; o.bl++; o.yen += h * Math.max(9, m[a + 14] || 0) * 1.2e5; const n = this.im.count; if (n < NR && s > 3) { const g = w.heightAt(x, z), y = Math.min(16, 1 + h * .13) * (.6 + R() * .8); this.m4.compose(this.a.set(x, g - .3, z), this.q.setFromAxisAngle(this.Y, R() * 6.3), this.b.set(s * (.6 + R() * .3), y, s * (.5 + R() * .3))).toArray(this.im.instanceMatrix.array, n * 16); this.im.count = n + 1; this.nw = 1; }
    const d = Math.hypot(x - w.eye.x, z - w.eye.z); if (d < 900) for (let k = d < 350 ? 3 : 1; k--;) { const u = (x - o.p.x) / (o.r || 1), v = (z - o.p.z) / (o.r || 1), q = 30 + R() * 55; this.D.chunk(x + J(s), m[a + 2] + h * R(), z + J(s), u * q + J(14), 10 + R() * 28, v * q + J(14), Math.min(6, 1 + s * .16), [122, 116, 108]); }
  }
  step(dt, P) {
    const o = this.on; if (!o) return; o.T += dt; const w = this.w, { p } = o, r0 = o.r; o.r = Math.min(RAD, o.r + SP * dt * (1.25 - .6 * o.r / RAD)); const k = Math.min(1, o.r / RAD * .72 + Math.max(0, o.T - 6) * .12);
    U.uBurn.value.z = o.r; const t0 = performance.now(), i0 = o.i; while (o.i < o.L.length && o.L[o.i][0] < o.r && performance.now() - t0 < 5) { const [, c, i] = o.L[o.i++]; this.raze(c, i); } if (this.nw) { this.nw = 0; this.im.visible = true; this.im.instanceMatrix.clearUpdateRanges(); this.im.instanceMatrix.needsUpdate = true; } if (o.i > i0) { this.D.score.blds += o.bl; this.D.score.cells += o.bl * 12; this.D.cost(o.yen); o.n += o.bl; o.bl = o.yen = 0; }
    const u = this.wall.material.uniforms; u.k.value = k; u.rr.value = o.r; this.wall.scale.set(o.r, 90 + 130 * Math.min(1, o.r / 900), o.r); if (k >= 1) this.wall.visible = false;
    if (o.r < RAD) {
      if ((o.fx -= dt) < 0) { o.fx = .2; const a = R() * 6.283, x = p.x + Math.cos(a) * o.r * .9, z = p.z + Math.sin(a) * o.r * .9; if (w.near(x, z, 60).length) this.fx.grand(new V3(x, w.heightAt(x, z), z), 110 + R() * 190); }
      if ((o.tr -= dt) < 0) { o.tr = .45; let n = 0; w.fellTrees(p.x, p.z, o.r, (x, y, z) => { this.D.score.trees++; if (n < 40 && Math.hypot(x - w.eye.x, z - w.eye.z) < 500) { n++; this.D.chunk(x, y + 3, z, (x - p.x) / o.r * 45 + J(12), 14 + R() * 14, (z - p.z) / o.r * 45 + J(12), 1.4, [60, 52, 40]); } }); }
      const e = Math.hypot(P.x - p.x, P.z - p.z); if (Math.abs(e - o.r) < 520 && (o.me -= dt) < 0) { o.me = .12; const b = Math.atan2(P.z - p.z, P.x - p.x), s = Math.min(3.14, 420 / o.r); for (let i = 0; i < 4; i++) { const a = b + (i + R() - 2) / 2 * s, x = p.x + Math.cos(a) * o.r, z = p.z + Math.sin(a) * o.r; this.reach(new V3(x, w.heightAt(x, z) + 1, z), 46); } }
      if (r0 < e && o.r >= e) this.arrive(new V3((P.x - p.x) / (e || 1), 0, (P.z - p.z) / (e || 1)), Math.max(.25, 1 - e / RAD));
    } else if (k >= 1 && o.i >= o.L.length) this.on = null;
  }
}

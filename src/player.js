import * as THREE from '../vendor/three.module.min.js';
import { simple } from './shaders.js';
import { inPoly } from './meshbuf.js';
const V3 = THREE.Vector3, lerp = THREE.MathUtils.lerp, H = 1.8;

export class Player {
  constructor(scene, w) {
    this.w = w; this.p = new V3(); this.v = new V3(); this.yaw = 0; this.pitch = -.1; this.fly = false; this.ground = false; this.boost = 0; this.t = 0; this.cast = 0; this.dist = 6.5; this.cam = new V3(); this.camD = 6.5; this.near = []; this.nearAt = new V3(1e9, 0, 0); this.onSmash = () => { }; this.onLand = () => { };
    const g = this.g = new THREE.Group(), M = (c, e) => simple({ color: c, side: THREE.DoubleSide, emissive: e || 0 }, 'totalEmissiveRadiance+=skyCol(N)*pow(1.-max(dot(N,V),0.),3.)*.5;', 'hero'), suit = M(0x1c2f4f), dark = M(0x10151f), skin = M(0xe0a583), hair = M(0x201814), glow = M(0x30d8ff, 0x1fb4e8), red = this.capeM = M(0x8e1a22);
    const cap = (r, l, m, x, y, z, p) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); q.position.set(x, y, z); q.castShadow = true; p.add(q); return q; };
    const body = this.body = new THREE.Group(); body.position.y = .95; g.add(body); const tor = cap(.17, .3, suit, 0, .32, 0, body); tor.scale.set(1.25, 1, .8); cap(.145, .08, dark, 0, .02, 0, body).scale.set(1.15, 1, .85);
    const em = new THREE.Mesh(new THREE.OctahedronGeometry(.07), glow); em.position.set(0, .42, -.145); em.scale.z = .4; body.add(em); cap(.055, .06, skin, 0, .6, 0, body);
    const head = this.head = new THREE.Group(); head.position.y = .76; body.add(head); const hd = new THREE.Mesh(new THREE.SphereGeometry(.125, 16, 12), skin); hd.scale.set(.92, 1.12, 1); hd.castShadow = true; head.add(hd); const hr = new THREE.Mesh(new THREE.SphereGeometry(.142, 14, 10, 0, 6.3, 0, 1.75), hair); hr.rotation.x = .42; hr.position.y = .015; head.add(hr); const vis = new THREE.Mesh(new THREE.SphereGeometry(.128, 14, 6, Math.PI * 1.15, Math.PI * .7, 1.35, .32), glow); vis.scale.set(.95, 1.05, 1.03); head.add(vis);
    const limb = (x, y, r, l1, l2, m1, m2, par) => { const a = new THREE.Group(); a.position.set(x, y, 0); par.add(a); cap(r, l1 - r, m1, 0, -l1 / 2, 0, a); const b = new THREE.Group(); b.position.y = -l1; a.add(b); cap(r * .86, l2 - r, m2, 0, -l2 / 2, 0, b); return [a, b]; };
    this.aL = limb(-.255, .5, .062, .3, .3, suit, dark, body); this.aR = limb(.255, .5, .062, .3, .3, suit, dark, body); this.lL = limb(-.1, -.02, .088, .44, .46, suit, dark, body); this.lR = limb(.1, -.02, .088, .44, .46, suit, dark, body);
    const cg = this.cg = new THREE.PlaneGeometry(.62, 1.25, 6, 10); cg.translate(0, -.625, 0); this.c0 = cg.attributes.position.array.slice(); const cape = this.cape = new THREE.Mesh(cg, red); cape.position.set(0, .56, .15); cape.castShadow = true; cape.frustumCulled = false; body.add(cape); scene.add(g);
  }
  shk = 1; // カメラの揺れと傾きの強さ（0 で完全に止まる）
  get dir() { const c = Math.cos(this.pitch); return new V3(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  supp(x, y, z) { // 足元の高さ
    let h = this.w.heightAt(x, z); for (const [c, i] of this.near) { const m = c.meta, a = i * 16; if (h > m[a + 3]) continue; const X = x - c.ox, Z = z - c.oz, b = c.broken[i]; if (b) { const t = b.topUnder(X, y + .8, Z); if (t > h && t <= y + .85) h = t; } else if ((m[a + 13] > 255 || m[a + 3] <= y + .85) && inPoly(this.w.rings(c, i), X, Z)) { const t = this.w.topOf(c, i, X, Z); if (t > h && t <= y + .85) h = t; } } return h;
  }
  push(old) {
    const p = this.p; for (const [c, i] of this.near) {
      const m = c.meta, a = i * 16; if (p.y + H < m[a + 2] || p.y > m[a + 3] - .8) continue; const X = p.x - c.ox, Z = p.z - c.oz, b = c.broken[i];
      if (b) { const s = (x, z) => b.solid(x - c.ox, p.y + .95, z - c.oz) || b.solid(x - c.ox, p.y + 1.7, z - c.oz); if (s(p.x, p.z)) { if (!s(old.x, p.z)) { p.x = old.x; this.v.x = 0; } else if (!s(p.x, old.z)) { p.z = old.z; this.v.z = 0; } else { p.x = old.x; p.z = old.z; this.v.x = this.v.z = 0; } } continue; }
      if (m[a + 13] > 255) { const t = this.w.topOf(c, i, X, Z); if (p.y > t - .8) continue; }
      const R = this.w.rings(c, i), ins = inPoly(R, X, Z); let bd = 1e9, bx = 0, bz = 0; for (const r of R) for (let q = 0, n = r.length, j = n - 2; q < n; j = q, q += 2) { const ex = r[q] - r[j], ez = r[q + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((X - r[j]) * ex + (Z - r[j + 1]) * ez) / (ex * ex + ez * ez || 1))), fx = r[j] + ex * t, fz = r[j + 1] + ez * t, d = Math.hypot(X - fx, Z - fz); if (d < bd) { bd = d; bx = fx; bz = fz; } }
      if (ins || bd < .45) { let nx = X - bx, nz = Z - bz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (ins) { nx = -nx; nz = -nz; } p.x = c.ox + bx + nx * .46; p.z = c.oz + bz + nz * .46; const vn = this.v.x * nx + this.v.z * nz; if (vn < 0) { this.v.x -= vn * nx; this.v.z -= vn * nz; } }
    }
  }
  look(dx, dy) { this.lx = (this.lx || 0) - dx; this.ly = (this.ly || 0) - dy; }
  step(dt, k) {
    const E = r => 1 - Math.exp(-dt * r); this.t += dt; const f = this.fly, yaw0 = this.yaw;
    // 視点：入力をためて、わずかに尾を引きながら追従させる
    const q = E(21), ax = (this.lx || 0) * q, ay = (this.ly || 0) * q; this.lx -= ax; this.ly -= ay; if (this.lx !== this.lx) this.lx = this.ly = 0; this.yaw += ax; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + ay));
    // スティックのように、押し込みと戻りに時間をかける
    const tx = k.ax ?? ((k.r ? 1 : 0) - (k.l ? 1 : 0)), tz = k.az ?? ((k.f ? 1 : 0) - (k.b ? 1 : 0)), tu = f ? (k.up ? 1 : 0) - (k.down ? 1 : 0) : 0, S = this.st ||= { x: 0, z: 0, u: 0 }; for (const [n, v] of [['x', tx], ['z', tz], ['u', tu]]) S[n] = lerp(S[n], v, E(v && S[n] * v >= 0 ? 7 : 11)); const ix = S.x, iz = S.z, held = Math.hypot(tx, tz) > .08 || tu;
    const d = this.dir, fw = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), rt = new V3(-fw.z, 0, fw.x), old = this.p.clone(), v0 = this.v.clone(); this.boost = k.boost && held ? Math.min(1, this.boost + dt * .26) : Math.max(0, this.boost - dt * .9);
    if (f) { // 推力と抵抗：離せば滑空し、逆に入れれば制動、曲がるときは弧を描く
      const w = new V3().addScaledVector(d, iz).addScaledVector(rt, ix); w.y += S.u; if (w.lengthSq() > 1) w.normalize(); const sp = this.v.length(), lim = Math.max(45, Math.min(900, (this.w.front ?? 1000) * .5)); this.cap = lerp(this.cap || 500, lim, E(lim < this.cap ? 1.6 : .55)); const top = k.boost ? lerp(90, this.cap, this.boost * this.boost) : 46; /* 最高速は、街の読み込みが追いつく範囲で決まる */ w.multiplyScalar(top);
      if (!held) this.v.multiplyScalar(Math.exp(-dt * (.42 + 2.4 * Math.exp(-sp / 7)))); else { const u = sp > 1 ? this.v.dot(w) / (sp * (w.length() || 1)) : 1; if (u < -.25) this.v.lerp(w, E(2.7)); else { const c = Math.max(top, sp - dt * (12 + sp * .45)), wn = w.clone().multiplyScalar(c / top); this.v.lerp(sp > top && !(k.boost && sp > this.cap) ? wn : w, E(sp > 90 ? 1.75 : 2.1)); } }
    } else {
      const w = new V3().addScaledVector(fw, iz).addScaledVector(rt, ix); if (w.lengthSq() > 1) w.normalize(); const hs = Math.hypot(this.v.x, this.v.z); w.multiplyScalar(k.boost ? 32 : 8.5); const back = w.x * this.v.x + w.z * this.v.z < 0, r = E(!this.ground ? 1.25 : held ? (k.boost || hs > 12 ? 2.3 : back ? 6 : 4.8) : hs > 12 ? 2.1 : 5.2); this.v.x = lerp(this.v.x, w.x, r); this.v.z = lerp(this.v.z, w.z, r);
      this.coy = this.ground ? .12 : (this.coy || 0) - dt; if (k.jump) this.jb = .16; else this.jb = (this.jb || 0) - dt; const rise = this.v.y > 0; this.v.y -= (rise && this.jp && !k.up ? 52 : rise ? 25 : 31) * dt; if (!rise) this.jp = false;
      if (this.jb > 0 && this.coy > 0) { this.v.y = k.boost ? 29 : 15.5; this.ground = false; this.coy = this.jb = 0; this.jp = true; this.dipV = (this.dipV || 0) - 1.6; }
    } k.jump = false;
    const sp = this.v.length(), R = 40 + sp * .2; if (this.p.distanceTo(this.nearAt) > 12 || this.t > (this.nt || 0)) { this.near = this.w.near(this.p.x, this.p.z, R); this.nearAt.copy(this.p); this.nt = this.t + .25; }
    const mv = sp * dt; const hv = Math.hypot(this.v.x, this.v.z); if (f ? sp > 30 : hv > 17) { const u = f ? this.v.clone().divideScalar(sp) : new V3(this.v.x / hv, 0, this.v.z / hv), o = this.p.clone(); o.y += .9; const h = this.w.ray(o, u, mv + 2.5, true) || this.hitFall?.(o, u, mv + 2.5); if (h) { this.onSmash(o.addScaledVector(u, h.t), sp, h); const kp = f ? .93 : .9; this.v.x *= kp; this.v.z *= kp; if (f) this.v.y *= kp; } }
    this.p.addScaledVector(this.v, dt); if (sp < 60) this.push(old);
    const h = this.supp(this.p.x, Math.max(this.p.y, old.y), this.p.z), was = this.ground; if (this.p.y <= h) { const vy = -this.v.y; if (vy > 4 && !was) { this.dipV = (this.dipV || 0) + Math.min(9, vy * .28); this.sq = Math.min(.42, vy * .018); } this.p.y = h; if (vy > 38) this.onLand(this.p.clone(), vy); if (this.v.y < 0) this.v.y = 0; if (f && !k.up && k.down) { this.fly = false; } this.ground = true; } else this.ground = this.p.y - h < (this.v.y <= 0 ? .35 : .02); if (this.ground && !f && this.v.y <= 0) this.p.y = h; if (this.p.y > 30000) this.p.y = 30000;
    // 旋回と横加速で体とカメラが傾く（ばね）
    const yr = (this.yaw - yaw0) / dt, la = (this.v.x - v0.x) / dt * rt.x + (this.v.z - v0.z) / dt * rt.z, fl = f ? Math.min(1, .25 + sp / 90) : .22, bk = Math.max(-.85, Math.min(.85, yr * .2 * fl - la * .007 * fl - ix * .16 * fl)); this.bankV = (this.bankV || 0) + ((bk - (this.bank || 0)) * 46 - (this.bankV || 0) * 10.5) * dt; this.bank = (this.bank || 0) + this.bankV * dt;
    this.dipV = (this.dipV || 0) + (-(this.dip || 0) * 130 - (this.dipV || 0) * 15) * dt; this.dip = (this.dip || 0) + this.dipV * dt; this.sq = (this.sq || 0) * Math.exp(-dt * 7);
    const a = this.v.clone().sub(v0).divideScalar(dt).clampLength(0, 160), lg = this.lag ||= new V3(); lg.lerp(a.multiplyScalar(.017), E(5)); this.pose(dt, k, ix, iz);
  }
  pose(dt, k, ix, iz) {
    const v = this.v, hs = Math.hypot(v.x, v.z), s = v.length(), e = 1 - Math.exp(-dt * 9), g = this.g; g.position.copy(this.p); let ty = this.yaw; this.cast = Math.max(0, this.cast - dt * 1.8); if (hs > 1.5 && this.cast <= 0 && !(this.fly && s < 60)) ty = Math.atan2(-v.x, -v.z); let dy = ty - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y += dy * e;
    const A = (q, x, z = 0) => { q.rotation.x = lerp(q.rotation.x, x, e); q.rotation.z = lerp(q.rotation.z, z, e); }, b = this.body; let tilt = 0;
    if (this.fly) { const q = Math.min(1, s / 70); tilt = -q * (Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, v.y / (s || 1))))); const h = Math.sin(this.t * 2.2) * .06; A(this.lL[0], .12 + h + .1 * (1 - q), -.05); A(this.lR[0], -.1 - h * .6 + .35 * (1 - q), .05); A(this.lL[1], -.15 - .2 * (1 - q)); A(this.lR[1], -.2 - .6 * (1 - q)); if (k.boost) { A(this.aL[0], 2.95, .08); A(this.aR[0], 2.95, -.08); A(this.aL[1], .05); A(this.aR[1], .05); } else { A(this.aL[0], -.3 * q + .1, -.35 + q * .15); A(this.aR[0], -.3 * q + .1, .35 - q * .15); A(this.aL[1], .3); A(this.aR[1], .3); } b.position.y = lerp(b.position.y, .95 + h, e); }
    else if (!this.ground) { A(this.lL[0], .7); A(this.lR[0], -.25); A(this.lL[1], -1.1); A(this.lR[1], -.5); A(this.aL[0], .5, -.9); A(this.aR[0], .5, .9); A(this.aL[1], .5); A(this.aR[1], .5); }
    else { const w = Math.min(1, hs / 8), ph = this.ph = (this.ph || 0) + dt * (hs > 14 ? 19 : 4 + hs * 1.05), q = Math.sin(ph), am = w * (hs > 14 ? 1.15 : .75); tilt = -w * (hs > 14 ? .42 : .12); A(this.lL[0], q * am); A(this.lR[0], -q * am); A(this.lL[1], -Math.max(0, -Math.cos(ph)) * am * 1.5 - .04); A(this.lR[1], -Math.max(0, Math.cos(ph)) * am * 1.5 - .04); A(this.aL[0], -q * am * .9, -.1); A(this.aR[0], q * am * .9, .1); A(this.aL[1], .25 + w * .9); A(this.aR[1], .25 + w * .9); b.position.y = .95 + Math.abs(Math.cos(ph)) * .06 * w - .03 * w; }
    if (this.cast > .1) { this.aR[0].rotation.x = Math.PI / 2 + this.pitch - tilt; this.aR[0].rotation.z = 0; this.aR[1].rotation.x = 0; } b.rotation.x = lerp(b.rotation.x, tilt, e); b.rotation.z = lerp(b.rotation.z, (this.bank || 0) * 1.25, e); g.scale.y = 1 - (this.sq || 0); this.head.rotation.x = lerp(this.head.rotation.x, Math.min(1.2, -tilt * .8), e);
    const P = this.cg.attributes.position, c0 = this.c0, fl = Math.min(1, s / 30), t = this.t; for (let i = 0; i < P.count; i++) { const x = c0[i * 3], y = -c0[i * 3 + 1], q = y / 1.25, wv = Math.sin(t * (5 + fl * 11) - y * 5 + x * 3) * (.03 + fl * .07) * q, lift = this.fly ? .12 + (1 - fl) * .1 : .06 + Math.min(1.1, fl * 1.5) * .8; P.setXYZ(i, x * (1 + q * .55), -y * Math.cos(lift * q * 1.2), y * Math.sin(lift * 1.1) + wv + .02 - Math.abs(x) * .25 * (1 - q)); } P.needsUpdate = true; this.cg.computeVertexNormals();
  }
  hand() { return this.aR[1].localToWorld(new V3(0, -.36, 0)); }
  camera(cam, dt, shake) {
    const d = this.dir, s = this.v.length(), t = this.p.clone(); t.y += 1.55 - (this.dip || 0) * .16; if (this.lag) t.addScaledVector(this.lag, -Math.min(.7, this.dist / 14)); const rt = new V3(-d.z, 0, d.x).normalize(), want = this.dist * (1 + Math.min(.9, s / 400)), sh = Math.min(.9, this.dist * .13), o = t.clone().addScaledVector(rt, sh), back = d.clone().negate(); back.y += .08; back.normalize(); const h = this.w.ray(o, back, want + .8); this.camD = lerp(this.camD, h ? Math.max(1.1, h.t - .7) : want, h && h.t - .7 < this.camD ? 1 : 1 - Math.exp(-dt * 4)); cam.position.copy(o).addScaledVector(back, this.camD); const gy = this.w.heightAt(cam.position.x, cam.position.z) + .5; if (cam.position.y < gy) cam.position.y = gy; const q = Math.min(1, shake) ** 2 * .1 * this.shk, r = f => Math.sin(this.t * f) * q; cam.position.x += r(31); cam.position.y += r(37); cam.lookAt(cam.position.clone().add(d)); cam.rotateZ((this.bank || 0) * .09 * this.shk); const fov = 62 + Math.min(13, s / 26); if (Math.abs(cam.fov - fov) > .05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); } this.g.visible = this.camD > 1.4;
  }
}

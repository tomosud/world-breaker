// 巨大な白い犬：地平線から走ってきて、周りを回り、尻尾を振って空へ飛んでいく
import * as THREE from '../vendor/three.module.min.js';
import { simple, patch } from './shaders.js';
const V3 = THREE.Vector3, R = Math.random, J = s => (R() - .5) * s, clamp = THREE.MathUtils.clamp, ease = (a, b, t) => a + (b - a) * t;
const SIZE = 40, RC0 = 78, FAR = 2600; // 肩までの高さ（m）・回る半径・現れる距離
/* ---------- 形：なめらかにつないだカプセルの集まりを 1 枚の皮にする。寸法は肩の高さを 1 とし、前が +Z ---------- */
const BN = { hip: [0, .86, -.3], chest: [0, .86, .15, 'hip'], neck: [0, .98, .4, 'chest'], head: [0, 1.2, .6, 'neck'], t1: [0, 1.0, -.52, 'hip'], t2: [0, 1.27, -.64, 't1'] };
for (const [s, x] of [['L', 1], ['R', -1]]) Object.assign(BN, { ['a' + s]: [.13 * x, .82, .36, 'chest'], ['b' + s]: [.13 * x, .44, .34, 'a' + s], ['c' + s]: [.13 * x, .11, .36, 'b' + s], ['d' + s]: [.13 * x, .82, -.36, 'hip'], ['e' + s]: [.14 * x, .5, -.27, 'd' + s], ['f' + s]: [.14 * x, .27, -.48, 'e' + s] });
const BI = Object.keys(BN), C = []; // C: [骨, 始点, 終点, 太さ, 太さ, 混ざり具合]
const cap = (b, a, c, r, q, k = .06) => C.push([b, ...a, ...c, r, q, k]);
cap('chest', [0, .85, .36], [0, .86, .05], .225, .215); cap('hip', [0, .86, .05], [0, .89, -.38], .205, .2); cap('chest', [0, .80, .46], [0, .92, .5], .15, .14);
cap('neck', [0, 1.0, .42], [0, 1.2, .58], .175, .15); cap('head', [0, 1.3, .66], [0, 1.29, .7], .185, .18); cap('head', [0, 1.225, .8], [0, 1.225, .95], .092, .066, .05); cap('head', [0, 1.15, .78], [0, 1.15, .89], .05, .042, .03);
cap('t1', [0, 1.0, -.52], [0, 1.27, -.64], .075, .105, .05); cap('t2', [0, 1.27, -.64], [0, 1.4, -.52], .105, .105, .05); cap('t2', [0, 1.4, -.52], [0, 1.31, -.38], .105, .05, .05);
const NC = C.length; for (const s of ['L', 'R']) { const x = s === 'L' ? 1 : -1, c = (b, a, d, r, q, k) => cap(b + s, [a[0] * x, a[1], a[2]], [d[0] * x, d[1], d[2]], r, q, k);
  cap('head', [.09 * x, 1.245, .7], [.075 * x, 1.24, .76], .115, .09); cap('head', [.105 * x, 1.42, .62], [.145 * x, 1.58, .63], .075, .02, .03);
  c('a', [.12, .82, .36], [.13, .44, .34], .12, .068); c('b', [.13, .44, .34], [.13, .11, .36], .066, .052, .04); c('c', [.13, .055, .36], [.13, .05, .43], .062, .056, .04);
  c('d', [.11, .82, -.36], [.14, .5, -.28], .165, .092); c('e', [.14, .5, -.28], [.14, .27, -.48], .082, .05, .04); c('f', [.14, .27, -.48], [.14, .09, -.44], .05, .05, .04); c('f', [.14, .055, -.42], [.14, .05, -.35], .062, .056, .04); }
const dist = (c, x, y, z) => { const bx = c[4] - c[1], by = c[5] - c[2], bz = c[6] - c[3], px = x - c[1], py = y - c[2], pz = z - c[3], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - c[7] - (c[8] - c[7]) * t; };
const HALF = C.filter((c, i) => i < NC || c[1] > 0);
const sdf = (x, y, z) => { x = Math.abs(x); let d = 9; for (const c of HALF) { const q = dist(c, x, y, z), k = c[9], h = Math.max(0, k - Math.abs(d - q)) / k; d = Math.min(d, q) - h * h * k * .25; } return d; };
function skin() { // 体積を格子で調べ、表面だけを取り出す
  const S = .026, x0 = -.39, y0 = -.05, z0 = -.86, nx = 31, ny = 68, nz = 77, F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= 15; i++) F[id(i, j, k)] = F[id(30 - i, j, k)] = sdf(x0 + i * S, y0 + j * S, z0 + k * S);
  const V = new Int32Array(F.length).fill(-1), P = [], N = [], SI = [], SW = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = []; let m = 0; for (let q = 0; q < 8; q++) { v[q] = F[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) m |= 1 << q; } if (!m || m === 255) continue; let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    x = x0 + (i + x / n) * S; y = y0 + (j + y / n) * S; z = z0 + (k + z / n) * S; V[id(i, j, k)] = P.length / 3; P.push(x, y, z); const e = .006, gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l);
    const w = {}; for (const c of C) w[c[0]] = Math.max(w[c[0]] || 0, Math.exp(-Math.max(0, dist(c, x, y, z) + .03) * 34)); const L = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, b) => a + b[1], 0); for (const [b, q] of L) { SI.push(BI.indexOf(b)); SW.push(q / s); }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[id(i, j, k)] < 0; for (const [b, q] of [[id(i + 1, j, k), [V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)]]], [id(i, j + 1, k), [V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)]]], [id(i, j, k + 1), [V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)]]]]) if (a !== F[b] < 0) { const [A, B, D, G] = a ? q : [q[3], q[2], q[1], q[0]]; I.push(A, B, D, A, D, G); } }
  const g = new THREE.BufferGeometry(), at = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); at('position', P, 3); at('normal', N, 3); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); at('skinWeight', SW, 4); g.setIndex(I); return g;
}

export class Dog {
  constructor(w, fx, audio, D) { this.w = w; this.fx = fx; this.audio = audio; this.D = D; this.on = false; this.p = new V3(); this.log = () => { }; }
  make() { // 最初に呼ばれたときだけ作る
    const g = this.g = new THREE.Group(), fur = patch(new THREE.MeshLambertMaterial({ color: 0xffffff }), { key: 'fur', vHead: 'varying vec3 vR;', vMain: 'vR=position;', head: 'varying vec3 vR;', body: `float ax=abs(vR.x); vec3 cl=vec3(.86,.84,.80);
      cl=mix(cl,vec3(.70,.65,.60),smoothstep(.72,.6,vR.y)*step(.55,vR.y)*step(ax,.12)*.5); // 腹の影
      cl=mix(cl,vec3(.78,.36,.33),smoothstep(1.44,1.47,vR.y)*step(.645,vR.z)*smoothstep(.034,.022,abs(ax-(.105+(vR.y-1.42)*.21)))); // 耳の内側
      float my=1.17+pow(smoothstep(1.,.76,vR.z),1.5)*.085; cl=mix(cl,vec3(.05,.03,.03),smoothstep(.0075,.0045,abs(vR.y-my))*smoothstep(.765,.785,vR.z)); // 口
      cl=mix(cl,vec3(.12,.1,.1),smoothstep(.005,.0025,min(abs(ax-.113),abs(ax-.153)))*step(vR.y,.085)*max(step(.445,vR.z),step(abs(vR.z+.325),.045))); // 指
      float cb=abs(vR.y*.78+vR.z*.62-1.150); float cr=smoothstep(.027,.024,cb)*step(.2,vR.z); // 首輪
      float f=vn(vec2(vR.x*46.+vR.y*20.,vR.z*17.+vR.y*24.))*.6+vn(vec2(vR.x*120.+vR.z*24.,vR.y*62.-vR.z*50.))*.4; diffuseColor.rgb*=mix(cl*(.70+.40*f),vec3(.42,.012,.02)*(1.-.5*smoothstep(.017,.022,cb)),cr); totalEmissiveRadiance+=skyCol(N)*pow(1.-max(dot(N,V),0.),3.)*.22;` });
    const B = this.b = {}, bones = []; for (const n of BI) { const [x, y, z, p] = BN[n], b = B[n] = new THREE.Bone(), q = p ? BN[p] : [0, 0, 0]; b.position.set(x - q[0], y - q[1], z - q[2]); (p ? B[p] : g).add(b); bones.push(b); } this.y0 = B.hip.position.y; g.updateMatrixWorld(true);
    const m = new THREE.SkinnedMesh(skin(), fur); g.add(m); m.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    const on = (b, geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat), q = BN[b]; o.position.set(x - q[0], y - q[1], z - q[2]); o.castShadow = true; o.frustumCulled = false; B[b].add(o); return o; }, blk = simple({ color: 0x0b0a0c }, 'totalEmissiveRadiance+=pow(max(dot(reflect(-V,N),normalize(uSun+vec3(0.,.6,0.))),0.),24.)*.7+skyCol(reflect(-V,N))*.05;', 'wet'), sph = new THREE.SphereGeometry(1, 16, 12), wh = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [1, -1]) { on('head', sph, blk, .088 * s, 1.335, .822).scale.set(.037, .043, .026); on('head', sph, wh, .08 * s, 1.353, .846).scale.setScalar(.0095); } on('head', sph, blk, 0, 1.262, 1.008).scale.set(.04, .03, .026);
    this.tng = on('head', sph.clone().translate(0, -.8, 0), simple({ color: 0xe06a78 }), 0, 1.165, .925); this.tng.scale.set(.032, .055, .014); this.tng.rotation.x = -.25;
    const tag = on('neck', new THREE.SphereGeometry(.036, 12, 10), simple({ color: 0xffc23a, emissive: 0x4a2c00 }), 0, 1.005, .655); tag.castShadow = false;
    const cg = this.cg = new THREE.PlaneGeometry(2, 1, 8, 12); this.uv = cg.attributes.uv.array; const cape = on('chest', cg, simple({ color: 0xb01c28, side: THREE.DoubleSide }, 'totalEmissiveRadiance+=skyCol(N)*pow(1.-abs(dot(N,V)),3.)*.25;', 'dogcape'), 0, 0, 0); cape.receiveShadow = true; cape.position.set(0, -BN.chest[1], -BN.chest[2]);
    g.scale.setScalar(SIZE); g.rotation.order = 'YXZ'; g.visible = false; this.w.scene.add(g); this.star = this.fx.orb([9, 9, 12], 1); this.star.visible = false;
  }
  reset() { this.on = false; if (this.g) this.g.visible = this.star.visible = false; }
  call(P, fwd) { // 見ている方向の地平線から現れる。1 匹まで
    if (this.on) return false; if (!this.g) this.make(); let a = 0, far = -1; const o = new V3(P.x, P.y + 25, P.z), f = Math.atan2(fwd.x, fwd.z); for (let i = 0; i < 9; i++) { const q = f + (i - 4) * .12, h = this.w.ray(o, new V3(Math.sin(q), 0, Math.cos(q)), 2000, true), l = (h ? h.t : 2000) + R() * 60; if (l > far) { far = l; a = q; } } // 視界の中で、いちばん見通しのよい方角から
    this.p.set(P.x + Math.sin(a) * FAR, 0, P.z + Math.cos(a) * FAR); this.p.y = this.w.heightAt(this.p.x, this.p.z); this.yaw = a + Math.PI; this.v = 150; this.vy = 0; this.ph = 0; this.st = 'run'; this.t = this.T = 0; this.turn = 0; this.ba = null; this.side = R() < .5 ? 1 : -1; this.acc = 0; this.pit = this.air = 0; this.gal = 1; this.wag = 0; this.on = this.g.visible = true; this.log('巨大な犬'); this.audio.bark(500); return true;
  }
  smash(k = 1) { const x = this.p.x, z = this.p.z, b = new V3(x + Math.sin(this.yaw) * 14, this.p.y + 19, z + Math.cos(this.yaw) * 14); this.D.blast(b, 27 * k, { kick: 1.25, dig: 0 }); }
  thud(f, d) { // 着地：足元の土ぼこりと足跡
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), wet = this.w.wet(this.p.x, this.p.z), n = d > 900 ? 3 : 5; for (let i = 0; i < n; i++) { const q = i & 1 ? 1 : -1, x = this.p.x + s * f * SIZE + c * q * 7 + J(8), z = this.p.z + c * f * SIZE - s * q * 7 + J(8); this.fx.puff(x, this.w.heightAt(x, z) + 3, z, c * q * 16 - s * 10, 6 + R() * 7, -s * q * 16 - c * 10, 6, 7, 1.5 + R(), ...(wet ? [.75, .85, .92] : [.52, .45, .35]), .6); }
    if (d < 700 && !wet) for (const q of [1, -1]) this.dent(this.p.x + s * f * SIZE + c * q * 5.4, this.p.z + c * f * SIZE - s * q * 5.4); this.D.shake = Math.max(this.D.shake, .42 * 90 / (90 + d)); this.audio.boom(16, d * .6);
  }
  dent() { }
  step(dt, P, pv, fwd) {
    if (!this.on) return; const { p, b: B, w } = this; this.t += dt; this.T += dt; const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz) || 1, eye = p.distanceTo(w.eye), to = Math.atan2(dx, dz), face = (a, r) => { const q = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)), s = clamp(q, -r * dt, r * dt); this.yaw += s; return s / dt; }, go = s => { this.st = s; this.t = 0; }; let lean = 0, goal = 0, vis = 1;
    if (this.st === 'run') {
      const RC = RC0 + clamp((P.y - p.y) * .6, 0, 170), k = clamp((d - RC) / (RC * .9), -1, 1), a = to + this.side * (Math.PI / 2 - Math.asin(k)), pl = Math.hypot(pv.x, pv.z); lean = face(a, 2.4); goal = (d > 420 ? 215 : ease(92, 215, clamp((d - 120) / 300, 0, 1))) + Math.min(500, d > 200 ? pl * 1.1 : pl * .4); this.v = ease(this.v, goal, 1 - Math.exp(-dt * 1.8));
      if (d < RC * 1.6) { const c = Math.atan2(-dx, -dz); if (this.ba !== null) this.turn += Math.abs(Math.atan2(Math.sin(c - this.ba), Math.cos(c - this.ba))); this.ba = c; const f = Math.atan2(fwd.x, fwd.z), q = Math.atan2(Math.sin(f - c), Math.cos(f - c)) * -this.side; if (this.turn > 6.283 * 2 && ((q > .15 && q < .65) || this.turn > 6.283 * 3)) go('stop'); } else this.ba = null; // 正面に来たところで止まる
      if (this.T > 55) go('stop');
    } else if (this.st === 'stop') { this.v = Math.max(0, this.v - dt * 95); if (this.v < 30) face(to, 2.6); if (this.v === 0 && this.t > 1.5) { go('wag'); this.audio.bark(eye); } }
    else if (this.st === 'wag') { face(to, 2.6); if (this.t > 1.1 && !this.b2) { this.b2 = 1; this.audio.bark(eye); } if (this.t > 3.4) { this.b2 = 0; this.out = to + Math.PI + this.side * .5; go('crouch'); } }
    else if (this.st === 'crouch') { face(this.out, 3.4); if (this.t > 1.15) { go('fly'); this.v = 125; this.vy = 62; this.audio.bark(eye); this.audio.whoosh(); this.thud(-.3, eye); this.thud(.3, eye); } }
    else { this.v += dt * (this.t > .5 ? 260 : 20); this.vy += dt * (this.t > .5 ? 120 : 10); if (this.t > 4.6) { this.on = this.g.visible = false; this.star.visible = false; return; } if (this.t > 4) { vis = 0; if (!this.tw) { this.tw = 1; this.audio.twinkle(); } } else this.tw = 0; if (this.t < 1.6 && R() < dt * 40) this.fx.puff(p.x + J(12), p.y + 6, p.z + J(12), 0, -10, 0, 7, 5, 1.4, .8, .78, .75, .5); }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), mv = this.v * dt; p.x += s * mv; p.z += c * mv; const air = this.st === 'fly';
    if (air) { p.y += this.vy * dt; this.pit = ease(this.pit, -.55, 1 - Math.exp(-dt * 4)); if (this.t < .7) this.smash(.8); } else { const h = w.heightAt(p.x, p.z), q = 1 - Math.exp(-dt * 7); p.y = ease(p.y, h, q); const sl = Math.atan2(w.heightAt(p.x + s * 25, p.z + c * 25) - w.heightAt(p.x - s * 25, p.z - c * 25), 50); this.pit = ease(this.pit, -clamp(sl, -.5, .5), q * .5); this.acc += mv; if (this.acc > 19) { this.acc = 0; this.smash(); } }
    if (!air && this.v > 25 && R() < dt * 26) { const x = p.x - s * 24 + J(26), z = p.z - c * 24 + J(26), far = Math.min(7, 1 + eye / 350); this.fx.puff(x, w.heightAt(x, z) + 4, z, -s * 14 + J(14), (5 + R() * 9) * Math.min(3, far), -c * 14 + J(14), 8 * far, 7 * far, 1.8 + R() * 1.3, .55, .48, .38, .6); } // 後ろに引く土ぼこり
    /* 動き：走り⇔立ち⇔飛び をなめらかに混ぜる */
    const E = 1 - Math.exp(-dt * 7), G = this.gal = ease(this.gal, air ? 0 : clamp(this.v / 70, 0, 1), E), A = this.air = ease(this.air, air ? 1 : 0, E), cr = this.cr = ease(this.cr || 0, this.st === 'crouch' ? (this.t < .95 ? 1 : -.2) : 0, 1 - Math.exp(-dt * 6)), wg = this.wag = ease(this.wag, this.st === 'run' ? .25 : 1, E); const o = this.ph; this.ph += dt * Math.max(1.5, Math.min(13, this.v / 17)); const ph = this.ph, tau = 6.2832;
    if (G > .4 && !air) for (const [e, f] of [[1.9, .42], [4.9, -.36]]) if (Math.floor((ph - e) / tau) !== Math.floor((o - e) / tau)) this.thud(f, eye);
    const br = Math.sin(this.T * 9) * .012 * (1 - G), sw = Math.sin(this.T * 15) * wg; B.hip.position.y = this.y0 + Math.sin(ph * 1 + 2.4) * .075 * G + br - cr * .2; B.hip.rotation.set(Math.sin(ph + .6) * .13 * G, sw * .07 * (1 - G), 0); B.chest.rotation.set(-Math.sin(ph + .2) * .2 * G - cr * .06, -sw * .06 * (1 - G), 0); B.neck.rotation.x = (.25 + Math.sin(ph + 1) * .1) * G + A * .35 + br * 2; B.head.rotation.set(-.12 * G - A * .2 + cr * .1 - (this.nod = ease(this.nod || 0, this.st === 'wag' || this.st === 'stop' ? -clamp(.34 - (P.y - p.y) * .004, -.1, .34) : 0, E)), 0, this.st === 'wag' ? Math.sin(this.t * 2.2) * .22 : 0); this.tng.scale.y = .055 * (1 + .25 * Math.sin(this.T * 11));
    for (const [n, i] of [['L', 0], ['R', 1]]) { const f = ph + i * .55, h = ph + Math.PI + i * .45, up = q => Math.max(0, Math.cos(q)); B['a' + n].rotation.x = -(Math.sin(f) * .85 + .05) * G - cr * .55 - A * 1.45; B['b' + n].rotation.x = up(f) * 1.15 * G + cr * .95 + A * .1; B['c' + n].rotation.x = up(f + .5) * .6 * G - cr * .4 + A * .5; B['d' + n].rotation.x = -(Math.sin(h) * .8 + .05) * G - cr * .6 + A * 1.0; B['e' + n].rotation.x = up(h) * .95 * G + cr * .95 + A * .35; B['f' + n].rotation.x = -up(h) * .55 * G - cr * .4 + A * .25; }
    B.t1.rotation.set(-.25 * G + A * .2, sw * .35, sw * .75); B.t2.rotation.set(0, sw * .2, sw * .4);
    const q = this.cg.attributes.position, wind = clamp(this.v / 120, 0, 1), T = this.T; for (let i = 0; i < q.count; i++) { const u = this.uv[i * 2] * 2 - 1, v = 1 - this.uv[i * 2 + 1], fl = v * (Math.sin(T * 13 - v * 6 + u * 1.3) * .055 + Math.sin(T * 21 - v * 9 - u * 2) * .02) * (.12 + wind); q.setXYZ(i, u * (.13 + v * .11), 1.15 - v * .035 - u * u * (.045 + .06 * v) * (1 - wind * .4) + wind * v * .17 + fl + .012, .33 - v * .56); } q.needsUpdate = true; this.cg.computeVertexNormals(); // 小さいマント
    this.lean = ease(this.lean || 0, clamp(-lean * .16, -.24, .24) * G, 1 - Math.exp(-dt * 3)); this.g.position.copy(p); this.g.rotation.set(this.pit, this.yaw, this.lean); this.g.visible = vis > 0;
    this.star.visible = !vis; if (!vis) { const k = 1 - Math.abs(this.t - 4.3) / .3; this.star.position.copy(p); this.star.position.y += 30; this.star.scale.set(1, 1, 1).multiplyScalar(Math.max(.01, k) * eye * .006); }
  }
}

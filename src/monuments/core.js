// 名所 1 つ分の形・描画・壊れ方。近くに名所があるときだけ読み込む
import * as THREE from '../../vendor/three.module.min.js';
import { simple } from '../shaders.js';
const ta = [0, 0, 0], tb = [0, 0, 0], q1 = new THREE.Vector3(), q2 = new THREE.Vector3(), q3 = new THREE.Vector3(), hitO = { t: 0, i: 0, m: null, x: 0, y: 0, z: 0 };
const V3 = THREE.Vector3, R = Math.random, hyp = Math.hypot, G = 13, MAXQ = 3600, sleep = t => new Promise(f => setTimeout(f, t));
const HEAD = `vec3 mBase(){ return pow(vMC.rgb,vec3(2.2)); }`;
const BODY = `
  vec3 base=mBase(); float k=floor(vMC.a*255.+.5), dmg=vMD, night=uNight; vec3 emi=vec3(0.);
  float n1=vn(vWP.xz*.31+vWP.y*.23), n2=vn(vec2(vWP.x+vWP.z,vWP.y)*1.7), fa=1.-smoothstep(.2,.8,fwidth(vWP.y)+fwidth(vWP.x+vWP.z)*.5);
  float ut=dot(vWP.xz,normalize(vec2(-N.z,N.x)+1e-4)), wall=1.-smoothstep(.35,.6,abs(N.y));
  if(k>8.5){ base*=(.55+.5*n2)*(.8+.4*n1); }                                          // 割れた断面
  else if(!gl_FrontFacing&&uFar<.5){ vec2 q=vec2(ut/3.4,vWP.y/3.6), g=fract(q); float o=step(.93,g.y)+step(.95,g.x); base=mix(base,vec3(.36,.33,.30),.45)*(.42+.3*n2)*(.8+.3*n1)*(1.-.35*min(o,1.)*fa); } // 内側は粗い壁に見せる
  else if(k<.5||k>4.5){                                                               // 石
    base*=(.80+.24*n1)*mix(1.,.9+.2*n2,fa); vec2 b=vec2(ut/1.9,vWP.y/.85); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b), w=fwidth(b)+.02; float j=smoothstep(0.,w.x,f.x-.012)*smoothstep(0.,w.y,f.y-.03); base*=mix(1.,.84+.16*j,wall*(1.-smoothstep(.3,.9,max(w.x,w.y))));
    if(k>4.5){ vec2 q=vec2(ut/2.6,vWP.y/3.7), g=fract(q), e=fwidth(q); float o=smoothstep(.24-e.x,.24+e.x,g.x)*(1.-smoothstep(.76-e.x,.76+e.x,g.x))*smoothstep(.2-e.y,.2+e.y,g.y)*(1.-smoothstep(.85-e.y,.85+e.y,g.y)); o=mix(o,.33,smoothstep(.4,1.,max(e.x,e.y)))*wall; base=mix(base,vec3(.045,.06,.08)+.12*skyCol(reflect(-V,N)),o*.9); emi+=o*vec3(1.,.72,.38)*night*.55*step(.55,h12(floor(q))); }
  } else if(k<1.5){ base=base*(.86+.2*n1)+.05*skyCol(reflect(-V,N)); }                // 金属
  else if(k<2.5){                                                                     // ガラスの壁
    vec2 q=vec2(ut/2.,vWP.y/3.9), g=fract(q), e=fwidth(q); float l=1.-smoothstep(.06,.06+e.x*1.2,g.x)*smoothstep(.10,.10+e.y*1.2,g.y); l=mix(l,.16,smoothstep(.35,.9,max(e.x,e.y))); float fr=.22+.6*pow(1.-max(dot(N,V),0.),3.); base=mix(base*(.5+.25*h12(floor(q))),skyCol(reflect(-V,N)),fr)*(1.-l*.45*wall); emi+=(1.-l)*wall*vec3(1.,.78,.48)*night*.5*step(.62,h12(floor(q)+3.));
  } else if(k<3.5){ vec3 s=skyCol(reflect(-V,N)); base=base*(.55+1.1*s); }            // 金
  else { float t=abs(fract(vWP.y/.55)-.5)*2.; base*=(.8+.25*n1)*mix(1.,.8+.2*smoothstep(0.,.3,t),fa); } // 屋根
  base*=mix(.35,1.,vMA)*(1.-.62*dmg*(.5+.5*n2)); emi+=vec3(1.,.28,.05)*vMH*smoothstep(.45,.8,n2)*1.6;
  float up=clamp((vWP.y-uGY)/uTall,0.,1.); if(gl_FrontFacing) emi+=base*vec3(1.,.66,.36)*night*(.30*exp(-up*2.4)+.12)*(.55+.45*vMA)*(1.-.5*max(N.y,0.)); // 夜は下から照らす
  diffuseColor.rgb=base; totalEmissiveRadiance+=emi;`;
const VH = `attribute vec4 aC; attribute float aI; uniform highp sampler2D uBody; uniform vec3 uSway; uniform float uGY,uTall; varying vec4 vMC; varying float vMA,vMD,vMH;
  vec3 qr(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }`;
const VP = `int mi=int(aI+.5); vec4 b0=texelFetch(uBody,ivec2(mi,0),0), b1=texelFetch(uBody,ivec2(mi,1),0); transformed=b0.w>.5?qr(b1,transformed)+b0.xyz:vec3(0.); { float y=transformed.y*uSway.z; transformed.xz+=uSway.xy*y*y; }`;
function mat(cut) { // 1 か所に 1 つ。断面用は頂点の作りだけが違う
  const u = { uBody: { value: null }, uSway: { value: new V3() }, uGY: { value: 0 }, uTall: { value: 1 }, uFar: { value: 0 } };
  const m = simple({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }, BODY, 'monu'), f = m.onBeforeCompile; m.userData.uniforms = u;
  m.onBeforeCompile = s => {
    f(s); s.vertexShader = s.vertexShader.replace('varying vec3 vWP;', VH + '\nvarying vec3 vWP;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=qr(texelFetch(uBody,ivec2(int(aI+.5),1),0),objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VP).replace('#include <shadowmap_vertex>', '{ vec4 b2=texelFetch(uBody,ivec2(mi,2),0); vMD=b2.x; vMH=b2.y; vMC=aC; vMA=aAO; }\n#include <shadowmap_vertex>').replace('attribute float aI;', 'attribute float aI; attribute float aAO;');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWP;', `uniform float uGY,uTall,uFar; varying vec4 vMC; varying float vMA,vMD,vMH;\nvarying vec3 vWP;`).replace('void main() {', HEAD + '\nvoid main() {');
  };
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = VH.replace('attribute vec4 aC;', '').replace(/varying[^;]*;/g, '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VP); }; d.customProgramCacheKey = () => 'monuD';
  return { m, d, u };
}
/* ファイルの読み取り。build-monuments.py の書き出しと対になる */
export async function parse(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('monument ' + r.status); const B = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(B.buffer).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + hl))); let o = 4 + hl; const n = h.n, nv = h.v + h.f * 3;
  const u16 = (c, d) => { const a = new Uint16Array(c); let s = 0; for (let i = 0; i < c; i++) { const v = B[o + i] | B[o + c + i] << 8; a[i] = d ? s = s + v & 65535 : v; } o += c * 2; return a; }, u8 = c => { o += c; return B.subarray(o - c, o); };
  const P = [u16(nv, 1), u16(nv, 1), u16(nv, 1)], ci = u16(nv, 1), N = [u8(nv), u8(nv), u8(nv)], mt = u8(nv), ao = u8(nv); await sleep(0);
  const pos = new Uint16Array(nv * 4), att = new Uint8Array(nv * 8), nr = new Int8Array(att.buffer); for (let i = 0; i < nv; i++) { const a = i * 4, b = i * 8, c = h.pal[mt[i]]; pos[a] = P[0][i]; pos[a + 1] = P[1][i]; pos[a + 2] = P[2][i]; pos[a + 3] = ci[i]; nr[b] = N[0][i]; nr[b + 1] = N[1][i]; nr[b + 2] = N[2][i]; att[b + 3] = ao[i]; att[b + 4] = c[0]; att[b + 5] = c[1]; att[b + 6] = c[2]; att[b + 7] = c[3]; }
  await sleep(0); const idx = new Uint16Array((h.t + h.f) * 3), z = u16(h.t * 3); let m = 0; for (let i = 0; i < z.length; i++) { const v = m - z[i] & 65535; idx[i] = v; if (v >= m) m = v + 1; } for (let i = 0; i < h.f * 3; i++) idx[h.t * 3 + i] = h.v + i;
  const tc = u16(n), bx = u8(n * 6), vol = u16(n), dm = u8(n), root = u8(n), ea = u16(h.e), eb = u16(h.e), ew = u16(h.e), bits = u8(Math.ceil(h.d[0] * h.d[1] * h.d[2] / 8)); return { h, n, pos, att, idx, tc, bx, vol, dm, root, ea, eb, ew, bits };
}
export class Monument { // o: 名所の表の 1 行
  constructor(K, o, F) {
    Object.assign(this, F); this.K = K; this.o = o; const { h, n, w = K.c.w } = this, [d0, d1, d2] = h.d; this.w = w; [this.x, this.z] = w.xz(o.lat, o.lon); this.cs = Math.cos(h.yaw); this.sn = Math.sin(h.yaw); this.q = h.q;
    // かたまりごとの箱（中心と半分の大きさ）と状態
    this.c = new Float32Array(n * 3); this.hs = new Float32Array(n * 3); this.t0 = new Uint32Array(n + 1); this.st = new Uint8Array(n); /* 0 立っている 1 落下中 2 なくなった */ this.hp = new Float32Array(n).fill(1); this.own = new Uint16Array(d0 * d1 * d2); let V = 0;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { this.t0[i + 1] = this.t0[i] + this.tc[i]; V += this.vol[i] + 4; const mn = [65535, 65535, 65535], mx = [0, 0, 0]; for (let q = this.t0[i] * 3; q < this.t0[i + 1] * 3; q++) for (let a = 0; a < 3; a++) { const v = this.pos[this.idx[q] * 4 + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; } for (let a = 0; a < 3; a++) { this.c[i * 3 + a] = (mn[a] + mx[a]) / 2 * h.q + h.o[a]; this.hs[i * 3 + a] = (mx[a] - mn[a]) / 2 * h.q; lo[a] = Math.min(lo[a], mn[a] * h.q + h.o[a]); hi[a] = Math.max(hi[a], mx[a] * h.q + h.o[a]); } }
    for (let i = 0; i < n; i++) { const b = a => this.bx[a * n + i]; for (let x = b(0); x < b(3); x++) for (let y = b(1); y < b(4); y++) for (let z = b(2); z < b(5); z++) this.own[(x * d1 + y) * d2 + z] = i + 1; }
    this.lo = lo; this.hi = hi; this.V = V; this.left = V; this.R = hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; this.H = hi[1]; this.nb = Array.from({ length: n }, () => []); for (let i = 0; i < h.e; i++) { const e = { a: this.ea[i], b: this.eb[i], w: this.ew[i] / 4 + .2, cut: 0 }; this.nb[e.a].push(e); this.nb[e.b].push(e); }
    this.bodies = []; this.jobs = []; this.wob = [0, 0, 0, 0]; this.lean = [0, 0]; this.dirty = false; this.base = null; this.slim = (hi[1] - Math.max(0, lo[1])) / Math.max(4, Math.min(hi[0] - lo[0], hi[2] - lo[2])); this.nq = 0; this.hot = new Set();
    // 描くもの
    const T = this.tx = new THREE.DataTexture(new Float32Array(n * 12), n, 3, THREE.RGBAFormat, THREE.FloatType); for (let i = 0; i < n; i++) { T.image.data[i * 4 + 3] = 1; T.image.data[(n + i) * 4 + 3] = 1; } T.needsUpdate = true;
    const M = this.mt = mat(); M.u.uBody.value = T; this.H0 = -h.o[1] / h.q; const g = this.g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(this.pos, 4), ab = new THREE.InterleavedBuffer(this.att, 8), nb = new THREE.InterleavedBuffer(new Int8Array(this.att.buffer), 8); this.geo(g, ib, nb, ab); g.setIndex(new THREE.BufferAttribute(this.idx, 1)); g.boundingSphere = new THREE.Sphere(new V3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).sub(new V3(...h.o)).divideScalar(h.q), this.R / h.q);
    const m = this.m = new THREE.Mesh(g, M.m); m.customDepthMaterial = M.d; m.receiveShadow = true; m.visible = false; m.scale.setScalar(h.q); m.rotation.y = -h.yaw; w.scene.add(m); this.lod(9e9); this.seat();
  }
  geo(g, ib, nb, ab) { const A = (n, b, s, o, z) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, s, o, z)); A('position', ib, 3, 0, false); A('aI', ib, 1, 3, false); A('normal', nb, 3, 0, true); A('aAO', ab, 1, 3, true); A('aC', ab, 4, 4, true); }
  seat() { // 地面の細かさが変わると高さも変わるので、壊れるまでは合わせ直す
    const { o, w } = this; let y = o.br ? 1e9 : w.base(this.x, this.z); if (!o.br && !o.hill) { let s = 0; for (let i = 0; i < o.hull.length; i += 2) s += w.base(this.x + o.hull[i], this.z + o.hull[i + 1]); y = (y + s / (o.hull.length / 2)) / 2; } if (o.br) for (let i = 0; i < o.hull.length; i += 2) for (const k of [1, .5, .15]) y = Math.min(y, w.base(this.x + o.hull[i] * k, this.z + o.hull[i + 1] * k)); y += o.dy || 0; if (this.base !== null && Math.abs(y - this.base) < .15) return;
    this.base = y; const [ox, oy, oz] = this.h.o, m = this.m; m.position.set(this.x + ox * this.cs - oz * this.sn, y + oy, this.z + ox * this.sn + oz * this.cs); m.updateMatrixWorld(); this.mt.u.uGY.value = y + Math.max(0, this.lo[1]); this.mt.u.uTall.value = Math.max(12, this.H - Math.max(0, this.lo[1])); if (this.wm) { this.wm.position.copy(m.position); this.wm.updateMatrixWorld(); }
  }
  lod(d) { const far = d > Math.max(420, this.R * 5), k = far ? 1 : 0; this.far = k; if (this.lv === k) return; this.lv = k; this.mt.u.uFar.value = k; this.g.setDrawRange(k ? this.h.t * 3 : 0, (k ? this.h.f : this.h.t) * 3); }
  L(x, y, z, o) { const X = x - this.x, Z = z - this.z; o[0] = X * this.cs + Z * this.sn; o[1] = y - this.base; o[2] = -X * this.sn + Z * this.cs; return o; }
  W(x, y, z, v) { return v.set(this.x + x * this.cs - z * this.sn, this.base + y, this.z + x * this.sn + z * this.cs); }
  at(i, v) { const j = i * 3, b = this.st[i] === 1 && this.bod[i]; let x = this.c[j], y = this.c[j + 1], z = this.c[j + 2]; if (b) { q1.set(x, y, z).applyQuaternion(b.q).add(b.t); ({ x, y, z } = q1); } return this.W(x, y, z, v); }
  /* 光線：箱で絞ってから、その中の面を調べる */
  ray(o, d, T, all) {
    const a = this.L(o.x, o.y, o.z, ta), dx = d.x * this.cs + d.z * this.sn, dz = -d.x * this.sn + d.z * this.cs, D = [dx, d.y, dz], { lo, hi, c, hs, st, n } = this; let t0 = 0, t1 = T; if (this.left <= 0) return null;
    for (let k = 0; k < 3; k++) { const l = lo[k] - 1 - a[k], u = hi[k] + 1 - a[k]; if (Math.abs(D[k]) < 1e-9) { if (l > 0 || u < 0) return null; continue; } let p = l / D[k], q = u / D[k]; if (p > q) { const s = p; p = q; q = s; } if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) return null; }
    let best = T, bi = -1, P = this.pos, I = this.idx, q = this.q, h = this.h.o; const ix = 1 / (Math.abs(dx) < 1e-9 ? 1e-9 : dx), iy = 1 / (Math.abs(d.y) < 1e-9 ? 1e-9 : d.y), iz = 1 / (Math.abs(dz) < 1e-9 ? 1e-9 : dz);
    for (let i = 0; i < n; i++) {
      if (st[i]) continue; const j = i * 3, x0 = (c[j] - hs[j] - a[0]) * ix, x1 = (c[j] + hs[j] - a[0]) * ix, y0 = (c[j + 1] - hs[j + 1] - a[1]) * iy, y1 = (c[j + 1] + hs[j + 1] - a[1]) * iy, z0 = (c[j + 2] - hs[j + 2] - a[2]) * iz, z1 = (c[j + 2] + hs[j + 2] - a[2]) * iz;
      const s = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)) - .01, e = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)) + .01; if (s > e || e < 0 || s > best) continue;
      for (let t = this.t0[i] * 3, te = this.t0[i + 1] * 3; t < te; t += 3) { const A = I[t] * 4, B = I[t + 1] * 4, C = I[t + 2] * 4, ax = P[A] * q + h[0], ay = P[A + 1] * q + h[1], az = P[A + 2] * q + h[2], e1x = (P[B] - P[A]) * q, e1y = (P[B + 1] - P[A + 1]) * q, e1z = (P[B + 2] - P[A + 2]) * q, e2x = (P[C] - P[A]) * q, e2y = (P[C + 1] - P[A + 1]) * q, e2z = (P[C + 2] - P[A + 2]) * q, px = d.y * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - d.y * e2x, dt = e1x * px + e1y * py + e1z * pz; if (Math.abs(dt) < 1e-9) continue; const f = 1 / dt, sx = a[0] - ax, sy = a[1] - ay, sz = a[2] - az, u = (sx * px + sy * py + sz * pz) * f; if (u < -.001 || u > 1.001) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + d.y * qy + dz * qz) * f; if (v < -.001 || u + v > 1.001) continue; const r = (e2x * qx + e2y * qy + e2z * qz) * f; if (r > .0005 && r < best) { best = r; bi = i; if (all) { hitO.x = e1y * e2z - e1z * e2y; hitO.y = e1z * e2x - e1x * e2z; hitO.z = e1x * e2y - e1y * e2x; } } }
    }
    if (!all && this.bodies.length) for (let i = 0; i < n; i++) if (st[i] === 1) { this.at(i, q2); const r = Math.max(hs[i * 3], hs[i * 3 + 1], hs[i * 3 + 2]) * .8, X = q2.x - o.x, Y = q2.y - o.y, Z = q2.z - o.z, b = X * d.x + Y * d.y + Z * d.z, e = b * b - X * X - Y * Y - Z * Z + r * r; if (e < 0) continue; const t = b - Math.sqrt(e); if (t > 0 && t < best) { best = t; bi = i; } }
    return bi < 0 ? null : (hitO.t = best, hitO.i = bi, hitO.m = this, hitO);
  }
  /* 壊れ方 */
  put(i, k, x, y, z, w) { const a = (k * this.n + i) * 4, D = this.tx.image.data; D[a] = x; D[a + 1] = y; D[a + 2] = z; D[a + 3] = w; this.dirty = true; }
  hurt(i, a) { const D = this.tx.image.data, j = (2 * this.n + i) * 4; D[j] = Math.min(1, D[j] + a); D[j + 1] = 1; this.hot.add(i); this.dirty = true; }
  blast(p, r, o) {
    const a = this.L(p.x, p.y, p.z, tb), { lo, hi, c, hs, st, n } = this; for (let k = 0; k < 3; k++) if (a[k] < lo[k] - r && !this.bodies.length || a[k] > hi[k] + r) return false; const kick = Math.abs(o.kick ?? 1); let hit = 0;
    for (let i = 0; i < n; i++) {
      if (st[i] === 2) continue; const j = i * 3; let d, m = Math.max(hs[j], hs[j + 1], hs[j + 2]) * 2; if (st[i]) { this.at(i, q2); d = Math.max(0, q2.distanceTo(p) - m * .4); } else d = hyp(Math.max(0, Math.abs(a[0] - c[j]) - hs[j]), Math.max(0, Math.abs(a[1] - c[j + 1]) - hs[j + 1]), Math.max(0, Math.abs(a[2] - c[j + 2]) - hs[j + 2])); if (d >= r) continue;
      hit++; const dm = (1 - d / r) * r / Math.max(3, m) * 1.7; this.hp[i] -= dm; this.hurt(i, .25 + dm * .4); if (this.hp[i] <= 0) this.jobs.push({ t: d / 240, i, p: [p.x, p.y, p.z], r, k: kick });
    }
    if (hit) { // 当たると揺れ、細長いものはしだいに傾く
      const X = c, l = hyp(a[0], a[2]) || 1, s = Math.min(1, r / 40) * Math.min(1, this.slim / 5), w = this.wob; w[2] -= a[0] / l * s * 1.4 + (R() - .5) * s * .5; w[3] -= a[2] / l * s * 1.4 + (R() - .5) * s * .5; if (this.o.bell && !(this.bt > this.K.t)) { this.bt = this.K.t + 1.6; this.K.c.audio.bell?.(this.d || 0); }
      if (this.o.lean) { const L = this.lean, q = this.o.lean, e = .008 + Math.min(.03, r * .0012); L[0] += Math.sin(q) * e; L[1] += Math.cos(q) * e; if (hyp(L[0], L[1]) > .16 && !this.down) { this.down = 1; this.K.c.log(this.o.name + ' が倒れる！', 2, 0); this.K.c.audio.groan?.(this.d); for (let i = 0; i < n; i++) if (!st[i] && this.root[i]) this.jobs.push({ t: R() * .3, i, k: .3 }); } else if (R() < .5) this.K.c.audio.groan?.(this.d); }
      if (!this.touched) { this.touched = 1; this.calm(); }
    } return hit > 0;
  }
  calm() { this.lim = this.load(); for (let i = 0; i < this.n; i++) this.lim[i] = this.lim[i] * 2.7 + 6; } // 無傷のときの重さのかかり方を基準にする
  reach() { // 地面からたどれる順番
    const { st, n, nb, root } = this, D = this.ds ||= new Int16Array(n), Q = this.Q ||= new Uint16Array(n); D.fill(-1); let a = 0, b = 0; for (let i = 0; i < n; i++) if (!st[i] && root[i]) { D[i] = 0; Q[b++] = i; } while (a < b) { const i = Q[a++]; for (const e of nb[i]) { const j = e.a === i ? e.b : e.a; if (e.cut || st[j] || D[j] >= 0) continue; D[j] = D[i] + 1; Q[b++] = j; } } return b;
  }
  load() { const m = this.reach(), { Q, ds, nb, vol, n } = this, L = new Float32Array(n), S = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = vol[i] + 1; for (let k = m - 1; k >= 0; k--) { const i = Q[k]; if (!ds[i]) continue; let s = 0; for (const e of nb[i]) { const j = e.a === i ? e.b : e.a; if (!e.cut && !this.st[j] && ds[j] >= 0 && ds[j] < ds[i]) s += e.w; } if (!s) continue; S[i] = L[i] / s; for (const e of nb[i]) { const j = e.a === i ? e.b : e.a; if (!e.cut && !this.st[j] && ds[j] >= 0 && ds[j] < ds[i]) L[j] += L[i] * e.w / s; } } return S; }
  kill(i, p, k = 1, soft) { // かたまりを砕いて破片にする
    if (this.st[i] === 2) return; const { D, fx } = this.K.c, was = this.st[i]; this.at(i, q3); const X = q3.x, Y = q3.y, Z = q3.z, s = Math.max(this.hs[i * 3], this.hs[i * 3 + 1], this.hs[i * 3 + 2]) * 2, C = this.h.pal[this.dm[i]], v = this.vol[i] + 4; this.st[i] = 2; this.put(i, 0, 0, 0, 0, 0); this.left -= v; if (was) { const b = this.bod[i]; b.n--; } else this.open(i); this.solve = true; this.wake = 0;
    D.cost(this.o.yen * 1e8 * v / this.V); if (D.score) D.score.cells++; const B = this.K; let m = Math.min(B.bud, soft ? 3 : 6); B.bud -= m;
    for (; m > 0; m--) { const a = R() * 6.283, e = (5 + R() * 16) * k, dx = p ? X - p[0] : Math.cos(a), dy = p ? Y - p[1] : .3, dz = p ? Z - p[2] : Math.sin(a), l = hyp(dx, dy, dz) || 1, J = () => (R() - .5); D.chunk(X + J() * s * .7, Y + J() * s * .5, Z + J() * s * .7, dx / l * e + J() * 8, dy / l * e + 4 + R() * 8 * k, dz / l * e + J() * 8, Math.min(4.5, 1 + s * (.12 + R() * .2)), R() < .75 ? C : [118, 112, 104]); }
    if (B.puffs > 0 && R() < .75) { B.puffs--; fx.dust(X, Y, Z, Math.min(16, 3 + s * .8), C); }
  }
  open(i) { // 隣とのつながりを切り、切り口をふさぐ
    for (const e of this.nb[i]) if (!e.cut) { e.cut = 1; const j = e.a === i ? e.b : e.a; if (this.st[j] !== 2) this.face(j, i); }
  }
  face(j, i) { // j の、i に触れていた升目に断面を張る
    if (this.nq > MAXQ - 60) this.pack(); if (this.nq >= MAXQ) return; const [d0, d1, d2] = this.h.d, { bx, n, own, bits, h } = this, s = h.s; if (!this.wm) this.wound(); const B = a => bx[a * n + j], P = this.wp, A = this.wa, pal = h.pal[this.dm[j]], q0 = this.nq, sol = k => bits[k >> 3] >> (k & 7) & 1;
    const near = [0, 1, 2].map(a => [bx[a * n + i] <= B(a + 3) && bx[a * n + i] >= B(a + 3), bx[(a + 3) * n + i] === B(a)]);
    for (let ax = 0; ax < 3; ax++) for (let sd = 0; sd < 2; sd++) {
      if (!near[ax][sd ? 1 : 0]) continue; const u = (ax + 1) % 3, v = (ax + 2) % 3, e = sd ? B(ax) : B(ax + 3) - 1, f = sd ? e - 1 : e + 1; if (f < 0 || f >= h.d[ax]) continue; const p = [0, 0, 0];
      for (p[u] = Math.max(B(u), bx[u * n + i]); p[u] < Math.min(B(u + 3), bx[(u + 3) * n + i]); p[u]++) for (p[v] = Math.max(B(v), bx[v * n + i]); p[v] < Math.min(B(v + 3), bx[(v + 3) * n + i]); p[v]++) {
        p[ax] = e; const k0 = (p[0] * d1 + p[1]) * d2 + p[2]; if (!sol(k0)) continue; p[ax] = f; const k1 = (p[0] * d1 + p[1]) * d2 + p[2]; if (!sol(k1) || this.nq >= MAXQ) continue;
        for (let c = 0; c < 4; c++) { const a = [0, 0, 0]; a[ax] = sd ? e : e + 1; a[u] = p[u] + (c === 1 || c === 2 ? 1 : 0); a[v] = p[v] + (c > 1 ? 1 : 0); const o = (this.nq * 4 + c) * 4, g = (this.nq * 4 + c) * 8, H = Math.sin(a[0] * 12.9 + a[1] * 78.2 + a[2] * 37.7) * 43758.5, J = [H, H * 1.7, H * 2.3].map(t => (t - Math.floor(t) - .5) * .5); J[ax] += sd ? .2 : -.2; for (let t = 0; t < 3; t++) { P[o + t] = Math.max(0, Math.min(65535, ((a[t] + J[t]) * s + h.g[t] - h.o[t]) / h.q)); A[g + t] = t === ax ? (sd ? 129 : 127) : (J[t] * 90) & 255; } P[o + 3] = j; A[g + 3] = 235; A[g + 4] = pal[0] * .72 + 26; A[g + 5] = pal[1] * .7 + 22; A[g + 6] = pal[2] * .66 + 18; A[g + 7] = 9; }
        this.nq++;
      }
    }
    if (this.nq > q0) this.wn = Math.min(this.wn ?? 1e9, q0);
  }
  pack() { // なくなったかたまりの断面を捨てて詰める
    if (this.pk > this.K.t) return; this.pk = this.K.t + 1; const { wp: P, wa: A, st } = this; let k = 0; for (let i = 0; i < this.nq; i++) if (st[P[i * 16 + 3]] !== 2) { if (k !== i) { P.copyWithin(k * 16, i * 16, i * 16 + 16); A.copyWithin(k * 32, i * 32, i * 32 + 32); } k++; } this.nq = k; this.wn = 0;
  }
  wound() { // 断面の面。壊れてから初めて作る
    const P = this.wp = new Uint16Array(MAXQ * 16), A = this.wa = new Uint8Array(MAXQ * 32), g = this.wg = new THREE.BufferGeometry(), I = new Uint16Array(MAXQ * 6); for (let i = 0; i < MAXQ; i++) I.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); this.wb = [new THREE.InterleavedBuffer(P, 4), new THREE.InterleavedBuffer(new Int8Array(A.buffer), 8), new THREE.InterleavedBuffer(A, 8)]; this.geo(g, this.wb[0], this.wb[1], this.wb[2]); g.setIndex(new THREE.BufferAttribute(I, 1)); g.setDrawRange(0, 0); g.boundingSphere = this.g.boundingSphere; const m = this.wm = new THREE.Mesh(g, this.mt.m); m.receiveShadow = true; m.scale.copy(this.m.scale); m.rotation.copy(this.m.rotation); m.position.copy(this.m.position); m.frustumCulled = false; this.w.scene.add(m); m.updateMatrixWorld();
  }
  support() { // 支えを失ったひとまとまりを切り離して落とす。残った所も、重すぎれば時間差で折れる
    this.solve = false; const S = this.lim && this.load(), { n, st, ds, nb } = this; if (!S) return; const seen = this.sn2 ||= new Uint8Array(n); seen.fill(0);
    for (let i = 0; i < n; i++) if (!st[i] && ds[i] < 0 && !seen[i]) { const Q = [i]; seen[i] = 1; for (let a = 0; a < Q.length; a++) for (const e of nb[Q[a]]) { const j = e.a === Q[a] ? e.b : e.a; if (!e.cut && !st[j] && !seen[j]) { seen[j] = 1; Q.push(j); } } this.fallOff(Q); }
    let m = 0; if (!this.jobs.some(j => j.w)) for (let i = 0; i < n && m < 5; i++) if (!st[i] && ds[i] > 0 && S[i] > this.lim[i]) { this.jobs.push({ t: .12 + R() * .35, i, k: .4, w: 1 }); this.hurt(i, .4); m++; } if (m) this.K.c.audio.groan?.(this.d);
  }
  fallOff(Q) {
    const { c, vol } = this, C = new V3(), P = new V3(); let V = 0, np = 0, top = -1e9, bot = 1e9; for (const i of Q) { const v = vol[i] + 1, j = i * 3; C.x += c[j] * v; C.y += c[j + 1] * v; C.z += c[j + 2] * v; V += v; top = Math.max(top, c[j + 1]); bot = Math.min(bot, c[j + 1]); } C.divideScalar(V);
    for (const i of Q) if (c[i * 3 + 1] < bot + (top - bot) * .2 + 2) for (const e of this.nb[i]) { const j = e.a === i ? e.b : e.a; if (!this.st[j] || this.st[j] === 2 && this.hp[j] > -.4) { P.x += c[j * 3]; P.z += c[j * 3 + 2]; np++; } } // まだ粘っている側を軸に倒れる
    const D = new V3(np ? C.x - P.x / np : 0, 0, np ? C.z - P.z / np : 0); if (this.down) D.set(this.lean[0], 0, this.lean[1]).setLength(4); if (D.length() < .4) D.set(R() - .5, 0, R() - .5); const tall = top - bot, b = { Q, n: Q.length, n0: Q.length, C, q: new THREE.Quaternion(), t: new V3(), p: C.clone(), v: new V3(), a: new V3(D.z, 0, -D.x).normalize(), D: D.clone().normalize(), w: .02, tall, ang: 0, sl: tall > 25 && Q.length > 5 ? 1 : 0, hit: 0 };
    this.bod ||= []; for (const i of Q) { this.st[i] = 1; this.bod[i] = b; this.hp[i] = Math.min(this.hp[i], .6); } for (const i of Q) for (const e of this.nb[i]) { const j = e.a === i ? e.b : e.a; if (!e.cut && this.bod[j] !== b) { e.cut = 1; this.face(i, j); if (this.st[j] !== 2) this.face(j, i); } } this.bodies.push(b); if (Q.length > 8) this.K.c.audio.groan?.(this.d);
  }
  step(dt) {
    const K = this.K, { c, st, n } = this, W = this.w, wb = this.wob;
    if (this.jobs.length) { for (const j of this.jobs) j.t -= dt; const L = this.jobs.filter(j => j.t <= 0).slice(0, 26); if (L.length) { this.jobs = this.jobs.filter(j => !L.includes(j)); for (const j of L) this.kill(j.i, j.p, j.k); } }
    if (this.solve && (this.wake -= dt) <= 0) { this.support(); this.wake = .08; }
    for (const b of this.bodies) {
      const s = Math.min(1, b.ang * 1.6); b.w = Math.min(b.sl ? .85 : 1.6, b.w + dt * (b.sl ? .12 + s * .9 : 1.1)); if (b.sl && b.ang > 1.25) b.w *= Math.exp(-dt * 3.5); /* 横になったら回り続けない */ b.ang += b.w * dt; b.v.y -= G * dt * (b.sl ? .25 + .75 * Math.min(1, b.ang * 1.5) : 1); b.v.addScaledVector(b.D, dt * (b.sl ? 9 * Math.sin(Math.min(1.5, b.ang)) : 2)); b.p.addScaledVector(b.v, dt); b.q.setFromAxisAngle(b.a, b.ang); b.t.copy(b.C).applyQuaternion(b.q).negate().add(b.p);
      const h = this.h, tx = (b.t.x + q1.set(...h.o).applyQuaternion(b.q).x - h.o[0]) / h.q, ty = (b.t.y + q1.y - h.o[1]) / h.q, tz = (b.t.z + q1.z - h.o[2]) / h.q, [d0, d1, d2] = h.d; let br = 0; for (const i of b.Q) {
        if (st[i] !== 1) continue; this.put(i, 0, tx, ty, tz, 1); this.put(i, 1, b.q.x, b.q.y, b.q.z, b.q.w); if (br > 9) continue; const j = i * 3; q1.set(c[j], c[j + 1], c[j + 2]).applyQuaternion(b.q).add(b.t); const lx = q1.x, ly = q1.y, lz = q1.z, r = Math.min(this.hs[j], this.hs[j + 1], this.hs[j + 2]);
        const vx = Math.floor((lx - h.g[0]) / h.s), vy = Math.floor((ly - r - h.g[1]) / h.s), vz = Math.floor((lz - h.g[2]) / h.s); if (vx >= 0 && vy >= 0 && vz >= 0 && vx < d0 && vy < d1 && vz < d2) { const o = this.own[(vx * d1 + vy) * d2 + vz] - 1; if (o >= 0 && !st[o] && b.ang + -b.v.y * .02 > .1) { this.hp[o] -= .55; this.hurt(o, .3); if (this.hp[o] <= 0) this.kill(o, null, .5, 1); this.kill(i, null, .7, 1); br++; continue; } } // 残っている所にぶつかって砕ける
        this.W(lx, ly, lz, q2); if (q2.y - r > this.top0) continue; if (q2.y - r * .6 < W.heightAt(q2.x, q2.z)) { K.land(this, q2, r, b); this.kill(i, null, .9, 1); br++; }
      }
      if (br) { b.v.y *= .94; b.v.x *= .97; b.v.z *= .97; b.w *= .985; if (!b.hit) { b.hit = 1; K.c.audio.crush(Math.min(1, b.n0 / 40), this.d); } if ((b.hit += br) > 30 && !b.big) { b.big = 1; K.c.audio.mega?.(this.d); } }
    }
    if (this.bodies.length) this.bodies = this.bodies.filter(b => b.n > 0 && b.p.y > -400);
    if (this.nq && this.wn !== undefined) { const a = this.wn; this.wn = undefined; this.wb[0].addUpdateRange(a * 16, (this.nq - a) * 16); this.wb[1].addUpdateRange(a * 32, (this.nq - a) * 32); this.wb[2].addUpdateRange(a * 32, (this.nq - a) * 32); for (const b of this.wb) b.needsUpdate = true; this.wg.setDrawRange(0, this.nq * 6); }
    for (const i of this.hot) { const j = (2 * n + i) * 4 + 1, D = this.tx.image.data; D[j] -= dt * .9; if (D[j] <= 0) { D[j] = 0; this.hot.delete(i); } this.dirty = true; }
    if (wb[0] || wb[2] || wb[1] || wb[3] || this.o.lean) { const f = 9 / Math.sqrt(Math.max(1, this.H / 40)); for (let k = 0; k < 2; k++) { wb[k + 2] += (-wb[k] * f * f - wb[k + 2] * .8) * dt; wb[k] += wb[k + 2] * dt; if (Math.abs(wb[k]) + Math.abs(wb[k + 2]) < 1e-3) wb[k] = wb[k + 2] = 0; } const S = this.mt.u.uSway.value, a = Math.min(1, dt * 1.5), H = this.H / this.q; this.lx = (this.lx || 0) + (this.lean[0] - (this.lx || 0)) * a; this.lz = (this.lz || 0) + (this.lean[1] - (this.lz || 0)) * a; S.set((wb[0] / this.q + this.lx * H) , (wb[1] / this.q + this.lz * H), 1 / H); }
    if (this.dirty) { this.tx.needsUpdate = true; this.dirty = false; }
    const f = this.left / this.V; if (f < .62 && !this.half) { this.half = 1; K.c.log(this.o.name + ' 半壊', 1, 0); } if (f < .3 && !this.done) { this.done = 1; K.c.log(this.o.name + ' 全壊', 2, this.o.yen * 1e8); if (K.c.D.score) K.c.D.score.blds++; K.c.audio.mega?.(this.d); }
    this.m.frustumCulled = !this.bodies.length;
  }
  end() { for (const m of [this.m, this.wm]) if (m) { m.removeFromParent(); m.geometry.dispose(); } this.mt.m.dispose(); this.mt.d.dispose(); this.tx.dispose(); }
}

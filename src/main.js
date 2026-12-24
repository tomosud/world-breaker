import * as THREE from '../vendor/three.module.min.js';
import { U, skyMat, Post, simple } from './shaders.js';
import { World, Pool } from './world.js';
import { Destruction } from './destruct.js';
import { FX } from './fx.js';
import { Player } from './player.js';
import { Audio } from './audio.js';
import { WorldMap } from './map.js';
import { Traffic } from './traffic.js';
import { Street } from './street.js';
import { Sky } from './sky.js';
import { Dog } from './dog.js';

const $ = s => document.querySelector(s), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
const SPOTS = [
  ['東京タワー', 35.6574, 139.7462, 0], ['渋谷', 35.6572, 139.7015, 0], ['新宿', 35.6884, 139.6958, 90], ['大阪・梅田', 34.7000, 135.4935, 0], ['京都', 35.0030, 135.7690, 0],
  ['ニューヨーク', 40.7520, -73.9875, 160], ['パリ', 48.8560, 2.2995, 40], ['ロンドン', 51.5030, -0.1235, 60], ['ドバイ', 25.1925, 55.2745, 0], ['香港', 22.2855, 114.1580, 180], ['シンガポール', 1.2860, 103.8560, 280],
  ['上海', 31.2385, 121.4920, 90], ['シカゴ', 41.8840, -87.6240, 250], ['サンフランシスコ', 37.7890, -122.3970, 260], ['バルセロナ', 41.4010, 2.1740, 0], ['ローマ', 41.8905, 12.4945, 60], ['ギザ', 29.9775, 31.1370, 250], ['シドニー', -33.8622, 151.2108, 0], ['リオデジャネイロ', -22.9640, -43.1760, 0], ['グランドキャニオン', 36.0600, -112.1400, 0], ['マッターホルン', 46.0000, 7.7300, 230], ['富士山', 35.4400, 138.7600, 200]
];
const NW = 6, audio = new Audio(); let ST, SKY, DOG, slowmo = 0, cutP = null, cutG = null, yenS = 0, TR, alarm = 0, R, scene, cam, post, world, pool, D, fx, P, map, sun, hemi, sky, tod = 16.6, mode = 'menu', loc = null, loading = 0, wpn = 0, cool = 0, laser = false, dprK = 1, hit = 0, qual = localStorage.wbQuality || 'auto', combo = 0, comboT = 0, spawnTok = 0;
const key = {}, k = { jump: false }, mouse = { l: false }, shots = [], holes = []; let lastSpace = 0;

async function boot() {
  R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance', stencil: false }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; R.info.autoReset = false;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(62, 1, .8, 140000); post = new Post(R); sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMat); sky.frustumCulled = false; sky.renderOrder = 1; scene.add(sky);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi); sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 1.6; scene.add(sun, sun.target);
  const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json(); pool = new Pool(Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 3)), tj.tiles[0]);
  world = new World(scene, pool); world.eye = cam.position; fx = new FX(scene, world); D = new Destruction(world, fx, audio); P = new Player(scene, world); map = new WorldMap($('#map canvas'), pool, pick);
  TR = new Traffic(world, fx, audio, pool); ST = new Street(world, fx, audio, TR); TR.cost = ST.cost = y => D.cost(y); ST.mega = TR.mega = mega; DOG = new Dog(world, fx, audio, D); DOG.log = n => log(n, 2, 0); DOG.dent = (x, z) => dent(x, z, 5.5, 1.3); SKY = new Sky(world, fx, audio); SKY.cost = y => D.cost(y); SKY.mega = mega; SKY.chunk = (...a) => D.chunk(...a); SKY.cast = (o, d, m) => world.ray(o, d, m); SKY.log = n => log(n, 2, 1.6e10); D.onDent = (x, z, r) => dent(x, z, Math.min(42, r * .95), Math.min(1.4, .35 + r * .03)); D.onBlast = (p, r, o) => { TR.blast(p, r); ST.blast(p, r); SKY.blast(p, r); dig(p, r, o.dig); if (r > 4) alarm = Math.min(1.6, alarm + .25); }; D.onCrush = (...a) => TR.crush(...a); D.onBreak = broke; TR.boom = ST.boom = D.onGas = (p, r) => boom(new V3(p.x, p.y, p.z), r, 1.5);
  P.onSmash = (p, s, h) => { let r = Math.min(26, s < 45 ? 1.8 + s * .085 : 4 + s * .035); if (h.c) r = Math.max(r, Math.min(9, Math.sqrt(h.c.meta[h.i * 16 + 14]) / 5.2 * .72)); /* 必ず穴があく大きさ */ D.blast(p, r, { kick: .6 + s / 350 }); fx.ring(p, r * 2, [1, 1.1, 1.4], .35); D.shake = Math.max(D.shake, .45); audio.boom(r, 0); hit = 1; };
  P.hitFall = (o, u, m) => D.ray(o, u, m); P.onLand = (p, v) => { const r = Math.min(45, v * .22); boom(p, r, 2); };
  DOG.make(); addEventListener('resize', size); size(); setTime(tod); ui(); const h = location.hash.match(/^#(-?[\d.]+),(-?[\d.]+)/); if (h) go(+h[1], +h[2], '', 0); else { const s = SPOTS[0]; go(s[1], s[2], s[0], s[3]); } requestAnimationFrame(loop);
}
function size() { const w = innerWidth, h = innerHeight, base = qual === 'high' ? Math.min(devicePixelRatio, 1.6) : qual === 'low' ? .8 : Math.min(devicePixelRatio, 1.3), r = base * dprK; R.setPixelRatio(1); R.setSize(Math.round(w * r), Math.round(h * r), false); post.size(Math.round(w * r), Math.round(h * r), qual === 'low' ? 2 : 4); post.ao = qual !== 'low'; if (world) world.quality = qual === 'high' ? 1.25 : qual === 'low' ? .7 : 1; cam.aspect = w / h; cam.updateProjectionMatrix(); }
function setTime(h) {
  tod = (h + 24) % 24; const a = (tod - 6) / 12 * Math.PI, el = Math.sin(a) * 1.08, s = U.uSun.value, south = loc && loc.lat < 0 ? -1 : 1; s.set(Math.cos(a) * .95, Math.sin(el), south * (.35 + .3 * Math.abs(Math.sin(a)))).normalize(); const y = s.y; U.uNight.value = 1 - THREE.MathUtils.smoothstep(y, -.12, .1);
  const d = THREE.MathUtils.smoothstep(y, -.04, .4), up = THREE.MathUtils.smoothstep(y, -.05, .06), n = U.uNight.value; sun.color.setRGB(1, .52 + .44 * d, .26 + .62 * d); sun.intensity = 4.6 * up * (.65 + .35 * d); if (up < .02) { sun.color.setRGB(.55, .68, 1); sun.intensity = .32; }
  hemi.color.setRGB(.42 + .1 * (1 - d) - n * .3, .56 - n * .4, .86 - n * .55); hemi.groundColor.setRGB(.40 - n * .30, .36 - n * .27, .31 - n * .21); hemi.intensity = 2.15 * (1 - n * .45); $('#time').value = tod; $('#clock').textContent = $('#timeL').textContent = `${String(Math.floor(tod)).padStart(2, '0')}:${String(Math.floor(tod % 1 * 60)).padStart(2, '0')}`;
}
/* ---------- 時間の流れ：数秒ごとに少しずつ進める（夜は倍の速さ） ---------- */
const SHK = { off: 0, low: 1, high: 3 }; let shk = localStorage.wbShake in SHK ? localStorage.wbShake : 'low';
const FLOW = { off: 0, slow: 12, mid: 5, fast: 1.5 }; let flow = localStorage.wbFlow in FLOW ? localStorage.wbFlow : 'mid', flowT = 0;
function passTime(dt) { const s = FLOW[flow]; if (!s || (flowT += dt) < s) return; flowT = 0; setTime(tod + (U.uNight.value > .95 ? .5 : .25)); }
/* ---------- 壊した建物の名前 ---------- */
const TOWERS = [['東京タワー', 35.65858, 139.74543], ['エッフェル塔', 48.85826, 2.2945], ['東京スカイツリー', 35.71006, 139.8107]], done = new Set(), feed = [];
function tower(style, x, z) { if (style !== 5) return null; const q = world.ll(x, z); return TOWERS.find(t => Math.hypot((t[1] - q[0]) * 111000, (t[2] - q[1]) * 90000) < 120)?.[0] || null; }
let farT = 0;
function broke(B) {
  const x = B.ox + B.cx, z = B.oz + B.cz, fd = Math.hypot(x - cam.position.x, z - cam.position.z); if (fd > 220 && !(DOG.on && Math.hypot(x - DOG.p.x, z - DOG.p.z) < 260) && B.style !== 4 && performance.now() - farT > 90) { farT = performance.now(); const R = Math.min(170, Math.max(20, B.rad * 1.3, (B.y1 - B.gy || 0) * .55, fd * .05)), p = new V3(x, world.heightAt(x, z) + 4, z); fx.grand(p, R); audio.boom(R * .7, fd); } // 遠くの建物が壊れたら大爆発を見せる
  const tw = tower(B.style, x, z); if (B.style === 5) { if (!tw || done.has(tw)) return false; } combo++; comboT = 2.5;
  const p = tw ? { n: tw, strong: true } : world.poiIn(B.R, B.ox, B.oz, x, z, B.rad); if (p) { if (done.has(p.n)) return; done.add(p.n); if (done.size > 3000) done.clear(); log(p.strong ? p.n : `${p.n} の入る建物`, p.strong ? 2 : 1, B.worth()); }
  else { const [a, b] = world.placeName(x, z); log(`${a || b || loc.name || '名もなき場所'} の建物`, 0, B.worth()); }
}
function log(n, lv, y = 0) {
  const now = performance.now(), o = feed.find(f => f.n === n); if (o) { o.c++; o.y += y; o.t = now; } else { feed.push({ n, lv, y, c: 1, t: now }); if (feed.length > 7) { let i = feed.findIndex(f => !f.lv); feed.splice(i < 0 ? 0 : i, 1); } } log.d = 1;
}
function drawFeed() {
  const now = performance.now(); for (let i = feed.length - 1; i >= 0; i--) if (now - feed[i].t > (feed[i].lv ? 9000 : 5000)) { feed.splice(i, 1); log.d = 1; } if (!log.d) return; log.d = 0; const L = $('#log'); L.textContent = '';
  for (const f of feed) { const e = document.createElement('li'); e.className = 'lv' + f.lv; e.textContent = f.n; const s = document.createElement('span'); s.textContent = (f.c > 1 ? `${f.c}棟 ` : '') + (f.y ? `被害 約${fmt(f.y)}円` : ''); e.append(s); L.append(e); }
}
function target() { // 照準の先の建物名
  const h = aim(900).h; let n = h?.obj?.s.b ? h.obj.s.id + (h.obj.s.mega ? '（大爆発）' : '') : ''; if (h?.c) { const c = h.c, i = h.i, a = i * 16, x = c.meta[a + 4] + c.ox, z = c.meta[a + 5] + c.oz; n = tower(c.meta[a + 12], x, z) || world.poiIn(world.rings(c, i), c.ox, c.oz, x, z, c.meta[a + 6])?.n || ''; } $('#target').textContent = n;
}
async function go(lat, lon, name = '', yaw = 0) {
  const tok = ++spawnTok; lat = clamp(lat, -84, 84); lon = ((lon + 540) % 360) - 180; loc = { lat, lon, name }; D.reset(); fx.reset(); for (const s of shots) s.m.removeFromParent(); shots.length = 0; for (const h of holes) h.m.removeFromParent(); holes.length = 0; world.reset(lat, lon); TR.reset(lat, lon); ST.reset(); SKY.reset(); DOG.reset(); ST.m1 = 0; later.length = 0; slowmo = 0; cutP = cutG = null; feed.length = 0; log.d = 1; done.clear(); alarm = 0; setTime(tod);
  U.uSnow.value = Math.max(-300, 5300 - Math.pow(Math.abs(lat) / 70, 1.7) * 5300) * (Math.abs(lat) < 25 ? 1 : .88); P.p.set(0, 0, 0); P.v.set(0, 0, 0); P.yaw = -yaw * Math.PI / 180; P.g.rotation.y = P.yaw; P.pitch = -.06; P.fly = false; loading = performance.now(); $('#load').classList.add('on'); $('#loadName').textContent = name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  history.replaceState(null, '', `#${lat.toFixed(5)},${lon.toFixed(5)}`); const wait = f => new Promise(r => { const t = setInterval(() => { if (tok !== spawnTok || f() || performance.now() - loading > 25000) { clearInterval(t); r(); } }, 80); });
  const ground = (z = 14) => [...world.tiles.values()].some(t => t.z >= z && t.mesh && t.x0 <= 0 && t.z0 <= 0 && t.x0 + t.size > 0 && t.z0 + t.size > 0); await wait(() => ground()); if (tok !== spawnTok) return; P.p.y = world.heightAt(0, 0) + 30;
  await wait(() => { const s = world.k / 65536; let n = 0; for (const c of world.cells.values()) if (c.meta && c.level && Math.hypot(c.ox + s / 2, c.oz + s / 2) < s * 1.6) n++; return n >= 7 && ground(16) && (world.pending < 40 || performance.now() - loading > 4500); }); /* 足元がそろえば、遠くは歩きながら読み込む */ if (tok !== spawnTok) return;
  // 建物に埋まらない場所を探して降り立つ
  let bx = 0, bz = 0; for (let r = 0, a = 0; r < 160; r += 1.5, a += 2.4) { const x = Math.cos(a) * r, z = Math.sin(a) * r; let ok = true; for (const [c, i] of world.near(x, z, 3)) if (D.touches(c, i, { x, y: world.heightAt(x, z) + 1, z, r: 3 })) { ok = false; break; } if (ok) { bx = x; bz = z; break; } }
  P.p.set(bx, world.heightAt(bx, bz) + .1, bz); P.nearAt.set(1e9, 0, 0); P.v.set(0, 0, 0); loading = 0; $('#load').classList.remove('on');
}
function boom(p, r, kick = 1.2, hue = 0) { const d = p.distanceTo(cam.position); D.blast(p, r, { kick }); fx.explode(p, r, hue ? 1 : 0, d); const g = world.heightAt(p.x, p.z); if (p.y - g < r * .7 && world.wet(p.x, p.z)) for (let i = 0; i < 14; i++) fx.puff(p.x + (Math.random() - .5) * r, g + 1, p.z + (Math.random() - .5) * r, (Math.random() - .5) * r * .5, r * (.7 + Math.random()), (Math.random() - .5) * r * .5, r * .22, r * .2, 1.6, .75, .85, .92, .6); D.shake = Math.max(D.shake, Math.min(1.1, r / 26) * 90 / (90 + d)); audio.boom(r, d); if (d < r * 3) hit = Math.max(hit, .7); }
/* ---------- 地面の被害と大爆発 ---------- */
const later = [];
function dent(x, z, r, dep) { if (r < 1.2 || world.wet(x, z)) return; world.crater(x, z, r, dep); ST.settle(x, z, r * 1.8); for (const [c, i] of world.near(x, z, r)) if (c.broken[i]?.left) D.check.add(c.broken[i]); D.kick(x, z, r * 1.2); D.cost(r * r * 3.14 * 6e4); }
function dig(p, r, k = .31) { if (!k || r < 3) return; const dy = Math.max(0, p.y - world.heightAt(p.x, p.z)); if (dy > r * .8) return; const R = Math.sqrt(r * r - dy * dy) * .85; dent(p.x, p.z, R, R * k); }
function mega(p, r, name) {
  const c = new V3(p.x, p.y, p.z), g = world.heightAt(p.x, p.z), d = c.distanceTo(cam.position), J = s => (Math.random() - .5) * s; log(`${name} 大爆発`, 2, 0); slowmo = .75; alarm = 1.6; boom(c, r, 2.6); audio.mega(d); hit = 1; D.shake = Math.max(D.shake, 1.5 * 260 / (260 + d)); fx.flash(c, r * 3, [6, 3, 1.2]);
  const far = d > r * 4, wide = d > r * 1.7; if (wide) fx.grand(new V3(p.x, g + 2, p.z), Math.max(r * 1.5, d * .07)); // キノコ雲は板 1 枚で済ませる。すぐ近くだけ煙の粒で作る
  if (!far) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; fx.puff(p.x + Math.cos(a) * r * .4, g + 3, p.z + Math.sin(a) * r * .4, Math.cos(a) * r * 1.5, 2, Math.sin(a) * r * 1.5, 7, 6, 2.2, .42, .38, .33, .35); } // 地を這う土煙
  if (!wide) for (let t = 0; t < 16; t++) later.push({ t: .1 + t * .13, f: () => { const y = g + 12 + t * r * .13; for (let i = 0; i < 3; i++) fx.puff(p.x + J(r * .22), y, p.z + J(r * .22), J(8), r * .3, J(8), r * .16, 5, 1.1, 8, 3.6, 1.4, .8, 1); if (t & 1) fx.puff(p.x + J(r * .3), y, p.z + J(r * .3), J(6), r * .34, J(6), r * .16, 5, 2.6, .16, .145, .135, .45); if (t > 8) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.3; fx.puff(p.x, y + r * .2, p.z, Math.cos(a) * r * .55, J(9), Math.sin(a) * r * .55, r * .26, 7, 4.5, .2, .18, .165, .55); } } });
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.3, q = r * (.65 + Math.random() * .5); later.push({ t: .25 + Math.random() * 1.3, f: () => { const x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; boom(new V3(x, world.heightAt(x, z) + 4, z), 13 + Math.random() * 9, 1.4); } }); }
}
function bounce(s, q, u, sp) { // プラズマ弾：当たった面の向きを近くの 2 点から求め、少し乱して跳ね返す
  const J = k => (Math.random() - .5) * k, a = new V3().crossVectors(u, Math.abs(u.y) > .9 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), b = new V3().crossVectors(a, u), o = q.clone().addScaledVector(u, -4), P = [a, b].map(e => { const w = o.clone().addScaledVector(e, .6), h = cast(w, u, 9); return h ? w.addScaledVector(u, h.t).sub(q) : null; });
  let n = P[0] && P[1] ? new V3().crossVectors(P[0], P[1]).normalize() : u.clone().negate(); if (n.dot(u) > 0) n.negate(); if (!(n.dot(u) < -.05)) n = u.clone().negate();
  const v = u.clone().addScaledVector(n, -2 * u.dot(n)).add(new V3(J(.7), J(.5) + .08, J(.7))).normalize(), k = v.dot(n); if (k < .15) v.addScaledVector(n, .15 - k).normalize();
  s.v.copy(v).multiplyScalar(Math.max(170, sp * .8)); s.m.position.copy(q).addScaledVector(n, 1.5); s.bn--; s.hop = 1; s.r = Math.max(6, s.r - .7); s.t = Math.max(s.t, 3.5);
}
function bigBomb(p, r) { // 街区ごと吹き飛ばす爆弾。クレーターは浅めにして、爆風は地を這わせる
  const d = p.distanceTo(cam.position), g = world.heightAt(p.x, p.z); D.blast(p, r, { kick: 1.7, dig: .09 }); if (d > r * .8) fx.grand(new V3(p.x, g + 2, p.z), Math.max(r * .8, d * .07)); else fx.explode(p, 40, 0, 0); fx.flash(p, r * 1.6, [6, 3, 1.2]);
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, c = Math.cos(a), s = Math.sin(a), x = p.x + c * r * .3, z = p.z + s * r * .3; fx.puff(x, world.heightAt(x, z) + 4, z, c * r * .9, 3, s * r * .9, 9, 7, 1.8, .46, .41, .35, .5); }
  D.shake = Math.max(D.shake, 1.2 * 200 / (200 + d)); audio.mega(d); hit = Math.max(hit, d < r * 2 ? .7 : 0);
}
/* ---------- レーザー：前フレームの向きから今の向きまでを一枚の面として切る ---------- */
function cut(dt) {
  const d = P.dir, o = cam.position.clone().addScaledVector(d, P.camD + .3), gt = world.groundRay(o, d, 2500), h = cast(o, d, 2500), first = h ? h.t : 2500, len = Math.min(gt, first + 260), end = o.clone().addScaledVector(d, len), hp = o.clone().addScaledVector(d, first), w = 1 + first / 260;
  fx.setBeam(P.hand(), end, true, w); if (h?.obj && h.obj.t === null) h.obj.t = .12; const d0 = cutP ? cutP.sub(o).normalize() : d.clone(); if (d0.dot(d) < .3) d0.copy(d); D.slice(o, d0, d.clone(), len); 
  if (h?.sky) SKY.touch(h.sky); const hot = q => { fx.puff(q.x, q.y, q.z, 0, 2, 0, .5 * w, 2.4, .28, 12, 6, 4, .9, 1); }; if (h) { hot(hp); fx.flash(hp, 8 + w * 2, [9, 3, 4]); if (Math.random() < .5) fx.puff(hp.x, hp.y, hp.z, Math.random() * 4 - 2, 4, Math.random() * 4 - 2, .7 * w, 2, 1.4, .17, .16, .15, .4); D.shake = Math.max(D.shake, .1); }
  if (gt < 2500 && len >= gt - .01) { // 地面に一本の溝を残す
    const R = Math.min(4, 1.05 + gt / 230), g0 = cutG, L = g0 ? Math.hypot(end.x - g0.x, end.z - g0.z) : 0; if (!g0) cutG = end.clone(); else if (L > 420) cutG = end.clone(); else if (L > R * .7) {
      if (!world.wet(end.x, end.z)) { world.crater(g0.x, g0.z, R, R * .55, end.x, end.z); D.cost(L * R * 1.2e5); } const n = Math.min(8, Math.ceil(L / 7)); for (let i = 1; i <= n; i++) { const q = g0.clone().lerp(end, i / n); q.y = world.heightAt(q.x, q.z) + .5; TR.blast(q, 2.6); ST.blast(q, 2.2); world.fellTrees(q.x, q.z, 2.6, (x, y, z) => { D.score.trees++; D.cost(3e5); D.chunk(x, y + 3, z, Math.random() * 6 - 3, 5, Math.random() * 6 - 3, 1.1, [70, 104, 48]); }); hot(q); } cutG = end.clone(); }
  } else cutG = null;
  cutP = o.clone().addScaledVector(d, Math.max(60, first));
}
function cast(o, d, max) { let h = world.ray(o, d, max); h = D.ray(o, d, h ? h.t : max) || h; h = ST.ray(o, d, h ? h.t : max) || h; return SKY.ray(o, d, h ? h.t : max) || h; }
function aim(max = 4000) { const d = P.dir, o = cam.position.clone().addScaledVector(d, P.camD + .3), h = cast(o, d, max); return { p: o.addScaledVector(d, h ? h.t : max), h }; }
let bombMat = null; const BOMB = new THREE.LatheGeometry([[0, -1.1], [.2, -.95], [.42, -.4], [.42, .35], [.16, 1], [.5, 1.3], [.5, 1.6], [0, 1.45]].map(([x, y]) => new THREE.Vector2(x, y)), 10).rotateX(-Math.PI / 2);
function fire(dt) {
  cool -= dt; laser = false; if (!mouse.l || mode !== 'play' || loading) return; if (wpn === 1) { laser = true; P.cast = 1; return; } if (cool > 0) return; P.cast = 1; if (wpn === 5) { cool = .5; dog(); return; } const a = aim();
  if (wpn === 0) { cool = .17; const o = P.hand(), m = fx.orb([3, 6, 16], .3); m.position.copy(o); shots.push({ m, v: a.p.clone().sub(o).normalize().multiplyScalar(420).add(P.v), t: 0, r: 9, bn: 3 + (Math.random() * 3 | 0) }); audio.shot(); }
  else if (wpn === 4) { cool = .9; const m = new THREE.Group(), b = new THREE.Mesh(BOMB, bombMat ||= simple({ color: 0x23282c }, '', 'bomb')); b.castShadow = true; m.add(b); scene.add(m); m.position.copy(P.p); m.position.y += P.fly ? -.6 : 1.7; const v = P.v.clone(); if (P.fly) v.y -= 6; else v.addScaledVector(P.dir, 34).add(new V3(0, 9, 0)); shots.push({ m, v, t: 0, r: 110, bomb: 1 }); audio.drop(); } // 進む勢いのまま落ちる
  else if (wpn === 2) { cool = 1.1; const s = new V3((Math.random() - .5) * 500, 900, (Math.random() - .5) * 500).add(a.p), m = fx.orb([16, 7, 2.5], 9); m.position.copy(s); shots.push({ m, v: a.p.clone().sub(s).normalize().multiplyScalar(620), t: 0, r: 46, met: 1 }); audio.whoosh(); }
  else { cool = 2.2; const p = a.p.clone(); p.y += 12; const m = fx.orb([0, 0, 0], 5); m.children[0].material.blending = THREE.NormalBlending; const h = new THREE.Mesh(fx.sph, fx.shell.clone()); h.material.uniforms.c.value.setRGB(2.4, 1.2, 5); h.scale.setScalar(7.5); m.add(h); m.position.copy(p); holes.push({ m, p, t: 0, n: 0, a: { x: p.x, y: p.y, z: p.z, r: 150, f: 95 } }); D.attract.push(holes.at(-1).a); audio.whoosh(); }
}
function dog() { if (mode === 'play' && !loading) DOG.call(P.p, P.dir); }
function weapons(dt) {
  fire(dt);
  if (laser) cut(dt); else { fx.setBeam(0, 0, false); cutP = cutG = null; }
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; if (s.bomb) { s.v.y -= 24 * dt; s.m.lookAt(s.m.position.clone().add(s.v)); } if (s.hop) s.v.y -= 55 * dt; const sp = s.v.length(), u = s.v.clone().divideScalar(sp), st = sp * dt, h = cast(s.m.position, u, st + .5); s.t += dt; if (s.met) for (let q = 0; q < 3; q++) { const f = Math.random(); fx.puff(s.m.position.x + s.v.x * dt * f, s.m.position.y + s.v.y * dt * f, s.m.position.z + s.v.z * dt * f, (Math.random() - .5) * 20, 0, (Math.random() - .5) * 20, 9, 9, .5 + Math.random() * .4, 8, 4, 2, .8, 1); } else if (s.bomb) { if (Math.random() < .4) fx.puff(s.m.position.x, s.m.position.y, s.m.position.z, 0, 0, 0, .5, 1, .6, .3, .3, .3, .25); } else if (Math.random() < .7) fx.puff(s.m.position.x, s.m.position.y, s.m.position.z, 0, 0, 0, .5, .3, .22, 2, 4, 10, .7, 1); if (h || s.t > (s.bomb ? 30 : 7)) { if (h) { const q = s.m.position.clone().addScaledVector(u, h.t); s.bomb ? bigBomb(q, s.r) : boom(q, s.r, s.met ? 2 : 1.2, s.met ? 0 : 1); if (s.bn > 0) { bounce(s, q, u, sp); continue; } } s.m.removeFromParent(); if (!s.bomb) s.m.children[0].material.dispose(); shots.splice(i, 1); } else s.m.position.addScaledVector(s.v, dt); }
  for (let i = holes.length - 1; i >= 0; i--) { const h = holes[i]; h.t += dt; const g = Math.min(1, h.t * 1.5), pu = 1 + Math.sin(h.t * 22) * .05; h.m.scale.setScalar(g * pu * (1 + h.t * .25)); if (h.t > h.n * .2 && h.t < 4) { h.n++; D.blast(h.p, 9 + h.t * 9, { kick: -.35 }); D.shake = Math.max(D.shake, .3); const a = Math.random() * 6.3, r = 40; for (let q = 0; q < 3; q++) fx.puff(h.p.x + Math.cos(a + q * 2) * r, h.p.y + Math.random() * 14 - 7, h.p.z + Math.sin(a + q * 2) * r, -Math.cos(a + q * 2 - .7) * 52, 0, -Math.sin(a + q * 2 - .7) * 52, 6, -2.5, 1.1, 1.6, .8, 4, .5, 1); } if (h.t > 4.2) { D.attract.splice(D.attract.indexOf(h.a), 1); h.m.removeFromParent(); holes.splice(i, 1); boom(h.p, 40, 2.2, 1); } }
}

/* ---------- ゲームパッド ---------- */
const pb = {}, DIR = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3, KeyD: 4, ArrowRight: 4 }; let padFire = false, dirT = 0, dirOff = 0, dash = false, lastDir = 0, lastDirT = 0;
function pad(dt) {
  k.ax = k.az = undefined; const g = navigator.getGamepads?.().find?.(q => q && q.mapping === 'standard'); if (!g || mode !== 'play') { if (padFire) { padFire = mouse.l = false; } return; } const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86, x = dz(g.axes[0]), y = dz(g.axes[1]), B = i => g.buttons[i]?.pressed, on = i => { const v = B(i), r = v && !pb[i]; pb[i] = v; return r; };
  if (x || y) { k.ax = x; k.az = -y; } const c = v => v * Math.abs(v); P.look(c(dz(g.axes[2])) * 3.4 * dt, c(dz(g.axes[3])) * 2.4 * dt); k.pup = B(0); k.pdown = B(1); k.pb = B(6) || B(10); if (on(0)) k.jump = true; if (on(3)) fly(); if (on(5)) setW((wpn + 1) % NW); if (on(4)) setW((wpn + NW - 1) % NW); if (B(7) || padFire) { padFire = mouse.l = !!B(7); }
}
function fly() { P.fly = !P.fly; if (P.fly) { P.v.y = Math.max(P.v.y, 9); P.ground = false; audio.whoosh(); } }
/* ---------- 画面とフレーム ---------- */
let last = 0, fr = 0, acc = 0, cnt = 0, slow = 0, hudT = 0, orbit = 0; const sunS = new THREE.Vector2(), tmp = new V3();
function loop(t) { requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (raw > .5 || raw <= 0) return; tick(Math.min(raw, .05), raw); }
function tick(dt, raw = dt) {
  fr++; const play = mode === 'play' && !loading; U.uTime.value += dt; if (slowmo > 0) { slowmo -= dt; dt *= .3; } for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f(); pad(dt);
  k.f = key.KeyW || key.ArrowUp; k.b = key.KeyS || key.ArrowDown; k.l = key.KeyA || key.ArrowLeft; k.r = key.KeyD || key.ArrowRight; const mv = k.f || k.b || k.l || k.r || Math.hypot(k.ax || 0, k.az || 0) > .9; if (mv && play) { dirT += dt; dirOff = 0; } else if ((dirOff += dt) > .18 || !play) { dirT = 0; dash = false; } k.boost = key.ShiftLeft || key.ShiftRight || k.pb || dash || dirT > 1.1; /* 2 度押しか長押しで加速 */ k.up = key.Space || k.pup; k.down = key.KeyC || key.ControlLeft || k.pdown; k.pup = k.pdown = k.pb = false;
  if (play) { P.step(dt, k); P.camera(cam, dt, D.shake); } else if (!loading) { orbit += dt * .05; P.pose(dt, {}, 0, 0); const h = P.p.y, r = 210, x = P.p.x + Math.cos(orbit) * r, z = P.p.z + Math.sin(orbit) * r; if (mode === 'menu') { cam.position.set(x, Math.max(world.heightAt(x, z) + 25, h + 125), z); cam.lookAt(P.p.x, h + 45, P.p.z); cam.fov = 58; cam.updateProjectionMatrix(); } } else { cam.position.set(P.p.x, P.p.y + 40, P.p.z); }
  world.eye = cam.position; cam.getWorldDirection(tmp); if (fr % 4 === 0) { const f = play ? P.v.clone().multiplyScalar(1.2).clampLength(0, 900) : new V3(); world.go = P.v; world.update(cam.position.clone().addScaledVector(f, 1), tmp.x, tmp.z); } world.flush();
  if (!loading) { TR.step(dt, P.p, P.v, tmp); SKY.step(dt, P.p, play ? P.v : tmp.clone().multiplyScalar(0), U.uNight.value); ST.dens = qual === 'low' ? .5 : 1; ST.step(dt, P.p, P.v); alarm = Math.max(0, alarm - dt * .035); audio.city(play ? TR.stat.near : 0, play ? TR.stat.crowd : 0, Math.max(0, cam.position.y - U.uGround.value), play ? alarm : 0, TR.left && loc.lat > 24 && loc.lon > 122, dt); }
  if (play) passTime(raw); weapons(dt); if (!loading) DOG.step(dt, P.p, P.v, P.dir); D.step(dt); fx.step(dt, cam.position); D.shake = Math.max(0, D.shake - dt * 1.5); hit = Math.max(0, hit - dt * 2.5); audio.step(play ? P.v.length() : 0, P.fly, laser, D.shake);
  U.uGround.value = world.heightAt(cam.position.x, cam.position.z); const alt = Math.max(0, cam.position.y - U.uGround.value); U.uFog.value = 1 / 16000;
  // 影：カメラ前方を中心に、高度に応じて範囲を広げる
  if (fr % 2 === 0 || D.shake > .3) { const r = clamp(150 + alt * 1.5, 170, 1500) * (qual === 'low' ? .7 : 1), s = sun.shadow.camera, c = tmp.clone(); c.y = 0; c.normalize().multiplyScalar(r * .62).add(cam.position); c.y = world.heightAt(c.x, c.z); const L = U.uSun.value.y > .0 ? U.uSun.value.clone() : new V3(-U.uSun.value.x, .8, -U.uSun.value.z).normalize(); if (L.y < .12) { L.y = .12; L.normalize(); }
    if (Math.abs(s.right - r) > r * .06) { s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 6000; s.updateProjectionMatrix(); sun.shadow.normalBias = r / 1024 * 1.7; sun.shadow.bias = -.00012; } const px = s.right * 2 / 2048, X = new V3().crossVectors(new V3(0, 1, 0), L).normalize(), Y = new V3().crossVectors(L, X), a = c.dot(X), b = c.dot(Y); c.addScaledVector(X, Math.round(a / px) * px - a).addScaledVector(Y, Math.round(b / px) * px - b); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(L, 3000); R.shadowMap.needsUpdate = true; }
  cam.updateMatrixWorld(); const sp = tmp.copy(U.uSun.value).multiplyScalar(1000).add(cam.position).project(cam); sunS.set(sp.x * .5 + .5, sp.y * .5 + .5); const front = cam.getWorldDirection(new V3()).dot(U.uSun.value), ry = front > 0 ? .55 * THREE.MathUtils.smoothstep(front, .2, .75) * THREE.MathUtils.smoothstep(U.uSun.value.y, -.05, .05) : 0;
  R.info.reset(); post.render(scene, cam, { time: U.uTime.value, sun: sunS, ray: ry, hit, spd: play && P.fly ? clamp((P.v.length() - 120) / 450, 0, 1) : 0 });
  acc += raw; cnt++; if (acc > 1) { const f = cnt / acc; $('#fps').textContent = Math.round(f); acc = cnt = 0; if (qual === 'auto' && !loading && document.hasFocus()) { slow = f < 42 ? slow + 1 : f > 57 ? slow - .34 : slow; if (slow >= 3 && dprK > .55) { dprK = Math.max(.55, dprK - .12); slow = 0; size(); } else if (slow <= -4 && dprK < 1) { dprK = Math.min(1, dprK + .08); slow = 0; size(); } slow = clamp(slow, -4, 3); } }
  comboT -= dt; if (comboT < 0) combo = 0; yenS += (D.score.yen - yenS) * (1 - Math.exp(-dt * 6)); if ((D.gainT -= dt) < 0) D.gain = 0; if ((hudT -= dt) < 0) { hudT = .15; hud(); }
}
const fmt = n => n >= 1e12 ? (n / 1e12).toFixed(2) + '兆' : n >= 1e8 ? (n / 1e8).toFixed(2) + '億' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : Math.round(n).toLocaleString();
function hud() {
  const s = D.score; $('#blds').textContent = s.blds.toLocaleString(); $('#yen').textContent = fmt(yenS); $('#gain').textContent = D.gain > 1e4 ? `+${fmt(D.gain)}円` : ''; $('#gain').classList.toggle('on', D.gain > 1e4); if (loading) { $('#loadBar').style.transform = `scaleX(${Math.min(1, [...world.tiles.values()].filter(t => t.mesh).length / 45 + .05)})`; return; }
  drawFeed(); $('#wpn').classList.toggle('dog', !!DOG?.on); if (mode === 'play') target();
  const [a, b] = world.placeName(P.p.x, P.p.z), q = world.ll(P.p.x, P.p.z); $('#place').textContent = a || loc.name || b || '名もなき場所'; $('#place2').textContent = b && b !== a ? b : ''; $('#ll').textContent = `${Math.abs(q[0]).toFixed(4)}°${q[0] < 0 ? 'S' : 'N'} ${Math.abs(q[1]).toFixed(4)}°${q[1] < 0 ? 'W' : 'E'}`; $('#alt').textContent = Math.max(0, Math.round(P.p.y - world.heightAt(P.p.x, P.p.z))); $('#spd').textContent = Math.round(P.v.length() * 3.6); $('#fly').classList.toggle('on', P.fly); $('#combo').textContent = combo > 2 ? `${combo} 連鎖` : ''; $('#combo').classList.toggle('on', combo > 2);
  if (Math.hypot(P.p.x, P.p.z) > 120000) { const y = P.p.y - world.heightAt(P.p.x, P.p.z), v = P.v.clone(), yw = P.yaw, pt = P.pitch; go(q[0], q[1]).then(() => { P.p.y += y; P.v.copy(v); P.yaw = yw; P.pitch = pt; P.fly = true; }); }
}

/* ---------- UI ---------- */
let picked = null; function pick(lat, lon) { picked = [lat, lon]; $('#goPin').hidden = false; $('#goPin').textContent = `ここへ降り立つ（${lat.toFixed(3)}, ${lon.toFixed(3)}）`; }
function setMode(m) { mode = m; document.body.dataset.mode = m; map.open = false; if (m === 'map') { const q = world.ll(P.p.x, P.p.z); $('#goPin').hidden = true; map.show(q[0], q[1]); } if (m !== 'play') { document.exitPointerLock?.(); for (const q in key) key[q] = false; mouse.l = false; } }
function play() { audio.start(); setMode('play'); try { const r = $('#c').requestPointerLock(); r?.catch?.(() => { }); } catch { } }
function setW(i, now) { wpn = i; if (now && i === 5) dog(); /* 犬は選んだ時点で走り出す */ document.querySelectorAll('#wpn button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); audio.ui(); }
async function search(q) {
  const m = q.match(/^\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*$/); if (m) return [{ n: `${m[1]}, ${m[2]}`, lat: +m[1], lon: +m[2] }];
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ja&q=${encodeURIComponent(q)}`); if (!r.ok) throw new Error(r.status); return (await r.json()).map(p => ({ n: p.name || p.display_name.split(',')[0], s: p.display_name, lat: +p.lat, lon: +p.lon }));
}
function ui() {
  const L = $('#spots'); for (const s of SPOTS) { const b = document.createElement('button'); b.textContent = s[0]; b.onclick = () => { go(s[1], s[2], s[0], s[3]); play(); }; L.append(b); }
  const land = [[34, 50, -5, 40], [30, 45, 128, 142], [30, 46, -122, -72], [-35, -20, -60, -43], [8, 28, 72, 88], [22, 40, 104, 121], [-37, -33, 138, 151], [5, 15, -5, 8], [-8, -6, 106, 112]]; $('#rand').onclick = async () => { const b = land[Math.random() * land.length | 0], la = b[0] + Math.random() * (b[1] - b[0]), lo = b[2] + Math.random() * (b[3] - b[2]); play(); let q = [la, lo, '']; try { const [x, y] = [(lo / 360 + .5) * 64 | 0, (.5 - Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) / (2 * Math.PI)) * 64 | 0], r = await pool.call(pool.pick(6, x, y), { op: 'map', z: 6, x, y, res: 64 }), c = r.places.filter(p => /city|town/.test(p.c)); r.bmp.close(); if (c.length) { const p = c[Math.random() * c.length | 0]; q = [Math.atan(Math.sinh(Math.PI * (1 - 2 * p.y))) * 180 / Math.PI, p.x * 360 - 180, p.n]; } } catch { } go(...q, Math.random() * 360); };
  const res = $('#res'); $('#search').onsubmit = async e => { e.preventDefault(); const q = $('#q').value.trim(); if (!q) return; res.textContent = '検索中…'; try { const r = await search(q); res.textContent = r.length ? '' : '見つかりませんでした。別の表記でお試しください。'; for (const p of r) { const b = document.createElement('button'), a = document.createElement('b'), s = document.createElement('span'); a.textContent = p.n; s.textContent = p.s || ''; b.append(a, s); b.onclick = () => { res.textContent = ''; go(p.lat, p.lon, p.n); play(); }; res.append(b); } } catch { res.textContent = '検索に接続できませんでした。地図から場所を選ぶこともできます。'; } };
  $('#start').onclick = play; $('#openMap').onclick = () => setMode('map'); $('#closeMap').onclick = () => setMode('menu'); $('#goPin').onclick = () => { go(...picked); play(); }; $('#zi').onclick = () => map.zoom(1); $('#zo').onclick = () => map.zoom(-1); $('#time').oninput = e => setTime(+e.target.value);
  P.shk = SHK[shk]; $('#shake').value = shk; $('#shake').onchange = e => { shk = localStorage.wbShake = e.target.value; P.shk = SHK[shk]; }; $('#flow').value = flow; $('#flow').onchange = e => { flow = localStorage.wbFlow = e.target.value; flowT = 0; }; $('#qual').value = qual; $('#qual').onchange = e => { qual = localStorage.wbQuality = e.target.value; dprK = 1; size(); }; $('#mute').onclick = () => { $('#mute').textContent = audio.mute() ? '音 オン' : '音 オフ'; }; document.querySelectorAll('#wpn button').forEach((b, i) => b.onclick = () => setW(i, true));
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play') setMode('menu'); });
  addEventListener('mousemove', e => { if (mode !== 'play' || (!document.pointerLockElement && !(e.buttons & 3))) return; const s = .0021 * cam.fov / 70; P.look(clamp(e.movementX, -150, 150) * s, clamp(e.movementY, -150, 150) * s); });
  $('#c').addEventListener('mousedown', e => { if (mode !== 'play') return; if (!document.pointerLockElement) { try { $('#c').requestPointerLock()?.catch?.(() => { }); } catch { } } if (e.button === 0) mouse.l = true; if (e.button === 2) setW((wpn + 1) % NW); }); addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; }); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (mode === 'play') P.dist = clamp(P.dist * (1 + e.deltaY * .0012), 2.5, 40); });
  addEventListener('keydown', e => { if (e.target.matches('input,select')) return; if (mode === 'map' && (e.code === 'Escape' || e.code === 'KeyM')) return setMode('menu'); if (mode === 'menu') { return; } if (mode !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; key[e.code] = true; const dk = DIR[e.code]; if (dk) { const n = performance.now(); if (dk === lastDir && n - lastDirT < 300) dash = true; lastDir = dk; lastDirT = n; }
    if (e.code === 'Space') { const n = performance.now(); if (n - lastSpace < 320) { fly(); lastSpace = 0; } else { lastSpace = n; k.jump = true; } } if (e.code === 'KeyF') fly(); if (/^Digit[1-6]$/.test(e.code)) setW(+e.code[5] - 1, true); if (e.code === 'KeyM') setMode('map'); if (e.code === 'KeyT') setTime(tod + 1); if (e.code === 'KeyR') { const s = tod; setTime(s - 1); } if (e.code === 'KeyH') document.body.classList.toggle('nohud'); if (e.code === 'Escape') setMode('menu'); });
  addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const q in key) key[q] = false; mouse.l = false; }); setW(0); setMode('menu');
}
boot().catch(e => { console.error(e); $('#load').classList.add('on'); $('#loadName').textContent = '起動できませんでした'; $('#loadSub').textContent = navigator.onLine ? 'WebGL2 に対応したブラウザ（Safari / Chrome の最新版）で開き直してください。' : 'インターネット接続を確認して、ページを再読み込みしてください。'; });
window.__wb = { get P() { return P; }, get D() { return D; }, get world() { return world; }, get cam() { return cam; }, get R() { return R; }, get fx() { return fx; }, get TR() { return TR; }, get ST() { return ST; }, get SKY() { return SKY; }, get DOG() { return DOG; }, mega, dent, k, audio, go, tick, setMode, setTime, setW, boom, mouse, key, aim, U, get loading() { return loading; } };

import * as THREE from '../vendor/three.module.min.js';
import { U, skyMat, Post } from './shaders.js';
import { World, Pool } from './world.js';
import { Destruction } from './destruct.js';
import { FX } from './fx.js';
import { Player } from './player.js';
import { Audio } from './audio.js';
import { WorldMap } from './map.js';
import { Traffic } from './traffic.js';

const $ = s => document.querySelector(s), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
const SPOTS = [
  ['東京タワー', 35.6574, 139.7462, 0], ['渋谷', 35.6572, 139.7015, 0], ['新宿', 35.6884, 139.6958, 90], ['大阪・梅田', 34.7000, 135.4935, 0], ['京都', 35.0030, 135.7690, 0],
  ['ニューヨーク', 40.7520, -73.9875, 160], ['パリ', 48.8560, 2.2995, 40], ['ロンドン', 51.5030, -0.1235, 60], ['ドバイ', 25.1925, 55.2745, 0], ['香港', 22.2855, 114.1580, 180], ['シンガポール', 1.2860, 103.8560, 280],
  ['上海', 31.2385, 121.4920, 90], ['シカゴ', 41.8840, -87.6240, 250], ['サンフランシスコ', 37.7890, -122.3970, 260], ['バルセロナ', 41.4010, 2.1740, 0], ['ローマ', 41.8905, 12.4945, 60], ['ギザ', 29.9775, 31.1370, 250], ['シドニー', -33.8622, 151.2108, 0], ['リオデジャネイロ', -22.9640, -43.1760, 0], ['グランドキャニオン', 36.0600, -112.1400, 0], ['マッターホルン', 46.0000, 7.7300, 230], ['富士山', 35.4400, 138.7600, 200]
];
const audio = new Audio(); let TR, alarm = 0, R, scene, cam, post, world, pool, D, fx, P, map, sun, hemi, sky, tod = 16.6, mode = 'menu', loc = null, loading = 0, wpn = 0, cool = 0, laser = false, dprK = 1, hit = 0, qual = localStorage.wbQuality || 'auto', combo = 0, comboT = 0, spawnTok = 0;
const key = {}, k = { jump: false }, mouse = { l: false }, shots = [], holes = []; let lastSpace = 0;

async function boot() {
  R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance', stencil: false }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; R.info.autoReset = false;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(62, 1, .8, 140000); post = new Post(R); sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMat); sky.frustumCulled = false; sky.renderOrder = 1; scene.add(sky);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(hemi); sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 1.6; scene.add(sun, sun.target);
  const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json(); pool = new Pool(Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 3)), tj.tiles[0]);
  world = new World(scene, pool); world.eye = cam.position; fx = new FX(scene, world); D = new Destruction(world, fx, audio); P = new Player(scene, world); map = new WorldMap($('#map canvas'), pool, pick);
  TR = new Traffic(world, fx, audio, pool); D.onBlast = (p, r) => { TR.blast(p, r); if (r > 4) alarm = Math.min(1.6, alarm + .25); }; D.onCrush = (...a) => TR.crush(...a); D.onBreak = broke; TR.boom = D.onGas = (p, r) => boom(new V3(p.x, p.y, p.z), r, 1.5);
  P.onSmash = (p, s) => { const r = Math.min(26, 4 + s * .035); D.blast(p, r, { kick: .6 + s / 350 }); fx.ring(p, r * 2, [1, 1.1, 1.4], .35); D.shake = Math.max(D.shake, .45); audio.boom(r, 0); hit = 1; };
  P.onLand = (p, v) => { const r = Math.min(45, v * .22); boom(p, r, 2); };
  addEventListener('resize', size); size(); setTime(tod); ui(); const h = location.hash.match(/^#(-?[\d.]+),(-?[\d.]+)/); if (h) go(+h[1], +h[2], '', 0); else { const s = SPOTS[0]; go(s[1], s[2], s[0], s[3]); } requestAnimationFrame(loop);
}
function size() { const w = innerWidth, h = innerHeight, base = qual === 'high' ? Math.min(devicePixelRatio, 1.6) : qual === 'low' ? .8 : Math.min(devicePixelRatio, 1.3), r = base * dprK; R.setPixelRatio(1); R.setSize(Math.round(w * r), Math.round(h * r), false); post.size(Math.round(w * r), Math.round(h * r), qual === 'low' ? 2 : 4); post.ao = qual !== 'low'; if (world) world.quality = qual === 'high' ? 1.25 : qual === 'low' ? .7 : 1; cam.aspect = w / h; cam.updateProjectionMatrix(); }
function setTime(h) {
  tod = (h + 24) % 24; const a = (tod - 6) / 12 * Math.PI, el = Math.sin(a) * 1.08, s = U.uSun.value, south = loc && loc.lat < 0 ? -1 : 1; s.set(Math.cos(a) * .95, Math.sin(el), south * (.35 + .3 * Math.abs(Math.sin(a)))).normalize(); const y = s.y; U.uNight.value = 1 - THREE.MathUtils.smoothstep(y, -.12, .1);
  const d = THREE.MathUtils.smoothstep(y, -.04, .4), up = THREE.MathUtils.smoothstep(y, -.05, .06), n = U.uNight.value; sun.color.setRGB(1, .52 + .44 * d, .26 + .62 * d); sun.intensity = 4.6 * up * (.65 + .35 * d); if (up < .02) { sun.color.setRGB(.55, .68, 1); sun.intensity = .32; }
  hemi.color.setRGB(.42 + .1 * (1 - d) - n * .3, .56 - n * .4, .86 - n * .55); hemi.groundColor.setRGB(.40 - n * .30, .36 - n * .27, .31 - n * .21); hemi.intensity = 2.15 * (1 - n * .45); $('#time').value = tod; $('#timeL').textContent = `${String(Math.floor(tod)).padStart(2, '0')}:${String(Math.floor(tod % 1 * 60)).padStart(2, '0')}`;
}
/* ---------- 壊した建物の名前 ---------- */
const TOWERS = [['東京タワー', 35.65858, 139.74543], ['エッフェル塔', 48.85826, 2.2945], ['東京スカイツリー', 35.71006, 139.8107]], done = new Set(), feed = [];
function tower(style, x, z) { if (style !== 5) return null; const q = world.ll(x, z); return TOWERS.find(t => Math.hypot((t[1] - q[0]) * 111000, (t[2] - q[1]) * 90000) < 120)?.[0] || null; }
function broke(B) {
  const x = B.ox + B.cx, z = B.oz + B.cz, tw = tower(B.style, x, z); if (B.style === 5) { if (!tw || done.has(tw)) return false; } combo++; comboT = 2.5;
  const p = tw ? { n: tw, strong: true } : world.poiIn(B.R, B.ox, B.oz, x, z, B.rad); if (p) { if (done.has(p.n)) return; done.add(p.n); if (done.size > 3000) done.clear(); log(p.strong ? p.n : `${p.n} の入る建物`, p.strong ? 2 : 1); }
  else { const [a, b] = world.placeName(x, z); log(`${a || b || loc.name || '名もなき場所'} の建物`, 0); }
}
function log(n, lv) {
  const now = performance.now(), o = feed.find(f => f.n === n); if (o) { o.c++; o.t = now; } else { feed.push({ n, lv, c: 1, t: now }); if (feed.length > 7) { let i = feed.findIndex(f => !f.lv); feed.splice(i < 0 ? 0 : i, 1); } } log.d = 1;
}
function drawFeed() {
  const now = performance.now(); for (let i = feed.length - 1; i >= 0; i--) if (now - feed[i].t > (feed[i].lv ? 9000 : 5000)) { feed.splice(i, 1); log.d = 1; } if (!log.d) return; log.d = 0; const L = $('#log'); L.textContent = '';
  for (const f of feed) { const e = document.createElement('li'); e.className = 'lv' + f.lv; e.textContent = f.n; const s = document.createElement('span'); s.textContent = f.c > 1 ? `${f.c}棟 破壊` : '破壊'; e.append(s); L.append(e); }
}
function target() { // 照準の先の建物名
  const h = aim(900).h; let n = ''; if (h?.c) { const c = h.c, i = h.i, a = i * 16, x = c.meta[a + 4] + c.ox, z = c.meta[a + 5] + c.oz; n = tower(c.meta[a + 12], x, z) || world.poiIn(world.rings(c, i), c.ox, c.oz, x, z, c.meta[a + 6])?.n || ''; } $('#target').textContent = n;
}
async function go(lat, lon, name = '', yaw = 0) {
  const tok = ++spawnTok; lat = clamp(lat, -84, 84); lon = ((lon + 540) % 360) - 180; loc = { lat, lon, name }; D.reset(); fx.reset(); for (const s of shots) s.m.removeFromParent(); shots.length = 0; for (const h of holes) h.m.removeFromParent(); holes.length = 0; world.reset(lat, lon); TR.reset(lat, lon); feed.length = 0; log.d = 1; done.clear(); alarm = 0; setTime(tod);
  U.uSnow.value = Math.max(-300, 5300 - Math.pow(Math.abs(lat) / 70, 1.7) * 5300) * (Math.abs(lat) < 25 ? 1 : .88); P.p.set(0, 0, 0); P.v.set(0, 0, 0); P.yaw = -yaw * Math.PI / 180; P.g.rotation.y = P.yaw; P.pitch = -.06; P.fly = false; loading = performance.now(); $('#load').classList.add('on'); $('#loadName').textContent = name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  history.replaceState(null, '', `#${lat.toFixed(5)},${lon.toFixed(5)}`); const wait = f => new Promise(r => { const t = setInterval(() => { if (tok !== spawnTok || f() || performance.now() - loading > 25000) { clearInterval(t); r(); } }, 80); });
  const ground = (z = 14) => [...world.tiles.values()].some(t => t.z >= z && t.mesh && t.x0 <= 0 && t.z0 <= 0 && t.x0 + t.size > 0 && t.z0 + t.size > 0); await wait(() => ground()); if (tok !== spawnTok) return; P.p.y = world.heightAt(0, 0) + 30;
  await wait(() => { const s = world.k / 65536; let n = 0; for (const c of world.cells.values()) if (c.meta && c.level && Math.hypot(c.ox + s / 2, c.oz + s / 2) < s * 1.6) n++; return n >= 7 && ground(16) && world.pending < 40; }); if (tok !== spawnTok) return;
  // 建物に埋まらない場所を探して降り立つ
  let bx = 0, bz = 0; for (let r = 0, a = 0; r < 160; r += 1.5, a += 2.4) { const x = Math.cos(a) * r, z = Math.sin(a) * r; let ok = true; for (const [c, i] of world.near(x, z, 3)) if (D.touches(c, i, { x, y: world.heightAt(x, z) + 1, z, r: 3 })) { ok = false; break; } if (ok) { bx = x; bz = z; break; } }
  P.p.set(bx, world.heightAt(bx, bz) + .1, bz); P.nearAt.set(1e9, 0, 0); P.v.set(0, 0, 0); loading = 0; $('#load').classList.remove('on');
}
function boom(p, r, kick = 1.2, hue = 0) { const d = p.distanceTo(cam.position); D.blast(p, r, { kick }); fx.explode(p, r, hue); const g = world.heightAt(p.x, p.z); if (p.y - g < r * .7) fx.scar(p.x, p.z, r * .95); D.shake = Math.max(D.shake, Math.min(1.1, r / 26) * 90 / (90 + d)); audio.boom(r, d); if (d < r * 3) hit = Math.max(hit, .7); }
function aim(max = 4000) { const d = P.dir, o = cam.position.clone().addScaledVector(d, P.camD + .3), h = world.ray(o, d, max); return { p: o.addScaledVector(d, h ? h.t : max), h }; }
function fire(dt) {
  cool -= dt; laser = false; if (!mouse.l || mode !== 'play' || loading) return; if (wpn === 1) { laser = true; P.cast = 1; return; } if (cool > 0) return; P.cast = 1; const a = aim();
  if (wpn === 0) { cool = .17; const o = P.hand(), m = fx.orb([3, 6, 16], .3); m.position.copy(o); shots.push({ m, v: a.p.clone().sub(o).normalize().multiplyScalar(420).add(P.v), t: 0, r: 9, tr: 0 }); audio.shot(); }
  else if (wpn === 2) { cool = 1.1; const s = new V3((Math.random() - .5) * 500, 900, (Math.random() - .5) * 500).add(a.p), m = fx.orb([16, 7, 2.5], 9); m.position.copy(s); shots.push({ m, v: a.p.clone().sub(s).normalize().multiplyScalar(620), t: 0, r: 46, met: 1 }); audio.whoosh(); }
  else { cool = 2.2; const p = a.p.clone(); p.y += 12; const m = fx.orb([0, 0, 0], 5); m.children[0].material.blending = THREE.NormalBlending; const h = new THREE.Mesh(fx.sph, fx.shell.clone()); h.material.uniforms.c.value.setRGB(2.4, 1.2, 5); h.scale.setScalar(7.5); m.add(h); m.position.copy(p); holes.push({ m, p, t: 0, n: 0, a: { x: p.x, y: p.y, z: p.z, r: 150, f: 95 } }); D.attract.push(holes.at(-1).a); audio.whoosh(); }
}
function weapons(dt) {
  fire(dt);
  if (laser) { const a = aim(2500), o = P.hand(); fx.setBeam(o, a.p, true, 1 + a.p.distanceTo(cam.position) / 260); weapons.t = (weapons.t || 0) - dt; if (a.h && weapons.t <= 0) { weapons.t = .06; D.blast(a.p, 5.5, { kick: .5 }); fx.flash(a.p, 9, [11, 3, 5]); fx.puff(a.p.x, a.p.y, a.p.z, 0, 4, 0, 1.4, 5, .4, 9, 4, 3, .9, 1); fx.puff(a.p.x, a.p.y, a.p.z, (Math.random() - .5) * 5, 5, (Math.random() - .5) * 5, 2, 3, 2, .16, .15, .14, .5); D.shake = Math.max(D.shake, .16); if (a.h.ground && Math.random() < .3) fx.scar(a.p.x, a.p.z, 3.5); } } else fx.setBeam(0, 0, false);
  for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i], sp = s.v.length(), u = s.v.clone().divideScalar(sp), st = sp * dt, h = world.ray(s.m.position, u, st + .5); s.t += dt; if (s.met) for (let q = 0; q < 3; q++) { const f = Math.random(); fx.puff(s.m.position.x + s.v.x * dt * f, s.m.position.y + s.v.y * dt * f, s.m.position.z + s.v.z * dt * f, (Math.random() - .5) * 20, 0, (Math.random() - .5) * 20, 9, 9, .5 + Math.random() * .4, 8, 4, 2, .8, 1); } else if (Math.random() < .7) fx.puff(s.m.position.x, s.m.position.y, s.m.position.z, 0, 0, 0, .5, .3, .22, 2, 4, 10, .7, 1); if (h || s.t > 7) { if (h) boom(s.m.position.clone().addScaledVector(u, h.t), s.r, s.met ? 2 : 1.2, s.met ? 0 : 1); s.m.removeFromParent(); s.m.children[0].material.dispose(); shots.splice(i, 1); } else s.m.position.addScaledVector(s.v, dt); }
  for (let i = holes.length - 1; i >= 0; i--) { const h = holes[i]; h.t += dt; const g = Math.min(1, h.t * 1.5), pu = 1 + Math.sin(h.t * 22) * .05; h.m.scale.setScalar(g * pu * (1 + h.t * .25)); if (h.t > h.n * .2 && h.t < 4) { h.n++; D.blast(h.p, 9 + h.t * 9, { kick: -.35 }); D.shake = Math.max(D.shake, .3); const a = Math.random() * 6.3, r = 40; for (let q = 0; q < 3; q++) fx.puff(h.p.x + Math.cos(a + q * 2) * r, h.p.y + Math.random() * 14 - 7, h.p.z + Math.sin(a + q * 2) * r, -Math.cos(a + q * 2 - .7) * 52, 0, -Math.sin(a + q * 2 - .7) * 52, 6, -2.5, 1.1, 1.6, .8, 4, .5, 1); } if (h.t > 4.2) { D.attract.splice(D.attract.indexOf(h.a), 1); h.m.removeFromParent(); holes.splice(i, 1); boom(h.p, 40, 2.2, 1); } }
}

/* ---------- 画面とフレーム ---------- */
let last = 0, fr = 0, acc = 0, cnt = 0, slow = 0, hudT = 0, orbit = 0; const sunS = new THREE.Vector2(), tmp = new V3();
function loop(t) { requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (raw > .5 || raw <= 0) return; tick(Math.min(raw, .05), raw); }
function tick(dt, raw = dt) {
  fr++; const play = mode === 'play' && !loading; U.uTime.value += dt;
  k.f = key.KeyW || key.ArrowUp; k.b = key.KeyS || key.ArrowDown; k.l = key.KeyA || key.ArrowLeft; k.r = key.KeyD || key.ArrowRight; k.boost = key.ShiftLeft || key.ShiftRight; k.up = key.Space; k.down = key.KeyC || key.ControlLeft;
  if (play) { P.step(dt, k); k.jump = false; P.camera(cam, dt, D.shake); } else if (!loading) { orbit += dt * .05; P.pose(dt, {}, 0, 0); const h = P.p.y, r = 210, x = P.p.x + Math.cos(orbit) * r, z = P.p.z + Math.sin(orbit) * r; if (mode === 'menu') { cam.position.set(x, Math.max(world.heightAt(x, z) + 25, h + 125), z); cam.lookAt(P.p.x, h + 45, P.p.z); cam.fov = 58; cam.updateProjectionMatrix(); } } else { cam.position.set(P.p.x, P.p.y + 40, P.p.z); }
  world.eye = cam.position; cam.getWorldDirection(tmp); if (fr % 4 === 0) { const f = play ? P.v.clone().multiplyScalar(1.2) : new V3(); world.update(cam.position.clone().addScaledVector(f, 1), tmp.x, tmp.z); } world.flush();
  if (!loading) { TR.step(dt, P.p, P.v, tmp); alarm = Math.max(0, alarm - dt * .035); audio.city(play ? TR.stat.near : 0, play ? TR.stat.crowd : 0, Math.max(0, cam.position.y - U.uGround.value), play ? alarm : 0, TR.left && loc.lat > 24 && loc.lon > 122, dt); }
  weapons(dt); D.step(dt); fx.step(dt, cam.position); D.shake = Math.max(0, D.shake - dt * 1.5); hit = Math.max(0, hit - dt * 2.5); audio.step(play ? P.v.length() : 0, P.fly, laser, D.shake);
  U.uGround.value = world.heightAt(cam.position.x, cam.position.z); const alt = Math.max(0, cam.position.y - U.uGround.value); U.uFog.value = 1 / 16000;
  // 影：カメラ前方を中心に、高度に応じて範囲を広げる
  if (fr % 2 === 0 || D.shake > .3) { const r = clamp(150 + alt * 1.5, 170, 1500) * (qual === 'low' ? .7 : 1), s = sun.shadow.camera, c = tmp.clone(); c.y = 0; c.normalize().multiplyScalar(r * .62).add(cam.position); c.y = world.heightAt(c.x, c.z); const L = U.uSun.value.y > .0 ? U.uSun.value.clone() : new V3(-U.uSun.value.x, .8, -U.uSun.value.z).normalize(); if (L.y < .12) { L.y = .12; L.normalize(); }
    if (Math.abs(s.right - r) > r * .06) { s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 6000; s.updateProjectionMatrix(); sun.shadow.normalBias = r / 1024 * 1.7; sun.shadow.bias = -.00012; } const px = s.right * 2 / 2048, X = new V3().crossVectors(new V3(0, 1, 0), L).normalize(), Y = new V3().crossVectors(L, X), a = c.dot(X), b = c.dot(Y); c.addScaledVector(X, Math.round(a / px) * px - a).addScaledVector(Y, Math.round(b / px) * px - b); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(L, 3000); R.shadowMap.needsUpdate = true; }
  cam.updateMatrixWorld(); const sp = tmp.copy(U.uSun.value).multiplyScalar(1000).add(cam.position).project(cam); sunS.set(sp.x * .5 + .5, sp.y * .5 + .5); const front = cam.getWorldDirection(new V3()).dot(U.uSun.value), ry = front > 0 ? .55 * THREE.MathUtils.smoothstep(front, .2, .75) * THREE.MathUtils.smoothstep(U.uSun.value.y, -.05, .05) : 0;
  R.info.reset(); post.render(scene, cam, { time: U.uTime.value, sun: sunS, ray: ry, hit, spd: play && P.fly ? clamp((P.v.length() - 120) / 450, 0, 1) : 0 });
  acc += raw; cnt++; if (acc > 1) { const f = cnt / acc; $('#fps').textContent = Math.round(f); acc = cnt = 0; if (qual === 'auto' && !loading && document.hasFocus()) { slow = f < 42 ? slow + 1 : f > 57 ? slow - .34 : slow; if (slow >= 3 && dprK > .55) { dprK = Math.max(.55, dprK - .12); slow = 0; size(); } else if (slow <= -4 && dprK < 1) { dprK = Math.min(1, dprK + .08); slow = 0; size(); } slow = clamp(slow, -4, 3); } }
  comboT -= dt; if (comboT < 0) combo = 0; if ((hudT -= dt) < 0) { hudT = .15; hud(); }
}
const fmt = n => n >= 1e8 ? (n / 1e8).toFixed(2) + '億' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : Math.round(n).toLocaleString();
function hud() {
  const s = D.score; $('#blds').textContent = s.blds.toLocaleString(); $('#tons').textContent = fmt(s.tons); if (loading) { $('#loadBar').style.transform = `scaleX(${Math.min(1, [...world.tiles.values()].filter(t => t.mesh).length / 45 + .05)})`; return; }
  drawFeed(); if (mode === 'play') target();
  const [a, b] = world.placeName(P.p.x, P.p.z), q = world.ll(P.p.x, P.p.z); $('#place').textContent = a || loc.name || b || '名もなき場所'; $('#place2').textContent = b && b !== a ? b : ''; $('#ll').textContent = `${Math.abs(q[0]).toFixed(4)}°${q[0] < 0 ? 'S' : 'N'} ${Math.abs(q[1]).toFixed(4)}°${q[1] < 0 ? 'W' : 'E'}`; $('#alt').textContent = Math.max(0, Math.round(P.p.y - world.heightAt(P.p.x, P.p.z))); $('#spd').textContent = Math.round(P.v.length() * 3.6); $('#fly').classList.toggle('on', P.fly); $('#combo').textContent = combo > 2 ? `${combo} 連鎖` : ''; $('#combo').classList.toggle('on', combo > 2);
  if (Math.hypot(P.p.x, P.p.z) > 120000) { const y = P.p.y - world.heightAt(P.p.x, P.p.z), v = P.v.clone(), yw = P.yaw, pt = P.pitch; go(q[0], q[1]).then(() => { P.p.y += y; P.v.copy(v); P.yaw = yw; P.pitch = pt; P.fly = true; }); }
}

/* ---------- UI ---------- */
let picked = null; function pick(lat, lon) { picked = [lat, lon]; $('#goPin').hidden = false; $('#goPin').textContent = `ここへ降り立つ（${lat.toFixed(3)}, ${lon.toFixed(3)}）`; }
function setMode(m) { mode = m; document.body.dataset.mode = m; map.open = false; if (m === 'map') { const q = world.ll(P.p.x, P.p.z); $('#goPin').hidden = true; map.show(q[0], q[1]); } if (m !== 'play') { document.exitPointerLock?.(); for (const q in key) key[q] = false; mouse.l = false; } }
function play() { audio.start(); setMode('play'); try { const r = $('#c').requestPointerLock(); r?.catch?.(() => { }); } catch { } }
function setW(i) { wpn = i; document.querySelectorAll('#wpn button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); audio.ui(); }
async function search(q) {
  const m = q.match(/^\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*$/); if (m) return [{ n: `${m[1]}, ${m[2]}`, lat: +m[1], lon: +m[2] }];
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ja&q=${encodeURIComponent(q)}`); if (!r.ok) throw new Error(r.status); return (await r.json()).map(p => ({ n: p.name || p.display_name.split(',')[0], s: p.display_name, lat: +p.lat, lon: +p.lon }));
}
function ui() {
  const L = $('#spots'); for (const s of SPOTS) { const b = document.createElement('button'); b.textContent = s[0]; b.onclick = () => { go(s[1], s[2], s[0], s[3]); play(); }; L.append(b); }
  const land = [[34, 50, -5, 40], [30, 45, 128, 142], [30, 46, -122, -72], [-35, -20, -60, -43], [8, 28, 72, 88], [22, 40, 104, 121], [-37, -33, 138, 151], [5, 15, -5, 8], [-8, -6, 106, 112]]; $('#rand').onclick = async () => { const b = land[Math.random() * land.length | 0], la = b[0] + Math.random() * (b[1] - b[0]), lo = b[2] + Math.random() * (b[3] - b[2]); play(); let q = [la, lo, '']; try { const [x, y] = [(lo / 360 + .5) * 64 | 0, (.5 - Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) / (2 * Math.PI)) * 64 | 0], r = await pool.call(pool.pick(6, x, y), { op: 'map', z: 6, x, y, res: 64 }), c = r.places.filter(p => /city|town/.test(p.c)); r.bmp.close(); if (c.length) { const p = c[Math.random() * c.length | 0]; q = [Math.atan(Math.sinh(Math.PI * (1 - 2 * p.y))) * 180 / Math.PI, p.x * 360 - 180, p.n]; } } catch { } go(...q, Math.random() * 360); };
  const res = $('#res'); $('#search').onsubmit = async e => { e.preventDefault(); const q = $('#q').value.trim(); if (!q) return; res.textContent = '検索中…'; try { const r = await search(q); res.textContent = r.length ? '' : '見つかりませんでした。別の表記でお試しください。'; for (const p of r) { const b = document.createElement('button'), a = document.createElement('b'), s = document.createElement('span'); a.textContent = p.n; s.textContent = p.s || ''; b.append(a, s); b.onclick = () => { res.textContent = ''; go(p.lat, p.lon, p.n); play(); }; res.append(b); } } catch { res.textContent = '検索に接続できませんでした。地図から場所を選ぶこともできます。'; } };
  $('#start').onclick = play; $('#openMap').onclick = () => setMode('map'); $('#closeMap').onclick = () => setMode('menu'); $('#goPin').onclick = () => { go(...picked); play(); }; $('#zi').onclick = () => map.zoom(1); $('#zo').onclick = () => map.zoom(-1); $('#time').oninput = e => setTime(+e.target.value);
  $('#qual').value = qual; $('#qual').onchange = e => { qual = localStorage.wbQuality = e.target.value; dprK = 1; size(); }; $('#mute').onclick = () => { $('#mute').textContent = audio.mute() ? '音 オン' : '音 オフ'; }; document.querySelectorAll('#wpn button').forEach((b, i) => b.onclick = () => setW(i));
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play') setMode('menu'); });
  addEventListener('mousemove', e => { if (mode !== 'play' || (!document.pointerLockElement && !(e.buttons & 3))) return; const s = .0021 * cam.fov / 70; P.yaw -= clamp(e.movementX, -150, 150) * s; P.pitch = clamp(P.pitch - clamp(e.movementY, -150, 150) * s, -1.5, 1.5); });
  $('#c').addEventListener('mousedown', e => { if (mode !== 'play') return; if (!document.pointerLockElement) { try { $('#c').requestPointerLock()?.catch?.(() => { }); } catch { } } if (e.button === 0) mouse.l = true; if (e.button === 2) setW((wpn + 1) % 4); }); addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; }); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (mode === 'play') P.dist = clamp(P.dist * (1 + e.deltaY * .0012), 2.5, 40); });
  addEventListener('keydown', e => { if (e.target.matches('input,select')) return; if (mode === 'map' && (e.code === 'Escape' || e.code === 'KeyM')) return setMode('menu'); if (mode === 'menu') { return; } if (mode !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; key[e.code] = true;
    if (e.code === 'Space') { const n = performance.now(); if (n - lastSpace < 320) { P.fly = !P.fly; if (P.fly) { P.v.y = Math.max(P.v.y, 9); audio.whoosh(); } lastSpace = 0; } else { lastSpace = n; k.jump = true; } } if (e.code === 'KeyF') { P.fly = !P.fly; if (P.fly) { P.v.y = Math.max(P.v.y, 12); P.ground = false; audio.whoosh(); } } if (/^Digit[1-4]$/.test(e.code)) setW(+e.code[5] - 1); if (e.code === 'KeyM') setMode('map'); if (e.code === 'KeyT') setTime(tod + 1); if (e.code === 'KeyR') { const s = tod; setTime(s - 1); } if (e.code === 'KeyH') document.body.classList.toggle('nohud'); if (e.code === 'Escape') setMode('menu'); });
  addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const q in key) key[q] = false; mouse.l = false; }); setW(0); setMode('menu');
}
boot().catch(e => { console.error(e); $('#load').classList.add('on'); $('#loadName').textContent = '起動できませんでした'; $('#loadSub').textContent = navigator.onLine ? 'WebGL2 に対応したブラウザ（Safari / Chrome の最新版）で開き直してください。' : 'インターネット接続を確認して、ページを再読み込みしてください。'; });
window.__wb = { get P() { return P; }, get D() { return D; }, get world() { return world; }, get cam() { return cam; }, get R() { return R; }, get fx() { return fx; }, get TR() { return TR; }, audio, go, tick, setMode, setTime, setW, boom, mouse, key, aim, U, get loading() { return loading; } };

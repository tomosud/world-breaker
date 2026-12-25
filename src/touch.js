// スマホの操作。壊したい所をタップする。左下で移動、右下で上下と武器、上のほうをなぞると向きが変わる
import * as THREE from '../vendor/three.module.min.js';
const $ = s => document.querySelector(s), V3 = THREE.Vector3, NAME = ['レーザー', 'プラズマ', 'メテオ', 'ブラックホール', '爆弾', '犬'];
export class Touch {
  constructor(c) { // c: { P, cam, k, mouse, look, setW, wpn, playing, menu, floor }
    this.c = c; this.lift = 1; this.F = new Map(); this.mv = null; this.up = this.dn = 0; this.shot = 0; this.dir = null; this.hold = null; const cv = $('#c'), st = $('#stick'), nb = st.firstElementChild;
    cv.style.touchAction = 'none'; document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (document.body.dataset.mode === 'play') e.preventDefault(); }, { passive: false });
    const grab = (el, dn, mv, up) => { el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch { } dn(e); }); el.addEventListener('pointermove', e => mv?.(e)); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => up(e, n === 'pointercancel')); };
    grab(st, e => { if (this.mv) return; const r = st.getBoundingClientRect(); this.mv = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2, a: 0, b: 0 }; mvs(e); }, e => mvs(e), e => { if (this.mv?.id !== e.pointerId) return; this.mv = null; nb.style.transform = ''; });
    const mvs = e => { const m = this.mv; if (m?.id !== e.pointerId) return; let x = (e.clientX - m.x) / 46, y = (e.clientY - m.y) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } m.a = x; m.b = -y; nb.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
    grab($('#goUp'), () => { this.up = 1; if (!c.P.fly && !c.P.sea) { c.P.fly = true; c.P.ground = false; c.P.v.y = Math.max(c.P.v.y, 7); } }, null, () => { this.up = 0; }); grab($('#goDn'), () => { this.dn = 1; }, null, () => { this.dn = 0; });
    const open = v => $('#hud').classList.toggle('arms', v); $('#arms').onclick = () => open(!$('#hud').classList.contains('arms')); $('#wpn').addEventListener('click', () => { open(false); this.name(); }); $('#pause').onclick = () => { open(false); c.menu(); };
    // 画面：すぐ動けば向きを変える。止まったままなら攻撃を続け、短く触れれば 1 回撃つ
    grab(cv, e => { if (!c.playing()) return; open(false); this.F.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), m: 0 }); }, e => { const f = this.F.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; if (!f.m && Math.hypot(f.x - f.x0, f.y - f.y0) > 9) f.m = 1; if (f.m === 1) c.look(dx * .0062, dy * .0048); }, (e, no) => { const f = this.F.get(e.pointerId); this.F.delete(e.pointerId); if (f && !f.m && !no) { this.tap = [f.x, f.y]; this.shot = .3; this.fired = 0; } });
    this.name();
  }
  name() { $('#arms').textContent = NAME[this.c.wpn()]; }
  ray(x, y) { const c = this.c.cam; return new V3(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(c).sub(c.position).normalize(); }
  step(dt) {
    const { P, k, mouse } = this.c, on = this.c.playing(); if (!on) { this.F.clear(); this.mv = null; this.shot = this.up = this.dn = 0; this.dir = null; if (this.was) mouse.l = false; this.was = 0; if (this.c.loading()) this.lift = 1; return; }
    if (this.lift) { this.lift = 0; P.fly = true; P.ground = false; P.hold = 26; } // 着いたら、飛んだ状態から始める
    const now = performance.now(); let h = null; for (const f of this.F.values()) { if (!f.m && now - f.t > 190) f.m = 2; if (f.m === 2) h = [f.x, f.y]; }
    if (h) { this.dir = this.ray(...h); mouse.l = true; this.was = 1; this.shot = 0; } else if (this.shot > 0) { this.shot -= dt; this.dir = this.ray(...this.tap); mouse.l = !this.fired; this.was = 1; if (this.c.wpn() === 0) mouse.l = this.shot > .12; } else if (this.was) { this.was = 0; mouse.l = false; this.dir = null; }
    if (this.mv) { const { a, b } = this.mv, l = Math.hypot(a, b); if (l > .12) { k.ax = a * .35; k.az = b; P.look(a * Math.abs(a) * (b < -.3 ? -1.1 : 1.5) * dt, 0); if (l > .93 && b > .4) k.pb = true; } }
    if (this.up) k.pup = true; if (this.dn) k.pdown = true; P.easy = !this.c.room(); if (!P.easy) P.hold = null;
  }
}
/* 実機を調べる自動巡回。東京・香港・ラスベガスを順に飛んで壊し、速さを画面に残す。途中で落ちたら次に開いたとき分かる */
const STOP = [['東京', 35.6595, 139.7005], ['香港', 22.3183, 114.1702], ['ラスベガス', 36.1128, -115.1722]], EACH = 200, KEY = 'wbTour';
export class Tour {
  constructor(c) { this.c = c; this.e = document.createElement('pre'); this.e.id = 'tour'; document.body.append(this.e); try { this.old = JSON.parse(localStorage[KEY] || 'null'); } catch { } this.t = 0; this.i = -1; this.fr = []; this.res = []; this.s = 0; this.w = 0; }
  step(raw) {
    const { P, mouse, k } = this.c; if (this.end) return; if (this.c.loading()) { this.lt = (this.lt || 0) + raw; this.draw(); return; } const i = Math.floor(this.t / EACH); if (i !== this.i) { this.close(); if (i >= STOP.length) { this.end = 1; mouse.l = false; localStorage[KEY] = JSON.stringify({ ok: 1, res: this.res }); this.draw(); return; } this.i = i; this.fr = []; this.lt = 0; this.c.go(STOP[i][1], STOP[i][2], STOP[i][0], 0); return; }
    this.c.play(); this.t += raw; this.fr.push(raw); const g = this.t % EACH; P.fly = true; k.az = 1; k.ax = 0; P.easy = true; P.yaw += raw * .11 * Math.sin(this.t * .13) + raw * .05; P.pitch += (-.22 - P.pitch) * raw; const y = P.p.y - this.c.floor(P.p.x, P.p.z); if (y < 45 + 25 * Math.sin(this.t * .07)) k.pup = true; mouse.l = g % 6 < 1.2; if (Math.floor(g / 12) !== this.w) { this.w = Math.floor(g / 12); this.c.setW(this.w % 5); }
    if ((this.s -= raw) < 0) { this.s = 1; const L = [...this.fr].sort((a, b) => b - a); this.now = { avg: L.length / L.reduce((a, b) => a + b, 0), low: 1 / L[Math.floor(L.length * .01)] }; localStorage[KEY] = JSON.stringify({ ok: 0, i, t: Math.round(g), res: this.res }); this.draw(); }
  }
  close() { if (this.i >= 0 && this.now) this.res.push([STOP[this.i][0], Math.round(this.now.avg), Math.round(this.now.low)]); }
  draw() { const f = r => `${r[0]}　平均 ${r[1]} コマ　遅い所 ${r[2]} コマ`, o = this.old, m = s => `${s / 60 | 0}分${Math.round(s % 60)}秒`, I = this.c.info(); this.e.textContent = [this.end ? '巡回が終わりました。この画面を撮って送ってください' : `自動で調べています　${this.i < 0 ? '' : STOP[this.i][0]}　${m(this.t)} / ${m(EACH * STOP.length)}`, ...(o && !o.ok ? [`前回は ${STOP[o.i]?.[0]} の ${m(o.t)} で止まりました`, ...(o.res || []).map(r => '前回　' + f(r))] : []), ...this.res.map(f), this.now && !this.end ? `いま　平均 ${Math.round(this.now.avg)} コマ　遅い所 ${Math.round(this.now.low)} コマ` : '', `描画 ${I.calls} 回　三角形 ${(I.tri / 1e4).toFixed(0)} 万　画面 ${I.size}`].filter(Boolean).join('\n'); }
}

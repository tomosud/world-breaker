// 引っかかり対策：描画プログラムを、使う前（場所の読み込み中）に用意しておく
import * as THREE from '../vendor/three.module.min.js';

let held = 0;
// 一度作った描画プログラムを捨てない。弾や爆発が消えるたびに捨てると、次に撃ったとき作り直しで止まる（全部で 100 個ほどなので持っていてよい）
export function hold(R) { const L = R.info.programs; if (!L || L.length === held) return; for (const p of L) if (!p.held) { p.held = 1; p.usedTimes++; } held = L.length; }

const wait = (p, ms) => Promise.race([p.catch(e => console.warn('warm', e.message)), new Promise(r => setTimeout(r, ms))]);
// scene の中（隠れている物も含む）と、これから出る extra を用意する。遅い端末でも ms で切り上げる
export async function warm(R, post, scene, cam, extra = [], ms = 2500) {
  const g = new THREE.Group(), t = R.getRenderTarget(); for (const o of extra) if (o) { o.traverse(q => { q.frustumCulled = false; }); g.add(o); }
  g.position.copy(cam.position).add(new THREE.Vector3(0, 0, -5).applyQuaternion(cam.quaternion)); g.scale.setScalar(.001); g.updateMatrixWorld(true);
  R.setRenderTarget(post.rt); const a = R.compileAsync(scene, cam), b = R.compileAsync(g, cam, scene); R.setRenderTarget(t); await wait(Promise.all([a, b]), ms); hold(R);
  scene.add(g); R.setRenderTarget(post.rt); R.render(scene, cam); R.setRenderTarget(t); g.removeFromParent(); hold(R);
}

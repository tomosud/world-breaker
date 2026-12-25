// 軽さの設定を 1 か所にまとめる。スマホで開くと phone になる（?m=1 / ?m=0 で切り替えて試せる）
const q = new URLSearchParams(location.search), M = q.get('m');
export const MOBILE = M === '1' || (M !== '0' && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600);
export const TOUR = q.has('tour');
// px 画面の細かさの上限, city 街を詳しく出す距離の割合, far 遠くの街の割合, clut 小物の距離 m, dens 道ばたの物, sign 大きな看板の枚数, shR 影の範囲, shN 影を描き直す間隔, top 最高速 m/s, ground 足元の絵の細かさ
const T = {
  low: { px: .8, mip: 2, ao: 0, city: .7, far: .7, clut: 70, dens: .5, sign: 1400, shR: .7, shN: 3, top: 900, few: 1 },
  auto: { px: 1.3, mip: 4, ao: 1, city: 1, far: 1, clut: 110, dens: 1, sign: 2400, shR: 1, shN: 3, top: 900, few: 0 },
  high: { px: 1.6, mip: 4, ao: 1, city: 1.25, far: 1.25, clut: 140, dens: 1, sign: 2400, shR: 1, shN: 3, top: 900, few: 0 },
  phone: { px: 1.3, mip: 2, ao: 0, city: .52, far: .62, clut: 55, dens: .4, sign: 700, shR: .6, shN: 3, top: 260, few: 1 },
  phoneLow: { px: 1, mip: 2, ao: 0, city: .42, far: .5, clut: 38, dens: .25, sign: 400, shR: .5, shN: 4, top: 220, few: 1 }
};
export const tier = qual => MOBILE ? (qual === 'low' ? T.phoneLow : T.phone) : T[qual] || T.auto;
// 起動時に決まり、あとから変えられない物
export const FIX = MOBILE ? { shadow: 1024, debris: 800, puffs: 700, ground: 512, workers: 2 } : { shadow: 2048, debris: 2400, puffs: 1500, ground: 1024, workers: 3 };

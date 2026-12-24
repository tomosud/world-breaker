// 地域の特色を決める。土台は国・州ごとの表（regions.json：実際の建物の屋根形・素材・色の集計と、気候の平年値。tools/build-regions.py で作成）。
// そこへ、その場の地図から分かる「道や店の名前の言葉」「登録された壁の色」「建物の詰まり具合」を重ねる
import { styles } from './styles.js';
import { hash } from './meshbuf.js';
const hex = s => s.split(' ').map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));

// 文字と道の呼び名 → 建築の系統
const SCRIPT = [['ja', /[\u3040-\u30ff]|丁目|番地/], ['ko', /[\uac00-\ud7af]/], ['zh', /[\u4e00-\u9fff]/], ['th', /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/], ['in', /[\u0900-\u0dff]/], ['ar', /[\u0600-\u06ff]/], ['he', /[\u0590-\u05ff]/], ['el', /[\u0370-\u03ff]/], ['cy', /[\u0400-\u04ff]/], ['ka', /[\u10a0-\u10ff\u0530-\u058f]/]];
const WORD = [['de', /stra(ß|ss)e\b|gasse\b|platz\b|\bam |weg\b/i], ['nl', /straat\b|gracht\b|\w+laan\b|plein\b|\w+kade\b/i], ['no', /\w+gat(an|e|a)\b|\w+vej(en)?\b|\w+vei(en)?\b|vägen\b|katu\b|\btie\b|\w+gade\b|stígur\b|gata\b/i], ['fr', /\brue\b|\ballée|\bimpasse\b|\bquai\b|\bboulevard\b|\bchemin\b/i], ['it', /\bvia\b|\bpiazza\b|\bvicolo\b|\bcorso\b|\bviale\b|\bcalle\b.*\b(san|dei|del)\b|\bfondamenta\b/i], ['es', /\bcalle\b|\bavenida\b|\bplaza\b|\bcarrer\b|\bpaseo\b|\bcalzada\b|\bcallejón\b/i], ['pt', /\brua\b|\btravessa\b|\bpraça\b|\bladeira\b|\blargo d/i], ['pl', /\bulica\b|\bul\. |\bulice\b|náměstí|\b[a-ząćęłńóśźżčřšžěů]+(ska|cka|ská|ova|owa)\b|utca\b|strada\b/i], ['tr', /sokak|sokağı|\bsk\b|caddesi|\bcd\b|bulvarı/i], ['vi', /đường|phố |ngõ|hẻm|quận/i], ['ms', /\bjalan\b|\bjl\b|\bgang\b|\blorong\b|kampung/i], ['en', /\bstreet\b|\broad\b|\blane\b|\bavenue\b|\bdrive\b|\bcourt\b|\bterrace\b/i]];

// w 壁, r 屋根, t 屋根の形 [切妻, 寄棟, 陸屋根, マンサード, 段つき破風], p 勾配, lo/mid 低層/中層の外壁, up 勾配屋根を載せる高さの上限, tw 高層の形の割合 [段々, 先細り, 冠, 基壇, 尖塔]
// 外壁: 0 標準 1 縦長窓とよろい戸 2 木組み 3 れんが 4 ベランダ 5 小窓の土壁 6 板張り 7 パネル団地 8 看板とベランダ 9 縦の柱 10 波板 11 日干しれんが・土 12 石積み
const K = {
  ja: { w: '#e9e5da #d8d2c4 #cbc7be #bdb4a4 #f0ede6 #a99c8a #8f7f6c #d9c9b0 #75675a #b7bcbd', r: '#4a525c #5b6470 #6d5f58 #3f454b #7a6a60 #5f6b72 #6a4a40', t: [5, 4, 2, 0, 0], p: .5, lo: [6, 6, 0, 4], mid: [4, 8, 4, 0], up: 11, tw: [1, 0, 2, 2, 0] },
  ko: { w: '#b5705a #c08a70 #dcd6ca #c9c2b4 #a35f4d #e6e2d8', r: '#4f8a68 #5d9a78 #8f8f8a #6a6f73 #4b7f8f', t: [1, 2, 8, 0, 0], p: .4, lo: [3, 3, 8], mid: [8, 7, 7, 4], up: 9, tw: [0, 1, 3, 2, 0] },
  zh: { w: '#e4d9cc #d6c3b2 #ece6dc #cdb3a0 #d9d4ca #c7a992 #b9b6ae', r: '#8a8d8d #a0533f #6c7276 #7d8a86 #9a6a52', t: [2, 2, 7, 0, 0], p: .45, lo: [8, 4, 0], mid: [8, 4, 7, 4], up: 10, tw: [2, 2, 4, 2, 1] },
  th: { w: '#f0dfb8 #e3c9a0 #d9e2da #f2ece0 #e9c4a8 #cfd9c4 #c9b08c', r: '#a8452f #8c3b2a #4f7a5b #b5603a #6e4a3a #47687d', t: [6, 3, 3, 0, 0], p: .78, lo: [6, 8, 5], mid: [8, 4, 8], up: 11, tw: [1, 2, 3, 2, 2] },
  in: { w: '#e8b48c #f0d9a0 #d98f7a #a8c4cf #e6d3bd #c7d3a4 #e5a7a0 #f1e8d8', r: '#a39a8c #b8ad9c #9a5a44 #c2b8a6', t: [1, 1, 9, 0, 0], p: .4, lo: [5, 4, 8], mid: [4, 8, 4], up: 7, tw: [1, 0, 2, 2, 0], tank: 1 },
  ar: { w: '#e2cda6 #d8bd92 #ecdfc6 #cfae83 #f0e8d8 #c9a67c #dcc8a6', r: '#cdb892 #bda27a #d9cbae #b8a684', t: [0, 0, 1, 0, 0], p: .3, lo: [5], mid: [5, 4, 5], up: 0, tw: [2, 4, 3, 2, 3], tank: 1 },
  he: { w: '#e8dcc2 #dccdac #efe8d8 #d4c3a0', r: '#c9bea6 #b9715a #d6ccb6', t: [0, 2, 8, 0, 0], p: .4, lo: [5, 1], mid: [4, 1], up: 9, tw: [0, 1, 2, 2, 0], tank: 1 },
  el: { w: '#f4f1ea #ece6da #f0e2c4 #e6cfae #f8f7f3', r: '#b5694a #c9c4b8 #a85c42 #d8d4ca', t: [1, 4, 6, 0, 0], p: .36, lo: [1, 5], mid: [4, 1, 4], up: 11, tw: [0, 0, 2, 1, 0], tank: 1 },
  cy: { w: '#e6cf94 #dcc7a4 #c9d3c4 #e3dccd #d9b79a #b9b3a6 #a8b8c4', r: '#5f7d62 #7a4a40 #8b8f92 #4d6470 #93705c', t: [4, 5, 2, 0, 0], p: .62, lo: [6, 6, 3], mid: [7, 7, 1], up: 15, tw: [4, 0, 2, 1, 3] },
  ka: { w: '#d9b48c #c98f6c #e3cfae #b97a5c #d6c2a2', r: '#a3523c #8f4a38 #7c6a5c', t: [3, 5, 2, 0, 0], p: .42, lo: [4, 1], mid: [7, 4], up: 13, tw: [1, 1, 1, 1, 0] },
  de: { w: '#f0e4c4 #e9d3a0 #f3eee0 #dfc8b0 #cfdac4 #e8c9a8 #d9d2c4', r: '#9c4a36 #84402f #a8583e #5c5552 #74443a', t: [8, 2, 1, 1, 0], p: 1.05, lo: [2, 1, 1, 0], mid: [1, 1, 2, 0], up: 24, tw: [0, 0, 2, 1, 0] },
  nl: { w: '#8c4f3e #7a4436 #a0604a #6e4238 #b07a60 #d9d0c0 #59433c', r: '#7c3f30 #4c4a4c #96503a #3f4144', t: [5, 1, 3, 1, 4], p: 1.1, lo: [3], mid: [3, 3, 1], up: 19, tw: [1, 0, 2, 1, 0] },
  no: { w: '#9c3a2c #d9b35c #efeadd #b5493a #6f8a94 #e3cf9c #5f6d58 #c9843c', r: '#3f4245 #55504c #6e3f36 #4a5458', t: [9, 1, 2, 0, 0], p: .9, lo: [6], mid: [1, 0, 6], up: 20, tw: [0, 0, 1, 1, 0] },
  fr: { w: '#e9dcc0 #dfcfae #f0e8d6 #d6c4a2 #e4d6bc', r: '#5f6a75 #6c7681 #525c66 #96583f #7b8690', t: [2, 3, 1, 6, 0], p: .85, lo: [1], mid: [1], up: 27, tw: [0, 0, 1, 2, 0] },
  it: { w: '#e0a868 #d98c5c #ecc890 #c97a55 #eedcb8 #d9a088 #e6bf7c', r: '#b0603f #a3553a #bd7048 #9a5b42', t: [2, 7, 1, 0, 0], p: .36, lo: [1], mid: [1], up: 24, tw: [0, 0, 1, 1, 0] },
  es: { w: '#f4efe4 #ead0a0 #e0a878 #f2e6cc #d98f70 #eed9b4', r: '#b8694a #a85a3e #c47c58 #9c5a42', t: [2, 6, 3, 0, 0], p: .34, lo: [1, 1, 5], mid: [1, 4, 1], up: 21, tw: [0, 0, 1, 1, 0] },
  pt: { w: '#f0ece0 #e8c25c #7fa8c4 #d98a78 #a8c49c #ecd8b4 #c9788c', r: '#b4603f #a8573a #c0704c', t: [2, 6, 2, 0, 0], p: .42, lo: [1, 1, 0], mid: [1, 4], up: 19, tw: [0, 0, 2, 2, 0] },
  pl: { w: '#ecd9a4 #dcb890 #d3dcc0 #e8cfc0 #f0e8d4 #c4cfd6 #dba98c', r: '#a34f38 #8f4734 #b0603f #5e5a58', t: [6, 3, 2, 1, 0], p: .92, lo: [1, 0], mid: [1, 7, 1], up: 22, tw: [1, 0, 1, 1, 1] },
  tr: { w: '#ecd2a8 #e2b48c #f0e6d2 #c9d2cf #d9a48c #e8c8b4', r: '#b0553c #a34d36 #bd6a48 #8e8a84', t: [1, 7, 3, 0, 0], p: .38, lo: [4, 1], mid: [4, 4, 1], up: 18, tw: [0, 1, 3, 2, 0] },
  vi: { w: '#f0d070 #e8e2d0 #a8cfc0 #f0b8a0 #b8d0e0 #ecc890 #d8e0b0', r: '#a8482f #8a8f8c #b55c3c #4f7d8a', t: [2, 1, 7, 0, 0], p: .5, lo: [8, 4], mid: [8, 4], up: 9, tw: [1, 1, 3, 2, 1], tank: 1 },
  ms: { w: '#f0e4cc #e0c8a0 #cfe0d8 #f0d0b0 #d8c0b0 #f4f0e6', r: '#a84a30 #b85a38 #8c4230 #6d4c40 #56707a', t: [3, 7, 1, 0, 0], p: .6, lo: [4, 0], mid: [8, 4], up: 11, tw: [1, 1, 3, 2, 2] },
  tw: { w: '#e6e0d4 #cfc4b4 #b9b4aa #d9b8a4 #a8a49c #e9d9c4 #9fb0a8', r: '#4f7a68 #a85a48 #7f8a90 #5a7f9a #8c4a40', t: [3, 1, 7, 0, 0], p: .35, lo: [8, 8, 4], mid: [8, 8, 4], up: 15, tw: [1, 1, 3, 2, 1], tank: 1 },
  chs: { w: '#eceae4 #f4f2ec #d8d4cc #c9bfb0 #e3d3c0 #b8b4ac', r: '#3f4448 #4a4f52 #5c6064 #84503f', t: [5, 1, 5, 0, 1], p: .55, lo: [8, 4, 12], mid: [8, 4, 7, 4], up: 12, tw: [2, 2, 4, 2, 1] },
  ph: { w: '#e8dcc0 #cfe0dc #f0c8a8 #d8d0c4 #b8ccd8 #f0e0a0', r: '#a83f30 #4f7a5c #7a8a94 #9a5a3c #3f6a8c', t: [6, 4, 2, 0, 0], p: .5, lo: [4, 8, 10], mid: [8, 4], up: 12, tw: [1, 1, 3, 2, 1], tank: 1 },
  ins: { w: '#f0dca0 #e8a888 #a8d0c0 #f4ece0 #d8a0a8 #c8d890 #b0c4e0', r: '#a8492f #b85a38 #8c3f2c #c0b4a0', t: [3, 6, 5, 0, 0], p: .62, lo: [4, 5, 0], mid: [4, 8], up: 11, tw: [1, 0, 2, 2, 0], tank: 1 },
  bd: { w: '#c06a50 #d9b088 #e8d8b8 #b05a44 #c8d0b0 #e0b0a0', r: '#9aa0a0 #b0aca0 #7f8a8c #a89a88', t: [4, 1, 8, 0, 0], p: .42, lo: [3, 10, 4], mid: [4, 3, 8], up: 7, tw: [0, 0, 1, 1, 0], tank: 1 },
  him: { w: '#f0e8d8 #e0c8a8 #b87058 #ece0cc #a85c48 #d8c0a0', r: '#6a5a4c #7f4a3a #8a8c8c #5c6468', t: [3, 1, 6, 0, 0], p: .4, lo: [12, 3, 5], mid: [3, 4], up: 11, tw: [2, 1, 1, 1, 0] },
  per: { w: '#d0a878 #c89c6c #dcbc90 #e4ccA4 #bc9064 #d4b48c'.toLowerCase(), r: '#c4a47c #b8956c #d0b48c', t: [0, 0, 1, 0, 0], p: .3, lo: [11, 5, 3], mid: [3, 4, 5], up: 0, tw: [1, 1, 2, 2, 0], tank: 1 },
  cas: { w: '#e4d0a8 #d8c4a0 #ece4d0 #c8b490 #d0dce0 #e0b890', r: '#8a9298 #a0a8a8 #7a5a48 #98a08c', t: [4, 4, 4, 0, 0], p: .42, lo: [11, 0, 5], mid: [7, 7, 4], up: 9, tw: [1, 0, 2, 1, 1] },
  mon: { w: '#e8e0d0 #d0c0a0 #b8c8d0 #d8a890 #c8d0b8', r: '#a03c34 #3f6a94 #4a7f5a #8a4f3c #6a7078', t: [5, 4, 2, 0, 0], p: .5, lo: [6, 10, 0], mid: [7, 7], up: 10, tw: [1, 0, 2, 1, 0] },
  yem: { w: '#a87850 #986a44 #b88c60 #c49c70 #8c6040', r: '#b08c64 #a07c58', t: [0, 0, 1, 0, 0], p: .3, lo: [11, 12], mid: [11, 5], up: 0, tw: [2, 2, 1, 1, 0] },
  gulf: { w: '#ecdcc0 #e0cca8 #f0e8d8 #d8c4a4 #f4eee4', r: '#d4c4a8 #c8b494 #e0d4bc', t: [0, 1, 9, 0, 0], p: .3, lo: [5, 5, 0], mid: [4, 9, 5], up: 5, tw: [3, 5, 3, 1, 4], tank: 1 },
  lev: { w: '#ecdcb8 #e0cca4 #f0e4cc #d8c498 #e8d4b4', r: '#d0c0a0 #c4b490 #b8694c', t: [0, 1, 8, 0, 0], p: .35, lo: [12, 5], mid: [4, 12, 4], up: 8, tw: [1, 0, 2, 1, 0], tank: 1 },
  egy: { w: '#b8745a #c08468 #d8bc94 #c8a880 #a86850 #dcc8a4', r: '#b8a486 #a8947a #c8b494', t: [0, 0, 1, 0, 0], p: .3, lo: [3, 5, 11], mid: [3, 4, 3], up: 0, tw: [1, 0, 1, 2, 0], tank: 1 },
  mgr: { w: '#f4f0e4 #e4b48c #d08c68 #ecdcc0 #c87858 #f8f4ec #e0c49c', r: '#d8c8a8 #c8b08c #b4603f #e0d4bc', t: [0, 1, 8, 0, 0], p: .32, lo: [5, 11, 5], mid: [4, 1, 5], up: 6, tw: [1, 0, 2, 1, 0], tank: 1 },
  sahel: { w: '#b88054 #a87048 #c49064 #cca074 #985f3c', r: '#a87c54 #b88c60 #9c9488 #8a8880', t: [1, 0, 6, 0, 0], p: .3, lo: [11, 11, 5], mid: [4, 5], up: 5, tw: [0, 0, 1, 1, 0] },
  wafr: { w: '#d8a878 #e8d0a0 #c88860 #a8c0b0 #f0dcb4 #c4b8a4 #d09880', r: '#a8603c #98482c #a8aca8 #7a8890 #b87850', t: [5, 5, 1, 0, 0], p: .48, lo: [10, 5, 0], mid: [4, 4, 8], up: 9, tw: [0, 0, 1, 1, 0], tank: 1 },
  eafr: { w: '#d0b088 #b8a890 #e0c8a0 #a88468 #c8c0b0 #d89878', r: '#a0a8a8 #8a9698 #9c4a34 #4a7a60 #3f6a90', t: [6, 3, 2, 0, 0], p: .42, lo: [10, 12, 0], mid: [4, 0], up: 8, tw: [0, 1, 1, 1, 0], tank: 1 },
  safr: { w: '#e0c8a0 #c08060 #ece0c8 #a86c50 #d4b890 #f0ece0', r: '#a0523a #8a8e8e #7a4634 #6a7274 #b0a898', t: [5, 5, 2, 0, 0], p: .42, lo: [3, 0, 10], mid: [3, 4], up: 9, tw: [1, 1, 1, 1, 0] },
  alp: { w: '#f0e8d8 #e4d0ac #a87c54 #f4f0e8 #8c6240 #d8c8a8', r: '#7a4638 #5c4a40 #6a6a6c #8c5442', t: [9, 1, 1, 0, 0], p: .62, lo: [6, 1, 6], mid: [1, 4, 1], up: 20, tw: [0, 0, 1, 1, 0] },
  ice: { w: '#b03c34 #f0ece4 #3f6a8c #d8b040 #4a7a5c #c8ccd0 #e0e0dc #2f3f4c', r: '#a03028 #2f5a80 #3f6a4c #3a3e44 #8a9094', t: [8, 2, 2, 0, 0], p: .85, lo: [10, 6, 10], mid: [1, 4], up: 13, tw: [0, 0, 1, 1, 0] },
  bal: { w: '#ecd8b0 #e4b890 #d8c8b0 #c88c68 #e8dcc8 #d4d0b8 #b86c50', r: '#b0553a #a04a34 #bc6644 #8c4030', t: [3, 7, 1, 0, 0], p: .5, lo: [1, 0, 3], mid: [4, 7, 1], up: 15, tw: [1, 0, 1, 1, 0] },
  balt: { w: '#e4c070 #d0a068 #b8c0a8 #ecdcb0 #a8644c #c4b8a0', r: '#8a4030 #5c5e60 #a05038 #6c5c50', t: [8, 2, 2, 1, 0], p: .92, lo: [6, 6, 1], mid: [1, 7], up: 17, tw: [1, 0, 1, 1, 0] },
  bri: { w: '#b0a898 #ece8e0 #a09888 #f0ece4 #c0b8a4', r: '#3f464e #4a525a #565e66', t: [9, 1, 0, 1, 0], p: 1.1, lo: [12, 1, 12], mid: [1, 12], up: 18, tw: [0, 0, 1, 1, 0] },
  sco: { w: '#a89c88 #948a7c #c0ae94 #b88c78 #e4dfd4 #867e74', r: '#44494f #50565c #5c5a58', t: [8, 3, 1, 1, 1], p: .92, lo: [12, 0, 12], mid: [12, 12, 1], up: 18, tw: [1, 0, 1, 1, 0] },
  ire: { w: '#f0ece0 #e4c878 #c86858 #7fa0b4 #a8a090 #d8dcc4 #94584a', r: '#484d54 #565a60 #6a6864', t: [9, 2, 1, 0, 0], p: .85, lo: [1, 12, 0], mid: [3, 1], up: 14, tw: [1, 0, 1, 1, 0] },
  usne: { w: '#9c5a48 #ece4d8 #8a4c3e #c8d0d4 #b0785c #7f8c94 #dcd0b4', r: '#4c4e54 #5c5650 #6c6a68 #3f4448', t: [6, 3, 3, 2, 0], p: .82, lo: [6, 3, 6], mid: [3, 3, 9], up: 13, tw: [7, 1, 2, 2, 3] },
  ussw: { w: '#d8ac80 #c8946c #e4c8a0 #b87c58 #dcb894 #ecd8bc', r: '#a8583c #b8a48c #9c4c34 #c0ac90', t: [1, 4, 6, 0, 0], p: .34, lo: [11, 5, 5], mid: [4, 0, 9], up: 8, tw: [3, 1, 2, 2, 0] },
  uss: { w: '#a8644c #ece4d4 #b8785c #d8ccb4 #c4d0d0 #94543f #e4d8c0', r: '#5a5450 #6c625a #8a8c8c #4a4a4c', t: [5, 7, 1, 0, 0], p: .7, lo: [3, 6, 3], mid: [3, 9, 4], up: 11, tw: [4, 1, 3, 2, 2] },
  can: { w: '#dcd4c4 #a8b0b4 #b07058 #c8bca0 #8c9a90 #e8e4dc #7c6a5c', r: '#4c4e52 #5e5a56 #3f4a50 #6c645c', t: [7, 5, 1, 0, 0], p: .75, lo: [6, 6, 3], mid: [4, 3, 9], up: 12, tw: [3, 1, 3, 4, 1] },
  que: { w: '#a89a88 #96584a #c8bca8 #b0785c #dcd8cc #8a8278', r: '#8a3c34 #4f6a74 #9aa4a8 #5c5e60', t: [4, 2, 4, 5, 0], p: .85, lo: [12, 3, 6], mid: [3, 4, 3], up: 15, tw: [2, 1, 2, 2, 1] },
  mex: { w: '#e87c50 #f0c040 #4f90b0 #d8587c #f0e4c8 #5ca078 #e8a878 #c85040', r: '#c8b8a0 #b0583c #d4c8b0 #a89c8c', t: [1, 1, 9, 0, 0], p: .34, lo: [5, 1, 5], mid: [4, 1, 0], up: 6, tw: [1, 1, 2, 2, 0], tank: 1 },
  col: { w: '#f4f0e4 #b8644a #e8b450 #c87858 #7fb0a8 #ecd8b0 #a8583f', r: '#a85638 #b8654a #98482f #8c8c88', t: [4, 4, 3, 0, 0], p: .42, lo: [3, 4, 0], mid: [3, 4, 3], up: 11, tw: [1, 1, 1, 2, 0], tank: 1 },
  and: { w: '#b87850 #a86848 #d8b48c #c08c64 #ecdcc0 #986044 #d0a078', r: '#a8583c #98523a #a0a4a0 #b46c4c', t: [6, 3, 4, 0, 0], p: .48, lo: [11, 3, 1], mid: [3, 3, 4], up: 11, tw: [0, 0, 1, 1, 0], tank: 1 },
  bra: { w: '#e8b878 #f0ece0 #c86c50 #7fb4c0 #e8d470 #d89080 #a8c890 #b86a50', r: '#b05a3c #a04e34 #c06c4c #a8a49c', t: [3, 5, 4, 0, 0], p: .4, lo: [3, 4, 1], mid: [4, 4, 0], up: 9, tw: [1, 0, 1, 2, 0], tank: 1 },
  arg: { w: '#ece4d0 #d8c09c #b87860 #e8d4b4 #c8c4b8 #d4a084', r: '#a8583f #9c9c98 #8c4a38 #b8b0a0', t: [2, 4, 6, 1, 0], p: .42, lo: [0, 1, 3], mid: [4, 1, 4], up: 11, tw: [1, 0, 1, 2, 0], tank: 1 },
  car: { w: '#f0a890 #a8dcd0 #f4e090 #e88ca0 #98c0e0 #f4f0e4 #c8e0a0 #e8b070', r: '#a83c30 #b8bcbc #4f8a70 #3f78a0 #8c8c88', t: [3, 7, 1, 0, 0], p: .58, lo: [6, 10, 4], mid: [4, 1], up: 10, tw: [0, 0, 1, 1, 0], tank: 1 },
  aus: { w: '#a8604a #e8dcc4 #c49474 #dcd4c8 #b8745a #c8ccc4 #8c5444', r: '#a04c38 #6a7278 #8a9298 #4c5a5c #b8b0a4', t: [3, 8, 1, 0, 0], p: .52, lo: [3, 6, 3], mid: [4, 9, 3], up: 10, tw: [1, 2, 3, 3, 1] },
  nz: { w: '#f0ece0 #d8dcd4 #c4a884 #a8b8b8 #e8dcc0 #a8644c', r: '#a03c34 #3f5a4c #4a5a68 #8a8e90 #5c4c48', t: [4, 7, 1, 0, 0], p: .52, lo: [6, 6, 10], mid: [0, 4], up: 10, tw: [1, 1, 2, 2, 0] },
  pac: { w: '#e8dcc0 #a8d0c8 #c8a878 #f0c8a0 #d0e0d8 #b89468', r: '#8a6c44 #a09478 #a84838 #4f8a78 #9ca4a4', t: [5, 6, 1, 0, 0], p: .95, lo: [6, 10, 6], mid: [4, 0], up: 10, tw: [0, 0, 1, 1, 0] },
  gb: { w: '#96594a #a86a54 #7f4a3e #c4a488 #b5846a #e3dccb #8b5a48', r: '#4f5258 #6a4a40 #5c5f66 #7a4c3e', t: [8, 3, 1, 0, 0], p: .82, lo: [3], mid: [3, 3, 1], up: 15, tw: [1, 1, 2, 1, 1] },
  us: { w: '#ece6da #cfd6d6 #c4b89e #a8b4a0 #8f9ca6 #d9c8a8 #a56f58 #b8c4cc #e0d6c0', r: '#5a5754 #6f6a64 #4a494a #7a6a5c #55606a', t: [5, 5, 1, 1, 0], p: .58, lo: [6, 6, 3], mid: [3, 9, 0], up: 11, tw: [6, 1, 3, 2, 2] },
  hot: { w: '#d9b48c #c9966c #e8d8b8 #b57a58 #cfc0a0 #a8c0b8 #e0a888', r: '#9a5a40 #a8a8a4 #7f4a38 #b5b0a4 #6f7f86', t: [6, 3, 3, 0, 0], p: .4, lo: [5, 5, 0], mid: [4, 0], up: 7, tw: [0, 0, 1, 1, 0], tank: 1 },
  cool: { w: '#e4dccb #cfc6b4 #bfae98 #ddd2bc #a89884', r: '#5b5a5a #7a5548 #6d7074', t: [6, 3, 2, 0, 0], p: .75, lo: [0, 6, 1], mid: [0, 1], up: 13, tw: [1, 0, 1, 1, 0] }
};
for (const k in K) { K[k].w = hex(K[k].w); K[k].r = hex(K[k].r); }

/* ---------- 国・州の表と気候 ---------- */
let REG = null; const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const ready = fetch(new URL('./regions.json', import.meta.url)).then(r => r.json()).then(d => { // 失敗しても言葉からの推定だけで動く
  const b = un(d.g), G = new Uint16Array(d.w * d.h); let p = 0, o = 0; const vi = () => { let v = 0, s = 0, x; do { x = b[p++]; v |= (x & 127) << s; s += 7; } while (x & 128); return v; }; while (p < b.length) { const v = vi(), n = vi(); G.fill(v, o, o += n); } REG = { ...d, G, C: un(d.c) };
}).catch(() => { });
const wrap = (x, n) => ((x % n) + n) % n;
export function regionAt(lat, lon) { if (!REG) return null; const v = REG.G[Math.max(0, Math.min(REG.h - 1, Math.floor((90 - lat) / 180 * REG.h))) * REG.w + wrap(Math.floor((lon + 180) / 360 * REG.w), REG.w)]; return v ? REG.r[v - 1] : null; }
export function climate(lat, lon) { // dry 乾燥 0–1, cold 最寒月の気温（℃）
  if (!REG) { const a = Math.abs(lat); return { dry: 0, cold: 27 - Math.max(0, a - 15) * .75 }; } const v = Math.max(0, Math.min(178.99, 89.5 - lat)), u = lon + 179.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; let d = 0, c = 0;
  for (const [a, b, w] of [[0, 0, (1 - f) * (1 - g)], [1, 0, f * (1 - g)], [0, 1, (1 - f) * g], [1, 1, f * g]]) { const q = REG.C[(j + b) * 360 + wrap(i + a, 360)]; d += (q >> 4) * w; c += (q & 15) * w; } return { dry: d / 15, cold: c * 52 / 15 - 25 };
}
export const soft = c => { if (c[2] < c[1] * .62 && c[0] >= c[1] * .92 && c[1] > c[0] * .84) c = [c[0], c[0] * .84, c[2]]; /* 純粋な黄色は日陰で黄緑に見えるので山吹へ寄せる */ const l = c[0] * .3 + c[1] * .55 + c[2] * .15, d = Math.max(...c) - Math.min(...c), k = d > 84 ? (84 + (d - 84) * .12) / d : 1, L = l < 72 ? 60 + l / 6 : l; return c.map(v => Math.max(38, Math.min(248, 10 + .95 * (L + (v - l) * k)))); }; // 地図に登録された真っ黒や原色を、実際の塗装らしい濃さへ寄せる
const pal = a => { if (!a) return null; const o = []; let t = 0; for (let i = 1; i < a.length; i += 2) { t += a[i + 1]; o.push([soft([0, 2, 4].map(k => parseInt(a[i].slice(k, k + 2), 16))), t]); } return { k: a[0] / 100, o, t }; };
const draw = (P, u) => { u *= P.t; for (const [c, t] of P.o) if (u < t) return c; return P.o[0][0]; };
const FACE = [3, 2, 6, 12, 10, 11, -1, -1], TINT = [hex('#9c5a48 #a86a54 #8a4c3e #b57a60 #7f4a3e'), null, null, hex('#b8ac98 #a89c88 #c8b89c #9a9084'), hex('#a8b0b4 #8fa0a8 #b8b4a8 #7f98a0 #b0886c'), hex('#b88054 #a87048 #c49064 #cca074'), null, null]; // 素材 → 外壁と色

export function culture(V, lat, lon, B, m) { // z14 タイルごとに 1 度だけ
  if (V._cu) return V._cu; const { dry, cold } = climate(lat, lon), rg0 = regionAt(lat, lon), rg = rg0?.[0] === 'GE' ? ['GE', '', 'ka'] : rg0 /* ジョージア国の集計には米国の州が混じるので使わない */, S = {}, add = (k, v) => { S[k] = (S[k] || 0) + v; }, N = [...(V._n || [])]; for (const f of V.poi || []) if (f.p.name) N.push(f.p.name); for (const f of V.place || []) if (f.p.name) N.push(f.p.name);
  const st = Math.max(1, Math.floor(N.length / 500)); let kana = 0; for (let i = 0; i < N.length; i += st) { const s = N[i]; let hit = 0; for (const [k, r] of SCRIPT) if (r.test(s)) { add(k, 1.6); if (k === 'ja') kana++; hit = 1; break; } if (!hit) for (const [k, r] of WORD) if (r.test(s)) { add(k, 1); break; } }
  if (kana > 2 && S.zh) { S.ja += S.zh; S.zh = 0; } // 漢字だけの名前も、かなが混じる街なら日本語とみなす
  let ar = 0, n = 0, cov = 0; const own = []; for (const b of B) { if (b.br || b.lm || b.mh > 1) continue; n++; cov += b.ar; if (b.h < 14 && b.ar < 900) ar += b.ar; if (b.col != null && own.length < 400) own.push(b); }
  const dens = cov / ((4096 * m) ** 2); // 建ぺい率。詰まった街か、庭の広い郊外か
  if (S.en) { const e = S.en; S.en = 0; add(dens > .13 && lon > -30 && lat > 48 ? 'gb' : Math.abs(lat) < 24 ? 'hot' : 'us', e); if (lon > -12 && lon < 3 && lat > 49) { add('gb', e * 2); } }
  if (Math.abs(lat) < 24 && (S.es || S.pt || S.fr)) add('hot', ((S.es || 0) + (S.pt || 0) + (S.fr || 0)) * .5); // 熱帯では土地の素材が混じる
  if (!Object.values(S).some(v => v > 0)) add(dry > .5 ? 'ar' : Math.abs(lat) < 25 ? 'hot' : 'cool', 1);
  const T = Object.entries(S).filter(e => K[e[0]] && e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3), sum = T.reduce((a, e) => a + e[1], 0) || 1; let L = T.filter(e => e[1] > sum * .12).map(e => [e[0], e[1] / sum]); const s2 = L.reduce((a, e) => a + e[1], 0) || 1; L = L.map(e => [e[0], e[1] / s2]);
  if (rg) { const f = K[rg[2]] ? rg[2] : 'cool'; L = [[f, .86], ...L.filter(e => e[0] !== f && e[0] !== 'us' && e[0] !== 'hot').map(e => [e[0], e[1] * .14])]; } // 土台は国・州、言葉で少し混ぜる（移民街や旧市街の名残）
  const t2 = L.reduce((a, e) => a + e[1], 0); return V._cu = { L: L.map(e => [K[e[0]], e[1] / t2]), id: L[0][0], own, dry, cold: Math.max(0, Math.min(1, (2 - cold) / 16)), dens, ty: rg && styles(rg[0], rg[1], lat, lon), rf: rg?.[3], mt: rg?.[4], pw: pal(rg?.[5]), pr: pal(rg?.[6]) };
}
const wpick = (t, u) => { let s = 0; for (const v of t) s += v; u *= s; for (let i = 0; i < t.length; i++) if ((u -= t[i]) < 0) return i; return 0; };
const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
function typed(C, b, h) { // 国ごとの型から、大きさと街の詰まり具合に合うものを選ぶ。合うものが少なければ汎用のまま
  if (!C.ty || b.mh || b.br || b.lm) return null; const H = b.h0 ?? b.h, U = Math.max(.12, ss(.03, .15, C.dens)), R = Math.max(.08, 1 - ss(.07, .19, C.dens)), W = []; let s = 0;
  for (const t of C.ty.T) { const fit = b.ar < (t.hi >= 40 ? 4200 : t.hi > 14 ? 1600 : t.t === 5 ? 170 : 950) && (b.known ? H > t.lo * .78 && H < t.hi * 1.25 : t.lo < 12 && t.hi < 60) && !(t.hi >= 40 && b.ar < 90), w = fit ? t.n * (t.at === 'u' ? U : t.at === 'r' ? R : 1) : 0; s += w; W.push(w); }
  if (s < 2 || h(31) > s / (s + C.ty.g)) return null; let u = (h(32) < .42 ? hash(b.bx >> 7, b.by >> 7, 9) : h(33)) * s, i = 0; while (i < W.length - 1 && (u -= W[i]) >= 0) i++; const t = C.ty.T[i];
  if (!b.known && !b.tg?.h) { b.h0 ??= b.h; b.h = t.lo + (Math.min(t.hi, t.lo + (C.dens > .1 ? 9 : 4) + (b.ar > 180 ? 3 : 0)) - t.lo) * b.q ** 1.2; } return t; // 高さが分からない建物は、型の高さから決める
}
export function look(C, b) { // 1 棟ごとの見た目。近所どうしは似せ、棟ごとに少しずつ変える
  const n = b.n, block = hash(b.bx >> 7, b.by >> 7, 3), h = i => hash(n, i, 41); let u = h(1) * .7 + block * .3, k = C.L[0][0]; for (const [q, w] of C.L) { k = q; if ((u -= w) < 0) break; }
  const ix = (a, i) => a[Math.floor((h(i) * .6 + hash(b.bx >> 7, b.by >> 7, i) * .4) * a.length) % a.length], flat = C.dry > .55, t = k.t.slice();
  if (C.rf) { const e = t.reduce((a, v) => a + v, 0), q = C.rf, s = q[0] + q[1] + q[2] + q[3]; if (s) for (let i = 0; i < 4; i++) t[i] = t[i] / e * (100 - s) + q[i]; if (s) t[4] = t[4] / e * 100; } // 実測の屋根形。件数が少ない地域ほど型どおりになる
  if (flat) { t[0] *= .4; t[1] *= .5; t[3] = 0; } if (C.cold > .3) t[2] *= 1 - C.cold * .6; // 乾燥地は平らに、雪国は急に
  let w = ix(k.w, 5), r = ix(k.r, 7), lo = k.lo[Math.floor(h(10) * k.lo.length)], mid = k.mid[Math.floor(h(11) * k.mid.length)]; if (C.pr && h(13) < C.pr.k) r = draw(C.pr, h(14)); if (C.pw && h(15) < C.pw.k) w = draw(C.pw, h(16));
  if (C.mt && b.h < 30) { let u = h(17) * 170; for (let i = 0; i < 8; i++) { const v = C.mt[i] * (i === 4 ? (b.h < 9 ? .5 : 0) : i === 5 && b.h > 14 ? 0 : 1); if ((u -= v) < 0) { if (FACE[i] > 0) { lo = mid = FACE[i]; if (TINT[i] && h(18) < .8) w = ix(TINT[i], 19); } break; } } } // 実測の壁の素材
  if (lo === 11 && b.h < 14 && w[0] < w[2] + 25) w = ix(TINT[5], 19); if (C.own.length > 12 && h(6) < .5) w = null;
  if (w && C.ty && h(38) < .5) { let s = 0, i = 0; const A = C.ty.T.filter(t => t.at !== (C.dens > .1 ? 'r' : 'u')); for (const t of A) s += t.n; if (s) { let u = h(39) * s; while (i < A.length - 1 && (u -= A[i].n) >= 0) i++; w = ix(A[i].w, 5); } } // 汎用の形にも、その国の壁の色を半分ほど混ぜる
  if (w && b.h > 22) { const g = (w[0] + w[1] + w[2]) / 3; w = w.map(v => v + (g * 1.04 - v) * (b.h > 45 ? .72 : .4)); } // 大きな建物ほど落ち着いた色に
  const T = typed(C, b, h); if (T) { // 型どおりの色を基本に、一部は実測の色を残して混ぜる
    const own = C.own.length > 12 && h(34) < .22, m = !own && C.pw && T.x !== 'k' && h(35) < C.pw.k * .28; return { w: own ? null : m ? draw(C.pw, h(16)) : ix(T.w, 5), r: C.pr && T.t !== 2 && h(36) < C.pr.k * .22 ? draw(C.pr, h(14)) : ix(T.r, 7), a: ix(T.a, 37), t: T.t, p: T.p * (.88 + h(9) * .24), lo: T.f, mid: T.f, up: T.t === 2 ? 0 : Math.max(T.hi * 1.3, b.ar > 850 ? 17 : 7), tw: T.f === 37 ? k.tw : [0, 0, 0, 0, 0], tank: 0, res: 1, u: h(12), T };
  }
  return { w, r, t: wpick(t, h(8)), p: k.p * (1 + C.cold * .25) * (1 - C.dry * .3) * (.85 + h(9) * .3), lo, mid, up: k.up || (t[0] + t[1] > 25 ? 7 : 0), tw: k.tw, tank: k.tank || flat, res: k.res ?? (k.up >= 17 && b.h < 40 ? .88 : k.mid.includes(8) || k.mid.includes(7) ? .62 : k.mid.includes(4) ? .4 : .12), u: h(12) };
}

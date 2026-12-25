// 看板の文字。その土地の言葉と、近くに実在する店の名前から 1 枚の絵にまとめる
import * as THREE from '../vendor/three.module.min.js';
import { patch, U } from './shaders.js';

const W = {
  ja: '居酒屋|ラーメン|薬局|喫茶 純|カラオケ|寿司|焼肉|古書店|美容室|歯科|不動産|酒場|弁当|質屋|銭湯|理容|うどん|焼鳥|麻雀|花屋|駐車場|整骨院|学習塾|和菓子',
  ko: '치킨|노래방|약국|미용실|삼겹살|커피|부동산|PC방|분식|병원|김밥|호프|안경|세탁소|학원|찜질방|국밥|편의점|당구장|떡볶이',
  zhs: '火锅|药店|面馆|超市|烧烤|茶馆|理发店|银行|饺子馆|水果店|宾馆|网吧|川菜|便利店|服装|小吃|五金|书店|包子铺|手机维修',
  zht: '茶餐廳|藥房|牛肉麵|燒臘|珠寶金行|海鮮酒家|當舖|涼茶|冰室|髮型屋|中醫|雲吞麵|麻雀館|眼鏡|餅店|五金行|便當|珍珠奶茶|旅館|牙科',
  th: 'ร้านอาหาร|ร้านขายยา|ก๋วยเตี๋ยว|นวดไทย|กาแฟ|ร้านทอง|ตัดผม|ซักรีด|ส้มตำ|ข้าวมันไก่|ผลไม้|เสื้อผ้า|ร้านเครื่องเขียน|ธนาคาร',
  vi: 'PHỞ BÒ|CÀ PHÊ|BÁNH MÌ|NHÀ THUỐC|TẠP HÓA|BÚN CHẢ|CƠM TẤM|BIA HƠI|HỚT TÓC|XE MÁY|KHÁCH SẠN|TRÀ SỮA|VÀNG BẠC|HOA TƯƠI',
  id: 'WARUNG MAKAN|APOTEK|NASI GORENG|KOPI|TOKO BUKU|BAKSO|SATE AYAM|LAUNDRY|SALON|BENGKEL|MIE AYAM|TOKO EMAS|BUAH SEGAR|PULSA',
  tl: 'SARI-SARI STORE|BAKERY|LECHON|CARINDERIA|BOTIKA|HALO-HALO|LOAD NA DITO|PAWNSHOP|BARBER|TAPSILOG|FRESH BUKO|UKAY-UKAY|WATER REFILLING|LUGAW',
  hi: 'मिठाई भंडार|दवाखाना|चाय|कपड़ा घर|होटल|ज्वैलर्स|किराना स्टोर|ढाबा|साड़ी|लस्सी|पुस्तक भंडार|पान|मोबाइल|दर्जी|फल|STD ISD PCO',
  bn: 'মিষ্টি|ফার্মেসি|চা ঘর|কাপড়|হোটেল|বই ঘর|বিরিয়ানি|জুয়েলার্স|দর্জি|মোবাইল|ফল|সেলুন|মুদি দোকান|পোশাক',
  ar: 'مطعم|صيدلية|مقهى|مخبز|عطور|ذهب ومجوهرات|شاورما|حلويات|ملابس|بقالة|توابل|سجاد|حلاق|عصير|كتب|فندق',
  fa: 'رستوران|داروخانه|چایخانه|نانوایی|فرش|طلا فروشی|کباب|بستنی|پوشاک|سوپرمارکت|ادویه|کتابفروشی|آرایشگاه|میوه',
  he: 'פלאפל|בית מרקחת|קפה|מאפייה|שווארמה|ספרים|תכשיטים|מכולת|מספרה|גלידה|פרחים|אופנה|מסעדה|יין',
  ru: 'АПТЕКА|ПРОДУКТЫ|КАФЕ|ЦВЕТЫ|КНИГИ|БАНК|САЛОН КРАСОТЫ|ПЕКАРНЯ|СТОЛОВАЯ|ОБУВЬ|ПЕЛЬМЕННАЯ|РЕМОНТ|ВИНО|ОПТИКА',
  el: 'ΤΑΒΕΡΝΑ|ΦΑΡΜΑΚΕΙΟ|ΚΑΦΕΝΕΙΟ|ΦΟΥΡΝΟΣ|ΒΙΒΛΙΑ|ΣΟΥΒΛΑΚΙ|ΚΟΣΜΗΜΑΤΑ|ΠΑΓΩΤΟ|ΨΑΡΙΑ|ΖΑΧΑΡΟΠΛΑΣΤΕΙΟ|ΑΝΘΗ|ΚΡΑΣΙΑ',
  ka: 'აფთიაქი|ხაჭაპური|ღვინო|კაფე|საცხობი|ხინკალი|წიგნები|ყვავილები|სასტუმრო|ბანკი|ხილი|მარკეტი',
  de: 'Bäckerei|Apotheke|Metzgerei|Gasthaus|Konditorei|Buchhandlung|Blumen|Weinstube|Friseur|Optiker|Brauhaus|Café|Uhren|Imbiss|Antiquitäten',
  nl: 'Bakkerij|Apotheek|Kaaswinkel|Bruin Café|Bloemen|Fietsen|Slagerij|Boeken|Patat|Kapper|Antiek|Stroopwafels|Drogist',
  no: 'Bageri|Apotek|Konditori|Blomster|Bokhandel|Kafé|Frisør|Fisk|Smørrebrød|Garn|Ure|Vinbar|Design',
  fr: 'BOULANGERIE|PHARMACIE|Café de la Place|FROMAGERIE|Librairie|TABAC|Brasserie|PÂTISSERIE|Fleuriste|Coiffeur|BOUCHERIE|Vins|Crêperie|Bistrot|Antiquités',
  it: 'GELATERIA|FARMACIA|Trattoria|PANIFICIO|Caffè|TABACCHI|Libreria|Osteria|PIZZERIA|Salumeria|Fiori|Vini|Ottica|Pasticceria|Barbiere',
  es: 'PANADERÍA|FARMACIA|Bar de Tapas|LIBRERÍA|Heladería|MERCERÍA|Zapatería|CAFETERÍA|Joyería|Frutería|Peluquería|Bodega|CARNICERÍA|Ferretería|Estanco',
  mx: 'TAQUERÍA|FARMACIA|Tortillería|ABARROTES|Paletería|PANADERÍA|Cantina|MARISCOS|Papelería|JUGOS|Pollería|Vulcanizadora|CARNITAS|Dulcería|Lonchería',
  pt: 'PADARIA|FARMÁCIA|Lanchonete|AÇAÍ|Livraria|CHURRASCARIA|Pastelaria|MERCADO|Café|Salão|SUCOS|Botequim|Sapataria|Bacalhau|Flores',
  pl: 'PIEKARNIA|APTEKA|Kawiarnia|KSIĘGARNIA|Kwiaty|SKLEP|Pierogi|Cukiernia|Fryzjer|Optyk|Bar Mleczny|Antyki|Lody',
  tr: 'LOKANTA|ECZANE|KEBAP|FIRIN|Çay Evi|KUYUMCU|BAKLAVA|Halı|KİTAPÇI|BERBER|MARKET|Dondurma|BALIK|PİDE|Baharat',
  sw: 'DUKA LA DAWA|HOTELI|NYAMA CHOMA|M-PESA HAPA|KINYOZI|CHAI|SOKO|MATUNDA|FUNDI SIMU|SALOON|MAZIWA|KITENGE|CHAPATI|BIDHAA',
  af: 'CHOP BAR|PHARMACY|HAIR SALON|PROVISIONS|PHONE REPAIR|TAILOR|COLD STORE|FRESH FISH|GOD IS GOOD SHOP|JOLLOF|FABRICS|SUYA SPOT|WELDING|BLESSED BAKERY',
  en: 'DINER|PHARMACY|PIZZA|BARBER SHOP|LIQUOR|COFFEE|LAUNDROMAT|DELI|BOOKS|BURGERS|HARDWARE|NAILS|PAWN|DONUTS|TATTOO|BAR & GRILL|FLOWERS|OPEN 24H',
  gb: 'The Red Lion|CHEMIST|FISH & CHIPS|BAKERY|The Crown|BOOKSHOP|BUTCHERS|TEA ROOMS|IRONMONGER|FLORIST|BARBERS|ANTIQUES|OFF LICENCE|The Kings Arms|NEWSAGENT'
};
export { W as WORDS };
export const SIGN = []; // いま各枠に書いてあることば
const CC = { JP: 'ja', KR: 'ko', KP: 'ko', CN: 'zhs', TW: 'zht', HK: 'zht', MO: 'zht', SG: 'zhs', TH: 'th', LA: 'th', MM: 'en', KH: 'en', LK: 'en', MV: 'en', BT: 'en', PK: 'fa', AM: 'ru', CZ: 'pl', SK: 'pl', HU: 'pl', LT: 'pl', LV: 'pl', EE: 'pl', RO: 'it', HR: 'pl', SI: 'pl', XK: 'tr', AL: 'it', DJ: 'ar', SO: 'ar', VN: 'vi', ID: 'id', MY: 'id', BN: 'id', PH: 'tl', IN: 'hi', NP: 'hi', BD: 'bn', IR: 'fa', AF: 'fa', IL: 'he', RU: 'ru', UA: 'ru', BY: 'ru', KZ: 'ru', KG: 'ru', BG: 'ru', RS: 'ru', MN: 'ru', GR: 'el', CY: 'el', GE: 'ka', DE: 'de', AT: 'de', CH: 'de', LI: 'de', NL: 'nl', NO: 'no', SE: 'no', DK: 'no', IS: 'no', FI: 'no', FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', SN: 'fr', CI: 'fr', ML: 'fr', IT: 'it', SM: 'it', VA: 'it', ES: 'es', AR: 'es', CL: 'es', UY: 'es', CO: 'es', PE: 'es', EC: 'es', VE: 'es', BO: 'es', PY: 'es', CU: 'es', DO: 'es', MX: 'mx', GT: 'mx', HN: 'mx', SV: 'mx', NI: 'mx', CR: 'mx', PA: 'mx', PT: 'pt', BR: 'pt', AO: 'pt', MZ: 'pt', PL: 'pl', TR: 'tr', AZ: 'tr', KE: 'sw', TZ: 'sw', UG: 'sw', RW: 'sw', NG: 'af', GH: 'af', ZA: 'af', ZW: 'af', ZM: 'af', ET: 'af', CM: 'af', LR: 'af', GB: 'gb', IE: 'gb', AU: 'gb', NZ: 'gb', JM: 'af' };
const FAM = { ar: 'ar', gulf: 'ar', lev: 'ar', egy: 'ar', mgr: 'ar', yem: 'ar', sahel: 'ar', per: 'fa', eafr: 'sw', wafr: 'af', safr: 'af', and: 'es', col: 'es', mex: 'mx', bra: 'pt', cy: 'ru', bal: 'ru', cas: 'ru', que: 'fr', bri: 'gb', sco: 'gb', ire: 'gb', gb: 'gb', in: 'hi', ins: 'hi', him: 'hi', ms: 'id', alp: 'de', balt: 'pl', pl: 'pl' };
export const langOf = (cc, reg, fam) => fam === 'que' ? 'fr' : CC[cc] || FAM[fam] || (W[fam] ? fam : 'en');
// 板の色 [地, 文字]
const PAL = {
  jp: ['#f4f1e8/#c01818', '#c21a16/#fff', '#f6c400/#1a1a1a', '#14305e/#fff', '#161616/#f5e6c0', '#fff/#14305e', '#0d6b3c/#fff', '#e8541c/#fff'], cn: ['#b80f12/#ffd84a', '#c8171a/#fff', '#0b3d2a/#ffd84a', '#111/#ff4a3a', '#ffd400/#b80f12', '#0a2a6a/#fff', '#101018/#4affd8'],
  eu: ['#1f3d2c/#f0e2b8', '#5a1620/#f3e3c0', '#17233f/#f1e6cc', '#1a1a1a/#e8c878', '#f0e6cf/#3a2418', '#6b4a2a/#fff2d0', '#7a9a8a/#fff'], us: ['#c8201c/#fff', '#fff/#1b3a8c', '#1b3a8c/#fff', '#f2b600/#111', '#111/#ff5a3c', '#0a7a4a/#fff', '#f4ead0/#8c2a1a'],
  ar: ['#0c6b46/#fff', '#f4ecd8/#0c4a6b', '#7a1a1a/#f7dc8a', '#0c3a6b/#fff', '#f2c430/#20180c', '#2a1c10/#f0c878', '#fff/#b01818'], in: ['#e8301c/#ffe94a', '#1c3aa0/#fff', '#ffd21c/#b01050', '#0a7a3c/#fff', '#d8186a/#fff', '#ff7a1c/#fff', '#fff/#c81c1c'],
  la: ['#e02a5a/#fff', '#f7c61c/#0a3a8c', '#0a8c8c/#fff', '#f4f0e0/#c81c1c', '#5a1c8c/#ffe14a', '#1c7a2a/#fff', '#ff6a1c/#fff']
};
const N = 1024, A = [];
for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) A.push([i * 256, j * 64, 256, 64]); // 0–31 横長
for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) A.push([i * 64, 512 + j * 256, 64, 256]); // 32–63 縦長
export const RECT = A.map(([x, y, w, h]) => [(x + 1) / N, 1 - (y + h - 1) / N, (w - 2) / N, (h - 2) / N]);
const cv = document.createElement('canvas'); cv.width = cv.height = N; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
export const uR = { value: 110 };
export const FADE = 'vec3 ic=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; transformed*=(1.-smoothstep(uClR*.84,uClR,distance(ic.xz,cameraPosition.xz)))*smoothstep(.5,1.7,distance(ic,cameraPosition));';
const m = new THREE.MeshLambertMaterial(); m.userData.uniforms = { uSg: { value: tex }, uClR: uR };
export const signMat = patch(m, { key: 'sign', vHead: 'attribute vec4 iR; varying vec2 vS; uniform float uClR;', vMain: 'vS=iR.xy+uv*iR.zw;', vPos: FADE, head: 'varying vec2 vS; uniform sampler2D uSg;', body: 'vec3 sg=texture2D(uSg,vS).rgb; diffuseColor.rgb=sg*.86; totalEmissiveRadiance+=sg*sg*uNight*1.15+sg*.03;' });

// 店の看板に、画像検索の写真を 1 枚はめ込む
export function photoSign(i, m) { const [x, y, W, H] = A[i], g = cv.getContext('2d'), v = i > 31, w = v ? W : 84, h = v ? 78 : H, k = Math.max(w / m.width, h / m.height); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(m, x + (w - m.width * k) / 2, y + (h - m.height * k) / 2, m.width * k, m.height * k); g.restore(); tex.needsUpdate = true; }
export function paint(lang, pal, names) {
  const g = cv.getContext('2d'), w = (W[lang] || W.en).split('|'), P = PAL[pal] || PAL.us, cjk = /ja|ko|zh/.test(lang), serif = pal === 'eu', F = serif ? 'Georgia, "Times New Roman", serif' : '"Hiragino Sans", "PingFang SC", "Noto Sans", "Arial", sans-serif', real = names.filter(n => n.length < 19), R = Math.random;
  const pick = (i, v) => { const L = v && cjk ? real.filter(n => n.length < 8 && /[\u3040-\u9fff\uac00-\ud7af]/.test(n)) : real; return i % 5 < 2 && L.length ? L[(i * 7) % L.length] : w[i % w.length]; };
  A.forEach(([x, y, W0, H0], i) => {
    const [bg, fg] = P[(i * 5 + (i >> 3)) % P.length].split('/'), v = i > 31, s = SIGN[i] = pick(v ? i - 25 : i, v); g.save(); g.beginPath(); g.rect(x, y, W0, H0); g.clip(); g.fillStyle = bg; g.fillRect(x, y, W0, H0); g.strokeStyle = fg; g.lineWidth = i % 3 ? 2 : 4; if (i % 4 !== 1) g.strokeRect(x + 5, y + 5, W0 - 10, H0 - 10);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const weight = serif ? 'bold' : '900';
    if (!v) { let z = 42; do g.font = `${weight} ${z}px ${F}`; while (g.measureText(s).width > W0 - 26 && (z -= 2) > 11); g.fillText(s, x + W0 / 2, y + H0 / 2 + 2); }
    else if (cjk) { const c = [...s.replace(/\s/g, '')].slice(0, 8), z = Math.min(48, (H0 - 24) / c.length); g.font = `${weight} ${z * .94}px ${F}`; c.forEach((q, k) => { const Y = y + H0 / 2 + (k - (c.length - 1) / 2) * z; if (q === 'ー') { g.save(); g.translate(x + 32, Y); g.rotate(Math.PI / 2); g.fillText(q, 0, 0); g.restore(); } else g.fillText(q, x + 32, Y + 2); }); }
    else { g.translate(x + 32, y + H0 / 2); g.rotate(-Math.PI / 2); let z = 40; do g.font = `${weight} ${z}px ${F}`; while (g.measureText(s).width > H0 - 26 && (z -= 2) > 11); g.fillText(s, 0, 2); }
    g.restore(); g.fillStyle = 'rgba(0,0,0,.07)'; for (let q = 0; q < 5; q++) g.fillRect(x + R() * W0, y, 2 + R() * 5, H0);
  }); tex.needsUpdate = true;
}

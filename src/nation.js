// 国の案内：国名（日本語と現地の表記）・人口・首都・ことば・通貨と、その街の人口
const D = fetch(new URL('./nations.json', import.meta.url)).then(r => r.json()).catch(() => null);
const N = (l, t) => { try { return new Intl.DisplayNames([l], { type: t }); } catch { return null; } }, jr = N('ja', 'region'), jl = N('ja', 'language'), jc = N('ja', 'currency'), nm = (d, k) => { try { return d?.of(k) || k; } catch { return k; } };
export const big = n => n >= 1e8 ? (n / 1e8).toFixed(n < 1e9 ? 2 : 1) + '億' : n >= 1e6 ? Math.round(n / 1e4).toLocaleString() + '万' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : Math.round(n).toLocaleString();
const flag = c => String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt()));
export class Nation {
  constructor(ask) { this.ask = ask; this.tok = 0; this.pop = new Map(); this.$ = s => document.querySelector(s); this.cur = null; }
  async reset(cc, lat, lon) { const t = ++this.tok; this.cc = null; this.cur = null; this.city = ''; this.wait = 4; this.hide(); this.$('#nation').textContent = ''; if (await D && t === this.tok) this.set(lat < -60 ? 'AQ' : cc, true); }
  hide() { this.t = 0; this.$('#card').classList.remove('on'); }
  async set(cc, show) {
    if (!cc || cc === this.cc) return; const d = await D, a = d?.c[cc], name = cc === 'AQ' ? '南極大陸' : cc.length === 2 ? nm(jr, cc) : ''; if (!name) return; this.cc = cc; this.a = a; this.cur = a && a[6] && a[4] !== 'JPY' ? { k: a[4], r: a[6], n: nm(jc, a[4]) } : null; const l0 = a?.[5].split(',')[0], own = l0 ? nm(N(l0 === 'zh' && /TW|HK|MO/.test(cc) ? 'zh-Hant' : l0, 'region'), cc) : ''; this.$('#nation').textContent = `${cc === 'AQ' ? '' : flag(cc) + ' '}${name}`;
    const c = this.$('#card'), row = (k, v) => { if (!v) return; const t = document.createElement('dt'), e = document.createElement('dd'); t.textContent = k; e.textContent = v; this.$('#card dl').append(t, e); }; this.$('#card b').textContent = `${cc === 'AQ' ? '' : flag(cc) + ' '}${name}`; this.$('#card span').textContent = own && own !== name && own !== cc ? own : ''; this.$('#card dl').textContent = ''; if (cc === 'AQ') { row('人口', '定住者なし（各国の基地のみ）'); row('通貨', 'なし'); } if (a) { row('首都', cc === 'HK' || cc === 'MO' ? '' : a[3]); row('人口', a[0] ? `${big(a[0])}人（${a[1]}年）` : ''); row('面積', a[2] ? `${big(a[2])} km²` : ''); row('ことば', a[5].split(',').map(l => nm(jl, l)).join('・')); row('通貨', nm(jc, a[4]) + (this.cur ? `　1万円 ≈ ${this.money(1e4)}` : '')); }
    this.card = c; if (show || this.t > 0) { this.t = 14; c.classList.add('on'); }
  }
  money(yen) { const v = yen * this.cur.r; try { return new Intl.NumberFormat('ja', { style: 'currency', currency: this.cur.k, currencyDisplay: 'narrowSymbol', ...(v < 1e4 ? { maximumFractionDigits: v < 100 ? 1 : 0 } : { notation: 'compact', maximumSignificantDigits: 3 }) }).format(v); } catch { return `${big(v)} ${this.cur.k}`; } }
  async people(name, lat, lon) { // 街の人口。記事の座標が近いものだけを採用する
    if (!name) return ''; const k = name + Math.round(lat) + ',' + Math.round(lon); if (this.pop.has(k)) return this.pop.get(k); this.pop.set(k, ''); const j = await this.ask('ja.wikipedia.org', `action=query&redirects=1&titles=${encodeURIComponent(name)}&prop=pageprops%7Ccoordinates&ppprop=wikibase_item`, 1), p = j?.query?.pages?.[0], c = p?.coordinates?.[0], q = p?.pageprops?.wikibase_item; if (!j) { this.pop.delete(k); return ''; } if (!q) return ''; let g = c; if (!g) { const u = await this.ask('www.wikidata.org', `action=wbgetclaims&entity=${q}&property=P625`, 1), v = u?.claims?.P625?.[0]?.mainsnak?.datavalue?.value; g = v && { lat: v.latitude, lon: v.longitude }; } if (!g || Math.hypot(g.lat - lat, (g.lon - lon) * Math.cos(lat / 57.3)) > .9) return '';
    const w = await this.ask('www.wikidata.org', `action=wbgetclaims&entity=${q}&property=P1082`, 1), L = (w?.claims?.P1082 || []).filter(x => x.rank !== 'deprecated' && x.mainsnak.datavalue).map(x => ({ v: +x.mainsnak.datavalue.value.amount, y: +(x.qualifiers?.P585?.[0]?.datavalue?.value.time || '+0').slice(0, 5), p: x.rank === 'preferred' ? 1 : 0 })).sort((a, b) => b.p - a.p || b.y - a.y); if (!L.length || !(L[0].v > 0)) return ''; const r = `${big(L[0].v)}人${L[0].y ? `（${L[0].y}年）` : ''}`; this.pop.set(k, r); return r;
  }
  step(dt, city, ll, slow) { // 街が変わったら人口を調べて添える
    if (this.t > 0 && (this.t -= dt) <= 0) this.hide(); if ((this.wait -= dt) < 0 && slow && city !== this.city) { this.city = city; this.wait = 6; const t = this.tok; this.people(city, ...ll).then(r => { if (t === this.tok && this.city === city) this.$('#cpop').textContent = r ? `人口 ${r}` : ''; }); }
  }
}

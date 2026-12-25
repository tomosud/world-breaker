#!/usr/bin/env python3
"""滝・間欠泉・温泉・アーチ・火山の位置を Wikidata (CC0) から集め、10 度ごとの小さなファイルにする。
使い方: python3 tools/build-nature.py <作業フォルダ>   作業フォルダに <名前>.json があれば取りに行かない"""
import json, os, re, sys, time, urllib.parse, urllib.request
from collections import Counter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'nature')
LB = 'OPTIONAL{?i rdfs:label ?j FILTER(LANG(?j)="ja")} OPTIONAL{?i rdfs:label ?e FILTER(LANG(?e)="en")}'
q = lambda c, x='': f'SELECT ?i ?c ?h ?w ?j ?e WHERE {{ ?i wdt:P31/wdt:P279* wd:{c}; wdt:P625 ?c. {x} {LB} }}'
HW = ' '.join(f'OPTIONAL{{?i p:{p}/psn:{p}/wikibase:quantityAmount ?{v}}}' for p, v in (('P2048', 'h'), ('P2049', 'w')))
Q = {'fall': q('Q34038', HW), 'volcano': q('Q8072'), 'geyser': q('Q83471', HW), 'arch': q('Q1322134', HW), 'spring': q('Q177380')}
# いつも煙や溶岩の見える火山（ひとりでに噴火することがある）
ACTIVE = r'Etna$|Stromboli$|K[iī]lauea|Sakurajima|Mount Aso|Erta Ale|Yasur|Nyiragongo|Nyamuragira|Fagradalsfjall|Merapi|Semeru|Bromo|Popocat|Fuego|Villarrica|Erebus|Mayon|Whakaari|Pacaya|Cotopaxi|Piton de la Fournaise|Masaya|Suwanose|Asama$|Santiaguito|Santa María|Sangay|Reventador|Ol Doinyo|Dukono|Ibu$|Anak Krakatoa|Krakatoa|Sinabung|Klyuchevsk|Shiveluch|Ambrym|Mauna Loa|Taal|Marapi|Kerinci|Lascar|Telica|Turrialba|Poás|Shinmoe'
GEY = {'Old Faithful': (45, 25), 'Strokkur': (25, 25), 'Steamboat': (90, 0), 'Beehive': (50, 0), 'Grand Geyser': (55, 0), 'Castle': (27, 0), 'Riverside': (23, 0), 'Daisy': (22, 0), 'Great Fountain': (45, 0), 'Giant Geyser': (70, 0), 'Lion Geyser': (20, 0), 'Clepsydra': (12, 0), 'Geysir': (60, 0), 'Pohutu': (30, 40), 'White Dome': (9, 0), 'Velikan': (30, 0), 'El Tatio': (6, 0)}
POOL = {'Grand Prismatic': 105, 'Excelsior': 75, 'Morning Glory': 9, 'Sapphire Pool': 11, 'Champagne Pool': 62, 'Frying Pan Lake': 120, 'Emerald': 12, 'Opal Pool': 16, 'Turquoise Pool': 28}
EXTRA = [['a', 38.7436, -109.4993, 16, 11, 'デリケート・アーチ'], ['a', 38.7910, -109.6070, 24, 88, 'ランドスケープ・アーチ'], ['a', 37.0775, -110.9642, 75, 71, 'レインボー・ブリッジ']]


def fetch(d, k):
    p = os.path.join(d, k + '.json')
    if not os.path.exists(p):
        r = urllib.request.Request('https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': Q[k]}), headers={'User-Agent': 'landmark-build/1.0', 'Accept': 'application/sparql-results+json'})
        open(p, 'wb').write(urllib.request.urlopen(r, timeout=90).read()); time.sleep(4)
    D = {}
    for b in json.load(open(p))['results']['bindings']:
        m = re.match(r'Point\(([-\d.eE]+) ([-\d.eE]+)\)', b['c']['value'])
        if not m: continue
        o = D.setdefault(b['i']['value'], {'lo': float(m[1]), 'la': float(m[2])})
        for x in 'hwje':
            if x in b: o[x] = b[x]['value']
    return list(D.values())


def num(o, k, lo, hi):
    try: v = float(o.get(k, 0))
    except ValueError: return 0
    return round(v) if lo <= v <= hi else 0


def pick(T, n):
    return next((v for k, v in T.items() if k in n), None)


def main(d):
    os.makedirs(d, exist_ok=True); E = {k: fetch(d, k) for k in Q}; L = list(EXTRA)
    nm = lambda o: (o.get('j') or o.get('e') or '')[:28]
    for o in E['volcano']: L.append(['v', o['la'], o['lo'], 0, int(bool(re.search(ACTIVE, o.get('e', '')))), nm(o)])
    for o in E['geyser']:
        n = o.get('e', '')
        if re.search(r'Group|field|Deleted|Basin', n): continue
        h, p = pick(GEY, n) or (num(o, 'h', 1, 120), 0); L.append(['g', o['la'], o['lo'], h, p, nm(o)])
    for o in E['arch']:
        if abs(o['la'] - 38.7436) + abs(o['lo'] + 109.4993) > .01: L.append(['a', o['la'], o['lo'], num(o, 'h', 3, 120), num(o, 'w', 3, 120), nm(o)])
    for o in E['spring']:
        n = o.get('e', '')
        if not re.search(r'Group', n): L.append(['h', o['la'], o['lo'], 0, pick(POOL, n) or 0, nm(o)])
    for o in E['fall']:
        if o.get('e') != 'Niagara Falls': L.append(['w', o['la'], o['lo'], num(o, 'h', 2, 1000), min(1800, num(o, 'w', 2, 20000)), nm(o)])
    B, bits, seen = {}, [0] * (90 * 180), set()
    for f in L:
        k = (f[0], round(f[1], 4), round(f[2], 4))
        if k in seen or abs(f[1]) > 84: continue
        seen.add(k); j = min(89, int((90 - f[1]) / 2)); i = int((f[2] + 180) / 2) % 180; bits[j * 180 + i] = 1; f[1] = round(f[1] * 1e5); f[2] = round(f[2] * 1e5); B.setdefault((j // 5, i // 5), []).append(f)
    D = os.path.join(OUT, 'd'); os.makedirs(D, exist_ok=True); size = []
    for f in os.listdir(D):
        if re.fullmatch(r'\d+_\d+\.json', f): os.remove(os.path.join(D, f))
    for (j, i), r in B.items():
        s = json.dumps(r, ensure_ascii=False, separators=(',', ':')); size.append((len(s.encode()), f'{j}_{i}')); open(os.path.join(D, f'{j}_{i}.json'), 'w').write(s)
    s = ''.join(chr(48 + sum(b << k for k, b in enumerate(bits[n:n + 6]))) for n in range(0, len(bits), 6))
    open(os.path.join(OUT, 'index.js'), 'w').write('// 2 度の升ごとに、自然の見どころのデータがあるかどうか（tools/build-nature.py が作る）\nexport const NIDX = ' + json.dumps(s) + ';\n')
    print(len(seen), Counter(f[0] for f in L), 'files', len(B), 'bytes', sum(a for a, _ in size), 'max', sorted(size)[-3:]); print('active', sum(1 for f in L if f[0] == 'v' and f[4]))


main(sys.argv[1] if len(sys.argv) > 1 else 'nature-raw')

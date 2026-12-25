"""州ごとの「よそより多い物」の表を作る → atlas.json（OSM/taginfo 由来なので ODbL。Geofabrik の区切りは regions.json と同じ）
要る物: tag2/（fetch_tags.py）, raw/gf.json = https://download.geofabrik.de/index-v1.json, raw/regions.json = ゲームの src/regions.json
並びは regions.json の r と同じ。regions.json を作り直したら、これも作り直す
値: { 州: [ [物…], [職人…], [遊び…], [食べ物…] ] }、各項目 = 札の番号, 件数, 何倍か×10"""
import json,gzip,collections,os
os.makedirs('out',exist_ok=True)
from atlas_look import load,score
from labels import MM,CR,SP,CU
MINN={'man_made':20,'craft':5,'sport':10,'cuisine':3}
S=[('man_made',MM,5),('craft',CR,2),('sport',SP,3),('cuisine',CU,4)]; L=[]; I={}
for i,(k,D,_) in enumerate(S):
    for t,v in D.items(): I[k,t]=len(L); L.append([v[0]]+v[1:])
O={}; cov=collections.Counter(); T={k:load(k) for k,_,_ in S}
for k,D,n in S:
    if k in('man_made','craft') : # 名前ちがいで同じ物をまとめる
        for c in T[k].values():
            for a,b in (('torii','ceremonial_gate'),('pumpjack','petroleum_well'),('oil_tank','storage_tank'),('tank','storage_tank'),('basket_weaver','basket_maker')):
                if a in c: c[b]+=c.pop(a)
F={k:score(T[k])[0] for k,_,_ in S}
for r in T['man_made']:
    row=[]
    for k,D,n in S:
        q=[z for z in F[k](r,n*3,D) if z[2]>=MINN[k]][:n]; row.append([x for _,t,c,m in q for x in (I[k,t],c,min(9999,round(m*10)))]); cov[k,min(3,len(q))]+=1
    O[r]=row
# regions.json の r と同じ並びにする（実行時は regionAt で得た行番号をそのまま使える）
gf=json.load(open('raw/gf.json'))['features']; by={f['properties']['id']:f['properties'] for f in gf}; KEY={}; home={}
def iso(p):
    while p:
        v=p.get('iso3166-1:alpha2')
        if v: return v
        p=by.get(p.get('parent'))
    return []
for f in gf:
    p=f['properties']; u=(p.get('urls') or {}).get('pbf')
    if not u or not p.get('parent'): continue
    q=u.split('geofabrik.de/')[1].replace('-latest.osm.pbf','').split('/')
    if len(q)>1 and q[-1]==q[-2]: q.pop()
    k='_'.join(q)
    for c in iso(p):
        KEY[c,q[-1]]=k
        if k in O and (c not in home or len(q)<home[c][1]): home[c]=(k,len(q))
RR=json.load(open('raw/regions.json'))['r']; A=[O.get(KEY.get((r[0],r[1])) if r[1] else home.get(r[0],('',))[0]) or O.get(home.get(r[0],('',))[0]) or 0 for r in RR]
FB={'SA':'AE','HK':'CN','MO':'CN','EH':'MA','KAS':'IN','XK':'RS','SM':'IT','VA':'IT','AX':'FI','IM':'GB','JE':'GB','GG':'GB','GU':'FM','MP':'FM','AS':'WS','NF':'AU','TT':'JM','BB':'JM','LC':'JM','VC':'JM','GD':'JM','DM':'JM','AG':'JM','KN':'JM','AI':'JM','MS':'JM','VG':'JM','TC':'JM','KY':'JM','AW':'JM','CW':'JM','SX':'JM','MF':'JM','BL':'JM'} # 元の区切りにない所は近い国の表を借りる
at={}
for r,a in zip(RR,A):
    if a and (not r[1] or r[0] not in at): at[r[0]]=a
DR={'HK':'asia_china_hong-kong','IM':'europe_isle-of-man','XK':'europe_kosovo','KM':'africa_comores','JE':'europe_guernsey-jersey','GG':'europe_guernsey-jersey','SA':'asia_gcc-states','FK':'europe_united-kingdom_falklands','BM':'europe_united-kingdom_bermuda'}
A=[a or O.get(DR.get(r[0])) or at.get(FB.get(r[0]),0) for r,a in zip(RR,A)]
print('regions.json の行',len(RR),'うち表あり',sum(1 for a in A if a)); json.dump(O,open('out/atlas_by_name.json','w'),ensure_ascii=False)
b=json.dumps({'l':L,'r':A},ensure_ascii=False,separators=(',',':')).encode(); open('atlas.json','wb').write(b)
os.makedirs('out',exist_ok=True)
print('地域',len(O),'札',len(L),'bytes',len(b),'gz',len(gzip.compress(b,9)),dict(sorted(cov.items())))
if __name__=='__main__':
    for r in 'asia_japan_hokkaido north-america_us_kansas africa_nigeria asia_mongolia south-america_chile asia_laos europe_norway_nord-norge russia_volga-fed-district north-america_mexico asia_india_northern-zone africa_algeria asia_japan_kansai'.split():
        print(r,' / '.join('・'.join(f'{L[x[i]][0]} {x[i+1]}({x[i+2]/10}倍)' for i in range(0,len(x),3)) for x in O[r]))

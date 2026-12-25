"""taginfo.geofabrik.de から州ごとのタグ件数を集めて tag2/ に置く（OSM, ODbL）。1 件ずつ、間をあけて。約 1700 件、45 分ほど。途中で止めても続きから取れる"""
import json,os,time,urllib.request,gzip
os.makedirs('tag2',exist_ok=True); bad=0
for k in 'man_made cuisine craft sport'.split():
    for r,real in json.load(open('regions_435.json')).items():
        p=f'tag2/{r}__{k}.json'
        if os.path.exists(p): continue
        try:
            u=f'https://taginfo.geofabrik.de/{real}/api/4/key/values?key={k}&sortname=count&sortorder=desc&rp=200&page=1'
            b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'landmark-survey/1.0','Accept-Encoding':'gzip'}),timeout=40).read()
            if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
            json.dump([(x['value'],x['count']) for x in json.loads(b)['data']],open(p,'w'),ensure_ascii=False)
        except Exception as e: bad+=1; print(r,k,repr(e)[:100],flush=True)
        time.sleep(.25)
    print('done',k,'失敗',bad,flush=True)

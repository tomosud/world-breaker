"""国の中の経済差を 1 つの小さな表 (wealth.bin.gz) にまとめる。
使い方（この順。作業フォルダに raw/ ができる。取得は合計 約 13 MB）:
  python build_wealth.py fetch 〈ゲームの src/regions.json の場所〉
  uv run --with numpy --with tifffile --with imagecodecs --with openpyxl python build_wealth.py 0.1
0.1 は点を間引くときの許容差（大きいほど小さく粗い）。
土台  : Kummu ほか 2025「GDP per capita PPP」30分角・市区町村級からの平均 (CC BY 4.0, doi:10.5281/zenodo.18429133)
点の層: JP 総務省 令和6年度 市町村税課税状況等の調 第11表（課税対象所得/納税義務者。利用は出典明記、配布前に同省の利用規約を確認）
        US Census ACS 2019-23 B19013 世帯所得中央値 郵便番号区域（米国政府の公開データ）
        市区町村の座標: Wikidata (CC0)   国コード: Natural Earth（パブリックドメイン）
値 rel: 国の平均との差。±1 = GDPで4倍/4分の1、所得で2.5倍/2.5分の1。31段階"""
import os
UA={'User-Agent':'landmark-survey/1.0'}
def fetch(regions):
    import urllib.request as U,urllib.parse as Q,shutil,json,time,subprocess
    os.makedirs('raw',exist_ok=True); shutil.copy(regions,'raw/regions.json')
    def get(fn,u,h={}):
        if os.path.exists('raw/'+fn): return
        subprocess.run(['curl','-fsSL','--max-time','180','-A',UA['User-Agent'],*[a for k,v in h.items() for a in('-H',f'{k}: {v}')],'-o','raw/'+fn,u],check=True); print(fn,os.path.getsize('raw/'+fn),flush=True); time.sleep(2) # 証明書は OS の一覧で確かめる（Python 同梱の一覧では EU のサイトが通らないことがある）
    Z='https://zenodo.org/api/records/18429133/files/'
    get('adm2_30m.tif',Z+'rast_adm2_gdp_perCapita_1990_2024_30arcmin.tif/content'); get('adm0.csv',Z+'tabulated_adm0_gdp_perCapita.csv/content')
    get('zcta.dat','https://www2.census.gov/programs-surveys/acs/summary_file/2023/table-based-SF/data/5YRData/acsdt5y2023-b19013.dat',{'Range':'bytes=16590000-17630000'}) # 郵便番号区域の行だけ
    get('gaz_zcta.zip','https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_zcta_national.zip')
    get('jp11.xlsx','https://www.soumu.go.jp/main_sosiki/jichi_zeisei/czaisei/czaisei_seido/xls/J51-24-b.xlsx')
    get('ne50.json','https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson')
    m={}
    for f in json.load(open('raw/ne50.json'))['features']:
        p=f['properties']; a=p['ISO_A3_EH'] if p['ISO_A3_EH']!='-99' else p['ADM0_A3']; m[a]=p['ISO_A2_EH'] if p['ISO_A2_EH']!='-99' else {'KOS':'XK','CYN':'CY','SOL':'SO'}.get(p['ADM0_A3'],p['ADM0_A3'])
    json.dump(m,open('raw/iso.json','w'))
    for fn,p in (('wd_JP.json','P429'),):
        if os.path.exists('raw/'+fn): continue
        s='PREFIX wdt: <http://www.wikidata.org/prop/direct/> SELECT DISTINCT ?c ?p WHERE { ?i wdt:%s ?c ; wdt:P625 ?p }'%p
        b=json.loads(U.urlopen(U.Request('https://query.wikidata.org/sparql?'+Q.urlencode({'query':s}),headers={**UA,'Accept':'application/sparql-results+json'}),timeout=90).read())
        json.dump([{k:v['value'] for k,v in x.items()} for x in b['results']['bindings']],open('raw/'+fn,'w')); print(fn); time.sleep(65) # 混雑時は 1 分 1 件まで。429 で止まったら、しばらく待ってもう一度 fetch（取れた物は飛ばす）
import sys
if len(sys.argv)>2 and sys.argv[1]=='fetch': fetch(sys.argv[2]); sys.exit()
import json,sys,gzip,struct,zipfile,io,re,base64,math,csv
import numpy as np, tifffile, openpyxl
TOL=float(sys.argv[1]) if len(sys.argv)>1 else .1
R=json.load(open('raw/regions.json')); g=base64.b64decode(R['g']); C2=np.zeros(1800*900,'<U2'); cc=['']+[r[0] for r in R['r']]
p=o=0
def vi():
    global p; n=s=0
    while True:
        b=g[p]; p+=1; n|=(b&127)<<s; s+=7
        if b<128: return n
while o<1800*900: v=vi(); n=vi(); C2[o:o+n]=cc[v]; o+=n
C2=C2.reshape(900,1800)
i3=json.load(open('raw/iso.json')) # ISO3→ISO2 (Natural Earth)
nat={}
for r in csv.DictReader(open('raw/adm0.csv',encoding='utf-8-sig')):
    k=i3.get(r['iso3'])
    if k: nat[k]=float(r['2024'] or r['2022'])
nat22={i3[r['iso3']]:float(r['2022']) for r in csv.DictReader(open('raw/adm0.csv',encoding='utf-8-sig')) if r['iso3'] in i3}
a=tifffile.imread('raw/adm2_30m.tif')[...,-1].astype(float); a[a>4e9]=np.nan # 2022年
H,WW=360,720; Q=np.zeros((H,WW),np.uint8) # 0=なし 1..31
miss=set(); vals=[]
for y in range(H):
    for x in range(WW):
        if not a[y,x]>0: continue
        # このマスで一番広い国
        blk=C2[int(y*2.5):int(y*2.5+2.5)+1,int(x*2.5):int(x*2.5+2.5)+1].ravel(); blk=blk[blk!='']
        if not len(blk): continue
        u,n=np.unique(blk,return_counts=True); c=u[n.argmax()]
        if c not in nat22: miss.add(c); continue
        Q[y,x]=16+round(max(-1,min(1,math.log(a[y,x]/nat22[c])/math.log(4)))*15)
print('国の値なし',miss,'マス',(Q>0).sum(),'段階の散らばり',np.percentile(Q[Q>0],[5,25,50,75,95]))
P=[] # lat,lon,rel,pop,src
def add(la,lo,r,base,pop,src): P.append((la,lo,max(-1,min(1,math.log(r)/math.log(base))),pop,src))
# 日本
xy={}
for r in json.load(open('raw/wd_JP.json')):
    lo,la=map(float,re.findall(r'-?[\d.]+',r['p'])); xy.setdefault(r['c'],(la,lo))
inc={}
for r in openpyxl.load_workbook('raw/jp11.xlsx',read_only=True).worksheets[0].iter_rows(min_row=5,values_only=True):
    if r[4]=='市町村民税' and r[5]: inc[r[1]]=(r[13]/r[5],r[5],r[3])
N=sum(v[0]*v[1] for v in inc.values())/sum(v[1] for v in inc.values()); no=[v[2] for k,v in inc.items() if k not in xy]
for k,(v,n,_) in inc.items():
    if k in xy: add(*xy[k],v/N,2.5,n*2,'JP')
print('JP',len(inc),'座標なし',len(no),no[:8],'平均',round(N),'千円')
# 米国
z=zipfile.ZipFile('raw/gaz_zcta.zip'); G={}
for l in io.TextIOWrapper(z.open(z.namelist()[0]),'utf-8').read().splitlines()[1:]:
    f=[s.strip() for s in l.split('\t')]; G[f[0]]=(float(f[-2]),float(f[-1]),float(f[1]))
n=0
for l in open('raw/zcta.dat',errors='ignore'):
    m=re.match(r'860Z200US(\d{5})\|(-?\d+)\|',l)
    if m and int(m[2])>0 and m[1] in G: la,lo,ar=G[m[1]]; add(la,lo,int(m[2])/78538,2.5,1e9/(ar+1e6),'US'); n+=1
print('US',n)
# 欧州とブラジルは、元データの再利用条件（GISCO は非商用のみ、IBGE は未確認）のため点を入れず、土台の世界データを使う
# 間引き：近くの点から当てられる点は捨てる（IDW 3点。JS と同じ式）
B={}
def near(la,lo,k=3):
    c=math.cos(math.radians(la)); L=[]
    for j in range(math.floor(la)-1,math.floor(la)+2):
        for i in range(math.floor(lo)-1,math.floor(lo)+2):
            for q in B.get((j,i),()): L.append(((q[0]-la)**2+((q[1]-lo)*c)**2,q[2]))
    L.sort(); return L[:k]
def pred(la,lo):
    L=near(la,lo)
    if not L or L[0][0]>.36**2: return None
    w=[1/(d+1e-5) for d,_ in L]; return sum(a*b[1] for a,b in zip(w,L))/sum(w)
keep=[]
for q in sorted(P,key=lambda q:-q[3]):
    e=pred(q[0],q[1])
    if e is None or abs(e-q[2])>TOL: q=(round(q[0],2),round(q[1],2),round(q[2]*15)/15,q[3],q[4]); keep.append(q); B.setdefault((math.floor(q[0]),math.floor(q[1])),[]).append(q)
err=[abs(pred(q[0],q[1])-q[2]) for q in P]; import collections
print('点',len(P),'→',len(keep),collections.Counter(q[4] for q in keep),'誤差 平均%.3f 95%%点%.3f'%(np.mean(err),np.percentile(err,95)))
def var(n):
    o=bytearray()
    while n>127: o.append(n&127|128); n>>=7
    o.append(n); return bytes(o)
K=sorted((round((q[0]+90)*100),round((q[1]+180)*100),round(q[2]*15)+16) for q in keep); a1=bytearray();a2=bytearray();a3=bytearray(); ly=lx=0
# 緯度 .1 度の帯ごとに経度順に並べ、列ごとに差分で書く
K.sort(key=lambda k:(k[0]//10,k[1])); band=0
for y,x,v in K:
    b=y//10; a1+=var(b-band)
    if b!=band: lx=0; band=b
    a2+=var(x-lx); lx=x; a3.append((y%10)*0+v); 
yl=bytes(y%10 for y,_,_ in K)
nt=json.dumps({k:round(max(0,min(1,math.log(v/1000)/math.log(100)))*100) for k,v in sorted(nat.items())},separators=(',',':')).encode()
# 格子は 1 バイトずつ、左との差分
d=np.zeros_like(Q); d[:,0]=Q[:,0]; d[:,1:]=Q[:,1:]-Q[:,:-1]
raw_=b''.join(struct.pack('<I',len(s))+s for s in (nt,d.tobytes(),bytes(a1),bytes(a2),yl,bytes(a3)))
out=gzip.compress(raw_,9,mtime=0); open('wealth.bin.gz','wb').write(out)
for n,s in (('国',nt),('格子',d.tobytes()),('点',bytes(a1)+bytes(a2)+yl+bytes(a3))): print(n,len(s),'→ gz',len(gzip.compress(s,9)))
print('wealth.bin.gz',len(out),'bytes')

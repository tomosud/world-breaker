"""国・州ごとの建物の傾向と気候を 1 つの小さな表 (src/regions.json) にまとめる。
入力 (引数のフォルダ): gf.json=Geofabrik の範囲, ne50.json=Natural Earth 国境, tag/=taginfo.geofabrik.de の集計 (OSM, ODbL), *.nc=NOAA CPC 平年値
使い方: python3 build-regions.py 入力フォルダ src/regions.json （numpy, pillow, netCDF4 が必要）"""
import sys,json,os,base64,colorsys
import numpy as np
from PIL import Image,ImageDraw,ImageColor
D=sys.argv[1]; OUT=sys.argv[2]; W,H=1800,900
gf=json.load(open(D+'/gf.json'))['features']; ne=json.load(open(D+'/ne50.json'))['features']
skip={'england','netherlands','bayern','nordrhein-westfalen','baden-wuerttemberg','czech-republic','british-columbia','nunavut','us/california','northwestern-fed-district'}
def key(p):
    u=(p.get('urls') or {}).get('pbf')
    if not u or not p.get('parent') or p['parent'] in skip: return None
    q=u.split('geofabrik.de/')[1].replace('-latest.osm.pbf','').split('/')
    if len(q)>1 and q[-1]==q[-2]: q.pop()
    return ':'.join(q)
by={f['properties']['id']:f for f in gf}
def iso(p):
    while p:
        v=p.get('iso3166-1:alpha2')
        if v: return v
        f=by.get(p.get('parent')); p=f['properties'] if f else None
    return []
def polys(g): return g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
def area(g): 
    s=0
    for p in polys(g):
        r=p[0]; s+=abs(sum(r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1] for i in range(len(r)-1)))/2
    return s
def raster(items):
    im=Image.new('I',(W,H),0); d=ImageDraw.Draw(im)
    for n,g in items:
        for p in polys(g): 
            q=[((x+180)/360*W-.5,(90-y)/180*H-.5) for x,y,*_ in p[0]]
            if len(q)>2: d.polygon(q,fill=n,outline=n)
    return np.array(im)
isoN=[''];NI=[]
for f in sorted(ne,key=lambda f:-area(f['geometry'])):
    p=f['properties']; c=p['ISO_A2_EH'] if p['ISO_A2_EH']!='-99' else {'KOS':'XK','CYN':'CY','SOL':'SO'}.get(p['ADM0_A3'],p['ADM0_A3'])
    if c=='AQ': continue
    if c not in isoN: isoN.append(c)
    NI.append((isoN.index(c),f['geometry']))
N=raster(NI)
for _ in range(4): # 海岸の少し外まで広げる
    for ax,s in ((0,1),(0,-1),(1,1),(1,-1)): r=np.roll(N,s,ax); N=np.where(N==0,r,N)
GK=[''];GI=[]
for f in sorted(gf,key=lambda f:-area(f['geometry'])):
    k=key(f['properties']); i=iso(f['properties'])
    if not k or not i or area(f['geometry'])>3000 and ':' not in k: continue
    GK.append(k); GI.append((len(GK)-1,f['geometry']))
G=raster(GI); gi={GK[n]:iso(f) for n,f in [(GK.index(key(f['properties'])),f['properties']) for f in gf if key(f['properties']) in GK]}
home={}
for k in GK[1:]:
    for c in gi[k]:
        if c not in home or k.count(':')<home[c].count(':'): home[c]=k
FAM=dict(l.split(':') for l in '''ja:JP|ko:KR KP|zh:CN HK MO|tw:TW|th:TH LA KH MM|vi:VN|ms:ID MY BN TL SG|ph:PH|in:IN PK|ins:LK MV|bd:BD|him:NP BT KAS|per:IR AF|cas:UZ TM TJ KG KZ|mon:MN|tr:TR CY AZ|ka:GE AM|gulf:SA AE QA BH KW OM|yem:YE|lev:JO LB SY PS IQ|he:IL|egy:EG|mgr:MA DZ TN LY EH|sahel:ML NE BF TD MR SN GM SD DJ SO|wafr:GH NG CI TG BJ SL LR GN GW CM CF GQ GA CG CD ST AO|eafr:KE UG TZ RW BI MW ZM MZ MG SS ET ER KM|safr:ZA BW NA ZW LS SZ|de:DE LU|alp:CH AT LI|nl:NL BE|no:DK SE NO FI AX|ice:IS FO GL|fr:FR MC|it:IT SM VA MT|es:ES AD|pt:PT CV|pl:PL CZ SK HU|bal:RS BA ME MK AL XK BG RO MD HR SI|balt:EE LV LT|cy:RU UA BY|el:GR|gb:GB IM GG JE|ire:IE|us:US BM|can:CA PM|mex:MX GT HN SV NI|col:CO VE CR PA|and:PE BO EC|bra:BR|arg:AR UY PY CL FK|car:AG AI AW BB BL BS CU CW DM DO GD HT JM KN KY LC MF MS PR SX TC TT VC VG VI BZ GY SR|aus:AU NF|nz:NZ|pac:FJ NC PG SB VU FM GU KI MH MP NR PW AS CK NU PF PN TO TV WF WS|eafr2:MU SC RE'''.replace('\n','').split('|'))
F={}
for k,v in FAM.items():
    for c in v.split(): F[c]='car' if k=='eafr2' else k
SUB={'alp':'bayern oberbayern schwaben tirol nord-est rhone-alpes','him':'tibet qinghai','cas':'xinjiang','mon':'inner-mongolia','ins':'southern-zone','bd':'north-eastern-zone','chs':'guangdong guangxi fujian hainan zhejiang jiangsu anhui jiangxi hunan guizhou yunnan sichuan chongqing hubei shanghai hong-kong macau','usne':'maine new-hampshire vermont massachusetts rhode-island connecticut new-york new-jersey pennsylvania delaware maryland district-of-columbia','ussw':'arizona new-mexico nevada','uss':'texas oklahoma louisiana mississippi alabama georgia florida south-carolina north-carolina tennessee arkansas kentucky virginia west-virginia','car':'puerto-rico us-virgin-islands guadeloupe martinique guyane canary-islands canarias reunion mayotte','pac':'hawaii','que':'quebec','sco':'scotland','de':'alsace','nl':'nord-pas-de-calais picardie','bri':'bretagne','es':'','and':''}
SM={n:k for k,v in SUB.items() for n in v.split()}
MAT={'brick':0,'bricks':0,'timber_framing':1,'timber framing':1,'wood':2,'timber':2,'stone':3,'sandstone':3,'limestone':3,'granite':3,'slate':3,'rock':3,'metal':4,'metal_sheet':4,'metal_plates':4,'ironsheets':4,'iron_sheet':4,'steel':4,'tin':4,'mud':5,'adobe':5,'clay':5,'mud_brick':5,'rammed_earth':5,'earth':5,'plaster':6,'stucco':6,'cement':6,'cement_block':6,'concrete':7,'reinforced_concrete':7}
ROOF={'gabled':0,'half-hipped':0,'saltbox':0,'cross_gabled':0,'gabled_row':0,'gabled_height_moved':0,'hipped':1,'pyramidal':1,'hipped-and-gabled':1,'side_hipped':1,'flat':2,'skillion':2,'lean_to':2,'mansard':3,'gambrel':3}
def tag(k,t):
    p=f"{D}/tag/{k.replace(':','_')}__{t.replace(':','_')}.json"
    return json.load(open(p)) if os.path.exists(p) else []
def cat(L,M,n):
    a=[0.]*n
    for v,c in L:
        v=v.lower().strip()
        if v in M: a[M[v]]+=c
    return np.array(a)
def cols(L,kind):
    o=[]
    for v,c in L:
        try: r,g,b=ImageColor.getrgb(v.strip().lower().replace('_',''))[:3]
        except Exception: continue
        h,s,l=colorsys.rgb_to_hsv(r/255,g/255,b/255)
        if l<.12 and kind=='w': continue
        s=min(s,.55 if kind=='w' else .58); l=min(l,.93); r,g,b=[int(x*255) for x in colorsys.hsv_to_rgb(h,s,l)] # 原色の指定は塗装らしい彩度へ
        w=c**.6*(1-min(.85,max(0,s-.22)*2.4)) # 鮮やかな色の指定は目立つ建物に偏るので控えめに数える
        for q in o:
            if max(abs(q[0][0]-r),abs(q[0][1]-g),abs(q[0][2]-b))<22: q[1]+=w; break
        else: o.append([(r,g,b),w])
    o.sort(key=lambda q:-q[1]); t=sum(q[1] for q in o) or 1; n=sum(c for _,c in L)
    return [('%02x%02x%02x'%q[0],round(q[1]/t*99)) for q in o[:7] if q[1]/t>.02],n
R=[None]; RI={}; grid=np.zeros((H,W),np.int32)
code=N*1000+G
for u in np.unique(code):
    a,b=divmod(int(u),1000)
    if not a: continue
    c=isoN[a]; k=GK[b] if b and c in gi.get(GK[b],[]) else home.get(c,'')
    if (c,k) not in RI:
        leaf=k.split(':')[-1]; ctry=home.get(c,''); f=SM.get(leaf) or F.get(c,'cool')
        def mix(t,M,n,cap,m0): # 州 ← 国 の順に不足を補う
            x=cat(tag(k,t),M,n); y=cat(tag(ctry,t),M,n) if ctry!=k else x*0
            sx,sy=x.sum(),y.sum(); wx=min(sx,cap)/(min(sx,cap)+m0); wy=min(sy,cap)/(min(sy,cap)+m0)*(1-wx); v=(x/sx if sx else x)*wx+(y/sy if sy else y)*wy
            return [round(float(q)*99) for q in v]
        rf=mix('roof:shape',ROOF,4,900,160); mt=mix('building:material',MAT,8,500,260)
        w,nw=cols(tag(k,'building:colour'),'w'); r,nr=cols(tag(k,'roof:colour'),'r')
        if nw<150 and ctry!=k: w,nw=cols(tag(ctry,'building:colour'),'w')
        if nr<150 and ctry!=k: r,nr=cols(tag(ctry,'roof:colour'),'r')
        RI[(c,k)]=len(R); R.append([c,leaf if k!=ctry else '',f,rf,mt,[min(45,round(45*nw/(nw+500)))]+[z for q in w for z in q] if len(w)>2 else 0,[min(38,round(38*nr/(nr+500)))]+[z for q in r for z in q] if len(r)>2 else 0])
    grid[code==u]=RI[(c,k)]
b=bytearray()
def vi(n):
    while n>127: b.append(n&127|128); n>>=7
    b.append(n)
for y in range(H):
    x=0; row=grid[y]
    while x<W:
        e=x
        while e<W and row[e]==row[x]: e+=1
        vi(int(row[x])); vi(e-x); x=e
from netCDF4 import Dataset
def mon(fn,v):
    d=Dataset(D+'/'+fn); a=d.variables[v]; o=[]; 
    for i in range(0,360,30): m=np.ma.filled(np.ma.masked_invalid(a[i:i+30].astype('f4')).mean(0),np.nan); o.append(m)
    la=d.variables['lat'][:]; o=np.array(o); return o if la[0]>la[-1] else o[:,::-1]
P=mon('precip.day.ltm.1991-2020.nc','precip'); tx=mon('tmax.day.ltm.1991-2020.nc','tmax'); tn=mon('tmin.day.ltm.1991-2020.nc','tmin')
T=(tx+tn)/2; yr=np.nanmean(P,0)*365; t=np.nanmean(T,0); cold=np.nanmin(T,0); I=yr/(np.maximum(t,-4)+10); ar=np.clip((24-I)/18,0,1); cd=np.clip((cold+25)/52,0,1)
C=np.dstack([ar,cd]); C=np.roll(C,360,1).reshape(180,2,360,2,2); C=np.nanmean(np.where(np.isfinite(C),C,np.nan),axis=(1,3))
for _ in range(12):
    for ax,s in ((0,1),(0,-1),(1,1),(1,-1)): r=np.roll(C,s,ax); C=np.where(np.isfinite(C),C,r)
C=np.where(np.isfinite(C),C,.3); cb=(np.round(C[...,0]*15)*16+np.round(C[...,1]*15)).astype(np.uint8).tobytes()
json.dump({'w':W,'h':H,'r':R[1:],'g':base64.b64encode(bytes(b)).decode(),'c':base64.b64encode(cb).decode()},open(OUT,'w'),separators=(',',':'),ensure_ascii=False)
print(len(R)-1,'regions',os.path.getsize(OUT)//1024,'KB'); import collections; print(collections.Counter(r[2] for r in R[1:]))
def q(la,lo): y=int((90-la)/180*H); x=int((lo+180)/360*W); z=int(90-la)*360+int(lo+180); return R[grid[y,x]][:5] if grid[y,x] else None,cb[z]>>4,(cb[z]&15)*52/15-25
for n,la,lo in [('Tokyo',35.68,139.7),('Paris',48.86,2.34),('Nairobi',-1.28,36.82),('Timbuktu',16.77,-3),('Cusco',-13.52,-71.97),('Reykjavik',64.14,-21.9),('Phoenix',33.45,-112),('Lhasa',29.65,91.1),('Lagos',6.45,3.4),('Dubai',25.2,55.27),('Hanoi',21.03,105.85),('London',51.5,-.12),('Sydney',-33.86,151.2)]: print(n,q(la,lo))

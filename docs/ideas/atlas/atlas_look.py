import json,os,math,collections
def load(k):
    T={}
    for f in os.listdir('tag2'):
        r,q=f[:-5].split('__')
        if q==k:
            c=collections.Counter()
            for v,n in json.load(open('tag2/'+f)):
                for t in v.lower().replace(',',';').split(';'): c[t.strip().replace(' ','_').replace('-','_')]+=n
            T[r]=c
    return T
def score(T):
    W=collections.Counter()
    for c in T.values():
        s=sum(c.values()) or 1
        for k,v in c.items(): W[k]+=v/s/len(T)
    def top(r,n=6,ok=None):
        c=T.get(r,{}); s=sum(c.values()) or 1; L=[]
        for k,v in c.items():
            if v<3 or ok and k not in ok: continue
            x=(v/s)/W[k]
            if x>1.15: L.append((math.sqrt(v/s)*math.log(x),k,v,round(x,1)))
        return sorted(L,reverse=True)[:n]
    return top,W
if __name__=='__main__':
    import sys
    for k in ('man_made','craft','sport'):
        T=load(k); top,W=score(T); print('==',k,len(T),[a for a,_ in W.most_common(70)])
        for r in list(T)[:0]+'asia_japan_hokkaido asia_japan_kansai north-america_us_kansas africa_nigeria asia_mongolia south-america_chile asia_laos europe_norway_nord-norge russia_volga-fed-district north-america_mexico asia_india_northern-zone africa_algeria'.split(): print(r,[(a,b,c) for _,a,b,c in top(r)])

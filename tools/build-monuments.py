# 名所の立体を、軽くて壊せる独自形式（src/monuments/*.bin）に変換する
# 使い方: python tools/build-monuments.py <GLB のフォルダ> <確認画像の出力先> [id ...]   要: numpy scipy numba trimesh pillow meshoptimizer
# GLB のフォルダに入れるもの: https://3dmr.eu/api/model/<番号> を <番号>.glb の名前で、https://3dmr.eu/api/info/<番号> を集めた配列を info.json の名前で（番号は monument_list.py の glb）
# 確認画像の出力先には stat.json もできる。src/sites.js はこれから書くので、初回や別の PC では id を付けずに全部を変換する
# 形: 見えない内側の面を捨てる → 面を減らす → かたまりごとに切り分ける → つながりと中身の詰まりを調べる → 量子化して gzip
import sys, os, re, json, gzip, struct, math
import numpy as np, trimesh, meshoptimizer as mo
from numba import njit
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from monument_list import GLB, HAND
import hand  # 自作の形
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'monuments')

# ---------- 立体の読み込み ----------
def kind_of(n):  # 材質の種類: 0 石 1 金属や塗装 2 ガラスの壁 3 金 4 屋根 5 窓の並ぶ石壁
    n = n.lower()
    if re.search(r'doré|dorure|feuille d|épi', n): return 3
    if re.search(r'verre|fenêtre|verri|persienne', n): return 2
    if re.search(r'acier|métal|inox|alu|bronze|fonte|orange|haubans|plomb|zinc|antenne|argent|nacelle|flèche|steel', n): return 1
    if re.search(r'toit|ardoise|tuile|roof', n): return 4
    return 0
def load_glb(f, o):
    s = trimesh.load(f); P = []; F = []; M = []; pal = []; n = 0; NM = []; NI = []
    for node in s.graph.nodes_geometry:
        T, g = s.graph[node]; m = s.geometry[g]; mt = m.visual.material; t = getattr(mt, 'baseColorTexture', None)
        c = np.asarray(t.convert('RGB').resize((1, 1), 4))[0, 0].astype(float) if t is not None else np.array([255.] * 3)
        if mt.baseColorFactor is not None: c = c * np.array(mt.baseColorFactor[:3]) / 255
        k = kind_of(mt.name or ''); 
        for rx, (kk, cc) in o.get('mat', {}).items():
            if re.search(rx, mt.name or ''): k = kk if kk is not None else k; c = np.array(cc, float) if cc else c
        key = tuple(int(max(9, v)) for v in c) + (k,)
        if key not in pal: pal.append(key)
        v = trimesh.transform_points(m.vertices, T); P.append(v); F.append(m.faces + n); M.append(np.full(len(m.faces), pal.index(key))); n += len(v); NI.append(np.full(len(m.faces), len(NM))); NM.append(node)
    return hand.fix(o['id'], np.concatenate(P), np.concatenate(F), (np.concatenate(M), np.concatenate(NI)), pal, NM)

def weld(P, F, M, q=.004):  # 位置と材質が同じ頂点をまとめる
    K = np.column_stack([np.round(P[F.ravel()] / q).astype(np.int64), np.repeat(M, 3)]); _, i, inv = np.unique(K, axis=0, return_index=True, return_inverse=True)
    G = inv.reshape(-1, 3); Q = P[F.ravel()][i]; ok = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2]); return Q, G[ok], M[ok]
def normals(P, F): return np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])

# ---------- 細かい升目：外から見える所を塗り、残りを中身とみなす ----------
@njit(cache=True)
def surf(G, P, F, o, h):
    for f in range(len(F)):
        a, b, c = P[F[f, 0]], P[F[f, 1]], P[F[f, 2]]; l = max(np.sqrt(((b - a) ** 2).sum()), np.sqrt(((c - a) ** 2).sum()), np.sqrt(((c - b) ** 2).sum())); n = int(l / h * 1.6) + 1
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + (b - a) * (i / n) + (c - a) * (j / n); G[int((p[0] - o[0]) / h), int((p[1] - o[1]) / h), int((p[2] - o[2]) / h)] = 1
@njit(cache=True)
def flood(G):  # 端から 2 を流し込む
    X, Y, Z = G.shape; G[0, :, :] = 2; G[X - 1, :, :] = 2; G[:, :, 0] = 2; G[:, :, Z - 1] = 2; G[:, Y - 1, :] = 2; ch = True
    while ch:
        ch = False
        for x in range(1, X):
            for y in range(Y):
                for z in range(1, Z):
                    if G[x, y, z] == 0 and (G[x - 1, y, z] == 2 or (y > 0 and G[x, y - 1, z] == 2) or G[x, y, z - 1] == 2): G[x, y, z] = 2; ch = True
        for x in range(X - 2, -1, -1):
            for y in range(Y - 1, -1, -1):
                for z in range(Z - 2, -1, -1):
                    if G[x, y, z] == 0 and (G[x + 1, y, z] == 2 or (y < Y - 1 and G[x, y + 1, z] == 2) or G[x, y, z + 1] == 2): G[x, y, z] = 2; ch = True
@njit(cache=True)
def seen(G, P, F, N, o, h):  # 面の表側が外に触れているか
    R = np.zeros(len(F), np.uint8); X, Y, Z = G.shape
    for f in range(len(F)):
        a, b, c = P[F[f, 0]], P[F[f, 1]], P[F[f, 2]]; L = np.sqrt((N[f] ** 2).sum())
        if L < 1e-9: continue
        n = N[f] / L; k = min(9, int(np.sqrt(L / 2) / h) + 2)
        for i in range(k + 1):
            for j in range(k + 1 - i):
                u, v = (i + .33) / (k + 1), (j + .33) / (k + 1); p = a + (b - a) * u + (c - a) * v
                for t in (1.05, 1.8):
                    q = p + n * h * t; x, y, z = int((q[0] - o[0]) / h), int((q[1] - o[1]) / h), int((q[2] - o[2]) / h)
                    if x < 0 or y < 0 or z < 0 or x >= X or y >= Y or z >= Z or G[x, y, z] == 2: R[f] = 1; break
                if R[f]: break
            if R[f]: break
    return R
@njit(cache=True)
def occl(G, P, N, o, h, D):  # くぼみの暗さ
    X, Y, Z = G.shape; R = np.ones(len(P))
    for i in range(len(P)):
        s = w = 0.
        for d in D:
            c = (d * N[i]).sum()
            if c < .12: continue
            w += c; t = h * 1.9; hit = 0.
            while t < 14:
                q = P[i] + N[i] * h * .9 + d * t
                if q[1] < -.2 and P[i][1] > -.2: hit = .55; break
                x, y, z = int((q[0] - o[0]) / h), int((q[1] - o[1]) / h), int((q[2] - o[2]) / h)
                if x < 0 or y < 0 or z < 0 or x >= X or y >= Y or z >= Z: break
                if G[x, y, z] != 2: hit = 1 - t / 16; break
                t += max(h * .8, t * .22)
            s += c * (1 - hit)
        R[i] = s / max(w, 1e-6)
    return R

# ---------- 切り分け ----------
def cut(P, F, M, ax, v, eps=.015):  # 平面で三角形を切り、両側に分ける。P は面ごとに独立（3 頂点）
    T = P[F]; d = T[:, :, ax] - v; d[np.abs(d) < eps] = 0; lo = (d <= 0).all(1); hi = (d >= 0).all(1) & ~lo; x = ~(lo | hi)
    A = [T[lo]], [M[lo]]; B = [T[hi]], [M[hi]]; T = T[x]; d = d[x]; m = M[x]
    if len(T):
        s = np.sign(d); one = np.where((s == 1).sum(1) == 1, 1, -1); has0 = (s == 0).any(1); alone = np.where(has0[:, None], s == 1, s == one[:, None]).argmax(1); I = np.arange(len(T)); r = lambda k: (T[I, (alone + k) % 3], d[I, (alone + k) % 3])
        (a, da), (b, db), (c, dc) = r(0), r(1), r(2); X = lambda p, dp, q, dq: p + (q - p) * np.where(dp == dq, 0, dp / np.where(dp == dq, 1, dp - dq))[:, None]
        ab, ac, bc = X(a, da, b, db), X(a, da, c, dc), X(b, db, c, dc)
        g = lambda *k: np.stack(k, 1)
        def put(w, side, *k): S = B if side else A; S[0].append(g(*k)[w]); S[1].append(m[w])
        z1, z2 = db == 0, dc == 0; z0 = ~(z1 | z2)
        for side in (True, False):
            q = (da > 0) == side  # 尖った側が正の面か負の面か
            put(q & z1, side, a, b, ac); put(q & z1, not side, b, c, ac); put(q & z2, side, a, ab, c); put(q & z2, not side, ab, b, c); put(q & z0, side, a, ab, ac); put(q & z0, not side, ab, b, c); put(q & z0, not side, ab, c, ac)
    J = lambda S: (np.concatenate(S[0]) if S[0] else np.zeros((0, 3, 3)), np.concatenate(S[1]) if S[1] else np.zeros(0, int))
    return J(A), J(B)
def split(T, M, lo, hi, s, o, tgt, rng, out):  # lo,hi は升目の番号。長い辺を少しずらした所で割る
    if not len(T): return
    L = hi - lo; w = L * np.array([1, 1.15, 1]); a = int(w.argmax())
    if w[a] * s <= tgt * 1.45 or L[a] < 2 or len(T) < 3: out.append((T, M, lo, hi)); return
    c = lo[a] + int(np.clip(round(L[a] * rng.uniform(.4, .6)), 1, L[a] - 1)); F = np.arange(len(T) * 3).reshape(-1, 3); (A, ma), (B, mb) = cut(T.reshape(-1, 3), F, M, a, o[a] + c * s); h2 = hi.copy(); h2[a] = c; l2 = lo.copy(); l2[a] = c
    split(A, ma, lo, h2, s, o, tgt, rng, out); split(B, mb, l2, hi, s, o, tgt, rng, out)

# ---------- 確認用の描画 ----------
@njit(cache=True)
def raster(S, C, W, H, Z, I):
    for f in range(len(S)):
        a, b, c = S[f, 0], S[f, 1], S[f, 2]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(ar) < 1e-9: continue
        for y in range(max(0, int(min(a[1], b[1], c[1]))), min(H - 1, int(max(a[1], b[1], c[1])) + 1) + 1):
            for x in range(max(0, int(min(a[0], b[0], c[0]))), min(W - 1, int(max(a[0], b[0], c[0])) + 1) + 1):
                px, py = x + .5, y + .5; w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar; w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar; w2 = 1 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                z = w0 * a[2] + w1 * b[2] + w2 * c[2]
                if z < Z[y, x]: Z[y, x] = z; I[y, x] = C[f, 0] * w0 + C[f, 1] * w1 + C[f, 2] * w2
def view(P, C, F, yaw=.6, pit=.28, W=420, H=320, back=None):
    c = (P.min(0) + P.max(0)) / 2; q = P - c; a, b = math.cos(yaw), math.sin(yaw); x = q[:, 0] * a - q[:, 2] * b; z = q[:, 0] * b + q[:, 2] * a; y = q[:, 1] * math.cos(pit) - z * math.sin(pit); d = -(q[:, 1] * math.sin(pit) + z * math.cos(pit)); k = min(W / (np.ptp(x) + 1e-6), H / (np.ptp(y) + 1e-6)) * .94
    S = np.stack([(x - (x.max() + x.min()) / 2) * k + W / 2, H / 2 - (y - (y.max() + y.min()) / 2) * k, d], 1)[F]; I = np.tile(np.array([150., 178, 205]), (H, W, 1)); Z = np.full((H, W), 1e18); CC = C[F].astype(float).copy()
    ar = (S[:, 1, 0] - S[:, 0, 0]) * (S[:, 2, 1] - S[:, 0, 1]) - (S[:, 1, 1] - S[:, 0, 1]) * (S[:, 2, 0] - S[:, 0, 0]); CC[ar > 0] = back or (255, 0, 200)  # 裏返しの面は桃色で目立たせる
    raster(S.astype(np.float64), CC, W, H, Z, I); return Image.fromarray(np.clip(I, 0, 255).astype(np.uint8))

# ---------- 1 件の変換 ----------
def build(id, P, F, M, pal, o):
    P = np.asarray(P, float); N = normals(P, F); A = np.linalg.norm(N, axis=1) / 2
    # 壁の向きにそろえる。長いほうを x にする
    if 'yaw' in o: yaw = o['yaw']
    else:
        w = np.abs(N[:, 1]) < .2 * np.linalg.norm(N, axis=1) + 1e-12; an = np.degrees(np.arctan2(N[w, 2], N[w, 0])) % 90; H = np.bincount(np.round(an * 2).astype(int) % 180, A[w], 180); H = sum(np.roll(H, j) for j in (-1, 0, 1)); yaw = math.radians(H.argmax() / 2); R0 = lambda t: np.column_stack([P[:, 0] * math.cos(t) + P[:, 2] * math.sin(t), P[:, 1], -P[:, 0] * math.sin(t) + P[:, 2] * math.cos(t)])
        e = np.ptp(R0(yaw), 0); yaw += math.pi / 2 if e[2] > e[0] else 0
    P = np.column_stack([P[:, 0] * math.cos(yaw) + P[:, 2] * math.sin(yaw), P[:, 1], -P[:, 0] * math.sin(yaw) + P[:, 2] * math.cos(yaw)]); n0 = len(F)
    P, F, M = weld(P, F, M); lo, hi = P.min(0), P.max(0); e = hi - lo; h = max(o.get('h', .22), (np.prod(e + 1) / 2.2e7) ** (1 / 3)); o3 = lo - h * 3; G = np.zeros(tuple((np.ceil(e / h) + 7).astype(int)), np.uint8); surf(G, P, F, o3, h); flood(G)
    N = normals(P, F); keep = seen(G, P, F, N, o3, h) > 0; cy = P[F][:, :, 1].max(1); keep &= ~((N[:, 1] < -.9 * np.linalg.norm(N, axis=1)) & (cy < .35)); F, M = F[keep], M[keep]; n1 = len(F)
    # 面を減らす
    tgt = o.get('tri', 9000); P, F, M = weld(P, F, M); err = .03; Q = P.astype(np.float32)
    def simp(P, F, M, tgt, err, sloppy=False):
        k = np.empty(0); D = np.zeros(F.size, np.uint32); r = np.zeros(1, np.float32); fl = mo.SIMPLIFY_ERROR_ABSOLUTE | mo.SIMPLIFY_PRUNE; n = mo.simplify(D, F.astype(np.uint32).ravel(), P.astype(np.float32), target_index_count=tgt * 3, target_error=err, options=fl, result_error=r); return D[:n].reshape(-1, 3).astype(int)
    vm = np.zeros(len(P), int); vm[F.ravel()] = np.repeat(M, 3); G0 = F; F = simp(P, F, M, 10, o.get('e0', .02)); mx = o.get('emax', max(.25, e.max() * .004))
    while len(F) > tgt and err <= mx: F = simp(P, G0, M, tgt, err); err *= 1.3
    M = vm[F[:, 0]]; n2 = len(F)
    # 切り分け。升目 s は切り口の細かさ
    rng = np.random.default_rng(7); s = max(o.get('s', 1.), (np.prod(e) / 90000) ** (1 / 3), e.max() / 250); s = math.ceil(s * 20) / 20; dim = np.maximum(1, np.ceil(e / s + 1e-6)).astype(int); go = lo - (dim * s - e) / 2; go[1] = lo[1]; t = o.get('cell', 0) or max(2.2 * s, 3)
    while True:
        C = []; split(P[F], M, np.zeros(3, int), dim.copy(), s, go, t, np.random.default_rng(7), C)
        if len(C) <= o.get('chunks', 240): break
        t *= 1.1
    def tidy(t, m):  # 切ったあと、平らな所にできた余分な点を片付ける
        P, F, M = weld(t.reshape(-1, 3), np.arange(len(t) * 3).reshape(-1, 3), m)
        if len(F) < 5: return t, m
        vm = np.zeros(len(P), int); vm[F.ravel()] = np.repeat(M, 3); D = np.zeros(F.size, np.uint32); n = mo.simplify(D, F.astype(np.uint32).ravel(), P.astype(np.float32), target_index_count=3, target_error=o.get('tidy', .012), options=mo.SIMPLIFY_ERROR_ABSOLUTE); D = D[:n].reshape(-1, 3).astype(int); return P[D], vm[D[:, 0]]
    FP, FM = P, M; FF = F; C = [(*tidy(c[0], c[1]), c[2], c[3]) for c in C if len(c[0])]; C = [c for c in C if len(c[0])]
    # 中身の詰まり（荒い升目）
    k = max(1, int(round(s / h / 3))); X = np.zeros(tuple(dim)); T_ = np.zeros(tuple(dim)); J = [((go[a] + (np.arange(dim[a] * 3) + .5) * s / 3 - o3[a]) / h).astype(int).clip(0, G.shape[a] - 1) for a in range(3)]; g = G[np.ix_(*J)]; X = (g != 2).reshape(dim[0], 3, dim[1], 3, dim[2], 3).mean((1, 3, 5)); g2 = np.zeros(tuple(dim), bool)
    si = np.argwhere(G == 1); q = np.floor((o3 + (si + .5) * h - go) / s).astype(int); q = q[((q >= 0) & (q < dim)).all(1)]; g2[q[:, 0], q[:, 1], q[:, 2]] = True; solid = X > .6; occ = (X > .1) | g2; own = np.full(tuple(dim), -1); 
    for i, (_, _, a, b) in enumerate(C): own[a[0]:b[0], a[1]:b[1], a[2]:b[2]] = i
    own[~occ] = -1; n = len(C); E = {}
    for ax in range(3):  # 隣り合うかたまりと、触れ合う広さ
        a = np.moveaxis(own, ax, 0); u, v = a[:-1].ravel(), a[1:].ravel(); ok = (u >= 0) & (v >= 0) & (u != v); w = np.minimum(np.moveaxis(X, ax, 0)[:-1].ravel(), np.moveaxis(X, ax, 0)[1:].ravel())[ok] + .15
        for i, j, c in zip(u[ok], v[ok], w): E[(i, j) if i < j else (j, i)] = E.get((i, j) if i < j else (j, i), 0) + c
    bb = np.array([[t.reshape(-1, 3).min(0), t.reshape(-1, 3).max(0)] for t, *_ in C]); gy = o.get('ground', .6); root = bb[:, 0, 1] <= gy  # 地面に触れているか
    if o.get('grd'): root |= np.array([o['grd'](b) for b in bb])
    if not root.any(): root[bb[:, 0, 1].argmin()] = True
    par = list(range(n)); 
    def fd(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, j in E: par[fd(i)] = fd(j)
    rs = {fd(i) for i in range(n) if root[i]}
    while True:  # 浮いているものは、いちばん近い支えにつなぐ
        fl = [i for i in range(n) if fd(i) not in rs]
        if not fl: break
        best = (1e9, 0, 0); ok = np.array([i for i in range(n) if fd(i) in rs])
        for i in fl: d = np.maximum(0, np.maximum(bb[i, 0] - bb[ok, 1], bb[ok, 0] - bb[i, 1])); d = np.hypot(np.hypot(d[:, 0], d[:, 2]), d[:, 1]); j = d.argmin(); best = min(best, (d[j], i, ok[j]))
        _, i, j = best; E[(min(i, j), max(i, j))] = .3; r = fd(j); par[fd(i)] = r; rs = {fd(q) for q in rs}
    # 頂点：なめらかな所は法線を平均し、角は分ける
    TT = np.concatenate([c[0] for c in C]); MM = np.concatenate([c[1] for c in C]); CI = np.concatenate([np.full(len(c[0]), i) for i, c in enumerate(C)]); sc = max(e.max() / 65500, .01); org = lo; TT = np.round((TT - org) / sc).clip(0, 65535); fn = np.cross(TT[:, 1] - TT[:, 0], TT[:, 2] - TT[:, 0]); al = np.linalg.norm(fn, axis=1); ok = al > 2 / sc / sc * .0004; TT, MM, CI, fn, al = TT[ok], MM[ok], CI[ok], fn[ok], al[ok]; un = fn / al[:, None]
    V = TT.reshape(-1, 3).astype(np.int64); key = V[:, 0] * 65536 * 65536 + V[:, 1] * 65536 + V[:, 2]; od = np.argsort(key, kind='stable'); fi = np.repeat(np.arange(len(TT)), 3); vn = np.zeros((len(V), 3)); cc = math.cos(math.radians(o.get('crease', 38)))
    bs = np.flatnonzero(np.r_[True, np.diff(key[od]) != 0, True])
    for a, b in zip(bs[:-1], bs[1:]):
        ix = od[a:b]; n3 = un[fi[ix]]; w = np.minimum(al[fi[ix]], np.median(al[fi[ix]]) * 4); vn[ix] = ((n3 @ n3.T > cc) * w[None, :]) @ n3
    vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12; rn = np.round(vn * 25).astype(int) * 5; gd = 24; i_ = np.arange(gd) + .5; ph = np.arccos(1 - 2 * i_ / gd); th = math.pi * (1 + 5 ** .5) * i_; DR = np.column_stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)])
    K = np.column_stack([V, rn, MM[fi], CI[fi]]); U, ui, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); ao = occl(G, U[:, :3] * sc + org, U[:, 3:6] / 127., o3, h, DR); ao = np.clip(np.round((ao * .8 + .2) * 31) * 8 + 7, 0, 255).astype(int)
    # かたまり順、使う順に並べ直す
    tri = inv.reshape(-1, 3); od = np.argsort(CI, kind='stable'); tri = tri[od]; ci = CI[od]; first = {}; rm = np.full(len(U), -1); nv = 0
    for v in tri.ravel():
        if rm[v] < 0: rm[v] = nv; nv += 1
    tri = rm[tri]; U2 = np.empty_like(U); U2[rm] = U; a2 = np.empty_like(ao); a2[rm] = ao; U, ao = U2, a2
    assert nv < 65535, nv; tc = np.bincount(ci, minlength=n)
    # 遠くで使う粗い形（同じ頂点を使い回す）
    lt = o.get('far', max(260, min(1300, n2 // 8))); er = e.max() * .003; FT = FF
    while len(FT) > lt and er < e.max() * .02: FT = simp(FP, FF, None, lt, er); er *= 1.4
    if len(FT) > lt * 1.3: D = np.zeros(FT.size, np.uint32); m = mo.simplify_sloppy(D, FT.astype(np.uint32).ravel(), FP.astype(np.float32), target_index_count=int(lt * 1.15) * 3, target_error=.05); FT = D[:m].reshape(-1, 3).astype(int) if m > 150 else FT
    fv = np.round((FP[FT.ravel()] - org) / sc).clip(0, 65535).astype(np.int64); vm = np.zeros(len(FP), int); vm[FF.ravel()] = np.repeat(FM, 3); fm = vm[FT[:, 0]]; ct = np.array([(c[2] + c[3]) / 2 for c in C]) * s + go; cz = np.array([c[3] - c[2] for c in C]) * s / 2; q = FP[FT].mean(1); fc = np.array([np.linalg.norm(np.maximum(0, np.abs(ct - v) - cz), axis=1).argmin() for v in q])
    od = np.argsort(fc, kind='stable'); fv = fv.reshape(-1, 3, 3)[od].reshape(-1, 3); fm = fm[od]; fc = fc[od]; nf = len(fc); fn = np.cross(fv[1::3] - fv[0::3], fv[2::3] - fv[0::3]).astype(float); fn = np.round(fn / (np.linalg.norm(fn, axis=1)[:, None] + 1e-9) * 25).astype(int) * 5; fa = np.clip(np.round((occl(G, fv * sc + org, np.repeat(fn / 125., 3, 0), o3, h, DR) * .8 + .2) * 31) * 8 + 7, 0, 255).astype(int); U = np.vstack([U, np.column_stack([fv, np.repeat(fn, 3, 0), np.repeat(fm, 3), np.repeat(fc, 3)])]); ao = np.r_[ao, fa]; ff = np.arange(nf * 3).reshape(-1, 3) + nv; na = nv + nf * 3; assert na < 65536, na
    # 書き出し
    box = []; vol = []
    for i, (t, m, a, b) in enumerate(C): v = float((X[a[0]:b[0], a[1]:b[1], a[2]:b[2]]).sum() * s ** 3); vol.append(v); box.append([*a, *b])
    ed = np.array([[i, j, min(65535, round(c * s * s * 4))] for (i, j), c in sorted(E.items())], np.int64); mc = np.zeros((n, len(pal))); np.add.at(mc, (CI, MM), al); dm = mc.argmax(1)
    head = dict(v=nv, t=len(tri), f=len(ff), n=n, e=len(ed), s=s, d=[int(v) for v in dim], g=[round(float(v), 3) for v in go], o=[round(float(v), 3) for v in org], q=sc, yaw=round(yaw, 5), pal=[list(p) for p in pal])
    u16 = lambda a: np.asarray(a).astype(np.uint16); dl = lambda a: u16(np.diff(np.r_[0, a]) % 65536); pl = lambda a: (lambda b: b[:, 0].tobytes() + b[:, 1].tobytes())(np.asarray(a, np.uint16).view(np.uint8).reshape(-1, 2))
    def ic(T):  # 初めて出る頂点を 0 とする番号の縮め方
        r = []; m = 0
        for v in T.ravel(): r.append(m - v); m = max(m, v + 1)
        return u16(np.array(r) % 65536)
    bits = np.packbits((solid & (own >= 0)).ravel(), bitorder='little').tobytes(); body = b''.join([pl(dl(U[:, i])) for i in range(3)] + [pl(dl(U[:, 7]))] + [(U[:, i] & 255).astype(np.uint8).tobytes() for i in (3, 4, 5, 6)] + [ao.astype(np.uint8).tobytes(), pl(ic(tri)), pl(tc), np.array(box, np.uint8).T.tobytes(), pl(np.minimum(65535, np.round(np.array(vol)))), dm.astype(np.uint8).tobytes(), root.astype(np.uint8).tobytes(), pl(ed[:, 0]), pl(ed[:, 1]), pl(ed[:, 2]), bits])
    hj = json.dumps(head, separators=(',', ':')).encode(); raw = struct.pack('<I', len(hj)) + hj + body; z = gzip.compress(raw, 9, mtime=0); os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{id}.bin', 'wb').write(z)
    # 足元の輪郭（世界の向き）。地図の建物をどけるのに使う
    W = U[:, :3] * sc + org; B = W[W[:, 1] < max(o.get('foot', 9), .15 * e[1] if not o.get('foot') else 0)]; B = B if len(B) > 3 else W; c, sn = math.cos(yaw), math.sin(yaw); B = np.column_stack([B[:, 0] * c - B[:, 2] * sn, B[:, 0] * sn + B[:, 2] * c]); from scipy.spatial import ConvexHull
    hl = B[ConvexHull(B).vertices]
    while len(hl) > 8: a_ = [abs((lambda u, w: u[0] * w[1] - u[1] * w[0])(hl[i] - hl[i - 1], hl[(i + 1) % len(hl)] - hl[i - 1])) for i in range(len(hl))]; hl = np.delete(hl, int(np.argmin(a_)), 0)
    st = dict(tri=len(tri), far=len(ff), v=nv, n=n, kb=round(len(z) / 1024, 1), h=round(float(hi[1]), 1), r=round(float(np.hypot(*np.abs(B).max(0))), 1), hull=[round(float(v)) for v in hl.ravel()], lo=round(float(lo[1]), 1))
    print(id, f'{n0}>{n1}>{n2}>{len(tri)}', 'far', len(ff), 'v', nv, 'chunks', n, 'edges', len(ed), 'dim', dim, 's', s, 'h', round(h, 2), st['kb'], 'KB', 'err', round(err, 2), flush=True)
    pc = np.array([p[:3] for p in pal], float)[U[:, 6]]; nn = U[:, 3:6] / 127.; sun = np.array([.45, .7, .55]); sun /= np.linalg.norm(sun); L = (.42 + .75 * np.maximum(0, nn @ sun)) * (.25 + .75 * ao / 255); col = pc * L[:, None]; hs = np.random.default_rng(3).uniform(90, 255, (n, 3))[U[:, 7]]
    return st, W, col, tri, ff, hs * (.5 + .5 * np.maximum(0, nn @ sun))[:, None]

def sites(ST, info):  # 名所の表（src/sites.js）を書き出す
    L = []
    for id, o in {**GLB, **HAND}.items():
        if id not in ST: continue
        s = ST[id]; m = info[o['glb']] if 'glb' in o else o; x = {k: o[k] for k in ('br', 'dy', 'sd', 'bell', 'lean', 'hill') if k in o}
        L.append(json.dumps([id, o['name'], round(m['lat'], 6), round(m['lon'], 6), round(s['h']), round(s['r']), o['yen'], o['sp'], s['hull'], o['note'], *([x] if x else [])], ensure_ascii=False, separators=(',', ':')))
    open(f'{OUT}/../sites.js', 'w').write("""// 名所の表。tools/build-monuments.py が書き出す（手で直さない）。描画には触れないので、地図の処理側からも読める
// 識別名, 名前, 緯度, 経度, 高さ, 半径, 被害額（億円）, 出発地点の方角, 足元の輪郭（東, 南 の順のメートル）, メモ, 追加の設定
export const SITES = [
""" + ',\n'.join(L) + """
].map(([id, name, lat, lon, h, r, yen, sp, hull, note, x]) => ({ id, name, lat, lon, h, r, yen, sp, hull, note, ...x }));
// 点（東, 南）が足元の輪郭の中か。e は外への余裕
export function inSite(s, x, z, e = 2) { const H = s.hull; let sg = 0; for (let i = 0, n = H.length; i < n; i += 2) { const a = H[i], b = H[i + 1], c = H[(i + 2) % n] - a, d = H[(i + 3) % n] - b, k = (c * (z - b) - d * (x - a)) / (Math.hypot(c, d) || 1); if (!sg) sg = area(H); if (k * sg < -e) return false; } return true; }
const area = H => { let a = 0; for (let i = 0, n = H.length; i < n; i += 2) a += H[i] * H[(i + 3) % n] - H[(i + 2) % n] * H[i + 1]; return Math.sign(a) || 1; };
""")

if __name__ == '__main__':
    src, prev, want = sys.argv[1], sys.argv[2], sys.argv[3:]; os.makedirs(prev, exist_ok=True); sf = f'{prev}/stat.json'; ST = json.load(open(sf)) if os.path.exists(sf) else {}
    info = {m['id']: m for m in (lambda j: j if isinstance(j, list) else j.values())(json.load(open(f'{src}/info.json')))}
    for id, o in {**GLB, **HAND}.items():
        if want and id not in want: continue
        P, F, M, pal = load_glb(f"{src}/{o['glb']}.glb", {**o, 'id': id}) if 'glb' in o else hand.make(id)
        try: st, W, col, tri, ff, hs = build(id, P, F, M, pal, o)
        except Exception as e: import traceback; print('NG', id, repr(e)); traceback.print_exc(); continue
        ST[id] = st; json.dump(ST, open(sf, 'w')); y = o.get('view', .6)
        S = Image.new('RGB', (1680, 340)); 
        for i, im in enumerate([view(W, col, tri, y), view(W, col, tri, y + 1.9, .12), view(W, hs, tri, y), view(W, col, ff, y)]): S.paste(im, (i * 420, 20))
        ImageDraw.Draw(S).text((4, 4), f"{id} tri {st['tri']} far {st['far']} v {st['v']} chunks {st['n']} {st['kb']} KB  {np.ptp(W, 0).round(0)}", fill=(255, 255, 255)); S.save(f'{prev}/{id}.jpg', quality=85)
    sites(ST, info)

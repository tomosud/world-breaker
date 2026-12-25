# 自作の名所。箱・回転体・押し出しの組み合わせで作る。x 東, y 上, z 南（メートル）
import math, numpy as np
class S:
    def __init__(s): s.P = []; s.F = []; s.M = []; s.pal = []; s.n = 0; s.T = [np.eye(4)]
    def col(s, c, k=0): c = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (k,); s.pal.append(c) if c not in s.pal else 0; s.c = s.pal.index(c); return s
    def add(s, P, F): P = np.c_[np.array(P, float), np.ones(len(P))] @ s.T[-1].T; s.P.append(P[:, :3]); s.F.append((np.array(F)[:, ::-1] if np.linalg.det(s.T[-1][:3, :3]) < 0 else np.array(F)) + s.n); s.M += [s.c] * len(F); s.n += len(P); return s
    def push(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, k=1):
        c = lambda a: (math.cos(math.radians(a)), math.sin(math.radians(a))); (a, b), (d, e), (f, g) = c(ry), c(rx), c(rz); k = np.broadcast_to(k, 3)
        s.T.append(s.T[-1] @ np.block([[np.array([[a, 0, b], [0, 1, 0], [-b, 0, a]]) @ np.array([[1, 0, 0], [0, d, -e], [0, e, d]]) @ np.array([[f, -g, 0], [g, f, 0], [0, 0, 1]]) @ np.diag(k), np.array([[x], [y], [z]])], [np.zeros((1, 3)), np.ones((1, 1))]])); return s
    def pop(s): s.T.pop(); return s
    def loft(s, R):  # 同じ点数の輪（下から上）をつなぐ。輪は上から見て時計回りでも反対でもよい
        R = [np.array(r, float) for r in R]; n = len(R[0]); a = sum(R[0][i][0] * R[0][(i + 1) % n][2] - R[0][(i + 1) % n][0] * R[0][i][2] for i in range(n)); R = [r[::-1] for r in R] if a > 0 else R; F = []
        for j in range(len(R) - 1):
            for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [[a, b, b + n], [a, b + n, a + n]]
        P = np.vstack(R + [R[0].mean(0)[None], R[-1].mean(0)[None]]); q = len(R) * n
        for i in range(n): F += [[q, (i + 1) % n, i], [q + 1, q - n + i, q - n + (i + 1) % n]]
        return s.add(P, F)
    def box(s, x, y, z, w, h, d, t=1, u=None):  # 底の中心と大きさ。t,u 上面の縮み
        u = t if u is None else u; r = lambda y, a, b: [[x + i * w / 2 * a, y, z + j * d / 2 * b] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; return s.loft([r(y, 1, 1), r(y + h, t, u)])
    def lathe(s, pr, n=16, x=0, z=0, sx=1, sz=1, f=None): return s.loft([[[x + math.cos(a) * r * sx * (f(a) if f else 1), y, z + math.sin(a) * r * sz * (f(a) if f else 1)] for a in np.arange(n) * 2 * math.pi / n] for r, y in pr])
    def ball(s, x, y, z, r, n=14, sy=1, sx=1, sz=1): return s.lathe([(r * math.sin(t) + .01, y - r * sy * math.cos(t)) for t in np.linspace(0, math.pi, n // 2 + 1)], n, x, z, sx, sz)
    def bar(s, a, b, r, n=8, r2=None):  # 2 点を結ぶ棒
        a, b = np.array(a, float), np.array(b, float); d = b - a; d /= np.linalg.norm(d); u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(u, d); g = lambda p, r: np.array([p + (u * math.cos(t) + v * math.sin(t)) * r for t in np.arange(n) * 2 * math.pi / n]); A, B = g(a, r), g(b, r2 or r); F = []
        for i in range(n): j = (i + 1) % n; F += [[i, j, j + n], [i, j + n, i + n], [2 * n, j, i], [2 * n + 1, i + n, j + n]]
        P = np.vstack([A, B, a[None], b[None]]); m = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]); return s.add(P, F if m @ (P[0] - a) > 0 else [f[::-1] for f in F])

def transamerica(s):
    s.push(ry=9).col('#e4e0d8', 5).box(0, 6, 0, 45, 206, 45, .19).col('#d8d5ce').box(0, 212, 0, 8.6, 48, 8.6, .03)
    for x in (-1, 1): s.col('#e0dcd4').box(x * 8.6, 100, 0, 6, 80, 7, .55, .5)
    for i in range(10):
        for x, z in ((-1, 0), (1, 0), (0, -1), (0, 1)): t = -20 + i * 4.44; s.bar([x * 23 + z * (t - 2), 0, z * 23 + x * (t - 2)], [x * 22 + z * t, 6.4, z * 22 + x * t], .7, 5); s.bar([x * 23 + z * (t + 2), 0, z * 23 + x * (t + 2)], [x * 22 + z * t, 6.4, z * 22 + x * t], .7, 5)
    s.col('#3a4248', 2).box(0, -1, 0, 36, 7, 36)
def torii(s):  # 奥の社殿は南東。幅は北東から南西へ
    s.push(ry=45).col('#c8432a', 1)
    for x in (-1, 1):
        s.bar([x * 5.9, -1.5, 0], [x * 5.2, 13, 0], 1.55, 14, 1.25)
        for z in (-1, 1): s.bar([x * 6, -1.5, z * 4.3], [x * 5.8, 9.2, z * 3.7], .75, 10, .65); s.col('#5b4a3c', 4).box(x * 5.8, 9.2, z * 3.7, 2.2, .7, 2.2, .3).col('#c8432a', 1)
        for y in (2.6, 7.2): s.box(x * 5.7, y, 0, .7, .9, 10.4)
    s.box(0, 9.6, 0, 17.5, 1.3, 1).box(0, 10.9, 0, 1.5, 2.4, .8)
    for a, y, h, w, c, k in ((11.2, 13, 1, 1.7, '#c8432a', 1), (11.8, 14, .9, 2.1, '#d6d0c2', 0), (12.3, 14.9, .8, 3.2, '#5a4a3e', 4)):
        s.col(c, k); X = np.linspace(-a, a, 13); q = lambda t: 1.5 * abs(t / a) ** 2.4
        for u, v in zip(X[:-1], X[1:]): r = lambda dy, e: [[u, y + dy + q(u), -w / 2 * e], [v, y + dy + q(v), -w / 2 * e], [v, y + dy + q(v), w / 2 * e], [u, y + dy + q(u), w / 2 * e]]; s.loft([r(0, 1), r(h, .8 if k == 4 else 1)])
def moai(s):
    s.push(ry=-120).col('#6d675c').box(0, -1.5, 0, 98, 3.2, 7, .99, .8).box(0, -1.5, 9, 98, 2.2, 12, .98, .3); H = [5.6, 6.6, 6.2, 7.4, 6.8, 5.9, 7.8, 8.4, 6.7, 7.1, 5.8, 7.6, 6.9, 6.1, 5.7]
    for i, h in enumerate(H):
        s.push(-44 + i * 6.3, 1.6, 0, rx=(i * 37 % 5 - 2) * .8, k=h / 7).col(('#8b7d66', '#7f745f', '#948570')[i % 3])
        s.lathe([(1.5, 0), (1.62, 1.6), (1.5, 3), (1.15, 3.7), (.82, 4)], 12, sx=1.05, sz=.72)  # 胴
        for x in (-1, 1): s.bar([x * 1.55, 3.2, .1], [x * 1.45, .7, .45], .3, 6); s.box(x * .98, 4.5, -.05, .22, 1.5, .6)
        s.loft([[[x * w, y, z] for x, z in ((-1, b), (1, b), (1, f), (.55, f + .28), (-.55, f + .28), (-1, f))] for y, w, b, f in ((3.7, .72, -.5, .62), (4.25, .92, -.62, .78), (5.6, .88, -.68, .52), (6.1, .9, -.7, .62), (7, .72, -.6, .36))])
        s.box(0, 4.75, .82, .42, 1.25, .75, .62, .5).box(0, 5.95, .6, 1.6, .28, .62).box(0, 4.38, .85, .85, .16, .42)
        if i == 13: s.col('#8a4a38').lathe([(1, 7), (1.1, 7.3), (1.1, 8.3), (.6, 8.5), (.5, 8.9)], 12)
        s.pop()
def castillo(s):
    s.push(ry=-22).col('#b9b09a'); y = -.5
    for i in range(9): w = 55.3 - i * 4.55; s.box(0, y, 0, w, 2.75 if i else 3.2, w, .965); y += 2.7 if i else 3.2; s.col('#a89f8a' if i % 2 == 0 else '#b9b09a')
    s.col('#c4bba6').box(0, y, 0, 13.4, 5, 16.4).col('#aaa08a').box(0, y + 5, 0, 14.4, 1, 17.4).box(0, y + 6, 0, 12, 1.6, 15, .85)
    s.col('#2c2822').box(0, y, -8.22, 6, 3.4, .3).col('#c4bba6').box(-1.2, y, -8.4, .9, 3.4, .9).box(1.2, y, -8.4, .9, 3.4, .9)
    for r in range(4):  # 四方の階段（91 段を 13 に省略）
        s.push(ry=r * 90).col('#cdc4ae')
        for j in range(13): d = 30.5 - j * 1.62; s.box(0, -.5, (d + 7) / 2, 8.6, .5 + (j + 1) * 1.84, d - 7)
        for x in (-1, 1): s.loft([[[x * 5 - .6, -.5, 7], [x * 5 + .6, -.5, 7], [x * 5 + .6, -.5, 31.4], [x * 5 - .6, -.5, 31.4]], [[x * 5 - .6, 25, 7], [x * 5 + .6, 25, 7], [x * 5 + .6, 1, 31.4], [x * 5 - .6, 1, 31.4]]]); (r == 2) and s.box(x * 5, -.5, 32.4, 1.6, 2, 2.8, .8)
        s.pop()
def petronas(s):
    s.push(ry=35); star = lambda a: .9 + .1 * abs(math.cos(4 * a)) ** .6
    for x in (-29, 29):
        pr = [(27, -1), (27, 230), (25.3, 230.5), (25.3, 268), (23, 268.5), (23, 306), (19.5, 306.5), (19.5, 336), (15, 336.5), (15, 355), (9.5, 355.5), (8.5, 374), (4.5, 380), (3, 392)]; pr = [(r * .86, y) for r, y in pr]
        s.col('#a9b6bf', 2).lathe(pr, 32, x, 0, f=star).col('#d5dadd', 1).lathe([(1.7, 390), (1.3, 412), (.5, 440), (.15, 452)], 10, x).ball(x, 418, 0, 2.6, 10)
        for y in (230, 268, 306, 336): s.lathe([(24.2 if y < 240 else 22.6 if y < 280 else 20.6 if y < 320 else 17.6, y - 1.2), (24.2 if y < 240 else 22.6 if y < 280 else 20.6 if y < 320 else 17.6, y + .8)], 32, x)
    s.box(0, 170, 0, 16, 9, 5).bar([0, 171, 0], [-10, 126, 0], .9).bar([0, 171, 0], [10, 126, 0], .9)
    for x, z in ((-46, 14), (46, 14)): s.col('#a9b6bf', 2).lathe([(11, -1), (11, 180), (9, 181)], 20, x, z)
def christ(s):  # 東を向く
    s.push(ry=90).col('#6f6a62').box(0, -2, 0, 9, 10, 9, .86).col('#d2d0c6').push(0, 8, 0)
    s.lathe([(3.5, 0), (3.3, 1), (2.9, 8), (2.85, 15), (3.1, 20), (3.2, 22.6), (1.9, 24.4), (1.05, 25.2)], 20, sz=.82, f=lambda a: 1 + .05 * math.cos(9 * a))
    for x in (-1, 1): 
        A = [(2, 23.2, 1.75, 1.35), (6, 22.9, 1.75, 1.05), (10.4, 22.6, 1.9, .85), (11.2, 22.7, .75, .45), (14, 22.75, .5, .25)]; R = [[[x * p, y + math.cos(t) * h * (1.35 if math.cos(t) < 0 and p < 11 else 1), math.sin(t) * d] for t in np.arange(10) * math.pi / 5] for p, y, h, d in A]
        for a, b in zip(R[:-1], R[1:]): P = np.array(a + b + [list(np.mean(a, 0)), list(np.mean(b, 0))]); F = [f for i in range(10) for f in ([i, (i + 1) % 10, (i + 1) % 10 + 10], [i, (i + 1) % 10 + 10, i + 10], [20, (i + 1) % 10, i], [21, i + 10, (i + 1) % 10 + 10])]; s.add(P, F if x > 0 else [f[::-1] for f in F])
    s.ball(0, 27.3, .25, 1.75, 14, 1.3, .86, .95).ball(0, 27.4, -.35, 1.75, 12, 1.25, .98, .9).box(0, 26.9, 1.8, .4, 1, .5, .5).lathe([(1.35, 24.6), (1.1, 26)], 10).box(0, 25, 1.3, 1.5, 1.2, .9, 1.1)
    s.bar([-.9, 20, 2.4], [.6, 5, 2.7], .55, 6).bar([1.5, 21.5, 2.2], [2.2, 9, 1.9], .5, 6)
def himeji(s):
    s.push(ry=0).col('#8d8778').box(0, -2, 0, 33, 16.8, 27, .84).box(-24, -2, 6, 24, 11, 20, .86); W, Rf = '#f0eee6', '#8b9094'
    def roof(y, w, d, o, h, t):  # 反った軒の屋根
        s.col(Rf, 4); r = lambda y, a, b, c: [[x * a * (1 if m else 1), y + (c if not m else 0), z * b] for x, z, m in ((-1, -1, 0), (0, -1, 1), (1, -1, 0), (1, 0, 1), (1, 1, 0), (0, 1, 1), (-1, 1, 0), (-1, 0, 1))]; a, b = w / 2 + o, d / 2 + o; s.loft([r(y - .35, a, b, .7), r(y, a, b, .75), r(y + h * .4, a - (a - t * w / 2) * .55, b - (b - t * d / 2) * .55, .1), r(y + h, t * w / 2, t * d / 2, 0)])
    def gable(x, y, z, w, h, d, ry): s.push(x, y, z, ry=ry).col(W).loft([[[-w * .4, 0, 0], [w * .4, 0, 0], [w * .4, 0, d], [-w * .4, 0, d]], [[-.05, h * .85, 0], [.05, h * .85, 0], [.05, h * .85, d], [-.05, h * .85, d]]]).col(Rf, 4); [s.loft([[[0, h, -.5], [0, h, d + .8], [e * w * .55, -.1, d + .8], [e * w * .55, -.1, -.5]], [[0, h + .5, -.5], [0, h + .5, d + .8], [e * w * .55, .4, d + .8], [e * w * .55, .4, -.5]]]) for e in (-1, 1)]; s.pop()
    y = 14.8
    for i, (w, d, h) in enumerate(((26, 20, 5.2), (24.5, 18.5, 4.6), (20.5, 15, 4.4), (17, 12.5, 4.2), (13.6, 9.6, 4.6))):
        s.col(W).box(0, y, 0, w, h, d).col('#3a3a38'); m = int(w // 3.2)
        for j in range(m):
            for z in (-1, 1): s.box((j - (m - 1) / 2) * 3, y + h * .42, z * d / 2, 1, 1.3, .16)
        for j in range(int(d // 3.4)):
            for x in (-1, 1): s.box(x * w / 2, y + h * .42, (j - (int(d // 3.4) - 1) / 2) * 3, .16, 1.3, 1)
        y += h
        if i < 4: roof(y - .1, w, d, 1.7, 2.1, (.84, .8, .82, .78)[i]); y += 1.5
        else: roof(y - .1, w, d, 1.9, 2.2, .62); gable(0, y + 1.3, -6.4, 9, 4, 12.8, 0); s.col('#9ba0a2', 4); [s.bar([0, y + 5, z * 6], [0, y + 6.9, z * 6.6], .4, 6, .12) for z in (-1, 1)]
    for z in (-1, 1): gable(0, 21, z * 10.4 if z > 0 else -10.4, 12, 4.6, 1.6, 0 if z > 0 else 180); gable(0, 33, z * 7, 8, 3.2, 1.5, 0 if z > 0 else 180)
    for x in (-1, 1): gable(x * 13, 20.8, 0, 10, 4.4, 1.6, x * 90)
    s.push(-24, 0, 6).col(W).box(0, 9, 0, 15, 6.5, 12); roof(15.4, 15, 12, 1.5, 2, .8); s.col(W).box(0, 16.8, 0, 11, 4.2, 8.6); roof(20.9, 11, 8.6, 1.4, 3, .3); s.pop()
def liberty(s):  # 南東を向く
    s.push(ry=40).col('#a79f8f'); s.loft([[[math.cos(t) * r * k, y, math.sin(t) * r * k] for i, t in enumerate(np.arange(22) * math.pi / 11) for r in [(46 if i % 2 == 0 else 35)]] for y, k in ((-1, 1), (8, .98))])
    s.col('#c0b49c').box(0, 8, 0, 28, 10, 28, .82).box(0, 18, 0, 19.5, 24, 19.5, .72).box(0, 42, 0, 16.5, 2, 16.5).box(0, 44, 0, 13, 3, 13)
    s.col('#6d6555'); [s.push(ry=r * 90).box(x, 25, 8.4, 1.4, 11, 1.2).pop() for r in range(4) for x in (-3, 0, 3)]
    s.col('#7fb3a0').push(0, 47, 0, k=(-1, 1, 1)); fold = lambda a: 1 + .07 * math.cos(11 * a) + .03 * math.cos(5 * a + 1)
    s.lathe([(4.9, 0), (4.7, 2), (4.2, 8), (3.9, 14), (4.1, 19), (4, 23), (3.4, 26.5), (1.9, 28.6), (1.2, 29.6)], 28, sz=.82, f=fold)
    s.bar([3.6, 26, 2.6], [-3.4, 12, 3.2], 1.1, 8).bar([-3.2, 26.5, 0], [-4.4, 18, 1.4], 1.25, 8).bar([-4.4, 18, 1.4], [-3.6, 18.6, 4.2], 1, 8).push(-4.2, 16.6, 4.4, ry=-20, rx=-14).box(0, 0, 0, 4, 6.8, .9).pop()
    s.bar([3, 26.6, 0], [4.7, 33, .4], 1.55, 10, 1.15).bar([4.7, 33, .4], [5, 39, .5], 1.15, 10, .75).lathe([(.6, 38.6), (.75, 41), (1.7, 41.8), (1.7, 42.3), (.8, 42.4), (.9, 43)], 12, 5, .5).col('#e0b040', 3).lathe([(.9, 43), (1.15, 44), (.7, 45.2), (.05, 46.3)], 10, 5, .5)
    s.col('#7fb3a0').lathe([(1.1, 29), (1.1, 31)], 10).ball(0, 32.6, .1, 1.95, 14, 1.25, .9, 1).ball(0, 32.8, -.7, 2, 12, 1.1, 1, .95).box(0, 32, 1.95, .42, 1.2, .6, .5).lathe([(2.1, 34), (2.4, 34.9)], 16)
    for a in np.linspace(-75, 75, 7): t = math.radians(a); s.bar([2 * math.sin(t), 34.6, 1.2 * abs(math.cos(t)) - .6], [5.2 * math.sin(t), 36 + 2.2 * math.cos(t), 1.8 * abs(math.cos(t)) - .6], .3, 5, .08)
def atomium(s):
    s.push(ry=20); e = 47.5; q = e / math.sqrt(3); r = e * math.sqrt(2 / 3); c = [[0, 9.5, 0]] + [[r * math.cos(t), 9.5 + q, r * math.sin(t)] for t in (0, 2 * math.pi / 3, 4 * math.pi / 3)] + [[r * math.cos(t), 9.5 + 2 * q, r * math.sin(t)] for t in (math.pi / 3, math.pi, 5 * math.pi / 3)] + [[0, 9.5 + 3 * q, 0]]; m = [0, 9.5 + 1.5 * q, 0]
    s.col('#c9d0d6', 1); [s.ball(*p, 9, 24) for p in c + [m]]; s.col('#aab2b8', 1)
    for i in range(8):
        for j in range(i): abs(math.dist(c[i], c[j]) - e) < 1 and s.bar(c[i], c[j], 1.65, 10)
        s.bar(c[i], m, 1.5, 10)
    for p in c[1:4]: [s.bar([p[0] * k + d * p[2] / r * 4, 0, p[2] * k - d * p[0] / r * 4], [p[0] * .97, p[1] - 6, p[2] * .97], .9, 6) for k, d in ((1, 1), (1, -1), (1.1, 0))]
    s.col('#d8d8d4', 0).lathe([(14, -1), (14, 3.4), (13, 4)], 24)
def make(id): s = S(); globals()[id](s); return np.vstack(s.P), np.vstack(s.F), np.array(s.M), s.pal

def goldengate(P, F, M, pal, names):  # トラスと吊り綱は三角形が多すぎるので、同じ線に沿って作り直す
    keep = np.array([not n.startswith(('Tablier', 'Câbles', 'Chaussée')) for n in names])[M[1]]; pts = lambda n: P[np.unique(F[[names[k].startswith(n) for k in M[1]]])]
    road, cab = pts('Chaussée'), pts('Câbles'); a, b = np.array([-55.4, 0, -621.]), np.array([61.2, 0, 654.]); u = (b - a) / np.linalg.norm(b - a); v = np.array([-u[2], 0, u[0]]); c = (a + b) / 2; f = lambda Q: ((Q - c) @ u, (Q - c) @ v, Q[:, 1]); rs, rv, ry = f(road); cs, cv, cy = f(cab); mid = np.median(rv)
    top = np.array(sorted(set(zip(np.round(rs), np.round(ry, 1))))); X = np.unique(top[:, 0]); Y = np.array([top[top[:, 0] == x, 1].max() for x in X]); deck = lambda s: float(np.interp(s, X, Y)); T = np.linalg.norm(b - a) / 2; hi = cy[np.abs(cs) < 12].max(); et = cy.max()
    def cable(s):  # 主塔の間は放物線、外側はほぼ直線
        if abs(s) <= T: return hi + (et - hi) * (s / T) ** 2
        t = (abs(s) - T) / (max(-cs.min(), cs.max()) - T); return et + (deck(s) + 1 - et) * min(1, t) - 14 * math.sin(math.pi * min(1, t))
    g = S(); at = lambda s, w, y: c + u * s + v * (mid + w) + np.array([0, y, 0]); L = np.linspace(cs.min(), cs.max(), 67); red = '#c0362c'
    for i, (p, q) in enumerate(zip(L[:-1], L[1:])):
        yp, yq = deck(p), deck(q); r = lambda s, y, w, h: [at(s, -w, y - h), at(s, w, y - h), at(s, w, y), at(s, -w, y)]; quad = lambda w, h, o: [r(p, yp + o, w, h), r(q, yq + o, w, h)]
        A, B = quad(13.7, 1.1, -.05); g.col(red, 1); box = lambda A, B: g.add(A + B, [[5, 1, 0], [4, 5, 0], [6, 2, 1], [5, 6, 1], [7, 3, 2], [6, 7, 2], [4, 0, 3], [7, 4, 3]]); box(A, B); g.col('#54565b'); box(*quad(9.4, .3, .12))
        for w in (-13.4, 13.4):
            m = (p + q) / 2; ym = deck(m); g.col(red, 1).bar(at(p, w, yp - 7.6), at(q, w, yq - 7.6), .6, 4).bar(at(p, w, yp - 1), at(m, w, ym - 7.6), .42, 4).bar(at(m, w, ym - 7.6), at(q, w, yq - 1), .42, 4).bar(at(p, w, yp + 1.3), at(q, w, yq + 1.3), .16, 3); g.bar(at(p, w, cable(p)), at(q, w, cable(q)), .62, 5)
            if i and cable(p) > yp + 3: g.bar(at(p, w, yp), at(p, w, cable(p)), .17, 3)
    return P, F[keep], M[0][keep], g
def fix(id, P, F, M, pal, names):
    if id != 'goldengate': return P, F, M[0], pal
    P, F, m, g = goldengate(P, F, M, pal, names); pal = pal + g.pal; return np.vstack([P] + g.P), np.vstack([F] + [f + len(P) for f in g.F]), np.r_[m, np.array(g.M) + len(pal) - len(g.pal)], pal

from math import exp, log

IN, MID, OUT, ROWS = 196, 40, 10, 32
s = 11


def fill(n, low, high):
    global s
    out = []
    for _ in range(n):
        s = s * 16807 % 2147483647
        out.append(low + s / 2147483647.0 * (high - low))
    return out


x = fill(ROWS * IN, 0.0, 1.0)
y = [i * 7 % 10 for i in range(ROWS)]
start1, start2 = fill(IN * MID, -0.1, 0.1), fill(MID * OUT, -0.1, 0.1)
off = 0.0


def step(w1, b1, w2, b2, speed):
    g1, gb1, g2, gb2 = [0.0] * len(w1), [0.0] * MID, [0.0] * len(w2), [0.0] * OUT
    wrong = 0.0
    for r in range(ROWS):
        h = b1[:]
        for i in range(IN):
            v, at = x[r * IN + i], i * MID
            for j in range(MID):
                h[j] += v * w1[at + j]
        h = [max(v, 0.0) for v in h]
        p = b2[:]
        for j in range(MID):
            for k in range(OUT):
                p[k] += h[j] * w2[j * OUT + k]
        top = max(p)
        p = [exp(v - top) for v in p]
        total = sum(p)
        p = [v / total for v in p]
        wrong -= log(p[y[r]])

        p = [(v - (k == y[r])) / ROWS for k, v in enumerate(p)]
        for k in range(OUT):
            gb2[k] += p[k]
        back = [0.0] * MID
        for j in range(MID):
            total = 0.0
            for k in range(OUT):
                g2[j * OUT + k] += h[j] * p[k]
                total += w2[j * OUT + k] * p[k]
            if h[j] > 0:
                back[j] = total
            gb1[j] += back[j]
        for i in range(IN):
            v, at = x[r * IN + i], i * MID
            for j in range(MID):
                g1[at + j] += v * back[j]
    for w, g in ((w1, g1), (b1, gb1), (w2, g2), (b2, gb2)):
        for i in range(len(w)):
            w[i] -= speed * g[i]
    return wrong / ROWS


def run():
    global off
    w1, b1, w2, b2 = start1[:], [0.0] * MID, start2[:], [0.0] * OUT
    for _ in range(10):
        off = step(w1, b1, w2, b2, 0.05)


def check():
    return off

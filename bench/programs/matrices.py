def make(n, by):
    return [(i * by % 97) / 97.0 for i in range(n * n)]


def multiply(a, b, n):
    out = [0.0] * (n * n)
    for i in range(n):
        for j in range(n):
            total = 0.0
            for k in range(n):
                total += a[i * n + k] * b[k * n + j]
            out[i * n + j] = total
    return out


a, b, c = make(160, 31), make(160, 57), None


def run():
    global c
    c = multiply(a, b, 160)


def check():
    total = 0.0
    for i, x in enumerate(c):
        total += x * (i % 7)
    return total

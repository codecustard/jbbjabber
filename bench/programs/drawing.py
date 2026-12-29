from math import floor, sqrt

px = [0] * (320 * 240)
inks = {}
solid = 1.0


def near(x):
    return floor(x + 0.5)


def ink(c):
    n = inks.get(c)
    if n is None:
        n = inks[c] = int(c[1:], 16)
    return n


def mix(under, over, a):
    b = 256 - a
    red = ((under >> 16) * b + (over >> 16) * a) // 256
    green = ((under >> 8) % 256 * b + (over >> 8) % 256 * a) // 256
    blue = (under % 256 * b + over % 256 * a) // 256
    return red * 65536 + green * 256 + blue


def fill(x0, y0, x1, y1, c):
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, 320), min(y1, 240)
    if x1 - x0 <= 0:
        return
    a = floor(solid * 256) if solid < 1 else 256
    for y in range(y0, y1):
        if a == 256:
            for i in range(y * 320 + x0, y * 320 + x1):
                px[i] = c
        else:
            for i in range(y * 320 + x0, y * 320 + x1):
                px[i] = mix(px[i], c, a)


def rect(x, y, w, h, color):
    fill(near(x), near(y), near(x + w), near(y + h), ink(color))


def circle(x, y, r, color):
    c = ink(color)
    for row in range(max(0, near(y - r)), min(240, near(y + r))):
        dy = row + 0.5 - y
        half = sqrt(max(0, r * r - dy * dy))
        fill(near(x - half), row, near(x + half), row + 1, c)


def line(x1, y1, x2, y2, color):
    c = ink(color)
    n = max(1, near(max(abs(x2 - x1), abs(y2 - y1))))
    dx, dy = (x2 - x1) / n, (y2 - y1) / n
    for i in range(min(n, 2000) + 1):
        x, y = floor(x1 + dx * i), floor(y1 + dy * i)
        fill(x, y, x + 1, y + 1, c)


def run():
    global solid
    fill(0, 0, 320, 240, ink("#101018"))
    for i in range(40):
        rect(i * 37 % 300, i * 53 % 220, 24, 16, "#3f9b4f")
    for i in range(30):
        circle(10.3 + i * 10, 120.2 + i % 5 * 20, 6.0 + i % 7, "#ffd60a")
    solid = 0.5
    for i in range(10):
        rect(i * 30, 40 + i * 12, 60, 40, "#e10600")
    solid = 1.0
    for i in range(20):
        line(0, i * 12, 319, 239 - i * 12, "#fffdf5")


def check():
    n = 0
    for c in px:
        n = (n * 31 + c) % 1000003
    return n

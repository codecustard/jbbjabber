class Thing:
    __slots__ = ("x", "y", "vx", "vy", "hp")

    def __init__(self, x, y, vx, vy, hp):
        self.x, self.y, self.vx, self.vy, self.hp = float(x), float(y), float(vx), float(vy), hp


s = 5
answer = ""


def next_(n):
    global s
    s = s * 16807 % 2147483647
    return s % n


def monster():
    return Thing(next_(320), next_(100), next_(80) - 40, next_(60) - 30, 3)


def move(t, dt):
    t.x += t.vx * dt
    t.y += t.vy * dt


def touching(a, b, near):
    dx = a.x - b.x
    dy = a.y - b.y
    return dx * dx + dy * dy < near * near


def run():
    global s, answer
    s = 5
    monsters = [monster() for _ in range(60)]
    bullets = []
    score = 0
    for tick in range(600):
        if tick % 6 == 0:
            bullets.append(Thing(next_(320), 240, 0, -180, 1))
        for m in monsters:
            move(m, 0.015625)
            if m.x < 0 or m.x > 320:
                m.vx = -m.vx
            if m.y < 0 or m.y > 200:
                m.vy = -m.vy
        for b in bullets:
            move(b, 0.015625)
            for m in monsters:
                if m.hp > 0 and b.hp > 0 and touching(b, m, 9.0):
                    m.hp -= 1
                    b.hp = 0
                    score += 10
        bullets = [b for b in bullets if b.hp > 0 and b.y > 0]
        monsters = [m for m in monsters if m.hp > 0]
        while len(monsters) < 60:
            monsters.append(monster())
    total = 0.0
    for m in monsters:
        total += m.x + m.y * 2
    answer = f"{score} {len(bullets)} {total}"


def check():
    return answer

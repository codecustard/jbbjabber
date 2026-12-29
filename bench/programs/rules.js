class Thing {
  constructor(x, y, vx, vy, hp) { this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.hp = hp; }
}

let s = 5;
const next = (n) => { s = s * 16807 % 2147483647; return s % n; };
const monster = () => new Thing(next(320), next(100), next(80) - 40, next(60) - 30, 3);

function move(t, dt) {
  t.x += t.vx * dt;
  t.y += t.vy * dt;
}
function touching(a, b, near) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy < near * near;
}

let answer = '';
function play() {
  s = 5;
  let monsters = [], bullets = [], score = 0;
  for (let i = 0; i < 60; i++) monsters.push(monster());
  for (let tick = 0; tick < 600; tick++) {
    if (tick % 6 === 0) bullets.push(new Thing(next(320), 240, 0, -180, 1));
    for (const m of monsters) {
      move(m, 0.015625);
      if (m.x < 0 || m.x > 320) m.vx = -m.vx;
      if (m.y < 0 || m.y > 200) m.vy = -m.vy;
    }
    for (const b of bullets) {
      move(b, 0.015625);
      for (const m of monsters) {
        if (m.hp > 0 && b.hp > 0 && touching(b, m, 9)) {
          m.hp -= 1;
          b.hp = 0;
          score += 10;
        }
      }
    }
    bullets = bullets.filter((b) => b.hp > 0 && b.y > 0);
    monsters = monsters.filter((m) => m.hp > 0);
    while (monsters.length < 60) monsters.push(monster());
  }
  let sum = 0;
  for (const m of monsters) sum += m.x + m.y * 2;
  answer = `${score} ${bullets.length} ${sum}`;
}
bench(play, () => answer);

#include "bench.h"
typedef struct { double x, y, vx, vy; int64_t hp; } Thing;
static int64_t s;
static int64_t next(int64_t n) { s = s * 16807 % 2147483647; return s % n; }
static Thing monster(void) {
  double x = next(320), y = next(100), vx = next(80) - 40, vy = next(60) - 30;
  return (Thing){x, y, vx, vy, 3};
}
static void move(Thing *t, double dt) { t->x += t->vx * dt; t->y += t->vy * dt; }
static bool touching(const Thing *a, const Thing *b, double near) {
  double dx = a->x - b->x, dy = a->y - b->y;
  return dx * dx + dy * dy < near * near;
}

static int64_t score;
static int nb;
static double sum;
void run(void) {
  static Thing monsters[60], bullets[200];
  int nm = 0;
  s = 5; score = 0; nb = 0;
  while (nm < 60) monsters[nm++] = monster();
  for (int tick = 0; tick < 600; tick++) {
    if (tick % 6 == 0) { double x = next(320); bullets[nb++] = (Thing){x, 240, 0, -180, 1}; }
    for (int i = 0; i < nm; i++) {
      Thing *m = &monsters[i];
      move(m, 0.015625);
      if (m->x < 0 || m->x > 320) m->vx = -m->vx;
      if (m->y < 0 || m->y > 200) m->vy = -m->vy;
    }
    for (int j = 0; j < nb; j++) {
      Thing *b = &bullets[j];
      move(b, 0.015625);
      for (int i = 0; i < nm; i++) {
        Thing *m = &monsters[i];
        if (m->hp > 0 && b->hp > 0 && touching(b, m, 9)) { m->hp--; b->hp = 0; score += 10; }
      }
    }
    int kept = 0;
    for (int j = 0; j < nb; j++) if (bullets[j].hp > 0 && bullets[j].y > 0) bullets[kept++] = bullets[j];
    nb = kept;
    kept = 0;
    for (int i = 0; i < nm; i++) if (monsters[i].hp > 0) monsters[kept++] = monsters[i];
    nm = kept;
    while (nm < 60) monsters[nm++] = monster();
  }
  sum = 0;
  for (int i = 0; i < nm; i++) sum += monsters[i].x + monsters[i].y * 2;
}
void check(void) { printf("%lld %d %.17g", (long long)score, nb, sum); }

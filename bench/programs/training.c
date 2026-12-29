#include "bench.h"
enum { IN = 196, MID = 40, OUT = 10, ROWS = 32 };
static double x[ROWS * IN], start1[IN * MID], start2[MID * OUT];
static double w1[IN * MID], b1[MID], w2[MID * OUT], b2[OUT], g1[IN * MID], gb1[MID], g2[MID * OUT], gb2[OUT];
static int y[ROWS];
static int64_t s = 11;
static double off;

static void fill(double *d, int n, double low, double high) {
  for (int i = 0; i < n; i++) { s = s * 16807 % 2147483647; d[i] = low + (double)s / 2147483647.0 * (high - low); }
}
static void nudge(double *w, const double *g, int n, double speed) { for (int i = 0; i < n; i++) w[i] -= speed * g[i]; }

static double step(double speed) {
  double wrong = 0, h[MID], p[OUT], back[MID];
  memset(g1, 0, sizeof g1); memset(gb1, 0, sizeof gb1); memset(g2, 0, sizeof g2); memset(gb2, 0, sizeof gb2);
  for (int r = 0; r < ROWS; r++) {
    for (int j = 0; j < MID; j++) h[j] = b1[j];
    for (int i = 0; i < IN; i++) { double v = x[r * IN + i]; for (int j = 0; j < MID; j++) h[j] += v * w1[i * MID + j]; }
    for (int j = 0; j < MID; j++) h[j] = h[j] > 0 ? h[j] : 0;
    for (int k = 0; k < OUT; k++) p[k] = b2[k];
    for (int j = 0; j < MID; j++) for (int k = 0; k < OUT; k++) p[k] += h[j] * w2[j * OUT + k];

    double top = p[0], sum = 0;
    for (int k = 0; k < OUT; k++) top = p[k] > top ? p[k] : top;
    for (int k = 0; k < OUT; k++) { p[k] = exp(p[k] - top); sum += p[k]; }
    for (int k = 0; k < OUT; k++) p[k] /= sum;
    wrong -= log(p[y[r]]);

    for (int k = 0; k < OUT; k++) { p[k] = (p[k] - (k == y[r])) / ROWS; gb2[k] += p[k]; }
    for (int j = 0; j < MID; j++) {
      double total = 0;
      for (int k = 0; k < OUT; k++) { g2[j * OUT + k] += h[j] * p[k]; total += w2[j * OUT + k] * p[k]; }
      back[j] = h[j] > 0 ? total : 0;
      gb1[j] += back[j];
    }
    for (int i = 0; i < IN; i++) { double v = x[r * IN + i]; for (int j = 0; j < MID; j++) g1[i * MID + j] += v * back[j]; }
  }
  nudge(w1, g1, IN * MID, speed); nudge(b1, gb1, MID, speed); nudge(w2, g2, MID * OUT, speed); nudge(b2, gb2, OUT, speed);
  return wrong / ROWS;
}

void run(void) {
  static int ready;
  if (!ready) {
    ready = 1;
    fill(x, ROWS * IN, 0, 1);
    for (int i = 0; i < ROWS; i++) y[i] = i * 7 % 10;
    fill(start1, IN * MID, -0.1, 0.1);
    fill(start2, MID * OUT, -0.1, 0.1);
  }
  memcpy(w1, start1, sizeof w1); memset(b1, 0, sizeof b1); memcpy(w2, start2, sizeof w2); memset(b2, 0, sizeof b2);
  for (int i = 0; i < 10; i++) off = step(0.05);
}
void check(void) { printf("%.17g", off); }

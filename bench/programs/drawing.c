#include "bench.h"
static int64_t px[320 * 240];
static double solid = 1;
static int64_t near_(double x) { return (int64_t)floor(x + 0.5); }
static int64_t mix(int64_t under, int64_t over, int64_t a) {
  int64_t b = 256 - a;
  int64_t red = ((under >> 16) * b + (over >> 16) * a) / 256;
  int64_t green = ((under >> 8) % 256 * b + (over >> 8) % 256 * a) / 256;
  int64_t blue = (under % 256 * b + over % 256 * a) / 256;
  return red * 65536 + green * 256 + blue;
}
static void fill(int64_t x0, int64_t y0, int64_t x1, int64_t y1, int64_t c) {
  if (x0 < 0) x0 = 0;
  if (y0 < 0) y0 = 0;
  if (x1 > 320) x1 = 320;
  if (y1 > 240) y1 = 240;
  if (x1 - x0 <= 0) return;
  int64_t a = solid < 1 ? (int64_t)floor(solid * 256) : 256;
  for (; y0 < y1; y0++) {
    int64_t i = y0 * 320 + x0, stop = i + x1 - x0;
    if (a == 256) for (; i < stop; i++) px[i] = c;
    else for (; i < stop; i++) px[i] = mix(px[i], c, a);
  }
}
static void rect(double x, double y, double w, double h, int64_t c) { fill(near_(x), near_(y), near_(x + w), near_(y + h), c); }
static void circle(double x, double y, double r, int64_t c) {
  int64_t row = near_(y - r), stop = near_(y + r);
  if (row < 0) row = 0;
  if (stop > 240) stop = 240;
  for (; row < stop; row++) {
    double dy = (double)row + 0.5 - y, left = r * r - dy * dy, half = sqrt(left > 0 ? left : 0);
    fill(near_(x - half), row, near_(x + half), row + 1, c);
  }
}
static void line(double x1, double y1, double x2, double y2, int64_t c) {
  int64_t n = near_(fmax(fabs(x2 - x1), fabs(y2 - y1)));
  if (n < 1) n = 1;
  double dx = (x2 - x1) / (double)n, dy = (y2 - y1) / (double)n;
  for (int64_t i = 0; i < (n < 2000 ? n : 2000) + 1; i++) {
    int64_t x = (int64_t)floor(x1 + dx * (double)i), y = (int64_t)floor(y1 + dy * (double)i);
    fill(x, y, x + 1, y + 1, c);
  }
}

void run(void) {
  fill(0, 0, 320, 240, 0x101018);
  for (int i = 0; i < 40; i++) rect(i * 37 % 300, i * 53 % 220, 24, 16, 0x3f9b4f);
  for (int i = 0; i < 30; i++) circle(10.3 + i * 10, 120.2 + i % 5 * 20, 6 + i % 7, 0xffd60a);
  solid = 0.5;
  for (int i = 0; i < 10; i++) rect(i * 30, 40 + i * 12, 60, 40, 0xe10600);
  solid = 1;
  for (int i = 0; i < 20; i++) line(0, i * 12, 319, 239 - i * 12, 0xfffdf5);
}
void check(void) {
  int64_t n = 0;
  for (int i = 0; i < 320 * 240; i++) n = (n * 31 + px[i]) % 1000003;
  printf("%lld", (long long)n);
}

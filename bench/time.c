// Times one program. Compiled together with programs/*.c, one at a time.
#include <time.h>
#include "programs/bench.h"
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (double)t.tv_sec * 1e3 + (double)t.tv_nsec / 1e6; }
static int up(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
int main(void) {
  static double times[4096];
  double start = now();
  int runs = 0, each = 0, n = 0;
  do { run(); runs++; } while (now() - start < 600 || runs < 2);
  start = now();
  do { run(); each++; } while (now() - start < 20);
  double begin = now();
  while (n < 4096 && (n < 5 || now() - begin < 700)) {
    double t = now();
    for (int i = 0; i < each; i++) run();
    times[n++] = (now() - t) / each;
  }
  qsort(times, (size_t)n, sizeof *times, up);
  printf("{\"ms\": %.17g, \"answer\": \"", times[n / 2]);
  check();
  printf("\"}\n");
}

#include "bench.h"
static int64_t longest(int64_t limit) {
  int64_t best = 0, at = 0;
  for (int64_t i = 0; i < limit; i++) {
    int64_t n = i + 1, steps = 0;
    while (n != 1) {
      if (n % 2 == 0) n = n / 2;
      else n = n * 3 + 1;
      steps++;
    }
    if (steps > best) { best = steps; at = i + 1; }
  }
  return at * 1000 + best;
}

static volatile int64_t limit = 30000;
static int64_t answer;
void run(void) { answer = longest(limit); }
void check(void) { printf("%lld", (long long)answer); }

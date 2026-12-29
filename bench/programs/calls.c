#include "bench.h"
static int64_t fib(int64_t n) {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}

static volatile int64_t size = 28;
static int64_t answer;
void run(void) { answer = fib(size); }
void check(void) { printf("%lld", (long long)answer); }

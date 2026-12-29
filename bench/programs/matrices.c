#include "bench.h"
enum { N = 160 };
static double *make(int n, int by) {
  double *m = malloc(sizeof(double) * (size_t)(n * n));
  for (int i = 0; i < n * n; i++) m[i] = (i * by % 97) / 97.0;
  return m;
}
static double *multiply(const double *a, const double *b, int n) {
  double *out = calloc((size_t)(n * n), sizeof(double));
  for (int i = 0; i < n; i++) {
    for (int j = 0; j < n; j++) {
      double sum = 0;
      for (int k = 0; k < n; k++) sum += a[i * n + k] * b[k * n + j];
      out[i * n + j] = sum;
    }
  }
  return out;
}

static double *a, *b, *c;
static volatile int size = N;
void run(void) {
  if (!a) { a = make(N, 31); b = make(N, 57); }
  free(c);
  c = multiply(a, b, size);
}
void check(void) {
  double total = 0;
  for (int i = 0; i < N * N; i++) total += c[i] * (i % 7);
  printf("%.17g", total);
}

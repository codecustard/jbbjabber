#include "bench.h"
// C has no bag, so this brings a small one: open addressing, text keys.
enum { SLOTS = 1024 };
typedef struct { char key[12]; int64_t total; } Shop;
static Shop bag[SLOTS];
static char answer[96];

static Shop *find(const char *key) {
  uint32_t h = 2166136261u;
  for (const char *c = key; *c; c++) h = (h ^ (uint8_t)*c) * 16777619u;
  uint32_t i = h % SLOTS;
  while (bag[i].key[0] && strcmp(bag[i].key, key)) i = (i + 1) % SLOTS;
  return &bag[i];
}
static int by_total(const void *a, const void *b) {
  const Shop *x = *(Shop *const *)a, *y = *(Shop *const *)b;
  if (x->total != y->total) return x->total > y->total ? -1 : 1;
  return strcmp(x->key, y->key);
}
static int by_size(const void *a, const void *b) {
  int64_t x = *(const int64_t *)a, y = *(const int64_t *)b;
  return (x > y) - (x < y);
}

void run(void) {
  int64_t *sales = NULL, *sorted = NULL, s = 42;
  size_t n = 0, room = 0, m = 0;
  for (int i = 0; i < 20000; i++) {
    s = s * 16807 % 2147483647;
    if (n == room) sales = realloc(sales, (room = room ? room * 2 : 16) * sizeof *sales);
    sales[n++] = s % 100000;
  }

  memset(bag, 0, sizeof bag);
  for (size_t i = 0; i < n; i++) {
    char key[12];
    snprintf(key, sizeof key, "shop%d", (int)(sales[i] % 500));
    Shop *shop = find(key);
    if (!shop->key[0]) strcpy(shop->key, key);
    shop->total += sales[i];
  }
  Shop *best[SLOTS];
  size_t shops = 0;
  for (int i = 0; i < SLOTS; i++) if (bag[i].key[0]) best[shops++] = &bag[i];
  qsort(best, shops, sizeof *best, by_total);

  sorted = malloc(n * sizeof *sorted);
  for (size_t i = 0; i < n; i++) if (sales[i] % 3 == 0) sorted[m++] = sales[i] * 7 % 100003;
  qsort(sorted, m, sizeof *sorted, by_size);
  int64_t sum = 0;
  for (size_t i = 0; i < m; i++) sum = (sum * 31 + sorted[i]) % 1000003;
  snprintf(answer, sizeof answer, "%s %lld %s %zu %lld", best[0]->key, (long long)best[0]->total, best[499]->key, m, (long long)sum);
  free(sales);
  free(sorted);
}
void check(void) { printf("%s", answer); }

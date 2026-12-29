#include "bench.h"
static const char *const WORDS[] = {"moon", "diamond", "hands", "paper", "airdrop", "degen", "ape", "bag", "liquidity", "whale", "shill", "gm"};
typedef struct { char word[12]; int n; } Count;
static char answer[512];
static int by_word(const void *a, const void *b) { return strcmp(((const Count *)a)->word, ((const Count *)b)->word); }

void run(void) {
  char *story = malloc(4000 * 10 + 1), *turned = malloc(4000 * 10 + 1);
  size_t len = 0, out = 0;
  int64_t s = 7;
  for (int i = 0; i < 4000; i++) {
    s = s * 16807 % 2147483647;
    if (i) story[len++] = ' ';
    const char *w = WORDS[s % 12];
    size_t l = strlen(w);
    memcpy(story + len, w, l);
    len += l;
  }
  story[len] = 0;
  for (size_t i = 0; i < len; i++) story[i] = (char)toupper((unsigned char)story[i]);

  Count counts[16];
  int kinds = 0;
  for (size_t at = 0; at <= len;) {
    size_t end = at;
    while (end < len && story[end] != ' ') end++;
    size_t l = end - at;
    int k = 0;
    while (k < kinds && (strlen(counts[k].word) != l || memcmp(counts[k].word, story + at, l))) k++;
    if (k == kinds) {
      memcpy(counts[k].word, story + at, l);
      counts[k].word[l] = 0;
      counts[k].n = 0;
      kinds++;
    }
    counts[k].n++;
    if (at) turned[out++] = '-';
    for (size_t i = end; i > at; i--) turned[out++] = story[i - 1];
    at = end + 1;
  }

  int vowels = 0;
  int64_t sum = 0;
  for (size_t i = 0; i < out; i++) {
    char c = turned[i];
    if (c == 'A' || c == 'E' || c == 'I' || c == 'O' || c == 'U') vowels++;
    sum = (sum * 31 + c) % 1000003;
  }
  qsort(counts, (size_t)kinds, sizeof *counts, by_word);
  char *p = answer;
  for (int k = 0; k < kinds; k++) p += sprintf(p, "%s=%d ", counts[k].word, counts[k].n);
  sprintf(p, "%d %lld", vowels, (long long)sum);
  free(story);
  free(turned);
}
void check(void) { printf("%s", answer); }

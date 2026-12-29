let answer = '';
function work() {
  const sales = [];
  let s = 42;
  for (let i = 0; i < 20000; i++) {
    s = s * 16807 % 2147483647;
    sales.push(s % 100000);
  }

  const totals = new Map();
  for (const x of sales) {
    const shop = 'shop' + x % 500;
    if (totals.has(shop)) totals.set(shop, totals.get(shop) + x);
    else totals.set(shop, x);
  }
  const best = [...totals.keys()].sort().sort((a, b) => totals.get(b) - totals.get(a));

  const some = sales.filter((x) => x % 3 === 0);
  const sorted = some.map((x) => x * 7 % 100003).sort((a, b) => a - b);
  let check = 0;
  for (const x of sorted) check = (check * 31 + x) % 1000003;
  answer = `${best[0]} ${totals.get(best[0])} ${best[499]} ${sorted.length} ${check}`;
}
bench(work, () => answer);

function longest(limit) {
  let best = 0, at = 0;
  for (let i = 0; i < limit; i++) {
    let n = i + 1, steps = 0;
    while (n !== 1) {
      if (n % 2 === 0) n = n / 2;
      else n = n * 3 + 1;
      steps++;
    }
    if (steps > best) { best = steps; at = i + 1; }
  }
  return at * 1000 + best;
}

let answer = 0;
bench(() => { answer = longest(30000); }, () => answer);

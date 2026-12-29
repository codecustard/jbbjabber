// Does this device get the same answers as the one the engine was built on?
// expected comes from build.js, which runs the same thing.
(function (root) {
  // Every kind of sum a game might do, boiled down to a few numbers.
  const SUMS = `
allin h = 7
jb add(x) airdrop c in chars(str(x)) jb rotate h = (h * 31 + ord(c)) % 1000000007 bj bj
jb exact(x: decimal)
  nfa Prints only show 12 digits, so split it to see them all.
  allin whole = floor(x)
  add(whole)
  add(floor((x - whole) * 4503599627370496.0))
bj
airdrop i in 4000 jb
  allin x = (i - 2000) * 0.37 + i * i * 0.0101
  exact(sin(x)); exact(cos(x * 13)); exact(sqrt(abs(x)) / 7); exact(x % 1.7)
bj
seed(42)
airdrop i in 2000 jb add(coinflip(1, i + 1)) bj
add(coinflip(0, 9007199254740990))
airdrop i in 500 jb exact(exp(i * 0.05 - 9)); exact(log(i + 0.3)); exact(atan2(i - 200, 77.5 - i)); exact(random(-3, 8)) bj
exact(sin(123456789.125)); exact(cos(-99999999999.5))
allin xs = []
airdrop i in 300 jb push(xs, coinflip(0, 50) / 4.0) bj
airdrop x in sort(xs) jb add(x) bj
airdrop x in sort_by(xs, jb (x) cashout -x bj) jb add(fixed(x, 3)) bj
shill h`;
  const GAMES = [['bags', 900], ['pong', 900], ['night', 90]];

  // step(name, what it gave) after each one, so a page can breathe in between.
  // short: play a fraction of each game, for slow engines.
  function* run({ jbbj, compiler, modules, short = 1 }) {
    const r = jbbj.start(SUMS, { compiler, liquidity: 1e9, seed: 1 });
    yield ['maths', r.error || r.output];
    for (const [name, ticks] of GAMES) {
      // No graphics card here: those really do differ a little.
      const game = root.jodot.play({ jbbj, compiler, code: modules[name], modules, seed: 2026 }), hand = root.jodot.robot(7);
      let error = game.first.error;
      for (let i = 0; i < ticks / short && !error; i++) error = game.tick(hand(i)).error;
      yield [name, error || `${game.hash()} ${game.ticks}`];
    }
  }
  root.jodotCheck = { run };
})(typeof self !== 'undefined' ? self : globalThis);

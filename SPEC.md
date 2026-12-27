# JBBJabber, version 0.2 (draft)

Say "jibber-jabber". Short form: jbbj. This page is the rules. `tests/cases.json` is the proof: if the two disagree, the tests win.

## Programs

- Runs top to bottom. A statement ends at a newline or `;`. Newlines inside `( )`, `[ ]` and `{ }` don't count.
- `nfa` starts a comment that runs to the end of the line.
- `jb` opens every block and `bj` closes it.
- Names: letters, digits and `_`, not starting with a digit.

## Values

| Type | Written | Notes |
|---|---|---|
| `num` | `5`, `-2`, `0.5` | Whole numbers are exact, up to 2^256. Decimals are 64-bit |
| `str` | `"gm\n"` | Escapes: `\n` `\t` `\"` `\\` |
| `bool` | `bullish`, `bearish` | The only values a condition accepts |
| `rekt` | `rekt` | Nothing. Also what a missing bag key gives |
| `list` | `[1, "two"]` | Shared, not copied, when passed around |
| `bag` | `{"key": 1}` | String keys. Always listed in key order. Shared like lists |
| `jb` | `jb (x) ... bj` | Functions are values and remember the variables around them |

**Whole numbers stay whole.** `7 / 2` is `3`. If either side is a decimal the answer is one: `7.0 / 2` is `3.5`. Division rounds toward zero, and `%` takes the sign of the left side.

## Statements

| Form | Meaning |
|---|---|
| `allin x = 1` | create a variable in this block |
| `rotate x = 2` | change one that exists. Also `+=` `-=` `*=` `/=` `%=`, `rotate a[i] = v`, `rotate b.key = v` |
| `shill x` | print |
| `jb f(a, b) ... bj` | define a function |
| `cashout x` | return. At the top level it ends the program |
| `ape c jb ... bj fade ape c jb ... bj fade jb ... bj` | if, else if, else |
| `hodl c jb ... bj` | while |
| `airdrop x in xs jb ... bj` | for each: list items, bag keys, characters, or 0 to n-1 for a number |
| `paperhands`, `btfd` | break, continue |
| `degen jb ... bj cooked e jb ... bj` | try, catch. `e` is the message |
| `dyor c, "why"` | stop with an error unless `c` is bullish |
| `fork "name"` | run a module once. Its top-level names become usable, but yours never overwrite its own |

`fade` and `cooked` may start the next line.

## Expressions

Loosest to tightest: `or`, `and`, `not`, then `== != < <= > >=` (no chaining), then `+ -`, then `* / %`, then unary `-`, then calls, `a[i]` and `a.b`.

- `a.b` is `a["b"]`.
- `+` with a string on either side joins them as text.
- `==` compares numbers, strings, bools and `rekt`. Different types are never equal. Comparing two lists, bags or functions is an error.

## Builtins

`type` `str` `num` `len` `input` `cycles` · `chars` `join` `split` `find` `slice` `upper` `lower` `ord` `chr` · `push` `pop` · `bag` `has` `dump` `keys` · `floor` `round` `abs` `min` `max` `sin` `cos` `sqrt` `coinflip`

`coinflip(lo, hi)` includes both ends. `floor` and `round` give whole numbers.

## Errors

- `bad tokenomics: ...` the code doesn't parse. Nothing runs.
- `rugged: ...` something went wrong while running.
- `dyor failed: ...` a check failed.
- `overleveraged: ...` too much recursion.
- `out of liquidity` the step limit ran out. `cooked` can't catch it.

A program always ends in one of these or finishes. It never crashes the host.

## Differences between versions

- The Motoko version is at 0.1: no decimals, `a.b`, `fork` or maths builtins. Tests marked `"needs": "v0.2"` are the ones it skips.
- The compiler counts steps in rough blocks, so `cycles()` differs from the interpreter.
- Modules keep separate names only in the compiler. In the interpreter they share the top level.
- `sin` and `cos` may differ in the last digits between machines. This has to be fixed before version 1.

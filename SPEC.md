# JBBJabber, version 0.13 (draft)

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
| `str` | `"gm\n"`, `$"hp {x}"` | Escapes: `\n` `\t` `\"` `\\`. See Text for `$` |
| `bool` | `bullish`, `bearish` | The only values a condition accepts |
| `rekt` | `rekt` | Nothing. Also what a missing bag key gives |
| `list` | `[1, "two"]` | Shared, not copied, when passed around |
| `bag` | `{"key": 1}` | String keys. Always listed in key order. Shared like lists |
| `wholes`, `decimals`, `bytes` | `decimals(100)` | Packed lists. See below |
| minted | `Player(1, 2)` | Made by a `mint`. Fixed fields. Shared like lists |
| `fork` | `fork "x" as y` | A module you can reach into. Read only |
| `jb` | `jb (x) ... bj` | Functions are values and remember the variables around them |

**Two ways to divide.** `/` always gives a decimal: `7 / 2` is `3.5` and `6 / 2` is `3.0`. `//` divides whole numbers and drops what's left over: `7 // 2` is `3`. It rounds toward zero, so `-7 // 2` is `-3`, where Python says `-4`. `%` takes the sign of the left side. A decimal in `//` is an error.

- Places in a list and `airdrop` counts have to be whole, so use `//` there: `xs[len(xs) // 2]`.
- With `+`, `-`, `*` and `%`, whole numbers stay whole. If either side is a decimal, so is the answer.
- Before 0.10, `/` between two whole numbers did what `//` does now.

**Bits.** `&` and, `|` or, `^` only one of them, `~` turned around, `<<` and `>>` shift up and down. [A guide with an example](bytes/README.md).

- They work on whole numbers of any size. A decimal is an error.
- A number has as many bits as it needs, and a negative one's go on forever as ones: `~5` is `-6`, `-1 & 255` is `255`.
- `a << n` is `a` times 2, n times. `a >> n` is the other way and rounds down, so `-5 >> 1` is `-3`. n goes from 0 to 256.

## Statements

| Form | Meaning |
|---|---|
| `allin x = 1` | create a variable in this block |
| `rotate x = 2` | change one that exists. Also `+=` `-=` `*=` `/=` `//=` `%=` `&=` `|=` `^=` `<<=` `>>=`, `rotate a[i] = v`, `rotate b.key = v` |
| `shill x` | print |
| `jb f(a, b = 1) ... bj` | define a function. Defaults are worked out at each call and can use earlier arguments |
| `mint Player(x, y, hp = 100)` | define a type and the function that makes one |
| `cashout x` | return. At the top level it ends the program |
| `ape c jb ... bj fade ape c jb ... bj fade jb ... bj` | if, else if, else |
| `hodl c jb ... bj` | while |
| `airdrop x in xs jb ... bj` | for each: list items, bag keys, characters, or 0 to n-1 for a number |
| `paperhands`, `btfd` | break, continue |
| `degen jb ... bj cooked e jb ... bj` | try, catch. `e` is the message |
| `dyor c, "why"` | stop with an error unless `c` is bullish |
| `fork "name" as n trust web` | use a module. `as` and `trust` are optional. See Modules |
| `launch ...` | share the `allin`, `jb` or `mint` that follows with whoever forks this file |

`fade` and `cooked` may start the next line.

## Text

`$"hp {p.hp} of {top * 2}"` puts values inside text. Anything that gives a value works between `{` and `}`, on one line. For a real brace, write `\{` or `\}`. A plain `"..."` leaves braces alone.

`fixed(3.14159, 2)` is `"3.14"`.

## Packed lists

```
allin grid = wholes(100)
allin speeds = decimals([1, 2.5, 3])
allin gm = bytes("gm")
rotate grid[5] = 7
```

- `wholes(n)`, `decimals(n)` and `bytes(n)` make a list of n zeros. Given a list, they pack a copy of it.
- The length never changes, so there's no `push` or `pop`. The longest is 16,777,216.
- `wholes` holds whole numbers from -2147483648 to 2147483647. Anything else is an error. `decimals` holds any number, and always gives back a decimal. `bytes` holds whole numbers from 0 to 255, and `bytes("gm")` is a text's letters as UTF-8.
- `a[i]`, `len`, `slice` and `airdrop` work as they do on lists.
- They take far less memory than a list of the same numbers. Use them for images, sound, 3D models and machine learning.

## Minted types

```
mint Player(x, y, hp = 100)
allin p = Player(10, 20)
rotate p.hp -= 5
```

- The fields are fixed. Reading or changing one that doesn't exist is an error, with a guess at what you meant.
- `type(p)` is `"Player"`. `keys(p)` and `airdrop` give the field names in order.
- `==` is bullish if they have the same type and equal fields. `same(a, b)` asks if they are the very same one.

## Hints

```
jb move(b: Ball, dt: decimal): decimal
allin lives: whole = 3
mint Ball(x: decimal, y: decimal, name = "ball")
```

- A hint says what a variable, field or answer has to be. They're always optional, and code without them doesn't change.
- They can go on arguments, answers, `allin` and `mint` fields.
- Types: `whole` `decimal` `num` `str` `bool` `list` `bag` `wholes` `decimals` `bytes`, anything minted at the top level of a file, or `phys.Ball` from a fork.
- They're checked every time: when a function is called or cashes out, and at each `rotate`. The wrong type is an error.
- Where a `decimal` is wanted, a whole number becomes one. Nothing else is converted.
- A `whole` stays between -9007199254740991 and 9007199254740991. Maths with one that goes past that is an error, so leave the hint off for bigger numbers. The same goes for variables that get their value from one.
- A hinted name at the top level can only be made once.
- Speed: the compiler works out most types by itself, from everything you give a function and everything you put in a variable. Hints help where it can't: things that come out of a list or bag, a function you pass around as a value, or a number that's sometimes whole and sometimes a decimal.
- **The fast lane:** a function with a loop that only uses numbers, `bool`, `wholes`, `decimals` and `bytes` also gets compiled to WebAssembly. Its types have to be hinted, or easy to work out. Without hints it also can't change a list it was given. It can't print, use text, lists, bags or minted things, catch errors, change a name from outside, or call a function that does any of that. It's fastest when an inner loop goes over places like `a[row + j]`, where `row` is made before the loop. Answers and errors don't change, only the speed. If it can't be used, it runs as before.

## Shaders

```
shader glow(x, y, time) jb
  allin d = sqrt(x * x + y * y)
  cashout rgb(0.3 / (d + 0.2), sin(time) * 0.5 + 0.5, 0.2)
bj
```

- A shader works out one pixel, and a graphics card runs it for all of them at once. JBBJodot does that with `paint(glow, [time])`.
- It's also a normal function, so `glow(0.5, 0.5, 0.0)` works anywhere.
- Arguments are decimals unless hinted `whole` or `bool`. No defaults. Only at the top level.
- Inside one: `allin`, `rotate`, `ape`, `cashout`, `paperhands`, `btfd`, and `airdrop` with a plain count up to 1000. Numbers, bools and colors only, and no bits.
- It can call other shaders and `sin` `cos` `sqrt` `exp` `log` `atan2` `abs` `floor` `round` `min` `max` `rgb` `red` `green` `blue`. It can't call itself or see outside variables, so pass them in.
- A variable keeps the type it started with, so start decimals at `0.0`, not `0`. Every way through has to `cashout`.
- Use them for looks, never for scores or rules. Graphics cards differ in the last digits, whole numbers wrap past 2147483647, and dividing by zero isn't an error there.

## Modules

```
fork "physics" as phys
fork "shapes"
phys.move(ball)
```

- With `as`, everything the module launched is behind that name. Without it, the launched names are used directly.
- Only launched names can be seen from outside, and nobody outside can `rotate` them.
- Your own names win over forked ones. Two plain forks that launch the same name are an error.
- A module runs once, at the first `fork`, no matter how many files fork it. Forking in a circle is an error.
- `fork` and `launch` only work at the top level of a file. Every module is found and checked before anything runs.

### Trust

```
fork "scores" trust save, load
fork "rejabber" as r trust web
```

- Programs get extra functions from wherever they run: `save`, `load` and `key` in JBBJodot, `web` (changes the page) and `clock` (today's date) on a web page. Your main program can use all of them. A module can't use any, unless you trust it with them by name.
- Using one without trust is an error: `rugged: scores isn't trusted with save`.
- With a nickname, `as` comes first, then `trust`.
- A module can pass on only the trust it has.

## Expressions

Loosest to tightest: `or`, `and`, `not`, then `== != < <= > >=` (no chaining), then `|`, `^`, `&`, `<< >>`, then `+ -`, then `* / // %`, then unary `-` and `~`, then calls, `a[i]` and `a.b`.

- Lists, bags and arguments can end with a comma: `[1, 2,]`.
- `a.b` is `a["b"]`, for bags, minted values and forks.
- `+` with a string on either side joins them as text.
- `==` compares what's inside, so `[1, [2]] == [1, [2]]` is bullish. Different types are never equal. Comparing two functions is an error; use `same`.

## Builtins

`type` `str` `fixed` `num` `len` `input` `cycles` · `chars` `join` `split` `find` `slice` `upper` `lower` `ord` `chr` · `push` `pop` `sort` `sort_by` `map` `filter` `reverse` `copy` · `wholes` `decimals` `bytes` · `bag` `has` `dump` `keys` `same` · `floor` `round` `abs` `min` `max` `sum` `all` `any` `sin` `cos` `sqrt` `exp` `log` `atan2` `coinflip` `random` `seed` · `rgb` `red` `green` `blue`

`rgb(1.0, 0.5, 0.0)` makes a color, a whole number like `16744448`. `red`, `green` and `blue` take one apart again.

`coinflip(lo, hi)` includes both ends. `random(lo, hi)` is a decimal from `lo` up to, but not including, `hi`. After `seed(42)` both give the same numbers every time. `atan2(y, x)` is the direction of a point, from -pi to pi. `floor` and `round` give whole numbers.

`sin` and `cos` are right to the last digit or the one before it, for numbers of any size, and the same on every device. Before 0.20 they went wrong above a million.

`sort(xs)`, `sort_by(xs, f)`, `map(xs, f)`, `filter(xs, f)`, `reverse(xs)` and `slice` make new lists and leave `xs` alone.

- `sort` takes all numbers or all strings, smallest first. Strings go by character code, so `"B"` comes before `"a"`.
- `sort_by` sorts by what `f(x)` cashes out, which has to be a number or string. Equal ones keep their order.
- `copy(x)` copies everything inside too. `slice(xs, 0, len(xs))` copies only the list itself.
- `find` gives the position in a string or list, or `rekt`.
- `min` and `max` take two numbers or a list of them, packed or not. An empty list is an error. `sum(xs)` adds up a list, and `sum([])` is `0`.
- `all(xs)` is bullish if everything in the list is, and `any(xs)` if something is. So `all([])` is bullish and `any([])` is bearish.
- `sum`, `all` and `any` are new in 0.18. In a file that makes its own, or forks one, only that one exists.

## Errors

- `bad tokenomics: ...` the code doesn't parse. Nothing runs.
- `rugged: ...` something went wrong while running.
- `rugged: 'scor' was never real, did you mean 'score'?` a name nobody made. Nothing runs, wherever in the program it is. The same goes for `rotate` on one, and for `shapes.aera` when shapes didn't launch it.
- `dyor failed: ...` a check failed.
- `overleveraged: ...` too much recursion.
- `out of liquidity` the step limit ran out. `cooked` can't catch it.

Two kinds of missing name only give a warning, and are an error once that line runs: one inside `degen`, because `cooked` can catch it, and one that only games, web pages or tests have, like `key`, because a file can be shared with one of those.

A program always ends in one of these or finishes. It never crashes the host.

With the message, the host gets the path: each call that led there, innermost first.

```
rugged: divided by zero (line 2 of lib, from your line 2)
  in boom, called on line 2
  in go, called on line 3
```

## The same everywhere

The same code with the same seed and inputs gives exactly the same results on every device. `sin`, `cos`, `exp`, `log`, `atan2` and random numbers are worked out by jbbj itself, because browsers don't agree on them. Three things don't count: what a graphics card draws, `cycles()`, and exactly where the step and recursion limits hit, which differ between the interpreter and the compiler. Keep them out of scores and rules.

JBBJodot runs games in ticks of 1/60 of a second, so a recording is just the code, the seed, the inputs and what `load` gave. A game can keep its drawing in `draw_frame`, which runs once per screen refresh. That differs between devices, so `draw_frame` has random numbers of its own, and anything that's part of the rules (`pressed`, `after`, `save`, sounds) is an error there. It shouldn't change the game's own variables either: nothing stops it, and a replay would come out different.

## Differences between versions

- The Motoko version has everything here, and passes the same tests. It has no compiler, so it counts steps and depth a little differently. A shader works there as a normal function, since there's no graphics card.
- The compiler counts steps in rough blocks, so `cycles()` differs from the interpreter.
- The compiler charges some loops for all their steps before they start: counting loops with nothing in them that prints, leaves early or calls your functions. If that's more than the limit, the loop doesn't start.
- The compiler allows about 2,000 nested calls and the interpreter about 500.

# Tests

To test `bank.jbbj`, make `bank_test.jbbj` next to it, and run `yap test` in that folder. It runs every file that ends in `_test.jbbj`. To run one: `yap test bank_test.jbbj`. From this repo, `node js/cli.js test` does the same.

Say this is `bank.jbbj`:

```
launch mint Account(name, money = 0)

launch jb take(a, n)
  dyor n <= a.money, "not that rich"
  rotate a.money -= n
bj
```

Then this is a test:

```
fork "bank"

allin bob = Account("Bob", 100)
take(bob, 40)
check("takes money out", bob.money, 50)
breaks("not more than there is", jb () take(bob, 999) bj, "not that rich")
```

That first check is wrong, so you get:

```
bank_test.jbbj
  FAIL  takes money out (line 5)
    got   60
    want  50
1 passed, 1 failed
```

`yap test` ends with code 1 when anything failed, so other tools can tell.

| | |
|---|---|
| `check("adds", 1 + 1, 2)` | Is it that? Lists, bags and minted things are the same if everything in them is |
| `check("is open", door.open)` | Is it bullish? |
| `near("half", x, 0.5)` | For decimals. It may be 0.001 off, or say how much: `near("half", x, 0.5, 0.1)` |
| `breaks("no money", jb () take(bob, 999) bj, "not that rich")` | Does it go wrong, with those words in the error? |
| `test("a name", jb () ... bj)` | Puts checks together. An error inside fails that test, and the rest goes on. Outside one, an error stops the file |

A test sees what a file launches, like any program that forks it.

## Games

`play("box")` starts `box.jbbj`, and the test plays it. No screen or waiting: a minute of play takes a moment. This one is for the [3D example](../jodot/three):

```
allin g = play("box")

g.run(30, "right")
near("half a second to the right", g.see("box").x, 2.5)

g.tap("action")
g.run(5)
check("jumps", g.see("box").y > 0.3)
```

| | |
|---|---|
| `g.run(60, "right")` | Plays 60 ticks, one second, holding right. Several: `"right action"`. None: `g.run(60)` |
| `g.tap("action")` | One tick with it pressed. It's action if you don't say |
| `g.point(160, 120)` | The pointer is down there from now on. `g.point(160, 120, bearish)` lets go. `g.tap()` is what a tap also does |
| `g.see("box")` | What a top level name in the game holds, launched or not. Minted things come as bags, so `g.see("box").x` works. It's a copy |
| `g.saved("best")` | What the game saved |
| `g.storage(bearish)` | From now on the game can't save, as in some browsers. `bullish` puts it back |
| `g.sound()` | How loud it is: `{"volume": 1.0, "muted": bearish}`. `g.sound(0.5, bullish)` is the player changing it |
| `play("box", 7, {"best": 10})` | Another seed for the random numbers, and what it finds when it loads. The seed is 1 if you don't say, so a test always goes the same way |

If the game breaks, so does the test, with the tick and the game's own line.

**In this repo:** [`box_test.jbbj`](../jodot/three/box_test.jbbj) tests the 3D example, [`trucks_test.jbbj`](../jodot/keep/trucks_test.jbbj) a game with saves, and [`numbers_test.jbbj`](../bytes/numbers_test.jbbj) the small file format. What tests can use is itself a JBBJabber program, [`tests.jbbj`](tests.jbbj).

**Not yet:** tests for web pages.

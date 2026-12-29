# Scoreboard

Eight small programs, each written in jbbj, JavaScript, Python and C. They do the same steps and have to get the same answer.

```
npm run bench                  # all of it, about three minutes
npm run bench -- text rules    # just some rows
npm run bench -- --save        # also writes RESULTS.md
```

The latest saved run is in [RESULTS.md](RESULTS.md). [Run it on your phone](https://codecustard.github.io/jbbjabber/bench/), against JavaScript only.

| Row | What it does |
|---|---|
| loops | Longest Collatz chain below 30,000 |
| calls | fib(28), over a million function calls |
| lists | 20,000 sales: add up per shop, filter, change, sort |
| text | Writes 4,000 words, splits, counts and reverses them |
| matrices | Two 160 by 160 matrices, the textbook way |
| training | 10 steps of a 196-40-10 net on 32 examples |
| rules | 10 seconds of a shooter with 60 monsters, nothing drawn |
| drawing | One busy 320 by 240 picture |

## How it's timed

- Each program warms up for 0.6 seconds, then runs in batches of at least 20 ms. The middle batch counts.
- Every number comes from a process of its own. The whole list runs three times and the best time counts.
- Starting up and compiling aren't included.

## What to keep in mind

- **"No hints"** is the same jbbj program with its type hints taken out.
- **training** uses JBBJTorch, which handles four rows at a time. The other languages use plain loops, so jbbj has a head start there.
- **drawing** uses JBBJodot's own renderer. The others have the same shapes written out.
- **Python** is plain Python. With NumPy, matrices and training would be far quicker.
- **C** has no checks at all: no list bounds, no step limit. jbbj keeps all of its checks.
- Small programs only show so much. Your own program may land somewhere else.

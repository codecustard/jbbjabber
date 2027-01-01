<img src="site/logo.svg" alt="The JBBJabber logo: a speech bubble with a serious face" width="96">

# JBBJabber

**Finally, jibber-jabber that compiles.**

[![To the moon, a platformer written in JBBJabber](site/card.png)](https://codecustard.github.io/jbbjabber/)

**[Play it in your browser](https://codecustard.github.io/jbbjabber/jodot/#moon)** · [Make a web page](https://codecustard.github.io/jbbjabber/pages/#counter) · [Learn it from zero](https://codecustard.github.io/jbbjabber/learn/) · [The rules, on one page](SPEC.md) · [What to build next](STACK.md)

```
airdrop day in 3 jb
  shill $"day {day + 1}: we are so early"
bj

degen jb
  shill 100 / 0
bj cooked why jb
  shill $"ngmi. {why}"
bj
```

```
day 1: we are so early
day 2: we are so early
day 3: we are so early
ngmi. rugged: divided by zero (line 6)
```

JBBJabber (say "jibber-jabber", write `jbbj`) is a small programming language where `jb` opens a block and `bj` closes it. The keywords are a joke. The language is real: functions, closures, lists, maps, error handling, modules, a compiler, a game engine, a machine learning library and a beginner course.

## Try it

You need Node 18 or newer. There is nothing to install.

```
node js/cli.js run examples/portfolio.jbbj
npm test
npm run fuzz
npm run build
```

`build` puts the website in `dist/`. Serve that folder with any static server, such as `npx serve dist`.

## What's here

| Folder | What it is |
|---|---|
| `SPEC.md` | The rules, on one page |
| `STACK.md` | [Every piece of a full stack](STACK.md): what works, what can start now, and how to pick one |
| `tests/cases.json` | The language tests as plain data, shared by every version |
| `js/` | Interpreter, compiler to JavaScript and WebAssembly, and the `jbbj` command |
| `motoko/` | The same language for the Internet Computer |
| `jodot/` | [JBBJodot](jodot/README.md), a 2D game engine and editor. The engine, renderer and font are jbbj. Games can be changed while they play |
| `torch/` | [JBBJTorch](torch/README.md), neural nets that learn in the browser |
| `clay/` | [JBBJclay](clay/README.md): build 3D models and save them for Godot |
| `self/` | [JBBJabber written in JBBJabber](self/README.md), one part at a time, so it can run without Node |
| `yap/` | [Yap](yap/README.md): one download that runs JBBJabber, with nothing else to install. It runs [your tests](yap/TESTS.md) too |
| `bytes/` | [Bits and bytes](bytes/README.md): SHA-256, hex and packed numbers, in JBBJabber |
| `hodl/` | [hodl](hodl/README.md): keeps every version of a folder, so you can go back. Comes with yap |
| `rejabber/` | [ReJabber](rejabber/README.md): web pages from your own components, with state, and only what changed is updated. Or pages that are only HTML and CSS, like [its guide](https://codecustard.github.io/jbbjabber/rejabber/) |
| `bench/` | [The scoreboard](bench/README.md): how fast it is next to JavaScript, Python and C |
| `pages/` | The page editor: write a web page in the browser and watch it change |
| `site/` | The front page |
| `learn/` | A beginner course. 9 of 10 lessons so far |
| `examples/` | Small programs |

## The Motoko version

The whole language in a canister, on the Internet Computer. It passes the same tests as the JavaScript version, and gives the same answers and errors. It's an interpreter, so it's for small programs: up to a million steps a call. `runAll` also takes modules.

```
npm run test:motoko
cd motoko
icp network start -d && icp deploy
./run.sh ../examples/moon.jbbj
```

This needs [mops](https://mops.one/docs/install), [icp-cli](https://cli.internetcomputer.org) and `ic-wasm`.

## Status

Version 0.12. Things will still change before version 1. After that, programs that work keep working.

**Changed in 0.10:** `7 / 2` is now `3.5`, and `6 / 2` is `3.0`. It used to drop what was left over, which `//` does now: `7 // 2` is `3`. If you have an older program, change `/` to `//` wherever it needs a whole number, such as a place in a list or a count.

MIT licensed.

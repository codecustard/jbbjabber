# JBBJTorch

Neural nets that learn, in your browser, written in jbbj. [Watch one learn to read numbers](https://codecustard.github.io/jbbjabber/jodot/#digits), then draw one yourself.

```
fork "jbbjtorch" as torch

allin questions = [[0, 0], [0, 1], [1, 0], [1, 1]]
allin answers = wholes([0, 1, 1, 0])

allin ai = torch.network([2, 8, 2])
torch.train(ai, questions, answers, 300, 0.03)
shill torch.guess(ai, [0, 1])
```

Try it: `node js/cli.js run torch/xor.jbbj`. In JBBJodot, `fork "jbbjtorch" as torch` works in any game.

## The short way

| | |
|---|---|
| `network([196, 40, 10])` | A net: 196 numbers in, 40 in the middle, 10 out. Add `"tanh"` or `"sigmoid"` to change how it bends, and `"sgd"` after that for plainer learning |
| `train(ai, inputs, answers, rounds, speed, batch)` | Learns, and cashes out how wrong it was. The last three can be left out: 1, 0.01, 32 |
| `guess(ai, input)` | Which answer it picks |
| `chances(ai, input)` | How sure it is of each. They add up to 1 |
| `ask(ai, input)` | The numbers it says, for nets that answer with numbers |
| `score(ai, inputs, answers)` | How often it's right, from 0.0 to 1.0 |
| `pack(ai)`, `unpack(text)` | A net as text, to keep it. Rounded to five places |

Inputs are a list of rows, or one long `decimals`. Answers are `wholes` when it picks one of several, and anything else when it should say numbers.

In a game, train a little every frame. One frame has a step limit.

## The long way

Build it from tensors, and `backward` works out how every number should change.

```
allin w = torch.param(3, 1)
allin improve = torch.adam([w])
airdrop i in 100 jb
  allin off = torch.loss(torch.matmul(x, w), y)
  torch.backward(off)
  improve(0.05)
bj
```

`tensor` `param` `linear` `matmul` `add` `minus` `times` `relu` `tanh` `sigmoid` `sum` `mean` `loss` `backward` `quietly` `sgd` `adam`. In a tensor, `v` is the numbers and `g` is how much each one matters. Use `quietly(f)` when you're not going to call `backward`.

## Is it right?

`tests/torch.js` compares every building block, and 20 steps of training, with PyTorch 2.16. They agree to 12 decimal places.

## Is it fast?

One training step in microseconds, on one processor thread. Lower is better. `node torch/bench.js` and `python3 torch/bench.py` measure it.

| Net | Examples at a time | JBBJTorch, in Chrome | PyTorch 2.16 |
|---|---|---|---|
| 196-40-10, the digit reader | 1 | **28** | 162 |
| 196-40-10 | 32 | 251 | **202** |
| 784-128-10 | 32 | 1,928 | **368** |
| 784-1024-10 | 128 | 67,467 | **3,723** |

Same Linux machine for both. JBBJTorch always uses 64 bit numbers. PyTorch is at its usual 32 bit, and at 64 it was 164, 218, 555 and 7,217.

Small nets are where it does well, because PyTorch spends most of a small step on bookkeeping. For big nets, use PyTorch.

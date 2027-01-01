# Bits and bytes

A byte is a number from 0 to 255. Files, pictures and everything sent over the internet are made of them. JBBJabber keeps them in a `bytes` list, one real byte each.

```
fork "sha256"
fork "numbers"

allin gm = bytes("gm")
shill gm
shill sha256_hex(gm)

nfa The lowest bit of a number says if it's odd.
airdrop n in [6, 7] jb
  ape n & 1 == 1 jb shill $"{n} is odd" bj
bj

allin small = pack_numbers([100, 101, 103, 99])
shill $"{len(small)} bytes: {small}"
shill unpack_numbers(small)
```

```
[103, 109]
a474219e5e9503c84d59500bb1bda3d9ade81e52d9fa1c234278770892a6dd74
7 is odd
11 bytes: [110, 117, 109, 115, 1, 4, 200, 1, 2, 4, 7]
[100, 101, 103, 99]
```

## In the language

| | |
|---|---|
| `bytes(100)` | 100 zeros |
| `bytes([1, 2, 255])` | from a list, or from `wholes` |
| `bytes("gm")` | text, as UTF-8 |
| `a & b` | and: the bits both have |
| `a \| b` | or: the bits either has |
| `a ^ b` | the bits only one of them has |
| `~a` | every bit turned around. The same as `-a - 1` |
| `a << 3` | moved 3 up. The same as `a * 8` |
| `a >> 3` | moved 3 down. The same as `a // 8`, but rounded down |

[The rules](../SPEC.md) have the rest. Whole numbers only, of any size up to 2^256.

## The files here

| | |
|---|---|
| `bytes.jbbj` | `hex`, `from_hex`, `text`, and a `Reader` that goes through bytes from the front: `next`, `take`, `next_number`, `next_signed` |
| `sha256.jbbj` | `sha256(data)` and `sha256_hex(data)`: 32 bytes that stand for any others |
| `numbers.jbbj` | `pack_numbers(list)` and `unpack_numbers(data)` |
| `block.jbbj` | Takes a Bitcoin block's header apart and checks its work |
| `check-block.jbbj` | A program that does that and says it in words |

SHA-256 takes about 0.08 s for a megabyte in the fast lane, and about 1 s without it. It's for checking that something is what it should be. Don't use it to keep passwords: that needs a slow one.

## Checking a real Bitcoin block

```
node js/cli.js run bytes/check-block.jbbj
```

```
Version       1
Block before  none, this is the first one
Contents      4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b
Time          January 3, 2009, 18:15 UTC
Nonce         2083236893

Hash          000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f
Has to be     00000000ffff0000000000000000000000000000000000000000000000000000 or less

It is, so the work is real. Finding it takes about 4,295,032,833 tries.
```

That's the first block ever. For another, paste its header after the command: 160 letters and numbers. Most block explorers have it, such as `https://blockstream.info/api/block/`, then the block's hash, then `/header`.

Contents is the hash of every transaction in the block. The nonce is the number that was changed over and over until the hash came out low enough. Change any part of the header and the hash is a different one, and no longer low enough.

**What it doesn't tell you:** if the block is part of the chain. That takes every header before it. It only reads and checks, so don't rely on it for anything that matters.

## A packed file of numbers

The letters `nums`, a 1 for the version, how many numbers there are, then the numbers. Each is the difference from the one before, so numbers that are close together take one byte.

A count is 7 bits in each byte, smallest first, and the top bit says there's more. A difference can go below zero, so 0, -1, 1, -2, 2 are written as 0, 1, 2, 3, 4. Nothing in a file is trusted: one that stops early, lies about its length or has something on the end is an error.

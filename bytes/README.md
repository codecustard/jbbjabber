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

SHA-256 takes about 0.08 s for a megabyte in the fast lane, and about 1 s without it. It's for checking that something is what it should be. Don't use it to keep passwords: that needs a slow one.

## A packed file of numbers

The letters `nums`, a 1 for the version, how many numbers there are, then the numbers. Each is the difference from the one before, so numbers that are close together take one byte.

A count is 7 bits in each byte, smallest first, and the top bit says there's more. A difference can go below zero, so 0, -1, 1, -2, 2 are written as 0, 1, 2, 3, 4. Nothing in a file is trusted: one that stops early, lies about its length or has something on the end is an error.

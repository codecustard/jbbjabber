# Scoreboard

Version 0.9.4, 2026-12-29. Milliseconds, lower is better. Written by `npm run bench -- --save`.

|  | jbbj | no hints | JavaScript | Python | C | against JavaScript | against C |
| --- | --: | --: | --: | --: | --: | --: | --: |
| loops | 10.3 | 24.3 | 8.81 | 182 | 3.59 | 1.2x | 2.9x |
| calls | 4.41 | 11.6 | 2.88 | 31.8 | 0.78 | 1.5x | 5.7x |
| lists | 9.70 | - | 5.06 | 8.40 | 1.75 | 1.9x | 5.5x |
| text | 5.11 | - | 1.30 | 4.48 | 0.31 | 3.9x | 17x |
| matrices | 4.56 | 267 | 6.51 | 274 | 2.23 | 0.7x | 2.0x |
| training | 2.27 | - | 6.52 | 249 | 1.30 | 0.3x | 1.8x |
| rules | 30.5 | 33.3 | 1.11 | 31.5 | 0.35 | 27x | 86x |
| drawing | 7.23 | - | 0.34 | 12.8 | 0.13 | 21x | 54x |

Furthest behind JavaScript: rules 27x, drawing 21x, text 3.9x.

- Intel(R) Xeon(R) Processor @ 2.10GHz, linux x64
- Node 22.24.0
- Python 3.13.18
- Ubuntu clang version 18.1.3 (1ubuntu1), -O2

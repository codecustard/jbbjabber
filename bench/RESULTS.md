# Scoreboard

Version 0.9.6, 2026-12-29. Milliseconds, lower is better. Written by `npm run bench -- --save`.

|  | jbbj | no hints | JavaScript | Python | C | against JavaScript | against C |
| --- | --: | --: | --: | --: | --: | --: | --: |
| loops | 10.8 | 10.4 | 8.86 | 183 | 3.65 | 1.2x | 2.9x |
| calls | 4.71 | 4.57 | 2.95 | 33.2 | 0.78 | 1.6x | 6.0x |
| lists | 10.3 | - | 5.00 | 8.46 | 1.83 | 2.1x | 5.6x |
| text | 3.76 | - | 1.33 | 4.62 | 0.31 | 2.8x | 12x |
| matrices | 4.19 | 4.29 | 6.53 | 278 | 2.13 | 0.6x | 2.0x |
| training | 2.17 | - | 6.62 | 250 | 1.30 | 0.3x | 1.7x |
| rules | 10.4 | 22.6 | 1.14 | 32.4 | 0.37 | 9.1x | 28x |
| drawing | 0.43 | - | 0.35 | 13.2 | 0.13 | 1.2x | 3.2x |

Furthest behind JavaScript: rules 9.1x, text 2.8x, lists 2.1x.

- Intel(R) Xeon(R) Processor @ 2.10GHz, linux x64
- Node 22.24.0
- Python 3.13.18
- Ubuntu clang version 18.1.3 (1ubuntu1), -O2

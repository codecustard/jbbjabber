# Scoreboard

Version 0.9.5, 2026-12-29. Milliseconds, lower is better. Written by `npm run bench -- --save`.

|  | jbbj | no hints | JavaScript | Python | C | against JavaScript | against C |
| --- | --: | --: | --: | --: | --: | --: | --: |
| loops | 10.5 | 24.5 | 8.94 | 179 | 3.53 | 1.2x | 3.0x |
| calls | 4.35 | 10.3 | 2.83 | 31.7 | 0.77 | 1.5x | 5.6x |
| lists | 9.90 | - | 4.92 | 8.25 | 1.77 | 2.0x | 5.6x |
| text | 3.99 | - | 1.37 | 4.49 | 0.30 | 2.9x | 13x |
| matrices | 4.05 | 262 | 6.44 | 272 | 2.13 | 0.6x | 1.9x |
| training | 2.18 | - | 6.62 | 247 | 1.29 | 0.3x | 1.7x |
| rules | 9.75 | 32.6 | 1.12 | 31.9 | 0.36 | 8.7x | 27x |
| drawing | 0.95 | - | 0.35 | 12.6 | 0.14 | 2.7x | 7.0x |

Furthest behind JavaScript: rules 8.7x, text 2.9x, drawing 2.7x.

- Intel(R) Xeon(R) Processor @ 2.10GHz, linux x64
- Node 22.24.0
- Python 3.13.18
- Ubuntu clang version 18.1.3 (1ubuntu1), -O2

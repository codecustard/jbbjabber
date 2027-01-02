# The stack

Everything it takes to learn, build, ship and run software, and where each piece stands in JBBJabber. Pick something and build it.

Checked against version 0.20, January 1, 2027.

## How to pick one

1. **Take something marked Ready.** Nothing else has to exist first.
2. **Check nobody has it.** Look at the open issues and branches, then open an issue called `Stack: <name>`.
3. **Build the "first version" and stop there.** Small and finished beats big and half done.
4. **It's done when:**
   - it's written in JBBJabber. If a part has to be another language, keep it small, count its lines and say why
   - it has tests that fail when the thing is broken, and `npm test` passes
   - it has a one-page guide with an example that's tested
   - something real uses it: a page, a game, a lesson or another piece
   - nobody else's code is copied in. Reading how others did it is fine, and so is following a public standard
5. **Report what the language was missing.** That's as useful as the piece.
6. Update this page in the same change.

**Good first ones:** D1 JSON, D9 Markdown, W5 routing, G4 pathfinding.
**Unblocks the most:** L3 the compiler, D1 JSON, D12 unpacking zip.

**State:** **Have** works today · **Part** some of it works, and the rest can start now · **Ready** can start now · **Waits** needs the piece named
**Size:** S up to 200 lines · M up to 600 · L up to 2,000 · XL more, split it first

## L. The language

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| L1 | Interpreter and compiler | V8 | Have | | In JavaScript, `js/` |
| L2 | Reader written in JBBJabber | Babel's parser | Have | | `self/read.jbbj`. It drops notes and spacing, so T2 and T4 need it to keep them |
| L3 | Compiler written in JBBJabber | Self-hosting | Ready | L | See [`self/README.md`](self/README.md) |
| L4 | Bits and bytes: and, or, xor, shifts, a packed list of bytes | Typed arrays | Have | | In the language. [Guide](bytes/README.md) |
| L5 | Our own engine, no Node or JavaScript | V8, CPython | Waits: L3 | XL | See [`self/README.md`](self/README.md) |
| L6 | Type checking before running | TypeScript | Part: hints, names that don't exist, and the compiler works out types to be fast | L | Warn about wrong types without running |
| L7 | Waiting without stopping everything | async, promises | Waits: a decision on the design | L | One page on how it should look, before any code |
| L8 | Calling a function with a list of arguments | spread | Ready | S | ReJabber stops at 6 arguments without it |
| L9 | A choice that gives a value | ternary | Ready | S | |
| L10 | Numbers like `1,000`, padding, trimming | printf | Ready | S | |
| L11 | Exact decimals | BigDecimal | Ready | M | Money that adds up |
| L12 | Machine code | LLVM | Waits: L5 | XL | |
| L13 | Compile to other languages | Haxe | Part: JavaScript and WebAssembly | L | C, for functions that only use numbers |
| L14 | Motoko version | | Have | | `motoko/`. The whole language, 0.20. A change to the rules has to go in both |
| L15 | Small gaps: a position while looping over a list, joining two lists, `\r` in a text | | Ready | S | Found while building hodl |

## T. The developer's desk

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| T1 | Tests | Jest | Have | | `yap test`, for programs and games. See [`yap/TESTS.md`](yap/TESTS.md) |
| T2 | Formatter | Prettier | Ready | M | One style, no settings. Uses L2 |
| T3 | Nagging | ESLint | Ready | M | Unused names, code that never runs. Uses L2 |
| T4 | Docs from code | JSDoc | Ready | M | Reads the notes above each `launch`, makes a still page |
| T5 | Debugger | Chrome DevTools | Ready | L | Stop on a line, look at the values |
| T6 | Profiler | flame graphs | Ready | M | Which function used the most steps |
| T7 | Editor help: colors, errors, suggestions | Language server | Ready | L | Colors for VS Code first |
| T8 | Page editor in the browser | CodePen | Have | | `/pages/` |
| T9 | Try it line by line | REPL | Ready | S | In the browser |
| T10 | Version history | Git | Part: [hodl](hodl/README.md) | L | Saves, goes back, shows changes. Next: working on two things at once, then sharing and bringing in Git |
| T11 | Compare two texts | diff | Have | | `hodl/compare.jbbj` |
| T12 | Packages | npm | Waits: R2, R3 | L | Names, versions and a hash for each. No code runs on install |
| T13 | Version numbers | semver | Ready | S | |
| T14 | Bundler | Vite | Part: one file | M | Drop code nothing uses |
| T15 | Commands and options | yargs | Ready | S | |
| T16 | Colors and boxes in a terminal | chalk, Ink | Ready | S | A ReJabber bridge that draws text |
| T17 | Starting templates | create-react-app | Part: `yap new` | S | Game, lesson, library |
| T18 | Speed scoreboard | Benchmarks game | Have | | `bench/` |
| T19 | Random testing | fast-check | Ready | M | Makes inputs, shrinks the one that failed |

## R. Running outside the browser

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| R1 | One download that runs programs | Node, Deno | Part: [yap](yap/README.md) for Mac, Windows and Linux, with Node inside | XL | The rest is L3 and L5 |
| R2 | Files | fs | Waits: L5 | M | Read and write in one folder, behind `trust` |
| R3 | Internet | fetch | Waits: L5, L7 | M | Named sites only, behind `trust` |
| R4 | Server | http, Express | Waits: L5, L7 | L | |
| R5 | Clock and timers | Date, setTimeout | Part: the date, on pages | M | Timers for pages: ReJabber only hears clicks and typing |
| R6 | Running other programs | child_process | Waits: L5 | M | |
| R7 | Many things at once | Workers | Waits: L7 | L | |
| R8 | Raw connections, not only web pages | TCP | Waits: R3 | M | |
| R9 | Writing to disk so a crash loses nothing | fsync, a journal | Waits: R2 | S | hodl does this in JavaScript now |

## D. Data and text

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| D1 | JSON | JSON.parse | Ready | S | Read and write, with the line of a mistake |
| D2 | CSV | Papa Parse | Ready | S | |
| D3 | Settings files | YAML, TOML | Ready | M | A small, strict TOML |
| D4 | Finding patterns | Regex | Ready | M | One that can't be made to hang. `hodl/skip.jbbj` does `*` and `?` |
| D5 | Reading any small language | ANTLR | Ready | M | |
| D6 | Dates and time zones | date-fns | Part: `rejabber/dates.jbbj` | M | |
| D7 | Checking data's shape | Zod | Ready | S | |
| D8 | HTML reader | Cheerio | Ready | M | |
| D9 | Markdown to ReJabber | marked | Ready | M | The docs site needs it |
| D10 | Coloring code | Prism | Ready | S | |
| D11 | Hashes | SHA-256 | Have | | `bytes/sha256.jbbj`. hodl still uses JavaScript's. Not for passwords |
| D12 | Shrinking data | gzip, zstd | Ready | M | Unpacking first. hodl needs zstd to drop JavaScript |
| D13 | Base64, hex, web addresses | | Part: hex, in `bytes/bytes.jbbj` | S | |
| D14 | Other alphabets and emoji | ICU | Part | L | |
| D15 | Translations | i18next | Ready | S | |
| D16 | Pictures: read and write PNG | sharp | Waits: D12 | M | |
| D17 | PDF writer | pdfkit | Ready | M | Text and lines |
| D18 | QR codes | qrcode | Ready | M | |
| D19 | Queues, heaps, trees, graphs | collections | Ready | M | |

## W. What people see

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| W1 | Interface framework | React | Have | | [ReJabber](rejabber/README.md) |
| W2 | Ready-made pieces | shadcn | Part: `rejabber/pieces.jbbj` | M | Menu, tabs, dialog, table |
| W3 | Looks | Tailwind | Part | M | Dark mode and themes |
| W4 | Pages with no script | Static HTML | Have | | `yap page --still` |
| W5 | Several pages in one app | React Router | Ready | M | With `#` addresses. ReJabber has to learn to hear the address change |
| W6 | State shared across a page | Redux | Ready | S | |
| W7 | Whole websites | Next.js, Astro | Ready | L | Many still pages from one program |
| W8 | Still pages that wake up | Hydration | Ready | L | |
| W9 | Forms | React Hook Form | Ready | S | |
| W10 | Charts | D3, Chart.js | Ready | M | Bars and lines. ReJabber may need a drawing piece |
| W11 | Movement | Framer Motion | Waits: R5 timers | M | |
| W12 | Pictures, sound and video on a page | | Ready | M | ReJabber can't show a picture yet |
| W13 | Text editor | CodeMirror | Ready | L | Then the page editor can be all ours |
| W14 | Rich text | ProseMirror | Waits: W13 | L | |
| W15 | Checks for screen readers and keyboards | axe | Ready | M | |
| W16 | Icons | Lucide | Waits: W12 | S | Drawn by code |
| W17 | Desktop windows | Electron | Waits: L5 | XL | |
| W18 | Phone apps | React Native | Waits: a new bridge | XL | |
| W19 | Slides | reveal.js | Ready | S | |
| W20 | Spreadsheet | Excel | Ready | L | Formulas first |

## S. Behind it

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| S1 | Database | SQLite | Ready in memory, saving waits for R2 and R9 | L | Tables, an index, and never half a save |
| S2 | Asking questions of data | SQL | Waits: S1 | L | |
| S3 | Database changes over time | Prisma Migrate | Waits: S1, R2 | M | |
| S4 | Key and value store | Redis | Waits: R4 | M | |
| S5 | Accounts and sign-in | Auth0 | Waits: R4, S1 | L | Nothing real until someone who knows security has checked it |
| S6 | Who may do what | Casbin | Ready | S | |
| S7 | Live updates | Socket.io | Waits: R4 | M | |
| S8 | Jobs that run later | Cron, BullMQ | Waits: R4 | M | |
| S9 | Search | Elasticsearch | Ready | M | An index of our docs, in the browser |
| S10 | Email | Nodemailer | Waits: R3 | M | |
| S11 | API with its own guide | OpenAPI | Waits: R4 | M | |
| S12 | Limits on how often | Rate limiter | Ready | S | |
| S13 | Editing together | Yjs, CRDT | Ready | L | Two copies that always end up the same |
| S14 | Encryption | libsodium | Ready | L | Use the browser's or system's own. Don't write our own for real use |

## O. Getting it out and keeping it up

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| O1 | Hosting, one command | Vercel | Waits: R3 | L | Puts a folder on GitHub Pages |
| O2 | Checks on every change | GitHub Actions | Waits: R6 | M | |
| O3 | Logs | Winston | Ready | S | |
| O4 | Catching errors from users | Sentry | Waits: R4 | M | |
| O5a | Reading visitor numbers | PostHog | Ready | M | A list of events goes in, a still page comes out: visitors a day, top pages, and how many got from step 1 to step 3, drawn as bars. The events are in the program or pasted on the page. Tested on made-up ones with known answers. Brings the first bars of W10 |
| O5b | Collecting them | PostHog, Plausible | Waits: R4, S1 | L | A small script on a page and a server that counts. No cookies, names or addresses |
| O6 | Is it up? | Uptime Kuma | Waits: R3 | S | |
| O7 | Sealed boxes | Docker | Part: programs are sealed | XL | |
| O8 | Setup written as code | Terraform | Waits: R3 | L | |
| O9 | Front door for servers | Nginx | Waits: R4 | L | |
| O10 | Turning features on and off | LaunchDarkly | Ready | S | |

Not planned for now: replays of what people did, experiments, and surveys. Turning features on and off is O10, and errors are O4.

## G. Games, graphics and sound

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| G1 | 2D game engine and editor | Godot | Have | | JBBJodot, `jodot/` |
| G2 | 3D models from code | Blender | Have | | [JBBJclay](clay/README.md). No textures, and it can't cut shapes |
| G3 | Shaders | GLSL | Have | | In the language |
| G4 | Finding a path | A* | Ready | S | |
| G5 | Physics | Box2D | Part: boxes | L | Circles and slopes |
| G6 | 3D engine | three.js | Part: `clay/jbbj3d.jbbj` draws models | XL | |
| G7 | Noise and random worlds | FastNoise | Ready | S | |
| G8 | Behavior for characters | Behavior trees | Ready | M | |
| G9 | Music | Strudel | Part: sounds | M | Notes, not recordings |
| G10 | Tile map editor | Tiled | Ready | M | The engine has levels already |
| G11 | Playing together | Colyseus | Waits: R4 | L | Every device already gets the same results, which is the hard part |
| G12 | Drawings that scale | SVG | Ready | M | |
| G13 | Text adventures | Twine | Ready | S | |
| G14 | Changing a game while it plays | Hot reload | Have | | `yap dev game.jbbj`, see [`jodot/README.md`](jodot/README.md) |
| G15 | A game as one file | itch.io builds | Have | | `yap page game.jbbj`. Always 320 by 240 |
| G16 | A page that draws a game its own way | | Have | | `--page mine.html`, with a three.js example in `jodot/three/` |
| G17 | Saves and sound settings | | Have | | Lists and bags, and it says when the browser keeps nothing. See [`jodot/README.md`](jodot/README.md#saves-and-sound) |
| G18 | A finished look for 3D: shadows, lamps, sky, fog, reflections, glow, and levels for slow computers | | Have | | `jodot/three/stage.js`, for three.js on a page of your own. [Guide](jodot/three/README.md) |

## M. Machine learning and AI

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| M1 | Neural nets | PyTorch | Have | | [JBBJTorch](torch/README.md) |
| M2 | Tables of data | pandas | Ready | M | |
| M3 | Classic methods | scikit-learn | Ready | M | Trees, clusters, a straight line |
| M4 | Splitting text for models | tiktoken | Ready | M | |
| M5 | A tiny language model | nanoGPT | Ready | L | Trained in the page |
| M6 | On the graphics card | CUDA, WebGPU | Waits: a design | XL | |
| M7 | Finding similar things | Vector search | Ready | S | |
| M8 | A door for agents | MCP | Waits: R4 | M | |
| M9 | Testing AI answers | Evals | Ready | S | |
| M10 | Coding helper | Copilot | Waits: M5 | XL | |

## C. Blockchain

Nothing here handles real keys or money. Anything that writes to a chain uses a test network. Reading a real one is fine.

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| C1 | Reading a chain | Sui SDK | Waits: R3 | M | Show one object |
| C2 | Chain data format | BCS | Ready | S | |
| C3 | Pages opened from an object | web3:// | Waits: C1 | M | |
| C4 | Provable lists | Merkle tree | Ready | S | |
| C5 | A toy chain | Bitcoin | Ready | M | In one page, for learning |
| C6 | Smart contract language | Move, Solidity | Waits: L3 | XL | |
| C7 | Checking Bitcoin's block headers | Bitcoin Core, a small part | Have | | `bytes/check-block.jbbj`. One header, pasted in: what it says, its hash, and if the work is real |
| C8 | **Goal: a Bitcoin header node** | Bitcoin Core, headers only | Ready for the first part, then waits for R5, R8, R9 | L | A chain of headers, each pointing to the one before, with the difficulty right. Then from real nodes, treating whatever they send as hostile. It stops there: no transactions, wallet, keys or mining, and nobody should rely on it |

## P. The people

| | Piece | Like | State | Size | First version |
|---|---|---|---|---|---|
| P1 | Course | freeCodeCamp | Part: 9 of 10 | | `/learn/` |
| P2 | Docs site | MDN | Part | M | Waits for W7 and D9 to be all ours |
| P3 | Lessons that play themselves | Scrimba | Waits: R5 timers | L | A list of steps, not a video |
| P4 | Job board | | Ready | M | A job is a description and tests |
| P5 | Questions and answers | Stack Overflow | Waits: R4, S1 | L | |
| P6 | Forum, chat | Discourse | Waits: R4, S5 | L | |
| P7 | Blog | Ghost | Waits: W7, D9 | S | |
| P8 | Practice problems | LeetCode | Ready | M | |
| P9 | Style guide | Airbnb's | Ready | S | |
| P10 | Certification | | Ready | S | |

## X. Very big, last

| | Piece | Like | State |
|---|---|---|---|
| X1 | Browser | Chrome | Waits: L5, R3, D8 |
| X2 | Code editor | VS Code | Waits: W13, W17 |
| X3 | Search engine | Google | Waits: S9, R3 |
| X4 | Operating system | Linux | Waits: L12 |

## What not to build for real use

Our own encryption, password storage, payments or medical anything. A toy that says it's a toy is fine.

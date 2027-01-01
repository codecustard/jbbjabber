# yap

One download that runs JBBJabber on your computer. You don't need Node, because Node is inside it. That's for now: we're working on running without it.

**Get it** from the [releases page](https://github.com/codecustard/jbbjabber/releases), and unpack it. On a Mac or Linux, this does both, and leaves `yap` in the folder you're in:

```
curl -L https://github.com/codecustard/jbbjabber/releases/latest/download/yap-mac.tar.gz | tar xz
./yap new todo
```

For Linux it's `yap-linux.tar.gz`, and for Windows `yap-windows.tar.gz`. The Mac one is for Macs with Apple's own chips (M1 and later). Your computer may warn you that it doesn't know who made it, because signing costs money every year. If you'd rather not run it, everything works from this repo too, see below.

Move `yap` to a folder in your `PATH` to type it without the `./`:

```
yap new todo
cd todo
yap dev
```

`yap dev` opens your page in a browser and makes it again each time you save. When there's a mistake, it shows the error and the line, and your last working page stays behind it.

| | |
|---|---|
| `yap new todo` | Starts a web page in a new folder |
| `yap dev` | Shows it, and follows along as you save. `--no-open` doesn't open a browser |
| `yap dev game.jbbj` | The same for a game made with JBBJodot. The game goes on while you change it. [How that works](../jodot/README.md) |
| `yap page game.jbbj` | Turns a game into one HTML file |
| `yap dev game.jbbj --page mine.html` | For a game your own page draws, with three.js for example. `page` takes it too. [How that works](../jodot/README.md#your-own-page) |
| `yap page` | Turns it into one HTML file, `main.html` |
| `yap page --still` | The same with only HTML and CSS, for pages with nothing to press |
| `yap test` | Runs your tests. [How to write them](TESTS.md) |
| `yap run hello.jbbj gm` | Runs a program and shows what it shills. `gm` is its `input()` |

`dev` and `page` use `main.jbbj` in the folder you're in, or the file you name: `yap page todo.jbbj out.html`. `fork "name"` finds `name.jbbj` next to it.

**`hodl`** comes with it: it keeps every version of a folder, so you can go back. [How to use it](../hodl/README.md). It's a door into the same program, so if you move `yap`, move both.

**From this repo,** with Node 22 or later, the same commands work without the download: `node js/cli.js dev todo.jbbj`

**What's in it:** Node, and 45 of our files. The download is about 50 MB, nearly all of it Node. Programs can't read your files or use the internet yet, since there's nothing in the language that does. `hodl` reads and writes the folder you use it in, and nothing else. `yap dev` can only be reached from your own computer, and shows your page in a frame that can't reach anything else.

**Making the download:** `node yap/pack.js out`, with Node 26 or later. It's for the kind of computer you run it on. `node tests/yap.js out/yap` tests it.

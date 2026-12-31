# yap

One download that runs JBBJabber on your computer. You don't need Node, because Node is inside it.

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
| `yap page` | Turns it into one HTML file, `main.html` |
| `yap page --still` | The same with only HTML and CSS, for pages with nothing to press |
| `yap run hello.jbbj gm` | Runs a program and shows what it shills. `gm` is its `input()` |

`dev` and `page` use `main.jbbj` in the folder you're in, or the file you name: `yap page todo.jbbj out.html`. `fork "name"` finds `name.jbbj` next to it.

**From this repo,** with Node 22 or later, the same commands work without the download: `node js/cli.js dev todo.jbbj`

**What's in it:** Node, and 17 of our files. The download is about 50 MB, nearly all of it Node. Programs can't read your files or use the internet yet, since there's nothing in the language that does. `yap dev` can only be reached from your own computer, and shows your page in a frame that can't reach anything else.

**Making the download:** `node yap/pack.js out`, with Node 26 or later. It's for the kind of computer you run it on. `node tests/yap.js out/yap` tests it.

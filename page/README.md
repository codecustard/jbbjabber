# Web pages

Make a web page with a JBBJabber program. You say what the page looks like right now. When something changes, only that part of the page is updated. `careers.jbbj` is a full example.

```
fork "page" trust web, clock

allin next = ""
allin things = []

jb add()
  ape next != "" jb push(things, next) bj
  rotate next = ""
bj

jb looks()
  cashout column([
    title("To do"),
    when(len(things) == 0, text("Nothing yet.", {"color": "soft"})),
    list(map(things, jb (x) cashout row([x, button("Done", jb () rotate things = filter(things, jb (y) cashout y != x bj) bj)]) bj)),
    form([field("What’s next?", next, jb (v) rotate next = v bj), row(button("Add"))], add),
  ], {"pad": 24, "wide": 560, "center": bullish, "gap": 24})
bj

page("To do", looks)
```

Save it as `todo.jbbj`, then make it one HTML file that works on its own:

```
node js/cli.js page todo.jbbj todo.html
```

**How it works**

- Keep what can change in variables. `looks` reads them and cashes out a piece, or a list of pieces.
- It's called again after every press and every letter typed. Don't change a variable inside it, only in what a button, box or form calls.
- `rekt` in a list shows nothing. `when(test, piece)` gives the piece or `rekt`.
- Something typed in a box is only kept if your program keeps it: `jb (v) rotate next = v bj`.
- `fork "page" trust web, clock` lets the library touch the page and read the date. Your other modules can't.

**Pieces**

| | |
|---|---|
| `title(words)`, `heading(words)`, `text(words)` | Words, or a list of words and links |
| `button(words, does)` | Calls `does()`. Without it, the button sends its form |
| `field(label, value, on_type)` | A box to type in. Calls `on_type(v)` after every letter |
| `form(things, on_send)` | Enter in a box sends it, and so does a button without a `does` |
| `link(words, to)` | To `https://...`, `mailto:...`, or `#name` on the same page |
| `list(things)` | One line for each |
| `card(things)` | A box around things |
| `row(things)`, `column(things)` | Side by side, or on top of each other. A row wraps when it runs out of room |
| `when(test, thing)` | Nothing, if `test` is `bearish` or `rekt` |
| `page(name, looks)` | Starts it. `name` goes on the browser's tab |
| `days_since(year, month, day)`, `today()` | By the visitor's own calendar. `today()` is text, like `December 30, 2026` |

**Looks:** every piece except `when` takes a bag at the end: `text("hi", {"size": 24, "color": "red"})`. They look fine without one. Numbers are pixels.

| | |
|---|---|
| `color`, `back`, `edge_color` | `"#ffd60a"`, or `ink` `soft` `line` `paper` `fog` `yellow` `red` `blue` `green` |
| `size`, `weight`, `line`, `spacing`, `font`, `side` | Letters. `font` is `sans`, `serif` or `mono`. `side` is `left`, `center` or `right` |
| `pad`, `gap`, `above` | Space inside, between things, and above. `pad` can be `[up_down, sides]` |
| `wide`, `tall`, `center`, `grow` | The most it may be wide, the least it may be tall (or `"screen"`), in the middle, and how much spare room it takes |
| `way`, `wrap`, `across`, `along` | `row` or `column`, and where things go: `start` `center` `end` `stretch` `between` `baseline` |
| `edge`, `edge_below`, `round`, `lift`, `line_below` | A border, its corners, a shadow from 0 to 3, and an underline |
| `hover`, `phone` | Another bag, for under a mouse and for narrow screens: `{"size": 80, "phone": {"size": 40}}` |

The same bag can hold `name` (for links to `#name`), `limit` (the most letters in a box), `keys` (`"decimal"` for a number keyboard), `off` (a button that can't be pressed), `alert` (read out by screen readers when it appears), and `key`.

**Lists that change order:** give each thing a `key`, like `card(x.name, {"key": x.id})`. Then it stays the same piece when it moves, along with what's typed in it.

**Safe to show what people type.** Text is always shown as text, never read as HTML. Only the elements, settings, looks and addresses on this page work, and anything else is an error. The file it makes also tells the browser to refuse other scripts and all connections, so nothing typed can leave it.

**Can't do yet:** pictures, more than one page, saving, loading from the internet, long text boxes, checkboxes, and animation.

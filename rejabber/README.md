# ReJabber

Make web pages out of your own components, in JBBJabber. A component is a function that says what part of a page looks like. When a value changes, only what's different on the page is updated.

```
fork "rejabber" trust web
fork "pieces"

jb counter()
  allin count = state(0)
  cashout column([
    title(count.now),
    button("Press me", jb () rotate count.now += 1 bj),
  ], {"pad": 40, "across": "center"})
bj

page("Counter", counter)
```

**Try it in the [page editor](https://codecustard.github.io/jbbjabber/pages/#counter).** The page changes as you type, and there's nothing to install. Its Download button gives you the finished page.

Or make it one HTML file from the command line:

```
node js/cli.js page rejabber/counter.jbbj counter.html
```

**A page nobody presses anything on** doesn't need a program in it. This makes one that's only HTML and CSS, from the same code:

```
node js/cli.js page --still rejabber/guide.jbbj guide.html
```

The program runs once, on your computer, and what it drew is written down. It looks the same as the live one. [This guide, shorter, is one of those](https://codecustard.github.io/jbbjabber/rejabber/): 4 KB zipped, where the live version is 62. Buttons, boxes and forms are errors, with their line, and so is asking for today's date. `random` gives the same numbers every time.

**Your own component**

```
fork "rejabber" trust web
fork "pieces"

jb player(name)
  allin points = state(0)
  cashout card([
    heading(name),
    text($"{points.now} points"),
    button("Score", jb () rotate points.now += 1 bj),
  ])
bj

jb game()
  allin names = state(["Ann", "Bo"])
  cashout column([
    map(names.now, jb (n) cashout use(player, [n], n) bj),
    button("Swap", jb () rotate names.now = reverse(names.now) bj),
  ], {"pad": 24})
bj

page("Game", game)
```

- `state(first)` is a value this copy of the component remembers. Read it and change it as `.now`. A list in there can be changed with `push` and so on.
- `use(player, [n], n)` puts a component on the page: the function, its arguments (up to 6), and a key. Each copy has its own state.
- **Give things in a list a key** that belongs to the thing, like a name or an id. Then a copy keeps its state when it moves. Here the points move with the player.
- Call `state` at the top of a component, not inside an `ape` or a loop, because it goes by the order they're called in.
- A component can cash out a piece, a list of pieces, or `rekt` for nothing.
- After every press and every letter typed, the components are asked again. Change values in what a button, box or form calls, not while drawing.
- `still(row, [id, name], id)` is `use` for long lists: it isn't asked again while its arguments are equal. Only for a component that depends on nothing but its arguments and its own state. A list or bag that was changed inside still counts as equal.

`todo.jbbj`, `careers.jbbj` and `board.jbbj` (tickets in three columns) are bigger examples.

**How it works:** `rejabber.jbbj` keeps a description of what's on the page. When something happens it asks the components for a new one, compares the two, and sends the browser a short list of changes. All of that is JBBJabber. `allow.js` checks the list, and `bridge.js` carries it out and reports what was pressed or typed.

**Next to React:** `compare/` has the same counter and the same list of 1,000 lines for both, and builds a page that times them. On a phone, a desktop and our test machine, React is about 3 to 4 times faster on the list, and 6 to 9 times when one line changes its own state. `still` cuts our time for a change to about half. For a page of normal size you won't notice either.

**Pieces**, from `pieces.jbbj`

| | |
|---|---|
| `title(words)`, `heading(words)`, `text(words)` | Words, or a list of words and links |
| `button(words, does)` | Calls `does()`. Without it, the button sends its form |
| `field(label, value, on_type)` | A box to type in. Calls `on_type(v)` after every letter |
| `check(label, on, on_tick)` | A box to tick. Calls `on_tick(bullish)` or `on_tick(bearish)` |
| `form(things, on_send)` | Enter in a box sends it, and so does a button without a `does` |
| `link(words, to)` | To `https://...`, `mailto:...`, or `#name` on the same page |
| `list(things)` | One line for each |
| `card(things)` | A box around things |
| `row(things)`, `column(things)` | Side by side, or on top of each other. A row wraps when it runs out of room |
| `when(test, thing)` | Nothing, if `test` is `bearish` or `rekt` |
| `element(tag, kids, look, set, does, key)` | From `rejabber.jbbj`. What all of these are made with, for making others |

Something typed or ticked is only kept if your program keeps it. `fork "dates" trust clock` has `days_since(year, month, day)` and `today()`, by the visitor's own calendar.

**Looks:** every piece except `when` takes a bag at the end: `text("hi", {"size": 24, "color": "red"})`. They look fine without one. Numbers are pixels.

| | |
|---|---|
| `color`, `back`, `edge_color` | `"#ffd60a"`, or `ink` `soft` `line` `paper` `fog` `yellow` `red` `blue` `green` |
| `size`, `weight`, `line`, `spacing`, `font`, `side` | Letters. `font` is `sans`, `serif` or `mono`. `side` is `left`, `center` or `right` |
| `spaces` | `bullish` keeps spaces and line breaks as they are, for code |
| `pad`, `gap`, `above` | Space inside, between things, and above. `pad` can be `[up_down, sides]` |
| `wide`, `tall`, `center`, `grow` | The most it may be wide, the least it may be tall (or `"screen"`), in the middle, and how much spare room it takes |
| `way`, `wrap`, `across`, `along` | `row` or `column`, and where things go: `start` `center` `end` `stretch` `between` `baseline` |
| `edge`, `edge_below`, `round`, `lift`, `line_below` | A border, its corners, a shadow from 0 to 3, and an underline |
| `hover`, `phone` | Another bag, for under a mouse and for narrow screens: `{"size": 80, "phone": {"size": 40}}` |

The same bag can hold `name` (for links to `#name`), `limit` (the most letters in a box), `keys` (`"decimal"` for a number keyboard), `off` (a button that can't be pressed), `alert` (read out by screen readers when it appears), and `key`.

**Safe to show what people type.** Text is always shown as text, never read as HTML. Only certain elements, settings, looks and addresses work, and anything else is an error. `trust web` is what lets a module touch the page, so your other modules can't. The file it makes also tells the browser to refuse other scripts and all connections, so nothing typed can leave it.

**Somewhere else than a browser**

`rejabber.jbbj` doesn't know what it's drawing on. `bridge.js` is one place, `still.js` is another, and a third would need to:

1. Give the program `web(changes, hear)`, and pass the changes to `check` in `allow.js`. That refuses anything that isn't allowed and gives back plain steps. Do them only after all of them have been checked.
2. Keep the elements by number. 0 is the page itself, and is there from the start. Tell `check` which numbers it has, and what it can't show, if anything.
3. Do six things: `make` an element, `set` its words or settings, give it a `look`, `put` elements inside another in order, `drop` some, and change the page's `title`.
4. When something is pressed, call `hear(number, rekt, rekt)`. When something is typed or ticked, `hear(number, "value", words)` or `hear(number, "ticked", bullish)`. Never while `web` is still running. A place where nothing can be pressed never calls it.
5. Start from the same plain looks as `BASE`, like no space around text.
6. Give it `clock()`, the date as `[year, month, day]`, or refuse.

**Can't do yet:** pictures, more than one page, saving, loading from the internet, long text boxes, and animation.

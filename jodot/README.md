# JBBJodot

A small 2D game engine, written in JBBJabber. [Play with it in your browser](https://codecustard.github.io/jbbjabber/jodot/#moon): that page has the games, the code and everything the engine can do.

## On your computer

With [`yap`](../yap/README.md), or `node js/cli.js` from this repo. Save this as `game.jbbj`:

```
fork "jbbjodot"

allin speed = 150
allin box = sprite(150, 110, 20, 20, "gold")
allin coins = 0

every_frame(jb (dt)
  ape key("left") jb rotate box.x -= speed * dt bj
  ape key("right") jb rotate box.x += speed * dt bj
  ape pressed("action") jb rotate coins += 1 bj

  clear("black")
  draw(box)
  text($"{coins} coins", 160, 40, 16, "white")
bj)
```

Then `yap dev game.jbbj`. Move the box, press space a few times, and change `"gold"` to `"pink"` or `150` to `400` while it's open. The box changes where it stands, and your coins stay.

## Changing a game while it plays

Each time you save, the new code takes over and the game goes on. One rule decides what you get: **whatever has changed since the game began stays, and the rest comes from your new code.** So a new speed, color, level or rule shows at once, and the score, the foes and everyone's place stay.

- **A mistake in the new code** shows at the bottom with its line, and the last version that worked plays on behind it. That goes for code that breaks later on, too.
- **If things don't fit any more,** the game starts over and says why: `Started over: every Foe needs 'hp' now`. Give a new field something to start as, like `mint Foe(x, y, hp = 3)`, and it carries on instead.
- **R** starts over when you want to. Do that after changing how a level begins, if the game has made its own copy of it since.
- **Something you already changed by playing** doesn't take a new start from the code. With 1 life left, changing `allin lives = 3` to `9` does nothing until you start over.

Saves are kept apart from the finished game's.

## Saves and sound

```
allin game = load("game")
ape game == rekt jb rotate game = {"night": 1, "money": 0, "upgrades": []} bj
```

Later, `save("game", game)` keeps it, whole. [`keep/`](keep) has a small game that does this, with tests.

- **`save(name, value)`** keeps numbers, text, bullish or bearish, lists and bags, with anything of those inside. Not something minted: save its parts in a bag. It keeps a copy, so changing the list later doesn't change the save.
- **`load(name)`** gives it back, or `rekt` if there's nothing. `save(name, rekt)` forgets it.
- **Some browsers keep nothing,** in private windows for example. Then `save` gives bearish, and the save only lasts until the page closes. Tell your player.
- **`set_volume(0.5)`** is how loud the whole game is, from 0 to 1. **`mute(bullish)`** turns it off. `volume()` and `muted()` say how it is now. It's the player's choice, so it's remembered for next time. Set it when they press something, not each time the game starts.
- **M** mutes a finished game, if it's on JBBJodot's own screen.

If a finished game breaks, the player gets the error and a way back. When something is saved, that's **Carry on from the last save** or **Start over without saves**, in case the save is what breaks it. The old saves stay until the game saves again. To make this work, load at the start and save at good moments, like the end of a night.

## When a turn goes wrong

`jodot.play` never throws. If a turn breaks, `tick` gives back the error, and the rest of that turn doesn't happen. The pages here stop and show it. A page that runs `jodot.play` with a loop of its own has to do that too, or the game goes on with half its rules missing:

```js
const r = run.tick(input);
if (r.error) { stopped = true; document.body.append(`${r.error}`); return; }
```

With `game` from the next part, this is done for you.

## The game as one file

`yap page game.jbbj` makes `game.html`, with only the game on it: no editor, nothing to install, about 280 KB. It opens straight from a folder, and works with a keyboard, a mouse or a finger. On a phone it shows buttons for the keys your game asks about.

For itch.io, call it `index.html`, which is the name it looks for: `yap page game.jbbj index.html`. Put that in a ZIP, upload it as an HTML game, and set the size to 640 by 480 or any other that's 4 by 3.

If your game is called `main.jbbj`, it takes its name from the folder. Saves go by that name, so keep it the same between versions.

## Your own page

JBBJodot's screen is 320 by 240. If you want a full-size picture, or 3D, let your own page draw it and keep the rules in JBBJabber:

```
yap dev game.jbbj --page mine.html
yap page game.jbbj index.html --page mine.html
```

[`three/`](three) has a small 3D one: a box to drive around and jump with, drawn by three.js. Try `yap dev box.jbbj --page box.html` in that folder. Next to it is [`stage.js`](three/README.md), for 3D with shadows, lamps, wet streets and glow that gets lighter on slow computers.

Your page finds `game` waiting for it:

```
<canvas id="c"></canvas>
<script>
const pen = document.getElementById('c').getContext('2d');
game.keyboard();
game.play(() => {
  pen.clearRect(0, 0, 300, 150);
  pen.fillRect(game.state.box.x, 60, 20, 20);
});
</script>
```

| | |
|---|---|
| `game.play(draw)` | Runs the game, and calls `draw(seconds)` for every picture. Under 15 pictures a second the game goes in slow motion. `game.play(draw, { slowest: 10 })` keeps real time down to 10 |
| `game.state.box` | What `box` holds in `game.jbbj` right now: numbers, text, lists and objects. Any top level name works. It makes a copy each time, so read a big one once a picture. Functions come out as `undefined` |
| `game.keyboard()` | Arrows, WASD and space |
| `game.press("left")`, `game.release("left")` | For your own buttons. There's left, right, up, down and action |
| `game.tap("action")` | Down and up again |
| `game.point(x, y, down)` | What `pointer()` gives the rules, kept to a quarter. Any scale you like |
| `game.on("swap", f)`, `game.on("start", f)` | New code is in and everything stayed, or the game began again. Clear your effects here |
| `game.again()` | Starts over |
| `game.volume = 0.5`, `game.muted = true` | The whole game's sound. You can read them too. Remembered for next time |
| `game.tick()`, `game.going`, `game.px` | For a page with a loop of its own: one turn, a 60th of a second. `tick({ held, fresh, x, y, down })` takes the input straight, one bit a button. `px` is JBBJodot's screen, and it's a new one after a swap, so don't keep it |

Sound and saves work by themselves.

**While you work,** changing the rules puts them in the running game, and changing the page loads only the page again. The game carries on from where it was. If a page breaks while it loads, the last one stays.

**The finished file has everything in it.** Scripts, modules, styles, pictures, sounds and fonts next to your page are put inside, and it can't load anything from elsewhere. If your page does, `yap page` says which file to save. What it can't see is a file name inside your script: use an `<img>` or `<audio>` on the page, and hide it if you need to. three.js comes as one file, `three.module.min.js`. It's MIT, so keep its notice in your page, like [`box.html`](three/box.html) does at the end.

Programs that don't use any of this run exactly as before.

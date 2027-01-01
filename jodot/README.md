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

## The game as one file

`yap page game.jbbj` makes `game.html`, with only the game on it: no editor, nothing to install, about 280 KB. It opens straight from a folder, and works with a keyboard, a mouse or a finger. On a phone it shows buttons for the keys your game asks about.

For itch.io, call it `index.html`, which is the name it looks for: `yap page game.jbbj index.html`. Put that in a ZIP, upload it as an HTML game, and set the size to 640 by 480 or any other that's 4 by 3.

If your game is called `main.jbbj`, it takes its name from the folder. Saves go by that name, so keep it the same between versions.

## Your own page around a game

`swap` in [`play.js`](play.js) puts new code in a running game, and [`screen.js`](screen.js) shows how a page uses it. What moves everything across is [`js/hot.js`](../js/hot.js). Programs that don't ask for it run exactly as before.

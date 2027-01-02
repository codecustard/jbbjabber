# 3D games

The rules are in JBBJabber, and a page of your own draws them with [three.js](https://threejs.org). [How that works](../README.md#your-own-page).

- **`box.html`** has nothing extra: a box to drive around and jump with.
- **`street.html`** uses `stage.js`, for a car on a wet street at dusk. Its script is 28 lines. To try it, in this folder: `yap dev street.jbbj --page street.html`

`stage.js` is one file around an ordinary three.js scene. Copy it and `three.module.min.js` next to your page:

```html
<script type="importmap">{ "imports": { "three": "./three.module.min.js" } }</script>
<script type="module">
import { stage } from './stage.js';
const show = stage({ sky: 'dusk' });
const { THREE, scene, camera } = show;

const road = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 100), new THREE.MeshStandardMaterial({ color: '#333' }));
scene.add(road);
show.wet(road);
show.lamp({ at: [3, 4, 0] });

camera.position.set(0, 3, 9);
camera.lookAt(0, 1, 0);
game.keyboard();
show.play(game, (seconds) => { /* move things to where game.state says */ });
</script>
```

## Settings

| `stage({ ... })` | |
|---|---|
| `sky` | `'day'`, `'dusk'` or `'night'`. Or your own: `{ top, low, from: [x, y, z], light, power, stars }`. `from` is where the sun or moon is |
| `area: 30` | How far around the middle of the picture there are shadows. Smaller is sharper |
| `fog: 180` | How far you can see. `0` for none |
| `glow: 1`, `exposure: 1` | How much bright things glow, and how bright it all is |
| `fov: 50` | How wide the camera sees, in degrees |
| `far: 120` | Where small things stop showing |
| `meter: true` | Shows the frame meter. Adding `#meter` to the page's address does too |
| `level: 0` | Stays at one level, for screenshots |

## What it has

- **`show.lamp({ at, color, power, reach })`** makes a lamp, and gives it back: move it with `lamp.at.set(x, y, z)`, turn it off with `lamp.on = false`. Make as many as you like. The nearest 6 are lit, 4 on a phone, and the rest fade in as you get close.
- **`show.wet(mesh, 1)`** makes flat ground wet, with pools that mirror the scene. All wet ground has to be at one height. It gives back something with an `amount`, for when it dries.
- **`show.many(shape, material, places, { small })`** draws many of one shape. A place is `{ at: [x, y, z], turn, size, color }`. They're put together in squares, so what's behind you isn't drawn. They can't move afterwards.
- **`show.small(mesh)`** is for a little thing that stays where it is. It's hidden when it's far away.
- **Shadows:** set `castShadow` and `receiveShadow` on your own meshes, as always in three.js. Things from `many` have them.
- **Glow:** anything brighter than white does. `emissiveIntensity: 5` is a good lamp.
- **`show.middle`** is where shadows and lamps matter most. Without it, that's where the camera looks.

## On a slow computer

There are four levels, 0 to 3. When a picture takes too long, under 48 a second for two seconds, it goes down one, or two if it's under 26. Each level has a smaller picture, and then fewer reflections, shadows and small things, and no smooth edges. The next visit starts at the level it found.

If going all the way down doesn't help, the pictures aren't what's slow. It can be a screen that only shows 30 a second. Then it goes back up.

- `show.level` is the level now. Set it for a menu in your game.
- `show.reset()` forgets it and tries again.
- **The rules keep real time** down to 10 pictures a second, so a slow computer gets a choppy game and not one in slow motion.

## The frame meter

```
58 a second, level 1 of 3, 1280 x 720
Intel UHD Graphics 620
rules 0.3 ms, picture 2.1 ms, graphics card 14.2 ms
mirror     1780 triangles   37 calls
shadows     744 triangles   47 calls
picture    2932 triangles   47 calls
finish       20 triangles   10 calls
```

At 60 a second, a picture has 16.7 ms. `rules` is your JBBJabber, `picture` is the page's own work, and `graphics card` is what the card does after that. Not every browser tells the last one. If the second line says **no graphics card in use**, the browser draws with the processor, and turning on hardware acceleration in its settings helps more than anything you can change in the game.

`stage.js` is MIT, like the rest of JBBJabber. So is three.js: keep its notice in your page, as at the end of `street.html`.

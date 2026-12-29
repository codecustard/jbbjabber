# JBBJclay

Build a 3D model with a short jbbj program. You see it in JBBJodot, and can save it as a `.glb` file that opens in Godot, Blender and most 3D tools. `stall.jbbj` is a full example.

```
fork "jbbjclay" as clay
fork "jbbj3d"

allin leg = clay.move(clay.box(0.06, 0.7, 0.06, 0.01), 0.35, 0.35, 0.2)
allin legs = clay.mirror(clay.join_shapes([leg, clay.move(leg, 0, 0, -0.4)]))
allin top = clay.move(clay.box(0.9, 0.05, 0.6, 0.01), 0, 0.725, 0)
allin table = clay.finish(clay.join_shapes([clay.color(legs, "#7a4a26"), clay.color(top, "#b07a43")]))

give_model("table", clay.parts(table))
allin seen = clay.show(table)
allin yaw = 0.5
every_frame(jb (dt) rotate yaw += dt / 2 bj)
draw_frame(jb () clear("sky"); draw_meshes([seen], yaw, -0.3, 3.0) bj)
```

**The rules**

- Meters, and degrees for turns. x is right, y is up, and the front faces +z. Stand it on y = 0.
- Every step gives a new shape and leaves the old one alone, so keep what it gives you.
- Make a part around 0, 0, 0, then turn it, then move it.
- `/` gives a decimal and `//` a whole number: `7 / 2` is `3.5`, `7 // 2` is `3`. Use `//` for places in a list and for counts.
- Work out places from a few sizes at the top, so changing one still gives a model that fits.

**Make a shape**

| | |
|---|---|
| `box(w, h, d, soft = 0.0)` | Its middle is at 0, 0, 0. `soft` cuts the edges by that much: 0.01 looks good on wood |
| `turned(outline, sides = 12, ribs = 0, deep = 0.12)` | Clay on a wheel, round the y axis. The outline is `[radius, height]` steps from the **top down**. Add a color to a step, `[radius, height, "gold"]`, to paint from there to the next. Open ends get a lid. `ribs` makes bulges, like a pumpkin's. Use twice as many sides as ribs |
| `tube(path, r, sides = 8)` | A pipe along `[x, y, z]` places. `r` goes to its corners. With 4 sides it's a square bar, `r * 1.414` thick |
| `sheet(across, down, f)` | Cloth. `f(u, v)` gives `[x, y, z]`, with `u` and `v` from 0.0 to 1.0. No thickness, seen from both sides |

**Change one**

| | |
|---|---|
| `move(s, x, y, z)` | |
| `turn(s, x, y = 0, z = 0)` | About x, then y, then z, round 0, 0, 0 |
| `bend(s, degrees)` | Curls something that lies along x so its ends come up. It bends at its points, so give a tube enough of them |
| `mirror(s)` | Adds its reflection across x = 0. Make the right half, then mirror it |
| `color(s, c)` | `"#c8261c"`, or a name like `"gold"`. Paints all of it |

**Put it together**

| | |
|---|---|
| `join_shapes([a, b])` | One shape from many |
| `repeat(n, f)` | Joins `f(0)`, `f(1)` and so on. `f` gives a shape |
| `finish(s)` | The model. Edges sharper than 50 degrees stay sharp, softer ones are smoothed |
| `bounds(m)` | `[[x, y, z], [x, y, z]]`, the lowest and highest. Works on a shape or a model |
| `parts(m)` | What `give_model(name, parts)` needs, which shows the download button |
| `show(m)` | What `draw_meshes(list, yaw, pitch, away)` draws. Its middle goes to 0, 0, 0 |

**Keep it light:** 5,000 triangles turn smoothly. A box is 12, a soft one 44, a tube `sides * 2` a piece plus its ends. Give small things few sides.

**Can't do yet:** textures, cutting one shape out of another, bones, see-through or shiny materials.

Seeds are fixed by whoever runs it, so call `seed(1)` first if you use `coinflip` and want the same file every time.

# The history format, version 2

A history is a small list and some blocks. The list says which blocks there are. Each file of a block is named by its SHA-256, so it can be kept anywhere and checked when it comes back.

In a project, that's:

| | |
|---|---|
| `.hodl/history` | the list |
| `.hodl/blocks/` | the blocks, each file named by its hash |
| `.hodl/open` | the newest block, while saves are still being added to it |

Everything else in `.hodl/` is scratch. Throw it away and hodl makes it again.

`examples/2/` has small histories, and next to each one a `.json` with what's in it. A reader that gets those right reads this format. [Version 1](FORMAT-1.md) was one file. hodl turns those into version 2 when it opens them, and `examples/1/` keeps some to test that.

## The list

```
hodl history 2
saves 1 823 185430 0baae94a…
saves 824 1177 101493 e16b8c9b…
open 1178 1190 46361 9ad6a03d…
hash 38bcbda9…
```

UTF-8, each line ending in `\n`. A line is the kind of block, its first and last save, its size in bytes, and the names of its files in order. A block is its files put together.

| | |
|---|---|
| `saves` | a full block. It never changes again |
| `open` | the newest block, at most one, last, in one file |
| `dropped` | saves whose files were left out. Only first. Who, when, why and the folder's hash are still there |
| `copy` | one save with every file in full. Only right after `dropped`, because there has to be something to start from |

Every save is in one block, in order, starting from 1. The last line is the SHA-256 of every line before it. **That hash stands for the entire history.**

Files are 250,000 bytes at most when hodl writes them. A reader takes any size. hodl starts a new block when the text in one passes 1 MB, or the block passes one file.

**The open block** is the first `size` bytes of `.hodl/open`, if those have the right hash. If they don't, it's in `blocks/` under that hash like any other. Anything in `open` after that is a save that never finished. Adding a save puts more on the end of `open`, and then swaps in a new list.

**A file that isn't there is not damage.** Pictures or old saves can live somewhere else. Say what's missing, and do everything that doesn't need it. A file that's there with the wrong hash is damage.

## A block

One or more pieces, with nothing between them:

| | |
|---|---|
| size | how many bytes the squeezed piece is |
| raw size | how many it is unpacked |
| body | |

Sizes are written 7 bits a byte, smallest first, with 128 added to every byte but the last. They take 6 bytes at most.

A body is a [Zstandard](https://www.rfc-editor.org/rfc/rfc8878) frame without its first four bytes, which are always `28 b5 2f fd`. The first piece is squeezed on its own. Each one after is squeezed against everything unpacked before it in this block, as a raw dictionary: just earlier bytes, no dictionary header. Windows are at most 8 MB.

Put together, the unpacked pieces are records. A record is `save 120` and a new line, then 120 bytes, then a new line. There are two kinds:

- `save`: one save. A block has exactly the ones the list says.
- `media`: where a file that isn't text is kept. It comes before the first save that needs it, in that block or an earlier one.

```
9b1c…           the SHA-256 of the file
48213           how big it is
47100           how big it is the way it's kept
zstd            or plain
50ecfc01…       the names of its files, one a line
```

`zstd` is a frame without its first four bytes, squeezed on its own.

## A save

The same as in version 1. UTF-8 lines with `\n` between them. In a path, a link or a name, `\` is written `\\` and a new line `\n`.

```
save
from 1
who Ann <ann@example.com>
when 1798765432 -480
why 1
Say hi first
folder 9b1c…
edit 1 notes.txt
2 1 1
hi there
end
```

In this order:

- `from`: which save it comes after, as how many saves back. The first save has none. For now it's always `from 1`. More than one is kept for combining, later.
- `who`.
- `when`: seconds since 1970, and how many minutes the clock was ahead of UTC.
- `why`: how many lines, then the lines.
- `folder`: the hash of everything in the folder after this save, see below.
- What changed, each worked on top of the ones before it:

| | |
|---|---|
| `move old` then `to new` | a file with a new name. Nothing may be at `new` |
| `gone path` | |
| `new text run path` | then how many lines, then the lines. `-` in place of `run` if it isn't a program |
| `new data - path` | then the hash of its data |
| `new link - path` | then where it goes |
| `edit 2 path` | that many changes to a text, see below |
| `run path`, `norun path` | it became a program, or stopped being one |

- `end`, with nothing after it.

`new` also replaces a file that's there. A line you don't know means the history is damaged. In a `copy`, every file is `new`. In `dropped`, nothing comes between `folder` and `end`.

**A text** is any file that's valid UTF-8 with no zero byte in it, no more than 20 MB, and no line over 900,000 characters. Everything else is data. A text is its bytes split at every `\n`, so joining the lines gives the exact bytes back: `\r` stays on its line, and a file that ends in a new line has an empty last line. An empty file is one empty line.

**A change** is a line with three numbers, `2 1 1`, then its new lines: skip 2 lines, 1 line goes, 1 comes in. Skipping starts where the last change stopped. Lines after the last change stay. The old lines aren't kept, because the save before has them.

## The hash of a folder

SHA-256 of one line for each file, sorted by the bytes of its path, each ending in `\n`:

```
text run 5891b5b5… bin/start
data 2c26b46b… logo.png
```

That's the kind, `run` if it's a program, the SHA-256 of its bytes (for a link, of where it goes), and the path, written the way it is in a save. Folders with nothing in them aren't kept.

After putting a save together, work this out and compare. If it's different, the history is damaged.

## Reading one from a stranger

Its names decide where files get written. Refuse any that start with `/`, have an empty part, `.`, `..`, or a zero byte, or go inside `.git` or `.hodl`, in any spelling your computer takes for the same name. Never write through a link. Stop unpacking at the size a piece says. Two names that are one file on your computer can't both be written, so stop before writing either.

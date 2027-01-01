# The history file, version 1

From yap 0.12.0. hodl turns these into [version 2](FORMAT.md) when it opens them, and never writes one.

A project's history is one file, `.hodl/history`. It's only ever added to. Everything else in `.hodl/` is scratch: throw it away and hodl makes it again.

`examples/1/` has small histories, and next to each one a `.json` with what's in it. A reader that gets those right reads this format.

## Chunks

The file starts with the 15 bytes `hodl history 1` and a new line. After that it's chunks, with nothing between them:

| | |
|---|---|
| kind | 1 byte. 1 a save, 2 a save that starts fresh, 3 data, 4 data that isn't squeezed |
| size | how many bytes the body is |
| raw size | how many it is unpacked, at most 2^30 |
| hash | only for data: the SHA-256 of the unpacked bytes, 32 bytes |
| body | |
| check | the first 4 bytes of the SHA-256 of everything in this chunk before it |

Sizes are written 7 bits a byte, smallest first, with 128 added to every byte but the last. They take 6 bytes at most.

Data comes right before the save that first needs it, and is in the file once. **The history ends at the last good save.** If a chunk after it is cut off or its check is wrong, that save never finished: ignore it, and cut it off before adding another. A kind you don't know means a newer version: stop, and say so.

## Squeezing

A body is a [Zstandard](https://www.rfc-editor.org/rfc/rfc8878) frame without its first four bytes, which are always `28 b5 2f fd`. Any level will do. Windows are at most 8 MB.

- Kinds 2 and 3 are squeezed on their own.
- Kind 1 is squeezed against the text of every save since the last fresh start, that one included, joined with nothing between. It's a raw dictionary: just earlier bytes, no dictionary header.
- The first save starts fresh. So does the next one after that text passes 1 MB. That's a choice of the writer's, so a reader goes by the kind.

## A save

UTF-8 lines with `\n` between them. In a path, a link or a name, `\` is written `\\` and a new line `\n`.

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

- `from`: which save it comes after, as how many saves back. The first save has none. In version 1 it's always `from 1`. More than one is kept for combining, later.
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

`new` also replaces a file that's there. A line you don't know means the history is damaged.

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

Its names decide where files get written. Refuse any that start with `/`, have an empty part, `.`, `..`, or a zero byte, or go inside `.git` or `.hodl`, in any spelling your computer takes for the same name. Never write through a link. Stop unpacking at the size the chunk says. Two names that are one file on your computer can't both be written, so stop before writing either.

# hodl

Keeps every version of a folder, so you can always go back. The thinking is in JBBJabber.

```
hodl start
hodl save "The first version"
hodl changes
hodl save "Say hi first"
hodl history
hodl back 1
```

| | |
|---|---|
| `hodl start` | Begins a history in this folder |
| `hodl save "why"` | Saves everything that changed |
| `hodl changes` | What's different since the last save. `hodl changes notes.txt` for one file or folder |
| `hodl history` | Who, when and why, newest first. `hodl history 50` for more, or `all` |
| `hodl back 12` | Makes the folder the way it was at save 12. Nothing after it is lost: `back` to the newest returns |
| `hodl back 12 notes.txt` | The same for one file or folder |
| `hodl check` | Rebuilds every save and checks that nothing is damaged |

It comes with [yap](../yap/README.md), or from this repo with Node 22.15 or later: `node hodl/cli.js save "why"`

It works on any folder and any file, not only JBBJabber. Yes, `hodl` is also how you write a loop in JBBJabber. One's a word in a program and the other's a command you type, so they never meet.

## It's early

This is new, and it's on your computer only: no sharing, no combining two people's work, and nothing to bring in from Git yet. **Use it next to Git or another backup for now.** It leaves `.git` alone, and Git leaves `.hodl` alone.

## What it promises

- **`back` never writes over work that isn't in the history.** It says which files, and stops.
- **A save counts once it's been read back.** It's read back from the disk, put together again and compared before it says `Save 12`.
- **Stopping it halfway is fine,** and so is a full disk. The history is as it was before that save. A `back` that was cut off finishes the next time you `save` or `back`.
- **A history from someone else can't reach outside its folder.** Names that try are refused, and nothing in it is ever run.

## What it leaves out

Names in `.hodlskip` or `.gitignore`, with the same rules as Git's. A file that's already saved stays in, even if a rule leaves it out later. Folders with nothing in them aren't kept.

`start` makes a `.hodlskip` with `node_modules/`, `.DS_Store` and `.env` if there's no `.gitignore`. If you have one, check that passwords and keys are in it.

## How it works

Each save keeps only what changed: which lines went, and which came in. Saves go into blocks, squeezed together. A small list, `.hodl/history`, says which blocks there are. Each one is named by its hash, so it can be kept anywhere and checked when it comes back. If a picture or some old saves are kept somewhere else, hodl says so and does the rest.

[FORMAT.md](FORMAT.md) has all of it on one page, with example histories, so anything can read one without us. Histories from the first version are moved to this one when you open them.

On Express, 3,931 saves of a real project:

| | hodl | Git |
|---|---|---|
| The whole history | 3.0 MB | 5.4 MB, at its tightest |
| save | 0.23 s | 0.12 s |
| changes | 0.18 s | 0.05 s |
| history | 0.20 s | 0.05 s |
| back, to anywhere | 0.30 s | 0.03 s |
| check everything | 2.0 s | 1.2 s |

hodl needs about 0.16 s of that just to start. To be quick at going back, it also keeps a whole copy of your folder every 128 saves, in `.hodl/copies`: 2.3 MB here, and 32 MB at most. You can delete those.

## The files

| | |
|---|---|
| `compare.jbbj` | The changes between two texts |
| `history.jbbj` | A save and the list: written down, read back, and shown |
| `skip.jbbj` | What to leave out |
| `store.js` | The blocks |
| `disk.js` | Hashing, and writing so a crash loses nothing |
| `folder.js` | Looking at your files, and putting them back |
| `hodl.js` | The commands |
| `old.js`, `upgrade.js` | Histories from the first version |

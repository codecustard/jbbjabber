# JBBJabber, written in JBBJabber

JBBJabber runs on JavaScript today, so [yap](../yap/README.md) has Node inside. This folder is how that ends. It's being built in parts, and nothing uses it yet.

| Part | |
|---|---|
| `read.jbbj` reads a program: takes its text apart and works out what it means | Done |
| A compiler: turns that into simple steps for the engine | Not started |
| The engine: a small program that carries out those steps, with no Node or JavaScript | Not started |
| Files, internet and a server, each behind `trust` | Not started |
| yap runs on it, and Node goes | Not started |

`node tests/self.js` checks that `read.jbbj` gives exactly what the JavaScript version gives, errors and lines included, on every program in this repo (itself too) and on thousands of broken ones. `node tests/self.js 60000 7` tries 60,000.

In browsers, JBBJabber will keep using JavaScript, because that's what a browser runs.

---
"@scoutui/cli": minor
---

An installed Angular library's inputs now carry their defaults, read from the class in the library's shipped JavaScript (its FESM build), as a React package's props already do. A signal input gives its first argument (`input(false)` gives `false`), `input()` and `input.required()` give none, and a decorator input gives the value its field or constructor sets. An input behind a getter and setter, as Angular Material's `disabled` is, stays unread, and so does any input when the class's base can't be read.

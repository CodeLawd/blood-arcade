# Me, Myself and I

**[Play it here](https://blood-arcade.vercel.app/me-myself-and-i/index.html)**. It is one of the games in the [Blood Arcade](../../README.md).

You are robbing a museum alone. Every 10 seconds time rewinds, and your past selves do exactly what
you did. Stand on a button, rewind, and walk through the door that past you is holding open.

![Past you takes the laser while you walk by with the duck](docs/screenshot.png)

It is a small browser game that shows what the [Blood](https://github.com/anomalyco/blood) language
can do. Blood runs every rule, every replay and the solver. JavaScript draws and listens for keys.

## Play

Build it, then open `dist/index.html`. It is one file and needs no server.

Grab the golden duck and reach the exit. Time only moves when you do.

| | Keyboard | Phone |
|---|---|---|
| Move | Arrows or WASD | Pad, or swipe on the room |
| Wait a second | Space | `wait` |
| Rewind now | R | Rewind |
| Take back a loop | Z | Undo |
| Show me the next move | H | Hint |
| Sound | M | ♪ |

## The rules

- Past selves replay the **keys** you pressed, not the path you walked. If a door is shut this time,
  they bump into it and carry on with their next key.
- Selves walk through each other.
- A door is open while somebody stands on its button, or in the doorway.
- The current you takes the duck from a past you by touching them.
- A laser zaps the first self in its path. That one stays put and shields everybody behind.
- Only the current you can win.

## How the Blood part works

| File | What it does |
|---|---|
| `rooms.blood` | The six rooms, drawn as text, and the fewest selves each one needs |
| `sim.blood` | The rules: one function takes the world and everyone's keys, and returns the world one second later |
| `solve.blood` | The solver behind the hints |
| `main.blood` | The four functions the page calls |
| `*_tests.blood` | Tests for every rule above, every room and the hints |

**Replays.** The world fits in one 64-bit number, and a loop of ten key presses fits in another. The
same keys always give the same loop, so a shared link only holds the keys.

**The solver.** It makes a claim to Blood's `verify` package: "this crew can never rob this room".
`verify` tries every combination of moves, breadth first. A counterexample is a successful heist, and
the hints read it back one step at a time. If the search ends without one, the claim is proved.

That is how the game knows the fewest selves for a room. The tests prove that every smaller crew
fails, and that the search finished. A search that hits its limit counts as "not known", never as a
proof.

## Build and test

You need Blood 0.0.28, and `clang` and `wasm-ld` from LLVM (on a Mac: `brew install llvm lld`).

```sh
./build.sh        # check, lint, test, build the Wasm and the page
./build.sh page   # only repack the page, after editing files in web/
```

Set `BLOOD_CC` and `BLOOD_WASM_LD` if your LLVM is not in Homebrew's usual place. `blood test` runs
the tests on their own.

The page is plain JavaScript. `engine.js` talks to Blood, `scene.js` and `art.js` show the room in 3D
on `../../shared/stage.js` (which uses three.js), `words.js` holds the text, `sound.js` makes the sounds and `game.js` ties them together.

To add a room, draw it in `rooms.blood`, add its numbers to `CREW` and `FEWEST`, raise `ROOMS`, and
give it a title and lines in `web/words.js`. The tests say whether your number of selves is right.

## Licence

MIT, see [LICENSE](LICENSE). The built page also contains parts of Blood, which is MIT too: see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

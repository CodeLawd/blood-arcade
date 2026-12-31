# Perfect Thief

A small browser game. You run a museum's security. Put guards, cameras and locked doors on the
floor plan, then press **Night falls**. Ghost thieves try every possible route at once. If a single
route works, the real thief walks it and leaves with your diamond.

If you win, it is not luck: the game has proved that no route exists.

The rules and the search are written in [Blood](https://github.com/anomalyco/blood) and run in the
page as WebAssembly. JavaScript only draws the museum and handles the mouse, touch and keyboard.

## Play

Open `dist/index.html` after building. It is one file, works offline and needs no server.

- Drag a piece from your team onto the floor. Drag it off the board to take it back.
- Tap a guard or a camera to turn it.
- Yellow floor is lit right now. Faint yellow is lit at some point. Dark floor is never watched.
- After a robbery, follow the footprints. A red ring marks where the thief slipped by while the
  staff were looking elsewhere.
- By keyboard: choose a piece in the tray, then on the board use the arrows, Enter to place or
  turn, and Delete to remove.

There are five museums. Each has a smallest possible team, and the game tells you when you have
found it. **Share my museum** copies a link that holds your layout.

There is no daily museum yet.

## Build and test

You need Blood 0.0.28, plus Clang and `wasm-ld` for the WebAssembly target (`brew install llvm lld`).

```sh
./build.sh        # check, lint and test the Blood code, then build dist/index.html
./build.sh page   # only repack the page, after editing web/
blood test        # only the tests
```

`build.sh` looks for the Homebrew tools. Set `BLOOD_CC` and `BLOOD_WASM_LD` to use others.

## The rules of the night

Everyone moves at the same moment, one tile or none per beat.

- A guard walks up to two tiles, turns round, walks back and turns again. That takes six beats. A
  guard with less room waits, so all guards turn together.
- A guard lights its own tile and two ahead. A camera lights its own tile and three ahead, always.
- Walls and locked doors stop light. So do the diamond and the entrances: the thief is safe there.
- The thief is caught if it ends a beat on a lit tile, waiting included, or if it and a guard swap
  tiles.
- The thief wins by carrying the diamond out of any entrance.

## How the Blood part works

| File | What it holds |
| --- | --- |
| `museum.blood` | Floor plans, budgets, and which layouts are legal |
| `watch.blood` | Where each guard is on each beat, and what every light reaches |
| `heist.blood` | How a thief moves, when it is caught, and the search |
| `main.blood` | The functions the page calls |
| `*_tests.blood` | The tests |

A thief's situation is its tile, the beat, and whether it has the diamond. A museum has at most
64 tiles and the staff repeat every six beats, so there are at most 768 situations. That is few
enough to visit them all.

The search is Blood's `verify` package, a model checker. `heist.blood` describes the heist as a
model in which being caught is not a legal move and escaping must never happen. `verify` explores it
breadth first and gives one of three answers:

- **Violated**, with a shortest escape. The real thief walks exactly that.
- **Proved**: every situation was visited and none is an escape.
- **Bounded**: it stopped early. This is never treated as a win. The limit is above 768, so it
  cannot happen here, and a test covers the difference.

The ghosts are the search. `pt_night` returns every situation the search reached, the tile it came
from and the first beat it can happen on. The page shows each one on that beat and every six beats
after, because a thief can always start one loop later. A ghost that bursts is a move that the rules
refused.

`fewest_tests.blood` proves the "nobody can do it with fewer" claim for each museum. It takes a
route that beats the current layout and only tries pieces that stop that route, since every winning
layout must contain one.

## The page

| File | What it holds |
| --- | --- |
| `web/rules.js` | Calls the Blood module |
| `web/game.js` | Levels, dragging, the night show, sharing |
| `web/scene.js` | Draws the museum and everyone in it |
| `web/art.js` | Draws each character |
| `web/sound.js` | Synthesised sounds |

## Licence

MIT, see [LICENSE](LICENSE). The built page also contains parts of the Blood runtime and packages,
which are MIT too: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

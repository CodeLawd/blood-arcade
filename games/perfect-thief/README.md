# Perfect Thief

**[Play it here](https://blood-arcade.vercel.app/perfect-thief/index.html)**. It is one of the games in the [Blood Arcade](../../README.md).

A small browser game. You are a raccoon, and you want the diamond. Sneak past the guards, take it
and get back out. If they see you, run! The museum only moves when you do, so take your time.

There are six places to rob, and each brings a new trick: plants to hide in, keys, lasers and a
power button, a frying pan, and guards who wake up when the diamond goes.

The rules are written in [Blood](https://github.com/anomalyco/blood) and run in the page as
WebAssembly. So does your rival, the perfect thief: a search that tries every possible heist and
finds a shortest one. If you match it, the game can say for certain that nobody can do better.

## Play

Open `dist/index.html` after building. It is one file, works offline and needs no server.

| | Keyboard | Touch or mouse |
| --- | --- | --- |
| Sneak one step | Arrow keys or WASD | Swipe, or tap beside yourself |
| Run | Hold the key | Swipe and keep holding |
| Wait | Space | Tap yourself, or **Wait** |
| Rewind a step | Z | **Rewind** |
| Hint | H | **Hint** |
| Start over | R | **Start over**, after being grabbed |

- Red tiles light up on the next step. A white cross marks a step that would get you seen, or
  grabbed in a chase.
- Running stops by itself before danger.
- When they see you, get out of sight. The number over your head counts down until they give up.
- Hints show the best way on from exactly where you stand, or the fastest way to lose the guards. If
  there is none, the game says so.
- Three stars mean nobody saw you and nobody can do it in fewer steps. Stars raise your rank, up to
  Perfect Thief.
- **Share** copies a link that holds your steps. Your friend then races your ghost.

## Build and test

You need Blood 0.0.28, plus Clang and `wasm-ld` for the WebAssembly target (`brew install llvm lld`).

```sh
./build.sh        # check, lint and test the Blood code, then build dist/index.html
./build.sh page   # only repack the page, after editing web/
blood test        # only the tests
```

`build.sh` looks for the Homebrew tools. Set `BLOOD_CC` and `BLOOD_WASM_LD` to use others.

## The rules

Everyone moves at the same moment, one tile or none per step.

- Guards walk a line, turn round and walk back. Lookouts stand still and turn. Cameras never move.
- A torch lights its own tile and three ahead, a camera four. Walls, locked doors, the diamond's
  case and the street stop light.
- You are seen if a step ends in light or in a live laser. Waiting counts as a step.
- You are grabbed, and the heist is over, if you end a step on a guard or run into one.
- In a plant no light can find you.
- The button cuts the power to lasers and cameras for nine steps.
- With the frying pan, meeting a guard knocks the guard out instead. The pan breaks.

Being seen starts a chase:

- Every guard runs to where you were last seen, and sleepers wake up. They run as fast as you do, but
  stop for breath every fourth step.
- Running guards see in all four directions, as far as the room goes. Only walls, locked doors and
  plants hide you. If they see you get into a plant, they come for you there.
- After five steps out of sight they give up and walk back to their rounds.
- If you get out with the diamond, you win, even with guards behind you.

## How the Blood part works

| File | What it holds |
| --- | --- |
| `place.blood` | The six floor plans, drawn as text, and who watches them |
| `watch.blood` | Where each watcher is on each beat, and what it lights |
| `chase.blood` | How guards run, see and give up in a chase |
| `heist.blood` | What one step does, and the search for a perfect heist |
| `main.blood` | The functions the page calls |
| `*_tests.blood` | The tests |

Until someone sees the thief, watchers repeat themselves every twelve beats. So a quiet heist is
described completely by where the thief is, the beat, what it carries, how long the power stays out,
and who has been knocked out. That leaves a few thousand situations per place, few enough to visit
them all.

The search is Blood's `verify` package, a model checker. `heist.blood` describes the heist as a
model in which being seen is not a legal step and escaping must "never" happen. `verify` then
looks for the shortest way to break that promise, which is a perfect heist. It has three answers:

- **Violated**, with a shortest escape. This is the perfect thief's route, and every hint.
- **Proved**: every situation was tried and none gets away. This is how a hint knows you are stuck.
- **Bounded**: it gave up early. This is never treated as an answer, and a test covers that.

In a chase the same search looks for the shortest way to lose the guards.

The tests check every rule on tiny plans. They go through every quiet situation in all six places,
and every way to be seen for the first time from there, and check that the thief can still get away.
They also check that all six places can be robbed, that the step counts are exact, and that each new
trick is truly needed where it first appears.

To add a place, draw it in `plan_of` in `place.blood`, add its name and colours to `PLACES` in
`web/game.js`, and raise `PLACES` and `LEVELS`.

## The page

JavaScript draws and handles input. It never decides a rule: even the red tiles and white crosses
come from asking the Blood module what the next step would do.

| File | What it holds |
| --- | --- |
| `web/rules.js` | Calls the Blood module |
| `web/game.js` | Input, heists, sharing |
| `web/scene.js` | Shows the museum in 3D and moves everyone in it |
| `web/art.js` | Builds each character and thing from simple shapes |
| `../../shared/stage.js` | Camera, light and effects, shared by all three games |
| `web/sound.js` | Synthesised sounds |

## Licence

MIT, see [LICENSE](LICENSE). The built page also contains parts of the Blood runtime and packages,
which are MIT too: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

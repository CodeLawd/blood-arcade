# Blood Arcade

**[Play it here](https://blood-arcade.vercel.app/)**.

A lobby for three small browser games whose rules are written in [Blood](https://github.com/anomalyco/blood):

- **[Perfect Thief](games/perfect-thief)**: steal the diamond without getting caught.
- **[Me, Myself and I](games/me-myself-and-i)**: rob a vault with your past selves.
- **[Connect 4](games/connect-4)**: beat a very smug robot.

Pick a game in the lobby. The round arrow at the top of every game brings you back.

## What is where

- `web/` is the lobby, and `back.html` is the arrow every game gets.
- `games/` holds one folder per game. Each has its own README, tests and `build.sh`, and works alone.

## Build

You need [Blood](https://github.com/anomalyco/blood), Node, and a Clang and `wasm-ld` that can build
WebAssembly. On macOS, `brew install llvm lld` gives you the last two.

```sh
./build.sh        # test and build every game, then the lobby
./build.sh page   # only repack the pages, after editing files in web/
```

Open `dist/index.html`, or host the whole `dist` folder. To run it at http://localhost:4321:

```sh
python3 -m http.server 4321 --bind 127.0.0.1 --directory dist
```

## Add a game

1. Put it in `games/<name>`, with a `build.sh` that makes `dist/index.html`. The page needs a `<header>`
   that stays visible, because the arrow goes there.
2. Add `add <name> "${1:-}"` to `build.sh`, and a cabinet to `web/index.html`.

## Licence

MIT. See [LICENSE](LICENSE). The built game pages carry their own notices.

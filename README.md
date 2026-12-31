# Blood Arcade

**[Play it here](https://blood-arcade.vercel.app/)**.

A lobby for three small browser games whose rules are written in [Blood](https://github.com/anomalyco/blood):

- **[Perfect Thief](https://github.com/CodeLawd/perfect-thief)**: steal the diamond without getting caught.
- **[Me, Myself and I](https://github.com/CodeLawd/me-myself-and-i)**: rob a vault with your past selves.
- **[Connect 4](https://github.com/CodeLawd/four-in-a-row)**: beat a very smug robot.

Pick a game in the lobby. The round arrow at the top of every game brings you back.

## Build

Each game is its own project. Put them next to this folder, build them, then run:

```sh
./build.sh
```

Open `dist/index.html`, or host the whole `dist` folder. To run it at http://localhost:4321:

```sh
python3 -m http.server 4321 --bind 127.0.0.1 --directory dist
```
 Run it again whenever a game changes.
If the games live elsewhere, set `GAMES=/path/to/folder`.

## Add a game

1. Add an `add <project folder> <folder in the arcade>` line to `build.sh`. The game must build to
   `dist/index.html` and have a `<header>` that stays visible, because the back link goes there.
2. Add a cabinet to `web/index.html`.

## Licence

MIT. See [LICENSE](LICENSE). The built game pages carry their own notices.

#!/bin/sh
# Gathers the lobby and the three built games into dist/, ready to open or host.
# Each game stays a separate project. Its page only gains a "back to the lobby" link here.
set -eu
cd "$(dirname "$0")"
GAMES="${GAMES:-..}" # the folder that holds the game projects

# Adds one game: add <project folder> <folder in the arcade>
add() {
  page="$GAMES/$1/dist/index.html"
  [ -f "$page" ] || { echo "$1 is not built yet: run $GAMES/$1/build.sh" >&2; exit 1; }
  mkdir -p "dist/$2"
  # The link goes in as the first thing inside the page's own <header>.
  awk '
    { print }
    !done && /<header[ >]/ { while ((getline line < "back.html") > 0) print line; done = 1 }
    END { if (!done) exit 1 }
  ' "$page" > "dist/$2/index.html" || { echo "$1 has no <header> for the back link" >&2; exit 1; }
}

mkdir -p dist
cp web/index.html web/style.css dist/
add perfect-thief perfect-thief
add me-myself-and-i me-myself-and-i
add four-in-a-row connect-4
echo "built dist/index.html"

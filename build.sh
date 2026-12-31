#!/bin/sh
# Tests and builds every game, then gathers them behind the lobby in dist/.
#   ./build.sh        everything
#   ./build.sh page   skip the Blood code and only repack the pages, after editing files in web/
set -eu
cd "$(dirname "$0")"

# Adds a game to dist/. Its page only gains a "back to the lobby" link here.
add() {
  "games/$1/build.sh" ${2:+"$2"}
  mkdir -p "dist/$1"
  # The link goes in as the first thing inside the page's own <header>.
  awk '
    { print }
    !done && /<header[ >]/ { while ((getline line < "back.html") > 0) print line; done = 1 }
    END { if (!done) exit 1 }
  ' "games/$1/dist/index.html" > "dist/$1/index.html" || { echo "$1 has no <header> for the back link" >&2; exit 1; }
}

mkdir -p dist
cp web/index.html web/style.css dist/
add perfect-thief "${1:-}"
add me-myself-and-i "${1:-}"
add connect-4 "${1:-}"
echo "built dist/index.html"

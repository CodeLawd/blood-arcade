#!/bin/sh
# Checks and tests the Blood code, builds it to Wasm, and packs everything into one page.
#   ./build.sh        check, test, build
#   ./build.sh page   only repack the page, after editing files in web/
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-/opt/homebrew/opt/lld/bin/wasm-ld}"
mkdir -p dist

if [ "${1:-}" != page ]; then
  blood check
  blood lint
  blood test
  blood build perfect_thief.root -o dist/perfect_thief.wasm --emit cdylib --target wasm32-unknown-unknown
fi

# Swaps each stylesheet and script tag for the file it names, so dist/index.html stands alone.
awk '
  function paste(file,   line) { while ((getline line < file) > 0) print line; close(file) }
  /<link rel="stylesheet"/ { split($0, part, "\""); print "<style>"; paste("web/" part[4]); print "</style>"; next }
  /<script src=/           { split($0, part, "\""); print "<script>"; paste("web/" part[2]); print "</script>"; next }
  /<!-- notices -->/       { print "<!--"; paste("LICENSE"); print ""; paste("THIRD-PARTY-NOTICES.md"); print "-->"; next }
  { print }
' web/index.html > dist/page.html

# The Wasm module goes in as text.
{ printf 's|__WASM__|'; base64 < dist/perfect_thief.wasm | tr -d '\n'; printf '|\n'; } > dist/inline.sed
sed -f dist/inline.sed dist/page.html > dist/index.html
rm dist/inline.sed dist/page.html
echo "built dist/index.html"

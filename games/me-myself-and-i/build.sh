#!/bin/sh
# Checks and tests the Blood code, builds it to Wasm, and packs everything into dist/index.html.
#   ./build.sh        everything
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
    blood build memyself.root -o dist/memyself.wasm --emit cdylib --target wasm32-unknown-unknown
fi

# The page is one file, so it opens with a double click and needs no server.
printf 'const WASM_BASE64 = "%s"\n' "$(base64 < dist/memyself.wasm | tr -d '\n')" > dist/wasm.js
awk '
    function paste(file, line) { while ((getline line < file) > 0) print line; close(file) }
    /<link rel="stylesheet"/ { print "<style>"; paste("web/style.css"); print "</style>"; next }
    /<script src=/ {
        split($0, part, "\"")
        print "<script>"; paste("web/" part[2]); print "</script>"; next
    }
    /<\/body>/ { print "<!--"; paste("LICENSE"); print ""; paste("THIRD-PARTY-NOTICES.md"); print "-->" }
    { print }
' web/index.html > dist/index.html
rm dist/wasm.js
echo "Built dist/index.html"

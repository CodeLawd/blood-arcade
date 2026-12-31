#!/bin/sh
# Checks, tests and builds everything. The result is one file: dist/index.html.
#
#   ./build.sh         everything
#   ./build.sh page    only put the page together again, after a change in web/
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
# Wasm needs a clang and wasm-ld that know the target. Apple's clang does not.
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-/opt/homebrew/opt/lld/bin/wasm-ld}"

mkdir -p dist
if [ "${1:-}" != page ]; then
    blood check
    blood lint
    blood test
    blood build smirk.root -o dist/smirk.wasm --emit cdylib --target wasm32-unknown-unknown
fi
node build.mjs

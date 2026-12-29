#!/bin/sh
# Builds Rollo.app with everything it needs inside, so it runs from anywhere.
set -e; cd "$(dirname "$0")/.."; PATH="$HOME/.bun/bin:$HOME/.cargo/bin:/opt/homebrew/bin:$PATH"; export PATH
mkdir -p src-tauri/gen; bun build --compile --minify --target=bun-darwin-arm64 server/cli.ts --outfile src-tauri/gen/rollo-engine
codesign --remove-signature src-tauri/gen/rollo-engine 2>/dev/null || true; codesign --force --sign - src-tauri/gen/rollo-engine
# The licenses of the fonts and libraries that ship inside.
for f in node_modules/@fontsource*/*/LICENSE node_modules/react/LICENSE node_modules/react-dom/LICENSE node_modules/lucide-react/LICENSE; do echo "== ${f#node_modules/}"; cat "$f"; echo; done > src-tauri/gen/THIRD-PARTY.txt
# The builder's own folders stay out of the program.
RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=cargo --remap-path-prefix=$HOME/.rustup=rustup --remap-path-prefix=$PWD=rollo --remap-path-prefix=$HOME=home" bunx tauri build --config src-tauri/tauri.release.json "$@"
# The debug records name them too, so they go, and the app is signed again.
APP=src-tauri/target/release/bundle/macos/Rollo.app; strip -S "$APP/Contents/MacOS/rollo"; codesign --force --sign - "$APP"; codesign --verify --deep --strict "$APP"

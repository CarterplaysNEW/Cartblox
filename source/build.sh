#!/bin/sh
# Builds everything into the folder above this one. Run from anywhere.
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
mkdir -p build
npx esbuild tools/cannon_entry.js --bundle --format=iife --global-name=CANNON --minify --outfile=build/cannon.iife.js
python3 tools/build_game.py
python3 tools/build_site.py
node tools/gen_rbxlx.js ../places
node tools/gen_models.js ..
# CartbloxPlayer.exe (needs MinGW-w64 g++, the webview library and WebView2.h - see BUILDING.md)
if command -v x86_64-w64-mingw32-g++ >/dev/null && [ -n "$WEBVIEW_INCLUDE" ] && [ -n "$WEBVIEW2_INCLUDE" ]; then
  cd exe
  x86_64-w64-mingw32-windres cartblox.rc -O coff -o ../build/res.o
  x86_64-w64-mingw32-g++ -std=c++17 -O2 -s -municode -mwindows -I"$WEBVIEW_INCLUDE" -I"$WEBVIEW2_INCLUDE" -I"$WEBVIEW_INCLUDE/../../compatibility/mingw/include" \
    cartblox.cpp ../build/res.o -o ../../CartbloxPlayer.exe -static -lcomctl32 -lshell32 -lshlwapi -ladvapi32 -lgdi32 -luser32 -lole32 -lversion -ldwmapi
  echo "built CartbloxPlayer.exe"
else
  echo "skipped CartbloxPlayer.exe (set WEBVIEW_INCLUDE and WEBVIEW2_INCLUDE, see BUILDING.md)"
fi

# Building Cartblox

Everything in the repository root is generated from this folder.

```
source/
  client-src/   game client (g_*.js + game_template.html), website (site_template.html), places.js
  exe/          CartbloxPlayer.exe (C++ / Win32 / WebView2) + icon, logo, manifest
  tools/        build_game.py, build_site.py, gen_rbxlx.js (places), gen_models.js (free models + plugin), thumbs.py
  art/          Cartblox logo and icon
```

## Requirements

- Node.js 18+ and Python 3 with Pillow (`pip install pillow`)
- For the exe: MinGW-w64 (`x86_64-w64-mingw32-g++`, works on Linux or MSYS2), the
  [webview](https://github.com/webview/webview) library, and Microsoft's `WebView2.h`
  (from the `Microsoft.Web.WebView2` NuGet package, `build/native/include`)

## Build

```sh
cd source
WEBVIEW_INCLUDE=/path/to/webview/core/include WEBVIEW2_INCLUDE=/path/to/webview2/include ./build.sh
```

This writes `client/game.html`, `client/places.js`, `client/models.js`, `client/three.min.js`, `Cartblox Website.html`,
`places/*.rbxlx`, `studio/` and (if the compiler paths are set) `CartbloxPlayer.exe`.

## Thumbnails

`client/thumbs.js` holds the website thumbnails. They are real renders of each place:

```sh
pip install playwright && python -m playwright install chromium
python3 tools/thumbs.py          # all places, or: python3 tools/thumbs.py 3
```

This needs a client `content` folder reachable at the path in `client/config.js` (run `CartbloxPlayer.exe` once).

## Adding a place

Add an entry to `PLACES` in `client-src/places.js` (it gets a `build(B)` function that places parts with
`B.part({...})`, `B.spawn()`, `B.truss()`, `B.brickWall()`, `B.tree()`, `B.bot()`), then run `./build.sh`
and `tools/thumbs.py <id>`.

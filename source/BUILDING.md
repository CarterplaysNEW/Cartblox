# Building Cartblox

Everything in the repository root is generated from this folder.

```
source/
  client-src/   game client (g_*.js + game_template.html), website (site_template.html), places.js
  exe/          CartbloxPlayer.exe (C++ / Win32 / WebView2) + icon, logo, manifest
  tools/        build_game.py, build_site.py, gen_rbxlx.js (places), gen_models.js (free models + plugin), thumbs.py,
                rbx2json.py (imports a real .rbxl/.rbxlx place), bcpal.json (every BrickColor)
  vendor/       fengari-web.patched.js (the Lua that runs imported places' scripts, patched to act like Lua 5.1)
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

## Imported places (7 to 10)

Crossroads, ROBLOX HQ, Person299's Minigames and Natural Disaster Survival are real places from an archive. Their
`.rbxlx` files are kept on your computer only (in `places/`, see `.gitignore`); the game reads the converted copies in
`client/places/rbx<id>.js`. To import another XML place, add it to `client-src/places.js` with `rbx: true`, then:

```sh
python3 tools/rbx2json.py ../places/Place11.rbxlx build/rbxplaces/rbx11.js 11 2015 "Place name" "Creator" "All Genres"
python3 tools/build_game.py
```

Binary `.rbxl` files need saving as XML first (in Studio: File > Save As, "Roblox XML Place Files").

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

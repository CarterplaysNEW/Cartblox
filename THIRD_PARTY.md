# Third-party code

| Component | Used for | License |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) r128 | 3D rendering (inlined in `client/game.html`; `client/three.min.js` draws the 3D avatars on the website) | MIT |
| [cannon-es](https://github.com/pmndrs/cannon-es) 0.20 | physics for loose bricks and ragdolls (inlined) | MIT |
| [Source Sans Pro](https://github.com/adobe-fonts/source-sans) via @fontsource | UI font fallback and website font (inlined) | SIL Open Font License 1.1 |
| [PeerJS](https://github.com/peers/peerjs) 1.5 | multiplayer connections (inlined in `client/game.html`); uses the free PeerJS cloud server | MIT |
| [Fengari](https://github.com/fengari-lua/fengari) | runs the Lua scripts of imported places (inlined; patched to print numbers like Lua 5.1) | MIT |
| [rbx-dom](https://github.com/rojo-rbx/rbx-dom) | the BrickColor table (names and colours) used for imported places | MIT |
| [webview](https://github.com/webview/webview) | native window for `CartbloxPlayer.exe` | MIT |
| Microsoft WebView2 SDK header (`WebView2.h`) | compile-time only; the WebView2 runtime ships with Windows | Microsoft WebView2 SDK license |

No Roblox client files are included. The client loads them at runtime from a `content` folder on your own computer.
The default R6 animation keyframes in `g_anims.js` (and so inside `client/game.html`) are Roblox's; they're there so characters animate like they did in 2015.

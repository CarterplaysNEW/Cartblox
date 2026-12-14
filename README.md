# Cartblox

A 2015-style brick game revival by **carter (mephone4s)**: a 2015 website, a launcher, a game client and Studio extras.

> Cartblox is a fan project. It is not affiliated with, endorsed by or connected to Roblox Corporation.
> This repository contains **no Roblox client files**. The game reads textures, sounds, fonts and meshes at runtime
> from a client `content` folder you already have on your own computer (see *Setup*). Without one it still runs,
> using plain stand-in textures. The one exception is `source/client-src/g_anims.js`: the pose numbers of the
> default R6 animations (about 10 KB), so characters move like they did in 2015.

## What's in here

| | |
|---|---|
| `Cartblox Website.html` | The 2015-style site: sign up / log in, games list (with a Year filter), game pages, Character (3D, body colors), Develop page |
| `CartbloxPlayer.exe` | Installer + launcher + the game window (native Win32 + WebView2) |
| `client/` | The game client (`game.html`), the places, thumbnails and free-model list |
| `places/` | Every game as a `.rbxlx` place file for Studio |
| `studio/` | **Cartblox Toolbox** Studio plugin and 23 free models (`studio/Free Models`) |
| `source/` | Source code for all of the above, and how to build it |

## Setup

1. Put this folder next to your old client folder, or edit `cartblox.ini`:
   - `ContentFolder`: the client's `content` folder (sounds, textures, sky, fonts)
   - `StudioExe`: your `RobloxStudioBeta.exe`
   - `Client2020Exe`: the 2020 client, used for games marked **2020** (default: `..\im back again\ver8\RobloxStudioBeta.exe`)
2. Double-click `CartbloxPlayer.exe` once. It installs Cartblox for your Windows account (no admin needed):
   it registers the `cartblox://` and `cartblox-studio://` links, writes `client/config.js`, and copies the
   Cartblox Toolbox plugin into Studio. Then it opens the website.
3. On the website, sign up (your account is saved in that browser only), pick a game and click **Play**.
   Your browser asks to open Cartblox. Click **Open** and tick *Always allow*.

### The announcement bar

The orange bar at the top of the website is set at the top of the site's script (search for `ALERT_TEXT` in
`Cartblox Website.html` / `index.html`). Put your Discord invite link in `DISCORD_URL` and the "Join the Discord"
link starts working.

## Playing

`Starting Cartblox...` → the game window → loading assets (0/250) → the 2015 loading screen → you're in.

| Key | |
|---|---|
| W A S D / arrows | move (Left/Right arrows turn the camera) |
| Space | jump (hold to keep jumping) |
| Right mouse drag | look around |
| Mouse wheel, I, O | zoom (all the way in = first person) |
| , . / PageUp PageDown | snap-turn 45° / tilt camera |
| Shift | Shift Lock (turn it on in *Esc → Game Settings*) |
| 1-9, click | equip gear, use it (double-click the sword to lunge) |
| / | chat |
| Tab | player list |
| Esc | Game Menu (Reset, Settings, Help, Screenshot, Record Video, Leave) |
| F9 / F11 / F12 | developer console / fullscreen / record video |

Screenshots go to `Pictures\Cartblox`, videos to `Videos\Cartblox`.

### Multiplayer

Every game has servers. The first person to open a game becomes its host, and everyone after them joins the same
server (the next one starts when it's full). There's nothing to set up: players find each other through
[PeerJS](https://peerjs.com)'s free public server, then connect straight to each other. You'll see each other walk
and animate, chat (bubbles too), fight with the gear, and the leaderboard counts everyone. If the host leaves, the
others reconnect and one of them takes over. The Guests only show up while you're on your own.

Because players connect to each other directly, other people in your server can see your IP address, like in most
peer-to-peer games. Add `&mp=0` to the game's address to play offline.

**Making servers:** there's no website you need to open. Servers are made automatically the moment someone clicks
Play. If you ever want your own matchmaking server instead of PeerJS's free one, run the free `peer` package
(`npx peer --port 9000`) on any host (Render.com's free plan works) and open games with `&mphost=your-host:443`.

### Years (2015 and 2020)

Every game shows the year of the client it runs in under its title. **2015** games run in the Cartblox 2015 client
(this one). **2020** games are opened by `CartbloxPlayer.exe` in your 2020 client (`Client2020Exe`). The browser can
only run the 2015 client. On the Games page, *Year* shows just the 2015 or just the 2020 games.

### How close to 2015 it is

- **Sky** is the default sky (`sky512`) from `PlatformContent\pc\textures\sky`, and the studs come straight from
  your client's `PlatformContent\pc\textures\studs.dds`.
- **Lighting** is a port of the engine's own part shader (`shaders/source/default.hlsl` and `plastic.hlsl` in the
  client folder): sun + outdoor ambient, the plastic shine, soft voxel shadows from a 4-stud light grid, and the round
  blob shadow under characters. The shine is worked out per pixel, so it's a soft spot that follows the camera, and
  its strength is matched against screenshots and a video of the Baseplate in your own Studio. Outlines are off.
- **ForceField** is the client's own effect: the `forcefield_glow` sprites and colour ramps from
  `content\textures\particles`, glowing around you while you're protected after spawning.
- **Moving** follows the 2015 Humanoid: you walk up anything 1.2 studs or lower (smoothly, no snap), climb trusses
  and ladders built out of bricks (rungs with gaps) without being pulled to the middle, and jumping off a ladder
  pushes you away from it. Holding Space keeps jumping.
- **Damage** flashes the red hurt overlay from the 2015 top bar, and the Backpack hotbar uses the BackpackScript
  layout (60px slots, blue equipped edge, SourceSans 14).
- **Animations** are Roblox's default R6 keyframe animations (walk, idle, jump, fall, climb, tool hold, slash, lunge),
  driven by a port of the Animate script, so they blend and time the same way.
- **Chat bubbles** follow the BubbleChat layout: white bubbles, SourceSans 24, older bubbles fade and lose their tail,
  and far-away players show a "..." bubble.
- **Camera and zoom** follow the 2015 CameraScript; the chat, top bar, menu and loading screen use the client's own
  bitmap font and images.

### Games

- **Carter's 2015 Place**: obby over lava, a truss and a brick ladder up the tower, a win pad, a house and loose bricks to push around
- **Baseplate**: the plain Studio baseplate template, good for checking the lighting
- **Brick Battle 2015**: Red vs Blue with sword, rocket launcher and slingshot, Guest bots, forts you can blow apart
- **Mega Fun Obby**: 12 stages with checkpoints, a spinner, a moving platform, trusses and wedges
- **Sunset Island Hangout**: sunset lighting, water you can swim in, a campfire and Guests who chat
- **Baseplate (2020)**: opens in the 2020 client

## Studio

- **Edit in Studio** on a game page opens that place (`places/PlaceN.rbxlx`) in your Studio.
- **Cartblox** toolbar → **Free Models** opens the Toolbox panel. Click a model to insert it
  (gear goes to StarterPack, scripts to ServerScriptService).
- Or right-click Workspace → *Insert from File* and pick something from `studio/Free Models`.

Free models: Classic Sword, Rocket Launcher, Slingshot, Superball, Speed Coil, Low Gravity Coil, Kill Brick,
Lava Floor, Leaderboard (KOs/WOs), Obby Kit, Teleporter Pair, Jump Pad, Speed Pad, Conveyor Belt, Spinner,
Disappearing Brick, Starter House, Classic Tree, Palm Tree, Campfire, Brick Fort, Team Spawns, Noob Dummy.

## Uninstall

*Settings → Apps → Cartblox → Uninstall*, or run `CartbloxPlayer.exe /uninstall`.

## Building from source

See [`source/BUILDING.md`](source/BUILDING.md). Third-party code and licenses: [`THIRD_PARTY.md`](THIRD_PARTY.md).

# Cartblox

A 2015-style brick game revival by **carter (mephone4s)**: a 2015 website, a launcher, a game client and Studio extras.

> Cartblox is a fan project. It is not affiliated with, endorsed by or connected to Roblox Corporation.
> This repository contains **no Roblox client files**. The game reads textures, sounds, fonts and meshes at runtime
> from a client `content` folder you already have on your own computer (see *Setup*), or from a `Cartblox content.zip`
> you load in the website's Settings (see *Roblox files in a browser or on a phone*). Without either it still runs,
> using plain stand-in textures. The one exception is `source/client-src/g_anims.js`: the pose numbers of the
> default R6 animations (about 10 KB), so characters move like they did in 2015.

## What's in here

| | |
|---|---|
| `Cartblox Website.html` | The 2015-style site: sign up / log in, games list (with a Year filter), game pages, Character (3D, body types and colors), Catalog (faces), Friends, Settings, Develop page. On phones it turns into the 2015 Roblox app |
| `CartbloxPlayer.exe` | Installer + launcher + the game window (native Win32 + WebView2) |
| `client/` | The game client (`game.html`), the places (`client/places/` has the imported ones), thumbnails and free-model list |
| `places/` | Every game as a `.rbxlx` place file for Studio |
| `studio/` | **Cartblox Toolbox** Studio plugin and 23 free models (`studio/Free Models`) |
| `server/` | The multiplayer server (runs on Render.com, see *Multiplayer*) |
| `source/` | Source code for all of the above, and how to build it |

## Setup

1. Put this folder next to your old client folder, or edit `cartblox.ini`:
   - `ContentFolder`: the client's `content` folder (sounds, textures, sky, fonts)
   - `StudioExe`: your `RobloxStudioBeta.exe`
   - `Content2020Folder`: the 2020 client's `content` folder, for games marked **2020** (default: `..\im back again\ver8\content`)
   - `Studio2020Exe`: the 2020 Studio, for **Edit in Studio** on 2020 games (default: `..\im back again\ver8\RobloxStudioBeta.exe`)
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
server (the next one starts when it's full). Players find each other through the **Cartblox server**
(`https://cartblox-server.onrender.com`, the code is in `server/`), then connect straight to each other. It's on
Render's free plan, so after about 15 minutes with nobody playing it goes to sleep, and the next person to join waits
up to a minute while it wakes ("Waking up the Cartblox server..."). If it can't be reached, the game uses
[PeerJS](https://peerjs.com)'s free public server instead. You'll see each other walk
and animate, chat (bubbles too), fight with the gear, and the leaderboard counts everyone. If the host leaves, the
others reconnect and one of them takes over. The Guests only show up while you're on your own.

Because players connect to each other directly, other people in your server can see your IP address, like in most
peer-to-peer games. Add `&mp=0` to the game's address to play offline.

**Game servers** are made automatically the moment someone clicks Play; you don't make them by hand. To move the
Cartblox server somewhere else: put `server/` on any Node host (`npm install`, `npm start`) and change `HOST` at the top
of `client-src/g_net.js`, or test one with `&mphost=your-host/peerjs` on the game's address.

### Phones and tablets (Android, iPhone)

Open the website on the phone (`https://carterplaysnew.github.io/Cartblox/`). It looks like the 2015 Roblox app:
green bar on Android, blue on iPhone, tabs along the bottom. **Play** starts the game right in the phone's browser
with the 2015 touch controls: thumbstick bottom left, jump button bottom right, drag to look around, pinch to zoom,
tap to use your gear. Phones can't read the client `content` folder on your computer, so on a phone the studs and
sky are drawn stand-ins and there are no sounds. Phone and computer players can play together.

### Roblox files in a browser or on a phone

`CartbloxPlayer.exe` reads the real textures, sounds and fonts from your client folders. A browser can't, so there's
**`Cartblox content.zip`** (made from your 2015 and 2020 clients: the studs, sky, sounds, fonts, UI pictures, tool
icons and cursors, 259 files, about 4 MB). On any device, open the website → **Settings** → **Load Cartblox
content.zip** and pick the file. It's kept in that browser, and from then on *Play in browser* and phones use the real
files instead of stand-ins. The zip is Roblox's content, so it's in `.gitignore`: send it to your friends yourself,
don't upload it to GitHub or post it.

### Catalog, faces and Friends

- **Catalog** (top bar): the Smile face, and **Upload a Face**: pick a square PNG (see-through background works
  best). It's cut to 128×128 and you're wearing it straight away, on the website's 3D avatar and in every game, and
  other players in your server see it too. Only faces for now. Faces are saved in that browser.
- The classic hats and gear are Roblox's own meshes and textures, which aren't in your client folders. If you get
  them from an archive (the `.mesh` and `.png` files), they can be added to the Catalog.
- **Friends**: type a username and click **Add Friend**. *Playing Now* lists everyone online and which game they're
  in (from the Cartblox server's `/online`), with a button to join them.

### Play in browser (BETA)

The blue button under **Play** runs the game in a browser tab instead of `CartbloxPlayer.exe`. Big games can take a
while to load that way.

### Years (2015 and 2020)

Every game shows the year of the client it runs in under its title, and the Games page has a *Year* filter.
**2015** games run in the 2015 client. **2020** games run in the **2020 client**, rebuilt from your 2020 client's own
CoreScripts (`ver8\content\scripts\CoreScripts`): the LoadingScript screen (dark grey, game name and "By creator",
the tilted Roblox logo spinning in the corner, a fade out), the Topbar icons (`ui/Menu/Hamburger.png`,
`ui/Chat/Chat.png`, `ui/Backpack/Backpack.png`), the Lua chat window that fades out after a few seconds, and smooth
SourceSans text. **Edit in Studio** on a 2020 game opens
your 2020 Studio.

### How close to 2015 it is

- **Sky** is the default sky (`sky512`) from `PlatformContent\pc\textures\sky`, and the studs come straight from
  your client's `PlatformContent\pc\textures\studs.dds`.
- **Lighting** is a port of the engine's own part shader (`shaders/source/default.hlsl` and `plastic.hlsl` in the
  client folder): sun + outdoor ambient, the plastic shine, soft voxel shadows from a 4-stud light grid, and the round
  blob shadow under characters. The shine is worked out per pixel, so it's a soft spot that follows the camera, and
  its strength is matched against screenshots and a video of the Baseplate in your own Studio. Outlines are off.
- **Ambient occlusion** is a port of `shaders/source/ssao.hlsl`: the soft darkening where parts meet and under your
  feet that the engine adds at high graphics on computers (8 sample pairs within 2 studs, two depth-aware blurs).
  It's on at graphics level 7 and up, off on phones like the real one. `&ssao=0` turns it off.
- **ForceField** is the client's own effect: the `forcefield_glow` bubble and colour ramps from
  `content\textures\particles`, glowing around you while you're protected after spawning, with the sparkles that
  swirl up from your feet coloured by `forcefield_vortex_color`.
- **Moving** follows the 2015 Humanoid: you walk up anything 1.2 studs or lower (smoothly, no snap), climb trusses
  and ladders built out of bricks (rungs with gaps) without being pulled to the middle, let go and you hang on,
  walk away from it to climb down, and jumping off pushes you away from it. Holding Space keeps jumping.
- **Body types**: Classic, Robloxian 2.0, Man and Woman (Character page), on the R6 rig.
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
- **Crossroads** (2006): the real place, with its HopperBin tools (Delete, Grab, Copy, Rocket, Slingshot, Wall)
- **ROBLOX HQ**: the real place
- **Person299's Minigames**: the real place, with Person299's admin commands
- **Natural Disaster Survival** (2020 client): the real place: rounds, random maps and disasters

The last four are real `.rbxl` places from an archive. Their scripts really run: Cartblox has a Lua 5.1 runtime
(Fengari) with the 2015 API (parts, Humanoids, tools and HopperBins, GUIs, sounds, BodyMovers, Touched, ClickDetectors,
leaderstats, Messages and Hints). Things the files need that aren't in your client folders (the classic tool meshes,
icons and sounds like `rocketlauncher.mesh` and `Rocket.png`, and anything loaded from roblox.com) are left out, the
same way the real client shows nothing for a file it can't load, so those tools show their names in the hotbar.
Person299's Minigames shows "HACKED BY XORCIST LOL UMAD?!" when you join: that's the welcome message someone typed
into its admin script before it was archived, not something Cartblox adds.

## Studio

- **Edit in Studio** on a game page opens that place (`places/PlaceN.rbxlx`) in your Studio. Places 7 to 10 are
  20 MB each, so they stay on your computer (`.gitignore`).
- **Cartblox** toolbar → **Free Models** opens the Toolbox panel. Click a model to insert it
  (gear goes to StarterPack, scripts to ServerScriptService).
- Or right-click Workspace → *Insert from File* and pick something from `studio/Free Models`.
- `studio/Classic Toolbox` has the 2005-2006 toolbox models you found, turned into files your Studio can open
  (Insert from File). They're Roblox-made, so they stay on your computer and aren't uploaded to GitHub.

Free models: Classic Sword, Rocket Launcher, Slingshot, Superball, Speed Coil, Low Gravity Coil, Kill Brick,
Lava Floor, Leaderboard (KOs/WOs), Obby Kit, Teleporter Pair, Jump Pad, Speed Pad, Conveyor Belt, Spinner,
Disappearing Brick, Starter House, Classic Tree, Palm Tree, Campfire, Brick Fort, Team Spawns, Noob Dummy.

## Uninstall

*Settings → Apps → Cartblox → Uninstall*, or run `CartbloxPlayer.exe /uninstall`.

## Building from source

See [`source/BUILDING.md`](source/BUILDING.md). Third-party code and licenses: [`THIRD_PARTY.md`](THIRD_PARTY.md).

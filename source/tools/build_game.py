import base64, json, struct, io, os, re, sys
from PIL import Image
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..")
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(SRC, "..")) + "/"
os.chdir(SRC)
os.makedirs(OUT + "client", exist_ok=True)

def durl(path, mime=None, conv=False):
    if conv:
        im = Image.open(path).convert('RGBA'); b = io.BytesIO(); im.save(b, 'PNG'); data = b.getvalue(); mime = 'image/png'
    else:
        data = open(path, 'rb').read()
        mime = mime or {'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'woff2': 'font/woff2'}[path.rsplit('.', 1)[1].lower()]
    return 'data:%s;base64,%s' % (mime, base64.b64encode(data).decode())
def img_durl(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

# every file the boot screen preloads from the Studio content folder
sounds = """action_falling action_footsteps_plastic action_get_up action_jump_land action_jump action_swim bass bfsl-minifigfoots1 bfsl-minifigfoots2 button clickfast collide electronicpingshort flashbulb grass grass2 grass3 grassstone grassstone2 grassstone3 hit ice ice2 ice3 icegrass icegrass2 icegrass3 icemetal icemetal2 icemetal3 icestone icestone2 icestone3 impact_bodyfall impact_explosion_01 impact_explosion_02 impact_explosion_03 Kerplunk metal metal2 metal3 metalgrass metalgrass2 metalgrass3 metalstone metalstone2 metalstone3 plasticgrass plasticgrass2 plasticgrass3 plasticice2 plasticice3 plasticmetal plasticmetal2 plasticmetal3 plasticplastic plasticplastic2 plasticplastic3 plasticstone plasticstone2 plasticstone3 snap splat stone stone2 stone3 switch SWITCH3 swoosh swordlunge swordslash unsheath uuhhh victory woodgrass woodgrass2 woodgrass3 woodice woodice2 woodice3 woodmetal woodmetal2 woodmetal3 woodplastic woodplastic2 woodplastic3 woodstone woodstone2 woodstone3 woodwood woodwood2 woodwood3""".split()
sounds = ["sounds/%s.mp3" % s for s in sounds] + ["sounds/Kid saying Ouch.mp3", "sounds/Rubber band sling shot.mp3", "sounds/Rubber band.mp3", "music/bass.wav", "music/ufofly.wav"]
tex = """advancedMove_joint.png advancedMove_keysOnly.png advancedMove_noJoint.png advancedMove.png advancedMoveResize.png advClosed-hand-no-weld.png advClosed-hand-weld.png advClosed-hand.png advCursor-default.png advCursor-openedHand.png advCursor-white.png AnchorCursor.png ArrowCursor.png ArrowCursorDecalDrag.png ArrowFarCursor.png BackgroundImage.png blackBkg_round.png blackBkg_square.png Blank.png BWGradient.png CameraTiltDown_dn.png CameraTiltDown_ds.png CameraTiltDown_ovr.png CameraTiltDown.png CameraTiltUp_dn.png CameraTiltUp_ds.png CameraTiltUp_ovr.png CameraTiltUp.png CameraZoomIn_dn.png CameraZoomIn_ds.png CameraZoomIn_ovr.png CameraZoomIn.png CameraZoomOut_dn.png CameraZoomOut_ds.png CameraZoomOut_ovr.png CameraZoomOut.png Chat_dn.png Chat_ds.png Chat.png chatBubble_bot_notify_bang.png chatBubble_bot_notify_dotDotDot.png chatBubble_bot_notify_money.png chatBubble_bot_notify_question.png chatBubble_bot_notifyGray_dotDotDot.png chatBubble_botBlue_bkg.png chatBubble_botBlue_notify_bkg.png chatBubble_botBlue_tail.png chatBubble_botBlue_tailRight.png chatBubble_botGreen_bkg.png chatBubble_botGreen_notify_bkg.png chatBubble_botGreen_tail.png chatBubble_botGreen_tailRight.png chatBubble_botRed_bkg.png chatBubble_botRed_notify_bkg.png chatBubble_botRed_tail.png chatBubble_botRed_tailRight.png chatBubble_white_bkg.png chatBubble_white_notify_bkg.png chatBubble_white_tail.png Clone.png CloneCursor.png CloneDownCursor.png CloneOverCursor.png dirt.jpg DragCursor.png DropperCursor.png Exit_dn.png Exit_ovr.png Exit.png explosion.png face.png FillCursor.png FlagCursor.png FlatCursor.png GameTool.png GrabCursor.png GrabRotateCursor.png Grass_Texture.jpg GunCursor.png HammerCursor.png HammerDownCursor.png HammerOverCursor.png HingeCursor.png LockCursor.png lua.png MaterialCursor.png MissingCursor.png MotorCursor.png MouseLockedCursor.png ResizeCursor.png Roblox-loading-glow.png Roblox-loading-glow@2x.png Roblox-loading@2x.png roblox-logo.png RustGradient.png script.png Smoke.png spark.png sparkle.png SpawnCursor.png SpawnLocation.png UnAnchorCursor.png UnlockCursor.png WeldCursor.png wrench.png loading/loadingTexture.png loading/loadingvignette.png loading/robloxlogo.png""".split()
tex = ["textures/" + t for t in tex]
sky = ["sky/" + s for s in "lensflare.jpg moon-alpha.jpg moon.jpg null_plainsky512_bk.jpg null_plainsky512_ft.jpg null_plainsky512_lf.jpg null_plainsky512_rt.jpg null_plainsky512_up.jpg skyspheremap.jpg sun-rays.jpg sun.jpg".split()]
ui = ['textures/ui/' + u for u in 'Menu/Hamburger@2x.png Menu/HamburgerDown.png Chat/Chat.png Chat/ChatDown@2x.png Backpack/Backpack@2x.png Backpack/Backpack_Down@2x.png btn_newGrey.png btn_newGreyGlow.png btn_newBlue.png btn_newBlueGlow.png CloseButton.png icon_BC-16.png DPadSheet.png'.split()]
binary = ['fonts/fonts.dds', 'fonts/SourceSans.font', 'fonts/SourceSansBold.font', 'fonts/Arial.font', 'fonts/ArialBold.font'] + ['fonts/%s.mesh' % m for m in ['head', 'torso', 'leftarm', 'rightarm', 'leftleg', 'rightleg']] + ['PlatformContent/pc/textures/sky/sky512_%s.tex' % f for f in ['rt', 'lf', 'up', 'dn', 'bk', 'ft']] + ['PlatformContent/pc/textures/studs.dds'] + ['textures/particles/forcefield_%s.dds' % f for f in ['glow_main', 'glow_alpha', 'glow_color', 'vortex_color']]
ASSETS = binary + sky + tex + ui + sounds

fonts = ''
for w in [300, 400, 600, 700]:
    fonts += "@font-face{font-family:'Source Sans Pro';font-style:normal;font-weight:%d;src:url(%s) format('woff2');}\n" % (w, durl('node_modules/@fontsource/source-sans-pro/files/source-sans-pro-latin-%d-normal.woff2' % w))

logo = durl('art/logo.png')
icon64 = Image.open('art/icon256.png').resize((64, 64), Image.LANCZOS)
ICON = img_durl(icon64)

JSFILES = ['pack.js', 'g_core.js', 'g_2020.js', 'g_boot.js', 'g_light.js', 'g_world.js', 'g_anims.js', 'g_bodies.js', 'g_humanoid.js', 'g_tools.js', 'g_ui.js', 'g_net.js', 'g_touch.js',
           'g_rbx.js', 'g_rbxworld.js', 'g_lua.js', 'g_rbxapi.js', 'g_rbxrt.js', 'g_main.js']
js = '\n'.join(open('client-src/' + f).read() for f in JSFILES)
# every BrickColor (from rbx-dom), for places imported from .rbxl files
pal = {int(k): v for k, v in json.load(open('tools/bcpal.json')).items()}
js = js.replace('%%RBXPAL%%', json.dumps(pal, separators=(',', ':')))
html = open('client-src/game_template.html').read()
rep = {'%%FONTS%%': fonts, '%%LOGO%%': logo, '%%ICON%%': ICON, '%%THREE%%': open('node_modules/three/build/three.min.js').read(),
       '%%CANNON%%': open('build/cannon.iife.js').read(), '%%PEERJS%%': open('node_modules/peerjs/dist/peerjs.min.js').read().replace('//# sourceMappingURL=peerjs.min.js.map', ''), '%%FENGARI%%': open('vendor/fengari-web.patched.js').read(), '%%ASSETS%%': json.dumps(ASSETS), '%%GAMEJS%%': js}
for k, v in rep.items():
    assert k in html, k
    html = html.replace(k, v.replace('\\', '\\\\') if False else v)
open(OUT + 'client/game.html', 'w').write(html)
open(OUT + 'client/places.js', 'w').write(open('client-src/places.js').read())
# imported places (made by tools/rbx2json.py into build/rbxplaces) go to client/places/rbx<id>.js
if os.path.isdir('build/rbxplaces'):
    os.makedirs(OUT + 'client/places', exist_ok=True)
    for f in os.listdir('build/rbxplaces'):
        open(OUT + 'client/places/' + f, 'w').write(open('build/rbxplaces/' + f).read())
json.dump({'logo': logo, 'icon': ICON, 'fonts': fonts}, open('build/site_assets.json', 'w'))
print('game.html', len(html) // 1024, 'KB;', len(ASSETS), 'assets')

import asyncio, base64, json
from playwright.async_api import async_playwright
import os
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GAME = ROOT.replace(os.sep, '/') + '/client/game.html'
if not GAME.startswith('/'): GAME = '/' + GAME
PIDS=[int(x) for x in __import__("sys").argv[1:]] or [1,2,3,4,5,6,7,8,9,10]
async def main():
    import os
    out = {}
    try:
        t=open(os.path.join(ROOT, 'client', 'thumbs.js')).read(); out={int(k):v for k,v in json.loads(t[t.index('{'):t.rindex('}')+1]).items()}
    except Exception as e: print('fresh', e)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--allow-file-access-from-files"])
        for pid in PIDS:
            pg = await b.new_page(viewport={"width":768,"height":432}, device_scale_factor=1)
            errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(f"file://" + GAME + "?placeId=" + str(pid) + "&thumb=1")
            await pg.wait_for_function("window.__thumb", timeout=120000)
            d = await pg.evaluate("window.__thumb")
            out[pid] = d
            
            print(pid, len(d)//1024, 'KB', errs[:3])
            await pg.close()
        await b.close()
    open(os.path.join(ROOT, 'client', 'thumbs.js'),'w').write('window.CARTBLOX_THUMBS = ' + json.dumps(out) + ';\n')
asyncio.run(main())

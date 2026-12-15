import json
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(HERE, '..'))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '..') + '/'
A = json.load(open('build/site_assets.json'))
h = open('client-src/site_template.html').read()
for k, v in {'%%FONTS%%': A['fonts'], '%%LOGO%%': A['logo'], '%%ICON%%': A['icon'], '%%BODIES%%': open('client-src/g_bodies.js').read(), '%%PACK%%': open('client-src/pack.js').read()}.items():
    assert k in h, k; h = h.replace(k, v)
assert '%%' not in h.replace('100%%','')
open(OUT + 'Cartblox Website.html', 'w').write(h)
# the website draws your character in 3D with the same three.js the game uses
os.makedirs(OUT + 'client', exist_ok=True)
open(OUT + 'client/three.min.js', 'w').write(open('node_modules/three/build/three.min.js').read())
print('site', len(h) // 1024, 'KB')

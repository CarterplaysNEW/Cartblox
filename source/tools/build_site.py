import json
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.join(HERE, '..'))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '..') + '/'
A = json.load(open('build/site_assets.json'))
h = open('client-src/site_template.html').read()
for k, v in {'%%FONTS%%': A['fonts'], '%%LOGO%%': A['logo'], '%%ICON%%': A['icon']}.items():
    assert k in h, k; h = h.replace(k, v)
assert '%%' not in h.replace('100%%','')
open(OUT + 'Cartblox Website.html', 'w').write(h)
print('site', len(h) // 1024, 'KB')

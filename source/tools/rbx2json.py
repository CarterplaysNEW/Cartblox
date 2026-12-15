"""Convert an XML .rbxl/.rbxlx place into Cartblox's place format (a JS file that sets window.RBXPLACE).
usage: rbx2json.py in.rbxl out.js id year name creator genre"""
import sys, json, math, re
import xml.etree.ElementTree as ET

src, out, pid, year, pname, creator, genre = sys.argv[1:8]
root = ET.parse(src).getroot()

SKIP_PROPS = re.compile(r'(Param[AB]|SurfaceInput|^archivable$|^Cullable$|^DraggingV1$|^CastsShadows$|^Controller|^Elasticity$|^Friction$|'
                        r'^FormFactor$|^formFactorRaw$|^PhysicalConfigData$|^AttributesSerialize$|^Tags$|^SourceAssetId$|^ScriptGuid$|'
                        r'^LinkedSource$|^RotVelocity$|^Velocity$|^CustomPhysicalProperties$|^CollisionGroupId$|^RootPriority$|^Massless$|'
                        r'^LastUpdated$|^DefinesCapabilities$|^Sandboxed$|^NeedsPivotMigration$|^ModelMeshCFrame$|^ModelMeshData$|^ModelMeshSize$|'
                        r'^WorldPivotData$|^Capabilities$|^ModelStreamingMode$|^LevelOfDetail$|^ScaledSize$|^HistoryId$|^UniqueId$)')
SKIP_CLASSES = {'CoreGui', 'StudioData', 'RenderHooksService', 'NetworkClient', 'Visit', 'HttpService', 'InsertService', 'Selection',
                'ServerScriptService_', 'PluginGuiService', 'TestService', 'VirtualInputManager', 'ChangeHistoryService', 'CSGDictionaryService',
                'NonReplicatedCSGDictionaryService', 'LuaWebService', 'ProcessInstancePhysicsService', 'TimerService', 'CookiesService',
                'GamePassService', 'ContentProvider', 'Debris', 'Instance'}
NAME_FIX = {'size': 'Size', 'shape': 'Shape', 'archivable': 'Archivable', 'Color3uint8': 'Color', 'style': 'Style'}
SURF = ['TopSurface', 'BottomSurface', 'FrontSurface', 'BackSurface', 'LeftSurface', 'RightSurface']

def r(x, d=4):
    v = round(float(x), d)
    return int(v) if v == int(v) else v

def num(e, n):
    c = e.find(n); return float(c.text) if c is not None and c.text else 0.0

def parse(p):
    t = p.tag; tx = p.text or ''
    if t in ('string', 'ProtectedString'): return tx
    if t == 'bool': return tx.strip() == 'true'
    if t in ('int', 'int64'): return int(float(tx or 0))
    if t in ('float', 'double'):
        v = tx.strip().upper()
        if v in ('INF', '+INF'): return 1e300
        if v == '-INF': return -1e300
        if v == 'NAN': return 0
        return r(tx, 5)
    if t == 'token': return {'E': int(tx or 0)}
    if t == 'BrickColor': return {'BC': int(tx or 194)}
    if t == 'Vector3': return {'V3': [r(num(p, 'X')), r(num(p, 'Y')), r(num(p, 'Z'))]}
    if t == 'Vector2': return {'V2': [r(num(p, 'X')), r(num(p, 'Y'))]}
    if t in ('CoordinateFrame', 'CFrame', 'OptionalCoordinateFrame'):
        q = p.find('CFrame') if t == 'OptionalCoordinateFrame' else p
        if q is None: return None
        return {'CF': [r(num(q, k), 4 if k in 'XYZ' else 5) for k in ['X', 'Y', 'Z', 'R00', 'R01', 'R02', 'R10', 'R11', 'R12', 'R20', 'R21', 'R22']]}
    if t == 'Color3':
        if p.find('R') is not None: return {'C3': [r(num(p, 'R'), 4), r(num(p, 'G'), 4), r(num(p, 'B'), 4)]}
        v = int(tx or 0) & 0xFFFFFF
        return {'C3': [r(((v >> 16) & 255) / 255, 4), r(((v >> 8) & 255) / 255, 4), r((v & 255) / 255, 4)]}
    if t == 'Color3uint8':
        v = int(tx or 0) & 0xFFFFFF
        return {'C3': [r(((v >> 16) & 255) / 255, 4), r(((v >> 8) & 255) / 255, 4), r((v & 255) / 255, 4)]}
    if t == 'UDim2':
        return {'U2': [r(num(p, 'XS'), 4), int(num(p, 'XO')), r(num(p, 'YS'), 4), int(num(p, 'YO'))]}
    if t == 'Content':
        u = p.find('url'); return (u.text or '') if u is not None else ''
    if t == 'Ref': return {'R': tx} if tx and tx != 'null' else None
    if t == 'NumberRange':
        a = tx.split(); return {'NR': [r(a[0]), r(a[1] if len(a) > 1 else a[0])]} if a else None
    return None   # BinaryString, sequences, etc.

refs_used = set()
for p in root.iter('Ref'):
    if p.text and p.text != 'null': refs_used.add(p.text)

stats = {'inst': 0, 'parts': 0, 'scripts': 0}
def conv(it):
    cls = it.get('class')
    if cls in SKIP_CLASSES: return None
    props = {}
    P = it.find('Properties')
    if P is not None:
        for p in P:
            n = p.get('name')
            if not n or SKIP_PROPS.search(n): continue
            v = parse(p)
            if v is None or v == '':
                if n == 'Source': props['Source'] = ''
                continue
            n = NAME_FIX.get(n, n)
            if n == 'BrickColor' and isinstance(v, int): v = {'BC': v}
            props[n] = v
    # parts: surfaces into one array, drop the per-face props
    if 'TopSurface' in props or 'Size' in props and 'CFrame' in props:
        srf = []
        for s in SURF:
            v = props.pop(s, None)
            srf.append(v['E'] if isinstance(v, dict) else (0 if v is None else v))
        props['Srf'] = srf
        stats['parts'] += 1
    if cls in ('Script', 'LocalScript', 'ModuleScript'): stats['scripts'] += 1
    ref = it.get('referent')
    kids = [k for k in (conv(c) for c in it.findall('Item')) if k is not None]
    stats['inst'] += 1
    o = [cls, props, kids]
    if ref in refs_used: o.append(ref)
    return o

tree = [k for k in (conv(c) for c in root.findall('Item')) if k is not None]
data = {'id': int(pid), 'year': int(year), 'name': pname, 'creator': creator, 'genre': genre, 'tree': tree}
js = 'window.RBXPLACE=' + json.dumps(data, separators=(',', ':')) + ';\n'
open(out, 'w').write(js)
print(out, len(js) // 1024, 'KB', stats)

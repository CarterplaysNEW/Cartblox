/* ================= parts of an imported place in the world: drawing, collision, physics =================
   Every BasePart under Workspace gets a record (inst.wp) shaped like the built-in places' parts, so the
   Humanoid's collision, the light grid, explosions and tools treat them the same:
     min/max (world box), shape ('Block', 'Wedge' + rise, 'Truss', 'Spawn', or 'Poly' for turned parts),
     poly = corners and face normals for anything not lined up with the world. */

/* ---------- a grid of 16-stud cells, so the Humanoid only looks at nearby parts ---------- */
World.CELL = 16;
World.grid = new Map(); World.bigs = []; World._stamp = 1;
World.gridAdd = function (p) {
  if (p.gridCells) World.gridRemove(p);
  var C = World.CELL, x0 = Math.floor(p.min.x / C), x1 = Math.floor(p.max.x / C), y0 = Math.floor(p.min.y / C), y1 = Math.floor(p.max.y / C), z0 = Math.floor(p.min.z / C), z1 = Math.floor(p.max.z / C);
  if (p.move || (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 200) { p.gridCells = 'big'; World.bigs.push(p); return; }
  var cells = p.gridCells = [];
  for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) {
    var k = x + ',' + y + ',' + z, a = World.grid.get(k);
    if (!a) World.grid.set(k, a = []);
    a.push(p); cells.push(a);
  }
};
World.gridRemove = function (p) {
  if (!p.gridCells) return;
  if (p.gridCells === 'big') { var i = World.bigs.indexOf(p); if (i >= 0) World.bigs.splice(i, 1); }
  else p.gridCells.forEach(function (a) { var j = a.indexOf(p); if (j >= 0) a.splice(j, 1); });
  p.gridCells = null;
};
/* solids touching the box (x0..x1, y0..y1, z0..z1) */
World.query = function (x0, y0, z0, x1, y1, z1, out) {
  out = out || []; var C = World.CELL, st = ++World._stamp;
  for (var i = 0; i < World.bigs.length; i++) { var b = World.bigs[i]; if (b.solid && b._st !== st) { b._st = st; out.push(b); } }
  var cx0 = Math.floor(x0 / C), cx1 = Math.floor(x1 / C), cy0 = Math.floor(y0 / C), cy1 = Math.floor(y1 / C), cz0 = Math.floor(z0 / C), cz1 = Math.floor(z1 / C);
  for (var x = cx0; x <= cx1; x++) for (var y = cy0; y <= cy1; y++) for (var z = cz0; z <= cz1; z++) {
    var a = World.grid.get(x + ',' + y + ',' + z); if (!a) continue;
    for (var j = 0; j < a.length; j++) { var p = a[j]; if (p.solid && p._st !== st) { p._st = st; out.push(p); } }
  }
  return out;
};
World.addSolid = function (p) { p.solid = true; World.solids.push(p); World.gridAdd(p); };
World.removeSolid = function (p) {
  p.solid = false; var i = World.solids.indexOf(p); if (i >= 0) World.solids.splice(i, 1);
  World.gridRemove(p);
};

/* ---------- ray against parts: grid walk + slab test in each part's own space (fast on 8000-part maps) ---------- */
var _rayInv = new THREE.Matrix4(), _ro = new THREE.Vector3(), _rd = new THREE.Vector3();
function rayPart(p, o, d, far) {
  // box in the part's local space (turned parts), or the world box
  var lo, hi, ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z, inv = null;
  if (p.cf && p.shape === 'Poly') {
    inv = _rayInv.copy(p.cf).invert();
    _ro.copy(o).applyMatrix4(inv); _rd.copy(d).transformDirection(inv);
    ox = _ro.x; oy = _ro.y; oz = _ro.z; dx = _rd.x; dy = _rd.y; dz = _rd.z;
    lo = [-p.hs.x, -p.hs.y, -p.hs.z]; hi = [p.hs.x, p.hs.y, p.hs.z];
  } else { lo = [p.min.x, p.min.y, p.min.z]; hi = [p.max.x, p.max.y, p.max.z]; }
  var t0 = 0, t1 = far, ax = -1, sgn = 0, O = [ox, oy, oz], D = [dx, dy, dz];
  for (var a = 0; a < 3; a++) {
    if (Math.abs(D[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) return null; continue; }
    var ta = (lo[a] - O[a]) / D[a], tb = (hi[a] - O[a]) / D[a], s = -1;
    if (ta > tb) { var tt = ta; ta = tb; tb = tt; s = 1; }
    if (ta > t0) { t0 = ta; ax = a; sgn = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (ax < 0) return null;            // started inside
  var n = new THREE.Vector3(); n.setComponent(ax, sgn);
  if (inv) n.transformDirection(p.cf);
  return { distance: t0, normal: n };
}
World.raycastParts = function (origin, dir, far, ignore) {
  var C = World.CELL, best = null, st = ++World._stamp, d = dir.clone().normalize();
  function test(p) {
    if (p._st === st) return; p._st = st;
    if (!p.solid || (ignore && ignore(p))) return;
    var h = rayPart(p, origin, d, far);
    if (h && (!best || h.distance < best.distance)) { best = h; best.part = p; }
  }
  World.bigs.forEach(test);
  // walk the cells along the ray
  var steps = Math.ceil(far / (C * 0.5)) + 1, P = new THREE.Vector3();
  for (var i = 0; i <= steps; i++) {
    var t = Math.min(far, i * C * 0.5);
    if (best && t > best.distance + C) break;
    P.copy(origin).addScaledVector(d, t);
    var cx = Math.floor(P.x / C), cy = Math.floor(P.y / C), cz = Math.floor(P.z / C);
    for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) for (var oz = -1; oz <= 1; oz++) {
      var a = World.grid.get((cx + ox) + ',' + (cy + oy) + ',' + (cz + oz));
      if (a) for (var j = 0; j < a.length; j++) test(a[j]);
    }
  }
  if (!best) return null;
  best.point = origin.clone().addScaledVector(d, best.distance);
  best.object = best.part.mesh || null; best.face = { normal: best.normal };
  return best;
};

/* ---------- convex shapes for turned parts: the Humanoid's box against them (separating axes) ---------- */
function polyOf(cf, hs, kind) {
  var e = cf.elements, c = new THREE.Vector3(e[12], e[13], e[14]);
  var ax = [new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[4], e[5], e[6]), new THREE.Vector3(e[8], e[9], e[10])];
  var local;
  if (kind === 'wedge') local = [[-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
  else if (kind === 'cwedge') local = [[-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, -1]];
  else local = [[-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]];
  var verts = local.map(function (l) { return c.clone().addScaledVector(ax[0], l[0] * hs.x).addScaledVector(ax[1], l[1] * hs.y).addScaledVector(ax[2], l[2] * hs.z); });
  var normals = [ax[0], ax[1], ax[2]];
  if (kind === 'wedge') normals.push(new THREE.Vector3().addScaledVector(ax[1], hs.z).addScaledVector(ax[2], -hs.y).normalize());
  if (kind === 'cwedge') {
    normals.push(new THREE.Vector3().addScaledVector(ax[1], hs.x).addScaledVector(ax[0], hs.y).normalize());
    normals.push(new THREE.Vector3().addScaledVector(ax[1], hs.z).addScaledVector(ax[2], hs.y).normalize());
  }
  return { verts: verts, normals: normals, c: c };
}
var _AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
/* smallest push (along an axis) that gets the box out of the shape, or null */
function boxVsPoly(bc, bh, poly) {
  var best = null, axes = _AX.concat(poly.normals);
  for (var i = 0; i < axes.length; i++) {
    var n = axes[i], r = Math.abs(n.x) * bh.x + Math.abs(n.y) * bh.y + Math.abs(n.z) * bh.z, c = n.dot(bc);
    var mn = 1e9, mx = -1e9;
    for (var j = 0; j < poly.verts.length; j++) { var d = n.dot(poly.verts[j]); if (d < mn) mn = d; if (d > mx) mx = d; }
    var o1 = (c + r) - mn, o2 = mx - (c - r);
    if (o1 <= 0 || o2 <= 0) return null;
    var o = Math.min(o1, o2), s = o1 < o2 ? -1 : 1;
    if (!best || o < best.o) best = { o: o, n: n.clone().multiplyScalar(s) };
  }
  return best;
}
Humanoid.prototype.polys = function () {
  var pos = this.pos, list = this.near || World.solids, bc = new THREE.Vector3(), bh = new THREE.Vector3(HX, HY, HZ);
  for (var pass = 0; pass < 2; pass++) for (var i = 0; i < list.length; i++) {
    var s = list[i]; if (s.shape !== 'Poly' && s.shape !== 'PolyBall') continue;
    if (!(pos.x + HX > s.min.x && pos.x - HX < s.max.x && pos.y + HY > s.min.y && pos.y - HY < s.max.y && pos.z + HZ > s.min.z && pos.z - HZ < s.max.z)) continue;
    bc.set(pos.x, pos.y, pos.z);
    var hit;
    if (s.shape === 'PolyBall') {
      var cl = new THREE.Vector3(clamp(s.c.x, pos.x - HX, pos.x + HX), clamp(s.c.y, pos.y - HY, pos.y + HY), clamp(s.c.z, pos.z - HZ, pos.z + HZ));
      var dv = cl.sub(s.c), dl = dv.length(); if (dl >= s.r) continue;
      hit = { o: s.r - dl, n: dl > 1e-6 ? dv.multiplyScalar(1 / dl) : new THREE.Vector3(0, 1, 0) };
    } else hit = boxVsPoly(bc, bh, s.poly);
    if (!hit) continue;
    var n = hit.n;
    if (n.y > 0.55) {                    // something to stand on (a slope or a top)
      var up = hit.o / n.y;
      if (up > STEP_UP + 0.6 && !(this.prev.y - HY > s.max.y - 0.5)) { var hn = Math.hypot(n.x, n.z) || 1; pos.x += n.x / hn * hit.o; pos.z += n.z / hn * hit.o; this.blocked = true; continue; }
      pos.y += up + SKIN; if (this.vel.y < 0) this.vel.y = 0; this.ground = s;
    } else if (n.y < -0.55) {            // a ceiling
      pos.addScaledVector(n, hit.o + SKIN); if (this.vel.y > 0) this.vel.y = 0;
    } else {                              // a wall
      pos.addScaledVector(n, hit.o + SKIN); this.blocked = true;
    }
  }
};

/* ---------- drawing ---------- */
var RbxWorld = {
  CHUNK: 128, batches: {}, building: null, mats: {}, recs: [], texCache: {},
  // surface type -> tile of studs.dds: Studs 0, Weld 4, Inlet 8, Universal 12 (Smooth, Glue, Hinge, Motor: none)
  TILE: { 3: 'studs', 2: 'weld', 4: 'inlet', 5: 'univ' },
  mat: function (tile, t, refl) {
    var k = tile + '|' + t; if (RbxWorld.mats[k]) return RbxWorld.mats[k];
    var T = World.T, map = tile ? T[tile] : null, p = { vertexColors: true, color: new THREE.Color(map ? 2 : 1, map ? 2 : 1, map ? 2 : 1) };
    if (map) { p.map = map; var nm = tile === 'studs' ? T.studsN : tile === 'inlet' ? T.inletN : null; if (nm) { p.normalMap = nm; p.normalScale = new THREE.Vector2(1, -1); } }
    if (t > 0) { p.transparent = true; p.opacity = 1 - t; p.depthWrite = t < 0.5; }
    return (RbxWorld.mats[k] = RBX.mat(new THREE.MeshPhongMaterial(p)));
  },
  tBucket: function (t) { return t <= 0.02 ? 0 : t >= 0.98 ? 1 : Math.round(t * 20) / 20; }
};

/* what to draw for a part: kind, size, colour, the mesh child if any */
RbxWorld.look = function (inst) {
  var cls = inst.ClassName, size = inst.get('Size'), shape = inst.get('Shape'), kind = 'box';
  if (cls === 'WedgePart') kind = 'wedge';
  else if (cls === 'CornerWedgePart') kind = 'cwedge';
  else if (cls === 'TrussPart') kind = 'truss';
  else if (cls === 'Terrain') kind = 'none';
  else if (shape === 0) kind = 'ball';
  else if (shape === 2) kind = 'cyl';
  var m = inst.findIsA('DataModelMesh'), scale = null, offset = null, meshTex = null, vcol = null;
  if (m) {
    scale = m.get('Scale'); offset = m.get('Offset');
    if (m.ClassName === 'SpecialMesh' || m.ClassName === 'FileMesh') {
      var mt = m.ClassName === 'FileMesh' ? 5 : m.get('MeshType');
      kind = { 0: 'head', 1: 'box', 2: 'wedge', 3: 'sphere', 4: 'cyl', 5: 'file', 6: 'mbox', 7: 'wedge', 8: 'wedge', 9: 'wedge', 10: 'wedge', 11: 'cwedge' }[mt] || 'mbox';
      if (kind === 'file') { var id = m.get('MeshId') || ''; kind = /^rbxasset:\/\//i.test(id) ? 'file' : 'remote'; }
      vcol = m.get('VertexColor'); meshTex = m.get('TextureId');
    } else if (m.ClassName === 'BlockMesh') kind = 'mbox';
    else if (m.ClassName === 'CylinderMesh') kind = 'ycyl';
  }
  var col = inst.P.Color instanceof THREE.Color ? inst.P.Color.clone() : inst.get('BrickColor').color();
  if (vcol && (vcol.x !== 1 || vcol.y !== 1 || vcol.z !== 1) && (!meshTex)) col.multiply(new THREE.Color(vcol.x, vcol.y, vcol.z));
  return { kind: kind, size: size, scale: scale, offset: offset, col: col, mesh: m, t: clamp(inst.get('Transparency') || 0, 0, 1) };
};

/* geometry of a part in its own space, split by surface: { key: {pos, nor, uv} } */
RbxWorld.parts = function (inst, L) {
  var out = {}, S = L.size, sx = S.x, sy = S.y, sz = S.z;
  function grp(tile) { return out[tile || ''] || (out[tile || ''] = { pos: [], nor: [], uv: [] }); }
  function quad(g, a, b, c, d, n, su, sv) {
    // a b c d counter-clockwise seen from outside; uv: 1 unit = 2 studs, like the studs.dds tile
    g.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (var i = 0; i < 6; i++) g.nor.push(n[0], n[1], n[2]);
    g.uv.push(0, 0, su / 2, 0, su / 2, sv / 2, 0, 0, su / 2, sv / 2, 0, sv / 2);
  }
  function tri(g, a, b, c, n) {
    g.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (var i = 0; i < 3; i++) g.nor.push(n[0], n[1], n[2]);
    g.uv.push(0, 0, 0.5, 0, 0.5, 0.5);
  }
  function addGeo(geo, sxx, syy, szz, ox, oy, oz) {
    var g = grp(''), ng = geo.index ? geo.toNonIndexed() : geo;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    var p = ng.attributes.position.array, n = ng.attributes.normal.array;
    for (var i = 0; i < p.length; i += 3) {
      g.pos.push(p[i] * sxx + (ox || 0), p[i + 1] * syy + (oy || 0), p[i + 2] * szz + (oz || 0));
      var nx = n[i] / (sxx || 1), ny = n[i + 1] / (syy || 1), nz = n[i + 2] / (szz || 1), l = Math.hypot(nx, ny, nz) || 1;
      g.nor.push(nx / l, ny / l, nz / l); g.uv.push(0, 0);
    }
  }
  var srf = inst.P.Srf || [3, 4, 0, 0, 0, 0], tile = function (i) { return RbxWorld.TILE[srf[i]] || ''; };
  var x = sx / 2, y = sy / 2, z = sz / 2, k = L.kind;
  if (L.scale && (k === 'mbox' || k === 'sphere' || k === 'cyl' || k === 'ycyl' || k === 'head' || k === 'wedge' || k === 'cwedge')) { x *= L.scale.x; y *= L.scale.y; z *= L.scale.z; }
  var ox = L.offset ? L.offset.x : 0, oy = L.offset ? L.offset.y : 0, oz = L.offset ? L.offset.z : 0;
  if (k === 'box' || k === 'mbox') {
    var plain = k === 'mbox';
    var T = function (i) { return plain ? '' : tile(i); };
    // Roblox faces: Top +Y, Bottom -Y, Front -Z, Back +Z, Left -X, Right +X
    quad(grp(T(0)), [-x + ox, y + oy, z + oz], [x + ox, y + oy, z + oz], [x + ox, y + oy, -z + oz], [-x + ox, y + oy, -z + oz], [0, 1, 0], sx, sz);
    quad(grp(T(1)), [-x + ox, -y + oy, -z + oz], [x + ox, -y + oy, -z + oz], [x + ox, -y + oy, z + oz], [-x + ox, -y + oy, z + oz], [0, -1, 0], sx, sz);
    quad(grp(T(2)), [x + ox, -y + oy, -z + oz], [-x + ox, -y + oy, -z + oz], [-x + ox, y + oy, -z + oz], [x + ox, y + oy, -z + oz], [0, 0, -1], sx, sy);
    quad(grp(T(3)), [-x + ox, -y + oy, z + oz], [x + ox, -y + oy, z + oz], [x + ox, y + oy, z + oz], [-x + ox, y + oy, z + oz], [0, 0, 1], sx, sy);
    quad(grp(T(4)), [-x + ox, -y + oy, -z + oz], [-x + ox, -y + oy, z + oz], [-x + ox, y + oy, z + oz], [-x + ox, y + oy, -z + oz], [-1, 0, 0], sz, sy);
    quad(grp(T(5)), [x + ox, -y + oy, z + oz], [x + ox, -y + oy, -z + oz], [x + ox, y + oy, -z + oz], [x + ox, y + oy, z + oz], [1, 0, 0], sz, sy);
  } else if (k === 'wedge') {
    var sl = new THREE.Vector3(0, z, -y).normalize();
    quad(grp(tile(1)), [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0], sx, sz);
    quad(grp(tile(3)), [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1], sx, sy);
    quad(grp(tile(0)), [x, -y, -z], [-x, -y, -z], [-x, y, z], [x, y, z], [0, sl.y, sl.z], sx, Math.hypot(sy, sz));
    tri(grp(''), [-x, -y, -z], [-x, -y, z], [-x, y, z], [-1, 0, 0]);
    tri(grp(''), [x, -y, z], [x, -y, -z], [x, y, z], [1, 0, 0]);
  } else if (k === 'cwedge') {
    quad(grp(tile(1)), [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0], sx, sz);
    tri(grp(''), [x, -y, z], [x, -y, -z], [x, y, -z], [1, 0, 0]);
    tri(grp(''), [x, -y, -z], [-x, -y, -z], [x, y, -z], [0, 0, -1]);
    var n1 = new THREE.Vector3(-y, x, 0).normalize(), n2 = new THREE.Vector3(0, z, y).normalize();
    tri(grp(''), [-x, -y, -z], [-x, -y, z], [x, y, -z], [n1.x, n1.y, n1.z]);
    tri(grp(''), [-x, -y, z], [x, -y, z], [x, y, -z], [n2.x, n2.y, n2.z]);
  } else if (k === 'ball' || k === 'sphere') {
    var r = k === 'ball' ? sx / 2 : 1;
    addGeo(new THREE.SphereGeometry(r, 20, 14), k === 'ball' ? 1 : x, k === 'ball' ? 1 : y, k === 'ball' ? 1 : z, ox, oy, oz);
  } else if (k === 'cyl') {
    var cg = new THREE.CylinderGeometry(1, 1, 1, 20); cg.rotateZ(Math.PI / 2);      // along X, like a Roblox cylinder
    var rad = k === 'cyl' && !L.scale ? Math.min(y, z) : Math.min(y, z);
    addGeo(cg, x * 2, rad, rad, ox, oy, oz);
  } else if (k === 'ycyl') {
    addGeo(new THREE.CylinderGeometry(1, 1, 1, 20), Math.min(x, z), y * 2, Math.min(x, z), ox, oy, oz);
  } else if (k === 'head') {
    // the head mesh is already the size of a Size (2,1,1) head with Scale 1.25
    if (BodyMesh.geo.head) addGeo(BodyMesh.geo.head, x / 1.25, y * 2 / 1.25, z * 2 / 1.25, ox, oy, oz);
    else addGeo(new THREE.CylinderGeometry(1, 1, 1, 16), x, y * 2, z, ox, oy, oz);
  } else if (k === 'truss') {
    var tg = trussGeo(sy); addGeo(tg, sx / 2, 1, sz / 2, 0, 0, 0);
  } else if (k === 'file' && L.fileGeo) {
    addGeo(L.fileGeo, L.scale ? L.scale.x : 1, L.scale ? L.scale.y : 1, L.scale ? L.scale.z : 1, ox, oy, oz);
  }
  return out;
};

/* collision shape and world box from the CFrame */
RbxWorld.shapeOf = function (rec) {
  var inst = rec.inst, cf = inst.get('CFrame'), S = inst.get('Size'), e = cf.elements;
  rec.cf = cf; rec.hs = new THREE.Vector3(S.x / 2, S.y / 2, S.z / 2);
  var axisAligned = true;
  for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) { var v = Math.abs(e[i * 4 + j]); if (v > 0.002 && v < 0.998) axisAligned = false; }
  var c = new THREE.Vector3(e[12], e[13], e[14]);
  // world box: |R| * half size
  var ex = Math.abs(e[0]) * rec.hs.x + Math.abs(e[4]) * rec.hs.y + Math.abs(e[8]) * rec.hs.z;
  var ey = Math.abs(e[1]) * rec.hs.x + Math.abs(e[5]) * rec.hs.y + Math.abs(e[9]) * rec.hs.z;
  var ez = Math.abs(e[2]) * rec.hs.x + Math.abs(e[6]) * rec.hs.y + Math.abs(e[10]) * rec.hs.z;
  rec.min = new THREE.Vector3(c.x - ex, c.y - ey, c.z - ez); rec.max = new THREE.Vector3(c.x + ex, c.y + ey, c.z + ez);
  rec.p = [c.x, c.y, c.z]; rec.s = [ex * 2, ey * 2, ez * 2];
  var cls = inst.ClassName, k = rec.kind;
  rec.nb = false; rec.poly = null; rec.rise = null;
  if (cls === 'TrussPart') rec.shape = axisAligned && Math.abs(e[5]) > 0.99 ? 'Truss' : 'Poly';
  else if (k === 'ball' && inst.findIsA('DataModelMesh') == null) { rec.shape = 'PolyBall'; rec.c = c; rec.r = S.x / 2; rec.nb = true; return; }
  else if (cls === 'WedgePart' && axisAligned && e[5] > 0.99) {
    rec.shape = 'Wedge'; rec.nb = true;
    var zx = e[8], zz = e[10];      // where the part's +Z (the tall side) points
    rec.rise = Math.abs(zx) > 0.5 ? (zx > 0 ? '+x' : '-x') : (zz > 0 ? '+z' : '-z');
    return;
  } else if (cls === 'WedgePart' || cls === 'CornerWedgePart' || !axisAligned) rec.shape = 'Poly';
  else rec.shape = cls === 'SpawnLocation' ? 'Spawn' : 'Block';
  if (rec.shape === 'Poly') { rec.nb = true; rec.poly = polyOf(cf, rec.hs, cls === 'WedgePart' ? 'wedge' : cls === 'CornerWedgePart' ? 'cwedge' : 'box'); }
};

/* ---------- add a part to the world ---------- */
RbxWorld.add = function (inst) {
  if (inst.wp) return inst.wp;
  var L = RbxWorld.look(inst);
  var rec = inst.wp = { inst: inst, rbx: true, kind: L.kind, name: inst.P.Name, transparency: L.t, live: true, batched: [] };
  RbxWorld.shapeOf(rec);
  rec.canCollide = inst.get('CanCollide') !== false;
  // drawing: batched while the place loads, its own mesh afterwards
  if (L.kind === 'file') RbxWorld.loadFileMesh(inst);
  if (RbxWorld.building && L.kind !== 'file') RbxWorld.toBatch(rec, L); else RbxWorld.ownMesh(rec, L);
  if (!rec.mesh) rec.mesh = { position: new THREE.Vector3(rec.p[0], rec.p[1], rec.p[2]), stub: true, rotation: new THREE.Euler() };
  RbxWorld.decals(rec);
  // collision: everything solid goes in the grid; loose (unanchored) parts stay put until a joint breaks
  if (rec.canCollide) RbxWorld.addCollision(rec);
  rec.loose = !inst.get('Anchored');
  if (rec.loose && rec.solid) { rec.breakable = true; World.breakables.push(rec); }
  World.lightParts.push(rec);
  if (inst.ClassName === 'SpawnLocation') World.spawns.push(rec);
  RbxWorld.recs.push(rec);
  World.stats.bricks++; World.stats.inst++;
  return rec;
};
RbxWorld.addCollision = function (rec) {
  if (rec.solid) return;
  World.addSolid(rec);
  if (World.phys && rec.shape !== 'Truss') {
    var b = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(rec.hs.x, rec.hs.y, rec.hs.z)), collisionFilterGroup: G_STATIC, collisionFilterMask: G_DYN | G_DEBRIS });
    b.position.set(rec.p[0], rec.p[1], rec.p[2]);
    var q = new THREE.Quaternion().setFromRotationMatrix(rec.cf); b.quaternion.set(q.x, q.y, q.z, q.w);
    b.rbxRec = rec;
    World.phys.addBody(b); rec.body = b;
  }
};
RbxWorld.removeCollision = function (rec) {
  if (rec.solid) World.removeSolid(rec);
  if (rec.body && !rec.dynamic) { World.phys.removeBody(rec.body); rec.body = null; }
};

/* batched drawing: per 128-stud area, per surface tile, per transparency */
RbxWorld.toBatch = function (rec, L) {
  if (L.kind === 'none' || L.kind === 'remote' || L.t >= 0.999) return;
  var groups = RbxWorld.parts(rec.inst, L), cf = rec.cf, nm = new THREE.Matrix3().getNormalMatrix(cf);
  var ch = Math.floor(rec.p[0] / RbxWorld.CHUNK) + ',' + Math.floor(rec.p[2] / RbxWorld.CHUNK), tb = RbxWorld.tBucket(L.t);
  var v = new THREE.Vector3();
  for (var tile in groups) {
    var g = groups[tile], key = ch + '|' + tile + '|' + tb;
    if (RbxWorld.gen) key += '#' + RbxWorld.gen;
    var B = RbxWorld.building[key] || (RbxWorld.building[key] = { tile: tile, t: tb, pos: [], nor: [], uv: [], col: [], count: 0 });
    var start = B.pos.length / 3; B.count++;
    for (var i = 0; i < g.pos.length; i += 3) {
      v.set(g.pos[i], g.pos[i + 1], g.pos[i + 2]).applyMatrix4(cf); B.pos.push(v.x, v.y, v.z);
      v.set(g.nor[i], g.nor[i + 1], g.nor[i + 2]).applyMatrix3(nm).normalize(); B.nor.push(v.x, v.y, v.z);
      B.col.push(L.col.r, L.col.g, L.col.b);
    }
    for (i = 0; i < g.uv.length; i++) B.uv.push(g.uv[i]);
    rec.batched.push({ key: key, start: start, n: g.pos.length / 3 });
  }
};
RbxWorld.gen = 0;
RbxWorld.addMany = function (parts) {
  RbxWorld.building = {}; RbxWorld.gen++;
  parts.forEach(function (p) { try { RbxWorld.add(p); } catch (e) { log('Part ' + p.P.Name + ': ' + e.message, 'w'); } });
  RbxWorld.flush();
};
RbxWorld.flush = function () {
  var B = RbxWorld.building; RbxWorld.building = null;
  for (var key in B) {
    var b = B[key], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeBoundingSphere();
    var m = new THREE.Mesh(g, RbxWorld.mat(b.tile, b.t));
    m.matrixAutoUpdate = false; World.scene.add(m);
    m.userData.count = b.count || 0;
    RbxWorld.batches[key] = m;
  }
};
/* hide a part's triangles in its batches (it's getting its own mesh, or going away) */
RbxWorld.unbatch = function (rec) {
  rec.batched.forEach(function (r) {
    var m = RbxWorld.batches[r.key]; if (!m) return;
    var a = m.geometry.attributes.position;
    for (var i = r.start; i < r.start + r.n; i++) a.setXYZ(i, 0, -1e5, 0);
    a.needsUpdate = true;
    // nothing left in it: free it
    if (--m.userData.count <= 0) { World.scene.remove(m); m.geometry.dispose(); delete RbxWorld.batches[r.key]; }
  });
  rec.batched = [];
};
RbxWorld.ownMesh = function (rec, L) {
  L = L || RbxWorld.look(rec.inst);
  if (rec.mesh && !rec.mesh.stub) { World.scene.remove(rec.mesh); }
  rec.mesh = null;
  if (L.kind === 'none' || L.kind === 'remote' || L.t >= 0.999) return;
  var groups = RbxWorld.parts(rec.inst, L), g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], col = [], mats = [], gi = 0;
  for (var tile in groups) {
    var q = groups[tile], n = q.pos.length / 3;
    pos.push.apply(pos, q.pos); nor.push.apply(nor, q.nor); uv.push.apply(uv, q.uv);
    for (var i = 0; i < n; i++) col.push(L.col.r, L.col.g, L.col.b);
    g.addGroup(gi, n, mats.length); mats.push(RbxWorld.mat(tile, RbxWorld.tBucket(L.t))); gi += n;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  var m = new THREE.Mesh(g, mats);
  m.matrixAutoUpdate = false; m.matrix.copy(rec.inst.get('CFrame')); m.matrixWorldNeedsUpdate = true;
  m.position.setFromMatrixPosition(m.matrix);
  m.userData.rbxRec = rec;
  World.scene.add(m); rec.mesh = m;
};
/* a script changed something about the part: redraw / re-collide it */
RbxWorld.changed = function (inst, prop) {
  var rec = inst.wp; if (!rec || !rec.live) return;
  if (prop === 'CFrame' || prop === 'Size' || prop === 'Shape') {
    if (rec.dynamic && prop === 'CFrame') { RbxWorld.syncBody(rec); return; }
    var wasSolid = rec.solid; RbxWorld.removeCollision(rec);
    RbxWorld.shapeOf(rec);
    if (rec.canCollide && wasSolid !== false) RbxWorld.addCollision(rec);
    if (rec.batched.length || prop !== 'CFrame' || !rec.mesh || rec.mesh.stub) { RbxWorld.unbatch(rec); RbxWorld.ownMesh(rec); }
    else { rec.mesh.matrix.copy(rec.cf); rec.mesh.position.setFromMatrixPosition(rec.cf); rec.mesh.matrixWorldNeedsUpdate = true; }
    if (!rec.mesh) rec.mesh = { position: new THREE.Vector3(rec.p[0], rec.p[1], rec.p[2]), stub: true, rotation: new THREE.Euler() };
    RbxWorld.decals(rec);
    RBX.dirty = true;
  } else if (prop === 'BrickColor' || prop === 'Color' || prop === 'Transparency' || prop === 'Reflectance' || prop === 'Material' || prop === 'Srf' || prop === 'Mesh') {
    rec.transparency = clamp(inst.get('Transparency') || 0, 0, 1);
    RbxWorld.unbatch(rec); RbxWorld.ownMesh(rec);
    if (!rec.mesh) rec.mesh = { position: new THREE.Vector3(rec.p[0], rec.p[1], rec.p[2]), stub: true, rotation: new THREE.Euler() };
    if (rec.dynamic && rec.mesh && !rec.mesh.stub) RbxWorld.syncMesh(rec);
    if (prop === 'Transparency') RBX.dirty = true;
  } else if (prop === 'CanCollide') {
    rec.canCollide = inst.get('CanCollide') !== false;
    if (rec.canCollide && !rec.dynamic) RbxWorld.addCollision(rec); else if (!rec.canCollide) { if (rec.solid) World.removeSolid(rec); }
  } else if (prop === 'Anchored') {
    if (!inst.get('Anchored')) {
      rec.loose = true;
      if (rec.solid && !rec.breakable) { rec.breakable = true; World.breakables.push(rec); }
      if (!RbxWorld.touchingAny(rec)) RbxWorld.makeDynamic(rec);
    } else {
      rec.loose = false; var bi = World.breakables.indexOf(rec); if (bi >= 0) World.breakables.splice(bi, 1); rec.breakable = false;
      if (rec.dynamic) RbxWorld.freeze(rec);
    }
  }
};
/* does the part touch another part? (then MakeJoints would have joined it to something) */
RbxWorld.touchingAny = function (rec) {
  var e = 0.08, mn = rec.min, mx = rec.max;
  var list = World.query(mn.x - e, mn.y - e, mn.z - e, mx.x + e, mx.y + e, mx.z + e);
  for (var i = 0; i < list.length; i++) {
    var q = list[i]; if (q === rec) continue;
    if (q.min.x < mx.x + e && q.max.x > mn.x - e && q.min.y < mx.y + e && q.max.y > mn.y - e && q.min.z < mx.z + e && q.max.z > mn.z - e) return true;
  }
  return false;
};
RbxWorld.remove = function (inst) {
  var rec = inst.wp; if (!rec) return;
  rec.live = false;
  RbxWorld.unbatch(rec);
  if (rec.mesh && !rec.mesh.stub) World.scene.remove(rec.mesh);
  (rec.decalMeshes || []).forEach(function (d) { World.scene.remove(d); });
  RbxWorld.removeCollision(rec);
  if (rec.dynamic && rec.body) { World.phys.removeBody(rec.body); rec.body = null; }
  [World.dynamics, World.breakables, World.lightParts, World.spawns, RbxWorld.recs].forEach(function (a) { var i = a.indexOf(rec); if (i >= 0) a.splice(i, 1); });
  World.fx = World.fx.filter(function (f) { return f.part !== rec; });
  inst.wp = null;
  RBX.dirty = true;
};

/* ---------- loose parts: a physics body, and the part follows it ---------- */
RbxWorld.makeDynamic = function (rec, impulse) {
  if (rec.dynamic || !rec.live) return;
  var inst = rec.inst;
  if (rec.weldedTo) return;          // held by a weld: follows the part it's welded to
  rec.dynamic = true; rec.broken = true;
  if (rec.solid) World.removeSolid(rec);
  if (rec.body) { World.phys.removeBody(rec.body); rec.body = null; }
  if (rec.batched.length || !rec.mesh || rec.mesh.stub) { RbxWorld.unbatch(rec); RbxWorld.ownMesh(rec); }
  if (!rec.mesh) rec.mesh = { position: new THREE.Vector3(rec.p[0], rec.p[1], rec.p[2]), stub: true, rotation: new THREE.Euler(), quaternion: new THREE.Quaternion() };
  var S = inst.get('Size'), shape = rec.kind === 'ball' ? new CANNON.Sphere(S.x / 2) : new CANNON.Box(new CANNON.Vec3(S.x / 2, S.y / 2, S.z / 2));
  var mass = Math.max(0.05, S.x * S.y * S.z * 0.7);
  var b = new CANNON.Body({ mass: mass, shape: shape, collisionFilterGroup: G_DYN, collisionFilterMask: G_STATIC | G_DYN | G_PUSH | G_DEBRIS, linearDamping: 0.05, angularDamping: 0.1 });
  b.position.set(rec.p[0], rec.p[1], rec.p[2]);
  var q = new THREE.Quaternion().setFromRotationMatrix(inst.get('CFrame')); b.quaternion.set(q.x, q.y, q.z, q.w);
  var v = inst.P.Velocity; if (v) b.velocity.set(v.x, v.y, v.z);
  b.allowSleep = true; b.sleepSpeedLimit = 0.4; b.sleepTimeLimit = 0.8;
  b.rbxRec = rec;
  if (rec.canCollide === false) { b.collisionFilterMask = 0; }
  World.phys.addBody(b); rec.body = b;
  if (impulse) b.applyImpulse(new CANNON.Vec3(impulse.x * mass, impulse.y * mass, impulse.z * mass), b.position);
  World.dynamics.push(rec);
  var bi = World.breakables.indexOf(rec); if (bi >= 0) World.breakables.splice(bi, 1);
  b.addEventListener('collide', function (ev) { RbxRT.bodyTouched(rec, ev.body); });
  RBX.dirty = true; RBX.later = World.time + 3;
};
RbxWorld.freeze = function (rec) {
  if (!rec.dynamic) return;
  rec.dynamic = false;
  if (rec.body) { World.phys.removeBody(rec.body); rec.body = null; }
  var i = World.dynamics.indexOf(rec); if (i >= 0) World.dynamics.splice(i, 1);
  RbxWorld.shapeOf(rec);
  if (rec.canCollide) RbxWorld.addCollision(rec);
};
RbxWorld.syncBody = function (rec) {      // a script set the CFrame of a loose part
  var cf = rec.inst.get('CFrame'), b = rec.body; if (!b) return;
  var e = cf.elements; b.position.set(e[12], e[13], e[14]);
  var q = new THREE.Quaternion().setFromRotationMatrix(cf); b.quaternion.set(q.x, q.y, q.z, q.w);
  b.wakeUp(); RbxWorld.syncMesh(rec);
};
RbxWorld.syncMesh = function (rec) {
  var m = rec.mesh, cf = rec.inst.P.CFrame; if (!m || !cf) return;
  if (m.stub) { m.position.setFromMatrixPosition(cf); return; }
  m.matrix.copy(cf); m.position.setFromMatrixPosition(cf); m.matrixWorldNeedsUpdate = true;
  (rec.decalMeshes || []).forEach(function (d) { d.matrix.multiplyMatrices(cf, d.userData.local); d.matrixWorldNeedsUpdate = true; });
};
/* every frame: loose parts copy their body; welded parts follow what they're welded to */
RbxWorld.update = function (dt) {
  var M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (var i = 0; i < World.dynamics.length; i++) {
    var rec = World.dynamics[i]; if (!rec.rbx || !rec.body) continue;
    var b = rec.body;
    if (b.position.y < -500) { RbxRT.fellOut(rec); continue; }
    if (b.sleepState === 2) continue;
    P.set(b.position.x, b.position.y, b.position.z); Q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    var cf = rec.inst.P.CFrame || (rec.inst.P.CFrame = new THREE.Matrix4());
    cf.compose(P, Q, one);
    rec.p[0] = P.x; rec.p[1] = P.y; rec.p[2] = P.z;
    var S = rec.inst.get('Size'), h = Math.max(S.x, S.y, S.z) / 2;
    rec.min.set(P.x - h, P.y - h, P.z - h); rec.max.set(P.x + h, P.y + h, P.z + h);
    RbxWorld.syncMesh(rec);
  }
  RbxRT.updateWelds(dt);
};

/* ---------- decals and textures (only pictures from your content folder can be shown) ---------- */
RbxWorld.texture = function (url) {
  if (!url) return null;
  var m = /^rbxasset:\/\/(.+)$/i.exec(url);
  if (!m) return null;                 // http://www.roblox.com/asset/?id=... : not on this computer
  var p = rbxPath(m[1]);
  if (RbxWorld.texCache[p] !== undefined) return RbxWorld.texCache[p];
  var t = RbxWorld.texCache[p] = new THREE.Texture();
  Assets.glImage(p).then(function (img) { t.image = img; t.needsUpdate = true; }).catch(function () {});
  return t;
};
RbxWorld.decals = function (rec) {
  (rec.decalMeshes || []).forEach(function (d) { World.scene.remove(d); });
  rec.decalMeshes = [];
  var inst = rec.inst, S = inst.get('Size'), cf = inst.get('CFrame');
  inst.kids.forEach(function (d) {
    if (!d.isA('FaceInstance')) return;
    var tex = RbxWorld.texture(d.get('Texture')); if (!tex) return;
    var face = d.get('Face'), w, h, rot = new THREE.Matrix4(), off;
    // NormalId: Right 0, Top 1, Back 2, Left 3, Bottom 4, Front 5
    if (face === 5) { w = S.x; h = S.y; rot.makeRotationY(Math.PI); off = [0, 0, -S.z / 2 - 0.01]; }
    else if (face === 2) { w = S.x; h = S.y; off = [0, 0, S.z / 2 + 0.01]; }
    else if (face === 0) { w = S.z; h = S.y; rot.makeRotationY(Math.PI / 2); off = [S.x / 2 + 0.01, 0, 0]; }
    else if (face === 3) { w = S.z; h = S.y; rot.makeRotationY(-Math.PI / 2); off = [-S.x / 2 - 0.01, 0, 0]; }
    else if (face === 1) { w = S.x; h = S.z; rot.makeRotationX(-Math.PI / 2); off = [0, S.y / 2 + 0.01, 0]; }
    else { w = S.x; h = S.z; rot.makeRotationX(Math.PI / 2); off = [0, -S.y / 2 - 0.01, 0]; }
    var t = d.ClassName === 'Texture' ? tex.clone() : tex;
    if (d.ClassName === 'Texture') { t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / (d.get('StudsPerTileU') || 2), h / (d.get('StudsPerTileV') || 2)); }
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), RBX.mat(new THREE.MeshPhongMaterial({ map: t, transparent: true, opacity: 1 - (d.get('Transparency') || 0), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { spec: 0 }));
    var local = new THREE.Matrix4().makeTranslation(off[0], off[1], off[2]).multiply(rot);
    m.userData.local = local; m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(cf, local);
    World.scene.add(m); rec.decalMeshes.push(m);
  });
};
/* meshes from your content folder (rbxasset://fonts/...mesh) */
RbxWorld.loadFileMesh = function (inst) {
  var m = inst.findIsA('DataModelMesh'), id = m && /^rbxasset:\/\/(.+)$/i.exec(m.get('MeshId') || '');
  if (!id) return;
  Assets.bytes(rbxPath(id[1])).then(function (buf) {
    var d = readMesh(buf), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.v, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.n, 3));
    g.setIndex(new THREE.BufferAttribute(d.i, 1));
    var L = RbxWorld.look(inst); L.fileGeo = g;
    if (inst.wp && inst.wp.live) RbxWorld.ownMesh(inst.wp, L);
  }).catch(function () {});
};

/* ---------- loading: parts a few hundred at a time so the loading screen counts up ---------- */
RbxWorld.build = function (parts, onProgress) {
  RbxWorld.building = {};
  var i = 0;
  return new Promise(function (res) {
    (function step() {
      var t0 = performance.now();
      while (i < parts.length && performance.now() - t0 < 30) { try { RbxWorld.add(parts[i]); } catch (e) { log('Part ' + parts[i].P.Name + ': ' + e.message, 'w'); } i++; }
      if (onProgress) onProgress(World.stats);
      if (i < parts.length) setTimeout(step, 0);
      else { RbxWorld.flush(); res(); }
    })();
  });
};

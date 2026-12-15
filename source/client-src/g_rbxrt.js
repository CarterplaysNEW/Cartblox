/* ================= RbxRT: running an imported place ================= */
var RbxRT = {
  active: false, game: null, workspace: null, services: {}, timers: [], welds: [], movers: [], msgs: [], hints: [],
  touchInsts: new Set(), toolCache: new Map(), plist: [], settings: null, camera: null, mouse: null, localPlayer: null,
  SERVICE_CLASSES: ['Workspace', 'Players', 'Lighting', 'StarterPack', 'StarterGui', 'Teams', 'Debris', 'SoundService', 'ServerScriptService', 'ServerStorage',
    'ReplicatedStorage', 'ReplicatedFirst', 'Chat', 'RunService', 'BadgeService', 'InsertService', 'ContentProvider', 'MarketplaceService', 'PointsService', 'TeleportService',
    'HttpService', 'UserInputService', 'ContextActionService', 'GuiService', 'TweenService', 'CollectionService', 'StarterPlayer', 'TestService', 'Selection', 'Stats',
    'NetworkServer', 'LogService', 'DataStoreService', 'GamePassService', 'PhysicsService', 'TextService', 'Lighting', 'FriendService', 'JointsService', 'GroupService', 'AssetService']
};

/* ---------- load the instance tree ---------- */
RbxRT.load = function (data) {
  var G = RbxRT.game = new Inst('DataModel', { Name: data.name });
  rbxLoadTree(data.tree).forEach(function (r) { r.parent = G; G.kids.push(r); });
  RbxRT.workspace = G.findClass('Workspace') || RbxRT.service('Workspace');
  RbxRT.workspace.P.Name = 'Workspace';
  ['Players', 'Lighting', 'StarterPack', 'StarterGui', 'Teams', 'Debris'].forEach(RbxRT.service);
  RbxRT.camera = RbxRT.workspace.findClass('Camera') || new Inst('Camera', { Name: 'Camera' });
  if (!RbxRT.camera.parent) { RbxRT.camera.parent = RbxRT.workspace; RbxRT.workspace.kids.push(RbxRT.camera); }
  RbxRT.settings = new Inst('GlobalSettings', { Name: 'Settings' });
  RbxRT.mouse = new Inst('Mouse', { Name: 'Instance' });
  return G;
};
RbxRT.service = function (name) {
  var G = RbxRT.game, s = RbxRT.services[name];
  if (s) return s;
  s = G.findClass(name) || G.kids.filter(function (k) { return k.P.Name === name; })[0];
  if (!s) {
    if (RbxRT.SERVICE_CLASSES.indexOf(name) < 0) throw new Error("'" + name + "' is not a valid Service name");
    s = new Inst(name, { Name: name }); s.parent = G; G.kids.push(s);
  }
  return (RbxRT.services[name] = s);
};
RbxRT.serviceByName = function (n) {
  var G = RbxRT.game;
  var k = G.kids.filter(function (x) { return x.P.Name === n || x.ClassName === n; })[0];
  if (k) return k;
  if (RbxRT.SERVICE_CLASSES.indexOf(n) >= 0) return RbxRT.service(n);
  return null;
};
RbxRT.players = function () { return RbxRT.service('Players').kids.filter(function (k) { return k.ClassName === 'Player'; }); };

/* the Lighting service -> what the renderer uses */
RbxRT.clock = function (Li) {
  var t = String((Li || RbxRT.service('Lighting')).P.TimeOfDay || '14:00:00').split(':').map(Number);
  return (t[0] || 0) + (t[1] || 0) / 60 + (t[2] || 0) / 3600;
};
RbxRT.lighting = function () {
  var Li = RbxRT.service('Lighting'), c = function (k) { var v = Li.get(k); return v instanceof THREE.Color ? [v.r * 255, v.g * 255, v.b * 255] : null; };
  var L = { brightness: Li.get('Brightness'), clock: RbxRT.clock(Li), ambient: c('Ambient'), outdoor: c('OutdoorAmbient') || [127, 127, 127],
    colorShiftTop: c('ColorShift_Top'), colorShiftBottom: c('ColorShift_Bottom') };
  var fe = Li.get('FogEnd'); if (fe && fe < 10000) { L.fogEnd = fe; L.fogStart = Li.get('FogStart') || 0; L.fogColor = c('FogColor') || [191, 191, 191]; }
  return L;
};
RbxRT.lightingChanged = function () {
  if (!RbxRT.active) return;
  var L = RbxRT.lighting();
  World.sunDir = World.sunDirection(L.clock);
  RBX.setLighting(L, World.sunDir);
  if (World.sun) World.sun.intensity = 0.78 * (L.brightness == null ? 1 : L.brightness) * clamp(World.sunDir.y * 2.2 + 0.25, 0.45, 1);
  World.scene.fog = L.fogEnd ? new THREE.Fog(new THREE.Color(L.fogColor[0] / 255, L.fogColor[1] / 255, L.fogColor[2] / 255), L.fogStart, L.fogEnd) : null;
};

/* ---------- build the world from Workspace ---------- */
RbxRT.build = function (onProgress) {
  var parts = [];
  (function walk(o) { o.kids.forEach(function (k) { if (k.isA('BasePart') && !k.isA('Terrain')) parts.push(k); walk(k); }); })(RbxRT.workspace);
  World.stats.inst = RbxRT.workspace.descendants().length;
  return RbxWorld.build(parts, onProgress).then(function () {
    RbxRT.workspace.each(function (d) { RbxRT.enterWorld(d, true); });
    if (!World.spawns.length) {
      var hit = World.raycastParts(new THREE.Vector3(0, 400, 0), new THREE.Vector3(0, -1, 0), 900);
      var y = hit ? hit.point.y : 0;
      World.spawns.push({ p: [0, y, 0], s: [4, 0, 4], max: { y: y }, shape: 'Point' });
    }
    World.spawns.forEach(function (s) { if (s.inst) s.duration = s.inst.get('Duration'); });
    log('Place ' + PLACE.id + ' loaded: ' + parts.length + ' parts, ' + Object.keys(RbxWorld.batches).length + ' batches', 'i');
    return { parts: [], bots: [] };
  });
};

/* ---------- starting the scripts and the local player ---------- */
RbxRT.start = function () {
  RbxRT.active = true;
  if (!Lua) { log('Lua is not available', 'e'); return; }
  Lua.init();
  RbxRT.hooks();
  // server scripts first (they connect PlayerAdded), then the player joins
  RbxRT.game.each(function (d) { if (d.isA('BaseScript')) RbxRT.maybeRun(d); });
  log('Started ' + Lua.scripts + ' scripts', 'i');
  setTimeout(function () { RbxRT.join(Game.player, true); }, 30);
};
RbxRT.canRun = function (s) {
  if (s.get('Disabled') || s.ran) return false;
  var W = RbxRT.workspace, P = RbxRT.service('Players'), isLocal = s.ClassName === 'LocalScript';
  for (var a = s.parent; a; a = a.parent) {
    if (a.ClassName === 'Backpack' || a.ClassName === 'PlayerGui' || a.isChar) return true;
    if (a === W) return !isLocal;
    if (a.ClassName === 'ServerScriptService') return !isLocal;
    if (a === P || a.ClassName === 'StarterPack' || a.ClassName === 'StarterGui' || a.ClassName === 'Lighting' || a.ClassName === 'ServerStorage' || a.ClassName === 'ReplicatedStorage') return false;
  }
  return false;
};
RbxRT.maybeRun = function (s) { if (RbxRT.canRun(s)) Lua.runScript(s); };

/* a player joins: Player in Players, then a character */
RbxRT.join = function (h, local) {
  var Ps = RbxRT.service('Players');
  var pl = new Inst('Player', { Name: h.name, userId: local ? 1 : 2 + RbxRT.plist.length, Neutral: true });
  pl.h = h; h.rbxPlayer = pl;
  ['Backpack', 'PlayerGui', 'StarterGear'].forEach(function (c) { var x = new Inst(c, { Name: c }); x.parent = pl; pl.kids.push(x); });
  if (local) RbxRT.localPlayer = pl;
  RbxRT.plist.push(pl);
  pl.setParent(Ps);
  Ps.fire('PlayerAdded', pl);
  RbxRT.spawned(h);
};
RbxRT.spawned = function (h) {
  var pl = h.rbxPlayer; if (!pl) return;
  if (pl.character) { var old = pl.character; pl.fire('CharacterRemoving', old); old.destroy(); }
  var ch = RbxRT.makeCharacter(pl, h);
  pl.character = ch;
  if (h.isPlayer) {
    var bp = pl.find('Backpack'), pg = pl.find('PlayerGui');
    bp.kids.slice().forEach(function (k) { k.destroy(); });
    RbxRT.service('StarterPack').kids.forEach(function (t) { var c = t.clone(); if (c) c.setParent(bp); });
    pg.kids.slice().forEach(function (k) { if (k.P.ResetOnSpawn !== false) k.destroy(); });
    RbxRT.service('StarterGui').kids.forEach(function (g) { if (!pg.find(g.P.Name) || g.P.ResetOnSpawn !== false) { var c = g.clone(); if (c) c.setParent(pg); } });
    RbxRT.refreshTools();
  }
  ch.setParent(RbxRT.workspace);
  pl.fire('CharacterAdded', ch);
};
RbxRT.makeCharacter = function (pl, h) {
  var m = new Inst('Model', { Name: pl.P.Name }); m.isChar = h;
  var col = function (k) { var n = h.colors[k]; return new BCv(RBX_PAL_BY_NAME[n] != null ? RBX_PAL_BY_NAME[n] : 194); };
  var defs = [['Head', V3(2, 1, 1), 'head'], ['Torso', V3(2, 2, 1), 'torso'], ['Left Arm', V3(1, 2, 1), 'larm'], ['Right Arm', V3(1, 2, 1), 'rarm'], ['Left Leg', V3(1, 2, 1), 'lleg'], ['Right Leg', V3(1, 2, 1), 'rleg'], ['HumanoidRootPart', V3(2, 2, 1), 'torso']];
  defs.forEach(function (d) {
    var p = new Inst('Part', { Name: d[0], Size: d[1], BrickColor: col(d[2]), Anchored: false, CanCollide: true, Locked: true, Srf: [0, 0, 0, 0, 0, 0] });
    if (d[0] === 'HumanoidRootPart') p.P.Transparency = 1;
    p.charOf = h; p.parent = m; m.kids.push(p);
  });
  var hum = new Inst('Humanoid', { Name: 'Humanoid' }); hum.h = h; hum.parent = m; m.kids.push(hum);
  h.rbxModel = m; h.rbxHum = hum; m.P.PrimaryPart = m.find('Head');
  return m;
};

/* ---------- reparenting: world, scripts, GUI, tools, messages ---------- */
function inWS(p) { var W = RbxRT.workspace; return !!p && (p === W || p.isDescendantOf(W)); }
function charOfAnc(o) { for (var a = o; a; a = a.parent) if (a.isChar) return a; return null; }
RbxRT.reparented = function (inst, old, np) {
  if (!RbxRT.active) return;
  var was = inWS(old), now = inWS(np);
  if (was && !now) inst.each(function (d) { RbxRT.leaveWorld(d); });
  else if (!was && now) {
    // a big model (a whole map) is drawn in batches like the place itself
    var parts = []; inst.each(function (d) { if (d.isA('BasePart') && !d.isA('Terrain') && !d.charOf && !charOfAnc(d)) parts.push(d); });
    if (parts.length >= 24) RbxWorld.addMany(parts);
    inst.each(function (d) { RbxRT.enterWorld(d, false, inst); });
  }
  else if (was && now) inst.each(function (d) { RbxRT.leaveWorld(d, true); RbxRT.enterWorld(d, false, inst); });
  if (old) { old.fire('ChildRemoved', inst); for (var a = old; a; a = a.parent) if (a.hasListeners('DescendantRemoving')) a.fire('DescendantRemoving', inst); }
  if (np) {
    np.fire('ChildAdded', inst);
    for (var b = np; b; b = b.parent) if (b.hasListeners('DescendantAdded')) b.fire('DescendantAdded', inst);
    inst.each(function (d) { if (d.isA('BaseScript')) RbxRT.maybeRun(d); });
  }
  inst.fire('AncestryChanged', inst, np);
  // tools in and out of the Backpack, GUIs in and out of the PlayerGui
  var pl = RbxRT.localPlayer;
  if (pl && (inst.isA('BackpackItem') || (old && old.ClassName === 'Backpack') || (np && np.ClassName === 'Backpack'))) RbxRT.refreshTools();
  if (pl && (RbxGui.mine(old) || RbxGui.mine(np) || RbxGui.mine(inst))) RbxGui.dirty = true;
  if (inst.ClassName === 'Message' || inst.ClassName === 'Hint') RbxRT.updateMessages();
  if (inst.ClassName === 'Sound' && !np && inst.get('PlayOnRemove')) RbxRT.playSound(inst);
  if (inst.ClassName === 'ForceField') RbxRT.forceFields();
};
RbxRT.enterWorld = function (d, atLoad, root) {
  if (d.isA('BasePart') && !d.isA('Terrain')) {
    if (charOfAnc(d) || d.charOf) return;
    if (!atLoad) {
      var fresh = !d.wp;
      RbxWorld.add(d);
      // a loose part falls unless it touches something it would be joined to (or it was thrown)
      if (fresh && d.wp && !d.get('Anchored') && ((d.P.Velocity && d.P.Velocity.lengthSq() > 0.01) || !RbxWorld.touchingAny(d.wp))) RbxWorld.makeDynamic(d.wp);
    }
    return;
  }
  var cls = d.ClassName;
  if (cls === 'Explosion' && !atLoad) RbxRT.explode(d);
  else if (d.isA('JointInstance')) { if (RbxRT.welds.indexOf(d) < 0) RbxRT.welds.push(d); }
  else if (d.isA('BodyMover')) { if (RbxRT.movers.indexOf(d) < 0) RbxRT.movers.push(d); var pp = d.parent; if (pp && pp.wp && !pp.get('Anchored') && !atLoad) RbxWorld.makeDynamic(pp.wp); }
  else if ((cls === 'Fire' || cls === 'Smoke' || cls === 'Sparkles') && d.parent && d.parent.wp) RbxRT.addFx(d);
  else if (d.isA('DataModelMesh') || d.isA('FaceInstance')) { if (!atLoad && d.parent && d.parent.wp) RbxWorld.changed(d.parent, 'Mesh'); }
  else if (cls === 'Sound' && d.get('Looped') && d.P.IsPlaying) RbxRT.playSound(d);
};
RbxRT.leaveWorld = function (d, keep) {
  if (d.wp) RbxWorld.remove(d);
  var i = RbxRT.welds.indexOf(d); if (i >= 0) RbxRT.welds.splice(i, 1);
  i = RbxRT.movers.indexOf(d); if (i >= 0) RbxRT.movers.splice(i, 1);
  if (d.fx) { World.fx = World.fx.filter(function (f) { return f !== d.fx; }); d.fx = null; }
  if (d.ClassName === 'Sound') RbxRT.stopSound(d);
};
RbxRT.changed = function (o, k) {
  if (!RbxRT.active) return;
  o.fire('Changed', k);
  if (RbxGui.mine(o)) RbxGui.dirty = true;
  if (o.ClassName === 'Message' || o.ClassName === 'Hint') RbxRT.updateMessages();
  else if ((o.ClassName === 'Fire' || o.ClassName === 'Smoke' || o.ClassName === 'Sparkles') && o.fx) o.fx.enabled = o.get('Enabled') !== false;
  else if (o.isA('BaseScript') && k === 'Disabled' && !o.get('Disabled')) { o.ran = false; RbxRT.maybeRun(o); }
  else if (o.isA('DataModelMesh') && o.parent && o.parent.wp) RbxWorld.changed(o.parent, 'Mesh');
  else if (o.isA('FaceInstance') && o.parent && o.parent.wp) RbxWorld.decals(o.parent.wp);
  else if (o.isA('JointInstance') && (k === 'Part0' || k === 'Part1') && RbxRT.welds.indexOf(o) < 0 && inWS(o)) RbxRT.welds.push(o);
};
RbxRT.partChanged = function (o, k) {
  if (o.wp) RbxWorld.changed(o, k);
  if (o.heldBy && RbxRT.equippedTool && RbxRT.equippedTool.inst.isDescendantOf && o.isDescendantOf(RbxRT.equippedTool.inst)) RbxRT.equippedTool.rebuild();
  RbxRT.changed(o, k);
};
RbxRT.valueChanged = function (o) { if (RbxGui.mine(o)) RbxGui.dirty = true; };

/* ---------- creating instances from scripts ---------- */
RbxRT.create = function (cls, parent) {
  cls = String(cls);
  if (RbxRT.SERVICE_CLASSES.indexOf(cls) >= 0 && cls !== 'Camera') throw new Error('Unable to create an Instance of type "' + cls + '"');
  var P = {};
  if (rbxIsA(cls, 'BasePart')) { P.Size = cls === 'TrussPart' ? V3(2, 2, 2) : V3(4, 1.2, 2); P.CFrame = new THREE.Matrix4(); P.BrickColor = new BCv(194); P.Srf = cls === 'TrussPart' ? [0, 0, 0, 0, 0, 0] : [3, 4, 0, 0, 0, 0]; P.Anchored = false; }
  if (cls === 'SpawnLocation') P.Anchored = true;
  var o = new Inst(cls, P);
  if (cls === 'Message' || cls === 'Hint') o.P.Name = cls;
  if (parent) o.setParent(parent);
  return o;
};

/* ---------- characters and the Humanoid ---------- */
RbxRT.hooks = function () {
  var die0 = Humanoid.prototype.die;
  Humanoid.prototype.die = function () {
    var was = this.dead; die0.apply(this, arguments);
    if (!was && this.rbxHum) { this.rbxHum.fire('HealthChanged', 0); this.rbxHum.fire('Died'); }
  };
  var resp0 = Humanoid.prototype.respawn;
  Humanoid.prototype.respawn = function () {
    resp0.apply(this, arguments);
    if (this.rbxPlayer) RbxRT.spawned(this);
  };
  var sh0 = Humanoid.prototype.setHealth;
  Humanoid.prototype.setHealth = function (v) {
    var o = this.health; sh0.apply(this, arguments);
    if (this.rbxHum && Math.abs(o - v) > 0.01) this.rbxHum.fire('HealthChanged', v);
  };
  var uneq0 = Humanoid.prototype.unequip;
  Humanoid.prototype.unequip = function () { var t = this.equipped; uneq0.apply(this, arguments); if (t && t.onUnequip) t.onUnequip(this); };
  // chat -> Player.Chatted (admin commands, chat scripts)
  var chat0 = UI.chat;
  UI.chat = function (name, text) {
    chat0.apply(UI, arguments);
    var p = RbxRT.players().filter(function (x) { return x.P.Name === name; })[0];
    if (p) p.fire('Chatted', text);
  };
  RbxRT.input();
};
RbxRT.forceFields = function () {
  RbxRT.players().forEach(function (p) { var c = p.character, h = p.h; if (!c || !h) return; var ff = c.findClass('ForceField'); if (ff) h.ff = 1e9; else if (h.ff > 1e8) h.ff = 0; });
};
RbxRT.animTrack = function () {
  var t = new Inst('AnimationTrack', { Name: 'AnimationTrack' });
  t.P.Length = 1; t.P.IsPlaying = false;
  return t;
};
RbxM.AdjustSpeed = function () { }; RbxM.Play.__track = true;

/* ---------- touching parts ---------- */
var _origSignal = Inst.prototype.signal;
Inst.prototype.signal = function (name) {
  if (name === 'Touched' && rbxIsA(this.ClassName, 'BasePart')) RbxRT.touchInsts.add(this);
  return _origSignal.call(this, name);
};
function limbFor(h, rec) {
  var feet = h.pos.y - HY, m = h.rbxModel; if (!m) return null;
  if (rec.max.y <= feet + 0.8) { h._legFlip = !h._legFlip; return m.find(h._legFlip ? 'Left Leg' : 'Right Leg'); }
  if (rec.min.y >= h.pos.y + HY - 0.9) return m.find('Head');
  return m.find('Torso');
}
function overlapRec(h, rec, pad) {
  if (!(h.pos.x + HX + pad > rec.min.x && h.pos.x - HX - pad < rec.max.x && h.pos.y + HY + pad > rec.min.y && h.pos.y - HY - pad < rec.max.y && h.pos.z + HZ + pad > rec.min.z && h.pos.z - HZ - pad < rec.max.z)) return false;
  if (rec.poly) return !!boxVsPoly(new THREE.Vector3(h.pos.x, h.pos.y, h.pos.z), new THREE.Vector3(HX + pad, HY + pad, HZ + pad), rec.poly);
  return true;
}
RbxRT.touches = function (dt) {
  var now = World.time;
  Humanoids.forEach(function (h) {
    if (h.dead || h.remote || !h.rbxModel) return;
    var touching = h.rbxTouch || (h.rbxTouch = new Map()), seen = new Set(), moving = h.move.lengthSq() > 0.01 || Math.abs(h.vel.y) > 1;
    RbxRT.touchInsts.forEach(function (inst) {
      var rec = inst.wp;
      if (!rec || !rec.live || !inst.hasListeners('Touched')) return;
      if (!overlapRec(h, rec, rec.dynamic ? 0.5 : 0.12)) return;
      seen.add(inst);
      var last = touching.get(inst);
      if (last == null || (moving && now - last > 0.35)) {
        touching.set(inst, now);
        var limb = limbFor(h, rec);
        if (limb) inst.fire('Touched', limb);
      }
    });
    touching.forEach(function (t, inst) { if (!seen.has(inst)) { touching.delete(inst); if (inst.hasListeners('TouchEnded')) inst.fire('TouchEnded', limbFor(h, inst.wp || { min: V3(0, 0, 0), max: V3(0, 0, 0) })); } });
  });
};
RbxRT.bodyTouched = function (rec, other) {
  var o = other && other.rbxRec; if (!o || !rec.live || !o.live) return;
  var k = rec.inst.uid < o.inst.uid ? rec.inst.uid + ':' + o.inst.uid : o.inst.uid + ':' + rec.inst.uid, now = World.time;
  RbxRT._pairs = RbxRT._pairs || {};
  if (RbxRT._pairs[k] && now - RbxRT._pairs[k] < 0.25) return;
  RbxRT._pairs[k] = now;
  if (rec.inst.hasListeners('Touched')) rec.inst.fire('Touched', o.inst);
  if (o.inst.hasListeners('Touched')) o.inst.fire('Touched', rec.inst);
};
RbxRT.touching = function (o) {
  var r = o.wp; if (!r) return [];
  return World.query(r.min.x - 0.1, r.min.y - 0.1, r.min.z - 0.1, r.max.x + 0.1, r.max.y + 0.1, r.max.z + 0.1).filter(function (q) { return q !== r && q.inst; }).map(function (q) { return q.inst; });
};

/* ---------- joints: BreakJoints, welds, body movers ---------- */
RbxRT.breakJoints = function (o) {
  var list = o.isA('BasePart') ? [o] : [];
  o.each(function (d) { if (d !== o && d.isA('BasePart')) list.push(d); });
  list.forEach(function (p) {
    if (p.charOf) { if (p.charOf.rbxHum && !p.charOf.dead) p.charOf.kill(); return; }
    if (p.wp && !p.get('Anchored')) { p.wp.weldedTo = null; RbxWorld.makeDynamic(p.wp); }
  });
  RbxRT.welds = RbxRT.welds.filter(function (w) { return list.indexOf(w.get('Part0')) < 0 && list.indexOf(w.get('Part1')) < 0; });
};
RbxRT.updateWelds = function () {
  for (var i = 0; i < RbxRT.welds.length; i++) {
    var w = RbxRT.welds[i], p0 = w.get('Part0'), p1 = w.get('Part1');
    if (!p0 || !p1 || p1.charOf) continue;
    var lead = p0.charOf || p0.heldBy || (p0.wp && p0.wp.dynamic) || (p0.wp && p0.wp.weldedTo);
    if (!lead || p1.get('Anchored') || !p1.wp) continue;
    var cf0 = RbxAPI.get(p0, 'CFrame'), c0 = w.get('C0'), c1 = w.get('C1');
    var cf = cf0.clone().multiply(c0).multiply(c1.clone().invert());
    p1.P.CFrame = cf;
    var r = p1.wp;
    if (!r.weldedTo) { r.weldedTo = w; if (r.dynamic && r.body) { World.phys.removeBody(r.body); r.body = null; r.dynamic = false; var di = World.dynamics.indexOf(r); if (di >= 0) World.dynamics.splice(di, 1); } if (r.solid) World.removeSolid(r); if (r.batched.length) { RbxWorld.unbatch(r); RbxWorld.ownMesh(r); } }
    var e = cf.elements; r.p = [e[12], e[13], e[14]];
    var S = p1.get('Size'), hs = Math.max(S.x, S.y, S.z) / 2; r.min.set(e[12] - hs, e[13] - hs, e[14] - hs); r.max.set(e[12] + hs, e[13] + hs, e[14] + hs);
    RbxWorld.syncMesh(r);
  }
};
RbxRT.movers = [];
RbxRT.preStep = function (dt) {
  Humanoids.forEach(function (h) { h.antiGrav = 0; });
  RbxRT.movers.forEach(function (m) {
    var p = m.parent;
    var who = p && (p.heldBy || p.charOf);
    if (who && m.ClassName === 'BodyForce') { who.antiGrav = (who.antiGrav || 0) + m.get('force').y / 12.6; return; }    // 12.6 = the character's mass
    if (who && m.ClassName === 'BodyVelocity') { var bv = m.get('velocity'), mf = m.get('maxForce'); if (mf.y > 1000) { who.vel.y = bv.y; who.ground = null; } if (mf.x > 1000) who.push = new THREE.Vector3(bv.x, 0, bv.z); return; }
    var r = p && p.wp; if (!r || !r.dynamic || !r.body) return;
    var b = r.body, cls = m.ClassName, mass = b.mass;
    b.wakeUp();
    if (cls === 'BodyVelocity') {
      var v = m.get('velocity'), f = m.get('maxForce');
      if (f.x > mass * 20) b.velocity.x = v.x; if (f.y > mass * 20) b.velocity.y = v.y; if (f.z > mass * 20) b.velocity.z = v.z;
      if (f.y > mass * 196) b.force.y += mass * 196.2;
    } else if (cls === 'BodyPosition') {
      var t = m.get('position'), mf = m.get('maxForce'), k = Math.min(8, (m.get('P') || 10000) / 1500);
      if (mf.x > mass * 20) b.velocity.x = (t.x - b.position.x) * k; if (mf.y > mass * 20) { b.velocity.y = (t.y - b.position.y) * k; b.force.y += mass * 196.2; } if (mf.z > mass * 20) b.velocity.z = (t.z - b.position.z) * k;
    } else if (cls === 'BodyGyro') {
      var mt = m.get('maxTorque'); if (mt.x + mt.y + mt.z < mass) return;
      var q = new THREE.Quaternion().setFromRotationMatrix(m.get('cframe')), cur = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      cur.slerp(q, Math.min(1, dt * 8)); b.quaternion.set(cur.x, cur.y, cur.z, cur.w); b.angularVelocity.set(0, 0, 0);
    } else if (cls === 'BodyForce') { var F = m.get('force'); b.force.x += F.x; b.force.y += F.y; b.force.z += F.z; }
    else if (cls === 'BodyThrust') { var Ft = m.get('force').clone().transformDirection(p.get('CFrame')).multiplyScalar(m.get('force').length()); b.force.x += Ft.x; b.force.y += Ft.y; b.force.z += Ft.z; }
    else if (cls === 'BodyAngularVelocity') { var av = m.get('angularvelocity'); b.angularVelocity.set(av.x, av.y, av.z); }
    else if (cls === 'RocketPropulsion' && m.firing) {
      var tg = m.get('Target'), tp = tg ? cfPos(RbxAPI.get(tg, 'CFrame')).add(m.get('TargetOffset')) : null; if (!tp) return;
      var d = tp.clone().sub(new THREE.Vector3(b.position.x, b.position.y, b.position.z)), dist = d.length();
      if (dist < (m.get('TargetRadius') || 4)) { m.fire('ReachedTarget'); return; }
      d.normalize().multiplyScalar(m.get('MaxSpeed') || 30); b.velocity.set(d.x, d.y, d.z); b.force.y += mass * 196.2;
    }
  });
};

/* ---------- explosions ---------- */
RbxRT.explode = function (e) {
  var pos = e.get('Position') || V3(0, 0, 0), r = e.get('BlastRadius') || 4;
  var parts = World.query(pos.x - r, pos.y - r, pos.z - r, pos.x + r, pos.y + r, pos.z + r).filter(function (q) { return q.inst; });
  Explosion(pos.clone(), Math.max(2, r), null);
  if (e.hasListeners('Hit')) {
    parts.forEach(function (q) { var c = new THREE.Vector3(q.p[0], q.p[1], q.p[2]); e.fire('Hit', q.inst, c.distanceTo(pos)); });
    Humanoids.forEach(function (h) { if (h.rbxModel && h.pos.distanceTo(pos) < r + 2) ['Torso', 'Head'].forEach(function (n) { var l = h.rbxModel.find(n); if (l) e.fire('Hit', l, h.pos.distanceTo(pos)); }); });
  }
  RbxRT.later(1, function () { if (!e.destroyed) e.destroy(); });
};
RbxRT.fellOut = function (rec) { if (rec.inst && !rec.inst.destroyed) rec.inst.destroy(); else RbxWorld.remove(rec.inst); };

/* ---------- models ---------- */
RbxRT.bounds = function (o) {
  var mn = V3(1e9, 1e9, 1e9), mx = V3(-1e9, -1e9, -1e9), any = false;
  o.each(function (d) {
    if (!d.isA('BasePart')) return; any = true;
    var c = cfPos(RbxAPI.get(d, 'CFrame')), S = d.get('Size'), h = Math.max(S.x, S.y, S.z) / 2;
    if (d.wp) { mn.min(d.wp.min); mx.max(d.wp.max); } else { mn.min(c.clone().subScalar(h)); mx.max(c.clone().addScalar(h)); }
  });
  if (!any) { mn.set(0, 0, 0); mx.set(0, 0, 0); }
  return { min: mn, max: mx };
};
RbxRT.transformModel = function (o, M4) {
  o.each(function (d) {
    if (!d.isA('BasePart')) return;
    if (d.charOf) { if (d.P.Name === 'Torso') { var p = cfPos(M4.clone().multiply(RbxAPI.get(d, 'CFrame'))); RbxAPI.set(d, 'CFrame', cfNew(p.x, p.y, p.z)); } return; }
    d.P.CFrame = M4.clone().multiply(d.get('CFrame'));
    RbxRT.partChanged(d, 'CFrame');
  });
};
/* Model:MoveTo puts the model's centre there, then lifts it until it's clear of other parts */
RbxRT.moveModel = function (o, p) {
  if (o.isChar || charOfAnc(o)) { var h = o.isChar || charOfAnc(o).isChar; h.pos.set(p.x, p.y + 3, p.z); h.vel.set(0, 0, 0); return; }
  var b = RbxRT.bounds(o), c = b.min.clone().add(b.max).multiplyScalar(0.5);
  var dy = 0, own = new Set(); o.each(function (d) { if (d.wp) own.add(d.wp); });
  var hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2, bottom = p.y - (c.y - b.min.y);
  var under = World.query(p.x - hx, bottom - 0.01, p.z - hz, p.x + hx, bottom + (b.max.y - b.min.y), p.z + hz).filter(function (q) { return !own.has(q); });
  under.forEach(function (q) { dy = Math.max(dy, q.max.y - bottom); });
  RbxRT.transformModel(o, cfNew(p.x - c.x, p.y - c.y + dy, p.z - c.z));
};

/* ---------- rays and regions for scripts ---------- */
RbxRT.isIgnored = function (rec, ignore) {
  if (!ignore.length) return false;
  for (var i = 0; i < ignore.length; i++) { var g = ignore[i]; if (g && (rec.inst === g || rec.inst.isDescendantOf(g))) return true; }
  return false;
};
RbxRT.findPartOnRay = function (ray, ignore) {
  var len = ray.d.length(); if (len < 1e-6) return { multi: [null, ray.o.clone()] };
  ignore = (ignore || []).filter(Boolean);
  var hit = World.raycastParts(ray.o, ray.d, Math.min(len, 5000), function (p) { return !p.inst || RbxRT.isIgnored(p, ignore); });
  // characters too
  var best = hit ? hit.distance : len, part = hit ? hit.part.inst : null, d = ray.d.clone().normalize();
  Humanoids.forEach(function (h) {
    if (h.dead || !h.rbxModel || ignore.some(function (g) { return g === h.rbxModel || h.rbxModel.isDescendantOf(g); })) return;
    var rec = { min: V3(h.pos.x - HX, h.pos.y - HY, h.pos.z - HZ), max: V3(h.pos.x + HX, h.pos.y + HY + 1, h.pos.z + HZ) };
    var r = rayPart(rec, ray.o, d, best);
    if (r && r.distance < best) { best = r.distance; part = h.rbxModel.find(ray.o.y + d.y * r.distance > h.pos.y + 1.3 ? 'Head' : 'Torso'); }
  });
  return { multi: [part, ray.o.clone().addScaledVector(d, best)] };
};
RbxRT.partsInRegion = function (r, ignore, max) {
  ignore = (ignore || []).filter(Boolean);
  var out = World.query(r.min.x, r.min.y, r.min.z, r.max.x, r.max.y, r.max.z).filter(function (q) {
    return q.inst && q.max.x > r.min.x && q.min.x < r.max.x && q.max.y > r.min.y && q.min.y < r.max.y && q.max.z > r.min.z && q.min.z < r.max.z && !RbxRT.isIgnored(q, ignore);
  }).map(function (q) { return q.inst; });
  World.dynamics.forEach(function (q) { if (q.rbx && q.live && q.max.x > r.min.x && q.min.x < r.max.x && q.max.y > r.min.y && q.min.y < r.max.y && q.max.z > r.min.z && q.min.z < r.max.z && !RbxRT.isIgnored(q, ignore)) out.push(q.inst); });
  Humanoids.forEach(function (h) {
    if (h.dead || !h.rbxModel) return;
    if (h.pos.x > r.min.x && h.pos.x < r.max.x && h.pos.y > r.min.y - 2.5 && h.pos.y < r.max.y + 2.5 && h.pos.z > r.min.z && h.pos.z < r.max.z && !ignore.some(function (g) { return g === h.rbxModel; }))
      ['Torso', 'Head', 'Left Leg', 'Right Leg'].forEach(function (n) { var l = h.rbxModel.find(n); if (l) out.push(l); });
  });
  return out.slice(0, max);
};

/* ---------- the mouse ---------- */
RbxRT.mouseHit = function () {
  if (RbxRT._mh && RbxRT._mhT === World.time) return RbxRT._mh;
  var ndc = document.pointerLockElement && !Cam.rmb ? new THREE.Vector2(0, 0) : new THREE.Vector2(Cam.mx / innerWidth * 2 - 1, -(Cam.my / innerHeight) * 2 + 1);
  var rc = RbxRT._rc || (RbxRT._rc = new THREE.Raycaster()); rc.setFromCamera(ndc, World.camera);
  var filt = RbxRT.mouse.P.TargetFilter, me = Game.player && Game.player.rbxModel;
  var ray = new RayV(rc.ray.origin.clone(), rc.ray.direction.clone().multiplyScalar(1000));
  var r = RbxRT.findPartOnRay(ray, [filt, me]);
  RbxRT._mh = { part: r.multi[0], point: r.multi[1], dir: rc.ray.direction.clone(), origin: rc.ray.origin.clone() }; RbxRT._mhT = World.time;
  return RbxRT._mh;
};
RbxRT.mouseGet = function (o, k) {
  switch (k) {
    case 'Hit': case 'hit': { var h = RbxRT.mouseHit(); return cfLookAt(h.point, h.point.clone().add(h.dir)); }
    case 'Target': case 'target': return RbxRT.mouseHit().part;
    case 'Origin': return World.camera.matrixWorld.clone();
    case 'UnitRay': { var h2 = RbxRT.mouseHit(); return new RayV(h2.origin, h2.dir); }
    case 'X': case 'x': return Cam.mx; case 'Y': case 'y': return Cam.my;
    case 'ViewSizeX': return innerWidth; case 'ViewSizeY': return innerHeight - 36;
    case 'Icon': return o.P.Icon || '';
    case 'TargetFilter': return o.P.TargetFilter || null;
    case 'TargetSurface': return RBX_ENUM_ITEMS.NormalId.Top;
  }
  return undefined;
};
RbxRT.mouseSet = function (o, k, v) {
  o.P[k] = v;
  if (k === 'Icon') UI.updateCursor();
};
RbxRT.cursorUrl = function () {
  var ic = RbxRT.mouse && RbxRT.mouse.P.Icon, m = ic && /^rbxasset:\/\/(.+)$/i.exec(ic);
  return m ? Assets.url(rbxPath(m[1])) : null;
};
RbxRT.input = function () {
  var c = World.renderer.domElement, ms = RbxRT.mouse;
  c.addEventListener('mousedown', function (e) {
    if (!Game.running || UI.menuOpen) return;
    if (e.button === 0) ms.fire('Button1Down'); else if (e.button === 2) ms.fire('Button2Down');
    var eq = Game.player && Game.player.equipped; if (e.button === 0 && eq && eq.press) eq.press();
    var h = RbxRT.mouseHit(), part = h.part;
    if (e.button === 0 && part) {        // ClickDetectors
      var cd = part.findClass('ClickDetector') || (part.parent && part.parent.findClass && part.parent.findClass('ClickDetector'));
      if (cd && h.point.distanceTo(Game.player.pos) < (cd.get('MaxActivationDistance') || 32)) cd.fire('MouseClick', RbxRT.localPlayer);
    }
  });
  addEventListener('mouseup', function (e) {
    if (!Game.running) return;
    if (e.button === 0) { ms.fire('Button1Up'); var t = Game.player && Game.player.equipped; if (t && t.release) t.release(Game.player); }
    else if (e.button === 2) ms.fire('Button2Up');
  });
  var lastMove = 0;
  addEventListener('mousemove', function () { if (!Game.running) return; var n = performance.now(); if (n - lastMove > 30) { lastMove = n; ms.fire('Move'); } });
  addEventListener('keydown', function (e) {
    if (!Game.running || UI.chatFocus || UI.menuOpen || e.repeat) return;
    var k = e.key && e.key.length === 1 ? e.key.toLowerCase() : { ArrowUp: '\u0011', ArrowDown: '\u0012', ArrowRight: '\u0013', ArrowLeft: '\u0014', Shift: '0', Enter: '\r', Backspace: '\b', Tab: '\t' }[e.key];
    if (k) ms.fire('KeyDown', k);
  });
  addEventListener('keyup', function (e) {
    if (!Game.running || UI.chatFocus) return;
    var k = e.key && e.key.length === 1 ? e.key.toLowerCase() : null; if (k) ms.fire('KeyUp', k);
  });
};

/* ---------- tools and HopperBins in your Backpack ---------- */
function RbxTool(inst) {
  this.inst = inst; this.isRbx = true; this.model = new THREE.Group();
  var m = /^rbxasset:\/\/(.+)$/i.exec(inst.get('TextureId') || '');
  this.icon = m ? Assets.url(rbxPath(m[1])) : null;
}
Object.defineProperty(RbxTool.prototype, 'name', { get: function () {
  var n = this.inst.P.Name;
  if (n === 'HopperBin' && this.inst.ClassName === 'HopperBin') n = { 1: 'Grab', 2: 'Grab', 3: 'Copy', 4: 'Delete' }[this.inst.get('BinType')] || n;
  return n;
} });
RbxTool.prototype.rebuild = function () {
  var g = this.model; while (g.children.length) g.remove(g.children[0]);
  var inst = this.inst; if (inst.ClassName !== 'Tool') return;
  var handle = inst.find('Handle'); if (!handle || !handle.isA('BasePart')) return;
  // RightGrip: Handle = RightArm * C0 * Grip:inverse(); C0 = CFrame.new(0, -1, 0) * CFrame.Angles(-pi/2, 0, 0)
  var r = inst.get('GripRight'), u = inst.get('GripUp'), f = inst.get('GripForward'), gp = inst.get('GripPos');
  var grip = new THREE.Matrix4().set(r.x, u.x, -f.x, gp.x, r.y, u.y, -f.y, gp.y, r.z, u.z, -f.z, gp.z, 0, 0, 0, 1);
  var c0 = new THREE.Matrix4().makeTranslation(0, -1, 0).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  var flip = new THREE.Matrix4().makeRotationY(Math.PI);           // our rig faces +Z, Roblox -Z
  var handleLocal = flip.multiply(c0).multiply(grip.clone().invert());
  this.handleLocal = handleLocal;
  var hcf = handle.get('CFrame'), inv = hcf.clone().invert();
  var self = this;
  inst.each(function (d) {
    if (!d.isA('BasePart') || d.get('Transparency') >= 0.99) return;
    d.heldBy = Game.player;
    var L = RbxWorld.look(d), rec = { inst: d, cf: d.get('CFrame') }, tmp = { mesh: null, inst: d };
    var groups = RbxWorld.parts(d, L), geo = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], col = [], mats = [], gi = 0;
    for (var tile in groups) {
      var q = groups[tile], n = q.pos.length / 3;
      pos.push.apply(pos, q.pos); nor.push.apply(nor, q.nor); uv.push.apply(uv, q.uv);
      for (var i = 0; i < n; i++) col.push(L.col.r, L.col.g, L.col.b);
      geo.addGroup(gi, n, mats.length); mats.push(RbxWorld.mat(tile, RbxWorld.tBucket(L.t))); gi += n;
    }
    if (!pos.length) return;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    var mesh = new THREE.Mesh(geo, mats); mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(handleLocal).multiply(inv.clone().multiply(d.get('CFrame')));
    g.add(mesh);
  });
};
RbxTool.prototype.onEquip = function (h) {
  var inst = this.inst; this.model.position.set(0, 0, 0);
  RbxRT.equippedTool = this;
  if (inst.ClassName === 'Tool') {
    this.rebuild();
    var ch = RbxRT.localPlayer && RbxRT.localPlayer.character; if (ch) inst.setParent(ch);
    inst.fire('Equipped', RbxRT.mouse);
  } else {
    inst.P.Active = true;
    var icon = { 1: 'GrabCursor', 2: 'GrabCursor', 3: 'CloneCursor', 4: 'HammerCursor' }[inst.get('BinType')];
    if (icon) RbxRT.mouse.P.Icon = 'rbxasset://textures/' + icon + '.png';
    inst.fire('Selected', RbxRT.mouse);
  }
  UI.updateCursor();
};
RbxTool.prototype.onUnequip = function (h) {
  var inst = this.inst; if (RbxRT.equippedTool === this) RbxRT.equippedTool = null;
  if (inst.ClassName === 'Tool') {
    inst.fire('Unequipped');
    var bp = RbxRT.localPlayer && RbxRT.localPlayer.find('Backpack'); if (bp && inst.parent && inst.parent.isChar) inst.setParent(bp);
    inst.each(function (d) { d.heldBy = null; });
  } else { inst.P.Active = false; inst.fire('Deselected'); }
  RbxRT.mouse.P.Icon = '';
  UI.updateCursor();
};
RbxTool.prototype.bin = function () { return this.inst.ClassName === 'HopperBin' ? this.inst.get('BinType') : 0; };
RbxTool.prototype.press = function () {
  var bt = this.bin(); if (!bt) return;
  var hit = RbxRT.mouseHit(), part = hit.part;
  if (!part || part.charOf || part.get('Locked') || !part.isA('BasePart') || !part.wp) return;
  if (bt === 4) {          // Hammer: delete it
    FX.spawn({ tex: 'smoke', pos: cfPos(part.get('CFrame')), vel: new THREE.Vector3(0, 2, 0), life: 0.6, size0: 2, size1: 5, additive: false, opacity: 0.4 });
    part.destroy();
  } else if (bt === 3) {   // Clone: a copy on top, which you then drag
    var c = part.clone(); if (!c) return;
    var cf = part.get('CFrame').clone(); cf.elements[13] += part.wp.max.y - part.wp.min.y; c.P.CFrame = cf; c.P.Anchored = part.get('Anchored');
    c.setParent(part.parent || RbxRT.workspace); RbxRT.drag = { part: c, dy: (c.wp ? (c.wp.max.y - c.wp.min.y) / 2 : 0.6) };
  } else if (bt === 1 || bt === 2) {   // GameTool / Grab: drag it with the mouse
    RbxRT.drag = { part: part, dy: (part.wp.max.y - part.wp.min.y) / 2 };
  }
};
RbxRT.dragUpdate = function () {
  var d = RbxRT.drag; if (!d) return;
  var p = d.part; if (!p.wp || p.destroyed) { RbxRT.drag = null; return; }
  var ndc = document.pointerLockElement ? new THREE.Vector2(0, 0) : new THREE.Vector2(Cam.mx / innerWidth * 2 - 1, -(Cam.my / innerHeight) * 2 + 1);
  var rc = RbxRT._rc2 || (RbxRT._rc2 = new THREE.Raycaster()); rc.setFromCamera(ndc, World.camera);
  var hit = World.raycastParts(rc.ray.origin, rc.ray.direction, 600, function (q) { return q === p.wp || (q.inst && q.inst.isDescendantOf(p)); });
  if (!hit) return;
  var cf = p.get('CFrame').clone(); cf.setPosition(hit.point.x, hit.point.y + d.dy + 0.01, hit.point.z);
  p.P.CFrame = cf; RbxRT.partChanged(p, 'CFrame');
};
RbxTool.prototype.activate = function (h) { if (this.inst.ClassName === 'Tool' && this.inst.get('Enabled') !== false) this.inst.fire('Activated'); };
RbxTool.prototype.release = function (h) { if (this.inst.ClassName === 'Tool') this.inst.fire('Deactivated'); RbxRT.drag = null; };
RbxRT.heldCF = function (part) {
  var h = part.heldBy, t = RbxRT.equippedTool;
  if (!h || !t || !t.handleLocal) return part.get('CFrame');
  h.rarm.updateWorldMatrix(true, false);
  var handle = t.inst.find('Handle'), rel = handle ? handle.get('CFrame').clone().invert().multiply(part.get('CFrame')) : new THREE.Matrix4();
  return h.rarm.matrixWorld.clone().multiply(t.handleLocal).multiply(rel);
};
RbxRT.refreshTools = function () {
  var pl = RbxRT.localPlayer, p = Game.player; if (!pl || !p) return;
  var bp = pl.find('Backpack'), items = bp ? bp.kids.filter(function (k) { return k.isA('BackpackItem'); }) : [];
  if (p.equipped && p.equipped.isRbx && items.indexOf(p.equipped.inst) < 0 && p.equipped.inst.parent && p.equipped.inst.parent.isChar) items.push(p.equipped.inst);
  // keep the hotbar order stable
  var old = (p.tools || []).filter(function (t) { return t.isRbx && items.indexOf(t.inst) >= 0; }).map(function (t) { return t.inst; });
  items.forEach(function (i) { if (old.indexOf(i) < 0) old.push(i); });
  p.tools = old.map(function (i) { var t = RbxRT.toolCache.get(i); if (!t) { t = new RbxTool(i); RbxRT.toolCache.set(i, t); } return t; });
  if (p.equipped && p.equipped.isRbx && p.tools.indexOf(p.equipped) < 0) { p.equipped = null; }
  UI.renderHotbar();
};
RbxRT.equipInst = function (inst) { var t = RbxRT.toolCache.get(inst); if (t && Game.player) Game.player.equip(t); };

/* ---------- Messages and Hints (the grey box in the middle, the black bar at the top) ---------- */
RbxRT.updateMessages = function () {
  var pl = RbxRT.localPlayer, msg = null, hint = null;
  var visible = function (m) { return m.parent && (inWS(m) || (pl && m.isDescendantOf(pl))); };
  var all = [];
  RbxRT.game.each(function (d) { if ((d.ClassName === 'Message' || d.ClassName === 'Hint') && visible(d)) all.push(d); });
  all.forEach(function (d) { if (d.ClassName === 'Hint') hint = d; else msg = d; });
  var m = $('message'), h = $('hint');
  if (msg && String(msg.get('Text') || '') !== '') { rbxText(m, String(msg.get('Text')), { font: 'SourceSansBold', size: 36, color: '#fff', stroke: [0, 0, 0, 0.5], wrap: Math.min(900, innerWidth - 80), align: 'center' }); m.style.display = 'flex'; clearTimeout(UI._mt); m.classList.add('rbxmsg'); }
  else if (m.classList.contains('rbxmsg')) { m.style.display = 'none'; m.classList.remove('rbxmsg'); }
  if (hint && String(hint.get('Text') || '') !== '') { rbxText(h, String(hint.get('Text')), { font: 'SourceSansBold', size: 18, color: '#fff' }); h.style.display = 'flex'; clearTimeout(UI._ht); h.classList.add('rbxmsg'); }
  else if (h.classList.contains('rbxmsg')) { h.style.display = 'none'; h.classList.remove('rbxmsg'); }
};

/* ---------- Fire, Smoke, Sparkles on parts ---------- */
RbxRT.addFx = function (d) {
  var t = d.ClassName === 'Fire' ? 'fire' : d.ClassName === 'Sparkles' ? 'sparkles' : null;
  if (!t || d.fx) return;
  d.fx = { type: t, part: d.parent.wp, acc: 0, enabled: d.get('Enabled') !== false };
  World.fx.push(d.fx);
};

/* ---------- sounds (only ones in your content folder can play) ---------- */
RbxRT.playSound = function (o) {
  var m = /^rbxasset:\/\/(.+)$/i.exec(o.get('SoundId') || '');
  if (!m) return;
  try {
    if (!o.audio) { o.audio = new Audio(Assets.url(rbxPath(m[1]))); o.audio.addEventListener('ended', function () { o.fire('Ended'); }); }
    o.audio.loop = !!o.get('Looped'); o.audio.volume = clamp(o.get('Volume') * 2, 0, 1) * (SETTINGS.volume == null ? 1 : SETTINGS.volume); o.audio.playbackRate = o.get('Pitch') || 1;
    o.audio.currentTime = 0; var pr = o.audio.play(); if (pr && pr.catch) pr.catch(function () {});
    o.P.IsPlaying = true;
  } catch (e) {}
};
RbxRT.stopSound = function (o) { if (o.audio) { o.audio.pause(); } o.P.IsPlaying = false; };
RbxRT.soundChanged = function (o, k) {
  if (!o.audio) return;
  if (k === 'Volume') o.audio.volume = clamp(o.get('Volume') * 2, 0, 1); else if (k === 'Looped') o.audio.loop = !!o.get('Looped'); else if (k === 'Pitch') o.audio.playbackRate = o.get('Pitch') || 1;
  else if (k === 'Playing') { if (o.P.Playing) RbxRT.playSound(o); else RbxRT.stopSound(o); }
};
RbxRT.bubble = function (part, msg) {
  var h = part && (part.charOf || (part.parent && part.parent.isChar)); if (h && h.say) h.say(String(msg));
};
RbxRT.coreGui = function (t, on) {
  if (t === 0 || t === 4) $('plist').style.display = on ? '' : 'none';
  if (t === 2 || t === 4) $('hotbar').style.display = on ? '' : 'none';
  if (t === 3 || t === 4) { $('chatWin').style.display = on ? '' : 'none'; $('chatBar').style.display = on ? '' : 'none'; }
};
RbxRT.later = function (t, fn) { RbxRT.timers.push({ at: World.time + t, fn: fn }); };

/* ---------- every frame ---------- */
RbxRT._ls = 0;
RbxRT.update = function (dt) {
  if (!RbxRT.active) return;
  var rs = RbxRT.services.RunService;
  if (rs) { rs.fire('Stepped', World.time, dt); }
  Lua.step(World.time);
  RbxRT.touches(dt);
  if (RbxRT.timers.length) {
    var due = RbxRT.timers.filter(function (t) { return t.at <= World.time; });
    RbxRT.timers = RbxRT.timers.filter(function (t) { return t.at > World.time; });
    due.forEach(function (t) { try { t.fn(); } catch (e) { log(e.message, 'e'); } });
  }
  if (rs) { rs.fire('Heartbeat', dt); rs.fire('RenderStepped', dt); }
  // other players in the game get a Player too, so leaderboards and scripts see them
  Humanoids.forEach(function (h) { if (h.remote && !h.rbxPlayer) RbxRT.join(h, false); });
  RbxRT.plist.slice().forEach(function (pl) { if (pl.h && Humanoids.indexOf(pl.h) < 0) { RbxRT.service('Players').fire('PlayerRemoving', pl); if (pl.character) pl.character.destroy(); pl.destroy(); RbxRT.plist.splice(RbxRT.plist.indexOf(pl), 1); } });
  Humanoids.forEach(function (h) { if (h.remote && h.rbxPlayer && h.dead !== h._rbxDead) { h._rbxDead = h.dead; if (h.dead && h.rbxHum) h.rbxHum.fire('Died'); else if (!h.dead) RbxRT.spawned(h); } });
  if (RbxGui.dirty) RbxGui.render();
  RbxRT.dragUpdate();
  // leaderstats -> the player list
  RbxRT._ls -= dt;
  if (RbxRT._ls <= 0) {
    RbxRT._ls = 0.5;
    var keys = [];
    RbxRT.players().forEach(function (p) {
      var ls = p.find('leaderstats'); if (!ls) return;
      var s = Game.stats[p.P.Name] || (Game.stats[p.P.Name] = {});
      ls.kids.forEach(function (v) { if (!v.isA('ValueBase')) return; if (keys.indexOf(v.P.Name) < 0) keys.push(v.P.Name); var val = v.get('Value'); s[v.P.Name] = typeof val === 'number' ? Math.floor(val * 100) / 100 : val; });
    });
    var same = PLACE.leaderstats && PLACE.leaderstats.join() === keys.join();
    if (!same) PLACE.leaderstats = keys;
    UI.renderStats();
  }
};

/* ================= ScreenGuis: drawn as page elements over the game ================= */
var RbxGui = {
  dirty: false, tweens: [],
  mine: function (o) {
    var pl = RbxRT.localPlayer, pg = pl && pl.find('PlayerGui');
    return !!(o && pg && (o === pg || o.isDescendantOf(pg)));
  },
  rect: function (o) {
    var W = innerWidth, H = innerHeight - 36, x = 0, y = 0, chain = [];
    for (var a = o; a && a.isA('GuiObject'); a = a.parent) chain.unshift(a);
    chain.forEach(function (g) {
      var P = g.get('Position'), S = g.get('Size'), w = S.xs * W + S.xo, h = S.ys * H + S.yo;
      x += P.xs * W + P.xo; y += P.ys * H + P.yo; W = w; H = h;
    });
    return { x: x, y: y + 36, w: W, h: H };
  },
  css: function (c, t) { return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + (1 - (t || 0)) + ')'; },
  font: function (o) {
    var f = o.get('Font'), map = { 0: ['Arial', 400], 1: ['Arial', 400], 2: ['Arial', 700], 3: ['Source Sans Pro', 400], 4: ['Source Sans Pro', 700], 5: ['Source Sans Pro', 300], 6: ['Source Sans Pro', 400] };
    return map[f] || map[0];
  },
  render: function () {
    RbxGui.dirty = false;
    var root = $('rbxgui');
    if (!root) { root = document.createElement('div'); root.id = 'rbxgui'; root.style.cssText = 'position:fixed;left:0;right:0;top:36px;bottom:0;pointer-events:none;z-index:4;overflow:hidden;'; document.body.appendChild(root); }
    root.innerHTML = '';
    var pl = RbxRT.localPlayer, pg = pl && pl.find('PlayerGui'); if (!pg) return;
    pg.kids.forEach(function (sg) { if (sg.ClassName === 'ScreenGui' && sg.get('Enabled') !== false) sg.kids.forEach(function (k) { RbxGui.node(k, root); }); });
  },
  node: function (o, parentEl) {
    if (!o.isA('GuiObject') || o.get('Visible') === false) return;
    var d = document.createElement('div'), P = o.get('Position'), S = o.get('Size'), st = d.style;
    st.position = 'absolute';
    st.left = 'calc(' + (P.xs * 100) + '% + ' + P.xo + 'px)'; st.top = 'calc(' + (P.ys * 100) + '% + ' + P.yo + 'px)';
    st.width = 'calc(' + (S.xs * 100) + '% + ' + S.xo + 'px)'; st.height = 'calc(' + (S.ys * 100) + '% + ' + S.yo + 'px)';
    st.zIndex = o.get('ZIndex') || 1; st.boxSizing = 'border-box';
    var bt = o.get('BackgroundTransparency');
    if (bt < 1) {
      st.background = RbxGui.css(o.get('BackgroundColor3'), bt);
      var bs = o.get('BorderSizePixel'); if (bs > 0) st.outline = bs + 'px solid ' + RbxGui.css(o.get('BorderColor3'), bt);
    }
    if (o.get('ClipsDescendants')) st.overflow = 'hidden';
    var cls = o.ClassName;
    if (cls === 'TextLabel' || cls === 'TextButton' || cls === 'TextBox') {
      var f = RbxGui.font(o), size = o.P.TextSize || FONT_PX[o.get('FontSize')] || 8;
      if (o.get('Font') === 0 && !o.P.TextSize && o.get('FontSize') === 0) size = 12;
      st.display = 'flex'; st.fontFamily = '"' + f[0] + '", Arial, sans-serif'; st.fontWeight = f[1];
      st.fontSize = size + 'px'; st.color = RbxGui.css(o.get('TextColor3'), o.get('TextTransparency'));
      var xa = o.get('TextXAlignment'), ya = o.get('TextYAlignment');
      st.justifyContent = xa === 0 ? 'flex-start' : xa === 1 ? 'flex-end' : 'center'; st.textAlign = xa === 0 ? 'left' : xa === 1 ? 'right' : 'center';
      st.alignItems = ya === 0 ? 'flex-start' : ya === 2 ? 'flex-end' : 'center';
      st.whiteSpace = o.get('TextWrapped') ? 'pre-wrap' : 'pre'; st.lineHeight = '1';
      if (o.get('TextStrokeTransparency') < 1) st.textShadow = '0 0 1px ' + RbxGui.css(o.get('TextStrokeColor3'), o.get('TextStrokeTransparency')) + ', 0 0 1px ' + RbxGui.css(o.get('TextStrokeColor3'), o.get('TextStrokeTransparency'));
      var tx = String(o.get('Text') == null ? '' : o.get('Text'));
      if (cls === 'TextBox') {
        var inp = document.createElement('input'); inp.value = tx; inp.style.cssText = 'all:unset;width:100%;height:100%;font:inherit;color:inherit;text-align:inherit;pointer-events:auto;';
        inp.onfocus = function () { UI.chatFocus = true; o.fire('Focused'); if (o.get('ClearTextOnFocus')) inp.value = ''; };
        inp.onblur = function () { UI.chatFocus = false; o.P.Text = inp.value; o.fire('FocusLost', false); };
        inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') { o.P.Text = inp.value; UI.chatFocus = false; inp.blur(); o.fire('FocusLost', true); } };
        d.appendChild(inp);
      } else {
        var sp = document.createElement('span'); sp.textContent = tx; d.appendChild(sp);
        if (o.get('TextScaled')) { var rr = RbxGui.rect(o); st.fontSize = Math.max(8, Math.min(rr.h * 0.85, rr.w / Math.max(1, tx.length) * 1.9, 100)) + 'px'; }
      }
    }
    if (cls === 'ImageLabel' || cls === 'ImageButton') {
      var m = /^rbxasset:\/\/(.+)$/i.exec(o.get('Image') || '');
      if (m) { st.backgroundImage = 'url("' + Assets.url(rbxPath(m[1])) + '")'; st.backgroundSize = '100% 100%'; st.opacity = 1 - (o.get('ImageTransparency') || 0); }
    }
    if (o.isA('GuiButton')) {
      st.pointerEvents = 'auto'; st.cursor = 'pointer';
      d.onmousedown = function (e) { e.stopPropagation(); o.fire('MouseButton1Down', e.clientX, e.clientY); };
      d.onmouseup = function (e) { o.fire('MouseButton1Up', e.clientX, e.clientY); };
      d.onclick = function (e) { e.stopPropagation(); o.fire('MouseButton1Click'); };
      if (o.get('AutoButtonColor') && bt < 1) { d.onmouseenter = function () { d.style.filter = 'brightness(0.8)'; }; d.onmouseleave = function () { d.style.filter = ''; }; }
    } else if (o.get('Active')) st.pointerEvents = 'auto';
    if (o.hasListeners('MouseEnter') || o.hasListeners('MouseLeave')) { st.pointerEvents = 'auto'; d.addEventListener('mouseenter', function () { o.fire('MouseEnter'); }); d.addEventListener('mouseleave', function () { o.fire('MouseLeave'); }); }
    parentEl.appendChild(d);
    o.kids.forEach(function (k) { RbxGui.node(k, d); });
  },
  tween: function (o, to, t) {
    for (var k in to) if (to[k]) o.P[k] = to[k];        // jumps there (animated tweens later)
    RbxGui.dirty = true;
  }
};

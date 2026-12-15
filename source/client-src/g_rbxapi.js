/* ================= what the scripts can see: properties, methods and events, by class =================
   and RbxRT, which ties the place's instances to the game: players and characters, tools, touches,
   Messages/Hints, ScreenGuis, explosions, welds, sounds, leaderstats. */

var RbxAPI = { NOPE: {} };
var FONT_PX = [8, 9, 10, 11, 12, 14, 18, 24, 36, 48, 28, 32, 42, 60, 96];
function cap(k) { return k.charAt(0).toUpperCase() + k.slice(1); }

/* ---------- events ---------- */
var RBX_EVENTS = {
  Instance: ['Changed', 'ChildAdded', 'ChildRemoved', 'DescendantAdded', 'DescendantRemoving', 'AncestryChanged'],
  BasePart: ['Touched', 'TouchEnded', 'StoppedTouching', 'LocalSimulationTouched'],
  Humanoid: ['Died', 'HealthChanged', 'Running', 'Jumping', 'Climbing', 'FreeFalling', 'GettingUp', 'StateChanged', 'Touched', 'MoveToFinished', 'Seated', 'Swimming', 'FallingDown', 'PlatformStanding', 'Strafing'],
  Players: ['PlayerAdded', 'PlayerRemoving'], Player: ['CharacterAdded', 'CharacterRemoving', 'Chatted', 'Idled'],
  Tool: ['Activated', 'Deactivated', 'Equipped', 'Unequipped'], HopperBin: ['Selected', 'Deselected'],
  ClickDetector: ['MouseClick', 'MouseHoverEnter', 'MouseHoverLeave'], Explosion: ['Hit'],
  GuiButton: ['MouseButton1Click', 'MouseButton1Down', 'MouseButton1Up', 'MouseButton2Click', 'MouseButton2Down', 'MouseButton2Up'],
  GuiObject: ['MouseEnter', 'MouseLeave', 'MouseMoved', 'InputBegan', 'InputEnded'], TextBox: ['FocusLost', 'Focused'],
  RunService: ['Stepped', 'Heartbeat', 'RenderStepped'], Sound: ['Ended', 'Played', 'Stopped', 'DidLoop'],
  Mouse: ['Button1Down', 'Button1Up', 'Button2Down', 'Button2Up', 'Move', 'KeyDown', 'KeyUp', 'Idle', 'WheelForward', 'WheelBackward'],
  UserInputService: ['InputBegan', 'InputEnded', 'InputChanged', 'TouchTap'], Workspace: [], Model: [],
  DataModel: ['ItemChanged', 'Close'], Lighting: ['LightingChanged'], Teams: [], Team: ['PlayerAdded', 'PlayerRemoved'],
  BindableEvent: ['Event'], RemoteEvent: ['OnServerEvent', 'OnClientEvent'], Dialog: ['DialogChoiceSelected'], Seat: [], VehicleSeat: [],
  MarketplaceService: ['PromptPurchaseFinished'], ContextActionService: []
};
function rbxEvent(inst, k) {
  var names = [k, cap(k)];
  for (var c = inst.ClassName; c; c = RBX_SUPER[c] || (c !== 'Instance' ? 'Instance' : null)) {
    var list = RBX_EVENTS[c]; if (!list) continue;
    for (var i = 0; i < names.length; i++) if (list.indexOf(names[i]) >= 0) return names[i];
  }
  if (k === 'touched') return rbxIsA(inst.ClassName, 'BasePart') ? 'Touched' : null;
  return null;
}

/* ---------- reading a property ---------- */
function charPartCF(inst) {
  var h = inst.charOf, piece = { Head: h.head, Torso: h.torso, HumanoidRootPart: h.torso, 'Left Arm': h.larm, 'Right Arm': h.rarm, 'Left Leg': h.lleg, 'Right Leg': h.rleg }[inst.P.Name];
  if (!piece) return cfNew(h.pos.x, h.pos.y, h.pos.z);
  piece.updateWorldMatrix(true, false);
  var m = piece.matrixWorld.clone();
  // the character model faces +Z; a Roblox CFrame looks down -Z
  var e = m.elements; for (var i = 0; i < 3; i++) { e[i] = -e[i]; e[8 + i] = -e[8 + i]; }
  if (inst.P.Name === 'Head') { m.elements[13] += 0; }
  return m;
}
RbxAPI.get = function (o, k) {
  var cls = o.ClassName;
  switch (k) {
    case 'Name': return o.P.Name;
    case 'Parent': return o.parent;
    case 'ClassName': case 'className': return cls;
    case 'Archivable': case 'archivable': return o.P.Archivable !== false;
  }
  if (o.isA('BasePart')) {
    if (o.charOf || o.heldBy) {
      var cf = o.charOf ? charPartCF(o) : RbxRT.heldCF(o);
      if (k === 'CFrame' || k === 'CoordinateFrame') return cf;
      if (k === 'Position' || k === 'position') return cfPos(cf);
      if (k === 'Velocity') { var h = o.charOf || o.heldBy; return h.vel ? h.vel.clone() : V3(0, 0, 0); }
    }
    switch (k) {
      case 'Position': case 'position': return cfPos(o.get('CFrame'));
      case 'CoordinateFrame': return o.get('CFrame').clone();
      case 'CFrame': return o.get('CFrame').clone();
      case 'Rotation': case 'rotation': { var r = new THREE.Euler().setFromRotationMatrix(o.get('CFrame'), 'XYZ'); return V3(r.x * 180 / Math.PI, r.y * 180 / Math.PI, r.z * 180 / Math.PI); }
      case 'Size': case 'size': return o.get('Size').clone();
      case 'BrickColor': case 'brickColor': return o.P.Color instanceof THREE.Color && !o.P.BrickColor ? BCv.near(o.P.Color) : o.get('BrickColor');
      case 'Color': return o.P.Color instanceof THREE.Color ? o.P.Color.clone() : o.get('BrickColor').color();
      case 'Velocity': case 'velocity': { var b = o.wp && o.wp.body; return b && o.wp.dynamic ? V3(b.velocity.x, b.velocity.y, b.velocity.z) : (o.P.Velocity || V3(0, 0, 0)).clone(); }
      case 'RotVelocity': { var b2 = o.wp && o.wp.body; return b2 && o.wp.dynamic ? V3(b2.angularVelocity.x, b2.angularVelocity.y, b2.angularVelocity.z) : V3(0, 0, 0); }
      case 'TopSurface': case 'BottomSurface': case 'FrontSurface': case 'BackSurface': case 'LeftSurface': case 'RightSurface':
        return rbxEnumItem('SurfaceType', (o.P.Srf || [3, 4, 0, 0, 0, 0])[['TopSurface', 'BottomSurface', 'FrontSurface', 'BackSurface', 'LeftSurface', 'RightSurface'].indexOf(k)]);
      case 'Mass': return o.get('Size').x * o.get('Size').y * o.get('Size').z * 0.7;
      case 'ReceiveAge': return 0;
    }
  }
  if (cls === 'Humanoid') {
    var hh = o.h;
    switch (k) {
      case 'Health': return hh ? (hh.dead ? 0 : hh.health) : (o.P.Health == null ? 100 : o.P.Health);
      case 'MaxHealth': return hh ? hh.maxHealth : (o.P.MaxHealth == null ? 100 : o.P.MaxHealth);
      case 'WalkSpeed': return hh ? (hh.walkSpeed == null ? 16 : hh.walkSpeed) : (o.P.WalkSpeed == null ? 16 : o.P.WalkSpeed);
      case 'Jump': return hh ? hh.state === 'jump' : false;
      case 'Torso': return o.parent && o.parent.find('Torso');
      case 'RootPart': return o.parent && (o.parent.find('HumanoidRootPart') || o.parent.find('Torso'));
      case 'MoveDirection': return hh ? hh.move.clone() : V3(0, 0, 0);
      case 'TargetPoint': return RbxRT.mouseHit().point;
      case 'FloorMaterial': return RBX_ENUM_ITEMS.Material.Plastic;
      case 'RigType': return 0;
    }
  }
  if (cls === 'Players') {
    if (k === 'LocalPlayer' || k === 'localPlayer') return RbxRT.localPlayer;
    if (k === 'NumPlayers' || k === 'numPlayers') return RbxRT.players().length;
    if (k === 'MaxPlayers' || k === 'maxPlayers') return 10;
  }
  if (cls === 'Player') {
    switch (k) {
      case 'Character': case 'character': return o.character || null;
      case 'userId': case 'UserId': return o.P.userId || 0;
      case 'TeamColor': return o.get('TeamColor'); case 'Neutral': return o.P.Neutral !== false;
      case 'AccountAge': return 365; case 'MembershipType': return RBX_ENUM_ITEMS.MembershipType.None; case 'DataReady': return true;
      case 'DisplayName': return o.P.Name;
    }
  }
  if (cls === 'DataModel') {
    switch (k) {
      case 'Workspace': case 'workspace': return RbxRT.workspace;
      case 'PlaceId': return PLACE.id; case 'CreatorId': return 1; case 'JobId': return 'cartblox'; case 'GameId': return PLACE.id; case 'PlaceVersion': return 1;
      case 'CreatorType': return 0; case 'VIPServerId': return ''; case 'VIPServerOwnerId': return 0;
    }
    var sv = RbxRT.serviceByName(k); if (sv) return sv;
  }
  if (cls === 'Workspace') {
    if (k === 'CurrentCamera') return RbxRT.camera;
    if (k === 'Gravity') return 196.2;
    if (k === 'DistributedGameTime') return World.time;
    if (k === 'FilteringEnabled') return false;
  }
  if (cls === 'Camera') {
    if (k === 'CoordinateFrame' || k === 'CFrame') { var c = World.camera.matrixWorld.clone(); return c; }
    if (k === 'Focus') { var p = Game.player; return cfNew(p.pos.x, p.pos.y + 1.5, p.pos.z); }
    if (k === 'CameraSubject') return o.P.CameraSubject || (RbxRT.localPlayer && RbxRT.localPlayer.character && RbxRT.localPlayer.character.find('Humanoid'));
    if (k === 'ViewportSize') return new THREE.Vector2(innerWidth, innerHeight);
  }
  if (cls === 'Lighting') {
    if (k === 'TimeOfDay') return o.P.TimeOfDay || '14:00:00';
  }
  if (o.isA('GuiObject') || o.isA('LayerCollector')) {
    if (k === 'AbsolutePosition' || k === 'AbsoluteSize') { var r2 = RbxGui.rect(o); return k === 'AbsolutePosition' ? new THREE.Vector2(r2.x, r2.y) : new THREE.Vector2(r2.w, r2.h); }
    if (k === 'TextBounds') return new THREE.Vector2((String(o.get('Text') || '').length) * 7, 14);
  }
  if (cls === 'Sound' && (k === 'IsPlaying' || k === 'isPlaying' || k === 'Playing')) return !!(o.audio && !o.audio.paused);
  if (cls === 'Mouse') return RbxRT.mouseGet(o, k);
  if (k in o.P) return o.P[k];
  var d = rbxDefault(cls, k); if (d !== undefined) return d;
  return undefined;
};
RbxAPI.index = function (o, k) {
  var v = RbxAPI.get(o, k);
  if (v !== undefined) {
    var et = RBX_PROP_ENUM[k];
    if (et && typeof v === 'number') return rbxEnumItem(et, v);
    if (v instanceof THREE.Vector3 || v instanceof THREE.Matrix4 || v instanceof THREE.Color) return v.clone();
    return v;
  }
  var m = RbxAPI.method(o, k); if (m) return m;
  var ev = rbxEvent(o, k); if (ev) return o.signal(ev);
  var c = o.find(k); if (c) return c;
  if (o.ClassName === 'DataModel') { var s = RbxRT.serviceByName(k); if (s) return s; }
  return null;
};

/* ---------- setting a property ---------- */
RbxAPI.set = function (o, k, v) {
  var cls = o.ClassName;
  if (k === 'Parent' || k === 'parent') { if (v !== null && !(v instanceof Inst)) throw new Error('bad Parent'); o.setParent(v); return; }
  if (k === 'Name' || k === 'name') { o.P.Name = v == null ? '' : String(v); RbxRT.changed(o, 'Name'); return; }
  if (k === 'archivable' || k === 'Archivable') { o.P.Archivable = !!v; return; }
  var et = RBX_PROP_ENUM[k]; if (et) v = rbxEnumValue(et, v);
  if (o.isA('BasePart')) {
    if ((o.charOf) && (k === 'CFrame' || k === 'Position' || k === 'position' || k === 'CoordinateFrame')) {
      var hc = o.charOf, p = v instanceof THREE.Matrix4 ? cfPos(v) : v;
      if (p) { var dy = o.P.Name === 'Head' ? -1.5 : 0; hc.pos.set(p.x, p.y + dy - 0.5 + 0.5, p.z); hc.vel.set(0, 0, 0); if (hc.isPlayer && window.MP) MP.lastSend = 0; }
      return;
    }
    if (o.charOf) { if (k === 'Velocity' && v) { o.charOf.vel.copy(v); if (v.y > 0) o.charOf.ground = null; } return; }
    switch (k) {
      case 'Position': case 'position': { var cf = o.get('CFrame').clone(); cf.setPosition(v.x, v.y, v.z); o.P.CFrame = cf; RbxRT.partChanged(o, 'CFrame'); return; }
      case 'CFrame': case 'CoordinateFrame': o.P.CFrame = v.clone(); RbxRT.partChanged(o, 'CFrame'); return;
      case 'Rotation': case 'rotation': { var cf2 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(v.x * Math.PI / 180, v.y * Math.PI / 180, v.z * Math.PI / 180, 'XYZ')); var pp = cfPos(o.get('CFrame')); cf2.setPosition(pp.x, pp.y, pp.z); o.P.CFrame = cf2; RbxRT.partChanged(o, 'CFrame'); return; }
      case 'Size': case 'size': o.P.Size = V3(Math.max(0.2, v.x), Math.max(0.2, v.y), Math.max(0.2, v.z)); RbxRT.partChanged(o, 'Size'); return;
      case 'BrickColor': case 'brickColor': o.P.BrickColor = v instanceof BCv ? v : new BCv(+v || 194); delete o.P.Color; RbxRT.partChanged(o, 'BrickColor'); return;
      case 'Color': o.P.Color = v.clone ? v.clone() : v; o.P.BrickColor = BCv.near(v); RbxRT.partChanged(o, 'Color'); return;
      case 'Velocity': case 'velocity': o.P.Velocity = v.clone(); if (o.wp && o.wp.dynamic && o.wp.body) { o.wp.body.velocity.set(v.x, v.y, v.z); o.wp.body.wakeUp(); } RbxRT.changed(o, k); return;
      case 'RotVelocity': if (o.wp && o.wp.dynamic && o.wp.body) { o.wp.body.angularVelocity.set(v.x, v.y, v.z); o.wp.body.wakeUp(); } return;
      case 'TopSurface': case 'BottomSurface': case 'FrontSurface': case 'BackSurface': case 'LeftSurface': case 'RightSurface': {
        var srf = (o.P.Srf || [3, 4, 0, 0, 0, 0]).slice(); srf[['TopSurface', 'BottomSurface', 'FrontSurface', 'BackSurface', 'LeftSurface', 'RightSurface'].indexOf(k)] = v; o.P.Srf = srf;
        RbxRT.partChanged(o, 'Srf'); return;
      }
      case 'Transparency': case 'Reflectance': case 'CanCollide': case 'Anchored': case 'Shape': case 'Material':
        o.P[k] = k === 'CanCollide' || k === 'Anchored' ? !!v : v; RbxRT.partChanged(o, k); return;
    }
  }
  if (cls === 'Humanoid') {
    var h = o.h;
    switch (k) {
      case 'Health': if (h) { if (h.dead) return; var nv = clamp(+v || 0, 0, h.maxHealth); if (nv < h.health && h.ff > 0) return; h.setHealth(nv); if (nv <= 0) h.die(); } else o.P.Health = +v; RbxRT.changed(o, k); return;
      case 'MaxHealth': if (h) { h.maxHealth = Math.max(1, +v || 100); h.setHealth(Math.min(h.health, h.maxHealth)); } o.P.MaxHealth = +v; return;
      case 'WalkSpeed': if (h) h.walkSpeed = +v; o.P.WalkSpeed = +v; return;
      case 'JumpPower': if (h) h.jumpPower = +v; o.P.JumpPower = +v; return;
      case 'Jump': if (h && v) h.jumpReq = true; return;
      case 'Sit': if (h) h.sitting = !!v; return;
      case 'PlatformStand': if (h) h.platformStand = !!v; return;
    }
  }
  if (o.isA('ValueBase') && k === 'Value') {
    if (cls === 'IntValue' || cls === 'IntConstrainedValue') v = Math.floor(+v || 0);
    else if (cls === 'NumberValue' || cls === 'DoubleConstrainedValue') v = +v || 0;
    else if (cls === 'StringValue') v = v == null ? '' : String(v);
    else if (cls === 'BoolValue') v = !!v;
    if (cls === 'IntConstrainedValue' || cls === 'DoubleConstrainedValue') v = clamp(v, o.get('MinValue'), o.get('MaxValue'));
    if (o.P.Value === v && typeof v !== 'object') return;
    o.P.Value = v;
    o.fire('Changed', v);
    RbxRT.valueChanged(o);
    return;
  }
  if (cls === 'Player') {
    if (k === 'Character') { o.character = v; return; }
    if (k === 'TeamColor') { o.P.TeamColor = v; RbxRT.changed(o, k); return; }
  }
  if (cls === 'Lighting') { o.P[k] = v; RbxRT.lightingChanged(); RbxRT.changed(o, k); return; }
  if (cls === 'Mouse') { RbxRT.mouseSet(o, k, v); return; }
  if (cls === 'Sound') { o.P[k] = v; RbxRT.soundChanged(o, k); return; }
  o.P[k] = v;
  RbxRT.changed(o, k);
};

/* ---------- methods ---------- */
var RbxM = {};
RbxM.FindFirstChild = function (o, n, deep) { return o.find(String(n), !!deep); };
RbxM.FindFirstChildOfClass = function (o, c) { return o.findClass(c); };
RbxM.FindFirstChildWhichIsA = function (o, c) { return o.findIsA(c); };
RbxM.FindFirstAncestor = function (o, n) { for (var p = o.parent; p; p = p.parent) if (p.P.Name === n) return p; return null; };
RbxM.FindFirstAncestorOfClass = function (o, c) { for (var p = o.parent; p; p = p.parent) if (p.ClassName === c) return p; return null; };
RbxM.GetChildren = function (o) { return o.kids.slice(); }; RbxM.children = RbxM.GetChildren; RbxM.getChildren = RbxM.GetChildren;
RbxM.GetDescendants = function (o) { return o.descendants(); };
RbxM.Clone = function (o) { return o.clone(); };
RbxM.Destroy = function (o) { o.destroy(); };
RbxM.Remove = function (o) { o.setParent(null); }; RbxM.remove = RbxM.Remove;
RbxM.IsA = function (o, c) { return o.isA(c); };
RbxM.GetFullName = function (o) { return o.fullName(); };
RbxM.ClearAllChildren = function (o) { o.kids.slice().forEach(function (k) { k.destroy(); }); };
RbxM.IsDescendantOf = function (o, a) { return a ? o.isDescendantOf(a) : false; };
RbxM.IsAncestorOf = function (o, d) { return d ? d.isDescendantOf(o) : false; };
RbxM.GetPropertyChangedSignal = function (o, p) { return o.signal('Changed'); };
RbxM.WaitForChild = { luaMethod: 'WaitForChild' };
RbxM.GetDebugId = function (o) { return String(o.uid); };
// parts and models
RbxM.BreakJoints = function (o) { RbxRT.breakJoints(o); };
RbxM.MakeJoints = function (o) { };
RbxM.GetMass = function (o) { var S = o.get('Size'); return S.x * S.y * S.z * 0.7; };
RbxM.GetTouchingParts = function (o) { return RbxRT.touching(o); };
RbxM.GetConnectedParts = function (o) { return [o]; };
RbxM.GetRootPart = function (o) { return o; };
RbxM.IsGrounded = function (o) { return !!o.get('Anchored'); };
RbxM.SetNetworkOwner = function () { }; RbxM.GetNetworkOwner = function () { return null; };
RbxM.Resize = function (o, face, n) { return true; };
RbxM.MoveTo = function (o, p) {
  if (o.ClassName === 'Humanoid') { if (o.h) o.h.moveTo = p.clone(); return; }
  RbxRT.moveModel(o, p);
};
RbxM.GetModelCFrame = function (o) { var b = RbxRT.bounds(o), c = b.min.clone().add(b.max).multiplyScalar(0.5); return cfNew(c.x, c.y, c.z); };
RbxM.GetModelSize = function (o) { var b = RbxRT.bounds(o); return b.max.clone().sub(b.min); }; RbxM.GetExtentsSize = RbxM.GetModelSize;
RbxM.GetBoundingBox = function (o) { var b = RbxRT.bounds(o), c = b.min.clone().add(b.max).multiplyScalar(0.5); return { multi: [cfNew(c.x, c.y, c.z), b.max.clone().sub(b.min)] }; };
RbxM.GetPrimaryPartCFrame = function (o) { var p = o.P.PrimaryPart; return p ? RbxAPI.get(p, 'CFrame') : RbxM.GetModelCFrame(o); };
RbxM.SetPrimaryPartCFrame = function (o, cf) { var p = o.P.PrimaryPart; if (!p) throw new Error('Model does not have a PrimaryPart'); RbxRT.transformModel(o, cf.clone().multiply(RbxAPI.get(p, 'CFrame').invert())); };
RbxM.TranslateBy = function (o, v) { RbxRT.transformModel(o, cfNew(v.x, v.y, v.z)); };
RbxM.MakeJoints = function () { };
// the DataModel / services
RbxM.GetService = function (o, n) { return RbxRT.service(n); }; RbxM.getService = RbxM.GetService; RbxM.service = RbxM.GetService; RbxM.FindService = function (o, n) { return RbxRT.serviceByName(n); };
RbxM.IsLoaded = function () { return true; };
RbxM.GetPlayers = function () { return RbxRT.players(); }; RbxM.getPlayers = RbxM.GetPlayers; RbxM.players = RbxM.GetPlayers;
RbxM.GetPlayerFromCharacter = function (o, c) { return RbxRT.players().filter(function (p) { return p.character && c && p.character === c; })[0] || null; };
RbxM.getPlayerFromCharacter = RbxM.GetPlayerFromCharacter; RbxM.playerFromCharacter = RbxM.GetPlayerFromCharacter;
RbxM.GetPlayerByUserId = function (o, id) { return RbxRT.players().filter(function (p) { return p.P.userId === id; })[0] || null; };
RbxM.FindPartOnRay = function (o, ray, ignore) { return RbxRT.findPartOnRay(ray, ignore ? [ignore] : []); };
RbxM.findPartOnRay = RbxM.FindPartOnRay;
RbxM.FindPartOnRayWithIgnoreList = function (o, ray, list) { return RbxRT.findPartOnRay(ray, list || []); };
RbxM.FindPartsInRegion3 = function (o, r, ignore, max) { return RbxRT.partsInRegion(r, ignore ? [ignore] : [], max || 20); };
RbxM.findPartsInRegion3 = RbxM.FindPartsInRegion3;
RbxM.FindPartsInRegion3WithIgnoreList = function (o, r, list, max) { return RbxRT.partsInRegion(r, list || [], max || 20); };
RbxM.GetRealPhysicsFPS = function () { return 60; }; RbxM.GetNumAwakeParts = function () { return World.dynamics.length; };
RbxM.SetMinutesAfterMidnight = function (o, m) { var h = m / 60; o.P.TimeOfDay = Math.floor(h) + ':' + ('0' + Math.floor(m % 60)).slice(-2) + ':00'; RbxRT.lightingChanged(); };
RbxM.GetMinutesAfterMidnight = function (o) { return RbxRT.clock(o) * 60; }; RbxM.getMinutesAfterMidnight = RbxM.GetMinutesAfterMidnight;
RbxM.GetSunDirection = function () { return World.sunDir.clone(); }; RbxM.GetMoonDirection = function () { return World.sunDir.clone().negate(); };
// players
RbxM.GetMouse = function (o) { return RbxRT.mouse; };
RbxM.LoadCharacter = function (o) { if (o === RbxRT.localPlayer && Game.player) Game.player.respawn(); };
RbxM.Kick = function (o, msg) { if (o === RbxRT.localPlayer) { UI.message(msg || 'You have been kicked from the game', 6); setTimeout(function () { Game.leave(); }, 3000); } };
RbxM.IsFriendsWith = function () { return false; }; RbxM.IsInGroup = function () { return false; }; RbxM.GetRankInGroup = function () { return 0; }; RbxM.GetRoleInGroup = function () { return 'Guest'; };
RbxM.HasAppearanceLoaded = function () { return true; }; RbxM.DistanceFromCharacter = function (o, p) { var c = o.character, t = c && c.find('Torso'); return t ? cfPos(RbxAPI.get(t, 'CFrame')).distanceTo(p) : 0; };
RbxM.WaitForDataReady = function () { return true; }; RbxM.waitForDataReady = RbxM.WaitForDataReady;
function dkey(k) { return 'rbxdata.' + PLACE.id + '.' + k; }
RbxM.SaveNumber = function (o, k, v) { store(dkey(k), +v || 0); }; RbxM.LoadNumber = function (o, k) { return +(store(dkey(k)) || 0); };
RbxM.SaveString = function (o, k, v) { store(dkey(k), String(v)); }; RbxM.LoadString = function (o, k) { return String(store(dkey(k)) || ''); };
RbxM.SaveBoolean = function (o, k, v) { store(dkey(k), !!v); }; RbxM.LoadBoolean = function (o, k) { return !!store(dkey(k)); };
RbxM.SaveInstance = function () { }; RbxM.LoadInstance = function () { return null; };
RbxM.GetFriendsOnline = function () { return []; }; RbxM.GetUnder13 = function () { return false; };
// humanoids
RbxM.TakeDamage = function (o, n) { if (o.h) o.h.takeDamage(+n || 0); else { o.P.Health = Math.max(0, (o.P.Health == null ? 100 : o.P.Health) - n); } };
RbxM.LoadAnimation = function (o, a) { return RbxRT.animTrack(a); };
RbxM.EquipTool = function (o, t) { if (o.h && o.h.isPlayer) RbxRT.equipInst(t); };
RbxM.UnequipTools = function (o) { if (o.h) o.h.unequip(); };
RbxM.ChangeState = function () { }; RbxM.GetState = function (o) { return RBX_ENUM_ITEMS.HumanoidStateType.Running; }; RbxM.SetStateEnabled = function () { };
RbxM.GetPlayingAnimationTracks = function () { return []; }; RbxM.RemoveAccessories = function () { };
// Debris
RbxM.AddItem = function (o, item, t) { RbxRT.later(t == null ? 10 : +t, function () { if (item && !item.destroyed) item.destroy(); }); }; RbxM.addItem = RbxM.AddItem;
// sounds
RbxM.Play = function (o) { RbxRT.playSound(o); }; RbxM.play = RbxM.Play;
RbxM.Stop = function (o) { RbxRT.stopSound(o); }; RbxM.stop = RbxM.Stop;
RbxM.Pause = function (o) { if (o.audio) o.audio.pause(); }; RbxM.pause = RbxM.Pause; RbxM.Resume = RbxM.Play;
// GUI
RbxM.TweenPosition = function (o, to, dir, style, t, override, cb) { RbxGui.tween(o, { Position: to }, t); return true; };
RbxM.TweenSize = function (o, to, dir, style, t) { RbxGui.tween(o, { Size: to }, t); return true; };
RbxM.TweenSizeAndPosition = function (o, size, pos, dir, style, t) { RbxGui.tween(o, { Size: size, Position: pos }, t); return true; };
RbxM.CaptureFocus = function () { }; RbxM.ReleaseFocus = function () { };
// misc services
RbxM.AwardBadge = function (o, uid, id) { log('Badge awarded: ' + id, 'i'); return true; }; RbxM.UserHasBadge = function () { return false; };
RbxM.AwardPoints = function () { return true; }; RbxM.PromptPurchase = function () { }; RbxM.PromptProductPurchase = function () { };
RbxM.Teleport = function () { UI.hint('Teleporting to other places isn\'t supported here', 4); };
RbxM.Preload = function () { }; RbxM.LoadAsset = function () { return RbxRT.create('Model'); };
RbxM.SetCoreGuiEnabled = function (o, t, on) { RbxRT.coreGui(rbxEnumValue('CoreGuiType', t), on); };
RbxM.GetCoreGuiEnabled = function () { return true; }; RbxM.SetCore = function () { }; RbxM.GetCore = function () { return null; };
RbxM.GetTeams = function (o) { return o.kids.filter(function (k) { return k.ClassName === 'Team'; }); };
RbxM.Chat = function (o, part, msg) { RbxRT.bubble(part, msg); };
RbxM.IsServer = function () { return true; }; RbxM.IsClient = function () { return true; }; RbxM.IsStudio = function () { return false; }; RbxM.IsRunning = function () { return true; };
RbxM.GetAsync = function () { throw new Error('Http requests are not enabled'); }; RbxM.PostAsync = RbxM.GetAsync;
RbxM.JSONEncode = function (o, v) { return JSON.stringify(v); }; RbxM.JSONDecode = function (o, s) { return JSON.parse(s); };
RbxM.GenerateGUID = function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); };
RbxM.Fire = function (o) { if (o.ClassName === 'RocketPropulsion') o.firing = true; else if (o.ClassName === 'BindableEvent') o.fire('Event', [].slice.call(arguments, 1)); };
RbxM.Abort = function (o) { o.firing = false; };
RbxM.IsKeyDown = function (o, k) { return false; }; RbxM.GetMouseLocation = function () { return new THREE.Vector2(Cam.mx, Cam.my); };
RbxM.GetUserThumbnailAsync = function () { return { multi: ['', true] }; };
RbxM.GetProductInfo = function () { return { Name: 'Item', PriceInRobux: 0 }; };
RbxM.GetRankInGroup = function () { return 0; };
RbxM.Invoke = function () { return null; };
RbxM.GetNameFromUserIdAsync = function (o, id) { return 'Player' + id; }; RbxM.GetUserIdFromNameAsync = function () { return 1; };
RbxAPI.method = function (o, k) {
  var f = RbxM[k] || RbxM[cap(k)];
  if (!f) return null;
  if (f.luaMethod) return f;
  return f.__api || (f.__api = function () { var a = Array.prototype.slice.call(arguments); if (!(a[0] instanceof Inst)) throw new Error('Expected \':\' not \'.\' calling member function ' + k); return f.apply(null, a); });
};
RbxAPI.enumType = function (name) {
  RbxAPI._et = RbxAPI._et || {};
  if (!RBX_ENUMS[name]) return null;
  return RbxAPI._et[name] || (RbxAPI._et[name] = { isEnumType: true, name: name });
};

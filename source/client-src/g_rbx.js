/* ================= Roblox places from real .rbxl files (Crossroads, ROBLOX HQ, Person299's Minigames, NDS) =================
   The place's whole instance tree is kept as instances (Workspace, Lighting, StarterPack, Scripts...), the way the
   engine kept a DataModel. Parts in Workspace are drawn in batches (one mesh per surface type and 128-stud area of the
   map) and a part gets a mesh of its own as soon as a script moves, recolours, unanchors or removes it.
   The scripts themselves run in g_lua.js. */

var RBX_PAL = %%RBXPAL%%;          // BrickColor number -> [name, r, g, b] (all 208, from rbx-dom)
var RBX_PAL_BY_NAME = {};
for (var _k in RBX_PAL) RBX_PAL_BY_NAME[RBX_PAL[_k][0]] = +_k;

/* ---------- value types (what Lua sees as Vector3, CFrame, Color3, BrickColor, UDim2...) ---------- */
function BCv(n) { this.n = RBX_PAL[n] ? n : 194; }
BCv.prototype.rgb = function () { return RBX_PAL[this.n]; };
BCv.prototype.color = function () { var c = RBX_PAL[this.n]; return new THREE.Color(c[1] / 255, c[2] / 255, c[3] / 255); };
BCv.prototype.name = function () { return RBX_PAL[this.n][0]; };
BCv.near = function (col) {        // the BrickColor closest to a Color3
  var best = 194, bd = 1e9;
  for (var k in RBX_PAL) { var c = RBX_PAL[k], d = Math.pow(c[1] - col.r * 255, 2) + Math.pow(c[2] - col.g * 255, 2) + Math.pow(c[3] - col.b * 255, 2); if (d < bd) { bd = d; best = +k; } }
  return new BCv(best);
};
function UDim(s, o) { this.s = s || 0; this.o = o || 0; }
function U2(xs, xo, ys, yo) { this.xs = xs || 0; this.xo = xo || 0; this.ys = ys || 0; this.yo = yo || 0; }
function RayV(o, d) { this.o = o; this.d = d; }
function R3(min, max) { this.min = min; this.max = max; }
function EnumItem(type, name, value) { this.type = type; this.name = name; this.value = value; }
var RBX_ENUMS = {
  PartType: { Ball: 0, Block: 1, Cylinder: 2 },
  SurfaceType: { Smooth: 0, Glue: 1, Weld: 2, Studs: 3, Inlet: 4, Universal: 5, Hinge: 6, Motor: 7, SteppingMotor: 8, Unjoinable: 9, SmoothNoOutlines: 10 },
  NormalId: { Right: 0, Top: 1, Back: 2, Left: 3, Bottom: 4, Front: 5 },
  MeshType: { Head: 0, Torso: 1, Wedge: 2, Sphere: 3, Cylinder: 4, FileMesh: 5, Brick: 6, Prism: 7, Pyramid: 8, ParallelRamp: 9, RightAngleRamp: 10, CornerWedge: 11 },
  Material: { Plastic: 256, SmoothPlastic: 272, Neon: 288, Wood: 512, WoodPlanks: 528, Marble: 784, Slate: 800, Concrete: 816, Granite: 832, Brick: 848, Pebble: 864, Cobblestone: 880, CorrodedMetal: 1040, DiamondPlate: 1056, Foil: 1072, Metal: 1088, Grass: 1280, Sand: 1296, Fabric: 1312, Ice: 1536, Glass: 1568 },
  FormFactor: { Symmetric: 0, Brick: 1, Plate: 2, Custom: 3 },
  BinType: { Script: 0, GameTool: 1, Grab: 2, Clone: 3, Hammer: 4 },
  Font: { Legacy: 0, Arial: 1, ArialBold: 2, SourceSans: 3, SourceSansBold: 4, SourceSansLight: 5, SourceSansItalic: 6 },
  FontSize: { Size8: 0, Size9: 1, Size10: 2, Size11: 3, Size12: 4, Size14: 5, Size18: 6, Size24: 7, Size36: 8, Size48: 9, Size28: 10, Size32: 11, Size42: 12, Size60: 13, Size96: 14 },
  TextXAlignment: { Left: 0, Right: 1, Center: 2 }, TextYAlignment: { Top: 0, Center: 1, Bottom: 2 },
  Style: { AlternatingSupports: 0, BridgeStyleSupports: 1, NoSupports: 2 },
  SizeConstraint: { RelativeXY: 0, RelativeXX: 1, RelativeYY: 2 },
  ExplosionType: { NoCraters: 0, Craters: 1, CratersAndDebris: 2 },
  CameraType: { Fixed: 0, Attach: 1, Watch: 2, Track: 3, Follow: 4, Custom: 5, Scriptable: 6 },
  HumanoidStateType: { FallingDown: 0, Running: 8, RunningNoPhysics: 10, Climbing: 12, StrafingNoPhysics: 11, Ragdoll: 1, GettingUp: 2, Jumping: 3, Landed: 7, Flying: 6, Freefall: 5, Seated: 13, PlatformStanding: 14, Dead: 15, Swimming: 4, Physics: 16, None: 18 },
  ButtonStyle: { Custom: 0, RobloxButtonDefault: 1, RobloxButton: 2, RobloxRoundButton: 3 },
  FrameStyle: { Custom: 0, ChatBlue: 1, RobloxSquare: 2, RobloxRound: 3, ChatGreen: 4, ChatRed: 5, DropShadow: 6 },
  ScaleType: { Stretch: 0, Slice: 1, Tile: 2, Fit: 3, Crop: 4 },
  EasingDirection: { In: 0, Out: 1, InOut: 2 }, EasingStyle: { Linear: 0, Sine: 1, Back: 2, Quad: 3, Quart: 4, Quint: 5, Bounce: 6, Elastic: 7 },
  KeyCode: { Unknown: 0, Space: 32, E: 101, Q: 113, R: 114, F: 102, LeftShift: 304 },
  UserInputType: { MouseButton1: 0, MouseButton2: 1, Keyboard: 8, Touch: 7 },
  CoreGuiType: { PlayerList: 0, Health: 1, Backpack: 2, Chat: 3, All: 4 },
  PoseEasingStyle: { Linear: 0, Constant: 1, Elastic: 2, Cubic: 3, Bounce: 4 }, AnimationPriority: { Idle: 0, Movement: 1, Action: 2, Core: 1000 },
  ThumbnailType: { HeadShot: 0, AvatarBust: 1, AvatarThumbnail: 2 }, ThumbnailSize: { Size48x48: 0, Size180x180: 1, Size420x420: 2 },
  MembershipType: { None: 0, BuildersClub: 1, TurboBuildersClub: 2, OutrageousBuildersClub: 3 },
  Technology: { Legacy: 0, Voxel: 1, Compatibility: 2 }, DialogPurpose: { Quest: 0, Help: 1, Shop: 2 }, DialogTone: { Neutral: 0, Friendly: 1, Enemy: 2 },
  CollisionFidelity: { Default: 0, Hull: 1, Box: 2 }, NameOcclusion: { NoOcclusion: 0, EnemyOcclusion: 1, OccludeAll: 2 }, HumanoidDisplayDistanceType: { Viewer: 0, Subject: 1, None: 2 },
  ChatColor: { Blue: 0, Green: 1, Red: 2, White: 3 }, SoundType: { NoSound: 0 }, InOut: { Edge: 0, Inset: 1, Center: 2 }, Anchor: { Center: 0 }
};
var RBX_ENUM_ITEMS = {};
for (var _t in RBX_ENUMS) { RBX_ENUM_ITEMS[_t] = {}; for (var _n in RBX_ENUMS[_t]) RBX_ENUM_ITEMS[_t][_n] = new EnumItem(_t, _n, RBX_ENUMS[_t][_n]); }
RBX_ENUM_ITEMS.FontSize.byValue = {};
// which enum a property uses (so scripts get Enum items back, and can set them by name or number)
var RBX_PROP_ENUM = {
  Shape: 'PartType', TopSurface: 'SurfaceType', BottomSurface: 'SurfaceType', FrontSurface: 'SurfaceType', BackSurface: 'SurfaceType',
  LeftSurface: 'SurfaceType', RightSurface: 'SurfaceType', Face: 'NormalId', MeshType: 'MeshType', Material: 'Material', FormFactor: 'FormFactor',
  formFactor: 'FormFactor', BinType: 'BinType', Font: 'Font', FontSize: 'FontSize', TextXAlignment: 'TextXAlignment', TextYAlignment: 'TextYAlignment',
  Style: 'Style', SizeConstraint: 'SizeConstraint', ExplosionType: 'ExplosionType', CameraType: 'CameraType', ScaleType: 'ScaleType', DisplayDistanceType: 'HumanoidDisplayDistanceType'
};
function rbxEnumItem(type, v) {
  var E = RBX_ENUMS[type]; if (!E) return v;
  for (var n in E) if (E[n] === v) return RBX_ENUM_ITEMS[type][n];
  return v;
}
function rbxEnumValue(type, v) {
  if (v instanceof EnumItem) return v.value;
  if (typeof v === 'string') { var E = RBX_ENUMS[type]; return E && E[v] != null ? E[v] : 0; }
  return typeof v === 'number' ? v : 0;
}

/* CFrames are THREE.Matrix4 (rotation + position). Helpers: */
function cfNew(x, y, z) { return new THREE.Matrix4().makeTranslation(x || 0, y || 0, z || 0); }
function cfPos(m) { return new THREE.Vector3(m.elements[12], m.elements[13], m.elements[14]); }
function cfLook(m) { var e = m.elements; return new THREE.Vector3(-e[8], -e[9], -e[10]); }
function cfRight(m) { var e = m.elements; return new THREE.Vector3(e[0], e[1], e[2]); }
function cfUp(m) { var e = m.elements; return new THREE.Vector3(e[4], e[5], e[6]); }
function cfLookAt(from, to) {
  var f = to.clone().sub(from); if (f.lengthSq() < 1e-12) return cfNew(from.x, from.y, from.z);
  f.normalize();
  var up = Math.abs(f.y) > 0.9999 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  var r = new THREE.Vector3().crossVectors(f, up).normalize(), u = new THREE.Vector3().crossVectors(r, f);
  var m = new THREE.Matrix4().makeBasis(r, u, f.clone().negate()); m.setPosition(from); return m;
}

/* ---------- the class tree (enough of it for IsA) ---------- */
var RBX_SUPER = {
  Part: 'FormFactorPart', FormFactorPart: 'BasePart', WedgePart: 'FormFactorPart', CornerWedgePart: 'BasePart', TrussPart: 'BasePart',
  Seat: 'Part', VehicleSeat: 'BasePart', SpawnLocation: 'Part', SkateboardPlatform: 'Part', FlagStand: 'Part', Platform: 'Part',
  MeshPart: 'BasePart', UnionOperation: 'PartOperation', PartOperation: 'BasePart', NegateOperation: 'PartOperation', Terrain: 'BasePart',
  BasePart: 'PVInstance', Model: 'PVInstance', Workspace: 'Model', PVInstance: 'Instance', Status: 'Model',
  Tool: 'BackpackItem', HopperBin: 'BackpackItem', BackpackItem: 'Instance', Flag: 'Tool',
  Script: 'BaseScript', LocalScript: 'Script', BaseScript: 'LuaSourceContainer', ModuleScript: 'LuaSourceContainer', LuaSourceContainer: 'Instance',
  IntValue: 'ValueBase', NumberValue: 'ValueBase', StringValue: 'ValueBase', BoolValue: 'ValueBase', ObjectValue: 'ValueBase', Vector3Value: 'ValueBase',
  CFrameValue: 'ValueBase', BrickColorValue: 'ValueBase', Color3Value: 'ValueBase', RayValue: 'ValueBase', IntConstrainedValue: 'ValueBase', DoubleConstrainedValue: 'ValueBase', ValueBase: 'Instance',
  Weld: 'JointInstance', Snap: 'JointInstance', Glue: 'JointInstance', ManualWeld: 'ManualSurfaceJointInstance', ManualGlue: 'ManualSurfaceJointInstance', ManualSurfaceJointInstance: 'JointInstance',
  Motor: 'JointInstance', Motor6D: 'Motor', VelocityMotor: 'JointInstance', Rotate: 'JointInstance', RotateP: 'DynamicRotate', RotateV: 'DynamicRotate', DynamicRotate: 'JointInstance', JointInstance: 'Instance',
  BodyVelocity: 'BodyMover', BodyPosition: 'BodyMover', BodyGyro: 'BodyMover', BodyForce: 'BodyMover', BodyThrust: 'BodyMover', BodyAngularVelocity: 'BodyMover', RocketPropulsion: 'BodyMover', BodyMover: 'Instance',
  SpecialMesh: 'FileMesh', FileMesh: 'DataModelMesh', BlockMesh: 'BevelMesh', CylinderMesh: 'BevelMesh', BevelMesh: 'DataModelMesh', DataModelMesh: 'Instance',
  Decal: 'FaceInstance', Texture: 'Decal', FaceInstance: 'Instance',
  ScreenGui: 'LayerCollector', BillboardGui: 'LayerCollector', SurfaceGui: 'LayerCollector', LayerCollector: 'GuiBase2d',
  Frame: 'GuiObject', ScrollingFrame: 'GuiObject', TextLabel: 'GuiLabel', ImageLabel: 'GuiLabel', GuiLabel: 'GuiObject', TextButton: 'GuiButton', ImageButton: 'GuiButton', GuiButton: 'GuiObject', TextBox: 'GuiObject', GuiObject: 'GuiBase2d', GuiBase2d: 'GuiBase', GuiBase: 'Instance',
  Hint: 'Message', Message: 'Instance', Explosion: 'Instance', Sound: 'Instance', Fire: 'Instance', Smoke: 'Instance', Sparkles: 'Instance', ForceField: 'Instance',
  Humanoid: 'Instance', Player: 'Instance', Players: 'Instance', Backpack: 'Instance', StarterPack: 'Instance', StarterGui: 'BasePlayerGui', PlayerGui: 'BasePlayerGui', BasePlayerGui: 'Instance',
  Lighting: 'Instance', Sky: 'Instance', Debris: 'Instance', Teams: 'Instance', Team: 'Instance', Camera: 'Instance', ClickDetector: 'Instance', Animation: 'Instance', Configuration: 'Instance',
  Hat: 'Accoutrement', Accessory: 'Accoutrement', Accoutrement: 'Instance', Shirt: 'Clothing', Pants: 'Clothing', Clothing: 'CharacterAppearance', ShirtGraphic: 'CharacterAppearance', BodyColors: 'CharacterAppearance', CharacterAppearance: 'Instance'
};
function rbxIsA(cls, base) { for (var c = cls; c; c = RBX_SUPER[c]) if (c === base) return true; return base === 'Instance'; }

/* default property values, by class (anything not saved in the place file) */
var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); }, C3 = function (r, g, b) { return new THREE.Color(r / 255, g / 255, b / 255); };
var RBX_DEF = {
  BasePart: { Transparency: 0, Reflectance: 0, Anchored: false, CanCollide: true, Locked: false, Material: 256, Shape: 1, Elasticity: 0.5, Friction: 0.3, Archivable: true },
  SpawnLocation: { Neutral: true, Duration: 10, AllowTeamChangeOnTouch: false, Enabled: true },
  Seat: { Disabled: false }, VehicleSeat: { MaxSpeed: 25, Torque: 10, TurnSpeed: 1, Throttle: 0, Steer: 0 },
  TrussPart: { Style: 0 },
  Decal: { Face: 5, Texture: '', Transparency: 0, Shiny: 20, Specular: 0 }, Texture: { StudsPerTileU: 2, StudsPerTileV: 2 },
  SpecialMesh: { MeshType: 0, MeshId: '', TextureId: '' }, DataModelMesh: {},
  Fire: { Size: 5, Heat: 9, Enabled: true }, Smoke: { Opacity: 0.5, RiseVelocity: 1, Size: 1, Enabled: true }, Sparkles: { Enabled: true },
  Explosion: { BlastPressure: 500000, BlastRadius: 4, ExplosionType: 1, DestroyJointRadiusPercent: 1 },
  Sound: { SoundId: '', Volume: 0.5, Pitch: 1, Looped: false, PlayOnRemove: false, IsPlaying: false, TimePosition: 0 },
  BaseScript: { Disabled: false, Source: '' }, ModuleScript: { Source: '' },
  IntValue: { Value: 0 }, NumberValue: { Value: 0 }, StringValue: { Value: '' }, BoolValue: { Value: false }, ObjectValue: { Value: null },
  IntConstrainedValue: { Value: 0, MinValue: 0, MaxValue: 10 }, DoubleConstrainedValue: { Value: 0, MinValue: 0, MaxValue: 1 },
  Message: { Text: '' },
  Tool: { Enabled: true, TextureId: '', CanBeDropped: true, RequiresHandle: true, ToolTip: '' },
  HopperBin: { Active: false, BinType: 0, TextureId: '' },
  JointInstance: { Part0: null, Part1: null }, Motor: { MaxVelocity: 0, DesiredAngle: 0, CurrentAngle: 0 },
  BodyVelocity: { P: 1250 }, BodyPosition: { P: 10000, D: 1250 }, BodyGyro: { P: 3000, D: 500 },
  RocketPropulsion: { Target: null, MaxSpeed: 30, MaxThrust: 4000, CartoonFactor: 0.7, ThrustP: 5, ThrustD: 0.001, TargetRadius: 4 },
  LayerCollector: { Enabled: true },
  GuiObject: { BackgroundTransparency: 0, BorderSizePixel: 1, Visible: true, ZIndex: 1, Active: false, Rotation: 0, ClipsDescendants: false, SizeConstraint: 0, Style: 0 },
  GuiLabel: { Text: 'Label' }, TextButton: { Text: 'Button', AutoButtonColor: true, Selected: false, Modal: false }, TextBox: { Text: 'TextBox', ClearTextOnFocus: true, MultiLine: false },
  ImageLabel: { Image: '', ImageTransparency: 0 }, ImageButton: { Image: '', ImageTransparency: 0, AutoButtonColor: true },
  Model: { PrimaryPart: null }, Team: { AutoAssignable: true, Score: 0 }, ClickDetector: { MaxActivationDistance: 32 },
  Animation: { AnimationId: '' }, Camera: { FieldOfView: 70, CameraType: 5 }, Configuration: {}, ForceField: {},
  Humanoid: { WalkSpeed: 16, JumpPower: 50, Sit: false, PlatformStand: false, AutoRotate: true, NameOcclusion: 0, DisplayDistanceType: 0 },
  Lighting: { Brightness: 1, TimeOfDay: '14:00:00', GeographicLatitude: 41.73, FogStart: 0, FogEnd: 100000, GlobalShadows: false, Outlines: false }
};
function rbxDefault(cls, k) {
  for (var c = cls; c; c = RBX_SUPER[c]) { var d = RBX_DEF[c]; if (d && k in d) return d[k]; }
  // value-typed defaults are made fresh each time (they're objects)
  switch (k) {
    case 'Size': return rbxIsA(cls, 'BasePart') ? V3(4, 1.2, 2) : rbxIsA(cls, 'GuiObject') ? new U2(0, 100, 0, 100) : rbxIsA(cls, 'BillboardGui') ? new U2(0, 100, 0, 50) : V3(1, 1, 1);
    case 'CFrame': case 'C0': case 'C1': case 'cframe': case 'CoordinateFrame': return new THREE.Matrix4();
    case 'BrickColor': case 'TeamColor': return new BCv(rbxIsA(cls, 'Team') || cls === 'SpawnLocation' ? 1 : 194);
    case 'Scale': return V3(1, 1, 1); case 'Offset': return V3(0, 0, 0); case 'VertexColor': return V3(1, 1, 1);
    case 'Position': return rbxIsA(cls, 'GuiObject') ? new U2(0, 0, 0, 0) : V3(0, 0, 0);
    case 'Color': return cls === 'Fire' ? C3(236, 139, 70) : cls === 'Smoke' ? C3(128, 128, 128) : C3(163, 162, 165);
    case 'SecondaryColor': return C3(139, 80, 55); case 'SparkleColor': return C3(144, 25, 255);
    case 'BackgroundColor3': return C3(163, 162, 165); case 'BorderColor3': return C3(27, 42, 53);
    case 'TextColor3': return C3(27, 42, 53); case 'TextStrokeColor3': return C3(0, 0, 0); case 'ImageColor3': return C3(255, 255, 255);
    case 'velocity': return V3(0, 2, 0); case 'maxForce': return V3(4000, 4000, 4000); case 'position': return V3(0, 50, 0);
    case 'maxTorque': return V3(4000, 0, 4000); case 'force': return V3(0, 0, 0); case 'angularvelocity': return V3(0, 2, 0);
    case 'TargetOffset': return V3(0, 0, 0);
    case 'GripPos': return V3(0, 0, 0); case 'GripForward': return V3(0, 0, -1); case 'GripRight': return V3(1, 0, 0); case 'GripUp': return V3(0, 1, 0);
    case 'Ambient': return C3(0, 0, 0); case 'OutdoorAmbient': return C3(127, 127, 127); case 'ShadowColor': return C3(179, 179, 184);
    case 'ColorShift_Top': case 'ColorShift_Bottom': return C3(0, 0, 0); case 'FogColor': return C3(191, 191, 191);
    case 'Velocity': case 'RotVelocity': return V3(0, 0, 0);
    case 'Font': return 0; case 'FontSize': return 0; case 'TextXAlignment': return 2; case 'TextYAlignment': return 1;
    case 'TextTransparency': return 0; case 'TextStrokeTransparency': return 1; case 'TextScaled': return false; case 'TextWrapped': return false;
    case 'StudsOffset': return V3(0, 0, 0); case 'ExtentsOffset': return V3(0, 0, 0); case 'AlwaysOnTop': return false;
  }
  return undefined;
}

/* ---------- instances ---------- */
var RbxNextId = 1;
function Inst(cls, P) {
  this.ClassName = cls; this.P = P || {}; this.kids = []; this.parent = null; this.sig = null; this.uid = RbxNextId++;
  if (this.P.Name == null) this.P.Name = cls;
}
Inst.prototype.isA = function (b) { return rbxIsA(this.ClassName, b); };
Inst.prototype.name = function () { return this.P.Name; };
Inst.prototype.get = function (k) { var v = this.P[k]; if (v === undefined) { v = rbxDefault(this.ClassName, k); if (v !== undefined && typeof v === 'object' && v !== null) this.P[k] = v; } return v; };
Inst.prototype.find = function (name, deep) {
  for (var i = 0; i < this.kids.length; i++) if (this.kids[i].P.Name === name) return this.kids[i];
  if (deep) for (i = 0; i < this.kids.length; i++) { var r = this.kids[i].find(name, true); if (r) return r; }
  return null;
};
Inst.prototype.findClass = function (cls, deep) {
  for (var i = 0; i < this.kids.length; i++) if (this.kids[i].ClassName === cls) return this.kids[i];
  if (deep) for (i = 0; i < this.kids.length; i++) { var r = this.kids[i].findClass(cls, true); if (r) return r; }
  return null;
};
Inst.prototype.findIsA = function (cls) { for (var i = 0; i < this.kids.length; i++) if (this.kids[i].isA(cls)) return this.kids[i]; return null; };
Inst.prototype.each = function (fn) { fn(this); for (var i = 0; i < this.kids.length; i++) this.kids[i].each(fn); };
Inst.prototype.descendants = function () { var out = []; this.kids.forEach(function (k) { k.each(function (d) { out.push(d); }); }); return out; };
Inst.prototype.isDescendantOf = function (a) { for (var p = this.parent; p; p = p.parent) if (p === a) return true; return false; };
Inst.prototype.fullName = function () { var n = [], p = this; while (p && p !== RbxRT.game) { n.unshift(p.P.Name); p = p.parent; } return n.join('.'); };
Inst.prototype.ancestor = function (cls) { for (var p = this.parent; p; p = p.parent) if (p.ClassName === cls || p.isA(cls)) return p; return null; };
Inst.prototype.setParent = function (np) {
  if (np === this.parent) return;
  if (this.locked) throw new Error('The Parent property of ' + this.P.Name + ' is locked');
  for (var a = np; a; a = a.parent) if (a === this) throw new Error('Attempt to set ' + this.fullName() + ' as its own parent');
  var old = this.parent;
  if (old) { var i = old.kids.indexOf(this); if (i >= 0) old.kids.splice(i, 1); }
  this.parent = np;
  if (np) np.kids.push(this);
  RbxRT.reparented(this, old, np);
};
Inst.prototype.clone = function () {
  if (this.P.Archivable === false) return null;
  var map = new Map();
  function copy(src) {
    if (src.P.Archivable === false || src.charOf) return null;
    var P = {};
    for (var k in src.P) { var v = src.P[k]; P[k] = v && v.clone && !(v instanceof Inst) ? v.clone() : v; }
    var c = new Inst(src.ClassName, P); map.set(src, c);
    src.kids.forEach(function (k) { var kc = copy(k); if (kc) { kc.parent = c; c.kids.push(kc); } });
    return c;
  }
  var c = copy(this);
  // references inside the copy (welds, ObjectValues) point at the copies
  map.forEach(function (c2) { for (var k in c2.P) { var v = c2.P[k]; if (v instanceof Inst && map.has(v)) c2.P[k] = map.get(v); } });
  return c;
};
Inst.prototype.destroy = function () {
  if (this.destroyed) return;
  this.kids.slice().forEach(function (k) { k.destroy(); });
  try { this.setParent(null); } catch (e) {}
  this.destroyed = true; this.locked = true;
  if (this.sig) for (var k in this.sig) this.sig[k].disconnectAll();
};
Inst.prototype.signal = function (name) {
  var s = this.sig || (this.sig = {});
  return s[name] || (s[name] = new RbxSignal(name));
};
Inst.prototype.fire = function (name) {
  if (!this.sig || !this.sig[name]) return;
  this.sig[name].fire(Array.prototype.slice.call(arguments, 1));
};
Inst.prototype.hasListeners = function (name) { return !!(this.sig && this.sig[name] && this.sig[name].conns.length); };
Inst.prototype.inWorkspace = function () { return this === RbxRT.workspace || this.isDescendantOf(RbxRT.workspace); };

/* events: Lua functions connected to them run as new threads (g_lua.js); JS can listen too */
function RbxSignal(name) { this.name = name; this.conns = []; this.waiting = []; }
RbxSignal.prototype.connect = function (fn) { var c = { fn: fn, on: true, sig: this }; this.conns.push(c); return c; };
RbxSignal.prototype.disconnect = function (c) { c.on = false; var i = this.conns.indexOf(c); if (i >= 0) this.conns.splice(i, 1); if (c.fn && c.fn.luaFnRef && window.Lua) Lua.unref(c.fn.luaFnRef); };
RbxSignal.prototype.disconnectAll = function () { this.conns.slice().forEach(this.disconnect, this); };
RbxSignal.prototype.fire = function (args) {
  var list = this.conns.slice();
  for (var i = 0; i < list.length; i++) {
    var c = list[i]; if (!c.on) continue;
    if (typeof c.fn === 'function') { try { c.fn.apply(null, args); } catch (e) { log('Event ' + this.name + ': ' + e.message, 'e'); } }
    else if (window.Lua) Lua.spawnRef(c.fn.luaFnRef, args);
  }
  if (this.waiting.length && window.Lua) { var w = this.waiting; this.waiting = []; w.forEach(function (t) { Lua.resumeWaiting(t, args); }); }
};

/* ---------- loading the place file ---------- */
function rbxDecode(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v.V3) return new THREE.Vector3(v.V3[0], v.V3[1], v.V3[2]);
  if (v.CF) { var a = v.CF; return new THREE.Matrix4().set(a[3], a[4], a[5], a[0], a[6], a[7], a[8], a[1], a[9], a[10], a[11], a[2], 0, 0, 0, 1); }
  if (v.C3) return new THREE.Color(v.C3[0], v.C3[1], v.C3[2]);
  if (v.BC != null) return new BCv(v.BC);
  if (v.E != null) return v.E;
  if (v.U2) return new U2(v.U2[0], v.U2[1], v.U2[2], v.U2[3]);
  if (v.V2) return new THREE.Vector2(v.V2[0], v.V2[1]);
  if (v.R) return { ref: v.R };
  if (v.NR) return v.NR;
  return null;
}
function rbxLoadTree(nodes) {
  var refs = {}, pending = [];
  function make(n) {
    var P = {}, raw = n[1];
    for (var k in raw) { var v = rbxDecode(raw[k]); if (v && v.ref) pending.push([P, k, v.ref]); else P[k] = v; }
    var o = new Inst(n[0], P);
    if (n[3]) refs[n[3]] = o;
    n[2].forEach(function (c) { var k = make(c); k.parent = o; o.kids.push(k); });
    return o;
  }
  var roots = nodes.map(make);
  pending.forEach(function (p) { p[0][p[1]] = refs[p[2]] || null; });
  return roots;
}

/* rbxasset://Textures\\Clone.png, rbxasset://sounds//bass.wav ... -> textures/Clone.png, sounds/bass.wav
   (old places write paths with backslashes, double slashes and capital folder names) */
function rbxPath(p) {
  p = String(p).trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, '');
  var i = p.indexOf('/');
  return i > 0 ? p.slice(0, i).toLowerCase() + p.slice(i) : p;
}

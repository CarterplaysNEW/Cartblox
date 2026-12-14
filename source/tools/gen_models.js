// Cartblox free models for Studio: original models + working Lua, written as .rbxmx (XML version 4)
// Outputs: studio/Free Models/*.rbxmx, studio/CartbloxToolbox.rbxmx (plugin), client/models.js (list for the website)
const fs = require('fs');
const path = require('path');
const BC = require('../client-src/places.js').BC;
const OUT = process.argv[2];

let refN = 0;
const R = () => 'RBX' + (++refN).toString(16).toUpperCase().padStart(6, '0');
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = v => (Math.abs(v) < 1e-9 ? 0 : +(+v).toFixed(5));
const bcId = c => (BC[c] || BC['Medium stone grey'])[0];

/* ---------- typed properties ---------- */
const p = {
  bool: (k, v) => `<bool name="${k}">${!!v}</bool>`,
  int: (k, v) => `<int name="${k}">${v | 0}</int>`,
  float: (k, v) => `<float name="${k}">${n(v)}</float>`,
  str: (k, v) => `<string name="${k}">${x(v)}</string>`,
  token: (k, v) => `<token name="${k}">${v}</token>`,
  v3: (k, a) => `<Vector3 name="${k}"><X>${n(a[0])}</X><Y>${n(a[1])}</Y><Z>${n(a[2])}</Z></Vector3>`,
  c3: (k, a) => `<Color3 name="${k}"><R>${n(a[0])}</R><G>${n(a[1])}</G><B>${n(a[2])}</B></Color3>`,
  content: (k, url) => `<Content name="${k}"><url>${x(url)}</url></Content>`,
  ref: (k, r) => `<Ref name="${k}">${r || 'null'}</Ref>`,
  src: (k, s) => `<ProtectedString name="${k}"><![CDATA[${s}]]></ProtectedString>`,
  udim2: (k, a) => `<UDim2 name="${k}"><XS>${a[0]}</XS><XO>${a[1]}</XO><YS>${a[2]}</YS><YO>${a[3]}</YO></UDim2>`,
  cf: (k, pos, m) => {
    m = m || [1, 0, 0, 0, 1, 0, 0, 0, 1];
    return `<CoordinateFrame name="${k}"><X>${n(pos[0])}</X><Y>${n(pos[1])}</Y><Z>${n(pos[2])}</Z><R00>${n(m[0])}</R00><R01>${n(m[1])}</R01><R02>${n(m[2])}</R02><R10>${n(m[3])}</R10><R11>${n(m[4])}</R11><R12>${n(m[5])}</R12><R20>${n(m[6])}</R20><R21>${n(m[7])}</R21><R22>${n(m[8])}</R22></CoordinateFrame>`;
  }
};
function item(cls, props, kids, ref) { ref = ref || R(); return { ref, xml: `<Item class="${cls}" referent="${ref}"><Properties>${props.join('')}</Properties>${(kids || []).map(k => k.xml || k).join('')}</Item>` }; }
const rotY = deg => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const SURF = { Smooth: 0, Studs: 3, Inlet: 4 };
function part(o, kids) {
  const cls = o.cls || 'Part';
  const props = [
    p.str('Name', o.name || 'Part'), p.bool('Anchored', o.anchored !== false), p.bool('CanCollide', o.canCollide !== false), p.bool('Locked', false),
    p.int('BrickColor', bcId(o.c || 'Medium stone grey')), p.cf('CFrame', o.p, o.rot || (o.rotY ? rotY(o.rotY) : null)),
    p.v3('size', o.s), p.float('Transparency', o.t || 0), p.float('Reflectance', o.refl || 0), p.token('Material', o.material || 256),
    p.token('TopSurface', SURF[o.top || (cls === 'WedgePart' || cls === 'TrussPart' ? 'Smooth' : 'Studs')]), p.token('BottomSurface', SURF[o.bottom || (cls === 'WedgePart' || cls === 'TrussPart' ? 'Smooth' : 'Inlet')]),
    p.token('FrontSurface', 0), p.token('BackSurface', 0), p.token('LeftSurface', 0), p.token('RightSurface', 0), p.token('formFactorRaw', 3)
  ];
  if (cls === 'Part') props.push(p.token('shape', o.shape === 'Ball' ? 0 : o.shape === 'Cylinder' ? 2 : 1));
  if (o.elasticity != null) props.push(p.float('Elasticity', o.elasticity));
  if (o.friction != null) props.push(p.float('Friction', o.friction));
  if (o.vel) props.push(p.v3('Velocity', o.vel));
  if (cls === 'SpawnLocation') props.push(p.int('Duration', o.duration == null ? 10 : o.duration), p.bool('Neutral', !o.team), p.int('TeamColor', bcId(o.team || 'Medium stone grey')), p.bool('Enabled', true), p.bool('AllowTeamChangeOnTouch', false));
  if (cls === 'TrussPart') props.push(p.token('style', 0));
  if (cls === 'Seat' || cls === 'SpawnLocation') { /* defaults fine */ }
  return item(cls, props, kids);
}
const script = (name, src, cls) => item(cls || 'Script', [p.str('Name', name), p.bool('Disabled', false), p.src('Source', src.trim() + '\n')]);
const sound = (name, file, vol) => item('Sound', [p.str('Name', name), p.content('SoundId', 'rbxasset://sounds/' + file), p.float('Volume', vol || 0.7)]);
const model = (name, kids, extra) => item('Model', [p.str('Name', name)].concat(extra || []), kids);
const decal = (face, url) => item('Decal', [p.str('Name', 'Decal'), p.token('Face', face), p.content('Texture', url)]);

/* ---------- shared Lua ---------- */
const TAG = `local function tag(humanoid, player)
	for _, c in pairs(humanoid:GetChildren()) do
		if c.Name == "creator" then c:Destroy() end
	end
	local t = Instance.new("ObjectValue")
	t.Name = "creator"
	t.Value = player
	t.Parent = humanoid
	game:GetService("Debris"):AddItem(t, 2)
end`;

/* ================= the models ================= */
const MODELS = [];
function add(name, desc, build) { MODELS.push({ name, desc, build }); }

add('Classic Sword', 'Slash for 10, double-click to lunge for 30. Works with KOs/WOs leaderboards.', () => {
  const handle = part({ name: 'Handle', p: [0, 2, 0], s: [1, 0.8, 4], c: 'Medium stone grey', anchored: false, refl: 0.4, top: 'Smooth', bottom: 'Smooth' },
    [sound('SlashSound', 'swordslash.mp3'), sound('LungeSound', 'swordlunge.mp3'), sound('UnsheathSound', 'unsheath.mp3')]);
  return item('Tool', [p.str('Name', 'ClassicSword'), p.bool('CanBeDropped', true), p.bool('RequiresHandle', true), p.str('ToolTip', 'Classic Sword')], [handle, script('SwordScript', `
-- Classic Sword (Cartblox free model)
local Tool = script.Parent
local Handle = Tool:WaitForChild("Handle")
local Debris = game:GetService("Debris")
local SLASH, LUNGE = 10, 30
local damage = 0
local lastAttack = 0
local swing = 0
${TAG}

local function grip(forward, right, up)
	Tool.GripForward = forward
	Tool.GripRight = right
	Tool.GripUp = up
end
Tool.GripPos = Vector3.new(0, 0, -1.5)
grip(Vector3.new(-1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1))

local function owner()
	local char = Tool.Parent
	return char, char and char:FindFirstChild("Humanoid"), game.Players:GetPlayerFromCharacter(char)
end

-- the Animate script reads this StringValue ("Slash" / "Lunge")
local function anim(name)
	local v = Instance.new("StringValue")
	v.Name = "toolanim"
	v.Value = name
	v.Parent = Tool
end

Handle.Touched:connect(function(hit)
	if damage == 0 then return end
	local char, myHumanoid, player = owner()
	if not myHumanoid or myHumanoid.Health <= 0 then return end
	local humanoid = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if humanoid and humanoid ~= myHumanoid and humanoid.Health > 0 then
		tag(humanoid, player)
		humanoid:TakeDamage(damage)
		damage = 0
	end
end)

local function slash()
	damage = SLASH
	Handle.SlashSound:Play()
	anim("Slash")
	swing = swing + 1
	local mine = swing
	delay(0.4, function() if swing == mine then damage = 0 end end)
end

local function lunge()
	damage = LUNGE
	swing = swing + 1
	Handle.LungeSound:Play()
	anim("Lunge")
	local char = Tool.Parent
	local root = char and (char:FindFirstChild("HumanoidRootPart") or char:FindFirstChild("Torso"))
	if root then
		local force = Instance.new("BodyVelocity")
		force.MaxForce = Vector3.new(0, 10000, 0)
		force.Velocity = Vector3.new(0, 10, 0)
		force.Parent = root
		Debris:AddItem(force, 0.5)
	end
	wait(0.2)
	grip(Vector3.new(0, 0, 1), Vector3.new(0, -1, 0), Vector3.new(-1, 0, 0))
	wait(0.6)
	grip(Vector3.new(-1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1))
	damage = 0
end

Tool.Activated:connect(function()
	if not Tool.Enabled then return end
	Tool.Enabled = false
	local t = tick()
	if t - lastAttack < 0.2 then lunge() else slash() end
	lastAttack = t
	Tool.Enabled = true
end)

Tool.Equipped:connect(function()
	Handle.UnsheathSound:Play()
end)
`)]);
});

const launcherTool = (name, toolName, handleO, clientExtra, serverBody, tip) => {
  const handle = part(Object.assign({ name: 'Handle', p: [0, 2, 0], anchored: false, top: 'Smooth', bottom: 'Smooth' }, handleO));
  return item('Tool', [p.str('Name', toolName), p.bool('CanBeDropped', true), p.bool('RequiresHandle', true), p.str('ToolTip', tip)], [
    handle,
    item('RemoteEvent', [p.str('Name', 'Fire')]),
    script('Client', `
-- tells the server where you clicked
local Tool = script.Parent
local Fire = Tool:WaitForChild("Fire")
local mouse = nil
Tool.Equipped:connect(function(m)
	mouse = m
	m.Icon = "rbxasset://textures/GunCursor.png"
end)
Tool.Unequipped:connect(function()
	if mouse then mouse.Icon = "" end
	mouse = nil
end)
Tool.Activated:connect(function()
	if mouse then Fire:FireServer(mouse.Hit.p) end
end)
${clientExtra || ''}`, 'LocalScript'),
    script('Server', `
local Tool = script.Parent
local Fire = Tool:WaitForChild("Fire")
local Debris = game:GetService("Debris")
local ready = true
${TAG}
${serverBody}`)
  ]);
};

add('Rocket Launcher', 'Fires a rocket that explodes on contact (BlastRadius 6). Breaks joints and knocks bricks loose.', () => launcherTool('Rocket Launcher', 'RocketLauncher',
  { s: [1, 1, 4], c: 'Dark stone grey' }, '', `
local RELOAD = 4
Fire.OnServerEvent:connect(function(player, target)
	local char = Tool.Parent
	if not ready or not char or game.Players:GetPlayerFromCharacter(char) ~= player then return end
	local head = char:FindFirstChild("Head")
	if not head then return end
	ready = false
	Tool.Enabled = false
	local dir = (target - head.Position).unit
	local start = head.Position + dir * 5
	local rocket = Instance.new("Part")
	rocket.Name = "Rocket"
	rocket.FormFactor = Enum.FormFactor.Custom
	rocket.Size = Vector3.new(1, 1, 4)
	rocket.BrickColor = BrickColor.new("Bright blue")
	rocket.CanCollide = false
	rocket.CFrame = CFrame.new(start, start + dir)
	local mover = Instance.new("BodyVelocity", rocket)
	mover.MaxForce = Vector3.new(1e7, 1e7, 1e7)
	mover.Velocity = dir * 60
	local gyro = Instance.new("BodyGyro", rocket)
	gyro.MaxTorque = Vector3.new(1e7, 1e7, 1e7)
	gyro.CFrame = rocket.CFrame
	local flame = Instance.new("Fire", rocket)
	flame.Size = 2
	flame.Heat = 0
	local swoosh = Instance.new("Sound", rocket)
	swoosh.SoundId = "rbxasset://sounds/swoosh.mp3"
	swoosh.Looped = true
	rocket.Parent = workspace
	swoosh:Play()
	local done = false
	rocket.Touched:connect(function(hit)
		if done or hit:IsDescendantOf(char) or hit.Name == "Rocket" then return end
		done = true
		local boom = Instance.new("Explosion")
		boom.Position = rocket.Position
		boom.BlastRadius = 6
		boom.BlastPressure = 500000
		boom.Hit:connect(function(p)
			local h = p.Parent and p.Parent:FindFirstChild("Humanoid")
			if h then tag(h, player) end
		end)
		boom.Parent = workspace
		local bang = Instance.new("Sound", workspace)
		bang.SoundId = "rbxasset://sounds/impact_explosion_0" .. math.random(1, 3) .. ".mp3"
		bang:Play()
		Debris:AddItem(bang, 4)
		rocket:Destroy()
	end)
	Debris:AddItem(rocket, 10)
	wait(RELOAD)
	ready = true
	Tool.Enabled = true
end)`, 'Rocket Launcher'));

add('Slingshot', 'Fires pellets that arc and bounce. 10 damage on a hit.', () => launcherTool('Slingshot', 'Slingshot',
  { s: [1, 1.6, 1], c: 'Reddish brown' }, '', `
local SPEED = 85
Fire.OnServerEvent:connect(function(player, target)
	local char = Tool.Parent
	if not ready or not char or game.Players:GetPlayerFromCharacter(char) ~= player then return end
	local head = char:FindFirstChild("Head")
	if not head then return end
	ready = false
	local dir = (target - head.Position)
	local dist = dir.magnitude
	dir = dir.unit
	local pellet = Instance.new("Part")
	pellet.Name = "Pellet"
	pellet.Shape = Enum.PartType.Ball
	pellet.FormFactor = Enum.FormFactor.Custom
	pellet.Size = Vector3.new(1, 1, 1)
	pellet.BrickColor = BrickColor.new("Bright yellow")
	pellet.Elasticity = 0.6
	pellet.CFrame = CFrame.new(head.Position + dir * 2.5)
	local t = dist / SPEED
	pellet.Velocity = dir * SPEED + Vector3.new(0, workspace.Gravity * t / 2, 0)
	local snap = Instance.new("Sound", pellet)
	snap.SoundId = "rbxasset://sounds/Rubber band sling shot.mp3"
	pellet.Parent = workspace
	snap:Play()
	local hitList = {}
	pellet.Touched:connect(function(hit)
		if pellet.Velocity.magnitude < 20 then return end
		local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
		if h and not hitList[h] and not hit:IsDescendantOf(char) then
			hitList[h] = true
			tag(h, player)
			h:TakeDamage(10)
		end
	end)
	Debris:AddItem(pellet, 5)
	wait(0.2)
	ready = true
end)`, 'Slingshot'));

add('Superball', 'A bouncy ball you throw. Changes color every throw.', () => launcherTool('Superball', 'Superball',
  { s: [2, 2, 2], c: 'Bright red', shape: 'Ball' }, '', `
Fire.OnServerEvent:connect(function(player, target)
	local char = Tool.Parent
	if not ready or not char or game.Players:GetPlayerFromCharacter(char) ~= player then return end
	local head = char:FindFirstChild("Head")
	if not head then return end
	ready = false
	Tool.Enabled = false
	local dir = (target - head.Position).unit
	local ball = Instance.new("Part")
	ball.Name = "Superball"
	ball.Shape = Enum.PartType.Ball
	ball.FormFactor = Enum.FormFactor.Custom
	ball.Size = Vector3.new(2, 2, 2)
	ball.BrickColor = BrickColor.random()
	ball.Elasticity = 1
	ball.Friction = 0
	ball.CFrame = CFrame.new(head.Position + dir * 4)
	ball.Velocity = dir * 200
	ball.Parent = workspace
	Tool.Handle.BrickColor = ball.BrickColor
	local damage = 22
	ball.Touched:connect(function(hit)
		local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
		if h and damage > 0 and not hit:IsDescendantOf(char) then
			tag(h, player)
			h:TakeDamage(damage)
			damage = damage / 2
		end
	end)
	Debris:AddItem(ball, 8)
	wait(2)
	ready = true
	Tool.Enabled = true
end)`, 'Superball'));

const coil = (title, toolName, color, onEquip, onUnequip, desc) => add(title, desc, () => item('Tool', [p.str('Name', toolName), p.bool('CanBeDropped', true), p.bool('RequiresHandle', true), p.str('ToolTip', title)], [
  part({ name: 'Handle', p: [0, 2, 0], s: [1, 1, 1], c: color, anchored: false, shape: 'Cylinder' }),
  script('CoilScript', `
local Tool = script.Parent
local humanoid, torso, force
Tool.Equipped:connect(function()
	local char = Tool.Parent
	humanoid = char:FindFirstChild("Humanoid")
	torso = char:FindFirstChild("Torso") or char:FindFirstChild("HumanoidRootPart")
	if not humanoid then return end
${onEquip}
end)
Tool.Unequipped:connect(function()
${onUnequip}
end)`)
]));
coil('Speed Coil', 'SpeedCoil', 'Bright red', '\thumanoid.WalkSpeed = 32', '\tif humanoid then humanoid.WalkSpeed = 16 end', 'Hold it to run twice as fast (WalkSpeed 32).');
coil('Low Gravity Coil', 'LowGravityCoil', 'Bright violet', `	local mass = 0
	for _, p in pairs(Tool.Parent:GetChildren()) do
		if p:IsA("BasePart") then mass = mass + p:GetMass() end
	end
	force = Instance.new("BodyForce")
	force.Force = Vector3.new(0, mass * workspace.Gravity * 0.75, 0)
	force.Parent = torso`, '\tif force then force:Destroy() force = nil end', 'Hold it to jump really high (cancels 75% of gravity).');

add('Kill Brick', 'A red brick that resets anyone who touches it.', () => part({ name: 'KillBrick', p: [0, 0.5, 0], s: [8, 1, 8], c: 'Really red' }, [script('Kill', `
script.Parent.Touched:connect(function(hit)
	local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if h then h.Health = 0 end
end)`)]));

add('Lava Floor', 'Glowing lava that kills, with fire on top.', () => part({ name: 'Lava', p: [0, 0.2, 0], s: [24, 0.4, 24], c: 'Really red', top: 'Smooth', bottom: 'Smooth' }, [
  item('Fire', [p.str('Name', 'Fire'), p.float('size_xml', 8), p.float('heat_xml', 6)]),
  script('Lava', `
local lava = script.Parent
lava.Touched:connect(function(hit)
	local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if h then h.Health = 0 end
end)
local colors = {"Really red", "Bright red", "Bright orange", "Really red"}
local i = 1
while true do
	lava.BrickColor = BrickColor.new(colors[i])
	i = i % #colors + 1
	wait(0.5)
end`)]));

add('Leaderboard (KOs/WOs)', 'Adds KOs and WOs to the player list. Gear that tags with "creator" gives KOs.', () => script('Leaderboard', `
-- Leaderboard (Cartblox free model): KOs / WOs using creator tags
local function onDied(player, humanoid)
	local ls = player:FindFirstChild("leaderstats")
	if ls then ls.WOs.Value = ls.WOs.Value + 1 end
	local tag = humanoid:FindFirstChild("creator")
	if tag and tag.Value and tag.Value ~= player then
		local kls = tag.Value:FindFirstChild("leaderstats")
		if kls then kls.KOs.Value = kls.KOs.Value + 1 end
	end
end
game.Players.PlayerAdded:connect(function(player)
	local ls = Instance.new("IntValue")
	ls.Name = "leaderstats"
	local kos = Instance.new("IntValue", ls) kos.Name = "KOs"
	local wos = Instance.new("IntValue", ls) wos.Name = "WOs"
	ls.Parent = player
	player.CharacterAdded:connect(function(char)
		local humanoid = char:WaitForChild("Humanoid")
		humanoid.Died:connect(function() onDied(player, humanoid) end)
	end)
end)`));

add('Obby Kit', 'Spawn, 3 checkpoints, kill bricks and a Stage leaderboard. Checkpoints save where you respawn.', () => {
  const kids = [part({ cls: 'SpawnLocation', name: 'SpawnLocation', p: [0, 0.5, 0], s: [8, 1, 8], c: 'Medium stone grey' }, [decal(1, 'rbxasset://textures/SpawnLocation.png')])];
  const cols = ['Bright blue', 'Bright yellow', 'Bright green', 'Bright violet'];
  for (let i = 0; i < 3; i++) {
    const z = -14 - i * 22;
    kids.push(part({ name: 'Jump', p: [0, 0.5, z + 7], s: [4, 1, 4], c: cols[i] }));
    kids.push(part({ name: 'KillBrick', p: [0, 0.2, z], s: [10, 0.4, 6], c: 'Really red', top: 'Smooth' }, [script('Kill', `script.Parent.Touched:connect(function(hit)
	local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if h then h.Health = 0 end
end)`)]));
    kids.push(part({ name: 'Checkpoint' + (i + 2), p: [0, 0.5, z - 8], s: [8, 1, 8], c: 'Lime green' }));
  }
  kids.push(script('ObbyScript', `
-- Obby Kit (Cartblox free model): touch CheckpointN to save stage N
local kit = script.Parent
game.Players.PlayerAdded:connect(function(player)
	local ls = Instance.new("IntValue")
	ls.Name = "leaderstats"
	local stage = Instance.new("IntValue", ls)
	stage.Name = "Stage"
	stage.Value = 1
	ls.Parent = player
	player.CharacterAdded:connect(function(char)
		local cp = kit:FindFirstChild("Checkpoint" .. stage.Value)
		if cp then
			wait(0.1)
			char:MoveTo(cp.Position + Vector3.new(0, 4, 0))
		end
	end)
end)
for _, part in pairs(kit:GetChildren()) do
	local n = tonumber(part.Name:match("^Checkpoint(%d+)$"))
	if n then
		part.Touched:connect(function(hit)
			local player = game.Players:GetPlayerFromCharacter(hit.Parent)
			local stage = player and player:FindFirstChild("leaderstats") and player.leaderstats:FindFirstChild("Stage")
			if stage and stage.Value < n then stage.Value = n end
		end)
	end
end`));
  return model('ObbyKit', kids);
});

add('Teleporter Pair', 'Step on the blue pad to go to the orange pad, and back.', () => model('Teleporters', [
  part({ name: 'TeleA', p: [-10, 0.5, 0], s: [6, 1, 6], c: 'Bright blue' }),
  part({ name: 'TeleB', p: [10, 0.5, 0], s: [6, 1, 6], c: 'Bright orange' }),
  script('Teleport', `
local m = script.Parent
local busy = {}
local function link(from, to)
	from.Touched:connect(function(hit)
		local char = hit.Parent
		local h = char and char:FindFirstChild("Humanoid")
		if h and not busy[char] then
			busy[char] = true
			char:MoveTo(to.Position + Vector3.new(0, 4, 0))
			wait(1.5)
			busy[char] = nil
		end
	end)
end
link(m.TeleA, m.TeleB)
link(m.TeleB, m.TeleA)`)]));

add('Jump Pad', 'Launches you into the air.', () => part({ name: 'JumpPad', p: [0, 0.5, 0], s: [6, 1, 6], c: 'Lime green' }, [script('Launch', `
local pad = script.Parent
local busy = {}
pad.Touched:connect(function(hit)
	local char = hit.Parent
	local root = char and (char:FindFirstChild("HumanoidRootPart") or char:FindFirstChild("Torso"))
	if root and char:FindFirstChild("Humanoid") and not busy[char] then
		busy[char] = true
		root.Velocity = Vector3.new(root.Velocity.X, 130, root.Velocity.Z)
		wait(0.5)
		busy[char] = nil
	end
end)`)]));

add('Speed Pad', 'Touch it to run fast for 5 seconds.', () => part({ name: 'SpeedPad', p: [0, 0.5, 0], s: [6, 1, 6], c: 'Toothpaste' }, [script('Speed', `
script.Parent.Touched:connect(function(hit)
	local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if h and h.WalkSpeed < 40 then
		h.WalkSpeed = 40
		wait(5)
		if h then h.WalkSpeed = 16 end
	end
end)`)]));

add('Conveyor Belt', 'Moves anything standing on it (uses the part Velocity).', () => part({ name: 'Conveyor', p: [0, 0.5, 0], s: [6, 1, 30], c: 'Black', vel: [0, 0, -20], top: 'Smooth' }));

add('Spinner', 'A spinning red bar that kills on touch.', () => model('Spinner', [
  part({ name: 'Base', p: [0, 0.5, 0], s: [24, 1, 24], c: 'Medium stone grey' }),
  part({ name: 'Hub', p: [0, 2, 0], s: [2, 2, 2], c: 'Really black', canCollide: false }),
  part({ name: 'Bar', p: [0, 2, 0], s: [22, 1, 1], c: 'Really red', canCollide: false, top: 'Smooth' }, [script('Spin', `
local bar = script.Parent
bar.Touched:connect(function(hit)
	local h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")
	if h then h.Health = 0 end
end)
while true do
	bar.CFrame = bar.CFrame * CFrame.Angles(0, math.rad(4), 0)
	wait()
end`)])]));

add('Disappearing Brick', 'Fades away a moment after you step on it, then comes back.', () => part({ name: 'FadeBrick', p: [0, 0.5, 0], s: [6, 1, 6], c: 'Bright yellow' }, [script('Fade', `
local b = script.Parent
local busy = false
b.Touched:connect(function(hit)
	if busy or not hit.Parent:FindFirstChild("Humanoid") then return end
	busy = true
	for i = 1, 10 do
		b.Transparency = i / 10
		wait(0.05)
	end
	b.CanCollide = false
	wait(3)
	b.CanCollide = true
	b.Transparency = 0
	busy = false
end)`)]));

add('Starter House', 'Four walls, a door, two windows, a wedge roof and a table.', () => {
  const k = [];
  k.push(part({ name: 'Floor', p: [0, 0.5, 0], s: [22, 1, 18], c: 'Reddish brown' }));
  k.push(part({ name: 'Wall', p: [0, 6, -8.5], s: [22, 10, 1], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [-10.5, 6, 0], s: [1, 10, 16], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [10.5, 3, 0], s: [1, 4, 16], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [10.5, 9.5, 0], s: [1, 3, 16], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [10.5, 6, -6], s: [1, 2, 4], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [10.5, 6, 6], s: [1, 2, 4], c: 'Brick yellow' }));
  k.push(part({ name: 'Window', p: [10.5, 6, -1.5], s: [0.4, 2, 5], c: 'Light blue', t: 0.6, top: 'Smooth', bottom: 'Smooth' }));
  k.push(part({ name: 'Window', p: [10.5, 6, 3], s: [0.4, 2, 2], c: 'Light blue', t: 0.6, top: 'Smooth', bottom: 'Smooth' }));
  k.push(part({ name: 'Wall', p: [-7, 6, 8.5], s: [8, 10, 1], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [7, 6, 8.5], s: [8, 10, 1], c: 'Brick yellow' }));
  k.push(part({ name: 'Wall', p: [0, 9, 8.5], s: [6, 4, 1], c: 'Brick yellow' }));
  k.push(part({ name: 'Ceiling', p: [0, 11.25, 0], s: [22, 0.5, 18], c: 'Brick yellow', top: 'Smooth' }));
  k.push(part({ cls: 'WedgePart', name: 'Roof', p: [0, 13.5, -5], s: [24, 4, 10], c: 'Bright red' }));
  k.push(part({ cls: 'WedgePart', name: 'Roof', p: [0, 13.5, 5], s: [24, 4, 10], c: 'Bright red', rotY: 180 }));
  k.push(part({ name: 'Table', p: [3, 2.5, -2], s: [6, 0.6, 4], c: 'Brown' }));
  k.push(part({ name: 'TableLeg', p: [3, 1.6, -2], s: [1, 1.2, 1], c: 'Brown' }));
  k.push(part({ cls: 'Seat', name: 'Seat', p: [-1.5, 1.6, -2], s: [2, 1.2, 2], c: 'Bright blue' }));
  return model('StarterHouse', k);
});

add('Classic Tree', 'A blocky tree.', () => model('Tree', [
  part({ name: 'Trunk', p: [0, 5, 0], s: [2, 10, 2], c: 'Reddish brown', top: 'Smooth' }),
  part({ name: 'Leaves', p: [0, 12, 0], s: [9, 5, 9], c: 'Dark green' }),
  part({ name: 'Leaves', p: [0, 15.5, 0], s: [5, 2, 5], c: 'Dark green' })]));

add('Palm Tree', 'A palm tree for beaches.', () => {
  const k = [part({ name: 'Trunk', p: [0, 7, 0], s: [1.6, 14, 1.6], c: 'Brown', top: 'Smooth' })];
  for (let i = 0; i < 4; i++) { const a = i * 90; k.push(part({ name: 'Leaf', p: [Math.cos(a * Math.PI / 180) * 3, 14.1, -Math.sin(a * Math.PI / 180) * 3], s: [6, 0.4, 2.2], c: 'Bright green', canCollide: false, rotY: a, top: 'Smooth' })); }
  return model('PalmTree', k);
});

add('Campfire', 'Stones, logs, Fire and Sparkles.', () => {
  const k = [];
  for (let a = 0; a < 6; a++) k.push(part({ name: 'Stone', p: [Math.cos(a * 1.047) * 2.2, 0.4, Math.sin(a * 1.047) * 2.2], s: [1.2, 0.8, 1.2], c: 'Dark stone grey' }));
  k.push(part({ name: 'Logs', p: [0, 0.3, 0], s: [2.2, 0.6, 2.2], c: 'Reddish brown', canCollide: false }, [item('Fire', [p.str('Name', 'Fire'), p.float('size_xml', 4), p.float('heat_xml', 9)]), item('Sparkles', [p.str('Name', 'Sparkles')])]));
  return model('Campfire', k);
});

add('Brick Fort', 'A wall of loose bricks joined together - blow it up with the Rocket Launcher.', () => {
  const k = [];
  for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) {
    const off = r % 2 ? 2 : 0;
    k.push(part({ name: 'Brick', p: [-10 + i * 4 + off, 0.6 + r * 1.2, 0], s: [4, 1.2, 2], c: r % 2 ? 'Bright red' : 'Medium stone grey', anchored: false }));
  }
  k.push(script('MakeJoints', `
-- weld the bricks together (and to whatever they sit on) like old Studio did
wait()
script.Parent:MakeJoints()`));
  return model('BrickFort', k);
});

add('Team Spawns', 'A red and a blue SpawnLocation plus the two Teams.', () => model('TeamSpawns', [
  part({ cls: 'SpawnLocation', name: 'RedSpawn', p: [0, 0.5, -30], s: [12, 1, 12], c: 'Bright red', team: 'Bright red', duration: 6 }, [decal(1, 'rbxasset://textures/SpawnLocation.png')]),
  part({ cls: 'SpawnLocation', name: 'BlueSpawn', p: [0, 0.5, 30], s: [12, 1, 12], c: 'Bright blue', team: 'Bright blue', duration: 6 }, [decal(1, 'rbxasset://textures/SpawnLocation.png')]),
  script('MakeTeams', `
local Teams = game:GetService("Teams")
local function team(name, color)
	if Teams:FindFirstChild(name) then return end
	local t = Instance.new("Team")
	t.Name = name
	t.TeamColor = BrickColor.new(color)
	t.AutoAssignable = true
	t.Parent = Teams
end
team("Red Team", "Bright red")
team("Blue Team", "Bright blue")`)]));

add('Noob Dummy', 'A classic R6 dummy to test your gear on. Respawns 5 seconds after it dies.', () => {
  const ids = { root: R(), torso: R(), head: R(), la: R(), ra: R(), ll: R(), rl: R() };
  const M = (rows) => rows;
  const joint = (name, p0, p1, c0p, c0m, c1p, c1m) => item('Motor6D', [p.str('Name', name), p.ref('Part0', p0), p.ref('Part1', p1), p.cf('C0', c0p, c0m), p.cf('C1', c1p, c1m), p.float('MaxVelocity', 0.1)]);
  const RJ = [-1, 0, 0, 0, 0, 1, 0, 1, 0], RS = [0, 0, 1, 0, 1, 0, -1, 0, 0], LS = [0, 0, -1, 0, 1, 0, 1, 0, 0];
  const body = (ref, name, pos, size, color, kids) => { const it = part({ name, p: pos, s: size, c: color, anchored: false, top: 'Smooth', bottom: 'Smooth' }, kids); it.xml = it.xml.replace(`referent="${it.ref}"`, `referent="${ref}"`); return it; };
  const torso = body(ids.torso, 'Torso', [0, 3, 0], [2, 2, 1], 'Bright blue', [
    joint('Neck', ids.torso, ids.head, [0, 1, 0], RJ, [0, -0.5, 0], RJ),
    joint('Right Shoulder', ids.torso, ids.ra, [1, 0.5, 0], RS, [-0.5, 0.5, 0], RS),
    joint('Left Shoulder', ids.torso, ids.la, [-1, 0.5, 0], LS, [0.5, 0.5, 0], LS),
    joint('Right Hip', ids.torso, ids.rl, [1, -1, 0], RS, [0.5, 1, 0], RS),
    joint('Left Hip', ids.torso, ids.ll, [-1, -1, 0], LS, [-0.5, 1, 0], LS)]);
  const head = body(ids.head, 'Head', [0, 4.5, 0], [2, 1, 1], 'Bright yellow', [
    item('SpecialMesh', [p.str('Name', 'Mesh'), p.token('MeshType', 0), p.v3('Scale', [1.25, 1.25, 1.25])]), decal(5, 'rbxasset://textures/face.png')]);
  const root = body(ids.root, 'HumanoidRootPart', [0, 3, 0], [2, 2, 1], 'Medium stone grey', [joint('RootJoint', ids.root, ids.torso, [0, 0, 0], RJ, [0, 0, 0], RJ)]);
  root.xml = root.xml.replace('<float name="Transparency">0</float>', '<float name="Transparency">1</float>').replace('<bool name="CanCollide">true</bool>', '<bool name="CanCollide">false</bool>');
  return model('Noob', [root, torso, head,
    body(ids.la, 'Left Arm', [-1.5, 3, 0], [1, 2, 1], 'Bright yellow'), body(ids.ra, 'Right Arm', [1.5, 3, 0], [1, 2, 1], 'Bright yellow'),
    body(ids.ll, 'Left Leg', [-0.5, 1, 0], [1, 2, 1], 'Br. yellowish green'), body(ids.rl, 'Right Leg', [0.5, 1, 0], [1, 2, 1], 'Br. yellowish green'),
    item('Humanoid', [p.str('Name', 'Humanoid'), p.float('MaxHealth', 100), p.float('Health_XML', 100)]),
    script('Respawn', `
local dummy = script.Parent
local backup = dummy:Clone()
local humanoid = dummy:WaitForChild("Humanoid")
humanoid.Died:connect(function()
	wait(5)
	local fresh = backup:Clone()
	fresh.Parent = dummy.Parent
	dummy:Destroy()
end)`)], [p.ref('PrimaryPart', ids.root)]);
});

/* ================= write everything ================= */
const head = '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n<External>null</External>\n<External>nil</External>\n';
const fmDir = path.join(OUT, 'studio', 'Free Models');
fs.mkdirSync(fmDir, { recursive: true });
const built = MODELS.map(m => { refN = 0; return { m, it: m.build() }; });
built.forEach(({ m, it }) => fs.writeFileSync(path.join(fmDir, m.name.replace(/[^A-Za-z0-9 ()-]/g, '') + '.rbxmx'), head + it.xml + '\n</roblox>\n'));

// the plugin: a Folder with the toolbox script and a Models folder (scripts inside stay disabled until inserted)
refN = 0x500000;
const inPlugin = MODELS.map(m => {
  let xml = m.build().xml;
  // every model gets fresh referents inside the plugin, and its scripts start disabled
  xml = xml.replace(/<bool name="Disabled">false<\/bool>/g, '<bool name="Disabled">true</bool>');
  return xml;
});
const listSrc = MODELS.map(m => `\t{${JSON.stringify(m.name)}, ${JSON.stringify(m.desc)}},`).join('\n');
const pluginLua = `
-- Cartblox Toolbox: free models for Studio (made for Cartblox)
local toolbar = plugin:CreateToolbar("Cartblox")
local button = toolbar:CreateButton("Free Models", "Insert Cartblox free models", "rbxasset://textures/GameTool.png")
local MODELS = script.Parent:WaitForChild("Models")
local Selection = game:GetService("Selection")
local History = game:GetService("ChangeHistoryService")
local LIST = {
${listSrc}
}

local function enableScripts(obj)
	for _, d in pairs(obj:GetChildren()) do
		if d:IsA("Script") or d:IsA("LocalScript") then d.Disabled = false end
		enableScripts(d)
	end
end

local function insert(name)
	local source = MODELS:FindFirstChild(name)
	if not source then return end
	local clone = source:Clone()
	enableScripts(clone)
	if clone:IsA("Tool") then
		clone.Parent = game:GetService("StarterPack")
		print("[Cartblox] " .. clone.Name .. " was put in StarterPack")
	elseif clone:IsA("Script") then
		clone.Parent = game:GetService("ServerScriptService")
		print("[Cartblox] " .. clone.Name .. " was put in ServerScriptService")
	else
		local cam = workspace.CurrentCamera
		local origin = cam.CoordinateFrame.p
		local hit, pos = workspace:FindPartOnRay(Ray.new(origin, (cam.Focus.p - origin).unit * 300))
		clone.Parent = workspace
		if clone:IsA("Model") then
			clone:MoveTo(pos)
		elseif clone:IsA("BasePart") then
			clone.CFrame = CFrame.new(pos + Vector3.new(0, clone.Size.Y / 2, 0))
		end
	end
	Selection:Set({clone})
	History:SetWaypoint("Insert " .. name)
end

-- window: a dock widget if this Studio has them, otherwise a panel in CoreGui
local container, widget
local ok = pcall(function()
	local info = DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Left, false, false, 280, 460, 220, 240)
	widget = plugin:CreateDockWidgetPluginGui("CartbloxFreeModels", info)
	widget.Title = "Cartblox Free Models"
	container = widget
end)
if not ok or not widget then
	local gui = Instance.new("ScreenGui")
	gui.Name = "CartbloxFreeModels"
	gui.Parent = game:GetService("CoreGui")
	local frame = Instance.new("Frame", gui)
	frame.Size = UDim2.new(0, 280, 0, 460)
	frame.Position = UDim2.new(0, 10, 0, 60)
	frame.BackgroundColor3 = Color3.new(1, 1, 1)
	frame.Visible = false
	container = frame
end

local scroll = Instance.new("ScrollingFrame", container)
scroll.Size = UDim2.new(1, 0, 1, 0)
scroll.BackgroundColor3 = Color3.new(1, 1, 1)
scroll.BorderSizePixel = 0
scroll.ScrollBarThickness = 8
scroll.CanvasSize = UDim2.new(0, 0, 0, #LIST * 62 + 10)
for i, entry in ipairs(LIST) do
	local b = Instance.new("TextButton", scroll)
	b.Size = UDim2.new(1, -18, 0, 56)
	b.Position = UDim2.new(0, 5, 0, 5 + (i - 1) * 62)
	b.BackgroundColor3 = Color3.new(0.95, 0.95, 0.95)
	b.BorderColor3 = Color3.new(0.8, 0.8, 0.8)
	b.AutoButtonColor = true
	b.Text = ""
	local title = Instance.new("TextLabel", b)
	title.BackgroundTransparency = 1
	title.Position = UDim2.new(0, 8, 0, 4)
	title.Size = UDim2.new(1, -16, 0, 20)
	title.Font = Enum.Font.SourceSansBold
	title.FontSize = Enum.FontSize.Size18
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.TextColor3 = Color3.new(0.2, 0.2, 0.2)
	title.Text = entry[1]
	local desc = Instance.new("TextLabel", b)
	desc.BackgroundTransparency = 1
	desc.Position = UDim2.new(0, 8, 0, 24)
	desc.Size = UDim2.new(1, -16, 0, 28)
	desc.Font = Enum.Font.SourceSans
	desc.FontSize = Enum.FontSize.Size14
	desc.TextXAlignment = Enum.TextXAlignment.Left
	desc.TextYAlignment = Enum.TextYAlignment.Top
	desc.TextWrapped = true
	desc.TextColor3 = Color3.new(0.45, 0.45, 0.45)
	desc.Text = entry[2]
	b.MouseButton1Click:connect(function() insert(entry[1]) end)
end

button.Click:connect(function()
	if widget then widget.Enabled = not widget.Enabled else container.Visible = not container.Visible end
end)
`;
// models inside the plugin are renamed to their display names so the list can find them
const pluginModels = MODELS.map((m, i) => inPlugin[i].replace(/^(<Item class="[^"]+" referent="[^"]+"><Properties>)<string name="Name">[^<]*<\/string>/, `$1<string name="Name">${x(m.name)}</string>`));
const plugin = `${head}<Item class="Folder" referent="RBXP0"><Properties><string name="Name">CartbloxToolbox</string></Properties>` +
  `<Item class="Script" referent="RBXP1"><Properties><string name="Name">Toolbox</string><bool name="Disabled">false</bool><ProtectedString name="Source"><![CDATA[${pluginLua.trim()}\n]]></ProtectedString></Properties></Item>` +
  `<Item class="Folder" referent="RBXP2"><Properties><string name="Name">Models</string></Properties>${pluginModels.join('')}</Item></Item>\n</roblox>\n`;
fs.writeFileSync(path.join(OUT, 'studio', 'CartbloxToolbox.rbxmx'), plugin);
fs.writeFileSync(path.join(OUT, 'client', 'models.js'), 'window.CARTBLOX_MODELS = ' + JSON.stringify(MODELS.map(m => ({ name: m.name, desc: m.desc }))) + ';\n');
console.log(MODELS.length, 'models;', 'plugin', (plugin.length / 1024).toFixed(0) + 'KB');

// Brick Battle's Studio file gets the real gear in StarterPack
const place3 = path.join(OUT, 'places', 'Place3.rbxlx');
if (fs.existsSync(place3)) {
  let xml = fs.readFileSync(place3, 'utf8');
  if (xml.indexOf('class="StarterPack"') < 0) {
    refN = 0x900000;
    const gear = ['Classic Sword', 'Rocket Launcher', 'Slingshot'].map(nm => MODELS.find(m => m.name === nm).build().xml).join('');
    xml = xml.replace('</roblox>', `<Item class="StarterPack" referent="RBXSP0"><Properties><string name="Name">StarterPack</string></Properties>${gear}</Item>\n</roblox>`);
    fs.writeFileSync(place3, xml);
    console.log('added gear to Place3.rbxlx');
  }
}

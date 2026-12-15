// Turns each Cartblox place into a .rbxlx file (XML place format, version 4 - same as content/fonts/Rocket.rbxm)
const fs = require('fs');
const THREE = require('./package/build/three.js');
const P = require('./src/places.js');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

let ref = 0;
const R = () => 'RBX' + (ref++).toString(16).toUpperCase();
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = n => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(5));
const SURF = { Smooth: 0, Glue: 1, Weld: 2, Studs: 3, Inlet: 4, Universal: 5 };
const bcId = name => (P.BC[name] || P.BC['Medium stone grey'])[0];

function cframe(pos, m) {
  const e = m.elements;
  return `<CoordinateFrame name="CFrame"><X>${num(pos[0])}</X><Y>${num(pos[1])}</Y><Z>${num(pos[2])}</Z>` +
    `<R00>${num(e[0])}</R00><R01>${num(e[4])}</R01><R02>${num(e[8])}</R02>` +
    `<R10>${num(e[1])}</R10><R11>${num(e[5])}</R11><R12>${num(e[9])}</R12>` +
    `<R20>${num(e[2])}</R20><R21>${num(e[6])}</R21><R22>${num(e[10])}</R22></CoordinateFrame>`;
}
const v3 = (name, a) => `<Vector3 name="${name}"><X>${num(a[0])}</X><Y>${num(a[1])}</Y><Z>${num(a[2])}</Z></Vector3>`;
const c3 = (name, a) => `<Color3 name="${name}"><R>${num(a[0] / 255)}</R><G>${num(a[1] / 255)}</G><B>${num(a[2] / 255)}</B></Color3>`;
const script = (name, src, cls = 'Script') => `<Item class="${cls}" referent="${R()}"><Properties><bool name="Disabled">false</bool><string name="Name">${x(name)}</string><ProtectedString name="Source"><![CDATA[${src}]]></ProtectedString></Properties></Item>`;

function partXml(p, place) {
  const m = new THREE.Matrix4();
  let size = p.s.slice(), cls = 'Part', extra = '', kids = '';
  if (p.shape === 'Wedge') {
    cls = 'WedgePart';
    const ang = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[p.rise];
    m.makeRotationY(ang);
    if (p.rise === '+x' || p.rise === '-x') size = [p.s[2], p.s[1], p.s[0]];
  } else if (p.rot) {
    m.makeRotationFromEuler(new THREE.Euler(p.rot[0] * Math.PI / 180, p.rot[1] * Math.PI / 180, p.rot[2] * Math.PI / 180, 'XYZ'));
  } else if (p.rotY) m.makeRotationY(p.rotY * Math.PI / 180);
  if (p.shape === 'Truss') { cls = 'TrussPart'; extra += '<token name="style">0</token>'; }
  if (p.shape === 'Spawn') {
    cls = 'SpawnLocation';
    extra += `<int name="Duration">${p.duration == null ? 10 : p.duration}</int><bool name="Enabled">true</bool>` +
      `<bool name="Neutral">${p.team ? 'false' : 'true'}</bool><int name="TeamColor">${p.team ? bcId(p.team) : 194}</int><bool name="AllowTeamChangeOnTouch">false</bool>`;
    kids += `<Item class="Decal" referent="${R()}"><Properties><token name="Face">1</token><string name="Name">Decal</string><Content name="Texture"><url>rbxasset://textures/SpawnLocation.png</url></Content></Properties></Item>`;
  }
  if (cls === 'Part') extra += `<token name="shape">${p.shape === 'Ball' ? 0 : 1}</token>`;
  let name = p.name;
  if (p.checkpoint && p.shape !== 'Spawn') name = 'Checkpoint' + p.checkpoint;

  if (p.kill) kids += script('KillScript', `script.Parent.Touched:connect(function(hit)\n\tlocal h = hit.Parent and hit.Parent:FindFirstChild("Humanoid")\n\tif h then h.Health = 0 end\nend)`);
  if (p.checkpoint && p.shape !== 'Spawn') kids += script('Checkpoint', `local n = ${p.checkpoint}\nscript.Parent.Touched:connect(function(hit)\n\tlocal p = game.Players:GetPlayerFromCharacter(hit.Parent)\n\tif p and p:FindFirstChild("leaderstats") then\n\t\tlocal s = p.leaderstats:FindFirstChild("Stage")\n\t\tif s and s.Value < n then s.Value = n end\n\tend\nend)`);
  if (p.win) {
    const respawn = place.id === 4 ? '' : '\n\t\twait(2.5)\n\t\tp:LoadCharacter()';
    const stat = place.leaderstats.indexOf('Wins') >= 0 ? '\n\t\tlocal w = p:FindFirstChild("leaderstats") and p.leaderstats:FindFirstChild("Wins")\n\t\tif w then w.Value = w.Value + 1 end' : '';
    kids += script('WinScript', `local busy = {}\nscript.Parent.Touched:connect(function(hit)\n\tlocal p = game.Players:GetPlayerFromCharacter(hit.Parent)\n\tif p and not busy[p] then\n\t\tbusy[p] = true${stat}\n\t\tlocal m = Instance.new("Message", workspace)\n\t\tm.Text = p.Name .. " ${place.id === 4 ? 'beat the obby!' : 'made it to the top!'}"\n\t\tgame:GetService("Debris"):AddItem(m, 3)${respawn}\n\t\twait(3)\n\t\tbusy[p] = nil\n\tend\nend)`);
  }
  if (p.spin) kids += script('Spin', `local part = script.Parent\nwhile true do\n\tpart.CFrame = part.CFrame * CFrame.Angles(0, ${num(p.spin.speed / 30)}, 0)\n\twait()\nend`);
  if (p.move) kids += script('Move', `local part = script.Parent\nlocal start = part.Position\nlocal offset = Vector3.new(${p.move.d.join(', ')})\nlocal period = ${p.move.t}\nlocal t0 = tick()\nwhile wait() do\n\tlocal k = ((tick() - t0) / period) % 2\n\tif k > 1 then k = 2 - k end\n\tk = (1 - math.cos(math.pi * k)) / 2\n\tpart.CFrame = CFrame.new(start + offset * k)\nend`);
  if (p.fx === 'fire') kids += `<Item class="Fire" referent="${R()}"><Properties><string name="Name">Fire</string><float name="size_xml">4</float><float name="heat_xml">9</float></Properties></Item>`;
  if (p.fx === 'sparkles') kids += `<Item class="Sparkles" referent="${R()}"><Properties><string name="Name">Sparkles</string></Properties></Item>`;
  if (p.sign) {
    const face = { '+z': 2, '-z': 5, '+x': 0, '-x': 3 }[p.sign.face || '+z'];
    const c = p.sign.color.match(/[0-9a-f]{2}/gi).map(h => parseInt(h, 16));
    kids += `<Item class="SurfaceGui" referent="${R()}"><Properties><token name="Face">${face}</token><string name="Name">SignGui</string><Vector2 name="CanvasSize"><X>800</X><Y>${Math.round(800 * p.s[1] / (face === 0 || face === 3 ? p.s[2] : p.s[0]))}</Y></Vector2></Properties>` +
      `<Item class="TextLabel" referent="${R()}"><Properties><string name="Name">Text</string><Color3 name="BackgroundColor3"><R>1</R><G>1</G><B>1</B></Color3><token name="Font">4</token>` +
      `<UDim2 name="Size"><XS>1</XS><XO>0</XO><YS>1</YS><YO>0</YO></UDim2><string name="Text">${x(p.sign.text + (p.sign.sub ? '  ' + p.sign.sub : ''))}</string><bool name="TextScaled">true</bool>${c3('TextColor3', c)}</Properties></Item></Item>`;
  }
  const anchored = !(p.unanchored || p.breakable);
  return `<Item class="${cls}" referent="${R()}"><Properties>` +
    `<bool name="Anchored">${anchored}</bool><token name="BackSurface">0</token><token name="BottomSurface">${SURF[p.bottom] || 0}</token>` +
    `<int name="BrickColor">${bcId(p.c)}</int>${cframe(p.p, m)}<bool name="CanCollide">${p.canCollide !== false}</bool>` +
    `<token name="FrontSurface">0</token><token name="LeftSurface">0</token><bool name="Locked">${!!p.locked}</bool><token name="Material">256</token>` +
    `<string name="Name">${x(name)}</string><token name="RightSurface">0</token><token name="TopSurface">${p.shape === 'Wedge' || p.shape === 'Truss' ? 0 : (SURF[p.top] || 0)}</token>` +
    `<float name="Transparency">${p.transparency || 0}</float><token name="formFactorRaw">3</token>${extra}${v3('size', size)}</Properties>${kids}</Item>`;
}

for (const place of P.PLACES) {
  if (place.rbx) continue;        // imported places: the original file is copied instead
  ref = 0;
  const B = P.build(place);
  const L = place.lighting || {};
  const clock = L.clock == null ? 14 : L.clock, hh = Math.floor(clock), mm = Math.round((clock - hh) * 60);
  const loose = B.parts.filter(p => p.breakable);
  const solid = B.parts.filter(p => !p.breakable);
  let ws = solid.map(p => partXml(p, place)).join('\n');
  if (loose.length) ws += `\n<Item class="Model" referent="${R()}"><Properties><string name="Name">Bricks</string></Properties>${loose.map(p => partXml(p, place)).join('\n')}</Item>`;
  const stats = JSON.stringify(place.leaderstats || []).replace(/^\[/, '{').replace(/\]$/, '}');
  const server = script('Cartblox', `-- leaderstats + checkpoints for "${place.name}" (generated by Cartblox)\nlocal STATS = ${stats}\n` +
    (loose.length ? `pcall(function() workspace.Bricks:MakeJoints() end)\n` : '') +
    `game.Players.PlayerAdded:connect(function(p)\n\tif #STATS > 0 then\n\t\tlocal ls = Instance.new("IntValue")\n\t\tls.Name = "leaderstats"\n\t\tfor _, n in pairs(STATS) do\n\t\t\tlocal v = Instance.new("IntValue")\n\t\t\tv.Name = n\n\t\t\tv.Value = (n == "Stage") and 1 or 0\n\t\t\tv.Parent = ls\n\t\tend\n\t\tls.Parent = p\n\tend\n` +
    `\tp.CharacterAdded:connect(function(c)\n\t\tlocal s = p:FindFirstChild("leaderstats") and p.leaderstats:FindFirstChild("Stage")\n\t\tif s and s.Value > 1 then\n\t\t\tlocal cp = workspace:FindFirstChild("Checkpoint" .. s.Value)\n\t\t\tif cp then wait(0.1) c:MoveTo(cp.Position + Vector3.new(0, 4, 0)) end\n\t\tend\n\t\tlocal h = c:WaitForChild("Humanoid")\n\t\th.Died:connect(function()\n\t\t\tlocal ls2 = p:FindFirstChild("leaderstats")\n\t\t\tlocal wo = ls2 and ls2:FindFirstChild("WOs")\n\t\t\tif wo then wo.Value = wo.Value + 1 end\n\t\t\tlocal tag = h:FindFirstChild("creator")\n\t\t\tif tag and tag.Value and tag.Value:FindFirstChild("leaderstats") and tag.Value.leaderstats:FindFirstChild("KOs") then\n\t\t\t\ttag.Value.leaderstats.KOs.Value = tag.Value.leaderstats.KOs.Value + 1\n\t\t\tend\n\t\tend)\n\tend)\nend)\n`);
  let teams = '';
  if (place.teams) teams = `<Item class="Teams" referent="${R()}"><Properties><string name="Name">Teams</string></Properties>` +
    place.teams.map(t => `<Item class="Team" referent="${R()}"><Properties><string name="Name">${x(t.name)}</string><int name="TeamColor">${bcId(t.c)}</int><bool name="AutoAssignable">true</bool></Properties></Item>`).join('') + `</Item>`;
  const xml = `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
<External>null</External>
<External>nil</External>
<Item class="Workspace" referent="${R()}"><Properties><string name="Name">Workspace</string><float name="FallenPartsDestroyHeight">-500</float></Properties>
${ws}
</Item>
<Item class="Lighting" referent="${R()}"><Properties><string name="Name">Lighting</string><string name="TimeOfDay">${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00</string>${c3('OutdoorAmbient', L.outdoor || [127, 127, 127])}${c3('Ambient', L.ambient || [0, 0, 0])}<float name="Brightness">${L.brightness == null ? 1 : L.brightness}</float><bool name="GlobalShadows">true</bool><bool name="Outlines">true</bool><float name="GeographicLatitude">41.73</float></Properties></Item>
<Item class="ServerScriptService" referent="${R()}"><Properties><string name="Name">ServerScriptService</string></Properties>${server}</Item>
${teams}
</roblox>
`;
  const file = `${out}/Place${place.id}.rbxlx`;
  fs.writeFileSync(file, xml);
  console.log(file, B.parts.length, 'parts', (xml.length / 1024).toFixed(0) + 'KB');
}

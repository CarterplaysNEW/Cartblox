/* ================= world: rendering, lighting, parts, physics ================= */
var G_STATIC = 1, G_DYN = 2, G_PUSH = 4, G_DEBRIS = 8;
var World = {
  solids: [], touchers: [], movers: [], spinners: [], dynamics: [], breakables: [], spawns: [], waters: [],
  rayMeshes: [], fx: [], particles: [], stats: { inst: 0, bricks: 0, conn: 0 }, time: 0
};

World.initRenderer = function (thumb) {
  var r = World.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!thumb });
  r.shadowMap.enabled = false;        // shadows come from the voxel light grid (g_light.js), like the 2015 engine
  $('view').appendChild(r.domElement);
  // every frame: lighting uniforms first, and anything new (tools, effects) gets the engine lighting
  var render0 = r.render.bind(r), n = 0;
  r.render = function (scene, cam) {
    RBX.frame(cam); if (n++ % 20 === 0) RBX.sweep(scene); render0(scene, cam);
    if (scene === World.scene && RBX.ao.on) { try { RBX.ao.apply(r, render0, scene, cam); } catch (e) { RBX.ao.on = false; RBX.ao.ok = false; r.setRenderTarget(null); log('SSAO turned off: ' + e.message, 'w'); } }
  };
  World.scene = new THREE.Scene();
  World.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 5000);
  World.resize();
  addEventListener('resize', World.resize);
};
World.resize = function () {
  var r = World.renderer; if (!r) return;
  r.setSize(innerWidth, innerHeight, false);
  World.camera.aspect = innerWidth / innerHeight; World.camera.updateProjectionMatrix();
};
World.applyQuality = function () {
  var q = SETTINGS.autoQuality ? 7 : SETTINGS.quality, r = World.renderer, sun = World.sun;
  // ambient occlusion from graphics level 7 up, on computers (like the engine: never on mobile)
  RBX.ao.on = q >= 7 && !(window.Touch && Touch.on) && !THUMB_MODE && QS.get('ssao') !== '0';
  r.setPixelRatio(q <= 3 ? 0.75 : q <= 6 ? 1 : Math.min(devicePixelRatio || 1, 2));
  World.resize();
};

/* ---------- textures: read from the Studio content folder, with plain stand-ins if they're missing ---------- */
World.T = {};
function canvasTex(w, h, draw) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function makeTex(img, repeat) {
  var t = new THREE.Texture(img); t.needsUpdate = true;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = World.renderer.capabilities.getMaxAnisotropy(); }
  return t;
}
function fallbackStuds(inlet) {
  return canvasTex(128, 128, function (g) {
    g.fillStyle = 'rgb(130,130,130)'; g.fillRect(0, 0, 128, 128);
    for (var y = 0; y < 2; y++) for (var x = 0; x < 2; x++) {
      var cx = 32 + x * 64, cy = 32 + y * 64;
      g.fillStyle = inlet ? 'rgb(95,95,95)' : 'rgb(170,170,170)'; g.beginPath(); g.arc(cx - 2, cy - 2, 17, 0, 7); g.fill();
      g.fillStyle = inlet ? 'rgb(160,160,160)' : 'rgb(90,90,90)'; g.beginPath(); g.arc(cx + 2, cy + 2, 17, 0, 7); g.fill();
      g.fillStyle = 'rgb(130,130,130)'; g.beginPath(); g.arc(cx, cy, 16, 0, 7); g.fill();
    }
  });
}
function rotCanvas(src, k) {
  if (!k) return src;
  return canvasTex(src.height, src.width, function (g, w, h) {
    if (k === 1) { g.translate(0, h); g.rotate(-Math.PI / 2); } else { g.translate(w, 0); g.rotate(Math.PI / 2); }
    g.drawImage(src, 0, 0);
  });
}
/* one 128px tile = 2x2 studs, the 2015 studs.dds look: 50% grey, round studs with their shading baked in
   (light from the top left), and Inlets the other way round. The shader does albedo = Color * studs * 2. */
function studTile(inlet) {
  return canvasTex(128, 128, function (g) {
    var img = g.createImageData(128, 128), o = img.data, R = 15, B = 3.5;
    for (var y = 0; y < 128; y++) for (var x = 0; x < 128; x++) {
      var dx = (x % 64) - 31.5, dy = (y % 64) - 31.5, r = Math.sqrt(dx * dx + dy * dy), j = (y * 128 + x) * 4;
      var light = -(dx + dy) / (r * 1.4142 || 1);          // 1 facing the top left, -1 the bottom right
      var v = 128;
      if (r < R - B) v = inlet ? 118 - light * 4 : 140 + light * 6;                    // top of the stud / bottom of the dent
      else if (r < R) v = 128 + (inlet ? -1 : 1) * light * 44;                        // the rim catches the light
      else if (r < R + 1.6) v = inlet ? 132 : 112 + light * 8;                         // soft shadow line around it
      v = Math.round(v);
      o[j] = o[j + 1] = o[j + 2] = v; o[j + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
/* plastic/normal.dds keeps X in green and Y in alpha (nmapUnpack: value.ag * 2 - 1); three.js wants XYZ in RGB */
function normalCanvas(dds, sy) {
  return canvasTex(128, 128, function (g) {
    var img = g.createImageData(128, 128), o = img.data, src = dds.data;
    for (var y = 0; y < 128; y++) for (var x = 0; x < 128; x++) {
      var i = ((sy + y) * dds.w + x) * 4, j = (y * 128 + x) * 4;
      var nx = src[i + 1] / 127.5 - 1, ny = src[i + 3] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      o[j] = (nx + 1) * 127.5; o[j + 1] = (ny + 1) * 127.5; o[j + 2] = (nz + 1) * 127.5; o[j + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
World.loadTextures = function () {
  var T = World.T, jobs = [];
  // your Studio's PlatformContent/pc/textures/studs.dds: an atlas of 16 tiles (128px = 2x2 studs),
  // tile 0 = Studs, tile 8 = Inlet, shading baked in. Drawn ones only if the file is missing.
  jobs.push(Assets.bytes('textures/studs.dds', PLATFORM).then(function (b) {
    var d = readDDS(b);
    T.studs = makeTex(ddsCanvas(d, 0, 0, 128, 128), true); T.inlet = makeTex(ddsCanvas(d, 0, 1024, 128, 128), true);
    T.weld = makeTex(ddsCanvas(d, 0, 512, 128, 128), true); T.univ = makeTex(ddsCanvas(d, 0, 1536, 128, 128), true);
  }).catch(function () {
    log('studs.dds not found, drawing studs', 'w');
    T.studs = makeTex(studTile(false), true); T.inlet = makeTex(studTile(true), true); T.weld = T.inlet; T.univ = T.studs;
  }));
  // the 2015 default sky: PlatformContent/pc/textures/sky/sky512_*.tex (1024px DXT1 DDS files)
  var sky5 = ['rt', 'lf', 'up', 'dn', 'bk', 'ft'];
  jobs.push(Promise.all(sky5.map(function (f) { return Assets.bytes('textures/sky/sky512_' + f + '.tex', PLATFORM); })).then(function (bufs) {
    // the up and down pictures are turned a quarter: up counter-clockwise, down clockwise
    var turn = [0, 0, 1, 3, 0, 0];
    var c = new THREE.CubeTexture(bufs.map(function (b, i) { var d = readDDS(b); return rotCanvas(ddsCanvas(d, 0, 0, d.w, d.h), turn[i]); })); c.needsUpdate = true; T.sky = c;
  }).catch(function () {
    log('sky512 not found, using the old plain sky', 'w');
    var faces = ['rt', 'lf', 'up', 'ft', 'bk'];
    return Promise.all(faces.map(function (f) { return Assets.glImage('sky/null_plainsky512_' + f + '.jpg'); })).then(function (imgs) {
      var c = new THREE.CubeTexture([imgs[0], imgs[1], imgs[2], imgs[3], imgs[4], imgs[3]]); c.needsUpdate = true; T.sky = c;
    });
  }).catch(function () {
    log('Skybox not available, using a plain sky', 'w');
    var side = canvasTex(64, 64, function (g) { var gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#5d9ee8'); gr.addColorStop(0.55, '#bcd9f5'); gr.addColorStop(1, '#e9f2fb'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    // (every face of a cube map has to be the same size, or the sky comes out black)
    var up = canvasTex(64, 64, function (g) { g.fillStyle = '#5d9ee8'; g.fillRect(0, 0, 64, 64); }), dn = canvasTex(64, 64, function (g) { g.fillStyle = '#e9f2fb'; g.fillRect(0, 0, 64, 64); });
    var c = new THREE.CubeTexture([side, side, up, dn, side, side]); c.needsUpdate = true; T.sky = c;
  }));
  function img(key, path, fb) {
    jobs.push(Assets.glImage(path).then(function (i) { T[key] = makeTex(i); }).catch(function () { T[key] = makeTex(fb()); }));
  }
  var glow = function (inner, outer) { return function () { return canvasTex(64, 64, function (g) { var gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }); }; };
  jobs.push(FFTex.load());
  img('sun', 'sky/sun.jpg', glow('rgba(255,255,230,1)', 'rgba(0,0,0,1)'));
  jobs.push(Assets.glImage('textures/SpawnLocation.png').then(function (i) { T.spawn = makeTex(clean(i)); }).catch(function () { T.spawn = makeTex(drawnSpawn()); }));
  var drawnSpawn = (function () { return canvasTex(64, 64, function (g) { g.strokeStyle = '#222'; g.lineWidth = 5; g.beginPath(); for (var i = 0; i < 16; i++) { var a = i * Math.PI / 8, r = i % 2 ? 12 : 28; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.closePath(); g.stroke(); }); });
  // face.png's see-through pixels are white; blended at the edges they drew thin white lines round the eyes and
  // smile, so the colour is taken out of anything see-through first
  var drawnFace = function () { return canvasTex(128, 128, function (g) { g.fillStyle = '#000'; g.fillRect(40, 40, 10, 18); g.fillRect(78, 40, 10, 18); g.lineWidth = 6; g.strokeStyle = '#000'; g.beginPath(); g.arc(64, 64, 30, 0.35, Math.PI - 0.35); g.stroke(); }); };
  var clean = function (i) {
    return canvasTex(i.width, i.height, function (g) {
      g.drawImage(i, 0, 0); var d = g.getImageData(0, 0, i.width, i.height), o = d.data;
      for (var k = 0; k < o.length; k += 4) { var a = o[k + 3] / 255; o[k] *= a; o[k + 1] *= a; o[k + 2] *= a; }
      g.putImageData(d, 0, 0);
    });
  };
  jobs.push(Assets.glImage('textures/face.png').then(function (i) { T.face = makeTex(clean(i)); }).catch(function () { T.face = makeTex(drawnFace()); }));
  img('sparkle', 'textures/sparkle.png', glow('rgba(255,255,255,1)', 'rgba(255,255,255,0)'));
  img('explosion', 'textures/explosion.png', glow('rgba(255,230,120,1)', 'rgba(255,80,0,0)'));
  img('smoke', 'textures/Smoke.png', glow('rgba(200,200,200,.8)', 'rgba(200,200,200,0)'));
  return Promise.all(jobs);
};

/* ---------- lighting (Lighting service defaults of the era) ---------- */
World.sunDirection = function (clock) {
  var h = (clock - 12) / 24 * Math.PI * 2, lat = 41.73 * Math.PI / 180;
  var east = -Math.sin(h), north = -Math.sin(lat) * Math.cos(h), up = Math.cos(lat) * Math.cos(h);
  var v = new THREE.Vector3(east, up, -north);
  if (v.y < 0.1) v.y = 0.1;
  return v.normalize();
};
World.setupLighting = function (L) {
  var sc = World.scene;
  var outdoor = L.outdoor || [127, 127, 127], amb = L.ambient || [0, 0, 0];
  World.ambient = new THREE.AmbientLight(new THREE.Color((outdoor[0] + amb[0]) / 255, (outdoor[1] + amb[1]) / 255, (outdoor[2] + amb[2]) / 255), 1);
  sc.add(World.ambient);
  var dir = World.sunDir = World.sunDirection(L.clock == null ? 14 : L.clock);
  RBX.setLighting(L, dir);
  var sc3 = L.sunColor || [255, 255, 255];
  var strength = 0.78 * (L.brightness == null ? 1 : L.brightness) * clamp(dir.y * 2.2 + 0.25, 0.45, 1);
  var sun = World.sun = new THREE.DirectionalLight(new THREE.Color(sc3[0] / 255, sc3[1] / 255, sc3[2] / 255), strength);
  sc.add(sun); sc.add(sun.target);
  // sky: the classic null_plainsky512 skybox, tinted for sunsets
  var cube = World.T.sky;
  var tint = L.skyTint || [1, 1, 1];
  var skyMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: cube }, tint: { value: new THREE.Vector3(tint[0], tint[1], tint[2]) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: 'uniform samplerCube map; uniform vec3 tint; varying vec3 vDir; void main(){ vec3 d = normalize(vDir); vec3 c = textureCube(map, vec3(-d.x, d.y, d.z)).rgb; float h = clamp(1.0 - d.y*2.5, 0.0, 1.0); vec3 t = mix(vec3(1.0), tint, 0.55 + 0.45*h); gl_FragColor = vec4(c*t, 1.0); }',
    side: THREE.BackSide, depthWrite: false
  });
  var sky = World.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  sc.add(sky);
  var sunTex = World.T.sun;
  var sunSprite = World.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, color: new THREE.Color(sc3[0] / 255, sc3[1] / 255, sc3[2] / 255) }));
  sunSprite.scale.set(110, 110, 1); sunSprite.renderOrder = -9;
  sc.add(sunSprite);
  if (L.fogEnd) sc.fog = new THREE.Fog(new THREE.Color(L.fogColor[0] / 255, L.fogColor[1] / 255, L.fogColor[2] / 255), L.fogStart || 0, L.fogEnd);
};

/* ---------- geometry ---------- */
var _geoCache = {};
function boxGeo(sx, sy, sz) {
  var k = sx + ',' + sy + ',' + sz; if (_geoCache[k]) return _geoCache[k];
  var g = new THREE.BoxGeometry(sx, sy, sz), uv = g.attributes.uv;
  for (var f = 0; f < 6; f++) {
    var su = f < 2 ? sz : sx, sv = f < 2 ? sy : f < 4 ? sz : sy;
    for (var i = 0; i < 4; i++) { var n = f * 4 + i; uv.setXY(n, uv.getX(n) * su / 2, uv.getY(n) * sv / 2); }
  }
  return (_geoCache[k] = g);
}
function wedgeGeo(sx, sy, sz) {
  var x = sx / 2, y = sy / 2, z = sz / 2;
  var tris = [
    // bottom
    [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, -z], [x, -y, z], [-x, -y, z],
    // back
    [-x, -y, z], [x, -y, z], [x, y, z], [-x, -y, z], [x, y, z], [-x, y, z],
    // slope
    [-x, -y, -z], [-x, y, z], [x, y, z], [-x, -y, -z], [x, y, z], [x, -y, -z],
    // sides
    [-x, -y, -z], [-x, -y, z], [-x, y, z], [x, -y, -z], [x, y, z], [x, -y, z]
  ];
  var pos = new Float32Array(tris.length * 3);
  tris.forEach(function (v, i) { pos[i * 3] = v[0]; pos[i * 3 + 1] = v[1]; pos[i * 3 + 2] = v[2]; });
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function mergeGeos(list) {
  var pos = [], nor = [];
  list.forEach(function (g) {
    var ng = g.index ? g.toNonIndexed() : g;
    pos.push.apply(pos, ng.attributes.position.array); nor.push.apply(nor, ng.attributes.normal.array);
  });
  var out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
function trussGeo(h) {
  var list = [], t = 0.32, half = 0.84, seg = Math.max(1, Math.round(h / 2));
  [[-half, -half], [half, -half], [half, half], [-half, half]].forEach(function (c) {
    var g = new THREE.BoxGeometry(t, h, t); g.translate(c[0], 0, c[1]); list.push(g);
  });
  for (var i = 0; i <= seg; i++) {
    var y = -h / 2 + i * (h / seg);
    [[0, -half, 0], [0, half, 0], [-half, 0, Math.PI / 2], [half, 0, Math.PI / 2]].forEach(function (b) {
      var g = new THREE.BoxGeometry(2 * half, 0.22, 0.22);
      g.rotateY(b[2]); g.translate(b[0], y, b[1]); list.push(g);
    });
    if (i < seg) {
      var dl = Math.sqrt((2 * half) * (2 * half) + (h / seg) * (h / seg)), ang = Math.atan2(h / seg, 2 * half);
      [[0, -half, 0], [0, half, 0], [-half, 0, Math.PI / 2], [half, 0, Math.PI / 2]].forEach(function (b, k) {
        var g = new THREE.BoxGeometry(dl, 0.18, 0.18);
        g.rotateZ(k % 2 ? -ang : ang); g.rotateY(b[2]); g.translate(b[0], y + h / seg / 2, b[1]); list.push(g);
      });
    }
  }
  return mergeGeos(list);
}

/* ---------- materials ---------- */
var _matCache = {};
function partMat(colorName, surf, o) {
  o = o || {};
  var k = colorName + '|' + surf + '|' + (o.t || 0) + '|' + (o.glow ? 1 : 0) + '|' + (o.water ? 'w' : '') + '|' + (o.ds ? 1 : 0) + '|' + (o.water ? 1 : 0);
  if (_matCache[k]) return _matCache[k];
  var c = bc(colorName), p = { color: c };
  if (surf === 'Studs' || surf === 'Inlet') {
    p.map = surf === 'Studs' ? World.T.studs : World.T.inlet; p.color = c.clone().multiplyScalar(2);     // albedo = Color * studs * 2
    var nm = surf === 'Studs' ? World.T.studsN : World.T.inletN;
    if (nm) { p.normalMap = nm; p.normalScale = new THREE.Vector2(1, -1); }
  }
  if (o.t) { p.transparent = true; p.opacity = 1 - o.t; p.depthWrite = false; }
  if (o.water) p.emissive = c.clone().multiplyScalar(0.35);
  if (o.glow) { p.emissive = c.clone(); p.emissiveIntensity = 0.2; }
  if (o.ds) p.side = THREE.DoubleSide;
  var mm = RBX.mat(new THREE.MeshPhongMaterial(p)); mm.userData.glow = !!o.glow;
  return (_matCache[k] = mm);
}
var EDGE_MAT = null;
World.OUTLINES = false;     // Lighting.Outlines: off, like the 2015 Baseplate

/* ---------- sign text ---------- */
function signTexture(sign, w, h) {
  var cw = 512, ch = Math.max(64, Math.round(512 * h / w));
  var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  var g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
  g.fillStyle = sign.color || '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
  var fs = Math.min(ch * (sign.sub ? 0.42 : 0.62), cw / Math.max(4, sign.text.length) * 1.7);
  g.font = '700 ' + fs + 'px "Source Sans Pro", Arial';
  g.fillText(sign.text, cw / 2, sign.sub ? ch * 0.4 : ch / 2);
  if (sign.sub) { g.fillStyle = '#555'; g.font = '400 ' + (fs * 0.5) + 'px "Source Sans Pro", Arial'; g.fillText(sign.sub, cw / 2, ch * 0.75); }
  var t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
}

/* ---------- build a part ---------- */
World.addPart = function (p) {
  var sc = World.scene, size = p.s.slice(), rotY = (p.rotY || 0) * Math.PI / 180;
  if (Math.abs(Math.round(p.rotY / 90)) % 2 === 1) size = [p.s[2], p.s[1], p.s[0]];   // world-space AABB for 90° turns
  var mesh, geo, edgesSrc = null, glow = !!(p.kill && p.fx === 'lava') || p.win;
  var tOpt = { t: p.transparency, glow: glow, water: p.water };
  if (p.shape === 'Wedge') {
    var local = (p.rise === '+x' || p.rise === '-x') ? [p.s[2], p.s[1], p.s[0]] : p.s;
    geo = wedgeGeo(local[0], local[1], local[2]);
    mesh = new THREE.Mesh(geo, partMat(p.c, 'Smooth', Object.assign({ ds: true }, tOpt)));
    mesh.rotation.y = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[p.rise];
    edgesSrc = geo;
  } else if (p.shape === 'Truss') {
    mesh = new THREE.Mesh(trussGeo(p.s[1]), partMat(p.c, 'Smooth'));
  } else if (p.shape === 'Ball') {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(p.s[0] / 2, 24, 16), partMat(p.c, 'Smooth', tOpt));
  } else {
    geo = boxGeo(p.s[0], p.s[1], p.s[2]);
    var side = partMat(p.c, 'Smooth', tOpt);
    mesh = new THREE.Mesh(geo, [side, side, partMat(p.c, p.top, tOpt), partMat(p.c, p.bottom, tOpt), side, side]);
    if (!p.water && p.transparency < 0.9) edgesSrc = geo;
  }
  mesh.position.set(p.p[0], p.p[1], p.p[2]);
  if (p.shape !== 'Wedge') mesh.rotation.y = rotY;
  if (p.rot) mesh.rotation.set(p.rot[0] * Math.PI / 180, p.rot[1] * Math.PI / 180, p.rot[2] * Math.PI / 180);
  sc.add(mesh);
  World.lightParts.push(p);
  p.mesh = mesh;

  // spawn decal
  if (p.shape === 'Spawn') {
    var d = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(p.s[0], p.s[2]) * 0.8, Math.min(p.s[0], p.s[2]) * 0.8),
      RBX.mat(new THREE.MeshPhongMaterial({ map: World.T.spawn, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { spec: 0 }));
    d.rotation.x = -Math.PI / 2; d.position.y = p.s[1] / 2 + 0.01;
    mesh.add(d);
    World.spawns.push(p);
  }
  if (p.sign) {
    var face = p.sign.face || '+z', w = face[1] === 'x' ? p.s[2] : p.s[0], h = p.s[1];
    var sm = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.92), RBX.mat(new THREE.MeshPhongMaterial({ map: signTexture(p.sign, w, h) }), { spec: 0 }));
    var off = (face[1] === 'x' ? p.s[0] : p.s[2]) / 2 + 0.02;
    if (face === '+z') sm.position.z = off;
    if (face === '-z') { sm.position.z = -off; sm.rotation.y = Math.PI; }
    if (face === '+x') { sm.position.x = off; sm.rotation.y = Math.PI / 2; }
    if (face === '-x') { sm.position.x = -off; sm.rotation.y = -Math.PI / 2; }
    mesh.add(sm);
  }

  var min = new THREE.Vector3(p.p[0] - size[0] / 2, p.p[1] - size[1] / 2, p.p[2] - size[2] / 2);
  var max = new THREE.Vector3(p.p[0] + size[0] / 2, p.p[1] + size[1] / 2, p.p[2] + size[2] / 2);
  p.min = min; p.max = max;
  var dynamicVisual = p.unanchored || p.breakable || p.move || p.spin;

  // outlines (Workspace "Outlines" were on in 2015)
  if (World.OUTLINES && edgesSrc && !p.rot) {
    var eg = new THREE.EdgesGeometry(edgesSrc, 30);
    if (dynamicVisual || p.shape === 'Wedge') {
      var ls = new THREE.LineSegments(eg, EDGE_MAT); mesh.add(ls);
    } else {
      mesh.updateMatrixWorld(true);
      var arr = eg.attributes.position.array, v = new THREE.Vector3();
      for (var i = 0; i < arr.length; i += 3) { v.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(mesh.matrixWorld); World._edges.push(v.x, v.y, v.z); }
    }
  }

  // physics
  var B = World.phys, he = new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2);
  if (p.unanchored) {
    var shape = p.shape === 'Ball' ? new CANNON.Sphere(p.s[0] / 2) : new CANNON.Box(new CANNON.Vec3(p.s[0] / 2, p.s[1] / 2, p.s[2] / 2));
    var body = new CANNON.Body({ mass: p.s[0] * p.s[1] * p.s[2] * 0.7, shape: shape, collisionFilterGroup: G_DYN, collisionFilterMask: G_STATIC | G_DYN | G_PUSH | G_DEBRIS, linearDamping: 0.05, angularDamping: 0.1 });
    body.position.set(p.p[0], p.p[1], p.p[2]);
    body.quaternion.setFromEuler(0, rotY, 0);
    body.allowSleep = true; body.sleepSpeedLimit = 0.4; body.sleepTimeLimit = 0.4;
    B.addBody(body); body.sleep();
    p.body = body; World.dynamics.push(p); World.rayMeshes.push(mesh);
  } else if (p.canCollide && p.shape !== 'Truss') {
    var sb = new CANNON.Body({ mass: 0, type: p.move ? CANNON.Body.KINEMATIC : CANNON.Body.STATIC, shape: new CANNON.Box(he), collisionFilterGroup: G_STATIC, collisionFilterMask: G_DYN | G_DEBRIS });
    sb.position.set(p.p[0], p.p[1], p.p[2]);
    B.addBody(sb); p.body = sb;
    World.addSolid(p); World.rayMeshes.push(mesh);
    if (p.breakable) World.breakables.push(p);
  } else if (p.shape === 'Truss') {
    World.addSolid(p); World.rayMeshes.push(mesh);
  }
  if (p.shape === 'Wedge') p.nb = true;
  if (p.move) { p.base = p.p.slice(); p.cur = p.p.slice(); p.delta = [0, 0, 0]; World.movers.push(p); }
  if (p.spin) { World.spinners.push(p); p.angle = 0; }
  if (p.kill || p.win || p.checkpoint || p.water) World.touchers.push(p);
  if (p.water) World.waters.push(p);
  if (p.fx) World.fx.push({ type: p.fx, part: p, acc: 0 });

  World.stats.inst += 1 + (p.kill || p.win || p.checkpoint ? 1 : 0) + (p.shape === 'Spawn' ? 1 : 0);
  World.stats.bricks += 1;
  if (p.breakable || p.unanchored) World.stats.conn += 2;
};

World.finishEdges = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(World._edges, 3));
  World.scene.add(new THREE.LineSegments(g, EDGE_MAT));
  World._edges = [];
};

/* ---------- whole place, built a few parts per frame so the loading screen can count ---------- */
World.build = function (place, onProgress) {
  return World.loadTextures().then(function () { return World.build2(place, onProgress); });
};
World.build2 = function (place, onProgress) {
  EDGE_MAT = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 });
  World._edges = []; World.lightParts = [];
  var P = World.phys = new CANNON.World();
  P.gravity.set(0, -196.2, 0);
  P.broadphase = new CANNON.SAPBroadphase(P);
  P.allowSleep = true;
  P.solver.iterations = 8;
  P.defaultContactMaterial.friction = 0.45;
  P.defaultContactMaterial.restitution = 0.15;
  if (place.rbx) {
    RbxRT.load(window.RBXPLACE);
    World.setupLighting(RbxRT.lighting());
    return RbxRT.build(onProgress).then(function (built) {
      World.built = built; RBX.buildGrid();
      log('Light grid ' + RBX.gridInfo.nx + 'x' + RBX.gridInfo.ny + 'x' + RBX.gridInfo.nz + ' voxels', 'i');
      return built;
    });
  }
  World.setupLighting(place.lighting || {});
  var built = cartbloxBuild(place);
  World.built = built;
  var parts = built.parts, i = 0;
  return new Promise(function (res) {
    function step() {
      var n = onProgress ? 12 : parts.length;
      for (var k = 0; k < n && i < parts.length; k++, i++) World.addPart(parts[i]);
      if (onProgress) onProgress(World.stats);
      if (i < parts.length) { if (onProgress) setTimeout(step, 16); else step(); }
      else { World.finishEdges(); RBX.buildGrid(); log('Light grid ' + RBX.gridInfo.nx + 'x' + RBX.gridInfo.ny + 'x' + RBX.gridInfo.nz + ' voxels', 'i'); log('Place ' + place.id + ' loaded: ' + parts.length + ' parts', 'i'); res(built); }
    }
    step();
  });
};

/* ---------- per-frame world update ---------- */
World.pingpong = function (t, period) { var x = (t / period) % 2; return x < 1 ? easeIO(x) : easeIO(2 - x); };
function easeIO(x) { return -(Math.cos(Math.PI * x) - 1) / 2; }
World.update = function (dt) {
  World.time += dt;
  var t = World.time;
  World.movers.forEach(function (p) {
    var k = World.pingpong(t, p.move.t), nx = p.base[0] + p.move.d[0] * k, ny = p.base[1] + p.move.d[1] * k, nz = p.base[2] + p.move.d[2] * k;
    p.delta = [nx - p.cur[0], ny - p.cur[1], nz - p.cur[2]];
    p.cur = [nx, ny, nz];
    p.mesh.position.set(nx, ny, nz);
    var hx = (p.max.x - p.min.x) / 2, hy = (p.max.y - p.min.y) / 2, hz = (p.max.z - p.min.z) / 2;
    p.min.set(nx - hx, ny - hy, nz - hz); p.max.set(nx + hx, ny + hy, nz + hz);
    if (p.body) { p.body.velocity.set(p.delta[0] / dt, p.delta[1] / dt, p.delta[2] / dt); p.body.position.set(nx, ny, nz); }
  });
  World.spinners.forEach(function (p) { p.angle += p.spin.speed * dt; p.mesh.rotation.y = p.angle; });
  World.phys.step(1 / 60, dt, 3);
  if (window.RbxRT && RbxRT.active) RbxWorld.update(dt);
  World.dynamics.forEach(function (p) {
    if (!p.body || p.rbx) return;
    p.mesh.position.copy(p.body.position); p.mesh.quaternion.copy(p.body.quaternion);
    if (p.body.position.y < -500) { World.scene.remove(p.mesh); World.phys.removeBody(p.body); p.body = null; }
  });
  // lava shimmer
  for (var k in _matCache) { var m = _matCache[k]; if (m.userData.glow) m.emissiveIntensity = 0.16 + Math.sin(t * 3) * 0.06; }
  FX.update(dt);
  if (World.sunSprite) World.sunSprite.position.copy(World.camera.position).addScaledVector(World.sunDir, 900);
  if (World.sky) World.sky.position.copy(World.camera.position);
};

/* turns a welded brick into a loose physics brick (what an Explosion does to joints) */
World.breakPart = function (p, impulse) {
  if (p.rbx) { RbxWorld.makeDynamic(p, impulse); return; }
  if (!p.breakable || p.broken) return;
  p.broken = true;
  World.removeSolid(p);
  var b = p.body, s = p.s;
  b.type = CANNON.Body.DYNAMIC; b.mass = s[0] * s[1] * s[2] * 0.7; b.updateMassProperties();
  b.collisionFilterGroup = G_DYN; b.collisionFilterMask = G_STATIC | G_DYN | G_PUSH | G_DEBRIS;
  b.allowSleep = true; b.sleepSpeedLimit = 0.4; b.sleepTimeLimit = 0.6;
  b.wakeUp();
  if (impulse) b.applyImpulse(new CANNON.Vec3(impulse.x * b.mass, impulse.y * b.mass, impulse.z * b.mass), b.position);
  World.dynamics.push(p);
  RBX.dirty = true; RBX.later = World.time + 3;      // re-light once the bricks have landed
};

/* after an explosion: any welded brick no longer connected (through top/bottom contacts) to an anchored part falls */
World.dropUnsupported = function () {
  if (window.RbxRT && RbxRT.active) return;          // imported places: parts are held by their joints
  var live = World.breakables.filter(function (p) { return !p.broken; });
  if (!live.length) return;
  var anchors = World.solids.filter(function (p) { return !p.breakable; });
  var eps = 0.06;
  function stacked(a, b) {
    var ox = a.min.x < b.max.x - eps && a.max.x > b.min.x + eps, oz = a.min.z < b.max.z - eps && a.max.z > b.min.z + eps;
    return ox && oz && (Math.abs(a.min.y - b.max.y) < eps || Math.abs(a.max.y - b.min.y) < eps);
  }
  var ok = new Set(), queue = [];
  live.forEach(function (p) { if (anchors.some(function (q) { return stacked(p, q); })) { ok.add(p); queue.push(p); } });
  while (queue.length) {
    var c = queue.pop();
    live.forEach(function (p) { if (!ok.has(p) && stacked(c, p)) { ok.add(p); queue.push(p); } });
  }
  live.forEach(function (p) { if (!ok.has(p)) World.breakPart(p, new THREE.Vector3(0, 0, 0)); });
};

/* AABB of a dynamic body, used so characters can stand on loose bricks */
World.dynBox = function (p) {
  var b = p.body; if (!b) return null;
  b.updateAABB();
  return { min: b.aabb.lowerBound, max: b.aabb.upperBound, part: p };
};

World.raycast = function (origin, dir, far, extra) {
  if (PLACE.rbx) {
    var h = World.raycastParts(origin, dir, far || 1000, function (p) { return p.transparency > 0.95 && !p.canCollide; });
    if (extra && extra.length) {
      var r2 = World._rc || (World._rc = new THREE.Raycaster()); r2.set(origin, dir); r2.far = h ? h.distance : (far || 1000);
      var e = r2.intersectObjects(extra, false)[0]; if (e) return e;
    }
    return h;
  }
  var rc = World._rc || (World._rc = new THREE.Raycaster());
  rc.set(origin, dir); rc.far = far || 1000;
  var list = extra ? World.rayMeshes.concat(extra) : World.rayMeshes;
  var hits = rc.intersectObjects(list, false);
  return hits[0] || null;
};

/* ================= particles: Fire, Sparkles, explosions ================= */
var FX = {
  tex: {},
  init: function () {
    FX.tex.sparkle = World.T.sparkle;
    FX.tex.explosion = World.T.explosion;
    FX.tex.smoke = World.T.smoke;
    var cv = document.createElement('canvas'); cv.width = cv.height = 64;
    var g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,200,1)'); gr.addColorStop(0.35, 'rgba(255,150,30,.85)'); gr.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    FX.tex.fire = new THREE.CanvasTexture(cv);
  },
  spawn: function (o) {
    var m = new THREE.SpriteMaterial({ map: FX.tex[o.tex], color: o.color || 0xffffff, transparent: true, depthWrite: false, blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: o.opacity == null ? 1 : o.opacity });
    var s = new THREE.Sprite(m);
    s.position.copy(o.pos); s.scale.setScalar(o.size0);
    World.scene.add(s);
    World.particles.push({ s: s, v: o.vel || new THREE.Vector3(), life: 0, max: o.life, s0: o.size0, s1: o.size1 == null ? o.size0 : o.size1, o0: m.opacity, rot: (Math.random() - 0.5) * 2, g: o.gravity || 0 });
  },
  update: function (dt) {
    World.fx.forEach(function (f) {
      if (f.enabled === false || !f.part || !f.part.mesh) return;
      var p = f.part, c = p.mesh.position;
      f.acc += dt;
      if (f.type === 'fire') {
        while (f.acc > 0.035) {
          f.acc -= 0.035;
          FX.spawn({ tex: 'fire', pos: new THREE.Vector3(c.x + (Math.random() - .5) * 1.4, c.y + 0.4, c.z + (Math.random() - .5) * 1.4), vel: new THREE.Vector3((Math.random() - .5), 7 + Math.random() * 4, (Math.random() - .5)), life: 0.7, size0: 2.6, size1: 0.6 });
          if (Math.random() < 0.15) FX.spawn({ tex: 'smoke', pos: new THREE.Vector3(c.x, c.y + 3, c.z), vel: new THREE.Vector3(0, 4, 0), life: 2.2, size0: 1.5, size1: 5, additive: false, opacity: 0.25 });
        }
      } else if (f.type === 'sparkles') {
        while (f.acc > 0.06) {
          f.acc -= 0.06;
          var hx = (p.max.x - p.min.x) / 2, hz = (p.max.z - p.min.z) / 2;
          FX.spawn({ tex: 'sparkle', color: 0x9fd6ff, pos: new THREE.Vector3(c.x + (Math.random() - .5) * hx * 2, p.max.y + Math.random() * 3, c.z + (Math.random() - .5) * hz * 2), vel: new THREE.Vector3(0, 1.5, 0), life: 1.1, size0: 0.9, size1: 0.1 });
        }
      }
    });
    var keep = [];
    World.particles.forEach(function (q) {
      q.life += dt; var k = q.life / q.max;
      if (k >= 1) { World.scene.remove(q.s); q.s.material.dispose(); return; }
      q.v.y -= q.g * dt;
      q.s.position.addScaledVector(q.v, dt);
      q.s.scale.setScalar(lerp(q.s0, q.s1, k));
      q.s.material.opacity = q.o0 * (1 - k * k);
      q.s.material.rotation += q.rot * dt;
      keep.push(q);
    });
    World.particles = keep;
  }
};

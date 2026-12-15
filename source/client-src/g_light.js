/* ================= lighting: a port of the engine shaders in your Studio's shaders/source folder =================
   default.hlsl + plastic.hlsl with PIN_HQ (the path your Studio uses on a normal PC):
     diffuse  = (Ambient + (max(N.L,0)*Lamp0 + max(-N.L,0)*Lamp1) * shadow + OutdoorAmbient * skylight) * albedo
     specular = Lamp0 * 0.3 * shadow * lit(N.L, N.H, 9).z, worked out for every pixel, so the shine
                is a soft spot that slides across the baseplate as the camera moves
     shadow   = voxel sun visibility from the 4-stud light grid, sampled 1.5 cells off the surface (lgridOffset)
                * blob shadows under characters (getBlobShadow) - characters aren't in the light grid
   albedo for studded plastic = Color * studs * 2 */
var RBX = {
  CELL: 4,
  U: {
    rbxSun: { value: new THREE.Vector3(0, 1, 0) },        // to the sun, view space
    rbxSunW: { value: new THREE.Vector3(0, 1, 0) },       // to the sun, world space
    rbxLamp0: { value: new THREE.Color(1, 1, 1) },
    rbxLamp1: { value: new THREE.Color(0, 0, 0) },
    rbxAmbient: { value: new THREE.Color(0, 0, 0) },
    rbxOutdoor: { value: new THREE.Color(0.5, 0.5, 0.5) },
    rbxGrid: { value: null },
    rbxGridMin: { value: new THREE.Vector3(0, -1e6, 0) },
    rbxGridDim: { value: new THREE.Vector3(1, 1, 1) },
    rbxAtlas: { value: new THREE.Vector2(1, 1) },
    rbxBlob: { value: [new THREE.Vector4(0, -1e6, 0, 2), new THREE.Vector4(0, -1e6, 0, 2), new THREE.Vector4(0, -1e6, 0, 2), new THREE.Vector4(0, -1e6, 0, 2)] },
    rbxLR: { value: new THREE.Vector3(1, 0, 0) }, rbxLU: { value: new THREE.Vector3(0, 0, 1) }, rbxLD: { value: new THREE.Vector3(0, -1, 0) }
  },
  sunW: new THREE.Vector3(0, 1, 0),
  dirty: false, lastBuild: -10
};

RBX.VS_PARS = 'varying vec3 vRbxW;\nvarying vec3 vRbxN;\n';
RBX.VS_MAIN = [
  'vec4 rbxWp = modelMatrix * vec4( transformed, 1.0 );',
  'vRbxW = rbxWp.xyz;',
  'vRbxN = normalize( mat3( modelMatrix ) * objectNormal );'
].join('\n');
RBX.FS_PARS = [
  'varying vec3 vRbxW;', 'varying vec3 vRbxN;',
  'uniform vec3 rbxSun; uniform vec3 rbxLamp0; uniform vec3 rbxLamp1; uniform vec3 rbxAmbient; uniform vec3 rbxOutdoor;',
  'uniform float rbxSpec; uniform float rbxGloss; uniform float rbxUseBlob;',
  'uniform sampler2D rbxGrid; uniform vec3 rbxGridMin; uniform vec3 rbxGridDim; uniform vec2 rbxAtlas;',
  'uniform vec4 rbxBlob[4]; uniform vec3 rbxLR; uniform vec3 rbxLU; uniform vec3 rbxLD;',
  // one layer of the light grid (layers along Y are tiled into a 2D atlas), bilinear inside the layer
  'vec2 rbxLayer( float ly, vec2 c ) {',
  '  vec2 cc = clamp( c, vec2( 0.5 ), rbxGridDim.xz - 0.5 );',
  '  float tx = mod( ly, rbxAtlas.x ); float ty = floor( ly / rbxAtlas.x );',
  '  return texture2D( rbxGrid, ( vec2( tx, ty ) * rbxGridDim.xz + cc ) / ( rbxAtlas * rbxGridDim.xz ) ).rg;',
  '}',
  // lgridSample: trilinear, LightBorder (fully lit) outside the grid
  'vec2 rbxLightGrid( vec3 p ) {',
  '  vec3 c = ( p - rbxGridMin ) / 4.0;',
  '  if ( any( lessThan( c, vec3( 0.0 ) ) ) || any( greaterThan( c, rbxGridDim ) ) ) return vec2( 1.0 );',
  '  float fy = clamp( c.y - 0.5, 0.0, rbxGridDim.y - 1.0 );',
  '  float y0 = floor( fy ); float y1 = min( y0 + 1.0, rbxGridDim.y - 1.0 );',
  '  return mix( rbxLayer( y0, c.xz ), rbxLayer( y1, c.xz ), fy - y0 );',
  '}',
  // getBlobShadow: soft ellipses cast along the sun direction from each character
  'float rbxBlobShadow( vec3 p ) {',
  '  float s = 1.0;',
  '  for ( int i = 0; i < 4; i ++ ) {',
  '    vec3 d = p - rbxBlob[ i ].xyz;',
  '    vec3 lp = vec3( dot( rbxLR, d ), dot( rbxLU, d ) * 0.5, dot( rbxLD, d ) );',
  '    float proj = lp.z < 0.0 ? lp.z * -0.3 : lp.z * 0.04;',
  '    s = min( s, min( 1.0, dot( lp.xy, lp.xy ) * 0.22 + proj + rbxBlob[ i ].w ) );',
  '  }',
  '  return s;',
  '}'
].join('\n');
RBX.FS_LIGHT = [
  'vec3 rbxNw = normalize( vRbxN ) * ( gl_FrontFacing ? 1.0 : -1.0 );',
  'vec2 rbxLg = rbxLightGrid( vRbxW + rbxNw * 6.0 );',               // lgridOffset: 1.5 cells along the normal
  'float rbxShadow = rbxLg.x;',
  'if ( rbxUseBlob > 0.5 ) rbxShadow *= rbxBlobShadow( vRbxW );',
  'float rbxNdl = dot( normal, rbxSun );',
  'vec3 rbxDiffI = max( rbxNdl, 0.0 ) * rbxLamp0 + max( -rbxNdl, 0.0 ) * rbxLamp1;',
  'reflectedLight.directDiffuse = ( rbxAmbient + rbxDiffI * rbxShadow + rbxOutdoor * rbxLg.y ) * diffuseColor.rgb;',
  // per pixel: the half vector between the sun and the eye, so the highlight follows the camera
  'vec3 rbxH = normalize( rbxSun + normalize( vViewPosition ) );',
  'reflectedLight.directSpecular = rbxLamp0 * ( rbxSpec * rbxShadow * step( 0.0, rbxNdl ) * pow( max( dot( normal, rbxH ), 0.0 ), rbxGloss ) );'
].join('\n');

function rbxOnBeforeCompile(shader) {
  var m = this;
  for (var k in RBX.U) shader.uniforms[k] = RBX.U[k];
  shader.uniforms.rbxSpec = { value: m.userData.rbxSpec };
  shader.uniforms.rbxGloss = { value: m.userData.rbxGloss };
  shader.uniforms.rbxUseBlob = { value: m.userData.rbxBlob ? 1 : 0 };
  shader.vertexShader = RBX.VS_PARS + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + RBX.VS_MAIN);
  shader.fragmentShader = RBX.FS_PARS + '\n' + shader.fragmentShader
    .replace('#include <lights_phong_fragment>', '')
    .replace('#include <lights_fragment_begin>', RBX.FS_LIGHT)
    .replace('#include <lights_fragment_maps>', '')
    .replace('#include <lights_fragment_end>', '');
}
/* make a MeshPhongMaterial use the engine's lighting. spec/gloss: 0.3/9 for plastic, 0 for decals */
RBX.mat = function (m, o) {
  if (!m || !m.isMeshPhongMaterial || m.userData.rbx) return m;
  o = o || {};
  m.userData.rbx = true;
  // plastic.hlsl says 0.4; 0.3 is what matches the shine in your Studio screenshots (peak ~170 over a ~120 baseplate)
  m.userData.rbxSpec = o.spec == null ? 0.3 : o.spec;
  m.userData.rbxGloss = o.gloss == null ? 9 : o.gloss;
  m.userData.rbxBlob = o.blob !== false;
  m.onBeforeCompile = rbxOnBeforeCompile;
  m.needsUpdate = true;
  return m;
};
/* anything added without going through RBX.mat (tools, effects) gets patched on the next sweep */
RBX.sweep = function (root) {
  root.traverse(function (o) {
    if (!o.material) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.isMeshPhongMaterial && !m.userData.rbx) RBX.mat(m); });
  });
};

/* ---------- Lighting service values ---------- */
RBX.setLighting = function (L, sunDir) {
  var outdoor = L.outdoor || [127, 127, 127], amb = L.ambient || [0, 0, 0], sc = L.sunColor || [255, 255, 255];
  var top = L.colorShiftTop || [0, 0, 0], bottom = L.colorShiftBottom || [0, 0, 0];
  // the 2020 client's Brightness 2 is about as bright as 2015's 1.25
  var bs = typeof YEAR !== 'undefined' && YEAR === 2020 ? 0.62 : 1;
  var day = (L.brightness == null ? 1 : L.brightness) * bs * clamp(sunDir.y * 2.2 + 0.25, 0.45, 1);
  RBX.U.rbxLamp0.value.setRGB(sc[0] / 255 * day + top[0] / 255, sc[1] / 255 * day + top[1] / 255, sc[2] / 255 * day + top[2] / 255);
  RBX.U.rbxLamp1.value.setRGB(bottom[0] / 255, bottom[1] / 255, bottom[2] / 255);
  RBX.U.rbxAmbient.value.setRGB(amb[0] / 255, amb[1] / 255, amb[2] / 255);
  // calibrated on a 2015 Baseplate screenshot: faces the sun doesn't reach come out at ~0.59 x their color
  var SKY = 1.18;
  RBX.U.rbxOutdoor.value.setRGB(outdoor[0] / 255 * SKY, outdoor[1] / 255 * SKY, outdoor[2] / 255 * SKY);
  RBX.sunW.copy(sunDir).normalize(); RBX.U.rbxSunW.value.copy(RBX.sunW);
  // light space basis for blob shadows (Lamp0Dir points the way the light travels)
  var D = RBX.U.rbxLD.value.copy(RBX.sunW).negate();
  var R = RBX.U.rbxLR.value.crossVectors(D, new THREE.Vector3(0, 1, 0));
  if (R.lengthSq() < 1e-6) R.set(1, 0, 0); R.normalize();
  RBX.U.rbxLU.value.crossVectors(R, D).normalize();
};

/* ---------- the voxel light grid (4-stud cells), rebuilt when bricks break loose ---------- */
RBX.partBox = function (p) {
  if (p.body && (p.unanchored || p.broken)) {
    var q = p.mesh.position, hs = p.s;
    var h = Math.max(hs[0], hs[2]) / 2, hy = hs[1] / 2;
    return { min: [q.x - h, q.y - hy, q.z - h], max: [q.x + h, q.y + hy, q.z + h], fill: (hs[0] * hs[2]) / (4 * h * h) };
  }
  return { min: [p.min.x, p.min.y, p.min.z], max: [p.max.x, p.max.y, p.max.z], fill: 1 };
};
RBX.buildGrid = function () {
  var C = RBX.CELL, parts = (World.lightParts || []).filter(function (p) {
    if (p.rbx) return p.live && !p.dynamic && !p.weldedTo && (p.transparency || 0) < 0.98;
    return p.mesh && p.mesh.parent && !p.move && !p.spin && (p.transparency || 0) < 0.98 && !(p.body === null && (p.unanchored || p.broken));
  });
  RBX.dirty = false; RBX.lastBuild = World.time;
  if (!parts.length) return;
  var boxes = parts.map(function (p) {
    var b = RBX.partBox(p), f = b.fill * (1 - (p.transparency || 0));
    if (p.shape === 'Wedge') f *= 0.5; else if (p.shape === 'Ball' || p.shape === 'PolyBall') f *= 0.52; else if (p.shape === 'Truss') f *= 0.3;
    else if (p.shape === 'Poly' && p.hs) f *= Math.min(1, 8 * p.hs.x * p.hs.y * p.hs.z / Math.max(1e-3, (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2])));
    b.w = f; return b;
  });
  var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  boxes.forEach(function (b) { for (var a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], b.min[a]); mx[a] = Math.max(mx[a], b.max[a]); } });
  mn = [Math.floor((mn[0] - 8) / C) * C, Math.floor((mn[1] - 4) / C) * C, Math.floor((mn[2] - 8) / C) * C];
  mx = [mx[0] + 8, mx[1] + 12, mx[2] + 8];
  var nx = Math.ceil((mx[0] - mn[0]) / C), ny = Math.ceil((mx[1] - mn[1]) / C), nz = Math.ceil((mx[2] - mn[2]) / C);
  var MAXH = 192, MAXV = 64;
  if (nx > MAXH) { var cx = (mn[0] + mx[0]) / 2; mn[0] = Math.floor((cx - MAXH * C / 2) / C) * C; nx = MAXH; }
  if (nz > MAXH) { var cz = (mn[2] + mx[2]) / 2; mn[2] = Math.floor((cz - MAXH * C / 2) / C) * C; nz = MAXH; }
  if (ny > MAXV) { mn[1] = Math.floor((mx[1] - MAXV * C) / C) * C; ny = MAXV; }
  var N = nx * ny * nz, occ = new Float32Array(N);
  function I(x, y, z) { return (y * nz + z) * nx + x; }
  // occupancy: fraction of each cell covered by parts
  boxes.forEach(function (b) {
    if (b.w <= 0) return;
    var r0 = [], r1 = [];
    for (var a = 0; a < 3; a++) {
      var n = a === 0 ? nx : a === 1 ? ny : nz;
      r0[a] = Math.max(0, Math.floor((b.min[a] - mn[a]) / C)); r1[a] = Math.min(n - 1, Math.floor((b.max[a] - mn[a] - 1e-6) / C));
    }
    for (var y = r0[1]; y <= r1[1]; y++) {
      var oy = Math.min(b.max[1], mn[1] + (y + 1) * C) - Math.max(b.min[1], mn[1] + y * C); if (oy <= 0) continue;
      for (var z = r0[2]; z <= r1[2]; z++) {
        var oz = Math.min(b.max[2], mn[2] + (z + 1) * C) - Math.max(b.min[2], mn[2] + z * C); if (oz <= 0) continue;
        for (var x = r0[0]; x <= r1[0]; x++) {
          var ox = Math.min(b.max[0], mn[0] + (x + 1) * C) - Math.max(b.min[0], mn[0] + x * C); if (ox <= 0) continue;
          occ[I(x, y, z)] += ox * oy * oz / (C * C * C) * b.w;
        }
      }
    }
  });
  for (var i = 0; i < N; i++) if (occ[i] > 1) occ[i] = 1;
  function occAt(fx, fy, fz) {   // trilinear, cell centers at integer coords
    var x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz), tx = fx - x0, ty = fy - y0, tz = fz - z0, s = 0;
    for (var dy = 0; dy < 2; dy++) { var y = y0 + dy; if (y < 0 || y >= ny) continue; var wy = dy ? ty : 1 - ty;
      for (var dz = 0; dz < 2; dz++) { var z = z0 + dz; if (z < 0 || z >= nz) continue; var wz = dz ? tz : 1 - tz;
        for (var dx = 0; dx < 2; dx++) { var x = x0 + dx; if (x < 0 || x >= nx) continue; s += occ[I(x, y, z)] * (dx ? tx : 1 - tx) * wz * wy; } } }
    return s;
  }
  var vis = new Float32Array(N), sky = new Float32Array(N), A = 6;
  function layerAt(arr, y, fx, fz) {   // bilinear in a layer, 1 (lit) outside the grid
    var x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0, s = 0;
    for (var dz = 0; dz < 2; dz++) for (var dx = 0; dx < 2; dx++) {
      var x = x0 + dx, z = z0 + dz, v = (x < 0 || z < 0 || x >= nx || z >= nz) ? 1 : arr[I(x, y, z)];
      s += v * (dx ? tx : 1 - tx) * (dz ? tz : 1 - tz);
    }
    return s;
  }
  var S = RBX.sunW, sy = Math.max(0.1, S.y), sx = S.x / sy, sz = S.z / sy;
  var seg = Math.sqrt(1 + sx * sx + sz * sz), k = Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sz))));
  for (var y = ny - 1; y >= 0; y--) {
    for (var z = 0; z < nz; z++) for (var x = 0; x < nx; x++) {
      var id = I(x, y, z);
      // sun: march one layer up toward the sun, through the occupancy in between
      var o = 0;
      for (var j = 0; j < k; j++) { var t = (j + 0.5) / k; o += occAt(x + sx * t, y + t, z + sz * t); }
      var T = Math.exp(-A * (o / k) * seg);
      vis[id] = (y === ny - 1 ? 1 : layerAt(vis, y + 1, x + sx, z + sz)) * T;
      // sky: light from straight above, spreading a little sideways
      var up;
      if (y === ny - 1) up = 1;
      else up = 0.4 * layerAt(sky, y + 1, x, z) + 0.15 * (layerAt(sky, y + 1, x - 1, z) + layerAt(sky, y + 1, x + 1, z) + layerAt(sky, y + 1, x, z - 1) + layerAt(sky, y + 1, x, z + 1));
      sky[id] = up * Math.exp(-A * 0.5 * (occ[id] + (y < ny - 1 ? occ[I(x, y + 1, z)] : 0)));
    }
  }
  // pack the layers into a 2D atlas texture
  var tilesX = Math.max(1, Math.min(ny, Math.floor(4096 / nx))), tilesY = Math.ceil(ny / tilesX);
  var W = tilesX * nx, H = tilesY * nz, data = new Uint8Array(W * H * 4);
  for (var ly = 0; ly < ny; ly++) {
    var ox0 = (ly % tilesX) * nx, oz0 = Math.floor(ly / tilesX) * nz;
    for (var z2 = 0; z2 < nz; z2++) for (var x2 = 0; x2 < nx; x2++) {
      var src = I(x2, ly, z2), dst = ((oz0 + z2) * W + ox0 + x2) * 4;
      data[dst] = Math.round(vis[src] * 255); data[dst + 1] = Math.round(Math.min(1, sky[src]) * 255); data[dst + 3] = 255;
    }
  }
  var tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  var old = RBX.U.rbxGrid.value;
  RBX.U.rbxGrid.value = tex;
  if (old) old.dispose();
  RBX.U.rbxGridMin.value.set(mn[0], mn[1], mn[2]);
  RBX.U.rbxGridDim.value.set(nx, ny, nz);
  RBX.U.rbxAtlas.value.set(tilesX, tilesY);
  RBX.gridInfo = { nx: nx, ny: ny, nz: nz, min: mn };
};

/* ---------- per frame ---------- */
RBX.frame = function (camera) {
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  RBX.U.rbxSun.value.copy(RBX.sunW).transformDirection(camera.matrixWorldInverse);
  // blob shadows: the 4 characters closest to the camera
  var list = (typeof Humanoids !== 'undefined' ? Humanoids : []).filter(function (h) { return !h.dead && h.root && h.root.visible; });
  list.sort(function (a, b) { return a.pos.distanceToSquared(camera.position) - b.pos.distanceToSquared(camera.position); });
  for (var i = 0; i < 4; i++) {
    var v = RBX.U.rbxBlob.value[i], h = list[i];
    if (h && h.pos.distanceTo(camera.position) < 150) v.set(h.pos.x, h.pos.y + 0.5, h.pos.z, 0.15); else v.set(0, -1e6, 0, 2);
  }
  // loose bricks change the light grid (the engine re-lit dirty voxels over a few frames)
  if (RBX.dirty && World.time - RBX.lastBuild > 0.75) RBX.buildGrid();
  else if (RBX.later && World.time > RBX.later) { RBX.later = 0; RBX.buildGrid(); }
};

/* ================= SSAO: a port of shaders/source/ssao.hlsl =================
   On a PC with the graphics turned up, the engine also draws ambient occlusion: the depth of every pixel goes into
   a buffer (GBUFFER_MAX_DEPTH 500 studs), then at half resolution 8 pairs of samples within 2 studs (10 to 100
   pixels) say how buried each pixel is, two depth-aware blurs smooth it, and the picture is multiplied by it.
   That's the soft darkening where parts meet and under your feet. Off on phones (it was off on mobile too). */
RBX.ao = {
  on: false, ok: null,
  init: function (r) {
    var gl = r.getContext();
    this.ok = r.capabilities.isWebGL2 && !!gl.getExtension('EXT_color_buffer_float');
    if (!this.ok) return;
    var T = THREE, hf = T.HalfFloatType;
    var opts = { type: hf, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    this.depth = new T.WebGLRenderTarget(4, 4, { type: hf, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.a = new T.WebGLRenderTarget(4, 4, opts); this.b = new T.WebGLRenderTarget(4, 4, opts);
    this.depthMat = new T.ShaderMaterial({
      vertexShader: 'varying float vZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(clamp(vZ / 500.0, 0.0, 1.0), 0.0, 0.0, 1.0); }'
    });
    // a 4x4 tile of random rotations (randMap)
    var n = new Uint8Array(4 * 4 * 4);
    for (var i = 0; i < 16; i++) { var a = Math.random() * Math.PI * 2; n[i * 4] = (Math.cos(a) * 0.5 + 0.5) * 255; n[i * 4 + 1] = (Math.sin(a) * 0.5 + 0.5) * 255; n[i * 4 + 3] = 255; }
    this.rand = new T.DataTexture(n, 4, 4, T.RGBAFormat); this.rand.wrapS = this.rand.wrapT = T.RepeatWrapping; this.rand.needsUpdate = true;
    var quadVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.ssao = new T.ShaderMaterial({
      uniforms: { depthBuffer: { value: null }, randMap: { value: this.rand }, mapSize: { value: new T.Vector2() } },
      vertexShader: quadVS, depthTest: false, depthWrite: false,
      fragmentShader: [
        'uniform sampler2D depthBuffer; uniform sampler2D randMap; uniform vec2 mapSize; varying vec2 vUv;',
        '#define NUM_PAIRS 8',
        'vec2 rot(float i) { float a = radians(45.0) + i / 8.0 * 6.2831853; return (i + 1.0) / 10.0 * vec2(cos(a), sin(a)); }',
        'void main() {',
        '  float baseDepth = texture2D(depthBuffer, vUv).r;',
        '  vec2 nz = texture2D(randMap, vUv * mapSize / 4.0).xy * 2.0 - 1.0;',
        '  mat2 R = mat2(nz.y, -nz.x, nz.x, nz.y);',
        '  float sphereRadiusZB = 2.0 / 500.0;',
        '  float radiusTex = clamp(0.5 * sphereRadiusZB / max(baseDepth, 1e-4), 10.0 / mapSize.x, 100.0 / mapSize.y);',
        '  float occ = 1.0, numSamples = 2.0;',
        '  for (int i = 0; i < NUM_PAIRS; i++) {',
        '    vec2 off = R * rot(float(i));',
        '    vec2 d = vec2(texture2D(depthBuffer, vUv + off * radiusTex).r, texture2D(depthBuffer, vUv - off * radiusTex).r) - baseDepth;',
        '    float nl = (float(i) + 1.0) / 10.0;',
        '    float seg = 1.5 * sphereRadiusZB * sqrt(1.0 - nl * nl);',
        '    vec2 nd = d / seg + 0.5;',
        '    float add = clamp(1.0 + min(nd.x, nd.y), 0.0, 1.0);',
        '    occ += (clamp(nd.x, 0.0, 1.0) + clamp(nd.y, 0.0, 1.0)) * add;',
        '    numSamples += 2.0 * add;',
        '  }',
        '  float f = clamp(occ / numSamples * 2.0, 0.0, 1.0);',
        '  if (baseDepth > 1.0 - 1.0 / 256.0) f = 1.0;',
        '  gl_FragColor = vec4(f, f, f, 1.0);',
        '}'].join('\n')
    });
    this.blur = new T.ShaderMaterial({
      uniforms: { map: { value: null }, depthBuffer: { value: null }, step: { value: new T.Vector2() } },
      vertexShader: quadVS, depthTest: false, depthWrite: false,
      fragmentShader: [
        'uniform sampler2D map; uniform sampler2D depthBuffer; uniform vec2 step; varying vec2 vUv;',
        'void main() {',
        '  float zb = 0.4 / 500.0, base = texture2D(depthBuffer, vUv).r;',
        '  float tol = clamp(zb * base * 80.0, 0.1 * zb, 40.0 * zb);',
        '  float sum = texture2D(map, vUv).r, den = 1.0;',
        '  for (int k = 1; k <= 4; k++) {',
        '    float w = 4.0 - float(k);',
        '    for (int s = -1; s <= 1; s += 2) {',
        '      vec2 uv = vUv + step * float(k * s);',
        '      float c = w * (abs(texture2D(depthBuffer, uv).r - base) < tol ? 1.0 : 0.0);',
        '      sum += texture2D(map, uv).r * c; den += c;',
        '    }',
        '  }',
        '  float v = sum / den; gl_FragColor = vec4(v, v, v, 1.0);',
        '}'].join('\n')
    });
    // the picture times the occlusion: dst * src
    this.comp = new T.ShaderMaterial({
      uniforms: { map: { value: null } }, vertexShader: quadVS, depthTest: false, depthWrite: false, transparent: true,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor,
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = vec4(vec3(texture2D(map, vUv).r), 1.0); }'
    });
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.ssao); this.quad.frustumCulled = false;
    this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  },
  apply: function (r, render0, scene, cam) {
    if (window.Touch && Touch.on) return;
    if (this.ok === null) this.init(r);
    if (!this.ok || !this.on) return;
    var size = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(4, size.x >> 1), h = Math.max(4, size.y >> 1);
    if (this.depth.width !== w || this.depth.height !== h) { this.depth.setSize(w, h); this.a.setSize(w, h); this.b.setSize(w, h); }
    // depth of everything solid (not the sky, effects or see-through things)
    var hidden = [];
    scene.traverse(function (o) {
      if (!o.visible) return;
      var m = o.material;
      if (o.isSprite || o.isLine || o === World.sky || (m && !Array.isArray(m) && m.transparent && m.opacity < 0.9) || (m && Array.isArray(m) && m.every(function (x) { return x.transparent && x.opacity < 0.9; }))) { hidden.push(o); o.visible = false; }
    });
    var bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
    scene.overrideMaterial = this.depthMat;
    var cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0xffffff, 1);
    r.setRenderTarget(this.depth); r.clear(); render0(scene, cam);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
    hidden.forEach(function (o) { o.visible = true; });
    // occlusion, blur across, blur down, multiply
    this.quad.material = this.ssao; this.ssao.uniforms.depthBuffer.value = this.depth.texture; this.ssao.uniforms.mapSize.value.set(w, h);
    r.setRenderTarget(this.a); render0(this.qs, this.qc);
    this.quad.material = this.blur; this.blur.uniforms.depthBuffer.value = this.depth.texture;
    this.blur.uniforms.map.value = this.a.texture; this.blur.uniforms.step.value.set(1 / w, 0);
    r.setRenderTarget(this.b); render0(this.qs, this.qc);
    this.blur.uniforms.map.value = this.b.texture; this.blur.uniforms.step.value.set(0, 1 / h);
    r.setRenderTarget(this.a); render0(this.qs, this.qc);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    this.quad.material = this.comp; this.comp.uniforms.map.value = this.a.texture;
    var ac = r.autoClear; r.autoClear = false; render0(this.qs, this.qc); r.autoClear = ac;
  }
};

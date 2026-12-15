/* ================= input ================= */
var Input = {
  keys: {},
  clear: function () { Input.keys = {}; },
  blocked: function () { return UI.menuOpen || UI.chatFocus; }
};
addEventListener('keydown', function (e) {
  // browser shortcuts that make no sense in a game window
  if (e.key === 'F5' || (e.ctrlKey && /^[rpfsgu+=\-0]$/i.test(e.key))) e.preventDefault();
  if (!Game.running) return;
  if (e.key === 'F9') { e.preventDefault(); UI.toggleDev(); return; }
  if (e.key === 'F11') { e.preventDefault(); UI.toggleFull(); return; }
  if (e.key === 'F12') { e.preventDefault(); UI.toggleRecord(); return; }
  if (UI.chatFocus) return;
  if (e.key === 'Escape') { e.preventDefault(); UI.toggleMenu(); return; }
  if (UI.menuOpen) return;
  if (e.key === '/') { e.preventDefault(); UI.focusChat(); return; }
  if (e.key === 'Tab') { e.preventDefault(); UI.plistOpen = !UI.plistOpen; $('plist').classList.toggle('hide', !UI.plistOpen); return; }
  if (e.key === 'Shift' && !e.repeat && SETTINGS.shiftLock) { Cam.setShiftLock(!Cam.shiftLock); return; }
  if (/^[1-9]$/.test(e.key) && Game.player) { var t = Game.player.tools[+e.key - 1]; if (t) Game.player.equip(t); return; }
  if (e.code === 'KeyI') Cam.zoomBy(-5);
  if (e.code === 'KeyO') Cam.zoomBy(5);
  if (e.key === ',') Cam.snapTurn(-1);
  if (e.key === '.') Cam.snapTurn(1);
  if (e.key === 'PageUp') Cam.pitch = clamp(Cam.pitch - Math.PI / 12, -Cam.MAXY, Cam.MAXY);
  if (e.key === 'PageDown') Cam.pitch = clamp(Cam.pitch + Math.PI / 12, -Cam.MAXY, Cam.MAXY);
  Input.keys[e.code] = true;
  if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
});
addEventListener('keyup', function (e) { Input.keys[e.code] = false; });
addEventListener('blur', Input.clear);
addEventListener('wheel', function (e) { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

/* ================= camera: ClassicCamera / RootCamera from characterCameraScript.rbxmx ================= */
var Cam = {
  yaw: 0, pitch: 0.4, zoom: 12.5, rmb: false, mx: innerWidth / 2, my: innerHeight / 2, shiftLock: false,
  MAXY: 80 * Math.PI / 180, SENS_X: Math.PI * 4 / 1920, SENS_Y: Math.PI * 1.9 / 1200,
  fade: 0, popped: null,
  init: function () {
    var c = World.renderer.domElement;
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    c.addEventListener('mousedown', function (e) {
      if (!Game.running || UI.menuOpen) return;
      if (UI.chatFocus) UI.blurChat();
      if (e.button === 2) {
        // MouseBehavior.LockCurrentPosition while panning
        Cam.rmb = true;
        if (!document.pointerLockElement && c.requestPointerLock) { try { var r = c.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } catch (er) {} }
      }
      if (e.button === 0) {
        if ((Cam.firstPerson() || Cam.shiftLock) && !document.pointerLockElement) Cam.lock();
        var p = Game.player;
        if (p && !p.dead && p.equipped) p.equipped.activate(p);
      }
    });
    addEventListener('mouseup', function (e) {
      if (e.button === 2) { Cam.rmb = false; if (document.pointerLockElement && !Cam.firstPerson() && !Cam.shiftLock) document.exitPointerLock(); }
    });
    addEventListener('mousemove', function (e) {
      if (document.pointerLockElement) { if (Cam.rmb || Cam.firstPerson() || Cam.shiftLock) Cam.turn(e.movementX, e.movementY); return; }
      if (Cam.rmb) Cam.turn(e.clientX - Cam.mx, e.clientY - Cam.my);
      Cam.mx = e.clientX; Cam.my = e.clientY;
    });
    c.addEventListener('wheel', function (e) {
      e.preventDefault(); if (UI.menuOpen || e.ctrlKey) return;
      // ZoomCameraBy(clamp(-1, 1, -wheel) * 1.4)
      Cam.zoomBy(e.deltaY > 0 ? 1.4 : -1.4);
    }, { passive: false });
    document.addEventListener('pointerlockchange', function () {
      if (!document.pointerLockElement && Cam.shiftLock && !UI.menuOpen && !UI.chatFocus) Cam.setShiftLock(false);
    });
  },
  lock: function () { var c = World.renderer.domElement; if (c.requestPointerLock) { try { var r = c.requestPointerLock(); if (r && r.catch) r.catch(function () {}); } catch (e) {} } },
  turn: function (dx, dy) { Cam.yaw -= dx * Cam.SENS_X; Cam.pitch = clamp(Cam.pitch + dy * Cam.SENS_Y, -Cam.MAXY, Cam.MAXY); },
  /* rk4Integrator from RootCamera: steps get bigger the further out you are */
  zoomBy: function (v) {
    var pos = Cam.zoom, dir = v < 0 ? -1 : 1, t = 1;
    var acc = function (p) { return dir * Math.max(1, p / 3.3 + 0.5); };
    var p1 = pos, v1 = v, a1 = acc(p1), p2 = p1 + v1 * t / 2, v2 = v1 + a1 * t / 2, a2 = acc(p2), p3 = p1 + v2 * t / 2, v3 = v1 + a2 * t / 2, a3 = acc(p3), p4 = p1 + v3 * t, v4 = v1 + a3 * t;
    Cam.setZoom(pos + (v1 + 2 * v2 + 2 * v3 + v4) * (t / 6));
  },
  setZoom: function (z) {
    Cam.zoom = clamp(z, 0.5, 400);
    if (Cam.firstPerson()) Cam.lock();
    else if (!Cam.shiftLock && !Cam.rmb && document.pointerLockElement) document.exitPointerLock();
    $('mlock').style.display = Cam.shiftLock && !Cam.firstPerson() ? 'block' : 'none';
  },
  firstPerson: function () { return Cam.zoom < 2; },
  snapTurn: function (dir) {
    // rotateVectorByAngleAndRound: turn 3/4 of 45 degrees, then snap to the 45 degree grid
    var step = Math.PI / 4, cur = Cam.yaw, target = Math.round((cur + dir * step * 0.75) / step) * step;
    Cam.yaw = target;
  },
  resetBehind: function (facing) { Cam.yaw = facing + Math.PI; },
  setShiftLock: function (on) {
    Cam.shiftLock = on;
    $('mlock').style.display = on && !Cam.firstPerson() ? 'block' : 'none';
    if (on) Cam.lock();
    else if (document.pointerLockElement && !Cam.firstPerson()) document.exitPointerLock();
  },
  mouseHit: function () {
    if (window.RbxRT && RbxRT.active) return RbxRT.mouseHit().point;
    var ndc = document.pointerLockElement && !Cam.rmb ? new THREE.Vector2(0, 0) : new THREE.Vector2(Cam.mx / innerWidth * 2 - 1, -(Cam.my / innerHeight) * 2 + 1);
    var rc = World._mrc || (World._mrc = new THREE.Raycaster());
    rc.setFromCamera(ndc, World.camera); rc.far = 600;
    var extra = [];
    Humanoids.forEach(function (h) { if (!h.isPlayer && !h.dead) h.pieces.forEach(function (p) { extra.push(p.userData.mesh || p.children[0]); }); });
    var hits = rc.intersectObjects(World.rayMeshes.concat(extra), false);
    return hits[0] ? hits[0].point : rc.ray.origin.clone().addScaledVector(rc.ray.direction, 400);
  },
  update: function (dt) {
    var p = Game.player, cam = World.camera, k = Input.keys;
    if (!Input.blocked()) { if (k.ArrowLeft) Cam.yaw += (120 * Math.PI / 180) * dt; if (k.ArrowRight) Cam.yaw -= (120 * Math.PI / 180) * dt; }
    // HEAD_OFFSET (0, 1.5, 0) from the HumanoidRootPart
    var focus = p.dead && p.debris ? new THREE.Vector3().copy(p.debris[0].body.position) : new THREE.Vector3(p.pos.x, p.pos.y + 2 + (p.stepOff || 0), p.pos.z);
    var dir = new THREE.Vector3(Math.sin(Cam.yaw) * Math.cos(Cam.pitch), Math.sin(Cam.pitch), Math.cos(Cam.yaw) * Math.cos(Cam.pitch));
    var fp = Cam.firstPerson();
    if (Cam.shiftLock && !fp) focus.add(new THREE.Vector3(Math.cos(Cam.yaw), 0, -Math.sin(Cam.yaw)).multiplyScalar(1.75));
    var d = Math.max(Cam.zoom, 0.5);
    if (d > 1) {
      // PopperCam: pull the camera in front of anything between it and your head
      var hit = World.raycast(focus, dir, d);
      if (hit) d = Math.max(0.5, hit.distance - 0.4);
    }
    cam.position.copy(focus).addScaledVector(dir, d);
    cam.lookAt(focus);
    if (!p.dead) {
      if (fp || Cam.shiftLock) { p.targetFacing = Math.atan2(-dir.x, -dir.z); p.shiftLock = true; } else p.shiftLock = false;
      // TransparencyController: (7 - distance) / 5, at most 2.8 per second
      var want = (7 - d) / 5; if (want < 0.5) want = 0; want = clamp(want, 0, 1);
      if (want < 1 && Cam.fade < 0.95) Cam.fade += clamp(want - Cam.fade, -2.8 * dt, 2.8 * dt); else Cam.fade = want;
      p.setLocalTransparency(Math.round(Cam.fade * 100) / 100);
      if (p.equipped) p.equipped.model.visible = true;
    }
    $('mlock').style.display = (Cam.shiftLock && !fp) ? 'block' : 'none';
    var uw = World.waters.some(function (w) { var c = cam.position; return c.x > w.min.x && c.x < w.max.x && c.y < w.max.y && c.y > w.min.y && c.z > w.min.z && c.z < w.max.z; });
    $('underwater').style.display = uw ? 'block' : 'none';
    var s = World.sun, sx = Math.round(p.pos.x / 4) * 4, sz = Math.round(p.pos.z / 4) * 4;
    s.target.position.set(sx, 0, sz); s.position.set(sx, 0, sz).addScaledVector(World.sunDir, 400);
  }
};

/* ================= game rules ================= */
var Game = {
  running: false, stats: {}, player: null, wonAt: {}, fps: 0,
  spawnFor: function (h) {
    var sp = World.spawns;
    if (PLACE.teams && h.team) { var t = sp.filter(function (s) { return s.team === h.team; }); if (t.length) return t[Math.floor(Math.random() * t.length)]; }
    var st = Game.stats[h.name];
    if (st && st.Stage > 1) {
      var cps = World.touchers.filter(function (p) { return p.checkpoint === st.Stage; });
      if (cps.length) return cps[0];
    }
    if (h.home && !h.isPlayer && !h.team) return { p: [h.home.x, h.home.y, h.home.z], s: [1, 1, 1], max: { y: h.home.y }, shape: 'Point' };
    var neutral = sp.filter(function (s) { return !s.team; });
    return (neutral.length ? neutral : sp)[0] || { p: [0, 5, 0], s: [4, 1, 4], max: { y: 5 }, shape: 'Point' };
  },
  onSpawned: function (h) {
    var tools = h.isPlayer ? (PLACE.tools || []) : (h.ai === 'fight' ? ['Sword'] : []);
    if (h.equipped) h.unequip();
    h.tools = tools.map(Tools.make);
    if (!h.isPlayer && h.tools[0]) h.equip(h.tools[0]);
    if (h.isPlayer) { UI.renderHotbar(); Sound.stopAll(); }
  },
  onDied: function (h, killer) {
    var ls = PLACE.leaderstats || [];
    if (h.remote) return;                                    // their own computer counts that one
    if (killer && killer.remote && window.MP) MP.send({ t: 'ko', to: killer.netId });
    if (killer && ls.indexOf('KOs') >= 0) { Game.stat(killer.name, 'KOs', 1); Game.stat(h.name, 'WOs', 1); }
    else if (ls.indexOf('WOs') >= 0) Game.stat(h.name, 'WOs', 1);
    if (h.isPlayer) log(PLAYER_NAME + ' died', 'w');
  },
  stat: function (name, key, add, set) {
    var s = Game.stats[name] || (Game.stats[name] = {});
    s[key] = set != null ? set : (s[key] || 0) + add;
    UI.renderStats();
  },
  onWin: function (h, pad) {
    if (!h.isPlayer || Game.wonAt[pad.name] && World.time - Game.wonAt[pad.name] < 6) return;
    Game.wonAt[pad.name] = World.time;
    Sound.play('victory', { vol: 0.8 });
    if (PLACE.id === 4) {
      UI.message('You beat Mega Fun Obby! :D', 4);
    } else {
      Game.stat(PLAYER_NAME, 'Wins', 1);
      UI.message(PLAYER_NAME + ' made it to the top!', 3);
      setTimeout(function () { if (!h.dead) h.respawn(); }, 2500);
    }
  },
  onCheckpoint: function (h, p) {
    if (!h.isPlayer) return;
    var st = Game.stats[h.name] || {};
    if ((st.Stage || 1) < p.checkpoint) { Game.stat(h.name, 'Stage', 0, p.checkpoint); Sound.play('electronicpingshort', { vol: 0.6 }); }
  },
  leave: function () {
    Game.running = false; Sound.stopAll();
    if (UI.rec) UI.rec.stop();
    if (NATIVE) { window.cbQuit(); return; }
    $('left').style.display = 'flex';
    LoadingScreen.remove();
    setTimeout(function () { try { window.close(); } catch (e) {} }, 400);
  }
};

function playerControl(p, dt) {
  p.move.set(0, 0, 0);
  if (p.dead || Input.blocked()) return;
  var k = Input.keys;
  var f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  var r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
  if (Touch.on) { f += Touch.f; r += Touch.r; if (Touch.jump) p.jumpReq = true; }
  var fw = new THREE.Vector3(-Math.sin(Cam.yaw), 0, -Math.cos(Cam.yaw)), rt = new THREE.Vector3(Math.cos(Cam.yaw), 0, -Math.sin(Cam.yaw));
  p.move.addScaledVector(fw, f).addScaledVector(rt, r);
  if (p.move.lengthSq() > 0) p.move.normalize();
  if (k.Space) p.jumpReq = true;      // holding space keeps jumping (MasterControl sets Humanoid.Jump every frame)
}

function separate() {
  for (var i = 0; i < Humanoids.length; i++) for (var j = i + 1; j < Humanoids.length; j++) {
    var a = Humanoids[i], b = Humanoids[j]; if (a.dead || b.dead) continue;
    var dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d < 2 && d > 0.001 && Math.abs(a.pos.y - b.pos.y) < 5) { var push = (2 - d) / 2; dx /= d; dz /= d; a.pos.x -= dx * push; a.pos.z -= dz * push; b.pos.x += dx * push; b.pos.z += dz * push; }
  }
}

var _last = 0, _plT = 0;
function frame(now) {
  if (!Game.running) return;
  requestAnimationFrame(frame);
  var raw = (now - _last) / 1000 || 0.016, dt = Math.min(0.05, raw); _last = now;
  Game.fps = Game.fps * 0.95 + (1 / Math.max(raw, 0.001)) * 0.05;
  playerControl(Game.player, dt);
  Humanoids.forEach(function (h) { h.update(dt); });
  separate();
  if (RbxRT.active) RbxRT.preStep(dt);
  World.update(dt);
  if (RbxRT.active) RbxRT.update(dt);
  Rockets.update(dt); Pellets.update(dt);
  MP.tick(dt);
  Cam.update(dt);
  // the camera's matrices are normally refreshed inside render(); do it now so names and chat bubbles
  // are placed with this frame's camera, not last frame's (that made them slide off your head when turning fast)
  World.camera.updateMatrixWorld();
  Humanoids.forEach(function (h) { h.updateOverlay(dt, World.camera); });
  _plT -= dt; if (_plT <= 0) { _plT = 1; UI.renderPlayerList(); }
  World.renderer.render(World.scene, World.camera);
}

/* ================= startup ================= */
function makeHumanoids(built) {
  var me = new Humanoid({ name: PLAYER_NAME, isPlayer: true, team: PLACE.myTeam || null, colors: BODY_COLORS || undefined, body: BODY_TYPE, face: MY_FACE });
  Game.player = me;
  built.bots.forEach(function (b, i) {
    // the "TeamColors HACK" from humanoidAnimate.rbxm: team torso, black limbs, yellow head
    var colors = b.team ? { head: 'Bright yellow', torso: b.team, larm: 'Black', rarm: 'Black', lleg: 'Black', rleg: 'Black' } :
      { head: 'Bright yellow', torso: ['Bright red', 'Bright green', 'Bright violet', 'Bright orange'][i % 4], larm: 'Bright yellow', rarm: 'Bright yellow', lleg: ['Bright blue', 'Dark stone grey', 'Black'][i % 3], rleg: ['Bright blue', 'Dark stone grey', 'Black'][i % 3] };
    new Humanoid({ name: b.name, team: b.team, ai: b.ai, chat: b.chat, p: b.p, colors: colors });
  });
  Humanoids.forEach(function (h) { var s = Game.stats[h.name] = {}; (PLACE.leaderstats || []).forEach(function (k) { s[k] = k === 'Stage' ? 1 : 0; }); });
}

function loadEverything(onProgress) {
  World.initRenderer(THUMB_MODE);
  return Promise.all([RbxFont.load(), BodyMesh.load(), PLACE.rbx ? loadPlaceFile(PLACE.id) : null]).then(function () {
    return World.build(PLACE, onProgress);
  }).then(function (built) { FX.init(); return built; });
}

/* imported places (.rbxl from your files) are in client/places/rbx<id>.js */
function loadPlaceFile(id) {
  if (window.RBXPLACE && RBXPLACE.id === id) return Promise.resolve();
  return new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = 'places/rbx' + id + '.js';
    s.onload = function () { res(); }; s.onerror = function () { rej(new Error('Could not load places/rbx' + id + '.js')); };
    document.head.appendChild(s);
  });
}
function start() {
  document.title = 'Cartblox';
  if (THUMB_MODE) return thumbnail();
  log('Cartblox client starting. Place ' + PLACE.id + ' "' + PLACE.name + '"' + (NATIVE ? ' (CartbloxPlayer.exe)' : ''), 'i');
  (window.Pack ? Pack.ready : Promise.resolve()).then(function () {
    if (window.Pack && Pack.has) NO_CONTENT = false;
    return bootAssets();
  }).then(function () {
    return RbxFont.load();
  }).then(function () {
    $('boot').classList.add('hide');
    LoadingScreen.show(); Y2020.loading();
    var shownAt = performance.now();
    return loadEverything(function (s) { LoadingScreen.counts(s.inst, s.bricks, s.conn); }).then(function (built) {
      makeHumanoids(built);
      World.applyQuality();
      UI.init(); Y2020.ui(); Cam.init(); Touch.init();
      Humanoids.forEach(function (h) { h.respawn(); });
      UI.renderStats();
      World.renderer.render(World.scene, World.camera);
      var wait = Math.max(0, 5200 - (performance.now() - shownAt));
      setTimeout(function () {
        LoadingScreen.remove();
        Game.running = true; _last = performance.now(); requestAnimationFrame(frame);
        Game.player.respawn();
        if (PLACE.hint) UI.hint(PLACE.hint, 8);
        MP.start(); MP.presence();
        if (PLACE.rbx) RbxRT.start();
        log('Game loaded', 'i');
      }, wait);
    });
  }).catch(function (e) { log('Startup failed: ' + (e && e.message), 'e'); LoadingScreen.error('Something went wrong while loading this place. Press F9 for details.'); console.error(e); });
}

function thumbnail() {
  $('boot').classList.add('hide');
  window.UI = window.UI || {}; UI.health = function () {}; UI.renderHotbar = function () {};
  loadEverything(null).then(function (built) {
    makeHumanoids(built);
    Humanoids.forEach(function (h) { h.respawn(); h.ff = 0; h.ffx.update(0, false); h.root.position.set(h.pos.x, h.pos.y + 0.5, h.pos.z); });
    var p = Game.player, tc = PLACE.thumbCam;
    p.facing = Math.atan2(tc.pos[0] - p.pos.x, tc.pos[2] - p.pos.z) * 0.6; p.root.rotation.y = p.facing;
    $('tags').innerHTML = '';
    World.camera.position.set(tc.pos[0], tc.pos[1], tc.pos[2]);
    World.camera.lookAt(tc.look[0], tc.look[1], tc.look[2]);
    World.sun.target.position.set(0, 0, 0); World.sun.position.copy(World.sunDir).multiplyScalar(400);
    World.applyQuality();
    World.sky.position.copy(World.camera.position);
    World.sunSprite.position.copy(World.camera.position).addScaledVector(World.sunDir, 900);
    World.phys.step(1 / 60);
    var n = 0;
    (function again() {
      World.renderer.render(World.scene, World.camera);
      if (++n < 20) return setTimeout(again, 50);
      window.__thumb = World.renderer.domElement.toDataURL('image/jpeg', 0.86);
    })();
  });
}

start();

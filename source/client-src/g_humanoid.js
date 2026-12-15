/* ================= Humanoid (R6, 2015 rules) ================= */
var HX = 1, HY = 2.5, HZ = 1;                 // collision half-extents; box center is 0.5 below the HumanoidRootPart
var GRAVITY = 196.2, WALKSPEED = 16, JUMPPOWER = 50, RESPAWN = 5, FALLEN_Y = -500;
var SKIN = 0.002, EPS = 0.0005, STEP_UP = 1.25;     // a 1.2 stud brick is walked up; the rise is eased (stepOff), not snapped
var CLIMB_SPEED = WALKSPEED * 0.7;
var TURN_RATE = 10, TURN_MAX = 12;            // how fast the Humanoid turns to face where it walks (rad/s cap)
var Humanoids = [];

/* ---------- body meshes: content/fonts/*.mesh, or plain boxes if they're missing ---------- */
var BodyMesh = {
  geo: {},
  load: function () {
    var names = ['head', 'torso', 'leftarm', 'rightarm', 'leftleg', 'rightleg'];
    return Promise.all(names.map(function (n) {
      return Assets.bytes('fonts/' + n + '.mesh').then(function (b) {
        var m = readMesh(b), g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(m.v, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(m.n, 3));
        g.setIndex(new THREE.BufferAttribute(m.i, 1));
        BodyMesh.geo[n] = g;
      }).catch(function () {
        BodyMesh.geo[n] = n === 'head' ? new THREE.CylinderGeometry(0.6, 0.6, 1.2, 24) : n === 'torso' ? new THREE.BoxGeometry(2, 2, 1) : new THREE.BoxGeometry(1, 2, 1);
      });
    }));
  },
  face: function () {
    if (BodyMesh.geo.face) return BodyMesh.geo.face;
    var g = BodyMesh.geo.head.clone(), p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z > -0.05) { uv[i * 2] = x / 1.2 + 0.5; uv[i * 2 + 1] = y / 1.2 + 0.5; } else { uv[i * 2] = -1; uv[i * 2 + 1] = -1; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return (BodyMesh.geo.face = g);
  }
};

/* ---------- R6 joints and the keyframe Animator ----------
   Joint offsets are the R6 Motor6D C0/C1 (Roblox space, character facing -Z). A limb's CFrame relative to the
   Torso is C0 * Transform * C1:Inverse(); this model faces +Z, so every matrix is mirrored through diag(-1,1,-1). */
var R6J = (function () {
  function cf(c) {
    var m = new THREE.Matrix4();
    m.set(c[3], c[4], c[5], c[0], c[6], c[7], c[8], c[1], c[9], c[10], c[11], c[2], 0, 0, 0, 1);
    return m;
  }
  var J = {
    T: { c0: [0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0], c1: [0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0] },
    H: { c0: [0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0], c1: [0, -0.5, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0] },
    RA: { c0: [1, 0.5, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0], c1: [-0.5, 0.5, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0] },
    LA: { c0: [-1, 0.5, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0], c1: [0.5, 0.5, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0] },
    RL: { c0: [1, -1, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0], c1: [0.5, 1, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0] },
    LL: { c0: [-1, -1, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0], c1: [-0.5, 1, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0] }
  };
  for (var k in J) { J[k].C0 = cf(J[k].c0); J[k].C1i = cf(J[k].c1).invert(); }
  J.F = new THREE.Matrix4().makeScale(-1, 1, -1);
  J.list = ['T', 'H', 'RA', 'LA', 'RL', 'LL'];
  return J;
})();
var PRIO = { Core: 0, Idle: 1, Movement: 2, Action: 3 };
var R6A = {};
(function () {
  for (var name in R6_ANIM_SRC) {
    var src = R6_ANIM_SRC[name], kfs = [];
    src.d.split('\n').forEach(function (line) {
      var parts = line.trim().split(/\s+/), head = parts[0].split('@'), kf = { t: parseFloat(head[0]), name: head[1] || '', p: {} };
      for (var i = 1; i < parts.length; i++) {
        var jv = parts[i].split(':'), v = jv[1].split(',').map(Number);
        kf.p[jv[0]] = { q: new THREE.Quaternion(v[0], v[1], v[2], v[3]).normalize(), p: new THREE.Vector3(v[4] || 0, v[5] || 0, v[6] || 0) };
      }
      kfs.push(kf);
    });
    var joints = {};
    kfs.forEach(function (k) { for (var j in k.p) joints[j] = true; });
    R6A[name] = { name: name, loop: src.loop, kfs: kfs, len: kfs[kfs.length - 1].t, joints: joints,
      ends: kfs.filter(function (k) { return k.name === 'End'; }).map(function (k) { return k.t; }) };
  }
})();
/* the Animate script's animation sets (idle rolls 9:1 between the two idles) */
var ANIM_SETS = {
  idle: [['idle1', 9], ['idle2', 1]], walk: [['walk', 10]], jump: [['jump', 10]], fall: [['fall', 10]], climb: [['climb', 10]],
  sit: [['sit', 10]], toolnone: [['toolnone', 10]], toolslash: [['toolslash', 10]], toollunge: [['toollunge', 10]]
};
var _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
function AnimTrack(anim, prio) { this.anim = anim; this.prio = prio; this.time = 0; this.speed = 1; this.weight = 0; this.target = 1; this.fade = 0; this.dead = false; this.onEnd = null; }
AnimTrack.prototype.play = function (fade) { this.target = 1; this.fade = fade; if (!fade) this.weight = 1; };
AnimTrack.prototype.stop = function (fade) { this.target = 0; this.fade = fade || 0; if (!fade) { this.weight = 0; this.dead = true; } };
AnimTrack.prototype.step = function (dt) {
  if (this.weight !== this.target) {
    var r = this.fade > 0 ? dt / this.fade : 1;
    this.weight = this.target > this.weight ? Math.min(this.target, this.weight + r) : Math.max(this.target, this.weight - r);
  }
  if (this.target === 0 && this.weight <= 0) { this.dead = true; return; }
  var a = this.anim, t0 = this.time, t1 = t0 + dt * this.speed;
  if (this.onEnd) for (var i = 0; i < a.ends.length; i++) if (t0 < a.ends[i] && t1 >= a.ends[i]) { this.onEnd(); break; }
  if (a.loop) this.time = a.len > 0 ? t1 % a.len : 0;
  else if (t1 >= a.len) { this.time = a.len; if (this.target !== 0) { this.target = 0; this.fade = 0; this.weight = 0; this.dead = true; } }
  else this.time = t1;
};
/* pose of one joint at the track's time: straight blend between the keyframes that hold that joint */
AnimTrack.prototype.sample = function (j, outQ, outP) {
  var kfs = this.anim.kfs, t = this.time, a = null, b = null;
  for (var i = 0; i < kfs.length; i++) {
    var k = kfs[i]; if (!k.p[j]) continue;
    if (k.t <= t) a = k; else { b = k; break; }
  }
  if (!a) a = b;
  if (!b || a === b) { outQ.copy(a.p[j].q); outP.copy(a.p[j].p); return; }
  var u = (t - a.t) / (b.t - a.t);
  outQ.copy(a.p[j].q).slerp(b.p[j].q, u); outP.copy(a.p[j].p).lerp(b.p[j].p, u);
};

/* the 2015 Animate LocalScript (default R6 character), ported line for line where it matters */
function Animator(h) { this.h = h; this.reset(); }
Animator.prototype.reset = function () {
  this.tracks = []; this.pose = 'Standing'; this.currentAnim = ''; this.currentAnimInstance = null; this.currentAnimTrack = null; this.currentAnimSpeed = 1;
  this.toolAnim = 'None'; this.toolAnimTime = 0; this.toolAnimName = ''; this.toolAnimTrack = null; this.toolAnimInstance = null;
  this.jumpAnimTime = 0; this.lastTick = 0; this.clock = 0; this.acc = 0;
};
Animator.prototype.roll = function (set) {
  var list = ANIM_SETS[set], total = 0; list.forEach(function (e) { total += e[1]; });
  var r = Math.floor(Math.random() * total) + 1, i = 0;
  while (r > list[i][1]) { r -= list[i][1]; i++; }
  return R6A[list[i][0]];
};
Animator.prototype.playAnimation = function (animName, transitionTime) {
  var anim = this.roll(animName), self = this;
  if (anim !== this.currentAnimInstance) {
    if (this.currentAnimTrack) this.currentAnimTrack.stop(transitionTime);
    this.currentAnimSpeed = 1;
    var tr = this.currentAnimTrack = new AnimTrack(anim, PRIO.Core);
    tr.play(transitionTime); this.tracks.push(tr);
    this.currentAnim = animName; this.currentAnimInstance = anim;
    tr.onEnd = function () {   // keyFrameReachedFunc("End")
      if (tr !== self.currentAnimTrack) return;
      var speed = self.currentAnimSpeed;
      self.playAnimation(self.currentAnim, 0); self.setAnimationSpeed(speed);
    };
  }
};
Animator.prototype.setAnimationSpeed = function (speed) {
  if (speed !== this.currentAnimSpeed) { this.currentAnimSpeed = speed; if (this.currentAnimTrack) this.currentAnimTrack.speed = speed; }
};
Animator.prototype.playToolAnimation = function (animName, transitionTime, priority) {
  var anim = this.roll(animName), self = this;
  if (this.toolAnimInstance !== anim) {
    if (this.toolAnimTrack) { this.toolAnimTrack.stop(0); transitionTime = 0; }
    var tr = this.toolAnimTrack = new AnimTrack(anim, priority);
    tr.play(transitionTime); this.tracks.push(tr);
    this.toolAnimName = animName; this.toolAnimInstance = anim;
    tr.onEnd = function () { if (tr === self.toolAnimTrack) self.playToolAnimation(self.toolAnimName, 0, priority); };
  }
};
Animator.prototype.stopToolAnimations = function () {
  if (this.toolAnimTrack) this.toolAnimTrack.stop(0);
  this.toolAnimTrack = null; this.toolAnimInstance = null; this.toolAnimName = '';
};
/* Humanoid events */
Animator.prototype.onRunning = function (speed) {
  if (speed > 0.01) {
    this.playAnimation('walk', 0.1);
    if (this.currentAnimInstance === R6A.walk) this.setAnimationSpeed(speed / 14.5);
    this.pose = 'Running';
  } else { this.playAnimation('idle', 0.1); this.pose = 'Standing'; }
};
Animator.prototype.onJumping = function () { this.playAnimation('jump', 0.1); this.jumpAnimTime = 0.3; this.pose = 'Jumping'; };
Animator.prototype.onClimbing = function (speed) { this.playAnimation('climb', 0.1); this.setAnimationSpeed(speed / 12); this.pose = 'Climbing'; };
Animator.prototype.onFreeFall = function () { if (this.jumpAnimTime <= 0) this.playAnimation('fall', 0.3); this.pose = 'FreeFall'; };
Animator.prototype.onSwimming = function (speed) { this.pose = speed > 0 ? 'Running' : 'Standing'; };
/* move(time), run every wait(0.1) */
Animator.prototype.move = function (time) {
  var deltaTime = time - this.lastTick; this.lastTick = time;
  if (this.jumpAnimTime > 0) this.jumpAnimTime -= deltaTime;
  if (this.pose === 'FreeFall' && this.jumpAnimTime <= 0) this.playAnimation('fall', 0.3);
  else if (this.pose === 'Running') this.playAnimation('walk', 0.1);
  var h = this.h;
  if (h.equipped) {
    if (h.toolAnimReq) { this.toolAnim = h.toolAnimReq; h.toolAnimReq = null; this.toolAnimTime = time + 0.3; }
    if (time > this.toolAnimTime) { this.toolAnimTime = 0; this.toolAnim = 'None'; }
    if (this.toolAnim === 'None') this.playToolAnimation('toolnone', 0.1, PRIO.Idle);
    else if (this.toolAnim === 'Slash') this.playToolAnimation('toolslash', 0, PRIO.Action);
    else if (this.toolAnim === 'Lunge') this.playToolAnimation('toollunge', 0, PRIO.Action);
  } else { this.stopToolAnimations(); this.toolAnim = 'None'; this.toolAnimTime = 0; h.toolAnimReq = null; }
};
/* step tracks, blend them per joint by priority and weight, and pose the limbs */
Animator.prototype.update = function (dt) {
  this.clock += dt; this.acc += dt;
  if (this.acc >= 0.1) { this.acc = 0; this.move(this.clock); }
  for (var i = 0; i < this.tracks.length; i++) this.tracks[i].step(dt);
  this.tracks = this.tracks.filter(function (t) { return !t.dead; });
  var h = this.h, tracks = this.tracks, mats = h._jm || (h._jm = {});
  for (var n = 0; n < R6J.list.length; n++) {
    var j = R6J.list[n], remaining = 1, ax = 0, ay = 0, az = 0, aw = 0, px = 0, py = 0, pz = 0;
    for (var pr = 3; pr >= 0 && remaining > 1e-4; pr--) {
      var W = 0;
      for (i = 0; i < tracks.length; i++) if (tracks[i].prio === pr && tracks[i].anim.joints[j]) W += tracks[i].weight;
      if (W <= 0) continue;
      var share = Math.min(W, 1) * remaining;
      for (i = 0; i < tracks.length; i++) {
        var tr = tracks[i]; if (tr.prio !== pr || !tr.anim.joints[j] || tr.weight <= 0) continue;
        var w = share * tr.weight / W;
        tr.sample(j, _q, _v);
        if (ax * _q.x + ay * _q.y + az * _q.z + aw * _q.w < 0) w = -w;
        ax += _q.x * w; ay += _q.y * w; az += _q.z * w; aw += _q.w * w;
        w = Math.abs(w); px += _v.x * w; py += _v.y * w; pz += _v.z * w;
      }
      remaining -= share;
    }
    aw += remaining;                             // the rest pose fills whatever weight is left
    _q2.set(ax, ay, az, aw).normalize();
    var m = mats[j] || (mats[j] = new THREE.Matrix4());
    m.compose(_v.set(px, py, pz), _q2, ONE3);
    m.premultiply(R6J[j].C0).multiply(R6J[j].C1i);   // C0 * Transform * C1^-1
    m.premultiply(R6J.F).multiply(R6J.F);            // into this model's (+Z facing) space
  }
  var torsoM = mats.T;
  h.torso.matrix.copy(torsoM); h.torso.matrix.decompose(h.torso.position, h.torso.quaternion, h.torso.scale);
  var map = { H: h.head, RA: h.rarm, LA: h.larm, RL: h.rleg, LL: h.lleg };
  for (var k in map) {
    var o = map[k], mm = _mtmp.multiplyMatrices(torsoM, mats[k]);
    mm.decompose(o.position, o.quaternion, o.scale);
  }
};
var ONE3 = new THREE.Vector3(1, 1, 1), _mtmp = new THREE.Matrix4();


/* ---------- ForceField: the effect your Studio draws (GfxRender ParticleEmitter, "forcefield") ----------
   glow sprites from textures/particles/forcefield_glow_main.dds around the character, each one living
   2 seconds, faded in and out by forcefield_glow_alpha.dds and tinted by forcefield_glow_color.dds,
   added on top of the scene (particle.hlsl psAdd). A new one every half second, each slowly turning. */
var FFTex = { glow: null, alpha: null, vortex: null, vortexA: null, dot: null };
FFTex.load = function () {
  var P = 'textures/particles/forcefield_';
  // the vortex sparkles: a soft dot, coloured over their life by forcefield_vortex_color.dds (blue, with orange,
  // purple, pink and white bands) and faded by its alpha
  FFTex.dot = makeTex(canvasTex(32, 32, function (g) { var gr = g.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }));
  Assets.bytes(P + 'vortex_color.dds').then(function (b) {
    var v = readDDS(b), y = v.h >> 1, col = [], al = [];
    for (var x = 0; x < v.w; x++) { var i = (y * v.w + x) * 4; col.push([v.data[i] / 255, v.data[i + 1] / 255, v.data[i + 2] / 255]); al.push(v.data[i + 3] / 255); }
    FFTex.vortex = col; FFTex.vortexA = al;
  }).catch(function () { FFTex.vortex = [[0.2, 0.4, 1], [0.6, 0.3, 1], [1, 1, 1]]; FFTex.vortexA = [1, 1, 0.6, 0]; });
  return Promise.all([Assets.bytes(P + 'glow_main.dds'), Assets.bytes(P + 'glow_alpha.dds'), Assets.bytes(P + 'glow_color.dds')]).then(function (b) {
    var m = readDDS(b[0]), a = readDDS(b[1]), c = readDDS(b[2]);
    // psAdd: (texture + colour strip) * texture alpha. The strip is pure blue its whole life, so it's baked in here,
    // with the alpha (stored very faint, 0..16) brought up to 0..1; drawn at 60% so the blue doesn't clip
    var img = new ImageData(m.w, m.h), o = img.data, src = m.data;
    for (var i = 0; i < m.w * m.h; i++) {
      var an = Math.min(1, src[i * 4 + 3] / 16) * 0.6;
      o[i * 4] = src[i * 4] * an; o[i * 4 + 1] = src[i * 4 + 1] * an; o[i * 4 + 2] = Math.min(255, (src[i * 4 + 2] + 255) * an); o[i * 4 + 3] = 255;
    }
    var cv = document.createElement('canvas'); cv.width = m.w; cv.height = m.h; cv.getContext('2d').putImageData(img, 0, 0);
    FFTex.glow = new THREE.CanvasTexture(cv);
    var row = function (d, ch) { var r = [], y = d.h >> 1; for (var x = 0; x < d.w; x++) r.push(d.data[(y * d.w + x) * 4 + ch] / 255); return r; };
    FFTex.alpha = row(a, 0);
  }).catch(function () {
    log('forcefield textures not found, drawing a plain one', 'w');
    FFTex.glow = makeTex(canvasTex(128, 128, function (g) {
      g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
      var gr = g.createRadialGradient(64, 64, 4, 64, 64, 60); gr.addColorStop(0, 'rgb(0,0,0)'); gr.addColorStop(0.85, 'rgb(20,62,130)'); gr.addColorStop(1, 'rgb(0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }));
    FFTex.alpha = [0, 1, 1, 1, 1, 1, 1, 0];
  });
};
function rampAt(r, t) { var x = clamp(t, 0, 1) * (r.length - 1), i = Math.floor(x), f = x - i; return r[i] + ((r[Math.min(i + 1, r.length - 1)]) - r[i]) * f; }
function ForceFieldFX() { this.g = null; this.parts = []; this.acc = 0; this.vx = []; this.vacc = 0; this.vg = null; }
ForceFieldFX.prototype.LIFE = 2; ForceFieldFX.prototype.RATE = 2; ForceFieldFX.prototype.SIZE = 7.5; ForceFieldFX.prototype.GAIN = 0.75;
ForceFieldFX.prototype.update = function (dt, on, x, y, z) {
  if (!this.g) {
    if (!on || !FFTex.glow) return;
    this.g = new THREE.Group(); World.scene.add(this.g);
    this.vg = new THREE.Group(); World.scene.add(this.vg);
  }
  this.g.visible = on || this.parts.length > 0;
  this.vortex(dt, on, x, y, z);
  if (!on && !this.parts.length) return;
  if (x !== undefined) {
    // the bubble is round: its glow is drawn in front of the character (so you look tinted inside it, like the
    // real one), not as a flat picture through the middle of you
    var cam = World.camera.position, d = Math.hypot(cam.x - x, cam.y - y, cam.z - z) || 1, k = Math.min(2.2, d * 0.5);
    this.g.position.set(x + (cam.x - x) / d * k, y + (cam.y - y) / d * k, z + (cam.z - z) / d * k);
    this.g.scale.setScalar((d - k) / d);
  }
  if (on) {
    this.acc += dt * this.RATE;
    if (!this.parts.length) this.acc = Math.max(this.acc, 1.5);        // show up straight away, not half a second later
    while (this.acc >= 1) {
      this.acc -= 1;
      var mat = new THREE.SpriteMaterial({ map: FFTex.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      mat.rotation = Math.random() * Math.PI * 2;
      var sp = new THREE.Sprite(mat); sp.renderOrder = 5;
      this.g.add(sp);
      this.parts.push({ s: sp, t: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (0.07 + Math.random() * 1.6) });
    }
  } else this.acc = 0;
  for (var i = this.parts.length - 1; i >= 0; i--) {
    var p = this.parts[i];
    p.t += dt / this.LIFE;
    if (p.t >= 1 || (!on && dt === 0)) { this.g.remove(p.s); p.s.material.dispose(); this.parts.splice(i, 1); continue; }
    var a = rampAt(FFTex.alpha, p.t), m = p.s.material;
    m.rotation += p.spin * dt;
    // psAdd: (texture + colour strip) * alpha, added to the screen
    m.color.setScalar(a * this.GAIN);
    p.s.scale.setScalar(this.SIZE * (0.94 + p.t * 0.12));
  }
};
/* the swirl: sparkles that circle the character's feet and spiral up, changing colour as they go */
ForceFieldFX.prototype.vortex = function (dt, on, x, y, z) {
  if (!FFTex.dot || !this.vg) return;
  if (on) {
    this.vacc += dt * 34;
    while (this.vacc >= 1) {
      this.vacc -= 1;
      var m = new THREE.SpriteMaterial({ map: FFTex.dot, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      var sp = new THREE.Sprite(m); sp.renderOrder = 6; this.vg.add(sp);
      this.vx.push({ s: sp, t: 0, life: 1.1 + Math.random() * 0.9, a: Math.random() * Math.PI * 2, w: (2.6 + Math.random() * 2.2), r: 2.4 + Math.random() * 0.8, up: 1.2 + Math.random() * 3.2, sz: 0.35 + Math.random() * 0.45 });
    }
  }
  for (var i = this.vx.length - 1; i >= 0; i--) {
    var p = this.vx[i];
    p.t += dt / p.life;
    if (p.t >= 1 || (!on && dt === 0)) { this.vg.remove(p.s); p.s.material.dispose(); this.vx.splice(i, 1); continue; }
    p.a += p.w * dt;
    var r = p.r * (1 - p.t * 0.35), h = -2.6 + p.t * p.up;
    p.s.position.set(x + Math.cos(p.a) * r, y + h, z + Math.sin(p.a) * r);
    var c = FFTex.vortex ? FFTex.vortex[Math.min(FFTex.vortex.length - 1, Math.floor(p.t * FFTex.vortex.length))] : [0.3, 0.5, 1];
    var al = FFTex.vortexA ? rampAt(FFTex.vortexA, p.t) : 1 - p.t;
    p.s.material.color.setRGB(c[0] * al, c[1] * al, c[2] * al);
    p.s.scale.setScalar(p.sz);
  }
};

function Humanoid(o) {
  this.name = o.name; this.isPlayer = !!o.isPlayer; this.remote = !!o.remote; this.netId = o.netId || null; this.team = o.team || null; this.ai = o.ai || null;
  this.chatLines = o.chat || null; this.home = o.p ? new THREE.Vector3(o.p[0], o.p[1], o.p[2]) : null;
  this.body = o.body || 'classic'; this.faceUrl = o.face || null;
  this.colors = o.colors || { head: 'Bright yellow', torso: 'Bright blue', larm: 'Bright yellow', rarm: 'Bright yellow', lleg: 'Br. yellowish green', rleg: 'Br. yellowish green' };
  this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.move = new THREE.Vector3(); this.prev = new THREE.Vector3();
  this.stepOff = 0; this.climbN = null; this.wasClimbing = false;
  this.facing = Math.PI; this.targetFacing = Math.PI;
  this.health = 100; this.maxHealth = 100; this.dead = false; this.ground = null; this.state = 'idle'; this.pose = 'Standing';
  this.ff = 0; this.tools = []; this.equipped = null;
  this.hstate = 'Running'; this.runSpeed = 0; this.climbSpeed = 0;
  this.lastDamager = null; this.lastDamageT = 0; this.airT = 0; this.blocked = false; this.jumpReq = false;
  this.aiT = Math.random() * 3; this.chatT = 8 + Math.random() * 20; this.bubbles = []; this.localTransparency = 0;
  this.build();
  this.anim = new Animator(this);
  Humanoids.push(this);
}
Humanoid.prototype.build = function () {
  var self = this;
  this.mats = [];
  var mat = function (n) { var m = RBX.mat(new THREE.MeshPhongMaterial({ color: bc(n) }), { blob: false }); self.mats.push(m); return m; };
  var root = this.root = new THREE.Group();
  var cast = function (m) { return m; };
  var shape = function (part) { return BodyShapes.geo(self.body, part) || BodyMesh.geo[part]; };
  this.torso = cast(new THREE.Mesh(shape('torso'), mat(this.colors.torso))); root.add(this.torso);
  this.head = new THREE.Group(); this.head.position.y = 1.5; root.add(this.head);
  this.head.add(cast(new THREE.Mesh(BodyMesh.geo.head, mat(this.colors.head))));
  var fm = RBX.mat(new THREE.MeshPhongMaterial({ map: World.T.face, transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }), { spec: 0, blob: false });
  this.mats.push(fm);
  this.head.add(new THREE.Mesh(BodyMesh.face(), fm));
  // an uploaded face (Catalog): drawn like face.png
  if (this.faceUrl) {
    var img = new Image();
    img.onload = function () { var t = new THREE.Texture(img); t.needsUpdate = true; fm.map = t; fm.needsUpdate = true; };
    img.src = this.faceUrl;
  }
  // each limb group sits at the part's center; the Animator sets its CFrame every frame
  var limb = function (geo, c, x, y) {
    var g = new THREE.Group(); g.position.set(x, y, 0);
    var m = cast(new THREE.Mesh(shape(geo), mat(c))); g.add(m); root.add(g); g.userData.mesh = m; return g;
  };
  // the model faces +Z, so the character's right side is -X
  this.larm = limb('leftarm', this.colors.larm, 1.5, 0);
  this.rarm = limb('rightarm', this.colors.rarm, -1.5, 0);
  this.lleg = limb('leftleg', this.colors.lleg, 0.5, -2);
  this.rleg = limb('rightleg', this.colors.rleg, -0.5, -2);
  this.pieces = [this.torso, this.head, this.larm, this.rarm, this.lleg, this.rleg];
  this.home0 = this.pieces.map(function (p) { return p.position.clone(); });
  this.ffx = new ForceFieldFX();
  World.scene.add(root);
  if (!this.isPlayer) {
    var t = this.tag = document.createElement('div'); t.className = 'tag';
    t.innerHTML = '<div class="nm"></div><div class="hb"><i></i></div>';
    rbxText(t.firstChild, this.name, { font: 'SourceSansBold', size: 18, color: '#fff', stroke: [0, 0, 0, 0.6] });
    $('tags').appendChild(t);
  }
};
/* LocalTransparencyModifier for first person (TransparencyController) */
Humanoid.prototype.setLocalTransparency = function (t) {
  if (Math.abs(t - this.localTransparency) < 0.005) return;
  this.localTransparency = t;
  this.mats.forEach(function (m) { m.transparent = t > 0 || m === this.mats[this.mats.length - 1]; m.opacity = 1 - t; m.depthWrite = t < 0.5 && m.map == null; }, this);
  this.root.visible = t < 0.999;
};

/* ---------- collision against the world ----------
   Each axis moves on its own. Which side of a part we end up on is decided by where we came from
   (the position before this frame), never by the sign of the velocity - that's what used to pop
   you on top of a block when you bumped your head under it. */
function overlapBox(pos, s) {
  return pos.x + HX > s.min.x + EPS && pos.x - HX < s.max.x - EPS && pos.y + HY > s.min.y + EPS && pos.y - HY < s.max.y - EPS && pos.z + HZ > s.min.z + EPS && pos.z - HZ < s.max.z - EPS;
}
function wedgeSurface(p, x, z) {
  var t;
  if (p.rise === '+z') t = (z - p.min.z) / (p.max.z - p.min.z);
  else if (p.rise === '-z') t = (p.max.z - z) / (p.max.z - p.min.z);
  else if (p.rise === '+x') t = (x - p.min.x) / (p.max.x - p.min.x);
  else t = (p.max.x - x) / (p.max.x - p.min.x);
  return p.min.y + clamp(t, 0, 1) * (p.max.y - p.min.y);
}
Humanoid.prototype.collide = function (axis, d) {
  var pos = this.pos, before = pos[axis];
  pos[axis] += d;
  var list = this.near || World.solids;
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (s.nb || !overlapBox(pos, s)) continue;
    if (axis === 'y') {
      var pb = before - HY, pt = before + HY;
      if (pb >= s.max.y - 0.05) { pos.y = s.max.y + HY + SKIN; if (this.vel.y < 0) this.vel.y = 0; this.ground = s; }
      else if (pt <= s.min.y + 0.05) { pos.y = s.min.y - HY - SKIN; if (this.vel.y > 0) this.vel.y = 0; }
      else {
        // already inside (spawned in, or a part moved into us): leave by the shortest way
        var up = s.max.y - (pos.y - HY), down = (pos.y + HY) - s.min.y;
        if (up <= down && up < 1.5) { pos.y = s.max.y + HY + SKIN; if (this.vel.y < 0) this.vel.y = 0; this.ground = s; }
        else if (down < up && down < 1.5) { pos.y = s.min.y - HY - SKIN; if (this.vel.y > 0) this.vel.y = 0; }
      }
    } else {
      var h = axis === 'x' ? HX : HZ;
      var wasOutside = d > 0 ? before + h <= s.min[axis] + 0.05 : before - h >= s.max[axis] - 0.05;
      if (!wasOutside) continue;          // we were already overlapping on this axis: the y pass sorts it out
      // only tiny ledges (a plate's edge, a seam) are walked over; a real brick stops you and you have to jump, like 2015
      var feet = pos.y - HY, rise = s.max.y - feet;
      if ((this.wasGrounded || this.wasClimbing) && rise > 0 && rise <= STEP_UP && (s.shape !== 'Truss' || this.wasClimbing)) {
        var old = pos.y; pos.y = s.max.y + HY + SKIN;
        var clear = true;
        for (var j = 0; j < list.length; j++) if (!list[j].nb && overlapBox(pos, list[j])) { clear = false; break; }
        if (clear) { this.ground = s; this.stepped = true; this.stepOff -= pos.y - old; continue; }
        pos.y = old;
      }
      pos[axis] = d > 0 ? s.min[axis] - h - SKIN : s.max[axis] + h + SKIN;
      this.blocked = true;
      // the face we're pressed against: for climbing trusses and part ladders
      this.wallHit = { s: s, axis: axis, sign: d > 0 ? 1 : -1 };
      if (s.shape === 'Truss') this.trussHit = this.wallHit;
    }
  }
};
/* loose bricks: you can stand on them and bump your head on them, but you push them sideways */
Humanoid.prototype.collideDynamic = function (dyn, prevY) {
  var pos = this.pos;
  for (var k = 0; k < dyn.length; k++) {
    var b = dyn[k];
    if (!(pos.x + HX * 0.6 > b.min.x && pos.x - HX * 0.6 < b.max.x && pos.z + HZ * 0.6 > b.min.z && pos.z - HZ * 0.6 < b.max.z)) continue;
    if (!(pos.y + HY > b.min.y && pos.y - HY < b.max.y)) continue;
    if (prevY - HY >= b.max.y - 0.3) { pos.y = b.max.y + HY + SKIN; if (this.vel.y < 0) this.vel.y = 0; this.ground = b.part; }
    else if (prevY + HY <= b.min.y + 0.3) { pos.y = b.min.y - HY - SKIN; if (this.vel.y > 0) this.vel.y = 0; }
  }
};
Humanoid.prototype.wedges = function () {
  var pos = this.pos, prev = this.prev, list = this.near || World.solids;
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (p.shape !== 'Wedge') continue;
    if (!(pos.x + HX * 0.5 > p.min.x && pos.x - HX * 0.5 < p.max.x && pos.z + HZ * 0.5 > p.min.z && pos.z - HZ * 0.5 < p.max.z)) continue;
    if (pos.y + HY <= p.min.y + EPS || pos.y - HY >= p.max.y) continue;
    var surf = wedgeSurface(p, pos.x, pos.z), feet = pos.y - HY;
    if (feet >= surf) continue;
    var prevSurf = wedgeSurface(p, prev.x, prev.z), prevFeet = prev.y - HY;
    if (prevFeet >= prevSurf - 0.1 || (this.wasGrounded && surf - feet <= 1.6 && prev.y + HY > p.min.y + 0.05)) {
      pos.y = surf + HY + SKIN; if (this.vel.y < 0) this.vel.y = 0; this.ground = p;          // on the slope
    } else if (prev.y + HY <= p.min.y + 0.05) {
      pos.y = p.min.y - HY - SKIN; if (this.vel.y > 0) this.vel.y = 0;                      // head under the wedge
    } else { pos.x = prev.x; pos.z = prev.z; this.blocked = true; }                           // the tall side
  }
};


/* ---------- climbing ----------
   Trusses always. Anything else counts as a ladder when the column of space in front of you is made of
   rungs: something to hold, a gap, and something above the gap (the 2015 Humanoid's ladder check), so
   you can climb ladders built out of bricks like in old games, but not a plain wall. */
Humanoid.prototype.isLadder = function (w, holding) {
  var pos = this.pos, a = w.axis, o = a === 'x' ? 'z' : 'x';
  var face = w.sign > 0 ? w.s.min[a] : w.s.max[a], probe = new THREE.Vector3();
  probe[a] = face + w.sign * 0.25; probe[o] = pos[o];
  var feet = pos.y - HY, seen = 0, gapAfterHit = false;
  for (var k = 0; k < 13; k++) {
    probe.y = feet + 0.2 + k * 0.45;
    var hit = false;
    var near = this.near || World.solids;
    for (var i = 0; i < near.length && !hit; i++) {
      var s = near[i];
      if (s.nb) continue;
      hit = probe.x > s.min.x && probe.x < s.max.x && probe.y > s.min.y && probe.y < s.max.y && probe.z > s.min.z && probe.z < s.max.z;
    }
    if (hit) { if (gapAfterHit) return true; seen++; }
    else if (seen) gapAfterHit = true;
  }
  return !!(holding && seen);      // already climbing: hang on to the top rung until you're over it
};

/* still holding on? something climbable right against the face we were climbing */
Humanoid.prototype.onClimbable = function (c) {
  var p = this.pos.clone(); p[c.axis] += c.sign * 0.08;
  var near = this.near || World.solids;
  for (var i = 0; i < near.length; i++) { var s = near[i]; if (!s.nb && overlapBox(p, s)) return true; }
  return false;
};

/* ---------- touch events: kill bricks, win pads, checkpoints, water ---------- */
Humanoid.prototype.touches = function () {
  var pos = this.pos, m = 0.15;
  this.inWater = null;
  for (var i = 0; i < World.touchers.length; i++) {
    var p = World.touchers[i], hit;
    if (p.spin) {
      var dx = pos.x - p.mesh.position.x, dz = pos.z - p.mesh.position.z, a = -p.angle;
      var lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      hit = Math.abs(lx) < p.s[0] / 2 + HX && Math.abs(lz) < p.s[2] / 2 + HZ && pos.y - HY < p.max.y && pos.y + HY > p.min.y;
    } else {
      hit = pos.x + HX + m > p.min.x && pos.x - HX - m < p.max.x && pos.y + HY + m > p.min.y && pos.y - HY - m < p.max.y && pos.z + HZ + m > p.min.z && pos.z - HZ - m < p.max.z;
    }
    if (!hit) continue;
    if (p.water) { if (pos.y < p.max.y - 0.6) this.inWater = p; continue; }
    if (p.kill) { this.kill(); return; }
    if (p.win) Game.onWin(this, p);
    if (p.checkpoint) Game.onCheckpoint(this, p);
  }
};

/* ---------- per-frame update ---------- */
/* Humanoid state machine -> the events the Animate script listens to (Running, Jumping, FreeFalling, Climbing, Swimming) */
Humanoid.prototype.animState = function (dt, hs, hspeed, moving, vy) {
  var A = this.anim;
  if (hs === 'Jumping') A.onJumping();
  else if (hs !== this.hstate) {
    if (hs === 'Freefall') A.onFreeFall();
    else if (hs === 'Running') { A.onRunning(hspeed); this.runSpeed = hspeed; }
    else if (hs === 'Climbing') { A.onClimbing(vy); this.climbSpeed = vy; }
    else if (hs === 'Swimming') A.onSwimming(hspeed);
  } else if (hs === 'Running' && ((hspeed > 0.01) !== (this.runSpeed > 0.01) || Math.abs(hspeed - this.runSpeed) > 1.5)) { A.onRunning(hspeed); this.runSpeed = hspeed; }
  else if (hs === 'Climbing' && Math.abs(vy - this.climbSpeed) > 0.5) { A.onClimbing(vy); this.climbSpeed = vy; }
  else if (hs === 'Swimming') A.onSwimming(moving ? hspeed : 0);
  this.hstate = hs;
  this.state = hs === 'Climbing' ? 'climb' : hs === 'Swimming' ? 'swim' : hs === 'Jumping' ? 'jump' : hs === 'Freefall' ? 'fall' : hspeed > 0.5 ? 'walk' : 'idle';
  A.update(dt);
};
Humanoid.prototype.update = function (dt) {
  if (this.remote) { this.updateRemote(dt); return; }
  if (this.dead) { this.updateDebris(dt); return; }
  if (this.ai) AI.think(this, dt);
  if (this.ff > 0) this.ff -= dt;
  this.ffx.update(dt, this.ff > 0 && this.localTransparency < 0.5, this.pos.x, this.pos.y + 0.5 + this.stepOff, this.pos.z);
  // health regen: 1% of MaxHealth per second (Health script)
  if (this.health < this.maxHealth) this.setHealth(Math.min(this.maxHealth, this.health + this.maxHealth * 0.01 * dt));

  var moving = this.move.lengthSq() > 0.01;
  this.wasGrounded = !!this.ground;
  this.prev.copy(this.pos);
  if (this.ground && this.ground.move) { this.pos.x += this.ground.delta[0]; this.pos.y += this.ground.delta[1]; this.pos.z += this.ground.delta[2]; this.prev.copy(this.pos); }
  var spd = this.walkSpeed != null ? this.walkSpeed : WALKSPEED;
  this.vel.x = moving ? this.move.x * spd : 0; this.vel.z = moving ? this.move.z * spd : 0;
  if (this.push) { this.vel.x += this.push.x; this.vel.z += this.push.z; this.push.multiplyScalar(Math.pow(0.02, dt)); if (this.push.lengthSq() < 0.5) this.push = null; }
  this.wasClimbing = this.climbing;
  this.climbing = false;
  var w = this.trussHit || (this.wallHit && this.isLadder(this.wallHit, this.wasClimbing) ? this.wallHit : null), climbV = 0;
  if (w && moving) {
    var into = w.axis === 'x' ? this.move.x * w.sign : this.move.z * w.sign;
    if (into > 0.3 && this.pos.y - HY < w.s.max.y + 0.5) {
      this.climbing = true; climbV = CLIMB_SPEED;
      // you stay where you grabbed it: only the push into the face is kept (it's blocked), no sliding to the middle
      this.vel.x = w.axis === 'x' ? w.sign * into * spd : 0; this.vel.z = w.axis === 'z' ? w.sign * into * spd : 0;
      this.climbN = w;
    }
  }
  if (!this.climbing && this.wasClimbing && this.climbN && !this.wasGrounded && this.onClimbable(this.climbN)) {
    // let go of the keys and you hang on (the Humanoid stays Climbing at speed 0); walk away from it to climb down
    var c = this.climbN, away = moving ? -(c.axis === 'x' ? this.move.x * c.sign : this.move.z * c.sign) : 0;
    this.climbing = true; climbV = away > 0.3 ? -CLIMB_SPEED : away < -0.3 ? CLIMB_SPEED : 0;
    this.vel.x = 0; this.vel.z = 0;
    if (away < -0.3) this.vel[c.axis] = c.sign * spd * 0.5;      // pushing on it again: keep pressed against it
  }
  var jumped = false;
  if (this.climbing) {
    this.vel.y = climbV;
    if (this.jumpReq) {
      // jumping off a ladder pushes you back away from it
      this.vel.y = JUMPPOWER * 0.6; this.climbing = false; jumped = true;
      var back = new THREE.Vector3(); back[this.climbN.axis] = -this.climbN.sign * 22; this.push = back;
    }
  } else if (this.inWater) {
    this.vel.y -= GRAVITY * 0.08 * dt; this.vel.y *= Math.pow(0.2, dt);
    if (this.jumpReq) this.vel.y = 14;
  } else {
    if (this.jumpReq && this.wasGrounded && !this.platformStand) { this.vel.y = this.jumpPower != null ? this.jumpPower : JUMPPOWER; this.ground = null; jumped = true; this.sound('action_jump', 0.6); }
    this.vel.y -= (GRAVITY - (this.antiGrav || 0)) * dt;
  }
  this.jumpReq = false;
  if (this.vel.y < -400) this.vel.y = -400;

  var dyn = [];
  for (var i = 0; i < World.dynamics.length; i++) {
    var dp = World.dynamics[i];
    if (dp.body && dp.mesh.position.distanceToSquared(this.pos) < 120) { var bx = World.dynBox(dp); if (bx) dyn.push(bx); }
  }
  this.ground = null; this.blocked = false; this.trussHit = null; this.wallHit = null; this.stepped = false;
  // only the parts near us (the world is in 16-stud cells; imported places have thousands of parts)
  var reach = 4 + Math.abs(this.vel.x * dt) + Math.abs(this.vel.y * dt) + Math.abs(this.vel.z * dt);
  this.near = World.query(this.pos.x - reach, this.pos.y - reach - 3, this.pos.z - reach, this.pos.x + reach, this.pos.y + reach + 3, this.pos.z + reach, []);
  // big frames are split so a fast fall can't skip through a thin part
  var steps = Math.max(1, Math.ceil(Math.abs(this.vel.y * dt) / 0.9));
  for (var st = 0; st < steps; st++) {
    var py = this.pos.y;
    this.collide('x', this.vel.x * dt / steps); this.collide('z', this.vel.z * dt / steps);
    if (!this.stepped) this.collide('y', this.vel.y * dt / steps);
    this.collideDynamic(dyn, py);
  }
  this.wedges();
  this.polys();
  if (this.ground) this.airT = 0; else this.airT += dt;

  if (this.ground && !this.wasGrounded && this.fallSpeed < -60) this.sound('action_jump_land', 0.5);
  this.fallSpeed = this.vel.y;
  if (this.pos.y < FALLEN_Y) { this.kill(); return; }
  this.touches();
  if (this.dead) return;

  // facing: the Humanoid turns toward where it's walking; shift lock / first person snaps to the camera
  // it only turns while you're holding a direction, and not instantly: a quick tap turns you a little
  if (this.shiftLock) this.facing = this.targetFacing;
  else if ((moving && !this.climbing) || (this.ai && !moving)) {     // (Guests also turn to look at you)
    if (moving) this.targetFacing = Math.atan2(this.move.x, this.move.z);
    var df = Math.atan2(Math.sin(this.targetFacing - this.facing), Math.cos(this.targetFacing - this.facing));
    var stepF = df * Math.min(1, dt * TURN_RATE), cap = TURN_MAX * dt;
    this.facing += clamp(stepF, -cap, cap);
  }

  var hspeed = Math.hypot(this.pos.x - this.prev.x, this.pos.z - this.prev.z) / Math.max(dt, 1e-4);
  var hs = this.climbing ? 'Climbing' : this.inWater ? 'Swimming' : jumped ? 'Jumping' : !this.ground ? 'Freefall' : 'Running';
  this.animState(dt, hs, hspeed, moving, this.vel.y);
  // stepping up a brick moves the body up at once (so it can't sink in), but what you see eases up over ~0.15s
  this.stepOff *= Math.exp(-dt * 20); if (Math.abs(this.stepOff) < 0.01) this.stepOff = 0;
  this.root.position.set(this.pos.x, this.pos.y + 0.5 + this.stepOff, this.pos.z);
  this.root.rotation.set(0, this.facing, 0);
  if (this.equipped && this.equipped.update) this.equipped.update(this, dt);
  if (this.pusher) { var pb = this.pusher; pb.velocity.set((this.pos.x - pb.position.x) / dt, (this.pos.y + 0.5 - pb.position.y) / dt, (this.pos.z - pb.position.z) / dt); }

  // sounds (humanoidSoundNew.rbxm)
  if (this.isPlayer) {
    Sound.loop('run', 'action_footsteps_plastic', this.state === 'walk', 0.45, 1.0);
    Sound.loop('climb', 'action_footsteps_plastic', this.state === 'climb', 0.45, 1.2);
    Sound.loop('swim', 'action_swim', this.state === 'swim' && moving, 0.4);
    Sound.loop('fall', 'action_falling', this.state === 'fall' && this.airT > 1.0, clamp((this.airT - 1) * 0.5, 0, 0.6));
    if (this.inWater && !this.wasInWater) Sound.play('Kerplunk', { vol: 0.5 });
  }
  this.wasInWater = !!this.inWater;
};
Humanoid.prototype.sound = function (name, vol) {
  var d = this.isPlayer ? 0 : this.pos.distanceTo(World.camera.position);
  if (d < 120) Sound.play(name, { vol: (vol || 0.7) * (1 - d / 120) });
};

Humanoid.prototype.setHealth = function (h) {
  this.health = h;
  if (this.isPlayer) UI.health(h / this.maxHealth);
  else if (this.tag) {
    var hb = this.tag.querySelector('.hb'); hb.style.display = h < this.maxHealth - 0.5 ? 'block' : 'none';
    hb.firstChild.style.width = (h / this.maxHealth * 100) + '%';
  }
};
Humanoid.prototype.takeDamage = function (amt, from) {
  if (this.remote) { if (window.MP) MP.hit(this, amt); return; }
  if (this.dead || this.ff > 0) return;
  if (from) { this.lastDamager = from; this.lastDamageT = World.time; }
  this.setHealth(Math.max(0, this.health - amt));
  if (this.health <= 0) this.die();
};
Humanoid.prototype.kill = function () { if (this.dead) return; this.setHealth(0); this.die(); };

Humanoid.prototype.die = function () {
  if (this.dead) return;
  this.dead = true;
  this.sound('uuhhh', 0.9);
  if (this.isPlayer) { Sound.stopAll(); }
  var killer = this.lastDamager && World.time - this.lastDamageT < 10 ? this.lastDamager : null;
  Game.onDied(this, killer !== this ? killer : null);
  if (this.equipped) this.unequip();
  if (this.pusher) { World.phys.removeBody(this.pusher); this.pusher = null; }
  this.setLocalTransparency(0); this.root.visible = true;
  // BreakJoints(): every limb becomes a loose brick
  this.root.updateMatrixWorld(true);
  var halfs = [[1, 1, 0.5], [0.6, 0.6, 0.6], [0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, 0.5]];
  this.debris = [];
  var self = this;
  this.pieces.forEach(function (p, i) {
    var wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    var src = p.userData.mesh || p;
    src.getWorldPosition(wp); p.getWorldQuaternion(wq);
    self.root.remove(p); World.scene.add(p); p.visible = true;
    var h = halfs[i];
    var body = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(h[0], h[1], h[2])), collisionFilterGroup: G_DEBRIS, collisionFilterMask: G_STATIC | G_DYN | G_DEBRIS, linearDamping: 0.1, angularDamping: 0.2 });
    body.position.set(wp.x, wp.y, wp.z); body.quaternion.set(wq.x, wq.y, wq.z, wq.w);
    body.velocity.set(self.vel.x * 0.6 + (Math.random() - .5) * 8, Math.max(self.vel.y * 0.4, 0) + Math.random() * 8, self.vel.z * 0.6 + (Math.random() - .5) * 8);
    body.angularVelocity.set((Math.random() - .5) * 6, (Math.random() - .5) * 6, (Math.random() - .5) * 6);
    World.phys.addBody(body);
    self.debris.push({ piece: p, body: body, off: p.userData.mesh ? p.userData.mesh.position.clone() : null });
  });
  this.ffx.update(0, false);
  if (this.tag) this.tag.style.display = 'none';
  if (!this.remote) setTimeout(function () { if (!self.gone) self.respawn(); }, RESPAWN * 1000);
};
Humanoid.prototype.updateDebris = function (dt) {
  (this.debris || []).forEach(function (d) {
    var b = d.body;
    if (d.off) {
      d.piece.quaternion.copy(b.quaternion);
      var off = d.off.clone().applyQuaternion(d.piece.quaternion);
      d.piece.position.set(b.position.x - off.x, b.position.y - off.y, b.position.z - off.z);
    } else { d.piece.position.copy(b.position); d.piece.quaternion.copy(b.quaternion); }
  });
};
Humanoid.prototype.respawn = function (at) {
  var self = this;
  (this.debris || []).forEach(function (d) { World.phys.removeBody(d.body); World.scene.remove(d.piece); self.root.add(d.piece); });
  this.debris = null;
  this.pieces.forEach(function (p, i) { p.position.copy(self.home0[i]); p.rotation.set(0, 0, 0); p.visible = true; });
  this.anim.reset(); this.anim.playAnimation('idle', 0.1); this.hstate = 'Running'; this.runSpeed = 0;
  if (this.pusher) { World.phys.removeBody(this.pusher); this.pusher = null; }
  var sp = at || Game.spawnFor(this);
  var x = sp.p[0] + (Math.random() - .5) * Math.max(0, sp.s[0] - 4), z = sp.p[2] + (Math.random() - .5) * Math.max(0, sp.s[2] - 4);
  this.pos.set(x, sp.max.y + HY + SKIN, z); this.prev.copy(this.pos);
  this.vel.set(0, 0, 0); this.ground = sp.shape === 'Point' ? null : sp; this.airT = 0;
  this.dead = false; this.ff = sp.shape === 'Spawn' ? (sp.duration == null ? 10 : sp.duration) : 0;
  this.setHealth(this.maxHealth); this.lastDamager = null;
  this.facing = this.targetFacing = PLACE.faceYaw == null ? Math.PI : PLACE.faceYaw;
  if (this.isPlayer && window.Cam) Cam.resetBehind(this.facing);
  this.root.position.set(this.pos.x, this.pos.y + 0.5, this.pos.z);
  if (this.tag) this.tag.style.display = '';
  var pb = this.pusher = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Box(new CANNON.Vec3(1, 2.0, 0.75)), collisionFilterGroup: G_PUSH, collisionFilterMask: G_DYN });
  pb.position.set(this.pos.x, this.pos.y + 0.5, this.pos.z); World.phys.addBody(pb);
  Game.onSpawned(this);
};

/* ---------- tools ---------- */
Humanoid.prototype.equip = function (tool) {
  if (this.dead) return;
  if (this.equipped === tool) { this.unequip(); return; }
  if (this.equipped) this.unequip();
  this.equipped = tool; tool.holder = this;
  this.rarm.add(tool.model); tool.model.position.set(0, -1, 0);     // RightGrip C0 = (0, -1, 0): the hand
  this.anim.acc = 1;
  if (tool.onEquip) tool.onEquip(this);
  if (this.isPlayer) UI.renderHotbar();
};
Humanoid.prototype.unequip = function () {
  var t = this.equipped; if (!t) return;
  this.rarm.remove(t.model); this.equipped = null; this.anim.acc = 1;
  if (this.isPlayer) UI.renderHotbar();
};

/* ---------- chat bubbles, laid out like the BubbleChat script: white ui/dialog_white bubbles (5px corners) with the
   ui/dialog_tail tail, SourceSans 24 in the default TextLabel colour, 34px per line, 15px padding each side,
   400px max width, the newest bubble has the tail,
   older ones lose it and their text goes half transparent, 14px between bubbles, 250px tall stack.
   The stack hangs 1.5 studs above the head (and 2 studs toward the camera), and turns into "..." past 65 studs. ---------- */
var BUBBLE = { FONT: 24, LINE: 34, PAD: 30, MAXW: 400, TAIL: 14, STACK: 250, NEAR: 65, FAR: 100, LIFE: 15, FADE: 1.5 };
Humanoid.prototype.say = function (text) {
  if (text.length > 128) text = text.slice(0, 124) + '...';
  var b = document.createElement('div'); b.className = 'bub';
  var tx = document.createElement('div'); tx.className = 'bt'; b.appendChild(tx);
  rbxText(tx, text, { font: 'SourceSans', size: BUBBLE.FONT, color: 'rgb(27,42,53)', wrap: BUBBLE.MAXW - BUBBLE.PAD, align: 'center' });
  var c = tx.firstChild, lines = c && c.getAttribute ? +(c.getAttribute('data-lines') || 1) : 1;
  var w = c && c.width ? c.width : RbxFont.ready ? 0 : text.length * 10;
  b.style.width = Math.min(BUBBLE.MAXW, w + BUBBLE.PAD) + 'px'; b.style.height = lines * BUBBLE.LINE + 'px';
  var tail = document.createElement('i'); tail.className = 'tail'; b.appendChild(tail);
  $('tags').appendChild(b);
  this.bubbles.unshift({ el: b, t: 0, h: lines * BUBBLE.LINE });
  while (this.bubbles.length > 8) { var o = this.bubbles.pop(); o.el.remove(); }
  if (!this.dots) {
    // far away: a small bubble with "..." (ELIPSES)
    var d = this.dots = document.createElement('div'); d.className = 'dots';
    d.innerHTML = '<i class="dd"></i><i class="tail"></i>';
    d.style.display = 'none'; $('tags').appendChild(d);
  }
};
Humanoid.prototype.updateOverlay = function (dt, cam) {
  var py = this.pos.y + (this.stepOff || 0);
  var head = new THREE.Vector3(this.pos.x, py + 4.2, this.pos.z);
  var dist = head.distanceTo(cam.position);
  var p = head.clone().project(cam), vis = p.z < 1 && !this.dead;
  var sx = (p.x + 1) / 2 * innerWidth, sy = (1 - p.y) / 2 * innerHeight;
  if (this.tag) {
    this.tag.style.display = vis && dist < 100 ? '' : 'none';
    this.tag.style.left = sx + 'px'; this.tag.style.top = sy + 'px';
  }
  // BillboardGui on the Head: StudsOffset (0, 1.5, 2), frame moved up by half its height
  var anchor = new THREE.Vector3(this.pos.x, py + 3.5, this.pos.z);
  anchor.addScaledVector(cam.position.clone().sub(anchor).normalize(), 2);
  var ap = anchor.clone().project(cam), ax = (ap.x + 1) / 2 * innerWidth, ay = (1 - ap.y) / 2 * innerHeight, avis = ap.z < 1 && !this.dead;
  var near = dist <= BUBBLE.NEAR, hideMine = this.isPlayer && this.localTransparency > 0.5, keep = [], y = ay - BUBBLE.TAIL;
  for (var i = 0; i < this.bubbles.length; i++) {
    var b = this.bubbles[i]; b.t += dt;
    if (b.t > BUBBLE.LIFE) { b.el.remove(); continue; }
    var top = y - b.h, show = avis && near && !hideMine && ay - top <= BUBBLE.STACK;
    b.el.style.display = show ? '' : 'none';
    b.el.style.left = ax + 'px'; b.el.style.top = y + 'px';
    b.el.style.opacity = b.t > BUBBLE.LIFE - BUBBLE.FADE ? (BUBBLE.LIFE - b.t) / BUBBLE.FADE : 1;
    b.el.classList.toggle('old', keep.length > 0);
    y = top - BUBBLE.TAIL;
    keep.push(b);
  }
  this.bubbles = keep;
  // past 65 studs: the little "..." bubble instead of the text (until 100 studs)
  if (this.dots) {
    var showD = avis && !near && dist < BUBBLE.FAR && keep.length > 0;
    this.dots.style.display = showD ? '' : 'none';
    if (showD) { this.dots.style.left = ax + 'px'; this.dots.style.top = ay + 'px'; }
  }
};

/* ================= simple bots ("Guests") ================= */
var AI = {
  trash: ['lol', 'noob', 'get rekt', 'gg', 'rofl', 'come here', 'red team wins', 'oof', 'lag', 'r u a guest too', 'xD', 'pwned'],
  think: function (h, dt) {
    h.move.set(0, 0, 0);
    h.chatT -= dt;
    if (h.chatT <= 0) {
      h.chatT = 18 + Math.random() * 30;
      var lines = h.chatLines || (h.ai === 'fight' ? AI.trash : null);
      if (lines) { var line = lines[Math.floor(Math.random() * lines.length)]; h.say(line); UI.chat(h.name, line, h.team); }
    }
    if (h.ai === 'idle') {
      h.aiT -= dt;
      if (h.aiT <= 0) {
        h.aiT = 3 + Math.random() * 6;
        h.wander = Math.random() < 0.35 ? new THREE.Vector3(h.home.x + (Math.random() - .5) * 10, 0, h.home.z + (Math.random() - .5) * 10) : null;
        if (!h.wander) { var pl = Game.player; if (pl && !pl.dead && pl.pos.distanceTo(h.pos) < 30) h.targetFacing = Math.atan2(pl.pos.x - h.pos.x, pl.pos.z - h.pos.z); else h.targetFacing = Math.random() * Math.PI * 2; }
      }
      if (h.wander) {
        var dx = h.wander.x - h.pos.x, dz = h.wander.z - h.pos.z, d = Math.hypot(dx, dz);
        if (d > 1.5) h.move.set(dx / d, 0, dz / d); else h.wander = null;
        if (h.blocked) h.jumpReq = true;
      }
      return;
    }
    h.aiT -= dt;
    if (h.aiT <= 0) {
      h.aiT = 0.5;
      var best = null, bd = 260;
      Humanoids.forEach(function (o) { if (o !== h && !o.dead && o.team !== h.team && o.ff <= 0) { var d2 = o.pos.distanceTo(h.pos); if (d2 < bd) { bd = d2; best = o; } } });
      h.target = best;
      if (!best && (!h.wander || Math.random() < 0.2)) h.wander = new THREE.Vector3((Math.random() - .5) * 60, 0, (Math.random() - .5) * 60);
    }
    var tgt = h.target && !h.target.dead ? h.target.pos : h.wander;
    if (!tgt) return;
    var tx = tgt.x - h.pos.x, tz = tgt.z - h.pos.z, td = Math.hypot(tx, tz);
    if (td > 3.2) h.move.set(tx / td, 0, tz / td);
    if (h.blocked || (h.target && h.target.pos.y > h.pos.y + 3 && td < 10)) h.jumpReq = true;
    if (h.target && td < 6) {
      h.targetFacing = Math.atan2(tx, tz);
      if (h.equipped && (h.cool || 0) <= 0) { h.cool = 0.7 + Math.random() * 0.6; h.equipped.activate(h, Math.random() < 0.25); }
    }
    h.cool = (h.cool || 0) - dt;
  }
};

/* ================= classic gear ================= */
function box(w, h, d, color, opt) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshPhongMaterial(Object.assign({ color: color, specular: 0x333333, shininess: 40 }, opt || {})));
  m.castShadow = true; return m;
}
var Tools = {
  make: function (name) { var t = Tools[name.replace(/ /g, '')](); t.key = name; return t; },

  /* LinkedSword: slash 10, double-click lunge 30 */
  Sword: function () {
    var g = new THREE.Group();
    var handle = box(0.32, 0.32, 1.2, 0x6b4a2b); handle.position.z = 0.2; g.add(handle);
    var guard = box(1.3, 0.22, 0.3, 0x8a8a8a); guard.position.z = 0.85; g.add(guard);
    var blade = box(0.3, 0.1, 3.4, 0xd8d8d8, { specular: 0xffffff, shininess: 90 }); blade.position.z = 2.65; g.add(blade);
    var tip = box(0.18, 0.1, 0.4, 0xd8d8d8); tip.position.z = 4.5; g.add(tip);
    return {
      name: 'Sword', model: g, last: 0,
      onEquip: function (h) { h.sound('unsheath', 0.6); },
      activate: function (h, lunge) {
        var now = World.time;
        // a quick double click lunges (LinkedSword); otherwise slash
        lunge = lunge === true || (lunge === undefined && now - this.last < 0.25 && now - this.lungeAt > 1);
        this.last = now;
        if (!lunge && this.kind) return;
        if (lunge) {
          this.lungeAt = now; this.swingAt = now; this.kind = 'lunge'; this.hit = [];
          h.toolAnimReq = 'Lunge';
          if (h.isPlayer && window.MP) MP.send({ t: 'ta', a: h.toolAnimReq });
          g.rotation.x = Math.PI / 2;                 // GripForward flips so the blade points ahead
          h.sound('swordlunge', 0.7);
          var f = new THREE.Vector3(Math.sin(h.facing), 0, Math.cos(h.facing));
          h.push = f.multiplyScalar(26); if (h.ground) h.vel.y = 22;
        } else {
          this.swingAt = now; this.kind = 'slash'; this.hit = [];
          h.toolAnimReq = 'Slash';
          if (h.isPlayer && window.MP) MP.send({ t: 'ta', a: h.toolAnimReq });
          h.sound('swordslash', 0.7);
        }
      },
      lungeAt: -9,
      update: function (h, dt) {
        var age = World.time - (this.swingAt || -9);
        if (this.kind === 'lunge' && age > 0.75) { g.rotation.x = 0; this.kind = null; }
        if (this.kind === 'slash' && age > 0.45) this.kind = null;
        if (!this.kind) return;
        var dmg = this.kind === 'lunge' ? 30 : 10, hit = this.hit;
        g.updateMatrixWorld(true);
        var pts = [1.5, 3, 4.5].map(function (z) { return new THREE.Vector3(0, 0, z).applyMatrix4(g.matrixWorld); });
        Humanoids.forEach(function (o) {
          if (o === h || o.dead || hit.indexOf(o) >= 0) return;
          if (o.team && o.team === h.team) return;
          for (var i = 0; i < pts.length; i++) {
            var p = pts[i];
            if (Math.abs(p.x - o.pos.x) < 1.6 && Math.abs(p.y - o.pos.y) < 3 && Math.abs(p.z - o.pos.z) < 1.6) { hit.push(o); o.takeDamage(dmg, h); break; }
          }
        });
      }
    };
  },

  /* Rocket Launcher: Rocket.rbxm (a 1x1x4 Bright blue brick) + Explosion */
  RocketLauncher: function () {
    var g = new THREE.Group();
    var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.2, 14), new THREE.MeshPhongMaterial({ color: 0x3c3c3c, specular: 0x444444, shininess: 30 }));
    tube.castShadow = true; tube.position.y = 1.0; g.add(tube);
    var ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 14), new THREE.MeshPhongMaterial({ color: 0xc4281c }));
    ring.position.y = -1.0; g.add(ring);
    return {
      name: 'Rocket Launcher', model: g, reload: 0, reloadMax: 3.5,
      activate: function (h) {
        if (this.reload > 0) return;
        this.reload = this.reloadMax;
        var head = new THREE.Vector3(h.pos.x, h.pos.y + 2, h.pos.z);
        var target = h.isPlayer ? Cam.mouseHit() : head.clone().add(new THREE.Vector3(Math.sin(h.facing), 0, Math.cos(h.facing)).multiplyScalar(50));
        var dir = target.clone().sub(head).normalize();
        h.targetFacing = h.facing = Math.atan2(dir.x, dir.z);
        var from = head.clone().addScaledVector(dir, 5);
        Rockets.fire(from, dir, h);
        if (h.isPlayer && window.MP) MP.send({ t: 'rk', p: MP.v(from), d: MP.v(dir) });
      },
      update: function (h, dt) { if (this.reload > 0) { this.reload -= dt; if (h.isPlayer) UI.renderHotbar(); } }
    };
  },

  Slingshot: function () {
    var g = new THREE.Group();
    var stick = box(0.25, 0.25, 1.4, 0x7c5c46); stick.position.z = 0.5; g.add(stick);
    var l = box(0.2, 0.2, 0.9, 0x7c5c46); l.position.set(-0.3, 0, 1.45); l.rotation.y = -0.4; g.add(l);
    var r = box(0.2, 0.2, 0.9, 0x7c5c46); r.position.set(0.3, 0, 1.45); r.rotation.y = 0.4; g.add(r);
    return {
      name: 'Slingshot', model: g, reload: 0, reloadMax: 0.25,
      activate: function (h) {
        if (this.reload > 0) return;
        this.reload = this.reloadMax;
        var head = new THREE.Vector3(h.pos.x, h.pos.y + 2, h.pos.z);
        var target = h.isPlayer ? Cam.mouseHit() : head.clone().add(new THREE.Vector3(Math.sin(h.facing), 0, Math.cos(h.facing)).multiplyScalar(40));
        var dir = target.clone().sub(head); var dist = dir.length(); dir.normalize();
        h.targetFacing = h.facing = Math.atan2(dir.x, dir.z);
        var speed = 85, t = dist / speed;
        var v = dir.multiplyScalar(speed); v.y += GRAVITY * t / 2 * 0.98;
        var pfrom = head.clone().add(dir.clone().normalize().multiplyScalar(2.5));
        Pellets.fire(pfrom, v, h);
        if (h.isPlayer && window.MP) MP.send({ t: 'pl', p: MP.v(pfrom), v: MP.v(v) });
        h.sound('Rubber band sling shot', 0.6);
      },
      update: function (h, dt) { if (this.reload > 0) { this.reload -= dt; if (h.isPlayer && this.reload <= 0) UI.renderHotbar(); } }
    };
  }
};

/* ---------- rockets ---------- */
var Rockets = {
  list: [],
  fire: function (pos, dir, owner) {
    var m = box(1, 1, 4, bc('Bright blue').getHex());
    m.position.copy(pos); m.lookAt(pos.clone().add(dir));
    World.scene.add(m);
    var snd = SND.swoosh ? SND.swoosh.cloneNode() : null;
    if (snd) { snd.loop = true; snd.volume = 0.5 * SETTINGS.volume; snd.play().catch(function () {}); }
    this.list.push({ m: m, pos: pos.clone(), dir: dir.clone(), owner: owner, life: 0, snd: snd });
  },
  update: function (dt) {
    var keep = [];
    this.list.forEach(function (r) {
      r.life += dt;
      var step = 60 * dt, n = Math.ceil(step / 0.5), hit = null;
      for (var i = 0; i < n && !hit; i++) {
        r.pos.addScaledVector(r.dir, step / n);
        hit = Rockets.hits(r.pos, r.owner, r.life);
      }
      r.m.position.copy(r.pos);
      if (Math.random() < 0.9) FX.spawn({ tex: 'fire', pos: r.pos.clone().addScaledVector(r.dir, -2.2), vel: r.dir.clone().multiplyScalar(-6), life: 0.35, size0: 1.6, size1: 0.3 });
      if (hit || r.life > 8 || r.pos.y < -100) {
        World.scene.remove(r.m);
        if (r.snd) r.snd.pause();
        if (hit) Explosion(r.pos.clone(), 6, r.owner);
      } else keep.push(r);
    });
    this.list = keep;
  },
  hits: function (p, owner, life) {
    var s = World.solids;
    for (var i = 0; i < s.length; i++) { var q = s[i]; if (p.x > q.min.x && p.x < q.max.x && p.y > q.min.y && p.y < q.max.y && p.z > q.min.z && p.z < q.max.z) return true; }
    for (i = 0; i < World.dynamics.length; i++) {
      var d = World.dynamics[i]; if (!d.body) continue;
      if (d.body.position.distanceTo(new CANNON.Vec3(p.x, p.y, p.z)) < 1.6) return true;
    }
    for (i = 0; i < Humanoids.length; i++) {
      var h = Humanoids[i]; if (h.dead || (h === owner && life < 0.5)) continue;
      if (Math.abs(p.x - h.pos.x) < 1.3 && Math.abs(p.y - h.pos.y) < 2.8 && Math.abs(p.z - h.pos.z) < 1.3) return true;
    }
    return false;
  }
};

/* ---------- Explosion (BlastRadius / BlastPressure, breaks joints) ---------- */
function Explosion(pos, radius, owner) {
  Sound.play('impact_explosion_0' + (1 + Math.floor(Math.random() * 3)), { vol: Math.max(0.15, 1 - pos.distanceTo(World.camera.position) / 250) });
  var ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  ball.position.copy(pos); World.scene.add(ball);
  var t0 = World.time;
  (function grow() {
    var k = (World.time - t0) / 0.45;
    if (k >= 1) { World.scene.remove(ball); ball.geometry.dispose(); ball.material.dispose(); return; }
    ball.scale.setScalar(radius * (0.3 + k * 0.9)); ball.material.opacity = 0.9 * (1 - k);
    requestAnimationFrame(grow);
  })();
  for (var i = 0; i < 14; i++) {
    var v = new THREE.Vector3(Math.random() - .5, Math.random() * 0.8, Math.random() - .5).normalize().multiplyScalar(6 + Math.random() * 14);
    FX.spawn({ tex: 'explosion', pos: pos.clone(), vel: v, life: 0.8 + Math.random() * 0.4, size0: 3, size1: 7 });
  }
  for (i = 0; i < 6; i++) FX.spawn({ tex: 'smoke', pos: pos.clone().add(new THREE.Vector3((Math.random() - .5) * 3, 1, (Math.random() - .5) * 3)), vel: new THREE.Vector3(0, 3 + Math.random() * 3, 0), life: 2.5, size0: 4, size1: 10, additive: false, opacity: 0.35 });
  var close = new THREE.Vector3();
  World.breakables.slice().forEach(function (p) {
    if (p.broken) return;
    close.set(clamp(pos.x, p.min.x, p.max.x), clamp(pos.y, p.min.y, p.max.y), clamp(pos.z, p.min.z, p.max.z));
    var d = close.distanceTo(pos);
    if (d < radius) {
      var dir = p.mesh.position.clone().sub(pos); dir.y += 1.5; dir.normalize();
      World.breakPart(p, dir.multiplyScalar(45 * (1 - d / radius) + 10));
    }
  });
  World.dropUnsupported();
  World.dynamics.forEach(function (p) {
    var b = p.body; if (!b) return;
    var bp = new THREE.Vector3(b.position.x, b.position.y, b.position.z), d = bp.distanceTo(pos);
    if (d < radius * 1.6) { var dir = bp.sub(pos).normalize(); dir.y += 0.4; b.wakeUp(); b.applyImpulse(new CANNON.Vec3(dir.x * 30 * b.mass, dir.y * 30 * b.mass, dir.z * 30 * b.mass), b.position); }
  });
  Humanoids.forEach(function (h) {
    if (h.dead || h.ff > 0 || h.remote) return;
    if (h.pos.distanceTo(pos) < radius + 1.5) {
      if (owner && h !== owner) { h.lastDamager = owner; h.lastDamageT = World.time; }
      h.kill();
      (h.debris || []).forEach(function (d) { var dir = new THREE.Vector3(d.body.position.x, d.body.position.y, d.body.position.z).sub(pos).normalize(); d.body.velocity.set(dir.x * 50, 20 + dir.y * 30, dir.z * 50); });
    }
  });
}

/* ---------- slingshot pellets ---------- */
var Pellets = {
  list: [], geo: null, mat: null,
  fire: function (pos, vel, owner) {
    if (!this.geo) { this.geo = new THREE.SphereGeometry(0.5, 12, 8); this.mat = new THREE.MeshPhongMaterial({ color: bc('Bright yellow'), shininess: 60 }); }
    var m = new THREE.Mesh(this.geo, this.mat); m.castShadow = true; m.position.copy(pos); World.scene.add(m);
    var b = new CANNON.Body({ mass: 0.4, shape: new CANNON.Sphere(0.5), collisionFilterGroup: G_DEBRIS, collisionFilterMask: G_STATIC | G_DYN | G_DEBRIS, linearDamping: 0.02 });
    b.position.set(pos.x, pos.y, pos.z); b.velocity.set(vel.x, vel.y, vel.z);
    World.phys.addBody(b);
    this.list.push({ m: m, b: b, owner: owner, life: 0, done: [] });
  },
  update: function (dt) {
    var keep = [];
    this.list.forEach(function (p) {
      p.life += dt; p.m.position.copy(p.b.position);
      var sp = p.b.velocity.length();
      if (sp > 20 && !(p.owner && p.owner.remote)) Humanoids.forEach(function (h) {
        if (h.dead || p.done.indexOf(h) >= 0 || (h === p.owner && p.life < 0.3)) return;
        if (h.team && p.owner.team === h.team && h !== p.owner) return;
        var q = p.m.position;
        if (Math.abs(q.x - h.pos.x) < 1.5 && Math.abs(q.y - h.pos.y) < 2.9 && Math.abs(q.z - h.pos.z) < 1.5) { p.done.push(h); h.takeDamage(10, p.owner); Sound.play('hit', { vol: 0.4 }); }
      });
      if (p.life > 5) { World.scene.remove(p.m); World.phys.removeBody(p.b); } else keep.push(p);
    });
    this.list = keep;
  }
};

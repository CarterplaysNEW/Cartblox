/* ================= multiplayer: peer-to-peer servers through PeerJS =================
   Every place has numbered servers (cartblox2015-p3-s1, -s2, ...). The first player to join a server becomes its
   host and everyone else connects to the host, who passes the messages on. The Cartblox server (server/ in the
   repository, running on Render.com) only introduces the players to each other; if it can't be reached, PeerJS's
   free public server does the same job. If the host leaves, the others
   reconnect and one of them takes over. Each computer runs its own player: it sends where it is ~12 times a
   second, and decides its own deaths. Damage done to someone else is sent to their computer to apply. */
var MP = {
  peer: null, host: false, conns: {}, hostConn: null, server: 0, myId: null, players: {}, remotes: {},
  sendT: 0, statT: 0, alive: false, tries: 0, heard: {},
  PREFIX: 'cartblox2015-v1-p', MAX_SERVERS: 9,
  HOST: 'cartblox-server.onrender.com/peerjs',      // the Cartblox server; "peerjs" = PeerJS's free cloud server
  fallback: false,
  hostSpec: function () {
    var q = new URLSearchParams(location.search);
    return MP.fallback ? 'peerjs' : (q.get('mphost') || (window.CARTBLOX_CONFIG || {}).mpHost || MP.HOST);
  },
  opts: function () {
    var h = MP.hostSpec(), m = h.match(/^([^:/]+)(?::(\d+))?(\/.*)?$/);
    if (h === 'peerjs' || !m) return { debug: 0 };
    var port = +(m[2] || 443);
    return { host: m[1], port: port, secure: port === 443, path: m[3] || '/', debug: 0 };
  },
  /* a free Render server goes to sleep when nobody's played for a while; the first visit wakes it (up to a minute) */
  /* tell the website's Friends page we're playing (every 20 seconds) */
  presence: function () {
    var o = MP.opts(); if (!o.host || !o.secure || MP.fallback || THUMB_MODE) return;
    var base = 'https://' + o.host.split('/')[0];
    var send = function () {
      if (!Game.running) return;
      var p = Game.player, cols = (QS.get('colors') || '').split(',').filter(Boolean).join(',');
      fetch(base + '/ping?u=' + encodeURIComponent(PLAYER_NAME) + '&p=' + PLACE.id + '&c=' + cols + '&b=' + (p && p.body || 'classic'), { mode: 'cors', cache: 'no-store' }).catch(function () {});
    };
    send(); setInterval(send, 20000);
  },
  wake: function (done) {
    var o = MP.opts();
    if (!o.host || !o.secure) { done(); return; }
    var url = 'https://' + o.host + '/health', t0 = performance.now(), finished = false;
    var finish = function (ok) {
      if (finished) return; finished = true;
      if (!ok) { MP.fallback = true; log('The Cartblox server is not answering, using the PeerJS server instead', 'w'); }
      else if (performance.now() - t0 > 3000) log('The Cartblox server is awake', 'i');
      done();
    };
    log('Connecting to the Cartblox server...', 'i');
    var slow = setTimeout(function () { log('Waking up the Cartblox server (this can take up to a minute)...', 'i'); }, 3000);
    fetch(url, { mode: 'cors', cache: 'no-store' }).then(function (r) { clearTimeout(slow); finish(r.ok); }, function () { clearTimeout(slow); finish(false); });
    setTimeout(function () { clearTimeout(slow); finish(false); }, 75000);
  },
  v: function (x) { return [Math.round(x.x * 100) / 100, Math.round(x.y * 100) / 100, Math.round(x.z * 100) / 100]; },
  hostId: function (n) { return MP.PREFIX + PLACE.id + '-s' + n; },
  enabled: function () { return typeof Peer !== 'undefined' && !THUMB_MODE && new URLSearchParams(location.search).get('mp') !== '0'; },

  start: function () {
    if (!MP.enabled()) { log('Multiplayer is off', 'i'); return; }
    MP.alive = true;
    var q = +new URLSearchParams(location.search).get('server');
    MP.wake(function () { MP.tryServer(q > 0 ? q : 1); });
  },
  cleanup: function () {
    var p = MP.peer; MP.peer = null; MP.host = false; MP.hostConn = null; MP.conns = {};
    if (p) { try { p.destroy(); } catch (e) {} }
  },
  /* join server n, or host it if nobody is there yet */
  tryServer: function (n) {
    if (!MP.alive) return;
    MP.cleanup(); MP.server = n;
    log('Connecting to server ' + n + '...', 'i');
    var peer = MP.peer = new Peer(MP.opts()), done = false;
    peer.on('open', function (id) {
      if (MP.peer !== peer) return;
      MP.myId = id;
      var c = peer.connect(MP.hostId(n), { reliable: true, serialization: 'json' });
      c.on('open', function () { done = true; MP.hostConn = c; MP.heard.host = performance.now(); c.send(MP.hello()); });
      c.on('data', function (d) { if (MP.peer === peer) { MP.heard.host = performance.now(); MP.recv(d); } });
      c.on('close', function () { if (MP.peer === peer && MP.hostConn === c) MP.lostHost(); });
      setTimeout(function () { if (!done && MP.peer === peer) MP.becomeHost(n); }, 8000);
    });
    peer.on('error', function (e) {
      if (MP.peer !== peer) return;
      if (e.type === 'peer-unavailable') { done = true; MP.becomeHost(n); }
      else MP.problem(e);
    });
  },
  becomeHost: function (n) {
    if (!MP.alive) return;
    MP.cleanup(); MP.server = n;
    var peer = MP.peer = new Peer(MP.hostId(n), MP.opts());
    peer.on('open', function (id) {
      if (MP.peer !== peer) return;
      MP.myId = id; MP.host = true; MP.tries = 0;
      MP.players = {}; MP.players[id] = MP.mine();
      Object.keys(MP.remotes).forEach(MP.removeRemote);
      log('Hosting server ' + n + ' for ' + PLACE.name, 'i');
    });
    peer.on('connection', function (c) {
      c.on('data', function (d) { if (MP.peer === peer) { MP.heard[c.peer] = performance.now(); MP.hostRecv(d, c); } });
      c.on('close', function () { if (MP.peer === peer) MP.dropped(c.peer); });
    });
    peer.on('error', function (e) {
      if (MP.peer !== peer) return;
      if (e.type === 'unavailable-id') setTimeout(function () { MP.tryServer(n); }, 300 + Math.random() * 900);   // someone else got there first
      else if (e.type !== 'peer-unavailable') MP.problem(e);
    });
  },
  problem: function (e) {
    log('Multiplayer: ' + (e.type || '') + ' ' + (e.message || e), 'w');
    if (++MP.tries > 3) {
      if (!MP.fallback) { MP.fallback = true; MP.tries = 0; log('Trying the PeerJS server instead', 'w'); MP.tryServer(MP.server || 1); return; }
      log('Playing offline (could not reach the multiplayer server)', 'w'); MP.alive = false; MP.cleanup(); return;
    }
    setTimeout(function () { MP.tryServer(MP.server || 1); }, 3000 * MP.tries);
  },
  lostHost: function () {
    if (!MP.hostConn) return;
    MP.hostConn = null;
    log('Lost the connection to the host, reconnecting...', 'w');
    Object.keys(MP.remotes).forEach(MP.removeRemote);
    setTimeout(function () { MP.tryServer(MP.server); }, 500 + Math.random() * 1500);
  },

  /* ---------- messages ---------- */
  mine: function () {
    var p = Game.player;
    return { id: MP.myId, name: PLAYER_NAME, colors: p.colors, body: p.body, team: p.team || null, face: MY_FACE || null };
  },
  hello: function () { var m = MP.mine(); m.t = 'hello'; return m; },
  send: function (m) {
    if (!MP.peer) return;
    if (MP.host) { m.from = MP.myId; for (var k in MP.conns) { try { MP.conns[k].send(m); } catch (e) {} } }
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(m); } catch (e) {} }
  },
  /* host side */
  hostRecv: function (d, c) {
    if (d.t === 'hello') {
      var count = Object.keys(MP.players).length;
      if (count >= (PLACE.maxPlayers || 8)) { c.send({ t: 'full' }); setTimeout(function () { c.close(); }, 300); return; }
      var name = String(d.name || 'Player').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) || 'Player', base = name, i = 2;
      while (Object.keys(MP.players).some(function (k) { return MP.players[k].name === name; })) name = base + (i++);
      var team = null;
      if (PLACE.teams) {
        var n = {}; PLACE.teams.forEach(function (t) { n[t.c] = 0; });
        for (var k in MP.players) if (MP.players[k].team in n) n[MP.players[k].team]++;
        team = Object.keys(n).sort(function (a, b) { return n[a] - n[b]; })[0];
      }
      var p = { id: c.peer, name: name, colors: d.colors, body: d.body, team: team, face: typeof d.face === 'string' && d.face.length < 60000 && /^data:image\/(png|jpeg);base64,/.test(d.face) ? d.face : null };
      MP.conns[c.peer] = c; MP.players[c.peer] = p;
      var list = Object.keys(MP.players).map(function (k) { return MP.players[k]; });
      c.send({ t: 'welcome', you: p, players: list, from: MP.myId });
      MP.relay({ t: 'join', p: p, from: MP.myId }, c.peer);
      MP.addRemote(p);
      return;
    }
    if (!MP.conns[c.peer]) return;
    d.from = c.peer;
    MP.relay(d, c.peer);
    MP.apply(d);
  },
  relay: function (m, except) { for (var k in MP.conns) if (k !== except) { try { MP.conns[k].send(m); } catch (e) {} } },
  dropped: function (id) {
    if (!MP.players[id]) return;
    delete MP.players[id]; delete MP.conns[id];
    MP.relay({ t: 'leave', id: id, from: MP.myId });
    MP.removeRemote(id);
  },
  /* client side */
  recv: function (d) {
    if (d.t === 'welcome') {
      MP.tries = 0;
      var me = d.you;
      if (me.name !== PLAYER_NAME) log('Your name on this server is ' + me.name, 'w');
      if (me.team && Game.player.team !== me.team) { Game.player.team = me.team; if (!Game.player.dead) Game.player.respawn(); }
      d.players.forEach(function (p) { if (p.id !== MP.myId) MP.addRemote(p); });
      log('Joined server ' + MP.server + ' (' + d.players.length + ' players)', 'i');
      return;
    }
    if (d.t === 'full') { log('Server ' + MP.server + ' is full', 'w'); if (MP.server < MP.MAX_SERVERS) MP.tryServer(MP.server + 1); return; }
    if (d.t === 'join') { MP.addRemote(d.p); return; }
    if (d.t === 'leave') { MP.removeRemote(d.id); return; }
    MP.apply(d);
  },
  /* everyone */
  apply: function (d) {
    var h = MP.remotes[d.from];
    switch (d.t) {
      case 'st':
        if (!h) return;
        var n = h.net || {}, now = performance.now();
        if (n.p) { var dt = Math.max(0.03, (now - n.at) / 1000); n.vel = [(d.p[0] - n.p[0]) / dt, (d.p[1] - n.p[1]) / dt, (d.p[2] - n.p[2]) / dt]; }
        n.p = d.p; n.f = d.f; n.hs = d.hs; n.vy = d.vy; n.eq = d.eq; n.dead = d.dead; n.hp = d.hp; n.ff = d.ff; n.at = now;
        h.net = n;
        if (d.s) { Game.stats[h.name] = d.s; UI.renderStats(); }
        break;
      case 'chat': if (h) { UI.chat(h.name, String(d.m).slice(0, 200), PLACE.teams ? h.team : null); if (!h.dead) h.say(String(d.m).slice(0, 200)); } break;
      case 'rk': if (h) Rockets.fire(new THREE.Vector3(d.p[0], d.p[1], d.p[2]), new THREE.Vector3(d.d[0], d.d[1], d.d[2]), h); break;
      case 'pl': if (h) Pellets.fire(new THREE.Vector3(d.p[0], d.p[1], d.p[2]), new THREE.Vector3(d.v[0], d.v[1], d.v[2]), h); break;
      case 'ta': if (h) h.toolAnimReq = d.a; break;
      case 'hit': if (d.to === MP.myId && Game.player && !Game.player.dead) Game.player.takeDamage(+d.amt || 0, h || null); break;
      case 'ko': if (d.to === MP.myId) Game.stat(PLAYER_NAME, 'KOs', 1); break;
    }
  },
  hit: function (h, amt) { MP.send({ t: 'hit', to: h.netId, amt: amt }); },

  /* ---------- other players' characters ---------- */
  addRemote: function (p) {
    if (!p || p.id === MP.myId || MP.remotes[p.id]) return;
    // the Guests only exist on your own screen, so they leave once a real player joins
    Humanoids.filter(function (o) { return o.ai; }).forEach(function (o) { delete Game.stats[o.name]; o.destroy(); });
    var h = new Humanoid({ name: p.name, remote: true, netId: p.id, colors: p.colors, body: p.body, team: p.team, face: p.face });
    h.root.visible = false;
    MP.remotes[p.id] = h; MP.players[p.id] = p;
    Game.stats[p.name] = Game.stats[p.name] || {};
    log(p.name + ' joined the game', 'i');
    UI.renderPlayerList(); UI.renderStats();
  },
  removeRemote: function (id) {
    var h = MP.remotes[id]; if (!h) return;
    delete MP.remotes[id]; if (!MP.host) delete MP.players[id];
    log(h.name + ' left the game', 'i');
    delete Game.stats[h.name];
    h.destroy();
    UI.renderPlayerList(); UI.renderStats();
  },

  /* ---------- every frame ---------- */
  tick: function (dt) {
    // players send ~12 times a second, so 6 seconds of silence means they're gone (a closed window doesn't always say so)
    var now = performance.now();
    if (MP.host) { for (var k in MP.conns) if (now - (MP.heard[k] || now) > 6000) { try { MP.conns[k].close(); } catch (e) {} MP.dropped(k); } }
    else if (MP.hostConn && now - (MP.heard.host || now) > 6000) MP.lostHost();
    if (!MP.peer || !MP.myId || (!MP.host && !MP.hostConn)) return;
    var p = Game.player; if (!p) return;
    MP.sendT -= dt; MP.statT -= dt;
    if (MP.sendT > 0) return;
    MP.sendT = 1 / 12;
    var m = { t: 'st', p: MP.v(p.pos), f: Math.round(p.facing * 100) / 100, hs: p.hstate, vy: Math.round(p.vel.y), eq: p.equipped ? p.equipped.key : 0, dead: p.dead ? 1 : 0, hp: Math.round(p.health), ff: p.ff > 0 ? 1 : 0 };
    if (MP.statT <= 0) { MP.statT = 1; m.s = Game.stats[PLAYER_NAME] || {}; }
    MP.send(m);
  },
  count: function () { return 1 + Object.keys(MP.remotes).length; }
};
addEventListener('beforeunload', function () { MP.alive = false; MP.cleanup(); });

/* a character driven by someone else's computer: follow their updates smoothly and animate from them */
Humanoid.prototype.updateRemote = function (dt) {
  var n = this.net;
  if (!n || !n.p) { this.root.visible = false; return; }
  if (n.dead) { if (!this.dead) this.die(); this.updateDebris(dt); return; }
  if (this.dead) this.remoteRespawn();
  this.root.visible = true;
  this.prev.copy(this.pos);
  var age = Math.min(0.2, (performance.now() - n.at) / 1000), vel = n.vel || [0, 0, 0];
  var tx = n.p[0] + vel[0] * age, ty = n.p[1] + vel[1] * age, tz = n.p[2] + vel[2] * age;
  var dx = tx - this.pos.x, dy = ty - this.pos.y, dz = tz - this.pos.z;
  if (dx * dx + dy * dy + dz * dz > 144) this.pos.set(tx, ty, tz);
  else { var k = Math.min(1, dt * 14); this.pos.x += dx * k; this.pos.y += dy * k; this.pos.z += dz * k; }
  var df = Math.atan2(Math.sin(n.f - this.facing), Math.cos(n.f - this.facing));
  this.facing += df * Math.min(1, dt * 16);
  if (n.hp != null && Math.abs(n.hp - this.health) > 0.5) this.setHealth(n.hp);
  this.ff = n.ff ? 1 : 0;
  this.ffx.update(dt, !!n.ff && !this.dead, this.pos.x, this.pos.y + 0.5, this.pos.z);
  var key = this.equipped ? this.equipped.key : 0;
  if ((n.eq || 0) !== key) {
    if (this.equipped) this.unequip();
    if (n.eq) { try { var t = Tools.make(n.eq); this.tools = [t]; this.equip(t); } catch (e) {} }
  }
  var hspeed = Math.hypot(this.pos.x - this.prev.x, this.pos.z - this.prev.z) / Math.max(dt, 1e-4);
  this.animState(dt, n.hs || 'Running', hspeed, hspeed > 0.5, n.vy || 0);
  this.root.position.set(this.pos.x, this.pos.y + 0.5, this.pos.z);
  this.root.rotation.set(0, this.facing, 0);
};
Humanoid.prototype.remoteRespawn = function () {
  var self = this;
  (this.debris || []).forEach(function (d) { World.phys.removeBody(d.body); World.scene.remove(d.piece); self.root.add(d.piece); });
  this.debris = null;
  this.pieces.forEach(function (p, i) { p.position.copy(self.home0[i]); p.rotation.set(0, 0, 0); p.visible = true; });
  this.anim.reset(); this.anim.playAnimation('idle', 0.1); this.hstate = 'Running'; this.runSpeed = 0;
  this.dead = false; this.setHealth(this.maxHealth);
  if (this.net && this.net.p) this.pos.set(this.net.p[0], this.net.p[1], this.net.p[2]);
  if (this.tag) this.tag.style.display = '';
};
/* take a character out of the game completely (a player left, or a Guest made room for real players) */
Humanoid.prototype.destroy = function () {
  if (this.equipped) this.unequip();
  (this.debris || []).forEach(function (d) { World.phys.removeBody(d.body); World.scene.remove(d.piece); });
  if (this.pusher) { World.phys.removeBody(this.pusher); this.pusher = null; }
  World.scene.remove(this.root);
  if (this.tag) this.tag.remove();
  this.bubbles.forEach(function (b) { b.el.remove(); }); this.bubbles = [];
  if (this.dots) this.dots.remove();
  this.dead = true; this.gone = true;
  var i = Humanoids.indexOf(this); if (i >= 0) Humanoids.splice(i, 1);
};

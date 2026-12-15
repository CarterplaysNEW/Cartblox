/* ================= in-game GUI (Topbar.lua, Chat.lua, Settings2.lua, PlayerlistModule) ================= */
var CHAT_COLORS = [[253, 41, 67], [1, 162, 255], [2, 184, 87], [107, 50, 124], [218, 133, 65], [245, 205, 48], [232, 186, 200], [215, 197, 154]];
function chatColor(name) {
  // GetNameValue() from Chat.lua
  var value = 0, n = name.length;
  for (var i = 1; i <= n; i++) {
    var c = name.charCodeAt(i - 1), rev = n - i + 1;
    if (n % 2 === 1) rev = rev - 1;
    if (rev % 4 >= 2) c = -c;
    value += c;
  }
  var idx = ((value % CHAT_COLORS.length) + CHAT_COLORS.length) % CHAT_COLORS.length;
  var c3 = CHAT_COLORS[idx];
  return 'rgb(' + c3[0] + ',' + c3[1] + ',' + c3[2] + ')';
}
function healthColor(pct) {
  // Shepard's interpolation from Topbar.lua
  var R = [226 / 255, 73 / 255, 41 / 255], Y = [250 / 255, 235 / 255, 0], Gc = [27 / 255, 252 / 255, 107 / 255];
  if (pct < 0.1) return R; if (pct > 0.8) return Gc;
  var samples = [[R, 0.1], [Y, 0.5], [Gc, 0.8]], num = [0, 0, 0], den = 0;
  for (var i = 0; i < 3; i++) {
    var d = pct - samples[i][1]; if (d === 0) return samples[i][0];
    var w = 1 / (d * d); num[0] += w * samples[i][0][0]; num[1] += w * samples[i][0][1]; num[2] += w * samples[i][0][2]; den += w;
  }
  return [num[0] / den, num[1] / den, num[2] / den];
}
var CHAT_STROKE = [34, 34, 34, 0.25], CHAT_TEXT = 'rgb(255,255,243)';
function uiImg(p) { return Assets.url('textures/' + p); }

var UI = {
  menuOpen: false, chatOpen: true, chatFocus: false, devOpen: false, plistOpen: true, hotbarOpen: true, lastChat: 0, chatHover: false,
  init: function () {
    var root = document.documentElement.style;
    root.setProperty('--grey', 'url("' + uiImg('ui/btn_newGrey.png') + '")');
    root.setProperty('--greyglow', 'url("' + uiImg('ui/btn_newGreyGlow.png') + '")');
    root.setProperty('--blue', 'url("' + uiImg('ui/btn_newBlue.png') + '")');
    root.setProperty('--blueglow', 'url("' + uiImg('ui/btn_newBlueGlow.png') + '")');
    var IMG = UI.IMG = {
      hamburger: uiImg('ui/Menu/Hamburger@2x.png'), hamburgerDown: uiImg('ui/Menu/HamburgerDown.png'),
      chat: uiImg('ui/Chat/Chat.png'), chatDown: uiImg('ui/Chat/ChatDown@2x.png'),
      backpack: uiImg('ui/Backpack/Backpack@2x.png'), backpackDown: uiImg('ui/Backpack/Backpack_Down@2x.png'),
      mouseLock: uiImg('MouseLockedCursor.png'), arrow: uiImg('ArrowFarCursor.png'), gun: uiImg('GunCursor.png'), bc: uiImg('ui/icon_BC-16.png')
    };
    $('tbMenuImg').src = IMG.hamburger; $('tbChatImg').src = IMG.chat; $('tbBackImg').src = IMG.backpack;
    ['tbMenuImg', 'tbChatImg', 'tbBackImg'].forEach(function (id) { $(id).onerror = function () { this.replaceWith(Object.assign(document.createElement('span'), { textContent: { tbMenuImg: '☰', tbChatImg: '💬', tbBackImg: '🎒' }[id], style: 'font-size:20px' })); }; });
    $('mlock').src = IMG.mouseLock;
    rbxText($('tbName'), PLAYER_NAME, { font: 'SourceSansBold', size: 14, color: '#fff' });
    $('tbMenu').onmousedown = function () { $('tbMenuImg').src = IMG.hamburgerDown; };
    $('tbMenu').onclick = function () { $('tbMenuImg').src = IMG.hamburger; UI.toggleMenu(); };
    $('tbChat').onclick = function () { UI.chatOpen = !UI.chatOpen; $('chatWin').classList.toggle('hide', !UI.chatOpen); $('chatBar').classList.toggle('hide', !UI.chatOpen); $('tbChatImg').src = UI.chatOpen ? IMG.chat : IMG.chatDown; };
    $('tbBack').onclick = function () { UI.hotbarOpen = !UI.hotbarOpen; $('hotbar').classList.toggle('hide', !UI.hotbarOpen); $('tbBackImg').src = UI.hotbarOpen ? IMG.backpack : IMG.backpackDown; };
    $('tbUser').onclick = function () { UI.plistOpen = !UI.plistOpen; $('plist').classList.toggle('hide', !UI.plistOpen); };
    // chat window background fades in on hover (Chat.lua FadeIn/FadeOut, 0.75s)
    $('chatWin').onmouseenter = function () { UI.chatHover = true; UI.chatBg(); };
    $('chatWin').onmouseleave = function () { UI.chatHover = false; UI.chatBg(); };
    rbxText($('chatPh'), 'To chat click here or press "/" key', { font: 'SourceSansBold', size: 18, color: 'rgb(112,110,106)' });
    $('chatPh').onclick = function () { UI.focusChat(); };
    var ci = $('chatIn');
    ci.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { var t = ci.value.trim().slice(0, 140); if (t) UI.playerChat(t); UI.blurChat(); }
      else if (e.key === 'Escape') UI.blurChat();
    });
    ci.addEventListener('blur', function () { setTimeout(function () { if (UI.chatFocus) UI.blurChat(); }, 0); });
    // menu: every label is drawn with the client font
    document.querySelectorAll('[data-f]').forEach(function (el) {
      var f = el.dataset.f.split(' ');
      rbxText(el, el.textContent.trim(), { font: f[0], size: +f[1], color: el.dataset.c || '#fff', align: 'center', wrap: el.dataset.w ? +el.dataset.w : 0 });
    });
    document.querySelectorAll('.mbtn').forEach(function (b) {
      b.addEventListener('click', function () { Sound.play('button', { vol: 0.5 }); UI.menuAction(b.dataset.act); });
    });
    $('rngVol').value = SETTINGS.volume;
    $('rngVol').oninput = function () { SETTINGS.volume = +this.value; saveSettings(); };
    $('rngQual').value = SETTINGS.quality;
    $('rngQual').oninput = function () { SETTINGS.quality = +this.value; saveSettings(); World.applyQuality(); };
    UI.syncSettings();
    $('devX').onclick = function () { UI.toggleDev(); };
    document.querySelectorAll('#devcon .hd span').forEach(function (s, i) { s.onclick = function () { UI.devTab = i; document.querySelectorAll('#devcon .hd span').forEach(function (o, j) { o.classList.toggle('on', i === j); }); UI.renderDev(); }; });
    UI.buildStats();
    if ((PLACE.tools || []).length) $('tbBack').classList.remove('hide');
    $('gui').classList.remove('hide');
    setInterval(UI.fadeChat, 1000);
    setInterval(function () { if (UI.devOpen && UI.devTab === 2) UI.renderDev(); }, 500);
  },
  chatBg: function () { $('chatWin').classList.toggle('hover', UI.chatHover || UI.chatFocus); },
  /* --- health + hurt overlay --- */
  health: function (pct) {
    var c = healthColor(pct);
    $('tbHealth').style.width = (pct * 100) + '%';
    $('tbHealth').style.background = 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')';
    // Topbar: losing 5% of MaxHealth or more at once (a hit, or dying outright) flashes the hurt overlay
    var last = UI.lastHp == null ? pct : UI.lastHp; UI.lastHp = pct;
    document.body.classList.toggle('dmg', pct < 0.999);
    if (last - pct >= 0.05 && pct < 1) UI.hurt();
  },
  /* AnimateHurtOverlay: the red edge shows at screen size, then grows away off the screen
     (TweenSizeAndPosition to 20x, Quad Out, 10 seconds - so it's gone in about a second) */
  hurt: function () {
    var h = $('hurt'); clearTimeout(UI.hurtT);
    h.style.transition = 'none'; h.style.transform = 'scale(1)'; h.style.display = 'block';
    void h.offsetWidth;
    h.style.transition = 'transform 10s cubic-bezier(.25,.46,.45,.94)'; h.style.transform = 'scale(20)';
    UI.hurtT = setTimeout(function () { h.style.display = 'none'; }, 10000);
  },
  /* --- leaderstats in the topbar --- */
  buildStats: function () {
    var html = '';
    (PLACE.leaderstats || []).forEach(function (s) { html += '<div class="tbStat"><span id="stn_' + s + '"></span><b id="st_' + s + '"></b></div>'; });
    $('tbStats').innerHTML = html;
    (PLACE.leaderstats || []).forEach(function (s) { rbxText($('stn_' + s), s, { font: 'SourceSans', size: 14, color: '#fff' }); });
  },
  renderStats: function () {
    var st = Game.stats[PLAYER_NAME] || {};
    (PLACE.leaderstats || []).forEach(function (s) { var e = $('st_' + s); if (e) rbxText(e, String(st[s] || 0), { font: 'SourceSansBold', size: 14, color: '#fff' }); });
    UI.renderPlayerList();
  },
  renderPlayerList: function () {
    var ls = PLACE.leaderstats || [], el = $('plist');
    el.innerHTML = '';
    var row = function (cls, cells, bg) {
      var r = document.createElement('div'); r.className = cls; if (bg) r.style.background = bg;
      cells.forEach(function (c) { var s = document.createElement('span'); s.className = c.k; if (c.img) { var i = document.createElement('img'); i.src = c.img; i.width = i.height = 16; s.appendChild(i); } var t = document.createElement('span'); s.appendChild(t); rbxText(t, String(c.t), { font: c.b ? 'SourceSansBold' : 'SourceSans', size: 14, color: '#fff' }); r.appendChild(s); });
      el.appendChild(r);
    };
    row('hd', [{ k: 'n', t: ls.length ? '' : 'People' }].concat(ls.map(function (s) { return { k: 'v', t: s }; })));
    var add = function (h) {
      var st = Game.stats[h.name] || {};
      row('rw' + (h.isPlayer ? ' me' : ''), [{ k: 'n', t: h.name, b: h.isPlayer, img: h.isPlayer ? UI.IMG.bc : null }].concat(ls.map(function (s) { return { k: 'v', t: st[s] || 0 }; })));
    };
    if (PLACE.teams) {
      PLACE.teams.forEach(function (t) {
        row('tm', [{ k: 'n', t: t.name, b: true }], bcCss(t.c).replace('rgb', 'rgba').replace(')', ',.65)'));
        Humanoids.filter(function (h) { return h.team === t.c; }).forEach(add);
      });
    } else Humanoids.forEach(add);
  },
  /* --- hotbar (Backpack) --- */
  renderHotbar: function () {
    var p = Game.player; if (!p) return;
    var hb = $('hotbar'); hb.innerHTML = '';
    p.tools.forEach(function (t, i) {
      var s = document.createElement('div'); s.className = 'slot' + (p.equipped === t ? ' eq' : '');
      s.innerHTML = '<span class="num"></span><span class="tn"></span>' + (t.reload > 0 ? '<div class="cd" style="height:' + (t.reload / t.reloadMax * 100) + '%"></div>' : '');
      // BackpackScript NewGui(): text is SourceSans Size14, white, wrapped; the number sits in the top left 15%
      rbxText(s.querySelector('.num'), i === 9 ? '0' : String(i + 1), { font: 'SourceSans', size: 14, color: '#fff' });
      if (t.icon) { var im = document.createElement('img'); im.className = 'ti'; im.src = t.icon; im.onerror = function () { this.remove(); }; s.appendChild(im); s.querySelector('.tn').style.display = 'none'; im.onerror = function () { this.remove(); s.querySelector('.tn').style.display = ''; }; }
      rbxText(s.querySelector('.tn'), t.name, { font: 'SourceSans', size: 14, color: '#fff', wrap: 58, align: 'center' });
      s.onclick = function () { Game.player.equip(t); };
      hb.appendChild(s);
    });
    UI.updateCursor();
  },
  updateCursor: function () {
    var p = Game.player, gun = p && p.equipped, rc = window.RbxRT && RbxRT.active && RbxRT.cursorUrl();
    if (rc) { World.renderer.domElement.style.cursor = 'url("' + rc + '") 32 32, crosshair'; return; }
    if (gun && gun.isRbx && gun.inst.ClassName === 'HopperBin') gun = null;
    World.renderer.domElement.style.cursor = gun ? 'url("' + UI.IMG.gun + '") 40 40, crosshair' : 'url("' + UI.IMG.arrow + '") 32 32, auto';
  },
  /* --- chat --- */
  chat: function (name, text, team) {
    var d = document.createElement('div'); d.className = 'cm';
    var col = team ? bcCss(team) : chatColor(name);
    rbxText(d, [{ text: name + ':', color: col }, { text: ' ' + text, color: CHAT_TEXT }], { font: 'SourceSansBold', size: 18, stroke: CHAT_STROKE, wrap: 400 });
    if (!RbxFont.ready) d.innerHTML = '<span style="color:' + col + '">' + esc(name) + ':</span> ' + esc(text);
    $('chatMsgs').appendChild(d);
    while ($('chatMsgs').children.length > 50) $('chatMsgs').firstChild.remove();
    UI.lastChat = performance.now();
    document.querySelectorAll('.cm.fade').forEach(function (e) { e.classList.remove('fade'); });
    log(name + ': ' + text);
  },
  sys: function (text) {
    var d = document.createElement('div'); d.className = 'cm';
    rbxText(d, text, { font: 'SourceSansBold', size: 18, color: 'rgb(255,215,0)', stroke: CHAT_STROKE, wrap: 400 });
    $('chatMsgs').appendChild(d); UI.lastChat = performance.now();
  },
  fadeChat: function () { if (!UI.chatFocus && performance.now() - UI.lastChat > 30000) document.querySelectorAll('.cm').forEach(function (e) { e.classList.add('fade'); }); },
  focusChat: function () {
    if (UI.menuOpen) return;
    UI.chatFocus = true; $('chatPh').style.display = 'none'; var ci = $('chatIn'); ci.style.display = 'block'; ci.value = '';
    $('chatBarInner').classList.add('focus'); UI.chatBg();
    document.querySelectorAll('.cm.fade').forEach(function (e) { e.classList.remove('fade'); });
    if (document.pointerLockElement) document.exitPointerLock();
    ci.focus();
    Input.clear();
  },
  blurChat: function () {
    UI.chatFocus = false; $('chatIn').style.display = 'none'; $('chatPh').style.display = ''; $('chatIn').blur();
    $('chatBarInner').classList.remove('focus'); UI.chatBg(); UI.lastChat = performance.now();
  },
  playerChat: function (t) {
    UI.chat(PLAYER_NAME, t, PLACE.teams ? Game.player.team : null);
    if (window.MP) MP.send({ t: 'chat', m: t });
    if (Game.player && !Game.player.dead) Game.player.say(t);
  },
  /* --- hints / messages / notifications --- */
  hint: function (text, secs) { var h = $('hint'); rbxText(h, text, { font: 'SourceSansBold', size: 18, color: '#fff' }); h.style.display = 'flex'; clearTimeout(UI._ht); if (secs) UI._ht = setTimeout(function () { h.style.display = 'none'; }, secs * 1000); },
  message: function (text, secs) { var m = $('message'); rbxText(m, text, { font: 'SourceSansBold', size: 36, color: '#fff', stroke: [0, 0, 0, 0.5], wrap: Math.min(900, innerWidth - 80), align: 'center' }); m.style.display = 'flex'; clearTimeout(UI._mt); UI._mt = setTimeout(function () { m.style.display = 'none'; }, (secs || 3) * 1000); },
  notify: function (title, text, onclick) {
    var n = document.createElement('div'); n.className = 'notif';
    n.innerHTML = '<div class="nt"></div><div class="nx"></div>';
    rbxText(n.firstChild, title, { font: 'SourceSansBold', size: 18, color: '#fff' });
    rbxText(n.lastChild, text, { font: 'SourceSans', size: 14, color: 'rgb(220,220,220)', wrap: 230 });
    if (onclick) { n.style.cursor = 'pointer'; n.style.pointerEvents = 'auto'; n.onclick = onclick; }
    $('notifs').appendChild(n); requestAnimationFrame(function () { n.classList.add('in'); });
    setTimeout(function () { n.classList.remove('in'); setTimeout(function () { n.remove(); }, 400); }, 5000);
  },
  /* --- Settings2 menu --- */
  toggleMenu: function (force) {
    var open = force === undefined ? !UI.menuOpen : force;
    if (open === UI.menuOpen) return;
    UI.menuOpen = open;
    if (open) {
      if (UI.chatFocus) UI.blurChat();
      if (document.pointerLockElement) document.exitPointerLock();
      Input.clear();
      UI.showFrame('mfRoot', true);
      $('shield').style.display = 'block'; $('topbar').classList.add('opaque');
      requestAnimationFrame(function () { $('menuClip').classList.add('show'); });
    } else {
      $('menuClip').classList.remove('show'); $('topbar').classList.remove('opaque');
      setTimeout(function () { if (!UI.menuOpen) $('shield').style.display = 'none'; }, 200);
    }
  },
  frame: 'mfRoot',
  showFrame: function (id, instant) {
    var cur = UI.frame, frames = document.querySelectorAll('.mf');
    if (instant) {
      frames.forEach(function (f) { f.style.transition = 'none'; f.style.left = f.id === id ? '0' : '100%'; });
      void document.body.offsetWidth;
      frames.forEach(function (f) { f.style.transition = ''; });
    } else if (id === 'mfRoot') {
      $(cur).style.left = '100%'; $('mfRoot').style.left = '0';
    } else {
      var t = $(id); t.style.transition = 'none'; t.style.left = '100%'; void t.offsetWidth; t.style.transition = '';
      $(cur).style.left = '-100%'; t.style.left = '0';
    }
    UI.frame = id;
  },
  check: function (id, on) { rbxText($(id), on ? 'X' : '', { font: 'SourceSansBold', size: 24, color: '#fff' }); },
  syncSettings: function () {
    UI.check('chkShift', SETTINGS.shiftLock);
    UI.check('chkFull', UI.isFull());
    UI.check('chkAuto', SETTINGS.autoQuality);
    $('rngQual').disabled = SETTINGS.autoQuality; $('rngQual').style.opacity = SETTINGS.autoQuality ? 0.4 : 1;
    rbxText($('autoTxt'), 'Automatic', { font: 'SourceSansBold', size: 18, color: SETTINGS.autoQuality ? '#fff' : 'rgb(128,128,128)' });
  },
  isFull: function () { return NATIVE ? !!UI.nativeFull : !!document.fullscreenElement; },
  toggleFull: function () {
    if (NATIVE) { UI.nativeFull = !UI.nativeFull; window.cbFullscreen(UI.nativeFull); }
    else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {});
    setTimeout(UI.syncSettings, 300);
  },
  menuAction: function (a) {
    switch (a) {
      case 'resume': UI.toggleMenu(false); break;
      case 'back': UI.showFrame('mfRoot'); break;
      case 'goReset': UI.showFrame('mfReset'); break;
      case 'doReset': UI.toggleMenu(false); if (Game.player) Game.player.kill(); break;
      case 'goLeave': UI.showFrame('mfLeave'); break;
      case 'doLeave': Game.leave(); break;
      case 'goSettings': UI.syncSettings(); UI.showFrame('mfSettings'); break;
      case 'goHelp': UI.showFrame('mfHelp'); break;
      case 'goReport': $('reportBox').value = ''; UI.showFrame('mfReport'); break;
      case 'doReport': UI.showFrame('mfReported'); break;
      case 'tShift': SETTINGS.shiftLock = !SETTINGS.shiftLock; if (!SETTINGS.shiftLock) Cam.setShiftLock(false); saveSettings(); UI.syncSettings(); break;
      case 'tFull': UI.toggleFull(); break;
      case 'tAuto': SETTINGS.autoQuality = !SETTINGS.autoQuality; saveSettings(); UI.syncSettings(); World.applyQuality(); break;
      case 'screenshot': UI.toggleMenu(false); setTimeout(UI.screenshot, 250); break;
      case 'record': UI.toggleMenu(false); UI.toggleRecord(); break;
    }
  },
  stamp: function () { var d = new Date(), z = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + '-' + z(d.getMinutes()) + '-' + z(d.getSeconds()); },
  screenshot: function () {
    World.renderer.render(World.scene, World.camera);
    var url = World.renderer.domElement.toDataURL('image/png'), name = 'Cartblox ' + UI.stamp() + '.png';
    Sound.play('flashbulb', { vol: 0.6 });
    if (NATIVE) {
      window.cbSaveFile('pictures', name, url.split(',')[1], true).then(function () {
        UI.notify('Screenshot Taken', 'Check out your screenshots folder to see it.', function () { window.cbOpenFolder('pictures'); });
      }, function () { UI.notify('Screenshot Failed', 'Cartblox could not save the screenshot.'); });
    } else {
      var a = document.createElement('a'); a.href = url; a.download = name; a.click();
      UI.notify('Screenshot Taken', 'Saved to your Downloads folder.');
    }
  },
  /* Record Video (F12) - saves a .webm to Videos\Cartblox like the old client did */
  toggleRecord: function () {
    if (UI.rec) { UI.rec.stop(); return; }
    if (!window.MediaRecorder || !World.renderer.domElement.captureStream) { UI.notify('Record Video', 'Recording is not supported here.'); return; }
    var stream = World.renderer.domElement.captureStream(30), chunks = [];
    var rec = UI.rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm', videoBitsPerSecond: 6000000 });
    rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      UI.rec = null; rbxText($('recBtn'), 'Record Video', { font: 'SourceSansBold', size: 24, color: '#fff', align: 'center' });
      var name = 'Cartblox ' + UI.stamp() + '.webm', blob = new Blob(chunks, { type: 'video/webm' });
      if (!NATIVE) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); UI.notify('Video Recorded', 'Saved to your Downloads folder.'); return; }
      blob.arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf), CH = 1 << 20, i = 0;
        (function next() {
          if (i >= bytes.length) { UI.notify('Video Recorded', 'Saved to Videos\\Cartblox.', function () { window.cbOpenFolder('videos'); }); return; }
          var part = bytes.subarray(i, i + CH), s = '';
          for (var k = 0; k < part.length; k += 8192) s += String.fromCharCode.apply(null, part.subarray(k, k + 8192));
          window.cbSaveFile('videos', name, btoa(s), i === 0).then(function () { i += CH; next(); }, function () { UI.notify('Recording Failed', 'Cartblox could not save the video.'); });
        })();
      });
    };
    rec.start(1000);
    rbxText($('recBtn'), 'Stop Recording', { font: 'SourceSansBold', size: 24, color: '#fff', align: 'center' });
    UI.notify('Recording', 'Press F12 or Record Video again to stop.');
  },
  /* --- developer console --- */
  devTab: 0,
  toggleDev: function () { UI.devOpen = !UI.devOpen; $('devcon').style.display = UI.devOpen ? 'flex' : 'none'; if (UI.devOpen) UI.renderDev(); },
  renderDev: function () {
    var el = $('devlog');
    if (UI.devTab === 2) {
      var r = World.renderer.info;
      el.innerHTML = '<div>FPS: ' + (Game.fps || 0).toFixed(1) + '</div><div>Draw calls: ' + r.render.calls + '</div><div>Triangles: ' + r.render.triangles + '</div>' +
        '<div>Parts: ' + World.stats.bricks + ' (' + World.dynamics.length + ' loose)</div><div>Particles: ' + World.particles.length + '</div><div>Players: ' + Humanoids.length + '</div>' +
        '<div>Content: ' + esc(decodeURIComponent(CONTENT)) + '</div><div>Running in: ' + (NATIVE ? 'CartbloxPlayer.exe' : 'a browser tab') + '</div><div>Bitmap fonts: ' + (RbxFont.ready ? 'yes' : 'no') + '</div>';
      return;
    }
    if (UI.devTab === 1) { el.innerHTML = '<div class="i">There is no server - Cartblox runs your place locally.</div>'; return; }
    el.innerHTML = LOG.map(function (l) { return '<div class="' + l.kind + '">' + l.ts + ' -- ' + esc(l.msg) + '</div>'; }).join('');
    el.scrollTop = el.scrollHeight;
  }
};

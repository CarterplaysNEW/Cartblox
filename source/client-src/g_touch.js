/* ================= phones and tablets: the 2015 mobile controls =================
   Thumbstick bottom left (TouchControls "Thumbstick" mode), jump button bottom right (the circle from your
   client's textures/ui/DPadSheet.png), drag anywhere else to look around, pinch to zoom, tap to use gear. */
var Touch = {
  on: false, f: 0, r: 0, jump: false,
  stick: null, look: {}, pinch: null,
  wanted: function () {
    var q = new URLSearchParams(location.search).get('touch');
    if (q === '1') return true; if (q === '0') return false;
    return ('ontouchstart' in window || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches;
  },
  init: function () {
    if (!Touch.wanted()) return;
    Touch.on = true;
    document.body.classList.add('touch');
    var ui = document.createElement('div'); ui.id = 'touchUI';
    ui.innerHTML = '<div id="tStick"><div id="tKnob"></div></div><div id="tJump"></div>';
    $('gui').appendChild(ui);
    var sheet = Assets.url('textures/ui/DPadSheet.png');
    $('tJump').style.backgroundImage = 'url("' + sheet + '")';
    var c = World.renderer.domElement;
    c.style.touchAction = 'none';
    // thumbstick: follows your thumb inside its ring, 2015 size (the ring is 120 px)
    var stick = $('tStick'), knob = $('tKnob'), R = 60;
    var moveStick = function (t) {
      var b = stick.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      var dx = t.clientX - cx, dy = t.clientY - cy, d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      var m = Math.min(1, d / R);
      Touch.r = d > 6 ? dx / R : 0; Touch.f = d > 6 ? -dy / R : 0;
      if (m < 0.15) { Touch.r = 0; Touch.f = 0; }
    };
    stick.addEventListener('touchstart', function (e) { e.preventDefault(); var t = e.changedTouches[0]; Touch.stick = t.identifier; moveStick(t); }, { passive: false });
    var jump = $('tJump');
    jump.addEventListener('touchstart', function (e) { e.preventDefault(); Touch.jump = true; jump.classList.add('down'); }, { passive: false });
    var endJump = function (e) { e.preventDefault(); Touch.jump = false; jump.classList.remove('down'); };
    jump.addEventListener('touchend', endJump, { passive: false }); jump.addEventListener('touchcancel', endJump, { passive: false });
    // the rest of the screen: one finger looks around, two fingers pinch to zoom, a quick tap uses your gear
    c.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (UI.chatFocus) UI.blurChat();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        Touch.look[t.identifier] = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now() };
      }
      var ids = Object.keys(Touch.look);
      if (ids.length === 2) { var a = Touch.look[ids[0]], b = Touch.look[ids[1]]; Touch.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    }, { passive: false });
    addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === Touch.stick) { moveStick(t); continue; }
        var L = Touch.look[t.identifier]; if (!L) continue;
        var ids = Object.keys(Touch.look);
        if (ids.length >= 2) {
          L.x = t.clientX; L.y = t.clientY;
          var a = Touch.look[ids[0]], b = Touch.look[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (Touch.pinch) Cam.setZoom(Cam.zoom * Touch.pinch / Math.max(d, 1));
          Touch.pinch = d;
        } else {
          Cam.turn((t.clientX - L.x) * 1.6, (t.clientY - L.y) * 1.6);
          L.x = t.clientX; L.y = t.clientY;
        }
      }
      if (Game.running) e.preventDefault();
    }, { passive: false });
    var end = function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === Touch.stick) { Touch.stick = null; Touch.f = Touch.r = 0; knob.style.transform = ''; continue; }
        var L = Touch.look[t.identifier]; if (!L) continue;
        delete Touch.look[t.identifier];
        // a tap (short, hardly moved) = click: aim at that spot and use the gear you're holding
        if (performance.now() - L.t0 < 300 && Math.hypot(t.clientX - L.x0, t.clientY - L.y0) < 12 && !Object.keys(Touch.look).length) {
          Cam.mx = t.clientX; Cam.my = t.clientY;
          var p = Game.player;
          if (p && !p.dead && p.equipped && !UI.menuOpen) p.equipped.activate(p);
        }
      }
      if (Object.keys(Touch.look).length < 2) Touch.pinch = null;
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    // small screens: the player list starts closed, like the 2015 phone app (tap the top bar's name to open it)
    if (innerWidth < 1000 && UI.plistOpen) { UI.plistOpen = false; $('plist').classList.add('hide'); }
    log('Touch controls on', 'i');
  }
};

/* ================= 2015 loading screen (port of content/fonts/LoadingScript.lua) ================= */
var LoadingScreen = (function () {
  var VALID = [12, 14, 18, 24, 36, 48];
  var blocks = [], tweens = [], alive = false, tweenTime = 0.4, raf = 0;
  var BLOCK = 10, YOFF = -BLOCK * 3.5;

  function easeOutSine(t) { return Math.sin(t * Math.PI / 2); }
  function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
  function tween(b, to, dur, ease, cb) {
    tweens = tweens.filter(function (t) { return t.b !== b; });
    tweens.push({ b: b, from: { x: b.x, y: b.y, s: b.s }, to: to, t0: performance.now(), dur: dur * 1000, ease: ease, cb: cb });
  }
  function apply(b) { b.el.style.left = b.x + 'px'; b.el.style.top = b.y + 'px'; b.el.style.width = b.el.style.height = b.s + 'px'; }
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    var keep = [];
    tweens.forEach(function (t) {
      var k = clamp((now - t.t0) / t.dur, 0, 1), e = t.ease(k);
      if (t.to.x != null) t.b.x = lerp(t.from.x, t.to.x, e);
      if (t.to.y != null) t.b.y = lerp(t.from.y, t.to.y, e);
      if (t.to.s != null) t.b.s = lerp(t.from.s, t.to.s, e);
      apply(t.b);
      if (k < 1) keep.push(t); else if (t.cb) setTimeout(t.cb, 0);
    });
    tweens = keep;
  }
  function W() { return innerWidth; }
  function getYOffset(s) { return YOFF - s / 3; }
  function later(sec, fn) { setTimeout(function () { if (alive) fn(); }, sec * 1000); }

  function leftScreenEntrance() {
    if (!alive) return;
    blocks.forEach(function (b) { b.s = BLOCK; b.x = -BLOCK; b.y = YOFF; apply(b); });
    tween(blocks[0], { x: W() / 2 - BLOCK / 2, y: YOFF }, tweenTime, easeOutSine, function () {
      for (var i = 1; i <= 6; i++) (function (i) {
        later(tweenTime * (i - 1) * 0.5, function () {
          tween(blocks[i - 1], { x: W() / 2 - BLOCK / 2, y: YOFF }, tweenTime, easeOutSine);
          var ns = BLOCK * (1 + i * 0.5);
          tween(blocks[0], { x: W() / 2 - ns / 2, y: getYOffset(ns), s: ns }, tweenTime * 0.75, easeInOutSine);
          if (i === 4) rightScreenExit();
        });
      })(i);
    });
  }
  function rightScreenExit() {
    later(tweenTime * 3, function () {
      var a = blocks[5], b = blocks[0], s = a.s, x = a.x, y = a.y;
      a.s = b.s; a.x = b.x; a.y = b.y; b.s = s; b.x = x; b.y = y; apply(a); apply(b);
      for (var i = 1; i <= 6; i++) (function (i) {
        later(tweenTime * (i - 1) * 0.5, function () {
          tween(blocks[i - 1], { x: W(), y: YOFF }, tweenTime, easeOutSine);
          if (i === 6) {
            tween(blocks[5], { x: W(), y: YOFF, s: BLOCK }, tweenTime, easeInOutSine);
            later(tweenTime * 1.1, leftScreenEntrance);
          } else {
            var ns = BLOCK * (4 - i * 0.5);
            tween(blocks[5], { x: W() / 2 - ns / 2, y: getYOffset(ns), s: ns }, tweenTime * 0.75, easeInOutSine);
          }
        });
      })(i);
    });
  }

  function layout() {
    var H = innerHeight, Wd = innerWidth;
    var scale = Math.min(H / 800, 1), idx = Math.floor(scale * VALID.length) - 1, size, prev;
    if (idx > 0) { size = VALID[idx]; prev = VALID[idx - 1 > 0 ? idx - 1 : 0]; } else { size = prev = VALID[0]; }
    var s = size / 48;
    var bottom = $('lsBottom');
    bottom.style.height = (300 * s) + 'px'; bottom.style.top = (H - 150 * s) + 'px';
    $('lsBottomActual').style.left = (-130 * s) + 'px';
    $('lsText').style.right = (5) + 'px';
    var STROKE = [75, 76, 85, 1], LM = 'rgb(190,192,212)', LT = 'rgb(217,218,231)';
    var t = $('lsText');
    if (RbxFont.ready) {
      t.innerHTML = '<div id="lsW"></div><div id="lsG"></div><div id="lsC"></div>';
      rbxText($('lsW'), "You're on your way to", { font: 'SourceSans', size: prev, color: LM, stroke: STROKE });
      $('lsW').style.height = (prev * 40 / 48) + 'px';
      rbxText($('lsG'), PLACE.name, { font: 'SourceSansBold', size: size, color: LT, stroke: STROKE });
      $('lsG').style.height = (size * 40 / 48) + 'px';
      rbxText($('lsC'), [{ text: 'By ', color: LM }, { text: PLACE.creator, color: LT }], { font: 'SourceSansBold', size: size, stroke: STROKE });
    } else {
      t.innerHTML =
        '<div class="way" style="font-size:' + prev + 'px;height:' + (prev * 40 / 48) + 'px">You\'re on your way to</div>' +
        '<div class="gname" style="font-size:' + size + 'px;height:' + (size * 40 / 48) + 'px">' + esc(PLACE.name) + '</div>' +
        '<div style="font-size:' + size + 'px"><span class="by">By</span> <span class="cname">' + esc(PLACE.creator) + '</span></div>';
    }
    var ts = Math.min(Math.max(H / 630, 50 / 230), 1);
    var box = $('lsThumbBox');
    box.style.width = (420 * ts) + 'px'; box.style.height = (230 * ts) + 'px';
    box.style.marginLeft = (-420 * ts / 2) + 'px'; box.style.marginTop = (-20 - 230 * ts / 2) + 'px';
    $('lsInfo').style.display = H > 500 ? 'flex' : 'none';
    tweenTime = (Wd / 2) / 1500;
  }

  return {
    show: function () {
      var ls = $('ls');
      ls.classList.remove('hide');
      $('lsBg').style.backgroundImage = 'url("' + Assets.url('textures/loading/loadingTexture.png') + '")';
      $('lsVig').src = Assets.url('textures/loading/loadingvignette.png');
      $('lsClose').src = Assets.url('textures/ui/CloseButton.png');
      $('lsClose').onerror = function () { this.style.display = 'none'; };
      $('lsThumb').src = (window.CARTBLOX_THUMBS && CARTBLOX_THUMBS[PLACE.id]) || Assets.url('textures/loading/loadingTexture.png');
      rbxText($('lsPowered'), 'Powered By', { font: 'SourceSans', size: 18, color: '#fff' });
      ['Instances', 'Bricks', 'Connectors', 'Voxels'].forEach(function (n) { rbxText($('lsL' + n), n, { font: 'SourceSansBold', size: 14, color: 'rgb(190,192,212)', stroke: [75, 76, 85, 1] }); });
      LoadingScreen.counts(0, 0, 0);
      $('lsClose').onclick = function () { Game.leave(); };
      layout();
      addEventListener('resize', layout);
      // 20 second linear pan of the background, like the TweenPosition in the script
      requestAnimationFrame(function () { $('lsBg').style.transition = 'left 20s linear'; $('lsBg').style.left = '0'; });
      var bottom = $('lsBottom');
      for (var i = 0; i < 6; i++) {
        var el = document.createElement('div'); el.className = 'lsBlock'; bottom.appendChild(el);
        var b = { el: el, x: -BLOCK, y: YOFF, s: BLOCK }; apply(b); blocks.push(b);
      }
      alive = true; raf = requestAnimationFrame(frame);
      leftScreenEntrance();
    },
    counts: function (inst, bricks, conn) {
      var o = { font: 'SourceSansBold', size: 14, color: 'rgb(190,192,212)', stroke: [75, 76, 85, 1] };
      rbxText($('lsInst'), String(inst), o); rbxText($('lsBricks'), String(bricks), o); rbxText($('lsConn'), String(conn), o); rbxText($('lsVox'), '0', o);
    },
    error: function (msg) { var e = $('lsError'); e.textContent = msg; e.style.display = 'flex'; },
    remove: function () {
      alive = false; cancelAnimationFrame(raf); removeEventListener('resize', layout);
      $('ls').classList.add('hide');
    }
  };
})();

'use strict';
/* ================= core ================= */
var $ = function (id) { return document.getElementById(id); };
var CFG = window.CARTBLOX_CONFIG || {};
var QS = new URLSearchParams(location.search);
var PLACE_ID = parseInt(QS.get('placeId') || QS.get('place') || '1', 10) || 1;
var THUMB_MODE = QS.has('thumb');
var PLACES = window.CARTBLOX_PLACES || [];
var PLACE = PLACES.filter(function (p) { return p.id === PLACE_ID; })[0] || PLACES[0];
var BC = window.CARTBLOX_BC;
var PLAYER_NAME = (function () { var u = QS.get('user'); return u && /^[A-Za-z0-9_]{3,20}$/.test(u) ? u : (CFG.playerName || 'Player'); })();
// a face you uploaded on the website's Catalog page (saved in this browser by the website)
var MY_FACE = (function () { try { var f = localStorage.getItem('cartblox.face.' + PLAYER_NAME.toLowerCase()); return f && /^data:image\/(png|jpeg);base64,/.test(f) && f.length < 60000 ? f : null; } catch (e) { return null; } })();
// body colours from the website's Character page: head,torso,leftarm,rightarm,leftleg,rightleg as BrickColor ids
var BODY_COLORS = (function () {
  var c = (QS.get('colors') || '').split(',').map(Number), byId = {};
  for (var n in BC) byId[BC[n][0]] = byId[BC[n][0]] || n;
  if (c.length !== 6 || c.some(function (x) { return !byId[x]; })) return null;
  return { head: byId[c[0]], torso: byId[c[1]], larm: byId[c[2]], rarm: byId[c[3]], lleg: byId[c[4]], rleg: byId[c[5]] };
})();
// body type from the website: classic, robloxian2, man or woman
var BODY_TYPE = (function () { var b = QS.get('body'); return /^(classic|robloxian2|man|woman)$/.test(b || '') ? b : 'classic'; })();
// where the Studio "content" folder lives. config.js (written by CartbloxPlayer.exe) knows; otherwise guess.
var CONTENT = CFG.contentUrl || '../../thi%20is%20%20uh/test/test2/ver1/content/';
if (CONTENT.slice(-1) !== '/') CONTENT += '/';
var PLATFORM = CONTENT.replace(/content\/$/, 'PlatformContent/pc/');
var NATIVE = typeof window.cbQuit === 'function';   // running inside CartbloxPlayer.exe

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function bc(name) { var c = BC[name] || BC['Medium stone grey']; return new THREE.Color(c[1] / 255, c[2] / 255, c[3] / 255); }
function bcCss(name) { var c = BC[name] || BC['Medium stone grey']; return 'rgb(' + c[1] + ',' + c[2] + ',' + c[3] + ')'; }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('cartblox.' + k)); localStorage.setItem('cartblox.' + k, JSON.stringify(v)); } catch (e) { return null; } }

/* ---------- developer console log (F9) ---------- */
var LOG = [];
function log(msg, kind) {
  var t = new Date(), ts = ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2) + ':' + ('0' + t.getSeconds()).slice(-2);
  LOG.push({ ts: ts, msg: msg, kind: kind || '' });
  if (LOG.length > 400) LOG.shift();
  if (window.UI && UI.devOpen) UI.renderDev();
}
window.addEventListener('error', function (e) { log((e.message || 'Error') + (e.lineno ? ' (line ' + e.lineno + ')' : ''), 'e'); });

/* ================= assets: read straight from the Studio content folder at runtime ================= */
var Assets = {
  url: function (p, base) {
    // your content pack (website / phones) has the real files
    if (window.Pack && Pack.has) {
      var root = base === PLATFORM ? 'platform/' : (typeof CONTENT2020 !== 'undefined' && base === CONTENT2020) ? 'content2020/' : 'content/';
      var u = Pack.url(root, p.replace(/^PlatformContent\/pc\//, ''));
      if (u) return u;
    }
    return (base || CONTENT) + p.split('/').map(encodeURIComponent).join('/');
  },
  // file:// needs XHR (fetch refuses the file scheme). Works when the exe passes --allow-file-access-from-files.
  _bytes: {},
  bytes: function (p, base) {
    var url = Assets.url(p, base);
    if (Assets._bytes[url]) return Assets._bytes[url];
    return (Assets._bytes[url] = new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      try { x.open('GET', Assets.url(p, base), true); } catch (e) { return rej(e); }
      x.responseType = 'arraybuffer';
      x.onload = function () { (x.status === 200 || (x.status === 0 && x.response && x.response.byteLength)) ? res(x.response) : rej(new Error('missing ' + p)); };
      x.onerror = function () { rej(new Error('blocked ' + p)); };
      try { x.send(); } catch (e) { rej(e); }
    }));
  },
  // an image that WebGL is allowed to use (not "tainted")
  glImage: function (p, base) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () {
        try { var c = document.createElement('canvas'); c.width = c.height = 1; var g = c.getContext('2d'); g.drawImage(i, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); res(i); }
        catch (e) { rej(new Error('tainted ' + p)); }
      };
      i.onerror = function () { rej(new Error('missing ' + p)); };
      i.src = Assets.url(p, base);
    });
  }
};

/* DDS reader: DXT1, DXT5 and uncompressed 8-bit luminance (what Roblox ships) */
function readDDS(buf) {
  var dv = new DataView(buf), h = dv.getUint32(12, true), w = dv.getUint32(16, true);
  var four = String.fromCharCode(dv.getUint8(84), dv.getUint8(85), dv.getUint8(86), dv.getUint8(87));
  var bits = dv.getUint32(88, true), out = new Uint8ClampedArray(w * h * 4), src = new Uint8Array(buf, 128);
  function c565(c) { return [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31]; }
  if (four === 'DXT1' || four === 'DXT5') {
    var bs = four === 'DXT1' ? 8 : 16, o = 0;
    for (var by = 0; by < h; by += 4) for (var bx = 0; bx < w; bx += 4, o += bs) {
      var co = four === 'DXT5' ? o + 8 : o;
      var a0 = src[o], a1 = src[o + 1], alphas = null;
      if (four === 'DXT5') {
        alphas = [a0, a1];
        if (a0 > a1) for (var k = 1; k < 7; k++) alphas.push(((7 - k) * a0 + k * a1) / 7); else { for (k = 1; k < 5; k++) alphas.push(((5 - k) * a0 + k * a1) / 5); alphas.push(0, 255); }
        var abits = 0, mul = 1; for (k = 0; k < 6; k++) { abits += src[o + 2 + k] * mul; mul *= 256; }
      }
      var c0 = src[co] | (src[co + 1] << 8), c1 = src[co + 2] | (src[co + 3] << 8), p0 = c565(c0), p1 = c565(c1), pal;
      if (c0 > c1 || four === 'DXT5') pal = [p0, p1, [(2 * p0[0] + p1[0]) / 3, (2 * p0[1] + p1[1]) / 3, (2 * p0[2] + p1[2]) / 3], [(p0[0] + 2 * p1[0]) / 3, (p0[1] + 2 * p1[1]) / 3, (p0[2] + 2 * p1[2]) / 3]];
      else pal = [p0, p1, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2], [0, 0, 0]];
      var idx = src[co + 4] | (src[co + 5] << 8) | (src[co + 6] << 16) | (src[co + 7] << 24);
      for (var py = 0; py < 4; py++) for (var px = 0; px < 4; px++) {
        var n = py * 4 + px, ci = (idx >>> (2 * n)) & 3, q = ((by + py) * w + bx + px) * 4, c = pal[ci];
        out[q] = c[0]; out[q + 1] = c[1]; out[q + 2] = c[2];
        out[q + 3] = alphas ? alphas[Math.floor(abits / Math.pow(2, 3 * n)) & 7] : (four === 'DXT1' && c0 <= c1 && ci === 3 ? 0 : 255);
      }
    }
  } else if (bits === 8) {
    for (var i = 0; i < w * h; i++) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = 255; out[i * 4 + 3] = src[i]; }
  } else throw new Error('unsupported DDS ' + four + ' ' + bits);
  return { w: w, h: h, data: out };
}
function ddsCanvas(dds, sx, sy, sw, sh) {
  var c = document.createElement('canvas'); c.width = sw || dds.w; c.height = sh || dds.h;
  var full = new ImageData(dds.data, dds.w, dds.h), g = c.getContext('2d');
  if (sw) { var t = document.createElement('canvas'); t.width = dds.w; t.height = dds.h; t.getContext('2d').putImageData(full, 0, 0); g.drawImage(t, sx, sy, sw, sh, 0, 0, sw, sh); }
  else g.putImageData(full, 0, 0);
  return c;
}

/* Roblox .mesh version 2.00 */
function readMesh(buf) {
  var b = new Uint8Array(buf), nl = b.indexOf(10), dv = new DataView(buf), p = nl + 1;
  var hs = dv.getUint16(p, true), vs = b[p + 2], fs = b[p + 3], nv = dv.getUint32(p + 4, true), nf = dv.getUint32(p + 8, true);
  p += hs;
  var v = new Float32Array(nv * 3), n = new Float32Array(nv * 3), idx = new Uint32Array(nf * 3);
  for (var i = 0; i < nv; i++, p += vs) for (var k = 0; k < 3; k++) { v[i * 3 + k] = dv.getFloat32(p + k * 4, true); n[i * 3 + k] = dv.getFloat32(p + 12 + k * 4, true); }
  for (i = 0; i < nf; i++, p += fs) for (k = 0; k < 3; k++) idx[i * 3 + k] = dv.getUint32(p + k * 4, true);
  return { v: v, n: n, i: idx };
}

/* ================= the client's own bitmap font (content/fonts/*.font + fonts.dds) ================= */
var RbxFont = {
  ready: false, fonts: {}, atlas: null, cache: {},
  load: function () {
    var names = ['SourceSans', 'SourceSansBold', 'Arial', 'ArialBold'];
    return Promise.all([Assets.bytes('fonts/fonts.dds')].concat(names.map(function (n) { return Assets.bytes('fonts/' + n + '.font').catch(function () { return null; }); })))
      .then(function (r) {
        var dds = readDDS(r[0]);
        RbxFont.atlas = ddsCanvas(dds); RbxFont.aw = dds.w; RbxFont.ah = dds.h;
        names.forEach(function (n, i) { if (r[i + 1]) RbxFont.fonts[n] = RbxFont.parse(r[i + 1]); });
        RbxFont.ready = !!RbxFont.fonts.SourceSans && !!RbxFont.fonts.SourceSansBold;
        if (RbxFont.ready) log('Loaded the client bitmap fonts', 'i');
      }).catch(function (e) { log('Bitmap fonts unavailable (' + e.message + '), using Source Sans Pro', 'w'); });
  },
  parse: function (buf) {
    var dv = new DataView(buf), nSizes = dv.getUint32(8, true), nGlyphs = dv.getUint32(12, true), sizes = [], base = 16 + 256;
    for (var i = 0; i < nSizes; i++) sizes.push(dv.getFloat32(base + i * 4, true));
    var g0 = base + nSizes * 4, bySize = [];
    for (var s = 0; s < nSizes; s++) {
      var map = {};
      for (var g = 0; g < nGlyphs; g++) {
        var o = g0 + (s * nGlyphs + g) * 32;
        map[dv.getUint16(o, true)] = { xo: dv.getInt16(o + 2, true), yo: dv.getUint16(o + 4, true), adv: dv.getUint16(o + 6, true), w: dv.getUint16(o + 8, true), h: dv.getUint16(o + 10, true), u: dv.getFloat32(o + 16, true), v: dv.getFloat32(o + 20, true) };
      }
      bySize.push(map);
    }
    return { sizes: sizes, glyphs: bySize };
  },
  pick: function (f, size) { var best = 0; for (var i = 0; i < f.sizes.length; i++) if (f.sizes[i] <= size) best = i; return best; },
  width: function (font, size, text) {
    var f = RbxFont.fonts[font], m = f.glyphs[RbxFont.pick(f, size)], w = 0;
    for (var i = 0; i < text.length; i++) { var g = m[text.charCodeAt(i)] || m[63]; w += g ? g.adv : 0; }
    return w;
  },
  /* runs: [{text, color}] ; o: {font, size, stroke:[r,g,b,a], wrap, align} -> canvas */
  render: function (runs, o) {
    if (typeof runs === 'string') runs = [{ text: runs, color: o.color || '#fff' }];
    var key = JSON.stringify([runs, o]);
    if (RbxFont.cache[key]) return RbxFont.cache[key].cloneNode ? RbxFont.copy(RbxFont.cache[key]) : null;
    var f = RbxFont.fonts[o.font] || RbxFont.fonts.SourceSans, si = RbxFont.pick(f, o.size), m = f.glyphs[si], lh = Math.round(f.sizes[si]);
    // lay out words
    var lines = [[]], x = 0, maxW = 0, sp = (m[32] || { adv: 4 }).adv;
    runs.forEach(function (r) {
      r.text.split(/(\s+)/).forEach(function (word) {
        if (!word) return;
        var ww = 0; for (var i = 0; i < word.length; i++) { var g = m[word.charCodeAt(i)] || m[63]; ww += g ? g.adv : 0; }
        if (/^\s+$/.test(word)) { if (x > 0) { lines[lines.length - 1].push({ t: ' ', x: x, c: r.color }); x += sp * word.length; } return; }
        if (o.wrap && x > 0 && x + ww > o.wrap) { lines.push([]); x = 0; }
        lines[lines.length - 1].push({ t: word, x: x, c: r.color }); x += ww; maxW = Math.max(maxW, x);
      });
    });
    var pad = o.stroke ? 1 : 0, W = Math.max(1, Math.ceil((o.wrap && o.fill ? o.wrap : maxW)) + pad * 2), H = lines.length * lh + pad * 2 + Math.round(lh * 0.25);
    var mask = document.createElement('canvas'); mask.width = W; mask.height = H;
    var mg = mask.getContext('2d'), colors = document.createElement('canvas'); colors.width = W; colors.height = H;
    var cg = colors.getContext('2d');
    var lw = lines.map(function (l) { var last = l[l.length - 1]; if (!last) return 0; var w = last.x; for (var i = 0; i < last.t.length; i++) { var g = m[last.t.charCodeAt(i)]; w += g ? g.adv : 0; } return w; });
    lines.forEach(function (line, li) {
      var ox = o.align === 'center' ? Math.round((W - pad * 2 - lw[li]) / 2) : o.align === 'right' ? (W - pad * 2 - lw[li]) : 0;
      line.forEach(function (wd) {
        var cx = wd.x + ox + pad, cy = li * lh + pad;
        var x0 = cx;
        for (var i = 0; i < wd.t.length; i++) {
          var g = m[wd.t.charCodeAt(i)] || m[63]; if (!g) continue;
          if (g.w && g.h) mg.drawImage(RbxFont.atlas, Math.round(g.u * RbxFont.aw), Math.round(g.v * RbxFont.ah), g.w, g.h, cx + g.xo, cy + g.yo, g.w, g.h);
          cx += g.adv;
        }
        cg.fillStyle = wd.c; cg.fillRect(x0 + Math.min(0, -1), cy, cx - x0 + 2, lh + Math.round(lh * 0.25));
      });
    });
    // colour the glyph mask
    var text = document.createElement('canvas'); text.width = W; text.height = H;
    var tg = text.getContext('2d'); tg.drawImage(colors, 0, 0); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(mask, 0, 0);
    var out = document.createElement('canvas'); out.width = W; out.height = H;
    var og = out.getContext('2d');
    if (o.stroke) {
      var s = o.stroke, st = document.createElement('canvas'); st.width = W; st.height = H;
      var sg = st.getContext('2d'); sg.fillStyle = 'rgb(' + s[0] + ',' + s[1] + ',' + s[2] + ')'; sg.fillRect(0, 0, W, H); sg.globalCompositeOperation = 'destination-in';
      [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].forEach(function (d) { sg.drawImage(mask, d[0], d[1]); });
      og.globalAlpha = s[3]; og.drawImage(st, 0, 0); og.globalAlpha = 1;
    }
    og.drawImage(text, 0, 0);
    out.style.width = W + 'px'; out.style.height = H + 'px';
    out.className = 'rbxt'; out.setAttribute('data-lines', lines.length);
    var keys = Object.keys(RbxFont.cache); if (keys.length > 400) delete RbxFont.cache[keys[0]];
    RbxFont.cache[key] = out;
    return RbxFont.copy(out);
  },
  copy: function (c) { var n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); n.style.cssText = c.style.cssText; n.className = c.className; n.setAttribute('data-lines', c.getAttribute('data-lines')); return n; }
};
/* put text into an element with the client font (falls back to CSS text) */
function rbxText(el, text, o) {
  if (!el) return;
  if (!RbxFont.ready) {
    el.textContent = '';
    (typeof text === 'string' ? [{ text: text }] : text).forEach(function (r) {
      var s = document.createElement('span'); s.textContent = r.text;
      var c = r.color || o.color; if (c) s.style.color = typeof c === 'string' ? c : 'rgb(' + c.join(',') + ')';
      if (/Bold/.test(o.font || '')) s.style.fontWeight = '700';
      if (o.size) s.style.fontSize = o.size + 'px';
      if (o.stroke) s.style.textShadow = '0 0 2px rgba(0,0,0,.7)';
      el.appendChild(s);
    });
    return;
  }
  el.textContent = '';
  el.appendChild(RbxFont.render(text, o));
}

/* ---------- sound ---------- */
var SND = {}, SETTINGS = Object.assign({ volume: 0.7, shiftLock: true, autoQuality: true, quality: 7 }, store('settings') || {});
function saveSettings() { store('settings', SETTINGS); }
var Sound = {
  play: function (name, opt) {
    opt = opt || {};
    var a = SND[name]; if (!a) return null;
    try {
      var c = a.cloneNode();
      c.volume = clamp((opt.vol == null ? 0.8 : opt.vol) * SETTINGS.volume, 0, 1);
      if (opt.rate) c.playbackRate = opt.rate;
      var p = c.play(); if (p && p.catch) p.catch(function () {});
      return c;
    } catch (e) { return null; }
  },
  loops: {},
  loop: function (key, name, on, vol, rate) {
    var L = this.loops[key];
    if (on) {
      if (!SND[name]) return;
      if (!L) { L = this.loops[key] = SND[name].cloneNode(); L.loop = true; }
      L.volume = clamp((vol == null ? 0.6 : vol) * SETTINGS.volume, 0, 1);
      if (rate) L.playbackRate = rate;
      if (L.paused) { var p = L.play(); if (p && p.catch) p.catch(function () {}); }
    } else if (L && !L.paused) { L.pause(); L.currentTime = 0; }
  },
  stopAll: function () { for (var k in this.loops) this.loop(k, null, false); }
};

/* ---------- boot: load every asset the client uses from the Studio content folder ---------- */
function loadAsset(path) {
  return new Promise(function (res) {
    var done = false, finish = function (ok) { if (done) return; done = true; clearTimeout(to); res(ok); };
    var to = setTimeout(function () { finish(false); }, 6000);
    if (/\.(mp3|wav|ogg)$/i.test(path)) {
      var a = new Audio(); a.preload = 'auto';
      a.addEventListener('canplaythrough', function () { SND[path.split('/').pop().replace(/\.(mp3|wav|ogg)$/i, '')] = a; finish(true); }, { once: true });
      a.addEventListener('error', function () { finish(false); }, { once: true });
      a.src = Assets.url(path); a.load();
    } else if (/\.(dds|mesh|font|tex)$/i.test(path)) {      // .tex = the sky pictures (DDS inside)
      var base = path.indexOf('PlatformContent/') === 0 ? PLATFORM : CONTENT, rel = path.replace(/^PlatformContent\/pc\//, '');
      Assets.bytes(rel, base).then(function () { finish(true); }, function () { finish(false); });
    } else {
      var i = new Image(); i.onload = function () { finish(true); }; i.onerror = function () { finish(false); }; i.src = Assets.url(path);
    }
  });
}
/* on a website (phones, GitHub Pages) there's no client folder to read: play with stand-ins instead of
   listing 250 missing files */
var NO_CONTENT = /^https?:/.test(location.protocol) && !CFG.contentUrl;     // (no content pack either: set again once it's read)
function bootAssets() {
  if (window.Pack && Pack.has) log('Using your content pack (' + Pack.count + ' files)', 'i');
  if (NO_CONTENT) {
    log('Web version: no client content folder and no content pack loaded, so textures are drawn and there are no sounds. Load Cartblox content.zip in Settings on the website for the real ones.', 'i');
    $('bootCount').textContent = '0/0'; $('bootFill').style.width = '100%';
    return Promise.resolve();
  }
  var total = ASSET_LIST.length, n = 0, bad = 0, q = ASSET_LIST.slice();
  $('bootCount').textContent = '0/' + total;
  log('Loading ' + total + ' assets from ' + decodeURIComponent(CONTENT), 'i');
  function worker() {
    if (!q.length) return Promise.resolve();
    var p = q.shift();
    $('bootFile').textContent = 'rbxasset://' + p.replace(/^PlatformContent\/pc\//, '');
    return loadAsset(p).then(function (ok) {
      n++; if (!ok) { bad++; log('Failed to load rbxasset://' + p, 'w'); }
      $('bootCount').textContent = n + '/' + total;
      $('bootFill').style.width = (n / total * 100) + '%';
      if (bad) $('bootMissing').textContent = bad + ' asset' + (bad > 1 ? 's' : '') + ' could not be found';
      return new Promise(function (r) { setTimeout(r, 6); }).then(worker);
    });
  }
  return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
    log('Loaded ' + (total - bad) + '/' + total + ' assets', bad ? 'w' : 'i');
    if (bad === total) log('Could not reach the content folder. Check ContentFolder in cartblox.ini and run CartbloxPlayer.exe once.', 'e');
  });
}

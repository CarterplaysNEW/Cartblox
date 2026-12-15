/* ================= the content pack: your Roblox client files, in the browser =================
   Roblox's own textures, sounds and fonts can't go on GitHub, so the website and phones can't fetch them. Instead
   you load "Cartblox content.zip" (made from your own client folders by CartbloxPlayer.exe or Claude) once on each
   device; it's kept in the browser (IndexedDB) and the game reads the real files from it.
   In the zip: content/... (2015 client content), platform/... (PlatformContent/pc), content2020/... (2020 client). */
var Pack = (function () {
  var DB = 'cartblox-pack', urls = {}, P = { has: false, count: 0, ready: null };
  var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', ttf: 'font/ttf', otf: 'font/otf' };
  function open() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser can\'t store files'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('files'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('IndexedDB')); };
    });
  }
  P.load = function () {
    return open().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('files', 'readonly'), st = tx.objectStore('files'), rk = st.getAllKeys(), rv = st.getAll();
        tx.oncomplete = function () {
          rk.result.forEach(function (k, i) { urls[k] = URL.createObjectURL(rv.result[i]); });
          P.count = rk.result.length; P.has = P.count > 0; res(P.count);
        };
        tx.onerror = function () { res(0); };
      });
    }).catch(function () { return 0; });
  };
  /* root: 'content/', 'platform/' or 'content2020/'; path: like textures/face.png */
  P.url = function (root, path) { return urls[(root + path).toLowerCase()] || null; };
  P.clear = function () {
    return open().then(function (db) { return new Promise(function (res) { var tx = db.transaction('files', 'readwrite'); tx.objectStore('files').clear(); tx.oncomplete = function () { urls = {}; P.has = false; P.count = 0; res(); }; }); });
  };
  /* read a .zip (stored or deflated entries) and keep every file */
  P.install = function (file, progress) {
    return file.arrayBuffer().then(function (buf) {
      var dv = new DataView(buf), e = buf.byteLength - 22;
      while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
      if (e < 0) throw new Error('That isn\'t a zip file');
      var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), list = [];
      for (var i = 0; i < n; i++) {
        var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
        var name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl)).replace(/\\/g, '/');
        p += 46 + nl + xl + cl;
        if (/\/$/.test(name) || !/^(content|platform|content2020)\//i.test(name)) continue;
        var start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
        list.push({ name: name.toLowerCase(), method: method, data: new Uint8Array(buf, start, csize) });
      }
      if (!list.length) throw new Error('No Roblox files in that zip (it should have content/ and platform/ folders)');
      return open().then(function (db) {
        var done = 0;
        function one(it) {
          var ext = (it.name.split('.').pop() || '').toLowerCase(), type = MIME[ext] || 'application/octet-stream';
          var blob = new Blob([it.data], { type: type });
          var get = it.method === 8 ? new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Blob([b], { type: type }); }) : Promise.resolve(blob);
          return get.then(function (b) {
            return new Promise(function (res, rej) { var tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(b, it.name); tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; });
          }).then(function () { done++; if (progress) progress(done, list.length); });
        }
        return list.reduce(function (pr, it) { return pr.then(function () { return one(it); }); }, Promise.resolve()).then(function () { return list.length; });
      });
    });
  };
  P.ready = P.load();
  return P;
})();

/* ================= body types: Classic, Robloxian 2.0, Man and Woman =================
   The 2015 packages (Robloxian 2.0 from 2010, Man and Woman from 2014) were meshes on the same R6 rig: same joints,
   same 2x2x1 torso and 1x2x1 limbs, just different shapes. These are drawn from a few slices each (width, depth and
   corner roundness at a height), joined up into a smooth body part. Used by the game and the website. */
var BODY_TYPES = [['classic', 'Classic'], ['robloxian2', 'Robloxian 2.0'], ['man', 'Man'], ['woman', 'Woman']];
var BodyShapes = {
  // [y, width, depth, corner radius]; y goes from -1 (bottom) to 1 (top) of the part
  SLICES: {
    robloxian2: {
      torso: [[-1, 1.86, 0.94, 0.2], [0.72, 2.0, 1.0, 0.24], [0.9, 1.94, 0.96, 0.3], [1, 1.66, 0.84, 0.3]],
      arm: [[-1, 0.84, 0.84, 0.3], [-0.86, 0.95, 0.95, 0.36], [0.86, 0.98, 0.98, 0.36], [1, 0.86, 0.86, 0.34]],
      leg: [[-1, 0.94, 0.94, 0.2], [0.94, 0.98, 0.98, 0.24], [1, 0.9, 0.9, 0.24]]
    },
    man: {
      torso: [[-1, 1.62, 0.86, 0.14], [-0.45, 1.7, 0.92, 0.16], [0.45, 2.0, 1.0, 0.2], [0.84, 2.02, 1.0, 0.26], [1, 1.56, 0.8, 0.3]],
      arm: [[-1, 0.78, 0.8, 0.3], [-0.82, 0.88, 0.9, 0.34], [0.6, 1.0, 0.98, 0.34], [0.86, 1.0, 1.0, 0.34], [1, 0.8, 0.84, 0.34]],
      leg: [[-1, 0.96, 1.02, 0.12], [-0.2, 0.92, 0.98, 0.16], [0.9, 1.0, 1.0, 0.16], [1, 0.92, 0.94, 0.16]]
    },
    woman: {
      torso: [[-1, 1.78, 0.88, 0.22], [-0.6, 1.66, 0.84, 0.24], [-0.15, 1.36, 0.76, 0.24], [0.4, 1.58, 0.86, 0.26], [0.82, 1.7, 0.84, 0.28], [1, 1.28, 0.68, 0.3]],
      arm: [[-1, 0.6, 0.64, 0.28], [-0.82, 0.7, 0.74, 0.32], [0.7, 0.8, 0.84, 0.36], [0.9, 0.78, 0.82, 0.36], [1, 0.6, 0.66, 0.3]],
      leg: [[-1, 0.74, 0.86, 0.22], [-0.3, 0.8, 0.88, 0.26], [0.6, 0.9, 0.94, 0.26], [1, 0.92, 0.94, 0.24]]
    }
  },
  // narrow shoulders: the Woman's arms sit a little closer to her body (the rig doesn't move, only the mesh)
  ARM_IN: { woman: 0.16, man: 0, robloxian2: 0.02 },
  cache: {},
  /* part: torso, leftarm, rightarm, leftleg, rightleg. Returns null for Classic (use the normal meshes/boxes). */
  geo: function (type, part) {
    var S = BodyShapes.SLICES[type];
    if (!S) return null;
    var k = type + '/' + part;
    if (BodyShapes.cache[k]) return BodyShapes.cache[k];
    var kind = part === 'torso' ? 'torso' : part.indexOf('arm') >= 0 ? 'arm' : 'leg';
    var dx = kind === 'arm' ? (part === 'leftarm' ? -1 : 1) * (BodyShapes.ARM_IN[type] || 0) : 0;
    return (BodyShapes.cache[k] = BodyShapes.loft(S[kind], dx));
  },
  /* join rounded rectangles stacked along Y into one closed, smooth mesh */
  loft: function (slices, dx) {
    var SEG = 5, ring = [], pos = [], idx = [];
    function rr(w, d, r) {
      var pts = [], hw = w / 2, hd = d / 2; r = Math.min(r, hw, hd);
      var cs = [[hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI], [hw - r, -hd + r, Math.PI * 1.5]];
      cs.forEach(function (c) { for (var i = 0; i <= SEG; i++) { var a = c[2] + i / SEG * Math.PI / 2; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } });
      return pts;
    }
    slices.forEach(function (s) { ring.push({ y: s[0], p: rr(s[1], s[2], s[3]) }); });
    var n = ring[0].p.length;
    ring.forEach(function (r) { r.p.forEach(function (q) { pos.push(q[0] + dx, r.y, q[1]); }); });
    for (var j = 0; j < ring.length - 1; j++) for (var i = 0; i < n; i++) {
      var a = j * n + i, b = j * n + (i + 1) % n, c = (j + 1) * n + i, d = (j + 1) * n + (i + 1) % n;
      idx.push(a, c, b, b, c, d);
    }
    // flat caps
    var bot = pos.length / 3; pos.push(dx, ring[0].y, 0);
    var top = pos.length / 3; pos.push(dx, ring[ring.length - 1].y, 0);
    var last = (ring.length - 1) * n;
    for (i = 0; i < n; i++) { idx.push(bot, i, (i + 1) % n); idx.push(top, last + (i + 1) % n, last + i); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
};

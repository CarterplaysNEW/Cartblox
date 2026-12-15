/* Cartblox places. One definition feeds the game client, the website and the Studio .rbxlx files. */
(function (root) {
  // Classic BrickColor palette: name -> [id, r, g, b]
  var BC = {
    'White': [1, 242, 243, 243], 'Grey': [2, 161, 165, 162], 'Light yellow': [3, 249, 233, 153],
    'Brick yellow': [5, 215, 197, 154], 'Light reddish violet': [9, 232, 186, 200], 'Pastel Blue': [11, 128, 187, 219],
    'Nougat': [18, 204, 142, 105], 'Bright red': [21, 196, 40, 28], 'Bright blue': [23, 13, 105, 172],
    'Bright yellow': [24, 245, 205, 48], 'Black': [26, 27, 42, 53], 'Dark green': [28, 40, 127, 71],
    'Bright green': [37, 75, 151, 75], 'Light blue': [45, 180, 210, 228], 'Medium blue': [102, 110, 153, 202],
    'Bright violet': [104, 107, 50, 124], 'Bright orange': [106, 218, 133, 65], 'Br. yellowish green': [119, 164, 189, 71],
    'Light orange': [125, 234, 184, 146], 'Earth green': [141, 39, 70, 45], 'Sand green': [151, 120, 144, 130],
    'Reddish brown': [192, 105, 64, 40], 'Medium stone grey': [194, 163, 162, 165], 'Dark stone grey': [199, 99, 95, 98],
    'Brown': [217, 124, 92, 70], 'Cool yellow': [226, 253, 234, 141], 'Institutional white': [1001, 248, 248, 248],
    'Really black': [1003, 17, 17, 17], 'Really red': [1004, 255, 0, 0], 'Deep orange': [1005, 255, 176, 0],
    'New Yeller': [1009, 255, 255, 0], 'Really blue': [1010, 0, 0, 255], 'Navy blue': [1011, 0, 32, 96],
    'Cyan': [1019, 4, 175, 236], 'Lime green': [1020, 0, 255, 0], 'Teal': [1018, 18, 238, 212],
    'Toothpaste': [1019, 0, 255, 255], 'Hot pink': [1032, 255, 0, 191], 'Royal purple': [1031, 98, 37, 209],
    'Neon orange': [1005, 255, 176, 0], 'Sand blue': [135, 116, 134, 157]
  };

  function Builder(seed) {
    var s = seed || 1;
    var B = {
      parts: [],
      bots: [],
      rnd: function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; },
      pick: function (arr) { return arr[Math.floor(B.rnd() * arr.length)]; },
      part: function (o) {
        var p = {
          shape: 'Block', c: 'Medium stone grey', top: 'Studs', bottom: 'Inlet', canCollide: true,
          transparency: 0, rotY: 0, name: 'Part'
        };
        for (var k in o) p[k] = o[k];
        if (p.shape === 'Wedge' && !p.rise) p.rise = '+z';
        B.parts.push(p);
        return p;
      },
      baseplate: function (c, size) {
        size = size || 512;
        return B.part({ name: 'Baseplate', p: [0, -10, 0], s: [size, 20, size], c: c || 'Dark stone grey', bottom: 'Smooth', locked: true });
      },
      spawn: function (p, o) {
        o = o || {};
        return B.part({ name: 'SpawnLocation', shape: 'Spawn', p: p, s: o.s || [12, 1, 12], c: o.c || 'Medium stone grey', team: o.team || null, duration: o.duration == null ? 10 : o.duration, checkpoint: o.checkpoint });
      },
      truss: function (p, h, o) {
        o = o || {};
        return B.part({ name: 'Truss', shape: 'Truss', p: [p[0], p[1] + h / 2, p[2]], s: [2, h, 2], c: o.c || 'Medium stone grey', top: 'Smooth', bottom: 'Smooth' });
      },
      brickWall: function (x0, y0, z, cols, rows, c, o) {
        // classic 4x1.2x2 bricks, staggered rows
        o = o || {};
        for (var r = 0; r < rows; r++) {
          var off = (r % 2) ? 2 : 0;
          for (var i = 0; i < cols; i++) {
            var x = x0 + i * 4 + off;
            if (o.door && x > o.door[0] && x < o.door[1] && r < o.door[2]) continue;
            B.part({ name: 'Brick', p: [x, y0 + 0.6 + r * 1.2, z], s: [4, 1.2, 2], c: (o.colors ? B.pick(o.colors) : c), breakable: true });
          }
        }
      },
      tree: function (x, z, h, y0) {
        y0 = y0 || 0; h = h || 10;
        B.part({ name: 'Trunk', p: [x, y0 + h / 2, z], s: [2, h, 2], c: 'Reddish brown', top: 'Smooth' });
        B.part({ name: 'Leaves', p: [x, y0 + h + 2, z], s: [9, 5, 9], c: 'Dark green' });
        B.part({ name: 'Leaves', p: [x, y0 + h + 5.5, z], s: [5, 2, 5], c: 'Dark green' });
      },
      bot: function (o) { B.bots.push(o); }
    };
    return B;
  }

  var PLACES = [
    {
      id: 1, year: 2015, name: "Carter's 2015 Place", creator: 'mephone4s', genre: 'Adventure',
      desc: "My first place!! get to the gold pad on top of the tower to win. dont touch the lava lol. theres also a house and some bricks you can push around",
      visits: 15420, favorites: 734, created: '3/14/2015', updated: '11/2/2015', maxPlayers: 12,
      lighting: { clock: 14, brightness: 1, outdoor: [127, 127, 127], ambient: [0, 0, 0] },
      leaderstats: ['Wins'], tools: [],
      hint: 'Get to the gold pad on top of the tower to win!',
      thumbCam: { pos: [-38, 34, 52], look: [30, 6, -14] },
      build: function (B) {
        B.baseplate('Bright green');
        B.spawn([0, 0.5, 0]);
        B.part({ name: 'Sign', p: [0, 5, -12], s: [10, 5, 1], c: 'White', sign: { text: "Carter's Place", sub: 'welcome!! :D', color: '#c4281c' } });
        B.part({ name: 'SignPost', p: [-4, 1.25, -12], s: [1, 2.5, 1], c: 'Reddish brown', top: 'Smooth' });
        B.part({ name: 'SignPost', p: [4, 1.25, -12], s: [1, 2.5, 1], c: 'Reddish brown', top: 'Smooth' });
        // pushable brick pile
        var cols = ['Bright red', 'Bright blue', 'Bright yellow', 'Bright green', 'Bright orange', 'Bright violet', 'White'];
        for (var i = 0; i < 18; i++) {
          B.part({ name: 'Brick', p: [-26 + (i % 6) * 4.2, 0.6 + Math.floor(i / 6) * 1.2, 22 + (i % 2) * 2.1], s: [4, 1.2, 2], c: cols[i % cols.length], unanchored: true });
        }
        // obby over lava
        B.part({ name: 'Lava', p: [40, 0.2, -12], s: [48, 0.4, 44], c: 'Really red', kill: true, top: 'Smooth', bottom: 'Smooth', fx: 'lava' });
        var obby = [[18, 1, 0, 'Bright blue'], [26, 2.5, 4, 'Bright yellow'], [33, 4, 0, 'Bright green'], [40, 5.5, -5, 'Bright red'],
          [46, 7, -12, 'Bright blue'], [46, 8.5, -21, 'Bright yellow'], [53, 10, -27, 'Bright green'], [61, 11.5, -27, 'Bright violet']];
        obby.forEach(function (o) { B.part({ name: 'ObbyPad', p: [o[0], o[1], o[2]], s: [5, 1, 5], c: o[3] }); });
        // tower
        B.part({ name: 'Tower', p: [74, 12, -27], s: [12, 24, 12], c: 'Dark stone grey' });
        B.truss([67, 0, -27], 24);
        B.part({ name: 'Ledge', p: [74, 24.5, -27], s: [12, 1, 12], c: 'Medium stone grey' });
        // a brick ladder up the south side: rungs with gaps between them, climbable like in 2015
        for (var r = 0; r < 16; r++) B.part({ name: 'Rung', p: [74, 1.6 + r * 1.5, -20.5], s: [3, 0.4, 1], c: 'Reddish brown', top: 'Smooth' });
        var steps = [[80, 27, -22], [82, 29.5, -14], [76, 32, -9], [69, 34.5, -12], [66, 37, -20]];
        steps.forEach(function (s, i) { B.part({ name: 'Step', p: s, s: [4, 1, 4], c: cols[i] }); });
        B.part({ name: 'WinPad', p: [74, 39, -27], s: [8, 1, 8], c: 'New Yeller', win: true, fx: 'sparkles' });
        // house
        var hx = -40, hz = -32;
        B.part({ name: 'Floor', p: [hx, 0.5, hz], s: [22, 1, 18], c: 'Reddish brown' });
        B.part({ name: 'Wall', p: [hx, 6, hz - 8.5], s: [22, 10, 1], c: 'Brick yellow' });
        B.part({ name: 'Wall', p: [hx - 10.5, 6, hz], s: [1, 10, 16], c: 'Brick yellow' });
        B.part({ name: 'Wall', p: [hx + 10.5, 6, hz], s: [1, 10, 16], c: 'Brick yellow' });
        B.part({ name: 'Wall', p: [hx - 7, 6, hz + 8.5], s: [8, 10, 1], c: 'Brick yellow' });
        B.part({ name: 'Wall', p: [hx + 7, 6, hz + 8.5], s: [8, 10, 1], c: 'Brick yellow' });
        B.part({ name: 'Wall', p: [hx, 9, hz + 8.5], s: [6, 4, 1], c: 'Brick yellow' });
        B.part({ name: 'Roof', shape: 'Wedge', p: [hx, 13.5, hz - 5], s: [24, 4, 10], c: 'Bright red', rise: '+z' });
        B.part({ name: 'Roof', shape: 'Wedge', p: [hx, 13.5, hz + 5], s: [24, 4, 10], c: 'Bright red', rise: '-z' });
        B.part({ name: 'Ceiling', p: [hx, 11.25, hz], s: [22, 0.5, 18], c: 'Brick yellow', top: 'Smooth' });
        B.part({ name: 'Table', p: [hx + 3, 2.5, hz - 2], s: [6, 0.6, 4], c: 'Brown' });
        B.part({ name: 'TableLeg', p: [hx + 3, 1.6, hz - 2], s: [1, 1.2, 1], c: 'Brown' });
        B.part({ name: 'Chair', p: [hx - 1.5, 1.6, hz - 2], s: [2, 1.2, 2], c: 'Bright blue' });
        // trees
        [[-70, 30], [-60, 60], [-90, -10], [30, 70], [60, 55], [100, 20], [-20, -80], [20, -90], [110, -70]].forEach(function (t) { B.tree(t[0], t[1], 10); });
      }
    },
    {
      id: 2, year: 2015, name: 'Baseplate', creator: 'mephone4s', genre: 'All Genres',
      desc: 'The classic Studio baseplate template. Nothing here but you and a whole lot of studs.',
      visits: 2210, favorites: 88, created: '1/2/2015', updated: '1/2/2015', maxPlayers: 6,
      lighting: { clock: 14, brightness: 1, outdoor: [127, 127, 127], ambient: [0, 0, 0] },
      leaderstats: [], tools: [],
      thumbCam: { pos: [-22, 12, 26], look: [0, 1, 0] },
      build: function (B) {
        B.baseplate('Dark stone grey');
        B.spawn([0, 0.5, 0]);
      }
    },
    {
      id: 3, year: 2015, name: 'Brick Battle 2015', creator: 'mephone4s', genre: 'Fighting',
      desc: 'Classic brick battle! Red vs Blue. Grab your sword, rocket launcher and slingshot and blow up the other team\'s fort. Watch out for the Guests.',
      visits: 48311, favorites: 2290, created: '6/20/2015', updated: '12/1/2015', maxPlayers: 16,
      lighting: { clock: 14.5, brightness: 1, outdoor: [127, 127, 127], ambient: [0, 0, 0] },
      leaderstats: ['KOs', 'WOs'], tools: ['Sword', 'Rocket Launcher', 'Slingshot'],
      teams: [{ name: 'Blue Team', c: 'Bright blue' }, { name: 'Red Team', c: 'Bright red' }],
      myTeam: 'Bright blue',
      hint: 'Red vs Blue! 1, 2, 3 to pick a weapon. Click to attack.',
      thumbCam: { pos: [52, 30, 74], look: [0, 4, 0] },
      build: function (B) {
        B.baseplate('Bright green');
        ['Bright blue', 'Bright red'].forEach(function (team, ti) {
          var sz = ti === 0 ? 1 : -1, zb = 70 * sz;
          B.part({ name: 'BaseFloor', p: [0, 0.5, zb], s: [44, 1, 30], c: team });
          B.spawn([0, 1.5, zb + 8 * sz], { team: team, c: team, duration: 6 });
          // front wall with doorway
          B.brickWall(-20, 1, zb - 14 * sz, 11, 7, team, { door: [-5, 5, 4] });
          // towers
          [-18, 18].forEach(function (tx) {
            for (var y = 0; y < 12; y++) B.part({ name: 'TowerBrick', p: [tx, 1.6 + y * 1.2, zb - 9 * sz], s: [4, 1.2, 4], c: y % 2 ? team : 'Medium stone grey', breakable: true });
          });
          B.part({ name: 'FlagPole', p: [-26, 8.5, zb], s: [0.4, 17, 0.4], c: 'White', top: 'Smooth' });
          B.part({ name: 'Flag', p: [-23.4, 15, zb], s: [5, 3, 0.2], c: team, top: 'Smooth', canCollide: false });
        });
        // cover walls in the middle
        B.brickWall(-26, 0, 14, 4, 4, 'Medium stone grey');
        B.brickWall(12, 0, -14, 4, 4, 'Medium stone grey');
        B.brickWall(-8, 0, 0, 5, 3, 'Brick yellow');
        [[-60, 30], [60, -30], [-70, -60], [70, 60]].forEach(function (t) { B.tree(t[0], t[1], 9); });
        var names = ['Guest 2731', 'Guest 9104', 'Guest 4402', 'Guest 1857'];
        names.forEach(function (n, i) { B.bot({ name: n, team: 'Bright red', p: [-12 + i * 8, 3, -78], ai: 'fight', tool: 'Sword' }); });
      }
    },
    {
      id: 4, year: 2015, name: 'Mega Fun Obby', creator: 'mephone4s', genre: 'Adventure',
      desc: '12 stages of pure obby. Checkpoints save your progress. The floor is lava. Spinners, moving platforms, trusses and more!!',
      visits: 30876, favorites: 1504, created: '8/8/2015', updated: '11/29/2015', maxPlayers: 20,
      lighting: { clock: 13, brightness: 1, outdoor: [127, 127, 127], ambient: [0, 0, 0] },
      leaderstats: ['Stage'], tools: [], faceYaw: Math.PI / 2,
      hint: 'Get to the end! Green pads are checkpoints.',
      thumbCam: { pos: [-14, 36, 40], look: [40, 12, 0] },
      build: function (B) {
        var cols = ['Bright red', 'Bright blue', 'Bright yellow', 'Bright green', 'Bright orange', 'Bright violet', 'Cyan', 'Hot pink'];
        B.part({ name: 'LavaFloor', p: [120, -0.5, 0], s: [512, 1, 160], c: 'Really red', kill: true, top: 'Smooth', bottom: 'Smooth', fx: 'lava' });
        B.spawn([0, 10, 0], { checkpoint: 1 });
        var x = 8, y = 10, stage = 1;
        function cp() { stage++; B.part({ name: 'Checkpoint', p: [x + 4, y, 0], s: [8, 1, 8], c: 'Lime green', checkpoint: stage, top: 'Studs' }); x += 8; }
        // 1 simple jumps
        for (var i = 0; i < 4; i++) { x += 4; B.part({ name: 'Jump', p: [x + 2.5, y, 0], s: [5, 1, 5], c: cols[i] }); x += 5; }
        x += 4; cp();
        // 2 kill strips
        B.part({ name: 'Floor', p: [x + 12, y, 0], s: [24, 1, 10], c: 'White' });
        for (i = 0; i < 4; i++) B.part({ name: 'KillBrick', p: [x + 4 + i * 5.5, y + 0.6, 0], s: [1.5, 0.2, 10], c: 'Really red', kill: true, top: 'Smooth' });
        x += 24; cp();
        // 3 truss climb
        B.part({ name: 'Wall', p: [x + 2, y + 8, 0], s: [4, 16, 10], c: 'Dark stone grey' });
        B.truss([x - 1, y + 0.5, 0], 16);
        x += 4; y += 16; cp();
        // 4 thin beam
        B.part({ name: 'Beam', p: [x + 11, y, 0], s: [22, 1, 1], c: 'Bright yellow' });
        x += 22; cp();
        // 5 spinner
        B.part({ name: 'SpinFloor', p: [x + 11, y, 0], s: [22, 1, 22], c: 'Medium stone grey' });
        B.part({ name: 'SpinnerHub', p: [x + 11, y + 1.5, 0], s: [2, 2, 2], c: 'Really black', canCollide: false });
        B.part({ name: 'Spinner', p: [x + 11, y + 1.5, 0], s: [20, 1, 1], c: 'Really red', kill: true, spin: { speed: 2 }, canCollide: false, top: 'Smooth' });
        x += 22; cp();
        // 6 moving platform
        B.part({ name: 'Mover', p: [x + 4, y, 0], s: [6, 1, 6], c: 'Bright blue', move: { d: [22, 0, 0], t: 5 } });
        x += 34; cp();
        // 7 wedge ramps
        B.part({ name: 'Ramp', shape: 'Wedge', p: [x + 5, y + 2.5, 0], s: [8, 5, 10], c: 'Bright orange', rise: '+x' });
        B.part({ name: 'RampTop', p: [x + 13, y + 4.5, 0], s: [6, 1, 8], c: 'Bright orange' });
        B.part({ name: 'Ramp', shape: 'Wedge', p: [x + 21, y + 2.5, 0], s: [8, 5, 10], c: 'Bright orange', rise: '-x' });
        B.part({ name: 'RampBase', p: [x + 13, y, 0], s: [26, 1, 10], c: 'Brick yellow' });
        x += 26; cp();
        // 8 staircase jumps up
        for (i = 0; i < 5; i++) { x += 3; y += 3; B.part({ name: 'Stair', p: [x + 2, y, (i % 2 ? 3 : -3)], s: [4, 1, 4], c: cols[i + 2] }); x += 4; }
        x += 3; cp();
        // 9 tightrope pair
        B.part({ name: 'Rope', p: [x + 12, y, -1.5], s: [24, 0.6, 0.6], c: 'Black' });
        B.part({ name: 'Rope', p: [x + 12, y, 1.5], s: [24, 0.6, 0.6], c: 'Black' });
        B.part({ name: 'Rest', p: [x + 12, y, 0], s: [3, 1, 4], c: 'White' });
        x += 24; cp();
        // 10 truss tower
        B.part({ name: 'Tower', p: [x + 3, y + 10, 0], s: [6, 20, 6], c: 'Sand blue' });
        B.truss([x - 1, y + 0.5, 0], 20);
        x += 6; y += 20; cp();
        // 11 lava wall with a low gap
        B.part({ name: 'Floor', p: [x + 10, y, 0], s: [20, 1, 10], c: 'White' });
        B.part({ name: 'LavaWall', p: [x + 10, y + 6.5, -2], s: [1, 12, 6], c: 'Really red', kill: true });
        B.part({ name: 'LavaStrip', p: [x + 10, y + 0.7, 3], s: [1, 0.4, 4], c: 'Really red', kill: true, top: 'Smooth' });
        x += 20; cp();
        // 12 the end
        x += 4;
        B.part({ name: 'Finish', p: [x + 10, y, 0], s: [20, 1, 20], c: 'Institutional white' });
        B.part({ name: 'WinPad', p: [x + 10, y + 0.7, 0], s: [8, 0.4, 8], c: 'New Yeller', win: true, fx: 'sparkles', top: 'Smooth' });
        B.part({ name: 'Sign', p: [x + 19.5, y + 5, 0], s: [1, 6, 14], c: 'White', sign: { text: 'YOU WIN!', sub: 'thanks 4 playing', color: '#02b757', face: '-x' } });
      }
    },
    {
      id: 5, year: 2015, name: 'Sunset Island Hangout', creator: 'mephone4s', genre: 'Town and City',
      desc: 'chill on the beach at sunset. swim in the water, sit by the campfire, make friends :)',
      visits: 9007, favorites: 612, created: '7/4/2015', updated: '10/18/2015', maxPlayers: 30,
      lighting: { clock: 17.65, brightness: 1, outdoor: [140, 110, 100], ambient: [20, 10, 0], sunColor: [255, 170, 110], skyTint: [1.0, 0.72, 0.58] },
      leaderstats: [], tools: [], water: true,
      thumbCam: { pos: [-40, 18, 42], look: [4, 2, -2] },
      build: function (B) {
        B.part({ name: 'Water', p: [0, -6, 0], s: [700, 12, 700], c: 'Bright blue', water: true, canCollide: false, transparency: 0.3, top: 'Smooth', bottom: 'Smooth' });
        B.part({ name: 'SeaFloor', p: [0, -13, 0], s: [700, 2, 700], c: 'Brick yellow', top: 'Smooth' });
        B.part({ name: 'Island', p: [0, -1.5, 0], s: [70, 4, 56], c: 'Cool yellow', top: 'Smooth' });
        B.part({ name: 'Island', p: [-6, 1, -6], s: [44, 1, 36], c: 'Cool yellow', top: 'Smooth' });
        B.part({ name: 'Grass', p: [-10, 1.6, -10], s: [26, 0.2, 18], c: 'Bright green', top: 'Smooth' });
        B.spawn([0, 1.5, 6]);
        // palm trees
        [[-26, -18], [22, -16], [26, 14], [-24, 16], [-10, -20]].forEach(function (t, i) {
          var h = 13 + (i % 3) * 2;
          B.part({ name: 'PalmTrunk', p: [t[0], 1.5 + h / 2, t[1]], s: [1.6, h, 1.6], c: 'Brown', top: 'Smooth' });
          for (var k = 0; k < 4; k++) B.part({ name: 'Leaf', p: [t[0] + Math.cos(k * 1.57) * 3, 1.6 + h, t[1] + Math.sin(k * 1.57) * 3], s: [6, 0.4, 2.2], c: 'Bright green', canCollide: false, rot: [0, -k * 90, 18], top: 'Smooth' });
        });
        // dock
        B.part({ name: 'Dock', p: [18, 0.8, 30], s: [8, 0.8, 30], c: 'Reddish brown', top: 'Smooth' });
        [[15, 18], [21, 18], [15, 30], [21, 30], [15, 42], [21, 42]].forEach(function (d) { B.part({ name: 'Post', p: [d[0], -4, d[1]], s: [1, 9, 1], c: 'Brown', top: 'Smooth' }); });
        // hut
        var hx = -14, hz = -12;
        B.part({ name: 'HutFloor', p: [hx, 2.2, hz], s: [14, 0.6, 12], c: 'Brown', top: 'Smooth' });
        [[hx - 6.5, hz - 5.5], [hx + 6.5, hz - 5.5], [hx - 6.5, hz + 5.5], [hx + 6.5, hz + 5.5]].forEach(function (q) { B.part({ name: 'HutPost', p: [q[0], 5.5, q[1]], s: [1, 6, 1], c: 'Reddish brown', top: 'Smooth' }); });
        B.part({ name: 'HutRoof', shape: 'Wedge', p: [hx, 10, hz - 3.5], s: [16, 3, 7], c: 'Br. yellowish green', rise: '+z' });
        B.part({ name: 'HutRoof', shape: 'Wedge', p: [hx, 10, hz + 3.5], s: [16, 3, 7], c: 'Br. yellowish green', rise: '-z' });
        B.part({ name: 'Counter', p: [hx, 3.6, hz + 3], s: [10, 2.2, 1.6], c: 'Nougat' });
        B.part({ name: 'Sign', p: [hx, 7.9, hz + 6.2], s: [8, 1.6, 0.4], c: 'White', sign: { text: 'SMOOTHIES', color: '#da8541' }, canCollide: false });
        // campfire
        for (var a = 0; a < 6; a++) B.part({ name: 'Stone', p: [6 + Math.cos(a * 1.047) * 2.2, 1.9, -4 + Math.sin(a * 1.047) * 2.2], s: [1.2, 0.8, 1.2], c: 'Dark stone grey', rotY: 0 });
        B.part({ name: 'Logs', p: [6, 1.9, -4], s: [2.2, 0.6, 2.2], c: 'Reddish brown', fx: 'fire', canCollide: false });
        // seats around the fire
        [[6, -9.5], [11.5, -4], [0.5, -4]].forEach(function (s) { B.part({ name: 'Log', p: [s[0], 2, s[1]], s: s[0] === 6 ? [5, 1, 1.6] : [1.6, 1, 5], c: 'Brown', top: 'Smooth' }); });
        // beach ball + towels
        B.part({ name: 'BeachBall', shape: 'Ball', p: [12, 3, 10], s: [2.5, 2.5, 2.5], c: 'Bright red', unanchored: true, top: 'Smooth', bottom: 'Smooth' });
        B.part({ name: 'Towel', p: [-6, 0.6, 18], s: [3, 0.1, 6], c: 'Bright blue', top: 'Smooth', canCollide: false });
        B.part({ name: 'Towel', p: [-1, 0.6, 18], s: [3, 0.1, 6], c: 'Hot pink', top: 'Smooth', canCollide: false });
        // a little islet
        B.part({ name: 'Islet', p: [70, -1, -50], s: [16, 3, 16], c: 'Cool yellow', top: 'Smooth' });
        B.part({ name: 'PalmTrunk', p: [70, 6, -50], s: [1.4, 11, 1.4], c: 'Brown', top: 'Smooth' });
        B.bot({ name: 'Guest 6620', p: [4, 3, -9], ai: 'idle', chat: ['hi', 'anyone wanna be friends?', 'this place is so chill', 'lol'] });
        B.bot({ name: 'Guest 3175', p: [10, 3, -5], ai: 'idle', chat: ['sup', 'i love sunsets', 'brb', 'cartblox > minecraft'] });
      }
    },
    {
      // runs in the 2020 client: CartbloxPlayer.exe opens it in your 2020 Studio (ver8)
      id: 6, year: 2020, name: 'Baseplate', creator: 'mephone4s', genre: 'All Genres',
      desc: 'The Studio baseplate, 2020 edition. Opens in the Cartblox 2020 client.',
      visits: 312, favorites: 21, created: '6/1/2020', updated: '6/1/2020', maxPlayers: 6,
      lighting: { clock: 14, brightness: 2, outdoor: [128, 128, 128], ambient: [0, 0, 0] },
      leaderstats: [], tools: [],
      thumbCam: { pos: [-22, 12, 26], look: [0, 1, 0] },
      build: function (B) {
        B.baseplate('Dark stone grey');
        B.spawn([0, 0.5, 0]);
      }
    },
    /* places from real .rbxl files (a 2015 place archive): the whole place, scripts and all, runs in the
       client (client/places/rbx<id>.js, made by tools/rbx2json.py). Studio opens the original file. */
    {
      id: 7, year: 2015, rbx: true, name: 'Crossroads', creator: 'ROBLOX', genre: 'Fighting',
      desc: 'The 2006 classic. Four bases around a crossroads, and the old HopperBin tools: rocket launcher, slingshot, wall builder and the build tools. Everything regenerates.',
      visits: 1840, favorites: 133, created: '7/16/2006', updated: '7/16/2006', maxPlayers: 10,
      thumbCam: { pos: [-200, 70, 600], look: [-300, 12, 500] }
    },
    {
      id: 8, year: 2015, rbx: true, name: 'ROBLOX HQ', creator: 'ROBLOX', genre: 'Town and City',
      desc: 'Walk around the ROBLOX headquarters.',
      visits: 966, favorites: 58, created: '1/2/2008', updated: '1/2/2008', maxPlayers: 10,
      thumbCam: { pos: [80, 60, 90], look: [0, 15, 0] }
    },
    {
      id: 9, year: 2015, rbx: true, name: "Person299's Minigames", creator: 'Person299', genre: 'All Genres',
      desc: 'A lobby full of minigames, with Person299\'s admin commands built in.',
      visits: 721, favorites: 40, created: '3/9/2009', updated: '3/9/2009', maxPlayers: 10,
      thumbCam: { pos: [34, 122, 44], look: [0, 104, 0] }
    },
    {
      id: 10, year: 2020, rbx: true, name: 'Natural Disaster Survival', creator: 'Stickmasterluke', genre: 'Adventure',
      desc: 'Survive floods, tsunamis, earthquakes, meteors and more on a random map each round. Runs in the Cartblox 2020 client.',
      visits: 2210, favorites: 188, created: '6/4/2011', updated: '6/4/2011', maxPlayers: 10,
      thumbCam: { pos: [-225, 205, 440], look: [-315, 168, 345] }
    }
  ];

  function build(place) { var B = Builder(place.id * 7919); place.build(B); return B; }
  root.CARTBLOX_BC = BC;
  root.CARTBLOX_PLACES = PLACES;
  root.cartbloxBuild = build;
  if (typeof module !== 'undefined') module.exports = { BC: BC, PLACES: PLACES, build: build };
})(typeof window !== 'undefined' ? window : globalThis);

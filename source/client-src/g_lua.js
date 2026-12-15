/* ================= Lua: the place's scripts, run with Fengari (Lua 5.3 in JavaScript, MIT licence) =================
   Patched to act like the 2015 engine's Lua 5.1 where scripts notice: 10/2 prints "5" (not "5.0"), and
   string.sub(s, 1, 2.6) / math.random(1, n/2) round down instead of erroring. Every script gets its own
   globals (script = itself) on top of the shared ones; wait/spawn/delay and events run as Lua threads. */
var Lua = (function () {
  if (!window.fengari) return null;
  var F = fengari, lua = F.lua, LX = F.lauxlib, LL = F.lualib, S = F.to_luastring, J = F.to_jsstring;
  var REG = lua.LUA_REGISTRYINDEX, MAP = new WeakMap(), L = null, sCache = {};
  function s(k) { return sCache[k] || (sCache[k] = S(k)); }
  var Lua = { now: 0, threads: [], yieldReq: null, errors: 0, scripts: 0 };

  /* ---------- JS values <-> Lua ---------- */
  function typeOf(o) {
    if (o instanceof Inst) return 'Instance';
    if (o instanceof THREE.Vector3) return 'Vector3';
    if (o instanceof THREE.Matrix4) return 'CFrame';
    if (o instanceof THREE.Color) return 'Color3';
    if (o instanceof BCv) return 'BrickColor';
    if (o instanceof U2) return 'UDim2';
    if (o instanceof UDim) return 'UDim';
    if (o instanceof THREE.Vector2) return 'Vector2';
    if (o instanceof RayV) return 'Ray';
    if (o instanceof R3) return 'Region3';
    if (o instanceof EnumItem) return 'EnumItem';
    if (o instanceof RbxSignal) return 'Signal';
    if (o && o.isConn) return 'Connection';
    if (o && o.isEnumType) return 'EnumType';
    if (o && o.isEnums) return 'Enums';
    return null;
  }
  var IDENT = { Instance: 1, EnumItem: 1, Signal: 1, EnumType: 1, Enums: 1, Connection: 1 };
  function pushObj(L, o, t) {
    if (IDENT[t]) {
      if (o.__ref != null) { lua.lua_rawgeti(L, REG, o.__ref); return; }
      var ud = lua.lua_newuserdata(L, 0); MAP.set(ud, o); LX.luaL_setmetatable(L, s(t));
      lua.lua_pushvalue(L, -1); o.__ref = LX.luaL_ref(L, REG);
      return;
    }
    var u = lua.lua_newuserdata(L, 0); MAP.set(u, o); LX.luaL_setmetatable(L, s(t));
  }
  function push(L, v) {
    if (v === undefined || v === null) lua.lua_pushnil(L);
    else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
    else if (typeof v === 'number') { if (Number.isInteger(v) && Math.abs(v) < 9e15) lua.lua_pushinteger(L, v); else lua.lua_pushnumber(L, v); }
    else if (typeof v === 'string') lua.lua_pushstring(L, S(v));
    else if (typeof v === 'function') lua.lua_pushcfunction(L, v.raw ? v : (v.__w || (v.__w = wrap(v))));
    else if (v.luaFnRef != null) lua.lua_rawgeti(L, REG, v.luaFnRef);
    else if (Array.isArray(v)) { lua.lua_createtable(L, v.length, 0); for (var i = 0; i < v.length; i++) { push(L, v[i]); lua.lua_rawseti(L, -2, i + 1); } }
    else {
      var t = typeOf(v);
      if (t) pushObj(L, v, t);
      else { lua.lua_newtable(L); for (var k in v) { push(L, v[k]); lua.lua_setfield(L, -2, s(k)); } }
    }
  }
  function to(L, i) {
    switch (lua.lua_type(L, i)) {
      case lua.LUA_TNIL: case lua.LUA_TNONE: return null;
      case lua.LUA_TBOOLEAN: return lua.lua_toboolean(L, i);
      case lua.LUA_TNUMBER: return lua.lua_tonumber(L, i);
      case lua.LUA_TSTRING: return J(lua.lua_tostring(L, i));
      case lua.LUA_TUSERDATA: return MAP.get(lua.lua_touserdata(L, i)) || null;
      case lua.LUA_TTABLE: {
        var n = lua.lua_rawlen(L, i), out = [];
        for (var k = 1; k <= n; k++) { lua.lua_rawgeti(L, i, k); out.push(to(L, -1)); lua.lua_pop(L, 1); }
        return out;
      }
      case lua.LUA_TFUNCTION: return { luaFn: true, index: i };
    }
    return null;
  }
  function fnRef(L, i) { lua.lua_pushvalue(L, i); return { luaFnRef: LX.luaL_ref(L, REG) }; }
  Lua.unref = function (r) { if (L && r != null) LX.luaL_unref(L, REG, r); };
  function err(L, msg) { return LX.luaL_error(L, S(String(msg).replace(/%/g, '%%'))); }
  /* a JS function as a Lua C function: args in, one result (or {multi: [...]}) out; JS errors become Lua errors */
  function wrap(fn) {
    return function (L) {
      var n = lua.lua_gettop(L), a = [];
      for (var i = 1; i <= n; i++) a.push(to(L, i));
      var r;
      try { r = fn.apply(L, a); }
      catch (e) { if (e instanceof Error) return err(L, e.message); throw e; }
      if (r && r.yielded) return r.yielded;
      if (r && r.multi) { r.multi.forEach(function (v) { push(L, v); }); return r.multi.length; }
      if (r === undefined) return 0;
      push(L, r); return 1;
    };
  }
  Lua.push = push; Lua.to = to;

  /* ---------- threads: scripts, event handlers, spawn/delay; wait() parks them here ---------- */
  function newThread() {
    var co = lua.lua_newthread(L), ref = LX.luaL_ref(L, REG);
    return { co: co, ref: ref, wake: 0 };
  }
  function resume(T, nargs) {
    Lua.yieldReq = null;
    var st = lua.lua_resume(T.co, L, nargs);
    if (st === lua.LUA_YIELD) {
      var q = Lua.yieldReq; Lua.yieldReq = null;
      lua.lua_settop(T.co, 0);
      if (q && q.co === T.co && q.sig) { q.sig.waiting.push(T); return; }
      T.wake = Lua.now + (q && q.co === T.co ? q.t : 0.03);
      Lua.threads.push(T);
      return;
    }
    if (st !== lua.LUA_OK) {
      var msg = lua.lua_type(T.co, -1) === lua.LUA_TSTRING ? J(lua.lua_tostring(T.co, -1)) : 'error';
      Lua.errors++;
      log(msg, 'e');
    }
    LX.luaL_unref(L, REG, T.ref);
  }
  /* run the function on top of L's stack (and the n args above it) as a new thread */
  function spawnTop(nargs) {
    var T = newThread();                      // (kept alive by a registry reference, not on the stack)
    lua.lua_xmove(L, T.co, nargs + 1);
    resume(T, nargs);
  }
  Lua.spawnRef = function (ref, args, delay) {
    if (!L) return;
    var T = newThread();
    lua.lua_rawgeti(T.co, REG, ref);
    (args || []).forEach(function (a) { push(T.co, a); });
    if (delay != null) { T.wake = Lua.now + delay; T.nargs = (args || []).length; Lua.threads.push(T); return; }
    resume(T, (args || []).length);
  };
  Lua.resumeWaiting = function (T, args) { args.forEach(function (a) { push(T.co, a); }); resume(T, args.length); };
  Lua.step = function (now) {
    if (!L) return;
    Lua.now = now;
    var due = [], keep = [];
    for (var i = 0; i < Lua.threads.length; i++) (Lua.threads[i].wake <= now ? due : keep).push(Lua.threads[i]);
    Lua.threads = keep;
    var t0 = performance.now();
    for (i = 0; i < due.length; i++) {
      var T = due[i];
      if (performance.now() - t0 > 40) { Lua.threads.push(T); continue; }      // too much this frame: next frame
      if (T.nargs != null) { var n = T.nargs; T.nargs = null; resume(T, n); continue; }
      var waited = now - (T.since || now);
      lua.lua_pushnumber(T.co, Math.max(0.03, waited)); lua.lua_pushnumber(T.co, now);
      resume(T, 2);
    }
  };
  function lwait(t) {
    var L = this;
    if (!lua.lua_isyieldable(L)) throw new Error('wait() needs a script thread');
    Lua.yieldReq = { co: L, t: Math.max(0.03, +t || 0) };
    var T = null;
    return { yielded: lua.lua_yield(L, 0) };
  }

  /* ---------- running a script ---------- */
  Lua.runScript = function (inst) {
    if (!L || inst.ran) return;
    inst.ran = true;
    var src = inst.get('Source') || '', name = inst.fullName();
    if (!src.trim()) return;
    Lua.scripts++;
    if (LX.luaL_loadbuffer(L, S(src), null, S('=' + name)) !== lua.LUA_OK) { log(J(lua.lua_tostring(L, -1)), 'e'); lua.lua_pop(L, 1); return; }
    lua.lua_newtable(L);                                  // this script's globals
    push(L, inst); lua.lua_setfield(L, -2, s('script'));
    LX.luaL_getmetatable(L, s('ScriptEnv')); lua.lua_setmetatable(L, -2);
    lua.lua_setupvalue(L, -2, 1);
    spawnTop(0);
  };
  /* ModuleScripts: run once, cache what they return */
  Lua.require = function (inst) {
    var L0 = this;
    if (!(inst instanceof Inst) || inst.ClassName !== 'ModuleScript') throw new Error('Attempted to call require with invalid argument(s).');
    if (inst.modRef != null) { return { luaFnRef: inst.modRef }; }
    var src = inst.get('Source') || '';
    if (LX.luaL_loadbuffer(L0, S(src), null, S('=' + inst.fullName())) !== lua.LUA_OK) throw new Error(J(lua.lua_tostring(L0, -1)));
    lua.lua_newtable(L0); push(L0, inst); lua.lua_setfield(L0, -2, s('script'));
    LX.luaL_getmetatable(L0, s('ScriptEnv')); lua.lua_setmetatable(L0, -2);
    lua.lua_setupvalue(L0, -2, 1);
    lua.lua_call(L0, 0, 1);
    inst.modRef = LX.luaL_ref(L0, REG);
    return { luaFnRef: inst.modRef };
  };

  /* ---------- metatables ---------- */
  function meta(name, fields) {
    LX.luaL_newmetatable(L, s(name));
    for (var k in fields) { lua.lua_pushcfunction(L, fields[k]); lua.lua_setfield(L, -2, s(k)); }
    lua.lua_pushstring(L, s(name)); lua.lua_setfield(L, -2, s('__type'));
    lua.lua_pop(L, 1);
  }
  function num(n) { var r = Math.round(n * 1e4) / 1e4; return String(r === 0 ? 0 : r); }
  // members of value types: plain values, or methods (called with :)
  function valueIndex(get) {
    return function (L) {
      var o = MAP.get(lua.lua_touserdata(L, 1)), k = J(lua.lua_tostring(L, 2)), r = get(o, k);
      if (r === undefined) return err(L, k + ' is not a valid member');
      push(L, r); return 1;
    };
  }
  function method(fn) { return function () { var a = Array.prototype.slice.call(arguments); return fn.apply(this, a); }; }
  function arith(fn) { return wrap(function (a, b) { return fn(a, b); }); }
  function cfMul(a, b) {
    if (b instanceof THREE.Matrix4) return new THREE.Matrix4().multiplyMatrices(a, b);
    if (b instanceof THREE.Vector3) return b.clone().applyMatrix4(a);
    throw new Error('bad argument to CFrame *');
  }

  var V3M = {
    Dot: method(function (a, b) { return a.dot(b); }), Cross: method(function (a, b) { return a.clone().cross(b); }),
    Lerp: method(function (a, b, t) { return a.clone().lerp(b, t); }), isClose: method(function (a, b, e) { return a.distanceTo(b) <= (e || 1e-5); }),
    FuzzyEq: method(function (a, b, e) { return a.distanceTo(b) <= (e || 1e-5); }), Angle: method(function (a, b) { return a.angleTo(b); })
  };
  V3M.dot = V3M.Dot; V3M.cross = V3M.Cross; V3M.lerp = V3M.Lerp;
  function v3get(o, k) {
    switch (k) {
      case 'X': case 'x': return o.x; case 'Y': case 'y': return o.y; case 'Z': case 'z': return o.z;
      case 'magnitude': case 'Magnitude': return o.length();
      case 'unit': case 'Unit': return o.lengthSq() ? o.clone().normalize() : new THREE.Vector3();
    }
    return V3M[k];
  }
  var CFM = {
    inverse: method(function (a) { return a.clone().invert(); }),
    toWorldSpace: method(function (a, b) { return cfMul(a, b || new THREE.Matrix4()); }),
    toObjectSpace: method(function (a, b) { return a.clone().invert().multiply(b); }),
    pointToWorldSpace: method(function (a, v) { return v.clone().applyMatrix4(a); }),
    pointToObjectSpace: method(function (a, v) { return v.clone().applyMatrix4(a.clone().invert()); }),
    vectorToWorldSpace: method(function (a, v) { return v.clone().transformDirection(a).multiplyScalar(v.length()); }),
    vectorToObjectSpace: method(function (a, v) { return v.clone().transformDirection(a.clone().invert()).multiplyScalar(v.length()); }),
    components: method(function (a) { var e = a.elements; return { multi: [e[12], e[13], e[14], e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]] }; }),
    toEulerAnglesXYZ: method(function (a) { var r = new THREE.Euler().setFromRotationMatrix(a, 'XYZ'); return { multi: [r.x, r.y, r.z] }; }),
    lerp: method(function (a, b, t) {
      var p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3(), p2 = new THREE.Vector3(), q2 = new THREE.Quaternion();
      a.decompose(p1, q1, s1); b.decompose(p2, q2, s1);
      return new THREE.Matrix4().compose(p1.lerp(p2, t), q1.slerp(q2, t), new THREE.Vector3(1, 1, 1));
    })
  };
  CFM.GetComponents = CFM.components; CFM.Inverse = CFM.inverse; CFM.ToWorldSpace = CFM.toWorldSpace; CFM.ToObjectSpace = CFM.toObjectSpace;
  CFM.PointToWorldSpace = CFM.pointToWorldSpace; CFM.PointToObjectSpace = CFM.pointToObjectSpace; CFM.VectorToWorldSpace = CFM.vectorToWorldSpace;
  CFM.VectorToObjectSpace = CFM.vectorToObjectSpace; CFM.Lerp = CFM.lerp; CFM.ToEulerAnglesXYZ = CFM.toEulerAnglesXYZ;
  function cfget(o, k) {
    var e = o.elements;
    switch (k) {
      case 'p': case 'Position': return new THREE.Vector3(e[12], e[13], e[14]);
      case 'X': case 'x': return e[12]; case 'Y': case 'y': return e[13]; case 'Z': case 'z': return e[14];
      case 'lookVector': case 'LookVector': return cfLook(o); case 'rightVector': case 'RightVector': return cfRight(o); case 'upVector': case 'UpVector': return cfUp(o);
    }
    return CFM[k];
  }

  function buildMetatables() {
    meta('Instance', {
      __index: function (L) {
        var o = MAP.get(lua.lua_touserdata(L, 1)); if (!o) return 0;
        var k = J(lua.lua_tostring(L, 2)), r;
        try { r = RbxAPI.index(o, k); } catch (e) { return err(L, e.message); }
        if (r === RbxAPI.NOPE) return err(L, k + ' is not a valid member of ' + o.ClassName);
        if (r && r.luaMethod) { lua.lua_getglobal(L, s('__rbx')); lua.lua_getfield(L, -1, s(r.luaMethod)); return 1; }
        push(L, r); return 1;
      },
      __newindex: function (L) {
        var o = MAP.get(lua.lua_touserdata(L, 1)), k = J(lua.lua_tostring(L, 2)), v = to(L, 3);
        if (v && v.luaFn) v = fnRef(L, 3);
        try { RbxAPI.set(o, k, v); } catch (e) { return err(L, e.message); }
        return 0;
      },
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S(o ? String(o.P.Name) : 'Instance')); return 1; },
      __eq: function (L) { lua.lua_pushboolean(L, MAP.get(lua.lua_touserdata(L, 1)) === MAP.get(lua.lua_touserdata(L, 2))); return 1; }
    });
    meta('Vector3', {
      __index: valueIndex(v3get),
      __newindex: function (L) { return err(L, 'Vector3 values can\'t be changed'); },
      __add: arith(function (a, b) { return a.clone().add(b); }),
      __sub: arith(function (a, b) { return a.clone().sub(b); }),
      __mul: arith(function (a, b) {
        if (typeof a === 'number') return b.clone().multiplyScalar(a);
        if (typeof b === 'number') return a.clone().multiplyScalar(b);
        return a.clone().multiply(b);
      }),
      __div: arith(function (a, b) { if (typeof b === 'number') return a.clone().divideScalar(b); if (typeof a === 'number') return new THREE.Vector3(a / b.x, a / b.y, a / b.z); return a.clone().divide(b); }),
      __unm: arith(function (a) { return a.clone().negate(); }),
      __eq: function (L) { var a = MAP.get(lua.lua_touserdata(L, 1)), b = MAP.get(lua.lua_touserdata(L, 2)); lua.lua_pushboolean(L, !!(a && b && a.equals && a.equals(b))); return 1; },
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S(num(o.x) + ', ' + num(o.y) + ', ' + num(o.z))); return 1; }
    });
    meta('CFrame', {
      __index: valueIndex(cfget),
      __mul: arith(cfMul),
      __add: arith(function (a, b) { var m = a.clone(); m.elements[12] += b.x; m.elements[13] += b.y; m.elements[14] += b.z; return m; }),
      __sub: arith(function (a, b) { var m = a.clone(); m.elements[12] -= b.x; m.elements[13] -= b.y; m.elements[14] -= b.z; return m; }),
      __eq: function (L) { var a = MAP.get(lua.lua_touserdata(L, 1)), b = MAP.get(lua.lua_touserdata(L, 2)); lua.lua_pushboolean(L, !!(a && b && a.equals(b))); return 1; },
      __tostring: function (L) { var e = MAP.get(lua.lua_touserdata(L, 1)).elements; lua.lua_pushstring(L, S([e[12], e[13], e[14], e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]].map(num).join(', '))); return 1; }
    });
    meta('Color3', {
      __index: valueIndex(function (o, k) {
        if (k === 'r' || k === 'R') return o.r; if (k === 'g' || k === 'G') return o.g; if (k === 'b' || k === 'B') return o.b;
        if (k === 'lerp' || k === 'Lerp') return method(function (a, b, t) { return a.clone().lerp(b, t); });
      }),
      __eq: function (L) { var a = MAP.get(lua.lua_touserdata(L, 1)), b = MAP.get(lua.lua_touserdata(L, 2)); lua.lua_pushboolean(L, !!(a && b && a.equals && a.equals(b))); return 1; },
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S(num(o.r) + ', ' + num(o.g) + ', ' + num(o.b))); return 1; }
    });
    meta('BrickColor', {
      __index: valueIndex(function (o, k) {
        var c = o.rgb();
        if (k === 'Number') return o.n; if (k === 'Name') return c[0]; if (k === 'Color') return o.color();
        if (k === 'r') return c[1] / 255; if (k === 'g') return c[2] / 255; if (k === 'b') return c[3] / 255;
      }),
      __eq: function (L) { var a = MAP.get(lua.lua_touserdata(L, 1)), b = MAP.get(lua.lua_touserdata(L, 2)); lua.lua_pushboolean(L, !!(a && b && a.n === b.n)); return 1; },
      __tostring: function (L) { lua.lua_pushstring(L, S(MAP.get(lua.lua_touserdata(L, 1)).name())); return 1; }
    });
    meta('UDim2', {
      __index: valueIndex(function (o, k) {
        if (k === 'X' || k === 'Width') return new UDim(o.xs, o.xo); if (k === 'Y' || k === 'Height') return new UDim(o.ys, o.yo);
        if (k === 'Lerp' || k === 'lerp') return method(function (a, b, t) { return new U2(a.xs + (b.xs - a.xs) * t, a.xo + (b.xo - a.xo) * t, a.ys + (b.ys - a.ys) * t, a.yo + (b.yo - a.yo) * t); });
      }),
      __add: arith(function (a, b) { return new U2(a.xs + b.xs, a.xo + b.xo, a.ys + b.ys, a.yo + b.yo); }),
      __sub: arith(function (a, b) { return new U2(a.xs - b.xs, a.xo - b.xo, a.ys - b.ys, a.yo - b.yo); }),
      __eq: function (L) { var a = MAP.get(lua.lua_touserdata(L, 1)), b = MAP.get(lua.lua_touserdata(L, 2)); lua.lua_pushboolean(L, !!(a && b && a.xs === b.xs && a.xo === b.xo && a.ys === b.ys && a.yo === b.yo)); return 1; },
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S('{' + o.xs + ', ' + o.xo + '}, {' + o.ys + ', ' + o.yo + '}')); return 1; }
    });
    meta('UDim', { __index: valueIndex(function (o, k) { if (k === 'Scale') return o.s; if (k === 'Offset') return o.o; }), __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S(o.s + ', ' + o.o)); return 1; } });
    meta('Vector2', {
      __index: valueIndex(function (o, k) { if (k === 'X' || k === 'x') return o.x; if (k === 'Y' || k === 'y') return o.y; if (k === 'magnitude' || k === 'Magnitude') return o.length(); if (k === 'unit' || k === 'Unit') return o.clone().normalize(); }),
      __add: arith(function (a, b) { return a.clone().add(b); }), __sub: arith(function (a, b) { return a.clone().sub(b); }),
      __mul: arith(function (a, b) { return typeof a === 'number' ? b.clone().multiplyScalar(a) : typeof b === 'number' ? a.clone().multiplyScalar(b) : a.clone().multiply(b); }),
      __div: arith(function (a, b) { return typeof b === 'number' ? a.clone().divideScalar(b) : a.clone().divide(b); }),
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S(num(o.x) + ', ' + num(o.y))); return 1; }
    });
    meta('Ray', {
      __index: valueIndex(function (o, k) {
        if (k === 'Origin') return o.o.clone(); if (k === 'Direction') return o.d.clone(); if (k === 'Unit' || k === 'unit') return new RayV(o.o.clone(), o.d.clone().normalize());
        if (k === 'ClosestPoint' || k === 'closestPoint') return method(function (r, p) { var d = r.d.clone().normalize(), t = Math.max(0, p.clone().sub(r.o).dot(d)); return r.o.clone().addScaledVector(d, t); });
        if (k === 'Distance' || k === 'distance') return method(function (r, p) { var d = r.d.clone().normalize(), t = Math.max(0, p.clone().sub(r.o).dot(d)); return r.o.clone().addScaledVector(d, t).distanceTo(p); });
      })
    });
    meta('Region3', { __index: valueIndex(function (o, k) { if (k === 'CFrame') { var c = o.min.clone().add(o.max).multiplyScalar(0.5); return cfNew(c.x, c.y, c.z); } if (k === 'Size') return o.max.clone().sub(o.min); }) });
    meta('EnumItem', {
      __index: valueIndex(function (o, k) { if (k === 'Name') return o.name; if (k === 'Value') return o.value; if (k === 'EnumType') return RbxAPI.enumType(o.type); }),
      __tostring: function (L) { var o = MAP.get(lua.lua_touserdata(L, 1)); lua.lua_pushstring(L, S('Enum.' + o.type + '.' + o.name)); return 1; },
      __eq: function (L) { lua.lua_pushboolean(L, MAP.get(lua.lua_touserdata(L, 1)) === MAP.get(lua.lua_touserdata(L, 2))); return 1; }
    });
    meta('EnumType', {
      __index: valueIndex(function (o, k) {
        var it = RBX_ENUM_ITEMS[o.name] && RBX_ENUM_ITEMS[o.name][k];
        if (it) return it;
        if (k === 'GetEnumItems') return method(function (t) { return Object.keys(RBX_ENUMS[t.name]).map(function (n) { return RBX_ENUM_ITEMS[t.name][n]; }); });
        return null;
      }),
      __tostring: function (L) { lua.lua_pushstring(L, S(MAP.get(lua.lua_touserdata(L, 1)).name)); return 1; }
    });
    meta('Enums', { __index: valueIndex(function (o, k) { return RbxAPI.enumType(k); }) });
    meta('Signal', {
      __index: valueIndex(function (o, k) {
        if (k === 'connect' || k === 'Connect' || k === 'connectFirst' || k === 'connectLast') return connectFn;
        if (k === 'wait' || k === 'Wait') return sigWait;
        if (k === 'disconnect' || k === 'Disconnect') return method(function (sg) { sg.disconnectAll(); });
      }),
      __tostring: function (L) { lua.lua_pushstring(L, S('Signal ' + MAP.get(lua.lua_touserdata(L, 1)).name)); return 1; }
    });
    meta('Connection', {
      __index: valueIndex(function (o, k) {
        if (k === 'disconnect' || k === 'Disconnect') return method(function (c) { c.sig.disconnect(c.c); });
        if (k === 'connected' || k === 'Connected') return !!o.c.on;
      })
    });
    // per-script globals fall back to the shared ones
    LX.luaL_newmetatable(L, s('ScriptEnv'));
    lua.lua_pushglobaltable(L); lua.lua_setfield(L, -2, s('__index'));
    lua.lua_pop(L, 1);
  }
  var connectFn = function (L) {
    var sg = MAP.get(lua.lua_touserdata(L, 1));
    if (!sg || lua.lua_type(L, 2) !== lua.LUA_TFUNCTION) return err(L, 'Attempt to connect failed: Passed value is not a function');
    var c = sg.connect(fnRef(L, 2));
    push(L, { isConn: true, c: c, sig: sg }); return 1;
  };
  connectFn.raw = true;
  var sigWait = function (L) {
    var sg = MAP.get(lua.lua_touserdata(L, 1));
    if (!lua.lua_isyieldable(L)) return err(L, 'Wait() needs a script thread');
    Lua.yieldReq = { co: L, sig: sg };
    return lua.lua_yield(L, 0);
  };
  sigWait.raw = true;

  /* ---------- globals ---------- */
  function setGlobal(name, v) { push(L, v); lua.lua_setglobal(L, s(name)); }
  function lib(name, fns) { lua.lua_newtable(L); for (var k in fns) { lua.lua_pushcfunction(L, wrap(fns[k])); lua.lua_setfield(L, -2, s(k)); } lua.lua_setglobal(L, s(name)); }
  var PRELUDE = [
    'unpack = table.unpack; table.getn = function(t) return #t end; loadstring = function(s, n) return load(s, n) end',
    'math.pow = function(a, b) return a ^ b end; math.mod = math.fmod; math.log10 = function(x) return math.log(x, 10) end',
    'string.gfind = string.gmatch; table.foreach = function(t, f) for k, v in pairs(t) do local r = f(k, v) if r ~= nil then return r end end end',
    'table.foreachi = function(t, f) for i, v in ipairs(t) do local r = f(i, v) if r ~= nil then return r end end end',
    'local mr = math.random; math.random = function(a, b) if a == nil then return mr() end; a = math.floor(a); if b == nil then if a < 1 then return 1 end return mr(a) end; b = math.floor(b); if b < a then return a end return mr(a, b) end',
    'local mrs = math.randomseed; math.randomseed = function(x) mrs(math.floor(x or 0)) end',
    'getfenv = function(f) if f == nil then f = 1 end; if type(f) == "number" then if f == 0 then return _G end local i = debug.getinfo(f + 1, "f"); f = i and i.func end; if type(f) == "function" then local k = 1 while true do local n, v = debug.getupvalue(f, k) if not n then break end if n == "_ENV" then return v end k = k + 1 end end return _G end',
    'setfenv = function(f, t) if type(f) == "number" then local i = debug.getinfo(f + 1, "f"); f = i and i.func end; if type(f) == "function" then local k = 1 while true do local n = debug.getupvalue(f, k) if not n then break end if n == "_ENV" then debug.setupvalue(f, k, t) break end k = k + 1 end end return f end',
    'newproxy = function(m) local t = {} if m then setmetatable(t, {}) end return t end; ypcall = pcall; shared = {}',
    '__rbx = {}',
    '__rbx.WaitForChild = function(self, name, timeout) local c = self:FindFirstChild(name) local t = 0 while not c do t = t + wait() c = self:FindFirstChild(name) if timeout and t >= timeout then return nil end end return c end',
    'collectgarbage = function() return 0 end; gcinfo = function() return 0 end'
  ].join('\n');

  Lua.init = function () {
    L = Lua.L = LX.luaL_newstate();
    LL.luaL_openlibs(L);
    // no files, no os.exit from a place script
    lua.lua_pushnil(L); lua.lua_setglobal(L, s('io')); lua.lua_pushnil(L); lua.lua_setglobal(L, s('dofile')); lua.lua_pushnil(L); lua.lua_setglobal(L, s('loadfile'));
    lua.lua_getglobal(L, s('os')); lua.lua_pushnil(L); lua.lua_setfield(L, -2, s('exit')); lua.lua_pushnil(L); lua.lua_setfield(L, -2, s('execute')); lua.lua_pushnil(L); lua.lua_setfield(L, -2, s('remove')); lua.lua_pushnil(L); lua.lua_setfield(L, -2, s('rename')); lua.lua_pop(L, 1);
    buildMetatables();
    if (LX.luaL_dostring(L, S(PRELUDE)) !== lua.LUA_OK) log('Lua prelude: ' + J(lua.lua_tostring(L, -1)), 'e');
    var G = RbxRT.game, W = RbxRT.workspace;
    setGlobal('game', G); setGlobal('Game', G); setGlobal('workspace', W); setGlobal('Workspace', W);
    pushObj(L, { isEnums: true }, 'Enums'); lua.lua_setglobal(L, s('Enum'));
    lua.lua_register(L, s('wait'), wrap(lwait)); lua.lua_register(L, s('Wait'), wrap(lwait));
    var spawnF = function (L) {
      if (lua.lua_type(L, 1) !== lua.LUA_TFUNCTION) return err(L, 'spawn needs a function');
      var r = fnRef(L, 1); Lua.spawnRef(r.luaFnRef, [], 0); setTimeout(function () {}, 0); return 0;
    };
    var delayF = function (L) {
      var t = lua.lua_tonumber(L, 1) || 0;
      if (lua.lua_type(L, 2) !== lua.LUA_TFUNCTION) return err(L, 'delay needs a function');
      var r = fnRef(L, 2); Lua.spawnRef(r.luaFnRef, [], Math.max(0.03, t)); return 0;
    };
    lua.lua_register(L, s('spawn'), spawnF); lua.lua_register(L, s('Spawn'), spawnF);
    lua.lua_register(L, s('delay'), delayF); lua.lua_register(L, s('Delay'), delayF);
    var printF = function (kind) {
      return function (L) {
        var n = lua.lua_gettop(L), parts = [];
        for (var i = 1; i <= n; i++) parts.push(J(LX.luaL_tolstring(L, i))), lua.lua_pop(L, 1);
        log(parts.join(' '), kind); return 0;
      };
    };
    lua.lua_register(L, s('print'), printF('')); lua.lua_register(L, s('warn'), printF('w'));
    lua.lua_register(L, s('require'), wrap(Lua.require));
    var clock = function () { return Lua.now; };
    lua.lua_register(L, s('tick'), wrap(function () { return Date.now() / 1000; }));
    lua.lua_register(L, s('time'), wrap(clock)); lua.lua_register(L, s('elapsedTime'), wrap(clock)); lua.lua_register(L, s('ElapsedTime'), wrap(clock));
    lua.lua_register(L, s('version'), wrap(function () { return '0.205.0.62211'; }));
    lua.lua_register(L, s('printidentity'), wrap(function () { log('Current identity is 2'); }));
    lua.lua_register(L, s('settings'), wrap(function () { return RbxRT.settings; }));
    lua.lua_register(L, s('UserSettings'), wrap(function () { return RbxRT.settings; }));
    lua.lua_register(L, s('Stats'), wrap(function () { return RbxRT.service('Stats'); }));
    lua.lua_register(L, s('LoadLibrary'), wrap(function () { return {}; }));
    lua.lua_register(L, s('typeof'), wrap(function (v) { return v instanceof Inst ? 'Instance' : typeOf(v) || (v === null ? 'nil' : typeof v); }));
    lib('Vector3', {
      'new': function (x, y, z) { return new THREE.Vector3(+x || 0, +y || 0, +z || 0); },
      FromNormalId: function (n) { n = rbxEnumValue('NormalId', n); return [V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1), V3(-1, 0, 0), V3(0, -1, 0), V3(0, 0, -1)][n] || V3(0, 0, 0); }
    });
    lib('Vector2', { 'new': function (x, y) { return new THREE.Vector2(+x || 0, +y || 0); } });
    var angles = function (rx, ry, rz) { return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(+rx || 0, +ry || 0, +rz || 0, 'XYZ')); };
    lib('CFrame', {
      'new': function (a, b, c, d, e, f, g, h, i, j, k, l) {
        if (a == null) return new THREE.Matrix4();
        if (a instanceof THREE.Vector3) return b instanceof THREE.Vector3 ? cfLookAt(a, b) : cfNew(a.x, a.y, a.z);
        if (d == null) return cfNew(+a || 0, +b || 0, +c || 0);
        if (h == null) { var q = new THREE.Quaternion(d, e, f, g).normalize(); var m = new THREE.Matrix4().makeRotationFromQuaternion(q); m.setPosition(a, b, c); return m; }
        return new THREE.Matrix4().set(d, e, f, a, g, h, i, b, j, k, l, c, 0, 0, 0, 1);
      },
      Angles: angles, fromEulerAnglesXYZ: angles,
      fromAxisAngle: function (v, r) { return new THREE.Matrix4().makeRotationAxis(v.clone().normalize(), r); },
      fromEulerAnglesYXZ: function (rx, ry, rz) { return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')); }
    });
    lib('Color3', {
      'new': function (r, g, b) { return new THREE.Color(+r || 0, +g || 0, +b || 0); },
      fromRGB: function (r, g, b) { return new THREE.Color((+r || 0) / 255, (+g || 0) / 255, (+b || 0) / 255); },
      fromHSV: function (h, s2, v) { var c = new THREE.Color(); c.setHSL(h, 1, 0.5); var l = v * (1 - s2 / 2); c.setHSL(h, l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l), l); return c; }
    });
    lib('BrickColor', {
      'new': function (a, g, b) {
        if (typeof a === 'string') return new BCv(RBX_PAL_BY_NAME[a] != null ? RBX_PAL_BY_NAME[a] : 194);
        if (a instanceof THREE.Color) return BCv.near(a);
        if (typeof a === 'number' && g != null) return BCv.near(new THREE.Color(a, g, b));
        return new BCv(+a || 194);
      },
      palette: function (i) { return new BCv(+Object.keys(RBX_PAL)[i] || 194); },
      random: function () { var k = Object.keys(RBX_PAL); return new BCv(+k[Math.floor(Math.random() * k.length)]); },
      Random: function () { var k = Object.keys(RBX_PAL); return new BCv(+k[Math.floor(Math.random() * k.length)]); },
      White: function () { return new BCv(1); }, Gray: function () { return new BCv(194); }, DarkGray: function () { return new BCv(199); },
      Black: function () { return new BCv(26); }, Red: function () { return new BCv(21); }, Yellow: function () { return new BCv(24); },
      Green: function () { return new BCv(28); }, Blue: function () { return new BCv(23); }
    });
    lib('UDim2', { 'new': function (a, b, c, d) { return new U2(+a || 0, +b || 0, +c || 0, +d || 0); } });
    lib('UDim', { 'new': function (a, b) { return new UDim(+a || 0, +b || 0); } });
    lib('Ray', { 'new': function (o, d) { return new RayV(o || V3(0, 0, 0), d || V3(0, 0, 0)); } });
    lib('Region3', { 'new': function (a, b) { return new R3(a || V3(0, 0, 0), b || V3(0, 0, 0)); } });
    lib('Instance', { 'new': function (cls, parent) { return RbxRT.create(cls, parent); } });
    lib('NumberRange', { 'new': function (a, b) { return [a, b == null ? a : b]; } });
    lib('NumberSequence', { 'new': function (a) { return a; } });
    lib('ColorSequence', { 'new': function (a) { return a; } });
  };
  return Lua;
})();

/* Aura stand-in: definitions, components, reactivity, actions, events and the $A API.
   Rendering lives in render.js, built-in tags in builtins.js / lightning.js / ui.js. */
(function () {
  'use strict';
  var X = window.AuraExpr;
  var H = (window.Harness = window.Harness || {});
  var CFG = window.__HARNESS_CONFIG__ || { query: {}, settings: {} };

  // =====================================================================
  // Reactivity
  // =====================================================================
  var currentEffect = null;
  var effectSeq = 0;
  var queue = new Set();
  var flushScheduled = false;
  var rerenderQueue = new Set();
  var afterRenderQueue = [];
  var renderedSinceLastDone = false;

  function Effect(fn, owner) {
    this.id = ++effectSeq;
    this.fn = fn;
    this.deps = new Set();
    this.stopped = false;
    this.owner = owner || null;
    if (owner) (owner._effects || (owner._effects = [])).push(this);
  }
  Effect.prototype.run = function () {
    if (this.stopped) return;
    this.cleanup();
    var prev = currentEffect;
    currentEffect = this;
    try { this.fn(); }
    catch (e) { H.reportError(e, 'Updating ' + (this.owner && this.owner.getType ? this.owner.getType() : 'component')); }
    finally { currentEffect = prev; }
  };
  Effect.prototype.cleanup = function () {
    var self = this;
    this.deps.forEach(function (d) { d.delete(self); });
    this.deps.clear();
  };
  Effect.prototype.stop = function () { this.stopped = true; this.cleanup(); queue.delete(this); };

  function track(dep) {
    if (currentEffect && !currentEffect.stopped) { dep.add(currentEffect); currentEffect.deps.add(dep); }
  }
  function trigger(dep) {
    if (!dep || !dep.size) return;
    dep.forEach(function (e) { queue.add(e); });
    scheduleFlush();
  }
  function scheduleFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    Promise.resolve().then(flush);
  }
  var flushing = false;
  function flush() {
    flushScheduled = false;
    if (flushing) return;
    flushing = true;
    var guard = 0;
    try {
      while ((queue.size || rerenderQueue.size) && guard++ < 100) {
        while (queue.size && guard++ < 100000) {
          var list = Array.from(queue).sort(function (a, b) { return a.id - b.id; });
          queue.clear();
          for (var i = 0; i < list.length; i++) if (!list[i].stopped) list[i].run();
          renderedSinceLastDone = true;
        }
        if (rerenderQueue.size) {
          var rq = Array.from(rerenderQueue);
          rerenderQueue.clear();
          rq.forEach(function (c) { if (c.isValid() && c._rendered) H.callRerender(c); });
        }
      }
      if (guard >= 100) H.reportError(new Error('Too many update cycles: a change handler or renderer keeps changing attributes.'), 'Rendering');
    } finally {
      flushing = false;
    }
    H.flushAfterRender();
    if (renderedSinceLastDone) { renderedSinceLastDone = false; H.fireDoneRendering(); }
  }
  function effect(fn, owner) { var e = new Effect(fn, owner); e.run(); return e; }
  // watch(getter, apply): getter is tracked, apply runs untracked with (newValue, oldValue, first)
  function watch(getter, apply, owner) {
    var first = true, old;
    return effect(function () {
      var v = getter();
      var o = old; old = v;
      var f = first; first = false;
      untrack(function () { apply(v, o, f); });
    }, owner);
  }
  function untrack(fn) {
    var prev = currentEffect;
    currentEffect = null;
    try { return fn(); } finally { currentEffect = prev; }
  }
  H.effect = effect; H.watch = watch; H.untrack = untrack; H.flush = flush; H.scheduleFlush = scheduleFlush;
  H.queueRerender = function (c) { rerenderQueue.add(c); scheduleFlush(); };
  H.queueAfterRender = function (fn) { afterRenderQueue.push(fn); };
  H.flushAfterRender = function () {
    var guard = 0;
    while (afterRenderQueue.length && guard++ < 10000) {
      var fn = afterRenderQueue.shift();
      try { fn(); } catch (e) { H.reportError(e, 'afterRender'); }
    }
  };

  // =====================================================================
  // References (bound expressions)
  // =====================================================================
  function Ref(getter, setter, src) { this.get = getter; this.set = setter || null; this.src = src || ''; }
  H.Ref = Ref;
  H.isRef = function (v) { return v instanceof Ref; };

  // =====================================================================
  // Definitions
  // =====================================================================
  var defs = new Map();      // lower descriptor -> def
  var builtins = new Map();  // lower descriptor -> spec
  H.defs = defs;

  function lowerDesc(d) {
    d = String(d || '').replace(/^markup:\/\//i, '').trim();
    if (d.indexOf(':') < 0) d = 'c:' + d;
    return d.toLowerCase();
  }
  H.lowerDesc = lowerDesc;

  H.defineBuiltin = function (descriptor, spec) {
    spec.descriptor = descriptor;
    spec.builtin = true;
    spec.kind = spec.kind || 'component';
    spec.attributes = spec.attributes || {};
    builtins.set(descriptor.toLowerCase(), spec);
  };
  H.builtin = function (d) { return builtins.get(lowerDesc(d)); };

  H.registerDefs = function (obj) {
    Object.keys(obj || {}).forEach(function (k) {
      var d = obj[k];
      if (!d || d.missing) { if (!defs.has(lowerDesc(k))) defs.set(lowerDesc(k), { descriptor: k, missing: true }); return; }
      defs.set(lowerDesc(d.descriptor), d);
      if (lowerDesc(k) !== lowerDesc(d.descriptor)) defs.set(lowerDesc(k), d);
    });
  };

  // Returns prepared def, builtin spec, or null.
  H.getDef = function (descriptor) {
    var key = lowerDesc(descriptor);
    var b = builtins.get(key);
    if (b) return b;
    var d = defs.get(key);
    if (!d || d.missing) return null;
    if (!d._prepared) prepare(d);
    return d;
  };
  H.hasDef = function (descriptor) {
    var key = lowerDesc(descriptor);
    return builtins.has(key) || (defs.has(key));
  };

  var pending = new Map();
  H.ensureDefs = function (list) {
    var need = [];
    (list || []).forEach(function (d) {
      if (!d) return;
      var key = lowerDesc(d);
      var ns = key.split(':')[0];
      if (builtins.has(key) || defs.has(key)) return;
      if (ns !== 'c' && ns !== (CFG.namespace || 'c')) return;
      need.push(d);
    });
    if (!need.length) return Promise.resolve();
    var key = need.join(',');
    if (pending.has(key)) return pending.get(key);
    var have = Array.from(defs.keys()).slice(0, 400).join(',');
    var p = fetch('/api/aura/defs?names=' + encodeURIComponent(key) + '&have=' + encodeURIComponent(have))
      .then(function (r) { return r.json(); })
      .then(function (j) { H.registerDefs(j.defs); })
      .finally(function () { pending.delete(key); });
    pending.set(key, p);
    return p;
  };

  var IFACE_ATTRS = {
    'force:hasrecordid': { recordId: { type: 'String' } },
    'force:hassobjectname': { sObjectName: { type: 'String' } },
    'lightning:isurladdressable': { pageReference: { type: 'Object' } },
    'lightning:hasPageReference': { pageReference: { type: 'Object' } },
    'forcecommunity:themelayout': {},
    'lightning:availableforflowscreens': {},
    'lightning:availableforflowactions': {},
  };

  function lowerKeys(o) { var r = {}; for (var k in o) r[k.toLowerCase()] = o[k]; return r; }
  function textOf(el) { return (el.children || []).filter(function (c) { return c.t === 'text'; }).map(function (c) { return c.v; }).join(''); }

  function prepare(d) {
    d._prepared = true;
    var root = d.root || { tag: 'aura:component', attrs: {}, children: [] };
    var ra = lowerKeys(root.attrs || {});
    d.rootAttrs = ra;
    d.extendsDesc = ra.extends ? ra.extends.trim() : '';
    d.abstract = /^true$/i.test(ra.abstract || '');
    d.controllerClass = ra.controller ? ra.controller.trim().replace(/^apex:\/\//i, '') : '';
    d.implementsList = (ra.implements || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    d.eventType = (ra.type || 'COMPONENT').toUpperCase();
    d.attributes = {};
    d.handlers = [];
    d.registerEvents = {};
    d.methods = {};
    d.sets = [];
    d.template = [];
    d.implementsList.forEach(function (i) {
      var ia = IFACE_ATTRS[i.toLowerCase()];
      if (ia) Object.keys(ia).forEach(function (k) { d.attributes[k] = { name: k, type: ia[k].type }; });
      var idef = H.getDef(i);
      if (idef && idef.kind === 'interface' && idef.attributes) Object.keys(idef.attributes).forEach(function (k) { if (!d.attributes[k]) d.attributes[k] = idef.attributes[k]; });
    });
    (root.children || []).forEach(function (c) {
      if (c.t !== 'el') { if (c.t === 'text' && c.v.trim()) d.template.push(c); else if (c.t === 'text') d.template.push(c); return; }
      var tag = c.tag.toLowerCase();
      var a = lowerKeys(c.attrs);
      if (tag === 'aura:attribute') {
        var name = c.attrs.name || a.name;
        if (!name) return;
        var hasMarkup = (c.children || []).some(function (k) { return k.t === 'el' || (k.t === 'text' && k.v.trim()); });
        d.attributes[name] = { name: name, type: a.type || 'String', default: a.default, defaultMarkup: hasMarkup ? c.children : null, access: a.access, required: /^true$/i.test(a.required || '') };
      } else if (tag === 'aura:handler') {
        d.handlers.push({ name: a.name || '', event: a.event || '', action: a.action || '', value: a.value || '', phase: a.phase || '', includeFacets: /^true$/i.test(a.includefacets || '') });
      } else if (tag === 'aura:registerevent') {
        if (a.name) d.registerEvents[a.name.toLowerCase()] = { name: a.name, type: a.type || '' };
      } else if (tag === 'aura:method') {
        if (a.name) d.methods[a.name] = { name: a.name, action: a.action || ('{!c.' + a.name + '}'), params: (c.children || []).filter(function (k) { return k.t === 'el' && k.tag.toLowerCase() === 'aura:attribute'; }).map(function (k) { var ka = lowerKeys(k.attrs); return { name: k.attrs.name || ka.name, default: ka.default, type: ka.type }; }) };
      } else if (tag === 'aura:set') {
        d.sets.push(c);
      } else if (tag === 'aura:dependency' || tag === 'aura:import' || tag === 'aura:locator' || tag === 'aura:registereventhandler' || tag === 'design:component' || tag === 'aura:documentation') {
        // ignored
      } else {
        d.template.push(c);
      }
    });
    // Events: attributes become params
    if (d.kind === 'event') d.params = d.attributes;
  }

  function chainOf(def) {
    var chain = [def];
    var guard = 0;
    var cur = def;
    while (cur && cur.extendsDesc && guard++ < 20) {
      var sup = H.getDef(cur.extendsDesc);
      if (!sup) { H.unknown(cur.extendsDesc, 'extends'); break; }
      chain.push(sup);
      cur = sup.builtin ? (sup.extendsDesc ? sup : null) : sup;
      if (sup.builtin) break;
    }
    return chain;
  }

  // Evaluate controller / helper / renderer source "({ ... })"
  function evalObject(src, label) {
    if (!src || !src.trim()) return {};
    var s = src.trim().replace(/;\s*$/, '');
    try {
      /* eslint-disable no-new-func */
      return new Function('$A', 'return (' + s + '\n);\n//# sourceURL=' + label)(window.$A) || {};
    } catch (e) {
      try { return new Function('$A', s + '\n//# sourceURL=' + label)(window.$A) || {}; }
      catch (e2) { H.reportError(e, 'Loading ' + label); return {}; }
    }
  }
  function controllerOf(def) {
    if (!def._controller) def._controller = def.builtin ? (def.controller || {}) : evalObject(def.controller, def.descriptor.replace(':', '/') + 'Controller.js');
    return def._controller;
  }
  function rendererOf(def) {
    if (def._rendererObj === undefined) def._rendererObj = def.builtin ? null : (def.renderer ? evalObject(def.renderer, def.descriptor.replace(':', '/') + 'Renderer.js') : null);
    return def._rendererObj;
  }
  function helperOf(def, superDef) {
    if (def._helper) return def._helper;
    var base = superDef ? helperOf(superDef, H.getDef(superDef.extendsDesc || '') || null) : {};
    var own = def.builtin ? (def.helper || {}) : evalObject(def.helper, def.descriptor.replace(':', '/') + 'Helper.js');
    var h = Object.create(base);
    Object.keys(own).forEach(function (k) { h[k] = own[k]; });
    def._helper = h;
    return h;
  }

  // =====================================================================
  // Attribute store (shared by all levels of one component)
  // =====================================================================
  function Store() { this.values = Object.create(null); this.deps = Object.create(null); this.types = Object.create(null); this.names = Object.create(null); }
  Store.prototype.dep = function (name) { return this.deps[name] || (this.deps[name] = new Set()); };
  Store.prototype.canon = function (name) {
    if (name in this.types) return name;
    var l = name.toLowerCase();
    return this.names[l] || name;
  };
  Store.prototype.declare = function (name, type) { this.types[name] = type || 'String'; this.names[name.toLowerCase()] = name; };

  function coerce(value, type) {
    if (typeof value !== 'string') return value;
    var t = String(type || 'String').toLowerCase();
    if (t === 'boolean') return /^true$/i.test(value.trim());
    if (t === 'integer' || t === 'long' || t === 'decimal' || t === 'double' || t === 'number') { if (value.trim() === '') return null; var n = Number(value); return isNaN(n) ? value : n; }
    if (t === 'aura.component[]' || t === 'aura.componentdefref[]') return value ? [] : [];
    if (/\[\]$/.test(t) || t === 'list' || t === 'set' || t === 'map' || t === 'object' || /^list</.test(t) || /^map</.test(t) || t === 'sobject' || /__c$/.test(t)) {
      var v = value.trim();
      if (!v) return t === 'map' || t === 'object' ? {} : t === 'sobject' ? {} : [];
      if (v[0] === '[' || v[0] === '{') {
        try { return JSON.parse(v); } catch (e) {
          try { return JSON.parse(v.replace(/'/g, '"')); } catch (e2) { return t === 'map' || t === 'object' ? {} : []; }
        }
      }
      if (/\[\]$/.test(t) || t === 'list') return v.split(',').map(function (s) { return s.trim(); });
      return value;
    }
    return value;
  }
  H.coerce = coerce;

  // =====================================================================
  // Component
  // =====================================================================
  var gidSeq = 0;
  var registry = new Map(); // globalId -> component (concrete)
  var appHandlers = new Map(); // lower event descriptor -> Set of {cmp, action}

  function Component(def, store, concrete) {
    this._def = def;
    this._store = store;
    this._concrete = concrete || this;
    this._super = null;
    this._globalId = (++gidSeq) + ':0';
    this._localId = null;
    this._owner = null;       // component (level) whose markup created this one
    this._index = null;       // localId -> [components] created in this level's markup
    this._valid = true;
    this._rendered = false;
    this._effects = [];
    this._renderChildren = new Set();
    this._renderParent = null;
    this._ownBody = [];
    this._bodyDep = new Set();
    this._markupEvents = Object.create(null); // registered event name -> Action/ActionRef from consumer markup
    this._dynHandlers = [];
    this._first = null; this._last = null;
  }
  H.Component = Component;
  var CP = Component.prototype;

  CP.getDef = function () {
    var d = this._def;
    return {
      getDescriptor: function () { return { getQualifiedName: function () { return 'markup://' + d.descriptor; }, getName: function () { return d.descriptor.split(':')[1]; }, getNamespace: function () { return d.descriptor.split(':')[0]; }, toString: function () { return 'markup://' + d.descriptor; } }; },
      getHelper: function () { return d.builtin ? {} : helperOf(d, H.getDef(d.extendsDesc || '')); },
      getAttributeDefs: function () { return { each: function (fn) { Object.keys(d.attributes || {}).forEach(function (k) { fn({ getName: function () { return k; } }); }); } }; },
      isInstanceOf: function (t) { return isInstanceOf(d, t); },
      toString: function () { return 'markup://' + d.descriptor; },
    };
  };
  CP.getType = function () { return this._def.descriptor; };
  CP.getName = function () { var p = this._def.descriptor.split(':'); return p[0] + p[1].charAt(0).toUpperCase() + p[1].slice(1); };
  CP.getGlobalId = function () { return this._globalId; };
  CP.getLocalId = function () { return this._concrete._localId; };
  CP.isValid = function () { return this._concrete._valid; };
  CP.isRendered = function () { return this._concrete._rendered; };
  CP.getSuper = function () { return this._super; };
  CP.getConcreteComponent = function () { return this._concrete; };
  CP.isConcrete = function () { return this._concrete === this; };
  CP.getVersion = function () { return '1.0'; };
  CP.toString = function () { return 'markup://' + this._def.descriptor + ' {' + this._globalId + '}'; };
  CP.autoDestroy = function () {};
  CP.getOwner = function () { return this._owner || this; };
  CP.isInstanceOf = function (t) {
    var c = this._concrete;
    while (c) { if (isInstanceOf(c._def, t)) return true; c = c._super; }
    return false;
  };
  function isInstanceOf(def, t) {
    var lt = lowerDesc(t);
    if (lowerDesc(def.descriptor) === lt) return true;
    return (def.implementsList || []).some(function (i) { return lowerDesc(i) === lt; });
  }

  function splitKey(key) {
    key = String(key || '');
    var dot = key.indexOf('.');
    if (dot < 0) return { root: key, path: [] };
    var root = key.slice(0, dot);
    var rest = key.slice(dot + 1).replace(/\[(\w+)\]/g, '.$1').split('.').filter(function (s) { return s !== ''; });
    return { root: root, path: rest };
  }
  function walkPath(v, path) {
    for (var i = 0; i < path.length; i++) {
      if (v === null || v === undefined) return undefined;
      if (v instanceof Component && path[i] !== 'length') { return v.get('v.' + path.slice(i).join('.')); }
      v = v[path[i]];
    }
    return v;
  }

  CP._readAttr = function (name) {
    var store = this._store;
    if (name.toLowerCase() === 'body') {
      track(this._bodyDep);
      return this._ownBody;
    }
    var cn = store.canon(name);
    track(store.dep(cn));
    var raw = store.values[cn];
    if (raw instanceof Ref) return raw.get();
    return raw;
  };

  CP.get = function (key) {
    if (!this.isValid() && String(key).indexOf('v.') === 0) { /* Aura returns undefined on invalid components */ }
    var k = splitKey(key);
    var root = k.root;
    if (root === 'v') {
      if (!k.path.length) return undefined;
      var val = this._readAttr(k.path[0]);
      return walkPath(val, k.path.slice(1));
    }
    if (root === 'c') return this._action(k.path.join('.'));
    if (root === 'e') return this.getEvent(k.path.join('.'));
    if (root.charAt(0) === '$') return H.globalValue(root, k.path);
    if (root === 'this') return this;
    return undefined;
  };

  CP.set = function (key, value, ignoreChanges) {
    var k = splitKey(key);
    if (k.root !== 'v' || !k.path.length) { $A.warning('Cannot set ' + key); return; }
    var name = k.path[0];
    if (name.toLowerCase() === 'body') {
      this._ownBody = Array.isArray(value) ? value : value ? [value] : [];
      trigger(this._bodyDep);
      return;
    }
    var store = this._store;
    var cn = store.canon(name);
    var raw = store.values[cn];
    if (k.path.length === 1) {
      if (raw instanceof Ref) {
        if (raw.set) { raw.set(value); trigger(store.dep(cn)); this._changed(); return; }
      } else if (raw === value && (value === null || typeof value !== 'object')) return;
      store.values[cn] = value;
      trigger(store.dep(cn));
      this._changed();
      return;
    }
    // nested path
    var base = raw instanceof Ref ? raw.get() : raw;
    if (base === null || base === undefined || typeof base !== 'object') {
      base = {};
      if (raw instanceof Ref && raw.set) raw.set(base); else store.values[cn] = base;
    }
    var o = base;
    for (var i = 1; i < k.path.length - 1; i++) {
      if (o[k.path[i]] === null || typeof o[k.path[i]] !== 'object') o[k.path[i]] = {};
      o = o[k.path[i]];
    }
    o[k.path[k.path.length - 1]] = value;
    if (raw instanceof Ref && raw.set) raw.set(base);
    trigger(store.dep(cn));
    this._changed();
  };
  CP._changed = function () {
    var c = this._concrete;
    if (c._rendered && c._hasRerender) H.queueRerender(c);
  };

  CP.getReference = function (key) {
    var self = this;
    var k = splitKey(key);
    if (k.root === 'c') return new ActionRef(this, k.path.join('.'));
    return new Ref(function () { return self.get(key); }, function (v) { self.set(key, v); }, key);
  };
  CP.clearReference = function (key) {
    var k = splitKey(key);
    if (k.root !== 'v') return;
    var cn = this._store.canon(k.path[0]);
    var raw = this._store.values[cn];
    if (raw instanceof Ref) this._store.values[cn] = raw.get();
  };

  // ---------- find ----------
  CP.find = function (localId) {
    if (localId && typeof localId === 'object') localId = localId.instancesOf || localId;
    var lists = [];
    var lvl = this;
    var hit = lvl._index && lvl._index[localId];
    if (hit) lists = hit.filter(function (c) { return c.isValid(); });
    if (!lists.length) return undefined;
    return lists.length === 1 ? lists[0] : lists.slice();
  };
  H.registerLocal = function (owner, localId, cmp) {
    if (!owner || !localId) return;
    owner._index = owner._index || Object.create(null);
    (owner._index[localId] = owner._index[localId] || []).push(cmp);
  };
  H.unregisterLocal = function (owner, localId, cmp) {
    if (!owner || !owner._index || !owner._index[localId]) return;
    owner._index[localId] = owner._index[localId].filter(function (c) { return c !== cmp; });
  };

  // ---------- DOM ----------
  CP.nodes = function () {
    var c = this._concrete;
    var out = [];
    var n = c._first;
    if (!n) return out;
    var guard = 0;
    while (n && guard++ < 100000) {
      out.push(n);
      if (n === c._last) break;
      n = n.nextSibling;
    }
    return out;
  };
  CP.getElements = function () {
    return this.nodes().filter(function (n) { return n.nodeType === 1; });
  };
  CP.getElement = function () {
    var els = this.getElements();
    return els.length ? els[0] : null;
  };

  // ---------- actions ----------
  function findController(level) {
    var l = level;
    while (l) { if (l._def.controllerClass) return l._def.controllerClass; l = l._super; }
    return '';
  }
  CP._action = function (name) {
    // client action on this level, then on supers; else server action
    var lvl = this;
    while (lvl) {
      var ctl = controllerOf(lvl._def);
      if (ctl && typeof ctl[name] === 'function') return new Action('client', name, lvl, ctl[name]);
      lvl = lvl._super;
    }
    // builtin "controller" methods (e.g. forceCommunity:navigationMenuBase)
    var cls = findController(this);
    return new Action('server', name, this, null, cls);
  };

  // ---------- events ----------
  CP.getEvent = function (name) {
    var lname = String(name).toLowerCase();
    var lvl = this._concrete;
    while (lvl) {
      var re = lvl._def.registerEvents && lvl._def.registerEvents[lname];
      if (re) return new AuraEvent({ name: re.name, type: re.type, source: this._concrete, kind: 'COMPONENT' });
      lvl = lvl._super;
    }
    // builtin component events (e.g. lightning:* "onchange") are attributes, still give an event
    return new AuraEvent({ name: name, type: '', source: this._concrete, kind: 'COMPONENT', unregistered: true });
  };
  CP.addEventHandler = function (event, handler, phase) {
    // event: 'c:appEvent' (application) or component event name
    var self = this;
    var entry = { cmp: this, fn: typeof handler === 'function' ? handler : null, ref: handler instanceof ActionRef ? handler : null, name: '' };
    if (String(event).indexOf(':') > 0) registerApp(lowerDesc(event), entry);
    else { entry.name = String(event).toLowerCase(); self._dynHandlers.push(entry); }
  };
  CP.removeEventHandler = function (event, handler) {
    var key = lowerDesc(event);
    var set = appHandlers.get(key);
    if (set) set.forEach(function (e) { if (e.cmp === this && (e.fn === handler || e.ref === handler)) set.delete(e); }, this);
    this._dynHandlers = this._dynHandlers.filter(function (e) { return e.fn !== handler && e.ref !== handler; });
  };
  CP.addHandler = function (eventName, valueProvider, actionExpression) {
    var m = /\{!\s*c\.(\w+)\s*\}/.exec(String(actionExpression || '')) || /c\.(\w+)/.exec(String(actionExpression || ''));
    var ref = m ? new ActionRef(valueProvider || this, m[1]) : null;
    if (ref) this._dynHandlers.push({ cmp: this, ref: ref, name: String(eventName).toLowerCase() });
  };
  CP.addValueHandler = function (cfg) {
    var self = this;
    if (!cfg || !cfg.value) return;
    var last;
    var eff = watch(function () { return self.get(cfg.value); }, function (v, o, first) {
      if (first) { last = v; return; }
      var ev = new AuraEvent({ name: 'change', type: 'aura:valueChange', source: self, kind: 'VALUE', params: { value: v, oldValue: last, expression: cfg.value } });
      last = v;
      try { if (typeof cfg.method === 'function') cfg.method.call(cfg.scope || null, ev); } catch (e) { H.reportError(e, 'value handler'); }
    }, this._concrete);
    eff._render = false;
  };
  CP.removeValueHandler = function () {};

  // ---------- lifecycle ----------
  CP.destroy = function () {
    var c = this._concrete;
    if (!c._valid) return;
    try { H.fireLifecycle(c, 'destroy'); } catch (e) {}
    if (c._rendered) H.unrender(c, true);
    c._valid = false;
    for (var l = c; l; l = l._super) {
      (l._effects || []).forEach(function (e) { e.stop(); });
      l._effects = [];
      (l._templateComps || []).forEach(function (t) { if (t !== c) t.destroy(); });
    }
    (c._ownBody || []).forEach(function (b) { if (b && b.destroy && b !== c) b.destroy(); });
    if (c._children) c._children.forEach(function (b) { if (b && b.destroy) b.destroy(); });
    if (c._def && c._def.builtin && typeof c._def.destroy === 'function') { try { c._def.destroy(c); } catch (e) {} }
    unregisterAllApp(c);
    if (c._owner && c._localId) H.unregisterLocal(c._owner, c._localId, c);
    registry.delete(c._globalId);
    if (c._lwcEl && c._lwcEl.parentNode) c._lwcEl.parentNode.removeChild(c._lwcEl);
  };

  // =====================================================================
  // Component creation
  // =====================================================================
  // config: { attributes: {name: value|Ref|ActionRef}, owner, localId, body: [cmps], scope, events: {name: Action/ActionRef}, lazy: {template, scope, elseTemplate} }
  H.createComponent = function (descriptor, config) {
    config = config || {};
    var def = H.getDef(descriptor);
    if (!def) return H.createPlaceholder(descriptor, config);
    if (def.kind === 'lwc') return H.createLwcHost(def, config);
    var chain = def.builtin ? [def] : chainOf(def);
    var store = new Store();
    var levels = [];
    for (var i = 0; i < chain.length; i++) {
      var lvl = def.builtin && i === 0 ? new H.BuiltinComponent(chain[i], store, null) : (chain[i].builtin ? new H.BuiltinComponent(chain[i], store, null) : new Component(chain[i], store, null));
      levels.push(lvl);
    }
    var concrete = levels[0];
    levels.forEach(function (l, i) { l._concrete = concrete; l._super = levels[i + 1] || null; l._globalId = i === 0 ? l._globalId : concrete._globalId + '.' + i; });
    concrete._levels = levels;
    concrete._localId = config.localId || null;
    concrete._owner = config.owner || null;
    concrete._scope = config.scope || null;
    concrete._hasRerender = levels.some(function (l) { var r = l._def.builtin ? null : rendererOf(l._def); return r && typeof r.rerender === 'function'; });

    // declare attributes (base first so subclasses override defaults)
    for (var j = levels.length - 1; j >= 0; j--) {
      var ad = levels[j]._def.attributes || {};
      Object.keys(ad).forEach(function (k) { store.declare(k, ad[k].type); });
    }
    // standard attributes every component has
    store.declare('class', 'String');
    for (var j2 = levels.length - 1; j2 >= 0; j2--) {
      var lv = levels[j2];
      var ad2 = lv._def.attributes || {};
      Object.keys(ad2).forEach(function (k) {
        var a = ad2[k];
        if (k.toLowerCase() === 'body') return;
        if (a.defaultMarkup) {
          store.values[k] = H.instantiate(a.defaultMarkup, { owner: lv, locals: null, parent: null });
        } else if (a.default !== undefined) {
          var parts = X.splitTemplate(a.default);
          if (parts) store.values[k] = H.valueFromParts(parts, { owner: lv, locals: null, parent: null }, a.type);
          else store.values[k] = coerce(a.default, a.type);
        } else if (store.values[k] === undefined) {
          var t = String(a.type || '').toLowerCase();
          if (t === 'aura.component[]') store.values[k] = [];
        }
      });
    }
    // consumer attributes
    var attrs = config.attributes || {};
    Object.keys(attrs).forEach(function (k) {
      if (k.toLowerCase() === 'body') { var b = attrs[k]; concrete._ownBody = b instanceof Ref ? (b.get() || []) : Array.isArray(b) ? b : b ? [b] : []; return; }
      var cn = store.canon(k);
      var v = attrs[k];
      if (typeof v === 'string' && store.types[cn]) v = coerce(v, store.types[cn]);
      store.values[cn] = v;
    });
    // Sample values for attributes nobody set (see lib/samples.js). Mode: 'all' (default), 'root' or 'off'.
    var sampleMode = H.sampleMode || 'all';
    if (sampleMode === 'all' || (sampleMode === 'root' && H._sampleRoot && def.descriptor.toLowerCase() === H._sampleRoot)) {
      if (sampleMode === 'root') H._sampleRoot = null;
      for (var js = levels.length - 1; js >= 0; js--) {
        var smp = levels[js]._def.samples;
        if (!smp) continue;
        Object.keys(smp).forEach(function (k) {
          var cn = store.canon(k);
          var cur = store.values[cn];
          if (cur !== undefined && cur !== null && cur !== '') return;
          var sv = smp[k];
          var val = typeof sv.value === 'string' ? coerce(sv.value, store.types[cn]) : JSON.parse(JSON.stringify(sv.value));
          store.values[cn] = val;
          (concrete._sampled = concrete._sampled || {})[k] = sv.from;
        });
      }
    }
    if (config.body) concrete._ownBody = config.body;
    if (config.events) Object.keys(config.events).forEach(function (k) { concrete._markupEvents[k.toLowerCase()] = config.events[k]; });
    if (config.lazy) concrete._lazy = config.lazy;

    registry.set(concrete._globalId, concrete);
    if (config.owner && config.localId) H.registerLocal(config.owner, config.localId, concrete);

    // aura:method + builtin methods on concrete
    levels.forEach(function (l) {
      var md = l._def.methods || {};
      Object.keys(md).forEach(function (mname) {
        if (concrete[mname] && !(mname in CP) && concrete.hasOwnProperty(mname)) return;
        var m = md[mname];
        if (typeof m === 'function') { concrete[mname] = function () { var args = [concrete].concat(Array.prototype.slice.call(arguments)); return m.apply(concrete, args); }; return; }
        concrete[mname] = function () {
          var args = arguments;
          var params = {};
          (m.params || []).forEach(function (p, idx) { params[p.name] = idx < args.length ? args[idx] : coerce(p.default, p.type); });
          var am = /c\.(\w+)/.exec(m.action || '');
          var act = am ? l._action(am[1]) : null;
          if (!act) return undefined;
          var ev = new AuraEvent({ name: mname, type: 'aura:methodCall', source: concrete, kind: 'METHOD', params: { arguments: params } });
          ev.getParam = function (k) { return k === 'arguments' ? params : params[k]; };
          return act._invoke(ev);
        };
      });
    });

    // Subclass markup: aura:set on super attributes, then templates (body of super = subclass template)
    for (var k3 = 0; k3 < levels.length; k3++) {
      var L = levels[k3];
      var scope = { owner: L, locals: null, parent: null };
      if (!L._def.builtin) {
        (L._def.sets || []).forEach(function (s) {
          var sa = lowerKeys(s.attrs);
          var an = s.attrs.attribute || sa.attribute;
          if (!an) return;
          var val;
          if (sa.value !== undefined) {
            var parts = X.splitTemplate(sa.value);
            val = parts ? H.valueFromParts(parts, scope, store.types[store.canon(an)]) : coerce(sa.value, store.types[store.canon(an)]);
          } else {
            val = H.instantiate(s.children || [], scope);
          }
          if (an.toLowerCase() === 'body' && L._super) { L._super._ownBody = val; L._super._ownBodySetBySet = true; }
          else store.values[store.canon(an)] = val;
        });
      }
    }
    for (var k4 = 0; k4 < levels.length; k4++) {
      var L2 = levels[k4];
      if (L2._def.builtin) continue;
      var sc = { owner: L2, locals: null, parent: null };
      L2._templateComps = H.instantiate(L2._def.template || [], sc);
      if (L2._super && !L2._super._ownBodySetBySet) L2._super._ownBody = L2._templateComps;
    }

    // handlers
    levels.forEach(function (l) {
      (l._def.handlers || []).forEach(function (h) { installHandler(l, h); });
    });
    // init: base first, then subclass (Aura fires init through the inheritance chain)
    for (var k5 = levels.length - 1; k5 >= 0; k5--) {
      var lv5 = levels[k5];
      if (lv5._def.builtin && typeof lv5._def.init === 'function') {
        try { untrack(function () { lv5._def.init(concrete); }); } catch (e) { H.reportError(e, lv5._def.descriptor + ' init'); }
      }
    }
    H.fireLifecycle(concrete, 'init');
    return concrete;
  };

  function installHandler(level, h) {
    var name = (h.name || '').toLowerCase();
    var actionName = (/c\.([\w$]+)/.exec(h.action || '') || [])[1];
    if (!actionName) return;
    if (name === 'init' || name === 'destroy' || name === 'render' || name === 'valueinit' || name === 'valuedestroy' || name === 'valuerender') {
      (level._concrete._life = level._concrete._life || []).push({ when: name.replace(/^value/, ''), level: level, action: actionName });
      return;
    }
    if (name === 'change' || name === 'valuechange') {
      var expr = (/\{[!#]\s*([\s\S]*?)\s*\}/.exec(h.value || '') || [])[1];
      if (!expr) return;
      var compiled = X.compile(expr);
      var scope = { owner: level, locals: null, parent: null };
      var started = false, last;
      var eff = watch(function () {
        var v = compiled.eval(H.scopeResolver(scope));
        // Touch nested arrays/objects so in-place changes set through cmp.set retrigger.
        return v;
      }, function (v) {
        if (!started) { started = true; last = v; return; }
        if (v === last && (v === null || typeof v !== 'object')) return;
        var ev = new AuraEvent({ name: 'change', type: 'aura:valueChange', source: level._concrete, kind: 'VALUE', params: { value: v, oldValue: last, expression: expr, index: undefined } });
        last = v;
        var a = level._action(actionName);
        a._invoke(ev);
      }, level);
      eff._render = false;
      return;
    }
    if (h.event) {
      var evKey = lowerDesc(h.event);
      if (name) {
        // component event handler (by name)
        (level._concrete._namedHandlers = level._concrete._namedHandlers || []).push({ name: name, event: evKey, level: level, action: actionName, phase: h.phase });
      } else {
        registerApp(evKey, { cmp: level, action: actionName, includeFacets: h.includeFacets, phase: h.phase });
        // Component events can also be handled by type (no name) in containers
        (level._concrete._typeHandlers = level._concrete._typeHandlers || []).push({ event: evKey, level: level, action: actionName, phase: h.phase });
      }
      return;
    }
    if (name) (level._concrete._namedHandlers = level._concrete._namedHandlers || []).push({ name: name, event: '', level: level, action: actionName, phase: h.phase });
  }
  function registerApp(key, entry) {
    if (!appHandlers.has(key)) appHandlers.set(key, new Set());
    appHandlers.get(key).add(entry);
  }
  function unregisterAllApp(c) {
    appHandlers.forEach(function (set) {
      set.forEach(function (e) { if (e.cmp && e.cmp._concrete === c) set.delete(e); });
    });
  }

  H.fireLifecycle = function (concrete, when) {
    var list = (concrete._life || []).filter(function (x) { return x.when === when; });
    if (!list.length) return;
    // base levels first
    list.sort(function (a, b) { return levelIndex(b.level) - levelIndex(a.level); });
    list.forEach(function (x) {
      var ev = new AuraEvent({ name: when, type: 'aura:' + (when === 'init' ? 'valueInit' : when === 'destroy' ? 'valueDestroy' : 'valueRender'), source: concrete, kind: 'VALUE', params: { value: concrete } });
      untrack(function () { x.level._action(x.action)._invoke(ev); });
    });
  };
  function levelIndex(l) { return (l._concrete._levels || []).indexOf(l); }

  // =====================================================================
  // Actions
  // =====================================================================
  var actionSeq = 0;
  function ActionRef(level, name) { this.level = level; this.name = name; }
  ActionRef.prototype.toAction = function () { return this.level._action(this.name); };
  H.ActionRef = ActionRef;

  function Action(kind, name, level, fn, cls) {
    this._kind = kind; this._name = name; this._level = level; this._fn = fn; this._cls = cls || '';
    this._params = {}; this._callbacks = {}; this._state = 'NEW'; this._rv = undefined; this._error = [];
    this._id = (++actionSeq) + ';a';
    this._background = false; this._storable = false;
  }
  H.Action = Action;
  var AP = Action.prototype;
  AP.getName = function () { return this._name; };
  AP.getId = function () { return this._id; };
  AP.setParams = function (p) { this._params = Object.assign({}, this._params, p || {}); return this; };
  AP.setParam = function (k, v) { this._params[k] = v; return this; };
  AP.getParams = function () { return this._params; };
  AP.getParam = function (k) { return this._params[k]; };
  AP.setCallback = function (scope, fn, name) { this._callbacks[(name || 'ALL').toUpperCase()] = { scope: scope, fn: fn }; return this; };
  AP.getCallback = function (name) { return this._callbacks[(name || 'ALL').toUpperCase()]; };
  AP.getState = function () { return this._state; };
  AP.getReturnValue = function () { return this._rv; };
  AP.getError = function () { return this._error; };
  AP.isBackground = function () { return this._background; };
  AP.setBackground = function () { this._background = true; return this; };
  AP.setStorable = function () { this._storable = true; return this; };
  AP.isStorable = function () { return this._storable; };
  AP.setAbortable = function () { return this; };
  AP.isAbortable = function () { return false; };
  AP.setCaboose = function () { return this; };
  AP.setAllAboardCallback = function (scope, fn) { if (fn) setTimeout(function () { fn.call(scope); }, 0); return this; };
  AP.getComponent = function () { return this._level._concrete; };
  AP.isFromStorage = function () { return false; };
  AP.getDef = function () { var self = this; return { isClientAction: function () { return self._kind === 'client'; }, isServerAction: function () { return self._kind === 'server'; }, getName: function () { return self._name; } }; };
  AP.run = function (evt) { return this._invoke(evt || null); };
  AP._invoke = function (evt) {
    if (this._kind === 'client') {
      var level = this._level;
      if (!level.isValid()) return undefined;
      var helper = level._def.builtin ? (level._def.helper || {}) : helperOf(level._def, H.getDef(level._def.extendsDesc || '') || null);
      var ctl = controllerOf(level._def);
      var self = this;
      if (!evt) evt = new AuraEvent({ name: this._name, type: 'aura:action', source: level._concrete, kind: 'ACTION', params: this._params });
      try {
        return untrack(function () { return self._fn.call(ctl, level, evt, helper); });
      } catch (e) {
        H.reportError(e, level._def.descriptor + ' controller.' + this._name);
      } finally { scheduleFlush(); }
      return undefined;
    }
    // server action invoked as a handler: just enqueue it
    $A.enqueueAction(this);
    return undefined;
  };

  var waitingCount = 0;
  function enqueueServer(action) {
    var cls = action._cls;
    var level = action._level;
    if (!cls) {
      action._state = 'ERROR';
      action._error = [{ message: 'Unknown controller action \'' + action._name + '\' on ' + level._def.descriptor + ' (no client action and no Apex controller).' }];
      H.reportError(new Error(action._error[0].message), level._def.descriptor);
      return finish(action);
    }
    if (waitingCount++ === 0) H.fireSystem('aura:waiting', {});
    action._state = 'RUNNING';
    var started = Date.now();
    var delay = +(CFG.settings && CFG.settings.latency) || 150;
    fetch('/api/apex', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cls: cls, method: action._name, params: action._params }) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        return new Promise(function (ok) { setTimeout(function () { ok(res); }, Math.max(0, delay - (Date.now() - started))); });
      })
      .then(function (res) {
        action._state = res.state || 'SUCCESS';
        action._rv = res.returnValue;
        action._error = res.error || [];
        H.post({ type: 'apex', cls: cls, method: action._name, params: action._params, state: action._state, origin: res.source, note: res.note || '', component: level._def.descriptor });
        finish(action);
      })
      .catch(function (e) {
        action._state = 'INCOMPLETE';
        action._error = [{ message: String(e) }];
        finish(action);
      })
      .finally(function () { if (--waitingCount === 0) H.fireSystem('aura:doneWaiting', {}); });
  }
  function finish(action) {
    var cb = action._callbacks[action._state] || action._callbacks.ALL;
    if (!cb || !cb.fn) return;
    if (!action._level.isValid()) return;
    try { untrack(function () { cb.fn.call(cb.scope, action); }); }
    catch (e) { H.reportError(e, action._level._def.descriptor + ' callback for ' + action._name); }
    scheduleFlush();
  }

  // =====================================================================
  // Events
  // =====================================================================
  function AuraEvent(o) {
    this._name = o.name; this._type = o.type || ''; this._source = o.source || null; this._kind = o.kind || 'COMPONENT';
    this._params = Object.assign({}, o.params || {}); this._stopped = false; this._defaultPrevented = false; this._fired = false;
    this._phase = 'bubble';
  }
  H.AuraEvent = AuraEvent;
  var EP = AuraEvent.prototype;
  EP.getName = function () { return this._name; };
  EP.getType = function () { return this._type; };
  EP.getEventType = function () { return this._kind; };
  EP.getSource = function () { return this._source; };
  EP.getParam = function (k) { return this._params[k]; };
  EP.getParams = function () { return this._params; };
  EP.setParam = function (k, v) { this._params[k] = v; return this; };
  EP.setParams = function (p) { Object.assign(this._params, p || {}); return this; };
  EP.stopPropagation = function () { this._stopped = true; };
  EP.preventDefault = function () { this._defaultPrevented = true; };
  EP.isDefaultPrevented = function () { return this._defaultPrevented; };
  EP.getPhase = function () { return this._phase; };
  EP.pause = function () {}; EP.resume = function () {};
  EP.getDef = function () { var t = this._type; return { getDescriptor: function () { return { getQualifiedName: function () { return 'markup://' + t; }, getName: function () { return t.split(':')[1]; } }; } }; };
  EP.fire = function (params) {
    if (params) this.setParams(params);
    var self = this;
    untrack(function () {
      if (self._kind === 'APPLICATION') fireApp(self);
      else fireComponentEvent(self);
    });
    scheduleFlush();
  };

  function callHandlerEntry(e, ev) {
    if (e.fn) { try { e.fn(ev); } catch (x) { H.reportError(x, 'event handler'); } return; }
    if (e.ref) { e.ref.toAction()._invoke(ev); return; }
    if (e.level && e.action) e.level._action(e.action)._invoke(ev);
    else if (e.cmp && e.action) e.cmp._action(e.action)._invoke(ev);
  }

  function fireComponentEvent(ev) {
    var src = ev._source;
    if (!src) return;
    var lname = String(ev._name).toLowerCase();
    var ltype = ev._type ? lowerDesc(ev._type) : '';
    // 1. handlers on the source itself
    (src._namedHandlers || []).forEach(function (h) { if (h.name === lname && !ev._stopped) callHandlerEntry(h, ev); });
    (src._dynHandlers || []).forEach(function (h) { if (h.name === lname && !ev._stopped) callHandlerEntry(h, ev); });
    // 2. handler passed by the consumer in markup: <c:child onSomething="{!c.handle}"/>
    var mh = src._markupEvents[lname];
    if (mh && !ev._stopped) {
      if (mh instanceof ActionRef) mh.toAction()._invoke(ev);
      else if (mh instanceof Action) mh._invoke(ev);
      else if (mh instanceof Ref) { var a = mh.get(); if (a instanceof Action) a._invoke(ev); }
      else if (typeof mh === 'function') mh(ev);
    }
    // 3. bubble up the owner chain: aura:handler name="x" or event type match
    var cur = src._owner ? src._owner._concrete : null;
    var guard = 0;
    while (cur && !ev._stopped && guard++ < 200) {
      (cur._namedHandlers || []).forEach(function (h) {
        if (ev._stopped) return;
        if (h.name === lname && (!h.event || !ltype || h.event === ltype)) callHandlerEntry(h, ev);
      });
      if (ltype) (cur._typeHandlers || []).forEach(function (h) { if (!ev._stopped && h.event === ltype) callHandlerEntry(h, ev); });
      cur = cur._owner ? cur._owner._concrete : null;
    }
  }
  function fireApp(ev) {
    var key = lowerDesc(ev._type || ev._name);
    var set = appHandlers.get(key);
    if (set) Array.from(set).forEach(function (e) {
      if (ev._stopped) return;
      if (e.cmp && !e.cmp.isValid()) { set.delete(e); return; }
      callHandlerEntry(e, ev);
    });
    if (H.systemDefault[key] && !ev._defaultPrevented) {
      try { H.systemDefault[key](ev); } catch (x) { H.reportError(x, key); }
    }
  }
  H.systemDefault = {};
  H.fireSystem = function (type, params) {
    var ev = new AuraEvent({ name: type, type: type, kind: 'APPLICATION', params: params });
    untrack(function () { fireApp(ev); });
  };
  var doneCount = 0, doneWindow = 0;
  H.fireDoneRendering = function () {
    var now = Date.now();
    if (now - doneWindow > 2000) { doneWindow = now; doneCount = 0; }
    if (++doneCount > 30) return;
    if (!appHandlers.has('aura:donerendering')) return;
    setTimeout(function () { H.fireSystem('aura:doneRendering', {}); scheduleFlush(); }, 0);
  };

  // =====================================================================
  // Global value providers
  // =====================================================================
  var LABELS = {};
  H.setLabels = function (l) { LABELS = l || {}; };
  H.label = function (ns, name) {
    if (name === undefined) { name = ns; }
    if (Object.prototype.hasOwnProperty.call(LABELS, name)) return LABELS[name];
    var low = String(name).toLowerCase();
    if (!H._labelLower) { H._labelLower = {}; Object.keys(LABELS).forEach(function (k) { H._labelLower[k.toLowerCase()] = k; }); }
    if (H._labelLower[low]) return LABELS[H._labelLower[low]];
    H.unknown('$Label.' + (ns || 'c') + '.' + name, 'label');
    return '$Label.' + (ns || 'c') + '.' + name + ' does not exist';
  };
  var BROWSER = { formFactor: 'DESKTOP', isPhone: false, isTablet: false, isIPad: false, isIPhone: false, isIOS: false, isAndroid: false, isWindowsPhone: false, isDesktop: true, isWebView: false };
  var LOCALE = { language: 'en', country: 'US', variant: '', langLocale: 'en_US', userLocaleLang: 'en', userLocaleCountry: 'US', timezone: 'America/New_York', currencyCode: 'USD', currency: '$', decimal: '.', grouping: ',', zero: '0', dateFormat: 'MMM d, yyyy', datetimeFormat: 'MMM d, yyyy h:mm:ss a', timeFormat: 'h:mm:ss a', shortDateFormat: 'M/d/yyyy', longDateFormat: 'MMMM d, yyyy', isEasternNameStyle: false, dir: 'ltr', firstDayOfWeek: 1, numberFormat: '#,##0.###', percentFormat: '#,##0%', currencyFormat: '¤#,##0.00', nameOfMonths: [], nameOfWeekdays: [], labelForToday: 'Today', showJapaneseImperialYear: false };
  var CURRENT_USER = { Id: '005000000000001AAA', Name: 'Sample User', FirstName: 'Sample', LastName: 'User', Email: 'sample.user@example.com', UserName: 'sample.user@example.com', Username: 'sample.user@example.com', ContactId: '003000000000001AAA', AccountId: '001000000000001AAA', ProfileId: '00e000000000001AAA', LanguageLocaleKey: 'en_US' };
  H.globalValue = function (root, path) {
    switch (root) {
      case '$Label':
        if (path.length >= 2) return H.label(path[0], path.slice(1).join('.'));
        return undefined;
      case '$Resource':
        if (!path.length) return undefined;
        return '/resource/' + path.join('.');
      case '$ContentAsset':
        return path.length ? '/resource/asset/' + path.join('.') : undefined;
      case '$Browser': return path.length ? BROWSER[path[0]] : BROWSER;
      case '$Locale': return path.length ? LOCALE[path[0]] : LOCALE;
      case '$SObjectType':
        if (path[0] === 'CurrentUser') return path.length > 1 ? CURRENT_USER[path[1]] : CURRENT_USER;
        if (path.length >= 3 && path[1] === 'fields') return path[3] === 'label' ? path[2].replace(/__c$/, '').replace(/_/g, ' ') : path[2];
        if (path.length >= 2 && path[1] === 'label') return path[0].replace(/__c$/, '').replace(/_/g, ' ');
        return path.length === 1 ? { label: path[0] } : undefined;
      case '$Site': return path[0] === 'Prefix' ? '' : path[0] === 'Name' ? 'site' : undefined;
      case '$User': return path.length ? CURRENT_USER[path[0]] : CURRENT_USER;
      case '$Global': case '$Setup': case '$Permission': return path.length ? true : undefined;
    }
    return undefined;
  };
  H.currentUser = CURRENT_USER;
  H.locale = LOCALE;

  // Scope: { owner: level, locals: {name: value|Ref}, parent: scope }
  H.scopeResolver = function (scope) {
    return {
      get: function (keys) {
        var root = keys[0];
        for (var s = scope; s; s = s.parent) {
          if (s.locals && Object.prototype.hasOwnProperty.call(s.locals, root)) {
            var lv = s.locals[root];
            if (lv instanceof Ref) lv = lv.get();
            return walkPath(lv, keys.slice(1));
          }
        }
        var owner = scope.owner;
        if (root === 'v') {
          if (keys.length < 2 || !owner) return undefined;
          return walkPath(owner._readAttr(keys[1]), keys.slice(2));
        }
        if (root === 'c') return owner ? owner._action(keys.slice(1).join('.')) : undefined;
        if (root === 'this') return owner ? owner._concrete : undefined;
        if (root.charAt(0) === '$') return H.globalValue(root, keys.slice(1));
        if (root === 'm') return undefined;
        return undefined;
      },
    };
  };

  // =====================================================================
  // Error / message reporting
  // =====================================================================
  var reported = [];
  H.errors = reported;
  H.reportError = function (e, where) {
    var msg = (e && e.message) || String(e);
    var stack = (e && e.stack) || '';
    if (window.console) console.error('[harness] ' + (where ? where + ': ' : '') + msg, e);
    var item = { where: where || '', message: msg, stack: stack };
    reported.push(item);
    H.post({ type: 'error', where: item.where, message: msg, stack: stack.split('\n').slice(0, 6).join('\n') });
    if (H.onError) try { H.onError(item); } catch (x) {}
  };
  var unknownSeen = new Set();
  H.unknown = function (name, kind) {
    var k = kind + ':' + name;
    if (unknownSeen.has(k)) return;
    unknownSeen.add(k);
    H.post({ type: 'unknown', name: name, kind: kind });
  };
  H.post = function (msg) {
    msg.source = 'harness-preview';
    try { if (window.parent && window.parent !== window) window.parent.postMessage(JSON.parse(JSON.stringify(msg)), '*'); } catch (e) {}
  };
  window.__harness = { unknown: H.unknown, reportError: H.reportError, post: H.post };

  // =====================================================================
  // $A
  // =====================================================================
  var util = {
    isEmpty: X.isEmpty,
    isUndefinedOrNull: function (v) { return v === undefined || v === null; },
    isUndefined: function (v) { return v === undefined; },
    isArray: Array.isArray,
    isObject: function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); },
    isPlainObject: function (v) { return Object.prototype.toString.call(v) === '[object Object]'; },
    isString: function (v) { return typeof v === 'string'; },
    isNumber: function (v) { return typeof v === 'number' && !isNaN(v); },
    isFiniteNumber: function (v) { return typeof v === 'number' && isFinite(v); },
    isFunction: function (v) { return typeof v === 'function'; },
    isBoolean: function (v) { return typeof v === 'boolean'; },
    isElement: function (v) { return !!(v && v.nodeType === 1); },
    isComponent: function (v) { return v instanceof Component; },
    getBooleanValue: function (v) { return X.truthy(v) && v !== 'f'; },
    trim: function (s) { return s == null ? '' : String(s).trim(); },
    format: function (s) { var a = Array.prototype.slice.call(arguments, 1); return String(s).replace(/\{(\d+)\}/g, function (m, i) { return a[+i] == null ? '' : a[+i]; }); },
    json: { encode: function (o) { return JSON.stringify(o); }, decode: function (s) { try { return JSON.parse(s); } catch (e) { return null; } }, orderedEncode: function (o) { return JSON.stringify(o); } },
    addClass: function (t, c) { eachEl(t, function (el) { addCls(el, c); }); },
    removeClass: function (t, c) { eachEl(t, function (el) { String(c || '').split(/\s+/).filter(Boolean).forEach(function (x) { el.classList.remove(x); }); }); },
    toggleClass: function (t, c, force) { eachEl(t, function (el) { String(c || '').split(/\s+/).filter(Boolean).forEach(function (x) { if (force === undefined) el.classList.toggle(x); else el.classList.toggle(x, !!force); }); }); },
    hasClass: function (t, c) { var r = false; eachEl(t, function (el) { if (el.classList.contains(c)) r = true; }); return r; },
    swapClass: function (t, a, b) { util.removeClass(t, a); util.addClass(t, b); },
    on: function (el, ev, fn, cap) { if (el && el.addEventListener) el.addEventListener(ev, fn, !!cap); },
    removeOn: function (el, ev, fn, cap) { if (el && el.removeEventListener) el.removeEventListener(ev, fn, !!cap); },
    getElementAttributeValue: function (el, n) { return el && el.getAttribute ? el.getAttribute(n) : null; },
    setText: function (el, t) { if (el) el.textContent = t; },
    getText: function (el) { return el ? el.textContent : ''; },
    removeElement: function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); },
    isIE: false, isIOSWebView: function () { return false; },
    apply: function (base, members, forceCopy) { for (var k in members) if (forceCopy || base[k] === undefined) base[k] = members[k]; return base; },
    merge: function (a) { for (var i = 1; i < arguments.length; i++) Object.assign(a, arguments[i]); return a; },
    copy: function (o) { return JSON.parse(JSON.stringify(o)); },
    equals: function (a, b) { return JSON.stringify(a) === JSON.stringify(b); },
    map: function (arr, fn, that) { return (arr || []).map(fn, that); },
    forEach: function (arr, fn, that) { (arr || []).forEach(fn, that); },
    filter: function (arr, fn, that) { return (arr || []).filter(fn, that); },
    reduce: function (arr, fn, init) { return (arr || []).reduce(fn, init); },
    contains: function (arr, v) { return (arr || []).indexOf(v) >= 0; },
    arrayIndexOf: function (arr, v) { return (arr || []).indexOf(v); },
    keys: function (o) { return Object.keys(o || {}); },
    createPromise: function (fn) { return new Promise(fn); },
    getUrl: function () { return location.href; },
    attachToDocumentBody: function (el) { document.body.appendChild(el); },
    stripTags: function (s) { var d = document.createElement('div'); d.innerHTML = s; return d.textContent; },
    getWindowSize: function () { return { width: window.innerWidth, height: window.innerHeight }; },
    supportsTouchEvents: function () { return false; },
    escapeHtml: function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    isEmptyString: function (s) { return s === undefined || s === null || s === ''; },
  };
  function addCls(el, c) { String(c || '').split(/\s+/).filter(Boolean).forEach(function (x) { el.classList.add(x); }); }
  function eachEl(t, fn) {
    if (!t) return;
    if (Array.isArray(t)) { t.forEach(function (x) { eachEl(x, fn); }); return; }
    if (t.nodeType === 1) { fn(t); return; }
    if (t instanceof Component) { t.getElements().forEach(fn); return; }
    if (t.length && t[0] && t[0].nodeType === 1) { Array.prototype.forEach.call(t, fn); }
  }

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function toDate(v) {
    if (v instanceof Date) return v;
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return new Date(v);
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function fmtDate(v, fmt) {
    var d = toDate(v);
    if (!d) return '';
    fmt = fmt || LOCALE.dateFormat;
    return fmt.replace(/yyyy|YYYY|yy|YY|MMMM|MMM|MM|M|dddd|ddd|dd|d|DD|D|EEEE|EEE|HH|H|hh|h|mm|m|ss|s|SSS|a|A|Z/g, function (t) {
      switch (t) {
        case 'yyyy': case 'YYYY': return d.getFullYear();
        case 'yy': case 'YY': return String(d.getFullYear()).slice(2);
        case 'MMMM': return MONTHS[d.getMonth()];
        case 'MMM': return MONTHS[d.getMonth()].slice(0, 3);
        case 'MM': return pad(d.getMonth() + 1);
        case 'M': return d.getMonth() + 1;
        case 'dddd': case 'EEEE': return DAYS[d.getDay()];
        case 'ddd': case 'EEE': return DAYS[d.getDay()].slice(0, 3);
        case 'dd': case 'DD': return pad(d.getDate());
        case 'd': case 'D': return d.getDate();
        case 'HH': return pad(d.getHours());
        case 'H': return d.getHours();
        case 'hh': return pad(d.getHours() % 12 || 12);
        case 'h': return d.getHours() % 12 || 12;
        case 'mm': return pad(d.getMinutes());
        case 'm': return d.getMinutes();
        case 'ss': return pad(d.getSeconds());
        case 's': return d.getSeconds();
        case 'SSS': return pad(d.getMilliseconds(), 3);
        case 'a': case 'A': return d.getHours() < 12 ? 'AM' : 'PM';
        case 'Z': return '+00:00';
      }
      return t;
    });
  }
  function fmtNumber(n, opts) {
    if (n === null || n === undefined || n === '') return '';
    try { return new Intl.NumberFormat('en-US', opts || {}).format(n); } catch (e) { return String(n); }
  }
  var localizationService = {
    formatDate: function (v, f) { return fmtDate(v, f || LOCALE.dateFormat); },
    formatDateUTC: function (v, f) { return fmtDate(v, f || LOCALE.dateFormat); },
    formatDateTime: function (v, f) { return fmtDate(v, f || LOCALE.datetimeFormat); },
    formatDateTimeUTC: function (v, f) { return fmtDate(v, f || LOCALE.datetimeFormat); },
    formatTime: function (v, f) { return fmtDate(v, f || LOCALE.timeFormat); },
    formatTimeUTC: function (v, f) { return fmtDate(v, f || LOCALE.timeFormat); },
    parseDateTime: function (s) { return toDate(s); },
    parseDateTimeUTC: function (s) { return toDate(s); },
    parseDateTimeISO8601: function (s) { return toDate(s); },
    formatNumber: function (n) { return fmtNumber(n); },
    formatPercent: function (n) { return fmtNumber(n, { style: 'percent' }); },
    formatCurrency: function (n) { return fmtNumber(n, { style: 'currency', currency: 'USD' }); },
    getDateStringBasedOnTimezone: function (tz, d, cb) { var x = toDate(d) || new Date(); var s = x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); if (cb) cb(s); return s; },
    getToday: function (tz, cb) { var x = new Date(); var s = x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); if (cb) cb(s); return s; },
    UTCToWallTime: function (d, tz, cb) { if (cb) cb(d); return d; },
    WallTimeToUTC: function (d, tz, cb) { if (cb) cb(d); return d; },
    isBefore: function (a, b) { return toDate(a) < toDate(b); },
    isAfter: function (a, b) { return toDate(a) > toDate(b); },
    isSame: function (a, b) { var x = toDate(a), y = toDate(b); return !!x && !!y && x.getTime() === y.getTime(); },
    isBetween: function (d, a, b) { var x = toDate(d); return x >= toDate(a) && x <= toDate(b); },
    startOf: function (d) { return toDate(d); }, endOf: function (d) { return toDate(d); },
    translateToOtherCalendar: function (d) { return d; }, translateFromOtherCalendar: function (d) { return d; },
    translateToLocalizedDigits: function (s) { return s; }, translateFromLocalizedDigits: function (s) { return s; },
    getDefaultNumberFormat: function () { return { format: function (n) { return fmtNumber(n); } }; },
    getDefaultCurrencyFormat: function () { return { format: function (n) { return fmtNumber(n, { style: 'currency', currency: 'USD' }); } }; },
    getDefaultPercentFormat: function () { return { format: function (n) { return fmtNumber(n, { style: 'percent' }); } }; },
    getNumberFormat: function () { return { format: function (n) { return fmtNumber(n); } }; },
    displayDuration: function (d) { return String(d); },
    duration: function (n) { return { humanize: function () { return String(n); } }; },
  };
  H.fmtDate = fmtDate; H.fmtNumber = fmtNumber; H.toDate = toDate;

  var $A = {
    util: util,
    localizationService: localizationService,
    get: function (key) {
      key = String(key || '');
      if (key.indexOf('e.') === 0) {
        var d = key.slice(2);
        var def = H.getDef(d);
        var kind = def && def.eventType === 'COMPONENT' && !def.builtin ? 'APPLICATION' : 'APPLICATION';
        return new AuraEvent({ name: d, type: d, kind: kind });
      }
      var k = splitKey(key);
      if (k.root.charAt(0) === '$') return H.globalValue(k.root, k.path);
      return undefined;
    },
    set: function () {},
    getReference: function (key) { return new Ref(function () { return $A.get(key); }, null, key); },
    enqueueAction: function (action) {
      if (!action) return;
      if (action instanceof ActionRef) action = action.toAction();
      if (!(action instanceof Action)) return;
      if (action._kind === 'client') { action._invoke(null); return; }
      enqueueServer(action);
    },
    enqueueActions: function (list) { (list || []).forEach($A.enqueueAction); },
    getCallback: function (fn) {
      return function () {
        try { return fn.apply(this, arguments); }
        catch (e) { H.reportError(e, '$A.getCallback'); }
        finally { scheduleFlush(); }
      };
    },
    run: function (fn) { try { return fn(); } finally { scheduleFlush(); } },
    createComponent: function (type, attrs, cb) {
      H.ensureDefs([type]).then(function () {
        var c = null, status = 'SUCCESS', msg = '';
        try { c = H.createFromConfig(type, attrs || {}); }
        catch (e) { status = 'ERROR'; msg = e.message; H.reportError(e, '$A.createComponent(' + type + ')'); }
        if (cb) { try { cb(c, status, msg); } catch (e) { H.reportError(e, 'createComponent callback'); } }
        scheduleFlush();
      });
    },
    createComponents: function (list, cb) {
      H.ensureDefs((list || []).map(function (x) { return x[0]; })).then(function () {
        var out = [], status = 'SUCCESS', msgs = [];
        (list || []).forEach(function (x) {
          try { out.push(H.createFromConfig(x[0], x[1] || {})); }
          catch (e) { status = 'ERROR'; msgs.push(e.message); out.push(null); H.reportError(e, '$A.createComponents(' + x[0] + ')'); }
        });
        if (cb) { try { cb(out, status, msgs); } catch (e) { H.reportError(e, 'createComponents callback'); } }
        scheduleFlush();
      });
    },
    getComponent: function (id) {
      if (!id) return null;
      if (id.nodeType) { for (var [, c] of registry) if (c.getElements().indexOf(id) >= 0) return c; return null; }
      return registry.get(String(id)) || null;
    },
    getRoot: function () { return H.root || null; },
    log: function () { if (window.console) console.log.apply(console, arguments); },
    warning: function (m, e) { if (window.console) console.warn('[$A.warning] ' + m, e || ''); },
    error: function (m, e) { H.reportError(e || new Error(m), '$A.error'); },
    assert: function (c, m) { if (!c) H.reportError(new Error('Assertion failed: ' + (m || '')), '$A.assert'); },
    reportError: function (m, e) { H.reportError(e || new Error(m), '$A.reportError'); },
    showErrors: function () {},
    hasDefinition: function (d) { return H.hasDef(d); },
    getContext: function () { return { getMode: function () { return 'PROD'; }, getApp: function () { return 'c:harness'; } }; },
    clientService: { isDisconnectedOrCancelled: function () { return false; } },
    eventService: { addHandler: function (cfg) { if (cfg && cfg.event) registerApp(lowerDesc(cfg.event), { cmp: null, fn: cfg.handler }); }, removeHandler: function () {} },
    getToken: function (n) { var v = H.tokenValue ? H.tokenValue(n) : undefined; return v === undefined ? '' : v; },
    lockerService: { getKeyForNamespace: function () { return null; }, wrapComponent: function (c) { return c; }, unwrap: function (x) { return x; } },
    installOverride: function () {},
    services: {},
  };
  $A.localizationService = localizationService;
  window.$A = $A;
  window.aura = $A;

  // Dynamic creation from a config object: { "aura:id": "x", attr: value | Ref | ActionRef, body: [...] }
  H.createFromConfig = function (type, attrs) {
    var def = H.getDef(type);
    var config = { attributes: {}, events: {}, localId: attrs['aura:id'] || null };
    var regs = {};
    if (def && !def.builtin) {
      chainOf(def).forEach(function (d) { Object.keys(d.registerEvents || {}).forEach(function (k) { regs[k] = 1; }); });
    }
    Object.keys(attrs).forEach(function (k) {
      if (k === 'aura:id') return;
      var v = attrs[k];
      if (regs[k.toLowerCase()] && (v instanceof ActionRef || v instanceof Action || typeof v === 'function')) { config.events[k] = v; return; }
      if (v instanceof ActionRef) v = v.toAction();
      if (k === 'body' && Array.isArray(v)) { config.body = v; return; }
      config.attributes[k] = v;
    });
    if (def && def.builtin && def.lazyBody && config.body) {
      config.lazy = { template: null, comps: config.body };
    }
    return H.createComponent(type, config);
  };

  H.CFG = CFG;
})();

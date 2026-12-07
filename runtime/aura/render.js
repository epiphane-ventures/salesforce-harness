/* Aura stand-in: markup instantiation and DOM rendering. */
(function () {
  'use strict';
  var X = window.AuraExpr;
  var H = window.Harness;
  var Component = H.Component;
  var Ref = H.Ref;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var XLINK_NS = 'http://www.w3.org/1999/xlink';

  // =====================================================================
  // Values from markup
  // =====================================================================
  function lowerKeys(o) { var r = {}; for (var k in o) r[k.toLowerCase()] = o[k]; return r; }

  // parts from AuraExpr.splitTemplate -> attribute value (Ref, plain value, or string)
  H.valueFromParts = function (parts, scope, type) {
    var res = H.scopeResolver(scope);
    if (parts.length === 1 && parts[0].expr !== undefined) {
      var p = parts[0];
      var c = X.compile(p.expr);
      if (!p.bound) return H.untrack(function () { return c.eval(res); });
      if (c.path) {
        var path = c.path;
        return new Ref(function () { return c.eval(res); }, function (v) { setPath(scope, path, v); }, p.expr);
      }
      return new Ref(function () { return c.eval(res); }, null, p.expr);
    }
    var anyBound = parts.some(function (x) { return x.expr !== undefined && x.bound; });
    var fn = function () {
      var s = '';
      for (var i = 0; i < parts.length; i++) {
        var q = parts[i];
        if (q.lit !== undefined) s += q.lit;
        else { var v = X.compile(q.expr).eval(res); s += v === undefined || v === null ? '' : v; }
      }
      return s;
    };
    return anyBound ? new Ref(fn, null, parts.map(function (q) { return q.lit !== undefined ? q.lit : '{!' + q.expr + '}'; }).join('')) : H.untrack(fn);
  };

  function setPath(scope, path, value) {
    var root = path[0];
    for (var s = scope; s; s = s.parent) {
      if (s.locals && Object.prototype.hasOwnProperty.call(s.locals, root)) {
        if (path.length === 1) { s.locals[root] = value; return; }
        var lv = s.locals[root];
        if (lv instanceof Ref) lv = lv.get();
        var o = lv;
        for (var i = 1; i < path.length - 1; i++) { if (o == null) return; o = o[path[i]]; }
        if (o != null && typeof o === 'object') o[path[path.length - 1]] = value;
        if (s.itemsRef && s.itemsRef.set) s.itemsRef.set(s.itemsRef.get());
        return;
      }
    }
    if (root === 'v' && scope.owner) scope.owner.set(path.join('.'), value);
  }

  // =====================================================================
  // Instantiate markup -> array of components
  // =====================================================================
  H.instantiate = function (nodes, scope) {
    var out = [];
    (nodes || []).forEach(function (n) {
      try {
        if (n.t === 'text') {
          if (n.raw) { out.push(new TextComponent(n.v)); return; }
          var parts = X.splitTemplate(n.v);
          if (!parts) { if (n.v) out.push(new TextComponent(n.v)); return; }
          parts.forEach(function (p) {
            if (p.lit !== undefined) { if (p.lit) out.push(new TextComponent(p.lit)); }
            else out.push(new ExprComponent(p, scope));
          });
          return;
        }
        if (n.t !== 'el') return;
        var c = instantiateElement(n, scope);
        if (c) out.push(c);
      } catch (e) {
        H.reportError(e, 'Creating <' + (n.tag || 'text') + '>');
      }
    });
    return out;
  };

  function isHtmlTag(tag) { return tag.indexOf(':') < 0; }

  function instantiateElement(n, scope) {
    var tag = n.tag;
    var lt = tag.toLowerCase();
    if (lt === 'aura:set' || lt === 'aura:attribute' || lt === 'aura:handler' || lt === 'aura:registerevent' || lt === 'aura:method' || lt === 'aura:dependency' || lt === 'aura:import') return null;
    if (isHtmlTag(tag)) return new HtmlComponent(n, scope);
    if (lt === 'aura:html') {
      // <aura:html tag="div" HTMLAttributes="{!...}">body</aura:html>
      var aa = lowerKeys(n.attrs);
      return new HtmlComponent({ t: 'el', tag: aa.tag || 'div', attrs: {}, children: n.children, dynamicAttrs: aa.htmlattributes }, scope);
    }
    var def = H.getDef(tag);
    var attrs = {};
    var events = {};
    var localId = null;
    var regs = {};
    var declared = {};
    if (def && !def.builtin && def.kind !== 'lwc') {
      // registered events across the inheritance chain
      var d = def, guard = 0;
      while (d && guard++ < 20) {
        Object.keys(d.registerEvents || {}).forEach(function (k) { regs[k] = 1; });
        Object.keys(d.attributes || {}).forEach(function (k) { declared[k.toLowerCase()] = d.attributes[k]; });
        d = d.extendsDesc ? H.getDef(d.extendsDesc) : null;
        if (d && d.builtin) { Object.keys(d.attributes || {}).forEach(function (k) { declared[k.toLowerCase()] = d.attributes[k]; }); break; }
      }
    } else if (def && def.builtin) {
      Object.keys(def.attributes || {}).forEach(function (k) { declared[k.toLowerCase()] = def.attributes[k]; });
    }
    Object.keys(n.attrs).forEach(function (k) {
      var raw = n.attrs[k];
      var lk = k.toLowerCase();
      if (lk === 'aura:id') { localId = raw; return; }
      if (lk === 'aura:flavor' || lk === 'aura:load') return;
      var parts = X.splitTemplate(raw);
      if (regs[lk]) {
        if (parts && parts.length === 1 && parts[0].expr !== undefined) {
          var m = /^\s*c\.([\w$]+)\s*$/.exec(parts[0].expr);
          if (m) { events[k] = new H.ActionRef(scope.owner, m[1]); return; }
          events[k] = H.valueFromParts(parts, scope);
        }
        return;
      }
      var type = declared[lk] ? declared[lk].type : null;
      if (parts) attrs[k] = H.valueFromParts(parts, scope, type);
      else attrs[k] = type ? H.coerce(raw, type) : raw;
    });

    // aura:set children -> attributes; other children -> body
    var bodyNodes = [];
    var setNodes = [];
    (n.children || []).forEach(function (c) {
      if (c.t === 'el' && c.tag.toLowerCase() === 'aura:set') setNodes.push(c);
      else bodyNodes.push(c);
    });

    var lazy = def && def.builtin && def.lazyBody;
    var config = { attributes: attrs, events: events, owner: scope.owner, localId: localId, scope: scope };
    if (lazy) {
      config.lazy = { template: bodyNodes, scope: scope, sets: {} };
      setNodes.forEach(function (s) {
        var sa = lowerKeys(s.attrs);
        if (sa.attribute) config.lazy.sets[sa.attribute.toLowerCase()] = s.children || [];
      });
    } else {
      setNodes.forEach(function (s) {
        var sa = lowerKeys(s.attrs);
        var an = s.attrs.attribute || sa.attribute;
        if (!an) return;
        if (sa.value !== undefined) {
          var parts = X.splitTemplate(sa.value);
          attrs[an] = parts ? H.valueFromParts(parts, scope, declared[an.toLowerCase()] && declared[an.toLowerCase()].type) : sa.value;
        } else attrs[an] = H.instantiate(s.children || [], scope);
      });
      var hasBody = bodyNodes.some(function (c) { return c.t === 'el' || (c.t === 'text' && c.v.trim()); });
      config.body = hasBody ? H.instantiate(bodyNodes, scope) : [];
    }
    if (!def) {
      H.unknown(tag, 'tag');
      return H.createPlaceholder(tag, config);
    }
    return H.createComponent(tag, config);
  }

  // =====================================================================
  // Leaf component kinds
  // =====================================================================
  function Leaf() {}
  function initLeaf(self, type) {
    self._def = { descriptor: type, builtin: true, attributes: {} };
    self._store = { values: {}, deps: {}, types: {}, names: {}, canon: function (n) { return n; }, dep: function () { return new Set(); } };
    self._concrete = self;
    self._super = null;
    self._globalId = H.nextId();
    self._valid = true;
    self._rendered = false;
    self._effects = [];
    self._renderChildren = new Set();
    self._ownBody = [];
    self._bodyDep = new Set();
    self._markupEvents = {};
    self._dynHandlers = [];
  }
  var seq = 0;
  H.nextId = function () { return 'h' + (++seq) + ':0'; };

  // ---------- text ----------
  function TextComponent(text) { initLeaf(this, 'aura:text'); this._text = text; }
  TextComponent.prototype = Object.create(Component.prototype);
  TextComponent.prototype._renderSelf = function () {
    var t = document.createTextNode(this._text);
    return [t];
  };
  TextComponent.prototype.get = function (k) { return k === 'v.value' ? this._text : undefined; };
  TextComponent.prototype.set = function (k, v) { if (k === 'v.value') { this._text = v; if (this._first) this._first.data = v; } };
  H.TextComponent = TextComponent;

  // ---------- expression {!...} ----------
  function ExprComponent(part, scope) {
    initLeaf(this, 'aura:expression');
    this._part = part;
    this._scope = scope;
    this._owner = scope.owner;
  }
  ExprComponent.prototype = Object.create(Component.prototype);
  ExprComponent.prototype.get = function (k) {
    if (k === 'v.value') return X.compile(this._part.expr).eval(H.scopeResolver(this._scope));
    return undefined;
  };
  ExprComponent.prototype._renderSelf = function () {
    var self = this;
    var region = new Region(this);
    var c = X.compile(this._part.expr);
    var res = H.scopeResolver(this._scope);
    var getter = function () { return c.eval(res); };
    if (!this._part.bound) {
      var v0 = H.untrack(getter);
      return region.init(function () { region.setValue(v0); });
    }
    return region.init(function () {
      H.watch(getter, function (v) { region.setValue(v); }, self);
    });
  };

  // ---------- HTML element ----------
  var BOOL_PROPS = { disabled: 1, checked: 1, selected: 1, readonly: 1, readOnly: 1, required: 1, multiple: 1, hidden: 1, autofocus: 1, novalidate: 1, open: 1 };
  var PROP_ATTRS = { value: 1, checked: 1, selected: 1, indeterminate: 1 };
  function HtmlComponent(node, scope) {
    initLeaf(this, 'aura:html');
    this._node = node;
    this._scope = scope;
    this._owner = scope.owner;
    var aid = node.attrs['aura:id'];
    if (aid) { this._localId = aid; H.registerLocal(scope.owner, aid, this); }
    this._children = H.instantiate(node.children || [], scope);
  }
  HtmlComponent.prototype = Object.create(Component.prototype);
  HtmlComponent.prototype.getLocalId = function () { return this._localId || null; };
  HtmlComponent.prototype.get = function (key) {
    var m = /^v\.(.+)$/.exec(key || '');
    if (!m) return undefined;
    var name = m[1];
    var el = this._first;
    if (name === 'body') return this._children;
    if (name === 'tag') return this._node.tag;
    if (el && el.nodeType === 1) {
      if (name === 'HTMLAttributes') { var o = {}; Array.prototype.forEach.call(el.attributes, function (a) { o[a.name] = a.value; }); return o; }
      if (name === 'value' || name === 'checked') return el[name];
      if (name === 'class') return el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className;
      return el.getAttribute(name);
    }
    var raw = this._node.attrs[name];
    return raw;
  };
  HtmlComponent.prototype.set = function (key, val) {
    var m = /^v\.(.+)$/.exec(key || '');
    if (!m) return;
    var name = m[1];
    var el = this._first;
    if (name === 'body') { this._children = Array.isArray(val) ? val : [val]; if (this._bodyRegion) this._bodyRegion.setValue(this._children); return; }
    if (el && el.nodeType === 1) setDomAttr(el, name, val);
  };
  HtmlComponent.prototype.getElement = function () { return this._first; };
  HtmlComponent.prototype.getElements = function () { return this._first ? [this._first] : []; };
  HtmlComponent.prototype._renderSelf = function (svgCtx) {
    var self = this;
    var tag = this._node.tag;
    var isSvg = svgCtx || tag.toLowerCase() === 'svg';
    var el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    var res = H.scopeResolver(this._scope);
    var attrs = this._node.attrs;
    Object.keys(attrs).forEach(function (name) {
      var raw = attrs[name];
      var ln = name.toLowerCase();
      if (ln === 'aura:id') { el.setAttribute('data-aura-rendered-by', self._globalId); return; }
      if (ln.indexOf('aura:') === 0) return;
      var parts = X.splitTemplate(raw);
      if (ln.length > 2 && ln.indexOf('on') === 0) {
        if (!parts) return; // inline JS is not allowed in Aura
        var evName = ln.slice(2);
        el.addEventListener(evName, function (domEv) {
          var v = X.compile(parts[0].expr).eval(res);
          decorateDomEvent(domEv, self);
          if (v instanceof H.Action) v._invoke(domEv);
          else if (v instanceof H.ActionRef) v.toAction()._invoke(domEv);
          else if (typeof v === 'function') { try { v(domEv); } catch (e) { H.reportError(e, 'on' + evName); } }
          H.scheduleFlush();
        });
        return;
      }
      if (!parts) { setDomAttr(el, name, raw, isSvg); return; }
      var allLit = parts.every(function (p) { return p.lit !== undefined || !p.bound; });
      var getter = function () {
        if (parts.length === 1 && parts[0].expr !== undefined) return X.compile(parts[0].expr).eval(res);
        var s = '';
        parts.forEach(function (p) {
          if (p.lit !== undefined) s += p.lit;
          else { var v = X.compile(p.expr).eval(res); s += v === undefined || v === null ? '' : v; }
        });
        return s;
      };
      if (allLit) setDomAttr(el, name, H.untrack(getter), isSvg);
      else H.watch(getter, function (v) { setDomAttr(el, name, v, isSvg); }, self);
    });
    if (this._node.dynamicAttrs) {
      var dparts = X.splitTemplate(this._node.dynamicAttrs);
      if (dparts) H.watch(function () { var r = H.valueFromParts(dparts, self._scope); return r instanceof Ref ? r.get() : r; }, function (v) {
        if (v instanceof Ref) v = v.get();
        if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { setDomAttr(el, k, v[k], isSvg); });
      }, self);
    }
    // children
    var ltag = tag.toLowerCase();
    if (ltag === 'script') { return [el]; }
    var kids = this._children;
    if (ltag === 'style' || ltag === 'textarea') {
      var txt = kids.map(function (k) { return k._text || ''; }).join('');
      if (ltag === 'style') el.textContent = txt;
      else if (txt && !attrs.value) el.value = txt;
      if (ltag === 'style' || !kids.some(function (k) { return k instanceof ExprComponent; })) return [el];
    }
    var target = ltag === 'template' && el.content ? el.content : el;
    kids.forEach(function (k) { H.renderInto(k, target, self, isSvg && ltag !== 'foreignobject'); });
    return [el];
  };
  function decorateDomEvent(ev, cmp) {
    if (ev.getSource) return;
    try {
      ev.getSource = function () { return cmp; };
      ev.getParam = function (k) { return ev.detail && ev.detail[k] !== undefined ? ev.detail[k] : ev[k]; };
      ev.getParams = function () { return ev.detail || {}; };
      ev.getName = function () { return ev.type; };
      ev.fire = function () {};
      ev.pause = function () {}; ev.resume = function () {};
    } catch (e) { /* frozen event */ }
  }
  H.decorateDomEvent = decorateDomEvent;

  function setDomAttr(el, name, v, isSvg) {
    var ln = name.toLowerCase();
    if (v instanceof Ref) v = v.get();
    if (ln === 'class') {
      var cls = v === undefined || v === null || v === false ? '' : String(v);
      if (el.__auraClasses) cls = (cls + ' ' + el.__auraClasses).trim();
      if (isSvg || el.namespaceURI === SVG_NS) el.setAttribute('class', cls); else el.className = cls;
      return;
    }
    if (ln === 'xlink:href') {
      var href = H.fixUrl(v == null ? '' : String(v));
      el.setAttributeNS(XLINK_NS, 'xlink:href', href);
      el.setAttribute('href', href);
      return;
    }
    if (ln === 'href' && el.namespaceURI === SVG_NS) { el.setAttribute('href', H.fixUrl(String(v == null ? '' : v))); return; }
    if (PROP_ATTRS[ln] && !isSvg) {
      if (ln === 'value') { el.value = v === undefined || v === null ? '' : v; if (el.tagName === 'SELECT') setTimeout(function () { el.value = v === undefined || v === null ? '' : v; }, 0); return; }
      el[ln] = H.truthyAttr(v);
      return;
    }
    if (BOOL_PROPS[name] || BOOL_PROPS[ln]) {
      var on = H.truthyAttr(v);
      if (on) el.setAttribute(name, ''); else el.removeAttribute(name);
      if (ln === 'disabled' || ln === 'readonly' || ln === 'required' || ln === 'hidden' || ln === 'multiple') try { el[ln === 'readonly' ? 'readOnly' : ln] = on; } catch (e) {}
      return;
    }
    if (v === undefined || v === null || v === false) { el.removeAttribute(name); return; }
    if (ln === 'src' || ln === 'href' || ln === 'srcset' || ln === 'poster') v = H.fixUrl(String(v));
    try { el.setAttribute(name, v === true ? '' : String(v)); } catch (e) { /* invalid attribute name */ }
  }
  H.setDomAttr = setDomAttr;
  H.truthyAttr = function (v) { return !(v === undefined || v === null || v === false || v === 'false' || v === 0 || v === ''); };
  // Salesforce-hosted asset paths -> harness equivalents
  H.fixUrl = function (u) {
    if (!u) return u;
    if (/^\/_slds\//.test(u)) return '/slds/' + u.slice(7);
    if (/^\/assets\/icons\//.test(u)) return '/slds/icons/' + u.slice(14);
    if (/^\/img\/icon\/t4v35\//.test(u)) return '/slds/icons/' + u.slice(16);
    return u;
  };

  // =====================================================================
  // Region: a pair of comment markers whose content can be replaced
  // =====================================================================
  function Region(owner) {
    this.owner = owner;
    this.start = document.createComment('');
    this.end = document.createComment('');
    this.comps = [];
    this.textNode = null;
    this.frag = null;
  }
  H.Region = Region;
  Region.prototype.init = function (setup) {
    this.frag = document.createDocumentFragment();
    this.frag.appendChild(this.start);
    this.frag.appendChild(this.end);
    setup();
    var f = this.frag;
    this.frag = null;
    return Array.prototype.slice.call(f.childNodes);
  };
  Region.prototype.parent = function () { return this.start.parentNode || this.frag; };
  Region.prototype.clear = function (keep) {
    var self = this;
    this.comps.forEach(function (c) { if (!keep || keep.indexOf(c) < 0) H.unrender(c); });
    if (this.textNode && this.textNode.parentNode) this.textNode.parentNode.removeChild(this.textNode);
    this.textNode = null;
    // remove any stray nodes left between markers
    var p = this.parent();
    if (p) {
      var n = this.start.nextSibling;
      while (n && n !== this.end) { var nx = n.nextSibling; if (!keep || !isNodeOf(n, keep)) p.removeChild(n); n = nx; }
    }
    if (!keep) this.comps = [];
  };
  function isNodeOf(node, comps) {
    for (var i = 0; i < comps.length; i++) if (comps[i].nodes().indexOf(node) >= 0) return true;
    return false;
  }
  Region.prototype.setValue = function (v) {
    if (v instanceof Ref) v = v.get();
    var isCmp = function (x) { return x instanceof Component; };
    if (v && (isCmp(v) || (Array.isArray(v) && v.length && v.every(function (x) { return isCmp(x) || x === null || x === undefined; })))) {
      this.setComponents(Array.isArray(v) ? v.filter(Boolean) : [v]);
      return;
    }
    if (Array.isArray(v) && v.length === 0 && this.comps.length) { this.setComponents([]); return; }
    var text = v === undefined || v === null ? '' : (Array.isArray(v) ? v.join(',') : (typeof v === 'object' ? (v instanceof H.Action ? '' : '[object Object]') : String(v)));
    if (this.comps.length) this.setComponents([]);
    if (this.textNode) { if (this.textNode.data !== text) this.textNode.data = text; return; }
    this.textNode = document.createTextNode(text);
    this.parent().insertBefore(this.textNode, this.end);
  };
  Region.prototype.setComponents = function (comps) {
    var old = this.comps;
    var same = old.length === comps.length && old.every(function (c, i) { return c === comps[i]; });
    if (same && !this.textNode) return;
    if (this.textNode) { this.textNode.parentNode && this.textNode.parentNode.removeChild(this.textNode); this.textNode = null; }
    var self = this;
    old.forEach(function (c) { if (comps.indexOf(c) < 0) H.unrender(c); });
    var p = this.parent();
    var frag = document.createDocumentFragment();
    comps.forEach(function (c) {
      if (!c.isValid()) return;
      if (c._concrete._rendered) {
        c.nodes().forEach(function (n) { frag.appendChild(n); });
      } else {
        H.renderInto(c, frag, self.owner);
      }
    });
    p.insertBefore(frag, this.end);
    this.comps = comps.slice();
  };
  // Replace all content with freshly created components (destroying the previous ones).
  Region.prototype.replaceDestroying = function (comps) {
    var old = this.comps;
    this.setComponents(comps);
    old.forEach(function (c) { if (comps.indexOf(c) < 0) c.destroy(); });
  };

  // =====================================================================
  // Render / unrender
  // =====================================================================
  var renderStack = [];
  H.renderInto = function (cmp, parentNode, renderParent, svgCtx) {
    var nodes = H.render(cmp, renderParent, svgCtx);
    for (var i = 0; i < nodes.length; i++) parentNode.appendChild(nodes[i]);
    return nodes;
  };

  // Returns array of top-level nodes for the component.
  H.render = function (cmp, renderParent, svgCtx) {
    var c = cmp._concrete || cmp;
    if (!c._valid) return [];
    if (c._rendered) return c.nodes();
    if (renderParent) { c._renderParent = renderParent; (renderParent._concrete || renderParent)._renderChildren.add(c); }
    renderStack.push(c);
    var nodes;
    try {
      nodes = H.untrack(function () { return c._renderSelf ? c._renderSelf(svgCtx) : renderLevel(c, c, svgCtx); });
    } catch (e) {
      H.reportError(e, 'Rendering ' + c.getType());
      nodes = [errorBox(c.getType(), e)];
    } finally {
      renderStack.pop();
    }
    nodes = normalizeNodes(nodes);
    if (!nodes.length) nodes = [document.createComment(' ' + c.getType() + ' ')];
    c._first = nodes[0];
    c._last = nodes[nodes.length - 1];
    c._rendered = true;
    // afterRender (post-order: children were queued while rendering)
    if (c._levels) {
      H.queueAfterRender(function () {
        if (!c._valid) return;
        callAfterRender(c, c);
        H.fireLifecycle(c, 'render');
      });
    } else if (c._def && c._def.afterRender) {
      H.queueAfterRender(function () { if (c._valid) c._def.afterRender(c); });
    }
    return nodes;
  };

  function normalizeNodes(r) {
    if (!r) return [];
    if (r.nodeType === 11) return Array.prototype.slice.call(r.childNodes);
    if (r.nodeType) return [r];
    if (Array.isArray(r) || (typeof r.length === 'number' && typeof r !== 'string')) {
      var out = [];
      Array.prototype.forEach.call(r, function (x) { out = out.concat(normalizeNodes(x)); });
      return out;
    }
    if (typeof r === 'string') return [document.createTextNode(r)];
    return [];
  }

  function errorBox(type, e) {
    var d = document.createElement('div');
    d.className = 'harness-error-box';
    d.textContent = type + ': ' + (e && e.message || e);
    return d;
  }

  function rendererObj(def) {
    if (def.builtin) return null;
    if (def._rendererObj === undefined) {
      if (!def.renderer) def._rendererObj = null;
      else {
        try { def._rendererObj = new Function('$A', 'return (' + def.renderer.trim().replace(/;\s*$/, '') + '\n);\n//# sourceURL=' + def.descriptor.replace(':', '/') + 'Renderer.js')(window.$A); }
        catch (e) { H.reportError(e, def.descriptor + ' renderer'); def._rendererObj = null; }
      }
    }
    return def._rendererObj;
  }
  function helperFor(level) { return level.getDef().getHelper(); }

  // Render one level of an inheritance chain.
  function renderLevel(level, concrete, svgCtx) {
    var def = level._def;
    var defaultRender = function () {
      if (level._super) return renderLevel(level._super, concrete, svgCtx);
      if (def.builtin) return H.renderBuiltin(level, svgCtx);
      return renderComps(level._templateComps || [], concrete, svgCtx);
    };
    var r = rendererObj(def);
    var out;
    if (r && typeof r.render === 'function') {
      var ctx = Object.create(r);
      ctx.superRender = function () { return normalizeNodes(defaultRender()); };
      ctx.superAfterRender = function () {};
      ctx.superRerender = function () {};
      ctx.superUnrender = function () {};
      out = normalizeNodes(r.render.call(ctx, level._concrete === level ? level : level, helperFor(level)));
    } else {
      out = normalizeNodes(defaultRender());
    }
    // add the component's CSS class (cMyComponent) to top-level elements
    if (!def.builtin && def.css) {
      H.injectCss(def);
      var cls = cssClass(def);
      out.forEach(function (n) { if (n.nodeType === 1) { n.classList.add(cls); n.__auraClasses = ((n.__auraClasses || '') + ' ' + cls).trim(); } });
    }
    return out;
  }
  function renderComps(comps, parent, svgCtx) {
    var out = [];
    comps.forEach(function (k) { out = out.concat(H.render(k, parent, svgCtx)); });
    return out;
  }

  function callAfterRender(level, concrete) {
    // run from concrete down through supers via superAfterRender
    var r = rendererObj(level._def);
    var next = function () { if (level._super) callAfterRender(level._super, concrete); };
    if (r && typeof r.afterRender === 'function') {
      var ctx = Object.create(r);
      var called = false;
      ctx.superAfterRender = function () { called = true; next(); };
      ctx.superRender = function () { return []; };
      ctx.superRerender = function () {};
      ctx.superUnrender = function () {};
      try { r.afterRender.call(ctx, level, helperFor(level)); } catch (e) { H.reportError(e, level._def.descriptor + ' afterRender'); }
      if (!called) { /* Aura requires explicit superAfterRender; children were already handled */ }
    } else {
      if (level._def.builtin && level._def.afterRender) { try { level._def.afterRender(level); } catch (e) { H.reportError(e, level._def.descriptor + ' afterRender'); } }
      next();
    }
  }

  H.callRerender = function (concrete) {
    var call = function (level) {
      if (!level) return;
      var r = rendererObj(level._def);
      if (r && typeof r.rerender === 'function') {
        var ctx = Object.create(r);
        ctx.superRerender = function () { call(level._super); return concrete.getElements(); };
        ctx.superRender = function () { return concrete.nodes(); };
        ctx.superAfterRender = function () {};
        ctx.superUnrender = function () {};
        try { r.rerender.call(ctx, level, helperFor(level)); } catch (e) { H.reportError(e, level._def.descriptor + ' rerender'); }
      } else call(level._super);
    };
    call(concrete);
  };

  // Unrender: stop updates, call custom unrender, remove nodes.
  H.unrender = function (cmp, keepEffects) {
    var c = cmp._concrete || cmp;
    if (!c._rendered) return;
    var nodes = c.nodes();
    // custom unrender
    if (c._levels) {
      var r = rendererObj(c._def);
      if (r && typeof r.unrender === 'function') {
        var ctx = Object.create(r);
        ctx.superUnrender = function () {};
        ctx.superRender = function () { return []; };
        ctx.superAfterRender = function () {};
        ctx.superRerender = function () {};
        try { r.unrender.call(ctx, c, helperFor(c)); } catch (e) { H.reportError(e, c._def.descriptor + ' unrender'); }
      }
    }
    if (c._def && c._def.builtin && c._def.unrender) { try { c._def.unrender(c); } catch (e) {} }
    // children
    c._renderChildren.forEach(function (ch) { H.unrender(ch, true); });
    c._renderChildren.clear();
    if (c._renderParent) { (c._renderParent._concrete || c._renderParent)._renderChildren.delete(c); c._renderParent = null; }
    // render-time effects belong to this component (attribute bindings, regions)
    for (var l = c; l; l = l._super) {
      (l._effects || []).forEach(function (e) { if (e._render !== false) e.stop(); });
      l._effects = (l._effects || []).filter(function (e) { return !e.stopped; });
    }
    nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    c._rendered = false;
    c._first = c._last = null;
  };

  // =====================================================================
  // CSS
  // =====================================================================
  var injected = new Set();
  function cssClass(def) {
    var p = def.descriptor.split(':');
    return p[0] + p[1].charAt(0).toUpperCase() + p[1].slice(1);
  }
  H.cssClass = cssClass;

  // Aura design tokens in CSS: t(name), token(name), t('1px solid ' + colorBorder).
  // Values come from window.__HARNESS_TOKENS__ (standard values, branding, the project's .tokens bundles).
  H.tokenValue = function (name) {
    var all = window.__HARNESS_TOKENS__ || {};
    var n = String(name).trim().replace(/^\$?[A-Za-z_]\w*\./, '');
    return all.hasOwnProperty(n) ? String(all[n]) : undefined;
  };
  function evalTokenExpr(expr, where) {
    var parts = [], cur = '', q = null;
    for (var i = 0; i < expr.length; i++) {
      var ch = expr[i];
      if (q) { cur += ch; if (ch === q && expr[i - 1] !== '\\') q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === '+') { parts.push(cur); cur = ''; continue; }
      cur += ch;
    }
    parts.push(cur);
    var out = '', missing = false;
    parts.forEach(function (p) {
      p = p.trim();
      if (!p) return;
      var m = /^(['"])([\s\S]*)\1$/.exec(p);
      if (m) { out += m[2]; return; }
      var v = H.tokenValue(p);
      if (v === undefined) { missing = true; H.unknown(p + (where ? ' (in ' + where + ')' : ''), 'token'); return; }
      out += v;
    });
    return missing && !out.trim() ? 'inherit' : out;
  }
  H.resolveCssTokens = function (css, where) {
    var re = /(^|[^\w-])(token|t)\(/g, out = '', last = 0, m;
    while ((m = re.exec(css))) {
      var start = m.index + m[1].length, i = re.lastIndex, depth = 1, q = null;
      for (; i < css.length && depth; i++) {
        var ch = css[i];
        if (q) { if (ch === q) q = null; continue; }
        if (ch === '"' || ch === "'") q = ch;
        else if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      if (depth) break;
      out += css.slice(last, start) + evalTokenExpr(css.slice(re.lastIndex, i - 1), where);
      last = i;
      re.lastIndex = i;
    }
    return out + css.slice(last);
  };
  H.injectCss = function (def) {
    if (!def.css || injected.has(def.descriptor)) return;
    injected.add(def.descriptor);
    var cls = cssClass(def);
    var css = def.css.replace(/\.THIS\b/g, '.' + cls);
    css = H.resolveCssTokens(css, def.descriptor);
    var st = document.createElement('style');
    st.setAttribute('data-aura', def.descriptor);
    st.textContent = css;
    var custom = document.getElementById('harness-custom-css');
    if (custom) document.head.insertBefore(st, custom); else document.head.appendChild(st);
  };

  // =====================================================================
  // Built-in component instances
  // =====================================================================
  function BuiltinComponent(def, store, concrete) { Component.call(this, def, store, concrete); }
  BuiltinComponent.prototype = Object.create(Component.prototype);
  H.BuiltinComponent = BuiltinComponent;
  BuiltinComponent.prototype._action = function (name) {
    var spec = this._def;
    if (spec.controller && typeof spec.controller[name] === 'function') return new H.Action('client', name, this, spec.controller[name]);
    return Component.prototype._action.call(this, name);
  };

  // Toolkit handed to builtin render functions.
  function toolkit(cmp) {
    var h = {
      cmp: cmp,
      el: function (tag, props, children) {
        var svg = /^(svg|use|path|g|circle|rect|line|polyline|polygon|symbol)$/i.test(tag);
        var e = svg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
        if (props) Object.keys(props).forEach(function (k) {
          var v = props[k];
          if (v === undefined || v === null || v === false) return;
          if (k === 'class' || k === 'className') { if (svg) e.setAttribute('class', v); else e.className = v; }
          else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
          else if (k === 'text') e.textContent = v;
          else if (k === 'html') e.innerHTML = v;
          else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.slice(2), v);
          else if (k === 'xlink:href') { e.setAttributeNS(XLINK_NS, 'xlink:href', v); e.setAttribute('href', v); }
          else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly') e[k] = v;
          else e.setAttribute(k, v === true ? '' : v);
        });
        (children || []).forEach(function (ch) {
          if (ch === null || ch === undefined || ch === false) return;
          if (Array.isArray(ch)) ch.forEach(function (x) { if (x) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
          else e.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
        });
        return e;
      },
      // keep a part of the DOM in sync: getter is tracked, apply is not
      watch: function (getter, apply) { var e = H.watch(getter, apply, cmp); return e; },
      // text node bound to an attribute or getter
      text: function (getter) {
        var t = document.createTextNode('');
        h.watch(typeof getter === 'function' ? getter : function () { return cmp.get(getter); }, function (v) { t.data = v === undefined || v === null ? '' : String(v); });
        return t;
      },
      // render an Aura.Component[] attribute (default v.body); returns a DocumentFragment
      facet: function (key) {
        key = key || 'v.body';
        var region = new Region(cmp);
        var frag = document.createDocumentFragment();
        region.init(function () {
          h.watch(function () { return cmp.get(key); }, function (v) { region.setValue(v); });
        }).forEach(function (n) { frag.appendChild(n); });
        return frag;
      },
      // render arbitrary components into a fragment (no updates)
      renderComps: function (comps) {
        var frag = document.createDocumentFragment();
        (comps || []).forEach(function (c) { if (c) H.renderInto(c, frag, cmp); });
        return frag;
      },
      // call the Aura.Action given in an attribute (e.g. onclick), with an event from this component
      fire: function (attr, params, domEvent) {
        var v = cmp.get('v.' + attr);
        if (v instanceof Ref) v = v.get();
        var ev = new H.AuraEvent({ name: attr, type: cmp.getType() + ':' + attr, source: cmp, kind: 'COMPONENT', params: params || {} });
        if (domEvent) { ev.domEvent = domEvent; ev.target = domEvent.target; ev.currentTarget = domEvent.currentTarget; }
        var called = false;
        if (v instanceof H.Action) { v.setParams(params || {}); v._invoke(ev); called = true; }
        else if (v instanceof H.ActionRef) { v.toAction()._invoke(ev); called = true; }
        else if (typeof v === 'function') { try { v(ev); } catch (e) { H.reportError(e, attr); } called = true; }
        // component-level handlers (aura:handler name="change" etc. on the builtin itself)
        var mh = cmp._markupEvents && cmp._markupEvents[attr.toLowerCase()];
        if (!called && mh) { if (mh instanceof H.ActionRef) mh.toAction()._invoke(ev); }
        H.scheduleFlush();
        return ev;
      },
      icon: function (iconName, opts) { return H.sldsIcon(iconName, opts); },
      bool: function (key) { return H.truthyAttr(cmp.get(key)); },
      str: function (key) { var v = cmp.get(key); return v === undefined || v === null ? '' : String(v); },
      // Lazy body (for if/iteration style builtins)
      lazy: cmp._lazy || null,
      instantiate: function (nodes, scope) { return H.instantiate(nodes, scope); },
      Region: Region,
    };
    return h;
  }
  H.toolkit = toolkit;

  H.renderBuiltin = function (cmp, svgCtx) {
    var spec = cmp._def;
    if (!spec.render) {
      // a builtin without its own rendering just renders its body
      return toolkit(cmp).facet('v.body');
    }
    return spec.render(cmp, toolkit(cmp), svgCtx);
  };

  // =====================================================================
  // Placeholder for unknown tags
  // =====================================================================
  H.createPlaceholder = function (tag, config) {
    var key = 'harness:placeholder';
    var c = H.createComponent(key, { attributes: { tag: tag }, body: config.body || [], owner: config.owner, localId: config.localId });
    return c;
  };

  // =====================================================================
  // SLDS icons ("utility:close") using the sprite sheets
  // =====================================================================
  H.sldsIcon = function (iconName, opts) {
    opts = opts || {};
    var parts = String(iconName || 'utility:info').split(':');
    var cat = parts[0] || 'utility', name = parts[1] || 'info';
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', opts.svgClass || ('slds-icon slds-icon_' + (opts.size || 'small') + (cat === 'utility' ? ' slds-icon-text-default' : '')));
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(SVG_NS, 'use');
    var href = '/slds/icons/' + cat + '-sprite/svg/symbols.svg#' + name;
    use.setAttributeNS(XLINK_NS, 'xlink:href', href);
    use.setAttribute('href', href);
    svg.appendChild(use);
    return svg;
  };
})();

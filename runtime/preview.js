/* Preview page bootstrap: renders one Aura component, LWC component or record page. */
(function () {
  'use strict';
  var H = window.Harness;
  var X = window.AuraExpr;
  var CFG = window.__HARNESS_CONFIG__ || { query: {}, settings: {} };
  var Q = CFG.query || {};
  var DEFAULT_RECORD_ID = '001000000000001AAA';
  H.sampleMode = (CFG.settings && CFG.settings.sampleValues) || 'all';

  H.lwcReady = new Promise(function (ok) {
    if (H.lwc) return ok(H.lwc);
    H._lwcReadyResolve = ok;
  });

  function kebab(s) { return String(s).replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, ''); }
  function camel(s) { return String(s).replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); }); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  // ------------------------------------------------------------------ stand-ins for LWC imports the harness does not provide
  function noopProxy(label) {
    var target = function () {};
    var p = new Proxy(target, {
      get: function (t, k) {
        if (k === 'then') return undefined;
        if (k === Symbol.toPrimitive) return function () { return ''; };
        if (k === 'toString') return function () { return ''; };
        return p;
      },
      apply: function () { return Promise.resolve(undefined); },
      construct: function () { return p; },
    });
    return p;
  }
  window.__harnessMissing = function (spec, name) {
    H.unknown(spec + (name && name !== 'default' && name !== '*' ? ' { ' + name + ' }' : ''), 'module');
    if (/Event$/.test(name)) {
      return class extends CustomEvent {
        constructor(a, b) { super(typeof a === 'string' ? a : 'harness_missing', typeof a === 'string' ? b : { detail: a }); }
      };
    }
    if (/Mixin$/.test(name)) return function (Base) { return Base; };
    return noopProxy(spec + ':' + name);
  };

  // ------------------------------------------------------------------ LWC inside Aura
  H.defineBuiltin('harness:lwcHost', {
    attributes: {},
    render: function (cmp, h) {
      var wrap = el('span', 'harness-lwc-host');
      var name = cmp._lwcName;
      H.lwcReady.then(function () { return H.lwc.create('c', name); }).then(function (elm) {
        if (!cmp.isValid()) return;
        cmp._lwcEl = elm;
        var attrs = cmp._lwcAttrs || {};
        Object.keys(attrs).forEach(function (k) {
          var raw = attrs[k];
          var isAction = raw instanceof H.ActionRef || raw instanceof H.Action;
          if (!isAction && raw instanceof H.Ref) { var peek = H.untrack(function () { return raw.get(); }); isAction = peek instanceof H.Action; }
          if (isAction || (/^on/i.test(k) && raw instanceof H.Ref)) {
            var evName = k.replace(/^on/i, '').toLowerCase();
            elm.addEventListener(evName, function (e) {
              var a = raw instanceof H.Ref ? raw.get() : raw;
              if (a instanceof H.ActionRef) a = a.toAction();
              if (!(a instanceof H.Action)) return;
              var ev = new H.AuraEvent({ name: evName, type: 'c:' + name, source: cmp, kind: 'COMPONENT', params: e.detail && typeof e.detail === 'object' ? e.detail : { value: e.detail } });
              ev.domEvent = e;
              a._invoke(ev);
              H.scheduleFlush();
            });
            return;
          }
          h.watch(function () { return cmp.get('v.' + k); }, function (v) { try { elm[camel(k)] = v; } catch (e) { H.reportError(e, 'Setting ' + k + ' on c-' + kebab(name)); } });
        });
        var body = cmp._lwcBody || [];
        if (body.length) elm.appendChild(h.renderComps(body));
        wrap.appendChild(elm);
        // expose @api methods to Aura code: cmp.find('x').someMethod()
        for (var p in elm) {
          try {
            if (typeof elm[p] === 'function' && !(p in HTMLElement.prototype) && !(p in cmp)) {
              (function (m) { cmp[m] = function () { return elm[m].apply(elm, arguments); }; })(p);
            }
          } catch (e) { /* getter threw */ }
        }
        H.flushAfterRender();
      }).catch(function (e) { H.reportError(e, 'Loading LWC c:' + name); wrap.appendChild(el('div', 'harness-error-box', 'c:' + name + ': ' + e.message)); });
      return wrap;
    },
  });
  H.createLwcHost = function (def, config) {
    var attrs = {};
    Object.keys(config.attributes || {}).forEach(function (k) { attrs[k] = config.attributes[k]; });
    Object.keys(config.events || {}).forEach(function (k) { attrs[k] = config.events[k]; });
    var c = H.createComponent('harness:lwcHost', { owner: config.owner, localId: config.localId, attributes: attrs });
    c._lwcName = def.name;
    c._lwcAttrs = attrs;
    c._lwcBody = config.body || [];
    return c;
  };

  // ------------------------------------------------------------------ problems overlay (small badge in the corner)
  var badge;
  function updateBadge() {
    if (CFG.settings && CFG.settings.hideBadge) return;
    var n = H.errors.length;
    if (!n) return;
    if (!badge) {
      badge = el('button', 'harness-badge');
      badge.title = 'Problems in this preview';
      badge.onclick = function () { var p = document.querySelector('.harness-problems'); if (p) p.classList.toggle('is-open'); };
      document.body.appendChild(badge);
      var panel = el('div', 'harness-problems');
      document.body.appendChild(panel);
    }
    badge.textContent = n + (n === 1 ? ' problem' : ' problems');
    var panel2 = document.querySelector('.harness-problems');
    panel2.innerHTML = '';
    H.errors.slice(-50).forEach(function (e) {
      var row = el('div', 'harness-problems__row');
      row.appendChild(el('b', '', e.where ? e.where + ': ' : ''));
      row.appendChild(document.createTextNode(e.message));
      panel2.appendChild(row);
    });
  }
  H.onError = function () { setTimeout(updateBadge, 0); };

  // ------------------------------------------------------------------ helpers
  function parseAttrs() {
    if (!Q.attrs) return {};
    try { return JSON.parse(Q.attrs); } catch (e) { H.reportError(e, 'Attribute values'); return {}; }
  }
  function getJson(url) { return fetch(url).then(function (r) { return r.json(); }); }

  function describeAttributes(c) {
    var out = [];
    var seen = {};
    (c._levels || []).forEach(function (l) {
      var ad = l._def.attributes || {};
      Object.keys(ad).forEach(function (k) {
        if (seen[k.toLowerCase()]) return;
        seen[k.toLowerCase()] = 1;
        var t = String(ad[k].type || 'String');
        if (/aura\.(component|action)/i.test(t)) return;
        var v;
        try { v = H.untrack(function () { return c.get('v.' + k); }); } catch (e) { v = undefined; }
        if (v instanceof H.Component || (Array.isArray(v) && v[0] instanceof H.Component)) return;
        try { v = JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (e) { v = null; }
        out.push({ name: k, type: t, value: v, access: ad[k].access || '', sample: (c._sampled && c._sampled[k]) || '' });
      });
    });
    return out;
  }

  // ------------------------------------------------------------------ Aura
  function renderAura(root) {
    var name = Q.name;
    var frame = Q.frame || '';
    var want = [name];
    if (frame) want.push(frame);
    return H.ensureDefs(want).then(function () {
      var def = H.getDef(name);
      if (!def) throw new Error('Component ' + name + ' was not found in the project.');
      if (def.abstract) H.notice('This component is abstract: it is normally used only through components that extend it.');
      var attrs = parseAttrs();
      var declared = {};
      (def.attributes ? Object.keys(def.attributes) : []).forEach(function (k) { declared[k.toLowerCase()] = k; });
      var chainHasRecordId = H.untrack(function () { return true; });
      if (attrs.recordId === undefined && chainHasRecordId) attrs.recordId = Q.recordId || DEFAULT_RECORD_ID;
      if (attrs.sObjectName === undefined && Q.objectApiName) attrs.sObjectName = Q.objectApiName;
      H._sampleRoot = def.descriptor.toLowerCase();
      var cmp = H.createFromConfig(name, attrs);
      var top = cmp;
      if (frame && H.getDef(frame)) {
        top = buildFrame(frame, cmp);
      }
      H.root = top;
      H.renderInto(top, root, null);
      H.flushAfterRender();
      H.scheduleFlush();
      H.post({ type: 'ready', kind: 'aura', name: name, attributes: describeAttributes(cmp) });
    });
  }

  function buildFrame(frameName, inner) {
    var fdef = H.getDef(frameName);
    var attrs = { body: [inner] };
    var all = {};
    var d = fdef, guard = 0;
    while (d && guard++ < 10) { Object.keys(d.attributes || {}).forEach(function (k) { all[k] = d.attributes[k]; }); d = d.extendsDesc ? H.getDef(d.extendsDesc) : null; if (d && d.builtin) break; }
    Object.keys(all).forEach(function (k) {
      var a = all[k];
      if (!/aura\.component\[\]/i.test(a.type || '') || k.toLowerCase() === 'body' || a.defaultMarkup) return;
      var lk = k.toLowerCase();
      if (/nav|menu/.test(lk)) attrs[k] = [H.createComponent('harness:siteNav', {})];
      else if (/search/.test(lk)) attrs[k] = [H.createComponent('harness:siteSearch', {})];
      else if (/profile|user|account/.test(lk)) attrs[k] = [H.createComponent('harness:siteProfile', {})];
    });
    return H.createFromConfig(frameName, attrs);
  }

  // ------------------------------------------------------------------ LWC
  function renderLwc(root) {
    var name = Q.name.replace(/^c:/, '').replace(/^c\//, '');
    var lwcSamples = H.sampleMode === 'off' ? Promise.resolve({}) : getJson('/api/lwc/samples?name=' + encodeURIComponent(name)).catch(function () { return {}; });
    var publicProps = getJson('/api/lwc/props?name=' + encodeURIComponent(name)).catch(function () { return []; });
    return Promise.all([H.lwcReady.then(function () { return H.lwc.create('c', name); }), lwcSamples, publicProps]).then(function (r) {
      var elm = r[0], smp = r[1] || {};
      Object.defineProperty(elm, '__harnessProps', { value: r[2] || [], enumerable: false });
      var attrs = parseAttrs();
      var sampled = {};
      Object.keys(smp).forEach(function (k) {
        if (attrs[k] !== undefined) return;
        var cur;
        try { cur = elm[k]; } catch (e) { return; }
        if (cur !== undefined && cur !== null && cur !== '') return;
        attrs[k] = smp[k].value;
        sampled[k] = smp[k].from;
      });
      Object.defineProperty(elm, '__harnessSampled', { value: sampled, enumerable: false });
      if (attrs.recordId === undefined) attrs.recordId = Q.recordId || DEFAULT_RECORD_ID;
      if (attrs.objectApiName === undefined && Q.objectApiName) attrs.objectApiName = Q.objectApiName;
      Object.keys(attrs).forEach(function (k) { try { elm[camel(k)] = attrs[k]; } catch (e) { /* not a public property */ } });
      var frame = Q.frame || '';
      if (frame) {
        return H.ensureDefs([frame]).then(function () {
          var host = H.createComponent('harness:element', { attributes: {} });
          host._element = elm;
          var top = buildFrame(frame, host);
          H.root = top;
          H.renderInto(top, root, null);
          H.flushAfterRender();
          H.post({ type: 'ready', kind: 'lwc', name: name, attributes: lwcProps(elm, attrs) });
        });
      }
      root.appendChild(elm);
      H.post({ type: 'ready', kind: 'lwc', name: name, attributes: lwcProps(elm, attrs) });
    });
  }
  H.defineBuiltin('harness:element', { render: function (cmp) { return cmp._element || document.createComment(''); } });
  // Public (@api) properties only, as listed by the server; falls back to scanning the element.
  function lwcProps(elm, attrs) {
    var out = [];
    var seen = {};
    var names = elm.__harnessProps && elm.__harnessProps.length ? elm.__harnessProps : null;
    var list = [];
    if (names) list = names;
    else for (var q in elm) list.push(q);
    list.forEach(function (p) {
      if (seen[p]) return;
      if (!names && (p in HTMLElement.prototype || /^(aria[A-Z]|role$|_|connectedCallback|disconnectedCallback|renderedCallback|errorCallback|render$|template$)/.test(p))) return;
      var v;
      try { v = elm[p]; } catch (e) { return; }
      if (typeof v === 'function') return;
      seen[p] = 1;
      try { v = JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (e) { v = null; }
      out.push({ name: p, type: v === null ? 'String' : Array.isArray(v) ? 'List' : typeof v === 'boolean' ? 'Boolean' : typeof v === 'number' ? 'Integer' : typeof v === 'object' ? 'Object' : 'String', value: v, sample: (elm.__harnessSampled || {})[p] || '' });
    });
    return out;
  }

  // ------------------------------------------------------------------ Record pages (FlexiPage)
  function renderFlexipage(root) {
    return getJson('/api/flexipage?name=' + encodeURIComponent(Q.name)).then(function (fp) {
      if (fp.error) throw new Error('Record page ' + Q.name + ' not found');
      var obj = fp.sobjectType || Q.objectApiName || 'Account';
      Q.objectApiName = obj;
      var recordP = getJson('/api/record?object=' + encodeURIComponent(obj));
      var objP = getJson('/api/object?name=' + encodeURIComponent(obj));
      var regions = {};
      fp.regions.forEach(function (r) { regions[r.name] = r; });
      // Preload Aura defs for custom components
      var custom = [];
      fp.regions.forEach(function (r) { r.items.forEach(function (it) { if (it.component && it.component.indexOf(':') < 0) custom.push('c:' + it.component); else if (it.component && /^c:/.test(it.component)) custom.push(it.component); }); });
      return Promise.all([recordP, objP, H.ensureDefs(custom)]).then(function (res) {
        var ctx = { fp: fp, regions: regions, record: res[0], object: res[1], obj: obj };
        var page = el('div', 'harness-flexipage harness-flexipage--' + kebab(fp.type || 'page'));
        var mains = fp.regions.filter(function (r) { return r.type !== 'Facet'; });
        var header = mains.filter(function (r) { return /^header$/i.test(r.name); });
        var cols = mains.filter(function (r) { return !/^header$|^utilityItems$|^backgroundComponents$/i.test(r.name); });
        var utility = mains.filter(function (r) { return /^utilityItems$/i.test(r.name); });
        header.forEach(function (r) { page.appendChild(renderRegion(r, ctx)); });
        if (cols.length) {
          var grid = el('div', 'slds-grid slds-wrap slds-gutters_x-small harness-flexipage__cols');
          cols.forEach(function (r) {
            var size = /side|left|right/i.test(r.name) ? 'slds-size_1-of-1 slds-large-size_4-of-12' : (cols.length > 1 ? 'slds-size_1-of-1 slds-large-size_8-of-12' : 'slds-size_1-of-1');
            if (cols.length >= 3) size = /main/i.test(r.name) ? 'slds-size_1-of-1 slds-large-size_6-of-12' : 'slds-size_1-of-1 slds-large-size_3-of-12';
            var col = el('div', 'slds-col ' + size);
            col.appendChild(renderRegion(r, ctx));
            grid.appendChild(col);
          });
          page.appendChild(grid);
        }
        if (utility.length) {
          var bar = el('div', 'slds-utility-bar_container harness-utility-bar');
          var ul = el('ul', 'slds-utility-bar');
          utility[0].items.forEach(function (it) {
            var li = el('li', 'slds-utility-bar__item');
            var b = el('button', 'slds-button slds-utility-bar__action', titleFor(it));
            li.appendChild(b);
            ul.appendChild(li);
          });
          bar.appendChild(ul);
          page.appendChild(bar);
        }
        root.appendChild(page);
        H.flushAfterRender();
        H.scheduleFlush();
        H.post({ type: 'ready', kind: 'flexipage', name: Q.name, attributes: [] });
      });
    });
  }
  function titleFor(it) {
    var p = it.props || {};
    var t = p.title || p.label || p.customTitle || p.relatedListApiName || '';
    if (/^Standard\.Tab\./.test(t)) t = t.replace(/^Standard\.Tab\./, '');
    return t || String(it.component || it.field || '').split(':').pop();
  }
  function renderRegion(r, ctx) {
    var box = el('div', 'harness-region');
    box.setAttribute('data-region', r.name);
    r.items.forEach(function (it) { box.appendChild(renderItem(it, ctx)); });
    return box;
  }
  function facet(name, ctx) { return ctx.regions[name] || { name: name, items: [] }; }
  function card(title, body, icon) {
    var a = el('article', 'slds-card harness-card');
    var hd = el('div', 'slds-card__header slds-grid');
    var hh = el('header', 'slds-media slds-media_center slds-has-flexi-truncate');
    if (icon) { var f = el('div', 'slds-media__figure'); var ic = el('span', 'slds-icon_container slds-icon-' + icon.replace(':', '-').replace(/_/g, '-')); ic.appendChild(H.sldsIcon(icon, { svgClass: 'slds-icon slds-icon_small' })); f.appendChild(ic); hh.appendChild(f); }
    var mb = el('div', 'slds-media__body');
    var h2 = el('h2', 'slds-card__header-title');
    h2.appendChild(el('span', 'slds-truncate', title));
    mb.appendChild(h2); hh.appendChild(mb); hd.appendChild(hh); a.appendChild(hd);
    var b = el('div', 'slds-card__body slds-card__body_inner');
    if (body) b.appendChild(body);
    a.appendChild(b);
    return a;
  }
  function fieldInfo(ctx, name) {
    var f = (ctx.object.fields || []).filter(function (x) { return x.name.toLowerCase() === String(name).toLowerCase(); })[0];
    return f || { name: name, label: String(name).replace(/__c$/, '').replace(/_/g, ' '), type: 'Text' };
  }
  function fieldValue(ctx, name) {
    var v = ctx.record[name];
    if (v === undefined) { var k = Object.keys(ctx.record).filter(function (x) { return x.toLowerCase() === String(name).toLowerCase(); })[0]; v = k ? ctx.record[k] : ''; }
    return v === null || v === undefined ? '' : v;
  }
  function outputField(ctx, name) {
    var fi = fieldInfo(ctx, name);
    var w = el('div', 'slds-form-element slds-form-element_readonly slds-form-element_stacked');
    w.appendChild(el('span', 'slds-form-element__label', fi.label));
    var c = el('div', 'slds-form-element__control');
    var v = fieldValue(ctx, fi.name);
    if (fi.type === 'Checkbox') { v = v ? '\u2611' : '\u2610'; }
    if (fi.type === 'Currency' && v !== '') v = H.fmtNumber(v, { style: 'currency', currency: 'USD' });
    if ((fi.type === 'Date' || fi.type === 'DateTime') && v) v = H.fmtDate(v, fi.type === 'Date' ? 'MMM d, yyyy' : 'MMM d, yyyy h:mm a');
    c.appendChild(el('div', 'slds-form-element__static', String(v)));
    w.appendChild(c);
    return w;
  }
  function fieldGrid(ctx, names) {
    var g = el('div', 'slds-grid slds-wrap slds-gutters_small');
    names.forEach(function (n) { var col = el('div', 'slds-col slds-size_1-of-2'); col.appendChild(outputField(ctx, n)); g.appendChild(col); });
    return g;
  }
  function renderItem(it, ctx) {
    if (it.field) {
      return outputField(ctx, it.field.replace(/^Record\./, ''));
    }
    var name = it.component || '';
    var p = it.props || {};
    var ln = name.toLowerCase();
    try {
      if (ln === 'flexipage:tabset' || ln === 'flexipage:tabset2') {
        var tabsFacet = facet(p.tabs, ctx);
        var wrap = el('div', 'slds-tabs_default slds-card harness-card');
        var nav = el('ul', 'slds-tabs_default__nav');
        var contents = [];
        tabsFacet.items.forEach(function (t, i) {
          var li = el('li', 'slds-tabs_default__item' + (i === 0 ? ' slds-is-active' : ''));
          var a = el('a', 'slds-tabs_default__link', titleFor(t));
          a.href = 'javascript:void(0)';
          li.appendChild(a);
          nav.appendChild(li);
          var content = el('div', 'slds-tabs_default__content ' + (i === 0 ? 'slds-show' : 'slds-hide'));
          content.appendChild(renderRegion(facet((t.props || {}).body, ctx), ctx));
          contents.push(content);
          a.onclick = function () {
            Array.prototype.forEach.call(nav.children, function (x) { x.classList.remove('slds-is-active'); });
            li.classList.add('slds-is-active');
            contents.forEach(function (c, j) { c.className = 'slds-tabs_default__content ' + (j === i ? 'slds-show' : 'slds-hide'); });
          };
        });
        wrap.appendChild(nav);
        contents.forEach(function (c) { wrap.appendChild(c); });
        return wrap;
      }
      if (ln === 'flexipage:column') return renderRegion(facet(p.body, ctx), ctx);
      if (ln === 'flexipage:fieldsection') {
        var colsF = facet(p.columns, ctx);
        var g = el('div', 'slds-grid slds-wrap slds-gutters_small');
        colsF.items.forEach(function (c) { var col = el('div', 'slds-col slds-size_1-of-' + Math.max(1, colsF.items.length)); col.appendChild(renderRegion(facet((c.props || {}).body, ctx), ctx)); g.appendChild(col); });
        var sec = el('div', 'slds-section slds-is-open');
        var title = el('h3', 'slds-section__title slds-theme_shade');
        title.appendChild(el('span', 'slds-truncate slds-p-horizontal_small', (p.label || 'Information').replace(/^@@@SFDC|@@@$/g, '')));
        sec.appendChild(title);
        var sc = el('div', 'slds-section__content');
        sc.appendChild(g);
        sec.appendChild(sc);
        return sec;
      }
      if (ln === 'flexipage:richtext') { var d = el('div', 'slds-card harness-card slds-p-around_small'); d.innerHTML = p.richTextValue || p.decorate || ''; return d; }
      if (ln === 'force:highlightspanel') {
        var hdr = el('div', 'slds-page-header slds-page-header_record-home harness-card');
        var row = el('div', 'slds-page-header__row');
        var col = el('div', 'slds-page-header__col-title');
        var media = el('div', 'slds-media');
        var fig = el('div', 'slds-media__figure');
        var ic = el('span', 'slds-icon_container slds-icon-standard-' + kebab(ctx.obj).replace(/_/g, '-'));
        ic.appendChild(H.sldsIcon('standard:' + (ctx.obj.toLowerCase().indexOf('__') > 0 ? 'custom' : ctx.obj.toLowerCase()), { svgClass: 'slds-icon slds-page-header__icon' }));
        fig.appendChild(ic);
        var mb = el('div', 'slds-media__body');
        mb.appendChild(el('span', 'slds-page-header__name-meta', ctx.object.label || ctx.obj));
        mb.appendChild(el('h1', 'slds-page-header__title slds-truncate', String(ctx.record.Name || ctx.record.Subject || ctx.record.CaseNumber || 'Sample record')));
        media.appendChild(fig); media.appendChild(mb); col.appendChild(media); row.appendChild(col);
        var acts = el('div', 'slds-page-header__col-actions');
        var bg = el('div', 'slds-button-group');
        ['Edit', 'Delete', 'Clone'].forEach(function (t) { bg.appendChild(el('button', 'slds-button slds-button_neutral', t)); });
        acts.appendChild(bg); row.appendChild(acts);
        hdr.appendChild(row);
        return hdr;
      }
      if (ln === 'force:detailpanel' || ln === 'force:recorddetailpanelmobile') {
        var names = (ctx.object.fields || []).slice(0, 14).map(function (f) { return f.name; });
        return card('Details', fieldGrid(ctx, names));
      }
      if (ln === 'force:relatedlistsinglecontainer' || ln === 'force:relatedlistcontainer' || ln === 'lst:dynamicrelatedlist') {
        var t = p.relatedListApiName || p.relatedListLabel || 'Related lists';
        var tbl = el('div', 'slds-text-color_weak slds-text-body_small', 'Related records are not available offline.');
        return card(String(t).replace(/__r$/, '').replace(/_/g, ' '), tbl, 'standard:related_list');
      }
      // custom component (no namespace or c:)
      if (name && (name.indexOf(':') < 0 || /^c:/i.test(name))) {
        var cname = name.replace(/^c:/i, '');
        var holder = el('div', 'harness-flexipage__cmp');
        var attrs = {};
        Object.keys(p).forEach(function (k) { attrs[k] = p[k]; });
        attrs.recordId = attrs.recordId || Q.recordId || DEFAULT_RECORD_ID;
        attrs.sObjectName = attrs.sObjectName || ctx.obj;
        var def = H.getDef('c:' + cname);
        if (def && def.kind === 'lwc') {
          H.lwcReady.then(function () { return H.lwc.create('c', cname); }).then(function (elm) {
            attrs.objectApiName = ctx.obj;
            Object.keys(attrs).forEach(function (k) { try { elm[camel(k)] = attrs[k]; } catch (e) {} });
            holder.appendChild(elm);
          }).catch(function (e) { H.reportError(e, 'c:' + cname); });
        } else if (def) {
          var c = H.createFromConfig('c:' + cname, attrs);
          H.renderInto(c, holder, null);
        } else {
          holder.appendChild(card(cname, el('div', 'slds-text-color_weak', 'Component not found in project')));
          H.unknown('c:' + cname, 'flexipage');
        }
        return holder;
      }
      // standard component we only show as a titled box
      return card(titleFor(it) || name, el('div', 'slds-text-color_weak slds-text-body_small', name + ' (standard component, shown as a placeholder)'));
    } catch (e) {
      H.reportError(e, 'Record page item ' + name);
      return el('div', 'harness-error-box', name + ': ' + e.message);
    }
  }

  // ------------------------------------------------------------------ boot
  function start() {
    var root = document.getElementById('harness-root');
    var w = Q.width;
    if (w) document.body.classList.add('harness-fixed-width');
    var labelsP = getJson('/api/labels').then(H.setLabels).catch(function () {});
    var infoP = getJson('/api/project').then(function (p) { H.projectInfo = p; }).catch(function () {});
    Promise.all([labelsP, infoP]).then(function () {
      if (!Q.name) { root.appendChild(el('div', 'harness-empty', 'Pick a component on the left.')); return; }
      var type = Q.type || 'aura';
      if (type === 'lwc') return renderLwc(root);
      if (type === 'flexipage') return renderFlexipage(root);
      return renderAura(root);
    }).catch(function (e) {
      H.reportError(e, 'Preview');
      root.appendChild(el('div', 'harness-error-box', e.message));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

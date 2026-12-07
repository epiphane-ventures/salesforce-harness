/* Built-in Aura tags: aura:*, ltng:*, force:*, forceCommunity:* bases, and system event defaults.

   HOW BUILT-INS ARE DEFINED (used by lightning.js and ui.js too):

   Harness.defineBuiltin('ns:name', {
     attributes: { label: { type: 'String', default: 'x' }, onclick: { type: 'Aura.Action' }, ... },
     lazyBody: false,          // true = body is NOT instantiated; render gets h.lazy = { template, scope, sets }
     init(cmp) {},             // after attributes are set, before render
     render(cmp, h) { return Node | Node[] },   // build DOM once; keep it updated with h.watch
     afterRender(cmp) {},      // after the DOM is in the document
     unrender(cmp) {},
     destroy(cmp) {},
     methods: { focus(cmp, ...args) {} },       // callable as cmp.focus(...)
     controller: { name(cmp, event, helper) {} } // optional client actions for c.name
   });

   Inside render, `cmp` is a normal component: cmp.get('v.label'), cmp.set('v.value', x).
   The toolkit `h`:
     h.el(tag, props, children)   create element. props: class, style(obj), text, html, on<event>: fn, other attributes
     h.watch(getter, apply)       getter is tracked; apply(newValue, oldValue, isFirst) runs when it changes
     h.text(getterOrKey)          text node kept in sync
     h.facet('v.body')            DocumentFragment rendering an Aura.Component[] attribute, kept in sync
     h.fire('onclick', params, domEvent)  call the Aura.Action passed in attribute 'onclick'
     h.icon('utility:close', { size: 'x-small', svgClass })  SLDS sprite icon <svg>
     h.bool('v.disabled'), h.str('v.label')
   Values for an Aura.Action attribute fired with h.fire produce an event whose getSource() is cmp and
   getParam(name) reads params.
*/
(function () {
  'use strict';
  var H = window.Harness;
  var X = window.AuraExpr;
  var def = H.defineBuiltin;

  function lowerKeys(o) { var r = {}; for (var k in o) r[k.toLowerCase()] = o[k]; return r; }

  // ---------------------------------------------------------------- aura:if / aura:renderIf
  function ifSpec() {
    return {
      attributes: { isTrue: { type: 'Boolean' }, else: { type: 'Aura.Component[]' } },
      lazyBody: true,
      render: function (cmp, h) {
        var lazy = h.lazy || {};
        var region = new h.Region(cmp);
        return region.init(function () {
          h.watch(function () { return X.truthy(cmp.get('v.isTrue')); }, function (val, old, first) {
            if (!first && val === old) return;
            var comps;
            if (val) comps = lazy.template ? H.instantiate(lazy.template, lazy.scope) : (lazy.comps || []);
            else if (lazy.sets && lazy.sets['else']) comps = H.instantiate(lazy.sets['else'], lazy.scope);
            else { var e = cmp.get('v.else'); comps = Array.isArray(e) ? e : []; }
            if (lazy.comps && val) region.setComponents(comps);
            else region.replaceDestroying(comps);
          });
        });
      },
    };
  }
  def('aura:if', ifSpec());
  def('aura:renderIf', ifSpec());

  // ---------------------------------------------------------------- aura:iteration
  def('aura:iteration', {
    attributes: { items: { type: 'List' }, var: { type: 'String', default: 'item' }, indexVar: { type: 'String' }, start: { type: 'Integer' }, end: { type: 'Integer' }, loaded: { type: 'Boolean' }, template: { type: 'Aura.ComponentDefRef[]' } },
    lazyBody: true,
    render: function (cmp, h) {
      var lazy = h.lazy || {};
      var region = new h.Region(cmp);
      var itemsRaw = cmp._store.values[cmp._store.canon('items')];
      return region.init(function () {
        h.watch(function () {
          var items = cmp.get('v.items');
          return { items: items, start: cmp.get('v.start'), end: cmp.get('v.end'), len: items && items.length };
        }, function (st) {
          var items = st.items;
          var arr = [];
          if (Array.isArray(items)) arr = items;
          else if (items && typeof items === 'object') arr = Object.keys(items).map(function (k) { return items[k]; });
          var s = st.start == null || st.start === '' ? 0 : +st.start;
          var e = st.end == null || st.end === '' ? arr.length : Math.min(+st.end, arr.length);
          var varName = cmp.get('v.var') || 'item';
          var idxName = cmp.get('v.indexVar');
          var comps = [];
          for (var i = s; i < e; i++) {
            var locals = {};
            locals[varName] = arr[i];
            if (idxName) locals[idxName] = i;
            var scope = { owner: lazy.scope ? lazy.scope.owner : cmp._owner, locals: locals, parent: lazy.scope || null, itemsRef: itemsRaw instanceof H.Ref ? itemsRaw : null };
            comps = comps.concat(H.instantiate(lazy.template || [], scope));
          }
          region.replaceDestroying(comps);
        });
      });
    },
  });

  // ---------------------------------------------------------------- simple aura tags
  def('aura:text', {
    attributes: { value: { type: 'String' } },
    render: function (cmp, h) { return h.text('v.value'); },
  });
  def('aura:expression', {
    attributes: { value: { type: 'Object' } },
    render: function (cmp, h) {
      var region = new h.Region(cmp);
      return region.init(function () { h.watch(function () { return cmp.get('v.value'); }, function (v) { region.setValue(v); }); });
    },
  });
  def('aura:unescapedHtml', {
    attributes: { value: { type: 'String' } },
    render: function (cmp, h) {
      var region = new h.Region(cmp);
      return region.init(function () {
        h.watch(function () { return cmp.get('v.value'); }, function (v) {
          region.clear();
          var t = document.createElement('template');
          t.innerHTML = v == null ? '' : String(v);
          region.parent().insertBefore(t.content, region.end);
        });
      });
    },
  });
  def('aura:html', {
    attributes: { tag: { type: 'String', default: 'div' }, HTMLAttributes: { type: 'Map' }, body: { type: 'Aura.Component[]' } },
    render: function (cmp, h) {
      var el = document.createElement(cmp.get('v.tag') || 'div');
      h.watch(function () { return cmp.get('v.HTMLAttributes'); }, function (a) {
        if (a && typeof a === 'object') Object.keys(a).forEach(function (k) {
          var v = a[k];
          if (typeof v === 'function' || v instanceof H.Action || v instanceof H.ActionRef) {
            el.addEventListener(k.replace(/^on/i, '').toLowerCase(), function (e) { H.decorateDomEvent(e, cmp); if (typeof v === 'function') v(e); else (v.toAction ? v.toAction() : v)._invoke(e); H.scheduleFlush(); });
          } else H.setDomAttr(el, k, v);
        });
      });
      el.appendChild(h.facet('v.body'));
      return el;
    },
  });
  ['aura:component', 'aura:application', 'aura:template'].forEach(function (n) {
    def(n, { attributes: { body: { type: 'Aura.Component[]' } } });
  });

  // ---------------------------------------------------------------- base components that custom components extend
  ['ltng:outApp', 'ltng:outAppUnstyled', 'force:slds', 'forceCommunity:layout'].forEach(function (n) {
    def(n, { attributes: { body: { type: 'Aura.Component[]' } } });
  });

  def('forceCommunity:navigationMenuBase', {
    attributes: { menuItems: { type: 'Object[]', default: '[]' }, body: { type: 'Aura.Component[]' } },
    init: function (cmp) {
      H.loadNavMenu(H.CFG.query.menu || '').then(function (items) { cmp.set('v.menuItems', items); H.scheduleFlush(); });
    },
    methods: {
      navigate: function (cmp, menuItemId) {
        var items = cmp.get('v.menuItems') || [];
        var all = [];
        items.forEach(function (i) { all.push(i); (i.subMenu || []).forEach(function (s) { all.push(s); }); });
        var hit = all.filter(function (i) { return String(i.id) === String(menuItemId); })[0];
        H.notice('Navigate to menu item: ' + (hit ? hit.label + ' (' + (hit.target || '') + ')' : menuItemId));
        all.forEach(function (i) { i.active = hit && i.id === hit.id; });
        cmp.set('v.menuItems', items);
      },
    },
  });
  // also available as a client action c.navigate in some implementations
  H.builtin('forceCommunity:navigationMenuBase').controller = {
    navigate: function (cmp, event) { var id = event && event.getParam ? (event.getParam('menuItemId') || (event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.menuItemId)) : null; cmp.navigate(id); },
  };

  // ---------------------------------------------------------------- ltng:require
  var loadedStyles = new Set();
  var loadedScripts = new Map();
  function splitList(v) {
    if (v === undefined || v === null || v === '') return [];
    if (Array.isArray(v)) return v.reduce(function (a, x) { return a.concat(splitList(x)); }, []);
    return String(v).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function loadScript(url) {
    if (loadedScripts.has(url)) return loadedScripts.get(url);
    var p = new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = url;
      s.onload = function () { ok(); };
      s.onerror = function () { H.reportError(new Error('Could not load script ' + url), 'ltng:require'); ok(); };
      document.head.appendChild(s);
    });
    loadedScripts.set(url, p);
    return p;
  }
  function loadStyle(url) {
    if (loadedStyles.has(url)) return Promise.resolve();
    loadedStyles.add(url);
    return new Promise(function (ok) {
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = url;
      l.onload = function () { ok(); };
      l.onerror = function () { H.reportError(new Error('Could not load stylesheet ' + url), 'ltng:require'); ok(); };
      var custom = document.getElementById('harness-custom-css');
      if (custom) document.head.insertBefore(l, custom); else document.head.appendChild(l);
    });
  }
  H.loadScript = loadScript; H.loadStyle = loadStyle;
  def('ltng:require', {
    attributes: { styles: { type: 'String[]' }, scripts: { type: 'String[]' }, afterScriptsLoaded: { type: 'Aura.Action' }, beforeLoadingResources: { type: 'Aura.Action' } },
    render: function (cmp, h) {
      var styles = splitList(cmp.get('v.styles'));
      var scripts = splitList(cmp.get('v.scripts'));
      Promise.all(styles.map(loadStyle)).then(function () {
        return scripts.reduce(function (p, u) { return p.then(function () { return loadScript(u); }); }, Promise.resolve());
      }).then(function () {
        if (cmp.isValid()) h.fire('afterScriptsLoaded', {});
      });
      return document.createComment(' ltng:require ');
    },
  });

  // ---------------------------------------------------------------- force:recordData
  def('force:recordData', {
    attributes: { recordId: { type: 'String' }, fields: { type: 'String[]' }, layoutType: { type: 'String' }, mode: { type: 'String', default: 'VIEW' }, targetFields: { type: 'Object' }, targetRecord: { type: 'Object' }, targetError: { type: 'String' }, recordUpdated: { type: 'Aura.Action' }, objectApiName: { type: 'String' } },
    init: function (cmp) {
      var h = H.toolkit(cmp);
      h.watch(function () { return cmp.get('v.recordId'); }, function (id) { if (id) loadRecord(cmp, 'LOADED'); });
    },
    render: function () { return document.createComment(' force:recordData '); },
    methods: {
      reloadRecord: function (cmp, skipCache, cb) { loadRecord(cmp, 'LOADED', cb); },
      saveRecord: function (cmp, cb) {
        setTimeout(function () {
          var res = { state: 'SUCCESS', recordId: cmp.get('v.recordId') || '001000000000001AAA', error: [] };
          H.notice('Record saved (sample - nothing was sent to Salesforce)');
          if (typeof cb === 'function') { try { cb(res); } catch (e) { H.reportError(e, 'saveRecord callback'); } }
          H.toolkit(cmp).fire('recordUpdated', { changeType: 'CHANGED', changedFields: {} });
          H.scheduleFlush();
        }, 100);
      },
      getNewRecord: function (cmp, objectApiName, recordTypeId, skipCache, cb) {
        cmp.set('v.objectApiName', objectApiName);
        fetch('/api/object?name=' + encodeURIComponent(objectApiName || 'Account')).then(function (r) { return r.json(); }).then(function (o) {
          var rec = { apiName: o.name };
          (o.fields || []).forEach(function (f) { rec[f.name] = null; });
          cmp.set('v.targetFields', rec);
          cmp.set('v.targetRecord', { apiName: o.name, fields: {} });
          if (typeof cb === 'function') cb();
          H.scheduleFlush();
        });
      },
      deleteRecord: function (cmp, cb) { setTimeout(function () { H.notice('Record deleted (sample)'); if (typeof cb === 'function') cb({ state: 'SUCCESS' }); H.scheduleFlush(); }, 100); },
    },
  });
  function guessObject(cmp) {
    var o = cmp.get('v.objectApiName') || H.CFG.query.objectApiName;
    if (o) return o;
    var f = cmp.get('v.fields');
    var first = Array.isArray(f) ? f[0] : typeof f === 'string' ? f.split(',')[0] : '';
    if (first && first.indexOf('.') > 0) return first.split('.')[0];
    var id = String(cmp.get('v.recordId') || '');
    var prefixes = { '001': 'Account', '003': 'Contact', '500': 'Case', '801': 'Order', '005': 'User', '006': 'Opportunity', '00Q': 'Lead', '02i': 'Asset', '0WO': 'WorkOrder', '01t': 'Product2' };
    return prefixes[id.slice(0, 3)] || 'Account';
  }
  function loadRecord(cmp, changeType, cb) {
    var obj = guessObject(cmp);
    fetch('/api/record?object=' + encodeURIComponent(obj)).then(function (r) { return r.json(); }).then(function (rec) {
      if (!cmp.isValid()) return;
      rec.Id = cmp.get('v.recordId') || rec.Id;
      var fields = {};
      Object.keys(rec).forEach(function (k) { if (k !== 'attributes') fields[k] = { value: rec[k], displayValue: null }; });
      cmp.set('v.targetFields', rec);
      cmp.set('v.targetRecord', { apiName: obj, id: rec.Id, fields: fields });
      cmp.set('v.targetError', null);
      H.toolkit(cmp).fire('recordUpdated', { changeType: changeType });
      if (typeof cb === 'function') cb();
      H.scheduleFlush();
    });
  }

  // ---------------------------------------------------------------- force:inputField / force:outputField (legacy)
  def('force:inputField', {
    attributes: { value: { type: 'Object' }, class: { type: 'String' }, required: { type: 'Boolean' }, disabled: { type: 'Boolean' } },
    render: function (cmp, h) {
      var input = h.el('input', { class: 'slds-input ' + h.str('v.class'), type: 'text' });
      h.watch(function () { return cmp.get('v.value'); }, function (v) { if (input.value !== String(v == null ? '' : v)) input.value = v == null ? '' : v; });
      input.addEventListener('input', function () { cmp.set('v.value', input.value); H.scheduleFlush(); });
      return input;
    },
  });
  def('force:outputField', {
    attributes: { value: { type: 'Object' }, class: { type: 'String' } },
    render: function (cmp, h) { return h.el('span', { class: h.str('v.class') }, [h.text('v.value')]); },
  });

  // ---------------------------------------------------------------- lightningsnapin
  def('lightningsnapin:prechatAPI', {
    attributes: {},
    render: function () { return document.createComment(' prechatAPI '); },
    methods: {
      getPrechatFields: function () { return [{ name: 'FirstName', label: 'First Name', type: 'inputText', required: true, value: '' }, { name: 'LastName', label: 'Last Name', type: 'inputText', required: true, value: '' }, { name: 'Email', label: 'Email', type: 'inputEmail', required: true, value: '' }]; },
      startChat: function () { H.notice('Start chat requested (not available offline)'); },
      validateFields: function () { return { valid: true }; },
    },
  });

  // ---------------------------------------------------------------- harness helpers
  def('harness:placeholder', {
    attributes: { tag: { type: 'String' }, body: { type: 'Aura.Component[]' } },
    render: function (cmp, h) {
      var box = h.el('div', { class: 'harness-placeholder', title: 'Not available offline: ' + cmp.get('v.tag') }, [
        h.el('span', { class: 'harness-placeholder__tag', text: cmp.get('v.tag') }),
      ]);
      box.appendChild(h.facet('v.body'));
      return box;
    },
  });

  // Site frame helpers: navigation, search and profile placeholders
  def('harness:siteNav', {
    attributes: { menuItems: { type: 'Object[]' } },
    init: function (cmp) { H.loadNavMenu(H.CFG.query.menu || '').then(function (items) { cmp.set('v.menuItems', items); }); },
    render: function (cmp, h) {
      var ul = h.el('ul', { class: 'harness-site-nav' });
      h.watch(function () { return cmp.get('v.menuItems') || []; }, function (items) {
        ul.innerHTML = '';
        items.forEach(function (it) {
          var li = h.el('li', { class: 'harness-site-nav__item' + (it.active ? ' is-active' : '') }, [h.el('a', { href: 'javascript:void(0)', text: it.label, onclick: function () { H.notice('Navigate to: ' + it.label + ' (' + (it.target || '') + ')'); } })]);
          ul.appendChild(li);
        });
      });
      return h.el('nav', { class: 'harness-site-nav-wrap' }, [ul]);
    },
  });
  def('harness:siteSearch', {
    render: function (cmp, h) { return h.el('div', { class: 'slds-form-element harness-site-search' }, [h.el('input', { class: 'slds-input', type: 'search', placeholder: 'Search...' })]); },
  });
  def('harness:siteProfile', {
    render: function (cmp, h) { return h.el('div', { class: 'harness-site-profile' }, [h.el('span', { class: 'slds-avatar slds-avatar_circle slds-avatar_small' }, [h.el('abbr', { class: 'slds-avatar__initials slds-icon-standard-user', text: 'SU' })]), h.el('span', { class: 'harness-site-profile__name', text: H.currentUser.Name })]); },
  });

  // ---------------------------------------------------------------- navigation menus
  var menuCache = new Map();
  H.loadNavMenu = function (name) {
    if (menuCache.has(name)) return menuCache.get(name);
    var p = fetch('/api/navmenu?name=' + encodeURIComponent(name || ((H.projectInfo && H.projectInfo.navMenus && H.projectInfo.navMenus[0]) || ''))).then(function (r) { return r.json(); }).then(function (j) {
      var n = 0;
      var conv = function (it) {
        return { id: ++n, label: it.label || '', type: it.type || '', target: it.target || '', active: n === 1, subMenu: (it.subMenu || []).map(conv), href: it.target || '' };
      };
      return (j.items || []).map(conv);
    }).catch(function () { return []; });
    menuCache.set(name, p);
    return p;
  };

  // ---------------------------------------------------------------- toasts / notices
  var toastBox = null;
  function ensureToastBox() {
    if (toastBox && toastBox.parentNode) return toastBox;
    toastBox = document.createElement('div');
    toastBox.className = 'slds-notify_container slds-is-fixed harness-toasts';
    document.body.appendChild(toastBox);
    return toastBox;
  }
  H.showToast = function (o) {
    o = o || {};
    var type = (o.type || o.variant || 'info').toLowerCase();
    if (['success', 'error', 'warning', 'info'].indexOf(type) < 0) type = 'info';
    var msg = o.message || '';
    if (o.messageTemplate && o.messageTemplateData) {
      msg = String(o.messageTemplate).replace(/\{(\d+)\}/g, function (m, i) { var d = o.messageTemplateData[+i]; return d == null ? '' : (typeof d === 'object' ? d.label || d.url || '' : d); });
    }
    var box = ensureToastBox();
    var t = document.createElement('div');
    t.className = 'slds-notify slds-notify_toast slds-theme_' + type;
    t.setAttribute('role', 'status');
    var icon = H.sldsIcon('utility:' + (type === 'info' ? 'info' : type), { svgClass: 'slds-icon slds-icon_small' });
    var iconWrap = document.createElement('span');
    iconWrap.className = 'slds-icon_container slds-icon-utility-' + type + ' slds-m-right_small slds-no-flex slds-align-top';
    iconWrap.appendChild(icon);
    var content = document.createElement('div');
    content.className = 'slds-notify__content';
    if (o.title) { var h2 = document.createElement('h2'); h2.className = 'slds-text-heading_small'; h2.textContent = o.title; content.appendChild(h2); }
    if (msg) { var p = document.createElement('p'); p.textContent = msg; content.appendChild(p); }
    var close = document.createElement('button');
    close.className = 'slds-button slds-button_icon slds-notify__close slds-button_icon-inverse';
    close.title = 'Close';
    close.appendChild(H.sldsIcon('utility:close', { svgClass: 'slds-button__icon slds-button__icon_large' }));
    close.onclick = function () { t.remove(); };
    t.appendChild(iconWrap); t.appendChild(content); t.appendChild(close);
    box.appendChild(t);
    var mode = (o.mode || 'dismissible').toLowerCase();
    if (mode !== 'sticky') setTimeout(function () { t.remove(); }, +o.duration || 5000);
    H.post({ type: 'toast', variant: type, title: o.title || '', message: msg });
  };
  H.notice = function (text) {
    H.showToast({ type: 'info', title: 'Preview', message: text, duration: 3500 });
    H.post({ type: 'notice', message: text });
  };

  var sd = H.systemDefault;
  sd['force:showtoast'] = function (ev) { H.showToast(ev.getParams()); };
  function nav(label) {
    return function (ev) {
      var p = ev.getParams() || {};
      var detail = p.url || p.recordId || p.componentDef || p.scope || p.entityApiName || p.relatedListId || '';
      H.notice(label + (detail ? ': ' + detail : ''));
      H.post({ type: 'navigate', event: label, params: p });
    };
  }
  sd['force:navigatetosobject'] = nav('Navigate to record');
  sd['force:navigatetourl'] = nav('Navigate to URL');
  sd['force:navigatetocomponent'] = nav('Navigate to component');
  sd['force:navigatetolist'] = nav('Navigate to list');
  sd['force:navigatetorelatedlist'] = nav('Navigate to related list');
  sd['force:navigatetoobjecthome'] = nav('Navigate to object home');
  sd['force:editrecord'] = nav('Edit record');
  sd['force:createrecord'] = nav('Create record');
  sd['force:closequickaction'] = nav('Close quick action');
  sd['lightning:opensubtab'] = nav('Open subtab');
  sd['force:recordsaveSuccess'] = function () {};
})();

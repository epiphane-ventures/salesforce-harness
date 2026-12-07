/* Viewer shell: component list, toolbar, preview iframe and side panels. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var project = null;
  var settings = {};
  var state = {
    kind: 'aura', name: '', frame: '', menu: '', slds: 'builtin', width: '', panelOpen: false,
    filters: { hideAbstract: true, hideApps: false, onlyExposed: false, hideEvents: true },
  };
  var apexCalls = [];
  var problems = [];
  var attrsDesc = [];

  try { Object.assign(state, JSON.parse(localStorage.getItem('harness.state') || '{}')); } catch (e) {}
  function save() { localStorage.setItem('harness.state', JSON.stringify(state)); }
  function attrKey() { return 'harness.attrs.' + state.kind + '.' + state.name; }
  function savedAttrs() { try { return JSON.parse(localStorage.getItem(attrKey()) || 'null'); } catch (e) { return null; } }

  function getJson(url, opts) { return fetch(url, opts).then(function (r) { return r.json(); }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ------------------------------------------------------------------ boot
  Promise.all([getJson('/api/project'), getJson('/api/settings')]).then(function (r) {
    project = r[0];
    settings = r[1] || {};
    $('project').textContent = project.folder + ' — ' + project.counts.aura + ' Aura, ' + project.counts.lwc + ' LWC, ' + project.counts.labels + ' labels';
    $('project').title = project.root;
    $('countAura').textContent = project.aura.length;
    $('countLwc').textContent = project.lwc.length;
    $('countPages').textContent = project.flexipages.length;
    fillSelect($('frame'), project.themeLayouts.map(function (n) { return ['c:' + n, n]; }), state.frame);
    fillSelect($('menu'), project.navMenus.map(function (n) { return [n, n]; }), state.menu);
    fillSelect($('slds'), project.sldsResources.map(function (n) { return [n, 'Resource: ' + n]; }), settings.slds || state.slds);
    $('width').value = state.width || '';
    $('latency').value = settings.latency != null ? settings.latency : 150;
    $('recordId').value = settings.recordId || '';
    $('objectApiName').value = settings.objectApiName || '';
    $('hideBadge').checked = !!settings.hideBadge;
    $('sampleValues').value = settings.sampleValues || 'all';
    loadBranding();
    $('customCss').value = settings.customCss || '';
    fromHash();
    validateSelection();
    renderFilters();
    selectKind(state.kind, true);
    setPanelOpen(state.panelOpen);
    if (state.name) load(); else $('title').textContent = 'Pick a component from the list';
  }).catch(function (e) { $('project').textContent = 'Could not load project: ' + e.message; });

  function fillSelect(sel, pairs, value) {
    pairs.forEach(function (p) { var o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; sel.appendChild(o); });
    if (value !== undefined) sel.value = value;
    if (sel.value !== value && value) sel.value = sel.options[0].value;
  }

  // The saved or linked selection may not exist (project changed, or kind and name do not match).
  // Find the name under any kind; otherwise clear it so nothing broken is loaded.
  function exists(kind, name) {
    if (!project || !name) return false;
    if (kind === 'aura') return project.aura.some(function (a) { return 'c:' + a.name === name; });
    if (kind === 'lwc') return project.lwc.some(function (l) { return l.name === name; });
    return project.flexipages.some(function (f) { return f.name === name; });
  }
  function validateSelection() {
    if (!state.name || exists(state.kind, state.name)) return;
    var other = ['aura', 'lwc', 'flexipage'].filter(function (k) { return k !== state.kind && exists(k, state.name); })[0];
    if (other) state.kind = other;
    else state.name = '';
    if (location.hash) history.replaceState(null, '', state.name ? '#' + state.kind + '/' + encodeURIComponent(state.name) : location.pathname);
    save();
  }
  function fromHash() {
    var m = /^#(aura|lwc|flexipage)\/(.+)$/.exec(location.hash);
    if (m) { state.kind = m[1]; state.name = decodeURIComponent(m[2]); }
  }
  window.addEventListener('hashchange', function () { fromHash(); validateSelection(); selectKind(state.kind, true); load(); });

  // ------------------------------------------------------------------ list
  function renderFilters() {
    var f = $('filters');
    f.innerHTML = '';
    var opts = state.kind === 'aura'
      ? [['hideAbstract', 'Hide abstract'], ['hideApps', 'Hide apps']]
      : state.kind === 'lwc' ? [['onlyExposed', 'Exposed only']] : [];
    opts.forEach(function (o) {
      var l = document.createElement('label');
      var c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = !!state.filters[o[0]];
      c.onchange = function () { state.filters[o[0]] = c.checked; save(); renderList(); };
      l.appendChild(c);
      l.appendChild(document.createTextNode(o[1]));
      f.appendChild(l);
    });
  }
  function items() {
    if (!project) return [];
    var q = $('search').value.trim().toLowerCase();
    var out;
    if (state.kind === 'aura') {
      out = project.aura.filter(function (a) {
        if (state.filters.hideAbstract && a.abstract) return false;
        if (state.filters.hideApps && a.kind === 'app') return false;
        return true;
      }).map(function (a) {
        var tags = [];
        if (a.kind === 'app') tags.push('app');
        if (a.abstract) tags.push('abstract');
        if (a.implements.some(function (i) { return /themelayout/i.test(i); })) tags.push('theme');
        if (a.extends) tags.push('extends');
        return { id: 'c:' + a.name, label: a.name, tags: tags, title: a.extends ? 'extends ' + a.extends : '' };
      });
    } else if (state.kind === 'lwc') {
      out = project.lwc.filter(function (l) { return l.hasHtml && (!state.filters.onlyExposed || l.exposed); }).map(function (l) { return { id: l.name, label: l.name, tags: l.exposed ? [] : ['internal'], title: l.targets.join(', ') }; });
    } else {
      out = project.flexipages.map(function (f) { return { id: f.name, label: f.name, tags: [f.type.replace(/Page$/, '')], title: f.label }; });
    }
    if (q) out = out.filter(function (i) { return i.label.toLowerCase().indexOf(q) >= 0; });
    return out;
  }
  function renderList() {
    var ul = $('list');
    var list = items();
    var html = list.map(function (i) {
      return '<li data-id="' + esc(i.id) + '" title="' + esc(i.title || i.label) + '" class="' + (i.id === state.name ? 'is-active' : '') + '"><span class="name">' + esc(i.label) + '</span>' + i.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</li>';
    }).join('');
    ul.innerHTML = html || '<li style="color:#8a94a6;cursor:default">Nothing matches.</li>';
  }
  $('list').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-id]');
    if (!li) return;
    open(state.kind, li.getAttribute('data-id'));
  });
  $('search').addEventListener('input', renderList);
  document.addEventListener('keydown', function (e) {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === '/') { e.preventDefault(); $('search').focus(); }
    if (e.key === 'r' || e.key === 'R') load();
    if (e.key === 'f' || e.key === 'F') setClean(!document.body.classList.contains('is-clean'));
  });
  $('kindTabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-kind]');
    if (b) selectKind(b.getAttribute('data-kind'));
  });
  function selectKind(kind, keepName) {
    state.kind = kind;
    Array.prototype.forEach.call($('kindTabs').children, function (b) { b.classList.toggle('is-active', b.getAttribute('data-kind') === kind); });
    renderFilters();
    renderList();
    if (!keepName) save();
  }

  function open(kind, name) {
    state.kind = kind;
    state.name = name;
    save();
    var h = '#' + kind + '/' + encodeURIComponent(name);
    if (location.hash !== h) history.replaceState(null, '', h);
    renderList();
    load();
  }

  // ------------------------------------------------------------------ preview
  function previewUrl() {
    var p = new URLSearchParams();
    p.set('type', state.kind);
    p.set('name', state.name);
    if (state.frame && state.kind !== 'flexipage') p.set('frame', state.frame);
    if (state.menu) p.set('menu', state.menu);
    if (state.slds) p.set('slds', state.slds);
    if (settings.recordId) p.set('recordId', settings.recordId);
    if (settings.objectApiName) p.set('objectApiName', settings.objectApiName);
    var a = savedAttrs();
    if (a && Object.keys(a).length) p.set('attrs', JSON.stringify(a));
    p.set('t', Date.now());
    return '/preview?' + p.toString();
  }
  function load() {
    if (!state.name) return;
    $('title').textContent = (state.kind === 'flexipage' ? 'Record page: ' : state.kind === 'lwc' ? 'LWC: c-' : '') + state.name;
    apexCalls = []; problems = []; attrsDesc = [];
    renderApex(); renderProblems(); renderAttrs();
    var url = previewUrl();
    $('preview').src = url;
    $('openTab').href = url;
    applyWidth();
    syncFrameControl();
    loadSource();
  }
  // Record pages are never shown inside a site theme, so the frame picker does not apply to them.
  function syncFrameControl() {
    var off = state.kind === 'flexipage';
    $('frame').disabled = off;
    $('frame').parentNode.classList.toggle('is-disabled', off);
    $('frame').parentNode.title = off ? 'Record pages are not shown inside a site theme' : '';
  }
  function applyWidth() { $('frameWrap').style.width = state.width ? state.width + 'px' : '100%'; }
  $('width').onchange = function () { state.width = this.value; save(); applyWidth(); };
  $('frame').onchange = function () { state.frame = this.value; save(); load(); };
  $('menu').onchange = function () { state.menu = this.value; save(); load(); };
  $('slds').onchange = function () { state.slds = this.value; save(); load(); };
  $('reload').onclick = load;

  // ------------------------------------------------------------------ messages from the preview
  window.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || m.source !== 'harness-preview') return;
    if (checker.frame && e.source === checker.frame.contentWindow) { checker.onMessage(m); return; }
    if (e.source !== $('preview').contentWindow) return;
    if (m.type === 'apex') { apexCalls.push(m); renderApex(); }
    else if (m.type === 'error') { problems.push({ kind: 'error', text: (m.where ? m.where + ': ' : '') + m.message, detail: m.stack }); renderProblems(); }
    else if (m.type === 'unknown') { problems.push({ kind: 'unknown', text: 'Not available offline (' + m.kind + '): ' + m.name }); renderProblems(); }
    else if (m.type === 'ready') { attrsDesc = m.attributes || []; renderAttrs(); }
  });

  // ------------------------------------------------------------------ check all: render every item, summarise problems
  var checker = {
    frame: null, running: false, results: [], current: null, timer: null,
    start: function () {
      if (this.running) { this.stop(); return; }
      var list = items();
      if (!list.length) return;
      this.running = true;
      this.results = [];
      this.queue = list.slice();
      this.total = list.length;
      this.kind = state.kind;
      this.started = Date.now();
      if (!this.frame) {
        this.frame = document.createElement('iframe');
        this.frame.className = 'checkFrame';
        this.frame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(this.frame);
      }
      $('checkAll').textContent = 'Stop';
      showPanel('check');
      this.next();
    },
    stop: function () {
      this.running = false;
      clearTimeout(this.timer);
      $('checkAll').textContent = 'Check all';
      if (this.frame) { this.frame.src = 'about:blank'; }
      this.render(true);
    },
    next: function () {
      var self = this;
      if (this.current) this.results.push(this.current);
      this.render(false);
      if (!this.running) return;
      var it = this.queue.shift();
      if (!it) { this.current = null; this.stop(); return; }
      this.current = { name: it.id, errors: [], unknown: [], ready: false };
      var p = new URLSearchParams({ type: this.kind, name: it.id, slds: state.slds || 'builtin', t: Date.now() });
      if (settings.recordId) p.set('recordId', settings.recordId);
      this.frame.src = '/preview?' + p.toString();
      clearTimeout(this.timer);
      this.timer = setTimeout(function () { self.next(); }, 6000);
    },
    onMessage: function (m) {
      var self = this;
      if (!this.current) return;
      if (m.type === 'error') this.current.errors.push((m.where ? m.where + ': ' : '') + m.message);
      else if (m.type === 'unknown') this.current.unknown.push(m.kind + ': ' + m.name);
      else if (m.type === 'ready') {
        this.current.ready = true;
        clearTimeout(this.timer);
        // give server calls and scripts a moment to finish
        this.timer = setTimeout(function () { self.next(); }, 1200);
      }
    },
    render: function (done) {
      var r = this.results;
      var withErr = r.filter(function (x) { return x.errors.length; });
      var notReady = r.filter(function (x) { return !x.ready; });
      var clean = r.filter(function (x) { return x.ready && !x.errors.length; });
      var tally = function (key) {
        var map = {};
        r.forEach(function (x) {
          var seen = {};
          x[key].forEach(function (msg) {
            var k = msg.replace(/\s+/g, ' ').slice(0, 160);
            if (seen[k]) return;
            seen[k] = 1;
            (map[k] = map[k] || []).push(x.name);
          });
        });
        return Object.keys(map).map(function (k) { return { text: k, names: map[k] }; }).sort(function (a, b) { return b.names.length - a.names.length; });
      };
      var errs = tally('errors'), unk = tally('unknown');
      var secs = Math.round((Date.now() - (this.started || Date.now())) / 1000);
      var html = '<div class="checkHead"><b>' + (done ? 'Checked ' : 'Checking ') + r.length + ' / ' + (this.total || 0) + ' ' + esc(this.kind || '') + '</b> in ' + secs + 's — ' +
        '<span class="ok">' + clean.length + ' rendered without errors</span>, <span class="bad">' + withErr.length + ' with errors</span>, <span class="warn">' + notReady.length + ' did not finish</span>' +
        ' <button id="copyCheck">Copy as text</button></div>';
      html += '<div class="checkCols"><div><h4>Most common errors</h4><ol>' + errs.slice(0, 40).map(function (e) { return '<li><b>' + e.names.length + '×</b> ' + esc(e.text) + ' <i>e.g. ' + esc(e.names.slice(0, 3).join(', ')) + '</i></li>'; }).join('') + '</ol></div>';
      html += '<div><h4>Not available offline</h4><ol>' + unk.slice(0, 40).map(function (e) { return '<li><b>' + e.names.length + '×</b> ' + esc(e.text) + '</li>'; }).join('') + '</ol>';
      html += '<h4>Did not finish</h4><div class="names">' + esc(notReady.map(function (x) { return x.name; }).join(', ')) + '</div></div></div>';
      $('check').innerHTML = html;
      var cp = $('copyCheck');
      if (cp) cp.onclick = function () {
        var lines = ['Checked ' + r.length + '/' + (checker.total || 0) + ' ' + checker.kind + ': ' + clean.length + ' ok, ' + withErr.length + ' errors, ' + notReady.length + ' unfinished', '', 'ERRORS'];
        errs.forEach(function (e) { lines.push(e.names.length + 'x ' + e.text + ' | ' + e.names.slice(0, 5).join(', ')); });
        lines.push('', 'NOT AVAILABLE OFFLINE');
        unk.forEach(function (e) { lines.push(e.names.length + 'x ' + e.text); });
        lines.push('', 'UNFINISHED: ' + notReady.map(function (x) { return x.name; }).join(', '));
        navigator.clipboard.writeText(lines.join('\n'));
      };
    },
  };
  $('checkAll').onclick = function () { checker.start(); };
  function showPanel(name) {
    Array.prototype.forEach.call($('panelTabs').querySelectorAll('button[data-panel]'), function (x) { x.classList.toggle('is-active', x.getAttribute('data-panel') === name); });
    Array.prototype.forEach.call(document.querySelectorAll('.panel__body section'), function (s) { s.classList.toggle('is-active', s.getAttribute('data-panel') === name); });
    setPanelOpen(true);
  }

  // ------------------------------------------------------------------ panel
  function setPanelOpen(open) {
    state.panelOpen = !!open;
    $('panel').classList.toggle('is-collapsed', !open);
    $('togglePanel').innerHTML = open ? '&#9662;' : '&#9652;';
    save();
  }
  $('panelTabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-panel]');
    if (!b) return;
    var name = b.getAttribute('data-panel');
    Array.prototype.forEach.call($('panelTabs').querySelectorAll('button[data-panel]'), function (x) { x.classList.toggle('is-active', x === b); });
    Array.prototype.forEach.call(document.querySelectorAll('.panel__body section'), function (s) { s.classList.toggle('is-active', s.getAttribute('data-panel') === name); });
    setPanelOpen(true);
  });
  $('togglePanel').onclick = function () { setPanelOpen($('panel').classList.contains('is-collapsed')); };

  // ------------------------------------------------------------------ clean view: preview only, full screen
  var idleTimer = null;
  function poke() {
    document.body.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { document.body.classList.add('is-idle'); }, 2000);
  }
  function setClean(on) {
    document.body.classList.toggle('is-clean', on);
    if (on) poke(); else { clearTimeout(idleTimer); document.body.classList.remove('is-idle'); }
  }
  $('clean').onclick = function () { setClean(true); };
  $('exitClean').onclick = function () { setClean(false); };
  document.addEventListener('mousemove', function () { if (document.body.classList.contains('is-clean')) poke(); });
  function onCleanKey(e) { if (e.key === 'Escape' && document.body.classList.contains('is-clean')) setClean(false); }
  document.addEventListener('keydown', onCleanKey);
  // the preview is same-origin: listen inside it too, so the exit button and Esc work while over the component
  $('preview').addEventListener('load', function () {
    try {
      var w = $('preview').contentWindow;
      w.addEventListener('mousemove', function () { if (document.body.classList.contains('is-clean')) poke(); });
      w.addEventListener('keydown', onCleanKey);
    } catch (e) {}
  });

  // attributes
  function renderAttrs() {
    var box = $('attrs');
    box.innerHTML = '';
    if (!attrsDesc.length) { box.innerHTML = '<div class="hint">No editable attributes.</div>'; return; }
    var saved = savedAttrs() || {};
    attrsDesc.forEach(function (a) {
      var n = document.createElement('div');
      n.className = 'an';
      n.innerHTML = esc(a.name) + (a.sample ? '<span class="src" title="' + (a.sample === 'design' ? 'Default from the design file' : 'Sample value: the component sets no value') + '">' + (a.sample === 'design' ? 'design default' : 'sample') + '</span>' : '') + '<small>' + esc(a.type) + '</small>';
      var v = saved[a.name] !== undefined ? saved[a.name] : a.value;
      var input;
      if (/^boolean$/i.test(a.type)) {
        input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!v;
      } else if (v !== null && typeof v === 'object') {
        input = document.createElement('textarea'); input.value = JSON.stringify(v, null, 1);
      } else {
        input = document.createElement('input'); input.type = 'text'; input.value = v === null || v === undefined ? '' : v;
      }
      input.setAttribute('data-name', a.name);
      input.setAttribute('data-type', a.type);
      box.appendChild(n);
      box.appendChild(input);
    });
  }
  $('applyAttrs').onclick = function () {
    var out = {};
    Array.prototype.forEach.call($('attrs').querySelectorAll('[data-name]'), function (i) {
      var n = i.getAttribute('data-name'), t = i.getAttribute('data-type');
      var v;
      if (i.type === 'checkbox') v = i.checked;
      else if (i.tagName === 'TEXTAREA') { try { v = JSON.parse(i.value); } catch (e) { v = i.value; } }
      else if (/^(integer|decimal|double|long|number)$/i.test(t)) v = i.value === '' ? null : Number(i.value);
      else v = i.value;
      var orig = attrsDesc.filter(function (a) { return a.name === n; })[0];
      if (orig && JSON.stringify(orig.value) === JSON.stringify(v) && !(savedAttrs() || {})[n]) return;
      out[n] = v;
    });
    localStorage.setItem(attrKey(), JSON.stringify(out));
    load();
  };
  $('resetAttrs').onclick = function () { localStorage.removeItem(attrKey()); load(); };

  // server calls
  var apexSel = null;
  function renderApex() {
    $('countApex').textContent = apexCalls.length || '';
    var ul = $('apexList');
    ul.innerHTML = apexCalls.map(function (c, i) {
      return '<li data-i="' + i + '" class="' + (apexSel === i ? 'is-active' : '') + '"><span class="st ' + esc(c.origin === 'saved' ? 'saved' : c.state) + '">' + esc(c.origin === 'saved' ? 'saved' : c.state) + '</span>' + esc(c.cls + '.' + c.method) + '</li>';
    }).join('');
  }
  $('apexList').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-i]');
    if (!li) return;
    apexSel = +li.getAttribute('data-i');
    renderApex();
    var c = apexCalls[apexSel];
    $('apexTitle').textContent = c.cls + '.' + c.method + '  params: ' + JSON.stringify(c.params || {}) + (c.note ? '  (' + c.note + ')' : '');
    getJson('/api/apex/mock?cls=' + encodeURIComponent(c.cls) + '&method=' + encodeURIComponent(c.method)).then(function (r) {
      $('apexJson').value = JSON.stringify(r.value, null, 2);
      $('apexMsg').textContent = (r.saved ? 'Saved sample data' : 'Generated from the Apex return type' + (r.returnType ? ' ' + r.returnType : ''));
    });
  });
  $('apexSave').onclick = function () {
    var c = apexCalls[apexSel];
    if (!c) return;
    try { JSON.parse($('apexJson').value); } catch (e) { $('apexMsg').textContent = 'Not valid JSON: ' + e.message; return; }
    fetch('/api/apex/mock?cls=' + encodeURIComponent(c.cls) + '&method=' + encodeURIComponent(c.method), { method: 'PUT', body: $('apexJson').value })
      .then(function (r) { return r.json(); }).then(function (r) { if (r.error) $('apexMsg').textContent = r.error; else load(); });
  };
  $('apexReset').onclick = function () {
    var c = apexCalls[apexSel];
    if (!c) return;
    fetch('/api/apex/mock?cls=' + encodeURIComponent(c.cls) + '&method=' + encodeURIComponent(c.method), { method: 'DELETE' }).then(load);
  };

  // problems
  function renderProblems() {
    var errs = problems.filter(function (p) { return p.kind === 'error'; }).length;
    $('countProblems').textContent = problems.length ? (errs ? errs + '/' : '') + problems.length : '';
    $('problems').innerHTML = problems.length ? problems.map(function (p) { return '<li class="' + p.kind + '" title="' + esc(p.detail || '') + '">' + esc(p.text) + '</li>'; }).join('') : '<li class="hint">No problems reported.</li>';
  }

  // source
  var sourceFiles = {};
  function loadSource() {
    $('sourceTabs').innerHTML = '';
    $('source').textContent = '';
    if (state.kind !== 'aura') { $('source').textContent = state.kind === 'lwc' ? 'Source view is available for Aura components.' : ''; return; }
    getJson('/api/aura/source?name=' + encodeURIComponent(state.name)).then(function (r) {
      sourceFiles = r.files || {};
      var keys = Object.keys(sourceFiles);
      keys.forEach(function (k, i) {
        var b = document.createElement('button');
        b.textContent = sourceFiles[k].file.split(/[\\/]/).pop();
        b.onclick = function () { Array.prototype.forEach.call($('sourceTabs').children, function (x) { x.classList.remove('is-active'); }); b.classList.add('is-active'); $('source').textContent = sourceFiles[k].text; };
        $('sourceTabs').appendChild(b);
        if (i === 0) b.click();
      });
    }).catch(function () {});
  }

  // custom css + settings
  function putSettings(obj) {
    return getJson('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj) }).then(function (s) { settings = s; return s; });
  }
  $('saveCss').onclick = function () { putSettings({ customCss: $('customCss').value }).then(function () { $('cssMsg').textContent = 'Saved'; load(); }); };
  $('saveSettings').onclick = function () {
    putSettings({ latency: +$('latency').value || 0, recordId: $('recordId').value.trim(), objectApiName: $('objectApiName').value.trim(), hideBadge: $('hideBadge').checked, sampleValues: $('sampleValues').value })
      .then(function () { $('settingsMsg').textContent = 'Saved'; load(); });
  };

  // ------------------------------------------------------------------ branding
  var theme = null;
  function loadBranding() {
    return getJson('/api/theme').then(function (t) { theme = t; renderBranding(); });
  }
  function activeSet() { return theme.sets.filter(function (x) { return x.id === theme.active; })[0] || null; }
  function renderBranding() {
    var sel = $('brandSet');
    sel.innerHTML = '';
    theme.sets.forEach(function (x) { var o = document.createElement('option'); o.value = x.id; o.textContent = x.label + ' (' + Object.keys(x.values).length + ' values)'; sel.appendChild(o); });
    var none = document.createElement('option'); none.value = ''; none.textContent = theme.sets.length ? 'None: standard values only' : 'No branding set files found in the project'; sel.appendChild(none);
    sel.value = theme.active || '';
    var bundles = theme.bundles.map(function (b) { return b.name + ' (' + b.count + ')'; }).join(', ');
    $('brandInfo').textContent = theme.standardCount + ' standard tokens' + (bundles ? '; project token bundles: ' + bundles : '; no .tokens bundles in the project');
    var set = activeSet();
    var base = set ? set.values : {};
    var names = Object.keys(theme.defaultMap).concat(Object.keys(base), Object.keys(theme.values), Object.keys(theme.map));
    var seen = {};
    var tb = $('brandRows');
    tb.innerHTML = '';
    names.forEach(function (n) { if (seen[n]) return; seen[n] = 1; addBrandRow(n, theme.values[n] || '', (theme.map[n] || []).join(', '), false); });
    markBrandChanges();
  }
  function isHex(v) { return /^#[0-9a-f]{6}$/i.test(v); }
  function addBrandRow(name, value, toks, editableName) {
    var tr = document.createElement('tr');
    tr.innerHTML = '<td></td><td><div class="val"><input type="color"><input type="text" class="v"></div></td><td><input type="text" class="m"></td>';
    var nameCell = tr.children[0];
    if (editableName) { var ni = document.createElement('input'); ni.type = 'text'; ni.className = 'n'; ni.placeholder = 'PropertyName or --css-variable'; nameCell.appendChild(ni); }
    else { nameCell.textContent = name; tr.setAttribute('data-name', name); }
    var color = tr.querySelector('input[type=color]'), text = tr.querySelector('.v'), map = tr.querySelector('.m');
    text.value = value;
    map.value = toks;
    map.placeholder = name && name.indexOf('--') === 0 ? 'used as a CSS variable' : 'none';
    var syncColor = function () { color.style.visibility = isHex(text.value) || (!text.value && /colou?r/i.test(name || '')) ? 'visible' : 'hidden'; if (isHex(text.value)) color.value = text.value; };
    syncColor();
    color.oninput = function () { text.value = color.value; markBrandChanges(); };
    text.oninput = function () { syncColor(); markBrandChanges(); };
    map.oninput = markBrandChanges;
    $('brandRows').appendChild(tr);
    return tr;
  }
  function brandRows() {
    return Array.prototype.map.call($('brandRows').children, function (tr) {
      var n = tr.getAttribute('data-name') || (tr.querySelector('.n') ? tr.querySelector('.n').value.trim() : '');
      return { tr: tr, name: n, value: tr.querySelector('.v').value.trim(), map: tr.querySelector('.m').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) };
    }).filter(function (r) { return r.name; });
  }
  function brandOverrides() {
    var set = activeSet();
    var base = set ? set.values : {};
    var values = {}, map = {};
    brandRows().forEach(function (r) {
      if (r.value !== (base[r.name] || '')) values[r.name] = r.value;
      var def = (theme.defaultMap[r.name] || []).join(',');
      if (r.map.join(',') !== def) map[r.name] = r.map;
    });
    return { values: values, map: map };
  }
  function markBrandChanges() {
    var o = brandOverrides();
    brandRows().forEach(function (r) { r.tr.classList.toggle('changed', o.values.hasOwnProperty(r.name) || o.map.hasOwnProperty(r.name)); });
  }
  function saveBranding(b) {
    return putSettings({ branding: b }).then(loadBranding).then(function () { $('brandMsg').textContent = 'Saved'; load(); });
  }
  $('brandSet').onchange = function () { var o = brandOverrides(); saveBranding({ set: this.value, values: o.values, map: o.map }); };
  $('brandAdd').onclick = function () { var tr = addBrandRow('', '', '', true); tr.querySelector('.n').focus(); };
  $('brandSave').onclick = function () { var o = brandOverrides(); saveBranding({ set: theme.active, values: o.values, map: o.map }); };
  $('brandReset').onclick = function () { saveBranding({ set: theme.active, values: {}, map: {} }); };
})();

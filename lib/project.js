'use strict';
// Scans a Salesforce DX project folder and builds an in-memory index. Read-only: never writes to the project.
const fs = require('fs');
const path = require('path');
const markup = require('./markup');

const SKIP = new Set(['node_modules', '.git', '.sf', '.sfdx', '.vscode', '.idea', '.husky', 'coverage', '.localdevserver']);

class Project {
  constructor(root) {
    this.root = path.resolve(root);
    if (!fs.existsSync(this.root)) throw new Error('Folder not found: ' + this.root);
    this.namespace = 'c';
    this.aura = new Map();        // lower name -> { name, dir, files: { ext: path } }
    this.lwc = new Map();         // lower name -> { name, dir, files: [path] }
    this.resources = new Map();   // lower name -> { name, meta, file, dir, contentType }
    this.classes = new Map();     // lower name -> path
    this.objects = new Map();     // lower name -> dir
    this.flexipages = new Map();  // lower name -> path
    this.navMenus = new Map();    // lower name -> path
    this.labelFiles = [];
    this.brandingFiles = []; // BrandingSet metadata and site branding JSON
    this._labels = null;
    this._defCache = new Map();
    this.scan();
  }

  scan() {
    const t0 = Date.now();
    let dirs = [this.root];
    const cfg = path.join(this.root, 'sfdx-project.json');
    if (fs.existsSync(cfg)) {
      try {
        const j = JSON.parse(fs.readFileSync(cfg, 'utf8'));
        if (j.namespace) this.projectNamespace = j.namespace;
        const pk = (j.packageDirectories || []).map((p) => path.resolve(this.root, p.path)).filter((p) => fs.existsSync(p));
        if (pk.length) dirs = pk;
      } catch (e) { /* fall back to whole folder */ }
    }
    this.packageDirs = dirs;
    for (const d of dirs) this._walk(d, 0);
    this.scanMs = Date.now() - t0;
  }

  _walk(dir, depth) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const base = path.basename(dir);
    const parent = path.basename(path.dirname(dir));
    if (parent === 'aura' && depth > 0) return this._auraBundle(dir, ents);
    if (parent === 'lwc' && depth > 0) return this._lwcBundle(dir, ents);
    if (base === 'staticresources') return this._resources(dir, ents);
    if (base === 'objects') {
      for (const e of ents) if (e.isDirectory()) this.objects.set(e.name.toLowerCase(), path.join(dir, e.name));
      return;
    }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name)) this._walk(p, depth + 1); continue; }
      const n = e.name;
      if (n.endsWith('.cls')) this.classes.set(n.slice(0, -4).toLowerCase(), p);
      else if (n.endsWith('.labels-meta.xml')) this.labelFiles.push(p);
      else if (n.endsWith('.flexipage-meta.xml')) this.flexipages.set(n.slice(0, -19).toLowerCase(), p);
      else if (n.endsWith('.navigationMenu-meta.xml')) this.navMenus.set(n.slice(0, -24).toLowerCase(), p);
      else if (n.endsWith('.brandingSet-meta.xml') || (base.toLowerCase() === 'brandingsets' && n.endsWith('.json'))) this.brandingFiles.push(p);
    }
  }

  _auraBundle(dir, ents) {
    const name = path.basename(dir);
    const files = {};
    for (const e of ents) {
      if (!e.isFile()) continue;
      const f = e.name;
      const p = path.join(dir, f);
      const lower = f.toLowerCase();
      const ln = name.toLowerCase();
      if (lower === ln + '.cmp') files.cmp = p;
      else if (lower === ln + '.app') files.app = p;
      else if (lower === ln + '.evt') files.evt = p;
      else if (lower === ln + '.intf') files.intf = p;
      else if (lower === ln + '.tokens') files.tokens = p;
      else if (lower === ln + 'controller.js') files.controller = p;
      else if (lower === ln + 'helper.js') files.helper = p;
      else if (lower === ln + 'renderer.js') files.renderer = p;
      else if (lower === ln + '.css') files.css = p;
      else if (lower === ln + '.design') files.design = p;
      else if (lower === ln + '.svg') files.svg = p;
      else if (lower === ln + '.auradoc') files.doc = p;
    }
    this.aura.set(name.toLowerCase(), { name, dir, files });
  }

  _lwcBundle(dir, ents) {
    const name = path.basename(dir);
    const files = [];
    const walk = (d, es) => {
      for (const e of es) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (e.name !== '__tests__' && e.name !== '__mocks__') walk(p, fs.readdirSync(p, { withFileTypes: true })); }
        else files.push(p);
      }
    };
    walk(dir, ents);
    this.lwc.set(name.toLowerCase(), { name, dir, files });
  }

  _resources(dir, ents) {
    for (const e of ents) {
      if (!e.isFile() || !e.name.endsWith('.resource-meta.xml')) continue;
      const name = e.name.slice(0, -'.resource-meta.xml'.length);
      const meta = path.join(dir, e.name);
      let contentType = '';
      try { contentType = (/<contentType>([^<]*)<\/contentType>/.exec(fs.readFileSync(meta, 'utf8')) || [])[1] || ''; } catch {}
      const r = { name, meta, contentType, dir: null, file: null };
      const folder = path.join(dir, name);
      if (fs.existsSync(folder) && fs.statSync(folder).isDirectory()) r.dir = folder;
      for (const f of ents) {
        if (f.isFile() && f.name !== e.name && f.name.startsWith(name + '.') && !f.name.endsWith('-meta.xml') && f.name.slice(name.length + 1).indexOf('.') < 0) r.file = path.join(dir, f.name);
      }
      this.resources.set(name.toLowerCase(), r);
    }
  }

  // ---------- labels ----------
  labels() {
    if (this._labels) return this._labels;
    const out = {};
    for (const f of this.labelFiles) {
      let s;
      try { s = fs.readFileSync(f, 'utf8'); } catch { continue; }
      const re = /<labels>([\s\S]*?)<\/labels>/g;
      let m;
      while ((m = re.exec(s))) {
        const b = m[1];
        const name = (/<fullName>([\s\S]*?)<\/fullName>/.exec(b) || [])[1];
        const value = (/<value>([\s\S]*?)<\/value>/.exec(b) || [])[1];
        if (name) out[name.trim()] = markup.decode(value || '');
      }
    }
    this._labels = out;
    return out;
  }

  // ---------- aura definitions ----------
  resolveAura(descriptor) {
    // 'c:fooBar' | 'fooBar' -> aura bundle
    const name = String(descriptor).replace(/^markup:\/\//, '').split(':').pop();
    return this.aura.get(name.toLowerCase()) || null;
  }
  resolveLwc(descriptor) {
    const name = String(descriptor).replace(/^markup:\/\//, '').split(':').pop();
    return this.lwc.get(name.toLowerCase()) || null;
  }
  isLocalNs(ns) { ns = (ns || '').toLowerCase(); return ns === 'c' || (this.projectNamespace && ns === this.projectNamespace.toLowerCase()); }

  auraDef(descriptor) {
    const b = this.resolveAura(descriptor);
    if (!b) {
      const l = this.resolveLwc(descriptor);
      if (l) return { descriptor: 'c:' + l.name, name: l.name, kind: 'lwc', lwc: true, tag: 'c-' + kebab(l.name) };
      return null;
    }
    const mainFile = b.files.cmp || b.files.app || b.files.evt || b.files.intf;
    const stamp = Object.values(b.files).map((f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }).join(',');
    const hit = this._defCache.get(b.name.toLowerCase());
    if (hit && hit.stamp === stamp) return hit.def;
    const read = (f) => { if (!f) return null; try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
    const src = read(mainFile) || '';
    const ast = markup.parse(src);
    const rootEl = markup.rootElement(ast);
    const kind = b.files.cmp ? 'component' : b.files.app ? 'application' : b.files.evt ? 'event' : b.files.intf ? 'interface' : 'unknown';
    const def = {
      descriptor: 'c:' + b.name,
      name: b.name,
      kind,
      root: rootEl,
      controller: read(b.files.controller),
      helper: read(b.files.helper),
      renderer: read(b.files.renderer),
      css: read(b.files.css),
      svg: !!b.files.svg,
      design: designDefaults(read(b.files.design)),
    };
    def.deps = this._deps(def);
    this._defCache.set(b.name.toLowerCase(), { stamp, def });
    return def;
  }

  _deps(def) {
    const out = new Set();
    const add = (d) => {
      if (!d) return;
      d = String(d).replace(/^markup:\/\//, '').trim();
      const i = d.indexOf(':');
      if (i < 0) return;
      if (!this.isLocalNs(d.slice(0, i))) return;
      out.add('c:' + d.slice(i + 1));
    };
    if (def.root) {
      markup.walk(def.root, (el) => {
        const tag = el.tag;
        const i = tag.indexOf(':');
        if (i > 0 && this.isLocalNs(tag.slice(0, i))) add(tag);
        const lt = tag.toLowerCase();
        const a = lowerKeys(el.attrs);
        if (el === def.root) { add(a.extends); for (const x of (a.implements || '').split(',')) add(x); }
        if (lt === 'aura:registerevent') add(a.type);
        if (lt === 'aura:handler') add(a.event);
        if (lt === 'aura:dependency') add(a.resource);
        if (lt === 'aura:attribute' && a.type) add(String(a.type).replace(/\[\]$/, ''));
      });
    }
    for (const js of [def.controller, def.helper, def.renderer]) {
      if (!js) continue;
      const re = /["'](?:markup:\/\/)?([A-Za-z_]\w*):([A-Za-z_]\w*)["']/g;
      let m;
      while ((m = re.exec(js))) if (this.isLocalNs(m[1])) add(m[1] + ':' + m[2]);
      const re2 = /["']e\.([A-Za-z_]\w*):([A-Za-z_]\w*)["']/g;
      while ((m = re2.exec(js))) if (this.isLocalNs(m[1])) add(m[1] + ':' + m[2]);
    }
    out.delete(def.descriptor);
    return [...out];
  }

  // Returns def plus every local def it (transitively) needs.
  auraClosure(descriptors, have = new Set()) {
    const defs = {};
    const queue = [...descriptors];
    const seen = new Set([...have].map((s) => s.toLowerCase()));
    while (queue.length) {
      const d = queue.shift();
      const key = String(d).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const def = this.auraDef(d);
      if (!def) { defs[d] = { descriptor: d, missing: true }; continue; }
      defs[d] = def;
      if (def.descriptor.toLowerCase() !== key) seen.add(def.descriptor.toLowerCase());
      for (const x of def.deps || []) queue.push(x);
    }
    return defs;
  }

  // Lightweight list for the sidebar.
  catalog() {
    const aura = [];
    for (const b of this.aura.values()) {
      const f = b.files.cmp || b.files.app;
      if (!f) { if (b.files.evt || b.files.intf) continue; else continue; }
      let head = '';
      try { head = readHead(f); } catch {}
      const ra = rootAttrs(head);
      aura.push({
        name: b.name,
        kind: b.files.app ? 'app' : 'cmp',
        extends: ra.extends || '',
        abstract: /^true$/i.test(ra.abstract || ''),
        implements: (ra.implements || '').split(',').map((s) => s.trim()).filter(Boolean),
        hasDesign: !!b.files.design,
      });
    }
    const lwc = [];
    for (const b of this.lwc.values()) {
      const meta = b.files.find((f) => f.endsWith('.js-meta.xml'));
      let exposed = false, targets = [];
      if (meta) {
        try {
          const s = fs.readFileSync(meta, 'utf8');
          exposed = /<isExposed>\s*true\s*<\/isExposed>/i.test(s);
          targets = [...s.matchAll(/<target>([^<]+)<\/target>/g)].map((m) => m[1].trim());
        } catch {}
      }
      const hasHtml = b.files.some((f) => f.toLowerCase().endsWith(path.sep + b.name.toLowerCase() + '.html'));
      lwc.push({ name: b.name, exposed, targets, hasHtml });
    }
    aura.sort((a, b) => a.name.localeCompare(b.name));
    lwc.sort((a, b) => a.name.localeCompare(b.name));
    const flexipages = [...this.flexipages.entries()].map(([k, p]) => {
      let type = '', label = '';
      try { const s = readHead(p, 4000); type = (/<type>([^<]+)<\/type>\s*<\/FlexiPage>/.exec(fs.readFileSync(p, 'utf8')) || [])[1] || ''; label = (/<masterLabel>([^<]+)<\/masterLabel>/.exec(s) || [])[1] || ''; } catch {}
      return { name: path.basename(p).slice(0, -19), type, label };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const navMenus = [...this.navMenus.values()].map((p) => path.basename(p).slice(0, -24)).sort();
    const themeLayouts = aura.filter((a) => a.implements.some((i) => /forcecommunity:themelayout/i.test(i))).map((a) => a.name);
    return {
      root: this.root,
      folder: path.basename(this.root),
      counts: { aura: aura.length, lwc: lwc.length, resources: this.resources.size, classes: this.classes.size, objects: this.objects.size, flexipages: flexipages.length, labels: Object.keys(this.labels()).length },
      aura, lwc, flexipages, navMenus, themeLayouts,
      sldsResources: this.sldsResources(),
      scanMs: this.scanMs,
    };
  }

  // Static resources that look like an SLDS distribution.
  sldsResources() {
    const out = [];
    for (const r of this.resources.values()) {
      if (/slds/i.test(r.name)) out.push(r.name);
    }
    return out.sort();
  }

  // ---------- navigation menus ----------
  navMenu(name) {
    const p = this.navMenus.get(String(name).toLowerCase());
    if (!p) return null;
    const root = markup.parse(fs.readFileSync(p, 'utf8'));
    const items = [];
    const convert = (el) => {
      const o = {};
      for (const c of el.children) if (c.t === 'el') {
        if (c.tag === 'subMenu') { o.subMenu = (o.subMenu || []); for (const s of c.children) if (s.t === 'el') o.subMenu.push(convert(s)); }
        else o[c.tag] = text(c);
      }
      return o;
    };
    const top = markup.rootElement(root);
    if (top) for (const c of top.children) if (c.t === 'el' && c.tag === 'navigationMenuItem') items.push(convert(c));
    items.sort((a, b) => (+a.position || 0) - (+b.position || 0));
    return { name: path.basename(p).slice(0, -24), items };
  }

  // ---------- flexipages ----------
  flexipage(name) {
    const p = this.flexipages.get(String(name).toLowerCase());
    if (!p) return null;
    const top = markup.rootElement(markup.parse(fs.readFileSync(p, 'utf8')));
    const kids = (el, tag) => el.children.filter((c) => c.t === 'el' && c.tag === tag);
    const one = (el, tag) => { const k = kids(el, tag)[0]; return k ? text(k) : ''; };
    const regions = kids(top, 'flexiPageRegions').map((r) => ({
      name: one(r, 'name'),
      type: one(r, 'type'),
      items: kids(r, 'itemInstances').map((it) => {
        const ci = kids(it, 'componentInstance')[0];
        if (ci) {
          const props = {};
          for (const pr of kids(ci, 'componentInstanceProperties')) {
            const pn = one(pr, 'name');
            const vl = kids(pr, 'valueList')[0];
            if (vl) props[pn] = kids(vl, 'valueListItems').map((v) => one(v, 'value'));
            else props[pn] = one(pr, 'value');
          }
          return { component: one(ci, 'componentName'), identifier: one(ci, 'identifier'), props };
        }
        const fi = kids(it, 'fieldInstance')[0];
        if (fi) return { field: one(fi, 'fieldItem'), identifier: one(fi, 'identifier') };
        return { unknown: true };
      }),
    }));
    const tmpl = kids(top, 'template')[0];
    return {
      name: path.basename(p).slice(0, -19),
      label: one(top, 'masterLabel'),
      type: one(top, 'type'),
      sobjectType: one(top, 'sobjectType'),
      template: tmpl ? one(tmpl, 'name') : '',
      regions,
    };
  }
}

// Default values from the .design file (what a component gets when it is dropped onto a page).
function designDefaults(src) {
  const out = {};
  if (!src) return out;
  const root = markup.rootElement(markup.parse(src));
  if (!root) return out;
  markup.walk(root, (el) => {
    if (el.tag.toLowerCase() !== 'design:attribute') return;
    const a = lowerKeys(el.attrs);
    if (a.name && a.default !== undefined && a.default !== '') out[a.name] = a.default;
  });
  return out;
}

function text(el) { return el.children.filter((c) => c.t === 'text').map((c) => c.v).join('').trim(); }
function lowerKeys(o) { const r = {}; for (const k in o) r[k.toLowerCase()] = o[k]; return r; }
function kebab(s) { return s.replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, ''); }
function readHead(f, n = 3000) {
  const fd = fs.openSync(f, 'r');
  const b = Buffer.alloc(n);
  const len = fs.readSync(fd, b, 0, n, 0);
  fs.closeSync(fd);
  return b.toString('utf8', 0, len);
}
function rootAttrs(head) {
  const s = head.replace(/<!--[\s\S]*?-->/g, '');
  const m = /<aura:(?:component|application)\b([^>]*)>/i.exec(s);
  const out = {};
  if (m) for (const a of m[1].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[a[1].toLowerCase()] = a[2] !== undefined ? a[2] : a[3];
  return out;
}

module.exports = { Project, kebab };

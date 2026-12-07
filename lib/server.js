'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zip = require('./zip');
const { MockData } = require('./mockdata');
const { LwcServer } = require('./lwc');
const tokens = require('./tokens');
const samples = require('./samples');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const RUNTIME = path.join(ROOT, 'runtime');
const NM = path.join(ROOT, 'node_modules');
const SLDS = path.join(NM, '@salesforce-ux', 'design-system', 'assets');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.xml': 'text/xml; charset=utf-8', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg',
  '.map': 'application/json', '.csv': 'text/csv', '.zip': 'application/zip',
};
const CT_EXT = { 'text/css': '.css', 'text/javascript': '.js', 'application/javascript': '.js', 'application/x-javascript': '.js', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'application/pdf': '.pdf', 'text/html': '.html', 'application/json': '.json', 'text/plain': '.txt', 'text/xml': '.xml' };

function createServer(project, opts) {
  const dataDir = opts.dataDir;
  fs.mkdirSync(dataDir, { recursive: true });
  const mock = new MockData(project, dataDir);
  const lwc = new LwcServer(project, mock);
  const settingsFile = path.join(dataDir, 'settings.json');
  const readSettings = () => { try { return JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch { return {}; } };
  const writeSettings = (s) => fs.writeFileSync(settingsFile, JSON.stringify(s, null, 2));

  function send(res, status, body, type) {
    res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(body);
  }
  const sendJson = (res, obj, status = 200) => send(res, status, JSON.stringify(obj), MIME['.json']);
  function sendFile(res, file, req) {
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found');
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const etag = '"' + st.size + '-' + Math.floor(st.mtimeMs) + '"';
      if (req && req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, ETag: etag, 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  function safeJoin(base, rel) {
    const p = path.resolve(base, '.' + path.sep + rel);
    return p.startsWith(path.resolve(base)) ? p : null;
  }

  // ---------- static resources ----------
  function serveResource(req, res, rest) {
    // rest: "<name>/<inner path>" (timestamp segments already removed)
    const parts = rest.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    const name = parts.shift();
    if (!name) return send(res, 404, 'Not found');
    const r = project.resources.get(name.toLowerCase());
    if (!r) return send(res, 404, 'Static resource not found: ' + name);
    const inner = parts.join('/');
    if (r.dir) {
      if (!inner) {
        // Folder resource requested at its root: serve the only file if there is one.
        const files = fs.readdirSync(r.dir);
        if (files.length === 1 && fs.statSync(path.join(r.dir, files[0])).isFile()) return sendFile(res, path.join(r.dir, files[0]), req);
        return send(res, 404, 'Static resource is a folder: ' + name);
      }
      let f = safeJoin(r.dir, inner);
      if (f && fs.existsSync(f)) return sendFile(res, f, req);
      // case-insensitive fallback
      f = caseInsensitive(r.dir, inner);
      if (f) return sendFile(res, f, req);
      return send(res, 404, 'Not found in static resource ' + name + ': ' + inner);
    }
    if (r.file) {
      if (inner && zip.isZip(r.file)) {
        const data = zip.read(r.file, inner);
        if (!data) return send(res, 404, 'Not found in static resource ' + name + ': ' + inner);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(inner).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        return res.end(data);
      }
      const ext = path.extname(r.file).toLowerCase();
      const type = MIME[ext] || r.contentType || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
      return fs.createReadStream(r.file).pipe(res);
    }
    return send(res, 404, 'Static resource has no content: ' + name);
  }
  function caseInsensitive(base, rel) {
    let cur = base;
    for (const seg of rel.split('/').filter(Boolean)) {
      let ents;
      try { ents = fs.readdirSync(cur); } catch { return null; }
      const hit = ents.find((e) => e.toLowerCase() === seg.toLowerCase());
      if (!hit) return null;
      cur = path.join(cur, hit);
    }
    return fs.existsSync(cur) && fs.statSync(cur).isFile() ? cur : null;
  }

  // ---------- preview page ----------
  function previewHtml(q) {
    const settings = readSettings();
    let sldsHref = '/slds/styles/salesforce-lightning-design-system.min.css';
    const slds = q.get('slds') || settings.slds || 'builtin';
    if (slds && slds !== 'builtin' && slds !== 'none') {
      const r = project.resources.get(slds.toLowerCase());
      const found = r && findSldsCss(r);
      if (found) sldsHref = '/resource/' + r.name + '/' + found;
    }
    const importMap = {
      imports: {
        lwc: '/lwc/engine.js',
        'c/': '/lwc/m/c/',
        'lightning/': '/lwc/m/lightning/',
        'lightningsnapin/': '/lwc/m/lightningsnapin/',
        'force/': '/lwc/m/force/',
        'forceCommunity/': '/lwc/m/forceCommunity/',
        'community_navigation/': '/lwc/m/community_navigation/',
        'experience/': '/lwc/m/experience/',
        'harness/': '/lwc/m/harness/',
        '@salesforce/': '/lwc/sf/',
      },
    };
    if (project.projectNamespace) importMap.imports[project.projectNamespace + '/'] = '/lwc/m/' + project.projectNamespace + '/';
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>preview</title>
<script>window.process = { env: { NODE_ENV: 'development' } }; window.__HARNESS_CONFIG__ = ${JSON.stringify({ query: Object.fromEntries(q), settings })};</script>
${slds === 'none' ? '' : `<link rel="stylesheet" href="${sldsHref}" id="harness-slds">`}
<link rel="stylesheet" href="/api/tokens.css">
<link rel="stylesheet" href="/runtime/preview.css">
<script type="importmap">${JSON.stringify(importMap)}</script>
<script src="/api/tokens.js"></script>
<script src="/runtime/aura/expr.js"></script>
<script src="/runtime/aura/core.js"></script>
<script src="/runtime/aura/render.js"></script>
<script src="/runtime/aura/builtins.js"></script>
<script src="/runtime/aura/lightning.js"></script>
<script src="/runtime/aura/ui.js"></script>
<script type="module" src="/runtime/modules/lwc-bootstrap.js"></script>
<script src="/runtime/preview.js"></script>
${settings.customCss ? `<style id="harness-custom-css">${settings.customCss.replace(/<\/style/gi, '<\\/style')}</style>` : ''}
</head><body class="slds-scope"><div id="harness-root"></div></body></html>`;
  }
  function findSldsCss(r) {
    const want = /assets\/styles\/salesforce-lightning-design-system(\.min)?\.css$/i;
    if (r.dir) {
      const out = [];
      const walk = (d, rel, depth) => {
        if (depth > 6 || out.length) return;
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const rp = rel ? rel + '/' + e.name : e.name;
          if (e.isDirectory()) walk(path.join(d, e.name), rp, depth + 1);
          else if (want.test(rp)) out.push(rp);
        }
      };
      walk(r.dir, '', 0);
      return out.sort((a, b) => b.length - a.length)[0];
    }
    if (r.file && zip.isZip(r.file)) return zip.list(r.file).filter((n) => want.test(n)).sort((a, b) => b.length - a.length)[0];
    return null;
  }

  // ---------- routes ----------
  async function handle(req, res) {
    const u = new URL(req.url, 'http://localhost');
    let p = decodeURI(u.pathname);
    const q = u.searchParams;

    // Static resources: accept Salesforce-style URLs too (/resource/<ts>/Name/..., /sfsites/c/resource/...)
    const rm = /^(?:.*?)\/resource\/(?:\d{6,}\/)?(.+)$/.exec(u.pathname);
    if (rm && !p.startsWith('/runtime/') && !p.startsWith('/app/')) return serveResource(req, res, rm[1]);

    if (p === '/' || p === '/index.html') return sendFile(res, path.join(PUBLIC, 'index.html'), req);
    if (p.startsWith('/app/')) { const f = safeJoin(PUBLIC, p.slice(5)); return f ? sendFile(res, f, req) : send(res, 403, ''); }
    if (p.startsWith('/runtime/')) { const f = safeJoin(RUNTIME, p.slice(9)); return f ? sendFile(res, f, req) : send(res, 403, ''); }
    if (p.startsWith('/slds/')) { const f = safeJoin(SLDS, p.slice(6)); return f ? sendFile(res, f, req) : send(res, 403, ''); }
    // Paths Salesforce serves its own SLDS assets from
    if (p.startsWith('/_slds/')) { const f = safeJoin(SLDS, p.slice(7)); return f ? sendFile(res, f, req) : send(res, 403, ''); }
    if (p.startsWith('/assets/icons/') || p.startsWith('/assets/images/') || p.startsWith('/assets/fonts/')) { const f = safeJoin(SLDS, p.slice(8)); return f ? sendFile(res, f, req) : send(res, 403, ''); }
    if (p === '/lwc/engine.js') return sendFile(res, path.join(NM, '@lwc', 'engine-dom', 'dist', 'index.js'), req);
    if (p === '/lwc/synthetic-shadow.js') return sendFile(res, path.join(NM, '@lwc', 'synthetic-shadow', 'dist', 'index.js'), req);
    if (p === '/lwc/wire-service.js') return sendFile(res, path.join(NM, '@lwc', 'wire-service', 'dist', 'index.js'), req);
    if (p.startsWith('/lwc/m/')) { const r = await lwc.serve(p.slice(7)); return send(res, r.status, r.body, r.type); }
    if (p.startsWith('/lwc/sf/')) { const r = lwc.salesforce(p.slice(8)); return send(res, r.status, r.body, r.type); }
    if (p === '/preview') return send(res, 200, previewHtml(q), MIME['.html']);

    // ---------- API ----------
    if (p === '/api/project') return sendJson(res, project.catalog());
    if (p === '/api/labels') return sendJson(res, project.labels());
    if (p === '/api/aura/defs') {
      const names = (q.get('names') || '').split(',').filter(Boolean);
      const have = new Set((q.get('have') || '').split(',').filter(Boolean));
      const defs = project.auraClosure(names, have);
      for (const d of Object.values(defs)) if (d && d.root) d.samples = samples.auraSamples(mock, d);
      return sendJson(res, { defs });
    }
    if (p === '/api/aura/source') {
      const b = project.resolveAura(q.get('name') || '');
      if (!b) return sendJson(res, { error: 'not found' }, 404);
      const files = {};
      for (const [k, f] of Object.entries(b.files)) { try { files[k] = { file: path.relative(project.root, f), text: fs.readFileSync(f, 'utf8') }; } catch {} }
      return sendJson(res, { name: b.name, files });
    }
    if (p === '/api/lwc/props') return sendJson(res, samples.lwcPublicProps(project, q.get('name') || ''));
    if (p === '/api/lwc/samples') return sendJson(res, samples.lwcSamples(mock, project, q.get('name') || ''));
    if (p === '/api/theme') { const th = tokens.theme(project, readSettings()); const { tokens: all, ...rest } = th; return sendJson(res, Object.assign(rest, { tokenCount: Object.keys(all).length })); }
    if (p === '/api/tokens.js') return send(res, 200, 'window.__HARNESS_TOKENS__ = ' + JSON.stringify(tokens.theme(project, readSettings()).tokens).replace(/</g, '\\u003c') + ';', MIME['.js']);
    if (p === '/api/tokens.css') return send(res, 200, tokens.themeCss(tokens.theme(project, readSettings())), MIME['.css']);
    if (p === '/api/navmenu') return sendJson(res, project.navMenu(q.get('name') || '') || { items: [] });
    if (p === '/api/flexipage') { const f = project.flexipage(q.get('name') || ''); return f ? sendJson(res, f) : sendJson(res, { error: 'not found' }, 404); }
    if (p === '/api/object') return sendJson(res, mock.object(q.get('name') || 'Account'));
    if (p === '/api/record') {
      const obj = q.get('object') || 'Account';
      return sendJson(res, mock.record(obj, +(q.get('i') || 0), { allFields: true }));
    }
    if (p === '/api/apex' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const r = mock.call(body.cls || '', body.method || '', body.params || {});
      return sendJson(res, r);
    }
    if (p === '/api/apex/info') {
      const found = mock.findMethod(q.get('cls') || '', q.get('method') || '');
      return sendJson(res, found ? { cls: found.cls.name, method: found.method } : { missing: true });
    }
    if (p === '/api/apex/mock') {
      const cls = q.get('cls') || '', method = q.get('method') || '';
      if (!/^[\w]+$/.test(cls) || !/^[\w]+$/.test(method)) return sendJson(res, { error: 'bad name' }, 400);
      if (req.method === 'PUT') {
        const body = await readBody(req);
        try { JSON.parse(body); } catch (e) { return sendJson(res, { error: 'Not valid JSON: ' + e.message }, 400); }
        mock.saveMock(cls, method, body);
        return sendJson(res, { ok: true });
      }
      if (req.method === 'DELETE') { mock.deleteMock(cls, method); return sendJson(res, { ok: true }); }
      const file = mock.mockFile(cls, method);
      const saved = fs.existsSync(file);
      const r = mock.call(cls, method, {});
      return sendJson(res, { saved, value: r.returnValue, state: r.state, error: r.error, returnType: r.returnType || null });
    }
    if (p === '/api/settings') {
      if (req.method === 'PUT') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const s = Object.assign(readSettings(), body);
        writeSettings(s);
        return sendJson(res, s);
      }
      return sendJson(res, readSettings());
    }
    if (p === '/favicon.ico') return send(res, 204, '');
    return send(res, 404, 'Not found');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      console.error('[harness] ' + req.url + ': ' + (e && e.stack || e));
      try { send(res, 500, String(e && e.message || e)); } catch {}
    });
  });
  return server;
}

module.exports = { createServer, CT_EXT };

#!/usr/bin/env node
/*
 * sf-audit.js  v1.1 - READ-ONLY structural audit of a Salesforce DX project.
 *
 * Usage:    node sf-audit.js <projectRoot> [outputDir] [--find="term1,term2"] [--check-npm] [--page-lines=45]
 * Example:  node sf-audit.js C:\work\my-sf-project C:\temp\audit --find="foo,bar" --check-npm
 *
 *   --find        comma-separated search terms; reports how often each appears (counts only)
 *   --check-npm   also tests whether npm can download packages (runs `npm view lwc version`).
 *                 This is the only network call; without the flag nothing touches the network.
 *   --page-lines  lines per report page (default 45)
 *
 * - Only READS the project. Never modifies, deletes or uploads anything in it. No npm packages.
 *   (In outputDir it replaces its own previous sf-audit-page-NN.txt files.)
 * - Writes to outputDir (default: current folder):
 *     sf-audit-page-01.txt ... the report split into numbered pages
 *     sf-audit-report.txt      the same report in one file
 *     sf-audit-report.json     full detail
 *     sf-audit-components.csv  one row per Aura / LWC component
 * - Reports identifiers and counts only (tag names, component / class / method names,
 *   colours, fonts). It never copies code bodies or record data.
 * - Needs Node 12 or newer.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const VERSION = '1.1';
const FLAGS = {}, POS = [];
for (const a of process.argv.slice(2)) { const m = a.match(/^--([\w-]+)(?:=([\s\S]*))?$/); if (m) FLAGS[m[1]] = m[2] === undefined ? true : m[2]; else POS.push(a); }
const ROOT = path.resolve(POS[0] || '.');
const OUT = path.resolve(POS[1] || '.');
const FIND_TERMS = (typeof FLAGS.find === 'string' ? FLAGS.find : '').split(',').map(s => s.trim()).filter(Boolean);
const PAGE_LINES = Math.max(15, parseInt(FLAGS['page-lines'], 10) || 45);
const SKIP_DIRS = new Set(['node_modules', '.git', '.sfdx', '.sf', '.vscode', '.idea', 'dist', 'build', 'coverage', '.husky', '.localdevserver']);
const KNOWN_TYPES = new Set(['aura', 'lwc', 'classes', 'triggers', 'pages', 'components', 'staticresources', 'objects', 'labels', 'experiences', 'digitalExperiences', 'digitalExperienceConfigs', 'sites', 'networks', 'navigationMenus', 'brandingSets', 'lightningExperienceThemes', 'communityThemeDefinitions', 'flexipages', 'layouts', 'permissionsets', 'profiles', 'customMetadata', 'tabs', 'applications', 'flows', 'email', 'contentassets', 'documents', 'translations', 'settings', 'cspTrustedSites', 'corsWhitelistOrigins', 'remoteSiteSettings', 'messageChannels', 'customPermissions', 'quickActions', 'communities', 'siteDotComSites', 'audience', 'managedContentTypes']);
const AURA_KNOWN = new Set(['.cmp', '.app', '.evt', '.intf', '.tokens', '.design', '.svg', '.css', '.auradoc', 'Controller.js', 'Helper.js', 'Renderer.js', '.cmp-meta.xml', '.app-meta.xml', '.evt-meta.xml', '.intf-meta.xml', '.tokens-meta.xml']);
const CORE_NS = new Set(['aura', 'ui', 'lightning', 'force', 'ltng', 'c', 'design', 'sfdc', 'forceCommunity', 'lightningcommunity', 'forceChatter', 'lightningsnapin', 'flexipage', 'wave', 'clients', 'template', 'slot']);
const EXPR_FNS = ['and', 'or', 'not', 'if', 'equals', 'notequals', 'empty', 'greaterthan', 'greaterthanorequal', 'lessthan', 'lessthanorequal', 'format', 'join', 'add', 'concat', 'sub', 'subtract', 'mult', 'div', 'mod', 'abs', 'neg', 'lt', 'gt', 'le', 'ge', 'eq', 'ne'];
const EXPR_FN_RE = new RegExp('\\b(' + EXPR_FNS.join('|') + ')\\s*\\(', 'g');
const EXPR_OPS = ['==', '!=', '&&', '||', '?', '+', '*', '/', '%', '>', '<'];
const API_METHODS = ['get', 'set', 'find', 'getEvent', 'getElement', 'getElements', 'getReference', 'getGlobalId', 'getConcreteComponent', 'getSuper', 'isValid', 'addEventHandler', 'removeEventHandler', 'destroy', 'getName', 'getType', 'isInstanceOf', 'getLocalId', 'getParam', 'getParams', 'setParams', 'setParam', 'fire', 'getSource', 'stopPropagation', 'preventDefault', 'setCallback', 'getState', 'getReturnValue', 'getError', 'setStorable', 'setBackground', 'setAbortable', 'getEventType', 'getPhase', 'getVersion', 'addValueHandler', 'clearReference', 'autoDestroy'];
const API_RE = new RegExp('\\.(' + API_METHODS.join('|') + ')\\s*\\(', 'g');
const LIBS = [
  ['jQuery', /\bjQuery\b|(^|[^\w$.])\$\s*\(/m], ['moment', /\bmoment\s*[.(]/], ['Chart.js', /\bnew\s+Chart\s*\(/], ['d3', /\bd3\./],
  ['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /\bXMLHttpRequest\b/], ['setTimeout', /\bsetTimeout\s*\(/], ['setInterval', /\bsetInterval\s*\(/],
  ['Promise/then', /\bnew\s+Promise\b|\.then\s*\(/], ['eval/new Function', /\beval\s*\(|new\s+Function\s*\(/], ['$A.getCallback', /\$A\.getCallback/],
  ['postMessage', /postMessage\s*\(/], ['addEventListener', /addEventListener\s*\(/], ['innerHTML=', /\.innerHTML\s*=/], ['JSON.parse/stringify', /\bJSON\.(parse|stringify)\b/]
];
const JS_FEATURES = [
  ['arrow =>', /=>/], ['template `', /`/], ['async/await', /\b(async|await)\b/], ['let/const', /\b(let|const)\b/], ['spread ...', /\.\.\.[\w[{(]/],
  ['class', /\bclass\s+\w/], ['optional ?.', /\?\.[\w[(]/], ['nullish ??', /\?\?/]
];

// ---------- helpers ----------
const errors = [];
const unusual = [];
const C = () => Object.create(null);
function inc(m, k, n) { if (k === undefined || k === null || k === '' || n === 0) return; m[k] = (m[k] || 0) + (n === undefined ? 1 : n); }
function sorted(m) { return Object.keys(m).map(k => [k, m[k]]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); }
function rel(p) { return path.relative(ROOT, p).split(path.sep).join('/'); }
function read(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { errors.push(rel(p) + ': ' + (e.code || e.message)); return ''; } }
function stripBlock(s) { return s.replace(/\/\*[\s\S]*?\*\//g, ''); }
function stripJs(s) { return stripBlock(s).replace(/^\s*\/\/.*$/gm, ''); }
function stripXml(s) { return s.replace(/<!--[\s\S]*?-->/g, ''); }
function attrs(s) { const o = {}; for (const m of s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[m[1]] = m[2] !== undefined ? m[2] : m[3]; return o; }
function lines(s) { return s ? s.split('\n').length : 0; }
function kb(n) { return n < 1024 ? n + 'B' : n < 1048576 ? Math.round(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB'; }
function sh(cmd) { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).toString().trim() || '(empty)'; } catch (e) { return 'n/a'; } }
function extOf(base) {
  if (base.endsWith('-meta.xml')) { const s = base.slice(0, -9); const i = s.lastIndexOf('.'); return (i >= 0 ? s.slice(i) : '') + '-meta.xml'; }
  const i = base.lastIndexOf('.'); return i > 0 ? base.slice(i).toLowerCase() : '(none)';
}
function countRe(s, re) { return (s.match(re) || []).length; }

// ---------- walk ----------
if (!fs.existsSync(ROOT) || !fs.statSync(ROOT).isDirectory()) { console.error('Not a folder: ' + ROOT); process.exit(1); }
const t0 = Date.now();
const files = [];
let symlinks = 0;
(function walk(d) {
  let ents;
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { errors.push((rel(d) || '.') + ': ' + (e.code || e.message)); return; }
  for (const e of ents) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); }
    else if (e.isFile()) files.push(p);
    else if (e.isSymbolicLink()) symlinks++;
  }
})(ROOT);

// ---------- classify ----------
let totalBytes = 0;
const metaTypes = C(), exts = C();
const auraBundles = new Map(), lwcBundles = new Map();
const apexFiles = [], siteJson = [], flexiFiles = [], brandingXml = [], labelFiles = [];
const SR = C();
const siteNames = new Set();
const objectFiles = [], srCssFiles = [], navMenuFiles = [];
const IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.bmp']);
const IMG = { total: 0, logoNamed: 0, byType: C(), byExt: C(), logoPaths: [] };
const fileType = new Map(); // abs path -> metadata folder type
function srEntry(n) { return SR[n] || (SR[n] = { name: n, contentType: '?', bytes: 0, files: 0, innerExt: C() }); }
function addBundle(map, parts, idx, f, size) {
  const key = parts.slice(0, idx + 2).join('/');
  if (!map.has(key)) map.set(key, { name: parts[idx + 1], key, files: [] });
  map.get(key).files.push({ path: f, sub: parts.slice(idx + 2).join('/'), size });
}

for (const f of files) {
  const r = rel(f), parts = r.split('/'), base = parts[parts.length - 1];
  let size = 0; try { size = fs.statSync(f).size; } catch (e) { /* ignore */ }
  totalBytes += size;
  inc(exts, extOf(base));
  const di = parts.lastIndexOf('default');
  const type = di >= 0 && parts.length > di + 2 ? parts[di + 1] : (parts.find(p => KNOWN_TYPES.has(p)) || '(other)');
  inc(metaTypes, type);
  fileType.set(f, type);
  const ext = extOf(base);
  if (IMG_EXTS.has(ext)) {
    IMG.total++; inc(IMG.byType, type); inc(IMG.byExt, ext);
    if (/logo/i.test(base)) { IMG.logoNamed++; IMG.logoPaths.push(r); }
  }

  const ai = parts.lastIndexOf('aura', parts.length - 3);
  if (ai >= 0 && parts.length - ai >= 3) { addBundle(auraBundles, parts, ai, f, size); continue; }
  const li = parts.lastIndexOf('lwc', parts.length - 3);
  if (li >= 0 && parts.length - li >= 3) { addBundle(lwcBundles, parts, li, f, size); continue; }

  const si = parts.lastIndexOf('staticresources', parts.length - 2);
  if (si >= 0) {
    const seg = parts[si + 1];
    if (parts.length > si + 2) { const e = srEntry(seg); e.bytes += size; e.files++; inc(e.innerExt, extOf(base)); if (ext === '.css') srCssFiles.push(f); }
    else if (base.endsWith('.resource-meta.xml')) { const e = srEntry(base.slice(0, -'.resource-meta.xml'.length)); const ct = (read(f).match(/<contentType>([^<]*)<\/contentType>/) || [])[1]; if (ct) e.contentType = ct.trim(); }
    else { const e = srEntry(seg.replace(/\.[^.]*$/, '')); e.bytes += size; e.files++; }
    continue;
  }
  if (base.endsWith('.cls')) { apexFiles.push(f); continue; }
  const ei = Math.max(parts.lastIndexOf('experiences'), parts.lastIndexOf('digitalExperiences'));
  if (ei >= 0) {
    if (parts[ei] === 'experiences' && parts.length > ei + 2) siteNames.add(parts[ei + 1]);
    if (parts[ei] === 'digitalExperiences' && parts.length > ei + 3) siteNames.add(parts[ei + 2]);
    if (base.endsWith('.json')) siteJson.push(f);
    continue;
  }
  const oi = parts.lastIndexOf('objects');
  if (oi >= 0 && parts.length > oi + 2) { objectFiles.push({ f, obj: parts[oi + 1], sub: parts.slice(oi + 2), base }); continue; }
  if (base.endsWith('.navigationMenu-meta.xml')) navMenuFiles.push(f);
  else if (base.endsWith('.flexipage-meta.xml')) flexiFiles.push(f);
  else if (base.endsWith('.brandingSet-meta.xml')) brandingXml.push(f);
  else if (base.endsWith('.labels-meta.xml')) labelFiles.push(f);
}

// ---------- CSS (shared) ----------
const CSS_CHECKS = [
  ['.THIS', /\.THIS\b/g], ['.THIS.x compound', /\.THIS\.[\w-]/g], ['.THIS x descendant', /\.THIS\s+[.#\w[*:]/g], ['.THIS >+~', /\.THIS\s*[>+~]/g],
  ['@media', /@media\b/g], ['@keyframes', /@(-webkit-)?keyframes\b/g], ['@font-face', /@font-face\b/g], ['@import', /@import\b/g], ['@supports', /@supports\b/g],
  ['!important', /!important/g], ['url(', /url\s*\(/g], ['url($Resource|/resource/)', /url\s*\(\s*['"]?[^)]*(\$Resource|\/resource\/)/gi],
  ['t()/token()', /\b(?:t|token)\s*\(/g], ['var(--', /var\(\s*--/g], ['--prop: decl', /(^|[;{\s])--[\w-]+\s*:/g],
  [':host', /:host\b/g], ['::slotted', /::slotted/g], ['::part', /::part/g], ['slds/lwc styling hooks', /--(slds|lwc|sds|dxp)-[\w-]+/g],
  ['vendor -webkit-/-moz-/-ms-', /(^|[\s:;{])-(webkit|moz|ms)-/g]
];
function analyzeCss(src, acc, aura) {
  const s = stripBlock(src);
  inc(acc.stats, '(files)'); inc(acc.stats, '(lines)', lines(src));
  const rules = countRe(s, /\{/g); inc(acc.stats, '(rules)', rules);
  if (!/\{[^{}]*:[^{}]*\}/.test(s)) inc(acc.stats, '(EMPTY files: no declarations)');
  for (const [label, re] of CSS_CHECKS) { const n = countRe(s, re); if (n) inc(acc.stats, label, n); }
  if (aura) {
    let bare = 0;
    for (const m of s.matchAll(/([^{}]+)\{/g)) {
      const sel = m[1].trim();
      if (!sel || sel.startsWith('@') || /^(from|to|\d+(\.\d+)?%)\b/.test(sel)) continue;
      for (const part of sel.split(',')) if (part.trim() && !part.includes('.THIS')) bare++;
    }
    if (bare) inc(acc.stats, 'selectors WITHOUT .THIS', bare);
  }
  for (const m of s.matchAll(/\.(slds-[\w-]+)/g)) inc(acc.slds, m[1]);
  for (const m of s.matchAll(/font-family\s*:\s*([^;}]+)/gi)) inc(acc.fonts, m[1].split(',')[0].trim().replace(/['"]/g, ''));
  for (const m of s.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g)) inc(acc.colors, m[0].toLowerCase().replace(/\s+/g, ''));
  return rules;
}
const newCssAcc = () => ({ stats: C(), slds: C(), fonts: C(), colors: C() });

// ---------- AURA ----------
const A = {
  kinds: C(), suffixes: C(), tags: C(), htmlTags: C(), rootAttrs: C(), implements: C(), extends: C(), apexControllers: C(), rootFlags: C(),
  attrTypes: C(), attrAccess: C(), handlerNames: C(), handlerEvents: C(), registeredEvents: C(), dependencies: C(), requireResources: C(),
  exprKinds: C(), exprRoots: C(), providers: C(), exprFns: C(), exprOps: C(), eventAttrs: C(), markupMisc: C(),
  $A: C(), apiCalls: C(), getPrefixes: C(), dynamicTags: C(), browser: C(), libs: C(), renderer: C(), jsWrap: C(), jsFeatures: C(),
  designTags: C(), tokens: C(), css: newCssAcc()
};
const auraComps = [];

function auraMarkup(src, c) {
  const s = stripXml(src); c.markupLines += lines(src);
  for (const m of s.matchAll(/<([a-zA-Z][\w-]*):([\w-]+)(?=[\s/>])/g)) { const t = m[1] + ':' + m[2]; inc(A.tags, t); c.tags.add(t); if (m[1] === 'c') c.customChildren.add(m[2]); }
  for (const m of s.matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])/g)) inc(A.htmlTags, m[1]);
  const root = s.match(/<aura:(component|application|event|interface)\b([^>]*)>/);
  if (root) {
    const at = attrs(root[2]);
    for (const k of Object.keys(at)) {
      inc(A.rootAttrs, k);
      if (k === 'implements') at[k].split(',').map(x => x.trim()).filter(Boolean).forEach(x => inc(A.implements, x));
      else if (k === 'extends') inc(A.extends, at[k].trim());
      else if (k === 'controller') inc(A.apexControllers, at[k].trim());
      else if (['access', 'extensible', 'abstract', 'type', 'isTemplate', 'template', 'render', 'support', 'model', 'provider'].includes(k)) inc(A.rootFlags, k + '=' + at[k]);
    }
    c.controller = (at.controller || '').trim(); c.implements = at.implements || ''; c.extends = at.extends || '';
  }
  for (const m of s.matchAll(/<aura:attribute\b([^>]*)>/g)) { const at = attrs(m[1]); inc(A.attrTypes, at.type || '(no type)'); if (at.access) inc(A.attrAccess, at.access); }
  for (const m of s.matchAll(/<aura:handler\b([^>]*)>/g)) { const at = attrs(m[1]); if (at.name) inc(A.handlerNames, at.name); if (at.event) inc(A.handlerEvents, at.event); }
  for (const m of s.matchAll(/<aura:registerEvent\b([^>]*)>/g)) inc(A.registeredEvents, attrs(m[1]).type || '?');
  for (const m of s.matchAll(/<aura:dependency\b([^>]*)>/g)) inc(A.dependencies, attrs(m[1]).resource || '?');
  for (const m of s.matchAll(/<ltng:require\b([^>]*)>/g)) {
    const at = attrs(m[1]);
    for (const k of ['scripts', 'styles']) if (at[k]) for (const r of at[k].matchAll(/\$Resource\.(\w+)/g)) inc(A.requireResources, k + ':' + r[1]);
  }
  for (const m of s.matchAll(/\{([!#])([\s\S]*?)\}/g)) {
    inc(A.exprKinds, '{' + m[1]);
    const inner = m[2];
    const r = inner.match(/^\s*!?\s*([\w$]+)/);
    if (r) { const k = r[1]; inc(A.exprRoots, (k === 'v' || k === 'c' || k === 'this' || k.startsWith('$')) ? k : (EXPR_FNS.includes(k) ? '(function)' : '(local var)')); }
    for (const p of inner.matchAll(/\$(\w+)/g)) inc(A.providers, '$' + p[1]);
    for (const f of inner.matchAll(EXPR_FN_RE)) inc(A.exprFns, f[1]);
    const ns = inner.replace(/'[^']*'|"[^"]*"/g, '');
    for (const op of EXPR_OPS) if (ns.includes(op)) inc(A.exprOps, op);
    if (/(^|[^=!<>])!(?!=)/.test(ns)) inc(A.exprOps, '!');
    if (/[\w)\]]\s*-\s*[\w(]/.test(ns)) inc(A.exprOps, '-');
    if (/&lt;|&gt;/.test(ns)) inc(A.exprOps, '&lt;/&gt;');
  }
  for (const m of s.matchAll(/\s(on[a-z]+)\s*=/g)) inc(A.eventAttrs, m[1]);
  inc(A.markupMisc, 'aura:id', countRe(s, /aura:id\s*=/g));
  inc(A.markupMisc, 'class="{!...}"', countRe(s, /\sclass\s*=\s*"[^"]*\{[!#]/g));
  inc(A.markupMisc, 'style="..."', countRe(s, /\sstyle\s*=/g));
  inc(A.markupMisc, 'body facets {!v.body}', countRe(s, /\{!\s*v\.body\s*\}/g));
}

function auraJs(src, c, role) {
  c.jsLines += lines(src);
  const s = stripJs(src), t = s.trim();
  const wrap = t.startsWith('(') ? '({...})' : (t ? 'OTHER' : 'empty');
  inc(A.jsWrap, role + ':' + wrap);
  if (wrap === 'OTHER') unusual.push('aura/' + c.name + ': ' + role + ' JS not wrapped in ({ ... })');
  for (const m of s.matchAll(/\$A\.(\w+)(?:\.(\w+))?/g)) inc(A.$A, (m[2] && ['util', 'localizationService', 'clientService'].includes(m[1])) ? m[1] + '.' + m[2] : m[1]);
  for (const m of s.matchAll(API_RE)) inc(A.apiCalls, m[1]);
  for (const m of s.matchAll(/\.get\(\s*["']c\.(\w+)["']\s*\)/g)) c.serverActions.add(m[1]);
  for (const m of s.matchAll(/\.(?:get|set)\(\s*["'](\$?\w+)\./g)) inc(A.getPrefixes, m[1]);
  const dyn = new Set();
  for (const m of s.matchAll(/createComponents?\(\s*["'](\w+:\w+)["']/g)) dyn.add(m[1]);
  for (const m of s.matchAll(/\[\s*["'](\w+:\w+)["']/g)) dyn.add(m[1]);
  dyn.forEach(x => { inc(A.dynamicTags, x); if (x.startsWith('c:')) c.customChildren.add(x.slice(2)); });
  for (const m of s.matchAll(/\b(window|document|localStorage|sessionStorage|navigator|location|history)\s*\./g)) inc(A.browser, m[1]);
  for (const [k, re] of LIBS) if (re.test(s)) inc(A.libs, k);
  for (const [k, re] of JS_FEATURES) if (re.test(s)) inc(A.jsFeatures, k);
  for (const m of s.matchAll(/\b(render|rerender|afterRender|unrender)\s*:\s*function/g)) inc(A.renderer, m[1]);
  for (const m of s.matchAll(/\b(superRender|superRerender|superAfterRender|superUnrender)\s*\(/g)) inc(A.renderer, m[1]);
  if (role === 'controller') {
    c.actions += countRe(s, /(?:^|[,{])\s*["']?[A-Za-z_$][\w$]*["']?\s*:\s*(?:async\s+)?function\b/gm);
    const short = [...s.matchAll(/(?:^|[,{])\s*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)].filter(m => !['if', 'for', 'while', 'switch', 'catch', 'function'].includes(m[1]));
    if (short.length) { c.actions += short.length; inc(A.jsFeatures, 'method shorthand'); }
  }
}

for (const b of auraBundles.values()) {
  const c = { name: b.name, path: b.key, kind: '', suffixes: [], tags: new Set(), customChildren: new Set(), serverActions: new Set(), controller: '', implements: '', extends: '', actions: 0, jsLines: 0, markupLines: 0, cssRules: 0, bytes: 0 };
  for (const fo of b.files) {
    c.bytes += fo.size;
    const sub = fo.sub;
    let suf = sub.includes('/') ? '(subfolder)' + extOf(path.basename(sub)) : (sub.startsWith(b.name) ? sub.slice(b.name.length) : '(extra)' + extOf(sub));
    c.suffixes.push(suf); inc(A.suffixes, suf);
    if (!AURA_KNOWN.has(suf)) unusual.push('aura/' + b.name + ': unexpected file ' + sub);
    if (fo.size > 300 * 1024) unusual.push('aura/' + b.name + ': large file ' + sub + ' (' + kb(fo.size) + ')');
    if (['.cmp', '.app', '.evt', '.intf'].includes(suf)) auraMarkup(read(fo.path), c);
    else if (suf === 'Controller.js') auraJs(read(fo.path), c, 'controller');
    else if (suf === 'Helper.js') auraJs(read(fo.path), c, 'helper');
    else if (suf === 'Renderer.js') auraJs(read(fo.path), c, 'renderer');
    else if (suf === '.css') c.cssRules += analyzeCss(read(fo.path), A.css, true);
    else if (suf === '.design') { for (const m of stripXml(read(fo.path)).matchAll(/<([a-zA-Z]+):([\w-]+)(?=[\s/>])/g)) inc(A.designTags, m[1] + ':' + m[2]); }
    else if (suf === '.tokens') {
      const s = stripXml(read(fo.path));
      inc(A.tokens, '(token files)'); inc(A.tokens, '(token defs)', countRe(s, /<aura:token\b/g));
      const ext = (s.match(/<aura:tokens\b[^>]*\bextends\s*=\s*"([^"]*)"/) || [])[1]; if (ext) inc(A.tokens, 'extends=' + ext);
    }
    else if (suf.endsWith('.js')) auraJs(read(fo.path), c, 'other');
  }
  const kinds = ['.cmp', '.app', '.evt', '.intf', '.tokens'].filter(s => c.suffixes.includes(s));
  c.kind = kinds.join('+') || '(none)'; inc(A.kinds, c.kind);
  if (!kinds.length) unusual.push('aura/' + b.name + ': no .cmp/.app/.evt/.intf/.tokens file');
  auraComps.push(c);
}

// ---------- LWC ----------
const L = {
  files: C(), tags: C(), htmlTags: C(), directives: C(), eventAttrs: C(), imports: C(), apexImports: C(), resourceImports: C(),
  decorators: C(), wire: C(), extends: C(), lifecycle: C(), misc: C(), libs: C(), targets: C(), exposed: C(), apiVersions: C(), propTypes: C(),
  css: newCssAcc()
};
const LWC_MISC = [
  ['dispatchEvent', /\bdispatchEvent\s*\(/g], ['new CustomEvent', /new\s+CustomEvent\s*\(/g], ['template.querySelector', /\.template\.querySelector(All)?\s*\(/g],
  ['this.refs', /this\.refs\b/g], ['loadScript', /\bloadScript\s*\(/g], ['loadStyle', /\bloadStyle\s*\(/g], ['NavigationMixin.Navigate', /NavigationMixin\.(Navigate|GenerateUrl)/g],
  ['ShowToastEvent', /ShowToastEvent/g], ['refreshApex', /\brefreshApex\s*\(/g], ['LMS publish/subscribe', /\b(publish|subscribe)\s*\(\s*this\.messageContext/g],
  ['imperative apex call', /\bawait\s+\w+\s*\(\s*\{|\b\w+\s*\(\s*\{[^}]*\}\s*\)\s*\.then/g], ['getter (get x())', /\bget\s+\w+\s*\(\s*\)\s*\{/g]
];
const lwcComps = [];
function lwcHtml(src, c) {
  const s = stripXml(src); c.markupLines += lines(src);
  for (const m of s.matchAll(/<([a-z][\w]*(?:-[\w]+)+)(?=[\s/>])/g)) { inc(L.tags, m[1]); c.tags.add(m[1]); if (m[1].startsWith('c-')) c.customChildren.add(m[1]); }
  for (const m of s.matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])/g)) inc(L.htmlTags, m[1]);
  for (const m of s.matchAll(/\s(if:true|if:false|lwc:if|lwc:elseif|lwc:else|for:each|for:item|for:index|iterator:\w+|lwc:ref|lwc:dom|lwc:spread|lwc:render-mode|lwc:external|lwc:inner-html|lwc:preserve-comments|key)(?=[\s=>/])/g))
    inc(L.directives, m[1].startsWith('iterator:') ? 'iterator:*' : m[1]);
  for (const m of s.matchAll(/\s(on[a-z]+)\s*=/g)) inc(L.eventAttrs, m[1]);
}
function lwcJs(src, c) {
  const s = stripJs(src); c.jsLines += lines(src);
  for (const m of s.matchAll(/\bimport\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    const spec = m[1], p = spec.split('/');
    let k = spec;
    if (p[0] === '@salesforce') {
      k = '@salesforce/' + p[1] + '/*';
      if (p[1] === 'apex' && p[2]) { inc(L.apexImports, p.slice(2).join('/')); c.apexImports.add(p.slice(2).join('/')); }
      if (p[1] === 'resourceUrl' && p[2]) inc(L.resourceImports, p[2]);
    } else if (p[0] === 'c') { k = 'c/*'; c.cImports.add(p[1]); }
    else if (spec.startsWith('.')) k = '(relative)';
    inc(L.imports, k);
  }
  for (const m of s.matchAll(/@(api|track|wire)\b/g)) inc(L.decorators, m[1]);
  for (const m of s.matchAll(/@wire\(\s*([\w.]+)/g)) inc(L.wire, m[1]);
  for (const m of s.matchAll(/\bclass\s+\w*\s*extends\s+([^{]+)\{/g)) inc(L.extends, m[1].replace(/\s+/g, ''));
  for (const m of s.matchAll(/\b(constructor|connectedCallback|disconnectedCallback|renderedCallback|errorCallback|render)\s*\(\s*\)\s*\{/g)) inc(L.lifecycle, m[1]);
  for (const [k, re] of LWC_MISC) { const n = countRe(s, re); if (n) inc(L.misc, k, n); }
  for (const [k, re] of LIBS) if (re.test(s)) inc(L.libs, k);
}
for (const b of lwcBundles.values()) {
  const c = { name: b.name, path: b.key, kind: 'lwc', suffixes: [], tags: new Set(), customChildren: new Set(), apexImports: new Set(), cImports: new Set(), targets: [], jsLines: 0, markupLines: 0, cssRules: 0, bytes: 0 };
  for (const fo of b.files) {
    c.bytes += fo.size;
    const sub = fo.sub;
    let suf;
    if (sub.startsWith('__tests__/')) suf = '__tests__';
    else if (sub.includes('/')) suf = '(subfolder)' + extOf(path.basename(sub));
    else if (sub.startsWith(b.name + '.')) suf = sub.slice(b.name.length);
    else suf = '(extra)' + extOf(sub);
    c.suffixes.push(suf); inc(L.files, suf);
    if (fo.size > 300 * 1024) unusual.push('lwc/' + b.name + ': large file ' + sub + ' (' + kb(fo.size) + ')');
    if (suf === '__tests__') continue;
    if (sub.endsWith('.html')) lwcHtml(read(fo.path), c);
    else if (sub.endsWith('.js')) lwcJs(read(fo.path), c);
    else if (sub.endsWith('.css')) c.cssRules += analyzeCss(read(fo.path), L.css, false);
    else if (sub.endsWith('.js-meta.xml')) {
      const s = read(fo.path);
      for (const m of s.matchAll(/<target>([^<]+)<\/target>/g)) { inc(L.targets, m[1].trim()); c.targets.push(m[1].trim()); }
      const ex = (s.match(/<isExposed>([^<]+)</) || [])[1]; if (ex) inc(L.exposed, ex.trim());
      const av = (s.match(/<apiVersion>([^<]+)</) || [])[1]; if (av) inc(L.apiVersions, av.trim());
      for (const m of s.matchAll(/<property\b([^>]*)>/g)) inc(L.propTypes, attrs(m[1]).type || '?');
    }
  }
  if (!c.suffixes.includes('.js')) unusual.push('lwc/' + b.name + ': no main .js file');
  lwcComps.push(c);
}

// ---------- APEX ----------
const AP = { classes: 0, auraClasses: 0, methods: 0, cacheable: 0, props: 0, returnTypes: C(), paramTypes: C() };
const apexDetail = [];
const apexIndex = new Map(); // lower class -> Set(lower method)
function splitParams(p) {
  const out = []; let depth = 0, cur = '';
  for (const ch of p) { if (ch === '<') depth++; else if (ch === '>') depth--; if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.map(x => x.trim().replace(/^final\s+/i, '')).filter(Boolean).map(x => { const i = x.search(/\s+\w+$/); return (i > 0 ? x.slice(0, i) : x).replace(/\s+/g, ''); });
}
for (const f of apexFiles) {
  AP.classes++;
  const cls = path.basename(f, '.cls');
  apexIndex.set(cls.toLowerCase(), new Set());
  const src = read(f);
  if (!/@AuraEnabled/i.test(src)) continue;
  AP.auraClasses++;
  const s = stripJs(src);
  const entry = { cls, methods: [], props: 0 };
  for (const m of s.matchAll(/@AuraEnabled\b(\s*\([^)]*\))?/gi)) {
    const start = m.index + m[0].length;
    const after = s.slice(start, start + 800);
    const stop = after.search(/[{;]/);
    const head = stop >= 0 ? after.slice(0, stop) : after;
    const mm = head.match(/\b(?:public|global)\s+(?:(?:static|override|virtual)\s+)*([\w.<>,\s[\]]+?)\s+(\w+)\s*\(([\s\S]*?)\)\s*$/i);
    if (mm) {
      const ret = mm[1].replace(/\s+/g, ''), params = splitParams(mm[3]), cacheable = /cacheable\s*=\s*true/i.test(m[1] || '');
      entry.methods.push({ name: mm[2], returns: ret, params, cacheable });
      apexIndex.get(cls.toLowerCase()).add(mm[2].toLowerCase());
      AP.methods++; if (cacheable) AP.cacheable++;
      inc(AP.returnTypes, ret); params.forEach(p => inc(AP.paramTypes, p));
    } else { entry.props++; AP.props++; }
  }
  apexDetail.push(entry);
}

// ---------- cross-checks ----------
const auraSet = new Set(auraComps.map(c => c.name.toLowerCase()));
const lwcSet = new Set(lwcComps.map(c => c.name.toLowerCase()));
const missingRefs = C();
const xcheck = { auraActions: 0, auraActionsMissing: 0, controllersMissing: C(), lwcApex: 0, lwcApexMissing: 0 };
const kebabToCamel = t => t.replace(/-([a-z0-9])/g, (_, x) => x.toUpperCase());
for (const c of auraComps) {
  for (const ch of c.customChildren) if (!auraSet.has(ch.toLowerCase()) && !lwcSet.has(ch.toLowerCase())) inc(missingRefs, 'c:' + ch);
  if (c.serverActions.size) {
    const cls = c.controller.split('.').pop().toLowerCase();
    for (const a of c.serverActions) {
      xcheck.auraActions++;
      if (!cls) { xcheck.auraActionsMissing++; continue; }
      if (!apexIndex.has(cls)) { inc(xcheck.controllersMissing, c.controller); xcheck.auraActionsMissing++; }
      else if (!apexIndex.get(cls).has(a.toLowerCase())) { xcheck.auraActionsMissing++; unusual.push('aura/' + c.name + ': c.' + a + ' not found as @AuraEnabled in ' + c.controller + ' (inherited?)'); }
    }
  }
}
for (const c of lwcComps) {
  for (const t of c.customChildren) if (!lwcSet.has(kebabToCamel(t.slice(2)).toLowerCase())) inc(missingRefs, t);
  for (const i of c.cImports) if (!lwcSet.has(i.toLowerCase())) inc(missingRefs, 'c/' + i);
  for (const a of c.apexImports) {
    xcheck.lwcApex++;
    const [cls, meth] = a.split('.');
    const set = apexIndex.get((cls || '').toLowerCase());
    if (!set || !set.has((meth || '').toLowerCase())) { xcheck.lwcApexMissing++; unusual.push('lwc/' + c.name + ': apex ' + a + ' not found locally'); }
  }
}
for (const t of Object.keys(A.dynamicTags)) if (t.startsWith('c:') && !auraSet.has(t.slice(2).toLowerCase()) && !lwcSet.has(t.slice(2).toLowerCase())) inc(missingRefs, t + ' (dynamic)');

// ---------- sites / flexipages / branding / labels ----------
const S = {
  components: C(), jsonKinds: C(), branding: {}, brandingProps: C(), flexi: C(), labels: 0,
  viewTypes: C(), layoutTypes: C(), rootLayouts: C(), regionNames: C(), viewKeys: C(), nodeKeys: C(), routeTypes: C(),
  views: [], maxDepth: 0, sampleTree: '', flexiTypes: C(), flexiTemplates: C(), flexiRegions: C(), flexiPages: [], navMenus: 0, navItems: 0, navItemTypes: C()
};
function findValues(o) { if (!o || typeof o !== 'object') return null; if (o.values && typeof o.values === 'object') return o.values; if (o.contentBody) return findValues(o.contentBody); return null; }
// Walks a site page JSON (Aura sites use componentName/regions, LWR sites use definition/regions) and builds a compact tree string.
function siteTree(o, depth, view) {
  if (Array.isArray(o)) return o.map(x => siteTree(x, depth, view)).filter(Boolean).join(',');
  if (!o || typeof o !== 'object') return '';
  const comp = typeof o.componentName === 'string' ? o.componentName : (typeof o.definition === 'string' ? o.definition : null);
  if (comp) {
    inc(S.components, comp); view.comps++;
    if (depth > S.maxDepth) S.maxDepth = depth;
    Object.keys(o).forEach(k => inc(S.nodeKeys, k));
  }
  if (typeof o.regionName === 'string') inc(S.regionNames, o.regionName);
  else if (o.type === 'region' && typeof o.name === 'string') inc(S.regionNames, o.name);
  const kids = [];
  for (const k of Object.keys(o)) {
    if (k === 'componentAttributes' || k === 'attributes' || k === 'properties') continue;
    if (o[k] && typeof o[k] === 'object') { const t = siteTree(o[k], depth + (comp ? 1 : 0), view); if (t) kids.push(t); }
  }
  const inner = kids.join(',');
  if (comp) return comp + (inner ? '[' + inner + ']' : '');
  if (typeof o.regionName === 'string' || typeof o.name === 'string' && o.type === 'region') return (o.regionName || o.name) + ':{' + inner + '}';
  return inner;
}
for (const f of siteJson) {
  const s = read(f), r = rel(f), parts = r.split('/');
  const kind = parts.find(p => p.startsWith('sfdc_cms__')) || parts.find(p => ['views', 'routes', 'themes', 'brandingSets', 'config', 'variations', 'collections'].includes(p)) || '(other)';
  inc(S.jsonKinds, kind);
  let j = null;
  try { j = JSON.parse(s); } catch (e) {
    errors.push(r + ': JSON parse');
    for (const m of s.matchAll(/"(?:definition|componentName)"\s*:\s*"([^"]+)"/g)) inc(S.components, m[1]);
    continue;
  }
  if (/brandingSet/i.test(r)) { const v = findValues(j); if (v) { S.branding[r] = v; Object.keys(v).forEach(k => inc(S.brandingProps, k)); } }
  if (kind === 'routes' || kind === 'sfdc_cms__route') { const rt = j.routeType || (j.contentBody && j.contentBody.routeType); if (rt) inc(S.routeTypes, rt); continue; }
  if (kind === 'views' || kind === 'themes' || kind === 'sfdc_cms__view' || kind === 'sfdc_cms__themeLayout') {
    const body = j.contentBody || j;
    Object.keys(body).forEach(k => inc(S.viewKeys, k));
    if (body.viewType) inc(S.viewTypes, body.viewType);
    if (body.themeLayoutType) inc(S.layoutTypes, body.themeLayoutType);
    const view = { file: r, kind, viewType: body.viewType || '', layoutType: body.themeLayoutType || '', comps: 0, tree: '' };
    view.tree = siteTree(body, 0, view);
    const root = (view.tree.match(/^[^[,{]+/) || [''])[0]; if (root) inc(S.rootLayouts, root);
    S.views.push(view);
  } else siteTree(j, 0, { comps: 0 });
}
{ // pick a sample page tree: prefer the home view, else the largest one
  const v = S.views.find(x => /home/i.test(x.viewType)) || S.views.slice().sort((a, b) => b.comps - a.comps)[0];
  if (v) { S.sampleFile = v.file; S.sampleTree = v.tree; }
}
for (const f of brandingXml) {
  const v = {}; for (const m of read(f).matchAll(/<propertyName>([^<]*)<\/propertyName>\s*<propertyValue>([^<]*)<\/propertyValue>/g)) { v[m[1]] = m[2]; inc(S.brandingProps, m[1]); }
  S.branding[rel(f)] = v;
}
for (const f of flexiFiles) {
  const s = read(f);
  const page = { name: path.basename(f).replace('.flexipage-meta.xml', ''), type: '', template: '', regions: [] };
  page.type = ((s.match(/<type>([^<]+)<\/type>\s*<\/FlexiPage>/) || [])[1] || '').trim();
  page.template = ((s.match(/<template>[\s\S]*?<name>([^<]+)<\/name>[\s\S]*?<\/template>/) || [])[1] || '').trim();
  inc(S.flexiTypes, page.type || '?'); inc(S.flexiTemplates, page.template || '?');
  for (const m of s.matchAll(/<flexiPageRegions>([\s\S]*?)<\/flexiPageRegions>/g)) {
    const block = m[1];
    const comps = [...block.matchAll(/<componentName>([^<]+)<\/componentName>/g)].map(x => x[1].trim());
    comps.forEach(c => inc(S.flexi, c));
    const outer = block.replace(/<itemInstances>[\s\S]*?<\/itemInstances>/g, '').replace(/<componentInstances>[\s\S]*?<\/componentInstances>/g, '');
    const rn = ((outer.match(/<name>([^<]+)<\/name>/) || [])[1] || '?').trim();
    inc(S.flexiRegions, rn); page.regions.push({ name: rn, components: comps });
  }
  S.flexiPages.push(page);
}
for (const f of navMenuFiles) {
  const s = read(f); S.navMenus++;
  for (const m of s.matchAll(/<navigationMenuItem>([\s\S]*?)<\/navigationMenuItem>/g)) { S.navItems++; inc(S.navItemTypes, ((m[1].match(/<type>([^<]+)<\/type>/) || [])[1] || '?').trim()); }
}
for (const f of labelFiles) S.labels += countRe(read(f), /<labels>/g);
for (const d of Object.keys(S.components)) if (d.startsWith('c:') && !auraSet.has(d.slice(2).toLowerCase()) && !lwcSet.has(d.slice(2).toLowerCase())) inc(missingRefs, d + ' (site page)');

// ---------- objects / fields (names and types only) ----------
const OB = { objects: C(), fieldTypes: C(), recordTypes: 0, listViews: 0, detail: {} };
for (const o of objectFiles) {
  const d = OB.detail[o.obj] || (OB.detail[o.obj] = { fields: {}, recordTypes: 0 });
  if (o.sub[0] === 'fields' && o.base.endsWith('.field-meta.xml')) {
    const t = ((read(o.f).match(/<type>([^<]+)<\/type>/) || [])[1] || '(formula/std)').trim();
    d.fields[o.base.replace('.field-meta.xml', '')] = t; inc(OB.fieldTypes, t); inc(OB.objects, o.obj);
  } else if (o.sub[0] === 'recordTypes') { d.recordTypes++; OB.recordTypes++; }
  else if (o.sub[0] === 'listViews') OB.listViews++;
}
const objNames = Object.keys(OB.detail);

// ---------- static resource CSS ----------
const SRC = newCssAcc();
for (const f of srCssFiles) analyzeCss(read(f), SRC, false);

// ---------- search terms (counts only) ----------
const FT = FIND_TERMS.map(t => ({ term: t, re: new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), hits: 0, files: 0, inNames: 0, byType: C(), byExt: C() }));
if (FT.length) {
  for (const f of files) {
    const base = path.basename(f);
    for (const t of FT) { t.re.lastIndex = 0; if (t.re.test(rel(f))) t.inNames++; }
    let buf;
    try { if (fs.statSync(f).size > 5 * 1048576) continue; buf = fs.readFileSync(f); } catch (e) { continue; }
    if (buf.subarray(0, 8000).includes(0)) continue; // binary
    const s = buf.toString('utf8');
    for (const t of FT) {
      const n = countRe(s, t.re);
      if (n) { t.hits += n; t.files++; inc(t.byType, fileType.get(f) || '(other)', n); inc(t.byExt, extOf(base), n); }
    }
  }
}

// ---------- project / env ----------
let sfdx = null, pkg = null;
try { sfdx = JSON.parse(read(path.join(ROOT, 'sfdx-project.json')) || 'null'); } catch (e) { errors.push('sfdx-project.json: parse'); }
try { if (fs.existsSync(path.join(ROOT, 'package.json'))) pkg = JSON.parse(read(path.join(ROOT, 'package.json'))); } catch (e) { errors.push('package.json: parse'); }
const env = {
  node: process.version, npm: sh('npm -v'), os: os.platform() + ' ' + os.release() + ' ' + os.arch(), cpus: os.cpus().length, ramGB: Math.round(os.totalmem() / 1073741824),
  registry: sh('npm config get registry'), proxy: /^(n\/a|null|undefined|\(empty\))$/.test(sh('npm config get proxy')) ? 'unset' : 'SET',
  httpsProxy: /^(n\/a|null|undefined|\(empty\))$/.test(sh('npm config get https-proxy')) ? 'unset' : 'SET', git: sh('git --version'), sf: sh('sf --version').split('\n')[0],
  npmDownload: 'not checked (use --check-npm)'
};
if (FLAGS['check-npm']) {
  try { const v = execSync('npm view lwc version', { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }).toString().trim(); env.npmDownload = 'OK (lwc ' + v + ')'; }
  catch (e) { env.npmDownload = 'FAILED: ' + ((e.stderr && e.stderr.toString()) || e.message || '').split('\n').filter(l => /ERR|error|timed/i.test(l)).slice(0, 2).join(' ').slice(0, 160); }
}

// ---------- report ----------
const WRAP = 100;
const R = [];
function items(m, limit) { const e = sorted(m); const out = (limit ? e.slice(0, limit) : e).map(([k, v]) => k + '(' + v + ')'); if (limit && e.length > limit) out.push('...+' + (e.length - limit) + ' more'); return out; }
function wrapList(label, arr) {
  if (!arr.length) return [label + '-'];
  const out = []; let cur = label;
  arr.forEach((it, i) => {
    const piece = it + (i < arr.length - 1 ? ',' : '');
    if (cur !== label && (cur + ' ' + piece).length > WRAP) { out.push(cur); cur = '    ' + piece; }
    else cur = cur === label ? cur + piece : cur + ' ' + piece;
  });
  out.push(cur); return out;
}
const sec = t => R.push('', '## ' + t);
const kv = (label, m, limit) => R.push(...wrapList(label + ': ', items(m, limit)));
const line = s => R.push(s);
function nsSummary(tags, sep) { const ns = C(), uniq = C(); for (const [t, n] of Object.entries(tags)) { const k = t.split(sep)[0]; inc(ns, k, n); inc(uniq, k); } return Object.keys(ns).sort((a, b) => ns[b] - ns[a]).map(k => k + '(' + uniq[k] + ' tags/' + ns[k] + ' uses)' + (CORE_NS.has(k) ? '' : '[?]')); }
function filterTags(tags, fn) { const o = C(); for (const [k, v] of Object.entries(tags)) if (fn(k)) o[k] = v; return o; }

line('SF-AUDIT v' + VERSION + ' | ' + new Date().toISOString().slice(0, 16) + ' | folder: ' + path.basename(ROOT));
line('Scanned ' + files.length + ' files, ' + kb(totalBytes) + ', symlinks skipped ' + symlinks + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
sec('ENV');
line('node ' + env.node + ' | npm ' + env.npm + ' | ' + env.os + ' | ' + env.cpus + ' cpu ' + env.ramGB + 'GB');
line('registry ' + env.registry + ' | proxy ' + env.proxy + ' | https-proxy ' + env.httpsProxy);
line('git: ' + env.git + ' | sf: ' + env.sf);
line('npm download: ' + (env.npmDownload === 'FAILED: ' ? 'FAILED' : env.npmDownload));
sec('PROJECT');
if (sfdx) line('sfdx-project: api ' + (sfdx.sourceApiVersion || '?') + ' | namespace "' + (sfdx.namespace || '') + '" | pkgDirs ' + (sfdx.packageDirectories || []).map(p => p.path + (p.default ? '*' : '')).join(', '));
else line('sfdx-project.json: NOT FOUND at root');
if (pkg) R.push(...wrapList('package.json deps: ', Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies))));
kv('Metadata folders', metaTypes);
kv('File types', exts, 30);
sec('AURA (' + auraComps.length + ' bundles)');
kv('Kinds', A.kinds);
kv('Bundle files', A.suffixes);
R.push(...wrapList('Namespaces: ', nsSummary(A.tags, ':')));
kv('Tags (non-c)', filterTags(A.tags, t => !t.startsWith('c:')));
line('c: tags: ' + Object.keys(filterTags(A.tags, t => t.startsWith('c:'))).length + ' unique');
kv('HTML tags', A.htmlTags);
kv('Root attrs', A.rootAttrs); kv('implements', A.implements); kv('extends', A.extends); kv('Root flags', A.rootFlags);
line('Apex controllers: ' + Object.keys(A.apexControllers).length + ' unique, used by ' + auraComps.filter(c => c.controller).length + ' bundles');
kv('Attribute types', A.attrTypes); kv('Attribute access', A.attrAccess);
kv('Handler names', A.handlerNames); kv('Handler events', A.handlerEvents); kv('registerEvent types', A.registeredEvents); kv('aura:dependency', A.dependencies);
kv('Expr kinds', A.exprKinds); kv('Expr roots', A.exprRoots); kv('Value providers', A.providers); kv('Expr functions', A.exprFns); kv('Expr operators', A.exprOps);
kv('Event attrs', A.eventAttrs); kv('Markup misc', A.markupMisc);
kv('$A APIs', A.$A); kv('cmp/event/action calls', A.apiCalls); kv('get/set prefixes', A.getPrefixes);
line('Server actions c.X: ' + auraComps.reduce((n, c) => n + c.serverActions.size, 0) + ' across ' + auraComps.filter(c => c.serverActions.size).length + ' bundles');
kv('Dynamic createComponent', A.dynamicTags); kv('Browser globals', A.browser); kv('Libs/patterns (files)', A.libs);
kv('Renderer', A.renderer); kv('JS wrapper', A.jsWrap); kv('JS syntax (files)', A.jsFeatures);
kv('ltng:require', A.requireResources); kv('Design tags', A.designTags); kv('Tokens', A.tokens);
kv('CSS', A.css.stats); kv('CSS fonts', A.css.fonts, 15);
line('CSS colours: ' + Object.keys(A.css.colors).length + ' distinct'); kv('  top', A.css.colors, 20); kv('SLDS classes in CSS', A.css.slds, 20);
sec('LWC (' + lwcComps.length + ' bundles)');
kv('Bundle files', L.files);
R.push(...wrapList('Namespaces: ', nsSummary(L.tags, '-')));
kv('Tags (non c-)', filterTags(L.tags, t => !t.startsWith('c-')));
line('c- tags: ' + Object.keys(filterTags(L.tags, t => t.startsWith('c-'))).length + ' unique');
kv('HTML tags', L.htmlTags); kv('Directives', L.directives); kv('Event attrs', L.eventAttrs);
kv('Imports', L.imports); line('Apex imports: ' + Object.keys(L.apexImports).length + ' unique'); kv('resourceUrl imports', L.resourceImports);
kv('Decorators', L.decorators); kv('Wire adapters', L.wire); kv('extends', L.extends); kv('Lifecycle', L.lifecycle); kv('Misc', L.misc); kv('Libs/patterns (files)', L.libs);
kv('Targets', L.targets); kv('isExposed', L.exposed); kv('apiVersion', L.apiVersions); kv('Design prop types', L.propTypes);
kv('CSS', L.css.stats); kv('CSS fonts', L.css.fonts, 15);
line('CSS colours: ' + Object.keys(L.css.colors).length + ' distinct'); kv('  top', L.css.colors, 20); kv('SLDS classes in CSS', L.css.slds, 20);
sec('APEX');
line(AP.classes + ' classes, ' + AP.auraClasses + ' with @AuraEnabled | ' + AP.methods + ' methods (' + AP.cacheable + ' cacheable) | ' + AP.props + ' @AuraEnabled props');
kv('Return types', AP.returnTypes, 25); kv('Param types', AP.paramTypes, 25);
line('Aura c.X actions: ' + xcheck.auraActions + ', not matched locally: ' + xcheck.auraActionsMissing);
kv('Aura controllers missing locally', xcheck.controllersMissing);
line('LWC apex imports: ' + xcheck.lwcApex + ', not matched locally: ' + xcheck.lwcApexMissing);
sec('STATIC RESOURCES (' + Object.keys(SR).length + ')');
const srList = Object.values(SR).sort((a, b) => b.bytes - a.bytes);
line('Total ' + kb(srList.reduce((n, e) => n + e.bytes, 0)));
const ctypes = C(); srList.forEach(e => inc(ctypes, e.contentType)); kv('Content types', ctypes);
R.push(...wrapList('Largest: ', srList.slice(0, 12).map(e => e.name + ' ' + kb(e.bytes) + ' ' + e.contentType.replace('application/', ''))));
const inner = C(); srList.forEach(e => Object.entries(e.innerExt).forEach(([k, v]) => inc(inner, k, v))); kv('Unzipped inner types', inner);
kv('CSS', SRC.stats); kv('CSS fonts', SRC.fonts, 15);
line('CSS colours: ' + Object.keys(SRC.colors).length + ' distinct'); kv('  top', SRC.colors, 20);
sec('IMAGES (' + IMG.total + ')');
kv('By folder', IMG.byType); kv('By type', IMG.byExt);
R.push(...wrapList('Named *logo*: ' + IMG.logoNamed + ' ', IMG.logoPaths.slice(0, 15).concat(IMG.logoPaths.length > 15 ? ['...+' + (IMG.logoPaths.length - 15) + ' more'] : [])));
sec('SITES');
line('Site folders: ' + siteNames.size + ' | json files: ' + siteJson.length + ' | pages/layouts parsed: ' + S.views.length + ' | max nesting ' + S.maxDepth);
kv('JSON kinds', S.jsonKinds); kv('View types', S.viewTypes); kv('Theme layout types', S.layoutTypes); kv('Root layouts', S.rootLayouts);
kv('Region names', S.regionNames, 30); kv('Route types', S.routeTypes);
kv('Page JSON keys', S.viewKeys); kv('Component node keys', S.nodeKeys);
kv('Components on site pages', S.components);
line('Navigation menus: ' + S.navMenus + ' | items: ' + S.navItems); kv('Menu item types', S.navItemTypes);
line('Sample page: ' + (S.sampleFile || '-'));
R.push(...wrapList('  tree: ',(S.sampleTree || '-').slice(0, 1500).split(',')));
sec('RECORD PAGES (flexipages: ' + S.flexiPages.length + ')');
kv('Page types', S.flexiTypes); kv('Templates', S.flexiTemplates); kv('Region names', S.flexiRegions, 20);
kv('Components', S.flexi, 30);
sec('THEME / LABELS');
line('Branding sets: ' + Object.keys(S.branding).length); kv('Branding properties', S.brandingProps, 40);
line('Custom labels: ' + S.labels);
line('Visualforce pages: ' + (exts['.page'] || 0) + ' | VF components: ' + (exts['.component'] || 0) + ' | email templates: ' + (exts['.email'] || 0));
sec('OBJECTS (' + objNames.length + ', custom ' + objNames.filter(n => /__c$/i.test(n)).length + ')');
line('Fields: ' + Object.values(OB.objects).reduce((a, b) => a + b, 0) + ' | record types: ' + OB.recordTypes + ' | list views: ' + OB.listViews);
kv('Field types', OB.fieldTypes); kv('Fields per object', OB.objects, 40);
if (FT.length) {
  sec('SEARCH TERMS');
  FT.forEach((t, i) => {
    line('#' + (i + 1) + ' "' + t.term + '": ' + t.hits + ' hits in ' + t.files + ' files | in file/folder names: ' + t.inNames);
    kv('  by folder', t.byType); kv('  by file type', t.byExt);
  });
}
sec('FLAGS');
kv('Referenced but not found locally', missingRefs);
line('Unusual: ' + unusual.length + (unusual.length > 40 ? ' (first 40, rest in JSON)' : ''));
unusual.slice(0, 40).forEach(u => line('  - ' + u));
line('Read errors: ' + errors.length); errors.slice(0, 15).forEach(e => line('  - ' + e));
line(''); line('-- end --');

// ---------- write ----------
const toArr = c => Object.assign({}, c, { tags: [...c.tags], customChildren: [...c.customChildren], serverActions: c.serverActions ? [...c.serverActions] : undefined, apexImports: c.apexImports ? [...c.apexImports] : undefined, cImports: c.cImports ? [...c.cImports] : undefined });
const json = {
  version: VERSION, generated: new Date().toISOString(), env, sfdx, packageDeps: pkg ? Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies)) : null,
  scan: { files: files.length, bytes: totalBytes, symlinks, metaTypes, exts },
  aura: { summary: A, components: auraComps.map(toArr) }, lwc: { summary: L, components: lwcComps.map(toArr) },
  apex: { summary: AP, classes: apexDetail }, staticResources: srList,
  sites: { names: [...siteNames], summary: S }, objects: OB, images: IMG, staticResourceCss: SRC,
  searchTerms: FT.map(t => ({ term: t.term, hits: t.hits, files: t.files, inNames: t.inNames, byType: t.byType, byExt: t.byExt })),
  crossCheck: xcheck, missingRefs, unusual, errors
};
const q = v => '"' + String(v).replace(/"/g, '""') + '"';
const csv = ['type,name,kind,files,uniqueTags,customChildren,serverActions_or_apexImports,apexController,implements,extends,actions,markupLines,jsLines,cssRules,bytes'];
for (const c of auraComps) csv.push(['aura', c.name, c.kind, c.suffixes.join('|'), c.tags.size, [...c.customChildren].join('|'), [...c.serverActions].join('|'), c.controller, c.implements, c.extends, c.actions, c.markupLines, c.jsLines, c.cssRules, c.bytes].map(q).join(','));
for (const c of lwcComps) csv.push(['lwc', c.name, c.targets.join('|'), c.suffixes.join('|'), c.tags.size, [...c.customChildren].join('|'), [...c.apexImports].join('|'), '', '', '', '', c.markupLines, c.jsLines, c.cssRules, c.bytes].map(q).join(','));

// Split the report into numbered pages, breaking at section headings where possible.
const pages = [];
{
  const body = PAGE_LINES - 2; // room for the page header and a blank line
  let cur = [];
  for (let i = 0; i < R.length; i++) {
    const isHead = R[i].startsWith('## ');
    // start a new page at a heading if the section would not fit in what is left of this page
    if (isHead && cur.length) {
      let n = 1; while (i + n < R.length && !R[i + n].startsWith('## ')) n++;
      if (cur.length + n > body && n <= body) { pages.push(cur); cur = []; }
    }
    if (cur.length >= body) { pages.push(cur); cur = []; }
    if (!cur.length && R[i] === '') continue;
    cur.push(R[i]);
  }
  if (cur.length) pages.push(cur);
}
fs.mkdirSync(OUT, { recursive: true });
for (const old of fs.readdirSync(OUT)) if (/^sf-audit-page-\d+\.txt$/.test(old)) fs.unlinkSync(path.join(OUT, old));
const pad = n => String(n).padStart(2, '0');
pages.forEach((p, i) => fs.writeFileSync(path.join(OUT, 'sf-audit-page-' + pad(i + 1) + '.txt'), ['=== PAGE ' + (i + 1) + ' / ' + pages.length + ' ===', ''].concat(p).join('\n')));
fs.writeFileSync(path.join(OUT, 'sf-audit-report.txt'), R.join('\n'));
fs.writeFileSync(path.join(OUT, 'sf-audit-report.json'), JSON.stringify(json, null, 2));
fs.writeFileSync(path.join(OUT, 'sf-audit-components.csv'), csv.join('\n'));
console.log(R.join('\n'));
console.log('\nWrote: ' + ['sf-audit-page-01.txt ... sf-audit-page-' + pad(pages.length) + '.txt (' + pages.length + ' pages)', 'sf-audit-report.txt', 'sf-audit-report.json', 'sf-audit-components.csv'].map(f => path.join(OUT, f)).join('\n       '));
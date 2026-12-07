'use strict';
// Sample values for component attributes that have no value, so previews are not empty.
// Priority: the .design default (what the page builder would set), then a value generated from the type and name.
const fs = require('fs');

// Attributes left alone: switches and states that would change what is shown (error banners, spinners, ...).
const SKIP_NAME = /error|warn|exception|fail|invalid|^(is|has|show|hide|disable|enable|can)[A-Z_]|loading|spinner|hidden|visible|disabled|readonly|required|checked|selected|expanded|collapsed|open$|^open|mode$|^debug/;

function genericItem(i) {
  return {
    Id: 'a00' + String(i + 1).padStart(12, '0') + 'AAA',
    Name: 'Sample item ' + (i + 1),
    Label: 'Sample item ' + (i + 1),
    label: 'Sample item ' + (i + 1),
    value: 'item' + (i + 1),
    Title: 'Sample title ' + (i + 1),
    Description: 'Sample text for preview. Replace it with your own data.',
    Status: ['Active', 'Pending', 'Closed'][i % 3],
    Url: 'https://example.com/item/' + (i + 1),
  };
}

function sampleFor(mock, type, name) {
  const t = String(type || 'String').trim();
  const lt = t.toLowerCase();
  if (/^aura\./.test(lt) || lt === 'boolean' || lt === 'blob') return undefined;
  if (SKIP_NAME.test(name) || SKIP_NAME.test(name.toLowerCase())) return undefined;
  // Apex types are written as c.MyClass or ns.MyClass in Aura
  const clean = /^[a-z]\w*\.[A-Za-z_]/.test(t) ? t.slice(t.indexOf('.') + 1) : t;
  const lc = clean.toLowerCase();
  if (lc === 'object' || lc === 'map') return genericItem(0);
  if (lc === 'list' || lc === 'object[]' || lc === 'map[]' || lc === 'list<object>') return [0, 1, 2].map(genericItem);
  let v;
  try { v = mock.value(clean, name); } catch { v = null; }
  if (v === null || v === undefined) return undefined;
  if (Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Object.keys(x).length)) return [0, 1, 2].map(genericItem);
  if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) return genericItem(0);
  return v;
}

// Aura: one entry per attribute declared without a usable default.
function auraSamples(mock, def) {
  const out = {};
  if (!def || !def.root) return out;
  const design = def.design || {};
  for (const c of def.root.children || []) {
    if (c.t !== 'el' || c.tag.toLowerCase() !== 'aura:attribute') continue;
    const a = {};
    for (const k in c.attrs) a[k.toLowerCase()] = c.attrs[k];
    const name = a.name;
    if (!name || name.toLowerCase() === 'body') continue;
    const hasMarkup = (c.children || []).some((k) => k.t === 'el' || (k.t === 'text' && k.v.trim()));
    if (hasMarkup) continue;
    if (a.default !== undefined && !/^\s*(|null|undefined)\s*$/.test(a.default)) continue;
    if (design[name] !== undefined) { out[name] = { value: design[name], from: 'design' }; continue; }
    const v = sampleFor(mock, a.type, name);
    if (v !== undefined) out[name] = { value: v, from: 'sample' };
  }
  return out;
}

// LWC: public (@api) properties declared without a value. Types are unknown, so only text-like names are filled.
function lwcSamples(mock, project, name) {
  const b = project.resolveLwc(name);
  const out = {};
  if (!b) return out;
  const js = b.files.find((f) => /\.(js|ts)$/.test(f) && f.toLowerCase().endsWith(b.name.toLowerCase() + f.slice(f.lastIndexOf('.'))));
  const meta = b.files.find((f) => f.endsWith('.js-meta.xml'));
  const design = {};
  if (meta) {
    try {
      const s = fs.readFileSync(meta, 'utf8');
      for (const m of s.matchAll(/<property\b([^>]*)\/?>/g)) {
        const n = (/\bname\s*=\s*"([^"]*)"/.exec(m[1]) || [])[1];
        const d = (/\bdefault\s*=\s*"([^"]*)"/.exec(m[1]) || [])[1];
        if (n && d !== undefined && d !== '') design[n] = d;
      }
    } catch { /* unreadable */ }
  }
  if (!js) return out;
  let src;
  try { src = fs.readFileSync(js, 'utf8'); } catch { return out; }
  const re = /@api\s+(?!get\b|set\b)(\w+)\s*(?:;|=\s*(?:undefined|null|''|""|``)\s*;|\n)/g;
  let m;
  while ((m = re.exec(src))) {
    const p = m[1];
    if (design[p] !== undefined) { out[p] = { value: design[p], from: 'design' }; continue; }
    if (/^(recordId|objectApiName|flexipageRegionWidth)$/.test(p)) continue;
    if (/items|list|records|options|data|rows|columns|values|config|settings/i.test(p)) continue;
    const v = sampleFor(mock, 'String', p);
    if (v !== undefined) out[p] = { value: v, from: 'sample' };
  }
  for (const k of Object.keys(design)) if (!out[k]) out[k] = { value: design[k], from: 'design' };
  return out;
}

// LWC: names of public (@api) properties, including @api getters; @api methods are left out.
function lwcPublicProps(project, name) {
  const b = project.resolveLwc(name);
  if (!b) return [];
  const js = b.files.find((f) => /\.(js|ts)$/.test(f) && f.toLowerCase().endsWith(b.name.toLowerCase() + f.slice(f.lastIndexOf('.'))));
  if (!js) return [];
  let src;
  try { src = fs.readFileSync(js, 'utf8'); } catch { return []; }
  src = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const out = [];
  const re = /@api\s+(?:(?:static|async)\s+)?(get\s+|set\s+)?(\w+)\s*(\()?/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[3] && !m[1]) continue; // method
    if (!out.includes(m[2])) out.push(m[2]);
  }
  return out;
}

module.exports = { auraSamples, lwcSamples, lwcPublicProps, sampleFor };

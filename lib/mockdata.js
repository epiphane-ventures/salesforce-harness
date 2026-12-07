'use strict';
// Sample data for server calls. Shapes come from Apex return types, wrapper classes and object fields.
// Nothing here talks to Salesforce.
const fs = require('fs');
const path = require('path');

const STANDARD_FIELDS = {
  _common: [['Id', 'Id'], ['Name', 'Text'], ['CreatedDate', 'DateTime'], ['LastModifiedDate', 'DateTime'], ['OwnerId', 'Lookup']],
  account: [['Phone', 'Phone'], ['Website', 'Url'], ['Industry', 'Picklist'], ['Type', 'Picklist'], ['BillingStreet', 'Text'], ['BillingCity', 'Text'], ['BillingState', 'Text'], ['BillingPostalCode', 'Text'], ['BillingCountry', 'Text'], ['ShippingCity', 'Text'], ['AccountNumber', 'Text'], ['Description', 'LongTextArea']],
  contact: [['FirstName', 'Text'], ['LastName', 'Text'], ['Email', 'Email'], ['Phone', 'Phone'], ['MobilePhone', 'Phone'], ['Title', 'Text'], ['AccountId', 'Lookup'], ['MailingCity', 'Text'], ['MailingCountry', 'Text']],
  case: [['CaseNumber', 'AutoNumber'], ['Subject', 'Text'], ['Status', 'Picklist'], ['Priority', 'Picklist'], ['Origin', 'Picklist'], ['Description', 'LongTextArea'], ['AccountId', 'Lookup'], ['ContactId', 'Lookup']],
  order: [['OrderNumber', 'AutoNumber'], ['Status', 'Picklist'], ['EffectiveDate', 'Date'], ['TotalAmount', 'Currency'], ['AccountId', 'Lookup'], ['PoNumber', 'Text']],
  orderitem: [['Quantity', 'Number'], ['UnitPrice', 'Currency'], ['TotalPrice', 'Currency'], ['Product2Id', 'Lookup'], ['OrderId', 'Lookup']],
  product2: [['ProductCode', 'Text'], ['Description', 'LongTextArea'], ['Family', 'Picklist'], ['IsActive', 'Checkbox']],
  user: [['FirstName', 'Text'], ['LastName', 'Text'], ['Email', 'Email'], ['Username', 'Email'], ['Phone', 'Phone'], ['IsActive', 'Checkbox'], ['ContactId', 'Lookup'], ['AccountId', 'Lookup'], ['LanguageLocaleKey', 'Text'], ['SmallPhotoUrl', 'Url']],
  task: [['Subject', 'Text'], ['Status', 'Picklist'], ['ActivityDate', 'Date'], ['Priority', 'Picklist'], ['WhoId', 'Lookup'], ['WhatId', 'Lookup']],
  asset: [['SerialNumber', 'Text'], ['Status', 'Picklist'], ['InstallDate', 'Date'], ['Quantity', 'Number'], ['Product2Id', 'Lookup']],
  workorder: [['WorkOrderNumber', 'AutoNumber'], ['Subject', 'Text'], ['Status', 'Picklist'], ['Priority', 'Picklist'], ['StartDate', 'DateTime']],
  opportunity: [['StageName', 'Picklist'], ['Amount', 'Currency'], ['CloseDate', 'Date'], ['Probability', 'Percent']],
  contentdocument: [['Title', 'Text'], ['FileExtension', 'Text'], ['ContentSize', 'Number']],
};
const PRIMS = new Set(['string', 'id', 'boolean', 'integer', 'long', 'decimal', 'double', 'date', 'datetime', 'time', 'blob', 'object', 'void', 'sobject']);

class MockData {
  constructor(project, dataDir) {
    this.p = project;
    this.dir = path.join(dataDir, 'mocks');
    this._classCache = new Map();
    this._objCache = new Map();
  }

  // ---------- Apex parsing ----------
  apexClass(name) {
    const key = String(name).toLowerCase();
    if (this._classCache.has(key)) return this._classCache.get(key);
    const file = this.p.classes.get(key);
    let info = null;
    if (file) {
      try { info = parseApex(fs.readFileSync(file, 'utf8')); } catch { info = null; }
    }
    this._classCache.set(key, info);
    return info;
  }

  findMethod(cls, method) {
    let c = this.apexClass(cls);
    const seen = new Set();
    while (c && !seen.has(c)) {
      seen.add(c);
      const m = c.methods.find((x) => x.name.toLowerCase() === String(method).toLowerCase());
      if (m) return { cls: c, method: m };
      c = c.extends ? this.apexClass(c.extends) : null;
    }
    return null;
  }

  // ---------- objects ----------
  object(name) {
    const key = String(name).toLowerCase();
    if (this._objCache.has(key)) return this._objCache.get(key);
    const fields = new Map();
    for (const [n, t] of STANDARD_FIELDS._common) fields.set(n.toLowerCase(), { name: n, type: t, label: splitWords(n) });
    for (const [n, t] of STANDARD_FIELDS[key] || []) fields.set(n.toLowerCase(), { name: n, type: t, label: splitWords(n) });
    let label = splitWords(name.replace(/__c$|__x$|__mdt$|__kav$/i, '').replace(/_/g, ' '));
    const dir = this.p.objects.get(key);
    if (dir) {
      try {
        const meta = path.join(dir, path.basename(dir) + '.object-meta.xml');
        if (fs.existsSync(meta)) { const s = fs.readFileSync(meta, 'utf8'); label = (/<label>([^<]*)<\/label>/.exec(s) || [])[1] || label; }
        const fdir = path.join(dir, 'fields');
        if (fs.existsSync(fdir)) {
          for (const f of fs.readdirSync(fdir)) {
            if (!f.endsWith('.field-meta.xml')) continue;
            const s = fs.readFileSync(path.join(fdir, f), 'utf8');
            const fn = (/<fullName>([^<]*)<\/fullName>/.exec(s) || [])[1] || f.slice(0, -15);
            const fl = {
              name: fn,
              type: (/<type>([^<]*)<\/type>/.exec(s) || [])[1] || 'Text',
              label: (/<label>([^<]*)<\/label>/.exec(s) || [])[1] || splitWords(fn),
              referenceTo: (/<referenceTo>([^<]*)<\/referenceTo>/.exec(s) || [])[1] || '',
              required: /<required>true<\/required>/.test(s),
              values: [...s.matchAll(/<value>\s*<fullName>([^<]*)<\/fullName>[\s\S]*?(?:<label>([^<]*)<\/label>)?[\s\S]*?<\/value>/g)].map((m) => ({ value: m[1], label: m[2] || m[1] })),
            };
            fields.set(fn.toLowerCase(), fl);
          }
        }
      } catch { /* ignore */ }
    }
    const o = { name, label, fields: [...fields.values()], exists: !!dir };
    this._objCache.set(key, o);
    return o;
  }

  record(objName, i = 0, opts = {}) {
    const o = this.object(objName);
    const rec = { attributes: { type: o.name } };
    const limit = opts.allFields ? 1000 : 40;
    let n = 0;
    for (const f of o.fields) {
      if (n++ >= limit) break;
      rec[f.name] = sampleForField(f, i, o);
    }
    return rec;
  }

  // ---------- values ----------
  value(type, name, depth = 0, i = 0) {
    type = String(type || '').trim();
    const t = type.toLowerCase();
    if (!t || t === 'void') return null;
    let m;
    if ((m = /^(list|set)\s*<(.+)>$/i.exec(type)) || (m = /^(.+)\[\]$/.exec(type))) {
      const inner = m[2] !== undefined ? m[2] : m[1];
      if (depth > 3) return [];
      return [0, 1, 2].map((k) => this.value(inner, name, depth + 1, k));
    }
    if ((m = /^map\s*<(.+)>$/i.exec(type))) {
      const [kt, vt] = splitGeneric(m[1]);
      if (depth > 3) return {};
      const out = {};
      for (let k = 0; k < 3; k++) {
        const key = /^id$/i.test(kt) ? fakeId('a00', k) : /^(integer|long)$/i.test(kt) ? String(k + 1) : 'key' + (k + 1);
        out[key] = this.value(vt, name, depth + 1, k);
      }
      return out;
    }
    if (PRIMS.has(t)) return samplePrim(t, name, i);
    if (t === 'map' || t === 'list') return t === 'map' ? {} : [];
    if (t.endsWith('__c') || t.endsWith('__x') || t.endsWith('__mdt') || t.endsWith('__kav') || STANDARD_FIELDS[t] || this.p.objects.has(t)) return this.record(type, i);
    // Apex class / inner class (Outer.Inner or Inner)
    const shape = this.classShape(type);
    if (shape) {
      if (depth > 4) return {};
      const out = {};
      for (const f of shape) out[f.name] = this.value(f.type, f.name, depth + 1, i);
      return out;
    }
    return null;
  }

  classShape(type) {
    const parts = type.split('.');
    if (parts.length === 2) {
      const c = this.apexClass(parts[0]);
      const inner = c && c.inner[parts[1].toLowerCase()];
      if (inner) return inner.fields;
    }
    const c = this.apexClass(parts[parts.length - 1]);
    if (c && c.fields.length) return c.fields;
    // inner class referenced without outer name: search the calling classes we have parsed
    for (const v of this._classCache.values()) if (v && v.inner[type.toLowerCase()]) return v.inner[type.toLowerCase()].fields;
    return null;
  }

  // ---------- server call ----------
  mockFile(cls, method) { return path.join(this.dir, `${cls}.${method}.json`); }

  call(cls, method, params) {
    const file = this.mockFile(cls, method);
    if (fs.existsSync(file)) {
      try {
        const j = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (j && typeof j === 'object' && !Array.isArray(j) && j.__state) return { state: j.__state, returnValue: j.returnValue === undefined ? null : j.returnValue, error: j.__error || null, source: 'saved' };
        return { state: 'SUCCESS', returnValue: j, source: 'saved' };
      } catch (e) {
        return { state: 'ERROR', error: [{ message: 'Saved sample data is not valid JSON: ' + e.message }], source: 'saved' };
      }
    }
    const found = this.findMethod(cls, method);
    if (!found) return { state: 'SUCCESS', returnValue: null, source: 'unknown', note: `Apex method ${cls}.${method} not found in project` };
    return { state: 'SUCCESS', returnValue: this.value(found.method.returnType, found.method.name), source: 'generated', returnType: found.method.returnType };
  }

  saveMock(cls, method, json) {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.mockFile(cls, method), json);
  }
  deleteMock(cls, method) {
    try { fs.unlinkSync(this.mockFile(cls, method)); } catch {}
  }
}

// ---------- Apex source parsing ----------
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}
function parseApex(src) {
  const s = stripComments(src);
  const cm = /\bclass\s+(\w+)(?:\s+extends\s+([\w.]+))?[^{]*\{/i.exec(s);
  if (!cm) return { name: '', methods: [], fields: [], inner: {}, extends: '' };
  const bodyStart = cm.index + cm[0].length;
  const bodyEnd = matchCurly(s, bodyStart - 1);
  const body = s.slice(bodyStart, bodyEnd);
  // Inner classes
  const inner = {};
  let outer = body;
  const ire = /\bclass\s+(\w+)[^{;]*\{/gi;
  let m;
  const cuts = [];
  while ((m = ire.exec(body))) {
    const st = m.index + m[0].length - 1;
    const en = matchCurly(body, st);
    inner[m[1].toLowerCase()] = { name: m[1], fields: parseFields(body.slice(st + 1, en)) };
    cuts.push([m.index, en + 1]);
    ire.lastIndex = en + 1;
  }
  for (const [a, b] of cuts.reverse()) outer = outer.slice(0, a) + ' '.repeat(b - a) + outer.slice(b);
  return {
    name: cm[1],
    extends: cm[2] || '',
    methods: parseMethods(outer),
    fields: parseFields(outer),
    inner,
  };
}
function matchCurly(s, i) {
  let d = 0, q = false;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (q) { if (c === '\\') k++; else if (c === "'") q = false; continue; }
    if (c === "'") q = true;
    else if (c === '{') d++;
    else if (c === '}') { if (--d === 0) return k; }
  }
  return s.length;
}
function parseMethods(s) {
  const out = [];
  const re = /@AuraEnabled\b(\s*\([^)]*\))?([\s\S]*?)\(/gi;
  let m;
  while ((m = re.exec(s))) {
    const sig = m[2].replace(/@\w+(\([^)]*\))?/g, ' ').trim();
    if (/[{};=]/.test(sig)) continue; // it was a property
    const words = sig.split(/\s+/);
    const name = words.pop();
    const mods = new Set(['public', 'private', 'global', 'protected', 'static', 'virtual', 'override', 'abstract', 'with', 'without', 'sharing', 'inherited', 'final', 'webservice', 'testmethod']);
    const typeWords = words.filter((w) => !mods.has(w.toLowerCase()));
    const returnType = typeWords.join(' ').replace(/\s*([<>,])\s*/g, '$1').replace(/,/g, ', ');
    const pEnd = s.indexOf(')', m.index + m[0].length);
    const params = s.slice(m.index + m[0].length, pEnd).split(',').map((p) => p.trim().split(/\s+/)).filter((a) => a.length >= 2).map((a) => ({ type: a.slice(0, -1).join(' '), name: a[a.length - 1] }));
    out.push({ name, returnType, params, cacheable: /cacheable\s*=\s*true/i.test(m[1] || '') });
  }
  return out;
}
function parseFields(s) {
  const out = [];
  const seen = new Set();
  // Strip method bodies so local variables are not picked up.
  let flat = '';
  let depth = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '{') { depth++; if (depth === 1) flat += '{'; continue; }
    if (c === '}') { depth--; if (depth === 0) flat += '}'; continue; }
    if (depth === 0) flat += c;
    else if (depth === 1 && /\bget\b|\bset\b/.test(s.slice(k, k + 4))) flat += s[k];
  }
  const re = /(?<=^|[;{}])\s*((?:@\w+(?:\([^)]*\))?\s*)*)((?:(?:public|private|global|protected|static|final|transient)\s+)*)([\w.]+(?:\s*<[\w\s.,<>]+>)?(?:\[\])?)\s+(\w+)\s*(?:\{[^}]*\}|=[^;]*;|;)/g;
  let m;
  while ((m = re.exec(flat))) {
    const type = m[3].replace(/\s+/g, '');
    const name = m[4];
    if (/^(return|new|class|void|if|for|while|throw)$/i.test(type) || /^(class)$/i.test(name)) continue;
    if (/\bstatic\b/i.test(m[2]) && !/@AuraEnabled/i.test(m[1])) continue;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, type });
  }
  return out;
}
function splitGeneric(s) {
  let d = 0;
  for (let k = 0; k < s.length; k++) {
    if (s[k] === '<') d++; else if (s[k] === '>') d--;
    else if (s[k] === ',' && d === 0) return [s.slice(0, k).trim(), s.slice(k + 1).trim()];
  }
  return [s, 'String'];
}

// ---------- sample values ----------
const FIRST = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan'];
const LAST = ['Rivera', 'Chen', 'Patel', 'Novak', 'Okafor'];
const CITIES = ['Springfield', 'Riverton', 'Lakeside', 'Fairview', 'Hillcrest'];
function fakeId(prefix, i) { return prefix + String(i + 1).padStart(12, '0') + 'AAA'; }
function splitWords(s) { return String(s).replace(/__c$/i, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim(); }
function isoDate(i) { const d = new Date(Date.UTC(2026, 0, 15 + i * 7)); return d.toISOString().slice(0, 10); }
function samplePrim(t, name, i) {
  const n = String(name || '').toLowerCase();
  switch (t) {
    case 'boolean': return true;
    case 'integer': case 'long': return /count|total|size|number|qty|quantity/.test(n) ? 3 + i : i + 1;
    case 'decimal': case 'double': return Math.round((120.5 + i * 37.25) * 100) / 100;
    case 'date': return isoDate(i);
    case 'datetime': return isoDate(i) + 'T10:30:00.000Z';
    case 'time': return '10:30:00.000Z';
    case 'id': return fakeId('001', i);
    case 'blob': return '';
    case 'object': case 'sobject': return {};
  }
  return sampleText(n, i);
}
function sampleText(n, i) {
  if (/email/.test(n)) return `${FIRST[i % 5].toLowerCase()}.${LAST[i % 5].toLowerCase()}@example.com`;
  if (/phone|mobile|fax/.test(n)) return `(555) 010-${String(1000 + i * 111).slice(0, 4)}`;
  if (/url|link|href|website|image|logo|photo/.test(n)) return 'https://example.com/' + (n || 'item') + '/' + (i + 1);
  if (/^id$|recordid|\bid$/.test(n) || n.endsWith('id')) return fakeId('a00', i);
  if (/firstname/.test(n)) return FIRST[i % 5];
  if (/lastname|surname/.test(n)) return LAST[i % 5];
  if (/name/.test(n)) return `${FIRST[i % 5]} ${LAST[i % 5]}`;
  if (/city/.test(n)) return CITIES[i % 5];
  if (/country/.test(n)) return 'United States';
  if (/street|address/.test(n)) return `${100 + i * 12} Main Street`;
  if (/zip|postal/.test(n)) return String(10001 + i);
  if (/status/.test(n)) return ['Active', 'Pending', 'Closed'][i % 3];
  if (/date/.test(n)) return isoDate(i);
  if (/json/.test(n)) return '{}';
  if (/description|comment|note|message|body|text/.test(n)) return 'Sample text for preview. Replace it with your own data.';
  if (/number|code|num/.test(n)) return 'N-' + String(10001 + i);
  return n ? `Sample ${splitWords(n)} ${i + 1}` : `Sample ${i + 1}`;
}
function sampleForField(f, i, o) {
  const n = f.name.toLowerCase();
  switch (String(f.type).toLowerCase()) {
    case 'id': return fakeId('a00', i);
    case 'checkbox': return i % 2 === 0;
    case 'number': return i + 3;
    case 'currency': return Math.round((250 + i * 99.5) * 100) / 100;
    case 'percent': return 25 + i * 10;
    case 'date': return isoDate(i);
    case 'datetime': return isoDate(i) + 'T10:30:00.000Z';
    case 'time': return '10:30:00.000Z';
    case 'email': return sampleText('email', i);
    case 'phone': return sampleText('phone', i);
    case 'url': return 'https://example.com/' + (i + 1);
    case 'lookup': case 'masterdetail': case 'externallookup': case 'hierarchy': return fakeId('a01', i);
    case 'picklist': return f.values && f.values.length ? f.values[i % f.values.length].value : ['Option A', 'Option B', 'Option C'][i % 3];
    case 'multiselectpicklist': return f.values && f.values.length ? f.values.slice(0, 2).map((v) => v.value).join(';') : 'Option A;Option B';
    case 'autonumber': return String(1000 + i).padStart(8, '0');
    case 'html': return '<p>Sample <b>rich</b> text</p>';
    case 'location': return null;
    case 'summary': return i + 2;
  }
  if (n === 'name') return o && /account/i.test(o.name) ? ['Northwind Clinic', 'Riverside Health', 'Lakeside Medical'][i % 3] : sampleText('name', i);
  return sampleText(n, i);
}

module.exports = { MockData, parseApex };

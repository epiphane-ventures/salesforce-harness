'use strict';
// Tolerant parser for Aura markup (.cmp/.app/.evt/.intf). Produces a small JSON AST:
//   { t: 'el', tag, attrs: { name: rawString }, children: [...] }   element
//   { t: 'text', v: rawString }                                     text (may contain {!expr})
// Expressions are kept as raw strings; the browser runtime parses them.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', bull: '•', middot: '·', times: '×', euro: '€', pound: '£', deg: '°', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
function decode(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    const v = ENT[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

function parse(src) {
  const root = { t: 'el', tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  let i = 0;
  const n = src.length;
  const top = () => stack[stack.length - 1];
  const pushText = (s) => {
    if (!s) return;
    const kids = top().children;
    const last = kids[kids.length - 1];
    if (last && last.t === 'text') last.v += decode(s);
    else kids.push({ t: 'text', v: decode(s) });
  };

  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { pushText(src.slice(i)); break; }
    // '<' inside an expression in text, e.g. {!v.a < 3}: skip over the expression.
    const exprStart = findExprStart(src, i, lt);
    if (exprStart >= 0) {
      const end = matchBrace(src, exprStart + 1);
      if (end > lt) { pushText(src.slice(i, end + 1)); i = end + 1; continue; }
    }
    pushText(src.slice(i, lt));
    i = lt;
    if (src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i + 4);
      i = e < 0 ? n : e + 3; continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const e = src.indexOf(']]>', i);
      const body = src.slice(i + 9, e < 0 ? n : e);
      top().children.push({ t: 'text', v: body });
      i = e < 0 ? n : e + 3; continue;
    }
    if (src[i + 1] === '!' || src[i + 1] === '?') {
      const e = src.indexOf('>', i);
      i = e < 0 ? n : e + 1; continue;
    }
    if (src[i + 1] === '/') {
      const e = src.indexOf('>', i);
      const name = src.slice(i + 2, e < 0 ? n : e).trim();
      i = e < 0 ? n : e + 1;
      const lname = name.toLowerCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag.toLowerCase() === lname) { stack.length = k; break; }
      }
      continue;
    }
    // Opening tag
    const m = /^<([A-Za-z_][\w:.\-]*)/.exec(src.slice(i, i + 200));
    if (!m) { pushText('<'); i++; continue; }
    const tag = m[1];
    i += m[0].length;
    const attrs = {};
    let selfClose = false;
    while (i < n) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src[i] === '>') { i++; break; }
      if (src[i] === '/' && src[i + 1] === '>') { selfClose = true; i += 2; break; }
      const am = /^[^\s=>\/"']+/.exec(src.slice(i, i + 300));
      if (!am) { i++; continue; }
      const aname = am[0];
      i += aname.length;
      while (i < n && /\s/.test(src[i])) i++;
      if (src[i] === '=') {
        i++;
        while (i < n && /\s/.test(src[i])) i++;
        const q = src[i];
        if (q === '"' || q === "'") {
          const e = src.indexOf(q, i + 1);
          attrs[aname] = decode(src.slice(i + 1, e < 0 ? n : e));
          i = e < 0 ? n : e + 1;
        } else {
          const um = /^[^\s>]+/.exec(src.slice(i, i + 500));
          attrs[aname] = decode(um ? um[0] : '');
          i += um ? um[0].length : 0;
        }
      } else {
        attrs[aname] = 'true';
      }
    }
    const el = { t: 'el', tag, attrs, children: [] };
    top().children.push(el);
    const lt2 = tag.toLowerCase();
    if (RAW.has(lt2) && !selfClose) {
      const close = new RegExp('</' + lt2 + '\\s*>', 'i');
      const rest = src.slice(i);
      const cm = close.exec(rest);
      const body = cm ? rest.slice(0, cm.index) : rest;
      if (body) el.children.push({ t: 'text', v: body, raw: true });
      i += cm ? cm.index + cm[0].length : rest.length;
      continue;
    }
    if (!selfClose && !VOID.has(lt2)) stack.push(el);
  }
  return root;
}

// Returns index of '{' of an unclosed {! / {# expression that starts between from and lt, else -1.
function findExprStart(src, from, lt) {
  let k = src.indexOf('{', from);
  while (k >= 0 && k < lt) {
    if (src[k + 1] === '!' || src[k + 1] === '#') {
      const end = matchBrace(src, k + 1);
      if (end > lt) return k;
      k = src.indexOf('{', end + 1);
    } else k = src.indexOf('{', k + 1);
  }
  return -1;
}
function matchBrace(src, i) {
  let depth = 1, q = null;
  for (let k = i; k < src.length; k++) {
    const c = src[k];
    if (q) { if (c === '\\') k++; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"') q = c;
    else if (c === '{') depth++;
    else if (c === '}') { if (--depth === 0) return k; }
  }
  return -1;
}

// Root element of a bundle file (aura:component, aura:application, aura:event, aura:interface ...)
function rootElement(ast) {
  return ast.children.find((c) => c.t === 'el') || null;
}

function walk(node, fn) {
  if (node.t !== 'el') return;
  fn(node);
  for (const c of node.children) walk(c, fn);
}

module.exports = { parse, rootElement, walk, decode };

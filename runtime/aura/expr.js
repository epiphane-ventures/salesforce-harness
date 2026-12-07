/* Aura expression language: parser + evaluator. Exposes window.AuraExpr. */
(function () {
  'use strict';

  var cache = new Map();

  // ---------- tokenizer ----------
  var WORD_OPS = { eq: '==', ne: '!=', lt: '<', gt: '>', le: '<=', ge: '>=', and: '&&', or: '||', not: '!' };
  function tokenize(s) {
    var t = [], i = 0, n = s.length;
    while (i < n) {
      var c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "'" || c === '"') {
        var j = i + 1, str = '';
        while (j < n && s[j] !== c) {
          if (s[j] === '\\' && j + 1 < n) { var e = s[j + 1]; str += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; continue; }
          str += s[j++];
        }
        t.push({ k: 'str', v: str }); i = j + 1; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        var m = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/.exec(s.slice(i));
        t.push({ k: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        var w = /^[A-Za-z_$][\w$]*/.exec(s.slice(i))[0];
        i += w.length;
        var lw = w.toLowerCase();
        // word operators only when not followed by '(' (function call) and not after '.'
        var prev = t[t.length - 1];
        if (WORD_OPS[lw] && s[i] !== '(' && !(prev && prev.k === 'op' && prev.v === '.') && lw !== 'not') { t.push({ k: 'op', v: WORD_OPS[lw] }); continue; }
        if (lw === 'true' || lw === 'false') { t.push({ k: 'lit', v: lw === 'true' }); continue; }
        if (lw === 'null') { t.push({ k: 'lit', v: null }); continue; }
        if (lw === 'undefined') { t.push({ k: 'lit', v: undefined }); continue; }
        t.push({ k: 'id', v: w }); continue;
      }
      var three = s.substr(i, 3), two = s.substr(i, 2);
      if (three === '===' || three === '!==') { t.push({ k: 'op', v: three.slice(0, 2) }); i += 3; continue; }
      if (['==', '!=', '<=', '>=', '&&', '||'].indexOf(two) >= 0) { t.push({ k: 'op', v: two }); i += 2; continue; }
      if ('+-*/%<>!?:(),.[]'.indexOf(c) >= 0) { t.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('Unexpected character "' + c + '" in expression: ' + s);
    }
    return t;
  }

  // ---------- parser (precedence climbing) ----------
  function parse(src) {
    var toks = tokenize(src), p = 0;
    function peek(v) { var t = toks[p]; return t && t.k === 'op' && t.v === v; }
    function eat(v) { if (peek(v)) { p++; return true; } return false; }
    function expect(v) { if (!eat(v)) throw new Error('Expected "' + v + '" in expression: ' + src); }
    function ternary() {
      var c = binary(0);
      if (eat('?')) { var a = ternary(); expect(':'); var b = ternary(); return { k: '?', c: c, a: a, b: b }; }
      return c;
    }
    var PREC = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
    function binary(min) {
      var left = unary();
      for (;;) {
        var t = toks[p];
        if (!t || t.k !== 'op' || PREC[t.v] === undefined || PREC[t.v] <= min - 1 || PREC[t.v] < min) break;
        var op = t.v; p++;
        var right = binary(PREC[op] + 1);
        left = { k: 'bin', op: op, l: left, r: right };
      }
      return left;
    }
    function unary() {
      if (eat('!')) return { k: 'not', e: unary() };
      if (eat('-')) return { k: 'neg', e: unary() };
      if (eat('+')) return unary();
      var t = toks[p];
      if (t && t.k === 'id' && t.v.toLowerCase() === 'not' && !(toks[p + 1] && toks[p + 1].k === 'op' && toks[p + 1].v === '(')) { p++; return { k: 'not', e: unary() }; }
      return postfix();
    }
    function postfix() {
      var t = toks[p++];
      if (!t) throw new Error('Unexpected end of expression: ' + src);
      if (t.k === 'num' || t.k === 'str' || t.k === 'lit') return { k: 'lit', v: t.v };
      if (t.k === 'op' && t.v === '(') { var e = ternary(); expect(')'); return e; }
      if (t.k === 'op' && t.v === '[') {
        var items = [];
        if (!peek(']')) { do { items.push(ternary()); } while (eat(',')); }
        expect(']');
        return { k: 'arr', items: items };
      }
      if (t.k === 'id') {
        if (peek('(')) {
          p++;
          var args = [];
          if (!peek(')')) { do { args.push(ternary()); } while (eat(',')); }
          expect(')');
          return { k: 'call', fn: t.v.toLowerCase(), args: args };
        }
        var segs = [{ s: t.v }];
        for (;;) {
          if (eat('.')) {
            var nt = toks[p++];
            if (!nt) throw new Error('Bad property access in: ' + src);
            segs.push({ s: nt.k === 'num' ? String(nt.v) : String(nt.v) });
          } else if (peek('[')) {
            p++;
            var ix = ternary(); expect(']');
            segs.push(ix.k === 'lit' ? { s: String(ix.v) } : { e: ix });
          } else break;
        }
        return { k: 'path', segs: segs };
      }
      throw new Error('Unexpected token "' + t.v + '" in expression: ' + src);
    }
    var ast = ternary();
    if (p < toks.length) throw new Error('Unexpected "' + toks[p].v + '" in expression: ' + src);
    return ast;
  }

  // ---------- evaluation ----------
  function isEmpty(v) {
    if (v === undefined || v === null || v === '') return true;
    if (Array.isArray(v)) return v.length === 0;
    if (typeof v === 'object' && Object.prototype.toString.call(v) === '[object Object]') return Object.keys(v).length === 0;
    return false;
  }
  function truthy(v) {
    return !(v === undefined || v === null || v === false || v === 0 || v === '' || v === 'false' || (typeof v === 'number' && isNaN(v)));
  }
  function plus(a, b) {
    if (typeof a === 'string' || typeof b === 'string') return (a == null ? '' : a) + '' + (b == null ? '' : b);
    if (a == null && b == null) return '';
    if (a == null) return b;
    if (b == null) return a;
    return a + b;
  }
  function eq(a, b) {
    if (a == null && b == null) return true;
    // Aura compares loosely: '1' == 1, but '' != 0 / false
    if ((a === '' && b === false) || (a === false && b === '')) return false;
    // eslint-disable-next-line eqeqeq
    return a == b;
  }
  var FN = {
    'if': function (c, a, b) { return truthy(c) ? a : b; },
    and: function () { for (var i = 0; i < arguments.length; i++) if (!truthy(arguments[i])) return false; return true; },
    or: function () { for (var i = 0; i < arguments.length; i++) if (truthy(arguments[i])) return true; return false; },
    not: function (a) { return !truthy(a); },
    empty: isEmpty, isempty: isEmpty,
    equals: eq, notequals: function (a, b) { return !eq(a, b); },
    lessthan: function (a, b) { return a < b; }, greaterthan: function (a, b) { return a > b; },
    lessthanorequal: function (a, b) { return a <= b; }, greaterthanorequal: function (a, b) { return a >= b; },
    add: plus, sub: function (a, b) { return (a || 0) - (b || 0); }, mult: function (a, b) { return (a || 0) * (b || 0); },
    div: function (a, b) { return (a || 0) / b; }, mod: function (a, b) { return (a || 0) % b; },
    abs: function (a) { return Math.abs(a); }, neg: function (a) { return -a; },
    concat: function () { var s = ''; for (var i = 0; i < arguments.length; i++) s += arguments[i] == null ? '' : arguments[i]; return s; },
    join: function (sep) {
      var parts = [];
      for (var i = 1; i < arguments.length; i++) { var a = arguments[i]; if (Array.isArray(a)) parts = parts.concat(a); else if (a != null && a !== '') parts.push(a); }
      return parts.join(sep == null ? '' : sep);
    },
    format: function (str) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (args.length === 1 && Array.isArray(args[0])) args = args[0];
      return String(str == null ? '' : str).replace(/\{(\d+)\}/g, function (m, i) { var v = args[+i]; return v == null ? '' : v; });
    },
    contains: function (a, b) { return a != null && String(a).indexOf(b) >= 0; },
    length: function (a) { return a == null ? 0 : a.length; },
    tolowercase: function (a) { return a == null ? '' : String(a).toLowerCase(); },
    touppercase: function (a) { return a == null ? '' : String(a).toUpperCase(); },
    trim: function (a) { return a == null ? '' : String(a).trim(); },
  };

  function evaluate(node, scope) {
    switch (node.k) {
      case 'lit': return node.v;
      case 'path': {
        var keys = node.segs.map(function (sg) { return sg.e ? String(evaluate(sg.e, scope)) : sg.s; });
        return scope.get(keys);
      }
      case 'arr': return node.items.map(function (x) { return evaluate(x, scope); });
      case 'not': return !truthy(evaluate(node.e, scope));
      case 'neg': return -evaluate(node.e, scope);
      case '?': return truthy(evaluate(node.c, scope)) ? evaluate(node.a, scope) : evaluate(node.b, scope);
      case 'call': {
        var f = FN[node.fn];
        if (!f) { warn('Unknown function in expression: ' + node.fn); return undefined; }
        if (node.fn === 'if') return truthy(evaluate(node.args[0], scope)) ? (node.args[1] ? evaluate(node.args[1], scope) : undefined) : (node.args[2] ? evaluate(node.args[2], scope) : undefined);
        return f.apply(null, node.args.map(function (a) { return evaluate(a, scope); }));
      }
      case 'bin': {
        var op = node.op;
        if (op === '&&') { var l = evaluate(node.l, scope); return truthy(l) ? evaluate(node.r, scope) : l; }
        if (op === '||') { var l2 = evaluate(node.l, scope); return truthy(l2) ? l2 : evaluate(node.r, scope); }
        var a = evaluate(node.l, scope), b = evaluate(node.r, scope);
        switch (op) {
          case '+': return plus(a, b);
          case '-': return (a || 0) - (b || 0);
          case '*': return (a || 0) * (b || 0);
          case '/': return (a || 0) / b;
          case '%': return (a || 0) % b;
          case '==': return eq(a, b);
          case '!=': return !eq(a, b);
          case '<': return a < b;
          case '>': return a > b;
          case '<=': return a <= b;
          case '>=': return a >= b;
        }
      }
    }
    return undefined;
  }

  function warn(m) { if (window.console) console.warn('[aura expr] ' + m); }

  // compile('v.foo.bar') -> { eval(scope), path: ['v','foo','bar'] | null, src }
  function compile(src) {
    src = String(src).trim();
    var hit = cache.get(src);
    if (hit) return hit;
    var out;
    try {
      var ast = parse(src);
      var path = null;
      if (ast.k === 'path' && ast.segs.every(function (s) { return s.s !== undefined; })) path = ast.segs.map(function (s) { return s.s; });
      out = { src: src, path: path, eval: function (scope) { return evaluate(ast, scope); } };
    } catch (e) {
      warn(e.message);
      out = { src: src, path: null, error: e.message, eval: function () { return undefined; } };
    }
    cache.set(src, out);
    return out;
  }

  // Split a string into literal and expression parts.
  // returns null if no expressions; else [{lit:'..'} | {expr:'..', bound:bool}]
  function splitTemplate(str) {
    if (typeof str !== 'string' || (str.indexOf('{!') < 0 && str.indexOf('{#') < 0)) return null;
    var parts = [], i = 0;
    while (i < str.length) {
      var a = str.indexOf('{!', i), b = str.indexOf('{#', i);
      var s = a < 0 ? b : b < 0 ? a : Math.min(a, b);
      if (s < 0) { parts.push({ lit: str.slice(i) }); break; }
      if (s > i) parts.push({ lit: str.slice(i, s) });
      var depth = 1, q = null, k = s + 2;
      for (; k < str.length; k++) {
        var c = str[k];
        if (q) { if (c === '\\') k++; else if (c === q) q = null; continue; }
        if (c === "'" || c === '"') q = c;
        else if (c === '{') depth++;
        else if (c === '}') { if (--depth === 0) break; }
      }
      parts.push({ expr: str.slice(s + 2, k), bound: str[s + 1] === '!' });
      i = k + 1;
    }
    return parts;
  }

  window.AuraExpr = { compile: compile, splitTemplate: splitTemplate, truthy: truthy, isEmpty: isEmpty, plus: plus };
})();

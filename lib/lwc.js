'use strict';
// Compiles LWC bundles (project + built-in stand-ins) to browser ES modules on demand.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const RUNTIME_LWC = path.join(__dirname, '..', 'runtime', 'lwc');
const RUNTIME_MODULES = path.join(__dirname, '..', 'runtime', 'modules');

let compilerP = null;
function compiler() {
  if (!compilerP) {
    const p = require.resolve('@lwc/compiler');
    compilerP = import(pathToFileURL(p.replace(/index\.cjs$/, 'index.js')).href).catch(() => require('@lwc/compiler'));
  }
  return compilerP;
}

class LwcServer {
  constructor(project, mock) {
    this.p = project;
    this.mock = mock;
    this.cache = new Map();
  }

  // Locate a bundle folder for namespace/name.
  bundleDir(ns, name) {
    if (ns === 'c' || (this.p.projectNamespace && ns === this.p.projectNamespace)) {
      const b = this.p.lwc.get(name.toLowerCase());
      return b ? { dir: b.dir, name: b.name, project: true } : null;
    }
    const d = path.join(RUNTIME_LWC, ns, name);
    if (fs.existsSync(d)) return { dir: d, name, project: false };
    return null;
  }

  // url: /lwc/m/<ns>/<name>  or /lwc/m/<ns>/<name>/<file>
  async serve(rest) {
    const parts = rest.split('/').filter(Boolean).map(decodeURIComponent);
    const ns = parts[0], name = parts[1];
    let file = parts.slice(2).join('/');
    if (!ns || !name) return { status: 404, body: '' };
    // Plain (non-component) modules shipped with the harness: runtime/modules/<ns>/<name>.js
    if (!file) {
      const plain = path.join(RUNTIME_MODULES, ns, name + '.js');
      if (fs.existsSync(plain)) return js(fs.readFileSync(plain, 'utf8'));
    }
    const b = this.bundleDir(ns, name);
    if (!b) {
      if (file) return js('export default undefined;');
      return js(stubComponent(ns, name));
    }
    const bundleName = b.name;
    if (!file) {
      // main module: js if present, else css-only module
      const mainJs = path.join(b.dir, bundleName + '.js');
      const mainTs = path.join(b.dir, bundleName + '.ts');
      if (fs.existsSync(mainJs)) file = bundleName + '.js';
      else if (fs.existsSync(mainTs)) file = bundleName + '.ts';
      else if (fs.existsSync(path.join(b.dir, bundleName + '.css'))) file = bundleName + '.css';
      else if (fs.existsSync(path.join(b.dir, bundleName + '.html'))) return js(htmlOnlyComponent(ns, bundleName));
      else return js('export default undefined;');
    }
    file = file.replace(/\?.*$/, '');
    let abs = path.join(b.dir, file);
    if (!path.resolve(abs).startsWith(path.resolve(b.dir))) return { status: 403, body: '' };
    if (!fs.existsSync(abs)) {
      if (fs.existsSync(abs + '.js')) { abs += '.js'; file += '.js'; }
      else if (/\.(css|html)$/.test(file)) return js('export default undefined;');
      else return { status: 404, body: '// not found: ' + file };
    }
    const st = fs.statSync(abs);
    const key = abs + '|' + st.mtimeMs;
    if (this.cache.has(key)) return js(this.cache.get(key));
    const { transformSync } = await compiler();
    const src = fs.readFileSync(abs, 'utf8');
    let code;
    try {
      const r = transformSync(src, path.basename(file), {
        namespace: ns,
        name: bundleName,
        experimentalDynamicComponent: { strictSpecifier: false },
        enableDynamicComponents: true,
        enableLwcSpread: true,
        disableSyntheticShadowSupport: false,
      });
      code = r.code;
    } catch (e) {
      const msg = `LWC compile error in ${ns}/${bundleName}/${file}: ${e.message}`;
      code = /\.html$/.test(file) || /\.css$/.test(file)
        ? `console.error(${JSON.stringify(msg)}); export default undefined;`
        : `throw new Error(${JSON.stringify(msg)});`;
    }
    // Imports the harness cannot provide become harmless stand-ins instead of breaking the module.
    code = this.replaceMissingImports(code);
    // Rewrite relative imports to absolute URLs inside this bundle.
    const base = `/lwc/m/${ns}/${bundleName}/`;
    const dirOfFile = path.posix.dirname(file) === '.' ? '' : path.posix.dirname(file) + '/';
    code = code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.\.?\/[^"']+)\2/g, (m, kw, q, spec) => {
      const resolved = path.posix.normalize(dirOfFile + spec);
      return kw + q + base + resolved + q;
    });
    this.cache.set(key, code);
    return js(code);
  }

  moduleExists(spec) {
    const m = /^([\w-]+)\/([\w-]+)$/.exec(spec);
    if (!m) return true;
    const [, ns, name] = m;
    if (ns === 'c' || (this.p.projectNamespace && ns === this.p.projectNamespace)) return this.p.lwc.has(name.toLowerCase());
    if (fs.existsSync(path.join(RUNTIME_MODULES, ns, name + '.js'))) return true;
    return fs.existsSync(path.join(RUNTIME_LWC, ns, name));
  }

  replaceMissingImports(code) {
    return code.replace(/^\s*import\s+([^'";]*?)\s+from\s+(['"])([^'"]+)\2\s*;?/gm, (all, clause, q, spec) => {
      if (spec.startsWith('/') || spec.startsWith('.') || spec === 'lwc' || spec.startsWith('@salesforce/')) return all;
      if (this.moduleExists(spec)) return all;
      // A missing component used only as a template tag is handled by the stub component.
      if (/^[\w$]+$/.test(clause.trim()) && /^_/.test(clause.trim())) return all;
      const decls = [];
      const s = JSON.stringify(spec);
      let rest = clause.trim();
      const ns = /^\*\s+as\s+([\w$]+)$/.exec(rest);
      if (ns) return `const ${ns[1]} = window.__harnessMissing(${s}, '*');`;
      const named = /\{([^}]*)\}/.exec(rest);
      if (named) {
        for (const part of named[1].split(',').map((x) => x.trim()).filter(Boolean)) {
          const [orig, alias] = part.split(/\s+as\s+/);
          decls.push(`const ${alias || orig} = window.__harnessMissing(${s}, ${JSON.stringify(orig)});`);
        }
        rest = rest.replace(named[0], '').replace(/,\s*$/, '').replace(/^\s*,/, '').trim();
      }
      if (rest) decls.unshift(`const ${rest.replace(/,$/, '').trim()} = window.__harnessMissing(${s}, 'default');`);
      return decls.join('\n');
    });
  }

  // @salesforce/* scoped modules: /lwc/sf/<kind>/<rest>
  salesforce(rest) {
    const [kind, ...r] = rest.split('/');
    const arg = decodeURIComponent(r.join('/'));
    const ret = (v) => js('export default ' + JSON.stringify(v) + ';');
    switch (kind) {
      case 'label': {
        const name = arg.replace(/^[^.]+\./, '');
        const labels = this.p.labels();
        return ret(labels[name] !== undefined ? labels[name] : `[${arg}]`);
      }
      case 'apex':
      case 'apexContinuation': {
        if (!arg) return js(`export { refreshApex, getSObjectValue } from '/runtime/modules/sf-apex.js';`);
        const [cls, method] = arg.split('.');
        return js(`import { makeApex } from '/runtime/modules/sf-apex.js';\nexport default makeApex(${JSON.stringify(cls)}, ${JSON.stringify(method || '')});`);
      }
      case 'resourceUrl': return ret('/resource/' + arg);
      case 'contentAssetUrl': return ret('/resource/asset/' + arg);
      case 'schema': {
        const [obj, ...f] = arg.split('.');
        return ret(f.length ? { objectApiName: obj, fieldApiName: f.join('.') } : { objectApiName: obj });
      }
      case 'user': {
        const m = { Id: '005000000000001AAA', isGuest: false };
        return ret(m[arg] !== undefined ? m[arg] : null);
      }
      case 'userPermission': case 'customPermission': return ret(true);
      case 'community': return ret(arg === 'basePath' ? '/s' : '0DB000000000001AAA');
      case 'site': return ret(arg === 'Id' ? '0DM000000000001AAA' : '');
      case 'client': return ret(arg === 'formFactor' ? 'Large' : '');
      case 'i18n': {
        const m = { lang: 'en-US', locale: 'en-US', currency: 'USD', timeZone: 'America/New_York', dir: 'ltr', firstDayOfWeek: 1, 'common/calendarData': {}, 'number.currencySymbol': '$', 'number.decimalSeparator': '.', 'number.groupingSeparator': ',' };
        return ret(m[arg] !== undefined ? m[arg] : '');
      }
      case 'messageChannel': return ret({ channel: arg });
      case 'label-missing': return ret('');
      default: return js('export default undefined;');
    }
  }
}

function js(body) { return { status: 200, type: 'application/javascript; charset=utf-8', body }; }

function stubComponent(ns, name) {
  const tag = `${ns}-${name.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
  return `import Base from '/lwc/m/harness/stub';
export default class extends Base {
  connectedCallback() { super.connectedCallback && super.connectedCallback(); try { window.__harness && window.__harness.unknown(${JSON.stringify(tag)}, 'lwc'); } catch (e) {} }
}`;
}
function htmlOnlyComponent(ns, name) {
  return `import { LightningElement } from 'lwc';\nimport tmpl from '/lwc/m/${ns}/${name}/${name}.html';\nexport default class C extends LightningElement { render() { return tmpl; } }`;
}

module.exports = { LwcServer };

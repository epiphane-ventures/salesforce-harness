// Loads the LWC engine (with synthetic shadow, as on Salesforce) and exposes helpers to the Aura stand-in.
import '/lwc/synthetic-shadow.js';
import { createElement } from 'lwc';

const H = window.Harness || (window.Harness = {});

function kebab(s) {
  return String(s).replace(/([A-Z])/g, '-$1').toLowerCase().replace(/^-/, '');
}

const ctorCache = new Map();
function loadCtor(ns, name) {
  const key = ns + '/' + name;
  if (!ctorCache.has(key)) {
    ctorCache.set(key, import('/lwc/m/' + ns + '/' + name).then((m) => m.default));
  }
  return ctorCache.get(key);
}

// Create and return an element for an LWC component (not yet attached).
async function create(ns, name) {
  const Ctor = await loadCtor(ns, name);
  if (!Ctor) throw new Error('LWC component ' + ns + '/' + name + ' has no default export');
  return createElement(ns + '-' + kebab(name), { is: Ctor });
}

H.lwc = { createElement, loadCtor, create, kebab };
if (H._lwcReadyResolve) H._lwcReadyResolve(H.lwc);
window.dispatchEvent(new Event('harness-lwc-ready'));

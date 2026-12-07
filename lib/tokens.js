'use strict';
// Design tokens and branding.
//  - Standard Salesforce token values come from the SLDS package (ui.aura-tokens.json).
//  - Branding sets (BrandingSet metadata or site branding JSON) override standard tokens through a mapping.
//  - The project's own .tokens bundles are applied last; token values may reference other tokens with {!name}.
// The result is one flat map: token name -> CSS value. It feeds t()/token() in Aura CSS and --lwc-* CSS variables.
const fs = require('fs');
const path = require('path');
const markup = require('./markup');

const SLDS_TOKENS = path.join(__dirname, '..', 'node_modules', '@salesforce-ux', 'design-system', 'ui.aura-tokens.json');

// Branding properties of Aura site templates and the standard tokens each one drives.
// This is a best guess and can be changed per project in the Branding panel.
const BRANDING_MAP = {
  ActionColor: ['brandPrimary', 'colorBrand', 'brandAccessible', 'colorBackgroundButtonBrand', 'colorBorderButtonBrand', 'colorTextBrand'],
  LinkColor: ['colorTextLink', 'brandTextLink'],
  TextColor: ['colorTextDefault'],
  DetailTextColor: ['colorTextWeak', 'colorTextLabel', 'colorTextPlaceholder'],
  OverlayTextColor: ['colorTextInverse'],
  BorderColor: ['colorBorder'],
  BackgroundColor: ['colorBackground'],
  CardBackgroundColor: ['colorBackgroundAlt'],
  ErrorFontColor: ['colorTextError'],
  PrimaryFont: ['fontFamily'],
  HeaderFonts: ['fontFamilyHeading'],
};

let sldsCache = null;
function standardTokens() {
  if (sldsCache) return sldsCache;
  sldsCache = {};
  try {
    const j = JSON.parse(fs.readFileSync(SLDS_TOKENS, 'utf8'));
    for (const k of Object.keys(j)) if (j[k] && j[k].value !== undefined) sldsCache[k] = String(j[k].value);
  } catch { /* SLDS package missing: no standard values */ }
  return sldsCache;
}

// ---------- the project's .tokens bundles ----------
function parseTokensFile(file) {
  const root = markup.rootElement(markup.parse(fs.readFileSync(file, 'utf8')));
  const out = { extends: '', imports: [], tokens: {} };
  if (!root) return out;
  const ra = lower(root.attrs);
  out.extends = (ra.extends || '').trim();
  for (const c of root.children) {
    if (c.t !== 'el') continue;
    const tag = c.tag.toLowerCase();
    const a = lower(c.attrs);
    if (tag === 'aura:token' && a.name) out.tokens[a.name] = a.value !== undefined ? a.value : '';
    else if ((tag === 'aura:importtokens' || tag === 'aura:import') && a.name) out.imports.push(a.name.trim());
  }
  return out;
}

function tokenBundles(project) {
  const out = [];
  for (const b of project.aura.values()) if (b.files.tokens) out.push(b);
  // namespace defaults win over other bundles
  out.sort((a, b) => (a.name.toLowerCase() === 'defaulttokens') - (b.name.toLowerCase() === 'defaulttokens') || a.name.localeCompare(b.name));
  return out;
}

function bundleTokens(project, name, seen = new Set()) {
  const key = name.toLowerCase().replace(/^[a-z]\w*:/i, '');
  if (seen.has(key)) return {};
  seen.add(key);
  const b = project.aura.get(key);
  if (!b || !b.files.tokens) return {};
  let t;
  try { t = parseTokensFile(b.files.tokens); } catch { return {}; }
  const out = {};
  const local = (d) => { const i = d.indexOf(':'); return i < 0 || project.isLocalNs(d.slice(0, i)); };
  if (t.extends && local(t.extends)) Object.assign(out, bundleTokens(project, t.extends, seen));
  for (const imp of t.imports) if (local(imp)) Object.assign(out, bundleTokens(project, imp, seen));
  Object.assign(out, t.tokens);
  return out;
}

// ---------- branding sets ----------
function parseBrandingFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const base = path.basename(file).replace(/\.brandingSet-meta\.xml$|\.json$/i, '');
  const values = {};
  let label = base;
  if (/\.json$/i.test(file)) {
    let j;
    try { j = JSON.parse(text); } catch { return null; }
    label = j.label || j.masterLabel || j.developerName || base;
    const src = j.values && typeof j.values === 'object' ? j.values : j;
    for (const k of Object.keys(src)) {
      const v = src[k];
      if (typeof v === 'string' && !/^(type|label|masterLabel|developerName|apiName|id|appContainer)$/i.test(k)) values[k] = v;
    }
  } else {
    label = (/<masterLabel>([^<]*)<\/masterLabel>/.exec(text) || [])[1] || base;
    const blocks = text.match(/<(\w+)>\s*<propertyName>[\s\S]*?<\/\1>/g) || [];
    for (const blk of blocks) {
      const n = (/<propertyName>([^<]*)<\/propertyName>/.exec(blk) || [])[1];
      const v = (/<propertyValue>([\s\S]*?)<\/propertyValue>/.exec(blk) || /<value>([\s\S]*?)<\/value>/.exec(blk) || [])[1];
      if (n) values[n.trim()] = markup.decode((v || '').trim());
    }
  }
  return { id: base, label: markup.decode(label), file, values };
}

function brandingSets(project) {
  const out = [];
  for (const f of project.brandingFiles || []) {
    try { const s = parseBrandingFile(f); if (s) { s.file = path.relative(project.root, f); out.push(s); } } catch { /* unreadable file */ }
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

// ---------- everything together ----------
// settings.branding: { set: id | '' (none) | undefined (first found), values: {prop: value}, map: {prop: [token, ...]} }
function theme(project, settings) {
  const cfg = (settings && settings.branding) || {};
  const sets = brandingSets(project);
  const active = cfg.set !== undefined ? cfg.set : (sets[0] ? sets[0].id : '');
  const set = sets.find((s) => s.id === active) || null;
  const values = Object.assign({}, set ? set.values : {}, cfg.values || {});
  const map = {};
  for (const k of Object.keys(BRANDING_MAP)) map[k] = BRANDING_MAP[k].slice();
  for (const k of Object.keys(cfg.map || {})) map[k] = (cfg.map[k] || []).slice();

  const tokens = Object.assign({}, standardTokens());
  const cssVars = {};
  for (const prop of Object.keys(values)) {
    const v = values[prop];
    if (v === '' || v == null) continue;
    if (prop.startsWith('--')) { cssVars[prop] = v; continue; }
    tokens[prop] = v;
    tokens[prop.charAt(0).toLowerCase() + prop.slice(1)] = v;
    for (const t of map[prop] || []) tokens[t] = v;
  }
  const bundles = [];
  for (const b of tokenBundles(project)) {
    const own = bundleTokens(project, b.name);
    bundles.push({ name: b.name, count: Object.keys(own).length });
    Object.assign(tokens, own);
  }
  // resolve {!otherToken} references
  const resolve = (v, depth) => String(v).replace(/\{!\s*([\w.$]+)\s*\}/g, (m, n) => {
    if (depth > 8) return '';
    const r = tokens[n.replace(/^\$?\w+\./, '')] ?? tokens[n];
    return r === undefined ? '' : resolve(r, depth + 1);
  });
  for (const k of Object.keys(tokens)) if (String(tokens[k]).indexOf('{!') >= 0) tokens[k] = resolve(tokens[k], 0);

  return { sets: sets.map((s) => ({ id: s.id, label: s.label, file: s.file, values: s.values })), active, values, map, defaultMap: BRANDING_MAP, bundles, standardCount: Object.keys(standardTokens()).length, tokens, cssVars };
}

// :root CSS variables Salesforce defines at runtime (--lwc-<token>), plus branding properties given as CSS variables.
function themeCss(th) {
  const lines = [];
  for (const k of Object.keys(th.tokens)) {
    const v = String(th.tokens[k]);
    if (!/^[\w-]+$/.test(k) || /[;{}<]/.test(v)) continue;
    lines.push('--lwc-' + k + ':' + v + ';');
  }
  for (const k of Object.keys(th.cssVars)) {
    const v = String(th.cssVars[k]);
    if (/^--[\w-]+$/.test(k) && !/[;{}<]/.test(v)) lines.push(k + ':' + v + ';');
  }
  let css = ':root{' + lines.join('') + '}\n';
  // The public SLDS stylesheet has fixed brand colours; in an org SLDS is built from the tokens, so branding
  // recolours buttons, links and text. Mirror that for tokens whose value differs from the standard one.
  const std = standardTokens();
  const changed = (k) => th.tokens[k] !== undefined && th.tokens[k] !== std[k] && /^[^;{}<]+$/.test(String(th.tokens[k])) ? String(th.tokens[k]) : null;
  const darker = (v) => 'color-mix(in srgb, ' + v + ' 75%, black)';
  const rules = [];
  const hooks = [];
  const bg = changed('colorBackgroundButtonBrand') || changed('brandAccessible');
  if (bg) hooks.push('--slds-c-button-brand-color-background:' + bg, '--slds-c-button-brand-color-background-hover:' + darker(bg), '--slds-c-button-brand-color-background-active:' + darker(bg));
  const bd = changed('colorBorderButtonBrand') || bg;
  if (bd) hooks.push('--slds-c-button-brand-color-border:' + bd, '--slds-c-button-brand-color-border-hover:' + darker(bd), '--slds-c-button-brand-color-border-active:' + darker(bd));
  const brand = changed('brandPrimary') || changed('colorBrand');
  if (brand) hooks.push('--slds-c-button-text-color:' + brand, '--slds-c-button-neutral-text-color:' + brand);
  if (hooks.length) rules.push(':root{' + hooks.join(';') + '}');
  const link = changed('colorTextLink');
  if (link) rules.push('a{color:' + link + '}', 'a:hover,a:focus,a:active{color:' + darker(link) + '}');
  const font = changed('fontFamily');
  if (font) rules.push('html,body{font-family:' + font + '}');
  const text = changed('colorTextDefault');
  if (text) rules.push('html{color:' + text + '}');
  if (rules.length) css += '/* branding applied to SLDS */\n' + rules.join('\n') + '\n';
  return css;
}

function lower(o) { const r = {}; for (const k in o || {}) r[k.toLowerCase()] = o[k]; return r; }

module.exports = { theme, themeCss, standardTokens, parseBrandingFile, parseTokensFile, BRANDING_MAP };

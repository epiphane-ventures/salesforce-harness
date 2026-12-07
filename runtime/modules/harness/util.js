// Small helpers shared by the lightning-* stand-ins and the lightning/* modules.

export const H = () => (typeof window !== 'undefined' && window.Harness) || null;

export function notice(text) {
    const h = H();
    if (h && h.notice) h.notice(text);
    else console.info('[harness] ' + text);
}

export function post(msg) {
    const h = H();
    if (h && h.post) h.post(msg);
}

export function query() {
    const h = H();
    return (h && h.CFG && h.CFG.query) || (window.__HARNESS_CONFIG__ && window.__HARNESS_CONFIG__.query) || {};
}

// Same rule the real base components use: any string (even "false") or truthy value means true.
export function bool(v) {
    return typeof v === 'string' || !!v;
}

// classSet({ 'a': true, 'b': false }) -> 'a'
export function classSet(map) {
    return Object.keys(map).filter((k) => k && map[k]).join(' ');
}

let seq = 0;
export function uid(prefix) {
    seq += 1;
    return (prefix || 'h') + '-' + seq;
}

// 'utility:close' -> { category, name, href, containerClass }
export function iconInfo(iconName) {
    const s = String(iconName || '');
    const i = s.indexOf(':');
    if (i < 0) return null;
    const category = s.slice(0, i);
    const name = s.slice(i + 1);
    return {
        category,
        name,
        href: '/slds/icons/' + category + '-sprite/svg/symbols.svg#' + name,
        cssName: 'slds-icon-' + category + '-' + name.replace(/_/g, '-'),
    };
}

export function iconHref(iconName) {
    const info = iconInfo(iconName);
    return info ? info.href : '';
}

// Field reference -> API name: 'Account.Name' | { fieldApiName: 'Name' } -> 'Name'
export function fieldApiName(f, keepPath) {
    if (!f) return '';
    if (typeof f === 'object') return String(f.fieldApiName || '');
    const s = String(f);
    if (keepPath) return s;
    const i = s.indexOf('.');
    return i < 0 ? s : s.slice(i + 1);
}

// Field reference -> object API name if present.
export function objectOf(f) {
    if (!f) return '';
    if (typeof f === 'object') return f.objectApiName || '';
    const s = String(f);
    const i = s.indexOf('.');
    return i < 0 ? '' : s.slice(0, i);
}

export function fmtNumber(n, opts) {
    if (n === null || n === undefined || n === '') return '';
    const num = Number(n);
    if (Number.isNaN(num)) return String(n);
    const h = H();
    try {
        if (h && h.fmtNumber) return h.fmtNumber(num, opts || {});
    } catch (e) { /* fall through */ }
    try {
        return new Intl.NumberFormat('en-US', opts || {}).format(num);
    } catch (e) {
        return String(num);
    }
}

// Parses Salesforce date strings; 'YYYY-MM-DD' is treated as a local date.
export function toDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(v);
    const s = String(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDateParts(v, opts) {
    const d = toDate(v);
    if (!d) return v ? String(v) : '';
    try {
        return new Intl.DateTimeFormat('en-US', opts || {}).format(d);
    } catch (e) {
        return d.toLocaleString();
    }
}

export function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Removes scripts, event handler attributes and javascript: URLs from HTML.
export function sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(html === null || html === undefined ? '' : html);
    tpl.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((n) => n.remove());
    tpl.content.querySelectorAll('*').forEach((el) => {
        for (const a of Array.from(el.attributes)) {
            if (/^on/i.test(a.name)) el.removeAttribute(a.name);
            else if (/^(href|src|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
        }
    });
    return tpl.innerHTML;
}

export function linkify(escaped) {
    return escaped
        .replace(/\b((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)"'])/g, (m) => {
            const href = /^www\./.test(m) ? 'http://' + m : m;
            return '<a href="' + href + '" target="_blank" rel="noopener">' + m + '</a>';
        })
        .replace(/\b([\w.+-]+@[\w-]+\.[\w.-]+)\b/g, '<a href="mailto:$1">$1</a>');
}

export function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
        Object.freeze(o);
        Object.keys(o).forEach((k) => deepFreeze(o[k]));
    }
    return o;
}

export function delay(ms, value) {
    return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

// Simulated server latency, from the viewer settings (same knob the Aura runtime uses).
export function latency() {
    const h = H();
    const s = (h && h.CFG && h.CFG.settings) || (window.__HARNESS_CONFIG__ && window.__HARNESS_CONFIG__.settings) || {};
    const n = +s.latency;
    return Number.isFinite(n) && n >= 0 ? n : 150;
}

// Builds a validity state object like the native ValidityState.
export function validityState(flags) {
    const v = Object.assign({
        badInput: false, customError: false, patternMismatch: false, rangeOverflow: false,
        rangeUnderflow: false, stepMismatch: false, tooLong: false, tooShort: false,
        typeMismatch: false, valueMissing: false,
    }, flags || {});
    v.valid = !Object.keys(v).some((k) => k !== 'valid' && v[k]);
    return v;
}

// ---------- form element helpers ----------

export function formElementClass(variant, hasError, extra) {
    return classSet({
        'slds-form-element': true,
        'slds-form-element_horizontal': variant === 'label-inline',
        'slds-form-element_stacked': variant === 'label-stacked',
        'slds-has-error': !!hasError,
        [extra || '']: !!extra,
    });
}

export function labelClass(variant) {
    return variant === 'label-hidden' ? 'slds-form-element__label slds-assistive-text' : 'slds-form-element__label';
}

// Error text for a validity state, honouring the component's message-when-* overrides.
export function validityMessage(v, cmp, customMessage) {
    const c = cmp || {};
    if (!v || v.valid) return '';
    if (v.customError) return customMessage || c.messageWhenCustomError || '';
    if (v.valueMissing) return c.messageWhenValueMissing || 'Complete this field.';
    if (v.badInput) return c.messageWhenBadInput || 'Enter a valid value.';
    if (v.patternMismatch) return c.messageWhenPatternMismatch || 'Your entry does not match the allowed pattern.';
    if (v.typeMismatch) return c.messageWhenTypeMismatch || 'You have entered an invalid format.';
    if (v.tooLong) return c.messageWhenTooLong || 'Your entry is too long.';
    if (v.tooShort) return c.messageWhenTooShort || 'Your entry is too short.';
    if (v.rangeUnderflow) return c.messageWhenRangeUnderflow || 'Value must be ' + c.min + ' or more.';
    if (v.rangeOverflow) return c.messageWhenRangeOverflow || 'Value must be ' + c.max + ' or less.';
    if (v.stepMismatch) return c.messageWhenStepMismatch || "Your entry isn't a valid increment.";
    return 'Enter a valid value.';
}

// Copies a native ValidityState into a plain object.
export function copyValidity(native, extra) {
    const out = {};
    if (native) {
        ['badInput', 'customError', 'patternMismatch', 'rangeOverflow', 'rangeUnderflow', 'stepMismatch', 'tooLong', 'tooShort', 'typeMismatch', 'valueMissing']
            .forEach((k) => { out[k] = !!native[k]; });
    }
    return validityState(Object.assign(out, extra || {}));
}

// 'BillingCity' / 'Custom_Field__c' -> 'Billing City' / 'Custom Field'
export function splitLabel(name) {
    return String(name || '')
        .replace(/__c$|__r$/i, '')
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\bId$/, 'ID')
        .trim();
}

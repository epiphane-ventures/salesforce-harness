/* Aura lightning:* base components, rendered with SLDS blueprint markup.
   See builtins.js for how built-ins are defined (Harness.defineBuiltin and the `h` toolkit). */
(function () {
  'use strict';
  var H = window.Harness;
  var def = H.defineBuiltin;

  // =====================================================================
  // Helpers
  // =====================================================================
  var uidSeq = 0;
  function uid(p) { return 'hx-' + (p || 'el') + '-' + (++uidSeq); }
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function on(v) { return H.truthyAttr(v); }
  function isEmpty(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }
  function lower(v) { return str(v).toLowerCase(); }
  function A(type, dflt) { var a = { type: type }; if (dflt !== undefined) a['default'] = dflt; return a; }
  var ACT = { type: 'Aura.Action' };
  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) {
      var a = arguments[i];
      if (!a) continue;
      if (typeof a === 'string') out.push(a);
      else if (typeof a === 'object') Object.keys(a).forEach(function (k) { if (a[k]) out.push(k); });
    }
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }
  function splitCls(s) { return str(s).split(/\s+/).filter(Boolean); }
  // Keep the classes computed by getter on el, leaving classes added by others alone.
  function bindClass(h, el, getter) {
    h.watch(getter, function (val, old) {
      var n = splitCls(val);
      splitCls(old).forEach(function (c) { if (n.indexOf(c) < 0) el.classList.remove(c); });
      n.forEach(function (c) { el.classList.add(c); });
    });
  }
  function toList(v) {
    if (v instanceof H.Ref) v = v.get();
    if (Array.isArray(v)) return v;
    if (v === undefined || v === null || v === '') return [];
    if (typeof v === 'string') return v.split(/[,;]/).map(function (s) { return s.trim(); }).filter(Boolean);
    return [v];
  }
  function words(name) {
    return str(name).replace(/__c$/i, '').replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\bId$/, 'ID').trim();
  }
  function isCmp(x) { return x instanceof H.Component; }
  function setText(el, v) { var t = str(v); if (el.textContent !== t) el.textContent = t; }
  function show(el, visible) { if (el) el.style.display = visible ? '' : 'none'; }
  function clearNode(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function stopForm(e) { if (e && e.preventDefault) e.preventDefault(); }
  function tk(cmp) { return H.toolkit(cmp); }
  // Value of {fieldName: 'x'} references used by datatable type/cell attributes
  function fromRow(v, row) {
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.hasOwnProperty.call(v, 'fieldName')) return row ? row[v.fieldName] : undefined;
    return v;
  }
  function svgIcon(iconName, svgClass, src) {
    if (src) {
      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', svgClass);
      svg.setAttribute('aria-hidden', 'true');
      var use = document.createElementNS(NS, 'use');
      var href = H.fixUrl(String(src));
      use.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href);
      use.setAttribute('href', href);
      svg.appendChild(use);
      return svg;
    }
    return H.sldsIcon(iconName, { svgClass: svgClass });
  }
  function iconParts(name) {
    var p = str(name || 'utility:info').split(':');
    if (p.length < 2) p = ['utility', p[0]];
    return { cat: lower(p[0]) || 'utility', name: p[1] || 'info' };
  }
  function iconContainerClass(name) { var p = iconParts(name); return 'slds-icon-' + p.cat + '-' + p.name.replace(/_/g, '-'); }
  // Button icon with assistive text
  function btnIcon(iconName, svgClass) { return H.sldsIcon(iconName, { svgClass: svgClass || 'slds-button__icon' }); }
  function assistive(text) { var s = document.createElement('span'); s.className = 'slds-assistive-text'; s.textContent = str(text); return s; }

  // Icon container (lightning:icon markup), static
  function iconClasses(o) {
    var p = iconParts(o.iconName);
    var isUtil = p.cat === 'utility';
    var variant = lower(o.variant);
    var size = lower(o.size) || (o.defaultSize || 'medium');
    var container = cx('slds-icon_container', !o.src && iconContainerClass(o.iconName), p.cat === 'action' && 'slds-icon_container_circle');
    var textCls = '';
    if (isUtil || o.src) {
      if (variant === 'warning') textCls = 'slds-icon-text-warning';
      else if (variant === 'error') textCls = 'slds-icon-text-error';
      else if (variant === 'success') textCls = 'slds-icon-text-success';
      else if (variant === 'light') textCls = 'slds-icon-text-light';
      else if (variant !== 'inverse') textCls = 'slds-icon-text-default';
    }
    var svg = cx('slds-icon', size !== 'medium' && 'slds-icon_' + size, textCls);
    return { container: container, svg: svg };
  }
  function makeIcon(o) {
    var c = iconClasses(o);
    var span = document.createElement('span');
    span.className = cx(c.container, o.extraClass);
    if (o.title) span.title = o.title;
    span.appendChild(svgIcon(o.iconName, c.svg, o.src));
    if (o.alternativeText) span.appendChild(assistive(o.alternativeText));
    return span;
  }
  H.lightningIcon = makeIcon;

  // =====================================================================
  // Small global CSS tweaks (created once)
  // =====================================================================
  (function addStyle() {
    if (document.getElementById('harness-lightning-css')) return;
    var st = document.createElement('style');
    st.id = 'harness-lightning-css';
    st.textContent = [
      '.harness-helptext{position:relative;display:inline-block;vertical-align:top}',
      '.harness-tip{position:absolute;left:-0.9rem;bottom:calc(100% + 0.75rem);width:max-content;max-width:20rem;display:none;z-index:9100}',
      '.harness-helptext:hover .harness-tip,.harness-helptext:focus-within .harness-tip{display:block}',
      '.harness-rte-content{min-height:6rem;padding:0.5rem 0.75rem;outline:none;width:100%;overflow:auto}',
      '.harness-rte-content:empty:before{content:attr(data-placeholder);color:#747474}',
      '.harness-placeholder-box{border:1px dashed #c9c9c9;border-radius:0.25rem;padding:1rem;color:#706e6b;text-align:center;background:#fafaf9}',
      '.harness-datatable{overflow-x:auto;position:relative}',
      '.harness-float-menu{position:fixed;z-index:9300;min-width:10rem}',
      '.harness-color{width:3rem;padding:0 0.25rem;vertical-align:middle}',
      '.harness-popover{position:absolute;z-index:9200}',
      '.harness-tab-panels{flex:1 1 auto;min-width:0}',
      '.harness-carousel-panels{transition:transform 0.25s ease}',
      '.harness-combobox-input{cursor:pointer}',
      '.harness-dt-loading{position:relative;height:3rem}',
      '.harness-record-loading{color:#706e6b;font-size:0.75rem;padding:0.25rem 0}',
    ].join('\n');
    document.head.appendChild(st);
  })();

  // =====================================================================
  // Form element building blocks
  // =====================================================================
  // Help text icon with tooltip (lightning:helptext markup)
  function helptextEl(h, contentGetter, iconName, altText) {
    var id = uid('help');
    var body = h.el('div', { class: 'slds-popover__body' });
    var tip = h.el('div', { class: 'slds-popover slds-popover_tooltip slds-nubbin_bottom-left harness-tip', role: 'tooltip', id: id }, [body]);
    var btn = h.el('button', { class: 'slds-button slds-button_icon', type: 'button', 'aria-describedby': id, onclick: stopForm }, [btnIcon(iconName || 'utility:info'), assistive(altText || 'Help')]);
    var wrap = h.el('div', { class: 'slds-form-element__icon harness-helptext' }, [btn, tip]);
    h.watch(contentGetter, function (v) { setText(body, v); });
    return wrap;
  }
  function fieldHelp(cmp, h) {
    var w = helptextEl(h, function () { return cmp.get('v.fieldLevelHelp'); });
    h.watch(function () { return !isEmpty(cmp.get('v.fieldLevelHelp')); }, function (v) { show(w, v); });
    return w;
  }
  function requiredAbbr(cmp, h) {
    var req = h.el('abbr', { class: 'slds-required', title: 'required', text: '*' });
    h.watch(function () { return on(cmp.get('v.required')); }, function (r) { show(req, r); });
    return req;
  }
  // <label class="slds-form-element__label"><abbr>*</abbr>Label</label>
  function labelEl(cmp, h, forId, tag, extraClass) {
    tag = tag || 'label';
    var lab = h.el(tag, { class: cx('slds-form-element__label', extraClass), for: tag === 'label' ? forId : null, id: tag !== 'label' ? forId + '-label' : null }, [requiredAbbr(cmp, h), h.text('v.label')]);
    h.watch(function () { return { hidden: lower(cmp.get('v.variant')) === 'label-hidden', empty: isEmpty(cmp.get('v.label')) }; }, function (s) {
      lab.classList.toggle('slds-assistive-text', s.hidden);
      show(lab, !s.empty || s.hidden);
    });
    return lab;
  }
  function variantClass(cmp) {
    var v = lower(cmp.get('v.variant'));
    return cx(v === 'label-inline' && 'slds-form-element_horizontal', v === 'label-stacked' && 'slds-form-element_stacked');
  }
  // div.slds-form-element > label + helptext + div.slds-form-element__control + div.slds-form-element__help
  function formShell(cmp, h, o) {
    o = o || {};
    var id = o.id || uid('fe');
    var root = h.el(o.rootTag || 'div', { role: o.role || null });
    var label = labelEl(cmp, h, id, o.labelTag, o.labelClass);
    var control = h.el('div', { class: cx('slds-form-element__control', o.controlClass) });
    var help = h.el('div', { class: 'slds-form-element__help', id: id + '-help', 'aria-live': 'assertive', style: { display: 'none' } });
    bindClass(h, root, function () { return cx('slds-form-element', o.rootClass, variantClass(cmp), cmp.get('v.class')); });
    root.appendChild(label);
    root.appendChild(fieldHelp(cmp, h));
    root.appendChild(control);
    root.appendChild(help);
    return { id: id, root: root, label: label, control: control, help: help };
  }

  // ---------------------------------------------------------------- validity
  var VALIDITY_FLAGS = ['valueMissing', 'customError', 'badInput', 'patternMismatch', 'rangeOverflow', 'rangeUnderflow', 'stepMismatch', 'tooLong', 'tooShort', 'typeMismatch'];
  function computeValidity(cmp) {
    var spec = cmp._hxValid || {};
    var v = spec.value ? spec.value(cmp) : cmp.get('v.value');
    var st = {};
    VALIDITY_FLAGS.forEach(function (f) { st[f] = false; });
    var empty = spec.empty ? spec.empty(cmp, v) : isEmpty(v);
    if (on(cmp.get('v.required')) && !on(cmp.get('v.disabled')) && empty) st.valueMissing = true;
    else if (spec.check && !empty) spec.check(cmp, v, st);
    if (str(cmp.get('v._hxCustom'))) st.customError = true;
    st.valid = !VALIDITY_FLAGS.some(function (f) { return st[f]; });
    return st;
  }
  function validityMessage(cmp, st) {
    var m = function (attr, dflt) { return str(cmp.get('v.' + attr)) || dflt; };
    if (st.customError) return str(cmp.get('v._hxCustom'));
    if (st.valueMissing) return m('messageWhenValueMissing', 'Complete this field.');
    if (st.badInput) return m('messageWhenBadInput', 'Enter a valid value.');
    if (st.patternMismatch) return m('messageWhenPatternMismatch', 'Your entry does not match the allowed pattern.');
    if (st.typeMismatch) return m('messageWhenTypeMismatch', 'You have entered an invalid format.');
    if (st.rangeOverflow) return m('messageWhenRangeOverflow', 'The number is too high.');
    if (st.rangeUnderflow) return m('messageWhenRangeUnderflow', 'The number is too low.');
    if (st.stepMismatch) return m('messageWhenStepMismatch', 'Your entry isn\'t a valid increment.');
    if (st.tooLong) return m('messageWhenTooLong', 'Your entry is too long.');
    if (st.tooShort) return m('messageWhenTooShort', 'Your entry is too short.');
    return '';
  }
  // cmp.get('v.validity') always returns the current state
  function installValidity(cmp, spec) {
    cmp._hxValid = spec || {};
    var orig = cmp.get;
    cmp.get = function (key) {
      if (typeof key === 'string' && /^v\.validity(\.|$)/i.test(key)) {
        var st = computeValidity(cmp);
        var rest = key.split('.').slice(2);
        for (var i = 0; i < rest.length && st !== undefined && st !== null; i++) st = st[rest[i]];
        return st;
      }
      return orig.apply(this, arguments);
    };
  }
  // Show slds-has-error + help message once the field was touched or reportValidity() was called
  function bindValidity(cmp, h, root, help, controls) {
    var last = '';
    h.watch(function () {
      var st = computeValidity(cmp);
      var shown = on(cmp.get('v._hxShow'));
      return { st: st, err: shown && !st.valid, msg: shown && !st.valid ? validityMessage(cmp, st) : '' };
    }, function (r) {
      root.classList.toggle('slds-has-error', r.err);
      setText(help, r.msg);
      show(help, r.err);
      (controls || []).forEach(function (c) { if (c) { if (r.err) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); } });
      var j = JSON.stringify(r.st);
      if (j !== last) { last = j; cmp.set('v.validity', r.st); }
    });
  }
  function validityMethods(extra) {
    var m = {
      focus: function (cmp) { var el = cmp._hxFocus && cmp._hxFocus(); if (el && el.focus) el.focus(); },
      blur: function (cmp) { var el = cmp._hxFocus && cmp._hxFocus(); if (el && el.blur) el.blur(); },
      checkValidity: function (cmp) { return computeValidity(cmp).valid; },
      reportValidity: function (cmp) { cmp.set('v._hxShow', true); H.scheduleFlush(); return computeValidity(cmp).valid; },
      showHelpMessageIfInvalid: function (cmp) { cmp.set('v._hxShow', true); H.scheduleFlush(); },
      setCustomValidity: function (cmp, msg) { cmp.set('v._hxCustom', msg === undefined || msg === null ? '' : String(msg)); H.scheduleFlush(); },
    };
    Object.keys(extra || {}).forEach(function (k) { m[k] = extra[k]; });
    return m;
  }
  function touched(cmp) { if (!on(cmp.get('v._hxShow'))) cmp.set('v._hxShow', true); H.scheduleFlush(); }

  // Attributes shared by input-like components
  function inputAttrs(extra) {
    var a = {
      label: A('String'), name: A('String'), value: A('Object'), variant: A('String', 'standard'),
      disabled: A('Boolean'), required: A('Boolean'), readonly: A('Boolean'), placeholder: A('String'),
      fieldLevelHelp: A('String'), title: A('String'), tabindex: A('Integer'), accesskey: A('String'),
      validity: A('Object'), messageWhenValueMissing: A('String'), messageWhenBadInput: A('String'),
      messageWhenPatternMismatch: A('String'), messageWhenTypeMismatch: A('String'), messageWhenRangeOverflow: A('String'),
      messageWhenRangeUnderflow: A('String'), messageWhenStepMismatch: A('String'), messageWhenTooLong: A('String'), messageWhenTooShort: A('String'),
      onchange: ACT, onblur: ACT, onfocus: ACT,
    };
    Object.keys(extra || {}).forEach(function (k) { a[k] = extra[k]; });
    return a;
  }
  function domEvents(cmp, h, el, names) {
    names.forEach(function (n) { el.addEventListener(n, function (e) { h.fire('on' + n, {}, e); }); });
  }
  function bindFocusBlur(cmp, h, el) {
    el.addEventListener('focus', function (e) { h.fire('onfocus', {}, e); });
    el.addEventListener('blur', function (e) { touched(cmp); h.fire('onblur', {}, e); });
  }
  function setProp(el, name, v) {
    if (name === 'disabled' || name === 'readOnly' || name === 'required' || name === 'multiple') { el[name] = !!v; return; }
    if (v === undefined || v === null || v === '') el.removeAttribute(name);
    else el.setAttribute(name, String(v));
  }

  // =====================================================================
  // lightning:input
  // =====================================================================
  var CHECK_TYPES = { checkbox: 1, toggle: 1, 'checkbox-button': 1, radio: 1 };
  function inputType(cmp) { return lower(cmp.get('v.type')) || 'text'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function toDisplay(type, v) {
    if (v === undefined || v === null) return '';
    if (type === 'date') { var s = str(v); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); var d = H.toDate(v); return d ? d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) : ''; }
    if (type === 'datetime' || type === 'datetime-local') {
      var dt = H.toDate(v);
      return dt ? dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + 'T' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes()) : '';
    }
    if (type === 'time') return str(v).slice(0, 5);
    return str(v);
  }
  function fromDisplay(type, s) {
    if (type === 'datetime' || type === 'datetime-local') { if (!s) return null; var d = new Date(s); return isNaN(d.getTime()) ? s : d.toISOString(); }
    if (type === 'time') return s ? (s.length === 5 ? s + ':00.000' : s) : null;
    if (type === 'date') return s || null;
    return s;
  }
  var inputValidity = {
    value: function (cmp) { return CHECK_TYPES[inputType(cmp)] ? cmp.get('v.checked') : cmp.get('v.value'); },
    empty: function (cmp, v) { return CHECK_TYPES[inputType(cmp)] ? !on(v) : isEmpty(v); },
    check: function (cmp, v, st) {
      var t = inputType(cmp);
      if (CHECK_TYPES[t] || t === 'file') return;
      var s = str(v);
      var maxl = cmp.get('v.maxlength'), minl = cmp.get('v.minlength');
      if (!isEmpty(maxl) && s.length > +maxl) st.tooLong = true;
      if (!isEmpty(minl) && s.length < +minl) st.tooShort = true;
      var pat = cmp.get('v.pattern');
      if (pat) { try { if (!new RegExp('^(?:' + pat + ')$').test(s)) st.patternMismatch = true; } catch (e) { /* bad pattern */ } }
      if (t === 'email' && !/^[^\s@]+@[^\s@]+$/.test(s)) st.typeMismatch = true;
      if (t === 'url') { try { new URL(s); } catch (e) { st.typeMismatch = true; } }
      var min = cmp.get('v.min'), max = cmp.get('v.max');
      if (t === 'number' || t === 'range') {
        var n = Number(s);
        if (isNaN(n)) { st.badInput = true; return; }
        if (!isEmpty(min) && n < +min) st.rangeUnderflow = true;
        if (!isEmpty(max) && n > +max) st.rangeOverflow = true;
        var step = cmp.get('v.step');
        if (step === undefined || step === null || step === '') step = 1;
        if (lower(step) !== 'any' && +step > 0) {
          var base = isEmpty(min) ? 0 : +min;
          var q = (n - base) / +step;
          if (Math.abs(q - Math.round(q)) > 1e-7) st.stepMismatch = true;
        }
      } else if (t === 'date' || t === 'datetime' || t === 'time') {
        if (!isEmpty(min) && s < str(min)) st.rangeUnderflow = true;
        if (!isEmpty(max) && s > str(max)) st.rangeOverflow = true;
      }
    },
  };

  // text, email, number, password, tel, url, search, date, datetime, time, color
  function renderTextInput(cmp, h, type) {
    var shell = formShell(cmp, h, { id: uid('input') });
    var nativeType = type === 'datetime' ? 'datetime-local' : (/^(text|email|number|password|tel|url|search|date|time|color|datetime-local)$/.test(type) ? type : 'text');
    var input = h.el('input', { class: 'slds-input', type: nativeType, id: shell.id, 'aria-describedby': shell.id + '-help' });
    cmp._hxFocus = function () { return input; };
    if (type === 'search') {
      shell.control.classList.add('slds-input-has-icon', 'slds-input-has-icon_left');
      shell.control.appendChild(H.sldsIcon('utility:search', { svgClass: 'slds-icon slds-input__icon slds-input__icon_left slds-icon-text-default' }));
    }
    if (type === 'color') {
      // native swatch + hex text field
      input.className = 'slds-input harness-color';
      var hex = h.el('input', { class: 'slds-input', type: 'text', style: { width: '7rem', marginLeft: '0.5rem' } });
      shell.control.appendChild(input);
      shell.control.appendChild(hex);
      h.watch(function () { return cmp.get('v.value'); }, function (v) { if (hex.value !== str(v)) hex.value = str(v); });
      hex.addEventListener('input', function () { cmp.set('v.value', hex.value); h.fire('onchange', { value: hex.value }); });
    } else shell.control.appendChild(input);
    h.watch(function () {
      return {
        name: cmp.get('v.name'), placeholder: cmp.get('v.placeholder'), disabled: on(cmp.get('v.disabled')), readOnly: on(cmp.get('v.readonly')),
        required: on(cmp.get('v.required')), min: cmp.get('v.min'), max: cmp.get('v.max'), step: cmp.get('v.step'), maxlength: cmp.get('v.maxlength'),
        minlength: cmp.get('v.minlength'), autocomplete: cmp.get('v.autocomplete'), title: cmp.get('v.title'), tabindex: cmp.get('v.tabindex'),
        'aria-label': cmp.get('v.ariaLabel'), accesskey: cmp.get('v.accesskey'),
      };
    }, function (a) {
      Object.keys(a).forEach(function (k) {
        var v = a[k];
        if (k === 'step' && nativeType === 'number' && isEmpty(v)) v = 'any';
        if (k === 'min' || k === 'max') v = toDisplay(type, v) || (isEmpty(v) ? '' : v);
        setProp(input, k, v);
      });
    });
    h.watch(function () { return cmp.get('v.value'); }, function (v) {
      var dv = toDisplay(type, v);
      if (input.value !== dv && !(type === 'number' && document.activeElement === input && Number(input.value) === Number(dv))) input.value = dv;
    });
    input.addEventListener('input', function () {
      var nv = fromDisplay(type, input.value);
      cmp.set('v.value', nv);
      h.fire('onchange', { value: nv });
    });
    input.addEventListener('change', function (e) { h.fire('oncommit', { value: cmp.get('v.value') }, e); });
    bindFocusBlur(cmp, h, input);
    domEvents(cmp, h, input, ['keyup', 'keydown', 'keypress', 'paste']);
    bindValidity(cmp, h, shell.root, shell.help, [input]);
    return shell.root;
  }

  // checkbox, toggle, checkbox-button, radio
  function renderCheckInput(cmp, h, type) {
    var id = uid('cb');
    var input = h.el('input', { type: type === 'radio' ? 'radio' : 'checkbox', id: id, 'aria-describedby': id + '-help' });
    var help = h.el('div', { class: 'slds-form-element__help', id: id + '-help', style: { display: 'none' } });
    var root = h.el('div', {});
    bindClass(h, root, function () { return cx('slds-form-element', variantClass(cmp), cmp.get('v.class')); });
    var labelText = h.el('span', { class: 'slds-form-element__label' }, [h.text('v.label')]);
    h.watch(function () { return lower(cmp.get('v.variant')) === 'label-hidden'; }, function (v) { labelText.classList.toggle('slds-assistive-text', v); });
    if (type === 'toggle') {
      var lab = h.el('label', { class: 'slds-checkbox_toggle slds-grid', for: id }, [
        h.el('span', { class: 'slds-form-element__label slds-m-bottom_none' }, [requiredAbbr(cmp, h), labelText]),
        input,
        h.el('span', { class: 'slds-checkbox_faux_container', 'aria-live': 'assertive' }, [
          h.el('span', { class: 'slds-checkbox_faux' }),
          h.el('span', { class: 'slds-checkbox_on' }, [h.text(function () { var m = cmp.get('v.messageToggleActive'); return m === undefined || m === null ? 'Active' : m; })]),
          h.el('span', { class: 'slds-checkbox_off' }, [h.text(function () { var m = cmp.get('v.messageToggleInactive'); return m === undefined || m === null ? 'Inactive' : m; })]),
        ]),
      ]);
      labelText.classList.remove('slds-form-element__label');
      root.appendChild(lab);
      root.appendChild(fieldHelp(cmp, h));
    } else if (type === 'checkbox-button') {
      input.className = 'slds-assistive-text';
      root.appendChild(h.el('div', { class: 'slds-form-element__control' }, [
        h.el('div', { class: 'slds-checkbox_add-button' }, [input, h.el('label', { class: 'slds-checkbox_faux', for: id }, [h.el('span', { class: 'slds-assistive-text' }, [h.text('v.label')])])]),
      ]));
    } else if (type === 'radio') {
      root.appendChild(h.el('div', { class: 'slds-form-element__control' }, [
        h.el('span', { class: 'slds-radio' }, [requiredAbbr(cmp, h), input, h.el('label', { class: 'slds-radio__label', for: id }, [h.el('span', { class: 'slds-radio_faux' }), labelText]), fieldHelp(cmp, h)]),
      ]));
    } else {
      root.appendChild(h.el('div', { class: 'slds-form-element__control' }, [
        h.el('div', { class: 'slds-checkbox' }, [requiredAbbr(cmp, h), input, h.el('label', { class: 'slds-checkbox__label', for: id }, [h.el('span', { class: 'slds-checkbox_faux' }), labelText]), fieldHelp(cmp, h)]),
      ]));
    }
    root.appendChild(help);
    cmp._hxFocus = function () { return input; };
    h.watch(function () { return on(cmp.get('v.checked')); }, function (c) { input.checked = c; });
    h.watch(function () { return { name: cmp.get('v.name'), value: cmp.get('v.value'), disabled: on(cmp.get('v.disabled')) || on(cmp.get('v.readonly')), required: on(cmp.get('v.required')), title: cmp.get('v.title') }; }, function (a) {
      setProp(input, 'name', a.name); input.value = str(a.value) || 'on'; setProp(input, 'disabled', a.disabled); setProp(input, 'required', a.required); setProp(input, 'title', a.title);
    });
    input.addEventListener('change', function () {
      var c = input.checked;
      cmp.set('v.checked', c);
      touched(cmp);
      h.fire('onchange', { checked: c, value: cmp.get('v.value') });
    });
    bindFocusBlur(cmp, h, input);
    bindValidity(cmp, h, root, help, [input]);
    return root;
  }

  // SLDS file selector (used by type="file" and lightning:fileUpload)
  function fileSelector(cmp, h, onFiles) {
    var id = uid('file');
    var input = h.el('input', { type: 'file', class: 'slds-file-selector__input slds-assistive-text', id: id });
    var dz = h.el('div', { class: 'slds-file-selector__dropzone' }, [
      input,
      h.el('label', { class: 'slds-file-selector__body', for: id }, [
        h.el('span', { class: 'slds-file-selector__button slds-button slds-button_neutral' }, [btnIcon('utility:upload', 'slds-button__icon slds-button__icon_left'), 'Upload Files']),
        h.el('span', { class: 'slds-file-selector__text slds-medium-show', text: 'Or drop files' }),
      ]),
    ]);
    var sel = h.el('div', { class: 'slds-file-selector slds-file-selector_files' }, [dz]);
    h.watch(function () { return { accept: cmp.get('v.accept'), multiple: on(cmp.get('v.multiple')), disabled: on(cmp.get('v.disabled')) }; }, function (a) {
      setProp(input, 'accept', Array.isArray(a.accept) ? a.accept.join(',') : a.accept); setProp(input, 'multiple', a.multiple); setProp(input, 'disabled', a.disabled);
    });
    input.addEventListener('change', function () { onFiles(input.files, input.value); });
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('slds-has-drag-over'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('slds-has-drag-over'); });
    dz.addEventListener('drop', function (e) { e.preventDefault(); dz.classList.remove('slds-has-drag-over'); if (!on(cmp.get('v.disabled')) && e.dataTransfer) onFiles(e.dataTransfer.files, ''); });
    return { el: sel, input: input, id: id };
  }
  function renderFileInput(cmp, h) {
    var shell = formShell(cmp, h, { id: uid('file'), labelTag: 'span' });
    var fs = fileSelector(cmp, h, function (files, value) {
      cmp.set('v.files', files);
      touched(cmp);
      h.fire('onchange', { files: files, value: value });
    });
    fs.input.setAttribute('aria-labelledby', shell.id + '-label');
    cmp._hxFocus = function () { return fs.input; };
    shell.control.appendChild(fs.el);
    bindValidity(cmp, h, shell.root, shell.help, [fs.input]);
    return shell.root;
  }

  // range (also lightning:slider)
  function renderRange(cmp, h, numeric) {
    var id = uid('slider');
    var root = h.el('div', {});
    bindClass(h, root, function () { return cx('slds-form-element', variantClass(cmp), cmp.get('v.class')); });
    var lab = h.el('label', { class: 'slds-form-element__label', for: id }, [
      h.el('span', { class: 'slds-slider-label' }, [
        h.el('span', { class: 'slds-slider-label__label' }, [h.text('v.label')]),
        h.el('span', { class: 'slds-slider-label__range' }, [h.text(function () { return str(isEmpty(cmp.get('v.min')) ? 0 : cmp.get('v.min')) + ' - ' + str(isEmpty(cmp.get('v.max')) ? 100 : cmp.get('v.max')); })]),
      ]),
    ]);
    h.watch(function () { return lower(cmp.get('v.variant')) === 'label-hidden'; }, function (v) { lab.classList.toggle('slds-assistive-text', v); });
    var input = h.el('input', { type: 'range', class: 'slds-slider__range', id: id });
    var val = h.el('span', { class: 'slds-slider__value', 'aria-hidden': 'true' });
    var slider = h.el('div', { class: 'slds-slider' }, [input, val]);
    var help = h.el('div', { class: 'slds-form-element__help', style: { display: 'none' } });
    root.appendChild(lab);
    root.appendChild(h.el('div', { class: 'slds-form-element__control' }, [slider]));
    root.appendChild(help);
    h.watch(function () { return { min: cmp.get('v.min'), max: cmp.get('v.max'), step: cmp.get('v.step'), disabled: on(cmp.get('v.disabled')), size: lower(cmp.get('v.size')), vertical: lower(cmp.get('v.type')) === 'vertical' }; }, function (a) {
      setProp(input, 'min', isEmpty(a.min) ? 0 : a.min); setProp(input, 'max', isEmpty(a.max) ? 100 : a.max); setProp(input, 'step', isEmpty(a.step) ? 1 : a.step); setProp(input, 'disabled', a.disabled);
      slider.className = cx('slds-slider', a.size && 'slds-size_' + a.size, a.vertical && 'slds-slider_vertical');
    });
    h.watch(function () { return cmp.get('v.value'); }, function (v) { var s = isEmpty(v) ? '' : str(v); if (s !== '' && input.value !== s) input.value = s; setText(val, input.value); });
    input.addEventListener('input', function () {
      var nv = numeric ? Number(input.value) : input.value;
      setText(val, input.value);
      cmp.set('v.value', nv);
      h.fire('onchange', { value: nv });
    });
    cmp._hxFocus = function () { return input; };
    bindFocusBlur(cmp, h, input);
    bindValidity(cmp, h, root, help, [input]);
    return root;
  }

  def('lightning:input', {
    attributes: inputAttrs({
      type: A('String', 'text'), checked: A('Boolean'), min: A('Object'), max: A('Object'), step: A('Object'), maxlength: A('Integer'), minlength: A('Integer'),
      pattern: A('String'), formatter: A('String'), accept: A('String'), multiple: A('Boolean'), files: A('Object'), autocomplete: A('String'),
      isLoading: A('Boolean'), messageToggleActive: A('String'), messageToggleInactive: A('String'), dateStyle: A('String'), timeStyle: A('String'),
      timezone: A('String'), ariaLabel: A('String'), oncommit: ACT, onkeyup: ACT, onkeydown: ACT, onkeypress: ACT, onpaste: ACT,
    }),
    init: function (cmp) { installValidity(cmp, inputValidity); },
    render: function (cmp, h) {
      var type = inputType(cmp);
      if (CHECK_TYPES[type]) return renderCheckInput(cmp, h, type);
      if (type === 'file') return renderFileInput(cmp, h);
      if (type === 'range') return renderRange(cmp, h, false);
      return renderTextInput(cmp, h, type);
    },
    methods: validityMethods({
      setRangeText: function (cmp, text, start, end, mode) { var el = cmp._hxFocus && cmp._hxFocus(); if (el && el.setRangeText) { el.setRangeText(text, start, end, mode); el.dispatchEvent(new Event('input')); } },
      showHelpMessageIfInvalid: function (cmp) { cmp.set('v._hxShow', true); H.scheduleFlush(); },
    }),
  });

  // =====================================================================
  // lightning:slider
  // =====================================================================
  def('lightning:slider', {
    attributes: inputAttrs({ min: A('Decimal', '0'), max: A('Decimal', '100'), step: A('Decimal', '1'), size: A('String'), type: A('String') }),
    init: function (cmp) { installValidity(cmp, { empty: function () { return false; } }); },
    render: function (cmp, h) { return renderRange(cmp, h, true); },
    methods: validityMethods(),
  });

  // =====================================================================
  // lightning:textarea
  // =====================================================================
  def('lightning:textarea', {
    attributes: inputAttrs({ maxlength: A('Integer'), minlength: A('Integer'), onkeyup: ACT, onkeydown: ACT, onkeypress: ACT, onpaste: ACT }),
    init: function (cmp) {
      installValidity(cmp, {
        check: function (c, v, st) {
          var s = str(v), maxl = c.get('v.maxlength'), minl = c.get('v.minlength');
          if (!isEmpty(maxl) && s.length > +maxl) st.tooLong = true;
          if (!isEmpty(minl) && s.length < +minl) st.tooShort = true;
        },
      });
    },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('textarea') });
      var ta = h.el('textarea', { class: 'slds-textarea', id: shell.id, 'aria-describedby': shell.id + '-help' });
      shell.control.appendChild(ta);
      cmp._hxFocus = function () { return ta; };
      h.watch(function () {
        return { name: cmp.get('v.name'), placeholder: cmp.get('v.placeholder'), disabled: on(cmp.get('v.disabled')), readOnly: on(cmp.get('v.readonly')), required: on(cmp.get('v.required')), maxlength: cmp.get('v.maxlength'), minlength: cmp.get('v.minlength'), title: cmp.get('v.title'), tabindex: cmp.get('v.tabindex') };
      }, function (a) { Object.keys(a).forEach(function (k) { setProp(ta, k, a[k]); }); });
      h.watch(function () { return cmp.get('v.value'); }, function (v) { if (ta.value !== str(v)) ta.value = str(v); });
      ta.addEventListener('input', function () { cmp.set('v.value', ta.value); h.fire('onchange', { value: ta.value }); });
      bindFocusBlur(cmp, h, ta);
      domEvents(cmp, h, ta, ['keyup', 'keydown', 'keypress', 'paste']);
      bindValidity(cmp, h, shell.root, shell.help, [ta]);
      return shell.root;
    },
    methods: validityMethods(),
  });

  // =====================================================================
  // lightning:select (options from the body as <option> markup, or an options list)
  // =====================================================================
  def('lightning:select', {
    attributes: inputAttrs({ body: A('Aura.Component[]'), options: A('List'), multiple: A('Boolean'), size: A('Integer') }),
    init: function (cmp) { installValidity(cmp, {}); },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('select') });
      var select = h.el('select', { class: 'slds-select', id: shell.id, 'aria-describedby': shell.id + '-help' });
      shell.control.appendChild(h.el('div', { class: 'slds-select_container' }, [select]));
      select.appendChild(h.facet('v.body'));
      cmp._hxFocus = function () { return select; };
      var listOpts = [];
      var applying = false;
      function applyValue() {
        var v = H.untrack(function () { return cmp.get('v.value'); });
        if (v === undefined || v === null) return;
        applying = true;
        if (select.multiple) {
          var vals = toList(v).map(String);
          Array.prototype.forEach.call(select.options, function (o) { o.selected = vals.indexOf(o.value) >= 0; });
        } else if (select.value !== str(v)) select.value = str(v);
        applying = false;
      }
      h.watch(function () { return cmp.get('v.options'); }, function (opts) {
        listOpts.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
        listOpts = (Array.isArray(opts) ? opts : []).map(function (o) {
          if (o === null || typeof o !== 'object') o = { label: o, value: o };
          var el = h.el('option', { value: str(o.value), text: str(o.label === undefined ? o.value : o.label), disabled: !!o.disabled });
          if (o.selected) el.selected = true;
          select.appendChild(el);
          return el;
        });
        applyValue();
      });
      h.watch(function () { return { name: cmp.get('v.name'), disabled: on(cmp.get('v.disabled')) || on(cmp.get('v.readonly')), required: on(cmp.get('v.required')), multiple: on(cmp.get('v.multiple')), size: cmp.get('v.size'), title: cmp.get('v.title') }; }, function (a) {
        Object.keys(a).forEach(function (k) { setProp(select, k, a[k]); });
      });
      h.watch(function () { return cmp.get('v.value'); }, applyValue);
      if (window.MutationObserver) {
        var mo = new MutationObserver(function () { if (!applying) applyValue(); });
        mo.observe(select, { childList: true, subtree: true, characterData: true });
        cmp._hxObservers = [mo];
      }
      select.addEventListener('change', function () {
        var nv = select.multiple ? Array.prototype.filter.call(select.options, function (o) { return o.selected; }).map(function (o) { return o.value; }).join(';') : select.value;
        cmp.set('v.value', nv);
        touched(cmp);
        h.fire('onchange', { value: nv });
      });
      bindFocusBlur(cmp, h, select);
      bindValidity(cmp, h, shell.root, shell.help, [select]);
      return shell.root;
    },
    unrender: function (cmp) { (cmp._hxObservers || []).forEach(function (m) { m.disconnect(); }); },
    methods: validityMethods(),
  });

  // =====================================================================
  // Dropdown listbox (combobox and menus)
  // =====================================================================
  // Close an open dropdown when clicking elsewhere
  function outsideCloser(container, close) {
    var handler = function (e) { if (!container.contains(e.target)) close(); };
    var keys = function (e) { if (e.key === 'Escape') close(); };
    setTimeout(function () { document.addEventListener('mousedown', handler, true); document.addEventListener('keydown', keys, true); }, 0);
    return function () { document.removeEventListener('mousedown', handler, true); document.removeEventListener('keydown', keys, true); };
  }
  function normOptions(opts) {
    return (Array.isArray(opts) ? opts : []).map(function (o) { return o !== null && typeof o === 'object' ? o : { label: str(o), value: o }; });
  }

  // =====================================================================
  // lightning:combobox
  // =====================================================================
  def('lightning:combobox', {
    attributes: inputAttrs({ options: A('List'), placeholder: A('String', 'Select an Option'), dropdownAlignment: A('String', 'left'), spinnerActive: A('Boolean'), onopen: ACT }),
    init: function (cmp) { installValidity(cmp, {}); },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('combobox') });
      var listId = shell.id + '-listbox';
      var input = h.el('input', { type: 'text', class: 'slds-input slds-combobox__input harness-combobox-input', id: shell.id, readonly: true, role: 'combobox', 'aria-controls': listId, 'aria-expanded': 'false', 'aria-haspopup': 'listbox', autocomplete: 'off' });
      input.readOnly = true;
      var arrow = h.el('span', { class: 'slds-icon_container slds-icon-utility-down slds-input__icon slds-input__icon_right' }, [H.sldsIcon('utility:down', { svgClass: 'slds-icon slds-icon slds-icon_x-small slds-icon-text-default' })]);
      var formEl = h.el('div', { class: 'slds-combobox__form-element slds-input-has-icon slds-input-has-icon_right', role: 'none' }, [input, arrow]);
      var ul = h.el('ul', { class: 'slds-listbox slds-listbox_vertical', role: 'presentation' });
      var dropdown = h.el('div', { id: listId, class: 'slds-dropdown slds-dropdown_length-with-icon-7 slds-dropdown_fluid', role: 'listbox' }, [ul]);
      var box = h.el('div', { class: 'slds-combobox slds-dropdown-trigger slds-dropdown-trigger_click' }, [formEl, dropdown]);
      shell.control.appendChild(h.el('div', { class: 'slds-combobox_container' }, [box]));
      cmp._hxFocus = function () { return input; };
      var open = false, release = null, focusIdx = -1, items = [];
      function build() {
        clearNode(ul);
        var opts = normOptions(H.untrack(function () { return cmp.get('v.options'); }));
        var cur = str(H.untrack(function () { return cmp.get('v.value'); }));
        items = opts.map(function (o, i) {
          var sel = str(o.value) === cur;
          var check = h.el('span', { class: 'slds-media__figure slds-listbox__option-icon' }, sel ? [h.el('span', { class: 'slds-icon_container slds-icon-utility-check slds-current-color' }, [H.sldsIcon('utility:check', { svgClass: 'slds-icon slds-icon_x-small' })])] : []);
          var opt = h.el('div', { class: cx('slds-media slds-listbox__option slds-listbox__option_plain slds-media_small', sel && 'slds-is-selected', o.disabled && 'slds-is-disabled'), role: 'option', 'aria-selected': sel ? 'true' : 'false', 'aria-disabled': o.disabled ? 'true' : null }, [
            check,
            h.el('span', { class: 'slds-media__body' }, [h.el('span', { class: 'slds-truncate', title: str(o.label), text: str(o.label) }), o.description ? h.el('span', { class: 'slds-listbox__option-meta', text: str(o.description) }) : null]),
          ]);
          opt.addEventListener('mousedown', function (e) { e.preventDefault(); });
          opt.addEventListener('click', function () { if (!o.disabled) choose(o); });
          var li = h.el('li', { role: 'presentation', class: 'slds-listbox__item' }, [opt]);
          ul.appendChild(li);
          if (sel) focusIdx = i;
          return opt;
        });
        if (!items.length) ul.appendChild(h.el('li', { role: 'presentation', class: 'slds-listbox__item' }, [h.el('div', { class: 'slds-media slds-listbox__option slds-listbox__option_plain slds-media_small' }, [h.el('span', { class: 'slds-media__body' }, [h.el('span', { class: 'slds-truncate', text: 'No options' })])])]));
      }
      function setOpen(v) {
        if (v === open) return;
        open = v;
        box.classList.toggle('slds-is-open', v);
        input.setAttribute('aria-expanded', v ? 'true' : 'false');
        if (v) { build(); release = outsideCloser(box, function () { setOpen(false); }); h.fire('onopen', {}); }
        else { if (release) release(); release = null; touched(cmp); }
      }
      function choose(o) {
        var nv = o.value;
        cmp.set('v.value', nv);
        setOpen(false);
        h.fire('onchange', { value: nv });
      }
      function highlight(i) {
        items.forEach(function (it, k) { it.classList.toggle('slds-has-focus', k === i); });
        if (items[i] && items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
      }
      input.addEventListener('click', function () { if (!input.disabled) setOpen(!open); });
      input.addEventListener('keydown', function (e) {
        if (input.disabled) return;
        var opts = normOptions(cmp.get('v.options'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (!open) { setOpen(true); highlight(focusIdx); return; }
          focusIdx = Math.max(0, Math.min(opts.length - 1, focusIdx + (e.key === 'ArrowDown' ? 1 : -1)));
          highlight(focusIdx);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (open && opts[focusIdx] && !opts[focusIdx].disabled) choose(opts[focusIdx]); else setOpen(!open);
        } else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false);
      });
      h.watch(function () {
        var opts = normOptions(cmp.get('v.options'));
        var v = cmp.get('v.value');
        var hit = opts.filter(function (o) { return str(o.value) === str(v); })[0];
        return { text: hit ? str(hit.label) : '', placeholder: cmp.get('v.placeholder'), n: opts.length, align: lower(cmp.get('v.dropdownAlignment')) };
      }, function (s) {
        input.value = s.text;
        input.classList.toggle('slds-combobox__input-value', !!s.text);
        setProp(input, 'placeholder', s.placeholder);
        dropdown.className = cx('slds-dropdown slds-dropdown_length-with-icon-7 slds-dropdown_fluid', s.align === 'right' && 'slds-dropdown_right', s.align === 'bottom-left' && 'slds-dropdown_bottom', s.align === 'bottom-right' && 'slds-dropdown_bottom slds-dropdown_right');
        if (open) build();
      });
      h.watch(function () { return { name: cmp.get('v.name'), disabled: on(cmp.get('v.disabled')) || on(cmp.get('v.readonly')), required: on(cmp.get('v.required')) }; }, function (a) {
        setProp(input, 'disabled', a.disabled); setProp(input, 'name', a.name); if (a.required) input.setAttribute('aria-required', 'true'); else input.removeAttribute('aria-required');
        if (a.disabled) setOpen(false);
      });
      input.addEventListener('focus', function (e) { h.fire('onfocus', {}, e); });
      input.addEventListener('blur', function (e) { if (!open) touched(cmp); h.fire('onblur', {}, e); });
      cmp._hxClose = function () { setOpen(false); };
      bindValidity(cmp, h, shell.root, shell.help, [input]);
      return shell.root;
    },
    unrender: function (cmp) { if (cmp._hxClose) cmp._hxClose(); },
    methods: validityMethods(),
  });

  // =====================================================================
  // lightning:radioGroup / lightning:checkboxGroup
  // =====================================================================
  function choiceGroup(cmp, h, multi) {
    var id = uid(multi ? 'cbgroup' : 'radiogroup');
    var root = h.el('fieldset', {});
    bindClass(h, root, function () { return cx('slds-form-element', variantClass(cmp), cmp.get('v.class')); });
    var legend = labelEl(cmp, h, id, 'legend', 'slds-form-element__legend');
    var control = h.el('div', { class: 'slds-form-element__control' });
    var help = h.el('div', { class: 'slds-form-element__help', id: id + '-help', style: { display: 'none' } });
    root.appendChild(legend);
    root.appendChild(fieldHelp(cmp, h));
    root.appendChild(control);
    root.appendChild(help);
    var inputs = [];
    function selectedValues() { var v = H.untrack(function () { return cmp.get('v.value'); }); return multi ? toList(v).map(String) : (v === undefined || v === null ? [] : [String(v)]); }
    function sync() { var vals = selectedValues(); inputs.forEach(function (i) { i.checked = vals.indexOf(i.value) >= 0; }); }
    h.watch(function () {
      return { options: normOptions(cmp.get('v.options')), type: lower(cmp.get('v.type')), name: cmp.get('v.name'), disabled: on(cmp.get('v.disabled')), required: on(cmp.get('v.required')) };
    }, function (a) {
      clearNode(control);
      var name = a.name || id;
      var asButtons = !multi && a.type === 'button';
      var group = asButtons ? h.el('div', { class: 'slds-radio_button-group' }) : control;
      inputs = a.options.map(function (o, i) {
        var oid = id + '-' + i;
        var inp = h.el('input', { type: multi ? 'checkbox' : 'radio', name: name, id: oid, value: str(o.value), disabled: a.disabled || !!o.disabled, 'aria-describedby': id + '-help' });
        inp.addEventListener('change', function () {
          var nv;
          if (multi) nv = inputs.filter(function (x) { return x.checked; }).map(function (x) { return x.value; });
          else nv = inp.value;
          cmp.set('v.value', nv);
          touched(cmp);
          h.fire('onchange', { value: nv });
        });
        inp.addEventListener('focus', function (e) { h.fire('onfocus', {}, e); });
        inp.addEventListener('blur', function (e) { h.fire('onblur', {}, e); });
        var labelSpan = h.el('span', { class: 'slds-form-element__label', text: str(o.label) });
        if (asButtons) {
          group.appendChild(h.el('span', { class: 'slds-button slds-radio_button' }, [inp, h.el('label', { class: 'slds-radio_button__label', for: oid }, [h.el('span', { class: 'slds-radio_faux', text: str(o.label) })])]));
        } else if (multi) {
          group.appendChild(h.el('div', { class: 'slds-checkbox' }, [inp, h.el('label', { class: 'slds-checkbox__label', for: oid }, [h.el('span', { class: 'slds-checkbox_faux' }), labelSpan])]));
        } else {
          group.appendChild(h.el('span', { class: 'slds-radio' }, [inp, h.el('label', { class: 'slds-radio__label', for: oid }, [h.el('span', { class: 'slds-radio_faux' }), labelSpan])]));
        }
        return inp;
      });
      if (asButtons) control.appendChild(group);
      sync();
    });
    h.watch(function () { return cmp.get('v.value'); }, sync);
    cmp._hxFocus = function () { return inputs.filter(function (i) { return i.checked; })[0] || inputs[0]; };
    bindValidity(cmp, h, root, help, []);
    return root;
  }
  def('lightning:radioGroup', {
    attributes: inputAttrs({ options: A('List'), type: A('String', 'radio') }),
    init: function (cmp) { installValidity(cmp, {}); },
    render: function (cmp, h) { return choiceGroup(cmp, h, false); },
    methods: validityMethods(),
  });
  def('lightning:checkboxGroup', {
    attributes: inputAttrs({ options: A('List'), value: A('List', '[]') }),
    init: function (cmp) { installValidity(cmp, {}); },
    render: function (cmp, h) { return choiceGroup(cmp, h, true); },
    methods: validityMethods(),
  });

  // =====================================================================
  // lightning:dualListbox
  // =====================================================================
  def('lightning:dualListbox', {
    attributes: inputAttrs({
      options: A('List'), value: A('List', '[]'), requiredOptions: A('List', '[]'), sourceLabel: A('String', 'Available'), selectedLabel: A('String', 'Selected'),
      min: A('Integer'), max: A('Integer'), size: A('Integer'), disableReordering: A('Boolean'), showActivityIndicator: A('Boolean'),
      addButtonLabel: A('String', 'Move selection to Selected'), removeButtonLabel: A('String', 'Move selection to Available'),
      upButtonLabel: A('String', 'Move selection up'), downButtonLabel: A('String', 'Move selection down'),
    }),
    init: function (cmp) { installValidity(cmp, {}); },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('dual'), labelTag: 'span', labelClass: 'slds-form-element__legend', role: 'group' });
      var highlighted = {};
      var srcList = h.el('ul', { class: 'slds-listbox slds-listbox_vertical', role: 'listbox', 'aria-multiselectable': 'true' });
      var selList = h.el('ul', { class: 'slds-listbox slds-listbox_vertical', role: 'listbox', 'aria-multiselectable': 'true' });
      function column(labelGetter, list) {
        return h.el('div', { class: 'slds-dueling-list__column' }, [
          h.el('span', { class: 'slds-form-element__label' }, [h.text(labelGetter)]),
          h.el('div', { class: 'slds-dueling-list__options' }, [list]),
        ]);
      }
      function iconBtn(icon, titleKey, fn) {
        var b = h.el('button', { class: 'slds-button slds-button_icon slds-button_icon-container', type: 'button' }, [btnIcon(icon), assistive('')]);
        h.watch(function () { return cmp.get('v.' + titleKey); }, function (t) { b.title = str(t); b.lastChild.textContent = str(t); });
        b.addEventListener('click', fn);
        return b;
      }
      function values() { return toList(cmp.get('v.value')).map(String); }
      function commit(nv) { cmp.set('v.value', nv); touched(cmp); h.fire('onchange', { value: nv }); }
      function move(toSelected) {
        var cur = values();
        var picked = Object.keys(highlighted).filter(function (k) { return highlighted[k]; });
        var req = toList(cmp.get('v.requiredOptions')).map(String);
        var nv = toSelected ? cur.concat(picked.filter(function (p) { return cur.indexOf(p) < 0; })) : cur.filter(function (v) { return picked.indexOf(v) < 0 || req.indexOf(v) >= 0; });
        highlighted = {};
        commit(nv);
      }
      function reorder(dir) {
        var cur = values();
        var picked = cur.filter(function (v) { return highlighted[v]; });
        if (!picked.length) return;
        var idx = picked.map(function (p) { return cur.indexOf(p); });
        if (dir < 0 && Math.min.apply(null, idx) === 0) return;
        if (dir > 0 && Math.max.apply(null, idx) === cur.length - 1) return;
        var order = dir < 0 ? idx.sort(function (a, b) { return a - b; }) : idx.sort(function (a, b) { return b - a; });
        order.forEach(function (i) { var t = cur[i + dir]; cur[i + dir] = cur[i]; cur[i] = t; });
        commit(cur);
      }
      var mid = h.el('div', { class: 'slds-dueling-list__column' }, [iconBtn('utility:right', 'addButtonLabel', function () { move(true); }), iconBtn('utility:left', 'removeButtonLabel', function () { move(false); })]);
      var reord = h.el('div', { class: 'slds-dueling-list__column' }, [iconBtn('utility:up', 'upButtonLabel', function () { reorder(-1); }), iconBtn('utility:down', 'downButtonLabel', function () { reorder(1); })]);
      shell.control.appendChild(h.el('div', { class: 'slds-dueling-list' }, [column(function () { return cmp.get('v.sourceLabel'); }, srcList), mid, column(function () { return cmp.get('v.selectedLabel'); }, selList), reord]));
      function item(o, sel) {
        var v = str(o.value);
        var div = h.el('div', { class: 'slds-listbox__option slds-listbox__option_plain slds-media slds-media_small slds-media_inline', role: 'option', 'aria-selected': highlighted[v] ? 'true' : 'false', tabindex: '0' }, [h.el('span', { class: 'slds-media__body' }, [h.el('span', { class: 'slds-truncate', title: str(o.label), text: str(o.label) })])]);
        div.addEventListener('click', function (e) {
          if (!(e.metaKey || e.ctrlKey || e.shiftKey)) highlighted = {};
          highlighted[v] = !highlighted[v];
          render();
        });
        div.addEventListener('dblclick', function () { highlighted = {}; highlighted[v] = true; move(!sel); });
        return h.el('li', { role: 'presentation', class: 'slds-listbox__item' }, [div]);
      }
      function render() {
        var opts = normOptions(H.untrack(function () { return cmp.get('v.options'); }));
        var vals = H.untrack(values);
        clearNode(srcList); clearNode(selList);
        opts.forEach(function (o) { if (vals.indexOf(str(o.value)) < 0) srcList.appendChild(item(o, false)); });
        vals.forEach(function (v) { var o = opts.filter(function (x) { return str(x.value) === v; })[0]; if (o) selList.appendChild(item(o, true)); });
      }
      h.watch(function () { return [cmp.get('v.options'), cmp.get('v.value')]; }, render);
      h.watch(function () { return on(cmp.get('v.disableReordering')); }, function (d) { show(reord, !d); });
      bindValidity(cmp, h, shell.root, shell.help, []);
      return shell.root;
    },
    methods: validityMethods(),
  });

  // =====================================================================
  // lightning:inputRichText
  // =====================================================================
  def('lightning:inputRichText', {
    attributes: inputAttrs({ labelVisible: A('Boolean'), formats: A('List'), valid: A('Boolean', 'true'), shareWithEntityId: A('String'), disabledCategories: A('List') }),
    init: function (cmp) {
      installValidity(cmp, {
        empty: function (c, v) { return isEmpty(str(v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()); },
        check: function (c, v, st) { if (c.get('v.valid') === false) st.badInput = true; },
      });
    },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('rte'), labelTag: 'span' });
      h.watch(function () { return on(cmp.get('v.labelVisible')) && lower(cmp.get('v.variant')) !== 'label-hidden'; }, function (v) { shell.label.classList.toggle('slds-assistive-text', !v); });
      var content = h.el('div', { class: 'slds-rich-text-area__content slds-text-color_weak slds-grow harness-rte-content', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': shell.id + '-label' });
      function tool(cmd, icon, title) {
        var b = h.el('button', { class: 'slds-button slds-button_icon slds-button_icon-border-filled', type: 'button', title: title, 'aria-pressed': 'false' }, [btnIcon(icon), assistive(title)]);
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () { if (on(cmp.get('v.disabled'))) return; content.focus(); try { document.execCommand(cmd, false, null); } catch (e) { /* unsupported */ } update(); });
        return h.el('li', { class: 'slds-button-group-item' }, [b]);
      }
      var toolbar = h.el('div', { role: 'toolbar', class: 'slds-rich-text-editor__toolbar' }, [
        h.el('ul', { 'aria-label': 'Format text', class: 'slds-button-group-list' }, [tool('bold', 'utility:bold', 'Bold'), tool('italic', 'utility:italic', 'Italic'), tool('underline', 'utility:underline', 'Underline'), tool('strikeThrough', 'utility:strikethrough', 'Strikethrough')]),
        h.el('ul', { 'aria-label': 'Format body', class: 'slds-button-group-list' }, [tool('insertUnorderedList', 'utility:richtextbulletedlist', 'Bulleted list'), tool('insertOrderedList', 'utility:richtextnumberedlist', 'Numbered list'), tool('indent', 'utility:richtextindent', 'Indent'), tool('outdent', 'utility:richtextoutdent', 'Outdent')]),
        h.el('ul', { 'aria-label': 'Remove formatting', class: 'slds-button-group-list' }, [tool('removeFormat', 'utility:remove_formatting', 'Remove formatting')]),
      ]);
      var editor = h.el('div', { class: 'slds-rich-text-editor slds-grid slds-grid_vertical slds-nowrap' }, [toolbar, h.el('div', { class: 'slds-rich-text-editor__textarea slds-grid' }, [content])]);
      shell.control.appendChild(editor);
      cmp._hxFocus = function () { return content; };
      function update() { var html = content.innerHTML === '<br>' ? '' : content.innerHTML; cmp.set('v.value', html); h.fire('onchange', { value: html }); }
      content.addEventListener('input', update);
      content.addEventListener('focus', function (e) { editor.classList.add('slds-has-focus'); h.fire('onfocus', {}, e); });
      content.addEventListener('blur', function (e) { editor.classList.remove('slds-has-focus'); touched(cmp); h.fire('onblur', {}, e); });
      h.watch(function () { return cmp.get('v.value'); }, function (v) { if (content.innerHTML !== str(v)) content.innerHTML = str(v); });
      h.watch(function () { return { p: cmp.get('v.placeholder'), d: on(cmp.get('v.disabled')), b: lower(cmp.get('v.variant')) === 'bottom-toolbar' }; }, function (a) {
        content.setAttribute('data-placeholder', str(a.p));
        content.setAttribute('contenteditable', a.d ? 'false' : 'true');
        editor.classList.toggle('slds-is-disabled', a.d);
        if (a.b) editor.appendChild(toolbar); else editor.insertBefore(toolbar, editor.firstChild);
        toolbar.classList.toggle('slds-rich-text-editor__toolbar-bottom', a.b);
      });
      bindValidity(cmp, h, shell.root, shell.help, [content]);
      return shell.root;
    },
    methods: validityMethods({
      insertTextAtCursor: function (cmp, text) { var el = cmp._hxFocus && cmp._hxFocus(); if (!el) return; el.focus(); try { document.execCommand('insertText', false, str(text)); } catch (e) { el.innerHTML += str(text); } },
      setFormat: function () {},
      getFormat: function () { return {}; },
    }),
  });

  // =====================================================================
  // lightning:button
  // =====================================================================
  var BUTTON_VARIANTS = {
    base: '', neutral: 'slds-button_neutral', brand: 'slds-button_brand', 'brand-outline': 'slds-button_outline-brand',
    destructive: 'slds-button_destructive', 'destructive-text': 'slds-button_text-destructive', inverse: 'slds-button_inverse', success: 'slds-button_success',
  };
  def('lightning:button', {
    attributes: {
      label: A('String'), name: A('String'), value: A('String'), variant: A('String', 'neutral'), type: A('String', 'button'), title: A('String'),
      iconName: A('String'), iconPosition: A('String', 'left'), disabled: A('Boolean'), stretch: A('Boolean'), tabindex: A('Integer'), accesskey: A('String'),
      ariaLabel: A('String'), onclick: ACT, onfocus: ACT, onblur: ACT,
    },
    render: function (cmp, h) {
      var btn = h.el('button', {});
      bindClass(h, btn, function () {
        var v = lower(cmp.get('v.variant')) || 'neutral';
        return cx('slds-button', BUTTON_VARIANTS[v] === undefined ? 'slds-button_neutral' : BUTTON_VARIANTS[v], on(cmp.get('v.stretch')) && 'slds-button_stretch', cmp.get('v.class'));
      });
      h.watch(function () {
        return { label: str(cmp.get('v.label')), icon: cmp.get('v.iconName'), pos: lower(cmp.get('v.iconPosition')) };
      }, function (a) {
        clearNode(btn);
        var icon = a.icon ? btnIcon(a.icon, cx('slds-button__icon', a.label && (a.pos === 'right' ? 'slds-button__icon_right' : 'slds-button__icon_left'))) : null;
        if (icon && a.pos !== 'right') btn.appendChild(icon);
        if (a.label) btn.appendChild(document.createTextNode(a.label));
        if (icon && a.pos === 'right') btn.appendChild(icon);
      });
      h.watch(function () {
        return { type: lower(cmp.get('v.type')) || 'button', name: cmp.get('v.name'), value: cmp.get('v.value'), title: cmp.get('v.title'), disabled: on(cmp.get('v.disabled')), tabindex: cmp.get('v.tabindex'), accesskey: cmp.get('v.accesskey'), 'aria-label': cmp.get('v.ariaLabel') };
      }, function (a) { Object.keys(a).forEach(function (k) { setProp(btn, k, a[k]); }); });
      btn.addEventListener('click', function (e) { h.fire('onclick', {}, e); });
      btn.addEventListener('focus', function (e) { h.fire('onfocus', {}, e); });
      btn.addEventListener('blur', function (e) { h.fire('onblur', {}, e); });
      cmp._hxFocus = function () { return btn; };
      return btn;
    },
    methods: { focus: function (cmp) { var b = cmp._hxFocus && cmp._hxFocus(); if (b) b.focus(); }, click: function (cmp) { var b = cmp._hxFocus && cmp._hxFocus(); if (b) b.click(); } },
  });

  // =====================================================================
  // lightning:buttonIcon / lightning:buttonIconStateful
  // =====================================================================
  function buttonIconClasses(variant, size, selected) {
    variant = lower(variant) || 'border';
    size = lower(size) || 'medium';
    var bare = variant === 'bare' || variant === 'bare-inverse';
    var map = { bare: '', 'bare-inverse': 'slds-button_icon-inverse', container: 'slds-button_icon-container', brand: 'slds-button_icon-brand', border: 'slds-button_icon-border', 'border-filled': 'slds-button_icon-border-filled', 'border-inverse': 'slds-button_icon-border-inverse', inverse: 'slds-button_icon-inverse' };
    var btn = cx('slds-button slds-button_icon', map[variant] === undefined ? 'slds-button_icon-border' : map[variant], !bare && size !== 'medium' && size !== 'large' && 'slds-button_icon-' + size, selected && 'slds-is-selected');
    var svg = cx('slds-button__icon', bare && size !== 'medium' && 'slds-button__icon_' + size);
    return { btn: btn, svg: svg };
  }
  function buttonIconSpec(stateful) {
    return {
      attributes: {
        iconName: A('String'), variant: A('String', stateful ? 'border' : 'border'), size: A('String', 'medium'), alternativeText: A('String'), title: A('String'),
        name: A('String'), value: A('String'), type: A('String', 'button'), disabled: A('Boolean'), iconClass: A('String'), tooltip: A('String'),
        selected: A('Boolean'), tabindex: A('Integer'), onclick: ACT, onfocus: ACT, onblur: ACT,
      },
      render: function (cmp, h) {
        var btn = h.el('button', {});
        bindClass(h, btn, function () { var c = buttonIconClasses(cmp.get('v.variant'), cmp.get('v.size'), stateful && on(cmp.get('v.selected'))); return cx(c.btn, cmp.get('v.class')); });
        h.watch(function () { return { icon: cmp.get('v.iconName'), c: buttonIconClasses(cmp.get('v.variant'), cmp.get('v.size')).svg, ic: cmp.get('v.iconClass'), alt: cmp.get('v.alternativeText') }; }, function (a) {
          clearNode(btn);
          btn.appendChild(btnIcon(a.icon || 'utility:info', cx(a.c, a.ic)));
          btn.appendChild(assistive(a.alt));
        });
        h.watch(function () {
          return { type: lower(cmp.get('v.type')) || 'button', name: cmp.get('v.name'), value: cmp.get('v.value'), title: cmp.get('v.title') || cmp.get('v.tooltip') || cmp.get('v.alternativeText'), disabled: on(cmp.get('v.disabled')), tabindex: cmp.get('v.tabindex'), 'aria-pressed': stateful ? String(on(cmp.get('v.selected'))) : null };
        }, function (a) { Object.keys(a).forEach(function (k) { setProp(btn, k, a[k]); }); });
        btn.addEventListener('click', function (e) { h.fire('onclick', {}, e); });
        btn.addEventListener('focus', function (e) { h.fire('onfocus', {}, e); });
        btn.addEventListener('blur', function (e) { h.fire('onblur', {}, e); });
        cmp._hxFocus = function () { return btn; };
        return btn;
      },
      methods: { focus: function (cmp) { var b = cmp._hxFocus && cmp._hxFocus(); if (b) b.focus(); }, click: function (cmp) { var b = cmp._hxFocus && cmp._hxFocus(); if (b) b.click(); } },
    };
  }
  def('lightning:buttonIcon', buttonIconSpec(false));
  def('lightning:buttonIconStateful', buttonIconSpec(true));

  // =====================================================================
  // lightning:buttonStateful
  // =====================================================================
  def('lightning:buttonStateful', {
    attributes: { labelWhenOff: A('String'), labelWhenOn: A('String'), labelWhenHover: A('String'), iconNameWhenOff: A('String'), iconNameWhenOn: A('String'), iconNameWhenHover: A('String'), state: A('Boolean'), variant: A('String', 'neutral'), disabled: A('Boolean'), onclick: ACT },
    render: function (cmp, h) {
      function part(cls, labelKey, iconKey) {
        var s = h.el('span', { class: cls });
        h.watch(function () { return { l: str(cmp.get('v.' + labelKey)), i: cmp.get('v.' + iconKey) }; }, function (a) {
          clearNode(s);
          if (a.i) s.appendChild(btnIcon(a.i, 'slds-button__icon slds-button__icon_small slds-button__icon_left'));
          s.appendChild(document.createTextNode(a.l));
        });
        return s;
      }
      var btn = h.el('button', { type: 'button', 'aria-live': 'assertive' }, [part('slds-text-not-selected', 'labelWhenOff', 'iconNameWhenOff'), part('slds-text-selected', 'labelWhenOn', 'iconNameWhenOn'), part('slds-text-selected-focus', 'labelWhenHover', 'iconNameWhenHover')]);
      bindClass(h, btn, function () {
        var v = lower(cmp.get('v.variant')) || 'neutral';
        var sel = on(cmp.get('v.state'));
        return cx('slds-button slds-button_stateful', BUTTON_VARIANTS[v] || 'slds-button_neutral', sel ? 'slds-is-selected' : 'slds-not-selected', cmp.get('v.class'));
      });
      h.watch(function () { return on(cmp.get('v.disabled')); }, function (d) { btn.disabled = d; });
      btn.addEventListener('click', function (e) { h.fire('onclick', {}, e); });
      return btn;
    },
  });

  // =====================================================================
  // lightning:buttonGroup
  // =====================================================================
  def('lightning:buttonGroup', {
    attributes: { body: A('Aura.Component[]') },
    render: function (cmp, h) {
      var el = h.el('div', { role: 'group' });
      bindClass(h, el, function () { return cx('slds-button-group', cmp.get('v.class')); });
      el.appendChild(h.facet('v.body'));
      return el;
    },
  });

  // =====================================================================
  // lightning:buttonMenu + lightning:menuItem / menuDivider / menuSubheader
  // =====================================================================
  def('lightning:buttonMenu', {
    attributes: {
      body: A('Aura.Component[]'), label: A('String'), iconName: A('String', 'utility:down'), iconSize: A('String', 'medium'), variant: A('String', 'border'),
      menuAlignment: A('String', 'left'), alternativeText: A('String', 'Show menu'), title: A('String'), name: A('String'), value: A('String'), disabled: A('Boolean'),
      isLoading: A('Boolean'), loadingStateAlternativeText: A('String', 'Loading'), nubbin: A('Boolean'), tooltip: A('String'), onselect: ACT, onopen: ACT, onclose: ACT,
    },
    render: function (cmp, h) {
      var root = h.el('div', { 'data-harness-menu': '' });
      var btn = h.el('button', { type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
      var list = h.el('ul', { class: 'slds-dropdown__list', role: 'menu' });
      var spinner = h.el('li', { class: 'slds-dropdown__item', role: 'presentation', style: { position: 'relative', height: '2.5rem', display: 'none' } }, [spinnerEl('small', 'brand', '')]);
      list.appendChild(h.facet('v.body'));
      list.appendChild(spinner);
      var dropdown = h.el('div', { class: 'slds-dropdown' }, [list]);
      root.appendChild(btn);
      root.appendChild(dropdown);
      var open = false, release = null;
      function setOpen(v) {
        if (v === open) return;
        open = v;
        root.classList.toggle('slds-is-open', v);
        btn.setAttribute('aria-expanded', v ? 'true' : 'false');
        if (v) { release = outsideCloser(root, function () { setOpen(false); }); h.fire('onopen', {}); }
        else { if (release) release(); release = null; h.fire('onclose', {}); }
      }
      bindClass(h, root, function () { return cx('slds-dropdown-trigger slds-dropdown-trigger_click', cmp.get('v.class')); });
      h.watch(function () {
        return { label: str(cmp.get('v.label')), icon: cmp.get('v.iconName'), variant: lower(cmp.get('v.variant')), size: cmp.get('v.iconSize'), alt: cmp.get('v.alternativeText'), title: cmp.get('v.title') || cmp.get('v.tooltip'), disabled: on(cmp.get('v.disabled')) };
      }, function (a) {
        clearNode(btn);
        if (a.label) {
          btn.className = cx('slds-button', a.variant === 'bare' ? '' : 'slds-button_neutral');
          btn.appendChild(document.createTextNode(a.label));
          btn.appendChild(btnIcon(a.icon || 'utility:down', 'slds-button__icon slds-button__icon_right'));
        } else {
          var c = buttonIconClasses(a.variant || 'border', a.size);
          btn.className = c.btn;
          btn.appendChild(btnIcon(a.icon || 'utility:down', c.svg));
          btn.appendChild(assistive(a.alt));
        }
        setProp(btn, 'title', a.title || (a.label ? '' : a.alt));
        btn.disabled = a.disabled;
      });
      h.watch(function () { return { align: lower(cmp.get('v.menuAlignment')), nubbin: on(cmp.get('v.nubbin')) }; }, function (a) {
        var al = { left: 'slds-dropdown_left', right: 'slds-dropdown_right', center: '', 'bottom-left': 'slds-dropdown_bottom slds-dropdown_left', 'bottom-right': 'slds-dropdown_bottom slds-dropdown_right', 'bottom-center': 'slds-dropdown_bottom' }[a.align];
        var nub = a.nubbin ? { left: 'slds-nubbin_top-left', right: 'slds-nubbin_top-right', center: 'slds-nubbin_top', 'bottom-left': 'slds-nubbin_bottom-left', 'bottom-right': 'slds-nubbin_bottom-right', 'bottom-center': 'slds-nubbin_bottom' }[a.align] : '';
        dropdown.className = cx('slds-dropdown', al === undefined ? 'slds-dropdown_left' : al, nub, 'slds-dropdown_actions');
      });
      h.watch(function () { return on(cmp.get('v.isLoading')); }, function (l) { show(spinner, l); });
      btn.addEventListener('click', function (e) { e.preventDefault(); if (!btn.disabled) setOpen(!open); });
      root.__harnessMenu = {
        select: function (value, itemCmp) { setOpen(false); btn.focus(); h.fire('onselect', { value: value, item: itemCmp }); },
      };
      cmp._hxFocus = function () { return btn; };
      cmp._hxClose = function () { setOpen(false); };
      return root;
    },
    unrender: function (cmp) { if (cmp._hxClose) cmp._hxClose(); },
    methods: { focus: function (cmp) { var b = cmp._hxFocus && cmp._hxFocus(); if (b) b.focus(); } },
  });

  def('lightning:menuItem', {
    attributes: { label: A('String'), value: A('String'), iconName: A('String'), prefixIconName: A('String'), checked: A('Boolean'), disabled: A('Boolean'), href: A('String'), title: A('String'), isDraft: A('Boolean'), draftAlternativeText: A('String'), target: A('String'), download: A('String'), onactivate: ACT },
    render: function (cmp, h) {
      var a = h.el('a', { role: 'menuitem', href: 'javascript:void(0)' });
      var li = h.el('li', { role: 'presentation' }, [a]);
      bindClass(h, li, function () { return cx('slds-dropdown__item', cmp.get('v.class')); });
      h.watch(function () {
        return { label: str(cmp.get('v.label')), icon: cmp.get('v.iconName'), prefix: cmp.get('v.prefixIconName'), checked: cmp.get('v.checked'), disabled: on(cmp.get('v.disabled')), href: cmp.get('v.href'), title: cmp.get('v.title'), draft: on(cmp.get('v.isDraft')) };
      }, function (s) {
        clearNode(a);
        var hasCheck = s.checked !== undefined && s.checked !== null;
        var label = h.el('span', { class: 'slds-truncate', title: s.title || s.label }, [
          hasCheck ? H.sldsIcon('utility:check', { svgClass: cx('slds-icon slds-icon_selected slds-icon_x-small slds-icon-text-default slds-m-right_x-small') }) : null,
          s.prefix ? H.sldsIcon(s.prefix, { svgClass: 'slds-icon slds-icon_x-small slds-icon-text-default slds-m-right_x-small' }) : null,
          s.draft ? h.el('abbr', { class: 'slds-indicator_unsaved slds-m-right_xx-small', title: 'Unsaved', text: '*' }) : null,
          s.label,
        ]);
        a.appendChild(label);
        if (s.icon) a.appendChild(H.sldsIcon(s.icon, { svgClass: 'slds-icon slds-icon_x-small slds-icon-text-default slds-m-left_small slds-shrink-none' }));
        li.classList.toggle('slds-is-selected', on(s.checked));
        a.setAttribute('aria-checked', hasCheck ? String(on(s.checked)) : '');
        if (!hasCheck) a.removeAttribute('aria-checked');
        a.setAttribute('aria-disabled', s.disabled ? 'true' : 'false');
        a.href = s.href ? H.fixUrl(s.href) : 'javascript:void(0)';
      });
      a.addEventListener('click', function (e) {
        if (on(cmp.get('v.disabled'))) { e.preventDefault(); return; }
        if (!cmp.get('v.href')) e.preventDefault();
        h.fire('onactivate', {}, e);
        var menu = li.closest('[data-harness-menu]');
        if (menu && menu.__harnessMenu) menu.__harnessMenu.select(cmp.get('v.value'), cmp);
      });
      return li;
    },
  });
  def('lightning:menuDivider', {
    attributes: { variant: A('String') },
    render: function (cmp, h) { return h.el('li', { class: cx('slds-has-divider_top-space', cmp.get('v.class')), role: 'separator' }); },
  });
  def('lightning:menuSubheader', {
    attributes: { label: A('String') },
    render: function (cmp, h) { return h.el('li', { class: cx('slds-dropdown__header slds-truncate', cmp.get('v.class')), title: str(cmp.get('v.label')), role: 'separator' }, [h.el('span', {}, [h.text('v.label')])]); },
  });

  // =====================================================================
  // lightning:icon
  // =====================================================================
  def('lightning:icon', {
    attributes: { iconName: A('String'), size: A('String', 'medium'), variant: A('String'), alternativeText: A('String'), title: A('String'), src: A('String') },
    render: function (cmp, h) {
      var span = h.el('span', {});
      h.watch(function () {
        return { iconName: cmp.get('v.iconName'), size: cmp.get('v.size'), variant: cmp.get('v.variant'), src: cmp.get('v.src'), alt: cmp.get('v.alternativeText'), title: cmp.get('v.title'), cls: cmp.get('v.class') };
      }, function (o) {
        var c = iconClasses({ iconName: o.iconName, size: o.size, variant: o.variant, src: o.src });
        span.className = cx(c.container, o.cls);
        setProp(span, 'title', o.title);
        clearNode(span);
        if (!o.iconName && !o.src) return;
        span.appendChild(svgIcon(o.iconName, c.svg, o.src));
        if (o.alt) span.appendChild(assistive(o.alt));
      });
      return span;
    },
  });

  // =====================================================================
  // lightning:dynamicIcon (simple)
  // =====================================================================
  def('lightning:dynamicIcon', {
    attributes: { type: A('String'), option: A('String'), alternativeText: A('String') },
    render: function (cmp, h) {
      var t = lower(cmp.get('v.type'));
      var span = h.el('span', { class: cx('slds-icon-' + (t || 'eq'), 'slds-is-animated', cmp.get('v.class')), title: str(cmp.get('v.alternativeText')) });
      if (t === 'eq') { for (var i = 1; i <= 3; i++) span.appendChild(h.el('div', { class: 'slds-icon-eq__bar' })); }
      span.appendChild(assistive(cmp.get('v.alternativeText')));
      return span;
    },
  });

  // =====================================================================
  // lightning:spinner
  // =====================================================================
  function spinnerEl(size, variant, alt) {
    var d = document.createElement('div');
    d.setAttribute('role', 'status');
    d.className = cx('slds-spinner', 'slds-spinner_' + (lower(size) || 'medium'), lower(variant) === 'brand' && 'slds-spinner_brand', lower(variant) === 'inverse' && 'slds-spinner_inverse');
    d.appendChild(assistive(alt || 'Loading'));
    var a = document.createElement('div'); a.className = 'slds-spinner__dot-a';
    var b = document.createElement('div'); b.className = 'slds-spinner__dot-b';
    d.appendChild(a); d.appendChild(b);
    return d;
  }
  def('lightning:spinner', {
    attributes: { alternativeText: A('String', 'Loading'), size: A('String', 'medium'), variant: A('String', 'base') },
    render: function (cmp, h) {
      var box = h.el('div', {});
      bindClass(h, box, function () { return cx('slds-spinner_container', cmp.get('v.class')); });
      h.watch(function () { return [cmp.get('v.size'), cmp.get('v.variant'), cmp.get('v.alternativeText')]; }, function (a) { clearNode(box); box.appendChild(spinnerEl(a[0], a[1], a[2])); });
      return box;
    },
  });

  // =====================================================================
  // lightning:card
  // =====================================================================
  function facetHasContent(v) {
    if (v instanceof H.Ref) v = v.get();
    if (Array.isArray(v)) return v.some(function (x) { return x && (!(x instanceof H.TextComponent) || str(x._text).trim()); });
    return !isEmpty(v);
  }
  def('lightning:card', {
    attributes: { title: A('Object'), iconName: A('String'), actions: A('Aura.Component[]'), footer: A('Aura.Component[]'), body: A('Aura.Component[]'), variant: A('String', 'base') },
    render: function (cmp, h) {
      var figure = h.el('div', { class: 'slds-media__figure' });
      var actions = h.el('div', { class: 'slds-no-flex' }, [h.facet('v.actions')]);
      var header = h.el('div', { class: 'slds-card__header slds-grid' }, [
        h.el('header', { class: 'slds-media slds-media_center slds-has-flexi-truncate' }, [
          figure,
          h.el('div', { class: 'slds-media__body' }, [h.el('h2', { class: 'slds-card__header-title' }, [h.el('span', { class: 'slds-text-heading_small slds-truncate' }, [h.facet('v.title')])])]),
          actions,
        ]),
      ]);
      var body = h.el('div', { class: 'slds-card__body' }, [h.facet('v.body')]);
      var footer = h.el('footer', { class: 'slds-card__footer' }, [h.facet('v.footer')]);
      var art = h.el('article', {}, [header, body, footer]);
      bindClass(h, art, function () { return cx('slds-card', lower(cmp.get('v.variant')) === 'narrow' && 'slds-card_narrow', cmp.get('v.class')); });
      h.watch(function () { return cmp.get('v.iconName'); }, function (n) {
        clearNode(figure);
        show(figure, !!n);
        if (n) figure.appendChild(makeIcon({ iconName: n, size: 'small' }));
      });
      h.watch(function () { return facetHasContent(cmp.get('v.footer')); }, function (v) { show(footer, v); });
      h.watch(function () { return facetHasContent(cmp.get('v.actions')); }, function (v) { show(actions, v); });
      return art;
    },
  });

  // =====================================================================
  // lightning:layout / lightning:layoutItem
  // =====================================================================
  def('lightning:layout', {
    attributes: { body: A('Aura.Component[]'), horizontalAlign: A('String'), verticalAlign: A('String'), multipleRows: A('Boolean'), pullToBoundary: A('String') },
    render: function (cmp, h) {
      var el = h.el('div', {});
      bindClass(h, el, function () {
        var ha = lower(cmp.get('v.horizontalAlign')), va = lower(cmp.get('v.verticalAlign')), pull = lower(cmp.get('v.pullToBoundary'));
        return cx('slds-grid', on(cmp.get('v.multipleRows')) && 'slds-wrap',
          { center: 'slds-grid_align-center', space: 'slds-grid_align-space', spread: 'slds-grid_align-spread', end: 'slds-grid_align-end' }[ha],
          { start: 'slds-grid_vertical-align-start', center: 'slds-grid_vertical-align-center', end: 'slds-grid_vertical-align-end', stretch: 'slds-grid_vertical-stretch' }[va],
          pull && 'slds-grid_pull-padded-' + pull, cmp.get('v.class'));
      });
      el.appendChild(h.facet('v.body'));
      return el;
    },
  });
  def('lightning:layoutItem', {
    attributes: { body: A('Aura.Component[]'), size: A('Integer'), smallDeviceSize: A('Integer'), mediumDeviceSize: A('Integer'), largeDeviceSize: A('Integer'), padding: A('String'), flexibility: A('String'), alignmentBump: A('String') },
    render: function (cmp, h) {
      var el = h.el('div', {});
      bindClass(h, el, function () {
        var sz = function (prefix, v) { return isEmpty(v) ? '' : prefix + 'size_' + v + '-of-12'; };
        var flex = toList(cmp.get('v.flexibility')).map(lower);
        var pad = lower(cmp.get('v.padding'));
        var bump = lower(cmp.get('v.alignmentBump'));
        return cx(
          flex.indexOf('auto') >= 0 && 'slds-col', flex.indexOf('shrink') >= 0 && 'slds-shrink', flex.indexOf('no-shrink') >= 0 && 'slds-shrink-none',
          flex.indexOf('grow') >= 0 && 'slds-grow', flex.indexOf('no-grow') >= 0 && 'slds-grow-none', flex.indexOf('no-flex') >= 0 && 'slds-no-flex',
          sz('slds-', cmp.get('v.size')), sz('slds-small-', cmp.get('v.smallDeviceSize')), sz('slds-medium-', cmp.get('v.mediumDeviceSize')), sz('slds-large-', cmp.get('v.largeDeviceSize')),
          pad && 'slds-p-' + pad.replace(/-(?=[^-]*$)/, '_'), bump && 'slds-col_bump-' + bump, cmp.get('v.class'));
      });
      el.appendChild(h.facet('v.body'));
      return el;
    },
  });

  // =====================================================================
  // lightning:helptext
  // =====================================================================
  def('lightning:helptext', {
    attributes: { content: A('String'), iconName: A('String', 'utility:info'), iconVariant: A('String'), alternativeText: A('String', 'Help') },
    render: function (cmp, h) {
      var w = helptextEl(h, function () { return cmp.get('v.content'); }, cmp.get('v.iconName'), cmp.get('v.alternativeText'));
      bindClass(h, w, function () { return cmp.get('v.class'); });
      return w;
    },
  });

  // =====================================================================
  // Formatted output
  // =====================================================================
  function linkifyInto(el, text) {
    var re = /((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)"'\]])|([\w.+-]+@[\w-]+\.[\w.-]+)/g;
    var s = str(text), last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) appendLines(el, s.slice(last, m.index));
      var a = document.createElement('a');
      a.textContent = m[0];
      a.href = m[1] ? (/^www\./i.test(m[1]) ? 'http://' + m[1] : m[1]) : 'mailto:' + m[2];
      if (m[1]) { a.target = '_blank'; a.rel = 'noopener'; }
      el.appendChild(a);
      last = re.lastIndex;
    }
    if (last < s.length) appendLines(el, s.slice(last));
  }
  function appendLines(el, text) {
    str(text).split('\n').forEach(function (line, i) { if (i) el.appendChild(document.createElement('br')); if (line) el.appendChild(document.createTextNode(line)); });
  }
  function sanitizeHtml(html) {
    var t = document.createElement('template');
    t.innerHTML = str(html);
    Array.prototype.forEach.call(t.content.querySelectorAll('script,iframe,object,embed'), function (n) { n.parentNode.removeChild(n); });
    Array.prototype.forEach.call(t.content.querySelectorAll('*'), function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name); });
    });
    return t.content;
  }
  function outputSpec(attrs, build) {
    attrs.value = attrs.value || A('Object');
    return {
      attributes: attrs,
      render: function (cmp, h) {
        var el = h.el('span', {});
        h.watch(function () { var o = {}; Object.keys(attrs).forEach(function (k) { o[k] = cmp.get('v.' + k); }); o['class'] = cmp.get('v.class'); return o; }, function (o) {
          clearNode(el);
          el.className = str(o['class']);
          build(el, o, h, cmp);
        });
        return el;
      },
    };
  }
  function toDateValue(v) {
    if (v === undefined || v === null || v === '') return null;
    if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return new Date(+v);
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00Z');
    return H.toDate(v);
  }
  function fmtDateTime(v, o) {
    var d = toDateValue(v);
    if (!d || isNaN(d.getTime())) return '';
    var opts = {};
    ['weekday', 'era', 'year', 'month', 'day', 'hour', 'minute', 'second', 'timeZoneName'].forEach(function (k) { if (o[k]) opts[k] = o[k]; });
    if (!Object.keys(opts).length) { opts.year = 'numeric'; opts.month = 'numeric'; opts.day = 'numeric'; }
    if (o.timeZone) opts.timeZone = o.timeZone;
    else if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) opts.timeZone = 'UTC';
    if (o.hour12 !== undefined && o.hour12 !== null && o.hour12 !== '') opts.hour12 = on(o.hour12);
    try { return new Intl.DateTimeFormat('en-US', opts).format(d); } catch (e) { delete opts.timeZone; try { return new Intl.DateTimeFormat('en-US', opts).format(d); } catch (e2) { return d.toLocaleString('en-US'); } }
  }
  H.fmtDateTime = fmtDateTime;
  function numberOpts(o) {
    var style = lower(o.style) || 'decimal';
    var opts = {};
    if (style === 'currency') { opts.style = 'currency'; opts.currency = o.currencyCode || 'USD'; opts.currencyDisplay = o.currencyDisplayAs || 'symbol'; }
    else if (style === 'percent') opts.style = 'percent';
    ['minimumIntegerDigits', 'minimumFractionDigits', 'maximumFractionDigits', 'minimumSignificantDigits', 'maximumSignificantDigits'].forEach(function (k) { if (!isEmpty(o[k])) opts[k] = +o[k]; });
    if (opts.minimumFractionDigits !== undefined && opts.maximumFractionDigits !== undefined && opts.maximumFractionDigits < opts.minimumFractionDigits) opts.maximumFractionDigits = opts.minimumFractionDigits;
    if (opts.minimumFractionDigits !== undefined && opts.maximumFractionDigits === undefined && style !== 'currency') opts.maximumFractionDigits = Math.max(opts.minimumFractionDigits, 3);
    if (style === 'percent-fixed') { opts.style = 'percent'; o = Object.assign({}, o, { value: Number(o.value) / 100 }); }
    return { opts: opts, value: o.value };
  }
  function fmtNum(v, o) {
    if (v === undefined || v === null || v === '' || isNaN(Number(v))) return '';
    var r = numberOpts(Object.assign({}, o, { value: v }));
    try { return new Intl.NumberFormat('en-US', r.opts).format(Number(r.value)); } catch (e) { return str(v); }
  }
  H.fmtNum = fmtNum;
  function fmtPhone(v) {
    var s = str(v), d = s.replace(/\D/g, '');
    if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
    if (d.length === 11 && d[0] === '1') return '+1 (' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7);
    return s;
  }

  def('lightning:formattedDateTime', outputSpec({ value: A('Object'), year: A('String'), month: A('String'), day: A('String'), hour: A('String'), minute: A('String'), second: A('String'), weekday: A('String'), era: A('String'), timeZone: A('String'), timeZoneName: A('String'), hour12: A('Boolean') }, function (el, o) {
    el.textContent = fmtDateTime(o.value, o);
  }));
  def('lightning:formattedTime', outputSpec({ value: A('String') }, function (el, o) {
    var m = /^(\d{1,2}):(\d{2})/.exec(str(o.value));
    if (!m) { el.textContent = str(o.value); return; }
    var hh = +m[1];
    el.textContent = (hh % 12 || 12) + ':' + m[2] + ' ' + (hh < 12 ? 'AM' : 'PM');
  }));
  def('lightning:formattedNumber', outputSpec({ value: A('Object'), style: A('String', 'decimal'), currencyCode: A('String'), currencyDisplayAs: A('String'), minimumIntegerDigits: A('Integer'), minimumFractionDigits: A('Integer'), maximumFractionDigits: A('Integer'), minimumSignificantDigits: A('Integer'), maximumSignificantDigits: A('Integer') }, function (el, o) {
    el.textContent = fmtNum(o.value, o);
  }));
  def('lightning:formattedText', outputSpec({ value: A('String'), linkify: A('Boolean') }, function (el, o) {
    if (on(o.linkify)) linkifyInto(el, o.value); else appendLines(el, o.value);
  }));
  def('lightning:formattedRichText', outputSpec({ value: A('String'), disableLinkify: A('Boolean') }, function (el, o) {
    el.classList.add('slds-rich-text-editor__output');
    el.appendChild(sanitizeHtml(o.value));
  }));
  def('lightning:formattedPhone', outputSpec({ value: A('String'), disabled: A('Boolean') }, function (el, o) {
    if (isEmpty(o.value)) return;
    if (on(o.disabled)) { el.textContent = fmtPhone(o.value); return; }
    el.appendChild(Object.assign(document.createElement('a'), { href: 'tel:' + str(o.value).replace(/[^\d+]/g, ''), textContent: fmtPhone(o.value) }));
  }));
  def('lightning:formattedEmail', outputSpec({ value: A('String'), label: A('String'), hideIcon: A('Boolean'), disabled: A('Boolean'), tabindex: A('Integer') }, function (el, o) {
    if (isEmpty(o.value)) return;
    if (on(o.disabled)) { el.textContent = str(o.label || o.value); return; }
    el.appendChild(Object.assign(document.createElement('a'), { href: 'mailto:' + str(o.value), textContent: str(o.label || o.value) }));
  }));
  def('lightning:formattedUrl', outputSpec({ value: A('String'), label: A('String'), target: A('String'), tooltip: A('String'), tabindex: A('Integer') }, function (el, o) {
    if (isEmpty(o.value)) return;
    var url = str(o.value);
    var a = document.createElement('a');
    a.href = /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(url) ? H.fixUrl(url) : 'http://' + url;
    a.textContent = str(o.label || o.value);
    if (o.target) a.target = o.target;
    if (o.tooltip) a.title = o.tooltip;
    el.appendChild(a);
  }));
  def('lightning:formattedName', outputSpec({ firstName: A('String'), middleName: A('String'), lastName: A('String'), salutation: A('String'), suffix: A('String'), informalName: A('String'), format: A('String', 'long') }, function (el, o) {
    var f = lower(o.format);
    var parts = f === 'short' ? [o.firstName, o.lastName] : f === 'medium' ? [o.firstName, o.middleName, o.lastName] : [o.salutation, o.firstName, o.middleName, o.lastName, o.suffix];
    el.textContent = parts.filter(function (x) { return !isEmpty(x); }).join(' ');
  }));
  def('lightning:formattedAddress', {
    attributes: { street: A('String'), city: A('String'), province: A('String'), country: A('String'), postalCode: A('String'), latitude: A('Decimal'), longitude: A('Decimal'), showStaticMap: A('Boolean'), disabled: A('Boolean') },
    render: function (cmp, h) {
      var el = h.el('div', {});
      h.watch(function () { return ['street', 'city', 'province', 'postalCode', 'country', 'disabled', 'class'].map(function (k) { return cmp.get('v.' + k); }); }, function (a) {
        clearNode(el);
        el.className = cx('slds-truncate', a[6]);
        var line2 = [a[1], [a[2], a[3]].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        var lines = [a[0], line2, a[4]].filter(function (x) { return !isEmpty(x); });
        if (!lines.length) return;
        var target = el;
        if (!on(a[5])) { target = h.el('a', { href: 'https://www.google.com/maps/place/' + encodeURIComponent(lines.join(' ')), target: '_blank', rel: 'noopener' }); el.appendChild(target); }
        lines.forEach(function (l) { target.appendChild(h.el('div', { class: 'slds-truncate', text: str(l) })); });
      });
      return el;
    },
  });
  def('lightning:formattedLocation', outputSpec({ latitude: A('Decimal'), longitude: A('Decimal') }, function (el, o) {
    if (isEmpty(o.latitude) || isEmpty(o.longitude)) return;
    var f = function (n, pos, neg) { n = Number(n); return Math.abs(n).toFixed(4) + '° ' + (n >= 0 ? pos : neg); };
    el.textContent = f(o.latitude, 'N', 'S') + ', ' + f(o.longitude, 'E', 'W');
  }));
  def('lightning:relativeDateTime', outputSpec({ value: A('Object') }, function (el, o) {
    var d = toDateValue(o.value);
    if (!d) return;
    var diff = (d.getTime() - Date.now()) / 1000;
    var units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
    var u = units.filter(function (x) { return Math.abs(diff) >= x[1]; })[0] || ['second', 1];
    try { el.textContent = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' }).format(Math.round(diff / u[1]), u[0]); } catch (e) { el.textContent = d.toLocaleString('en-US'); }
  }));
  def('lightning:clickToDial', outputSpec({ value: A('String'), recordId: A('String'), params: A('String') }, function (el, o) {
    if (isEmpty(o.value)) return;
    var a = document.createElement('a');
    a.href = 'javascript:void(0)';
    a.textContent = fmtPhone(o.value);
    a.addEventListener('click', function () { H.notice('Click to dial: ' + str(o.value)); });
    el.appendChild(a);
  }));

  // =====================================================================
  // lightning:badge / avatar / pill / tile
  // =====================================================================
  def('lightning:badge', {
    attributes: { label: A('String'), iconName: A('String'), iconPosition: A('String', 'left'), iconAlternativeText: A('String') },
    render: function (cmp, h) {
      var el = h.el('span', {});
      bindClass(h, el, function () { return cx('slds-badge', cmp.get('v.class')); });
      h.watch(function () { return [str(cmp.get('v.label')), cmp.get('v.iconName'), lower(cmp.get('v.iconPosition'))]; }, function (a) {
        clearNode(el);
        var icon = a[1] ? h.el('span', { class: cx('slds-badge__icon', a[2] === 'right' ? 'slds-badge__icon_right' : 'slds-badge__icon_left') }, [makeIcon({ iconName: a[1], size: 'xx-small', variant: 'inverse', extraClass: 'slds-current-color' })]) : null;
        if (icon && a[2] !== 'right') el.appendChild(icon);
        el.appendChild(document.createTextNode(a[0]));
        if (icon && a[2] === 'right') el.appendChild(icon);
      });
      return el;
    },
  });
  def('lightning:avatar', {
    attributes: { src: A('String'), alternativeText: A('String', 'Avatar'), initials: A('String'), fallbackIconName: A('String'), size: A('String', 'medium'), variant: A('String', 'square') },
    render: function (cmp, h) {
      var el = h.el('span', {});
      h.watch(function () { return ['src', 'alternativeText', 'initials', 'fallbackIconName', 'size', 'variant', 'class'].map(function (k) { return cmp.get('v.' + k); }); }, function (a) {
        clearNode(el);
        el.className = cx('slds-avatar', 'slds-avatar_' + (lower(a[4]) || 'medium'), lower(a[5]) === 'circle' && 'slds-avatar_circle', a[6]);
        var fallback = function () {
          clearNode(el);
          if (a[2]) el.appendChild(h.el('abbr', { class: cx('slds-avatar__initials', a[3] ? iconContainerClass(a[3]) : 'slds-icon-standard-user'), title: str(a[1]), text: str(a[2]) }));
          else el.appendChild(makeIcon({ iconName: a[3] || 'standard:user', alternativeText: a[1] }));
        };
        if (a[0]) {
          var img = h.el('img', { src: H.fixUrl(str(a[0])), alt: str(a[1]), title: str(a[1]) });
          img.addEventListener('error', fallback);
          el.appendChild(img);
        } else fallback();
      });
      return el;
    },
  });
  def('lightning:pill', {
    attributes: { label: A('String'), name: A('String'), href: A('String'), media: A('Aura.Component[]'), avatar: A('Object'), hasError: A('Boolean'), variant: A('String', 'link'), onremove: ACT, onclick: ACT },
    render: function (cmp, h) {
      var mediaBox = h.el('span', { class: 'slds-pill__icon_container' }, [h.facet('v.media')]);
      var labelBox = h.el('span', {});
      var remove = h.el('button', { class: 'slds-button slds-button_icon slds-button_icon slds-pill__remove', type: 'button', title: 'Remove' }, [btnIcon('utility:close'), assistive('Remove')]);
      var el = h.el('span', {}, [mediaBox, labelBox, remove]);
      bindClass(h, el, function () { var link = !!cmp.get('v.href') || lower(cmp.get('v.variant')) === 'link'; return cx('slds-pill', link && 'slds-pill_link', on(cmp.get('v.hasError')) && 'slds-has-error', cmp.get('v.class')); });
      h.watch(function () { return facetHasContent(cmp.get('v.media')); }, function (v) { show(mediaBox, v); });
      h.watch(function () { return [str(cmp.get('v.label')), cmp.get('v.href'), lower(cmp.get('v.variant'))]; }, function (a) {
        clearNode(labelBox);
        var lab = h.el('span', { class: 'slds-pill__label', title: a[0], text: a[0] });
        if (a[1] || a[2] === 'link') {
          var link = h.el('a', { href: a[1] ? H.fixUrl(a[1]) : 'javascript:void(0)', class: 'slds-pill__action', title: a[0] }, [lab]);
          link.addEventListener('click', function (e) { if (!cmp.get('v.href')) e.preventDefault(); h.fire('onclick', { name: cmp.get('v.name') }, e); });
          labelBox.appendChild(link);
        } else labelBox.appendChild(lab);
      });
      remove.addEventListener('click', function (e) { e.stopPropagation(); h.fire('onremove', { name: cmp.get('v.name') }, e); });
      return el;
    },
  });
  def('lightning:pillContainer', {
    attributes: { items: A('List'), label: A('String'), singleLine: A('Boolean'), variant: A('String'), onitemremove: ACT },
    render: function (cmp, h) {
      var ul = h.el('ul', { class: 'slds-listbox slds-listbox_horizontal', role: 'listbox' });
      var el = h.el('div', { class: 'slds-pill_container' }, [ul]);
      bindClass(h, el, function () { return cx('slds-pill_container', cmp.get('v.class')); });
      h.watch(function () { return cmp.get('v.items'); }, function (items) {
        clearNode(ul);
        (Array.isArray(items) ? items : []).forEach(function (it, i) {
          var rm = h.el('button', { class: 'slds-button slds-button_icon slds-pill__remove', type: 'button', title: 'Remove' }, [btnIcon('utility:close'), assistive('Remove')]);
          rm.addEventListener('click', function () { h.fire('onitemremove', { item: it, index: i }); });
          ul.appendChild(h.el('li', { class: 'slds-listbox-item', role: 'presentation' }, [h.el('span', { class: 'slds-pill', role: 'option' }, [h.el('span', { class: 'slds-pill__label', title: str(it && it.label), text: str(it && it.label) }), rm])]));
        });
      });
      return el;
    },
  });
  def('lightning:tile', {
    attributes: { label: A('String'), href: A('String'), media: A('Aura.Component[]'), body: A('Aura.Component[]'), actions: A('List'), onactiontriggered: ACT },
    render: function (cmp, h) {
      var figure = h.el('div', { class: 'slds-media__figure' }, [h.facet('v.media')]);
      var title = h.el('h3', { class: 'slds-tile__title slds-truncate' });
      var detail = h.el('div', { class: 'slds-tile__detail' }, [h.facet('v.body')]);
      var bodyBox = h.el('div', { class: 'slds-media__body' }, [title, detail]);
      var el = h.el('article', {}, [figure, bodyBox]);
      h.watch(function () { return facetHasContent(cmp.get('v.media')); }, function (m) { show(figure, m); el.classList.toggle('slds-media', m); });
      bindClass(h, el, function () { return cx('slds-tile', cmp.get('v.class')); });
      h.watch(function () { return [str(cmp.get('v.label')), cmp.get('v.href')]; }, function (a) {
        clearNode(title);
        title.title = a[0];
        title.appendChild(h.el('a', { href: a[1] ? H.fixUrl(a[1]) : 'javascript:void(0)', text: a[0] }));
      });
      return el;
    },
  });

  // =====================================================================
  // lightning:breadcrumbs / lightning:breadcrumb
  // =====================================================================
  def('lightning:breadcrumbs', {
    attributes: { body: A('Aura.Component[]') },
    render: function (cmp, h) {
      var ol = h.el('ol', { class: 'slds-breadcrumb slds-list_horizontal slds-wrap' }, [h.facet('v.body')]);
      var nav = h.el('nav', { role: 'navigation', 'aria-label': 'Breadcrumbs' }, [ol]);
      bindClass(h, nav, function () { return cmp.get('v.class'); });
      return nav;
    },
  });
  def('lightning:breadcrumb', {
    attributes: { label: A('String'), href: A('String'), name: A('String'), onclick: ACT },
    render: function (cmp, h) {
      var a = h.el('a', {}, [h.text('v.label')]);
      var li = h.el('li', { class: 'slds-breadcrumb__item' }, [a]);
      bindClass(h, li, function () { return cx('slds-breadcrumb__item', cmp.get('v.class')); });
      h.watch(function () { return cmp.get('v.href'); }, function (href) { a.href = href ? H.fixUrl(href) : 'javascript:void(0)'; });
      a.addEventListener('click', function (e) { if (!cmp.get('v.href')) e.preventDefault(); h.fire('onclick', { name: cmp.get('v.name') }, e); });
      return li;
    },
  });

  // =====================================================================
  // Children discovered from the rendered body.
  // A container renders its body into `box`, then scans box's direct children
  // for elements marked with `marker` whose __harnessCmp is the child component.
  // =====================================================================
  function watchChildren(cmp, box, marker, onChange) {
    var scan = function () {
      var list = [];
      Array.prototype.forEach.call(box.children, function (el) { if (el.hasAttribute(marker) && el.__harnessCmp && el.__harnessCmp.isValid()) list.push(el.__harnessCmp); });
      var old = H.untrack(function () { return cmp.get('v._hxKids'); }) || [];
      if (old.length !== list.length || old.some(function (c, i) { return c !== list[i]; })) { cmp.set('v._hxKids', list); H.scheduleFlush(); }
      if (onChange) onChange(list);
    };
    if (window.MutationObserver) {
      var mo = new MutationObserver(scan);
      mo.observe(box, { childList: true });
      (cmp._hxObservers = cmp._hxObservers || []).push(mo);
    }
    scan();
    return scan;
  }
  function disconnectObservers(cmp) { (cmp._hxObservers || []).forEach(function (m) { m.disconnect(); }); cmp._hxObservers = []; }

  // =====================================================================
  // lightning:tabset / lightning:tab
  // =====================================================================
  var TAB_CLASSES = {
    standard: { root: 'slds-tabs_default', nav: 'slds-tabs_default__nav', item: 'slds-tabs_default__item', link: 'slds-tabs_default__link', content: 'slds-tabs_default__content' },
    scoped: { root: 'slds-tabs_scoped', nav: 'slds-tabs_scoped__nav', item: 'slds-tabs_scoped__item', link: 'slds-tabs_scoped__link', content: 'slds-tabs_scoped__content' },
    vertical: { root: 'slds-vertical-tabs', nav: 'slds-vertical-tabs__nav', item: 'slds-vertical-tabs__nav-item', link: 'slds-vertical-tabs__link', content: 'slds-vertical-tabs__content' },
  };
  function tabId(t) { if (!t._hxTabId) t._hxTabId = uid('tab'); var id = H.untrack(function () { return t.get('v.id'); }); return isEmpty(id) ? t._hxTabId : String(id); }
  def('lightning:tabset', {
    attributes: { body: A('Aura.Component[]'), selectedTabId: A('String'), variant: A('String', 'default'), title: A('String'), onselect: ACT },
    render: function (cmp, h) {
      var nav = h.el('ul', { role: 'tablist' });
      var panels = h.el('div', { class: 'harness-tab-panels' }, [h.facet('v.body')]);
      var root = h.el('div', {}, [nav, panels]);
      var lastActive = null;
      function classes() { var v = lower(cmp.get('v.variant')); return TAB_CLASSES[v === 'scoped' || v === 'vertical' ? v : 'standard']; }
      bindClass(h, root, function () { var c = classes(); return cx(c.root, lower(cmp.get('v.variant')) === 'scoped' ? '' : '', cmp.get('v.class')); });
      h.watch(function () {
        var tabs = cmp.get('v._hxKids') || [];
        var info = tabs.map(function (t) { return { t: t, id: tabId(t), label: t.get('v.label'), title: t.get('v.title'), icon: t.get('v.iconName'), iconAlt: t.get('v.iconAssistiveText'), err: on(t.get('v.showErrorIndicator')), end: t.get('v.endIconName') }; });
        return { info: info, selected: cmp.get('v.selectedTabId'), c: classes() };
      }, function (s) {
        clearNode(nav);
        nav.className = s.c.nav;
        var sel = s.info.filter(function (x) { return x.id === str(s.selected); })[0] || s.info[0];
        s.info.forEach(function (x) {
          var active = x === sel;
          var link = h.el('a', { class: s.c.link, href: 'javascript:void(0)', role: 'tab', tabindex: active ? '0' : '-1', 'aria-selected': active ? 'true' : 'false', id: x.id + '__item' });
          if (x.icon) link.appendChild(h.el('span', { class: 'slds-tabs__left-icon' }, [makeIcon({ iconName: x.icon, size: 'small', alternativeText: x.iconAlt })]));
          var lr = new H.Region(x.t);
          lr.init(function () { lr.setValue(x.label); }).forEach(function (n) { link.appendChild(n); });
          if (x.err) link.appendChild(h.el('span', { class: 'slds-tabs__right-icon' }, [makeIcon({ iconName: 'utility:error', size: 'x-small', variant: 'error', alternativeText: 'Error' })]));
          if (x.end) link.appendChild(h.el('span', { class: 'slds-tabs__right-icon' }, [makeIcon({ iconName: x.end, size: 'x-small' })]));
          link.addEventListener('click', function (e) {
            e.preventDefault();
            if (x.id === str(cmp.get('v.selectedTabId')) && lastActive === x.t) return;
            cmp.set('v.selectedTabId', x.id);
          });
          var li = h.el('li', { class: cx(s.c.item, active && 'slds-is-active'), title: str(x.title || (typeof x.label === 'string' ? x.label : '')), role: 'presentation' }, [link]);
          nav.appendChild(li);
        });
        s.info.forEach(function (x) { if (x.t._hxPanel) { x.t._hxPanel.className = cx(s.c.content, x === sel ? 'slds-show' : 'slds-hide'); x.t._hxPanel.setAttribute('aria-labelledby', x.id + '__item'); } });
        if (sel && sel.t !== lastActive) {
          lastActive = sel.t;
          if (sel.t._hxActivate) sel.t._hxActivate();
          tk(sel.t).fire('onactive', {});
          if (!isEmpty(s.selected) || s.info.length) h.fire('onselect', { selectedTabId: sel.id });
          if (str(H.untrack(function () { return cmp.get('v.selectedTabId'); })) !== sel.id) cmp.set('v.selectedTabId', sel.id);
        }
      });
      watchChildren(cmp, panels, 'data-harness-tab');
      return root;
    },
    unrender: disconnectObservers,
  });
  def('lightning:tab', {
    attributes: { body: A('Aura.Component[]'), label: A('Object'), title: A('String'), id: A('String'), iconName: A('String'), iconAssistiveText: A('String'), showErrorIndicator: A('Boolean'), endIconName: A('String'), endIconAlternativeText: A('String'), onactive: ACT },
    render: function (cmp, h) {
      var panel = h.el('section', { role: 'tabpanel', class: 'slds-tabs_default__content slds-hide', 'data-harness-tab': '' });
      panel.__harnessCmp = cmp;
      cmp._hxPanel = panel;
      var loaded = false;
      cmp._hxActivate = function () { if (!loaded) { loaded = true; panel.appendChild(h.facet('v.body')); } };
      return panel;
    },
    unrender: function (cmp) { cmp._hxPanel = null; },
  });

  // =====================================================================
  // lightning:accordion / lightning:accordionSection
  // =====================================================================
  def('lightning:accordion', {
    attributes: { body: A('Aura.Component[]'), activeSectionName: A('Object'), allowMultipleSectionsOpen: A('Boolean'), onsectiontoggle: ACT },
    render: function (cmp, h) {
      var ul = h.el('ul', { 'data-harness-accordion': '' }, [h.facet('v.body')]);
      bindClass(h, ul, function () { return cx('slds-accordion', cmp.get('v.class')); });
      ul.__harnessCmp = cmp;
      watchChildren(cmp, ul, 'data-harness-section');
      return ul;
    },
    unrender: disconnectObservers,
  });
  function accordionOpen(acc) {
    var kids = acc.get('v._hxKids') || [];
    var active = acc.get('v.activeSectionName');
    var names = toList(active).map(String);
    if (active === undefined || active === null) names = kids.length ? [sectionName(kids[0])] : [];
    return names;
  }
  function sectionName(s) { if (!s._hxName) s._hxName = uid('section'); var n = H.untrack(function () { return s.get('v.name'); }); return isEmpty(n) ? s._hxName : String(n); }
  def('lightning:accordionSection', {
    attributes: { body: A('Aura.Component[]'), label: A('String'), name: A('String'), title: A('String'), actions: A('Aura.Component[]') },
    render: function (cmp, h) {
      var cid = uid('acc');
      var btn = h.el('button', { class: 'slds-button slds-button_reset slds-accordion__summary-action', type: 'button', 'aria-controls': cid, 'aria-expanded': 'false' }, [
        btnIcon('utility:switch', 'slds-accordion__summary-action-icon slds-button__icon slds-button__icon_left'),
        h.el('span', { class: 'slds-accordion__summary-content' }, [h.text('v.label')]),
      ]);
      h.watch(function () { return cmp.get('v.title') || cmp.get('v.label'); }, function (t) { btn.title = str(t); });
      var actions = h.el('div', { class: 'slds-shrink-none' }, [h.facet('v.actions')]);
      var section = h.el('section', { class: 'slds-accordion__section' }, [
        h.el('div', { class: 'slds-accordion__summary' }, [h.el('h2', { class: 'slds-accordion__summary-heading' }, [btn]), actions]),
        h.el('div', { class: 'slds-accordion__content', id: cid }, [h.facet('v.body')]),
      ]);
      h.watch(function () { return facetHasContent(cmp.get('v.actions')); }, function (v) { show(actions, v); });
      var li = h.el('li', { 'data-harness-section': '' }, [section]);
      bindClass(h, li, function () { return cx('slds-accordion__list-item', cmp.get('v.class')); });
      li.__harnessCmp = cmp;
      cmp._hxSection = section;
      cmp._hxBtn = btn;
      btn.addEventListener('click', function () {
        var accEl = li.parentNode && li.closest('[data-harness-accordion]');
        var acc = accEl && accEl.__harnessCmp;
        var me = sectionName(cmp);
        if (!acc) { section.classList.toggle('slds-is-open'); return; }
        var names = accordionOpen(acc);
        var multi = on(acc.get('v.allowMultipleSectionsOpen'));
        var isOpen = names.indexOf(me) >= 0;
        var next = multi ? (isOpen ? names.filter(function (n) { return n !== me; }) : names.concat([me])) : (isOpen ? [] : [me]);
        acc.set('v.activeSectionName', multi ? next : (next[0] || ''));
        tk(acc).fire('onsectiontoggle', { openSections: next });
      });
      return li;
    },
    afterRender: function (cmp) {
      var li = cmp._hxSection && cmp._hxSection.parentNode;
      var accEl = li && li.closest && li.closest('[data-harness-accordion]');
      var acc = accEl && accEl.__harnessCmp;
      var section = cmp._hxSection, btn = cmp._hxBtn;
      if (!acc) return;
      tk(cmp).watch(function () { return accordionOpen(acc).indexOf(sectionName(cmp)) >= 0; }, function (open) {
        section.classList.toggle('slds-is-open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    },
  });

  // =====================================================================
  // lightning:progressIndicator / lightning:progressStep
  // =====================================================================
  def('lightning:progressIndicator', {
    attributes: { body: A('Aura.Component[]'), currentStep: A('String'), type: A('String', 'base'), variant: A('String', 'base'), hasError: A('Boolean') },
    render: function (cmp, h) {
      var isPath = lower(cmp.get('v.type')) === 'path';
      var list = h.el(isPath ? 'ul' : 'ol', { class: isPath ? 'slds-path__nav' : 'slds-progress__list', role: isPath ? 'listbox' : null }, [h.facet('v.body')]);
      var root, bar = null;
      if (isPath) {
        root = h.el('div', {}, [h.el('div', { class: 'slds-grid slds-path__track' }, [h.el('div', { class: 'slds-grid slds-path__scroller-container' }, [h.el('div', { class: 'slds-path__scroller' }, [h.el('div', { class: 'slds-path__scroller_inner' }, [list])])])])]);
        bindClass(h, root, function () { return cx('slds-path', cmp.get('v.class')); });
      } else {
        bar = h.el('span', { class: 'slds-progress-bar__value', style: { width: '0%' } });
        root = h.el('div', {}, [list, h.el('div', { class: 'slds-progress-bar slds-progress-bar_x-small', 'aria-valuemin': '0', 'aria-valuemax': '100', role: 'progressbar' }, [bar])]);
        bindClass(h, root, function () { return cx('slds-progress', lower(cmp.get('v.variant')) === 'shaded' && 'slds-progress_shade', cmp.get('v.class')); });
      }
      h.watch(function () {
        var steps = cmp.get('v._hxKids') || [];
        return { steps: steps.map(function (s) { return { s: s, label: str(s.get('v.label')), value: str(s.get('v.value')) }; }), current: str(cmp.get('v.currentStep')), err: on(cmp.get('v.hasError')) };
      }, function (st) {
        var idx = -1;
        st.steps.forEach(function (x, i) { if (x.value === st.current) idx = i; });
        st.steps.forEach(function (x, i) {
          var li = x.s._hxLi;
          if (!li) return;
          var done = idx >= 0 && i < idx, active = i === idx;
          clearNode(li);
          if (isPath) {
            li.className = cx('slds-path__item', done && 'slds-is-complete', active && 'slds-is-current slds-is-active', !done && !active && 'slds-is-incomplete', active && st.err && 'slds-has-error');
            li.setAttribute('role', 'presentation');
            var link = h.el('a', { class: 'slds-path__link', href: 'javascript:void(0)', role: 'option', 'aria-selected': active ? 'true' : 'false', tabindex: active ? '0' : '-1' }, [
              h.el('span', { class: 'slds-path__stage' }, [H.sldsIcon('utility:check', { svgClass: 'slds-icon slds-icon_x-small' }), assistive(done ? 'Stage Complete' : active ? 'Current Stage:' : '')]),
              h.el('span', { class: 'slds-path__title', text: x.label }),
            ]);
            link.addEventListener('click', function (e) { e.preventDefault(); tk(x.s).fire('onstepfocus', { index: i }, e); });
            li.appendChild(link);
          } else {
            li.className = cx('slds-progress__item', done && 'slds-is-completed', active && 'slds-is-active', active && st.err && 'slds-has-error');
            var marker;
            if (done || (active && st.err)) {
              marker = h.el('button', { class: 'slds-button slds-button_icon slds-progress__marker slds-progress__marker_icon', type: 'button', title: x.label }, [btnIcon(active && st.err ? 'utility:error' : 'utility:success'), assistive(x.label + (done ? ' - Completed' : ' - Error'))]);
            } else {
              marker = h.el('button', { class: 'slds-button slds-progress__marker', type: 'button', title: x.label }, [assistive(x.label + (active ? ' - Active' : ''))]);
            }
            marker.addEventListener('click', function (e) { tk(x.s).fire('onstepfocus', { index: i }, e); });
            marker.addEventListener('mouseenter', function (e) { tk(x.s).fire('onstepmouseenter', { index: i }, e); });
            marker.addEventListener('mouseleave', function (e) { tk(x.s).fire('onstepmouseleave', { index: i }, e); });
            li.appendChild(marker);
          }
        });
        if (bar) {
          var pct = st.steps.length > 1 && idx > 0 ? Math.round(idx / (st.steps.length - 1) * 100) : 0;
          bar.style.width = pct + '%';
          bar.parentNode.setAttribute('aria-valuenow', String(pct));
        }
      });
      watchChildren(cmp, list, 'data-harness-step');
      return root;
    },
    unrender: disconnectObservers,
  });
  def('lightning:progressStep', {
    attributes: { label: A('String'), value: A('String'), onstepfocus: ACT, onstepblur: ACT, onstepmouseenter: ACT, onstepmouseleave: ACT },
    render: function (cmp, h) {
      var li = h.el('li', { 'data-harness-step': '', class: 'slds-progress__item' });
      li.__harnessCmp = cmp;
      cmp._hxLi = li;
      return li;
    },
  });

  // =====================================================================
  // lightning:path (record path, simplified from the picklist values)
  // =====================================================================
  def('lightning:path', {
    attributes: { recordId: A('String'), variant: A('String'), hideUpdateButton: A('Boolean'), onselect: ACT },
    render: function (cmp, h) {
      var ul = h.el('ul', { class: 'slds-path__nav', role: 'listbox' });
      var root = h.el('div', { class: cx('slds-path', cmp.get('v.class')) }, [h.el('div', { class: 'slds-grid slds-path__track' }, [h.el('div', { class: 'slds-grid slds-path__scroller-container' }, [h.el('div', { class: 'slds-path__scroller' }, [h.el('div', { class: 'slds-path__scroller_inner' }, [ul])])])])]);
      var obj = H.CFG.query.objectApiName || 'Opportunity';
      loadObject(obj).then(function (info) {
        var f = (info.fields || []).filter(function (x) { return /^(StageName|Status)$/i.test(x.name) && x.values && x.values.length; })[0];
        var values = f ? f.values : [{ label: 'Step 1', value: '1' }, { label: 'Step 2', value: '2' }, { label: 'Step 3', value: '3' }];
        values.forEach(function (v, i) {
          var a = h.el('a', { class: 'slds-path__link', href: 'javascript:void(0)', role: 'option' }, [h.el('span', { class: 'slds-path__stage' }, [H.sldsIcon('utility:check', { svgClass: 'slds-icon slds-icon_x-small' })]), h.el('span', { class: 'slds-path__title', text: str(v.label) })]);
          a.addEventListener('click', function () { h.fire('onselect', { detail: { value: v.value } }); });
          ul.appendChild(h.el('li', { class: cx('slds-path__item', i === 0 ? 'slds-is-current slds-is-active' : 'slds-is-incomplete'), role: 'presentation' }, [a]));
        });
      });
      return root;
    },
  });

  // =====================================================================
  // lightning:verticalNavigation and items
  // =====================================================================
  def('lightning:verticalNavigation', {
    attributes: { body: A('Aura.Component[]'), selectedItem: A('String'), compact: A('Boolean'), shaded: A('Boolean'), ariaLabel: A('String'), onselect: ACT, onbeforeselect: ACT },
    render: function (cmp, h) {
      var nav = h.el('nav', { 'data-harness-vnav': '' }, [h.facet('v.body')]);
      nav.__harnessCmp = cmp;
      bindClass(h, nav, function () { return cx('slds-nav-vertical', on(cmp.get('v.compact')) && 'slds-nav-vertical_compact', on(cmp.get('v.shaded')) && 'slds-nav-vertical_shade', cmp.get('v.class')); });
      h.watch(function () { return cmp.get('v.ariaLabel'); }, function (l) { setProp(nav, 'aria-label', l); });
      return nav;
    },
  });
  def('lightning:verticalNavigationSection', {
    attributes: { body: A('Aura.Component[]'), label: A('String') },
    render: function (cmp, h) {
      var id = uid('vnav');
      var el = h.el('div', {}, [h.el('h2', { class: 'slds-nav-vertical__title', id: id }, [h.text('v.label')]), h.el('ul', { 'aria-describedby': id }, [h.facet('v.body')])]);
      bindClass(h, el, function () { return cx('slds-nav-vertical__section', cmp.get('v.class')); });
      return el;
    },
  });
  function vnavItemSpec(kind) {
    return {
      attributes: { label: A('String'), name: A('String'), href: A('String'), iconName: A('String'), badgeCount: A('Integer'), assistiveText: A('String') },
      render: function (cmp, h) {
        var a = h.el('a', { class: 'slds-nav-vertical__action' });
        var li = h.el('li', {}, [a]);
        cmp._hxLi = li; cmp._hxA = a;
        h.watch(function () { return [str(cmp.get('v.label')), cmp.get('v.iconName'), cmp.get('v.badgeCount'), cmp.get('v.href'), cmp.get('v.assistiveText')]; }, function (s) {
          clearNode(a);
          a.href = s[3] ? H.fixUrl(s[3]) : 'javascript:void(0)';
          if (kind === 'icon' && s[1]) a.appendChild(makeIcon({ iconName: s[1], size: 'x-small', extraClass: 'slds-line-height_reset slds-m-right_x-small' }));
          a.appendChild(document.createTextNode(s[0]));
          if (kind === 'badge' && !isEmpty(s[2])) a.appendChild(h.el('span', { class: 'slds-badge slds-col_bump-left' }, [assistive('('), str(s[2]), assistive(s[4] || 'New Items') ]));
        });
        a.addEventListener('click', function (e) {
          var navEl = li.closest('[data-harness-vnav]');
          var nav = navEl && navEl.__harnessCmp;
          if (!cmp.get('v.href')) e.preventDefault();
          if (!nav) return;
          var ev = tk(nav).fire('onbeforeselect', { name: cmp.get('v.name') });
          if (ev.isDefaultPrevented()) return;
          nav.set('v.selectedItem', cmp.get('v.name'));
          tk(nav).fire('onselect', { name: cmp.get('v.name') });
        });
        return li;
      },
      afterRender: function (cmp) {
        var li = cmp._hxLi;
        var navEl = li && li.closest && li.closest('[data-harness-vnav]');
        var nav = navEl && navEl.__harnessCmp;
        var h = tk(cmp);
        h.watch(function () { return { active: !!nav && !isEmpty(cmp.get('v.name')) && str(nav.get('v.selectedItem')) === str(cmp.get('v.name')), cls: cmp.get('v.class') }; }, function (s) {
          li.className = cx('slds-nav-vertical__item', s.active && 'slds-is-active', s.cls);
          if (s.active) cmp._hxA.setAttribute('aria-current', 'page'); else cmp._hxA.removeAttribute('aria-current');
        });
      },
    };
  }
  def('lightning:verticalNavigationItem', vnavItemSpec('plain'));
  def('lightning:verticalNavigationItemIcon', vnavItemSpec('icon'));
  def('lightning:verticalNavigationItemBadge', vnavItemSpec('badge'));
  def('lightning:verticalNavigationOverflow', {
    attributes: { body: A('Aura.Component[]') },
    render: function (cmp, h) { return h.el('div', { class: 'slds-nav-vertical__overflow' }, [h.facet('v.body')]); },
  });

  // =====================================================================
  // lightning:carousel / lightning:carouselImage
  // =====================================================================
  def('lightning:carousel', {
    attributes: { body: A('Aura.Component[]'), disableAutoScroll: A('Boolean'), disableAutoRefresh: A('Boolean'), scrollDuration: A('Integer', '5'), assistiveText: A('String', 'Autoplay') },
    render: function (cmp, h) {
      var panels = h.el('div', { class: 'slds-carousel__panels harness-carousel-panels' }, [h.facet('v.body')]);
      var indicators = h.el('ul', { class: 'slds-carousel__indicators', role: 'tablist' });
      var root = h.el('div', {}, [h.el('div', { class: 'slds-carousel__stage' }, [panels, indicators])]);
      bindClass(h, root, function () { return cx('slds-carousel', cmp.get('v.class')); });
      var idx = 0, timer = null;
      function go(i) {
        var n = (cmp.get('v._hxKids') || []).length;
        if (!n) return;
        idx = ((i % n) + n) % n;
        panels.style.transform = 'translateX(-' + (idx * 100) + '%)';
        Array.prototype.forEach.call(indicators.querySelectorAll('a'), function (a, k) { a.classList.toggle('slds-is-active', k === idx); a.setAttribute('aria-selected', k === idx ? 'true' : 'false'); });
      }
      h.watch(function () { return (cmp.get('v._hxKids') || []).length; }, function (n) {
        clearNode(indicators);
        for (var i = 0; i < n; i++) {
          (function (k) {
            var a = h.el('a', { class: 'slds-carousel__indicator-action', href: 'javascript:void(0)', role: 'tab' }, [assistive('Show slide ' + (k + 1))]);
            a.addEventListener('click', function (e) { e.preventDefault(); stop(); go(k); });
            indicators.appendChild(h.el('li', { class: 'slds-carousel__indicator', role: 'presentation' }, [a]));
          })(i);
        }
        go(idx);
      });
      function stop() { if (timer) clearInterval(timer); timer = null; }
      cmp._hxStop = stop;
      if (!on(cmp.get('v.disableAutoScroll'))) timer = setInterval(function () { if (!root.isConnected) return; go(idx + 1); }, Math.max(1, +cmp.get('v.scrollDuration') || 5) * 1000);
      watchChildren(cmp, panels, 'data-harness-slide');
      return root;
    },
    unrender: function (cmp) { if (cmp._hxStop) cmp._hxStop(); disconnectObservers(cmp); },
  });
  def('lightning:carouselImage', {
    attributes: { src: A('String'), header: A('String'), description: A('String'), alternativeText: A('String'), href: A('String') },
    render: function (cmp, h) {
      var img = h.el('img', {});
      var a = h.el('a', { class: 'slds-carousel__panel-action slds-text-link_reset' }, [
        h.el('div', { class: 'slds-carousel__image' }, [img]),
        h.el('div', { class: 'slds-carousel__content' }, [h.el('h2', { class: 'slds-carousel__content-title' }, [h.text('v.header')]), h.el('p', {}, [h.text('v.description')])]),
      ]);
      h.watch(function () { return [cmp.get('v.src'), cmp.get('v.alternativeText'), cmp.get('v.href')]; }, function (s) { img.src = H.fixUrl(str(s[0])); img.alt = str(s[1]); a.href = s[2] ? H.fixUrl(s[2]) : 'javascript:void(0)'; });
      var el = h.el('div', { class: 'slds-carousel__panel', role: 'tabpanel', 'data-harness-slide': '' }, [a]);
      el.__harnessCmp = cmp;
      return el;
    },
  });

  // =====================================================================
  // lightning:fileCard / lightning:fileUpload
  // =====================================================================
  def('lightning:fileCard', {
    attributes: { fileId: A('String'), description: A('String'), hideDescription: A('Boolean') },
    render: function (cmp, h) {
      var text = h.el('span', { class: 'slds-file__text slds-truncate' });
      var caption = h.el('figcaption', { class: 'slds-file__title slds-file__title_card' }, [h.el('div', { class: 'slds-media slds-media_small slds-media_center' }, [
        h.el('div', { class: 'slds-media__figure slds-line-height_reset' }, [makeIcon({ iconName: 'doctype:attachment', size: 'x-small' })]),
        h.el('div', { class: 'slds-media__body' }, [text]),
      ])]);
      var crop = h.el('a', { href: 'javascript:void(0)', class: 'slds-file__crop' }, [h.el('span', { class: 'slds-file__icon slds-icon_container', title: 'attachment' }, [H.sldsIcon('doctype:attachment', { svgClass: 'slds-icon' })]), assistive('Preview:')]);
      crop.addEventListener('click', function (e) { e.preventDefault(); H.notice('Preview file: ' + str(cmp.get('v.fileId'))); });
      var el = h.el('div', {}, [h.el('figure', {}, [crop, caption])]);
      bindClass(h, el, function () { return cx('slds-file slds-file_card slds-has-title', cmp.get('v.class')); });
      h.watch(function () { return [cmp.get('v.description'), cmp.get('v.fileId'), on(cmp.get('v.hideDescription'))]; }, function (s) { setText(text, s[0] || s[1] || 'File'); text.title = str(s[0] || s[1]); show(caption, !s[2]); });
      return el;
    },
  });
  def('lightning:fileUpload', {
    attributes: { label: A('String'), name: A('String'), recordId: A('String'), accept: A('Object'), multiple: A('Boolean'), disabled: A('Boolean'), variant: A('String'), fileFieldName: A('String'), fileFieldValue: A('String'), onuploadfinished: ACT },
    render: function (cmp, h) {
      var shell = formShell(cmp, h, { id: uid('upload'), labelTag: 'span' });
      var fs = fileSelector(cmp, h, function (files) {
        var list = Array.prototype.map.call(files || [], function (f, i) { return { name: f.name, documentId: '069000000000' + pad2(i + 1) + 'AAA', contentVersionId: '068000000000' + pad2(i + 1) + 'AAA', contentBodyId: '05T000000000' + pad2(i + 1) + 'AAA', mimeType: f.type }; });
        if (!list.length) return;
        H.notice('Uploaded ' + list.length + ' file(s) (sample, nothing was sent)');
        setTimeout(function () { if (cmp.isValid()) h.fire('onuploadfinished', { files: list }); }, 300);
      });
      shell.control.appendChild(fs.el);
      return shell.root;
    },
  });

  // =====================================================================
  // Placeholders: lightning:map, lightning:listView, lightning:flow, lightning:container
  // =====================================================================
  function placeholderBox(h, cmp, textFn) {
    var el = h.el('div', {});
    bindClass(h, el, function () { return cx('harness-placeholder-box', cmp.get('v.class')); });
    h.watch(textFn, function (t) { setText(el, t); });
    return el;
  }
  def('lightning:map', {
    attributes: { mapMarkers: A('List'), zoomLevel: A('Integer'), center: A('Object'), markersTitle: A('String'), showFooter: A('Boolean'), listView: A('String'), selectedMarkerValue: A('String'), onmarkerselect: ACT },
    render: function (cmp, h) {
      var el = h.el('div', {});
      bindClass(h, el, function () { return cx('harness-placeholder-box', cmp.get('v.class')); });
      h.watch(function () { return cmp.get('v.mapMarkers'); }, function (m) {
        clearNode(el);
        m = Array.isArray(m) ? m : [];
        el.appendChild(h.el('div', { class: 'slds-text-title_bold', text: 'Map (' + m.length + ' marker' + (m.length === 1 ? '' : 's') + ')' }));
        var ul = h.el('ul', { class: 'slds-m-top_x-small' });
        m.forEach(function (mk) {
          var loc = mk && mk.location || {};
          var where = [loc.Street, loc.City, loc.State, loc.Country].filter(Boolean).join(', ') || (loc.Latitude !== undefined ? loc.Latitude + ', ' + loc.Longitude : '');
          var li = h.el('li', { text: str(mk && mk.title) + (where ? ' — ' + where : '') });
          li.style.cursor = 'pointer';
          li.addEventListener('click', function () { cmp.set('v.selectedMarkerValue', mk.value); h.fire('onmarkerselect', { selectedMarkerValue: mk.value }); });
          ul.appendChild(li);
        });
        el.appendChild(ul);
      });
      return el;
    },
  });
  def('lightning:listView', {
    attributes: { objectApiName: A('String'), listName: A('String'), rows: A('Integer'), showActionBar: A('Boolean'), enableInlineEdit: A('Boolean'), showRowLevelActions: A('Boolean'), showSearchBar: A('Boolean') },
    render: function (cmp, h) { return placeholderBox(h, cmp, function () { return 'List view: ' + str(cmp.get('v.objectApiName')) + (cmp.get('v.listName') ? ' / ' + cmp.get('v.listName') : ''); }); },
  });
  def('lightning:flow', {
    attributes: { onstatuschange: ACT, flowName: A('String') },
    render: function (cmp, h) { return placeholderBox(h, cmp, function () { return 'Flow: ' + (str(cmp.get('v.flowName')) || '(not started)'); }); },
    methods: {
      startFlow: function (cmp, flowName, inputVariables) {
        cmp.set('v.flowName', flowName);
        H.notice('Start flow: ' + str(flowName));
        H.post({ type: 'flow', name: str(flowName), inputs: inputVariables || [] });
        setTimeout(function () { if (cmp.isValid()) tk(cmp).fire('onstatuschange', { status: 'STARTED', flowTitle: str(flowName), outputVariables: [] }); }, 50);
      },
      resumeFlow: function (cmp, id) { H.notice('Resume flow: ' + str(id)); },
    },
  });
  def('lightning:container', {
    attributes: { src: A('String'), alternativeText: A('String'), onmessage: ACT, onerror: ACT },
    render: function (cmp, h) {
      var f = h.el('iframe', { style: { width: '100%', border: '0', minHeight: '10rem' } });
      h.watch(function () { return cmp.get('v.src'); }, function (s) { f.src = H.fixUrl(str(s)); });
      return f;
    },
    methods: { message: function () {} },
  });

  // =====================================================================
  // Floating menu (row actions in tables): appended to document.body
  // =====================================================================
  var openFloat = null;
  function closeFloatMenu() { if (openFloat) { openFloat.close(); openFloat = null; } }
  function floatMenu(anchor, items, onPick) {
    closeFloatMenu();
    var ul = document.createElement('ul');
    ul.className = 'slds-dropdown__list';
    ul.setAttribute('role', 'menu');
    var box = document.createElement('div');
    box.className = 'slds-dropdown slds-dropdown_actions slds-dropdown_right harness-float-menu';
    box.appendChild(ul);
    function render(list) {
      clearNode(ul);
      if (!list) { var sp = document.createElement('li'); sp.style.position = 'relative'; sp.style.height = '2.5rem'; sp.appendChild(spinnerEl('small', 'brand', 'Loading')); ul.appendChild(sp); return; }
      if (!list.length) { var none = document.createElement('li'); none.className = 'slds-dropdown__item'; none.innerHTML = '<span class="slds-p-horizontal_small slds-text-color_weak">No actions available</span>'; ul.appendChild(none); return; }
      list.forEach(function (it) {
        var a = document.createElement('a');
        a.href = 'javascript:void(0)';
        a.setAttribute('role', 'menuitem');
        if (it.disabled) a.setAttribute('aria-disabled', 'true');
        var t = document.createElement('span');
        t.className = 'slds-truncate';
        t.title = str(it.label);
        if (it.iconName) t.appendChild(H.sldsIcon(it.iconName, { svgClass: 'slds-icon slds-icon_x-small slds-icon-text-default slds-m-right_x-small' }));
        t.appendChild(document.createTextNode(str(it.label)));
        a.appendChild(t);
        a.addEventListener('click', function (e) { e.preventDefault(); if (it.disabled) return; closeFloatMenu(); onPick(it); });
        var li = document.createElement('li');
        li.className = 'slds-dropdown__item';
        li.setAttribute('role', 'presentation');
        li.appendChild(a);
        ul.appendChild(li);
      });
    }
    render(typeof items === 'function' ? null : items);
    document.body.appendChild(box);
    var r = anchor.getBoundingClientRect();
    box.style.top = (r.bottom + 2) + 'px';
    box.style.left = Math.max(4, r.right - Math.max(box.offsetWidth, 160)) + 'px';
    box.style.right = 'auto';
    var release = outsideCloser(box, closeFloatMenu);
    var onScroll = function () { closeFloatMenu(); };
    window.addEventListener('scroll', onScroll, true);
    openFloat = { close: function () { release(); window.removeEventListener('scroll', onScroll, true); if (box.parentNode) box.parentNode.removeChild(box); } };
    if (typeof items === 'function') { try { items(function (list) { render(Array.isArray(list) ? list : []); H.scheduleFlush(); }); } catch (e) { H.reportError(e, 'rowActions'); render([]); } }
  }

  // =====================================================================
  // lightning:datatable
  // =====================================================================
  var RIGHT_TYPES = { number: 1, currency: 1, percent: 1 };
  function cellContent(h, col, row, emit) {
    var type = lower(col.type) || 'text';
    var ta = col.typeAttributes || {};
    var v = row ? row[col.fieldName] : undefined;
    var t = function (x) { return fromRow(x, row); };
    var wrap = function (node, title) { var d = h.el('div', { class: col.wrapText ? 'slds-cell-wrap' : 'slds-truncate', title: title === undefined ? '' : str(title) }); if (node !== null && node !== undefined) d.appendChild(typeof node === 'string' ? document.createTextNode(node) : node); return d; };
    switch (type) {
      case 'number': case 'currency': case 'percent': {
        var o = { style: type === 'number' ? 'decimal' : type, currencyCode: t(ta.currencyCode), currencyDisplayAs: t(ta.currencyDisplayAs), minimumIntegerDigits: t(ta.minimumIntegerDigits), minimumFractionDigits: t(ta.minimumFractionDigits), maximumFractionDigits: t(ta.maximumFractionDigits), minimumSignificantDigits: t(ta.minimumSignificantDigits), maximumSignificantDigits: t(ta.maximumSignificantDigits) };
        var s = fmtNum(v, o);
        return wrap(s, s);
      }
      case 'date': case 'date-local': {
        var opts = {};
        Object.keys(ta).forEach(function (k) { opts[k] = t(ta[k]); });
        if (type === 'date-local') { if (!opts.month) { opts.month = 'short'; opts.day = 'numeric'; opts.year = 'numeric'; } opts.timeZone = 'UTC'; }
        var ds = fmtDateTime(v, opts);
        return wrap(ds, ds);
      }
      case 'email': return isEmpty(v) ? wrap('') : wrap(h.el('a', { href: 'mailto:' + str(v), text: str(v) }), v);
      case 'phone': return isEmpty(v) ? wrap('') : wrap(h.el('a', { href: 'tel:' + str(v).replace(/[^\d+]/g, ''), text: fmtPhone(v) }), v);
      case 'url': {
        if (isEmpty(v)) return wrap('');
        var label = t(ta.label);
        var url = str(v);
        var a = h.el('a', { href: /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(url) ? H.fixUrl(url) : 'http://' + url, target: t(ta.target) || null, title: str(t(ta.tooltip) || label || v), text: str(isEmpty(label) ? v : label) });
        if (!/^https?:/i.test(url) && url.charAt(0) !== '/') a.addEventListener('click', function (e) { e.preventDefault(); H.notice('Open link: ' + url); });
        return wrap(a);
      }
      case 'boolean': return wrap(on(v) ? H.sldsIcon('utility:check', { svgClass: 'slds-icon slds-icon-text-default slds-icon_x-small' }) : null);
      case 'button': {
        var bv = lower(t(ta.variant)) || 'neutral';
        var b = h.el('button', { type: 'button', class: cx('slds-button', BUTTON_VARIANTS[bv] === undefined ? 'slds-button_neutral' : BUTTON_VARIANTS[bv]), title: str(t(ta.title) || t(ta.label)), disabled: !!on(t(ta.disabled)) });
        var bi = t(ta.iconName), bl = str(t(ta.label));
        if (bi) b.appendChild(btnIcon(bi, cx('slds-button__icon', bl && (lower(t(ta.iconPosition)) === 'right' ? 'slds-button__icon_right' : 'slds-button__icon_left'))));
        if (bl) { if (bi && lower(t(ta.iconPosition)) === 'right') b.insertBefore(document.createTextNode(bl), b.firstChild); else b.appendChild(document.createTextNode(bl)); }
        b.addEventListener('click', function () { emit({ label: bl, name: t(ta.name) }); });
        return h.el('div', {}, [b]);
      }
      case 'button-icon': {
        var c = buttonIconClasses(t(ta.variant) || 'border', t(ta.size));
        var bb = h.el('button', { type: 'button', class: cx(c.btn, t(ta.class)), title: str(t(ta.title) || t(ta.alternativeText)), disabled: !!on(t(ta.disabled)) }, [btnIcon(t(ta.iconName) || 'utility:info', c.svg), assistive(t(ta.alternativeText))]);
        bb.addEventListener('click', function () { emit({ name: t(ta.name), iconName: t(ta.iconName) }); });
        return h.el('div', {}, [bb]);
      }
      case 'action': {
        var ab = h.el('button', { type: 'button', class: 'slds-button slds-button_icon slds-button_icon-border-filled slds-button_icon-x-small', title: 'Show actions', 'aria-haspopup': 'true' }, [btnIcon(t(ta.menuIcon) || 'utility:down'), assistive('Show actions')]);
        ab.addEventListener('click', function (e) {
          e.stopPropagation();
          var ra = ta.rowActions;
          floatMenu(ab, typeof ra === 'function' ? function (done) { ra(row, done); } : (Array.isArray(ra) ? ra : []), function (it) { emit(it); });
        });
        return h.el('div', { class: 'slds-text-align_right' }, [ab]);
      }
      default: {
        var s2 = v === undefined || v === null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
        return wrap(s2, s2);
      }
    }
  }
  def('lightning:datatable', {
    attributes: {
      columns: A('List'), data: A('Object'), keyField: A('String'), hideCheckboxColumn: A('Boolean'), showRowNumberColumn: A('Boolean'), rowNumberOffset: A('Integer', '0'),
      maxRowSelection: A('Integer'), selectedRows: A('List'), sortedBy: A('String'), sortedDirection: A('String'), defaultSortDirection: A('String', 'asc'),
      hideTableHeader: A('Boolean'), isLoading: A('Boolean'), enableInfiniteLoading: A('Boolean'), loadMoreOffset: A('Integer'), resizeColumnDisabled: A('Boolean'),
      minColumnWidth: A('Integer'), maxColumnWidth: A('Integer'), wrapTextMaxLines: A('Integer'), suppressBottomBar: A('Boolean'), draftValues: A('Object'), errors: A('Object'),
      columnWidthsMode: A('String'), keyboardMode: A('String'), title: A('String'), ariaLabel: A('String'),
      onrowselection: ACT, onrowaction: ACT, onsort: ACT, onsave: ACT, oncancel: ACT, oncellchange: ACT, onloadmore: ACT, onresize: ACT, onheaderaction: ACT,
    },
    init: function (cmp) { cmp._hxSel = []; },
    render: function (cmp, h) {
      var thead = h.el('thead', {});
      var tbody = h.el('tbody', {});
      var table = h.el('table', { class: 'slds-table slds-table_cell-buffer slds-table_bordered', role: 'grid' }, [thead, tbody]);
      var loading = h.el('div', { class: 'harness-dt-loading', style: { display: 'none' } }, [spinnerEl('small', 'brand', 'Loading')]);
      var root = h.el('div', {}, [table, loading]);
      bindClass(h, root, function () { return cx('slds-table_header-fixed_container harness-datatable', cmp.get('v.class')); });
      var rowsState = [];
      var selectAll = null;
      var radioName = uid('dtsel');
      function keyOf(row, i) { var k = H.untrack(function () { return cmp.get('v.keyField'); }); return k && row && row[k] !== undefined && row[k] !== null ? String(row[k]) : String(i); }
      function maxSel() { var m = H.untrack(function () { return cmp.get('v.maxRowSelection'); }); return isEmpty(m) ? Infinity : +m; }
      function selectedRows() { return rowsState.filter(function (r) { return cmp._hxSel.indexOf(r.key) >= 0; }).map(function (r) { return r.row; }); }
      cmp._hxSelectedRows = selectedRows;
      function syncSelection() {
        var max = maxSel();
        rowsState.forEach(function (r) {
          var sel = cmp._hxSel.indexOf(r.key) >= 0;
          if (r.input) { r.input.checked = sel; r.input.disabled = !sel && max !== 1 && cmp._hxSel.length >= max; }
          r.tr.classList.toggle('slds-is-selected', sel);
          r.tr.setAttribute('aria-selected', sel ? 'true' : 'false');
        });
        if (selectAll) { selectAll.checked = rowsState.length > 0 && cmp._hxSel.length >= Math.min(rowsState.length, max); selectAll.indeterminate = cmp._hxSel.length > 0 && !selectAll.checked; }
      }
      function changeSelection(keys) {
        cmp._hxSel = keys;
        syncSelection();
        cmp.set('v.selectedRows', keys.slice());
        h.fire('onrowselection', { selectedRows: selectedRows(), config: { action: 'rowSelect' } });
      }
      h.watch(function () { return cmp.get('v.selectedRows'); }, function (v) {
        var keys = toList(v).map(function (x) { return x && typeof x === 'object' ? keyOf(x, -1) : String(x); });
        var known = rowsState.map(function (r) { return r.key; });
        cmp._hxSel = rowsState.length ? keys.filter(function (k) { return known.indexOf(k) >= 0; }) : keys;
        syncSelection();
      });
      h.watch(function () {
        return {
          columns: cmp.get('v.columns'), data: cmp.get('v.data'), hideCb: on(cmp.get('v.hideCheckboxColumn')), rowNum: on(cmp.get('v.showRowNumberColumn')), offset: +cmp.get('v.rowNumberOffset') || 0,
          sortedBy: cmp.get('v.sortedBy'), dir: lower(cmp.get('v.sortedDirection')), hideHead: on(cmp.get('v.hideTableHeader')), max: cmp.get('v.maxRowSelection'), len: (cmp.get('v.data') || []).length,
        };
      }, function (s) {
        var cols = (Array.isArray(s.columns) ? s.columns : []).filter(Boolean);
        var data = Array.isArray(s.data) ? s.data : [];
        var max = isEmpty(s.max) ? Infinity : +s.max;
        var radio = max === 1;
        clearNode(thead); clearNode(tbody);
        selectAll = null;
        // header
        var htr = h.el('tr', { class: 'slds-line-height_reset' });
        if (s.rowNum) htr.appendChild(h.el('th', { class: 'slds-text-align_right', scope: 'col', style: { width: '3.25rem' } }, [h.el('div', { class: 'slds-truncate slds-assistive-text', text: 'Row Number' })]));
        if (!s.hideCb) {
          var hcell = h.el('div', { class: 'slds-th__action slds-th__action_form' });
          if (!radio && max > 0) {
            var aid = uid('dtall');
            selectAll = h.el('input', { type: 'checkbox', id: aid });
            selectAll.addEventListener('change', function () {
              var keys = selectAll.checked ? rowsState.slice(0, max === Infinity ? rowsState.length : max).map(function (r) { return r.key; }) : [];
              changeSelection(keys);
            });
            hcell.appendChild(h.el('div', { class: 'slds-checkbox' }, [selectAll, h.el('label', { class: 'slds-checkbox__label', for: aid }, [h.el('span', { class: 'slds-checkbox_faux' }), h.el('span', { class: 'slds-form-element__label slds-assistive-text', text: 'Select All' })])]));
          }
          htr.appendChild(h.el('th', { class: 'slds-text-align_right', scope: 'col', style: { width: '3.25rem' } }, [hcell]));
        }
        cols.forEach(function (col) {
          var type = lower(col.type);
          var th = h.el('th', { scope: 'col', title: str(col.label) });
          if (col.initialWidth) th.style.width = (+col.initialWidth || 0) + 'px';
          if (type === 'action') th.style.width = th.style.width || '3.25rem';
          var labelEl2 = h.el('span', { class: 'slds-truncate', title: str(col.label), text: str(col.label) });
          if (col.iconName) labelEl2.insertBefore(makeIcon({ iconName: col.iconName, size: 'x-small', extraClass: 'slds-m-right_xx-small' }), labelEl2.firstChild);
          var align = col.cellAttributes && col.cellAttributes.alignment || (RIGHT_TYPES[type] ? 'right' : '');
          var inner = h.el('div', { class: cx('slds-grid slds-grid_vertical-align-center slds-has-flexi-truncate', align === 'right' && 'slds-grid_align-end', align === 'center' && 'slds-grid_align-center') }, [labelEl2]);
          if (col.sortable) {
            var sorted = str(s.sortedBy) === str(col.fieldName) && !!col.fieldName;
            th.className = cx('slds-is-sortable', sorted && 'slds-is-sorted', sorted && (s.dir === 'desc' ? 'slds-is-sorted_desc' : 'slds-is-sorted_asc'));
            th.setAttribute('aria-sort', sorted ? (s.dir === 'desc' ? 'descending' : 'ascending') : 'none');
            inner.appendChild(h.el('span', { class: 'slds-icon_container slds-icon-utility-arrowdown' }, [H.sldsIcon('utility:arrowdown', { svgClass: 'slds-icon slds-icon-text-default slds-is-sortable__icon' })]));
            var link = h.el('a', { class: 'slds-th__action slds-text-link_reset', href: 'javascript:void(0)', role: 'button', tabindex: '0' }, [assistive('Sort by: '), inner]);
            link.addEventListener('click', function (e) {
              e.preventDefault();
              var cur = H.untrack(function () { return { by: cmp.get('v.sortedBy'), dir: lower(cmp.get('v.sortedDirection')), dflt: lower(cmp.get('v.defaultSortDirection')) || 'asc' }; });
              var dir = str(cur.by) === str(col.fieldName) ? (cur.dir === 'asc' ? 'desc' : 'asc') : cur.dflt;
              h.fire('onsort', { fieldName: col.fieldName, sortDirection: dir });
            });
            th.appendChild(link);
          } else {
            th.appendChild(h.el('div', { class: 'slds-th__action' }, [inner]));
          }
          htr.appendChild(th);
        });
        thead.appendChild(htr);
        show(thead, !s.hideHead);
        // rows
        rowsState = data.map(function (row, i) {
          var key = keyOf(row, i);
          var tr = h.el('tr', { class: 'slds-hint-parent', 'aria-selected': 'false' });
          var st = { key: key, row: row, tr: tr, input: null };
          if (s.rowNum) tr.appendChild(h.el('td', { class: 'slds-text-align_right', role: 'gridcell' }, [h.el('span', { class: 'slds-row-number slds-text-body_small slds-text-color_weak', text: String(s.offset + i + 1) })]));
          if (!s.hideCb) {
            var cid = uid('dtrow');
            var inp = h.el('input', { type: radio ? 'radio' : 'checkbox', id: cid, name: radio ? radioName : null });
            inp.addEventListener('change', function () {
              var keys = cmp._hxSel.slice();
              if (radio) keys = inp.checked ? [key] : [];
              else if (inp.checked) { if (keys.indexOf(key) < 0) keys.push(key); }
              else keys = keys.filter(function (k) { return k !== key; });
              changeSelection(keys);
            });
            st.input = inp;
            var box = radio
              ? h.el('span', { class: 'slds-radio' }, [inp, h.el('label', { class: 'slds-radio__label', for: cid }, [h.el('span', { class: 'slds-radio_faux' }), h.el('span', { class: 'slds-form-element__label slds-assistive-text', text: 'Select item ' + (i + 1) })])])
              : h.el('div', { class: 'slds-checkbox' }, [inp, h.el('label', { class: 'slds-checkbox__label', for: cid }, [h.el('span', { class: 'slds-checkbox_faux' }), h.el('span', { class: 'slds-form-element__label slds-assistive-text', text: 'Select item ' + (i + 1) })])]);
            tr.appendChild(h.el('td', { class: 'slds-text-align_right', role: 'gridcell' }, [box]));
          }
          cols.forEach(function (col, ci) {
            var type = lower(col.type);
            var ca = col.cellAttributes || {};
            var align = fromRow(ca.alignment, row) || (RIGHT_TYPES[type] ? 'right' : '');
            var td = h.el(ci === 0 && !col.type ? 'th' : 'td', { role: 'gridcell', 'data-label': str(col.label), scope: ci === 0 && !col.type ? 'row' : null });
            td.className = cx(align === 'right' && 'slds-text-align_right', align === 'center' && 'slds-text-align_center', fromRow(ca['class'], row));
            var content = cellContent(h, col, row, function (action) {
              h.fire('onrowaction', { action: action, row: row });
            });
            var icon = fromRow(ca.iconName, row);
            if (icon) {
              var ic = makeIcon({ iconName: icon, size: 'x-small', alternativeText: fromRow(ca.iconAlternativeText, row), extraClass: lower(fromRow(ca.iconPosition, row)) === 'right' ? 'slds-m-left_x-small' : 'slds-m-right_x-small' });
              var lbl = fromRow(ca.iconLabel, row);
              var holder = h.el('div', { class: 'slds-grid slds-grid_vertical-align-center' });
              if (lower(fromRow(ca.iconPosition, row)) === 'right') { holder.appendChild(content); holder.appendChild(ic); }
              else { holder.appendChild(ic); if (lbl) holder.appendChild(h.el('span', { class: 'slds-m-right_x-small', text: str(lbl) })); holder.appendChild(content); }
              content = holder;
            }
            td.appendChild(content);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
          return st;
        });
        if (!data.length && cols.length) {
          var span = cols.length + (s.hideCb ? 0 : 1) + (s.rowNum ? 1 : 0);
          tbody.appendChild(h.el('tr', {}, [h.el('td', { colspan: String(span), class: 'slds-text-align_center slds-text-color_weak' }, ['No items to display.'])]));
        }
        var known = rowsState.map(function (r) { return r.key; });
        var wanted = toList(H.untrack(function () { return cmp.get('v.selectedRows'); })).map(String);
        cmp._hxSel = wanted.filter(function (k) { return known.indexOf(k) >= 0; });
        syncSelection();
      });
      h.watch(function () { return on(cmp.get('v.isLoading')); }, function (l) { show(loading, l); });
      return root;
    },
    unrender: function () { closeFloatMenu(); },
    methods: {
      getSelectedRows: function (cmp) { return cmp._hxSelectedRows ? cmp._hxSelectedRows() : []; },
    },
  });

  // =====================================================================
  // Non-visual services
  // =====================================================================
  function serviceSpec(name, attributes, methods) {
    return { attributes: attributes || {}, render: function () { return document.createComment(' ' + name + ' '); }, methods: methods };
  }
  function resolved(v) { return Promise.resolve(v); }

  // ---------------------------------------------------------------- lightning:navigation
  function pageRefSummary(p) {
    if (!p || typeof p !== 'object') return str(p);
    var a = p.attributes || {};
    var bits = [p.type || 'page'];
    ['objectApiName', 'recordId', 'actionName', 'name', 'apiName', 'url', 'componentName', 'relationshipApiName', 'pageName'].forEach(function (k) { if (a[k]) bits.push(k + '=' + a[k]); });
    if (p.state && Object.keys(p.state).length) bits.push('state=' + JSON.stringify(p.state));
    return bits.join(' ');
  }
  function pageRefUrl(p) {
    if (!p || typeof p !== 'object') return '/';
    var a = p.attributes || {};
    var state = p.state || {};
    var qs = Object.keys(state).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(str(state[k])); }).join('&');
    var url;
    switch (p.type) {
      case 'standard__recordPage': url = '/lightning/r/' + (a.objectApiName || 'Record') + '/' + (a.recordId || '') + '/' + (a.actionName || 'view'); break;
      case 'standard__objectPage': url = '/lightning/o/' + (a.objectApiName || 'Object') + '/' + (a.actionName || 'home'); break;
      case 'standard__recordRelationshipPage': url = '/lightning/r/' + (a.objectApiName || 'Record') + '/' + (a.recordId || '') + '/related/' + (a.relationshipApiName || '') + '/view'; break;
      case 'standard__navItemPage': url = '/lightning/n/' + (a.apiName || ''); break;
      case 'standard__component': url = '/lightning/cmp/' + (a.componentName || ''); break;
      case 'standard__webPage': return a.url || '/';
      case 'standard__namedPage': url = '/lightning/page/' + (a.pageName || 'home'); break;
      case 'comm__namedPage': url = '/s/' + (/^home$/i.test(a.name || '') ? '' : lower(str(a.name).replace(/__c$/, '')).replace(/_/g, '-')); break;
      case 'standard__knowledgeArticlePage': url = '/lightning/articles/' + (a.urlName || ''); break;
      default: url = '/';
    }
    return url + (qs ? '?' + qs : '');
  }
  def('lightning:navigation', serviceSpec('lightning:navigation', {}, {
    navigate: function (cmp, pageReference, replace) {
      H.notice('Navigate: ' + pageRefSummary(pageReference));
      H.post({ type: 'navigate', params: pageReference || null, replace: !!replace, url: pageRefUrl(pageReference) });
    },
    generateUrl: function (cmp, pageReference) { return resolved(pageRefUrl(pageReference)); },
  }));
  def('lightning:pageReferenceUtils', serviceSpec('lightning:pageReferenceUtils', {}, {
    encodeDefaultFieldValues: function (cmp, values) { return Object.keys(values || {}).map(function (k) { return k + '=' + encodeURIComponent(str(values[k])); }).join(','); },
    decodeDefaultFieldValues: function (cmp, s) { var o = {}; str(s).split(',').filter(Boolean).forEach(function (p) { var i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }); return o; },
  }));

  // ---------------------------------------------------------------- lightning:workspaceAPI
  var tabSeq = 0;
  var consoleTabs = {};
  function fakeTab(id, extra) {
    var t = consoleTabs[id];
    if (!t) {
      t = consoleTabs[id] = { tabId: id, url: location.href, pageReference: { type: 'standard__recordPage', attributes: { recordId: H.CFG.query.recordId || '', objectApiName: H.CFG.query.objectApiName || 'Account', actionName: 'view' }, state: {} }, title: 'Preview', icon: 'standard:account', iconAlt: 'Account', recordId: H.CFG.query.recordId || null, isSubtab: false, parentTabId: null, focused: true, pinned: false, closeable: true, highlighted: false, customTitle: null, subtabs: [] };
    }
    if (extra) Object.keys(extra).forEach(function (k) { t[k] = extra[k]; });
    return t;
  }
  function wsNotice(text) { H.notice('Workspace: ' + text); H.post({ type: 'workspace', message: text }); }
  def('lightning:workspaceAPI', serviceSpec('lightning:workspaceAPI', {}, {
    isConsoleNavigation: function () { return resolved(false); },
    getFocusedTabInfo: function () { return resolved(fakeTab('ctab0')); },
    getEnclosingTabId: function () { return resolved('ctab0'); },
    getTabInfo: function (cmp, o) { return resolved(fakeTab((o && o.tabId) || 'ctab0')); },
    getTabURL: function (cmp, o) { return resolved(fakeTab((o && o.tabId) || 'ctab0').url); },
    getAllTabInfo: function () { return resolved([fakeTab('ctab0')]); },
    openTab: function (cmp, o) { o = o || {}; var id = 'ctab' + (++tabSeq); fakeTab(id, { url: o.url || '', pageReference: o.pageReference || null, recordId: o.recordId || null, focused: o.focus !== false }); wsNotice('open tab ' + (o.url || pageRefSummary(o.pageReference) || o.recordId || '')); return resolved(id); },
    openSubtab: function (cmp, o) { o = o || {}; var id = 'ctab0_' + (++tabSeq); fakeTab(id, { isSubtab: true, parentTabId: o.parentTabId || 'ctab0', url: o.url || '', pageReference: o.pageReference || null, recordId: o.recordId || null }); wsNotice('open subtab ' + (o.url || pageRefSummary(o.pageReference) || o.recordId || '')); return resolved(id); },
    openConsoleURL: function (cmp, o) { wsNotice('open ' + str(o && o.url)); return resolved('ctab' + (++tabSeq)); },
    closeTab: function (cmp, o) { wsNotice('close tab ' + str(o && o.tabId)); return resolved(true); },
    focusTab: function (cmp, o) { wsNotice('focus tab ' + str(o && o.tabId)); return resolved(true); },
    refreshTab: function (cmp, o) { wsNotice('refresh tab ' + str(o && o.tabId)); return resolved(true); },
    setTabLabel: function (cmp, o) { o = o || {}; fakeTab(o.tabId || 'ctab0', { title: o.label, customTitle: o.label }); H.post({ type: 'workspace', message: 'tab label ' + str(o.label) }); return resolved({ tabId: o.tabId || 'ctab0', title: o.label }); },
    setTabIcon: function (cmp, o) { o = o || {}; fakeTab(o.tabId || 'ctab0', { icon: o.icon, iconAlt: o.iconAlt }); return resolved({ tabId: o.tabId || 'ctab0', icon: o.icon }); },
    setTabHighlighted: function (cmp, o) { o = o || {}; fakeTab(o.tabId || 'ctab0', { highlighted: !!o.highlighted }); return resolved({ tabId: o.tabId || 'ctab0', highlighted: !!o.highlighted }); },
    disableTabClose: function (cmp, o) { o = o || {}; fakeTab(o.tabId || 'ctab0', { closeable: !o.disabled }); return resolved({ tabId: o.tabId || 'ctab0', closeable: !o.disabled }); },
    isSubtab: function (cmp, o) { return resolved(fakeTab((o && o.tabId) || 'ctab0').isSubtab); },
    getAllTabIds: function () { return resolved(Object.keys(consoleTabs).length ? Object.keys(consoleTabs) : ['ctab0']); },
    openUtility: function () { return resolved(true); },
  }));

  // ---------------------------------------------------------------- lightning:empApi
  var empSeq = 0;
  def('lightning:empApi', serviceSpec('lightning:empApi', {}, {
    subscribe: function (cmp, channel, replayId, onMessage) {
      var sub = { channel: channel, replayId: replayId, id: 'sub' + (++empSeq) };
      H.post({ type: 'emp', action: 'subscribe', channel: str(channel) });
      H.empSubscriptions = (H.empSubscriptions || []).concat([{ sub: sub, onMessage: onMessage }]);
      return resolved(sub);
    },
    unsubscribe: function (cmp, sub, cb) {
      H.empSubscriptions = (H.empSubscriptions || []).filter(function (s) { return s.sub !== sub; });
      if (typeof cb === 'function') setTimeout(function () { cb({ successful: true, subscription: sub && sub.channel }); H.scheduleFlush(); }, 0);
      return resolved(true);
    },
    onError: function () {},
    setDebugFlag: function () { return resolved(true); },
    isEmpEnabled: function () { return resolved(true); },
  }));

  // ---------------------------------------------------------------- lightning:quickActionAPI / utilityBarAPI / unsavedChanges
  def('lightning:quickActionAPI', serviceSpec('lightning:quickActionAPI', {}, {
    selectAction: function (cmp, o) { H.notice('Quick action: ' + str(o && o.actionName)); return resolved({ success: true, actionName: o && o.actionName }); },
    setActionFieldValues: function (cmp, o) { return resolved({ success: true, actionName: o && o.actionName }); },
    invokeAction: function (cmp, o) { H.notice('Invoke quick action: ' + str(o && o.actionName)); return resolved({ success: true, actionName: o && o.actionName }); },
    getSelectedActions: function () { return resolved({ success: true, actions: [] }); },
    getAvailableActions: function () { return resolved({ success: true, actions: [] }); },
    getAvailableActionFields: function () { return resolved({ success: true, fields: [] }); },
    getCustomAction: function () { return resolved({ publish: function () {}, subscribe: function () {}, unsubscribe: function () {} }); },
  }));
  var utilityMethods = {};
  ['openUtility', 'minimizeUtility', 'setUtilityLabel', 'setUtilityIcon', 'setPanelHeaderLabel', 'setPanelHeaderIcon', 'setPanelWidth', 'setPanelHeight', 'setUtilityHighlighted', 'toggleModalMode', 'disableUtilityPopOut', 'onUtilityClick'].forEach(function (m) {
    utilityMethods[m] = function () { return resolved(true); };
  });
  utilityMethods.getEnclosingUtilityId = function () { return resolved('utility0'); };
  utilityMethods.getAllUtilityInfo = function () { return resolved([{ id: 'utility0', utilityLabel: 'Utility', utilityIcon: 'utility:apps', utilityVisible: false, panelVisible: false }]); };
  utilityMethods.getUtilityInfo = function () { return resolved({ id: 'utility0', utilityLabel: 'Utility', utilityVisible: false }); };
  def('lightning:utilityBarAPI', serviceSpec('lightning:utilityBarAPI', {}, utilityMethods));
  def('lightning:unsavedChanges', serviceSpec('lightning:unsavedChanges', { label: A('String'), onsave: ACT, ondiscard: ACT }, {
    setUnsavedChanges: function (cmp, unsaved, opts) { H.post({ type: 'unsavedChanges', unsaved: !!unsaved, label: str(opts && opts.label) }); },
  }));
  def('lightning:flexipageRegionInfo', {
    attributes: { width: A('String', 'MEDIUM') },
    render: function () { return document.createComment(' lightning:flexipageRegionInfo '); },
  });

  // =====================================================================
  // Modals (notificationsLibrary + overlayLibrary)
  // =====================================================================
  var overlays = [];
  function contentInto(parent, content, ownerCmp, created) {
    if (content === undefined || content === null || content === '') return;
    if (content instanceof H.Ref) content = content.get();
    if (Array.isArray(content)) { content.forEach(function (c) { contentInto(parent, c, ownerCmp, created); }); return; }
    if (isCmp(content)) { H.renderInto(content, parent, ownerCmp); created.push(content); return; }
    if (content && content.nodeType) { parent.appendChild(content); return; }
    parent.appendChild(document.createTextNode(str(content)));
  }
  function openModal(o) {
    var created = [];
    var section = document.createElement('section');
    section.setAttribute('role', o.prompt ? 'alertdialog' : 'dialog');
    section.setAttribute('tabindex', '-1');
    section.setAttribute('aria-modal', 'true');
    section.className = cx('slds-modal slds-fade-in-open', o.prompt && 'slds-modal_prompt', o.cssClass);
    var container = document.createElement('div');
    container.className = 'slds-modal__container';
    section.appendChild(container);
    var backdrop = document.createElement('div');
    backdrop.className = 'slds-backdrop slds-backdrop_open';
    backdrop.setAttribute('role', 'presentation');
    var handle;
    var closed = false;
    function close(reason) {
      if (closed) return;
      closed = true;
      overlays = overlays.filter(function (x) { return x !== handle; });
      document.removeEventListener('keydown', onKey, true);
      created.forEach(function (c) { try { c.destroy(); } catch (e) { /* already gone */ } });
      if (section.parentNode) section.parentNode.removeChild(section);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (typeof o.closeCallback === 'function') { try { o.closeCallback(reason); } catch (e) { H.reportError(e, 'closeCallback'); } }
      H.scheduleFlush();
    }
    function onKey(e) { if (e.key === 'Escape' && overlays[overlays.length - 1] === handle && o.showCloseButton !== false) close('escape'); }
    if (o.showCloseButton !== false && !o.prompt) {
      var x = document.createElement('button');
      x.className = 'slds-button slds-button_icon slds-modal__close';
      x.title = 'Close';
      x.appendChild(btnIcon('utility:close', 'slds-button__icon slds-button__icon_large'));
      x.appendChild(assistive('Cancel and close'));
      x.addEventListener('click', function () { close('closeButton'); });
      container.appendChild(x);
    }
    var header = document.createElement('div');
    var hasHeader = !isEmpty(o.header) && !(Array.isArray(o.header) && !o.header.length);
    header.className = cx('slds-modal__header', !hasHeader && 'slds-modal__header_empty', o.headerClass);
    if (hasHeader) {
      var h1 = document.createElement('h1');
      h1.className = o.prompt ? 'slds-text-heading_medium' : 'slds-modal__title slds-hyphenate';
      contentInto(h1, o.header, o.owner, created);
      header.appendChild(h1);
    }
    if (hasHeader || o.prompt) container.appendChild(header);
    var body = document.createElement('div');
    body.className = cx('slds-modal__content', o.bodyClass || 'slds-p-around_medium');
    contentInto(body, o.body, o.owner, created);
    container.appendChild(body);
    if (o.footer !== undefined && o.footer !== null && !(Array.isArray(o.footer) && !o.footer.length)) {
      var footer = document.createElement('div');
      footer.className = cx('slds-modal__footer', o.footerClass);
      contentInto(footer, o.footer, o.owner, created);
      container.appendChild(footer);
    }
    document.body.appendChild(section);
    document.body.appendChild(backdrop);
    document.addEventListener('keydown', onKey, true);
    handle = { close: function () { close('api'); H.scheduleFlush(); }, section: section, footer: footer };
    overlays.push(handle);
    H.scheduleFlush();
    setTimeout(function () { try { section.focus(); } catch (e) { /* ignore */ } }, 0);
    return handle;
  }
  H.openModal = openModal;

  def('lightning:notificationsLibrary', serviceSpec('lightning:notificationsLibrary', {}, {
    showToast: function (cmp, o) { H.showToast(o || {}); },
    showNotice: function (cmp, o) {
      o = o || {};
      var v = lower(o.variant) || 'info';
      var themes = { error: 'slds-theme_error', warning: 'slds-theme_warning', info: 'slds-theme_info', success: 'slds-theme_success' };
      var ok = document.createElement('button');
      ok.className = 'slds-button slds-button_neutral';
      ok.textContent = 'OK';
      var handle = openModal({ prompt: true, header: o.header || o.title || '', body: o.message, footer: ok, headerClass: cx(themes[v] || 'slds-theme_info', 'slds-theme_alert-texture'), footerClass: 'slds-theme_default', closeCallback: o.closeCallback, owner: cmp });
      ok.addEventListener('click', function () { handle.close(); });
      return resolved();
    },
  }));

  def('lightning:overlayLibrary', serviceSpec('lightning:overlayLibrary', {}, {
    showCustomModal: function (cmp, o) {
      o = o || {};
      var handle = openModal({ header: o.header, body: o.body, footer: o.footer, showCloseButton: o.showCloseButton, cssClass: o.cssClass, closeCallback: o.closeCallback, owner: cmp });
      return resolved({ close: handle.close });
    },
    showCustomPopover: function (cmp, o) {
      o = o || {};
      var created = [];
      var pop = document.createElement('section');
      pop.className = cx('slds-popover slds-nubbin_left harness-popover', o.cssClass);
      pop.setAttribute('role', 'dialog');
      var body = document.createElement('div');
      body.className = 'slds-popover__body';
      contentInto(body, o.body, cmp, created);
      pop.appendChild(body);
      var ref = null;
      try { ref = o.referenceSelector ? document.querySelector(o.referenceSelector) : null; } catch (e) { ref = null; }
      document.body.appendChild(pop);
      var r = ref ? ref.getBoundingClientRect() : { right: 100, top: 100, height: 0 };
      pop.style.left = (r.right + window.scrollX + 14) + 'px';
      pop.style.top = (r.top + window.scrollY + r.height / 2 - 24) + 'px';
      var handle = { close: function () { created.forEach(function (c) { try { c.destroy(); } catch (e) { /* ignore */ } }); if (pop.parentNode) pop.parentNode.removeChild(pop); overlays = overlays.filter(function (x) { return x !== handle; }); H.scheduleFlush(); } };
      overlays.push(handle);
      H.scheduleFlush();
      return resolved(handle);
    },
    notifyClose: function () { var top = overlays[overlays.length - 1]; if (top) top.close(); },
  }));

  // =====================================================================
  // Record forms: lightning:recordEditForm / recordViewForm / recordForm,
  // lightning:inputField / outputField / messages
  // =====================================================================
  var objectCache = {};
  var recordCache = {};
  function loadObject(name) {
    var k = lower(name);
    if (!objectCache[k]) {
      objectCache[k] = fetch('/api/object?name=' + encodeURIComponent(name)).then(function (r) { return r.json(); }).catch(function () { return { name: name, label: name, fields: [] }; });
    }
    return objectCache[k];
  }
  function loadRecord(name, id) {
    var k = lower(name);
    if (!recordCache[k]) {
      recordCache[k] = fetch('/api/record?object=' + encodeURIComponent(name)).then(function (r) { return r.json(); }).catch(function () { return {}; });
    }
    return recordCache[k].then(function (rec) { var c = JSON.parse(JSON.stringify(rec || {})); if (id) c.Id = id; return c; });
  }
  H.loadObjectInfo = loadObject;
  function fieldInfo(info, fieldName) {
    var n = lower(fieldName);
    var f = ((info && info.fields) || []).filter(function (x) { return lower(x.name) === n; })[0];
    return f || { name: str(fieldName), type: 'Text', label: words(fieldName), values: [] };
  }
  function recValue(rec, name) {
    if (!rec) return undefined;
    if (Object.prototype.hasOwnProperty.call(rec, name)) return rec[name];
    var n = lower(name);
    var k = Object.keys(rec).filter(function (x) { return lower(x) === n; })[0];
    return k ? rec[k] : undefined;
  }
  function recordUi(info, rec) {
    var fields = {}, ofields = {};
    Object.keys(rec || {}).forEach(function (k) { if (k !== 'attributes') fields[k] = { value: rec[k], displayValue: null }; });
    ((info && info.fields) || []).forEach(function (f) { ofields[f.name] = { apiName: f.name, label: f.label, dataType: f.type, required: !!f.required, referenceToInfos: f.referenceTo ? [{ apiName: f.referenceTo }] : [] }; });
    return {
      record: { apiName: info && info.name, id: rec && rec.Id || null, fields: fields },
      objectInfo: { apiName: info && info.name, label: info && info.label, fields: ofields },
      objectInfos: {}, layout: {}, layoutUserState: {},
    };
  }
  var ID_PREFIX = { account: '001', contact: '003', case: '500', opportunity: '006', lead: '00Q', order: '801', user: '005', task: '00T', asset: '02i', product2: '01t', workorder: '0WO' };
  function newRecordId(obj) { return (ID_PREFIX[lower(obj)] || 'a00') + '000000000001AAA'; }

  // Shared state of a record form, stored on its <form> element as __harnessForm
  function recordFormRoot(cmp, h, isEdit) {
    var form = h.el('form', { novalidate: true, 'data-harness-record-form': isEdit ? 'edit' : 'view' });
    var st = { cmp: cmp, isEdit: isEdit, fields: [], listeners: [], messages: [], objectApiName: '', recordId: null, info: Promise.resolve({ fields: [] }), record: Promise.resolve(null) };
    st.register = function (fc, fn) { if (st.fields.indexOf(fc) < 0) st.fields.push(fc); if (fn) st.listeners.push({ cmp: fc, fn: fn }); };
    st.unregister = function (fc) { st.fields = st.fields.filter(function (x) { return x !== fc; }); st.listeners = st.listeners.filter(function (x) { return x.cmp !== fc; }); };
    st.setMessages = function (list) {
      st.messages = list || [];
      Array.prototype.forEach.call(form.querySelectorAll('[data-harness-messages]'), function (m) { if (m.__harnessRender) m.__harnessRender(st.messages); });
    };
    form.__harnessForm = st;
    cmp._hxForm = st;
    h.watch(function () {
      var explicitObj = cmp.get('v.objectApiName');
      var id = cmp.get('v.recordId');
      if (isEmpty(id) && (!isEdit || isEmpty(explicitObj))) id = H.CFG.query.recordId || null;
      return { obj: explicitObj || H.CFG.query.objectApiName || 'Account', id: isEmpty(id) ? null : String(id) };
    }, function (a) {
      st.objectApiName = a.obj;
      st.recordId = a.id;
      st.info = loadObject(a.obj);
      st.record = a.id || !isEdit ? loadRecord(a.obj, a.id) : Promise.resolve(null);
      st.listeners.forEach(function (l) { if (l.cmp.isValid()) l.fn(); });
      Promise.all([st.info, st.record]).then(function (r) {
        if (!cmp.isValid()) return;
        h.fire('onload', { recordUi: recordUi(r[0], r[1] || {}) });
      });
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); e.stopPropagation(); if (isEdit) submitRecordForm(cmp, st, null); });
    return form;
  }
  function saveRecord(cmp, st, fields) {
    setTimeout(function () {
      if (!cmp.isValid()) return;
      var id = st.recordId || newRecordId(st.objectApiName);
      var f = {};
      Object.keys(fields || {}).forEach(function (k) { f[k] = { value: fields[k], displayValue: null }; });
      H.notice('Record saved (sample - nothing was sent to Salesforce)');
      H.post({ type: 'recordSave', objectApiName: st.objectApiName, recordId: id, fields: fields || {} });
      st.setMessages([]);
      tk(cmp).fire('onsuccess', { id: id, response: { id: id, apiName: st.objectApiName, fields: f } });
    }, 200);
  }
  function submitRecordForm(cmp, st, override) {
    var inputs = st.fields.filter(function (f) { return f.isValid() && f._hxIsInput; });
    var fields = {};
    inputs.forEach(function (f) { var n = f._hxFieldName ? f._hxFieldName() : f.get('v.fieldName'); if (n) fields[n] = f._hxValue ? f._hxValue() : f.get('v.value'); });
    if (override) { Object.keys(override).forEach(function (k) { fields[k] = override[k]; }); saveRecord(cmp, st, fields); return; }
    var valid = true;
    inputs.forEach(function (f) { if (typeof f.reportValidity === 'function' && f.reportValidity() === false) valid = false; });
    if (!valid) {
      st.setMessages(['Review the errors on this page.']);
      tk(cmp).fire('onerror', { message: 'Review the errors on this page.', detail: 'Required fields are missing.', output: { errors: [], fieldErrors: {} } });
      return;
    }
    var ev = tk(cmp).fire('onsubmit', { fields: fields });
    if (ev && ev.isDefaultPrevented && ev.isDefaultPrevented()) return;
    saveRecord(cmp, st, fields);
  }
  function formAttrs(extra) {
    var a = { body: A('Aura.Component[]'), objectApiName: A('String'), recordId: A('String'), recordTypeId: A('String'), density: A('String'), fieldNames: A('String'), onload: ACT, onsubmit: ACT, onsuccess: ACT, onerror: ACT };
    Object.keys(extra || {}).forEach(function (k) { a[k] = extra[k]; });
    return a;
  }
  def('lightning:recordEditForm', {
    attributes: formAttrs(),
    render: function (cmp, h) {
      var form = recordFormRoot(cmp, h, true);
      bindClass(h, form, function () { return cmp.get('v.class'); });
      form.appendChild(h.facet('v.body'));
      return form;
    },
    methods: {
      submit: function (cmp, fields) { if (cmp._hxForm) submitRecordForm(cmp, cmp._hxForm, fields || {}); },
    },
  });
  def('lightning:recordViewForm', {
    attributes: formAttrs(),
    render: function (cmp, h) {
      var form = recordFormRoot(cmp, h, false);
      bindClass(h, form, function () { return cmp.get('v.class'); });
      form.appendChild(h.facet('v.body'));
      return form;
    },
  });

  def('lightning:messages', {
    attributes: {},
    render: function (cmp, h) {
      var el = h.el('div', { 'data-harness-messages': '' });
      bindClass(h, el, function () { return cmp.get('v.class'); });
      el.__harnessRender = function (list) {
        clearNode(el);
        if (!list || !list.length) return;
        el.appendChild(h.el('div', { class: 'slds-notify slds-notify_toast slds-theme_error slds-m-bottom_small', role: 'alert', style: { width: '100%', margin: '0 0 0.75rem 0', minWidth: '0' } }, [
          h.el('span', { class: 'slds-icon_container slds-icon-utility-error slds-m-right_small slds-no-flex slds-align-top' }, [H.sldsIcon('utility:error', { svgClass: 'slds-icon slds-icon_small' })]),
          h.el('div', { class: 'slds-notify__content' }, list.map(function (m) { return h.el('h2', { class: 'slds-text-heading_small', text: str(m) }); })),
        ]));
      };
      return el;
    },
    afterRender: function (cmp) {
      var el = cmp.getElement();
      var f = el && el.closest && el.closest('[data-harness-record-form]');
      if (f && f.__harnessForm && el.__harnessRender) el.__harnessRender(f.__harnessForm.messages);
    },
  });

  // Find the enclosing record form for a field component (or a default one outside forms)
  function fieldForm(cmp, el) {
    var f = el && el.closest && el.closest('[data-harness-record-form]');
    if (f && f.__harnessForm) return f.__harnessForm;
    var obj = H.CFG.query.objectApiName || 'Account';
    return { objectApiName: obj, info: loadObject(obj), record: loadRecord(obj, H.CFG.query.recordId), register: function () {}, unregister: function () {}, isEdit: true };
  }
  function fieldCategory(type) {
    var t = lower(type);
    if (t === 'picklist' || t === 'multiselectpicklist' || t === 'combobox') return 'picklist';
    if (t === 'checkbox' || t === 'boolean') return 'checkbox';
    if (t === 'date') return 'date';
    if (t === 'datetime') return 'datetime';
    if (t === 'time') return 'time';
    if (t === 'textarea' || t === 'longtextarea') return 'textarea';
    if (t === 'html' || t === 'richtextarea') return 'richtext';
    if (t === 'currency' || t === 'number' || t === 'percent' || t === 'double' || t === 'int' || t === 'integer' || t === 'decimal' || t === 'long') return 'number';
    if (t === 'email') return 'email';
    if (t === 'phone') return 'tel';
    if (t === 'url') return 'url';
    if (t === 'lookup' || t === 'masterdetail' || t === 'reference' || t === 'hierarchy') return 'lookup';
    if (t === 'autonumber' || t === 'id' || t === 'formula') return 'readonly';
    return 'text';
  }
  function ref(get, set) { return new H.Ref(get, set || null, ''); }

  def('lightning:inputField', {
    attributes: { fieldName: A('String'), value: A('Object'), disabled: A('Boolean'), readonly: A('Boolean'), required: A('Boolean'), variant: A('String'), onchange: ACT },
    init: function (cmp) {
      cmp._hxIsInput = true;
      cmp._hxFieldName = function () { return cmp._hxField ? cmp._hxField.name : cmp.get('v.fieldName'); };
      cmp._hxValue = function () { var v = cmp.get('v.value'); if (v === undefined || v === null) v = cmp.get('v._hxVal'); return v === undefined ? null : v; };
    },
    render: function (cmp, h) {
      var root = h.el('div', {}, [h.el('div', { class: 'slds-form-element slds-form-element_stacked' }, [h.el('span', { class: 'slds-form-element__label' }, [h.text(function () { return words(cmp.get('v.fieldName')); })]), h.el('div', { class: 'harness-record-loading', text: 'Loading…' })])]);
      bindClass(h, root, function () { return cx('harness-input-field', cmp.get('v.class')); });
      cmp._hxRoot = root;
      return root;
    },
    afterRender: function (cmp) {
      var root = cmp._hxRoot;
      var st = fieldForm(cmp, root);
      cmp._hxFormState = st;
      var build = function () {
        var info = st.info, rec = st.record;
        Promise.all([info, rec]).then(function (r) {
          if (!cmp.isValid() || cmp._hxRoot !== root || st.info !== info) return;
          var f = fieldInfo(r[0], cmp.get('v.fieldName'));
          cmp._hxField = f;
          cmp.set('v._hxVal', recValue(r[1], f.name));
          if (cmp._hxInner) { try { cmp._hxInner.destroy(); } catch (e) { /* ignore */ } }
          clearNode(root);
          var inner = createFieldControl(cmp, f);
          cmp._hxInner = inner;
          H.renderInto(inner, root, cmp);
          H.scheduleFlush();
        });
      };
      st.register(cmp, build);
      build();
    },
    unrender: function (cmp) { if (cmp._hxFormState) cmp._hxFormState.unregister(cmp); },
    destroy: function (cmp) { if (cmp._hxInner) { try { cmp._hxInner.destroy(); } catch (e) { /* ignore */ } } },
    methods: {
      reportValidity: function (cmp) { var i = cmp._hxInner; return i && i.reportValidity ? i.reportValidity() : true; },
      checkValidity: function (cmp) { var i = cmp._hxInner; return i && i.checkValidity ? i.checkValidity() : true; },
      showHelpMessageIfInvalid: function (cmp) { var i = cmp._hxInner; if (i && i.showHelpMessageIfInvalid) i.showHelpMessageIfInvalid(); },
      setCustomValidity: function (cmp, m) { var i = cmp._hxInner; if (i && i.setCustomValidity) i.setCustomValidity(m); },
      focus: function (cmp) { var i = cmp._hxInner; if (i && i.focus) i.focus(); },
      blur: function (cmp) { var i = cmp._hxInner; if (i && i.blur) i.blur(); },
      reset: function (cmp) { cmp.set('v.value', null); },
    },
  });
  function createFieldControl(cmp, f) {
    var cat = fieldCategory(f.type);
    var valueRef = ref(function () { var v = cmp.get('v.value'); return v !== undefined && v !== null ? v : cmp.get('v._hxVal'); }, function (x) { cmp.set('v.value', x); });
    var attrs = {
      label: f.label || words(f.name), name: f.name,
      required: ref(function () { return on(cmp.get('v.required')) || !!f.required; }),
      disabled: ref(function () { return on(cmp.get('v.disabled')); }),
      readonly: ref(function () { return on(cmp.get('v.readonly')) || cat === 'readonly'; }),
      variant: ref(function () { return cmp.get('v.variant') || 'label-stacked'; }),
      onchange: function (ev) { tk(cmp).fire('onchange', { value: cmp._hxValue() }); },
    };
    var type = 'lightning:input';
    if (cat === 'picklist') {
      type = 'lightning:combobox';
      attrs.value = valueRef;
      attrs.options = [{ label: '--None--', value: '' }].concat((f.values || []).map(function (v) { return { label: str(v.label || v.value), value: v.value }; }));
      attrs.placeholder = '--None--';
    } else if (cat === 'checkbox') {
      attrs.type = 'checkbox';
      attrs.checked = ref(function () { return on(valueRef.get()); }, function (x) { cmp.set('v.value', !!x); });
    } else if (cat === 'textarea') { type = 'lightning:textarea'; attrs.value = valueRef; }
    else if (cat === 'richtext') { type = 'lightning:inputRichText'; attrs.value = valueRef; attrs.labelVisible = true; }
    else {
      attrs.value = valueRef;
      attrs.type = { date: 'date', datetime: 'datetime', time: 'time', number: 'number', email: 'email', tel: 'tel', url: 'url', lookup: 'search' }[cat] || 'text';
      if (cat === 'number') { attrs.step = 'any'; if (lower(f.type) === 'currency') attrs.formatter = 'currency'; }
      if (cat === 'lookup') attrs.placeholder = 'Search ' + (f.referenceTo || words(f.name).replace(/ ID$/, '')) + '...';
    }
    return H.createComponent(type, { attributes: attrs, owner: cmp });
  }

  function formatFieldValue(h, f, v) {
    var cat = fieldCategory(f.type);
    var t = lower(f.type);
    if (cat === 'checkbox') {
      var id = uid('of');
      var inp = h.el('input', { type: 'checkbox', id: id, disabled: true, checked: on(v) });
      return h.el('span', { class: 'slds-checkbox slds-checkbox_standalone' }, [inp, h.el('span', { class: 'slds-checkbox_faux' })]);
    }
    if (isEmpty(v)) return null;
    if (t === 'currency') return document.createTextNode(fmtNum(v, { style: 'currency' }));
    if (t === 'percent') return document.createTextNode(fmtNum(Number(v) / 100, { style: 'percent', maximumFractionDigits: 2 }));
    if (cat === 'number') return document.createTextNode(fmtNum(v, {}));
    if (cat === 'date') return document.createTextNode(fmtDateTime(v, { year: 'numeric', month: 'numeric', day: 'numeric' }));
    if (cat === 'datetime') return document.createTextNode(fmtDateTime(v, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
    if (cat === 'email') return h.el('a', { href: 'mailto:' + str(v), text: str(v) });
    if (cat === 'tel') return h.el('a', { href: 'tel:' + str(v).replace(/[^\d+]/g, ''), text: fmtPhone(v) });
    if (cat === 'url') return h.el('a', { href: /^https?:/i.test(str(v)) ? str(v) : 'http://' + str(v), target: '_blank', rel: 'noopener', text: str(v) });
    if (cat === 'lookup') return h.el('a', { href: 'javascript:void(0)', text: str(v) });
    if (cat === 'richtext') { var s = document.createElement('span'); s.className = 'slds-rich-text-editor__output'; s.appendChild(sanitizeHtml(v)); return s; }
    if (cat === 'textarea') { var d = document.createElement('span'); appendLines(d, v); return d; }
    return document.createTextNode(typeof v === 'object' ? JSON.stringify(v) : str(v));
  }
  def('lightning:outputField', {
    attributes: { fieldName: A('String'), variant: A('String') },
    render: function (cmp, h) {
      var label = h.el('span', { class: 'slds-form-element__label' });
      var value = h.el('div', { class: 'slds-form-element__static' }, [h.el('span', { class: 'harness-record-loading', text: 'Loading…' })]);
      var root = h.el('div', {}, [label, h.el('div', { class: 'slds-form-element__control' }, [value])]);
      bindClass(h, root, function () { var v = lower(cmp.get('v.variant')); return cx('slds-form-element slds-form-element_readonly', v === 'label-inline' ? 'slds-form-element_horizontal' : 'slds-form-element_stacked', cmp.get('v.class')); });
      h.watch(function () { return lower(cmp.get('v.variant')) === 'label-hidden'; }, function (v) { label.classList.toggle('slds-assistive-text', v); });
      setText(label, words(cmp.get('v.fieldName')));
      cmp._hxParts = { root: root, label: label, value: value };
      return root;
    },
    afterRender: function (cmp) {
      var p = cmp._hxParts;
      var st = fieldForm(cmp, p.root);
      cmp._hxFormState = st;
      var h = tk(cmp);
      var build = function () {
        var info = st.info;
        Promise.all([st.info, st.record]).then(function (r) {
          if (!cmp.isValid() || cmp._hxParts !== p || st.info !== info) return;
          var f = fieldInfo(r[0], cmp.get('v.fieldName'));
          setText(p.label, f.label || words(f.name));
          clearNode(p.value);
          var n = formatFieldValue(h, f, recValue(r[1], f.name));
          if (n) p.value.appendChild(n);
        });
      };
      st.register(cmp, build);
      build();
    },
    unrender: function (cmp) { if (cmp._hxFormState) cmp._hxFormState.unregister(cmp); },
  });

  // lightning:recordForm: builds its own field list from the object info
  def('lightning:recordForm', {
    attributes: formAttrs({ fields: A('Object'), layoutType: A('String'), mode: A('String'), columns: A('Integer', '1'), oncancel: ACT }),
    render: function (cmp, h) {
      var form = recordFormRoot(cmp, h, true);
      bindClass(h, form, function () { return cmp.get('v.class'); });
      var grid = h.el('div', { class: 'slds-grid slds-wrap slds-gutters_small' });
      var footer = h.el('div', { class: 'slds-docked-form-footer', style: { position: 'static', marginTop: '0.5rem' } });
      var msgs = H.createComponent('lightning:messages', { attributes: {}, owner: cmp });
      H.renderInto(msgs, form, cmp);
      form.appendChild(grid);
      form.appendChild(footer);
      var created = [msgs];
      cmp._hxCreated = created;
      h.watch(function () { return { fields: cmp.get('v.fields'), mode: lower(cmp.get('v.mode')), cols: +cmp.get('v.columns') || 1, id: cmp.get('v.recordId'), obj: cmp.get('v.objectApiName') }; }, function (s) {
        var st = cmp._hxForm;
        var edit = s.mode ? s.mode === 'edit' : !s.id;
        st.info.then(function (info) {
          if (!cmp.isValid()) return;
          created.slice(1).forEach(function (c) { c.destroy(); });
          created.length = 1;
          clearNode(grid); clearNode(footer);
          var names = toList(s.fields).map(function (f) { return f && typeof f === 'object' ? f.fieldApiName : f; });
          if (!names.length) names = (info.fields || []).filter(function (f) { return f.name !== 'Id'; }).slice(0, lower(cmp.get('v.layoutType')) === 'compact' ? 4 : 12).map(function (f) { return f.name; });
          names.forEach(function (n) {
            var c = H.createComponent(edit ? 'lightning:inputField' : 'lightning:outputField', { attributes: { fieldName: n }, owner: cmp });
            created.push(c);
            var cell = h.el('div', { class: 'slds-col slds-size_1-of-' + Math.min(12, s.cols) });
            H.renderInto(c, cell, cmp);
            grid.appendChild(cell);
          });
          if (edit && s.mode !== 'readonly') {
            var cancel = h.el('button', { type: 'button', class: 'slds-button slds-button_neutral', text: 'Cancel' });
            cancel.addEventListener('click', function () { h.fire('oncancel', {}); });
            footer.appendChild(cancel);
            footer.appendChild(h.el('button', { type: 'submit', class: 'slds-button slds-button_brand', text: 'Save' }));
          }
          show(footer, edit && s.mode !== 'readonly');
          H.scheduleFlush();
        });
      });
      return form;
    },
    destroy: function (cmp) { (cmp._hxCreated || []).forEach(function (c) { try { c.destroy(); } catch (e) { /* ignore */ } }); },
    methods: { submit: function (cmp, fields) { if (cmp._hxForm) submitRecordForm(cmp, cmp._hxForm, fields || {}); } },
  });
})();

/* Legacy Aura ui:* components. These use Aura's own class names (uiInput, uiButton, ...),
   not SLDS blueprints. Consumers pass event handlers as attributes named like the event
   (change="{!c.x}", press="{!c.y}"), so those are declared as Aura.Action attributes. */
(function () {
  'use strict';
  var H = window.Harness;
  var def = H.defineBuiltin;

  // =====================================================================
  // Helpers
  // =====================================================================
  var uidSeq = 0;
  function uid(p) { return 'hxui-' + (p || 'el') + '-' + (++uidSeq); }
  function str(v) { return v === undefined || v === null ? '' : String(v); }
  function on(v) { return H.truthyAttr(v); }
  function isEmpty(v) { return v === undefined || v === null || v === ''; }
  function lower(v) { return str(v).toLowerCase(); }
  function A(type, dflt) { var a = { type: type }; if (dflt !== undefined) a['default'] = dflt; return a; }
  var ACT = { type: 'Aura.Action' };
  function cx() { return Array.prototype.filter.call(arguments, function (x) { return x && typeof x === 'string'; }).join(' ').replace(/\s+/g, ' ').trim(); }
  function clearNode(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function show(el, v) { el.style.display = v ? '' : 'none'; }
  function bindClass(h, el, getter) {
    h.watch(getter, function (val, old) {
      var n = str(val).split(/\s+/).filter(Boolean);
      str(old).split(/\s+/).filter(Boolean).forEach(function (c) { if (n.indexOf(c) < 0) el.classList.remove(c); });
      n.forEach(function (c) { el.classList.add(c); });
    });
  }
  function setProp(el, name, v) {
    if (name === 'disabled' || name === 'readOnly' || name === 'required' || name === 'multiple') { el[name] = !!v; return; }
    if (v === undefined || v === null || v === '') el.removeAttribute(name); else el.setAttribute(name, String(v));
  }
  function linkify(el, text) {
    var re = /((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)"'\]])/g;
    var s = str(text), last = 0, m;
    var lines = function (t) { t.split('\n').forEach(function (l, i) { if (i) el.appendChild(document.createElement('br')); if (l) el.appendChild(document.createTextNode(l)); }); };
    while ((m = re.exec(s))) {
      if (m.index > last) lines(s.slice(last, m.index));
      var a = document.createElement('a');
      a.href = /^www\./i.test(m[1]) ? 'http://' + m[1] : m[1];
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = m[1];
      el.appendChild(a);
      last = re.lastIndex;
    }
    if (last < s.length) lines(s.slice(last));
  }
  function sanitize(html) {
    var t = document.createElement('template');
    t.innerHTML = str(html);
    Array.prototype.forEach.call(t.content.querySelectorAll('script,iframe,object,embed'), function (n) { n.parentNode.removeChild(n); });
    Array.prototype.forEach.call(t.content.querySelectorAll('*'), function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name); });
    });
    return t.content;
  }

  (function addStyle() {
    if (document.getElementById('harness-ui-css')) return;
    var st = document.createElement('style');
    st.id = 'harness-ui-css';
    st.textContent = [
      '.harness-ui-field{display:inline-block;margin:0.125rem 0}',
      '.harness-ui-field > .uiLabel{display:block;font-size:0.75rem;color:#444;margin-bottom:0.125rem}',
      '.harness-ui-field > .uiLabel .required{color:#ba0517;margin-left:0.125rem}',
      '.harness-ui-field.harness-ui-inline > .uiLabel{display:inline;margin:0 0.25rem}',
      'input.uiInput,select.uiInput,textarea.uiInput{font:inherit;border:1px solid #c9c9c9;border-radius:0.25rem;padding:0.25rem 0.5rem;background:#fff;min-height:1.875rem;color:#181818}',
      'input.uiInput:focus,select.uiInput:focus,textarea.uiInput:focus{outline:none;border-color:#1b96ff;box-shadow:0 0 3px #0176d3}',
      'input.uiInput[type=checkbox],input.uiInput[type=radio]{min-height:0;padding:0;vertical-align:middle}',
      'input.uiInput:disabled,select.uiInput:disabled,textarea.uiInput:disabled{background:#f3f3f3;color:#747474}',
      '.uiInput.harness-ui-error{border-color:#ba0517}',
      '.harness-ui-errors{color:#ba0517;font-size:0.75rem;margin:0.125rem 0 0;padding:0;list-style:none}',
      '.uiButton{font:inherit;display:inline-flex;align-items:center;border:1px solid #c9c9c9;border-radius:0.25rem;background:#fff;color:#0176d3;padding:0 1rem;min-height:2rem;cursor:pointer}',
      '.uiButton:hover{background:#f3f3f3}',
      '.uiButton:disabled{color:#c9c9c9;cursor:default;background:#fff}',
      '.uiMessage{border-radius:0.25rem;padding:0.5rem 0.75rem;margin:0.25rem 0;border:1px solid #c9c9c9;background:#f3f3f3;position:relative}',
      '.uiMessage.info{background:#eef4ff;border-color:#aacbff}',
      '.uiMessage.confirm{background:#ebf7e6;border-color:#91db8b}',
      '.uiMessage.warning{background:#fef1ee;border-color:#fe9339}',
      '.uiMessage.error{background:#fddde3;border-color:#ea001e}',
      '.uiMessage h4{font-weight:700;margin:0 0 0.25rem}',
      '.uiMessage .close{position:absolute;right:0.5rem;top:0.25rem;border:0;background:none;cursor:pointer;font-size:1rem;line-height:1}',
      '.harness-ui-spinner{display:inline-block;width:1.5rem;height:1.5rem;border:3px solid #d8e6fe;border-top-color:#0176d3;border-radius:50%;animation:harness-ui-spin 0.8s linear infinite}',
      '@keyframes harness-ui-spin{to{transform:rotate(360deg)}}',
      '.harness-ui-menu{position:relative;display:inline-block}',
      '.harness-ui-menulist{position:absolute;z-index:9000;background:#fff;border:1px solid #c9c9c9;border-radius:0.25rem;box-shadow:0 2px 3px rgba(0,0,0,0.16);min-width:10rem;padding:0.25rem 0;display:none}',
      '.harness-ui-menulist.harness-open{display:block}',
      '.harness-ui-menulist ul{list-style:none;margin:0;padding:0}',
      '.harness-ui-menulist a{display:block;padding:0.375rem 0.75rem;color:#181818;text-decoration:none;white-space:nowrap}',
      '.harness-ui-menulist a:hover{background:#f3f3f3}',
      '.harness-ui-menulist .uiMenuItemSeparator{border-top:1px solid #e5e5e5;margin:0.25rem 0}',
      '.uiOutputTextArea{white-space:pre-wrap}',
    ].join('\n');
    document.head.appendChild(st);
  })();

  // =====================================================================
  // Shared input implementation
  // =====================================================================
  var INPUT_EVENTS = ['change', 'keyup', 'keydown', 'keypress', 'blur', 'focus', 'click', 'paste', 'copy', 'cut', 'input', 'select', 'mouseover', 'mouseout', 'dblclick'];
  function inputAttrs(extra) {
    var a = {
      value: A('Object'), label: A('String'), labelClass: A('String'), placeholder: A('String'), disabled: A('Boolean'), required: A('Boolean'),
      requiredIndicatorClass: A('String'), maxlength: A('Integer'), size: A('Integer'), updateOn: A('String'), title: A('String'), name: A('String'),
      domId: A('String'), errors: A('List'), labelPosition: A('String', 'top'), readonly: A('Boolean'), tabIndex: A('Integer'),
    };
    INPUT_EVENTS.forEach(function (e) { a[e] = ACT; });
    Object.keys(extra || {}).forEach(function (k) { a[k] = extra[k]; });
    return a;
  }
  // Wraps a control with its label; `class` goes on the control (as in Aura)
  function labeled(cmp, h, control, o) {
    o = o || {};
    var id = control.id || uid('in');
    control.id = id;
    var req = h.el('span', { class: 'required', text: '*' });
    var lab = h.el('label', { for: id }, [h.el('span', {}, [h.text('v.label')]), req]);
    bindClass(h, lab, function () { return cx('uiLabel', 'uiLabel-' + (lower(cmp.get('v.labelPosition')) || 'left'), 'form-element__label', str(cmp.get('v.labelClass'))); });
    h.watch(function () { return { l: !isEmpty(cmp.get('v.label')), r: on(cmp.get('v.required')), hidden: lower(cmp.get('v.labelPosition')) === 'hidden' }; }, function (s) { show(lab, s.l && !s.hidden); show(req, s.r); });
    var errs = h.el('ul', { class: 'harness-ui-errors uiInputDefaultError' });
    h.watch(function () { return cmp.get('v.errors'); }, function (list) {
      clearNode(errs);
      list = Array.isArray(list) ? list : [];
      list.forEach(function (e) { errs.appendChild(h.el('li', { class: 'form-element__help', text: str(e && typeof e === 'object' ? e.message : e) })); });
      control.classList.toggle('harness-ui-error', list.length > 0);
      show(errs, list.length > 0);
    });
    var wrap = h.el('span', { class: cx('harness-ui-field', o.inline && 'harness-ui-inline') });
    if (o.labelAfter) { wrap.appendChild(control); wrap.appendChild(lab); } else { wrap.appendChild(lab); wrap.appendChild(control); }
    wrap.appendChild(errs);
    return wrap;
  }
  function domEvents(cmp, h, el, skip) {
    INPUT_EVENTS.forEach(function (n) {
      if (skip && skip.indexOf(n) >= 0) return;
      el.addEventListener(n, function (e) { if (cmp.get('v.' + n)) h.fire(n, { domEvent: e }, e); });
    });
  }
  function commonProps(cmp, h, el, extra) {
    h.watch(function () {
      var o = { disabled: on(cmp.get('v.disabled')), required: on(cmp.get('v.required')), placeholder: cmp.get('v.placeholder'), maxlength: cmp.get('v.maxlength'), size: cmp.get('v.size'), title: cmp.get('v.title'), name: cmp.get('v.name'), readOnly: on(cmp.get('v.readonly')), tabindex: cmp.get('v.tabIndex') };
      (extra || []).forEach(function (k) { o[k] = cmp.get('v.' + k); });
      return o;
    }, function (a) { Object.keys(a).forEach(function (k) { setProp(el, k, a[k]); }); });
  }
  // Text-like inputs: value updates on the events listed in updateOn (default "change")
  function textInput(baseClass, nativeType, opts) {
    opts = opts || {};
    return {
      attributes: inputAttrs(opts.attributes),
      render: function (cmp, h) {
        var tag = opts.tag || 'input';
        var el = h.el(tag, tag === 'input' ? { type: nativeType } : {});
        bindClass(h, el, function () { return cx('uiInput', baseClass, 'uiInput--default', 'uiInput--' + (tag === 'textarea' ? 'textarea' : 'input'), str(cmp.get('v.class'))); });
        h.watch(function () { return cmp.get('v.domId'); }, function (d) { if (d) el.id = d; });
        commonProps(cmp, h, el, opts.props);
        var toDom = opts.toDom || function (v) { return str(v); };
        var fromDom = opts.fromDom || function (s) { return s; };
        h.watch(function () { return cmp.get('v.value'); }, function (v) { var s = toDom(v); if (el.value !== s && (document.activeElement !== el || fromDom(el.value) !== v)) el.value = s; });
        function update() {
          var nv = fromDom(el.value);
          var old = cmp.get('v.value');
          if (nv === old || (nv === '' && (old === null || old === undefined))) return false;
          cmp.set('v.value', nv);
          return true;
        }
        var triggers = function () { return lower(cmp.get('v.updateOn') || 'change').split(/[\s,]+/).filter(Boolean); };
        ['change', 'keyup', 'keydown', 'keypress', 'input', 'blur', 'paste', 'cut'].forEach(function (n) {
          el.addEventListener(n, function () {
            if (triggers().indexOf(n) >= 0) { update(); H.scheduleFlush(); }
          });
        });
        el.addEventListener('change', function (e) {
          update();
          h.fire('change', { value: cmp.get('v.value') }, e);
        });
        domEvents(cmp, h, el, ['change']);
        cmp._hxEl = el;
        return labeled(cmp, h, el);
      },
      methods: inputMethods(),
    };
  }
  function inputMethods() {
    return {
      focus: function (cmp) { if (cmp._hxEl) cmp._hxEl.focus(); },
      blur: function (cmp) { if (cmp._hxEl) cmp._hxEl.blur(); },
      select: function (cmp) { if (cmp._hxEl && cmp._hxEl.select) cmp._hxEl.select(); },
      updateValue: function (cmp) { if (cmp._hxEl) cmp._hxEl.dispatchEvent(new Event('change')); },
    };
  }
  function numFromDom(s) { if (s === '' || s === null || s === undefined) return null; var n = Number(String(s).replace(/[^\d.\-eE]/g, '')); return isNaN(n) ? s : n; }

  // =====================================================================
  // Text-like inputs
  // =====================================================================
  def('ui:inputText', textInput('uiInputText', 'text'));
  def('ui:inputEmail', textInput('uiInputEmail', 'email'));
  def('ui:inputPhone', textInput('uiInputPhone', 'tel'));
  def('ui:inputURL', textInput('uiInputURL', 'url'));
  def('ui:inputSecret', textInput('uiInputSecret', 'password'));
  def('ui:inputSearch', textInput('uiInputSearch', 'search', { attributes: { search: ACT, showClear: A('Boolean') } }));
  def('ui:inputNumber', textInput('uiInputNumber', 'number', { attributes: { format: A('String'), min: A('Decimal'), max: A('Decimal'), step: A('Decimal') }, props: ['min', 'max', 'step'], fromDom: numFromDom }));
  def('ui:inputCurrency', textInput('uiInputCurrency', 'number', { attributes: { format: A('String'), currencySymbol: A('String') }, fromDom: numFromDom }));
  def('ui:inputTextArea', textInput('uiInputTextArea', null, { tag: 'textarea', attributes: { rows: A('Integer', '2'), cols: A('Integer', '20'), resizable: A('Boolean', 'true') }, props: ['rows', 'cols'] }));
  def('ui:inputRichText', textInput('uiInputRichText', null, { tag: 'textarea', attributes: { rows: A('Integer', '5'), cols: A('Integer', '20'), isRichText: A('Boolean', 'true'), height: A('String'), width: A('String') }, props: ['rows', 'cols'] }));

  // Dates: native pickers; value YYYY-MM-DD (date) or ISO string (date/time)
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  def('ui:inputDate', textInput('uiInputDate', 'date', {
    attributes: { displayDatePicker: A('Boolean'), format: A('String'), langLocale: A('String'), timezone: A('String') },
    toDom: function (v) { if (isEmpty(v)) return ''; var s = str(v); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); var d = H.toDate(v); return d ? d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) : ''; },
    fromDom: function (s) { return s || null; },
  }));
  def('ui:inputDateTime', textInput('uiInputDateTime', 'datetime-local', {
    attributes: { displayDatePicker: A('Boolean'), format: A('String'), langLocale: A('String'), timezone: A('String') },
    toDom: function (v) { var d = H.toDate(v); return d ? d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) : ''; },
    fromDom: function (s) { if (!s) return null; var d = new Date(s); return isNaN(d.getTime()) ? s : d.toISOString(); },
  }));

  // =====================================================================
  // ui:inputCheckbox / ui:inputRadio
  // =====================================================================
  function checkInput(kind) {
    var radio = kind === 'radio';
    return {
      attributes: inputAttrs({ value: A('Boolean'), text: A('String'), labelPosition: A('String', radio ? 'right' : 'left') }),
      render: function (cmp, h) {
        var el = h.el('input', { type: radio ? 'radio' : 'checkbox' });
        bindClass(h, el, function () { return cx('uiInput', radio ? 'uiInputRadio' : 'uiInputCheckbox', 'uiInput--default', 'uiInput--' + (radio ? 'radio' : 'checkbox'), str(cmp.get('v.class'))); });
        h.watch(function () { return cmp.get('v.domId'); }, function (d) { if (d) el.id = d; });
        commonProps(cmp, h, el);
        h.watch(function () { return on(cmp.get('v.value')); }, function (v) { el.checked = v; });
        h.watch(function () { return cmp.get('v.text'); }, function (t) { el.value = str(t) || 'on'; });
        el.addEventListener('change', function (e) {
          cmp.set('v.value', el.checked);
          h.fire('change', { value: el.checked }, e);
        });
        domEvents(cmp, h, el, ['change']);
        cmp._hxEl = el;
        var pos = lower(cmp.get('v.labelPosition'));
        return labeled(cmp, h, el, { inline: true, labelAfter: pos === 'right' || pos === 'bottom' });
      },
      methods: inputMethods(),
    };
  }
  def('ui:inputCheckbox', checkInput('checkbox'));
  def('ui:inputRadio', checkInput('radio'));

  // =====================================================================
  // ui:inputSelect / ui:inputSelectOption
  // =====================================================================
  def('ui:inputSelect', {
    attributes: inputAttrs({ options: A('List'), multiple: A('Boolean'), body: A('Aura.Component[]'), useMenu: A('Boolean') }),
    render: function (cmp, h) {
      var sel = h.el('select', {});
      bindClass(h, sel, function () { return cx('uiInput', 'uiInputSelect', 'uiInput--default', 'uiInput--select', str(cmp.get('v.class'))); });
      h.watch(function () { return cmp.get('v.domId'); }, function (d) { if (d) sel.id = d; });
      commonProps(cmp, h, sel, ['multiple']);
      sel.appendChild(h.facet('v.body'));
      var listOpts = [];
      var applying = false;
      function apply() {
        var v = H.untrack(function () { return cmp.get('v.value'); });
        applying = true;
        if (v !== undefined && v !== null && v !== '') {
          var vals = sel.multiple ? str(v).split(';') : [str(v)];
          Array.prototype.forEach.call(sel.options, function (o) { o.selected = vals.indexOf(o.value) >= 0; });
        } else {
          // no value yet: Aura takes it from the selected option
          var opt = sel.options[sel.selectedIndex];
          if (opt && (listOpts.length || sel.options.length)) {
            var nv = sel.multiple ? Array.prototype.filter.call(sel.options, function (o) { return o.selected; }).map(function (o) { return o.value; }).join(';') : opt.value;
            if (nv !== '' && Array.prototype.some.call(sel.options, function (o) { return o.selected && (o.defaultSelected || o.__hxSelected); })) cmp.set('v.value', nv);
          }
        }
        applying = false;
      }
      h.watch(function () { return cmp.get('v.options'); }, function (opts) {
        listOpts.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
        listOpts = (Array.isArray(opts) ? opts : []).map(function (o) {
          if (o === null || typeof o !== 'object') o = { label: str(o), value: o };
          var el = h.el('option', { value: str(o.value), text: str(o.label === undefined ? o.value : o.label), disabled: !!o.disabled });
          if (o.selected) { el.selected = true; el.__hxSelected = true; }
          if (o['class']) el.className = o['class'];
          sel.appendChild(el);
          return el;
        });
        apply();
      });
      h.watch(function () { return cmp.get('v.value'); }, apply);
      if (window.MutationObserver) {
        var mo = new MutationObserver(function () { if (!applying) apply(); });
        mo.observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected', 'value'] });
        cmp._hxMo = mo;
      }
      sel.addEventListener('change', function (e) {
        var nv = sel.multiple ? Array.prototype.filter.call(sel.options, function (o) { return o.selected; }).map(function (o) { return o.value; }).join(';') : sel.value;
        cmp.set('v.value', nv);
        h.fire('change', { value: nv }, e);
      });
      domEvents(cmp, h, sel, ['change']);
      cmp._hxEl = sel;
      return labeled(cmp, h, sel);
    },
    unrender: function (cmp) { if (cmp._hxMo) cmp._hxMo.disconnect(); },
    methods: inputMethods(),
  });
  def('ui:inputSelectOption', {
    attributes: { label: A('String'), text: A('String'), value: A('Boolean'), name: A('String'), disabled: A('Boolean') },
    render: function (cmp, h) {
      var o = h.el('option', {});
      h.watch(function () { return { label: cmp.get('v.label'), text: cmp.get('v.text'), sel: on(cmp.get('v.value')), dis: on(cmp.get('v.disabled')), cls: cmp.get('v.class') }; }, function (a) {
        o.value = str(a.text);
        o.textContent = str(isEmpty(a.label) ? a.text : a.label);
        o.selected = a.sel;
        o.__hxSelected = a.sel;
        if (a.sel) o.setAttribute('selected', ''); else o.removeAttribute('selected');
        o.disabled = a.dis;
        o.className = cx('uiInputSelectOption', str(a.cls));
      });
      return o;
    },
  });

  // =====================================================================
  // ui:button
  // =====================================================================
  def('ui:button', {
    attributes: { label: A('String'), press: ACT, disabled: A('Boolean'), buttonTitle: A('String'), buttonType: A('String', 'button'), labelClass: A('String'), labelDisplay: A('Boolean', 'true'), stopPropagation: A('Boolean'), body: A('Aura.Component[]'), accesskey: A('String'), labelStyle: A('String') },
    render: function (cmp, h) {
      var label = h.el('span', {}, [h.text('v.label')]);
      bindClass(h, label, function () { return cx('label', 'bBody', 'truncate', str(cmp.get('v.labelClass'))); });
      h.watch(function () { return cmp.get('v.labelDisplay') !== false && lower(cmp.get('v.labelDisplay')) !== 'false'; }, function (v) { show(label, v); });
      var btn = h.el('button', {}, [h.facet('v.body'), label]);
      bindClass(h, btn, function () { return cx('default', 'uiBlock', 'uiButton', str(cmp.get('v.class'))); });
      h.watch(function () { return { type: cmp.get('v.buttonType') || 'button', title: cmp.get('v.buttonTitle'), disabled: on(cmp.get('v.disabled')), accesskey: cmp.get('v.accesskey') }; }, function (a) { Object.keys(a).forEach(function (k) { setProp(btn, k, a[k]); }); });
      btn.addEventListener('click', function (e) {
        if (on(cmp.get('v.stopPropagation'))) e.stopPropagation();
        h.fire('press', { domEvent: e }, e);
      });
      cmp._hxEl = btn;
      return btn;
    },
    methods: { focus: function (cmp) { if (cmp._hxEl) cmp._hxEl.focus(); } },
  });

  // =====================================================================
  // Output components
  // =====================================================================
  function output(baseClass, attrs, build, tag) {
    attrs.value = attrs.value || A('Object');
    return {
      attributes: attrs,
      render: function (cmp, h) {
        var el = h.el(tag || 'span', {});
        h.watch(function () { var o = {}; Object.keys(attrs).forEach(function (k) { o[k] = cmp.get('v.' + k); }); o.cls = cmp.get('v.class'); return o; }, function (o) {
          clearNode(el);
          el.className = cx(baseClass, str(o.cls));
          build(el, o, h);
        });
        return el;
      },
    };
  }
  def('ui:outputText', output('uiOutputText', { value: A('String'), title: A('String') }, function (el, o) {
    el.textContent = str(o.value);
    if (o.title) el.title = o.title; else el.removeAttribute('title');
  }));
  def('ui:outputTextArea', output('uiOutputTextArea', { value: A('String'), linkify: A('Boolean', 'true') }, function (el, o) {
    if (o.linkify !== false && lower(o.linkify) !== 'false') linkify(el, o.value); else el.textContent = str(o.value);
  }));
  def('ui:outputRichText', output('uiOutputRichText', { value: A('String'), linkify: A('Boolean') }, function (el, o) {
    el.appendChild(sanitize(o.value));
  }));
  def('ui:outputDate', output('uiOutputDate', { value: A('Object'), format: A('String'), langLocale: A('String'), timezone: A('String') }, function (el, o) {
    if (isEmpty(o.value)) return;
    var v = o.value;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) v = v.slice(0, 10);
    el.textContent = H.fmtDate(v, o.format || (H.locale && H.locale.dateFormat) || 'MMM d, yyyy');
  }));
  def('ui:outputDateTime', output('uiOutputDateTime', { value: A('Object'), format: A('String'), langLocale: A('String'), timezone: A('String') }, function (el, o) {
    if (isEmpty(o.value)) return;
    el.textContent = H.fmtDate(o.value, o.format || (H.locale && H.locale.datetimeFormat) || 'MMM d, yyyy h:mm:ss a');
  }));
  // "#,##0.00" style patterns -> Intl options
  function patternOpts(format) {
    var f = str(format);
    if (!f) return {};
    var dec = f.split('.')[1] || '';
    var digits = dec.replace(/[^0#]/g, '');
    return { useGrouping: f.indexOf(',') >= 0, minimumFractionDigits: (digits.match(/0/g) || []).length, maximumFractionDigits: digits.length };
  }
  def('ui:outputNumber', output('uiOutputNumber', { value: A('Decimal'), format: A('String') }, function (el, o) {
    if (isEmpty(o.value) || isNaN(Number(o.value))) return;
    var opts = patternOpts(o.format);
    var pct = /%/.test(str(o.format));
    if (pct) opts.style = 'percent';
    el.textContent = H.fmtNumber(Number(o.value), opts);
  }));
  def('ui:outputCurrency', output('uiOutputCurrency', { value: A('Decimal'), format: A('String'), currencyCode: A('String'), currencySymbol: A('String') }, function (el, o) {
    if (isEmpty(o.value) || isNaN(Number(o.value))) return;
    var opts = patternOpts(o.format);
    if (o.currencySymbol) { el.textContent = o.currencySymbol + H.fmtNumber(Number(o.value), Object.assign({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, opts)); return; }
    opts.style = 'currency';
    opts.currency = o.currencyCode || (H.locale && H.locale.currencyCode) || 'USD';
    el.textContent = H.fmtNumber(Number(o.value), opts);
  }));
  def('ui:outputCheckbox', output('uiOutputCheckbox', { value: A('Boolean'), altChecked: A('String', 'True'), altUnchecked: A('String', 'False') }, function (el, o, h) {
    var c = on(o.value);
    var box = h.el('input', { type: 'checkbox', disabled: true, checked: c, title: c ? str(o.altChecked) : str(o.altUnchecked) });
    box.className = c ? 'checked' : 'unchecked';
    el.appendChild(box);
  }));
  def('ui:outputURL', output('uiOutputURL', { value: A('String'), label: A('String'), target: A('String'), title: A('String'), alt: A('String'), iconClass: A('String'), disabled: A('Boolean'), click: ACT }, function (el, o, h) {
    if (isEmpty(o.value) && isEmpty(o.label)) return;
    var a = h.el('a', { href: o.value ? H.fixUrl(str(o.value)) : 'javascript:void(0)', target: o.target || null, title: o.title || null, text: str(isEmpty(o.label) ? o.value : o.label) });
    if (on(o.disabled)) a.addEventListener('click', function (e) { e.preventDefault(); });
    el.appendChild(a);
  }));
  def('ui:outputEmail', output('uiOutputEmail', { value: A('String'), label: A('String') }, function (el, o, h) {
    if (isEmpty(o.value)) return;
    el.appendChild(h.el('a', { href: 'mailto:' + str(o.value), text: str(o.label || o.value) }));
  }));
  def('ui:outputPhone', output('uiOutputPhone', { value: A('String') }, function (el, o, h) {
    if (isEmpty(o.value)) return;
    el.appendChild(h.el('a', { href: 'tel:' + str(o.value).replace(/[^\d+]/g, ''), text: str(o.value) }));
  }));

  // =====================================================================
  // ui:message
  // =====================================================================
  def('ui:message', {
    attributes: { title: A('String'), severity: A('String', 'message'), closable: A('Boolean'), body: A('Aura.Component[]') },
    render: function (cmp, h) {
      var title = h.el('h4', {}, [h.text('v.title')]);
      var close = h.el('button', { type: 'button', class: 'close', title: 'Close', text: '×' });
      var el = h.el('div', { role: 'alert' }, [close, h.el('div', { class: 'uiBlock' }, [h.el('div', { class: 'bBody' }, [title, h.facet('v.body')])])]);
      bindClass(h, el, function () { return cx('uiMessage', 'message', lower(cmp.get('v.severity')) || 'message', str(cmp.get('v.class'))); });
      h.watch(function () { return [!isEmpty(cmp.get('v.title')), on(cmp.get('v.closable'))]; }, function (a) { show(title, a[0]); show(close, a[1]); });
      close.addEventListener('click', function () { el.style.display = 'none'; });
      return el;
    },
  });

  // =====================================================================
  // ui:scrollerWrapper / ui:spinner / ui:image / ui:label
  // =====================================================================
  def('ui:scrollerWrapper', {
    attributes: { body: A('Aura.Component[]') },
    render: function (cmp, h) {
      var el = h.el('div', { style: { overflow: 'auto', WebkitOverflowScrolling: 'touch' } }, [h.facet('v.body')]);
      bindClass(h, el, function () { return cx('scroller-wrapper', 'scroll-bidirectional', 'native', str(cmp.get('v.class'))); });
      return el;
    },
    methods: { scrollTo: function (cmp, dest) { var el = cmp.getElement(); if (!el) return; if (dest === 'top') el.scrollTop = 0; else if (dest === 'bottom') el.scrollTop = el.scrollHeight; else if (dest === 'left') el.scrollLeft = 0; else if (dest === 'right') el.scrollLeft = el.scrollWidth; } },
  });
  def('ui:spinner', {
    attributes: { isVisible: A('Boolean', 'true') },
    render: function (cmp, h) {
      var el = h.el('div', { class: 'loading', role: 'alert' }, [h.el('span', { class: 'harness-ui-spinner' }), h.el('span', { class: 'assistiveText', style: { position: 'absolute', clip: 'rect(0 0 0 0)' }, text: 'Loading' })]);
      bindClass(h, el, function () { return cx('uiSpinner', str(cmp.get('v.class'))); });
      h.watch(function () { return on(cmp.get('v.isVisible')); }, function (v) { show(el, v); });
      return el;
    },
  });
  def('ui:image', {
    attributes: { src: A('String'), alt: A('String'), imageType: A('String', 'informational'), href: A('String'), target: A('String'), title: A('String') },
    render: function (cmp, h) {
      var img = h.el('img', {});
      h.watch(function () { return [cmp.get('v.src'), cmp.get('v.alt'), cmp.get('v.title'), cmp.get('v.class')]; }, function (a) { img.src = H.fixUrl(str(a[0])); img.alt = str(a[1]); setProp(img, 'title', a[2]); img.className = cx('uiImage', str(a[3])); });
      if (!cmp.get('v.href')) return img;
      return h.el('a', { href: H.fixUrl(str(cmp.get('v.href'))), target: cmp.get('v.target') || null }, [img]);
    },
  });
  def('ui:label', {
    attributes: { label: A('String'), for: A('String'), labelDisplay: A('Boolean', 'true'), required: A('Boolean'), title: A('String') },
    render: function (cmp, h) {
      var req = h.el('span', { class: 'required', text: '*' });
      var el = h.el('label', {}, [h.el('span', {}, [h.text('v.label')]), req]);
      bindClass(h, el, function () { return cx('uiLabel', str(cmp.get('v.class'))); });
      h.watch(function () { return [cmp.get('v.for'), on(cmp.get('v.required'))]; }, function (a) { setProp(el, 'for', a[0]); show(req, a[1]); });
      return el;
    },
  });

  // =====================================================================
  // ui:menu and friends (simple dropdown)
  // =====================================================================
  function menuOf(el) { return el && el.closest ? el.closest('[data-harness-ui-menu]') : null; }
  function setMenuOpen(menuEl, open) {
    if (!menuEl) return;
    var list = menuEl.querySelector('[data-harness-ui-menulist]');
    if (!list) return;
    var isOpen = open === undefined ? !list.classList.contains('harness-open') : open;
    list.classList.toggle('harness-open', isOpen);
    if (list.__harnessCmp && list.__harnessCmp.isValid()) list.__harnessCmp.set('v.visible', isOpen);
    if (isOpen) {
      var closer = function (e) { if (!menuEl.contains(e.target)) { setMenuOpen(menuEl, false); document.removeEventListener('mousedown', closer, true); } };
      setTimeout(function () { document.addEventListener('mousedown', closer, true); }, 0);
    }
    H.scheduleFlush();
  }
  def('ui:menu', {
    attributes: { body: A('Aura.Component[]') },
    render: function (cmp, h) {
      var el = h.el('div', { 'data-harness-ui-menu': '' }, [h.facet('v.body')]);
      bindClass(h, el, function () { return cx('uiMenu', 'harness-ui-menu', str(cmp.get('v.class'))); });
      return el;
    },
  });
  def('ui:menuTriggerLink', {
    attributes: { label: A('String'), title: A('String'), body: A('Aura.Component[]'), click: ACT, menuTriggerPress: ACT },
    render: function (cmp, h) {
      var a = h.el('a', { href: 'javascript:void(0)', 'aria-haspopup': 'true' }, [h.facet('v.body'), h.text('v.label')]);
      bindClass(h, a, function () { return cx('uiMenuTriggerLink', 'uiMenuTrigger', str(cmp.get('v.class'))); });
      h.watch(function () { return cmp.get('v.title'); }, function (t) { setProp(a, 'title', t); });
      a.addEventListener('click', function (e) {
        e.preventDefault();
        h.fire('click', {}, e);
        h.fire('menuTriggerPress', {}, e);
        setMenuOpen(menuOf(a));
      });
      return a;
    },
  });
  def('ui:menuList', {
    attributes: { body: A('Aura.Component[]'), visible: A('Boolean'), closeOnClickOutside: A('Boolean', 'true'), menuSelect: ACT, menuExpand: ACT, menuCollapse: ACT, curateMenu: A('Boolean'), autoPosition: A('Boolean') },
    render: function (cmp, h) {
      var el = h.el('div', { 'data-harness-ui-menulist': '', role: 'menu' }, [h.el('ul', { class: 'scrollable' }, [h.facet('v.body')])]);
      el.__harnessCmp = cmp;
      bindClass(h, el, function () { return cx('uiMenuList', 'harness-ui-menulist', str(cmp.get('v.class'))); });
      h.watch(function () { return on(cmp.get('v.visible')); }, function (v, o, first) {
        el.classList.toggle('harness-open', v);
        if (!first) h.fire(v ? 'menuExpand' : 'menuCollapse', {});
      });
      return el;
    },
  });
  function menuItemSpec(kind) {
    var attrs = { label: A('String'), value: A('Object'), disabled: A('Boolean'), selected: A('Boolean'), hideMenuAfterSelected: A('Boolean', 'true'), type: A('String'), body: A('Aura.Component[]'), click: ACT, select: ACT };
    if (kind === 'checkbox' || kind === 'radio') attrs.selected = A('Boolean');
    return {
      attributes: attrs,
      render: function (cmp, h) {
        var check = h.el('span', { text: '✓ ', style: { visibility: 'hidden' } });
        var a = h.el('a', { href: 'javascript:void(0)', role: kind === 'checkbox' ? 'menuitemcheckbox' : kind === 'radio' ? 'menuitemradio' : 'menuitem' }, [kind === 'action' ? null : check, h.facet('v.body'), h.text('v.label')]);
        var li = h.el('li', {}, [a]);
        bindClass(h, li, function () { return cx('uiMenuItem', kind === 'action' ? 'uiActionMenuItem' : kind === 'checkbox' ? 'uiCheckboxMenuItem' : 'uiRadioMenuItem', on(cmp.get('v.disabled')) && 'disabled', on(cmp.get('v.selected')) && 'selected', str(cmp.get('v.class'))); });
        h.watch(function () { return on(cmp.get('v.selected')); }, function (s) { check.style.visibility = s ? 'visible' : 'hidden'; a.setAttribute('aria-checked', s ? 'true' : 'false'); });
        a.addEventListener('click', function (e) {
          e.preventDefault();
          if (on(cmp.get('v.disabled'))) return;
          if (kind === 'checkbox') cmp.set('v.selected', !on(cmp.get('v.selected')));
          if (kind === 'radio') {
            var ul = li.parentNode;
            if (ul) Array.prototype.forEach.call(ul.querySelectorAll('li'), function (other) { if (other !== li && other.__harnessCmp && other.__harnessCmp.isValid() && other.__harnessCmp._hxRadio) other.__harnessCmp.set('v.selected', false); });
            cmp.set('v.selected', true);
          }
          h.fire('click', {}, e);
          h.fire('select', {}, e);
          var menu = menuOf(li);
          var listEl = menu && menu.querySelector('[data-harness-ui-menulist]');
          if (listEl && listEl.__harnessCmp) H.toolkit(listEl.__harnessCmp).fire('menuSelect', { selectedItem: cmp, hideMenu: on(cmp.get('v.hideMenuAfterSelected')), deselectSiblings: kind === 'radio', focusTrigger: true });
          if (on(cmp.get('v.hideMenuAfterSelected')) && kind !== 'checkbox') setMenuOpen(menu, false);
        });
        li.__harnessCmp = cmp;
        cmp._hxRadio = kind === 'radio';
        return li;
      },
    };
  }
  def('ui:actionMenuItem', menuItemSpec('action'));
  def('ui:checkboxMenuItem', menuItemSpec('checkbox'));
  def('ui:radioMenuItem', menuItemSpec('radio'));
  def('ui:menuItemSeparator', {
    render: function (cmp, h) { return h.el('li', { class: cx('uiMenuItemSeparator', str(cmp.get('v.class'))), role: 'separator' }); },
  });
})();

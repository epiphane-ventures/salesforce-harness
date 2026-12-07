import { LightningElement, api } from 'lwc';
import { bool, fieldApiName, splitLabel } from 'harness/util';

// lightning-input-field: gets its metadata and value from the enclosing lightning-record-edit-form.
export default class InputField extends LightningElement {
    @api fieldName;
    @api variant = 'standard';
    @api fieldClass;
    @api dirty;
    _value;
    _valueSet = false;
    _disabled = false;
    _readOnly = false;
    _required = false;
    info = null;
    original = null;

    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v;
        this._valueSet = true;
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }
    @api
    get readOnly() {
        return this._readOnly;
    }
    set readOnly(v) {
        this._readOnly = bool(v);
    }
    @api
    get required() {
        return this._required;
    }
    set required(v) {
        this._required = bool(v);
    }

    connectedCallback() {
        const reg = {
            kind: 'input',
            fieldName: this.fieldName,
            callback: (d) => this.receive(d),
            getValue: () => this._value,
            reportValidity: () => this.reportValidity(),
            reset: () => this.reset(),
        };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registerfield', { bubbles: true, composed: true, detail: reg }));
        if (!reg.handled) this.receive(null); // not inside a form
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }

    receive(d) {
        const name = fieldApiName(this.fieldName);
        this.info = d ? d.fieldInfo : { apiName: name, label: splitLabel(name), dataType: 'String', type: 'Text', values: [], required: false, updateable: true };
        this.original = d ? d.value : null;
        if (!this._valueSet) this._value = this.original;
    }

    // ----- type switches -----
    get type() {
        return this.info ? this.info.dataType : 'String';
    }
    get ready() {
        return !!this.info;
    }
    get isPicklist() {
        return this.type === 'Picklist';
    }
    get isMultiPicklist() {
        return this.type === 'MultiPicklist';
    }
    get isBoolean() {
        return this.type === 'Boolean';
    }
    get isRichText() {
        return this.type === 'TextArea' && this.info.extraTypeInfo === 'RichTextArea';
    }
    get isTextArea() {
        return this.type === 'TextArea' && !this.isRichText;
    }
    get isReference() {
        return this.type === 'Reference';
    }

    get label() {
        return this.info ? this.info.label : '';
    }
    get isRequired() {
        return this._required || !!(this.info && this.info.required);
    }
    get isReadOnly() {
        return this._readOnly || !!(this.info && this.info.updateable === false && this.info.apiName !== 'Name');
    }
    get options() {
        return ((this.info && this.info.values) || []).map((v) => ({ label: v.label, value: v.value }));
    }
    get multiValue() {
        const v = this._value;
        if (Array.isArray(v)) return v;
        return v ? String(v).split(';') : [];
    }
    get inputType() {
        return {
            Email: 'email', Phone: 'tel', Url: 'url', Date: 'date', DateTime: 'datetime', Time: 'time',
            Currency: 'number', Double: 'number', Int: 'number', Percent: 'number', Reference: 'search',
        }[this.type] || 'text';
    }
    get formatter() {
        return { Currency: 'currency', Percent: 'percent-fixed' }[this.type];
    }
    get step() {
        return { Currency: '0.01', Double: 'any', Percent: 'any', Int: '1' }[this.type];
    }
    get placeholder() {
        if (!this.isReference) return undefined;
        const ref = this.info.referenceTo || (this.info.referenceToInfos && this.info.referenceToInfos[0] && this.info.referenceToInfos[0].apiName);
        return 'Search ' + (ref || 'records') + '...';
    }
    get textValue() {
        return this._value === null || this._value === undefined ? '' : this._value;
    }
    get checked() {
        return this._value === true || this._value === 'true';
    }

    handleChange(e) {
        e.stopPropagation();
        const d = e.detail || {};
        let value;
        if (this.isBoolean) value = d.checked;
        else if (this.isMultiPicklist) value = (d.value || []).join(';');
        else value = d.value;
        if (this.inputType === 'number' && value !== '' && value !== null && value !== undefined && !Number.isNaN(Number(value))) value = Number(value);
        this._value = value;
        const detail = this.isBoolean ? { value, checked: value } : { value };
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail }));
    }

    get inner() {
        return this.template.querySelector('[data-input]');
    }
    @api reportValidity() {
        const i = this.inner;
        return i && i.reportValidity ? i.reportValidity() : true;
    }
    @api checkValidity() {
        const i = this.inner;
        return i && i.checkValidity ? i.checkValidity() : true;
    }
    @api setCustomValidity(message) {
        const i = this.inner;
        if (i && i.setCustomValidity) i.setCustomValidity(message);
    }
    @api showHelpMessageIfInvalid() {
        this.reportValidity();
    }
    @api reset() {
        this._value = this.original;
        this._valueSet = false;
    }
    @api focus() {
        const i = this.inner;
        if (i && i.focus) i.focus();
    }
}

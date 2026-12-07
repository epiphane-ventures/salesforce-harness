import { LightningElement, api } from 'lwc';
import { fieldApiName, splitLabel, classSet } from 'harness/util';

// lightning-output-field: read-only value from the enclosing record view/edit form.
export default class OutputField extends LightningElement {
    @api fieldName;
    @api variant = 'standard';
    @api fieldClass;
    info = null;
    value = null;

    connectedCallback() {
        const reg = { kind: 'output', fieldName: this.fieldName, callback: (d) => this.receive(d), getValue: () => this.value };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registerfield', { bubbles: true, composed: true, detail: reg }));
        if (!reg.handled) this.receive(null);
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }
    receive(d) {
        const name = fieldApiName(this.fieldName);
        this.info = d ? d.fieldInfo : { apiName: name, label: splitLabel(name), dataType: 'String' };
        this.value = d ? d.value : null;
    }

    get type() {
        return this.info ? this.info.dataType : 'String';
    }
    get label() {
        return this.info ? this.info.label : '';
    }
    get showLabel() {
        return this.variant !== 'label-hidden';
    }
    get wrapperClass() {
        return classSet({
            'slds-form-element': true,
            'slds-form-element_readonly': this.showLabel,
            'slds-form-element_stacked': this.variant !== 'label-inline' && this.showLabel,
            'slds-form-element_horizontal': this.variant === 'label-inline',
            [this.fieldClass || '']: !!this.fieldClass,
        });
    }
    get isBoolean() {
        return this.type === 'Boolean';
    }
    get isNumber() {
        return this.type === 'Double' || this.type === 'Int' || this.type === 'Currency' || this.type === 'Percent';
    }
    get numberStyle() {
        return { Currency: 'currency', Percent: 'percent-fixed' }[this.type] || 'decimal';
    }
    get isDate() {
        return this.type === 'Date';
    }
    get isDateTime() {
        return this.type === 'DateTime';
    }
    get isUrl() {
        return this.type === 'Url';
    }
    get isEmail() {
        return this.type === 'Email';
    }
    get isPhone() {
        return this.type === 'Phone';
    }
    get isRichText() {
        return this.type === 'TextArea' && this.info.extraTypeInfo === 'RichTextArea';
    }
    get isReference() {
        return this.type === 'Reference';
    }
    get checked() {
        return this.value === true || this.value === 'true';
    }
    get text() {
        const v = this.value;
        if (v === null || v === undefined) return '';
        return Array.isArray(v) ? v.join('; ') : String(v).replace(/;/g, '; ');
    }
    get recordHref() {
        return '#';
    }
    preventNav(e) {
        e.preventDefault();
    }
}

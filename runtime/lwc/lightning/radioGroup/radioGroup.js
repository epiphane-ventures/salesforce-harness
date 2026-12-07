import { LightningElement, api } from 'lwc';
import { bool, uid, formElementClass, labelClass, validityMessage, validityState } from 'harness/util';

// lightning-radio-group (type radio or button)
export default class RadioGroup extends LightningElement {
    @api label;
    @api name;
    @api type = 'radio';
    @api variant = 'standard';
    @api messageWhenValueMissing;
    _options = [];
    _value;
    _required = false;
    _disabled = false;
    groupName = uid('radio-group');
    customMessage = '';
    helpMessage = '';

    @api
    get options() {
        return this._options;
    }
    set options(v) {
        this._options = Array.isArray(v) ? v : [];
    }
    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v;
    }
    @api
    get required() {
        return this._required;
    }
    set required(v) {
        this._required = bool(v);
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get isButton() {
        return this.type === 'button';
    }
    get fieldsetClass() {
        return formElementClass(this.variant, !!this.helpMessage);
    }
    get legendClass() {
        return this.variant === 'label-hidden' ? 'slds-form-element__legend slds-form-element__label slds-assistive-text' : 'slds-form-element__legend slds-form-element__label';
    }
    get labelCls() {
        return labelClass(this.variant);
    }
    get items() {
        return this._options.map((o, i) => ({
            key: i + ':' + o.value,
            id: 'opt-' + i,
            index: i,
            label: o.label,
            value: o.value,
            checked: o.value === this._value,
        }));
    }

    handleChange(e) {
        e.stopPropagation();
        const o = this._options[+e.target.dataset.index];
        if (!o) return;
        this._value = o.value;
        this.helpMessage = '';
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: o.value } }));
    }
    handleBlur() {
        this.dispatchEvent(new CustomEvent('blur'));
    }

    @api
    get validity() {
        const empty = this._value === undefined || this._value === null || this._value === '';
        return validityState({ valueMissing: this._required && empty, customError: !!this.customMessage });
    }
    @api checkValidity() {
        return this.validity.valid;
    }
    @api reportValidity() {
        this.helpMessage = validityMessage(this.validity, this, this.customMessage);
        return !this.helpMessage;
    }
    @api setCustomValidity(message) {
        this.customMessage = message || '';
    }
    @api showHelpMessageIfInvalid() {
        this.reportValidity();
    }
    @api focus() {
        const i = this.template.querySelector('input');
        if (i) i.focus();
    }
}

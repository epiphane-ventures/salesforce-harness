import { LightningElement, api } from 'lwc';
import { bool, uid, formElementClass, validityMessage, validityState } from 'harness/util';

// lightning-checkbox-group: value is an array of selected option values.
export default class CheckboxGroup extends LightningElement {
    @api label;
    @api name;
    @api variant = 'standard';
    @api messageWhenValueMissing;
    _options = [];
    _value = [];
    _required = false;
    _disabled = false;
    groupName = uid('checkbox-group');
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
        this._value = Array.isArray(v) ? v.slice() : v ? [v] : [];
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

    get fieldsetClass() {
        return formElementClass(this.variant, !!this.helpMessage);
    }
    get legendClass() {
        return this.variant === 'label-hidden' ? 'slds-form-element__legend slds-form-element__label slds-assistive-text' : 'slds-form-element__legend slds-form-element__label';
    }
    get items() {
        return this._options.map((o, i) => ({
            key: i + ':' + o.value,
            id: 'cb-' + i,
            index: i,
            label: o.label,
            value: o.value,
            checked: this._value.includes(o.value),
        }));
    }

    handleChange(e) {
        e.stopPropagation();
        const o = this._options[+e.target.dataset.index];
        if (!o) return;
        const set = this._value.filter((v) => v !== o.value);
        if (e.target.checked) set.push(o.value);
        // Keep option order.
        this._value = this._options.map((x) => x.value).filter((v) => set.includes(v));
        this.helpMessage = '';
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: this._value.slice() } }));
    }

    @api
    get validity() {
        return validityState({ valueMissing: this._required && !this._value.length, customError: !!this.customMessage });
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

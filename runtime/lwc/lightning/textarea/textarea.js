import { LightningElement, api } from 'lwc';
import { bool, formElementClass, labelClass, validityMessage, copyValidity } from 'harness/util';

// lightning-textarea
export default class Textarea extends LightningElement {
    @api label;
    @api name;
    @api placeholder;
    @api variant = 'standard';
    @api fieldLevelHelp;
    @api maxLength;
    @api minLength;
    @api messageWhenValueMissing;
    @api messageWhenTooLong;
    @api messageWhenTooShort;
    @api messageWhenBadInput;
    _value;
    _required = false;
    _disabled = false;
    _readOnly = false;
    customMessage = '';
    helpMessage = '';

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
    @api
    get readOnly() {
        return this._readOnly;
    }
    set readOnly(v) {
        this._readOnly = bool(v);
    }

    get formClass() {
        return formElementClass(this.variant, !!this.helpMessage);
    }
    get labelCls() {
        return labelClass(this.variant);
    }
    get showHelp() {
        return !!this.fieldLevelHelp && this.variant !== 'label-hidden';
    }
    get textValue() {
        return this._value === undefined || this._value === null ? '' : String(this._value);
    }

    // textarea has no value attribute; keep the DOM property in sync.
    renderedCallback() {
        const t = this.template.querySelector('textarea');
        if (t && t.value !== this.textValue) t.value = this.textValue;
    }

    handleInput(e) {
        e.stopPropagation();
        this._value = e.target.value;
        if (this.helpMessage) this.updateHelp();
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: this._value } }));
    }
    handleFocus() {
        this.dispatchEvent(new CustomEvent('focus'));
    }
    handleBlur() {
        this.updateHelp();
        this.dispatchEvent(new CustomEvent('blur'));
    }

    @api
    get validity() {
        const t = this.template.querySelector('textarea');
        if (!t) return copyValidity(null, { valueMissing: this._required && !this._value, customError: !!this.customMessage });
        return copyValidity(t.validity, { customError: !!this.customMessage });
    }
    updateHelp() {
        this.helpMessage = validityMessage(this.validity, this, this.customMessage);
    }
    @api checkValidity() {
        return this.validity.valid;
    }
    @api reportValidity() {
        this.updateHelp();
        return !this.helpMessage;
    }
    @api setCustomValidity(message) {
        this.customMessage = message || '';
        const t = this.template.querySelector('textarea');
        if (t) t.setCustomValidity(this.customMessage);
    }
    @api showHelpMessageIfInvalid() {
        this.reportValidity();
    }
    @api focus() {
        const t = this.template.querySelector('textarea');
        if (t) t.focus();
    }
    @api blur() {
        const t = this.template.querySelector('textarea');
        if (t) t.blur();
    }
}

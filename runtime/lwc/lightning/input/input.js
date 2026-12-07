import { LightningElement, api } from 'lwc';
import { bool, iconHref, formElementClass, labelClass, validityMessage, copyValidity, toDate } from 'harness/util';

const TEXT_LIKE = { text: 1, email: 1, number: 1, password: 1, tel: 1, url: 1, search: 1, date: 1, datetime: 1, 'datetime-local': 1, time: 1, color: 1, month: 1, week: 1 };

function pad(n) {
    return String(n).padStart(2, '0');
}

// lightning-input: one component for all input types.
export default class Input extends LightningElement {
    @api label;
    @api name;
    @api placeholder;
    @api variant = 'standard';
    @api fieldLevelHelp;
    @api min;
    @api max;
    @api step;
    @api pattern;
    @api maxLength;
    @api minLength;
    @api formatter;
    @api accept;
    @api autocomplete;
    @api dateStyle;
    @api timeStyle;
    @api timezone;
    @api isLoading;
    @api messageToggleActive = 'Active';
    @api messageToggleInactive = 'Inactive';
    @api messageWhenValueMissing;
    @api messageWhenPatternMismatch;
    @api messageWhenTypeMismatch;
    @api messageWhenTooLong;
    @api messageWhenTooShort;
    @api messageWhenRangeOverflow;
    @api messageWhenRangeUnderflow;
    @api messageWhenStepMismatch;
    @api messageWhenBadInput;
    @api ariaLabelledBy;
    @api ariaDescribedBy;

    _type = 'text';
    _value;
    _checked = false;
    _required = false;
    _disabled = false;
    _readOnly = false;
    _multiple = false;
    _files = null;
    customMessage = '';
    helpMessage = '';

    @api
    get type() {
        return this._type;
    }
    set type(v) {
        this._type = String(v || 'text').toLowerCase();
    }
    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v;
    }
    @api
    get checked() {
        return this._checked;
    }
    set checked(v) {
        this._checked = bool(v);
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
    @api
    get multiple() {
        return this._multiple;
    }
    set multiple(v) {
        this._multiple = bool(v);
    }
    @api
    get files() {
        return this._files;
    }

    // ----- type switches -----
    get isCheckbox() {
        return this._type === 'checkbox';
    }
    get isToggle() {
        return this._type === 'toggle';
    }
    get isCheckboxButton() {
        return this._type === 'checkbox-button';
    }
    get isRadio() {
        return this._type === 'radio';
    }
    get isFile() {
        return this._type === 'file';
    }
    get isSearch() {
        return this._type === 'search';
    }
    get isCheckable() {
        return this.isCheckbox || this.isToggle || this.isCheckboxButton || this.isRadio;
    }
    get nativeType() {
        if (this._type === 'datetime') return 'datetime-local';
        if (this._type === 'number' && this.formatter && this.formatter !== 'decimal') return 'number';
        return TEXT_LIKE[this._type] ? this._type : 'text';
    }

    // ----- rendering -----
    get formClass() {
        return formElementClass(this.variant, !!this.helpMessage);
    }
    get labelCls() {
        return labelClass(this.variant);
    }
    get inlineLabelClass() {
        return this.variant === 'label-hidden' ? 'slds-form-element__label slds-assistive-text' : 'slds-form-element__label';
    }
    get toggleLabelClass() {
        return this.variant === 'label-hidden' ? 'slds-form-element__label slds-m-bottom_none slds-assistive-text' : 'slds-form-element__label slds-m-bottom_none';
    }
    get controlClass() {
        return this.isSearch ? 'slds-form-element__control slds-input-has-icon slds-input-has-icon_left' : 'slds-form-element__control';
    }
    get searchHref() {
        return iconHref('utility:search');
    }
    get uploadHref() {
        return iconHref('utility:upload');
    }
    get showHelp() {
        return !!this.fieldLevelHelp && this.variant !== 'label-hidden';
    }
    get readOnlyText() {
        return this._readOnly && !this.isCheckable && !this.isFile;
    }
    // Value as the native control expects it.
    get inputValue() {
        const v = this._value;
        if (v === undefined || v === null) return '';
        if (this._type === 'datetime') {
            const d = toDate(v);
            if (!d) return '';
            return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        }
        if (this._type === 'date' && typeof v === 'string') return v.slice(0, 10);
        if (this._type === 'time' && typeof v === 'string') return v.slice(0, 8).replace(/Z$/, '');
        return String(v);
    }
    get computedStep() {
        if (this.step !== undefined) return this.step;
        if (this._type === 'number') return this.formatter === 'currency' || this.formatter === 'percent-fixed' ? '0.01' : 'any';
        return undefined;
    }

    // ----- events -----
    fireChange(detail) {
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail }));
    }
    handleInput(e) {
        e.stopPropagation();
        let v = e.target.value;
        if (this._type === 'datetime' && v) {
            const d = new Date(v);
            v = Number.isNaN(d.getTime()) ? v : d.toISOString();
        }
        this._value = v;
        if (this.helpMessage) this.updateHelp();
        this.fireChange({ value: v });
    }
    handleCommit() {
        this.dispatchEvent(new CustomEvent('commit'));
    }
    handleCheck(e) {
        e.stopPropagation();
        this._checked = e.target.checked;
        if (this.helpMessage) this.updateHelp();
        this.fireChange({ checked: this._checked, value: this._value });
    }
    handleFiles(e) {
        e.stopPropagation();
        this._files = e.target.files;
        this.fireChange({ files: this._files });
    }
    handleFocus() {
        this.dispatchEvent(new CustomEvent('focus'));
    }
    handleBlur() {
        this.updateHelp();
        this.dispatchEvent(new CustomEvent('blur'));
    }

    // ----- validation -----
    get nativeInput() {
        return this.template.querySelector('input');
    }
    @api
    get validity() {
        const input = this.nativeInput;
        if (!input) {
            const empty = this.isCheckable ? !this._checked : this._value === undefined || this._value === null || this._value === '';
            return copyValidity(null, { valueMissing: this._required && empty, customError: !!this.customMessage });
        }
        return copyValidity(input.validity, { customError: !!this.customMessage });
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
        const input = this.nativeInput;
        if (input) input.setCustomValidity(this.customMessage);
    }
    @api showHelpMessageIfInvalid() {
        this.reportValidity();
    }
    @api focus() {
        const i = this.nativeInput;
        if (i) i.focus();
    }
    @api blur() {
        const i = this.nativeInput;
        if (i) i.blur();
    }
}

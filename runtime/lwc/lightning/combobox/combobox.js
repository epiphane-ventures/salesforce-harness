import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref, formElementClass, labelClass, validityMessage, validityState } from 'harness/util';

// lightning-combobox: select-only SLDS combobox.
export default class Combobox extends LightningElement {
    @api label;
    @api name;
    @api placeholder = 'Select an Option';
    @api variant = 'standard';
    @api fieldLevelHelp;
    @api dropdownAlignment = 'left';
    @api messageWhenValueMissing;
    @api spinnerActive;
    _options = [];
    _value;
    _required = false;
    _disabled = false;
    _readOnly = false;
    open = false;
    activeIndex = -1;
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
    get comboClass() {
        return classSet({ 'slds-combobox': true, 'slds-dropdown-trigger': true, 'slds-dropdown-trigger_click': true, 'slds-is-open': this.open });
    }
    get dropdownClass() {
        return classSet({
            'slds-dropdown': true,
            'slds-dropdown_length-with-icon-7': true,
            'slds-dropdown_fluid': true,
            'slds-dropdown_left': this.dropdownAlignment !== 'right',
            'slds-dropdown_right': this.dropdownAlignment === 'right',
            'slds-dropdown_bottom': this.dropdownAlignment === 'bottom-left',
        });
    }
    get expanded() {
        return this.open ? 'true' : 'false';
    }
    get selectedOption() {
        return this._options.find((o) => o.value === this._value);
    }
    get displayLabel() {
        const o = this.selectedOption;
        return o ? o.label : '';
    }
    get downHref() {
        return iconHref('utility:down');
    }
    get checkHref() {
        return iconHref('utility:check');
    }
    get items() {
        return this._options.map((o, i) => {
            const selected = o.value === this._value;
            return {
                key: i + ':' + o.value,
                index: i,
                label: o.label,
                description: o.description,
                selected,
                ariaSelected: selected ? 'true' : 'false',
                cls: classSet({
                    'slds-media': true,
                    'slds-listbox__option': true,
                    'slds-listbox__option_plain': true,
                    'slds-media_small': true,
                    'slds-is-selected': selected,
                    'slds-has-focus': i === this.activeIndex,
                }),
            };
        });
    }

    toggle() {
        if (this._disabled || this._readOnly) return;
        this.open = !this.open;
        if (this.open) this.activeIndex = this._options.findIndex((o) => o.value === this._value);
    }
    keepFocus(e) {
        e.preventDefault();
    }
    select(index) {
        const o = this._options[index];
        this.open = false;
        if (!o || o.disabled) return;
        const changed = o.value !== this._value;
        this._value = o.value;
        if (this.helpMessage) this.updateHelp();
        if (changed) this.dispatchEvent(new CustomEvent('change', { detail: { value: o.value } }));
    }
    handleSelect(e) {
        this.select(+e.currentTarget.dataset.index);
    }
    handleKey(e) {
        const n = this._options.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!this.open) this.toggle();
            else if (n) this.activeIndex = (this.activeIndex + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (this.open && this.activeIndex >= 0) this.select(this.activeIndex);
            else this.toggle();
        } else if (e.key === 'Escape') {
            this.open = false;
        }
    }
    handleFocus() {
        this.dispatchEvent(new CustomEvent('focus'));
    }
    handleBlur() {
        this.open = false;
        this.updateHelp();
        this.dispatchEvent(new CustomEvent('blur'));
    }

    @api
    get validity() {
        const empty = this._value === undefined || this._value === null || this._value === '';
        return validityState({ valueMissing: this._required && empty, customError: !!this.customMessage });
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
    }
    @api showHelpMessageIfInvalid() {
        this.reportValidity();
    }
    @api focus() {
        const i = this.template.querySelector('input');
        if (i) i.focus();
    }
    @api blur() {
        const i = this.template.querySelector('input');
        if (i) i.blur();
    }
}

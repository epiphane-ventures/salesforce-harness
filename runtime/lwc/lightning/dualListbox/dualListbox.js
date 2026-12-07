import { LightningElement, api } from 'lwc';
import { bool, formElementClass, validityState, validityMessage } from 'harness/util';

// lightning-dual-listbox: value is the ordered array of selected option values.
export default class DualListbox extends LightningElement {
    @api label;
    @api name;
    @api sourceLabel = 'Available';
    @api selectedLabel = 'Selected';
    @api fieldLevelHelp;
    @api variant = 'standard';
    @api size;
    @api min;
    @api max;
    @api addButtonLabel = 'Move selection to Selected';
    @api removeButtonLabel = 'Move selection to Available';
    @api upButtonLabel = 'Move selection up';
    @api downButtonLabel = 'Move selection down';
    @api messageWhenValueMissing;
    @api messageWhenRangeOverflow;
    @api messageWhenRangeUnderflow;
    @api showActivityIndicator;
    @api disableReordering;
    _options = [];
    _value = [];
    _requiredOptions = [];
    _required = false;
    _disabled = false;
    highlighted = [];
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
    get requiredOptions() {
        return this._requiredOptions;
    }
    set requiredOptions(v) {
        this._requiredOptions = Array.isArray(v) ? v : [];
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

    get formClass() {
        return formElementClass(this.variant, !!this.helpMessage);
    }
    get legendClass() {
        return this.variant === 'label-hidden' ? 'slds-form-element__legend slds-form-element__label slds-assistive-text' : 'slds-form-element__legend slds-form-element__label';
    }
    get listStyle() {
        const rows = +this.size || 6;
        return 'height:' + (rows * 2.25 + 0.5) + 'rem';
    }
    get showReorder() {
        return !bool(this.disableReordering);
    }
    item(o) {
        const hl = this.highlighted.includes(o.value);
        return { key: String(o.value), value: o.value, label: o.label, ariaSelected: hl ? 'true' : 'false', locked: this._requiredOptions.includes(o.value) };
    }
    get sourceItems() {
        return this._options.filter((o) => !this._value.includes(o.value)).map((o) => this.item(o));
    }
    get selectedItems() {
        return this._value.map((v) => this._options.find((o) => o.value === v) || { value: v, label: v }).map((o) => this.item(o));
    }

    handleOptionClick(e) {
        if (this._disabled) return;
        const v = e.currentTarget.dataset.value;
        const multi = e.metaKey || e.ctrlKey || e.shiftKey;
        if (multi) this.highlighted = this.highlighted.includes(v) ? this.highlighted.filter((x) => x !== v) : this.highlighted.concat(v);
        else this.highlighted = [v];
    }
    fire() {
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: this._value.slice() } }));
    }
    moveRight() {
        const add = this.sourceItems.filter((i) => this.highlighted.includes(String(i.value))).map((i) => i.value);
        if (!add.length) return;
        this._value = this._value.concat(add);
        this.fire();
    }
    moveLeft() {
        const remove = this.selectedItems.filter((i) => this.highlighted.includes(String(i.value)) && !i.locked).map((i) => i.value);
        if (!remove.length) return;
        this._value = this._value.filter((v) => !remove.includes(v));
        this.fire();
    }
    moveBy(delta) {
        const vals = this._value.slice();
        const idx = vals.map((v, i) => (this.highlighted.includes(String(v)) ? i : -1)).filter((i) => i >= 0);
        if (!idx.length) return;
        const order = delta < 0 ? idx : idx.reverse();
        for (const i of order) {
            const j = i + delta;
            if (j < 0 || j >= vals.length) return;
            [vals[i], vals[j]] = [vals[j], vals[i]];
        }
        this._value = vals;
        this.fire();
    }
    moveUp() {
        this.moveBy(-1);
    }
    moveDown() {
        this.moveBy(1);
    }

    @api
    get validity() {
        const n = this._value.length;
        return validityState({
            valueMissing: this._required && n === 0,
            rangeUnderflow: this.min !== undefined && n > 0 && n < +this.min,
            rangeOverflow: this.max !== undefined && n > +this.max,
            customError: !!this.customMessage,
        });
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
        const o = this.template.querySelector('[role="option"]');
        if (o) o.focus();
    }
}

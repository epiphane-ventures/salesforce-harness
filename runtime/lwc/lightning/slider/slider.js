import { LightningElement, api } from 'lwc';
import { bool, classSet, formElementClass, labelClass, validityState } from 'harness/util';

// lightning-slider
export default class Slider extends LightningElement {
    @api label;
    @api min = 0;
    @api max = 100;
    @api step = 1;
    @api size;
    @api type;
    @api variant = 'standard';
    @api messageWhenRangeOverflow;
    @api messageWhenRangeUnderflow;
    _value = 0;
    _disabled = false;

    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v;
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get formClass() {
        return formElementClass(this.variant, false);
    }
    get labelCls() {
        return labelClass(this.variant);
    }
    get sliderClass() {
        return classSet({ 'slds-slider': true, 'slds-slider_vertical': this.type === 'vertical', ['slds-size_' + this.size]: !!this.size });
    }
    get rangeText() {
        return this.min + ' - ' + this.max;
    }
    handleInput(e) {
        e.stopPropagation();
        this._value = Number(e.target.value);
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: this._value } }));
    }
    @api
    get validity() {
        return validityState({});
    }
    @api checkValidity() {
        return true;
    }
    @api reportValidity() {
        return true;
    }
    @api setCustomValidity() {}
    @api showHelpMessageIfInvalid() {}
    @api focus() {
        const i = this.template.querySelector('input');
        if (i) i.focus();
    }
}

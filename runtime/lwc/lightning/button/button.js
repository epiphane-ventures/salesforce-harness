import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref } from 'harness/util';

const VARIANTS = {
    base: '',
    neutral: 'slds-button_neutral',
    brand: 'slds-button_brand',
    'brand-outline': 'slds-button_outline-brand',
    destructive: 'slds-button_destructive',
    'destructive-text': 'slds-button_text-destructive',
    inverse: 'slds-button_inverse',
    success: 'slds-button_success',
};

// lightning-button. Clicks are the native click bubbling out of the inner <button>.
export default class Button extends LightningElement {
    @api label;
    @api name;
    @api value;
    @api title;
    @api variant = 'neutral';
    @api iconName;
    @api iconPosition = 'left';
    @api type = 'button';
    @api stretch;
    @api accessKey;
    _disabled = false;

    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get computedClass() {
        const v = VARIANTS[this.variant] !== undefined ? VARIANTS[this.variant] : VARIANTS.neutral;
        return classSet({ 'slds-button': true, [v]: !!v, 'slds-button_stretch': bool(this.stretch) });
    }
    get iconHref() {
        return iconHref(this.iconName);
    }
    get showLeftIcon() {
        return !!this.iconName && this.iconPosition !== 'right';
    }
    get showRightIcon() {
        return !!this.iconName && this.iconPosition === 'right';
    }
    get leftIconClass() {
        return this.label ? 'slds-button__icon slds-button__icon_left' : 'slds-button__icon';
    }
    get rightIconClass() {
        return this.label ? 'slds-button__icon slds-button__icon_right' : 'slds-button__icon';
    }

    handleClick() {
        // Inside a record form, submit/reset buttons drive the form.
        if (this.type === 'submit') this.dispatchEvent(new CustomEvent('harness_submit', { bubbles: true, composed: true }));
        else if (this.type === 'reset') this.dispatchEvent(new CustomEvent('harness_reset', { bubbles: true, composed: true }));
    }

    @api focus() {
        const b = this.template.querySelector('button');
        if (b) b.focus();
    }
    @api blur() {
        const b = this.template.querySelector('button');
        if (b) b.blur();
    }
    @api click() {
        const b = this.template.querySelector('button');
        if (b) b.click();
    }
}

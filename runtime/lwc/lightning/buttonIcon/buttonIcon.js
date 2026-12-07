import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref } from 'harness/util';

export function buttonIconClass(variant, size, extra) {
    const v = variant || 'border';
    const bare = v === 'bare' || v === 'bare-inverse';
    return classSet({
        'slds-button': true,
        'slds-button_icon': true,
        'slds-button_icon-border': v === 'border',
        'slds-button_icon-border-filled': v === 'border-filled',
        'slds-button_icon-border-inverse': v === 'border-inverse',
        'slds-button_icon-container': v === 'container',
        'slds-button_icon-brand': v === 'brand',
        'slds-button_icon-inverse': v === 'bare-inverse',
        ['slds-button_icon-' + size]: !bare && !!size && size !== 'medium' && size !== 'large',
        [extra || '']: !!extra,
    });
}

export function svgClass(variant, size, iconClass) {
    const bare = variant === 'bare' || variant === 'bare-inverse';
    return classSet({
        'slds-button__icon': true,
        ['slds-button__icon_' + size]: bare && !!size && size !== 'medium',
        [iconClass || '']: !!iconClass,
    });
}

// lightning-button-icon
export default class ButtonIcon extends LightningElement {
    @api iconName;
    @api alternativeText;
    @api title;
    @api variant = 'border';
    @api size = 'medium';
    @api iconClass;
    @api name;
    @api value;
    @api type = 'button';
    @api tooltip;
    _disabled = false;

    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get computedClass() {
        return buttonIconClass(this.variant, this.size);
    }
    get computedSvgClass() {
        return svgClass(this.variant, this.size, this.iconClass);
    }
    get href() {
        return iconHref(this.iconName);
    }
    get computedTitle() {
        return this.title || this.tooltip || this.alternativeText;
    }
    handleClick() {
        if (this.type === 'submit') this.dispatchEvent(new CustomEvent('harness_submit', { bubbles: true, composed: true }));
    }
    @api focus() {
        const b = this.template.querySelector('button');
        if (b) b.focus();
    }
    @api click() {
        const b = this.template.querySelector('button');
        if (b) b.click();
    }
}

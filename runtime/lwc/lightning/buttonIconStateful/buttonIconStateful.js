import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref } from 'harness/util';

// lightning-button-icon-stateful: the owner toggles `selected` in its click handler.
export default class ButtonIconStateful extends LightningElement {
    @api iconName;
    @api alternativeText;
    @api title;
    @api variant = 'border';
    @api size = 'medium';
    @api value;
    _selected = false;
    _disabled = false;

    @api
    get selected() {
        return this._selected;
    }
    set selected(v) {
        this._selected = bool(v);
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }

    get computedClass() {
        const v = this.variant;
        return classSet({
            'slds-button': true,
            'slds-button_icon': true,
            'slds-button_icon-border': v === 'border' || !v,
            'slds-button_icon-border-filled': v === 'border-filled',
            'slds-button_icon-border-inverse': v === 'border-inverse',
            ['slds-button_icon-' + this.size]: !!this.size && this.size !== 'medium',
            'slds-is-selected': this._selected,
        });
    }
    get pressed() {
        return this._selected ? 'true' : 'false';
    }
    get href() {
        return iconHref(this.iconName);
    }
    @api focus() {
        const b = this.template.querySelector('button');
        if (b) b.focus();
    }
}

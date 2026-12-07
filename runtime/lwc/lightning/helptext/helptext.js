import { LightningElement, api } from 'lwc';
import { iconHref } from 'harness/util';

// lightning-helptext: info icon with a tooltip on hover/focus.
export default class Helptext extends LightningElement {
    @api content;
    @api iconName = 'utility:info';
    @api iconVariant;
    @api alternativeText = 'Help';
    visible = false;

    get href() {
        return iconHref(this.iconName || 'utility:info');
    }
    get svgClass() {
        return this.iconVariant === 'inverse' ? 'slds-button__icon' : 'slds-button__icon slds-icon-text-default';
    }
    show() {
        this.visible = true;
    }
    hide() {
        this.visible = false;
    }
    toggle() {
        this.visible = !this.visible;
    }
}

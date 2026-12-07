import { LightningElement, api } from 'lwc';

// lightning-badge
export default class Badge extends LightningElement {
    @api label;
    @api iconName;
    @api iconAlternativeText;
    @api iconPosition = 'start';
    get iconLeft() {
        return !!this.iconName && this.iconPosition !== 'end';
    }
    get iconRight() {
        return !!this.iconName && this.iconPosition === 'end';
    }
}
